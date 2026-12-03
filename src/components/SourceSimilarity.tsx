/** @see ../../docs/modules/reviews/source-similarity.md */
import {ScanText} from 'lucide-react'
import type {SourceSimilarityReport} from '../../storage/source-similarity.mjs'
import './SourceSimilarity.css'
import {sameReviewValue} from '../../packages/education-presentation/review-reply.mjs'
export default function SourceSimilarity({report:provided,review}:{report?:SourceSimilarityReport&{context?:Record<string,unknown>};review?:object}){
 const context=provided?.context
 const fresh=!review||Boolean(context&&['date','planRevision','uploadIds','checkedAt','taskId'].every(key=>sameReviewValue(context[key],(review as Record<string,unknown>)[key])))
 const report=fresh?provided:undefined
 if(!report||report.schemaVersion!==1||!Array.isArray(report.sources)||!Array.isArray(report.limitations))return <p className="edu-source-similarity" role="note"><ScanText size={16} aria-hidden="true"/> Совпадения · не проверено</p>
 const title=report.percentage!==null?`Совпадения · ${report.percentage}%`:report.contentKind==='word-list'&&report.rawPercentage!==null?`Список слов · ${report.rawPercentage}% совпало`:report.status==='not-comparable'?'Совпадения · неприменимо':'Совпадения · недостаточно данных'
 return <details className="edu-review-detail edu-source-similarity" data-testid="source-similarity">
  <summary><ScanText size={16} aria-hidden="true"/> {title}{report.percentage!==null&&<small> · {report.matchedWords}/{report.comparableWords} слов</small>}</summary>
  <p>{report.percentage!==null?`По ${report.sources.length} проверенным источникам. Исключено заданного текста: ${report.excludedWords} слов.`:report.contentKind==='word-list'?'Совпадения учебного словарного списка ожидаемы; это не процент несамостоятельной работы.':'Процент авторского текста этим способом не установлен.'}</p>
  {report.contentKind==='prose'&&<p>Совпадение — от 5 слов подряд. Регистр и пунктуация не учитываются, числа сохраняются.</p>}
  {report.rawPercentage!==null&&report.rawPercentage!==report.percentage&&<p>До исключений: {report.rawPercentage}% · {report.rawMatchedWords}/{report.totalWords} слов.</p>}
  {report.sources.map(source=><section key={source.id}><p><strong>{source.title}</strong> · {source.rawPercentage??'—'}% всего текста{source.percentage!==null&&report.percentage!==null?` · ${source.percentage}% сравнимого`:''}</p>
   {/^(https:\/\/)/.test(source.ref)?<a href={source.ref} target="_blank" rel="noopener noreferrer">Открыть проверенный источник</a>:<small>{source.ref}</small>}
   {source.spans.map((span,i)=><blockquote key={`${span.learnerStart}-${i}`}>{span.text}</blockquote>)}
  </section>)}
  {report.exclusions.length>0&&<section><strong>Что исключено и почему</strong>{report.exclusions.map((item,i)=><p key={i}>«{item.text}» — {item.reason}</p>)}</section>}
  <p>Поиск: {report.search.state==='performed'?'выполнен по указанным фразам':report.search.state==='unavailable'?'не завершён':'неприменим'}. {report.search.reason}</p>
  {report.search.queries.length>0&&<ul>{report.search.queries.map((query,i)=><li key={i}>{query}</li>)}</ul>}
  {report.limitations.map((text,i)=><p key={i}>{text}</p>)}
  <small>Проверено: {new Date(report.checkedAt).toLocaleString('ru-RU')}</small>
 </details>
}
