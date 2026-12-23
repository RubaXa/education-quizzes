import { describe, expect, it } from 'vitest'
import { assertAssignmentLinksExist, assertEvidencePageLinksExist, assertResolvedMaterialLinksExist, assertRoleBoardContinuity, placementIntegrityErrors } from './placement-integrity.mjs'

const a = 'a'.repeat(32), b = 'b'.repeat(32)
const page = () => ({ schemaVersion: 1, kind: 'parent', date: '2026-10-12', targetDate: '2026-10-13', boardToken: 'parent-board', studentToken: 'student', familyId: 'family', childId: 'child', subjects: [{ id: 'history', tasks: [{ id: 'mesh-7', title: 'Читать', kind: 'read', status: 'unknown', testToken: a }] }],
  testPlacements: [{ subjectId: 'history', taskId: 'mesh-7', token: a }], materialLinks: { 'mesh-7': [] }, taskPageRefs: { 'mesh-7': [] } })

function fakeDb(paths) {
  return { doc: (path) => ({ get: async () => ({ exists: path in paths, data: () => paths[path] }) }) }
}
const assignment = (owner = {}) => ({ testId: 'test-1', title: 'Тест', subject: 'История', status: 'open', questions: [{ id: 'q1', prompt: 'Вопрос' }], ...owner })
const boardEntry = { testId: 'test-1' }

describe('целостность опубликованного дня', () => {
  it('останавливает выпуск, если после слияния остались старая и новая привязки к одному заданию', () => {
    const broken = page(); broken.testPlacements.unshift({ subjectId: 'history', taskId: 'mesh-7', token: b })
    expect(placementIntegrityErrors(broken).join(' ')).toMatch(/Два теста привязаны|не совпадает/)
  })
  it('останавливает выпуск при ссылке на отсутствующий документ теста', async () => {
    const db = fakeDb({ [`dashboard/parent-board/assignments/${a}`]: boardEntry })
    await expect(assertAssignmentLinksExist(db, page())).rejects.toThrow(/отсутствует/)
  })
  it('останавливает выпуск при чужой семейной связи', async () => {
    const db = fakeDb({ [`assignments/${a}`]: assignment({ familyId: 'other', childId: 'child' }), [`dashboard/parent-board/assignments/${a}`]: boardEntry })
    await expect(assertAssignmentLinksExist(db, page())).rejects.toThrow(/другой семьёй/)
  })
  it('принимает согласованные узлы и legacy-тест без поля семьи', async () => {
    const db = fakeDb({ [`assignments/${a}`]: assignment(), [`dashboard/parent-board/assignments/${a}`]: boardEntry })
    await expect(assertAssignmentLinksExist(db, page())).resolves.toBeUndefined()
  })
  it('разрешает архивные ссылки, но требует страницу для активного задания с textbook-page-linked', () => {
    const archived = page(); archived.materialLinks['mesh-old'] = []
    expect(placementIntegrityErrors(archived)).toEqual([])
    archived.subjects[0].tasks[0].materialStatus = { state: 'textbook-page-linked' }
    expect(placementIntegrityErrors(archived).join(' ')).toMatch(/нет заявленной страницы/)
  })
})

it('keeps the external platform task separate from its optional supplementary test', () => {
 const p=page();const task=p.subjects[0].tasks[0];delete task.testToken;task.kind='check';task.outputKind='platform-result'
 p.testPlacements=[{token:a,subjectId:'history',relatedTaskId:task.id,optional:true}]
 expect(placementIntegrityErrors(p)).toEqual([])
 expect(placementIntegrityErrors({...p,testPlacements:[{...p.testPlacements[0],optional:false}]}).some(e=>e.includes('optional'))).toBe(true)
 expect(placementIntegrityErrors({...p,testPlacements:[{...p.testPlacements[0],relatedTaskId:'missing'}]}).some(e=>e.includes('optional'))).toBe(true)
})

it('preserves legacy relatedTaskId as a topical reference, without turning it into a platform self-check', () => {
 const p=page();delete p.subjects[0].tasks[0].testToken;p.subjects[0].tasks[0].kind='written'
 p.testPlacements=[{token:a,subjectId:'history',relatedTaskId:'mesh-7'}]
 expect(placementIntegrityErrors(p)).toEqual([])
})


it('checks the active boards against the most recent owned day before a scoped publication',async()=>{
 const owner={familyId:'family',childId:'child'},links={'2026-12-20':{student:'student',parent:'parent'}}
 const db=fakeDb({'dayPages/student':{...owner,kind:'student',boardToken:a},'dayPages/parent':{...owner,kind:'parent',boardToken:b}})
 await expect(assertRoleBoardContinuity(db,links,owner,{student:a,parent:b})).resolves.toBeUndefined()
 await expect(assertRoleBoardContinuity(db,links,owner,{student:'c'.repeat(32),parent:b})).rejects.toThrow('другой ролевой список')
 await expect(assertRoleBoardContinuity(db,links,owner,{student:a})).rejects.toThrow('Ролевой список не подтверждён')
})


