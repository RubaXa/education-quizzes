/** @see ../docs/decisions/assignment-source-audit-corrections-2026-11-16.md */
/** @see ../docs/decisions/compact-review-rollout-2026-10-31.md */
/** @see ../docs/decisions/personal-tutoring-2026-10-30.md */
import { projectReviewSupplement } from '../packages/education-presentation/review-content.mjs'
import {contextEvidenceProjection} from './context-evidence-projection.mjs'
/** @see ../docs/modules/materials/material-clarification.md */
/** Only this projection may be stored under learner-readable dayProgress.
 * @see ../docs/modules/reviews/adaptive-problem-card.md#показ-ученику
 */
export function studentReviewProjection(review) {
  if (!review || typeof review !== 'object') return review
  const prune = (value) => Array.isArray(value) ? value.map(prune)
    : value && typeof value === 'object' && !(typeof value.toDate === 'function')
      ? Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).map(([key, item]) => [key, prune(item)])) : value
  const context=review.contextEvidence?.length?{contextEvidence:contextEvidenceProjection(review.contextEvidence)}:{}
  if (review.purpose === 'source-material') return prune({ date: review.date, taskId: review.taskId, planRevision: review.planRevision, uploadIds: review.uploadIds, purpose: review.purpose, sourceAnalysis: review.sourceAnalysis, summary: review.summary, nextStep: review.nextStep, checkedAt: review.checkedAt,...context })
  const basis = review.assessmentBasis
  const dispute = basis?.disputedRequirements?.map((item) => ({ id: item.id, action: item.action }))
  const history = review.history?.map((entry) => ({
    status: entry.status, checkedAt: entry.checkedAt,
    ...(entry.studentFeedback?.title ? { studentFeedback: { title: entry.studentFeedback.title,
      ...(projectReviewSupplement(entry.studentFeedback.presentation)?.sheet ? {presentation:{version:1,sheet:projectReviewSupplement(entry.studentFeedback.presentation).sheet}} : {}),
    } } : {}),
    ...(projectReviewSupplement(entry.studentFeedback?.presentation)?.sheet ? {uploadIds:entry.uploadIds} : {}),
  }))
  return prune({
    ...context,
    date: review.date, taskId: review.taskId, planRevision: review.planRevision,
    uploadIds: review.uploadIds, status: review.status, checkedAt: review.checkedAt,
    ...(review.workScope?.kind === 'received-material' ? {workScope:review.workScope,sourceAnalysis:review.sourceAnalysis} : {}),
    ...(review.checkableStageIds ? { checkableStageIds: review.checkableStageIds } : {}),
    ...(review.requirementChecks ? { requirementChecks: review.requirementChecks.map((check) => ({
      id: check.id, action: check.action, meshExcerpt: check.meshExcerpt, materialExcerpt: check.materialExcerpt,
      evidence: { state: check.evidence.state, uploadId: check.evidence.uploadId, observation: check.evidence.observation },
      result: check.result, explanation: check.explanation,
    })) } : {}),
    ...(review.correctedAt ? { correctedAt: review.correctedAt } : {}),
    ...(review.studentFeedback ? { studentFeedback: {
      title: review.studentFeedback.title, confirmed: review.studentFeedback.confirmed,
      focus: review.studentFeedback.focus, question: review.studentFeedback.question,
      ...(review.studentFeedback.bridge ? { bridge: review.studentFeedback.bridge } : {}),
      ...(projectReviewSupplement(review.studentFeedback.presentation) ? { presentation: projectReviewSupplement(review.studentFeedback.presentation) } : {}),
      ...(review.studentFeedback.steps ? { steps: review.studentFeedback.steps.map(({ stageId, uploadId, location, observation, explanation, status }) => ({ stageId, uploadId, location, observation, explanation, status })) } : {}),
      ...(review.studentFeedback.anchor ? { anchor: { uploadId: review.studentFeedback.anchor.uploadId,
        location: review.studentFeedback.anchor.location } } : {}),
    } } : {}),
    ...(review.mathReasoning ? { mathReasoning: { answer: review.mathReasoning.answer, argument: review.mathReasoning.argument } } : {}),
    ...(basis ? { assessmentBasis: {
      outcome: basis.outcome,
      ...(basis.unresolvedReason ? { unresolvedReason: basis.unresolvedReason } : {}),
      ...(basis.disputedRequirementIds ? { disputedRequirementIds: basis.disputedRequirementIds } : {}),
      ...(dispute ? { disputedRequirements: dispute } : {}),
    } } : {}),
    ...(review.workCoverage ? { workCoverage: {
      state: review.workCoverage.state,
      note: review.workCoverage.state === 'complete' ? 'Все назначенные части предъявлены.' : 'Объём работы уточняется.',
      sourceRef: review.workCoverage.sourceRef,
      reviewCheckedAt: review.workCoverage.reviewCheckedAt,
      recordedAt: review.workCoverage.recordedAt,
    } } : {}),
    ...(review.items ? { items: review.items.map((item) => ({ label: item.label, status: item.status,
      ...(item.stageId ? { stageId: item.stageId } : {}) })) } : {}),
    ...(history ? { history } : {}),
    ...(review.processing ? { processing: review.processing } : {}),
  })
}
