import { previousLessonReference, repetitionDecision } from '../assessment/lesson-repetition.mjs'
/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
/** @see ../docs/modules/synchronization/task-routing.md */
import { isDeepStrictEqual } from 'node:util'
import {existsSync,readFileSync} from 'node:fs'
import { resolve } from 'node:path'
import { teacherFileReceipt } from '../diary/attachments.mjs'
import { readJson } from '../diary/local-store.mjs'
import { validatedFamilyDashboardAssignments } from '../sync/publication-audit.mjs'
import { verifiedOriginal } from './sync-mode-originals.mjs'
import { scheduleRevision } from './sync-mode-schedule-publish.mjs'
import { dashboardSchedule, buildDayDashboardIndex } from '../day/dashboard-index.mjs'
import { guidePresentationErrors,materialRequestPresentationErrors,presentationBindingForRule } from '../packages/education-presentation/task-presentation.mjs'
import {sourceRequestGraphBinding} from '../day/decision-registry.mjs'
import { materialRequestUploadTarget } from '../src/lib/photoUploadPolicy.ts'
import { materialRequestErrors } from '../src/lib/materialRequest.ts'
import { parentGuideProseErrors } from '../src/lib/reviewProse.ts'
import { dayPageShapeErrors } from '../day/data-contract.mjs'
import { assertEvidencePageLinksExist, assertResolvedMaterialLinksExist } from '../day/placement-integrity.mjs'
import { subjectDecisionPlan } from '../sync/subject-decisions.mjs'
import { platformAssignmentErrors, hasAssignedPlatformWork } from '../day/homework-kind.mjs'
import { classifyMeshNotice } from '../day/mesh-notice.mjs'
import { teacherFilesForEntry } from '../day/assignment-structure.mjs'
import { answerFingerprint } from './sync-modes.mjs'
import { queueEvidence } from '../sync/queue-evidence.mjs'
import { studentReviewProjection } from '../storage/review-projection.mjs'
import { publishedContextEvidence, publishedPhotoCoverage } from '../storage/review-coverage.mjs'
import { assertCriteriaCoverage, assignedCriteriaSources } from '../storage/criteria-contract.mjs'
import { reviewTarget } from '../storage/review-readback.mjs'
import { markedWorkSheetValid } from '../packages/education-presentation/marked-work-sheet.mjs'
import { grade, summarize, needsManualTextReview } from '../src/lib/quiz.ts'
import { needsQuizFollowup } from '../src/lib/quizCompletion.ts'
import { assertManualQuizReview, privateQuizKey, publicManualReview } from '../assessment/manual-review-contract.mjs'

const owned = (doc, unit) => doc?.familyId === unit.familyId && doc?.childId === unit.childId
const proof = reference => ({ verified: true, reference })
const blocked = reason => ({ verified: false, reason })
const get = async (db, path) => (await db.doc(path).get()).data()

/** Address both public role indices; the real deployment has explicit board tokens. */
async function verifyQuizRoleIndexes(db,token,assignment,workspace){
 const names=['dashboard-token','learner-board-token','parent-board-token']
 const files=names.map(name=>resolve(workspace,name))
 if(files.some(path=>!existsSync(path)))return blocked('quiz-role-board-links-missing')
 const tokens=files.map(path=>readFileSync(path,'utf8').trim())
 const rows=await Promise.all(tokens.map(board=>get(db,`dashboard/${board}/assignments/${token}`)))
 const owner=rows[0],expectedLink=assignment.linkedToTestId??null
 if(!owner||rows.some(row=>!row||row.testId!==assignment.testId||(row.linkedToTestId??null)!==expectedLink||row.previewToken!==owner.previewToken||row.title!==assignment.title||row.subject!==assignment.subject))return blocked('quiz-role-index-missing-or-inconsistent')
 const preview=owner.previewToken&&await get(db,`previews/${owner.previewToken}`)
 if(preview?.testId!==assignment.testId)return blocked('quiz-preview-missing')
 return proof(`quiz-role-index:${assignment.testId}:both-roles`)
}

