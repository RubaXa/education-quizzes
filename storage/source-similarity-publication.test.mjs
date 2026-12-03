import {expect,it} from 'vitest'
import {exportSourceSimilarity,publishSourceSimilarity} from './source-similarity-publication.mjs'
function fixture(kind='quiz'){
 const text='Один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать'
 const rows=new Map(Object.entries({'families/f':{active:true},'families/f/children/c':{active:true},'assignments/q':{familyId:'f',childId:'c',testId:'test',status:'submitted',submittedAt:100,questions:[{id:'a',kind:'short',prompt:'Объясни смысл.',points:1}],answers:{a:text}},'answerKeys/q':{entries:{a:{correct:text}}},'reviews/q':{entries:{a:{points:1,explanation:'Принято по смыслу.'}}},'dayOwners/d':{familyId:'f',childId:'c'},'dayPages/d':{familyId:'f',childId:'c',kind:'student',planRevision:1},'dayReviewPrivate/d/items/t':{taskId:'t',status:'verified',checkedAt:123,uploadIds:['photo'],planRevision:1},'dayProgress/d/items/t':{taskId:'t',status:'verified',checkedAt:123}}))
 const snapshot=path=>({exists:rows.has(path),data:()=>structuredClone(rows.get(path))}),writes=[]
 const db={doc:path=>({path,get:async()=>snapshot(path)}),runTransaction:async fn=>fn({get:async ref=>snapshot(ref.path),create:(ref,value)=>{if(rows.has(ref.path))throw Error('exists');rows.set(ref.path,structuredClone(value));writes.push(ref.path)},set:(ref,value,options)=>{rows.set(ref.path,structuredClone(options?.merge?{...rows.get(ref.path),...value}:value));writes.push(ref.path)}})}
 const target=kind==='quiz'?{kind,token:'q',itemId:'a'}:{kind,token:'d',itemId:'t'}
 return {db,rows,writes,text,target}
}
async function packet(f){const p=await exportSourceSimilarity(f.db,f.target);p.input={contentKind:'prose',learnerText:f.text,transcriptionVerified:true,coverage:'complete',exclusions:[],sources:[{id:'book',kind:'textbook',title:'Условный учебник',ref:'book:10',text:f.text,verified:true,checkedAt:'2026-12-03T14:00:00Z'}],search:{state:'performed',queries:['Обезличенная проверочная фраза'],checkedAt:'2026-12-03T14:00:00Z'}};return p}
it('keeps grades, pupil data, parent analysis and history untouched; repeats are idempotent',async()=>{
 for(const kind of ['quiz','day']){
  const f=fixture(kind),p=await packet(f),before=structuredClone([...f.rows])
  expect(await publishSourceSimilarity(f.db,p)).toMatchObject({valid:true,applied:false});expect(f.writes).toHaveLength(0)
  expect(await publishSourceSimilarity(f.db,p,{apply:true})).toMatchObject({verified:true,gradeChanged:false,learnerChanged:false,report:{percentage:100}})
  for(const [path,value] of before){if(kind==='day'&&path==='dayReviewPrivate/d/items/t'){const {sourceSimilarity,...rest}=f.rows.get(path);expect(rest).toEqual(value);expect(sourceSimilarity.percentage).toBe(100)}else expect(f.rows.get(path)).toEqual(value)}
  const count=f.writes.length;expect(await publishSourceSimilarity(f.db,p,{apply:true})).toMatchObject({unchanged:true});expect(f.writes).toHaveLength(count)
 }
})
it('rejects a changed answer, review, owner or invented quiz transcription',async()=>{
 for(const change of ['answer','grade','owner','transcription']){
  const f=fixture(),p=await packet(f)
  if(change==='answer')f.rows.get('assignments/q').answers.a='Другая запись'
  if(change==='grade')f.rows.get('reviews/q').entries.a.points=0
  if(change==='owner')p.familyId='other'
  if(change==='transcription')p.input.learnerText='Подменённая расшифровка'
  await expect(publishSourceSimilarity(f.db,p,{apply:true})).rejects.toThrow();expect(f.writes).toHaveLength(0)
 }
})
it('does not make a stale parent solution current when attaching a fresh comparison',async()=>{
 const f=fixture();f.rows.set('quizParentReviews/q/items/a',{schemaVersion:1,quizToken:'q',questionId:'a',familyId:'f',childId:'c',context:{answer:'Старая попытка'},analysis:{answer:'Старое решение'}})
 const before=structuredClone(f.rows.get('quizParentReviews/q/items/a')),p=await packet(f)
 await publishSourceSimilarity(f.db,p,{apply:true})
 expect(f.rows.get('quizParentReviews/q/items/a').context).toEqual(before.context)
 expect(f.rows.get('quizParentReviews/q/items/a').analysis).toEqual(before.analysis)
 expect(f.rows.get('quizParentReviews/q/items/a').sourceSimilarity.learnerText).toBe(f.text)
})
