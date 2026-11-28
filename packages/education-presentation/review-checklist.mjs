/** Short, explicitly authored feedback shared by both role renderers.
 * @see ../../docs/modules/reviews/literature-essay-grade6.md#checklist */
const fields=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k))
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max
export const reviewCheckStates={confirmed:{icon:'✓',label:'Подтверждено'},developing:{icon:'◐',label:'Можно усилить'},'not-met':{icon:'!',label:'Нужно поправить'},unknown:{icon:'?',label:'Пока неясно'},'not-applicable':{icon:'—',label:'Не требуется'}}
export function reviewChecklistValid(c){
 return fields(c,['version','title','items'])&&c.version===1&&text(c.title,64)&&Array.isArray(c.items)&&c.items.length>0&&c.items.length<=16
  &&new Set(c.items.map(i=>i?.id)).size===c.items.length&&c.items.every(i=>fields(i,['id','label','state','explanation','improvement','evidence'])
   &&text(i.id,64)&&text(i.label,64)&&Object.hasOwn(reviewCheckStates,i.state??'')&&text(i.explanation,220)
   &&(i.improvement===undefined||text(i.improvement,160))&&Array.isArray(i.evidence)&&i.evidence.length<=2
   &&(!['confirmed','developing','not-met'].includes(i.state)||i.evidence.length>0)
   &&i.evidence.every(e=>fields(e,['uploadId','location','quote'])&&text(e.uploadId,128)&&text(e.location,180)&&text(e.quote,500)))
}
