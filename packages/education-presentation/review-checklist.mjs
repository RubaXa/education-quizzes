/** @see ../../docs/decisions/complete-review-corrections-2026-12-03.md */
/** Short, explicitly authored feedback shared by both role renderers.
 * @see ../../docs/modules/reviews/literature-essay-grade6.md#checklist */
const fields=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k))
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max
export const reviewCheckStates={confirmed:{icon:'✓',label:'Подтверждено'},developing:{icon:'◐',label:'Можно усилить'},'not-met':{icon:'!',label:'Нужно поправить'},unknown:{icon:'?',label:'Пока неясно'},'not-applicable':{icon:'—',label:'Не требуется'}}
export function reviewChecklistValid(c){
 return fields(c,['version','title','purpose','items'])&&c.version===1&&(c.purpose===undefined||c.purpose==='corrections')&&text(c.title,64)&&Array.isArray(c.items)&&c.items.length>0&&c.items.length<=(c.purpose==='corrections'?64:16)
  &&new Set(c.items.map(i=>i?.id)).size===c.items.length&&c.items.every(i=>fields(i,['id','label','state','explanation','improvement','evidence'])
   &&text(i.id,64)&&text(i.label,64)&&Object.hasOwn(reviewCheckStates,i.state??'')&&text(i.explanation,220)
   &&(i.improvement===undefined||text(i.improvement,160))&&Array.isArray(i.evidence)&&i.evidence.length<=2
   &&(!['confirmed','developing','not-met'].includes(i.state)||i.evidence.length>0)
   &&i.evidence.every(e=>fields(e,['uploadId','location','quote'])&&text(e.uploadId,128)&&text(e.location,180)&&text(e.quote,500)))
}

/** The complete, explicitly authored list; never derive new errors or copy a key. */
export function reviewCorrectionSummary(c){
 if(c?.purpose!=='corrections'||!reviewChecklistValid(c))return undefined
 const open=c.items.filter(i=>!['confirmed','not-applicable'].includes(i.state)).length
 return [`Осталось: ${open}`, ...c.items.map(i=>`${reviewCheckStates[i.state].icon} ${i.label}`)].join('\n')
}

/** Same-attempt corrections may cite a previously reviewed page, not a foreign upload or a guide. */
export function reviewChecklistEvidenceValid(checklist,review){
 const attempts=[review,...(review?.history??[])]
 return checklist.items.every(item=>item.evidence.every(e=>attempts.some(r=>
  r.uploadIds?.includes(e.uploadId)&&(
   r.studentFeedback?.presentation?.sheet?.blocks?.some(b=>b.uploadId===e.uploadId&&b.parts.map(p=>p.text).join('').includes(e.quote))
   ||checklist.purpose==='corrections'&&[
    ...(r.studentFeedback?.steps??[]).map(s=>({uploadId:s.uploadId,text:s.observation})),
    ...(r.criteriaChecks??[]).map(s=>({uploadId:s.uploadId,text:s.observation}))
   ].some(s=>s.uploadId===e.uploadId&&typeof s.text==='string'&&s.text.includes(e.quote))
  ))))
}