export async function verifySchedule(db, unit, workspace) {
  const tokens = readJson(workspace, 'day-dashboard-links.json')
  for (const role of ['student', 'parent']) {
    if (!tokens?.[role]) return blocked(`missing-${role}-dashboard`)
    const dashboard = await get(db, `dayDashboards/${tokens[role]}`)
    const date = dashboard?.days?.find(day => day.date === unit.date)
    if (!owned(dashboard, unit) || dashboard.kind !== role || !date || !(date.complete && date.sourceRevision === unit.source.revision || date.scheduleComplete && date.scheduleRevision === scheduleRevision(unit.source))) return blocked(`${role}-schedule-source-revision-mismatch`)
    if (!isDeepStrictEqual(date.schedule, dashboardSchedule(unit.source.schedule))) return blocked(`${role}-schedule-content-mismatch`)
  }
  return proof(`dashboard:${unit.date}:${unit.source.revision}:both-roles`)
}

export async function verifyHomeworkIndex(db,unit,workspace) {
  const tokens=readJson(workspace,'day-dashboard-links.json'),links=readJson(workspace,'day-links.json')??{}
  const docs=await db.collection(`families/${unit.familyId}/children/${unit.childId}/tasks`).where('dueDate','==',unit.date).get()
  const familyAssignments=validatedFamilyDashboardAssignments(docs.docs.map(doc=>({...doc.data(),id:doc.id})),{familyId:unit.familyId,childId:unit.childId,dates:[unit.date]})
  const rolePages = []
  for(const role of ['student','parent']){
    if(!tokens?.[role])return blocked(`missing-${role}-dashboard`)
    const dashboard=await get(db,`dayDashboards/${tokens[role]}`)
    const published=dashboard?.days?.find(day=>day.date===unit.date)
    if(!owned(dashboard,unit)||dashboard.kind!==role||!published?.complete||published.sourceRevision!==unit.source.revision)return blocked(`${role}-homework-index-revision-mismatch`)
    const expected=buildDayDashboardIndex(workspace,links,role,new Date(),null,familyAssignments).days.find(day=>day.date===unit.date)
    if(!expected||!isDeepStrictEqual(published.homework,expected.homework)||published.homeworkDayToken!==expected.homeworkDayToken)return blocked(`${role}-homework-index-content-mismatch`)
    if (published.homeworkDayToken) {
      const page = await get(db, `dayPages/${published.homeworkDayToken}`)
      if (!owned(page, unit) || page.kind !== role) return blocked(`${role}-homework-page-missing`)
      rolePages.push(page)
    }
  }
  if (rolePages.length === 2 && !isDeepStrictEqual(rolePages[0].evidenceDayTokens ?? [], rolePages[1].evidenceDayTokens ?? [])) return blocked('role-evidence-links-differ')
  try {
    for (const page of rolePages) {
      await assertEvidencePageLinksExist(db, page)
      await assertResolvedMaterialLinksExist(db, page)
    }
  } catch { return blocked('homework-evidence-links-invalid') }
  return proof(`homework-index:${unit.date}:${unit.source.revision}`)
}

