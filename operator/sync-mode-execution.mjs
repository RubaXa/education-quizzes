/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, unlinkSync, mkdirSync, rmSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { readJson, writeJson } from '../diary/local-store.mjs'
import { teacherFileReceipt } from '../diary/attachments.mjs'
import { buildDaySource } from '../day/build.mjs'
import { assertSourceAligned, sourcePlanFingerprint } from '../day/pipeline-contract.mjs'
import { readScheduleSnapshot, workspaceDiary } from '../diary/schedule-snapshots.mjs'
import { executeOperation } from './run-operation.mjs'
import { assertQuestionRubric } from '../assessment/manual-review-contract.mjs'
import { needsManualTextReview } from '../src/lib/quiz.ts'
import { assertMaterialPageIds } from '../storage/material-pages.mjs'
import { guidanceFingerprint } from '../storage/guidance-correction.mjs'

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const date = /^\d{4}-\d{2}-\d{2}$/
const safe = /^[a-zA-Z0-9_-]{1,100}$/
const ownerMatch = (left, right) => left?.familyId === right?.familyId && left?.childId === right?.childId
const sourceDateBefore = value => new Date(Date.parse(`${value}T00:00:00Z`) - 86400000).toISOString().slice(0,10)

export function prepareMeshCandidates(capture, directory) {
  const candidates = []
  for (const owner of capture.owners ?? []) {
    if (!owner.workspace || !existsSync(workspaceDiary(owner.workspace))) continue
    const existing = readdirSync(owner.workspace).filter(name => /^day-source-\d{4}-\d{2}-\d{2}\.json$/.test(name)).map(name => ({ date: name.slice(11,21), plan: readJson(owner.workspace,name) }))
    for (const day of owner.days ?? []) {
      if (!day.complete || !day.assignments.length) continue
      const sourceDate = existing.find(item => item.plan?.targetDate === day.date)?.date ?? sourceDateBefore(day.date)
      const id = hash([owner.familyId, owner.childId, sourceDate])
      const previous = readJson(owner.workspace, `day-source-${sourceDate}.json`)
      try {
        const plan = buildDaySource(owner.workspace, sourceDate, {targetDate:day.date,draft:true})
        if (plan.targetDate !== day.date) throw Error('candidate-target-date-mismatch')
        writeJson(directory, `${id}.json`, { familyId: owner.familyId, childId: owner.childId, sourceDate, targetDate: day.date, expected: previous ? sourcePlanFingerprint(previous) : null, plan })
        candidates.push({ id, familyId: owner.familyId, childId: owner.childId, sourceDate, targetDate: day.date, path: resolve(directory,`${id}.json`) })
      } catch (error) { candidates.push({ id, familyId: owner.familyId, childId: owner.childId, sourceDate, targetDate: day.date, reason: String(error.message) }) }
    }
  }
  return candidates
}

