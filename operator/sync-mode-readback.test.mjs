/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { createModeVerifier, verifyMeshProduct, verifyReviewProduct } from './sync-mode-readback.mjs'
import { studentReviewProjection } from '../storage/review-projection.mjs'
import { taskRoute } from '../sync/task-route.mjs'
import { mixedEntryActions } from '../day/mixed-assignment.mjs'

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
  const verifier=createModeVerifier(fake(rows),'review',{},'.')
  expect(await verifier({...unit,screen:{purpose:'work'}},'review-analysis')).toMatchObject({verified:false,reason:'received-work-review-missing'})
  rows['dayUploads/student/files/photo'].storage.sha256 = 'changed'
  expect(await verifyReviewProduct(fake(rows), unit)).toMatchObject({ verified: false, reason: 'upload-not-reviewed-at-frozen-revision' })
  rows['dayUploads/student/files/photo'].storage.sha256 = 'old-hash'
  rows['dayProgress/student/items/mesh-1'] = { ...rows['dayProgress/student/items/mesh-1'], contextEvidence: [] }
  expect(await verifyReviewProduct(fake(rows), unit)).toMatchObject({ verified: false, reason: 'private-public-projection-mismatch' })
})

it('reports an exact open learner source request in both roles as waiting for evidence',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sync-source-request-'))
 try{
  writeFileSync(join(dir,'day-dashboard-links.json'),JSON.stringify({student:'student-board',parent:'parent-board'}))
  const request={id:'request-notes',state:'open',question:'Какие записи нужно повторить?',photoPrompt:'Покажи страницы конспекта с заголовками.',presentation:{version:1,available:['Запись МЭШ'],missing:['Назначенные записи конспекта'],reason:'Тема не указана в МЭШ.',action:'Покажи нужные страницы.',checkedAt:'2026-12-22T10:00:00Z',checkedSources:['Полный снимок МЭШ']}}
  const note={...task,kind:'check',title:'Повторение',meshText:'Повторить конспект',detail:'Повторить конспект',sourceOnly:true,instructionStatus:{state:'needs-review'},assessmentIntent:{state:'needs-topic'},materialRequest:request,materialStatus:{state:'textbook-page-needed',message:'Нужен конспект'}}
  const rows={'dayDashboards/student-board':{...owner,kind:'student',days:[{date,homeworkDayToken:'student'}]},'dayDashboards/parent-board':{...owner,kind:'parent',days:[{date,homeworkDayToken:'parent'}]},'dayPages/student':{...basePage,kind:'student',subjects:[{id:'history',tasks:[note]}]},'dayPages/parent':{...basePage,kind:'parent',studentToken:'student',subjects:[{id:'history',tasks:[structuredClone(note)]}]}}
  const entry={id:'1',description:note.meshText},unit={...owner,date,id:note.id,source:{assignment:{homeworkEntries:[entry],teacherFiles:[]},entry},route:taskRoute(note,'history')}
  expect(await verifyMeshProduct(fake(rows),unit,dir,'history.reading')).toMatchObject({verified:false,reason:'source-awaiting-learner-context'})
  delete rows['dayPages/parent'].subjects[0].tasks[0].materialRequest
  expect(await verifyMeshProduct(fake(rows),unit,dir,'history.reading')).toMatchObject({verified:false,reason:'instruction-not-reviewed'})
 }finally{rmSync(dir,{recursive:true,force:true})}
})


it('never uses a source request from one split child to defer another product',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sync-split-source-'))
 try{
  writeFileSync(join(dir,'day-dashboard-links.json'),JSON.stringify({student:'student-board',parent:'parent-board'}))
  const raw='упр.4(пис),упр.6(повторить правило) стр.31',entry={id:'123',description:raw}
  const children=mixedEntryActions(entry).map(child=>({...task,id:`mesh-${child.id}`,meshText:child.description,detail:child.description,kind:'check',sourceOnly:true,instructionStatus:{state:'needs-review'},materialStatus:{state:'textbook-page-needed',message:'Нужен оригинал.'}}))
  children[0].assessmentIntent={state:'needs-topic'}
  children[0].materialRequest={id:'source-one',state:'open',question:'Покажи первую страницу задания.',photoPrompt:'Нужна фотография первой страницы.',presentation:{version:1,available:['Запись МЭШ'],missing:['Первая страница'],reason:'Пока не найден оригинал.',action:'Покажи первую страницу.',checkedAt:'2026-12-22T10:00:00Z',checkedSources:['МЭШ']}}
  const alias={kind:'split',id:'mesh-123',subjectId:'history',rawText:raw,actionIds:children.map(x=>x.id),targetTaskId:children[0].id,reason:'Два действия'}
  const page={...basePage,subjects:[{id:'history',tasks:children}],sourceOnlyEntries:[alias]}
  const rows={'dayDashboards/student-board':{...owner,kind:'student',days:[{date,homeworkDayToken:'student'}]},'dayDashboards/parent-board':{...owner,kind:'parent',days:[{date,homeworkDayToken:'parent'}]},'dayPages/student':{...page,kind:'student'},'dayPages/parent':{...structuredClone(page),kind:'parent',studentToken:'student'}}
  const unit={...owner,date,id:'mesh-123',source:{assignment:{homeworkEntries:[entry],teacherFiles:[]},entry},route:taskRoute({...task,meshText:raw},'history')}
  expect(await verifyMeshProduct(fake(rows),unit,dir,'history.reading')).toMatchObject({verified:false,reason:'instruction-not-reviewed'})
 }finally{rmSync(dir,{recursive:true,force:true})}
})

