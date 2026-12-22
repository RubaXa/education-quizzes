/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync, realpathSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {readJson,writeJson} from '../diary/local-store.mjs'
import {taskArtifactFingerprint} from '../sync/event-task-artifact.mjs'
import {createFirestoreEducationSyncStore,resolveEducationSyncExecution} from '../packages/telegram-notifications/application/education-sync-dispatcher.mjs'
import {setSyncJob} from '../sync/job-queue.mjs'
import {answerFingerprint,meshSourceDeferred} from './sync-modes.mjs'

const sha = value => createHash('sha256').update(value).digest('hex')
export function loadModeDispatch(root,path) {
  const absolute = realpathSync(resolve(path)), prefix = realpathSync(resolve(root,'.local/education-sync-dispatch/tasks'))+'/'
  if (!absolute.startsWith(prefix) || !/^[-a-f0-9]{36}\/batch-\d+\/manifest\.json$/.test(absolute.slice(prefix.length))) throw Error('dispatch-manifest-path-invalid')
  const manifest = JSON.parse(readFileSync(absolute,'utf8'))
  if (manifest.modeVersion !== 1 || absolute !== resolve(prefix,manifest.requestId,`batch-${manifest.generation}`,'manifest.json') || !Array.isArray(manifest.requiredModes)) throw Error('dispatch-manifest-mode-invalid')
  const tasks = []
  for (const item of manifest.pages) {
    if (!/^page-\d+\.json$/.test(item.name)) throw Error('dispatch-page-invalid')
    const page = JSON.parse(readFileSync(resolve(dirname(absolute),item.name),'utf8'))
    if (taskArtifactFingerprint(page) !== item.fingerprint || page.tasks.length !== item.count || page.requestId !== manifest.requestId) throw Error('dispatch-page-fingerprint-mismatch')
    tasks.push(...page.tasks)
  }
  if (tasks.length !== manifest.taskCount) throw Error('dispatch-task-coverage-mismatch')
  return { path:absolute, manifest, tasks, fingerprint:taskArtifactFingerprint(manifest) }
}

export function pinModeDispatchClaim(root,dispatch) {
  const claim = readJson(resolve(root,'.local/education-sync-dispatch/claims'),`${dispatch.manifest.requestId}.json`)
  if (claim?.requestId !== dispatch.manifest.requestId || !claim.token) throw Error('dispatch-claim-missing')
  return sha(claim.token)
}

export async function assertModeDispatchClaim(root,db,dispatch,mode,{renew=false,tokenHash=pinModeDispatchClaim(root,dispatch)}={}) {
  if (!dispatch.manifest.requiredModes.includes(mode)) throw Error('dispatch-mode-not-required')
  const store=createFirestoreEducationSyncStore(db)
  const state = await store.read()
  const execution = resolveEducationSyncExecution(state,{requestId:dispatch.manifest.requestId,tokenHash,now:new Date().toISOString()})
  const generation = execution?.scope === 'action' ? state.actionLane.sendingGeneration : state?.sendingGeneration
  if (!execution || generation !== dispatch.manifest.generation) throw Error('dispatch-generation-changed')
  if(renew){const heartbeat=await store.heartbeatClaim({requestId:dispatch.manifest.requestId,tokenHash,now:new Date().toISOString()});if(heartbeat.status!=='running')throw Error('dispatch-heartbeat-rejected')}
  return {tokenHash,requestId:dispatch.manifest.requestId}
}