const meshOps = new Set(['day-plan','material-pages','quiz-create','audio-link','audio-sync','teacher-archive'])
const reviewOps = new Set(['criteria','review-publish','review-promote','review-sheet','quiz-review','quiz-rubric','similarity','quiz-create'])
export function validateOperationBatch(packet, manifest) {
  if (packet?.schemaVersion !== 1 || packet.runId !== manifest.runId || !Array.isArray(packet.operations)) throw Error('invalid-sync-packet')
  const seen = new Set(), operations = []
  for (let operation of packet.operations) {
    if (!safe.test(operation.id ?? '') || seen.has(operation.id) || !Array.isArray(operation.units) || !operation.units.length || new Set(operation.units).size !== operation.units.length
      || !(manifest.mode === 'mesh' ? meshOps : reviewOps).has(operation.kind)) throw Error('invalid-sync-operation')
    seen.add(operation.id)
    const entries = operation.units.map(id => manifest.graph.find(entry => entry.id === id))
    if (entries.some(entry => !entry) || entries.some(entry => !ownerMatch(entries[0].unit, entry.unit))) throw Error('operation-unit-owner-mismatch')
    if (entries.some(entry => !manifest.screens?.[entry.id]
      && !(operation.kind === 'day-plan' && entry.unit.route?.next === 'information-only'))) throw Error('operation-before-screening')
    const owner = entries[0].unit, units = entries.map(entry => entry.unit)
    const input = operation.input ?? {}
    if (operation.kind === 'day-plan') {
      const candidate = manifest.candidates?.find(item => item.id === input.candidateId)
      if (!candidate || !ownerMatch(candidate, owner) || !candidate.path || input.plan?.targetDate !== candidate.targetDate || units.some(unit => unit.date !== candidate.targetDate)) throw Error('day-plan-outside-frozen-window')
      const required = manifest.graph.filter(entry => entry.unit.kind === 'assignment' && ownerMatch(entry.unit,owner) && entry.unit.date === candidate.targetDate).map(entry => entry.id).sort()
      if (!isDeepStrictEqual(required,[...operation.units].sort())) throw Error('day-plan-missing-subjects')
    } else if (operation.kind === 'teacher-archive') {
      if (!date.test(input.date ?? '') || units.some(unit => unit.date !== input.date)) throw Error('teacher-archive-outside-frozen-window')
    } else if (operation.kind === 'material-pages') {
      const ids = new Set(units.map(unit => unit.id))
      if (!input.taskPages || Object.keys(input.taskPages).some(id => !ids.has(id))) throw Error('material-page-outside-unit')
    } else if (operation.kind === 'review-publish' || operation.kind === 'review-promote') {
      const ids = new Set(units.map(unit => unit.id))
      const review = input.review
      if (!review || !Array.isArray(review.uploadIds) || !isDeepStrictEqual([...review.uploadIds].sort(), [...ids].sort())
        || units.some(unit => unit.kind !== 'student-work' || unit.dayDate !== review.date || unit.planRevision !== review.planRevision)
        || ![review.taskId, ...(review.reviews ?? []).map(value => value.taskId)].filter(Boolean).every(id => units.some(unit => unit.taskId === id || unit.routeInput?.context?.task?.problems?.some(problem => problem.id === id)))) throw Error('review-outside-frozen-input')
      if(operation.kind==='review-promote'&&(review.previousPurpose!=='source-material'||review.workScope?.kind!=='received-material'))throw Error('review-promotion-scope-required')
      if (review.purpose !== 'context-evidence' && manifest.graph.some(entry => entry.unit.kind === 'student-work' && ownerMatch(entry.unit,owner) && units.some(unit => unit.dayToken === entry.unit.dayToken && unit.taskId === entry.unit.taskId && unit.planRevision === entry.unit.planRevision) && entry.unit.source.lane === 'review' && !operation.units.includes(entry.id))) throw Error('review-missing-related-photos')
    } else if (operation.kind === 'review-sheet') {
      const value = input.packet
      const candidate = manifest.reviewSheetCandidates?.find(item => ownerMatch(item,owner) && item.dayToken===value?.studentToken && item.taskId===value?.taskId &&
        item.bindingHash===guidanceFingerprint([value.expected,value.sourceIdentity]) &&
        units.every(unit=>/^[a-f0-9]{64}$/.test(unit.storageSha256??'') && unit.planRevision===item.planRevision && item.uploads.some(upload=>upload.id===unit.id&&upload.sha256===unit.storageSha256)))
      if (!candidate || !ownerMatch(value, owner) || units.some(unit => unit.kind !== 'student-work' || unit.dayToken !== value.studentToken ||
        (unit.taskId !== value.taskId && !unit.routeInput?.context?.task?.problems?.some(problem => problem.id === value.taskId))) ||
        !value.sheet?.blocks?.every(block => units.some(unit => unit.id === block.uploadId))) throw Error('review-sheet-outside-frozen-input')
    } else if (operation.kind === 'criteria') {
      const value = input.packet
      if (!ownerMatch(value, owner) || units.some(unit => unit.dayToken !== value.dayToken || unit.taskId !== value.taskId && !unit.routeInput?.context?.task?.problems?.some(problem => problem.id === value.taskId))) throw Error('criteria-outside-frozen-input')
    } else if (operation.kind === 'quiz-rubric') {
      if(units.length!==1||units[0].kind!=='quiz'||units[0].id!==input.token||!input.packet||input.packet.attemptFingerprint!==units[0].source.quizPacket?.attemptFingerprint)throw Error('quiz-rubric-outside-frozen-attempt')
    } else if (operation.kind === 'quiz-review') {
      if (units.length !== 1 || units[0].kind !== 'quiz' || units[0].id !== input.token || !input.review) throw Error('quiz-review-outside-frozen-input')
    } else if (operation.kind === 'similarity') {
      const value = input.packet
      if (!ownerMatch(value, owner) || !units.some(unit => value.target?.kind === 'quiz' ? unit.kind === 'quiz' && unit.id === value.target.token && (unit.source.manualQuestionIds??unit.pendingQuestionIds)?.includes(value.target.itemId)
        : unit.dayToken === value.target?.token && (unit.taskId === value.target.itemId || unit.source.routeInput?.context?.task?.problems?.some(problem=>problem.id===value.target.itemId)))) throw Error('similarity-outside-frozen-input')
    } else if (operation.kind === 'audio-link') {
      if (!ownerMatch(input.binding, owner)) throw Error('audio-outside-frozen-owner')
    } else if (operation.kind === 'audio-sync') {
      if (!/^starlight-6-(?:\d+-\d+|wb-\d+|test-\d+)$/.test(input.trackId ?? '')) throw Error('audio-track-invalid')
    } else if (operation.kind === 'quiz-create') {
      if (!input.spec) throw Error('quiz-spec-missing')
      if (manifest.mode === 'review' && (units.some(unit => unit.kind !== 'quiz') || !units.some(unit=>unit.testId===input.spec.linkedToTestId))) throw Error('review-quiz-continuation-source-invalid')
      if (manifest.mode==='mesh' && (input.spec.learningContext?.kind!=='homework' || !units.some(unit=>input.spec.learningContext.id===unit.id))) throw Error('quiz-assignment-context-missing')
      if(manifest.mode==='mesh'&&!entries.some(entry=>manifest.screens[entry.id]?.actions?.some(action=>action.id===input.actionId&&/quiz|assessment|dictation|diagnostic/u.test(action.product))))throw Error('quiz-action-not-in-screen')
      const logicalKey=hash([operation.kind,[...operation.units].sort(),input.actionId??input.spec.linkedToTestId])
      const previous=Object.values(manifest.receipts??{}).find(receipt=>receipt.logicalKey===logicalKey&&receipt.state==='verified')
      if(previous&&previous.inputHash!==hash(input)) throw Error(`quiz-already-created-for-this-action:${previous.evidence?.reference}`)
      operation={...operation,logicalKey}
    }
    operations.push({ ...operation, owner, unitIds:operation.units, units, input })
  }
  const all = new Set(operations.map(operation => operation.id))
  for (const operation of operations) if (!Array.isArray(operation.dependsOn ?? []) || (operation.dependsOn ?? []).some(id => !all.has(id) || id === operation.id)) throw Error('operation-dependency-invalid')
  const remaining = new Set(operations.map(op => op.id))
  while (remaining.size) {
    const ready = operations.filter(op => remaining.has(op.id) && (op.dependsOn ?? []).every(dep => !remaining.has(dep)))
    if (!ready.length) throw Error('operation-cycle')
    for (const op of ready) remaining.delete(op.id)
  }
  return operations
}