it('keeps the previous lesson and CDZ independent through screening and published role readback',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mixed-lesson-'))
 try{
  writeFileSync(join(dir,'day-dashboard-links.json'),JSON.stringify({student:'student-board',parent:'parent-board'}))
  const request={id:'request-notes',state:'open',question:'Какие записи нужно повторить?',photoPrompt:'Покажи страницы конспекта с заголовками.',presentation:{version:1,available:['Запись МЭШ'],missing:['Назначенные записи конспекта'],reason:'Тема не указана в МЭШ.',action:'Покажи нужные страницы.',checkedAt:'2026-12-22T10:00:00Z',checkedSources:['Полный снимок МЭШ']}}
  const meshText='задание прошлого урока + сделать ЦДЗ'
  const note={...task,kind:'check',meshText,detail:meshText,outputKind:'platform-result',submission:{buttonLabel:'Загрузить'},
   materialRequest:request,assessmentIntent:{state:'needs-review'},
   repetition:{version:1,lessonDate:'2026-12-18',historyAsOf:date,historyRef:'mesh:english',taskIds:['prior'],parts:[
    {id:'read',kind:'reading',topic:'Урок 3',materialRef:'book:62',materialState:'ready'},
    {id:'workbook',kind:'written',topic:'Тетрадь',materialRef:'book:wb',materialState:'missing'}]}}
  const rows={'dayDashboards/student-board':{...owner,kind:'student',days:[{date,homeworkDayToken:'student'}]},'dayDashboards/parent-board':{...owner,kind:'parent',days:[{date,homeworkDayToken:'parent'}]},'dayPages/student':{...basePage,kind:'student',subjects:[{id:'english',tasks:[note]}]},'dayPages/parent':{...basePage,kind:'parent',studentToken:'student',subjects:[{id:'english',tasks:[structuredClone(note)]}]}}
  const entry={id:'1',description:meshText}
  const unit={...owner,date,id:task.id,source:{assignment:{homeworkEntries:[entry],teacherFiles:[]},entry},route:taskRoute(note,'english')}
  const read=rule=>verifyMeshProduct(fake(rows),unit,dir,rule)
  const platform=await read('common.platform')
  const repetition=await read('common.repetition')
  expect(platform).toMatchObject({verified:true})
  expect(repetition).toMatchObject({verified:false,reason:'source-awaiting-learner-context',sourceRequest:{ruleId:'common.repetition',roles:['student','parent']}})
  const other=rows['dayPages/parent'].subjects[0].tasks[0]
  delete other.materialRequest
  expect((await read('common.repetition')).verified).toBe(false)
  expect((await read('common.repetition')).reason).not.toBe('source-awaiting-learner-context')
  other.materialRequest=request
  const items=[
   {title:'Повторение',kind:'written',sourceRefs:[task.id],instructions:['Повтори материал урока.'],id:'book',original:'задание прошлого урока',materialRequestId:request.id},
   {id:'cdz',title:'ЦДЗ',kind:'written',sourceRefs:[task.id],instructions:['Выполни ЦДЗ в МЭШ.'],original:'сделать ЦДЗ'}]
  note.assignmentUnits=other.assignmentUnits={version:1,sourceText:meshText,items}
  expect(await read('common.repetition')).toMatchObject({sourceRequest:{uploadTarget:{unitId:'book'}}})
  delete items[0].materialRequestId
  items[1].materialRequestId=request.id
  expect((await read('common.repetition')).reason).toBe('missing-repetition-material-request')
  delete note.assignmentUnits
  delete other.assignmentUnits
  delete note.submission
  expect((await read('common.platform')).verified).toBe(false)
  note.submission={buttonLabel:'Загрузить'}
  note.repetition.parts[1].materialState='ready'
  other.repetition=structuredClone(note.repetition)
  expect((await read('common.repetition')).reason).toBe('missing-test:common.repetition')
 }finally{rmSync(dir,{recursive:true,force:true})}
})
