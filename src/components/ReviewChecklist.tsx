/** @see ../../docs/decisions/compact-shared-essay-review-2026-11-28.md */
/** @see ../../docs/modules/reviews/literature-essay-grade6.md#checklist */
import {reviewCheckStates} from '../../packages/education-presentation/review-checklist.mjs'
import type {ReviewChecklistData} from '../../packages/education-presentation/review-checklist.mjs'
import './ReviewChecklist.css'
/** Already authorized data only; disclosure never changes a grade. */
export default function ReviewChecklist({data}:{data:ReviewChecklistData}){
 return <section className="edu-review-checklist day-essay-checklist" aria-label={data.title}>
  <h4>{data.title}</h4>
  {data.purpose==='corrections'&&<p className="edu-review-copy">Можно исправить всё сразу и отправить одной загрузкой.</p>}
  {data.items.map(item=><details className="edu-review-detail edu-review-check day-essay-check" key={item.id}>
   <summary aria-label={`${item.label}. ${reviewCheckStates[item.state].label}`}><span className="edu-review-check-icon" aria-hidden="true">{reviewCheckStates[item.state].icon}</span><span>{item.label}</span></summary>
   <div className="edu-review-check-body">
    {item.evidence.map((e,i)=><figure key={i}><blockquote>{e.quote}</blockquote><figcaption>{e.location}</figcaption></figure>)}
    <p>{item.explanation}</p>
    {item.improvement&&<p><b>Попробуй:</b> {item.improvement}</p>}
   </div>
  </details>)}
 </section>
}
