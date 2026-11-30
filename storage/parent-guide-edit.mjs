/** @see ../docs/modules/reviews/method-guided-solutions.md */
import {isDeepStrictEqual} from 'node:util'
import {solutionBlocksErrors,solutionMethodErrors} from '../packages/education-presentation/solution-blocks.mjs'
/** @see ../docs/modules/reviews/adaptive-problem-card.md#presentation-gate */
import {guidePresentationErrors} from '../packages/education-presentation/task-presentation.mjs'
/** A numbered problem keeps its own stable guide under the containing task. */
export function parentGuideTask(page,id){return page?.subjects?.flatMap(s=>(s.tasks??[]).flatMap(t=>[t,...(t.problems??[])])).find(t=>t.id===id)}
/** Replace published fields atomically, preserving independent correction history.
 * Optional source fields absent from the new publication must not retain stale data.
 * @see ../docs/modules/reviews/adaptive-problem-card.md#presentation-gate */
export function guidePublication(value,deleteField){
 const data={guide:deleteField,sourceResearch:deleteField,sourcePlanFingerprint:deleteField,sourceRevision:deleteField,...value}
 return [data,{mergeFields:Object.keys(data)}]
}
/** A full-day publication must not regress an independently corrected closed guide.
 * @see ../docs/modules/synchronization/plan-generation.md#private-guide-fingerprints */
export function assertGuidePublicationRevision(incoming,previous){
 if(!incoming?.guide||!previous?.guide)return
 const next=incoming.guide,old=previous.guide
 if(old.revision>next.revision||old.revision===next.revision&&!isDeepStrictEqual(old,next))throw Error('parent_guide_publication_would_regress')
}
export async function stageGuidePublication({ref,batch,value,deleteField}){
 const previous=await ref.get()
 assertGuidePublicationRevision(value,previous.data())
 if(previous.exists)batch.update(ref,guidePublication(value,deleteField)[0],{lastUpdateTime:previous.updateTime})
 else batch.create(ref,value)
}
// Reserve two container levels for archiving this guide in guideEdits[].guide.
function storable(value,depth=3,arrayItem=false){
 if(!value||typeof value!=='object')return true
 if(depth>20)return false
 if(Array.isArray(value))return !arrayItem&&value.every(v=>storable(v,depth+1,true))
 return Object.values(value).every(v=>storable(v,depth+1,false))
}
export function parentGuideEditErrors(previous,input){
 const old=previous?.guide,next=input?.guide
 if(input?.version!==1||!old||!next||typeof input.reason!=='string'||input.reason.trim().length<20)return ['Нужны существующий ориентир, новый guide и причина коррекции.']
 if(old.revision!==input.expectedGuideRevision||next.revision!==old.revision+1||previous.sourceRevision!==input.sourceRevision)return ['Ревизия ориентира или исходного задания изменилась.']
 if(['kind','presentation','pattern'].some(k=>next[k]!==old[k])||!Array.isArray(next.stages)||!isDeepStrictEqual(next.stages.map(s=>s.id),old.stages.map(s=>s.id)))return ['ID, порядок и вид этапов должны сохраниться.']
 const errors=[...solutionMethodErrors(next.method),...guidePresentationErrors(next)]
 if(!storable(next))errors.push('Guide не помещается в формат Firestore: массивы строк таблицы должны содержать объекты cells; вложенность с историей не больше 20.')
 for(const [i,stage] of next.stages.entries()){
  if(!isDeepStrictEqual(stage.source,old.stages[i].source)||!isDeepStrictEqual(stage.reviewLabels,old.stages[i].reviewLabels))errors.push('Источник и сопоставление проверки должны сохраниться.')
  if(!stage.title?.trim()||stage.title.length>100||!stage.expected?.trim()||stage.expected.length>240||!stage.hintPreview?.trim()&&stage.hintPreview!==old.stages[i].hintPreview||!stage.revealPreview?.trim()&&stage.revealPreview!==old.stages[i].revealPreview)errors.push('Первый уровень этапа должен быть коротким и понятным.')
  errors.push(...solutionBlocksErrors(stage.blocks))
 }
 return errors
}