export function dispatchReviewCapture(dispatch,globalInbox) {
  if(globalInbox?.complete!==true||!Array.isArray(globalInbox.items))throw Error('dispatch-inbox-incomplete')
  const items = []
  for (const row of dispatch.tasks) {
    const artifact = row.artifact, input = artifact?.inputs
    if (!['upload.confirmed','quiz.submitted'].includes(artifact?.eventType)) continue
    if (!input?.source) throw Error('dispatch-review-source-incomplete')
    const source = input.source, ref = artifact.sourceRef
    const base = { familyId:artifact.familyId, childId:artifact.childId, lane:'review', inputCaptured:true, routeInput:input, jobId:row.jobId, jobIds:[row.jobId] }
    if (artifact.eventType === 'upload.confirmed') items.push({...base,kind:'student-work',id:ref.recordId,dayToken:ref.dayToken,taskId:source.taskId,dayDate:input.context.date,planRevision:source.planRevision,storageSha256:source.storage?.sha256})
    else items.push({...base,kind:'quiz',id:ref.quizToken,testId:source.testId,answerFingerprint:answerFingerprint(source),pendingQuestionIds:source.questions?.filter(q=>['short','long'].includes(q.kind)).map(q=>q.id)??[]})
  }
  const identity=item=>JSON.stringify([item.familyId,item.childId,item.kind,item.dayToken??null,item.id])
  const version=item=>JSON.stringify([item.kind==='student-work'?item.planRevision:item.testId,item.storageSha256??item.answerFingerprint])
  const merged=new Map(globalInbox.items.filter(item=>['student-work','quiz'].includes(item.kind)).map(item=>[identity(item),item]))
  for(const item of items){
    const previous=merged.get(identity(item))
    // The complete live inbox is authoritative for the current source revision.
    // Retain every event job, including an event superseded by that revision.
    const current=previous && version(previous)!==version(item) ? previous : {...previous,...item}
    const jobIds=[...new Set([...(previous?.jobIds??[]),...item.jobIds])]
    const supersededJobIds=[...new Set([...(previous?.supersededJobIds??[]),...(version(current)!==version(item)?item.jobIds:[])])]
    merged.set(identity(item),{...current,jobId:jobIds[0],jobIds,supersededJobIds})
  }
  return {...globalInbox,complete:true,items:[...merged.values()],dispatchFingerprint:dispatch.fingerprint}

}

export function writeModeDispatchReceipt(root,dispatch,mode,result) {
  const directory = resolve(root,'.local/education-sync-dispatch/work',dispatch.manifest.requestId)
  const file = `mode-${dispatch.manifest.generation}-${mode}.json`
  writeJson(directory,file,{schemaVersion:1,requestId:dispatch.manifest.requestId,generation:dispatch.manifest.generation,mode,dispatchFingerprint:dispatch.fingerprint,runId:result.runId,outcome:result.outcome,finishedAt:new Date().toISOString()})
}

export function assertModeDispatchReceipts(root,manifestPath,requestId,generation,{allowLegacy=false,tokenHash=null}={}) {
  if(!manifestPath){if(allowLegacy)return;throw Error('dispatch-mode-manifest-required')}
  if(allowLegacy){
    const expected=resolve(root,'.local/education-sync-dispatch/tasks',requestId,`batch-${generation}`,'manifest.json')
    const raw=readJson(dirname(expected),'manifest.json')
    if(raw?.requestId===requestId&&raw.modeVersion===undefined&&realpathSync(manifestPath)===realpathSync(expected))return
  }
  const dispatch = loadModeDispatch(root,manifestPath)
  if (dispatch.manifest.requestId !== requestId || dispatch.manifest.generation !== generation) throw Error('dispatch-mode-generation-mismatch')
  for (const mode of dispatch.manifest.requiredModes) {
    const receipt=readJson(resolve(root,'.local/education-sync-dispatch/work',requestId),`mode-${generation}-${mode}.json`)
    if (!receipt||!(receipt.outcome==='complete'||mode==='mesh'&&receipt.outcome==='awaiting-source') || receipt.dispatchFingerprint !== dispatch.fingerprint || receipt.mode !== mode) throw Error(`dispatch-mode-incomplete:${mode}`)
    const saved=readJson(resolve(root,'.local/sync-modes'),`${receipt.runId}.json`)
    const expected=saved?.graph?.flatMap(entry=>entry.nodes.map(node=>node.id))
    const actual=saved?.audit?.nodes,expectedIds=new Set(expected??[])
    const verified=Array.isArray(expected)&&Array.isArray(actual)&&actual.length===expected.length&&new Set(actual.map(node=>node.id)).size===expected.length&&expectedIds.size===expected.length&&actual.every(node=>expectedIds.has(node.id)&&node.state==='verified'&&node.evidence?.verified===true&&node.evidence.reference)
    const completed=receipt.outcome==='complete'&&saved?.audit?.outcome==='complete'&&verified&&Array.isArray(saved.subjects)&&saved.subjects.every(subject=>subject.state==='complete')
    const waiting=mode==='mesh'&&receipt.outcome==='awaiting-source'&&meshSourceDeferred(saved?.graph,saved?.audit)
      &&Array.isArray(saved?.subjects)&&!saved?.capture?.inventoryFailures?.length
      &&!saved?.publications?.some(item=>item.state==='blocked')&&!Object.values(saved?.operationResults??{}).some(item=>item.state!=='verified')
    if(saved?.outcome!==receipt.outcome||saved.runId!==receipt.runId||saved.dispatchFingerprint!==dispatch.fingerprint||saved.mode!==mode||tokenHash&&saved.dispatchTokenHash!==tokenHash||!(completed||waiting))throw Error(`dispatch-mode-evidence-invalid:${mode}`)
  }
}

