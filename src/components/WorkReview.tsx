/** @see ../../docs/decisions/complete-review-corrections-2026-12-03.md */
/** @see ../../docs/decisions/compact-day-status-details-2026-11-29.md */
import StatusDetails from './StatusDetails'
import SourceSimilarity from './SourceSimilarity'
/** @see ../../docs/modules/reviews/source-similarity.md */
/** @see ../../docs/decisions/unified-review-more-2026-11-28.md */
/** @see ../../docs/decisions/flat-mobile-review-2026-11-28.md */
/** @see ../../docs/decisions/plain-review-copy-2026-11-28.md */
/** @see ../../docs/decisions/compact-shared-essay-review-2026-11-28.md */
/** @see ../../docs/decisions/archive-and-compact-written-review-2026-11-27.md */
/** @see ../../docs/decisions/assignment-source-audit-corrections-2026-11-16.md */
/** @see ../../docs/decisions/compact-review-rollout-2026-10-31.md */
import { workFilePresentation } from '../../storage/work-file-types.mjs'
/** @see ../../docs/decisions/personal-tutoring-2026-10-30.md */
/** @see ../../docs/decisions/collapsed-variant-status-2026-10-21.md
 * @see ../../docs/decisions/photo-transfer-recovery-2026-10-22.md */
import { useEffect, useState } from 'react'
import type { DayUpload, DayWorkReview } from '@/lib/dayStore'
import { requirementChoice, requiredFamilyActions, stageCompletion } from '@/lib/parentCompletion'
import type { ParentCompletionEvent } from '@/lib/parentCompletion'
import { activeProcessing, elapsedLabel, firstPendingUploadReceivedAt, processingIsStale, workCoverageComplete } from '@/lib/reviewPresentation'
import StatusIcon from './StatusIcon'
import RequirementSwitch from './RequirementSwitch'
import ReviewConversation from './ReviewConversation'
import WrittenReviewSheet,{WrittenReviewInformation} from './WrittenReviewSheet'
import ReviewChecklist from './ReviewChecklist'
import type {ReviewConversationBinding} from './ReviewConversation'
import { workReviewBrief } from '@/lib/workReviewBrief'
import './WorkReview.css'
import { formatReviewObservation, formatReviewProse } from '@/lib/reviewProse'

const itemLabels = { correct: 'Верно', partial: 'Частично верно', incorrect: 'Неверно', 'cannot-assess': 'Не удалось проверить' }

/**
 * Постоянный компонент читает этап и итог из Firestore. Следующие проверки
 * меняют только данные; открытая страница получает их через onSnapshot.
 * @see ../../docs/modules/school-diary/day-page.md#homework-review
 * @see ../../docs/shared/design/statuses.md#components
 * @see ../../docs/modules/reviews/review-criteria-provenance.md
 * @see ../../docs/decisions/readable-review-prose-2026-10-18.md
 */
