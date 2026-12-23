/** @see ../../docs/decisions/known-part-review-2026-11-09.md */
/** A tutor asks for context without inventing a teacher requirement or a grade.
 * @see ../../docs/modules/materials/material-clarification.md */
import {materialRequestPresentationErrors} from '../../packages/education-presentation/task-presentation.mjs'
export type MaterialRequest = {
  id: string; state: 'open' | 'resolved' | 'superseded'; question: string; photoPrompt: string;
  supersededReason?: string;
  resolvedTopic?: string; uploadIds?: string[];
  presentation?: import('../../packages/education-presentation/task-presentation.mjs').MaterialRequestPresentation;
}
export type SourceAnalysis = {
  requestId: string; topic: string | null; observed: string; quality: string;
  limitation: string; nextStep: string;
  evidence: { uploadId: string; location: string; text: string }[];
}
type RequestTask = { learnerFlow?: { scope?: string; source?: { pageId?: string } }; materialRequest?: MaterialRequest; testToken?: string; assessmentIntent?: { state: string;mode?:string } }
type SourceReview = { workScope?: { kind: string; requestId: string; sourceRef: string; scope: string; observedContent: string }; purpose?: string; sourceAnalysis?: SourceAnalysis; status?: unknown; workCoverage?: unknown; assessmentBasis?: unknown; uploadIds?: string[] }
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length >= 8

function sourceAnalysisValid(analysis: SourceAnalysis | undefined, request: MaterialRequest, uploadIds: string[] | undefined) {
  return Boolean(analysis && analysis.requestId === request.id && (analysis.topic === null || typeof analysis.topic === 'string' && analysis.topic.trim())
    && [analysis.observed, analysis.quality, analysis.limitation, analysis.nextStep].every(text)
    && Array.isArray(analysis.evidence) && analysis.evidence.length
    && analysis.evidence.every(entry => uploadIds?.includes(entry.uploadId) && text(entry.location) && text(entry.text)))
}
export function materialRequestErrors(task: RequestTask): string[] {
  const r = task.materialRequest
  if (!r) return []
  if (!/^[a-z0-9-]{3,64}$/.test(r.id) || !['open','resolved','superseded'].includes(r.state)
    || !text(r.question) || !text(r.photoPrompt)) return ['Запрос материала требует ID, вопрос, вид снимка и состояние.']
  if (r.state === 'open' && task.testToken) return ['До привязки теста разрешите запрос материала и сохраните источники.']
  if (r.state === 'open' && !['needs-topic','needs-review'].includes(task.assessmentIntent?.state ?? '')) return ['Открытый запрос материала требует незавершённого уточнения задания.']
  if (r.state === 'resolved' && (!r.resolvedTopic?.trim() || !r.uploadIds?.length)) return ['Разрешённый запрос должен сохранить тему и исходные снимки.']
  if(r.state==='superseded'&&(!r.supersededReason?.trim()||r.supersededReason.trim().length<20||!task.testToken||task.assessmentIntent?.state!=='confirmed'||task.assessmentIntent.mode!=='control-diagnostic'))return ['Замена ожидания точного варианта требует опубликованную подготовку к контрольной по проверенному курсу и причину.']
  if(r.presentation)return materialRequestPresentationErrors(r)
  return []
}
export function openMaterialRequest(task: RequestTask): MaterialRequest | undefined {
  return task.materialRequest?.state === 'open' && !materialRequestErrors(task).length ? task.materialRequest : undefined
}
export function sourceReviewErrors(review: SourceReview, task: RequestTask): string[] {
  const r = openMaterialRequest(task), a = review.sourceAnalysis
  if (review.purpose !== 'source-material') {
    if (!r) return []
    // A compound assignment may have a confirmed book part and an independent missing source.
    // This never resolves the request or certifies the whole assignment.
    const scope = review.workScope, flow = task.learnerFlow
    // The same original may contain a newly obtained assignment and the pupil's actual answers.
    // Partial review covers only that confirmed material, leaving the remaining request open.
    if (scope?.kind === 'received-material' && scope.requestId === r.id && scope.sourceRef === `request:${r.id}`
      && text(scope.scope) && text(scope.observedContent) && review.status === 'partial' && review.workCoverage === undefined
      && sourceAnalysisValid(a, r, review.uploadIds) && text(a?.topic)
      && review.uploadIds?.length && review.uploadIds.every(id => a?.evidence.some(item => item.uploadId === id))) return []
    if (scope?.kind === 'known-part' && scope.requestId === r.id
      && text(flow?.scope) && scope.scope === flow.scope
      && text(flow?.source?.pageId) && scope.sourceRef === flow.source.pageId
      && text(scope.observedContent) && review.status === 'partial' && review.workCoverage === undefined) return []
    return ['Фото запрошенного материала сначала проходит source-material; работа по уже подтверждённой части требует точной workScope и не закрывает запрос.']
  }
  if (!r || review.status !== undefined || review.workCoverage !== undefined || review.assessmentBasis !== undefined
    || !sourceAnalysisValid(a, r, review.uploadIds)) {
    return ['Разбор источника требует вопрос, наблюдения на снимках, границы вывода и следующий шаг; он не выставляет статус выполнения ДЗ.']
  }
  return []
}
export function materialRequestView(task: RequestTask, uploads: {status:string}[], review?: SourceReview) {
  const request = openMaterialRequest(task)
  if (!request) return undefined
  if (uploads.some(u => ['requested','awaiting-upload','uploaded'].includes(u.status))) return { phase:'uploading', label:'Материал загружается', detail:'Дождись завершения загрузки файла.' }
  if (uploads.some(u => u.status === 'pending')) return { phase:'received', label:'Материал получен', detail:'Материал сохранён. Уточним тему при следующей синхронизации.' }
  const a = review?.sourceAnalysis?.requestId === request.id && (review.purpose === 'source-material' || review.workScope?.kind === 'received-material') ? review.sourceAnalysis : undefined
  if (a && review?.workScope?.kind === 'received-material') return {phase:'identified',label:'Полученные материалы проверены',detail:a.nextStep}
  if (a) return { phase:a.topic ? 'identified' : 'waiting', label:a.topic ? 'Тема уточнена' : 'Нужно уточнить материал', detail:a.nextStep }
  return { phase:'waiting', label:'Нужен материал для уточнения', detail:request.question }
}

/** A source receipt is an audited processing result, without a homework verdict. */
export function hasSourceReceipt(review?: SourceReview): boolean {
  return review?.purpose === 'source-material' && Boolean(review.sourceAnalysis?.requestId) && review.status === undefined
}
