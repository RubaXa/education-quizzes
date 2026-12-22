/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { verifyMeshProduct, verifyReviewProduct } from './sync-mode-readback.mjs'
import { studentReviewProjection } from '../storage/review-projection.mjs'
import { taskRoute } from '../sync/task-route.mjs'

const owner = { familyId: 'family', childId: 'child' }
const date = '2026-12-22'
const task = { id: 'mesh-1', title: 'Решить № 1', kind: 'written', status: 'unknown', meshText: 'Решить № 1', detail: 'Решить № 1', instructionStatus: { state: 'reviewed' }, sourceRevision: 1 }
const fake = rows => {
  const doc = path => ({ path, get: async () => ({ data: () => rows[path] }) })
  return { doc, getAll: async (...refs) => Promise.all(refs.map(ref => ref.get())), collection: path => ({ get: async () => ({ docs: Object.entries(rows).filter(([key]) => key.startsWith(`${path}/`)).map(([key, value]) => ({ id: key.slice(path.length + 1), data: () => value })) }) }) }
}
const basePage = { ...owner, schemaVersion: 1, date, targetDate: date, boardToken: 'board', planRevision: 1,
  subjects: [{ id: 'math', tasks: [task] }] }

it('rejects unlinked teacher files and missing written guide in actual role day documents', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sync-product-'))
  try {
    writeFileSync(join(dir, 'day-dashboard-links.json'), JSON.stringify({ student: 'student-board', parent: 'parent-board' }))
    const rows = {
      'dayDashboards/student-board': { ...owner, kind: 'student', days: [{ date, homeworkDayToken: 'student' }] },
      'dayDashboards/parent-board': { ...owner, kind: 'parent', days: [{ date, homeworkDayToken: 'parent' }] },
      'dayPages/student': { ...basePage, kind: 'student' },
      'dayPages/parent': { ...basePage, kind: 'parent', studentToken: 'student' },
    }
    const entry = { id: '1', description: task.meshText }
    const archiveDir = join(dir, 'diary', 'files', date)
    mkdirSync(archiveDir, { recursive: true })
    const url = 'https://school.mos.ru/ej/attachments/files/example.pdf'
    const bytes = 'synthetic original', sha = createHash('sha256').update(bytes).digest('hex')
    writeFileSync(join(archiveDir, 'file.pdf'), bytes)
    writeFileSync(join(archiveDir, 'manifest.json'), JSON.stringify({ example: { sourceItemId: 'lesson', id: 'file-1', url, file: 'file.pdf', sha256: sha } }))
    writeFileSync(join(archiveDir, 'yandex-links.json'), JSON.stringify({ 'file-1': { sha256: sha, publicUrl: 'https://example.test/file' } }))
    const unit = { ...owner, date, id: task.id, source: { assignment: { sourceItemId: 'lesson', homeworkEntries: [entry], teacherFiles: [{ id: 'file-1', url }] }, entry }, route: taskRoute(task, 'math') }
    expect(await verifyMeshProduct(fake(rows), unit, dir)).toMatchObject({ verified: false, reason: 'teacher-file-not-linked' })
    const links = { [task.id]: [{ title: 'Лист', url: 'https://example.test/file', sourceType: 'teacher-attachment', sourceRef: 'mesh-attachment:file-1', sourceSha256: sha }] }
    rows['dayPages/student'].materialLinks = links
    rows['dayPages/parent'].materialLinks = links
    expect(await verifyMeshProduct(fake(rows), unit, dir)).toMatchObject({ verified: false, reason: 'written-source-or-guide-missing' })
    rows['dayTaskGuides/student/items/mesh-1'] = { ...owner, taskId: task.id, sourceRevision: 1, guide: { kind: 'worked-solution', overview: 'Сопоставляем данные упражнения с нужным действием.', stages: [{ id: 'one', title: 'Выбор действия', expected: 'Записать решение по точному условию.', source: { kind: 'mesh', label: 'Запись МЭШ', ref: task.id, excerpt: task.meshText } }] } }
    expect(await verifyMeshProduct(fake(rows), unit, dir)).toMatchObject({ verified: true })
    writeFileSync(join(archiveDir, 'file.pdf'), 'changed')
    expect(await verifyMeshProduct(fake(rows), unit, dir)).toMatchObject({ verified: false, reason: 'teacher-file-original-or-archive-missing' })
    writeFileSync(join(archiveDir, 'file.pdf'), bytes)
    rows['dayPages/parent'].materialLinks = {}
    expect(await verifyMeshProduct(fake(rows), unit, dir)).toMatchObject({ verified: false, reason: 'role-source-links-differ' })
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

it('verifies exact original and context receipt and rejects stale bytes or lost public result', async () => {
  const receipt = { id: 'receipt', purpose: 'context-evidence', type: 'source-material', uploadId: 'photo', title: 'Страница учебника', location: 'страница', summary: 'Материал получен.' }
  const privateReview = { taskId: task.id, date, planRevision: 1, contextEvidence: [receipt] }
  const rows = {
    'dayOwners/student': { ...owner, date },
    'dayPages/student': { ...basePage, kind: 'student' },
    'dayReviewPrivate/student/items/mesh-1': privateReview,
    'dayProgress/student/items/mesh-1': studentReviewProjection(privateReview),
    'dayUploads/student/files/photo': { taskId: task.id, status: 'reviewed', planRevision: 1, storage: { state: 'stored', sha256: 'old-hash' } },
  }
  const unit = { ...owner, kind: 'student-work', id: 'photo', taskId: task.id, dayToken: 'student', dayDate: date, planRevision: 1, storageSha256: 'old-hash' }
  expect(await verifyReviewProduct(fake(rows), unit)).toMatchObject({ verified: true })
  rows['dayUploads/student/files/photo'].storage.sha256 = 'changed'
  expect(await verifyReviewProduct(fake(rows), unit)).toMatchObject({ verified: false, reason: 'upload-not-reviewed-at-frozen-revision' })
  rows['dayUploads/student/files/photo'].storage.sha256 = 'old-hash'
  rows['dayProgress/student/items/mesh-1'] = { ...rows['dayProgress/student/items/mesh-1'], contextEvidence: [] }
  expect(await verifyReviewProduct(fake(rows), unit)).toMatchObject({ verified: false, reason: 'private-public-projection-mismatch' })
})