export async function verifyMeshProduct(db, unit, workspace, ruleId=null, quizWorkspace=workspace) {
  const tokens = readJson(workspace, 'day-dashboard-links.json')
  const pages = {}
  const pageTokens = {}
  for (const role of ['student', 'parent']) {
    if (!tokens?.[role]) return blocked(`missing-${role}-dashboard`)
    const dashboard = await get(db, `dayDashboards/${tokens[role]}`)
    const day = dashboard?.days?.find(value => value.date === unit.date)
    const token = day?.homeworkDayToken
    if (!owned(dashboard, unit) || dashboard.kind !== role || !token) return blocked(`${role}-assignment-placement-missing`)
    const page = await get(db, `dayPages/${token}`)
    if (!owned(page, unit) || page.kind !== role || dayPageShapeErrors(page).length) return blocked(`${role}-assignment-page-invalid`)
    pages[role] = page
    pageTokens[role] = token
  }
  if (pages.parent.studentToken !== pageTokens.student) return blocked('parent-student-page-link-mismatch')
  const { entry, assignment } = unit.source
  const files = teacherFilesForEntry(assignment, entry, assignment.homeworkEntries ?? [])
  const notice = classifyMeshNotice(entry.description, { hasTeacherFiles: files.length > 0 })
  const direct = (page, id) => page.subjects?.flatMap(subject => (subject.tasks ?? []).map(task => ({ subject: subject.id, task }))).find(item => item.task.id === id)
  const find = page => {
    const alias = page.sourceOnlyEntries?.find(item => item.id === unit.id && item.rawText === entry.description.trim())
    if (notice) return alias?.kind === 'notice' ? [] : null
    if (alias?.actionIds?.length) return alias.actionIds.map(id => direct(page, id))
    if (alias?.targetTaskId) return [direct(page, alias.targetTaskId)]
    const found = direct(page, unit.id)
    return found?.task.meshText?.trim() === entry.description.trim() ? [found] : null
  }
  const student = find(pages.student), parent = find(pages.parent)
  if (!student || !parent || student.length !== parent.length || student.some((item, index) => !item || item.task.id !== parent[index]?.task.id)) return blocked('exact-assignment-coverage-missing')
  if (notice) return {...proof(`mesh-notice:${unit.id}:both-roles`),presentationBindings:[presentationBindingForRule({id:'common.information',product:'information-without-homework'})]}
  if (student.some(({task}) => !isDeepStrictEqual(pages.student.materialLinks?.[task.id] ?? [], pages.parent.materialLinks?.[task.id] ?? []))) return blocked('role-source-links-differ')
    for (const file of assignment.teacherFiles??[]) {
      const relevant = files.some(candidate=>String(candidate.id)===String(file.id))
      const links = relevant ? student.flatMap(({task})=>pages.student.materialLinks?.[task.id]??[]) : Object.values(pages.student.materialLinks??{}).flat()
      const parentLinks = relevant ? parent.flatMap(({task})=>pages.parent.materialLinks?.[task.id]??[]) : Object.values(pages.parent.materialLinks??{}).flat()
      const original = teacherFileReceipt(resolve(workspace, 'diary'), unit.date, assignment, file)
      const archive = readJson(resolve(workspace, 'diary', 'files', unit.date), 'yandex-links.json')?.[file.id]
      if (!original || !archive) return blocked('teacher-file-original-or-archive-missing')
      const expected = archive.pages?.length ? archive.pages.map(page => ({ ref: `mesh-attachment:${file.id}#${page.number}`, sha: page.sha256, url: page.publicUrl }))
        : archive.sha256 === original.sha256 ? [{ ref: `mesh-attachment:${file.id}`, sha: archive.sha256, url: archive.publicUrl }] : []
      if (!expected.length || expected.some(value => ![links,parentLinks].every(roleLinks=>roleLinks.some(link => link.sourceType === 'teacher-attachment' && link.sourceRef === value.ref && link.sourceSha256 === value.sha && link.url === value.url)))) return blocked('teacher-file-not-linked')
    }
  // An unresolved split alias needs a product-specific proof for every target.
  // A request on one child must never defer a different incomplete child.
  if(student.some(({task},i)=>!isDeepStrictEqual(task.assignmentUnits,parent[i]?.task.assignmentUnits)))return blocked('role-assignment-units-differ')
  const uploadTarget=student.length===1?materialRequestUploadTarget(student[0].task,false):null
  if(student.length===1&&student[0].task.materialRequest?.state==='open'&&!uploadTarget)return blocked('source-request-upload-action-missing')
  const openSourceRequest=student.length===1&&student[0].task.id===unit.id&&ruleId
    &&student[0].task.materialRequest?.state==='open'
    &&!materialRequestErrors(student[0].task).length&&!materialRequestPresentationErrors(student[0].task.materialRequest).length
    &&isDeepStrictEqual(student[0].task.materialRequest,parent[0]?.task.materialRequest)?student[0]:null
  const waitingSource=()=>({verified:false,reason:'source-awaiting-learner-context',
    reference:`source-request:${unit.id}:${ruleId}:${openSourceRequest.task.materialRequest.id}:both-roles`,
    sourceRequest:{assignmentId:unit.id,taskId:openSourceRequest.task.id,ruleId,requestId:openSourceRequest.task.materialRequest.id,roles:['student','parent'],uploadTarget,presentation:sourceRequestGraphBinding()}})
  const publishedRuleIds = new Set(),presentationBindings=new Map()
  for (const item of student) {
    const { task, subject } = item
    if (task.sourceOnly || task.instructionStatus?.state !== 'reviewed') return openSourceRequest?waitingSource():blocked('instruction-not-reviewed')
    const links = pages.student.materialLinks?.[task.id] ?? []
    const parentLinks = pages.parent.materialLinks?.[task.id] ?? []
    const pageRefs = pages.student.taskPageRefs?.[task.id] ?? []
    if (!isDeepStrictEqual(links, parentLinks) || !isDeepStrictEqual(pageRefs, pages.parent.taskPageRefs?.[task.id] ?? [])) return blocked('role-source-links-differ')
    const plan = subjectDecisionPlan(task, subject, { hasTeacherFiles: files.length > 0 })
    for (const action of plan.actions) publishedRuleIds.add(action.ruleId)
    if (!plan.actions.length || plan.obligationErrors.length) return blocked('subject-action-plan-incomplete')
    for (const action of plan.actions.filter(action=>!ruleId||action.ruleId===ruleId)) {
      const binding=presentationBindingForRule({id:action.ruleId,product:action.product});presentationBindings.set(binding.id,binding)
      if (action.ruleId === 'common.repetition') {
        const decision = repetitionDecision(task)
        if (decision?.reason === 'recover-only-missing-repetition-material') {
          const target = task.assignmentUnits?.items?.find(item => item.id === uploadTarget?.unitId)
          const matchesUnit = !task.assignmentUnits || (target?.materialRequestId === task.materialRequest?.id
            && previousLessonReference({meshText:target.original}))
          if (openSourceRequest && matchesUnit && isDeepStrictEqual(task.repetition, parent[0].task.repetition)) return waitingSource()
          return blocked('missing-repetition-material-request')
        }
        if (decision?.job !== 'prepare-quiz') return blocked('previous-lesson-not-resolved')
      }
      if (/quiz|assessment|dictation|diagnostic/u.test(action.product)) {
        const units = task.assignmentUnits?.items?.filter(unit => action.sourceUnitIds?.includes(unit.id)) ?? []
        const testTokens = units.length ? units.map(unit => unit.quizToken) : [action.existingProductRef ?? task.testToken]
        for (const token of testTokens) {
          if (!token) return blocked(`missing-test:${action.ruleId}`)
          const test = await get(db, `assignments/${token}`), key = await get(db, `answerKeys/${token}`)
          if (!owned(test, unit) || !test.questions?.length || test.questions.some(question => !key?.entries?.[question.id]) || (test.learningContext && test.learningContext.id !== task.id && test.learningContext.id !== unit.id)) return blocked(`invalid-test:${action.ruleId}`)
          const roles=await verifyQuizRoleIndexes(db,token,test,quizWorkspace);if(!roles.verified)return roles
        }
      }
      if (action.product === 'verified-material-purpose' && openSourceRequest) return waitingSource()
      if (action.product === 'external-platform-evidence' && (!hasAssignedPlatformWork(task) || platformAssignmentErrors(task).length || task.testToken || !(task.submission || task.platformResult?.state === 'completed'))) return blocked('platform-action-not-proven')
      if (action.product === 'dated-organisational-action' && (!task.detail?.trim() && !task.meshText?.trim())) return blocked('dated-organisational-action-missing')
      if (/oral-evidence/u.test(action.product) && !task.submission &&
        !task.assignmentUnits?.items?.some(sourceUnit=>sourceUnit.kind==='oral'&&!sourceUnit.quizToken&&sourceUnit.instructions?.length)) return blocked('separate-oral-evidence-missing')
      if (action.product === 'audio-linked-assessment' && (!action.audioSourceRefs?.length || action.audioSourceRefs.some(ref => !links.some(link => link.sourceRef === ref && link.sourceType === 'audio' && link.url)))) return blocked('audio-not-linked')
      if (/written-guide|private-solutions|project-route/u.test(action.product)) {
        for (const id of task.problems?.length ? task.problems.map(problem => problem.id) : [task.id]) {
          const record = await get(db, `dayTaskGuides/${pageTokens.student}/items/${id}`)
          const guide = record?.guide
          const revision = task.problems?.find(problem => problem.id === id)?.sourceRevision ?? task.sourceRevision
          if (!owned(record, unit) || record.taskId !== id || !(record.sourcePlanFingerprint && record.sourcePlanFingerprint === pages.student.sourcePlanFingerprint || revision && record.sourceRevision === revision)
            || !guide?.overview?.trim() || !guide.stages?.length || guide.stages.some(stage => !stage.id || !stage.title || !stage.expected || !stage.source?.ref || !stage.source?.excerpt)
            || guidePresentationErrors(guide).length || parentGuideProseErrors(guide).length || (!pageRefs.length && !links.length && !task.problems?.length)) return blocked('written-source-or-guide-missing')
        }
      }
    }
  }
  const expectedRules = ruleId?[ruleId]:(unit.screen?.actions ?? unit.route.subjectPlan?.actions ?? []).map(action => action.ruleId)
  if (expectedRules.some(rule => !publishedRuleIds.has(rule))) return openSourceRequest&&expectedRules.some(rule=>rule.endsWith('.source-classification'))?waitingSource():blocked('source-action-lost-during-classification')
  return {...proof(`mesh-products:${unit.id}:${pageTokens.student}:both-roles`),presentationBindings:[...presentationBindings.values()].sort((a,b)=>a.id.localeCompare(b.id))}
}