/** Machine drives ready operations, skips verified identical receipts, continues independent branches. */
export async function executeReadyOperations(operations, receipts, execute, onReceipt = () => {}) {
  const statuses = new Map()
  const pending = [...operations]
  while (pending.length) {
    const index = pending.findIndex(operation => (operation.dependsOn ?? []).every(id => statuses.has(id)))
    if (index < 0) throw Error('operation-cycle')
    const [operation] = pending.splice(index,1)
    const fingerprint = hash([operation.kind, operation.units.map(unit => [unit.id, unit.date ?? unit.dayDate, unit.storageSha256 ?? unit.answerFingerprint ?? unit.source]), operation.input])
    const diagnostic = { fingerprint, operationId:operation.id, unitIds:operation.unitIds??[], kind:operation.kind }
    let record
    if ((operation.dependsOn ?? []).some(id => statuses.get(id)?.state !== 'verified')) record = { ...diagnostic, state:'pending', reason:'dependency-not-verified' }
    else if (receipts[fingerprint]?.state === 'verified') record = receipts[fingerprint]
    else {
      try {
        const evidence = await execute(operation)
        if (!evidence?.reference) throw Error('operation-receipt-missing')
        record = { ...diagnostic, state:'verified', logicalKey:operation.logicalKey??null, inputHash:hash(operation.input), evidence }
        receipts[fingerprint] = record
      } catch (error) { record = { ...diagnostic, state:'blocked', reason:String(error.message) } }
    }
    statuses.set(operation.id, record)
    await onReceipt(receipts, record)
  }
  return Object.fromEntries(statuses)
}

