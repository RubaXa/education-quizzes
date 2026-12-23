/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { createHash } from 'node:crypto'
import {resolve} from 'node:path'
import {teacherFileReceipt} from '../diary/attachments.mjs'
import { subjectPresentation } from '../day/subject-identity.mjs'
import {presentationContractForRule,presentationBindingForRule} from '../packages/education-presentation/task-presentation.mjs'
import {workFilePresentation} from '../storage/work-file-types.mjs'
import { subjectDecisionProfiles } from '../sync/subject-decisions.mjs'

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const key = (owner, subject) => hash([owner.familyId, owner.childId, subject])
const reviewSubjectName=unit=>unit.source.routeInput?.context?.subject??unit.source.routeInput?.source?.subject
const subjectOf = unit => {
  if(unit.kind==='assignment')return subjectPresentation(unit.source.assignment.subjectName,unit.source.assignment.subjectId)[0]
  const name=reviewSubjectName(unit),known=unit.route?.subjectPlan?.subject??unit.route?.subject
  if(known&&known!=='generic')return known
  if(subjectDecisionProfiles[name])return name
  return name?subjectPresentation(name,name)[0]:'unclassified'
}


export function subjectInventory(mode, capture, graph) {
  const groups = new Map()
  const group = (owner, subject, title = subject) => {
    const id = key(owner, subject)
    if (!groups.has(id)) groups.set(id, { id, familyId: owner.familyId, childId: owner.childId, subject, title, lessons: [], units: [] })
    return groups.get(id)
  }
  if (mode === 'mesh') for (const owner of capture.owners) for (const day of owner.days ?? []) {
    if (!day.complete) continue
    for (const lesson of day.schedule) {
      const [subject, title] = subjectPresentation(lesson.subject_name, lesson.subject_id)
      group(owner, subject, title).lessons.push({ date: day.date, lessonId: String(lesson.id), cancelled: Boolean(lesson.cancelled) })
    }
  }
  for (const entry of graph) {
    const unit = entry.unit
    if (!['assignment', 'student-work', 'quiz'].includes(unit.kind)) continue
    const subject = subjectOf(unit)
    const workspace=mode==='mesh'?capture.owners.find(owner=>owner.familyId===unit.familyId&&owner.childId===unit.childId)?.workspace:null
    const row = group(unit, subject, subjectDecisionProfiles[subject]?.title ?? unit.source?.assignment?.subjectName ?? reviewSubjectName(unit) ?? subject)
    row.units.push({ id: entry.id, sourceId: unit.id, date: unit.date ?? unit.dayDate ?? null, kind: unit.kind,
      ...(unit.kind === 'assignment' ? {
        text: unit.source.entry.description ?? '', lessonId: unit.source.assignment.sourceItemId,
        files: (unit.source.assignment.teacherFiles ?? []).map(file => {
          const diary=workspace?resolve(workspace,'diary'):null
          const receipt=diary?teacherFileReceipt(diary,unit.date,unit.source.assignment,file):null
          return { id:String(file.id),title:file.title??null,originalPath:receipt?resolve(diary,'files',unit.date,receipt.file):null,sha256:receipt?.sha256??null }
        }),
        proposals: (unit.route?.subjectPlan?.actions ?? (unit.route?.next === 'information-only' ? [{ ruleId: 'common.information', product: 'information-without-homework' }] : [])).map(action => ({ ruleId: action.ruleId, product: action.product })),
      } : { taskId: unit.taskId ?? null, revision: unit.planRevision ?? unit.answerFingerprint, sha256: unit.storageSha256 ?? null, originalPath: unit.source.originalPath ?? null, ...(unit.kind==='student-work'?{artifact:unit.source.artifact??workFilePresentation({contentType:unit.source.routeInput?.source?.contentType,originalName:unit.source.routeInput?.source?.originalName,storage:unit.source.routeInput?.source?.storage})}:{}),
        route: unit.route?.next, lane: unit.source?.lane, reviewContext: unit.source.routeInput, criteriaPackets:unit.source.criteriaPackets??[], quizPacket:unit.source.quizPacket??null, expectedCriterionIds:unit.source.expectedQuizCriterionIds??[], quizHistoryPacket:unit.source.quizHistoryPacket??null, reviewSourceCapsule:unit.source.reviewSourceCapsule??null }) })
  }
  return [...groups.values()].map(group => ({ ...group, lessons: group.lessons.sort((a,b) => `${a.date}:${a.lessonId}`.localeCompare(`${b.date}:${b.lessonId}`)), units: group.units.sort((a,b) => a.id.localeCompare(b.id)) })).sort((a,b) => a.id.localeCompare(b.id))
}