it('requires actual owned pages and permits only explicit scoped bootstrap',async()=>{
 const owner={familyId:'family',childId:'child'},links={'2026-12-20':{student:'student',parent:'parent'}},tokens={student:a,parent:b}
 await expect(assertRoleBoardContinuity(fakeDb({}),{},owner,tokens)).rejects.toThrow('Не найден опубликованный день')
 await expect(assertRoleBoardContinuity(fakeDb({}),links,owner,tokens)).rejects.toThrow('Не найден опубликованный день')
 const foreign=fakeDb({'dayPages/student':{...owner,familyId:'other',kind:'student',boardToken:a},'dayPages/parent':{...owner,familyId:'other',kind:'parent',boardToken:b}})
 await expect(assertRoleBoardContinuity(foreign,links,owner,tokens)).rejects.toThrow('Не найден опубликованный день')
 await expect(assertRoleBoardContinuity(fakeDb({}),{},owner,tokens,{allowBootstrap:true})).resolves.toBeUndefined()
})

it('requires the owner index to agree with the current parent and student test',async()=>{
 const owner={familyId:'family',childId:'child'},links={'2026-12-20':{student:'student',parent:'parent'}}
 const ownerToken='o'.repeat(32),entry={testId:'t',previewToken:'preview'}
 const docs={'dayPages/student':{...owner,kind:'student',boardToken:a},'dayPages/parent':{...owner,kind:'parent',boardToken:b},'assignments/q':{...owner,testId:'t'},[`dashboard/${a}/assignments/q`]:entry}
 const db={...fakeDb(docs),collection:()=>({orderBy:()=>({limit:()=>({get:async()=>({empty:false,docs:[{id:'q',data:()=>entry}]})})})})}
 await expect(assertRoleBoardContinuity(db,links,owner,{student:a,parent:b,owner:ownerToken})).rejects.toThrow('не совпадает')
 docs[`dashboard/${ownerToken}/assignments/q`]=entry
 await expect(assertRoleBoardContinuity(db,links,owner,{student:a,parent:b,owner:ownerToken})).resolves.toBeUndefined()
})

 it('rejects absent and foreign historical pages and accepts a student page staged in the same batch', async () => {
  const current = {...page(), evidenceDayTokens: [a]}
  const linked = {kind: 'student', familyId: 'family', childId: 'child'}
  await expect(assertEvidencePageLinksExist(fakeDb({}), current)).rejects.toThrow('отсутствует')
  await expect(assertEvidencePageLinksExist(fakeDb({[`dayPages/${a}`]: {...linked, childId: 'other'}}), current)).rejects.toThrow('другой семье')
  await expect(assertEvidencePageLinksExist(fakeDb({[`dayPages/${a}`]: linked}), current)).rejects.toThrow('Владелец')
  await expect(assertEvidencePageLinksExist(fakeDb({[`dayPages/${a}`]: linked, [`dayOwners/${a}`]: linked}), current)).resolves.toBeUndefined()
  await expect(assertEvidencePageLinksExist(fakeDb({}), current, {[a]: linked})).resolves.toBeUndefined()
})

it('binds both received originals when a resolved request continues into another day',async()=>{
 const current={...page(),canonicalToken:'student',evidenceDayTokens:['student'],subjects:[{id:'history',tasks:[{id:'mesh-7',materialRequest:{state:'resolved',uploadIds:['old','new'],presentation:{continuation:{dayToken:'later',taskId:'mesh-8'}}}}]}]}
 const target={familyId:'family',childId:'child',kind:'student',subjects:[{id:'history',tasks:[{id:'mesh-8'}]}]}
 const upload=taskId=>({taskId,status:'reviewed',storage:{state:'stored',sha256:'a'.repeat(64)}})
 const docs={'dayPages/later':target,'dayOwners/later':{familyId:'family',childId:'child'},'dayUploads/student/files/old':upload('mesh-7'),'dayUploads/later/files/new':upload('mesh-8')}
 await expect(assertResolvedMaterialLinksExist(fakeDb(docs),current)).resolves.toBeUndefined()
 await expect(assertResolvedMaterialLinksExist(fakeDb({...docs,'dayUploads/later/files/new':upload('foreign')}),current)).rejects.toThrow('Исходный файл')
 await expect(assertResolvedMaterialLinksExist(fakeDb({...docs,'dayOwners/later':{familyId:'foreign',childId:'child'}}),current)).rejects.toThrow('неподтверждённое')
})