function nativeEnvironment(root) {
  const env={...process.env},adc=resolve(root,'.local/adc.json')
  if(!env.GOOGLE_APPLICATION_CREDENTIALS&&existsSync(adc))env.GOOGLE_APPLICATION_CREDENTIALS=adc
  return env
}

function call(root, script, args, workspace, fencePath=null) {
  const env = nativeEnvironment(root)
  if(fencePath)env.EDUCATION_SYNC_FENCE_FILE=fencePath
  if (workspace && workspace !== resolve(root,'.local')) env.EDUCATION_CHILD_WORKSPACE = workspace
  return execFileSync(process.execPath, [resolve(root,script), ...args], { cwd: root, env, encoding: 'utf8', maxBuffer: 32*1024*1024 })
}

/** Export an exact source-comparison packet after the existing review has been published. */
export function prepareSimilarityCandidate(root,unit,reason,directory,fencePath=null){
  const quiz=unit.kind==='quiz',question=reason.split(':').at(-1)
  if(quiz&&!reason.startsWith('quiz-similarity-missing:')||!quiz&&!reason.startsWith('source-similarity-missing:'))return null
  const itemId=question,token=quiz?unit.id:unit.dayToken
  const path=resolve(directory,`similarity-${hash([unit.familyId,unit.childId,token,itemId])}.json`)
  mkdirSync(directory,{recursive:true,mode:0o700})
  try {rmSync(path,{force:true});call(root,'scripts/source-similarity.mjs',['export',quiz?'quiz':'day',token,itemId,path],null,fencePath);return {path,itemId}}
  catch(error){return {itemId,reason:String(error.message).slice(0,500)}}
}

/** Export the current written review for a CAS-protected presentation repair. */
export function prepareReviewSheetCandidate(root,unit,reason,directory,fencePath=null){
  if(unit.kind!=='student-work'||!reason.startsWith('marked-work-coverage-missing:'))return null
  const taskId=reason.split(':').at(-1)
  const path=resolve(directory,`sheet-${hash([unit.familyId,unit.childId,unit.dayToken,taskId])}.json`)
  mkdirSync(directory,{recursive:true,mode:0o700})
  try {
    rmSync(path,{force:true})
    call(root,'scripts/review-presentation.mjs',['export',unit.dayToken,taskId,path],null,fencePath)
    const data=readJson(directory,basename(path))
    const uploads=data.uploads.filter(upload=>data.privateReview?.uploadIds?.includes(upload.id)&&upload.data.planRevision===data.privateReview.planRevision)
      .map(upload=>({id:upload.id,sha256:upload.data.storage?.sha256}))
    if(!ownerMatch(data,unit)||data.studentToken!==unit.dayToken||data.taskId!==taskId||data.privateReview?.planRevision!==unit.planRevision||
      !uploads.some(upload=>upload.id===unit.id&&upload.sha256===unit.storageSha256))throw Error('review-sheet-frozen-source-changed')
    return {path,taskId,dayToken:unit.dayToken,familyId:unit.familyId,childId:unit.childId,planRevision:unit.planRevision,uploads,bindingHash:guidanceFingerprint([data.expected,data.sourceIdentity])}
  }
  catch(error){return {taskId,reason:String(error.message).slice(0,500)}}
}

