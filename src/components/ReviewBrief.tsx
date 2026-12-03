/** @see ../../docs/decisions/complete-review-corrections-2026-12-03.md */
/** @see ../../docs/decisions/compact-day-status-details-2026-11-29.md */
import StatusDetails from './StatusDetails'
/** @see ../../docs/decisions/unified-review-more-2026-11-28.md */
/** @see ../../docs/decisions/flat-mobile-review-2026-11-28.md */
/** @see ../../docs/decisions/plain-review-copy-2026-11-28.md */
/** @see ../../docs/decisions/quiz-review-dialogue-2026-11-17.md */
/** @see ../../docs/decisions/adaptive-review-modes-2026-11-17.md */
/** @see ../../docs/decisions/review-readability-repair-2026-10-31.md */
/** @see ../../docs/decisions/compact-review-rollout-2026-10-31.md */
/** @see ../../docs/shared/design/compact-review.md */
/** @see ../../docs/decisions/compact-review-ui-kit-2026-10-31.md */
import { ChevronDown } from 'lucide-react'
import StatusIcon from './StatusIcon'
import ReviewActivity from './ReviewActivity'
import type {ReviewReplyAction} from './ReviewReplyControls'
import type {ReviewActivityData} from '../../packages/education-presentation/review-activity.mjs'
import './ReviewBrief.css'
import './ReviewVisual.css'
import type { ReactNode } from 'react'
import type { OpenAnswerFeedback,ReviewVisualData,ReviewBriefDetail } from '../../packages/education-presentation/review-content.mjs'
import { reviewOverviewLimits } from '../../packages/education-presentation/review-content.mjs'
export type { ReviewVisualData,ReviewBriefDetail } from '../../packages/education-presentation/review-content.mjs'

/** Only an already authorized projection. No private guide, scoring or role resolution. */
export interface ReviewBriefData {
  id: string
  label: string
  status: 'revise' | 'verified' | 'uncertain' | 'incorrect' | 'waiting' | 'skipped' | 'neutral'
  stateLabel?: string
  prompt?: string
  response?: { label:string;value:string }
  answerFeedback?: OpenAnswerFeedback
  body?: string
  meta?: string
  confirmed?: string
  focus?: string
  bridge?: string
  visual?: ReviewVisualData
  activity?: ReviewActivityData
  question?: string
  optionalHelp?: boolean
  detail?: ReviewBriefDetail
  details?: ReviewBriefDetail[]
}

