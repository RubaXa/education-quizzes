import { platformUploadLabel } from '../packages/education-presentation/task-presentation.mjs'
/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
/** @see ../docs/decisions/compact-day-status-details-2026-11-29.md */
import StatusDetails from './components/StatusDetails'
import {Info,ArrowLeft} from 'lucide-react'
/** @see ../docs/decisions/unified-review-more-2026-11-28.md */
/** @see ../docs/decisions/archive-and-compact-written-review-2026-11-27.md */
import {assignmentUnitSourceRef} from './lib/assignmentUnitView'
import AssignmentUnits from '@/components/AssignmentUnits'
import {assignmentOwnsQuiz,assignmentMaterialRequestUnit} from '../day/assignment-units.mjs'
import StageAssessment from '@/components/StageAssessment'
import { stageAssessmentResults, stageAssessmentReview } from '@/lib/stageAssessment'
import {problemRequired} from '../day/task-requirement.mjs'
import {subjectDecisionPlan} from '../sync/subject-decisions.mjs'
/** @see ../docs/decisions/numbered-source-gap-2026-11-18.md */
/** @see ../docs/decisions/canonical-evidence-and-learning-2026-11-17.md */
/** @see ../docs/decisions/adaptive-review-modes-2026-11-17.md */
import SubjectHeader from './components/SubjectHeader'
import {useSubjectRequirementCommand} from './lib/useSubjectRequirementCommand'
/** @see ../docs/decisions/assignment-source-audit-corrections-2026-11-16.md */
import {countAnswered,requiredQuizQuestionCount} from './lib/quiz'
/** @see ../docs/decisions/linked-quiz-parent-guide-2026-11-01.md */
import {ResultBadge} from './components/ui/result'
import TaskDisclosure from './components/DecisionTaskDisclosure'
import {reviewConversationFor} from './lib/reviewConversation'
import TaskWorkEvidence from '@/components/TaskWorkEvidence'
import { workFilePresentation } from '../storage/work-file-types.mjs'
import SharedTabs from '@/components/SharedTabs'
import { traceOlympiad } from '@/lib/browserAccessTrace'
import PhotoHelpPanel from '@/components/PhotoHelpPanel'
/** @see ../docs/decisions/scoped-learner-flow-2026-10-21.md */
/** @see ../docs/decisions/mesh-informational-entry-2026-10-21.md */
/** @see ../docs/decisions/collapsed-variant-status-2026-10-21.md */
/* @see ../docs/decisions/weekend-parent-actions-2026-10-18.md */
/* @see ../docs/decisions/work-photo-expand-2026-10-18.md */
/* @see ../docs/decisions/upload-origin-links-2026-10-18.md */
/* @see ../docs/decisions/photo-upload-authorization-and-freshness-2026-10-20.md */
/** @see ../docs/modules/materials/material-clarification.md */
import MaterialRequest from '@/components/MaterialRequest'
import LinkedWorkPhotos from '@/components/LinkedWorkPhotos'
import WorkPhotoGallery from '@/components/WorkPhotoGallery'
import { taskUploadPresentation } from '@/lib/taskUploadPresentation'
import { materialRequestView } from '@/lib/materialRequest'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen, ChevronDown, Clock3, ExternalLink } from 'lucide-react'
import StatusIcon from './components/StatusIcon'
import GradeAverage, { gradeAverageTone } from './components/GradeAverage'
// @see ../docs/shared/design/statuses.md#components
import { cdzContextResultLabel, cdzEvidenceLabel, cdzResultLabel, isCdzTask, removePendingDayPhoto, requestDayHelp, uploadDayPhoto, uploadMatchesTask, watchDayHelp, watchDayPage, watchDayTaskGuides, watchMaterialPages, withVerifiedPlatformResult } from '@/lib/dayStore'
import { groupAdjacentMaterialPages, unresolvedMaterialPageRefs } from '@/lib/dayMaterialRefs'
import { isSubjectExpanded, visibleGuideTaskIds } from '@/lib/guideReadPolicy'
import type { DayHelp, DayInstruction, DayMaterialLink, DayPageData, DayProblem, DayTask, DayWorkReview, ParentTaskPrivate } from '@/lib/dayStore'
import { dayHelpSessionRole } from '@/lib/personalAccess'
import { useDayQuizOutcomes } from '@/lib/useDayQuizOutcomes'
import AudioPlayer from '@/components/AudioPlayer'
import MaterialReader, { canReadInside } from '@/components/MaterialReader'
import WorkReview from '@/components/WorkReview'
import WrittenReviewSheet from '@/components/WrittenReviewSheet'
import ProblemGroup from '@/components/ProblemGroup'
import { ProblemCard } from '@/components/ProblemCard'
import OlympiadSourceQueue from '@/components/OlympiadSourceQueue'
import ProblemTaskCard from '@/components/ProblemTaskCard'
import { PracticeVariantStatus } from '@/components/PracticeVariantStatus'
import ParentTaskGuide from '@/components/ParentTaskGuide'
import ProblemStatement from '@/components/ProblemStatement'
import RequirementSwitch from '@/components/RequirementSwitch'
import AssignmentBrief from '@/components/AssignmentBrief'
import TaskGuidance from '@/components/TaskGuidance'
import LearnerFlow from '@/components/LearnerFlow'
import PhotoUploadControl from '@/components/PhotoUploadControl'
import QuizCard from '@/components/QuizCard'
import { olympiadPracticeTheory } from '@/lib/olympiadPracticeTheory'
import { quizResultInput, findQuizPlacement, quizChain, quizTaskForPlacement, withQuizPlacements, type QuizCardAttempt } from '@/lib/quizCardViewModel'
import { practiceVariantView } from '@/lib/practiceVariantViewModel'
import { useDayEvidence } from '@/lib/useDayEvidence'
import { useParentCompletions } from '@/lib/useParentCompletions'
import { lessonWorkItems, quizRequirement, requiredQuizRequirement } from '@/lib/homeworkStatus'
import { pupilCanAddPhoto, materialRequestUploadTarget } from '@/lib/photoUploadPolicy'
// @see ../docs/decisions/non-test-result-upload-2026-10-19.md
import { assignmentProgress, assignmentTitle, contextualAssignmentTitle } from '@/lib/assignmentPresentation'
import { canAcceptCorrectAnswer, parentAccepted, recordParentCompletion, recordRequirementChoice, recordStageChoice, recordVariantChoice, requiredFamilyActions, stageCompletion, practiceRequired, taskRequired, taskRequirementChoice, recordTaskChoice } from '@/lib/parentCompletion'
/** @see ../docs/modules/reviews/source-similarity.md */
import { activeProcessing, problemCardHeading, problemCardState, reviewHeadline, reviewStatusExplanation, showSeparateWorkReview, workCoverageComplete } from '@/lib/reviewPresentation'
import './DayPage.css'
import { reportUiError } from '@/lib/uiErrors'
import { DATA_UPDATE_MESSAGE } from '@/lib/dayCompatibility'
import DataCompatibilityNotice from './components/DataCompatibilityNotice'
import { useTaskGuidance } from '@/lib/useTaskGuidance'

type TestItem = QuizCardAttempt & { subject: string }
type LocalPhoto = { id: string; taskId: string; file: File; previewUrl: string; state: 'uploading' | 'saved' | 'failed' | 'deleting'; error?: string }

/** Adapter from a task's exact MESH instruction and family pages to the shared quiz card.
 * @see ../docs/modules/reviews/card-generation-policy.md#quiz-adapter
 * @see ../docs/modules/school-diary/day-page.md#multiple-assignments */
function QuizLineageCard({ chain, parent, task, subjectId, materialLinks = [], assignmentLabel, separateAssignment = false, sourceEvidence, placementOptional, reading, contextEvidence, workEvidence }: { chain: QuizCardAttempt[]; parent: boolean; task?: DayTask; subjectId?:string; materialLinks?: DayMaterialLink[]; assignmentLabel?: string; separateAssignment?: boolean; sourceEvidence?: ReactNode; placementOptional?: boolean; reading?: { title: string; theory: string }; contextEvidence?:DayWorkReview['contextEvidence']; workEvidence?:ReactNode }) {
  const context = task?.title.match(/Упр\.\s*\d+/i)?.[0] ?? task?.title ?? 'Самопроверка'
  const readerLinks = materialLinks.filter(canReadInside)
  const otherLinks = materialLinks.filter((link) => !canReadInside(link) && link.sourceType !== 'audio')
  const materials = task && (task.steps?.length || readerLinks.length || otherLinks.length || materialLinks.some((link) => link.sourceType === 'audio')) ? <>{!task.assignmentUnits && !!task.steps?.length && <ol className="day-task-steps">{task.steps.map((step, index) => <Instruction key={index} item={step} index={index} familyAssigned={Boolean(task.familyOrigin)} />)}</ol>}{materialLinks.filter((link) => link.sourceType === 'audio').map((link) => <AudioPlayer key={link.sourceRef || link.url} link={link} />)}{groupAdjacentMaterialPages(readerLinks).map((group) => <MaterialReader key={group[0].url} links={group} parent={parent} />)}{otherLinks.map((link) => <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.title} <ExternalLink size={13} aria-hidden="true" /></a>)}</> : undefined
  // @see ../docs/modules/school-diary/day-page.md#numbered-sheet-and-quiz
  // A numbered teacher sheet remains its own task beside the linked quiz.
  const latest=chain.at(-1)
  if(!latest)return null
  const ownsAssignment=task&&!separateAssignment&&(task.kind==='read'||task.kind==='check')
  const title=reading?.title ?? (ownsAssignment ? task!.title : latest.title)
  const taskDomId=ownsAssignment ? `day-task-${task!.id}` : undefined
  return <TaskDisclosure subjectId={subjectId} task={task} id={taskDomId??`day-quiz-${chain[0].token}`} title={title} status={<ResultBadge input={quizResultInput(latest)} showPoints className="day-quiz-lineage-score"/>} meta={`Самопроверка · вопросов: ${latest.total}`} assignmentLabel={ownsAssignment?assignmentLabel:undefined}><QuizCard chain={chain} parent={parent} placementOptional={placementOptional} reading={reading} context={context} assignment={!separateAssignment && task && <><AssignmentBrief task={task} materialLinks={materialLinks} headingProvided={title} />{sourceEvidence}</>} materials={separateAssignment ? undefined : materials} headingProvided={title} id={taskDomId?`day-quiz-${chain[0].token}`:undefined} />{ownsAssignment&&workEvidence}{ownsAssignment&&Boolean(contextEvidence?.length)&&<WorkReview parent={parent} uploads={[]} review={{id:`context-${task!.id}`,taskId:task!.id,contextEvidence}}/>}</TaskDisclosure>
}

/** @see ../docs/modules/school-diary/day-page.md#instruction-provenance
 * @see ../docs/decisions/family-essay-assignment-2026-10-20.md */