export async function readReviewInput(db, unit) {
  return queueEvidence(db, { familyId: unit.familyId, childId: unit.childId,
    source: unit.kind === 'quiz' ? { type: 'quiz', id: unit.id, testId: unit.testId }
      : { type: 'student-work', id: unit.id, dayDate: unit.dayDate, dayToken: unit.dayToken, taskId: unit.taskId } })
}

export async function enrichReviewInbox(db, inbox) {
  for (const item of inbox.items.filter(item => ['student-work', 'quiz'].includes(item.kind) && item.lane === 'review' && !item.inputCaptured)) {
    try {
      const input = await readReviewInput(db, item)
      const original = input.uploads?.find(upload => upload.id === item.id)
      if (item.kind === 'student-work' && (!original || original.planRevision !== item.planRevision || original.storage?.sha256 !== item.storageSha256)) throw Error('frozen-upload-revision-mismatch')
      if (item.kind === 'quiz' && item.answerFingerprint !== answerFingerprint(input.assignment)) throw Error('frozen-quiz-revision-mismatch')
      item.routeInput = item.kind==='quiz' ? {owner:{familyId:item.familyId,childId:item.childId},context:{subject:input.assignment.subject},source:input.assignment,answerKey:input.key,previousReview:input.privateReview,linked:input.linked} : {
        context: {dayToken:item.dayToken,date:input.date,dueDate:input.targetDate,planRevision:input.planRevision,task: input.task, subject: input.subjectName??input.subject,
          materialLinks: input.materialLinks, taskPageRefs: input.taskPageRefs },
        source: { ...original, upload:undefined }, owner: input.owner,
        previousReview: input.reviews?.[item.taskId]?.private, parentGuide:input.reviews?.[item.taskId]?.guide,
        relatedReviews:input.reviews }
      if(item.kind==='quiz')item.manualQuestionIds=input.assignment.questions.filter(question=>needsManualTextReview(input.assignment,question)&&typeof input.assignment.answers?.[question.id]==='string'&&input.assignment.answers[question.id].trim()).map(question=>question.id)
      item.inputCaptured = true
    } catch (error) { item.inputError = String(error.message) }
  }
  return inbox
}

