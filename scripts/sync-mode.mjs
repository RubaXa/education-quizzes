/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
/** @see ../docs/modules/synchronization/task-routing.md */
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { resolve } from 'node:path'
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { buildMeshUnits, buildModeGraph, buildReviewUnits, auditModeGraph, scopeReviewInbox, meshSourceDeferred } from '../operator/sync-modes.mjs'
import { operatorFirestore } from './lib/admin-firebase.mjs'
import { createModeVerifier, enrichReviewInbox } from '../operator/sync-mode-readback.mjs'
import { prepareReviewOriginals } from '../operator/sync-mode-originals.mjs'
import { publishInitialSchedule } from '../operator/sync-mode-schedule-publish.mjs'
import { loadModeDispatch, pinModeDispatchClaim, assertModeDispatchClaim, dispatchReviewCapture, writeModeDispatchReceipt, acknowledgeVerifiedReviewJobs } from '../operator/sync-mode-dispatch.mjs'
import { subjectInventory, subjectStatus, validateSubjectScreen, coversExpectedReviewCriteria } from '../operator/sync-mode-screening.mjs'
import { prepareMeshCandidates, prepareReviewCandidates, prepareSimilarityCandidate, prepareReviewSheetCandidate, prepareTeacherArchives, validateOperationBatch, executeReadyOperations, nativeModeExecutor, publishReadyMeshPlans, publishMeshDashboard } from '../operator/sync-mode-execution.mjs'
import { readJson, writeJson } from '../diary/local-store.mjs'

