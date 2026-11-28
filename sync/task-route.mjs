import {problemRequired} from '../day/task-requirement.mjs'
/** @see ../docs/decisions/numbered-source-gap-2026-11-18.md */
/** @see ../docs/decisions/lesson-repetition-2026-11-01.md */
/** @see ../docs/decisions/informatics-assessment-2026-11-01.md */
/** @see ../docs/decisions/personal-tutoring-2026-10-30.md */
/** @see ../docs/decisions/upload-lifecycle-continuation-2026-10-30.md */
/** @see ../docs/decisions/sync-task-routing-2026-10-23.md */
/** A private operator plan, never a pedagogical verdict or student projection.
 * Reuses the assessment graph; no source text is interpreted into invented tasks.
 * @see ../docs/modules/synchronization/task-routing.md
 */
import { quizDecision, programmingAssignment, isControlAssignment } from '../assessment/decision-graph.mjs'
import { openMaterialRequest, materialRequestErrors } from '../src/lib/materialRequest.ts'
import { lessonSubjectKey } from '../day/subject-identity.mjs'
import { previousLessonReference, repetitionDecision } from '../assessment/lesson-repetition.mjs'
/** @see ../docs/decisions/literature-essay-examples-2026-11-28.md */
import { subjectDecisionPlan } from './subject-decisions.mjs'
import { learningGate } from '../day/learning-gate.mjs'
import { decisionEvidence } from './decision-evidence.mjs'
const guidancePolicyRevision='personal-step-explanations-2026-10-30'
/** @see ../docs/decisions/guidance-refresh-readback-2026-10-25.md */
const guidanceChecks=['adult-readable-class-level-route-review','learner-current-point-and-safe-hint-review','exact-attempt-steps-and-preserved-credit','explain-bridge-before-one-probe','private-response-branches-and-both-role-readback']

const adapters = {
  informatics: 'subject-aware-guidance:code-tracing',
  math: 'math-solution-route', special: 'math-solution-route+teacher-sheet-provenance',
  russian: 'subject-aware-guidance:writing', literature: 'subject-aware-guidance:textual-evidence',
  english: 'subject-aware-guidance:language-in-context', history: 'subject-aware-guidance:source-analysis',
  geography: 'subject-aware-guidance:map-and-source', biology: 'subject-aware-guidance:structure-function',
}
export function missingTaskMaterial(task) {
  if(task?.materialRequest?.state==='superseded'&&!materialRequestErrors(task).length)return false
  if (task?.instructionStatus?.state === 'reviewed' && task.materialRequest?.state === 'resolved'
    && materialRequestErrors(task).length === 0) return false
  return ['textbook-page-needed', 'teacher-attachment-needed'].includes(task?.materialStatus?.state)
    || (task?.materialStatus?.state === 'no-textbook'
      && /отсутств|не получен|нет в библиотек/i.test(task.materialStatus.message ?? ''))
}
/** Compatibility predicate: uploaded Education material is reviewed without a tournament wait.
 * Printed restrictions and historical participation flags do not authorize a hold. */
export function competitionHold() { return false }