/** Reuse the native criteria-export packet, including the current assignment and material fingerprints. */
export function prepareReviewCandidates(root,capture,directory,fencePath=null){
  const prepared=new Map()
  const sourceRegistry=readJson(resolve(root,'.local/sync-modes'),'review-source-capsules.json')??{}
  mkdirSync(directory,{recursive:true,mode:0o700})
  for(const unit of capture.items??[]){
    if(unit.kind==='quiz'&&unit.inputCaptured){
      const source=sourceRegistry[unit.answerFingerprint]
      if(source?.path&&existsSync(source.path)){
        const packet=readJson(resolve(source.path,'..'),source.path.split('/').at(-1))
        if(packet?.originalPdf&&packet?.sha256&&existsSync(packet.originalPdf)&&createHash('sha256').update(readFileSync(packet.originalPdf)).digest('hex')===packet.sha256&&packet.textPath&&existsSync(packet.textPath)&&createHash('sha256').update(readFileSync(packet.textPath)).digest('hex')===packet.textSha256){
          unit.reviewSourceCapsule={path:source.path,sha256:packet.sha256}
        }
      }
      const key=hash([unit.familyId,unit.childId,unit.id,unit.answerFingerprint])
      const path=resolve(directory,`quiz-${key}.json`)
      if(!unit.quizPacket?.path||!existsSync(unit.quizPacket.path)){
        try {call(root,'scripts/quiz.mjs',['export',unit.id,path],null,fencePath);const exported=readJson(directory,path.split('/').at(-1));unit.quizPacket={path,attemptFingerprint:exported.attemptFingerprint}}
        catch(error){unit.quizPacket={reason:String(error.message).slice(0,500)}}
      }
      if(unit.quizPacket?.path&&existsSync(unit.quizPacket.path)){
        const exported=readJson(resolve(unit.quizPacket.path,'..'),unit.quizPacket.path.split('/').at(-1))
        if(exported?.assignment?.questions&&exported.answerKey?.entries){
          unit.expectedQuizCriterionIds=exported.assignment.questions.flatMap(question=>{
            const answer=exported.assignment.answers?.[question.id]
            if(!needsManualTextReview(exported.assignment,question)||typeof answer!=='string'||!answer.trim())return [question.id]
            try{return assertQuestionRubric(question,exported.answerKey.entries[question.id]).map(criterion=>`${question.id}:${criterion.id}`)}catch{return [question.id]}
          })
        }
      }
      if(!unit.quizHistoryPacket?.path||!existsSync(unit.quizHistoryPacket.path)){
        const historyPath=resolve(directory,`quiz-history-${key}.json`)
        try{call(root,'scripts/quiz.mjs',['history',unit.id,historyPath],null,fencePath);unit.quizHistoryPacket={path:historyPath}}
        catch(error){unit.quizHistoryPacket={reason:String(error.message).slice(0,500)}}
      }

      continue
    }
    if(unit.kind!=='student-work'||unit.lane!=='review'||!unit.inputCaptured||['source-material','context-evidence'].includes(unit.routeInput?.source?.purpose))continue
    const problems=unit.routeInput?.context?.task?.problems
    const ids=problems?.length?problems.map(problem=>problem.id):[unit.taskId]
    unit.criteriaPackets=ids.map(taskId=>{
      const key=hash([unit.familyId,unit.childId,unit.dayToken,taskId,unit.planRevision])
      if(prepared.has(key))return prepared.get(key)
      const path=resolve(directory,`criteria-${key}.json`)
      try {call(root,'scripts/submissions.mjs',['criteria-export',unit.dayToken,taskId,path],null,fencePath);const packet={taskId,path};prepared.set(key,packet);return packet}
      catch(error){return {taskId,reason:String(error.message).slice(0,500)}}
    })
  }
}

