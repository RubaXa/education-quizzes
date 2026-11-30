/** @see ../docs/shared/data/firestore.md#integrity-gates */
import { describe, expect, it } from 'vitest'
import { Firestore } from '@google-cloud/firestore'
import { familyMaterialPage } from './material-access.mjs'
import { mergeDayPage } from './merge.mjs'
import { publicPageSubjects } from './public-projection.mjs'
import { assertPublishedPageAligned, sourcePlanFingerprint } from './pipeline-contract.mjs'

describe('legacy teacher page → both-role day publication', () => {
  it('stages a legacy page without optional metadata in strict Firestore, alongside both roles without losing accepted work', () => {
    const db = new Firestore({ projectId: 'demo-material-publication' })
    const batch = db.batch()
    const shared = { state: 'published', url: 'https://example.com/teacher.png', sourceSha256: 'a'.repeat(64) }
    const material = familyMaterialPage({ ref: 'teacher-sheet#1', shared, updatedAt: 'now' })
    expect(() => batch.set(db.doc('families/f/children/c/bookPages/teacher-sheet#1'), material)).not.toThrow()
    expect(material).toMatchObject({ subject: null, sourceRef: null, editionStatus: null, extraction: null })
    const accepted = { id: 'mesh-1', title: 'Прежняя работа', meshText: 'Решить №1', kind: 'written', status: 'verified' }
    const history = { id: 'mesh-2', title: 'История России · §1', meshText: 'Пар.1, читаем. Приносим учебник истории России.',
      detail: 'Пар.1, читаем. Приносим учебник истории России.', kind: 'check', status: 'unknown', sourceOnly: true,
      instructionStatus: { state: 'needs-review' }, materialStatus: { state: 'textbook-page-needed', message: 'Точное издание и страницы §1 пока не установлены.' } }
    const source = { targetDate: '2026-12-01', subjects: [{ id: 'russian', tasks: [{ ...accepted, status: 'unknown', parentGuide: { revision: 2, overview: 'CLOSED-ONLY' } }] }, { id: 'history', tasks: [history] }] }
    for (const kind of ['student', 'parent']) {
      const before = { kind, familyId: 'f', childId: 'c', targetDate: source.targetDate,
        updatedAt: '2026-11-30T07:00:00Z',
        subjects: [{ id: 'russian', tasks: [accepted] }], taskIds: ['mesh-1'],
        evidenceDayTokens: ['earlier-day'], grades: [{ subject: 'Математика', average: 4.5 }] }
      const after = mergeDayPage(before, { ...before, sourcePlanFingerprint: sourcePlanFingerprint(source), subjects: publicPageSubjects(source.subjects) })
      expect(after.subjects[0].tasks[0].status).toBe('verified')
      expect(after.grades).toEqual(before.grades)
      expect(after.evidenceDayTokens).toContain('earlier-day')
      expect(after.subjects[1].tasks[0]).toMatchObject({ id: 'mesh-2', sourceOnly: true, status: 'unknown' })
      expect(() => assertPublishedPageAligned(source, after, kind)).not.toThrow()
      expect(() => batch.set(db.doc(`dayPages/${kind}-day`), after)).not.toThrow()
      expect(JSON.stringify(after)).not.toContain('parentGuide')
      expect(JSON.stringify(after)).not.toContain('CLOSED-ONLY')
    }
    expect(shared).not.toHaveProperty('subject')
  })
  it('preserves explicit metadata and rejects missing provenance rather than silently omitting required fields', () => {
    const shared = { state: 'published', url: 'https://example.com/page.png', sourceSha256: 'a'.repeat(64),
      subject: 'История', sourceRef: 'family-book:1', extraction: { state: 'verified' }, editionStatus: 'confirmed' }
    expect(familyMaterialPage({ ref: 'history#1', shared, updatedAt: 'now' })).toMatchObject(shared)
    expect(() => familyMaterialPage({ ref: 'history#1', shared: { ...shared, sourceSha256: undefined }, updatedAt: 'now' })).toThrow(/provenance/)
  })
})
