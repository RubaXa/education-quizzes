/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
/** @see ../docs/modules/synchronization/task-routing.md */
import { createHash } from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {presentationBindingForRule} from '../packages/education-presentation/task-presentation.mjs'
import {sourceRequestGraphBinding} from '../day/decision-registry.mjs'
import { dateWindow } from '../sync/project-plan.mjs'
import { taskRoute, eventTaskRoute } from '../sync/task-route.mjs'
import { daySourceRevision } from '../sync/day-source-revision.mjs'
import { classifyMeshNotice } from '../day/mesh-notice.mjs'
import { rawMeshKind } from '../day/homework-kind.mjs'

export const meshWindow = today => dateWindow(today).slice(0, 14)
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value
const digest = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex')
export const answerFingerprint = assignment => digest({ testId: assignment.testId, answers: assignment.answers ?? {} })
const ownerKey = item => [item.familyId, item.childId]

export async function readMeshDay(adapter, date) {
  const schedule = await adapter.getSchedule(date)
  const assignments = await adapter.getAssignments(date)
  if (!Array.isArray(schedule) || !Array.isArray(assignments) || assignments.some(item => item.detailStatus !== 'loaded')) {
    throw Error('incomplete-mesh-day')
  }
  const ids = new Set(schedule.map(item => String(item.id)))
  if (ids.size !== schedule.length || schedule.some(item => item.id == null)
    || assignments.some(item => !ids.has(String(item.sourceItemId)))
    || schedule.some(item => !item.cancelled && String(item.start_at).slice(0, 10) === date
      && (item.homework?.total_count > 0 || item.homework?.descriptions?.length > 0)
      && !assignments.some(assignment => String(assignment.sourceItemId) === String(item.id)))) throw Error('missing-lesson-assignment-coverage')
  return { date, schedule, assignments, complete: true, fetchedAt: new Date().toISOString() }
}

export function buildMeshUnits(owners, today) {
  const dates = meshWindow(today)
  return owners.flatMap(owner => dates.flatMap(date => {
    const snapshot = owner.days?.find(day => day.date === date)
    const base = { familyId: owner.familyId, childId: owner.childId, date }
    if (!snapshot?.complete) return [{ ...base, id: date, kind: 'missing-day', reason: snapshot?.reason ?? owner.reason ?? 'incomplete-source' }]
    const units = [{ ...base, id: date, kind: 'schedule', source: { date, schedule: snapshot.schedule, revision: daySourceRevision(snapshot) } }, { ...base, id: date, kind: 'homework-index', source: { revision: daySourceRevision(snapshot), assignments: snapshot.assignments } }]
    for (const assignment of snapshot.assignments) {
      const entries = assignment.homeworkEntries?.length ? assignment.homeworkEntries
        : (assignment.descriptions ?? []).map((description, index) => ({ id: `${assignment.sourceItemId}-${index}`, description }))
      for (const entry of entries.length ? entries : [{ id: assignment.sourceItemId, description: '' }]) {
        const task = { id: `mesh-${entry.id}`, meshText: entry.description, kind: rawMeshKind(entry.description), sourceOnly: true }
        const notice = classifyMeshNotice(entry.description, { hasTeacherFiles: Boolean(assignment.teacherFiles?.length) })
        units.push({ ...base, id: task.id, kind: 'assignment', source: { assignment, entry },
          route: notice ? { next: 'information-only', steps: ['information-only'], verification: ['both-role-readback'] }
            : taskRoute(task, assignment.subjectName, { decisionContext: { hasTeacherFiles: Boolean(assignment.teacherFiles?.length) } }) })
      }
    }
    return units
  }))
}

/** Existing completed attempts are history; pending work and new submissions remain addressable. */
export function scopeReviewInbox(inbox, since = null) {
  if(inbox?.complete!==true||!Array.isArray(inbox.items))throw Error('incomplete-review-inbox')
  if(since===null)return inbox
  const boundary=Date.parse(since)
  if(!Number.isFinite(boundary))throw Error('invalid-review-baseline')
  const items=inbox.items.filter(item=>item.kind!=='quiz'||item.pendingQuestionIds?.length>0||!Number.isFinite(Date.parse(item.createdAt??''))||Date.parse(item.createdAt)>=boundary)
  return {...inbox,items,scope:{newWorkSince:new Date(boundary).toISOString(),historicalCount:inbox.items.length-items.length,originalCount:inbox.items.length}}
}

export function buildReviewUnits(inbox) {
  if (inbox?.complete !== true || !Array.isArray(inbox.items)) throw Error('incomplete-review-inbox')
  return inbox.items.filter(item => ['student-work', 'quiz'].includes(item.kind)).map(item => ({
    ...item, kind: item.kind, source: item, route: eventTaskRoute(item.kind === 'quiz' ? 'quiz.submitted' : 'upload.confirmed', {...item.routeInput,context:{...item.routeInput?.context,subject:item.routeInput?.context?.subject??item.routeInput?.source?.subject}})
  }))
}