export function nativeModeExecutor(root, manifest, directory) {
  return async operation => {
    const { kind, input, owner } = operation
    const workspace = manifest.capture.owners?.find(item => ownerMatch(item, owner))?.workspace ?? resolve(root,'.local')
    const persist = (suffix, data) => {
      const name = `${hash([operation.id, suffix, data])}.json`
      writeJson(directory, name, data); return resolve(directory,name)
    }
    const run = (script,args,cwd,child={})=>{const stdout=execFileSync(process.execPath,[script,...args],{cwd,env:{...nativeEnvironment(root),...child.env,EDUCATION_SYNC_MODE:manifest.mode,...(manifest.fencePath?{EDUCATION_SYNC_FENCE_FILE:manifest.fencePath}:{})},encoding:'utf8',maxBuffer:32*1024*1024});return {stdout,stderr:''}}
    const result = (script, args, scope) => { const output = call(root, script, args, scope, manifest.fencePath); const path = persist('output',{script,output}); return { reference:path } }
    if (kind === 'day-plan') {
      const candidateRef = manifest.candidates.find(item => item.id === input.candidateId)
      const candidate = readJson(resolve(candidateRef.path,'..'), candidateRef.path.split('/').at(-1))
      const name = `day-source-${candidate.sourceDate}.json`, old = readJson(workspace,name)
      if ((old ? sourcePlanFingerprint(old) : null) !== candidate.expected && (!old || sourcePlanFingerprint(old) !== sourcePlanFingerprint(input.plan))) throw Error('day-plan-CAS-conflict')
      assertSourceAligned(input.plan, readScheduleSnapshot(workspaceDiary(workspace), candidate.targetDate), { readSource: day => readJson(workspace,`day-source-${day}.json`), readSnapshot: day => readScheduleSnapshot(workspaceDiary(workspace),day) })
      writeJson(workspace,name,input.plan)
      try { call(root,'scripts/day.mjs',['validate',candidate.sourceDate],workspace,manifest.fencePath) }
      catch (error) { if (old) writeJson(workspace,name,old); else unlinkSync(resolve(workspace,name)); throw error }
      writeJson(resolve(candidateRef.path,'..'),candidateRef.path.split('/').at(-1),{...candidate,expected:sourcePlanFingerprint(input.plan),plan:input.plan})
      return { reference:resolve(workspace,name), stagedDay: candidate.sourceDate, workspace, owner: { familyId:owner.familyId,childId:owner.childId } }
    }
    if (kind === 'teacher-archive') return result('scripts/storage.mjs',['sync-teacher',input.date],workspace)
    if (kind === 'material-pages') {
      const name = 'material-pages.json', old = readJson(workspace,name) ?? { books:[], taskPages:{}, taskEvidence:{} }
      assertMaterialPageIds(input.taskPages)
      const expected=resolve(workspace,name)
      const path=workspace===resolve(root,'.local')&&existsSync(expected)?realpathSync(expected):expected
      writeJson(dirname(path),basename(path),{...old,taskPages:{...old.taskPages,...input.taskPages}})
      return { reference:expected }
    }
    if (kind === 'criteria') return result('scripts/submissions.mjs',['criteria',persist('criteria',input.packet)])
    if (kind === 'review-publish') {
      const reviewPath = persist('review',input.review)
      const receipt = await executeOperation({schemaVersion:1,operation:'review.publish',input:{reviewPath}},{root,apply:true,run})
      return { reference:receipt.journal }
    }
    if (kind === 'review-promote') return result('scripts/submissions.mjs',['feedback',persist('review-promote',input.review)])
    if (kind === 'review-sheet') {
      const file = persist('review-sheet',input.packet)
      call(root,'scripts/review-presentation.mjs',['sheet',file],null,manifest.fencePath)
      return result('scripts/review-presentation.mjs',['sheet',file,'--apply'])
    }
    if (kind === 'quiz-rubric') {
      const receipt=result('scripts/quiz.mjs',['rubric',input.token,persist('quiz-rubric',input.packet)])
      const item=manifest.capture.items?.find(value=>value.id===input.token&&ownerMatch(value,owner))
      if(item){delete item.quizPacket;delete item.expectedQuizCriterionIds}
      return receipt
    }
    if (kind === 'quiz-review') return result('scripts/quiz.mjs',['review',input.token,persist('quiz-review',input.review)])
    if (kind === 'similarity') {
      const file = persist('similarity',input.packet)
      call(root,'scripts/source-similarity.mjs',['publish',file],null,manifest.fencePath)
      return result('scripts/source-similarity.mjs',['publish',file,'--apply'])
    }
    if (kind === 'audio-link') return result('scripts/audio-library.mjs',['link',persist('binding',input.binding),'--apply'])
    if (kind === 'audio-sync') return result('scripts/audio-library.mjs',['sync',input.trackId])
    if (kind === 'quiz-create') {
      const people=readJson(resolve(root,'.local'),'family-access.json')?.people??{}
      const selected=Object.entries(people).filter(([id,person])=>ownerMatch(person,owner)&&person.role==='student'&&(!input.personId||id===input.personId))
      if(selected.length!==1)throw Error('quiz-person-owner-mismatch')
      const personId=selected[0][0]
      const plan = input.assessmentPlan
      if (!plan) throw Error('quiz-assessment-plan-required')
      const assessmentPlanPath = persist('assessment-plan',plan)
      const specPath = persist('quiz-spec',{...input.spec,assessmentPlanPath})
      const receipt = await executeOperation({schemaVersion:1,operation:'quiz.publish',input:{specPath,personId}},{root,apply:true,run})
      return { reference:receipt.journal }
    }
    throw Error('unknown-mode-operation')
  }
}