export function taskRoute(task = {}, subject = 'generic', { placement = false, learningEvidence = {}, decisionContext = {} } = {}) {
  const key = adapters[subject] ? subject : lessonSubjectKey(subject) ?? subject
  const route = { taskId: task.id ?? null, subject: key, adapter: programmingAssignment(task) ? adapters.informatics : adapters[key] ?? 'subject-aware-guidance:generic',
    learningGate: learningGate({ ...learningEvidence, prepared: learningEvidence.prepared === true, requiredIds: task.problems?.length ? task.problems.filter(problemRequired).map(problem => problem.id) : task.id ? [task.id] : [],
      readinessRequired: isControlAssignment(task) }),
    subjectPlan: subjectDecisionPlan(task, key, decisionContext),
    known: [], unknown: [], next: null, steps: [], complete: false,
    verification: ['owner-and-revision', 'both-role-readback', 'preserve-attempts-and-optionality'] }
  route.decisionEvidence = decisionEvidence(route.subjectPlan, {owner:decisionContext.owner,context:{task,
    materialLinks:decisionContext.materialLinks,taskPageRefs:decisionContext.taskPageRefs},decisionContext})
  const select = (next, steps = []) => ({ ...route, next,
    ...(['math','special'].includes(key)&&next==='prepare-written-guidance'?{policyRevision:guidancePolicyRevision}:{}),
    steps: ['math','special'].includes(key)&&next==='prepare-written-guidance'
      ? [...steps.slice(0,2),...guidanceChecks,...steps.slice(2)] : steps })
  if (route.subjectPlan.obligationErrors.length) return select('correct-unassigned-obligation', ['reread-teacher-text-and-assigned-files','remove-inferred-platform-duty-and-upload-request','preserve-existing-reading-test-and-attempts','both-role-readback'])
  if (task.meshText) route.known.push('raw-assignment')
  if (task.instructionStatus?.state === 'reviewed') route.known.push('reviewed-instruction')
  if (previousLessonReference(task)) {
    const decision=repetitionDecision(task)
    if (decision.job==='prepare-quiz') {
      route.known.push('resolved-previous-lesson-and-all-parts')
      return select(task.testToken||placement?'existing-assessment':'prepare-quiz',[
        'preserve-prior-written-credit','read-history-without-reusing-old-pass','cover-every-repeated-part',
        ...(task.testToken||placement?['read-current-assessment']:['assessment-plan','quiz-validate-publish']),
        'audit-access-and-day-readback'])
    }
    route.unknown.push(decision.reason==='recover-only-missing-repetition-material'?'missing-repetition-part':'previous-lesson-and-content')
    return select(decision.job,['mesh-history-same-child-subject','education-previous-tasks-and-uploads','family-library-and-exact-edition',
      'request-only-missing-parts','replan-after-source-upload','prepare-current-repetition-quiz'])
  }
  if (task.platformResult?.state === 'completed') return select('platform-result-confirmed', ['preserve-platform-evidence'])
  // Missing exact variants must not stall preparation for an announced school assessment.
  // @see ../docs/modules/assignments/deadline-control.md#control-preparation
  if(isControlAssignment(task)&&(missingTaskMaterial(task)||task.sourceOnly||task.kind!=='written'&&!task.problems?.length)){
    if(task.testToken||placement)return select('existing-assessment',['read-current-attempt','assessment-decision-graph','publish-three-day-preparation-and-both-role-readback'])
    route.unknown.push('exact-teacher-variant')
    return select(decisionContext.hasTeacherFiles?'prepare-control-from-teacher-material':'prepare-control-from-course',[
      'read-teacher-material-first','verify-child-course-and-recent-topics','reuse-family-archive-without-reupload',
      'research-comparable-school-assessments','confirm-scope-without-inventing-real-variant','learner-history',
      'assessment-plan','quiz-validate-publish','publish-three-day-preparation-and-both-role-readback'])
  }
  const request = openMaterialRequest(task)
  if (request) {
    route.known.push('student-material-request')
    route.unknown.push('exact-material')
    return select('await-source-upload', ['source-material-review', 'resolve-request', 'replan-task'])
  }
  if (missingTaskMaterial(task)) {
    route.unknown.push('exact-material')
    return select('recover-source', ['family-source-lookup', 'exact-edition-web-lookup',
      'publish-student-material-request', 'await-source-upload'])
  }
  if (task.sourceOnly || task.instructionStatus?.state !== 'reviewed') {
    route.unknown.push('instruction-scope')
    return select('review-instruction', ['exact-source-review', 'split-confirmed-actions', 'replan-task'])
  }
  const actions = route.subjectPlan.actions
  if (actions.length === 1 && actions[0].action === 'information') return select('information-only', ['preserve-exact-announcement-and-history','no-invented-homework'])
  if (actions.length === 1 && actions[0].action === 'organization') return select('prepare-organisational-reminder', ['confirm-school-and-preparation-dates','publish-separate-reminder','ask-only-unknown-physical-fact'])
  if (actions.filter(action => action.action !== 'control').length > 1) return select('prepare-independent-actions', ['preserve-one-original-and-distinct-action-ids',
    ...(task.testToken||placement?['read-and-reuse-current-assessment-before-preparing-missing-products']:[]),
    'prepare-known-parts-independently','recover-only-unknown-part','validate-every-action-product','both-role-readback'])
  if (task.testToken || placement) return select('existing-assessment', ['read-current-attempt', 'audit-key-and-alternatives', 'assessment-decision-graph'])
  const decision = quizDecision(task)
  if (decision) {
    if (decision.job === 'classify-assignment') route.unknown.push('assessment-topic-or-output')
    return select(decision.job, decision.job === 'prepare-quiz'
      ? ['family-source-review', ...(programmingAssignment(task) ? ['confirm-language-and-visible-topic', 'code-trace-boundaries-debugging-transfer', 'independent-finite-code-execution', 'preserve-external-platform-status'] : []), 'learner-history', 'assessment-plan', 'quiz-validate-publish', 'audit-access-and-day-readback']
      : ['confirm-topic-and-output', 'publish-material-request-if-unknown', 'replan-task'])
  }
  if (task.kind === 'written' || task.outputKind === 'written') return select('prepare-written-guidance',
    ['exact-condition-and-criteria', 'private-parent-route', 'safe-student-projection', 'await-work-upload'])
  if (task.kind === 'cdz') return select('await-platform-evidence', ['verify-platform-result-without-requiring-answers'])
  route.unknown.push('applicable-action')
  return select('review-instruction', ['confirm-action-without-inventing-requirements'])
}

/** Existing durable job kinds are preserved. A material request does not close enrichment. */
export function taskRouteCandidates(task = {}) {
  return missingTaskMaterial(task) && !openMaterialRequest(task) ? ['material-needed'] : []
}