export function buildModeGraph(mode, units, screens = {}) {
  if (!['mesh', 'review'].includes(mode)) throw Error('invalid-sync-mode')
  const seen = new Set()
  return units.map(unit => {
    const identity = [mode, ...ownerKey(unit), unit.date ?? unit.dayDate, unit.kind, unit.id]
    const id = digest([...identity, mode === 'review' ? [unit.planRevision, unit.storageSha256, unit.answerFingerprint] : unit.source ?? unit.reason])
    const key = digest(identity)
    if (seen.has(key)) throw Error('duplicate-source-unit')
    seen.add(key)
    const screen = screens[id]
    const actions=unit.kind==='assignment'?(screen?.actions??unit.route?.subjectPlan?.actions??[]):[]
    const steps = unit.kind === 'missing-day' ? ['source-complete'] : unit.kind === 'schedule' ? ['schedule-readback'] : unit.kind === 'homework-index' ? ['homework-index-readback']
      : unit.kind === 'assignment' ? ['source-coverage', 'screening', ...new Set(actions.map(action => `product:${action.ruleId}`)), 'assignment-readback']
        : ['source-coverage', 'screening', 'review-analysis', 'review-publication', 'review-readback']
    if (screen) unit = { ...unit, screen }

    const nodes=steps.map((step,index)=>({id:`${id}:${index}`,step,dependsOn:index?[`${id}:${index-1}`]:[]}))
    if(unit.kind==='assignment'){
      const screening=nodes.find(node=>node.step==='screening'),products=nodes.filter(node=>node.step.startsWith('product:'))
      for(const node of products){
        node.dependsOn=[screening.id]
        const action=actions.find(action=>node.step===`product:${action.ruleId}`)
        node.presentationBinding=presentationBindingForRule({id:action.ruleId,product:action.product})
        node.presentationContractId=node.presentationBinding.id
      }
      nodes.at(-1).dependsOn=products.length?products.map(node=>node.id):[screening.id]
    }
    return {id,unit,nodes}

  })
}

// Only a verifier invoked by the orchestrator can yield a verified node. A
// blocked or missing result leaves downstream nodes pending, never successful.
export async function auditModeGraph(graph, verify) {
  const results = []
  for (const entry of graph) {
    const states=new Map()
    for (const node of entry.nodes) {
      const ready=node.dependsOn.every(id=>states.get(id)==='verified')
      let evidence = null
      if (ready) {
        try { evidence = await verify(entry.unit, node.step) }
        catch (error) { evidence = { verified: false, reason: String(error.message) } }
      }
      if(evidence?.verified===true&&node.presentationBinding&&!evidence.presentationBindings?.some(binding=>isDeepStrictEqual(binding,node.presentationBinding))){
        evidence={verified:false,reason:'product-presentation-binding-missing',expected:node.presentationBinding}
      }
      const verified = evidence?.verified === true && Boolean(evidence.reference)
      const state=verified?'verified':ready?'blocked':'pending'
      results.push({ ...node, state, evidence })
      states.set(node.id,state)

    }
  }
  return { outcome: results.every(node => node.state === 'verified') ? 'complete' : 'partial', nodes: results }
}


/** Current MESH data is synchronized when unavailable originals have exact, role-paired requests.
 * The expected educational products remain blocked and are never counted as verified.
 */
export function meshSourceDeferred(graph,audit) {
  if(audit?.outcome!=='partial'||!Array.isArray(graph)||!Array.isArray(audit.nodes))return false
  const expected=graph.flatMap(entry=>entry.nodes.map(node=>({entry,node})))
  const actual=new Map(audit.nodes.map(node=>[node.id,node]))
  if(actual.size!==expected.length||audit.nodes.length!==expected.length||new Set(expected.map(({node})=>node.id)).size!==expected.length)return false
  const verified=node=>node?.state==='verified'&&node.evidence?.verified===true&&Boolean(node.evidence.reference)
  const waiting=new Set()
  for(const {entry,node} of expected){
    const result=actual.get(node.id)
    if(verified(result)){if(!node.dependsOn.every(id=>verified(actual.get(id))))return false;continue}
    if(result?.state==='blocked'){
      const proof=result.evidence,source=proof?.sourceRequest
      if(entry.unit.kind!=='assignment'||!node.step.startsWith('product:')||proof?.reason!=='source-awaiting-learner-context'
        ||proof.verified!==false||source?.assignmentId!==entry.unit.id||source.taskId!==entry.unit.id||node.step!==`product:${source.ruleId}`
        ||typeof source.requestId!=='string'||!/^[a-z0-9-]{3,64}$/.test(source.requestId)||!node.dependsOn.every(id=>verified(actual.get(id)))
        ||proof.reference!==`source-request:${source.assignmentId}:${source.ruleId}:${source.requestId}:both-roles`
        ||JSON.stringify(source.roles)!==JSON.stringify(['student','parent'])||source.uploadTarget?.taskId!==entry.unit.id
        ||!isDeepStrictEqual(source.presentation,sourceRequestGraphBinding())
        ||!(source.uploadTarget.unitId===null||typeof source.uploadTarget.unitId==='string'&&/^[a-z][a-z0-9-]*$/.test(source.uploadTarget.unitId)))return false
      waiting.add(node.id)
    }else if(result?.state!=='pending'||entry.unit.kind!=='assignment'||node.step!=='assignment-readback')return false
  }
  return waiting.size>0&&expected.every(({node})=>actual.get(node.id).state!=='pending'
    ||node.dependsOn.some(id=>waiting.has(id))&&node.dependsOn.every(id=>waiting.has(id)||verified(actual.get(id))))
}

/** A verified source request permits refreshing the index from the published role pages. */
export function meshDashboardReady(entries,audit) {
  const products=entries.filter(entry=>entry.unit.kind!=='homework-index')
  const productIds=new Set(products.flatMap(entry=>entry.nodes.map(node=>node.id)))
  const nodes=audit.nodes.filter(node=>productIds.has(node.id))
  const states=new Map(nodes.map(node=>[node.id,node]))
  return products.every(entry=>entry.nodes.every(node=>{
    const result=states.get(node.id)
    return result?.state==='verified'&&result.evidence?.verified===true&&Boolean(result.evidence.reference)
  })) || meshSourceDeferred(products,{outcome:'partial',nodes})
}