function Instruction({ item, index, familyAssigned = false }: { item: DayInstruction; index: number; familyAssigned?: boolean }) {
  const source = typeof item === 'string' ? undefined : item.source
  const familyStep = familyAssigned && !source
  const uncertain = !familyStep && (!source || source.certainty === 'uncertain')
  const text = typeof item === 'string' ? item : item.text
  return <li><span>{text}</span>{' '}
    <details className={`day-instruction-source${uncertain ? ' uncertain' : ''}`}>
      <summary title={familyStep ? 'Этап семейной подготовки' : uncertain ? 'Источник не подтверждён. Показать пояснение' : `Откуда взят пункт ${index + 1}`} aria-label={familyStep ? 'Пояснение: этап семейной подготовки по просьбе родителя' : uncertain ? `Источник пункта ${index + 1} не подтверждён. Показать пояснение` : `Откуда взят пункт ${index + 1}`}>?</summary>
      <span className="day-instruction-source-body"><button className="day-instruction-source-close" type="button" aria-label="Закрыть пояснение" onClick={event => event.currentTarget.closest('details')?.removeAttribute('open')}>×</button>{familyStep ? <><b>Подготовка по просьбе родителя</b><span>Этот шаг относится к семейной практике и не является требованием учителя.</span></> : source ? <><b>{source.label}</b><span>{source.evidence}</span>{source.ref && <small>{source.ref}</small>}{uncertain && <em>Это не подтверждённое требование учителя.</em>}</> : <><b>Источник не указан</b><span>Не считай это дополнительным требованием учителя, пока источник не сверят.</span></>}</span>
    </details>
  </li>
}

function shortDate(date: string) { return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'Europe/Moscow' }).format(new Date(`${date}T12:00:00+03:00`)) }
function dayMonth(date: string) { return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' }).format(new Date(`${date}T12:00:00+03:00`)) }
function fives(count: number) { return count === 1 ? 'пятёрка' : count >= 2 && count <= 4 ? 'пятёрки' : 'пятёрок' }
function formatAverage(value: number) { return value.toFixed(2).replace('.', ',') }
function formatChange(value: number) { return `${value >= 0 ? '+' : '−'}${formatAverage(Math.abs(value))}` }
function localMinutes() { const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Moscow' }).format(new Date()).split(':').map(Number); return parts[0] * 60 + parts[1] }
function moscowToday() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) }
/** @see ../docs/modules/school-diary/day-page.md#day-page */
function activeView(page: DayPageData): 'homework' | 'school' {
  if (page.date !== moscowToday()) return 'school'
  const last = page.todaySchedule.map((lesson) => lesson.end).sort().at(-1)
  if (!last) return 'homework'
  const [hour, minute] = last.split(':').map(Number)
  return localMinutes() < hour * 60 + minute ? 'school' : 'homework'
}
function statusLabel(status: DayTask['status']) { return ({ verified: 'Проверено', 'needs-fix': 'Нужно исправить', partial: 'Часть сделана', unknown: 'Статус неизвестен' })[status] }
/** @see ../docs/modules/school-diary/grades.md#grade-badge */
function forecast(grades: { mark: number; weight: number }[], next: number, nextWeight: number, threshold: number) {
  const points = grades.reduce((sum, { mark, weight }) => sum + mark * weight, 0) + next * nextWeight
  const weight = grades.reduce((sum, { weight: value }) => sum + value, 0) + nextWeight
  const average = points / weight
  const needed = Math.max(0, Math.ceil((threshold * weight - points) / (5 - threshold) - 1e-8))
  return { average, needed }
}

type GradeSummary = DayPageData['gradeSummary'][number]
type GradeDetails = NonNullable<DayPageData['grades']>[number]
const scheduleGradeIds: Record<string, string> = {
  'Английский язык': 'english', 'Математика': 'math', 'Русский язык': 'russian',
  'Литература': 'literature', 'История': 'history', 'Биология': 'biology',
  'Технология': 'technology', 'Изобразительное искусство': 'art', 'ИЗО': 'art',
  'География': 'geography',
}
function isExcellent(summary: GradeSummary) { return summary.allFives === true }
function needsAttention(summary: GradeSummary) { return !isExcellent(summary) && summary.watch === true }
function canForecast(summary: GradeSummary, details?: GradeDetails) {
  if (!details?.scenario_verified || !details.grades?.length || details.grades.some(({ mark, weight }) => !Number.isFinite(mark) || !Number.isFinite(weight) || weight <= 0)) return false
  const points = details.grades.reduce((sum, { mark, weight }) => sum + mark * weight, 0)
  const weight = details.grades.reduce((sum, { weight: value }) => sum + value, 0)
  return Math.abs(points / weight - summary.average) < 0.015
}
/**
 * Компактная метка среднего с условным сценарием при наличии сверенных оценок.
 * @see ../docs/modules/school-diary/grades.md#grade-badge
 */
export function GradeBadge({ summary, details, threshold, asOf }: { summary?: GradeSummary; details?: GradeDetails; threshold?: number; asOf?: string }) {
  const [open, setOpen] = useState(false)
  const [nextMark, setNextMark] = useState(4)
  const [nextWeight, setNextWeight] = useState(1)
  if (!summary) return null
  const excellent = isExcellent(summary)
  const tone = gradeAverageTone(summary.average, needsAttention(summary), excellent)
  const reliable = canForecast(summary, details) && threshold != null && threshold > 0 && threshold < 5
  const result = reliable ? forecast(details!.grades, nextMark, nextWeight, threshold!) : null
  return <>
    <button type="button" className="day-grade-button" aria-expanded={open} aria-label={`Средний по предмету ${formatAverage(summary.average)}. ${open ? 'Скрыть' : 'Показать'} сценарий следующей оценки`} onClick={() => setOpen((value) => !value)}><GradeAverage value={formatAverage(summary.average)} tone={tone} excellent={excellent} /><ChevronDown size={14} aria-hidden="true" /></button>
    {open && <div className="day-grade-expand"><div className="day-grade-box">
      {result ? <>
        <div className="day-grade-toolbar"><span className="day-grade-expand-title">Оценка</span><div className="day-grade-choices" role="group" aria-label="Следующая оценка">{[3, 4, 5].map((mark) => <button key={mark} type="button" aria-pressed={nextMark === mark} onClick={() => setNextMark(mark)}>{mark}</button>)}</div><label className="day-grade-weight">Вес <select aria-label="Вес следующей оценки: ×1 обычная, ×2 условная" value={nextWeight} onChange={(event) => setNextWeight(Number(event.target.value))}><option value="1">×1</option><option value="2">×2</option></select></label></div>
        <p className="day-grade-result"><strong>{formatAverage(summary.average)} → {formatAverage(result.average)}</strong><span>{formatChange(result.average - summary.average)} · {result.needed === 0 ? 'ориентир сохранится' : `ещё ${result.needed} ${fives(result.needed)} до ориентира`}</span></p>
      </> : <p className="day-grade-unavailable">Прогноз ждёт сверки всех оценок. Текущий средний — {formatAverage(summary.average)}.</p>}
      <small>{asOf ? `Срез ${dayMonth(asOf)} · ` : ''}порог {threshold ? formatAverage(threshold) : 'не задан'} и вес ×2 условны · годовая отметка не рассчитана</small>
    </div></div>}
  </>
}

/**
 * Показывает план дня и связывает задания с фото, материалами и тестами.
 * @see ../docs/modules/school-diary/day-page.md#day-page
 * @see ../docs/modules/school-diary/day-page.md#day-navigation
 * @see ../docs/modules/families/access-and-state.md#state
 * @see ../docs/modules/synchronization/global-sync.md#status
 */
