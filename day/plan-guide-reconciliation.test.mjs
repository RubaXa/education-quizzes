/** @see ../docs/modules/synchronization/plan-generation.md#private-guide-fingerprints */
import { describe, expect, it } from 'vitest'
import { planGuideReconciliation, hydratePublishedGuides } from './plan-guide-reconciliation.mjs'
import { assertGuidePublicationRevision, stageGuidePublication } from '../storage/parent-guide-edit.mjs'
import { sourcePlanFingerprint } from './pipeline-contract.mjs'
import { publicPageSubjects } from './public-projection.mjs'

const owner = { familyId: 'f', childId: 'c' }
const guide = revision => ({ revision, kind: 'structured-notes', overview: `Объяснение ${revision}`, stages: [{ id: 'one', text: `Текст ${revision}` }] })
function fixture() {
  const source = { targetDate: '2026-12-01', subjects: [{ id: 'history', tasks: [{ id: 'mesh-1', title: '§1', meshText: 'Читать §1', status: 'verified', parentGuide: guide(2) }] }] }
  const old = structuredClone(source); old.subjects[0].tasks[0].parentGuide = guide(1)
  const fingerprint = sourcePlanFingerprint(old)
  const page = { ...owner, targetDate: source.targetDate, sourcePlanFingerprint: fingerprint, subjects: publicPageSubjects(source.subjects), grades: [{ average: 4.5 }], planRevision: 12 }
  const pages = { student: { ...structuredClone(page), kind: 'student' }, parent: { ...structuredClone(page), kind: 'parent' } }
  const records = [{ taskId: 'mesh-1', guide: { ...owner, taskId: 'mesh-1', guide: guide(3), guideEdits: [{ guide: guide(1) }, { guide: guide(2) }] } }]
  return { source, pages, records, owner }
}
describe('explicit reconciliation of already-published private guide edits', () => {
  it('proves the exact old fingerprint from immutable guide history and retains the latest published guide', () => {
    const f = fixture(), before = structuredClone(f)
    const result = planGuideReconciliation(f)
    expect(result.proven).toBe(true)
    expect(result.source.subjects[0].tasks[0].parentGuide).toEqual(guide(3))
    expect(result.fingerprint).toBe(sourcePlanFingerprint(result.source))
    expect(result.previousFingerprint).toBe(f.pages.parent.sourcePlanFingerprint)
    expect(f).toEqual(before)
    const after = Object.fromEntries(Object.entries(f.pages).map(([role, page]) => [role, { ...page, sourcePlanFingerprint: result.fingerprint }]))
    for (const role of ['student', 'parent']) {
      expect(after[role].subjects).toEqual(f.pages[role].subjects)
      expect(after[role].planRevision).toBe(12)
      expect(after[role].grades).toEqual([{ average: 4.5 }])
      expect(JSON.stringify(after[role])).not.toContain('Объяснение')
    }
    expect(planGuideReconciliation({ ...f, source: result.source, pages: after }).changed).toBe(false)
  })
  it('rejects changed assignment text, dates, exercise numbers, attachments, missing history and role/owner mismatch', () => {
    const mutations = [
      f => { f.source.subjects[0].tasks[0].meshText = 'Читать §2' },
      f => { f.source.targetDate = '2026-12-02' },
      f => { f.source.subjects[0].tasks[0].problems = [{ id: 'p2', number: '2' }] },
      f => { f.source.materialLinks = { 'mesh-1': [{ url: 'https://example.com/changed.png' }] } },
      f => { f.records[0].guide.guideEdits = [] },
      f => { f.pages.parent.sourcePlanFingerprint = 'different' },
      f => { f.pages.student.childId = 'other' },
      f => { f.records[0].guide.familyId = 'other' },
      f => { f.records.push({taskId:'research-only',guide:{familyId:'other',childId:'c',taskId:'research-only',sourceResearch:{kind:'teacher'}}}) },
      f => { f.pages.parent.subjects[0].tasks = [] },
    ]
    for (const mutate of mutations) { const f = fixture(); mutate(f); expect(() => planGuideReconciliation(f)).toThrow() }
  })
  it('does not overwrite unpublished newer guides or an unproven same-revision edit', () => {
    const f = fixture(); f.source.subjects[0].tasks[0].parentGuide = guide(4)
    expect(() => planGuideReconciliation(f)).toThrow('guide_plan_unpublished_edit')
    f.source.subjects[0].tasks[0].parentGuide = { ...guide(3), overview: 'Другой текст' }
    expect(() => planGuideReconciliation(f)).toThrow('guide_plan_unpublished_edit')
  })
  it('hydrates only closed guides for explicit full publication; keeps public changes subject to normal gates', () => {
    const f=fixture();f.source.subjects[0].tasks[0].meshText='Читать §2'
    const source=hydratePublishedGuides(f)
    expect(source.subjects[0].tasks[0].parentGuide).toEqual(guide(3))
    expect(source.subjects[0].tasks[0].meshText).toBe('Читать §2')
    expect(() => planGuideReconciliation({...f,source})).toThrow('guide_plan_fingerprint_unproven')
    expect(() => assertGuidePublicationRevision({guide:guide(2)},{guide:guide(3)})).toThrow('would_regress')
    expect(() => assertGuidePublicationRevision({guide:{...guide(3),overview:'Изменение без ревизии'}},{guide:guide(3)})).toThrow('would_regress')
    expect(() => assertGuidePublicationRevision({guide:guide(3)},{guide:guide(3)})).not.toThrow()
  })
  it('uses a write precondition for existing guides and never clears independent correction history', async () => {
    const writes=[]
    const batch={update:(...args)=>writes.push(['update',...args]),create:(...args)=>writes.push(['create',...args])}
    const ref={get:async()=>({exists:true,data:()=>({guide:guide(3),guideEdits:[{guide:guide(2)}]}),updateTime:'version-3'})}
    await stageGuidePublication({ref,batch,value:{guide:guide(3)},deleteField:'DELETE'})
    expect(writes[0][0]).toBe('update')
    expect(writes[0][3]).toEqual({lastUpdateTime:'version-3'})
    expect(writes[0][2]).not.toHaveProperty('guideEdits')
    writes.length=0
    await expect(stageGuidePublication({ref,batch,value:{guide:guide(2)},deleteField:'DELETE'})).rejects.toThrow('would_regress')
    expect(writes).toEqual([])
    const fresh={get:async()=>({exists:false,data:()=>undefined})}
    await stageGuidePublication({ref:fresh,batch,value:{guide:guide(1)},deleteField:'DELETE'})
    expect(writes[0]).toEqual(['create',fresh,{guide:guide(1)}])
  })
})
