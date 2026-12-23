/** @see ../../docs/decisions/assignment-decoding-2026-11-10.md */
import type { DayMaterialLink, DayTask } from '@/lib/dayStore'
import './AssignmentBrief.css'

const normalized = (value: string) => value.normalize('NFKC').replace(/[«»„“”]/gu, '"').replace(/\s+/gu, ' ').trim().toLocaleLowerCase('ru')

/** Render teacher-provided web destinations as links while preserving their exact text. */
function assignmentText(text: string, linked: boolean) {
  if (!linked) return text
  return text.split(/(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/gu).map((part, index) => /^https?:\/\//u.test(part)
    ? <a key={index} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
    : part)
}

/** Exact assignment text is the shared public part of the task ViewModel.
 * Provenance controls its label; textbook pages are supporting material.
 * Only a sourced assignment sets duties.
 * @see ../../docs/modules/reviews/card-generation-policy.md#shared-shell
 * @see ../../docs/modules/reviews/subject-card-viewmodel.md#projections
 * @see ../../docs/shared/design/README.md#cards-and-status */
/** @see ../../docs/decisions/family-essay-assignment-2026-10-20.md */
export default function AssignmentBrief({ task, materialLinks = [], compact = false, headingProvided }: { task: DayTask; materialLinks?: DayMaterialLink[]; compact?: boolean; headingProvided?: string }) {
  const familyAssigned = task.familyOrigin?.sourceSystem === 'family'
  const olympiad = task.learningContext?.kind === 'olympiad'
  const exact = familyAssigned ? task.detail.trim() : task.meshText?.trim() || task.detail.trim()
  const linked = task.outputKind === 'platform-result'
  const source = assignmentText(exact, linked)
  const sameHeading = Boolean(headingProvided && normalized(headingProvided) === normalized(exact))
  const hasTextbook = !familyAssigned && materialLinks.some((link) => link.sourceType === 'textbook-page')
  const decoded = !familyAssigned && !olympiad && hasTextbook ? task.learnerFlow : undefined
  if (decoded) return <div className="day-assignment-brief">
    <div className="day-assignment-brief-heading"><strong>Что сделать</strong><span>По учебнику</span></div>
    <p>{decoded.goal}</p>
    <small className="day-assignment-explanation">{decoded.scope} {decoded.boundary}</small>
    <details className="day-assignment-brief-compact">
      <summary>Запись МЭШ и источник</summary><p>{source}</p>
      <p>{decoded.source.label}: «{decoded.source.excerpt}»</p>
    </details>
  </div>
  // @see ../../docs/modules/reviews/problem-card-design-decisions.md#flat-numbered-sheet
  // The assignment title already appears in ProblemGroup; keep the exact MESH
  // wording available without giving it a second prominent card.
  if (sameHeading && !linked && !hasTextbook) return null
  if (compact) return <details className="day-assignment-brief day-assignment-brief-compact">
    <summary>{familyAssigned ? 'Как назначено родителем' : 'Как задано учителем'}</summary>
    <p>{source}</p>
    {hasTextbook && <small className="day-assignment-explanation">Страницы учебника — ниже. Объём задания определяет запись МЭШ.</small>}
  </details>
  return <div className="day-assignment-brief">
    <div className="day-assignment-brief-heading"><strong>{olympiad ? 'Условие' : familyAssigned ? 'Подготовка Education' : 'Задание учителя'}</strong>{!olympiad && <span>{familyAssigned ? 'По просьбе родителя' : task.meshText ? 'МЭШ' : 'Источник уточняется'}</span>}</div>
    <p>{source}</p>
    {hasTextbook && <small className="day-assignment-explanation">Страницы учебника — ниже. Объём задания определяет запись МЭШ.</small>}
  </div>
}