export function publishReadyMeshPlans(root, receipts, publishedFingerprints = [],fencePath=null) {
  const groups = Map.groupBy(Object.values(receipts).filter(record => record.state === 'verified' && record.evidence?.stagedDay && !publishedFingerprints.includes(record.fingerprint)).map(record => ({...record.evidence,fingerprint:record.fingerprint})), item => item.workspace)
  const results = []
  for (const [workspace, items] of groups) {
    const days = [...new Set(items.map(item => item.stagedDay))].sort()
    const publishDays = (selected, selectedItems) => {
      try {
        call(root,'scripts/day.mjs',['publish-batch',...selected,'--mesh-only'],workspace,fencePath)
        results.push({workspace,days:selected,fingerprints:selectedItems.map(item=>item.fingerprint),state:'published'})
      } catch(error) {
        const reason=String(error.message)
        // A failure inside staging precedes the atomic commit. Retry independent dates only in this safe case.
        if(selected.length>1&&(/at (?:stagePublish|addDashboardDocuments)\b/.test(reason))) for(const day of selected) publishDays([day],selectedItems.filter(item=>item.stagedDay===day))
        else results.push({workspace,days:selected,state:'blocked',reason})
      }
    }
    publishDays(days,items)
  }
  return results
}

export function publishMeshDashboard(root,workspace,fencePath=null) {
  try { call(root,'scripts/day.mjs',['dashboard','--mesh-only'],workspace,fencePath); return {state:'published',workspace} }
  catch(error){return {state:'blocked',workspace,reason:String(error.message)}}
}

export function prepareTeacherArchives(root,capture,fencePath=null) {
  const results=[]
  for(const owner of capture.owners??[])for(const day of owner.days??[]){
    if(!day.complete||!owner.workspace)continue
    const assignments=day.assignments.filter(assignment=>assignment.teacherFiles?.length)
    if(!assignments.length)continue
    const diary=workspaceDiary(owner.workspace)
    const archive=readJson(resolve(diary,'files',day.date),'yandex-links.json')??{}
    const missing=assignments.flatMap(assignment=>assignment.teacherFiles.filter(file=>{
      const original=teacherFileReceipt(diary,day.date,assignment,file),saved=archive[file.id]
      return !original||saved?.sha256!==original.sha256||(!saved.publicUrl&&!saved.pages?.length)
    }))
    if(!missing.length)continue
    try { call(root,'scripts/storage.mjs',['sync-teacher',day.date],owner.workspace,fencePath);results.push({familyId:owner.familyId,childId:owner.childId,date:day.date,state:'archived'}) }
    catch(error){results.push({familyId:owner.familyId,childId:owner.childId,date:day.date,state:'blocked',reason:String(error.message)})}
  }
  return results
}