export async function verifyReviewProduct(db, unit, workspace=resolve('.local')) {
  const evidence = await readReviewInput(db, unit)
  if (unit.kind === 'quiz') {
    const { assignment, key, privateReview, review } = evidence
    const fullKey = privateQuizKey(key, privateReview)
    if (!unit.answerFingerprint || unit.answerFingerprint !== answerFingerprint(assignment)) return blocked('quiz-attempt-revision-mismatch')
    const manualIds=assignment.questions.filter(question=>needsManualTextReview(assignment,question)&&typeof assignment.answers?.[question.id]==='string'&&assignment.answers[question.id].trim()).map(question=>question.id)
    let criteria=[]
    if (manualIds.length) {
      if (!privateReview || !review) return blocked('missing-quiz-review')
      criteria=assertManualQuizReview(assignment, fullKey, privateReview)
      if (!isDeepStrictEqual(publicManualReview(privateReview).entries, review.entries)) return blocked('quiz-public-private-mismatch')
      if (!privateReview.observationId || !await get(db, `families/${unit.familyId}/children/${unit.childId}/learningEvidence/${privateReview.observationId}`)) return blocked('quiz-observation-missing')
      for (const questionId of manualIds) {
        const parent = await get(db, `quizParentReviews/${unit.id}/items/${questionId}`)
        if (!parent?.sourceSimilarity?.method || parent.sourceSimilarity.method !== 'verbatim-5-v1') return blocked(`quiz-similarity-missing:${questionId}`)
      }
    }
    if (!assignment.questions.length || assignment.questions.some(question=>!fullKey.entries?.[question.id])) return blocked('quiz-key-coverage-missing')
    const score=summarize(grade(assignment,fullKey,review))
    if (score.pending) return blocked('manual-quiz-review-incomplete')
    if (needsQuizFollowup({points:score.earned,maxPoints:score.possible},Boolean(assignment.followupRequestedAt))) {
      const linked=evidence.linked.find(item=>item.linkedToTestId===assignment.testId&&['targeted-followup','control-followup'].includes(item.assessment?.mode))
      if(!linked)return blocked('required-quiz-followup-missing')
      const linkedKey=await get(db,`answerKeys/${linked.token}`)
      if(!linked.questions?.length||linked.questions.some(q=>!linkedKey?.entries?.[q.id]))return blocked('required-quiz-followup-key-missing')
      const roles=await verifyQuizRoleIndexes(db,linked.token,linked,workspace);if(!roles.verified)return roles
    }
    return {...proof(`quiz-review:${unit.id}:${unit.answerFingerprint}`),criteriaIds:criteria.map(item=>item.id),autoGraded:manualIds.length===0}

  }
  const upload = evidence.uploads.find(item => item.id === unit.id)
  if (upload?.status !== 'reviewed' || upload.storage?.state !== 'stored' || upload.planRevision !== unit.planRevision || !unit.storageSha256 || upload.storage.sha256 !== unit.storageSha256) return blocked('upload-not-reviewed-at-frozen-revision')
  const page = await get(db, `dayPages/${evidence.dayToken}`)
  const records = Object.entries(evidence.reviews)
  const publicResults = new Map(records.map(([id, value]) => [id, value.public]))
  const coveredIds = upload.coveredTaskIds ?? [unit.taskId]
  let contextOnly = true, receivedMaterial = false
  const criteriaIds = new Set(), missingSheets = [], missingSimilarity = []
  if (upload.coveredTaskIds && !publishedPhotoCoverage(unit.id, upload, publicResults)) return blocked('multi-photo-coverage-missing')
  for (const id of coveredIds) {
    const pair = evidence.reviews[id]
    const review = pair?.private
    if (!review || !pair.public || !isDeepStrictEqual(studentReviewProjection(review), pair.public)) return blocked('private-public-projection-mismatch')
    if (publishedContextEvidence(unit.id, upload, pair.public) || review.purpose === 'source-material' && review.uploadIds?.includes(unit.id)) continue
    contextOnly = false
    receivedMaterial ||= review.workScope?.kind==='received-material'
    if (!review.uploadIds?.includes(unit.id) || review.planRevision !== evidence.planRevision || !review.status) return blocked('exact-review-missing')
    const contract = (await get(db, `dayTaskGuides/${evidence.dayToken}/items/${id}/criteriaContract/current`))?.criteriaContract
    assertCriteriaCoverage(review, contract, { task: reviewTarget(page, id), planRevision: evidence.planRevision, ...assignedCriteriaSources(page, id) })
    for (const check of review.criteriaChecks ?? []) if (check.uploadId===unit.id) criteriaIds.add(check.id)
    if (!review.learningObservationId || !await get(db, `families/${unit.familyId}/children/${unit.childId}/learningEvidence/${review.learningObservationId}`)) return blocked('work-observation-missing')
    const sheet = review.studentFeedback?.presentation?.sheet
    if (!markedWorkSheetValid(sheet) || !sheet.blocks.some(block => block.uploadId === unit.id)) missingSheets.push(`marked-work-coverage-missing:${id}`)
    else if (review.sourceSimilarity?.method !== 'verbatim-5-v1') missingSimilarity.push(`source-similarity-missing:${id}`)
  }
  // Finish all missing sheets before exporting comparisons, whose CAS includes the review.
  const repairReasons = missingSheets.length ? missingSheets : missingSimilarity
  if (repairReasons.length) return { ...blocked(repairReasons[0]), repairReasons }
  return { ...proof(`day-review:${evidence.dayToken}:${unit.id}:${unit.planRevision}`), contextOnly, receivedMaterial, criteriaIds: [...criteriaIds].sort(), hasMaterialRequest: Boolean(evidence.task?.materialRequest) }
}