const rulesFor = subject => [...(subjectDecisionProfiles[subject === 'practicum' ? 'special' : subject]?.rules ?? subjectDecisionProfiles.generic.rules), ...subjectDecisionProfiles.common.rules]
const nonempty = value => typeof value === 'string' && value.trim().length > 0
const unique = values => new Set(values).size === values.length

/** First-pass screen is structured interpretation of the immutable source, not a publication receipt. */
export function coversExpectedReviewCriteria(screen, expected = []) {
  return expected.every(id=>[screen?.passes?.first,screen?.passes?.second].every(pass=>Array.isArray(pass)&&pass.some(item=>item.criterionId===id)))
}

export function validateSubjectScreen(group, packet) {
  if (packet?.schemaVersion !== 1 || packet.subjectId !== group.id || !Array.isArray(packet.entries) || packet.entries.length !== group.units.length || !unique(packet.entries.map(entry => entry.unitId))) throw Error('screen-unit-coverage-incomplete')
  const catalog = rulesFor(group.subject)
  const confirmed = {}
  for (const source of group.units) {
    const entry = packet.entries.find(item => item.unitId === source.id)
    if (!entry) throw Error(`screen-missing-unit:${source.id}`)
    if (source.kind !== 'assignment') {
      if (!['work', 'correction', 'context', 'platform', 'quiz', 'unknown'].includes(entry.purpose) || !nonempty(entry.reason)) throw Error('review-screen-purpose-missing')
      if (source.kind === 'quiz' && entry.purpose !== 'quiz') throw Error('review-screen-quiz-mismatch')
      const passes = entry.passes
      if (['work','correction','quiz'].includes(entry.purpose)) {
        for (const pass of [passes?.first, passes?.second]) {
          if (!Array.isArray(pass) || !pass.length || pass.some(item => !nonempty(item.criterionId) || !nonempty(item.location) || !nonempty(item.observation) || source.kind === 'student-work' && item.sha256 !== source.sha256)) throw Error(`review-screen-pass-coverage:${source.sourceId}`)
        }
        if (passes.first.some(item => !passes.second.some(other => other.criterionId === item.criterionId))) throw Error('review-second-pass-omits-criterion')
        if(!coversExpectedReviewCriteria(entry,source.expectedCriterionIds))throw Error('review-screen-exact-criterion-coverage')
      }
      confirmed[source.id] = { purpose: entry.purpose, reason: entry.reason, ...(passes ? { passes } : {}) }
      continue
    }
    if (!Array.isArray(entry.actions) || !entry.actions.length || !unique(entry.actions.map(action => action.id)) || !Array.isArray(entry.segments)
      || entry.segments.map(segment => segment.text).join('') !== source.text) throw Error(`screen-text-coverage-incomplete:${source.sourceId}`)
    const allowed = [...catalog, ...source.proposals.filter(proposal => !catalog.some(rule => rule.id === proposal.ruleId))]
    for (const action of entry.actions) {
      if (!nonempty(action.id) || !allowed.some(rule => rule.id === action.ruleId) || !nonempty(action.requirement)) throw Error(`screen-rule-invalid:${action.ruleId}`)
      if (!entry.segments.some(segment => segment.actionIds?.includes(action.id)) && !entry.files?.some(file => file.actionIds?.includes(action.id))) throw Error(`screen-action-without-source:${action.id}`)
    }
    const actionIds = new Set(entry.actions.map(action => action.id))
    const validEdge = item => Array.isArray(item.actionIds) && unique(item.actionIds) && item.actionIds.every(id => actionIds.has(id))
    for (const segment of entry.segments) if (!nonempty(segment.text) || !validEdge(segment) || !segment.actionIds.length && !nonempty(segment.contextReason)) throw Error('screen-unclassified-text')
    if (!Array.isArray(entry.files) || entry.files.length !== source.files.length || !unique(entry.files.map(file => file.id))) throw Error('screen-file-coverage-incomplete')
    for (const file of source.files) {
      const mapped = entry.files.find(item => item.id === file.id)
      if (!mapped || !validEdge(mapped) || !mapped.actionIds.length && !nonempty(mapped.contextReason)) throw Error(`screen-unclassified-file:${file.id}`)
    }
    if (source.proposals.some(proposal => !entry.actions.some(action => action.ruleId === proposal.ruleId)) && !nonempty(entry.classificationCorrection)) throw Error('screen-proposed-action-omitted-without-reason')
    confirmed[source.id] = { actions: entry.actions.map(({id,ruleId,requirement}) => {const rule=allowed.find(rule=>rule.id===ruleId);return {id,ruleId,requirement,product:rule.product,presentationContractId:presentationContractForRule({id:ruleId,product:rule.product}).id,presentationBinding:presentationBindingForRule({id:ruleId,product:rule.product})}}), segments: entry.segments, files: entry.files, classificationCorrection: entry.classificationCorrection ?? null }
  }
  return confirmed
}

