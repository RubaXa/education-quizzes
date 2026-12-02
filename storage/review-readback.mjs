/** @see ../docs/decisions/canonical-evidence-and-learning-2026-11-17.md */
/** @see ../docs/decisions/assignment-source-audit-corrections-2026-11-16.md */
/** @see ../docs/decisions/personal-tutoring-2026-10-30.md */
/** @see ../docs/modules/materials/material-clarification.md */
import { isDeepStrictEqual } from 'node:util'
/** @see ../docs/decisions/cumulative-source-work-2026-12-02.md */
import { studentReviewProjection } from './review-projection.mjs'
import {appendContextEvidence} from './context-evidence.mjs'
/** First work review can join source receipts for one resolved request.
 * @see ../docs/modules/materials/material-clarification.md#проверка-записей-на-полученном-источнике */
export function assertSourceWorkTransition(review, previous, task, uploads) {
  const request=task?.materialRequest, ids=review.uploadIds
  const records=[previous,...(previous?.history??[])]
  const receipts=records.filter(r=>r?.taskId===review.taskId&&r.purpose==='source-material'
    &&r.status===undefined&&r.sourceAnalysis?.requestId===request?.id)
  const sourceIds=new Set(receipts.flatMap(r=>r.uploadIds??[]))
  if(review.purpose||!review.status||previous?.purpose!=='source-material'||previous.status!==undefined
    ||previous.taskId!==review.taskId||request?.state!=='resolved'||request.id!==previous.sourceAnalysis?.requestId
    ||!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||!previous.uploadIds?.length
    ||previous.uploadIds.some(id=>!ids.includes(id))||ids.some(id=>!sourceIds.has(id)||!request.uploadIds?.includes(id))
    ||records.some(r=>r?.status!==undefined&&r?.uploadIds?.some(id=>ids.includes(id)))
    ||uploads.length!==ids.length||uploads.some(u=>u.status!=='reviewed'||u.taskId!==review.taskId||u.storage?.state!=='stored')) {
    throw Error('source-work-transition-mismatch')
  }
}
/** Context receipts must preserve the entire previous assignment assessment.
 * @see ../docs/modules/reviews/review-criteria-provenance.md#context-evidence */
export function assertContextEvidenceReadback({entry,previous,privateDoc,publicDoc,uploads}){
 const receipt=privateDoc?.contextEvidence?.find(r=>r.uploadId===entry.evidence.uploadId&&r.purpose==='context-evidence')
 if(!receipt||!isDeepStrictEqual(appendContextEvidence(previous,entry,receipt.checkedAt),privateDoc)
  ||!isDeepStrictEqual(studentReviewProjection(privateDoc),publicDoc)
  ||uploads.length!==entry.uploadIds.length||entry.uploadIds.some(id=>!uploads.some(u=>u.id===id&&u.status==='reviewed')))throw Error('Квитанция контекста не подтверждена или изменила прежнюю оценку задания.')
 return {verified:true,contextEvidence:1,reviewedUploads:uploads.length}
}
/** A guidance/context edit may change a page revision without changing the task. */
export function sameReviewAssignmentAfterUpdate(page, correction, currentTask) {
  return page.planRevision > correction.planRevision && Boolean(
    correction.meshText?.trim() && currentTask?.meshText === correction.meshText
    || correction.familySourceId && correction.familySourceId === currentTask?.familyOrigin?.sourceId
      && correction.assignmentText?.trim() && correction.assignmentText === currentTask.detail)
}
export function reviewCorrectionStatusAllowed(previous, next, {criteriaFingerprint}={}) {
  if(previous==='verified'&&next!=='verified')return /^[a-f0-9]{64}$/.test(criteriaFingerprint??'')&&['partial','needs-fix','cannot-assess'].includes(next)
  return previous === next || ['partial:verified', 'partial:cannot-assess', 'needs-fix:cannot-assess',
    'cannot-assess:verified', 'needs-fix:partial'].includes(`${previous}:${next}`)
}
/** Re-evaluate already received work that was initially accepted only as a source.
 * @see ../docs/modules/reviews/review-criteria-provenance.md#source-promotion */
export function sourceReviewPromotion(previous,correction,{criteriaFingerprint}={}){
 if(correction.previousPurpose===undefined)return false
 if(correction.previousPurpose!=='source-material'||previous?.purpose!=='source-material'||previous.status!==undefined||correction.purpose!==undefined||!['verified','partial','needs-fix','cannot-assess'].includes(correction.status)||!/^[a-f0-9]{64}$/.test(criteriaFingerprint??''))throw Error('Приём материала можно дополнить первой проверкой только явно и по текущим критериям.')
 return true
}
/** Verify only the documents changed by one review publication.
 * @see ../docs/services/operator-cli/README.md#execution */
export function assertReviewReadback({ entries, planRevision, privateDocs, publicDocs, uploads }) {
  if (entries.length !== privateDocs.length || entries.length !== publicDocs.length || !uploads.length) {
    throw new Error('Incomplete review readback.')
  }
  for (const [index, entry] of entries.entries()) {
    const expert = privateDocs[index]
    const learner = publicDocs[index]
    if (entry.purpose === 'source-material' && (expert?.purpose !== entry.purpose || learner?.purpose !== entry.purpose
      || !isDeepStrictEqual(expert.sourceAnalysis, entry.sourceAnalysis) || !isDeepStrictEqual(learner.sourceAnalysis, entry.sourceAnalysis))) throw new Error(`Source material publication differs for ${entry.taskId}.`)
    if (expert?.taskId !== entry.taskId || learner?.taskId !== entry.taskId
      || expert?.status !== entry.status || learner?.status !== entry.status
      || expert?.planRevision !== planRevision || learner?.planRevision !== planRevision) {
      throw new Error(`Review publication differs for ${entry.taskId}.`)
    }
    for (const key of ['uploadIds', 'sourceAnalysis', 'summary', 'nextStep', 'source', 'items',
      'checkableStageIds', 'requirementChecks', 'mathReasoning', 'studentFeedback', 'assessmentBasis',
      'challengeReview', 'tutoringPlan','criteriaFingerprint','criteriaChecks']) {
      if (Object.hasOwn(entry, key) && !isDeepStrictEqual(expert[key], entry[key])) {
        throw new Error(`Review content differs for ${entry.taskId}: ${key}.`)
      }
    }
    if (!isDeepStrictEqual(studentReviewProjection(expert), learner)) {
      throw new Error(`Learner projection differs for ${entry.taskId}.`)
    }
  }
  if (uploads.some((upload) => upload?.status !== 'reviewed')) throw new Error('Review upload status was not read back.')
  return { reviewedTasks: entries.length, reviewedUploads: uploads.length, verified: true }
}

/** Same addressed task resolver for criteria and corrections, including numbered sheets.
 * @see ../docs/modules/reviews/adaptive-problem-card.md#адресный-разбор */
export function reviewTarget(page,taskId){
 const task=page.subjects?.flatMap(s=>s.tasks??[]).find(t=>t.id===taskId||t.problems?.some(p=>p.id===taskId))
 if(!task)throw Error('Задание отсутствует в текущей странице.')
 const problem=task.problems?.find(p=>p.id===taskId)
 return problem?{...task,id:problem.id,problems:[problem]}:task
}
