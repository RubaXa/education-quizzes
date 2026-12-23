import {presentationBindingForRule} from '../packages/education-presentation/task-presentation.mjs'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifySchedule } from './sync-mode-readback.mjs'
import { describe, expect, it, vi } from 'vitest'
import { auditModeGraph, buildMeshUnits, buildModeGraph, buildReviewUnits, meshWindow, readMeshDay, scopeReviewInbox } from './sync-modes.mjs'

describe('independent sync modes', () => {
  it('uses exactly fourteen dates across year boundary and never reads marks', async () => {
    const days = meshWindow('2026-12-27')
    expect(days).toHaveLength(14)
    expect(days[0]).toBe('2026-12-21')
    expect(days.at(-1)).toBe('2027-01-03')
    const adapter = { getSchedule: vi.fn(async () => []), getAssignments: vi.fn(async () => []), getMarks: vi.fn() }
    const snapshots = await Promise.all(days.map(day => readMeshDay(adapter, day)))
    expect(adapter.getMarks).not.toHaveBeenCalled()
    const graph = buildModeGraph('mesh', buildMeshUnits([{ familyId: 'f', childId: 'c', days: snapshots }], days[0]))
    const audit = await auditModeGraph(graph, async () => ({ verified: true, reference: 'schedule-readback' }))
    expect(audit.outcome).toBe('complete')
    const failed = await auditModeGraph(graph, async unit => ({ verified: unit.date !== days[3], reference: 'schedule-readback' }))
    expect(failed.outcome).toBe('partial')
  })
  it('blocks incomplete days and creates a route for every assignment entry', async () => {
    const today = '2026-12-22', dates = meshWindow(today)
    const owner = { familyId: 'f', childId: 'c', days: [{ date: dates[0], complete: true, schedule: [], assignments: [{
      sourceItemId: '1', detailStatus: 'loaded', subjectName: 'Английский язык', homeworkEntries: [{ id: '2', description: 'Читать текст' }, { id: '3', description: 'Прослушать аудио' }]
    }] }] }
    const units = buildMeshUnits([owner], today)
    expect(units.filter(unit => unit.kind === 'assignment').map(unit => unit.id)).toEqual(['mesh-2', 'mesh-3'])
    const graph = buildModeGraph('mesh', units)
    const audit = await auditModeGraph(graph, async unit => unit.kind === 'missing-day' ? null : { verified: true, reference: 'test', presentationBindings:[presentationBindingForRule({id:'english.reading',product:'source-covered-quiz'})] })
    expect(audit.outcome).toBe('partial')
    expect(audit.nodes.filter(node => node.state === 'blocked')).toHaveLength(13)
  })
  it('freezes all new review inputs, excludes unrelated work and blocks downstream on missing proof', async () => {
    const items = [1, 2, 3].map(id => ({ kind: 'student-work', familyId: 'f', childId: 'c', id: String(id), lane: 'review' }))
    items.push({ kind: 'quiz', familyId: 'f', childId: 'c', id: 'quiz', lane: 'review' }, { kind: 'book', id: 'book' })
    const units = buildReviewUnits({ complete: true, items })
    expect(units).toHaveLength(4)
    const graph = buildModeGraph('review', units)
    const verifier = vi.fn(async (unit, step) => unit.id === '2' && step === 'review-analysis' ? null : { verified: true, reference: 'test' })
    const result = await auditModeGraph(graph, verifier)
    expect(result.outcome).toBe('partial')
    expect(result.nodes.some(node => node.state === 'pending')).toBe(true)
    expect(() => buildReviewUnits({ complete: false, items })).toThrow('incomplete-review-inbox')
  })
})

it('requires matching source revisions in actual student and parent dashboard records', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sync-mode-'))
  try {
    writeFileSync(join(dir, 'day-dashboard-links.json'), JSON.stringify({ student: 's', parent: 'p' }))
    const unit = { familyId: 'f', childId: 'c', date: '2026-12-22', source: { revision: 'expected', schedule: [] } }
    const data = {
      'dayDashboards/s': { familyId: 'f', childId: 'c', kind: 'student', days: [{ date: unit.date, complete: true, sourceRevision: 'expected', schedule: [] }] },
      'dayDashboards/p': { familyId: 'f', childId: 'c', kind: 'parent', days: [{ date: unit.date, complete: true, sourceRevision: 'old', schedule: [] }] },
    }
    const db = { doc: path => ({ get: async () => ({ data: () => data[path] }) }) }
    expect(await verifySchedule(db, unit, dir)).toMatchObject({ verified: false, reason: 'parent-schedule-source-revision-mismatch' })
    data['dayDashboards/p'].days[0].sourceRevision = 'expected'
    expect(await verifySchedule(db, unit, dir)).toMatchObject({ verified: true })
    data['dayDashboards/p'].days[0].schedule = [{ subject: 'Лишний урок' }]
    expect(await verifySchedule(db, unit, dir)).toMatchObject({ verified: false, reason: 'parent-schedule-content-mismatch' })
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

it('keeps new submissions and unresolved work while recording historical closed attempts',()=>{
 const items=[{kind:'quiz',id:'old',createdAt:'2026-11-30T00:00:00Z',pendingQuestionIds:[]},{kind:'quiz',id:'pending',createdAt:'2026-11-30T00:00:00Z',pendingQuestionIds:['q']},{kind:'quiz',id:'new',createdAt:'2026-12-21T00:00:00Z',pendingQuestionIds:[]},{kind:'student-work',id:'photo',createdAt:'2026-11-01T00:00:00Z'}]
 const scoped=scopeReviewInbox({complete:true,items},'2026-12-20T00:00:00+03:00')
 expect(scoped.items.map(x=>x.id)).toEqual(['pending','new','photo'])
 expect(scoped.scope.historicalCount).toBe(1)
})