export function subjectStatus(inventory, graph, audit, screens) {
  const results = new Map(audit.nodes.map(node => [node.id, node]))
  return inventory.map(group => {
    const entries = graph.filter(entry => group.units.some(unit => unit.id === entry.id))
    const complete = entries.filter(entry => entry.nodes.every(node => results.get(node.id)?.state === 'verified')).length
    const days = new Set(group.lessons.map(lesson=>lesson.date))
    const scheduleEntries = graph.filter(entry=>entry.unit.familyId===group.familyId&&entry.unit.childId===group.childId&&days.has(entry.unit.date)&&['schedule','homework-index'].includes(entry.unit.kind))
    const dateChecks = scheduleEntries.filter(entry=>entry.nodes.every(node=>results.get(node.id)?.state==='verified')).length
    const remaining = [...entries,...scheduleEntries].flatMap(entry => entry.nodes.filter(node => results.get(node.id)?.state === 'blocked').map(node => ({ unitId: entry.id, sourceId: entry.unit.id, step: node.step, reason: results.get(node.id).evidence?.reason })))
    const assignments=entries.map(entry=>({unitId:entry.id,sourceId:entry.unit.id,date:entry.unit.date??entry.unit.dayDate??null,
      actions: (screens[entry.id]?.actions??entry.unit.route?.subjectPlan?.actions??[]).map(action=>({ruleId:action.ruleId,product:action.product,presentationContractId:presentationContractForRule({id:action.ruleId,product:action.product}).id,presentationBinding:presentationBindingForRule({id:action.ruleId,product:action.product})})),
      checkpoints:entry.nodes.map(node=>({step:node.step,state:results.get(node.id)?.state??'pending',reference:results.get(node.id)?.evidence?.reference??null,reason:results.get(node.id)?.evidence?.reason??null}))}))
    return { id: group.id, subject: group.subject, title: group.title, lessons: group.lessons.length, assignments: group.units.length,
      screened: group.units.filter(unit => screens[unit.id] || entries.find(entry=>entry.id===unit.id)?.nodes.some(node=>node.step==='screening'&&results.get(node.id)?.state==='verified')).length, plannedActions:group.units.reduce((count,unit)=>count+(screens[unit.id]?.actions?.length??unit.proposals?.length??1),0), verified: complete, scheduleChecks: { verified:dateChecks,total:scheduleEntries.length }, assignmentDetails:assignments, remaining, state: remaining.length || complete !== entries.length || dateChecks !== scheduleEntries.length ? 'partial' : 'complete' }
  })
}
