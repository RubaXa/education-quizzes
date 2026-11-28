/** @see ../../docs/decisions/collapsed-variant-status-2026-10-21.md */
import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import type { DayProblem, DayUpload, DayWorkReview } from '@/lib/dayStore'
import { summarizeProblemGroup } from '@/lib/problemGroupSummary'
import type { ParentCompletionEvent } from '@/lib/parentCompletion'
import StatusDetails from './StatusDetails'
import './ProblemGroup.css'

/** @see ../../docs/modules/school-diary/day-page.md#completed-problem-group
 * @see ../../docs/modules/reviews/problem-card-design-decisions.md#flat-numbered-sheet
 * @see ../../docs/shared/design/statuses.md#components */
export default function ProblemGroup({ id, title, accessibleTitle=title, leadingIcon, subtitle, problems, requiredProblems = problems, numberLabel, uploads, reviews, decisions = [], localPendingCount, requiredLocalPendingCount, sourceCount, ready, focusTaskId, defaultOpen = false, children }: {
  id: string; title: string; accessibleTitle?:string;leadingIcon?:ReactNode; subtitle?: string; problems: DayProblem[]; requiredProblems?: DayProblem[]; numberLabel?: string; uploads: DayUpload[]; reviews: DayWorkReview[];
  decisions?: ParentCompletionEvent[];
  localPendingCount: number; requiredLocalPendingCount?: number; sourceCount: number; ready: boolean; focusTaskId?: string; defaultOpen?: boolean; children: ReactNode;
}) {
  const [manualOpen, setManualOpen] = useState<boolean | null>(null)
  const summary = summarizeProblemGroup(problems, uploads, reviews, localPendingCount, ready, decisions)
  const requiredSummary = summarizeProblemGroup(requiredProblems, uploads, reviews, requiredLocalPendingCount ?? localPendingCount, ready, decisions)
  const focused = focusTaskId === id || problems.some((problem) => problem.id === focusTaskId)
  // @see ../../docs/modules/school-diary/day-page.md#completed-problem-group
  // A sheet is compact on entry; an explicit deep link still reveals its target.
  const open = manualOpen ?? (focused || defaultOpen)
  const bodyId = `problem-group-${id.replace(/[^a-zA-Z0-9_-]/g, '-')}`
  const label=ready?`${summary.completedCount} из ${summary.total} проверено${summary.needsFixCount?`, ${summary.needsFixCount} требуют исправления`:''}${requiredProblems.length?`; обязательная часть ${requiredSummary.completedCount} из ${requiredSummary.total}`:''}`:'Загружаем результаты'
  return <section className={`problem-group ${summary.tone}`}>
    <div className="problem-group-heading">
    <button className="problem-group-toggle" type="button" aria-expanded={open} aria-controls={bodyId} aria-label={`${open?'Свернуть':'Развернуть'} ${accessibleTitle}; ${label}`} onClick={()=>setManualOpen(!open)}>
      <span className="problem-group-top"><strong>{leadingIcon}{title}</strong><ChevronDown className="problem-group-chevron" size={18} aria-hidden="true"/></span>
      {subtitle&&<span className="problem-group-subtitle">{subtitle}</span>}
    </button>
    <StatusDetails className="problem-group-result" status={!ready?'processing':summary.tone==='success'?'complete':summary.tone==='partial'?'partial':summary.tone==='error'?'needs-fix':summary.tone==='working'?'waiting':'ready'} label={label} value={ready?`${summary.completedCount} из ${summary.total}`:undefined}>
     <p>{summary.conclusion}</p><p>{numberLabel??`№ ${summary.numbers}`}</p>
     <p>{summary.photoCount?`${summary.photoCount} фото работы`:summary.activeCount?'Фото загружается':'Фото ещё нет'}{sourceCount>0?` · ${sourceCount===1?'Лист учителя':`${sourceCount} файла учителя`}`:''}</p>
    </StatusDetails></div>
    <div id={bodyId} className="problem-group-body" hidden={!open}>{open&&children}</div>
  </section>
}