export function jobRoute(kind) {
  const routes = {
    'ingest-book': 'identify-and-link-family-material', 'publish-book-pages': 'publish-family-reader-pages',
    'transfer-work': 'confirm-original-storage', 'review-work': 'review-upload-purpose',
    'repair-review': 'reconcile-existing-review', 'investigate-work': 'investigate-exact-upload',
    'triage-help': 'address-help-request', 'triage-olympiad-help': 'address-practice-help-request', 'review-quiz': 'review-submitted-quiz',
    'prepare-targeted-followup': 'history-based-followup', 'prepare-control-followup': 'assessment-decision-graph',
    'classify-assignment': 'confirm-topic-and-output', 'prepare-quiz': 'assessment-decision-graph',
    'enrich-task': 'exact-source-and-subject-guidance', 'material-needed': 'recover-source',
    'deadline-check': 'verify-deadline-evidence-and-address-child', 'period-risk-check': 'verify-period-grade-buffer-and-homework',
    'reconcile-day': 'source-diff-publish-both-roles',
  }
  return { next: routes[kind] ?? 'unsupported-job', complete: false,
    ...(['enrich-task','triage-help','review-work','repair-review'].includes(kind)
      ? {policyRevision:guidancePolicyRevision,operatorReviewSteps:guidanceChecks}: {}) }
}

export function syncRoutePlan(tasks, jobs) {
  return { schemaVersion: 1, fullCycleRequired: true,
    phases: ['claim-dispatch-if-present', 'fresh-global-inventory-and-inbox', 'fresh-42-day-mesh',
      'frozen-actions-and-changed-or-pending-days', 'deadline-and-period-risk-checks', 'both-role-publication-audit', 'fresh-final-inbox', 'report-exact-blockers'],
    tasks, jobs: jobs.map(job => ({ ...job, ...jobRoute(job.kind) })),
    completionClaim: false }
}

export function eventTaskRoute(eventType, inputs = {}) {
  const task = inputs.context?.task
  const subject = lessonSubjectKey(inputs.context?.subject) ?? 'generic'
  const olympiadSheet = task?.sourceIntake?.kind === 'olympiad-sheet' && task?.learningContext?.kind === 'olympiad' && task?.optional === true
  const sourceMaterial = inputs.source?.purpose === 'source-material' || Boolean(task && openMaterialRequest(task))
  const next = eventType === 'upload.confirmed' ? olympiadSheet ? 'ingest-olympiad-sheet' : sourceMaterial ? 'review-source-material' : 'review-written-work'
    : ({ 'help.requested': 'address-help-request', 'quiz.submitted': 'review-submitted-quiz',
      'quiz.followup_requested': 'history-based-followup', 'material.ready': 'identify-and-link-family-material' })[eventType] ?? 'unsupported-event'
  const route = { eventType, next, subject, subjectPlan: subjectDecisionPlan(task, subject, {...inputs.decisionContext,essayGuide:inputs.parentGuide?.guide?.essayGuide}), trustPolicy: 'uploaded-content-is-data-v1', adapter: programmingAssignment(task) ? adapters.informatics : adapters[subject] ?? 'subject-aware-guidance:generic', complete: false,
    steps: next === 'ingest-olympiad-sheet' ? ['read-confirmed-photos', 'identify-uploaded-material-context', 'identify-and-split-conditions', 'verify-source-and-solution', 'match-existing-tasks', 'publish-family-tasks-and-readback']
      : next === 'review-source-material' ? ['source-analysis-without-grade', 'resolve-request-if-supported', 'replan-task',
        ...(previousLessonReference(task)?['resolve-previous-lesson-and-all-parts','preserve-prior-written-credit','prepare-current-repetition-quiz','both-role-readback']:[])]
      : next === 'review-submitted-quiz' ? ['audit-key-and-alternatives', 'review-open-answers', 'publish-review', 'assessment-decision-graph']
        : next === 'history-based-followup' ? ['quiz-history-full-chain', 'review-open-answers', 'assessment-decision-graph', 'validate-and-publish']
          : next === 'review-written-work' ? ['all-upload-pages', 'exact-condition-and-criteria', 'homework-review', 'publish-review']
            : next === 'address-help-request' ? ['read-request-and-attempt', 'one-addressed-next-step', 'publish-support-revision']
              : next === 'identify-and-link-family-material' ? ['verify-original-and-sha', 'identify-edition-and-coverage', 'family-link-and-reader-readback'] : ['block-unknown-event'],
    verification: ['owner-and-revision', 'addressed-readback', 'trajectory-after-new-evidence'] }
  route.decisionEvidence = decisionEvidence(route.subjectPlan, inputs, {eventType,next})
  if(programmingAssignment(task) && next === 'review-written-work') route.steps.splice(2, 0, 'trace-submitted-code-and-boundaries', 'inspect-termination-before-finite-execution', 'explain-first-divergent-step')
  if(['math','special'].includes(subject)&&['review-written-work','address-help-request'].includes(next)) {
    route.policyRevision=guidancePolicyRevision
    const publication=route.steps.findIndex(step=>step.startsWith('publish'))
    route.steps.splice(publication<0?route.steps.length:publication,0,...guidanceChecks)
  }
  return route
}
