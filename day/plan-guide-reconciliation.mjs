/** @see ../docs/modules/synchronization/plan-generation.md#private-guide-fingerprints */
import { isDeepStrictEqual } from 'node:util'
import { assertPublishedPageAligned, sourcePlanFingerprint } from './pipeline-contract.mjs'

// Historical fingerprints include object order. Replay history with the local
// ordering as well as its stored ordering, without changing fingerprint rules.
function orderedLike(template, value) {
  if (Array.isArray(value)) return value.map((item, index) => orderedLike(template?.[index], item))
  if (!value || typeof value !== 'object') return value
  const result = {}
  for (const key of new Set([...Object.keys(template ?? {}), ...Object.keys(value)])) {
    if (Object.hasOwn(value, key)) result[key] = orderedLike(template?.[key], value[key])
  }
  return result
}

export function hydratePublishedGuides({ source, records, owner }) {
  assertRecordOwners(records, owner)
  const current = structuredClone(source)
  for (const subject of current.subjects) for (const task of subject.tasks ?? []) for (const item of [task, ...(task.problems ?? [])]) {
    const document = records.find(record => record.taskId === item.id)?.guide
    if (!document?.guide) continue
    if (document.familyId !== owner.familyId || document.childId !== owner.childId || document.taskId !== item.id) throw new Error('guide_plan_private_owner_mismatch')
    const old = item.parentGuide, latest = document.guide, history = (document.guideEdits ?? []).map(edit => edit.guide).filter(Boolean)
    if (old && !isDeepStrictEqual(old, latest) && (!Number.isInteger(old.revision) || old.revision >= latest.revision
      || !history.some(guide => isDeepStrictEqual(guide, old)))) throw new Error('guide_plan_unpublished_edit')
    if (item.sourceOnly !== true) item.parentGuide = orderedLike(old, latest)
  }
  return current
}

export function planGuideReconciliation({ source, pages, records, owner, familyAssignments = [], maxCandidates = 65536 }) {
  if (!owner?.familyId || !owner.childId || !source?.subjects || !Array.isArray(records)) throw new Error('guide_plan_invalid')
  assertRecordOwners(records, owner)
  for (const role of ['student', 'parent']) {
    const page = pages?.[role]
    if (page?.kind !== role || page.familyId !== owner.familyId || page.childId !== owner.childId
      || page.targetDate !== source.targetDate || !/^[a-f0-9]{64}$/.test(page.sourcePlanFingerprint ?? '')) throw new Error('guide_plan_owner_or_role_mismatch')
  }
  const previousFingerprint = pages.student.sourcePlanFingerprint
  if (pages.parent.sourcePlanFingerprint !== previousFingerprint) throw new Error('guide_plan_roles_disagree')
  const working = structuredClone(source), current = structuredClone(source), slots = []
  const items = plan => plan.subjects.flatMap(subject => (subject.tasks ?? []).flatMap(task => [task, ...(task.problems ?? [])]))
  const currentItems = new Map(items(current).map(item => [item.id, item]))
  for (const item of items(working)) {
    const document = records.find(record => record.taskId === item.id)?.guide
    if (!item.parentGuide && !document?.guide) continue
    if (!document?.guide || document.familyId !== owner.familyId || document.childId !== owner.childId
      || document.taskId !== item.id) throw new Error('guide_plan_private_owner_mismatch')
    const old = item.parentGuide, latest = document.guide
    const history = (document.guideEdits ?? []).map(edit => edit.guide).filter(Boolean)
    if (old && !isDeepStrictEqual(old, latest) && (!Number.isInteger(old.revision) || old.revision >= latest.revision
      || !history.some(guide => isDeepStrictEqual(guide, old)))) throw new Error('guide_plan_unpublished_edit')
    if (!isDeepStrictEqual(item.sourceResearch, document.sourceResearch)) throw new Error('guide_plan_research_changed')
    currentItems.get(item.id).parentGuide = orderedLike(old, latest)
    const versions = [old, latest, ...history].filter(Boolean)
    const candidates = [...new Map(versions.flatMap(guide => [orderedLike(old, guide), guide])
      .map(guide => [JSON.stringify(guide), guide])).values()]
    if (!old) candidates.push(undefined)
    slots.push({ item, candidates, old })
  }
  const fingerprint = sourcePlanFingerprint(current)
  if (previousFingerprint === fingerprint) {
    for (const role of ['student', 'parent']) assertPublishedPageAligned(current, pages[role], role, familyAssignments)
    return { proven: true, changed: !isDeepStrictEqual(source, current), source: current, fingerprint, previousFingerprint, candidates: 0 }
  }
  let candidates = 0, provenSource = null
  function search(index) {
    if (provenSource || candidates >= maxCandidates) return
    if (index === slots.length) {
      candidates++
      if (sourcePlanFingerprint(working) === previousFingerprint) provenSource = structuredClone(working)
      return
    }
    const slot = slots[index]
    for (const guide of slot.candidates) {
      if (guide) slot.item.parentGuide = guide
      else delete slot.item.parentGuide
      search(index + 1)
      if (provenSource) break
    }
    if (slot.old) slot.item.parentGuide = slot.old
    else delete slot.item.parentGuide
  }
  search(0)
  if (!provenSource) throw new Error('guide_plan_fingerprint_unproven')
  for (const role of ['student', 'parent']) {
    assertPublishedPageAligned(provenSource, pages[role], role, familyAssignments)
    assertPublishedPageAligned(current, { ...pages[role], sourcePlanFingerprint: fingerprint }, role, familyAssignments)
  }
  return { proven: true, changed: true, source: current, fingerprint, previousFingerprint, candidates }
}

function assertRecordOwners(records, owner) {
  for (const record of records) if (record.guide && (record.guide.familyId !== owner.familyId
    || record.guide.childId !== owner.childId || record.guide.taskId !== record.taskId)) throw new Error('guide_plan_private_owner_mismatch')
}