export async function acknowledgeVerifiedReviewJobs(db,dispatch,graph,audit,beforeWrite=async()=>{},fencePath=null) {
  const checks = new Map(audit.nodes.map(node=>[node.id,node]))
  for (const entry of graph) {
    if (!entry.unit.jobId || !entry.nodes.every(node=>checks.get(node.id)?.state==='verified')) continue
    for(const jobId of entry.unit.jobIds??[entry.unit.jobId]) {
    const row=dispatch.tasks.find(item=>item.jobId===jobId)
    if (!row?.artifact?.fingerprint) throw Error('dispatch-job-artifact-missing')
    const reference=checks.get(entry.nodes.at(-1).id)?.evidence?.reference
    if (!reference) throw Error('dispatch-job-readback-missing')
    await beforeWrite()
    await setSyncJob(db,row.jobId,'done','verified',{expectedFingerprint:row.artifact.fingerprint,evidence:entry.unit.supersededJobIds?.includes(jobId)?`superseded-by:${reference}`:reference,fencePath})
    }
  }
}


/** A manual review invocation joins the durable review queue when it is awaiting a claimant. */
export async function drainQueuedReview(root,drive,{command=(...args)=>JSON.parse(execFileSync(process.execPath,
  [resolve(root,'scripts/education-sync-dispatch.mjs'),...args],{cwd:root,env:{...process.env,EDUCATION_SYNC_PROJECT_ROOT:root},encoding:'utf8'}))}={}){
  const status=command('status')
  const lane=status.actionLane?.status==='queued'?status.actionLane:status
  if(lane.status==='running'||status.actionLane?.status==='running')return {mode:'review',outcome:'partial',reason:'dispatch-already-running'}
  if(['pending','sending','uncertain'].includes(lane.status))return {mode:'review',outcome:'partial',reason:'dispatch-awaiting-claim'}
  if(lane.status!=='queued'||!lane.requestId)return null
  if(lane===status&&[...(status.sendingKinds??[]),...(status.pendingKinds??[])].includes('mesh'))return {mode:'review',outcome:'partial',reason:'dispatch-mixed-modes-awaiting-worker'}
  const request=['--request',lane.requestId]
  const claim=command('claim',...request)
  if(claim.status!=='claimed')throw Error('review-dispatch-claim-unavailable:'+claim.status)
  const scoped=[...request,'--claim-file',claim.claimPath]
  const batches=[]
  try{
    for(;;){
      const task=command('tasks',...scoped)
      const dispatch=loadModeDispatch(root,task.manifestPath)
      const modes=dispatch.manifest.requiredModes
      if(dispatch.manifest.state==='partial'||modes.some(mode=>mode!=='review')||
        dispatch.tasks.some(row=>!['upload.confirmed','quiz.submitted'].includes(row.artifact?.eventType))){
        command('fail',...scoped)
        return {mode:'review',outcome:'partial',reason:'dispatch-contains-other-or-unavailable-work',dispatchBatches:batches}
      }
      if(modes.includes('review')){
        const result=await drive('review',null,{root,dispatchPath:task.manifestPath})
        batches.push(result)
        if(result.outcome!=='complete'){
          command('fail',...scoped)
          return {...result,dispatchBatches:batches}
        }
      }
      const next=command('next',...scoped,'--generation',String(task.generation))
      if(next.status==='continued')continue
      if(next.status!=='completed')throw Error('review-dispatch-not-completed:'+next.status)
      return {...(batches.at(-1)??{mode:'review',outcome:'complete'}),units:batches.reduce((count,batch)=>count+(batch.units??0),0),
        subjects:batches.flatMap(batch=>batch.subjects??[]),dispatchBatches:batches,dispatchStatus:'completed'}
    }
  }catch(error){
    try{command('fail',...scoped)}catch{}
    throw error
  }
}