/** @see ../docs/shared/design/README.md#shell */
export default function DayPage({ token, parent, headerReturnTarget, olympiadScope }: { token: string; parent: boolean; headerReturnTarget: HTMLElement | null; olympiadScope?: { familyId: string; childId: string; olympiadId: string; taskId: string; testTokens: string[]; number?: number; quizTarget?: HTMLElement | null; sourcePhotoIds?: string[] } }) {
  /** @see ../docs/modules/school-diary/dashboard.md#day-navigation */
  const [requestedView] = useState(() => {
    const query = new URLSearchParams(window.location.search).get('tab')
    const stored = sessionStorage.getItem('education-day-initial-tab')
    sessionStorage.removeItem('education-day-initial-tab')
    return query ?? stored
  })
  const [returnToDashboard] = useState(() => {
    const saved = sessionStorage.getItem('education-day-dashboard-return') ?? ''
    return /^#\/days(?:-parent)?\/[A-Za-z0-9_-]{20,}$/.test(saved) ? saved.replace('#/days-parent/', '#/days/') : ''
  })
  const [page, setPage] = useState<DayPageData>()
  const [catalogState, setCatalogState] = useState<{ key: string; pages: Record<string, DayMaterialLink> }>({ key: '', pages: {} })
  const [helpRequests, setHelpRequests] = useState<DayHelp[]>([])
  const [guideSnapshot, setGuideSnapshot] = useState<{ token: string; guides: Record<string, ParentTaskPrivate> }>({ token: '', guides: {} })
  const [helpRole, setHelpRole] = useState<'checking' | 'student' | 'parent' | 'none'>('checking')
  /** @see ../docs/modules/school-diary/day-page.md#completed-subjects */
  const [subjectOpen, setSubjectOpen] = useState<Record<string, boolean>>({})
  const [view, setView] = useState<'homework' | 'school'>(olympiadScope || requestedView === 'homework' ? 'homework' : 'school')
  const [manualView, setManualView] = useState(Boolean(olympiadScope) || requestedView === 'homework' || requestedView === 'school')
  const [error, setError] = useState('')
  const quizOutcomes = useDayQuizOutcomes(page, page?.targetDate ?? '', setError)
  const tests: TestItem[] = Object.entries(quizOutcomes.tests).map(([quizToken, assignment]) => {
    const entry = quizOutcomes.boardEntries.find((item) => item.token === quizToken)
    const score = quizOutcomes.scores[quizToken]
    return {
      token: quizToken, testId: assignment.testId, linkedToTestId: assignment.linkedToTestId,
      title: entry?.title ?? assignment.title, description: assignment.description,
      subject: entry?.subject ?? assignment.subject, slug: entry?.slug ?? '', previewToken: entry?.previewToken,
      status: assignment.status, answered: countAnswered(assignment),
      total: requiredQuizQuestionCount(assignment), points: score?.points, maxPoints: score?.maxPoints,
      results: quizOutcomes.results?.[quizToken],
      createdAt: assignment.createdAt, startedAt: assignment.startedAt, updatedAt: assignment.updatedAt, submittedAt: assignment.submittedAt,
      followupRequested: Boolean(assignment.followupRequestedAt),
      familyOptional: Boolean(assignment.familyOptional),
    }
  })
  const { studentToken, evidenceKey, uploads, reviews, evidencePages, ready: evidenceReady } = useDayEvidence(page, token, setError)
  const chooseSubjectRequirement=useSubjectRequirementCommand(studentToken)
  const parentDecisions = useParentCompletions(evidenceKey, Boolean(page) && helpRole !== 'checking' && helpRole !== 'none')
  const taskGuides = parent && helpRole === 'parent' && guideSnapshot.token === studentToken ? guideSnapshot.guides : {}
  const { items: guidance, ready: guidanceReady, forTask: guidanceForTask } = useTaskGuidance(studentToken, helpRole, setError)
  const [localPhotos, setLocalPhotos] = useState<LocalPhoto[]>([])
  const [statusNow, setStatusNow] = useState(() => Date.now())
  const photoUrls = useRef(new Set<string>())
  const uploadJobs = useRef(new Map<string, Promise<void>>())
  /** @see ../docs/modules/school-diary/dashboard.md#schedule-homework-status */
  const [focusRequest] = useState<{dayToken:string;taskId:string}|null>(() => {
    const stored = sessionStorage.getItem('education-day-focus-task')
    sessionStorage.removeItem('education-day-focus-task')
    if (!stored) return null
    try { const request = JSON.parse(stored) as { dayToken: string; taskId: string }; return typeof request?.dayToken==='string'&&typeof request.taskId==='string'?request:null }
    catch { return null }
  })
  // LearningRoute resolves a canonical student link to the authenticated role.
  // Wait for that page before matching its verified aliases; never accept another day.
  const focusTaskId=focusRequest&&[token,page?.studentToken].includes(focusRequest.dayToken)?focusRequest.taskId:''
  const focusHandled = useRef({ initial: false, settled: false })
  const focusedQuizPlacement = focusTaskId.startsWith('quiz:') && page
    ? findQuizPlacement((page.testPlacements ?? []).filter((placement) => (placement.originDate ?? page.targetDate) === page.targetDate), tests, focusTaskId.slice(5))
    : undefined
  useEffect(() => {
    if (!focusTaskId) return
    const cancelPendingAlignment = () => { focusHandled.current.settled = true }
    window.addEventListener('wheel', cancelPendingAlignment, { passive: true })
    window.addEventListener('touchstart', cancelPendingAlignment, { passive: true })
    window.addEventListener('pointerdown', cancelPendingAlignment, { passive: true })
    window.addEventListener('keydown', cancelPendingAlignment)
    return () => {
      window.removeEventListener('wheel', cancelPendingAlignment)
      window.removeEventListener('touchstart', cancelPendingAlignment)
      window.removeEventListener('pointerdown', cancelPendingAlignment)
      window.removeEventListener('keydown', cancelPendingAlignment)
    }
  }, [focusTaskId])

  useEffect(() => () => { for (const url of photoUrls.current) URL.revokeObjectURL(url) }, [])
  const hasPendingUploads = uploads.some((upload) => upload.status === 'pending')
  useEffect(() => {
    if (!hasPendingUploads) return
    const timer = window.setInterval(() => setStatusNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [hasPendingUploads])
  useEffect(() => {
    const saved = localPhotos.filter((item) => item.state === 'saved' && uploads.some((upload) => upload.id === `${studentToken}:${item.id}` && (upload.status === 'pending' || upload.status === 'reviewed')))
    if (!saved.length) return
    for (const item of saved) { URL.revokeObjectURL(item.previewUrl); photoUrls.current.delete(item.previewUrl) }
    const ids = new Set(saved.map((item) => item.id))
    setLocalPhotos((current) => current.filter((item) => !ids.has(item.id)))
  }, [localPhotos, uploads, studentToken])

  useEffect(() => {
    let active = true
    const stop = watchDayPage(token, (data) => {
      if (!active) return
      if ((parent && data.kind !== 'parent') || (!parent && data.kind !== 'student')) { setError('Эта ссылка предназначена для другой страницы.'); return }
      if (olympiadScope) {
        if (data.familyId !== olympiadScope.familyId || data.childId !== olympiadScope.childId) { setError('Страница принадлежит другой семье.'); return }
        const subjects = data.subjects.map(subject => ({ ...subject, tasks: subject.tasks.filter(task => task.id === olympiadScope.taskId && task.optional === true && task.learningContext?.kind === 'olympiad' && task.learningContext.id === olympiadScope.olympiadId) })).filter(subject => subject.tasks.length)
        if (!subjects.length) { setError('Подготовка на этой странице недоступна.'); return }
        const placements = (data.testPlacements ?? []).filter(item => item.optional === true && olympiadScope.testTokens.includes(item.token) && subjects.some(subject => subject.id === item.subjectId))
        setPage({ ...data, subjects, testPlacements: placements, todaySchedule: [], targetSchedule: [], gradeSummary: [], grades: [], notices: [] })
      } else setPage(data)
    }, (cause) => { if (active) setError(reportUiError(cause, 'Страница задания')) })
    return () => { active = false; stop() }
  }, [token, parent, olympiadScope?.familyId, olympiadScope?.childId, olympiadScope?.olympiadId, olympiadScope?.taskId, olympiadScope?.testTokens.join('|')])
  const materialProjectionKey = page ? JSON.stringify({
    familyId: page.familyId, childId: page.childId, refs: unresolvedMaterialPageRefs(page),
  }) : ''
  const catalogPages = catalogState.key === materialProjectionKey ? catalogState.pages : {}
  useEffect(() => {
    if (!materialProjectionKey) return
    const { refs, familyId, childId } = JSON.parse(materialProjectionKey) as { refs: string[]; familyId?: string; childId?: string }
    if (!refs.length) return
    return watchMaterialPages(refs, familyId, childId, (pages) => setCatalogState({ key: materialProjectionKey, pages }), (cause) => {
      reportUiError(cause, 'Страницы учебника')
    })
  }, [materialProjectionKey])

  const hasPage = Boolean(page)
  useEffect(() => {
    let active = true
    if (!page) return
    void dayHelpSessionRole({ familyId: page.familyId, childId: page.childId }).then((role) => { if (active) setHelpRole(role ?? 'none') })
    return () => { active = false }
  }, [page])
  useEffect(() => {
    if (!hasPage || helpRole === 'checking' || helpRole === 'none') return
    return watchDayHelp(evidenceKey.split('|'), setHelpRequests, (cause) => {
      if ((cause as Error & { code?: string }).code === 'permission-denied') { setHelpRole('none'); setHelpRequests([]) }
      else setError(reportUiError(cause, 'Страница задания'))
    })
  }, [evidenceKey, hasPage, helpRole])
  useEffect(() => {
    if (!page || manualView) return
    const update = () => setView(activeView(page))
    update()
    const timer = window.setInterval(update, 60_000)
    return () => window.clearInterval(timer)
  }, [page, manualView])
  useEffect(() => {
    if (!page || view !== 'homework' || !focusTaskId) return
    const settled = evidenceReady && parentDecisions.ready
    if (focusHandled.current.settled || focusHandled.current.initial && !settled) return
    const frame = window.requestAnimationFrame(() => {
      const target = focusTaskId.startsWith('quiz:')
        ? document.getElementById(`day-quiz-${focusTaskId.slice(5)}`) ?? (focusedQuizPlacement && document.getElementById(focusedQuizPlacement.taskId ? `day-task-${focusedQuizPlacement.taskId}` : `day-quiz-${focusedQuizPlacement.token}`))
        : document.getElementById(focusTaskId) ?? document.getElementById(`day-task-${focusTaskId}`)
      if (!target) return
      if (target.closest('.day-subject-content[hidden], .problem-group-body[hidden]')) { focusHandled.current.settled = true; return }
      if (!focusHandled.current.initial) {
        let disclosure = target.closest('details')
        while (disclosure) { disclosure.open = true; disclosure = disclosure.parentElement?.closest('details') ?? null }
      }
      target.scrollIntoView({ behavior: 'auto', block: 'start' })
      target.classList.add('day-focused-task')
      focusHandled.current.initial = true
      if (settled) focusHandled.current.settled = true
      window.setTimeout(() => target.classList.remove('day-focused-task'), 5000)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [page, view, focusTaskId, evidenceReady, parentDecisions.ready, focusedQuizPlacement])
  const currentPlacements = useMemo(() => (page?.testPlacements ?? []).filter((placement) => (placement.originDate ?? page?.targetDate) === page?.targetDate), [page])
  const requiredDayTests = currentPlacements.flatMap((placement) => {
    const chain = quizChain(tests.find((item) => item.token === placement.token), tests)
    return chain.length && !placement.optional && !chain[0].familyOptional ? [chain[chain.length - 1]] : []
  })
  const quizStates = Object.fromEntries(tests.map((test) => [test.token, { status: test.status, testId: test.testId, linkedToTestId: test.linkedToTestId, title: test.title, followupRequested: test.followupRequested, familyOptional: test.familyOptional, slug: test.slug, previewToken: test.previewToken, answered: test.answered }]))
  const quizScores = Object.fromEntries(tests.filter((test) => test.points != null && test.maxPoints != null)
    .map((test) => [test.token, { points: test.points!, maxPoints: test.maxPoints! }]))
  const pending = (() => {
    if (!page) return 0
    const taskPending = page.subjects.flatMap((subject) => subject.tasks.map((task) => ({ subject, task }))).filter(({ task }) => (task.originDate ?? page.targetDate) === page.targetDate).filter(({ subject, task }) => {
      const placements = currentPlacements.filter((placement) => placement.subjectId === subject.id)
      const associated = withQuizPlacements(subject.tasks, placements).find(item => item.id === task.id)!
      // The heading must use the same evidence and completion rules as the cards.
      return lessonWorkItems([{ ...withVerifiedPlatformResult(associated, page.targetDate, evidencePages) }], uploads, reviews, parentDecisions.events, quizStates, quizScores).some((item) => item.state !== 'done')
    }).length
    const testPending = currentPlacements.filter((placement) => !page.subjects.some((subject) => quizTaskForPlacement(subject.tasks, currentPlacements.filter((item) => item.subjectId === subject.id), placement))
      && !['done', 'optional'].includes(quizRequirement(placement.token, quizStates, quizScores, placement.optional).state)).length
    return taskPending + testPending
  })()
  const currentSubjects = page ? page.subjects.map((subject) => {
    const tasks = subject.tasks.filter((task) => (task.originDate ?? page.targetDate) === page.targetDate)
      .map((task) => withVerifiedPlatformResult(task, page.targetDate, evidencePages))
    const placements = currentPlacements.filter((placement) => placement.subjectId === subject.id)
    return { ...subject, tasks: withQuizPlacements(tasks, placements) }
  })
    .filter((subject) => subject.tasks.length || currentPlacements.some((placement) => placement.subjectId === subject.id && !placement.taskId)) : []
  const workItems = (tasks: DayTask[]) => lessonWorkItems(tasks, uploads, reviews, parentDecisions.events, quizStates, quizScores)
  const referencedWorkItems = (subject: (typeof currentSubjects)[number]) => {
    const referenceTask = subject.tasks.find((task) => task.referenceDate)
    const referencePage = referenceTask && evidencePages.find((candidate) => candidate.targetDate === referenceTask.referenceDate)
    const referenceSubject = referencePage?.subjects.find((candidate) => candidate.id === subject.id)
    return referenceSubject ? workItems(referenceSubject.tasks.map((task) => withVerifiedPlatformResult(task, referencePage!.targetDate, evidencePages))) : []
  }
  const visibleGuideIds = parent && page && view === 'homework'
    ? visibleGuideTaskIds(currentSubjects, olympiadScope ? Object.fromEntries(currentSubjects.map(subject => [subject.id, subjectOpen[subject.id] ?? true])) : subjectOpen, (subject) => {
      const items = [...workItems(subject.tasks), ...referencedWorkItems(subject)]
      return items.length > 0 && items.every((item) => item.state === 'done')
    }) : []
  const guideReadKey = JSON.stringify(visibleGuideIds)
  const hasGuidePage = Boolean(page)
  useEffect(() => {
    if (!parent || !hasGuidePage || helpRole !== 'parent') return
    let active = true
    const stop = watchDayTaskGuides(studentToken, (guides) => { if (active) setGuideSnapshot({ token: studentToken, guides }) }, (cause) => {
      if (!active) return
      setGuideSnapshot({ token: '', guides: {} })
      if ((cause as Error & { code?: string }).code === 'permission-denied') setHelpRole('none')
      setError(reportUiError(cause, 'Ориентиры для проверки'))
    }, { taskIds: JSON.parse(guideReadKey) as string[] })
    return () => { active = false; stop() }
  }, [parent, hasGuidePage, helpRole, studentToken, guideReadKey])
  async function sendPhoto(photo: LocalPhoto) {
    const intake = Boolean(olympiadScope && page?.subjects.some(subject => subject.tasks.some(task => task.id === photo.taskId && task.sourceIntake?.kind === 'olympiad-sheet')))
    setLocalPhotos((current) => current.map((item) => item.id === photo.id && item.state !== 'deleting' ? { ...item, state: 'uploading', error: undefined } : item))
    try {
      await uploadDayPhoto(studentToken, photo.taskId, photo.file, photo.id, page)
      if (intake) traceOlympiad('source-upload-queued', 'product', 'student', 1)
      setLocalPhotos((current) => current.map((item) => item.id === photo.id && item.state !== 'deleting' ? { ...item, state: 'saved' } : item))
    } catch (cause) {
      if (intake) traceOlympiad('source-upload-failed', 'product', 'student', 1)
      reportUiError(cause, 'Загрузка фото')
      setLocalPhotos((current) => current.map((item) => item.id === photo.id && item.state !== 'deleting'
        ? { ...item, state: 'failed', error: cause instanceof Error ? cause.message : 'Не удалось загрузить фото.' } : item))
    }
  }
  function queuePhotoUpload(photo: LocalPhoto) {
    const job = sendPhoto(photo)
    uploadJobs.current.set(photo.id, job)
    void job.finally(() => { if (uploadJobs.current.get(photo.id) === job) uploadJobs.current.delete(photo.id) })
  }
  async function deletePhoto(qualifiedId: string) {
    const colon = qualifiedId.indexOf(':')
    if (colon < 1) throw new Error('Не удалось определить фото. Обновите страницу.')
    const ownerToken = qualifiedId.slice(0, colon)
    const uploadId = qualifiedId.slice(colon + 1)
    const local = localPhotos.find((photo) => photo.id === uploadId)
    if (local) setLocalPhotos((current) => current.map((photo) => photo.id === uploadId ? { ...photo, state: 'deleting' } : photo))
    try {
      await uploadJobs.current.get(uploadId)
      await removePendingDayPhoto(ownerToken, uploadId)
      if (local) {
        URL.revokeObjectURL(local.previewUrl)
        photoUrls.current.delete(local.previewUrl)
        setLocalPhotos((current) => current.filter((photo) => photo.id !== uploadId))
      }
    } catch (cause) {
      if (local) setLocalPhotos((current) => current.map((photo) => photo.id === uploadId ? { ...photo, state: 'failed', error: cause instanceof Error ? cause.message : 'Не удалось удалить фото.' } : photo))
      throw cause
    }
  }
  function attach(task: { id: string }, files: File[]) {
    if (!files.length) return
    if (olympiadScope && page?.subjects.some(subject => subject.tasks.some(item => item.id === task.id && item.sourceIntake?.kind === 'olympiad-sheet'))) traceOlympiad('source-selected', 'product', 'student', files.length)
    const photos = files.map((file) => {
      const previewUrl = URL.createObjectURL(file)
      photoUrls.current.add(previewUrl)
      return { id: crypto.randomUUID(), taskId: task.id, file, previewUrl, state: 'uploading' as const }
    })
    setLocalPhotos((current) => [...current, ...photos])
    for (const photo of photos) queuePhotoUpload(photo)
  }

  /** Resolved notes remain evidence when the read task moves into QuizCard.
   * @see ../docs/modules/materials/material-clarification.md */
  /** @see ../docs/modules/school-diary/day-page.md#stage-assessments */
  function quizWorkEvidence(task?: DayTask) {
    if (!task || task.referenceDate || task.problems?.length || !(task.kind === 'written' || task.submission || task.outputKind)) return null
    return <>{pupilCanAddPhoto(task, parent) && <div className="day-task-actions"><PhotoUploadControl label="Загрузить решение" onPhotos={files => attach(task, files)} /></div>}
      <TaskWorkEvidence layout="day" taskId={task.id} taskTitle={task.title} studentToken={studentToken} uploads={uploads} localPhotos={localPhotos.filter(photo => photo.taskId === task.id)} review={reviews.find(review => review.taskId === task.id)} now={statusNow} pages={[page!, ...(evidencePages ?? [])]} onRetry={queuePhotoUpload} onDelete={parent ? undefined : deletePhoto} /></>
  }
  function sourceEvidence(task?: DayTask) {
    const request = task?.materialRequest
    if (!task || request?.state !== 'resolved') return undefined
    const review = reviews.find(item => item.taskId === task.id && item.purpose === 'source-material')
    return <><MaterialRequest request={request} label="Тема уточнена" detail={request.resolvedTopic ?? ''} analysis={review?.sourceAnalysis} parent={parent} phase="identified" />
      <WorkPhotoGallery taskTitle={task.title} evidenceLabel="Материал для самопроверки" studentToken={studentToken} uploads={taskUploadPresentation(uploads, task.id).owned} localPhotos={localPhotos.filter(photo => photo.taskId === task.id)} review={review} now={statusNow} onRetry={queuePhotoUpload} onDelete={deletePhoto} /><LinkedWorkPhotos taskId={task.id} uploads={uploads} pages={[page, ...(evidencePages ?? [])]} /></>
  }
  if (error === DATA_UPDATE_MESSAGE) return <DataCompatibilityNotice />
  if (error && !page) return <div className="day-error"><h1>Не получилось открыть страницу</h1><p>{error}</p></div>
  if (!page) return <p className="day-loading">Загружаем страницу дня…</p>
  const noSpecialHomework = page.targetSchedule.some((lesson) => /Спецкурс|Специальный курс/i.test(lesson.subject))
    && !currentSubjects.some((subject) => subject.id === 'special')
  const currentTaskIds = new Set(currentSubjects.flatMap((subject) => subject.tasks.map((task) => task.id)))
  const lastChange = page.changes?.[0]
  const sourceNotices = (page.sourceOnlyEntries ?? []).filter((entry) => entry.kind === 'notice')
  const currentAdded = lastChange?.added.filter((id) => currentTaskIds.has(id)) ?? []
  const currentChanged = lastChange?.changed.filter((id) => currentTaskIds.has(id)) ?? []

  return <>{headerReturnTarget && createPortal(<a className="day-return day-return-header" href={returnToDashboard || '#/'} aria-label="На главную"><ArrowLeft size={20} aria-hidden="true"/><span>На главную</span></a>, headerReturnTarget)}<div className={`day-page ${parent ? 'day-parent' : 'day-student'}${olympiadScope ? ' day-olympiad' : ''}`}>
    {!olympiadScope && <a className="day-return day-return-content" href={returnToDashboard || '#/'} aria-label="На главную"><ArrowLeft size={20} aria-hidden="true"/><span>На главную</span></a>}
    {!olympiadScope && <section className="day-hero">
      <div className="day-heading-copy"><h1>{view === 'school' ? 'Расписание' : 'Задания'}</h1>
      <time dateTime={view === 'school' ? page.date : page.targetDate}>{shortDate(view === 'school' ? page.date : page.targetDate).replace(/^./u, letter => letter.toUpperCase())}</time></div>
      <div className="day-heading-tools"><StatusDetails className="day-summary" status={pending?'ready':'complete'} label={pending===1?'Осталось 1 действие':`Осталось действий: ${pending}`} value={<strong>{pending}</strong>}>
       {requiredDayTests.length>0&&<p>{requiredDayTests.filter(test=>test.status==='submitted').length} из {requiredDayTests.length} обязательных тестов завершено</p>}
      </StatusDetails><StatusDetails label="О дне" icon={<Info size={19} aria-hidden="true"/>}>
       <p>{parent?'Панель родителя':'Мой план'} · {shortDate(page.date)}</p>
       {view==='homework'&&currentSubjects.some(subject=>subject.tasks.some(task=>task.dueDate&&task.dueDate!==page.targetDate))&&<p>Отдельные сроки указаны у заданий.</p>}
       {parent?page.parentNotes?.map((note,index)=><p key={`note-${index}`}>{note}</p>):page.notices.map((notice,index)=><p key={`notice-${index}`}>{notice}</p>)}
       {parent&&(currentAdded.length>0||currentChanged.length>0)&&<p>Добавлено: {currentAdded.length}. Уточнено: {currentChanged.length}.</p>}
       {sourceNotices.map(entry=><p key={entry.id}><b>МЭШ{page.subjects.find(subject=>subject.id===entry.subjectId)?.name?` · ${page.subjects.find(subject=>subject.id===entry.subjectId)!.name}`:''}</b> · {entry.rawText}</p>)}
      </StatusDetails></div>
    </section>}

    {!olympiadScope && <SharedTabs label="Раздел страницы дня" value={view} options={[{ id: 'school', label: 'Расписание' }, { id: 'homework', label: 'Задания' }]} onChange={next => { setManualView(true); setView(next) }} />}
    {error && <div className="day-inline-error" role="alert">{error}</div>}

    {view === 'school' ? <section className="day-schedule-panel">
      <h2>Расписание · {shortDate(page.date)}</h2>
      <p>Проводимые уроки по МЭШ с учётом семейных уточнений.{page.gradeAsOf && ` Средние оценки — по срезу на ${dayMonth(page.gradeAsOf)}.`}</p>
      <div className="day-timeline">{page.todaySchedule.map((lesson, index) => {
        const id = scheduleGradeIds[lesson.subject]
        const summary = page.gradeSummary.find((item) => item.id === id)
        const grade = page.grades?.find((item) => item.id === id)
        return <div className="day-lesson" key={`${lesson.start}-${index}`}><time>{lesson.start}<br />{lesson.end}</time><div className="day-lesson-main"><div className="day-lesson-heading"><strong>{lesson.subject}</strong><GradeBadge summary={summary} details={grade} threshold={page.workingThreshold} asOf={page.gradeAsOf} /></div>{lesson.homework && <p>{lesson.homework}</p>}</div></div>
      })}</div>
      <h3>{shortDate(page.targetDate).replace(/^./u, letter => letter.toUpperCase())}</h3>
      <div className="day-next-schedule">{page.targetSchedule.map((lesson, index) => <span key={`${lesson.start}-${index}`}>{lesson.start} {lesson.subject}</span>)}</div>
    </section> : <>
      {!olympiadScope && currentSubjects.length === 0 && sourceNotices.length === 0 && <div className="day-notices"><p>На эту дату задания в МЭШ пока не указаны.</p></div>}

      <div className="day-subject-list">{currentSubjects.map((subject) => {
        const summary = page.gradeSummary.find((item) => item.id === subject.id)
        const grade = page.grades?.find((item) => item.id === subject.id)
        const subjectPlacements = currentPlacements.filter((placement) => placement.subjectId === subject.id)
        const lineages = subjectPlacements.map((placement) => ({ placement, chain: quizChain(tests.find((item) => item.token === placement.token), tests) })).filter(({ chain }) => chain.length > 0)
        const lineageByToken = new Map(lineages.map(({ placement, chain }) => [placement.token, chain]))
        const referencedItems = referencedWorkItems(subject)
        const standalonePlacements = subjectPlacements.filter((placement) => !subject.tasks.some((task) => task.testToken === placement.token || task.materialRequest?.state==='open'&&assignmentOwnsQuiz(task,placement.token)))
        const subjectItems = [...workItems(subject.tasks), ...standalonePlacements.flatMap((placement) => {
          const requirement = requiredQuizRequirement(placement.token, quizStates, quizScores)
          return requirement ? [{ id: `quiz:${placement.token}`, title: 'Самопроверка', ...requirement }] : []
        }), ...referencedItems]
        const doneCount = subjectItems.filter((item) => item.state === 'done').length
        const assignments = assignmentProgress(subject.tasks, (task) => workItems([task]))
        const numberedSheet = subject.tasks.length === 1 && Boolean(subject.tasks[0].problems?.length)
        const numberedProblemIds = new Set(numberedSheet && taskRequired(subject.tasks[0],parentDecisions.events) ? subject.tasks[0].problems!.filter((problem) => problemRequired(problem) && (!problem.variantId || practiceRequired(subject.tasks[0], problem.variantId, parentDecisions.events))).map((problem) => problem.id) : [])
        const subjectVariantView = numberedSheet ? practiceVariantView(subject.tasks[0].problems!, reviews, uploads, parentDecisions.events,
          localPhotos.filter(photo => subject.tasks[0].problems!.some(problem => problem.id === photo.taskId) && !uploads.some(upload => upload.id === `${studentToken}:${photo.id}` && upload.status === 'reviewed')).length,
          evidenceReady && parentDecisions.ready) : null
        const numberedDone = subjectItems.filter((item) => numberedProblemIds.has(item.id) && item.state === 'done').length
        const meshOnlyTasks = subject.tasks.filter((task) => !task.familyOrigin && !task.problems?.length)
        const subjectDone = assignments.multiple ? assignments.complete : subjectItems.length > 0 && subjectItems.every((item) => item.state === 'done')
        const focused = Boolean(focusTaskId && (subject.tasks.some((task) => task.id === focusTaskId || task.problems?.some((problem) => problem.id === focusTaskId)) || subjectPlacements.some((placement) => placement.token === focusedQuizPlacement?.token)))
        const expanded = olympiadScope ? subjectOpen[subject.id] ?? true : isSubjectExpanded(subject.id, subjectDone, subjectOpen, focused)
        const lineageCards = <>{lineages.map(({ placement, chain }) => {
              if(subject.tasks.some(task=>assignmentOwnsQuiz(task,placement.token)))return null
              const task = subject.tasks.find((item) => item.testToken === placement.token)
              const materialLinks = task ? [...new Map([
                ...(page.materialLinks?.[task.id] ?? []),
                ...(page.taskPageRefs?.[task.id] ?? []).flatMap(ref => catalogPages[ref] ? [{...catalogPages[ref],catalogRef:ref}] : []),
              ].map((link) => [link.sourceRef || link.url, link])).values()] : []
              const assignmentIndex = task ? subject.tasks.findIndex((item) => item.id === task.id) : -1
              return <QuizLineageCard subjectId={subject.id} key={`lineage-${placement.token}`} chain={chain} parent={parent} placementOptional={placement.optional} reading={olympiadScope ? olympiadPracticeTheory[chain[0]?.slug] : undefined} task={task} materialLinks={materialLinks} assignmentLabel={assignments.multiple && assignmentIndex >= 0 ? `Задание ${assignmentIndex + 1} из ${assignments.total}` : undefined} separateAssignment={Boolean(task?.problems?.length)} sourceEvidence={sourceEvidence(task)} workEvidence={quizWorkEvidence(task)} contextEvidence={reviews.find(review=>review.taskId===task?.id)?.contextEvidence} />
            })}</>
        const standaloneCards = <>{currentPlacements.filter((placement) => placement.subjectId === subject.id && !placement.taskId).map((placement) => {
              if(subject.tasks.some(task=>assignmentOwnsQuiz(task,placement.token)))return null
              const test = tests.find((item) => item.token === placement.token)
              const chain = lineageByToken.get(placement.token)
              if (chain) return null
              return test ? <QuizCard key={placement.token} chain={quizChain(test, tests)} parent={parent} placementOptional={placement.optional} reading={olympiadScope ? olympiadPracticeTheory[test.slug] : undefined} id={`day-quiz-${placement.token}`} /> : <p key={placement.token} className="day-loading">Загружаем тест…</p>
            })}</>
        return <section className={`day-subject day-subject-${subject.id}${numberedSheet ? ' has-numbered-sheet' : ''}${subjectDone ? ' is-done' : ''}${expanded ? '' : ' is-collapsed'}`} key={subject.id}>
          {!olympiadScope&&<SubjectHeader name={subject.name} expanded={expanded} onToggle={()=>setSubjectOpen(current=>({...current,[subject.id]:!expanded}))} requirements={{name:subject.name,tasks:subject.tasks,events:parentDecisions.events,parent,ready:parentDecisions.ready&&helpRole==='parent',onChange:next=>chooseSubjectRequirement(subject.tasks,next)}} metrics={<>
              {numberedSheet && subjectVariantView ? !expanded&&<StatusDetails className="day-subject-result day-subject-assignment-count" label={`${subjectVariantView.label}${numberedProblemIds.size ? `; обязательная часть ${numberedDone} из ${numberedProblemIds.size}` : ''}`} status={subjectVariantView.status === 'verified' || subjectVariantView.status === 'accepted' ? 'complete' : subjectVariantView.status === 'needs-fix' ? 'needs-fix' : subjectVariantView.status === 'partial' ? 'partial' : subjectVariantView.status === 'in-progress' ? 'waiting' : 'ready'} value={`${subjectVariantView.completed} из ${subjectVariantView.total}`}/>
                : assignments.multiple && assignments.requiredTotal ? <StatusDetails className={`day-subject-assignment-count${assignments.complete?' is-complete':''}`} label={`${assignments.completed} из ${assignments.requiredTotal} обязательных заданий выполнено`} status={assignments.complete?'complete':assignments.completed?'partial':'ready'} value={`${assignments.completed} из ${assignments.requiredTotal}`}/>
                : subjectDone && <StatusDetails className="day-subject-complete" label={`Выполнено ${doneCount} из ${subjectItems.length}`} status="complete" value={`${doneCount} из ${subjectItems.length}`}/>}
              <GradeBadge summary={summary} details={grade} threshold={page.workingThreshold} asOf={page.gradeAsOf} /></>}/>}
          <div className="day-subject-content" hidden={!expanded}>{!olympiadScope&&!numberedSheet&&subject.materials&&<p className="day-subject-materials">{subject.materials}</p>}{!olympiadScope && !numberedSheet && !['Новое задание МЭШ. Подробный разбор готовится.', 'Точная запись МЭШ. Подробный разбор готовится.'].includes(subject.summary) && <p className="day-subject-summary">{subject.summary}</p>}
            {!olympiadScope && parent && meshOnlyTasks.length > 0 && <details className="day-mesh"><summary>Как записано в МЭШ</summary>{assignments.multiple ? meshOnlyTasks.map((task) => <p key={task.id}><b>Задание {subject.tasks.indexOf(task) + 1}.</b> {task.meshText ?? task.title}</p>) : <p>{subject.mesh}</p>}</details>}
            <div className="day-task-list">{olympiadScope?.quizTarget !== undefined ? olympiadScope.quizTarget && createPortal(lineageCards, olympiadScope.quizTarget) : lineageCards}
            {subject.tasks.map((task, assignmentIndex) => {
              // A written task may also have a linked self-check. The test must
              // never replace the notebook submission and its photo action.
              if (!task.assignmentUnits && !task.problems?.length && (task.kind === 'read' || task.kind === 'check') && task.testToken && lineageByToken.has(task.testToken)) {
                const guide = parent ? taskGuides[task.id]?.guide : undefined
                return guide ? <ParentTaskGuide key={task.id} guide={guide} review={reviews.find(item => item.taskId === task.id)} decisions={parentDecisions.events} /> : null
              }
              const taskLinks = [...new Map([
                ...(page.materialLinks?.[task.id] ?? []),
                ...(page.taskPageRefs?.[task.id] ?? []).flatMap(ref => catalogPages[ref] ? [{...catalogPages[ref],catalogRef:ref}] : []),
              ].map((link) => [link.sourceRef || link.url, link])).values()]
              const standaloneTest = task.testToken ? tests.find((item) => item.token === task.testToken) : undefined
              if (!task.assignmentUnits && !task.problems?.length && (task.kind === 'read' || task.kind === 'check') && standaloneTest) return <QuizLineageCard subjectId={subject.id} key={task.id} chain={quizChain(standaloneTest, tests)} parent={parent} task={task} materialLinks={taskLinks} assignmentLabel={assignments.multiple ? `Задание ${assignmentIndex + 1} из ${assignments.total}` : undefined} sourceEvidence={sourceEvidence(task)} workEvidence={quizWorkEvidence(task)} contextEvidence={reviews.find(review=>review.taskId===task?.id)?.contextEvidence} />
              const unitSourceRefs=new Set(task.assignmentUnits?.items.flatMap(unit=>unit.sourceRefs)??[])
              const ungroupedLinks=taskLinks.filter(link=>!unitSourceRefs.has(assignmentUnitSourceRef(link)))
              const readerGroups = groupAdjacentMaterialPages(ungroupedLinks.filter(canReadInside))
              const otherLinks = ungroupedLinks.filter((link) => !canReadInside(link) && link.sourceType !== 'audio')
              const needsTextbook = task.materialStatus?.state === 'textbook-page-needed' && !taskLinks.some((link) => link.sourceType === 'textbook-page')
              const needsTeacherAttachment = task.materialStatus?.state === 'teacher-attachment-needed' && !taskLinks.some((link) => link.sourceType === 'teacher-attachment')
              const taskUploads = uploads.filter((upload) => uploadMatchesTask(upload, task.id))
              const cdzTask = isCdzTask(task)
              const presentationActions = subjectDecisionPlan(task, subject.id).actions
              const organizationOnly = presentationActions.length > 0 && presentationActions.every(action => ['organization', 'information'].includes(action.presentationContractId))
              const externalPlatform = !cdzTask && presentationActions.some(action => action.presentationContractId === 'platform')
              const originalReview = reviews.find((item) => item.taskId === task.id)
              const cdzReceiptLabel = cdzContextResultLabel(task, originalReview)
              const stageResults = stageAssessmentResults(task, quizStates, quizScores)
              const review = stageAssessmentReview(originalReview, stageResults)
              const materialView = materialRequestView(task, taskUploads, review)
              const requestUnit = assignmentMaterialRequestUnit(task)
              const standaloneSource = Boolean(materialView && !requestUnit && task.materialRequest?.state === 'open' && !task.learnerFlow)
              const sourceUpload = materialRequestUploadTarget(task,parent)
              const accepted = parentAccepted(review, parentDecisions.events)
              const familyStageComplete = stageCompletion(review, parentDecisions.events)?.complete ?? false
              // A parent learning route owns its verdict, but still shows the same marked work.
              // @see ../docs/modules/reviews/marked-work-sheet.md
              const hasCorrections = review?.studentFeedback?.presentation?.checklist?.purpose === 'corrections'
              const separateReview = hasCorrections || Boolean(review?.contextEvidence?.length) || !(stageResults.length && familyStageComplete) && review?.purpose !== 'source-material' && showSeparateWorkReview(parent, taskGuides[task.id]?.guide?.presentation, canAcceptCorrectAnswer(review), Boolean(review?.assessmentBasis?.disputedRequirements?.length || review?.requirementChecks?.length))
              const criterionPending = review?.assessmentBasis?.outcome === 'unresolved'
              const familyActions = requiredFamilyActions(review, parentDecisions.events)
              const processing = activeProcessing(review, taskUploads)
              const taskStatus = familyStageComplete ? 'verified' : criterionPending ? 'unknown' : accepted ? 'verified' : review?.status && review.status !== 'cannot-assess' ? review.status : task.status
              const localTaskPhotos = localPhotos.filter((photo) => photo.taskId === task.id)
              const hasDocument = taskUploads.some(upload => workFilePresentation(upload).kind !== 'photo') || localTaskPhotos.some(photo => workFilePresentation(photo.file).kind !== 'photo')
              const uploadingLabel = hasDocument ? 'Файл загружается' : 'Фото загружается'
              const priorWork = taskUploads.some((upload) => upload.status === 'reviewed')
              const newWork = taskUploads.some((upload) => upload.status === 'pending') || localTaskPhotos.some((photo) => photo.state === 'saved' && !taskUploads.some((upload) => upload.id === `${studentToken}:${photo.id}`))
              const uploadingWork = taskUploads.some((upload) => ['requested', 'awaiting-upload', 'uploaded'].includes(upload.status)) || localTaskPhotos.some((photo) => photo.state === 'uploading')
              const workCovered = workCoverageComplete(review) && !familyActions.length && !newWork && !uploadingWork
              const linkedTest = tests.find((item) => item.token === task.testToken)
              const readPassed = (task.kind === 'read' || task.kind === 'check') && task.testToken && quizRequirement(task.testToken, quizStates, quizScores).state === 'done'
              const referenceDone = Boolean(task.referenceDate && referencedItems.length && referencedItems.every((item) => item.state === 'done'))
              const verified = !materialView && (referenceDone || !task.referenceDate && (taskStatus === 'verified' || readPassed))
              const submitted = (task.kind === 'written' || task.kind === 'check') && newWork
              // @see ../docs/modules/school-diary/dashboard.md#reference-only-homework
              const state = task.sourceIntake?.kind === 'olympiad-sheet' ? newWork || priorWork ? 'Лист получен · ожидает обработки' : uploadingWork ? uploadingLabel : parent ? 'Можно добавить лист' : 'Добавь свои задачи' : materialView ? materialView.label : task.referenceDate ? referencedItems.length ? `${referenceDone ? 'Готово' : 'Осталось'} · ДЗ за ${dayMonth(task.referenceDate)} · ${referencedItems.filter((item) => item.state === 'done').length} из ${referencedItems.length}` : `См. ДЗ за ${dayMonth(task.referenceDate)}` : task.problems?.length ? `Задачи: ${task.problems.length}` : task.kind === 'written'
                ? taskStatus === 'verified' ? 'Готово · проверено' : processing ? 'Проверяем работу' : newWork ? hasDocument ? 'Новая работа · ждёт проверки' : 'Новое фото · ждёт проверки' : uploadingWork ? uploadingLabel : familyActions.length ? 'Доработать по решению родителя' : workCovered ? 'Работа сдана · оценка неясна' : criterionPending && review ? reviewHeadline(review) : priorWork ? taskStatus === 'needs-fix' ? 'Работа проверена · исправить' : taskStatus === 'partial' ? 'Работа проверена · дополнить' : 'Работа сохранена' : statusLabel(taskStatus)
                : task.kind === 'read' ? task.testToken && quizRequirement(task.testToken, quizStates, quizScores).state === 'optional' ? 'Самопроверка доступна' : readPassed ? `Чтение подтверждено · ${linkedTest?.points}/${linkedTest?.maxPoints} верно` : linkedTest?.status === 'submitted' ? linkedTest.points == null ? 'Проверяем тест' : `Нужен разбор · ${linkedTest.points}/${linkedTest.maxPoints}` : 'Нужен тест' : cdzTask ? task.platformResult?.state === 'completed' ? cdzResultLabel(task.platformResult) : cdzReceiptLabel || (verified ? 'Готово · проверено' : processing ? 'Проверяем результат ЦДЗ' : newWork ? 'Скриншот ЦДЗ получен · ждёт проверки' : uploadingWork ? 'Скриншот загружается' : 'Нужен скриншот результата ЦДЗ') : organizationOnly ? 'Организационное действие' : externalPlatform ? verified ? 'Результат проверен' : newWork ? 'Результат получен · ждёт проверки' : 'Ожидает результата' : statusLabel(taskStatus)
              const uploadLabel = task.sourceIntake?.kind === 'olympiad-sheet' ? 'Добавить свои задачи' : materialView ? newWork || uploadingWork ? 'Добавить ещё записи' : 'Загрузить записи' : cdzTask || externalPlatform ? platformUploadLabel({cdz:cdzTask,receipt:Boolean(cdzReceiptLabel),pending:Boolean(newWork || uploadingWork)}) : newWork || uploadingWork ? 'Добавить ещё файл' : familyActions.length ? 'Загрузить доработку' : criterionPending ? 'Добавить файл' : priorWork ? taskStatus === 'needs-fix' ? 'Загрузить исправление' : 'Загрузить продолжение' : 'Загрузить решение'
              // Every current non-test task accepts learner evidence.
              // Review status and source classification must not hide its uploader.
              const canUpload = !organizationOnly && pupilCanAddPhoto(task, parent)
              const showSubmission = !task.sourceIntake && !materialView && !task.problems?.length && task.kind === 'written' && !verified && (!priorWork || newWork || uploadingWork || criterionPending || taskStatus === 'needs-fix' || taskStatus === 'partial')
              const submission = task.submission
              const submissionInstructions=<>
                {submission?.lead && <p>{submission.lead}</p>}
                {!!submission?.items?.length && <ol>{submission.items.map((item, index) => <Instruction key={index} item={item} index={index} familyAssigned={Boolean(task.familyOrigin)} />)}</ol>}
                {submission?.photo && <p className="day-submission-photo"><b>На фото</b><span>{submission.photo}</span></p>}
                {!submission?.lead && !submission?.items?.length && !submission?.photo && <p>{submission?.description ?? `Страница тетради с результатом задания «${task.title}». Номер и ответ должны читаться.`}</p>}
              </>
              const renderProblem = (problem: DayProblem) => {
                const problemUploads = uploads.filter((upload) => uploadMatchesTask(upload, problem.id))
                const problemPhotos = localPhotos.filter((photo) => photo.taskId === problem.id)
                const problemReview = reviews.find((item) => item.taskId === problem.id)
                const problemAccepted = parentAccepted(problemReview, parentDecisions.events)
                const state = problemCardState(problemUploads, problemReview, problemPhotos.some((photo) => photo.state === 'uploading'), statusNow, problemAccepted)
                return <ProblemTaskCard subjectId={subject.id} studentToken={studentToken} owner={{ familyId: page.familyId, childId: page.childId }} problem={problem} state={state} key={problem.id} links={taskLinks} parent={parent} guide={taskGuides[problem.id]?.guide} {...guidanceForTask(problem.id, taskGuides[problem.id]?.guide)} onStageChoice={parent && helpRole === 'parent' && problemReview && taskGuides[problem.id]?.guide ? (stage, required) => recordStageChoice(problemReview, taskGuides[problem.id]!.guide!, stage.id, required) : undefined} sourceResearch={taskGuides[problem.id]?.sourceResearch} help={helpRequests.find((item) => item.taskId === problem.id)} review={problemReview} uploads={problemUploads} accepted={problemAccepted} canDecide={helpRole === 'parent'} onDecision={parent && canAcceptCorrectAnswer(problemReview) && problemReview ? (action) => recordParentCompletion(problemReview, action) : undefined} decisions={parentDecisions.events} onRequirementChoice={parent && problemReview?.assessmentBasis?.disputedRequirements?.length ? (id, action) => recordRequirementChoice(problemReview, id, action) : undefined} helpAccess={helpRole === 'checking' ? 'checking' : helpRole === 'student' ? 'ready' : 'login-required'} onRequestHelp={!parent && subject.id === 'special' && helpRole === 'student' ? async (taskId, revision, kind, text) => { await requestDayHelp(studentToken, taskId, revision, kind, text) } : undefined} onPhotos={(files) => attach(problem, files)}>
                  <TaskWorkEvidence layout="day" taskId={problem.id} taskTitle={problemCardHeading(problem)} studentToken={studentToken} uploads={uploads} localPhotos={problemPhotos} review={problemReview} now={statusNow} pages={[page, ...(evidencePages ?? [])]} onRetry={queuePhotoUpload} onDelete={deletePhoto} />
                </ProblemTaskCard>
              }
              if (olympiadScope && task.sourceIntake?.kind === 'olympiad-sheet') return <OlympiadSourceQueue key={task.id} parent={parent} studentToken={studentToken} uploads={taskUploadPresentation(uploads, task.id).owned} localPhotos={localTaskPhotos} review={review} now={statusNow} onPhotos={files => attach(task, files)} onRetry={queuePhotoUpload} onDelete={deletePhoto} processedIds={olympiadScope.sourcePhotoIds} />
              if (olympiadScope && !task.problems?.length && task.kind === 'written') {
                const fallbackState = taskStatus === 'verified' ? { label: 'Проверено', tone: 'verified' as const } : taskStatus === 'needs-fix' ? { label: 'Нужна правка', tone: 'error' as const } : taskStatus === 'partial' ? { label: 'Частично решено', tone: 'partial' as const } : undefined
                const practiceState = !taskUploads.length && !review && !uploadingWork && fallbackState ? fallbackState : problemCardState(taskUploads, review, uploadingWork, statusNow, accepted)
                const practiceProblem = { id: task.id, number: olympiadScope.number ?? 1, title: task.title, detail: task.detail, source: task.source }
                return <ProblemCard key={task.id} problem={practiceProblem} state={practiceState}>
                  {task.learnerOrigin && <span className="day-task-type">Добавлено учеником</span>}
                  <ProblemStatement problem={{ ...practiceProblem, original: { text: task.detail === 'Открой фотографию с условием задачи.' ? '' : task.detail, attachmentRef: '' } }} links={taskLinks} parent={parent} originalContent={[...(task.learnerOrigin ? [task.learnerOrigin] : []), ...(task.learnerSources ?? [])].map((source, index) => <LinkedWorkPhotos key={`${source.intakeTaskId}-${index}`} taskId={task.id} uploads={uploads} pages={[page, ...(evidencePages ?? [])]} source={source} number={olympiadScope?.number ?? 1} role={parent ? 'parent' : 'student'} />)} />
                  {parent && (!task.competitionUntil || Date.now() > Date.parse(task.competitionUntil)) && taskGuides[task.id]?.guide && <ParentTaskGuide showSourceSimilarity={!separateReview} guide={taskGuides[task.id]!.guide!} stageAssessments={stageAssessmentResults(task, quizStates, quizScores)} review={review} decisions={parentDecisions.events} guidance={guidance.filter(item => item.taskId === task.id)} guidanceReady={guidanceReady} onSend={guidanceForTask(task.id, taskGuides[task.id]!.guide).onSendGuidance} onStageChoice={helpRole === 'parent' && review ? (stage, required) => recordStageChoice(review, taskGuides[task.id]!.guide!, stage.id, required) : undefined} />}
                  {!parent && <TaskGuidance items={guidance.filter(item => item.taskId === task.id && item.stageId !== 'help-response')} />}
                  <WorkReview conversation={reviewConversationFor(studentToken,review,!parent&&helpRole==='student',guidanceReady&&(helpRole==='student'||helpRole==='parent'),helpRequests.find(h=>h.taskId===task.id),guidance)} review={review} uploads={taskUploads} accepted={accepted} canDecide={helpRole === 'parent' && !taskUploads.some(upload => upload.status === 'pending')} onDecision={parent && canAcceptCorrectAnswer(review) && review ? action => recordParentCompletion(review, action) : undefined} decisions={parentDecisions.events} parent={parent} />
                  {!parent && <div className="problem-card-actions"><PhotoUploadControl className="problem-card-upload" label={taskUploads.length || localTaskPhotos.length ? "Добавить ещё файл решения" : "Загрузить решение"} onPhotos={files => attach(task, files)} /></div>}
                  {task.competitionUntil && Date.now() <= Date.parse(task.competitionUntil) && <WorkPhotoGallery purpose="contest" taskTitle={task.title} studentToken={studentToken} uploads={taskUploadPresentation(uploads, task.id).owned} localPhotos={localTaskPhotos} review={review} now={statusNow} onRetry={queuePhotoUpload} onDelete={parent ? undefined : deletePhoto} />}
                  {task.competitionUntil && Date.now() <= Date.parse(task.competitionUntil) && <p>Задание действующего тура. Решение выполняется самостоятельно; подсказки и автоматическая проверка недоступны до окончания тура.</p>}
                  {(!task.competitionUntil || Date.now() > Date.parse(task.competitionUntil)) && <PhotoHelpPanel familyDecision={taskRequirementChoice(task.id,parentDecisions.events)} onFamilyDecision={(required,operationId)=>recordTaskChoice(studentToken,task.id,required,operationId)} studentToken={studentToken} taskId={task.id} parent={parent} canRequest={!parent && helpRole === 'student'} canRead={helpRole === 'student' || helpRole === 'parent'} uploads={taskUploads} help={helpRequests.find(item => item.taskId === task.id)} guidance={guidance.filter(item => item.taskId === task.id)} gallery={selection => <WorkPhotoGallery taskTitle={task.title} studentToken={studentToken} uploads={taskUploadPresentation(uploads, task.id).owned} localPhotos={localTaskPhotos} review={review} now={statusNow} onRetry={queuePhotoUpload} onDelete={parent ? undefined : deletePhoto} selection={selection} />} />}
                </ProblemCard>
              }
              const taskStatusIcon = verified ? 'complete' : uploadingWork ? 'uploading' : processing ? 'processing' : newWork ? 'waiting' : workCovered ? 'unknown' : taskStatus === 'needs-fix' ? 'needs-fix' : taskStatus === 'partial' ? 'partial' : task.kind === 'read' && linkedTest?.answered ? 'started' : taskStatus === 'unknown' && (task.kind === 'read' || cdzTask || organizationOnly || externalPlatform) ? 'ready' : 'unknown'
              const numericTaskStatus=Boolean(task.referenceDate||(task.kind==='read'&&(readPassed||linkedTest?.status==='submitted'&&linkedTest.points!=null))||(cdzTask&&task.platformResult?.state==='completed'))
              const taskStatusBadge = <span className={`day-task-state${state.length > 24 ? ' as-text' : ''} ${verified ? 'verified' : workCovered ? 'covered' : submitted ? 'partial' : taskStatus}`}><StatusIcon size={15} status={taskStatusIcon} />{state}</span>
              const taskMeta = [task.kind === 'written' ? 'В тетради' : null, task.dueDate && task.dueDate !== (task.lessonDate ?? page.targetDate) ? `Сдать к ${dayMonth(task.dueDate)} · МЭШ` : null, task.originDate && task.originDate !== page.targetDate ? `Осталось с ${dayMonth(task.originDate)}` : null].filter(Boolean).join(' · ')
              const taskCard = <article className={`${task.problems?.length ? 'day-task has-problems' : 'day-task-content'} ${verified || workCovered ? 'done' : submitted ? 'submitted' : ''}`} id={task.problems?.length ? `day-task-${task.id}` : undefined} key={task.id}>
                {task.problems?.length ? <div className="day-task-row">{task.kind === 'written' && <span className="day-task-type">В тетради</span>}{task.dueDate && task.dueDate !== (task.lessonDate ?? page.targetDate) && <span className="day-task-type">Сдать к {dayMonth(task.dueDate)} · МЭШ</span>}{task.originDate && task.originDate !== page.targetDate && <span className="day-task-type">Осталось с {dayMonth(task.originDate)}</span>}</div> : null}
                {task.learnerOrigin && <span className="day-task-type">Добавлено учеником</span>}{[...(task.learnerOrigin ? [task.learnerOrigin] : []), ...(task.learnerSources ?? [])].map((source, index) => <LinkedWorkPhotos key={`${source.intakeTaskId}-${index}`} taskId={task.id} uploads={uploads} pages={[page, ...(evidencePages ?? [])]} source={source} number={olympiadScope?.number ?? 1} role={parent ? 'parent' : 'student'} />)}{!standaloneSource && (!task.problems?.length || !readerGroups.some((group) => group[0].sourceType === 'teacher-attachment')) && <AssignmentBrief task={task.assignmentUnits?{...task,learnerFlow:undefined}:task} materialLinks={task.assignmentUnits?[]:taskLinks} compact={Boolean(task.problems?.length || task.assignmentUnits)} headingProvided={task.title} />}
                {task.referenceDate && referencedItems.length > 0 && <div className="day-reference-results"><strong>Результаты ДЗ за {dayMonth(task.referenceDate)}</strong>{referencedItems.map((item) => <div className="day-reference-result" key={item.id}><span className={item.state === 'done' ? 'complete' : 'pending'}>{item.state === 'done' ? '✓' : '•'} {item.title}</span><small>{item.detail}</small></div>)}</div>}
                {!parent && <TaskGuidance items={guidance.filter((item) => item.taskId === task.id && item.stageId !== 'help-response' && !task.assignmentUnits?.items.some(unit=>unit.guideStageIds?.includes(item.stageId)))} />}
                {!task.assignmentUnits && task.learnerFlow && <LearnerFlow key={`${task.id}:${JSON.stringify(task.learnerFlow)}:${JSON.stringify(review?.checkedAt??null)}`} flow={task.learnerFlow} reviewed={Boolean(review?.status)} briefProvided={!task.familyOrigin&&task.learningContext?.kind!=='olympiad'&&taskLinks.some(link=>link.sourceType==='textbook-page')} />}
                {!task.assignmentUnits && !parent && stageResults.map(result => <StageAssessment key={result.stageId} result={result} parent={false} />)}
                {!task.assignmentUnits && parent && taskGuides[task.id]?.guide && <ParentTaskGuide showSourceSimilarity={!separateReview} guide={taskGuides[task.id]!.guide!} stageAssessments={stageAssessmentResults(task, quizStates, quizScores)} review={review} decisions={parentDecisions.events} guidance={guidance.filter((item) => item.taskId === task.id)} guidanceReady={guidanceReady} onSend={guidanceForTask(task.id, taskGuides[task.id]!.guide).onSendGuidance} onStageChoice={helpRole === 'parent' && review ? (stage, required) => recordStageChoice(review, taskGuides[task.id]!.guide!, stage.id, required) : undefined} />}
                {task.assignmentUnits && <AssignmentUnits task={task} materialView={materialView} subjectId={subject.id} links={taskLinks} parent={parent} guide={taskGuides[task.id]?.guide} review={review} decisions={parentDecisions.events} guidance={guidance.filter(item=>item.taskId===task.id)} guidanceReady={guidanceReady} stageAssessments={stageResults} onSend={guidanceForTask(task.id,taskGuides[task.id]?.guide).onSendGuidance} onStageChoice={helpRole==='parent'&&originalReview&&taskGuides[task.id]?.guide?(stage,required)=>recordStageChoice(originalReview,taskGuides[task.id]!.guide!,stage.id,required):undefined} onPhotos={files=>attach(task,files)} renderQuiz={unit=>{
                  if(!unit.quizToken)return null
                  const chain=quizChain(tests.find(test=>test.token===unit.quizToken),tests)
                  const placement=currentPlacements.find(p=>p.token===unit.quizToken)
                  return chain.length?<div id={`day-quiz-${unit.quizToken}`}><QuizCard chain={chain} parent={parent} placementOptional={placement?.optional}/></div>:<p className="day-loading">Загружаем связанную самопроверку…</p>
                }}/>}
                {task.assignmentUnits && task.testToken && !task.assignmentUnits.items.some(unit=>unit.quizToken===task.testToken) && (()=>{
                  const chain=quizChain(tests.find(test=>test.token===task.testToken),tests)
                  return chain.length?<div id={`day-quiz-${task.testToken}`}><QuizCard chain={chain} parent={parent} placementOptional={currentPlacements.find(p=>p.token===task.testToken)?.optional}/></div>:<p className="day-loading">Загружаем общую самопроверку…</p>
                })()}
                {/* @see ../docs/modules/reviews/russian-language-route.md#review-in-one-route the parent route owns its verdict; keep WorkReview for the learner and for parent decisions. */}
                {parent && review?.status && !separateReview && review.purpose!=='source-material' && <WrittenReviewSheet parent={parent} key={`${review.id}:${JSON.stringify(review.checkedAt)}:${JSON.stringify(review.correctedAt)}:${JSON.stringify(review.studentFeedback?.presentation?.sheet)}`} review={review} uploads={taskUploads}/>}
                {separateReview && <WorkReview conversation={reviewConversationFor(studentToken,review,!parent&&helpRole==='student',guidanceReady&&(helpRole==='student'||helpRole==='parent'),helpRequests.find(h=>h.taskId===task.id),guidance)} review={review} uploads={taskUploads} accepted={accepted} canDecide={helpRole === 'parent' && !taskUploads.some((upload) => upload.status === 'pending')} onDecision={parent && canAcceptCorrectAnswer(review) && review ? (action) => recordParentCompletion(review, action) : undefined} decisions={parentDecisions.events} parent={parent} onRequirementChoice={parent && review?.assessmentBasis?.disputedRequirements?.length ? (id, action) => recordRequirementChoice(review, id, action) : undefined} />}
                {familyActions.length > 0 && <div className="day-submission-instructions"><strong>Доработка по решению родителя</strong><ol>{familyActions.map((action) => <li key={action}>{action}</li>)}</ol><p>Это семейное решение по спорному требованию. В МЭШ такого уточнения нет.</p></div>}
                {!task.assignmentUnits && !!task.steps?.length && <ol className="day-task-steps">{task.steps.map((step, index) => <Instruction key={index} item={step} index={index} familyAssigned={Boolean(task.familyOrigin)} />)}</ol>}
                {needsTextbook && !task.materialRequest?.presentation && <p className="day-material-warning">📖 {task.materialStatus?.message}</p>}
                {needsTeacherAttachment && !task.materialRequest?.presentation && <p className="day-material-warning">📎 {task.materialStatus?.message}</p>}
                {!task.materialRequest?.presentation && !organizationOnly && !externalPlatform && (task.materialStatus?.state === 'text-absent-from-textbook' || task.materialStatus?.state === 'no-textbook') && <p className="day-material-warning">📖 {task.materialStatus.message}</p>}
                {ungroupedLinks.filter((link) => link.sourceType === 'audio').map((link) => <AudioPlayer key={link.sourceRef || link.url} link={link} />)}{readerGroups.map((group) => task.problems?.length && group[0].sourceType === 'teacher-attachment'
                  ? <details className="day-teacher-sheet" key={group[0].url}><summary><span>▤ &nbsp;Лист учителя</span><span>{group.length} {group.length === 1 ? 'лист' : 'листа'} · открыть ↗</span></summary><AssignmentBrief task={task} materialLinks={taskLinks} compact /><MaterialReader links={group} parent={parent} statement /></details>
                  : <MaterialReader key={group[0].url} links={group} parent={parent} />)}
                {otherLinks.length > 0 && <div className="day-material-links">{otherLinks.map((material) => <div className="day-material-source" key={material.url}><a href={material.url} target="_blank" rel="noopener noreferrer">{material.sourceType === 'textbook-page' ? 'Страница учебника' : material.sourceType === 'teacher-attachment' ? 'Файл учителя' : material.sourceType === 'external-text' ? 'Внешний текст, не из учебника' : 'Материал'}: {material.title} <ExternalLink size={13} aria-hidden="true" /></a>{material.reason && <small>{material.reason}</small>}{material.sourceQuote && <small>Из учебника: «{material.sourceQuote.trim()}»</small>}{parent && material.sourceRef && <small>{material.sourceRef} · PDF {material.pdfPage} · учебник {material.printedPage}</small>}</div>)}</div>}
                {!!task.problems?.length && <div className="day-problem-list" aria-label={`Задачи: ${task.title}`}>
                  <h4 className="edu-visually-hidden">Задания из листа · {task.problems.length}</h4>
                  {task.practiceVariants?.length ? task.practiceVariants.map((variant) => {
                    const variantProblems = task.problems!.filter((problem) => problem.variantId === variant.id)
                    const variantLocalPending = localPhotos.filter(photo => variantProblems.some(problem => problem.id === photo.taskId) && !uploads.some(upload => upload.id === `${studentToken}:${photo.id}` && upload.status === 'reviewed')).length
                    const required = practiceRequired(task, variant.id, parentDecisions.events)
                    return <div className="day-practice-variant-shell" key={variant.id}>
                      <details className="day-practice-variant" open={variantProblems.some((problem) => problem.id === focusTaskId) || undefined}>
                        <summary><strong>{variant.title}</strong><PracticeVariantStatus problems={variantProblems} reviews={reviews} uploads={uploads} decisions={parentDecisions.events} localPendingCount={variantLocalPending} ready={evidenceReady && parentDecisions.ready} /><ChevronDown className="day-practice-variant-chevron" size={17} aria-hidden="true" /></summary>
                        <div className="day-practice-variant-problems">{variantProblems.map(renderProblem)}</div>
                      </details>
                      {parent && <RequirementSwitch checked={required} disabled={!parentDecisions.ready || helpRole !== 'parent'} label={`Учитывать «${variant.title}» в семейном плане`} onChange={(next) => void recordVariantChoice(studentToken, task.id, variant.id, next).catch((cause) => reportUiError(cause, 'Выбор варианта'))} />}
                    </div>
                  }) : task.problems.map(renderProblem)}
                </div>}
                {materialView && !requestUnit && task.materialRequest && <MaterialRequest onPhotos={sourceUpload || canUpload ? files => attach(task, files) : undefined} request={task.materialRequest} label={materialView.label} detail={materialView.detail} analysis={review?.sourceAnalysis} parent={parent} phase={materialView.phase} original={standaloneSource ? task.meshText?.trim() || task.detail.trim() : undefined} />}
                {!task.assignmentUnits && showSubmission && (review?.status
                  ? <details className="day-submission-instructions"><summary>Первоначальные требования к сдаче</summary>{submissionInstructions}</details>
                  : <div className="day-submission-instructions"><strong>{priorWork && (taskStatus === 'needs-fix' || taskStatus === 'partial') ? 'Что исправить и сфотографировать' : 'Что сфотографировать'}</strong>{submissionInstructions}</div>)}
                {externalPlatform && !verified && task.submission?.lead && <p className="day-assignment-explanation">{task.submission.lead}</p>}
                <div className="day-task-actions">
                  {canUpload && !task.assignmentUnits && !materialView && <PhotoUploadControl label={uploadLabel} onPhotos={(files) => attach(task, files)} />}
                  {!task.assignmentUnits && task.kind === 'read' && task.testToken && task.testSlug && <a className="day-quiz-link" href={parent && linkedTest?.status !== 'submitted' && linkedTest?.previewToken ? `#/preview/${task.testSlug}~${linkedTest.previewToken}` : `#/t/${task.testSlug}~${task.testToken}`}>{parent ? linkedTest?.status === 'submitted' ? 'Результат' : 'Посмотреть вопросы' : linkedTest?.status === 'submitted' ? 'Результат' : linkedTest?.answered ? 'Продолжить тест' : 'Пройти короткий тест'} <ExternalLink size={15} /></a>}
                  {parent && !organizationOnly && !externalPlatform && !materialView && !task.sourceIntake && !task.problems?.length && <span className="day-parent-status">{task.referenceDate ? 'Состояние взято из исходного дня; новой работы МЭШ не назначил' : task.kind === 'written' ? taskStatus === 'verified' ? 'Работа проверена' : newWork ? 'Новая загрузка ожидает проверки' : priorWork ? 'Работа разобрана; подробности выше' : 'Подтверждённого фото пока нет' : task.kind === 'read' ? readPassed ? 'Чтение подтверждено тестом' : 'Чтение тестом пока не подтверждено' : cdzTask ? task.platformResult?.state === 'completed' ? cdzEvidenceLabel(task.platformResult) : cdzReceiptLabel ? `${cdzReceiptLabel}. Остальные пункты задания проверяются отдельно.` : newWork ? 'Скриншот ЦДЗ ожидает проверки' : 'Результат ЦДЗ пока не подтверждён' : 'Статус сдачи не сообщён'}</span>}
                </div>
                {!task.referenceDate && <>{task.learningContext?.kind === 'olympiad' && !task.sourceIntake && task.kind === 'written' && !task.problems?.length
                  ? <PhotoHelpPanel familyDecision={taskRequirementChoice(task.id,parentDecisions.events)} onFamilyDecision={(required,operationId)=>recordTaskChoice(studentToken,task.id,required,operationId)} studentToken={studentToken} taskId={task.id} parent={parent} canRequest={!parent && helpRole === 'student'} canRead={helpRole === 'student' || helpRole === 'parent'} uploads={taskUploads} help={helpRequests.find(item => item.taskId === task.id)} guidance={guidance.filter(item => item.taskId === task.id)} gallery={selection => <WorkPhotoGallery taskTitle={task.title} studentToken={studentToken} uploads={taskUploadPresentation(uploads, task.id).owned} localPhotos={localTaskPhotos} review={review} now={statusNow} onRetry={queuePhotoUpload} onDelete={deletePhoto} selection={selection} />} />
                  : <TaskWorkEvidence layout="day" taskId={task.id} taskTitle={task.title} evidenceLabel={task.assignmentUnits?'Фото задания':task.sourceIntake ? 'Фото условий' : task.materialRequest ? 'Материал для уточнения' : cdzTask ? 'Подтверждение ЦДЗ' : externalPlatform ? 'Результат платформы' : 'Материалы работы'} studentToken={studentToken} uploads={uploads} pages={[page, ...(evidencePages ?? [])]} localPhotos={localTaskPhotos} review={review} now={statusNow} onRetry={queuePhotoUpload} onDelete={deletePhoto} />}</>}
                {parent && <small className="day-source"><BookOpen size={14} /> {task.source}</small>}
              </article>
              if (!task.problems?.length) return <TaskDisclosure subjectId={subject.id} task={task} key={task.id} id={`day-task-${task.id}`} className={`day-task ${verified || workCovered ? 'done' : submitted ? 'submitted' : ''}`} title={task.title} status={taskStatusBadge} statusIcon={numericTaskStatus?undefined:taskStatusIcon} statusLabel={state} statusExplanation={criterionPending?reviewStatusExplanation(review):taskStatus==='unknown'?'Подтверждённого результата пока нет. Это не означает, что задание не сделано; полученные материалы сохраняются в карточке.':undefined} meta={taskMeta} assignmentLabel={assignments.multiple ? `Задание ${assignmentIndex + 1} из ${assignments.total}` : undefined}>{taskCard}</TaskDisclosure>
              /** @see ../docs/modules/school-diary/day-page.md#completed-problem-group */
              const requiredProblems = task.practiceVariants?.length ? task.problems.filter((problem) =>
                problemRequired(problem) && problem.variantId && practiceRequired(task, problem.variantId, parentDecisions.events)) : task.problems.filter(problemRequired)
              const problemIds = new Set(requiredProblems.map((problem) => problem.id))
              const localPending = localPhotos.filter((photo) => task.problems!.some(problem => problem.id === photo.taskId) && !uploads.some((upload) => upload.id === `${studentToken}:${photo.id}` && upload.status === 'reviewed'))
              const localPendingCount = localPending.length
              const requiredLocalPendingCount = localPending.filter(photo => problemIds.has(photo.taskId)).length
              const sourceCount = new Set(taskLinks.filter((link) => link.sourceType === 'teacher-attachment').map((link) => link.url)).size
              const teacherChoice = task.practiceVariants?.length && task.practiceVariants.every(variant => variant.optionalByTeacher)
              return <ProblemGroup key={task.id} id={task.id} title={contextualAssignmentTitle(task.practiceVariants?.length ? assignmentTitle(task, assignmentIndex, assignments.total).replace(/^Подготовиться к (?:самостоятельной|контрольной)(?: работе)?:/i, 'Подготовка:') : assignmentTitle(task, assignmentIndex, assignments.total),subject.name)} accessibleTitle={assignmentTitle(task,assignmentIndex,assignments.total)} subtitle={teacherChoice ? 'Реши сколько получится · по выбору учителя' : task.practiceVariants?.length ? `${task.practiceVariants.length} варианта из листа учителя` : undefined} problems={task.problems} requiredProblems={requiredProblems} numberLabel={teacherChoice ? `${task.problems.length} задач по выбору` : task.practiceVariants?.length ? `${task.practiceVariants.length} варианта` : undefined} uploads={uploads} reviews={reviews} decisions={parentDecisions.events} localPendingCount={localPendingCount} requiredLocalPendingCount={requiredLocalPendingCount} sourceCount={sourceCount} ready={evidenceReady && parentDecisions.ready} focusTaskId={focusTaskId} defaultOpen={false}>{taskCard}</ProblemGroup>
            })}
            {olympiadScope?.quizTarget !== undefined ? olympiadScope.quizTarget && createPortal(standaloneCards, olympiadScope.quizTarget) : standaloneCards}</div>
          </div>
        </section>
      })}</div>
      {noSpecialHomework && <p className="day-no-homework">Спецкурс по математике: в МЭШ на {dayMonth(page.targetDate)} домашнее задание не указано.</p>}
    </>}
    {!olympiadScope && <footer className="day-footer"><Clock3 size={15} /> МЭШ: снимок {new Date(page.meshFetchedAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })}. Работы и тесты обновляются при открытой странице.</footer>}
  </div></>
}
