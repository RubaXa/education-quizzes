/** @see ../../docs/decisions/literature-essay-examples-2026-11-28.md */
/** @see ../../docs/modules/reviews/literature-essay-grade6.md */
import type {EssayGuide,EssayStructure} from '../../packages/education-presentation/literature-essay.mjs'
import {literatureEssayProfile,essaySourceUrl} from '../../packages/education-presentation/literature-essay.mjs'
import './ParentEssayExamples.css'
const checkStates={confirmed:{icon:'✓',label:'Подтверждено'},developing:{icon:'◐',label:'Можно усилить'},'not-met':{icon:'!',label:'Нужно поправить'},unknown:{icon:'?',label:'Недостаточно данных'},'not-applicable':{icon:'—',label:'Не требуется'}}

function Structure({parts}:{parts:EssayStructure}){
 return <ol className="day-essay-structure">{parts.map((part,i)=><li key={i}><strong>{part.label}</strong><p>{part.description}</p></li>)}</ol>
}
/** Render only inside the role-protected parent guide; never pass to a pupil. */
export default function ParentEssayExamples({guide}:{guide:EssayGuide}){
 return <section className="day-essay-guide" aria-label="Сочинение · ориентир для родителя">
  {guide.checks&&<section className="day-essay-checklist" aria-label="Анализ смысла и композиции">
   <h4>Смысл и композиция</h4><p className="day-essay-source">{guide.topic} · {literatureEssayProfile.genres[guide.genre].title}</p>
   <p className="day-essay-source">Нажмите на пункт: причина и фрагменты работы. «Можно усилить» — рекомендация, «Недостаточно данных» — не ошибка.</p>
   {guide.checks.map(check=><details className="edu-review-detail day-essay-check" key={check.id}>
    <summary><span className="day-essay-check-icon" aria-hidden="true">{checkStates[check.state].icon}</span><span>{check.label}<small>{checkStates[check.state].label}</small></span></summary>
    <p><b>Что ожидается:</b> {check.expected}</p><p><b>Почему:</b> {check.reason}</p>
    {check.evidence.map((e,i)=><figure key={i}><blockquote>{e.quote}</blockquote><figcaption>{e.location}</figcaption></figure>)}
   </details>)}
  </section>}
  <details className="edu-review-detail"><summary>Ожидания · 6 класс</summary>
   <p><strong>{literatureEssayProfile.genres[guide.genre].title}.</strong> {guide.genreReason}</p>
   <dl>{guide.expectations.map(item=><div key={item.id}><dt>{item.label} <small>{item.state==='confirmed'?'Подтверждено':item.state==='developing'?'Можно усилить':'Пока неизвестно'}</small></dt><dd><p>{item.expected}</p><p><b>В этой работе:</b> {item.observation}</p><small>{item.location}</small></dd></div>)}</dl>
  </details>
  <details className="edu-review-detail"><summary>Структура этой темы</summary><p>{guide.topic}</p><Structure parts={guide.structure}/><p className="day-parent-guide-boundary">Функции частей можно выразить своими словами. Это не обязательные заголовки или число абзацев.</p></details>
  <details className="edu-review-detail day-essay-examples"><summary>Примеры сочинений</summary>
   <p>Реальные публикации и разбор их устройства. Полный текст открывается на сайте источника.</p>
   {guide.examples.map((example,i)=><details className="day-essay-example" key={example.id}><summary>Пример {i+1} · {example.title}</summary>
    <p>{literatureEssayProfile.genres[example.genre].title} · {example.source.attribution==='student-publication'?'Опубликованная ученическая работа':'Образец автора сайта'}</p>
    {essaySourceUrl(example.source.url)&&<a href={example.source.url} target="_blank" rel="noopener noreferrer">Читать сочинение · {example.source.title}</a>}
    <p className="day-essay-source">{example.source.author} · опубликовано {example.source.publishedAt} · ссылка проверена {example.source.checkedAt}</p>
    <Structure parts={example.structure}/><p><b>Что можно перенять:</b> {example.takeaway}</p><p><b>Границы примера:</b> {example.limitations}</p>
   </details>)}
   <p className="day-parent-guide-boundary">Примеры не являются ответом, который нужно повторить. Требования конкретной работы берём из задания учителя.</p>
  </details>
 </section>
}