/** A representation of supplied facts: it neither solves nor sorts the material. */
export function ReviewVisual({ visual }: { visual: ReviewVisualData }) {
  if (visual.kind === 'comparison') return <figure className="edu-review-visual edu-review-comparison">
    <table aria-label={visual.label}><thead><tr>{visual.columns.map((column, index) => <th scope="col" key={index}>{column}</th>)}</tr></thead>
      <tbody>{visual.rows.map((row, index) => <tr key={index}>{visual.columns.map((_, column) => <td key={column}>{row.cells[column] ?? '—'}</td>)}</tr>)}</tbody></table>
  </figure>
  if (visual.kind === 'annotation') return <figure className="edu-review-visual edu-review-annotation" aria-label={visual.label}>
    <blockquote>{visual.parts.map((part, index) => part.mark
      ? <mark className={`edu-review-mark-${part.mark}`} key={index}>{part.text}</mark>
      : <span key={index}>{part.text}</span>)}</blockquote>
  </figure>
  if (visual.kind === 'timeline') return <figure className="edu-review-visual edu-review-timeline" aria-label={visual.label}>
    <ol>{visual.events.map((event, index) => <li key={`${event.date}-${index}`}>
      <span className="edu-review-date">{event.date}</span><span>{event.label}</span>
    </li>)}</ol>
  </figure>
  return <figure className="edu-review-visual edu-review-facts" aria-label={visual.label}>
    <dl>{visual.items.map((item, index) => <div key={`${item.label}-${index}`}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
    {visual.items.length > 1 && <svg className="edu-review-bracket" width="100%" height="12" aria-hidden="true">
      <line x1="8%" x2="92%" y1="3" y2="3" />
      <line x1="8%" x2="8%" y1="0" y2="3" /><line x1="92%" x2="92%" y1="0" y2="3" />
      <line x1="50%" x2="50%" y1="3" y2="11" />
    </svg>}
  </figure>
}

/** Shared presentation: policy and authorized data are supplied by the owning adapter. */
export default function ReviewBrief({ data,children,context,reply,articleRef,readOnly=false,compact=false,detailsContext }: { data: ReviewBriefData;readOnly?:boolean;compact?:boolean;detailsContext?:ReactNode;children?:ReactNode;context?:ReactNode;reply?:Omit<ReviewReplyAction,'canAnswer'>;articleRef?:import('react').Ref<HTMLElement> }) {
  const complete = data.status === 'verified'
  const seen=new Set<string>()
  for(const value of [data.prompt,data.response?.value,data.answerFeedback?.confirmed,data.answerFeedback?.missing,data.answerFeedback?.next])if(value)seen.add(value.trim().replace(/\s+/g,' '))
  const once=(value:string|undefined)=>{
    if(!value)return value
    const key=value.trim().replace(/\s+/g,' ')
    if(seen.has(key))return undefined
    seen.add(key);return value
  }
  const overflow:string[]=[]
  const readable=(value:string|undefined,limit:number)=>{
    if(value&&value.trim().length>limit){overflow.push(value);return undefined}
    return value
  }
  const body=readable(once(data.body),reviewOverviewLimits.focus)
  const confirmed=once(data.confirmed)
  const focus=!complete?readable(once(data.focus),reviewOverviewLimits.focus):undefined
  const bridge=!complete?readable(once(data.bridge),reviewOverviewLimits.bridge):undefined
  const details = [...(overflow.length?[{label:'Подробное пояснение',text:overflow.join('\n\n')}]:[]),...(data.details ?? (data.detail ? [data.detail] : [])).map(detail=>({...detail,text:once(detail.text)??''})).filter(detail=>detail.text||detail.quotation||detail.visual)]
  const instruction=compact&&!complete&&data.question&&data.activity?.kind==='write'&&data.activity.tokens.length===1&&data.activity.instruction.trim()!==data.question.trim()?once(data.activity.instruction):undefined
  const stateLabel=data.stateLabel??({verified:'Зачтено',uncertain:'Уточняем',revise:'Есть правка',incorrect:'Нужна правка',waiting:'Ждёт проверки',skipped:'Без оценки',neutral:'Ориентир'}[data.status])
  const extra=compact?[...(!data.optionalHelp&&(focus||bridge||instruction)?[{label:'Подсказка',text:[focus,bridge,instruction].filter(Boolean).join('\n')}]:[]),{label:'О проверке',text:[data.label,stateLabel,data.meta].filter(Boolean).join(' · ')},...details]:details
  const step=<>
    {(!compact||data.optionalHelp)&&focus&&<p className="edu-review-copy edu-review-focus">{focus}</p>}
    {data.visual&&data.visual.kind!=='annotation'&&!data.activity&&<ReviewVisual visual={data.visual}/>}
    {(!compact||data.optionalHelp)&&bridge&&<p className="edu-review-copy edu-review-bridge">{bridge}</p>}
    {data.question&&<p tabIndex={-1} className="edu-review-copy edu-review-question">{data.question}</p>}
    {data.activity&&<ReviewActivity compact={compact} key={data.id} activity={data.activity} reply={reply} readOnly={readOnly} question={data.question}/>}
  </>
  return <article ref={articleRef} className={`edu-review-brief${compact?' edu-review-brief-flat':''}`} aria-label={data.label} data-review-state={data.status}>
    {!compact&&<header className="edu-review-header"><h3 className="edu-review-title">{data.label}</h3>
      <StatusDetails className="edu-review-state" status={complete?'complete':data.status==='revise'||data.status==='incorrect'?'needs-fix':data.status==='waiting'?'waiting':'unknown'} label={stateLabel}/></header>}
    {!compact&&data.meta&&<p className="edu-review-copy edu-review-meta">{data.meta}</p>}
    {data.prompt&&<p className="edu-review-copy edu-review-prompt">{data.prompt}</p>}
    {context}
    {data.response&&<p className="edu-review-copy edu-review-response"><span>{data.response.label}</span><strong>{data.response.value}</strong></p>}
    {!complete&&data.visual?.kind==='annotation'&&!data.activity&&<ReviewVisual visual={data.visual}/>}
    {data.answerFeedback && <>
      <p className="edu-review-copy edu-review-confirmed"><StatusIcon status="complete" size={15} /><span><strong>Что получилось. </strong>{data.answerFeedback.confirmed}</span></p>
      <p className="edu-review-copy edu-review-focus"><strong>Чего не хватило. </strong>{data.answerFeedback.missing}</p>
      <p className="edu-review-copy edu-review-bridge"><strong>Как дополнить. </strong>{data.answerFeedback.next}</p>
    </>}
    {body&&<p className="edu-review-copy">{body}</p>}
    {confirmed && <p className="edu-review-copy edu-review-confirmed"><StatusIcon status="complete" size={15} /><span>{confirmed}</span></p>}
    {!complete&&(data.optionalHelp&&data.question?<details className="edu-review-detail"><summary>Разобрать один пункт</summary>{step}</details>:step)}
    {compact?<details className="edu-review-detail edu-review-more">
      <summary><span>Подробнее</span><ChevronDown size={15} aria-hidden="true" /></summary>
      <div className="edu-review-more-body">{detailsContext}{extra.map((detail,index)=><section className="edu-review-detail-part" key={`${data.id}-${index}`}>
        {detail.label!=='О проверке'&&<h4>{detail.label}</h4>}
        {detail.quotation&&<blockquote className="edu-review-quotation">{detail.quotation}</blockquote>}
        {detail.visual&&<ReviewVisual visual={detail.visual}/>}
        {detail.text&&<p className="edu-review-copy">{detail.text}</p>}
      </section>)}</div>
    </details>:extra.map((detail, index) => <details className="edu-review-detail" key={`${data.id}-${index}`}>
      <summary><span>{detail.label}</span><ChevronDown size={15} aria-hidden="true" /></summary>
      {detail.quotation && <blockquote className="edu-review-quotation">{detail.quotation}</blockquote>}
      {detail.visual && <ReviewVisual visual={detail.visual} />}
      <p className="edu-review-copy">{detail.text}</p>
    </details>)}
    {children}
  </article>
}