// Verifies products only where a current native readback exists. Unimplemented
// gates stay open instead of accepting an agent assertion as evidence.
export function createModeVerifier(db, mode, capture, root) {
  const cache = new Map()
  return async (unit, step) => {
    const cacheKey = JSON.stringify([unit.familyId, unit.childId, unit.date ?? unit.dayDate, unit.kind, unit.id])
    if (unit.kind === 'missing-day') return blocked(unit.reason)
    if (step === 'homework-index-readback') {
      const owner = capture.owners.find(item => owned(item, unit))
      return verifyHomeworkIndex(db,unit,owner.workspace ?? resolve(root,'.local'))
    }
    if (step === 'schedule-readback') {
      const owner = capture.owners.find(item => owned(item, unit))
      return verifySchedule(db, unit, owner.workspace ?? resolve(root, '.local'))
    }
    if(step==='source-coverage'){
      if(mode==='mesh'){
        const owner=capture.owners.find(item=>owned(item,unit)),workspace=owner.workspace??resolve(root,'.local')
        if((unit.source.assignment.teacherFiles??[]).some(file=>!teacherFileReceipt(resolve(workspace,'diary'),unit.date,unit.source.assignment,file)))return blocked('teacher-original-coverage-incomplete')
        return proof(`capture:${unit.id}`)
      }
      return unit.source.lane==='review'&&unit.source.inputCaptured===true&&(unit.kind==='quiz'||verifiedOriginal(unit.source))?proof(`capture:${unit.id}`):blocked('upload-transfer-or-investigation-incomplete')
    }
    if (mode === 'mesh') {
      const owner = capture.owners.find(item => owned(item, unit))
      if(step==='screening'&&(unit.screen||unit.route?.next==='information-only'))return proof(`screen:${unit.id}`)
      const ruleId=step.startsWith('product:')?step.slice('product:'.length):null
      const key=`${cacheKey}:${ruleId??'full'}`
      if(!cache.has(key))cache.set(key,await verifyMeshProduct(db,unit,owner.workspace??resolve(root,'.local'),ruleId,resolve(root,'.local')))
      const product=cache.get(key)
      if(step==='screening')return blocked('subject-screening-required')
      if(step.startsWith('product:')||step==='assignment-readback')return product
      return blocked(`unknown-checkpoint:${step}`)
    }
    if (!cache.has(cacheKey)) cache.set(cacheKey, await verifyReviewProduct(db, unit,resolve(root,'.local')))
    const product = cache.get(cacheKey)
    if (step === 'screening') return unit.screen ? proof(`screen:${unit.id}`) : product.verified && (product.contextOnly || product.autoGraded) ? product : blocked('subject-screening-required')
    if (step === 'review-analysis') {
      if (product.verified && product.contextOnly && ['work','correction'].includes(unit.screen?.purpose)) return blocked('received-work-review-missing')
      if (product.verified && (product.contextOnly && !product.hasMaterialRequest || product.autoGraded)) return product
      const passes = unit.screen?.passes
      if (!passes?.first?.length || !passes?.second?.length) return blocked('two-pass-analysis-required')
      if (!product.verified) return product
      const ids = new Set(passes.second.map(item => item.criterionId)), checked = new Set(product.criteriaIds ?? [])
      if (product.receivedMaterial && (!checked.size || [...ids].some(id => !checked.has(id)))) return blocked('received-material-criterion-coverage-missing')
      return [...checked].every(id => ids.has(id)) ? product : blocked('second-pass-criterion-coverage-missing')
    }
    return ['review-publication', 'review-readback'].includes(step) ? product : blocked(`unknown-checkpoint:${step}`)
  }
}
