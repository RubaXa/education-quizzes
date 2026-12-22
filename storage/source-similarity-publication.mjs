/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { assertDispatchFence } from '../sync/dispatch-fence.mjs'
/** Addressed report publication; immutable work, grade and pupil projection.
 * @see ../docs/modules/reviews/source-similarity.md */
import {compareSources} from './source-similarity.mjs'
import {guidanceFingerprint as hash} from './guidance-correction.mjs'
import {exportQuizParentReview} from './quiz-parent-review.mjs'
import {isActiveFamilyChild} from '../packages/education-runtime/identity.mjs'
const segment=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)
const withoutReport=value=>{const {sourceSimilarity:_report,...rest}=value??{};return rest}
const same=(a,b)=>hash(a)===hash(b)
async function read(db,target,transaction){
 if(!['day','quiz'].includes(target?.kind)||!segment(target.token)||!segment(target.itemId))throw Error('Нужен точный тип работы, день/тест и пункт.')
 const get=async path=>(await (transaction?transaction.get(db.doc(path)):db.doc(path).get())).data()??null
 if(target.kind==='quiz'){
  const data=await exportQuizParentReview(db,{quizToken:target.token,questionId:target.itemId},{transaction})
  if(!['short','long'].includes(data.result.question.kind)||typeof data.result.answer!=='string')throw Error('Сравнивается только собственный письменный ответ, не выбор варианта.')
  const expected={...data.expected,parent:hash(data.parent?.analysis?withoutReport(data.parent):null)}
  return {familyId:data.familyId,childId:data.childId,expected,
   before:data.parent?.sourceSimilarity??null,text:data.result.answer,
   destination:`quizParentReviews/${target.token}/items/${target.itemId}`,
   history:`quizParentReviewPrivate/${target.token}/items/${target.itemId}/similarityHistory`,
   base:{schemaVersion:1,quizToken:target.token,questionId:target.itemId,familyId:data.familyId,childId:data.childId},
  context:{questionId:target.itemId,question:data.result.question,answer:data.result.answer,reviewPoints:data.result.points,submittedAt:data.context.submittedAt}}
 }
 const paths={owner:`dayOwners/${target.token}`,page:`dayPages/${target.token}`,review:`dayReviewPrivate/${target.token}/items/${target.itemId}`,student:`dayProgress/${target.token}/items/${target.itemId}`}
 const values={};for(const [key,path] of Object.entries(paths))values[key]=await get(path)
 const {owner,page,review}=values
 if(!owner?.familyId||!owner.childId||page?.kind!=='student'||page.familyId!==owner.familyId||page.childId!==owner.childId||!review?.status||!values.student)throw Error('Нужен опубликованный разбор письменной работы с подтверждённым владельцем.')
 const family=await get(`families/${owner.familyId}`),child=await get(`families/${owner.familyId}/children/${owner.childId}`)
 if(!isActiveFamilyChild({familyId:owner.familyId,childId:owner.childId,family,child}))throw Error('Владелец недоступен.')
 values.family=family;values.child=child
 return {familyId:owner.familyId,childId:owner.childId,
  expected:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,hash(key==='review'?withoutReport(value):value)])),
  before:review.sourceSimilarity??null,text:null,destination:paths.review,history:`${paths.review}/similarityHistory`,base:{},
  context:Object.fromEntries(['date','planRevision','uploadIds','checkedAt','taskId'].filter(key=>review[key]!==undefined).map(key=>[key,review[key]]))}
}
export async function exportSourceSimilarity(db,target){
 const current=await read(db,target)
 return {schemaVersion:1,target,familyId:current.familyId,childId:current.childId,expected:current.expected,
  expectedReport:hash(current.before),context:current.context,
  input:{contentKind:'prose',learnerText:current.text??'',transcriptionVerified:target.kind==='quiz',coverage:'complete',sources:[],exclusions:[],search:{state:'unavailable',queries:[],checkedAt:new Date().toISOString(),reason:'Источники ещё не сверены.'}}}
}
function plan(packet,current,checkedAt){
 if(packet?.schemaVersion!==1||packet.familyId!==current.familyId||packet.childId!==current.childId||!same(packet.expected,current.expected))throw Error('Работа, оценка, владелец или источник изменились: нужен свежий экспорт.')
 if(current.text!==null&&packet.input?.learnerText!==current.text)throw Error('Расшифровка не совпала с собственным отправленным ответом.')
 const report=compareSources(packet.input,checkedAt)
 const reportId=hash({target:packet.target,work:current.expected,input:packet.input})
 if(current.before?.reportId===reportId)return {unchanged:true,report:current.before,reportId}
 if(packet.expectedReport!==hash(current.before))throw Error('Предыдущая проверка совпадений изменилась: перечитайте экспорт.')
 return {unchanged:false,report:{...report,reportId,context:current.context},reportId}
}
export async function publishSourceSimilarity(db,packet,{apply=false,checkedAt=new Date().toISOString()}={}){
 const current=await read(db,packet.target),prepared=plan(packet,current,checkedAt)
 if(!apply||prepared.unchanged)return {valid:true,applied:false,unchanged:prepared.unchanged,report:prepared.report}
 await db.runTransaction(async transaction=>{
  await assertDispatchFence(db,transaction)
  const fresh=await read(db,packet.target,transaction),next=plan(packet,fresh,checkedAt)
  if(next.unchanged)return
  const history=db.doc(`${fresh.history}/${next.reportId}`),old=await transaction.get(history)
  if(!old.exists)transaction.create(history,{familyId:fresh.familyId,childId:fresh.childId,target:packet.target,input:packet.input,previous:fresh.before,report:next.report})
  transaction.set(db.doc(fresh.destination),{...fresh.base,sourceSimilarity:next.report},{merge:true})
 })
 const readback=await read(db,packet.target)
 if(!same(readback.expected,current.expected)||!same(readback.before,prepared.report))throw Error('Отчёт или сохранность исходного результата не подтвердились обратным чтением.')
 return {valid:true,applied:true,verified:true,gradeChanged:false,learnerChanged:false,report:readback.before}
}