const read = (script, ...args) => JSON.parse(execFileSync(process.execPath, [script, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
async function startSyncModeInternal(mode, runId = null, { readSource = read, connect = operatorFirestore, root = resolve('.'), packet = null, execute = null, publish = publishReadyMeshPlans, publishSchedule = publishInitialSchedule, publishDashboard = publishMeshDashboard, prepareArchives = prepareTeacherArchives, prepareOriginals = prepareReviewOriginals, dispatchPath = null, dispatchTokenHash = null, reviewSince = null } = {}) {
  if (!['mesh', 'review'].includes(mode)) throw Error('invalid-sync-mode')
  const dir = resolve(root, '.local', 'sync-modes')
  let manifest = null
  if (runId) {
    if (!/^(?:\d{4}-\d{2}-\d{2}-)?[a-f0-9-]{36}$/.test(runId)) throw Error('invalid-sync-run')
    manifest = readJson(dir, `${runId}.json`)
    if (!manifest || manifest.mode !== mode) throw Error('sync-run-mode-mismatch')
  }
  const baseline=mode==='review'?readJson(dir,'review-baseline.json'):null
  const since=mode==='review'?(manifest?.capture?.scope?.newWorkSince??reviewSince??baseline?.newWorkSince??null):null
  if(reviewSince&&mode!=='review')throw Error('review-baseline-mode-mismatch')
  if(reviewSince&&manifest?.capture?.scope?.newWorkSince&&Date.parse(reviewSince)!==Date.parse(manifest.capture.scope.newWorkSince))throw Error('review-baseline-changed')
  const captureReview=()=>scopeReviewInbox(readSource('scripts/sync-inbox.mjs','--review-only'),since)
  const dispatch = dispatchPath || manifest?.dispatchPath ? loadModeDispatch(root,dispatchPath ?? manifest.dispatchPath) : null
  const tokenHash=dispatch?(manifest?.dispatchTokenHash??dispatchTokenHash??pinModeDispatchClaim(root,dispatch)):null
  if (dispatchTokenHash&&tokenHash!==dispatchTokenHash)throw Error('dispatch-claim-changed')
  if (dispatch) {
    const db=connect()
    try { await assertModeDispatchClaim(root,db,dispatch,mode,{tokenHash}) } finally { await db.terminate() }
    if (manifest && manifest.dispatchFingerprint !== dispatch.fingerprint) throw Error('sync-dispatch-manifest-changed')
  }
  const renewClaim=async()=>{
    if(!dispatch)return
    const db=connect();try{await assertModeDispatchClaim(root,db,dispatch,mode,{renew:true,tokenHash})}finally{await db.terminate()}
  }
  await renewClaim()
  let capture = manifest?.capture ?? (mode === 'mesh' ? readSource('scripts/sync-project.mjs', 'window') : dispatch ? dispatchReviewCapture(dispatch,captureReview()) : captureReview())
  if (manifest && mode === 'mesh' && capture.owners.some(owner => owner.reason || owner.days?.some(day => !day.complete || Date.now() - Date.parse(day.fetchedAt) >= 60 * 60 * 1000))) {
    const refreshed = readSource('scripts/sync-project.mjs', 'window')
    const refreshedGraph=buildModeGraph('mesh',buildMeshUnits(refreshed.owners,refreshed.today))
    const refreshedInventory=subjectInventory('mesh',refreshed,refreshedGraph)
    const scope=owners=>owners.map(({familyId,childId,sourceAccountId,sourcePersonId,workspace})=>[familyId,childId,sourceAccountId,sourcePersonId,workspace]).sort()
    const files=inventory=>inventory.flatMap(group=>group.units.map(unit=>[unit.id,unit.files?.map(file=>[file.id,file.sha256])??[]])).sort()
    const unchanged=!refreshed.inventoryFailures?.length&&refreshed.owners.every(owner=>!owner.reason&&owner.days?.every(day=>day.complete))
      &&isDeepStrictEqual(scope(capture.owners),scope(refreshed.owners))
      &&isDeepStrictEqual((manifest.graph??[]).map(entry=>entry.id).sort(),refreshedGraph.map(entry=>entry.id).sort())
      &&isDeepStrictEqual(files(manifest.inventory??[]),files(refreshedInventory))
    if (!unchanged) {
      writeJson(dir, `${runId}.json`, { ...manifest, supersededBy: refreshed.runId })
      runId = refreshed.runId
      manifest=null
      packet=null
    }
    capture = refreshed
  }
  runId ??= dispatch?randomUUID():capture.runId ?? randomUUID()
  const fencePath=dispatch?resolve(dir,runId,'fence.json'):null
  if(dispatch)writeJson(resolve(dir,runId),'fence.json',{root,runId,requestId:dispatch.manifest.requestId,generation:dispatch.manifest.generation,tokenHash})
  const schedulePublications=[]
  if(mode==='mesh') {
    const db=connect()
    try { for(const owner of capture.owners) {
      try { await renewClaim();schedulePublications.push(await publishSchedule(db,owner,{fencePath})) }
      catch(error){schedulePublications.push({state:'blocked',reason:String(error.message)})}
    }}finally{await db.terminate()}
  }
  runId ??= dispatch?randomUUID():capture.runId ?? randomUUID()
  const history = existsSync(dir) ? readdirSync(dir).filter(name => /^(?:\d{4}-\d{2}-\d{2}-)?[a-f0-9-]{36}\.json$/.test(name)).map(name => readJson(dir,name)).filter(item => item?.mode === mode) : []
  const priorVerified = new Set(history.flatMap(item=>{
    const nodes=new Map((item.audit?.nodes??[]).map(node=>[node.id,node.state]))
    return (item.graph??[]).filter(entry=>entry.nodes.every(node=>nodes.get(node.id)==='verified')).map(entry=>entry.id)
  }))
  if(mode==='review'&&!manifest) {
    const fresh=buildModeGraph(mode,buildReviewUnits(capture)).filter(entry=>entry.unit.jobId||!priorVerified.has(entry.id))
    const ids=new Set(fresh.map(entry=>entry.unit.id))
    capture={...capture,items:capture.items.filter(item=>ids.has(item.id))}
  }
  if (mode === 'review' && capture.items.some(item => ['student-work', 'quiz'].includes(item.kind) && item.lane === 'review' && !item.inputCaptured)) {
    const db = connect()
    try { await enrichReviewInbox(db, capture) } finally { await db.terminate() }
  }
  if(mode==='review'){
    await prepareOriginals(root,capture)
    prepareReviewCandidates(root,capture,resolve(dir,runId,'products'),fencePath)
  }
  const units=mode==='mesh'?buildMeshUnits(capture.owners,capture.today):buildReviewUnits(capture)
  const base = buildModeGraph(mode,units)
  const priorScreens = Object.assign({}, ...history.map(item => item.screens ?? {}), manifest?.screens ?? {})
  const screens = Object.fromEntries(base.filter(entry=>priorScreens[entry.id]).map(entry=>[entry.id,priorScreens[entry.id]]))
  let inventory = subjectInventory(mode,capture,base)
  if(mode==='review')for(const group of inventory)for(const unit of group.units)if(screens[unit.id]&&!coversExpectedReviewCriteria(screens[unit.id],unit.expectedCriterionIds))delete screens[unit.id]
  const productDirectory = resolve(dir,runId,'products')
  await renewClaim()
  const archives = mode==='mesh' ? prepareArchives(root,capture,fencePath) : []
  const candidates = manifest?.candidates ?? (mode === 'mesh' ? prepareMeshCandidates(capture,resolve(dir,runId,'plans')) : [])
  const receipts = { ...(manifest?.receipts ?? {}) }
  const publishedFingerprints=[...(manifest?.publishedFingerprints??[])]
  const operationDiagnostics={...(manifest?.operationDiagnostics??{})}
  const state = { runId, mode, fencePath, ...(dispatch?{dispatchPath:dispatch.path,dispatchFingerprint:dispatch.fingerprint,dispatchTokenHash:tokenHash}:{}), capture, screens, inventory, candidates, receipts, publishedFingerprints, operationDiagnostics, reviewSheetCandidates:manifest?.reviewSheetCandidates??[], graph:base }
  if (packet) {
    if (packet.runId !== runId || packet.schemaVersion !== 1) throw Error('sync-packet-run-mismatch')
    for (const screen of packet.screens ?? []) {
      const group = inventory.find(item => item.id === screen.subjectId)
      if (!group) throw Error('screen-subject-unknown')
      Object.assign(screens,validateSubjectScreen({...group,units:group.units.filter(unit => !screens[unit.id] || screen.entries.some(entry => entry.unitId === unit.id))},screen))
    }
  }
  let graph = buildModeGraph(mode,units,screens)
  state.graph=graph
  const operations = packet?.operations?.length ? validateOperationBatch(packet,state) : []
  writeJson(dir,`${runId}.json`,{...state,audit:null})
  const perform=execute??nativeModeExecutor(root,state,productDirectory)
  const operationResults = await executeReadyOperations(operations,receipts,async operation=>{await renewClaim();return perform(operation)}, (_receipts,result) => {
    if(result.state==='verified')delete operationDiagnostics[result.fingerprint]
    else operationDiagnostics[result.fingerprint]=result
    writeJson(dir,`${runId}.json`,{...state,audit:null})
  })
  if(mode==='review'&&operations.some(operation=>operation.kind==='quiz-rubric'&&operationResults[operation.id]?.state==='verified')){
    prepareReviewCandidates(root,capture,productDirectory,fencePath)
    inventory=subjectInventory(mode,capture,base)
    for(const group of inventory)for(const unit of group.units)if(screens[unit.id]&&!coversExpectedReviewCriteria(screens[unit.id],unit.expectedCriterionIds))delete screens[unit.id]
    graph=buildModeGraph(mode,units,screens)
    state.inventory=inventory
    state.graph=graph
  }
  await renewClaim()
  const publications = mode === 'mesh' && Object.values(receipts).some(record => record.evidence?.stagedDay) ? publish(root,receipts,publishedFingerprints,fencePath) : []
  for(const publication of publications.filter(item=>item.state==='published'))publishedFingerprints.push(...(publication.fingerprints??[]))
  const db = connect()
  let audit
  try {
    audit = await auditModeGraph(graph, createModeVerifier(db, mode, capture, root))
    if(mode==='mesh') {
      const status=new Map(audit.nodes.map(node=>[node.id,node.state]))
      let retried=false
      for(const owner of capture.owners) {
        const entries=graph.filter(entry=>entry.unit.familyId===owner.familyId&&entry.unit.childId===owner.childId)
        if(entries.some(entry=>entry.unit.kind==='homework-index'&&entry.nodes.some(node=>status.get(node.id)!=='verified'))
          && entries.filter(entry=>entry.unit.kind!=='homework-index').every(entry=>entry.nodes.every(node=>status.get(node.id)==='verified')) && owner.workspace) {
          await renewClaim();publications.push(publishDashboard(root,owner.workspace,fencePath));retried=true
        }
      }
      if(retried)audit=await auditModeGraph(graph,createModeVerifier(db,mode,capture,root))
    }
    if (dispatch && mode === 'review') await acknowledgeVerifiedReviewJobs(db,dispatch,graph,audit,renewClaim,fencePath)
  }
  finally { await db.terminate() }
  writeJson(dir,`${runId}.json`,{...state,audit,operationResults,publications})
  const finalInbox = mode === 'review' ? captureReview() : null
  const currentStates=new Map(audit.nodes.map(node=>[node.id,node.state]))
  const verifiedNow=new Set(graph.filter(entry=>entry.nodes.every(node=>currentStates.get(node.id)==='verified')).map(entry=>entry.id))
  const remaining = finalInbox ? buildModeGraph('review',buildReviewUnits(finalInbox)).filter(entry=>!priorVerified.has(entry.id)&&!verifiedNow.has(entry.id)).map(entry=>entry.unit) : []
  const currentUnitIds=new Set(graph.map(entry=>entry.id))
  const newWorkIds=finalInbox?buildModeGraph('review',buildReviewUnits(finalInbox)).filter(entry=>!priorVerified.has(entry.id)&&!currentUnitIds.has(entry.id)).map(entry=>entry.id):[]
  const outcome = capture.inventoryFailures?.length || remaining.length || Object.values(operationResults).some(item=>item.state!=='verified') || publications.some(item=>item.state==='blocked') ? 'partial'
    : mode==='mesh'&&meshSourceDeferred(graph,audit)?'awaiting-source':audit.outcome
  const actionable = audit.nodes.filter(node => node.state === 'blocked').map(node => ({ id: node.id, step: node.step, reason: node.evidence?.reason ?? 'missing-evidence' }))
  const subjects = subjectStatus(inventory,graph,audit,screens)
  const requests = []
  const blockedByUnit = new Map(graph.map(entry=>[entry.id,audit.nodes.filter(node=>node.id.startsWith(`${entry.id}:`)&&node.state==='blocked')]))
  for (const group of inventory) {
    const outstanding=group.units.filter(unit=>!screens[unit.id]&&blockedByUnit.get(unit.id)?.some(node=>node.step==='screening'))
    if(!outstanding.length)continue
    const work={...group,stage:'screen',units:outstanding}
    writeJson(resolve(dir,runId,'subjects'),`screen-${group.id}.json`,work)
    requests.push({subject:group.title,subjectId:group.id,ownerKey:`${group.familyId}/${group.childId}`,stage:'screen',units:outstanding.length,path:resolve(dir,runId,'subjects',`screen-${group.id}.json`)})
  }
  state.reviewSheetCandidates=[]
  const actionableEntries=graph.filter(entry=>['assignment','student-work','quiz'].includes(entry.unit.kind))
  const executionGroups=Map.groupBy(actionableEntries,entry=>JSON.stringify([entry.unit.familyId,entry.unit.childId,mode==='mesh'?entry.unit.date:entry.unit.dayToken??entry.unit.id,mode==='mesh'?'day':entry.unit.taskId??entry.unit.id]))
  for(const [key,entries] of executionGroups){
    if(!entries.some(entry=>blockedByUnit.get(entry.id)?.length)||entries.some(entry=>blockedByUnit.get(entry.id)?.some(node=>node.step==='screening'||node.step==='source-coverage')))continue
    const ids=new Set(entries.map(entry=>entry.id)), groups=inventory.filter(group=>group.units.some(unit=>ids.has(unit.id)))
    const id=entries[0].id, owner=entries[0].unit
    const work={stage:'execute',subjects:groups.map(group=>group.title),units:entries.map(entry=>({unitId:entry.id,source:entry.unit.source,kind:entry.unit.kind,screen:screens[entry.id]??null,route:entry.unit.route,similarityPackets:mode==='review'?blockedByUnit.get(entry.id).flatMap(node=>node.evidence?.repairReasons??[node.evidence?.reason??'']).map(reason=>prepareSimilarityCandidate(root,entry.unit,reason,productDirectory,fencePath)).filter(Boolean):[],reviewSheetPackets:mode==='review'?blockedByUnit.get(entry.id).flatMap(node=>node.evidence?.repairReasons??[node.evidence?.reason??'']).map(reason=>prepareReviewSheetCandidate(root,entry.unit,reason,productDirectory,fencePath)).filter(Boolean):[],next:blockedByUnit.get(entry.id).map(({step,evidence})=>({step,reason:evidence?.reason}))})),candidates:candidates.filter(candidate=>candidate.familyId===owner.familyId&&candidate.childId===owner.childId&&candidate.targetDate===owner.date),receipts:Object.values(receipts).filter(record=>record.unitIds?.some(id=>ids.has(id))),diagnostics:Object.values(operationDiagnostics).filter(record=>record.unitIds?.some(id=>ids.has(id)))}
    state.reviewSheetCandidates.push(...work.units.flatMap(unit=>unit.reviewSheetPackets).filter(candidate=>candidate.bindingHash))
    writeJson(resolve(dir,runId,'subjects'),`execute-${id}.json`,work)
    requests.push({subject:groups.map(group=>group.title).join(', '),subjectId:id,ownerKey:`${owner.familyId}/${owner.childId}`,stage:'execute',units:entries.length,path:resolve(dir,runId,'subjects',`execute-${id}.json`)})
  }
  writeJson(dir, `${runId}.json`, {...state,audit,operationResults,publications,finalInbox,outcome,subjects,requests,schedulePublications,archives})
  if(mode==='review'&&reviewSince&&outcome==='complete')writeJson(dir,'review-baseline.json',{newWorkSince:new Date(Date.parse(reviewSince)).toISOString(),verifiedRun:runId})
  if (dispatch){await renewClaim();writeModeDispatchReceipt(root,dispatch,mode,{runId,outcome})}
  return { runId, mode, outcome, graphOutcome:audit.outcome, units: graph.length, reviewScope:capture.scope??null, blocked: audit.nodes.filter(n => n.state === 'blocked').length,
    pending: audit.nodes.filter(n => n.state === 'pending').length, remainingNewWork: newWorkIds.length, remainingNewWorkIds:newWorkIds, subjects, requests, candidates, schedulePublications, archives, operationResults, publications, actionable, manifest: `.local/sync-modes/${runId}.json` }
}

export async function startSyncMode(mode,runId=null,options={}) {
  if(!['mesh','review'].includes(mode))throw Error('invalid-sync-mode')
  const root=options.root??resolve('.'),directory=resolve(root,'.local/sync-modes/locks')
  mkdirSync(directory,{recursive:true,mode:0o700})
  const lock=resolve(directory,`${mode}.lock`),identity={pid:process.pid,token:randomUUID()}
  try{writeFileSync(lock,JSON.stringify(identity),{mode:0o600,flag:'wx'})}
  catch(error){
    if(error.code!=='EEXIST')throw error
    let previous
    try{previous=JSON.parse(readFileSync(lock,'utf8'))}catch{throw Error('sync-lock-invalid')}
    if(!Number.isInteger(previous.pid)||previous.pid<1)throw Error('sync-lock-invalid')
    try{process.kill(previous.pid,0);throw Error('sync-mode-already-running')}
    catch(cause){if(cause.code!=='ESRCH')throw cause}
    // Reclaim only a dead local process and only the exact token observed.
    if(JSON.parse(readFileSync(lock,'utf8')).token!==previous.token)throw Error('sync-lock-changed')
    unlinkSync(lock)
    writeFileSync(lock,JSON.stringify(identity),{mode:0o600,flag:'wx'})
  }
  try{return await startSyncModeInternal(mode,runId,options)}
  finally{if(existsSync(lock)&&JSON.parse(readFileSync(lock,'utf8')).token===identity.token)unlinkSync(lock)}
}