export default function WorkReview({ review, uploads, accepted = false, canDecide = false, onDecision, decisions = [], onRequirementChoice, parent = false, conversation }: {
  conversation?:ReviewConversationBinding; review?: DayWorkReview; uploads: DayUpload[]; accepted?: boolean; canDecide?: boolean; onDecision?: (action: 'accept' | 'reopen') => Promise<void>;
  decisions?: ParentCompletionEvent[]; onRequirementChoice?: (requirementId: string, action: 'require' | 'optional') => Promise<void>; parent?: boolean
}) {
  const sheetScope=`${review?.id}:${JSON.stringify(review?.studentFeedback?.presentation?.sheet)}`
  const [sheetChoice,setSheetChoice]=useState<{scope:string;attempt:string}>()
  const sheetAttempt=sheetChoice?.scope===sheetScope?sheetChoice.attempt:'current'
  const setSheetAttempt=(attempt:string)=>setSheetChoice({scope:sheetScope,attempt})
  const [saving, setSaving] = useState(false)
  const [decisionError, setDecisionError] = useState('')
  const receivedLabel = uploads.some(upload => workFilePresentation(upload).kind !== 'photo') ? 'Работа получена' : 'Фото получено'
  const pending = uploads.filter((upload) => upload.status === 'pending')
  const processing = activeProcessing(review, uploads)
  const [now, setNow] = useState(() => Date.now())
  const paused = processing?.phase === 'paused'
  const stale = Boolean(processing && !paused && processingIsStale(processing, now))
  const running = Boolean(processing && processing.phase !== 'paused' && !stale)
  const receipts=review?.contextEvidence??[]
  const receipt=receipts.at(-1)
  const receiptDate=receipt?.type==='platform-result' && Number.isFinite(Date.parse(receipt.observedDate))
    ? new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(receipt.observedDate)) : receipt?.type==='platform-result'?receipt.observedDate:undefined
  const receiptText=receipt?.type==='platform-result'?`${receipt.title}: ${receipt.points}/${receipt.maxPoints} · ${receiptDate} · ${receipt.duration} мин. ${receipt.summary}`:receipt?`${receipt.title}: ${receipt.summary}`:''
  useEffect(() => {
    if (!pending.length) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [pending.length])
  if (!pending.length && !review?.status && !receipt) return null

  const requiredActions = requiredFamilyActions(review, decisions)
  const familyStages = stageCompletion(review, decisions)
  const familyDone = Boolean(familyStages?.complete && !pending.length && !requiredActions.length)
  const items = review?.items ?? []
  const feedback = review?.studentFeedback
  const corrections=feedback?.presentation?.checklist?.purpose==='corrections'?feedback.presentation.checklist:undefined
  const basis = review?.assessmentBasis
  const visibleSources = basis?.sources?.filter((source) => source.kind !== 'official-key') ?? []
  const firstPendingReceivedAt = firstPendingUploadReceivedAt(pending)
  const elapsed = processing ? elapsedLabel(processing.startedAt, now) : elapsedLabel(firstPendingReceivedAt, now)
  const answer = review?.mathReasoning?.answer
  const argument = review?.mathReasoning?.argument
  const argumentLabel = argument === 'sufficient' ? 'Ход подтверждён' : argument === 'not-required' ? 'Ход не требовался'
    : argument === 'incomplete' ? 'Ход неполон' : argument === 'not-shown' ? 'Ход не показан' : argument === 'unreadable' ? 'Ход не читается' : 'Ход не установлен'
  const legacyItems=!feedback&&items.length>0?<ol>{items.map((item,index)=><li className={`day-work-review-item ${item.status}`} key={`${item.label}-${index}`}>
    <span className="day-work-review-item-icon"><StatusIcon size={14} status={item.status==='correct'?'complete':item.status==='incorrect'?'incorrect':item.status==='partial'?'partial':'unknown'}/></span>
    <div>{item.observed&&<p>{formatReviewObservation(item.observed)}</p>}<strong>{formatReviewProse(item.label)} · {basis?.outcome==='unresolved'&&item.status==='cannot-assess'?basis.unresolvedReason==='missing-evidence'?'Не видно на фото':basis.unresolvedReason==='criterion-unclear'?'Критерий требует уточнения':'Итог не установлен':itemLabels[item.status]}</strong></div>
  </li>)}</ol>:null

  async function decide(action: 'accept' | 'reopen') {
    if (!onDecision || saving) return
    setSaving(true)
    setDecisionError('')
    try { await onDecision(action) }
    catch (cause) { setDecisionError(cause instanceof Error ? cause.message : 'Не удалось сохранить решение. Попробуйте ещё раз.') }
    finally { setSaving(false) }
  }
  async function chooseRequirement(requirementId: string, action: 'require' | 'optional') {
    if (!onRequirementChoice || saving) return
    setSaving(true)
    setDecisionError('')
    try { await onRequirementChoice(requirementId, action) }
    catch (cause) { setDecisionError(cause instanceof Error ? cause.message : 'Не удалось сохранить решение.') }
    finally { setSaving(false) }
  }

  const supportingDetails=review&&<>
        {parent && !!review.requirementChecks?.length && <section className="day-work-review-requirements" aria-label="Проверка требований МЭШ">
          <h4>Что задано в МЭШ и что видно на фото</h4>
          <p>Подтверждено {review.requirementChecks.filter((check) => check.result === 'confirmed').length} из {review.requirementChecks.length} обязательных пунктов. Невидимую часть не считаем ошибкой.</p>
          <ol>{review.requirementChecks.map((check) => <li key={check.id}>
            <strong>{formatReviewProse(check.action)}</strong>
            <span><b>МЭШ:</b> {check.meshExcerpt}</span>
            <span><b>Учебник уточняет:</b> {check.materialExcerpt}</span>
            <span><b>На фото:</b> {formatReviewObservation(check.evidence.observation)}</span>
            <StatusDetails className={`day-work-review-requirement-result ${check.result}`} status={check.result === 'confirmed' ? 'complete' : check.result === 'not-met' ? 'needs-fix' : check.result === 'partial' ? 'partial' : 'unknown'} label={check.result === 'confirmed' ? 'Требование выполнено' : check.result === 'unknown' ? 'Не можем установить по фото' : check.result === 'partial' ? 'Часть требования подтверждена' : 'Требование не выполнено'}/>
            <span>{formatReviewProse(check.explanation)}</span>
          </li>)}</ol>
        </section>}
        {parent && basis?.requirement && !review.requirementChecks?.length && <section className="day-work-review-evidence"><h4>Условие и основания проверки</h4><div className="day-work-review-basis">
          <p><b>Что требовалось</b><span>{formatReviewProse(basis.requirement)}</span></p>
          <p><b>Что видно в работе</b><span>{formatReviewObservation(basis.observed ?? '')}</span></p>
          <p><b>{basis.outcome === 'unresolved' ? 'Что осталось неясным' : 'Почему такой результат'}</b><span>{formatReviewProse(basis.comparison ?? '')}</span></p>
          {(visibleSources.length > 0 || basis.limitation) && <section aria-label="На чём основана проверка"><p><b>На чём основана проверка</b></p>{visibleSources.length > 0 && <ul>{visibleSources.map((source, index) => <li key={`${source.ref}-${index}`}><b>{source.kind === 'mesh' ? 'МЭШ' : source.kind === 'textbook' ? 'Учебник' : source.kind === 'teacher' ? 'Учитель' : source.kind === 'curriculum' ? 'Программа' : 'Методическое пособие'}</b>: «{source.excerpt}» <small>{source.ref}</small></li>)}</ul>}{basis.limitation && <p>{formatReviewProse(basis.limitation)}</p>}</section>}
        </div></section>}
        {!!review.history?.length && <section className="day-review-history"><h4>Предыдущие попытки · {review.history.length}</h4><ol>{[...review.history].reverse().map((entry, index) => <li key={index}><strong>{formatReviewProse(entry.studentFeedback?.title ?? (entry.status === 'verified' ? 'Верно' : entry.status === 'partial' ? 'Частично' : entry.status === 'needs-fix' ? 'Нужна правка' : 'Не удалось оценить'))}</strong>{entry.studentFeedback?.focus && <small>{formatReviewProse(entry.studentFeedback.focus)}</small>}</li>)}</ol></section>}
  </>

  return <div className="day-review-stack edu-review-flat">
    {corrections&&<ReviewChecklist data={corrections}/>}
    {pending.length > 0 && <div className={`day-review-progress${running ? ' active' : ''}`} role="status" aria-live="polite">
      <span className="edu-visually-hidden">{stale ? 'Проверка задерживается' : paused ? 'Проверка приостановлена' : processing?.label ?? `${receivedLabel} · ждёт проверки`}</span>
      <StatusDetails className="day-review-progress-details" status={paused||stale?'paused':running?'processing':'waiting'} label={stale?'Проверка задерживается':paused?'Проверка приостановлена':processing?.label??`${receivedLabel} · ждёт проверки`} value={!paused&&/^\d/.test(elapsed)&&<time aria-hidden="true">{elapsed}</time>}>
        <p>{receivedLabel}. Повторно загружать файл не нужно.</p>
        <p>{elapsed}</p>
        <p>{paused?processing?.reason??'Причина остановки пока не указана.':running?'Разбор идёт':stale?'Последний этап давно не обновлялся':'Проверка ещё не началась.'}</p>
      </StatusDetails>
      {(paused||stale)&&<span className="day-review-progress-text"><b>Проверка задерживается</b><small>{processing?.reason??'Последний этап давно не обновлялся.'}</small></span>}
    </div>}

    {review && receipt && !review.status && <ReviewConversation review={review} parent={parent} data={{id:receipt.id,label:receipt.type==='source-material'?'Материал прочитан':'Результат сохранён',status:'neutral',stateLabel:receipt.type==='source-material'?'Источник задания':'Результат платформы',confirmed:receipt.type==='platform-result'?`${receipt.title}: ${receipt.points}/${receipt.maxPoints}`:receipt.title,focus:receipt.summary,meta:receipt.type==='platform-result'?`${receiptDate} · ${receipt.duration} мин`:undefined}} />}

    {review?.status && <ReviewConversation detailsContext={<><WrittenReviewInformation review={review} attempt={sheetAttempt}/>{supportingDetails}</>} compact key={`${review.id}:${JSON.stringify(review.checkedAt)}:${JSON.stringify(review.correctedAt)}`} review={review} binding={conversation} parent={parent} context={<><WrittenReviewSheet attempt={sheetAttempt} onAttemptChange={setSheetAttempt} inline parent={parent} key={`${review.id}:${JSON.stringify(review.studentFeedback?.presentation?.sheet)}`} review={review} uploads={uploads}/>{legacyItems}</>} data={{ ...workReviewBrief(review, {complete:accepted||familyDone,
      label:pending.length?'Предыдущая проверка':undefined,stateLabel:requiredActions.length?'Доработать по решению родителя':familyDone?(parent?`Готово по семейному плану · ${familyStages?.confirmed} из ${familyStages?.required}`:'Готово'):accepted?(parent?'Засчитано родителем':'Засчитано'):undefined}),
      meta:parent&&review.mathReasoning?`${answer==='correct'?'Ответ верен':answer==='incorrect'?'Ответ неверен':'Ответ не установлен'} · ${argumentLabel}`:undefined }}>
        {receipt && <p>{formatReviewProse(receiptText)}</p>}
        {parent && familyDone && <p className="day-work-review-accepted">Все пункты семейного плана подтверждены. {familyStages?.optional ? `${familyStages.optional} пункт(а) сохранены в разборе.` : ''} Исходный разбор фото сохранён.</p>}
        {parent && accepted && <p className="day-work-review-accepted">Задача завершена по решению родителя. Ответ верен; обоснование хода в работе осталось неполным.</p>}
        {parent && basis?.outcome === 'unresolved' && <p className="day-work-review-unprepared">{formatReviewProse(workCoverageComplete(review) ? `Работа предъявлена полностью: ${review.workCoverage?.note} ` : `Разбор загруженного фото завершён. ${review.summary ?? ''} `)}{requiredActions.length ? 'Родитель назначил доработку для семейного плана; она указана ниже.' : workCoverageComplete(review) ? 'Дополнительных действий от ученика сейчас не требуется.' : formatReviewProse(review.nextStep ?? 'Если есть другая страница работы, добавьте её фото для проверки.')}</p>}
        {basis?.disputedRequirements?.map((item) => {
          const choice = requirementChoice(review, item.id, decisions)
          if (!parent && !choice) return null
          return <section className="day-work-review-dispute" key={item.id}>
            <strong>{formatReviewProse(parent ? item.action : choice === 'require' ? `Сделай по решению родителя: ${item.action}` : `Можно добавить: ${item.action}`)}</strong>
            {parent && item.meshExcerpt && <><p><b>МЭШ:</b> «{item.meshExcerpt}»</p><p><b>{item.sourceKind === 'textbook' ? 'Учебник' : 'Предположение Education'}:</b> «{item.sourceExcerpt}»</p><p>{formatReviewProse(item.uncertainty ?? '')}</p><small>{item.sourceRef}</small></>}
            {parent && <RequirementSwitch label={`Учитывать доработку «${item.action}» в семейном плане`} checked={choice === 'require'} disabled={!canDecide || saving} onChange={(checked) => void chooseRequirement(item.id, checked ? 'require' : 'optional')} />}
          </section>
        })}
        {decisionError && <small role="alert">{decisionError}</small>}
        {onDecision && <div className="day-review-parent-decision">
          <button type="button" disabled={!canDecide || saving} onClick={() => void decide(accepted ? 'reopen' : 'accept')}>{saving ? 'Сохраняем…' : accepted ? 'Вернуть задачу в работу' : 'Засчитать задачу'}</button>
          {!canDecide && <small>{pending.length ? 'Сначала дождитесь проверки нового фото.' : 'Для решения откройте личную ссылку родителя.'}</small>}
          {decisionError && <small role="alert">{decisionError}</small>}
        </div>}
    </ReviewConversation>}
    {parent&&review?.status&&<SourceSimilarity report={review.sourceSimilarity} review={review}/>}
    {!parent&&!corrections&&review?.studentFeedback?.presentation?.checklist&&<ReviewChecklist data={review.studentFeedback.presentation.checklist}/>}
  </div>
}
