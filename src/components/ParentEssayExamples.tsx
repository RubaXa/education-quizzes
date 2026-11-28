/** @see ../../docs/decisions/compact-shared-essay-review-2026-11-28.md */
/** @see ../../docs/decisions/literature-essay-examples-2026-11-28.md */
/** @see ../../docs/modules/reviews/literature-essay-grade6.md */
import type {EssayGuide,EssayStructure} from '../../packages/education-presentation/literature-essay.mjs'
import {literatureEssayProfile,essaySourceUrl} from '../../packages/education-presentation/literature-essay.mjs'
import './ParentEssayExamples.css'
import ReviewChecklist from './ReviewChecklist'

function Structure({parts}:{parts:EssayStructure}){
 return <ol className="day-essay-structure">{parts.map((part,i)=><li key={i}><strong>{part.label}</strong><p>{part.description}</p></li>)}</ol>
}
/** Render only inside the role-protected parent guide; never pass to a pupil. */
export default function ParentEssayExamples({guide}:{guide:EssayGuide}){
 return <section className="day-essay-guide" aria-label="Сочинение · ориентир для родителя">
  {guide.checks&&<ReviewChecklist data={{version:1,title:'О сочинении',items:guide.checks.map(c=>({id:c.id,label:c.label,state:c.state,explanation:c.reason,improvement:c.improvement,evidence:c.evidence}))}}/>}
  {!guide.checks&&<details className="edu-review-detail"><summary>Ожидания · 6 класс</summary>
   <p><strong>{literatureEssayProfile.genres[guide.genre].title}.</strong> {guide.genreReason}</p>
   <dl>{guide.expectations.map(item=><div key={item.id}><dt>{item.label} <small>{item.state==='confirmed'?'Подтверждено':item.state==='developing'?'Можно усилить':'Пока неизвестно'}</small></dt><dd><p>{item.expected}</p><p><b>В этой работе:</b> {item.observation}</p><small>{item.location}</small></dd></div>)}</dl>
  </details>}
  <details className="edu-review-detail"><summary>План текста</summary><Structure parts={guide.structure}/></details>
  <details className="edu-review-detail day-essay-examples"><summary>Примеры сочинений</summary>
   {guide.examples.map((example,i)=><details className="day-essay-example" key={example.id}><summary>Пример {i+1} · {example.title}</summary>
    <p>{literatureEssayProfile.genres[example.genre].title} · {example.source.attribution==='student-publication'?'Опубликованная ученическая работа':'Образец автора сайта'}</p>
    {essaySourceUrl(example.source.url)&&<a href={example.source.url} target="_blank" rel="noopener noreferrer">Читать сочинение · {example.source.title}</a>}
    <p className="day-essay-source">{example.source.author} · опубликовано {example.source.publishedAt} · ссылка проверена {example.source.checkedAt}</p>
    <Structure parts={example.structure}/><p><b>Что взять за пример:</b> {example.takeaway}</p><p><b>Учти:</b> {example.limitations}</p>
   </details>)}
  </details>
 </section>
}
