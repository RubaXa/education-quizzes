/** @see ../docs/modules/synchronization/plan-generation.md#private-guide-fingerprints */
import { describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { main } from './reconcile-plan-guides.mjs'
import { sourcePlanFingerprint } from '../day/pipeline-contract.mjs'
import { publicPageSubjects } from '../day/public-projection.mjs'

describe('guide fingerprint repair CLI integration', () => {
  it('commits both roles and closed fingerprints together, preserves pupil collections/history, supports dry run and safe replay', async () => {
    const root = mkdtempSync(join(tmpdir(), 'guide-plan-')), local = join(root, '.local')
    mkdirSync(local)
    const owner = { familyId: 'f', childId: 'c' }, date = '2026-11-30'
    const first = { revision: 1, overview: 'Начало' }, latest = { revision: 2, overview: 'Уточнение' }
    const source = { targetDate: '2026-12-01', subjects: [{ id: 'history', tasks: [{ id: 'mesh-1', meshText: 'Читать §1', parentGuide: first }] }] }
    const sourcePath = join(local, `day-source-${date}.json`)
    writeFileSync(sourcePath, JSON.stringify(source)); writeFileSync(join(local, 'day-links.json'), JSON.stringify({ [date]: { student: 's', parent: 'p' } }))
    writeFileSync(join(local, 'family-access.json'), JSON.stringify({ legacyDayOwner: owner }))
    const fp = sourcePlanFingerprint(source)
    const page = { ...owner, date, targetDate: source.targetDate, subjects: publicPageSubjects(source.subjects), sourcePlanFingerprint: fp, planRevision: 9, grades: [{ average: 4.5 }] }
    const data = new Map([
      ['dayOwners/s', owner], ['dayPages/s', { ...page, kind: 'student' }], ['dayPages/p', { ...page, kind: 'parent' }],
      ['dayTaskGuides/s/items/mesh-1', { ...owner, taskId: 'mesh-1', guide: latest, guideEdits: [{ guide: first }], sourcePlanFingerprint: fp }],
      ['dayProgress/s/items/mesh-1', { status: 'verified', attempts: [1, 2] }], ['assignments/test', { answers: { q1: 'x' } }],
    ])
    const original = structuredClone(data), writes = []
    const snapshot = ref => ({ exists: data.has(ref.path), data: () => structuredClone(data.get(ref.path)) })
    const db = { doc: path => ({ path }), getAll: async (...refs) => refs.map(snapshot),
      runTransaction: async callback => {
        const pending = []
        const result = await callback({ getAll: async (...refs) => refs.map(snapshot), update: (ref, patch) => pending.push([ref.path, patch]) })
        for (const [path, patch] of pending) { writes.push(path); data.set(path, { ...data.get(path), ...patch }) }
        return result
      } }
    const deps = { root, db, keepOpen: true, noReceipt: true, write() {} }
    try {
      await main([date, '--dry-run'], deps)
      expect(writes).toEqual([]); expect(JSON.parse(readFileSync(sourcePath, 'utf8'))).toEqual(source)
      await main([date, '--apply'], deps)
      expect(writes.sort()).toEqual(['dayPages/p', 'dayPages/s', 'dayTaskGuides/s/items/mesh-1'])
      expect(data.get('dayProgress/s/items/mesh-1')).toEqual(original.get('dayProgress/s/items/mesh-1'))
      expect(data.get('assignments/test')).toEqual(original.get('assignments/test'))
      expect(data.get('dayTaskGuides/s/items/mesh-1').guideEdits).toEqual([{ guide: first }])
      const nextSource = JSON.parse(readFileSync(sourcePath, 'utf8'))
      expect(nextSource.subjects[0].tasks[0].parentGuide).toEqual(latest)
      for (const role of ['s', 'p']) {
        const after = data.get(`dayPages/${role}`)
        expect(after.sourcePlanFingerprint).toBe(sourcePlanFingerprint(nextSource))
        expect(after.subjects).toEqual(page.subjects); expect(after.grades).toEqual(page.grades)
        expect(after.planRevision).toBe(9); expect(JSON.stringify(after)).not.toContain('Уточнение')
      }
      writes.length = 0
      await main([date, '--apply'], deps)
      expect(writes).toEqual([])
      nextSource.subjects[0].tasks[0].title='Изменение для отдельного полного выпуска'
      writeFileSync(sourcePath,JSON.stringify(nextSource))
      const hydrated=await main([date,'--hydrate-for-publication','--apply'],deps)
      expect(hydrated[0]).toMatchObject({proven:false,publicationStillRequired:true})
      expect(writes).toEqual([])
      expect(data.get('dayPages/s').sourcePlanFingerprint).not.toBe(sourcePlanFingerprint(nextSource))
    } finally { rmSync(root, { recursive: true, force: true }) }
  })
})
