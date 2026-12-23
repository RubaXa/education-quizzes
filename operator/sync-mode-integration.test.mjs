/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { prepareReviewOriginals } from './sync-mode-originals.mjs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { startSyncMode } from '../scripts/sync-mode.mjs'
import { meshWindow } from './sync-modes.mjs'
import { saveScheduleSnapshot } from '../diary/schedule-snapshots.mjs'
import { daySourceRevision } from '../sync/day-source-revision.mjs'
import { studentReviewProjection } from '../storage/review-projection.mjs'

const owner = { familyId: 'family', childId: 'child' }, today = '2026-12-22'
const fake = rows => {
  const doc = path => ({ path, get: async () => ({ data: () => rows[path] }) })
  const collection = path => ({ where:()=>collection(path),get:async()=>({docs:Object.entries(rows).filter(([key])=>key.startsWith(`${path}/`)).map(([key,value])=>({id:key.slice(path.length+1),data:()=>value}))}) })
  return {doc,collection,getAll:async(...refs)=>Promise.all(refs.map(ref=>ref.get())),runTransaction:async work=>work({get:ref=>ref.get(),update:(ref,patch)=>Object.assign(rows[ref.path],patch)}),terminate:async()=>{}}

}

it('runs the two-week mesh mode through frozen manifest and actual independent role readback', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mesh-flow-'))
  try {
    const workspace = join(root, '.local'); mkdirSync(workspace)
    writeFileSync(join(workspace, 'day-dashboard-links.json'), JSON.stringify({ student: 's', parent: 'p' }))
    const days = meshWindow(today).map(date => ({ date, schedule: [], assignments: [], complete: true, fetchedAt: new Date().toISOString() }))
    for(const day of days)saveScheduleSnapshot(join(workspace,'diary'),day)
    const projected = days.map(day => ({ date: day.date, schedule: [], homework:[], homeworkDayToken:null, complete: true, sourceRevision: daySourceRevision(day) }))
    const rows = { 'dayDashboards/s': { ...owner, kind: 'student', schemaVersion:1, timezone:'Europe/Moscow', days: projected }, 'dayDashboards/p': { ...owner, kind: 'parent', schemaVersion:1, timezone:'Europe/Moscow', days: structuredClone(projected) } }
    const readSource = vi.fn(() => ({ today, owners: [{ ...owner, workspace, days }], inventoryFailures: [] }))
    const result = await startSyncMode('mesh', null, { readSource, connect: () => fake(rows), root })
    expect(result).toMatchObject({ outcome: 'complete', units: 28, blocked: 0 })
    expect(readSource.mock.calls).toEqual([['scripts/sync-project.mjs', 'window']])
    rows['dayDashboards/p'].days[4].schedule = [{ subject: 'Лишнее' }]
    const resumed = await startSyncMode('mesh', result.runId, { readSource, connect: () => fake(rows), root, publishSchedule:async()=>({state:'blocked'}),publishDashboard:()=>({state:'blocked'}) })
    expect(resumed).toMatchObject({ outcome: 'partial', blocked: 1 })
    expect(resumed.actionable[0].reason).toBe('parent-schedule-content-mismatch')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

it('runs review metadata through contextual proof and final inbox, detecting lost receipt on resume', async () => {
  const root = mkdtempSync(join(tmpdir(), 'review-flow-'))
  try {
    const bytes=Buffer.from('fixture original'),sha=createHash('sha256').update(bytes).digest('hex')
    const prepareOriginals=(root,capture)=>prepareReviewOriginals(root,capture,{load:async()=>bytes})
    const id = 'mesh-1', photo = { taskId: id, status: 'reviewed', purpose: 'source-material', planRevision: 1, storage: { state: 'stored', sha256: sha, path:'app:/fixture.jpg' } }
    const receipt = { id: 'receipt', purpose: 'context-evidence', type: 'source-material', title: 'Материал', location: 'страница', summary: 'Страница получена.', uploadId: 'photo' }
    const review = { taskId: id, date: today, planRevision: 1, contextEvidence: [receipt] }
    const rows = {
      'dayOwners/student': { ...owner, date: today },
      'dayPages/student': { ...owner, kind: 'student', date: today, targetDate: today, planRevision: 1, subjects: [{ id: 'math', tasks: [{ id, title: 'Читать', kind: 'read', meshText: 'Читать' }] }] },
      'dayUploads/student/files/photo': photo,
      'dayReviewPrivate/student/items/mesh-1': review,
      'dayProgress/student/items/mesh-1': studentReviewProjection(review),
    }
    const initial = { complete: true, items: [{ ...owner, kind: 'student-work', lane: 'review', dayDate: today, dayToken: 'student', id: 'photo', taskId: id, planRevision: 1, storageSha256: sha }] }
    const readSource = vi.fn().mockReturnValueOnce(initial).mockReturnValue({ complete: true, items: [] })
    const result = await startSyncMode('review', null, { readSource, connect: () => fake(rows), root, prepareOriginals })
    expect(result, JSON.stringify(result.actionable)).toMatchObject({ outcome: 'complete', units: 1, blocked: 0 })
    expect(readSource.mock.calls).toEqual([['scripts/sync-inbox.mjs', '--review-only'], ['scripts/sync-inbox.mjs', '--review-only']])
    rows['dayProgress/student/items/mesh-1'] = { ...rows['dayProgress/student/items/mesh-1'], contextEvidence: [] }
    const resumed = await startSyncMode('review', result.runId, { readSource, connect: () => fake(rows), root, prepareOriginals })
    expect(resumed).toMatchObject({ outcome: 'partial', blocked: 1 })
  } finally { rmSync(root, { recursive: true, force: true }) }
})

it('binds every repeated event to the live revision and keeps superseded event evidence', async () => {
  const {dispatchReviewCapture}=await import('./sync-mode-dispatch.mjs')
  const {buildReviewUnits,buildModeGraph}=await import('./sync-modes.mjs')
  const item={...owner,kind:'student-work',lane:'review',id:'photo',dayToken:'day',dayDate:today,taskId:'task',planRevision:2,storageSha256:'new'}
  const task=(jobId,sha)=>({jobId,artifact:{eventType:'upload.confirmed',...owner,sourceRef:{recordId:'photo',dayToken:'day'},inputs:{source:{taskId:'task',planRevision:2,storage:{sha256:sha}},context:{date:today}}}})
  const capture=dispatchReviewCapture({tasks:[task('first','old'),task('second','new'),task('third','new')],fingerprint:'dispatch'},{complete:true,items:[item]})
  expect(capture.items).toHaveLength(1)
  expect(capture.items[0]).toMatchObject({storageSha256:'new',jobIds:['first','second','third'],supersededJobIds:['first']})
  expect(buildModeGraph('review',buildReviewUnits(capture))).toHaveLength(1)
})

it('fences the original dispatch token even when another executor replaces its claim', async () => {
  const {assertDispatchFence}=await import('../sync/dispatch-fence.mjs')
  const root=mkdtempSync(join(tmpdir(),'fence-')),runId='11111111-1111-4111-8111-111111111111',requestId='22222222-2222-4222-8222-222222222222'
  const path=join(root,'.local','sync-modes',runId,'fence.json'),tokenHash='a'.repeat(64),generation=3
  try {
    mkdirSync(join(root,'.local','sync-modes',runId),{recursive:true})
    writeFileSync(path,JSON.stringify({root,runId,requestId,generation,tokenHash}))
    const state={requestId,claimTokenHash:tokenHash,status:'running',sendingGeneration:generation,workflowLeaseUntil:'2099-01-01T00:00:00Z'}
    const db=fake({'educationSyncDispatch/current':state})
    await expect(assertDispatchFence(db,null,path)).resolves.toBeUndefined()
    state.claimTokenHash='b'.repeat(64)
    await expect(assertDispatchFence(db,null,path)).rejects.toThrow('sync-fence-stale')
    state.claimTokenHash=tokenHash;state.sendingGeneration++
    await expect(assertDispatchFence(db,null,path)).rejects.toThrow('sync-fence-stale')
  } finally {rmSync(root,{recursive:true,force:true})}
})

it('automatically starts another frozen review run for independent arrivals even with an old blocker',async()=>{
  const {driveSyncMode}=await import('./sync-mode-agent.mjs')
  const root=mkdtempSync(join(tmpdir(),'review-arrivals-'))
  try {
    const start=vi.fn().mockResolvedValueOnce({runId:'first',mode:'review',outcome:'partial',graphOutcome:'partial',remainingNewWork:1,remainingNewWorkIds:['new-source'],requests:[]})
      .mockResolvedValueOnce({runId:'second',mode:'review',outcome:'partial',graphOutcome:'partial',remainingNewWork:0,requests:[],actionable:[{id:'old-blocker'}]})
    const result=await driveSyncMode('review',null,{root,start})
    expect(start).toHaveBeenCalledTimes(2)
    expect(start.mock.calls[1][1]).toBeNull()
    expect(result).toMatchObject({runId:'second',outcome:'partial',actionable:[{id:'old-blocker'}]})
  } finally {rmSync(root,{recursive:true,force:true})}
})


it('reads material page mappings from the same active workspace that the executor writes', () => {
  const root = mkdtempSync(join(tmpdir(), 'material-workspace-'))
  try {
    const legacy = join(root, '.local'), scoped = join(root, 'child')
    mkdirSync(legacy); mkdirSync(scoped)
    writeFileSync(join(legacy, 'material-pages.json'), JSON.stringify({ taskPages: { active: ['book#3'] } }))
    writeFileSync(join(scoped, 'material-pages.json'), JSON.stringify({ taskPages: { child: ['book#4'] } }))
    const script = `import {materialPlan} from ${JSON.stringify(new URL('../storage/material-pages.mjs', import.meta.url).href)}; console.log(JSON.stringify(materialPlan.taskPages))`
    const read = workspace => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script],
      { cwd: root, env: { ...process.env, EDUCATION_CHILD_WORKSPACE: workspace }, encoding: 'utf8' }))
    expect(read('')).toEqual({ active: ['book#3'] })
    expect(read(scoped)).toEqual({ child: ['book#4'] })
  } finally { rmSync(root, { recursive: true, force: true }) }
})


it('keeps a frozen run and its work when a source refresh proves identical coverage',async()=>{
 const root=mkdtempSync(join(tmpdir(),'mesh-refresh-identical-'))
 try {
  const workspace=join(root,'.local');mkdirSync(workspace)
  writeFileSync(join(workspace,'day-dashboard-links.json'),JSON.stringify({student:'s',parent:'p'}))
  const days=meshWindow(today).map(date=>({date,schedule:[],assignments:[],complete:true,fetchedAt:new Date(Date.now()-7200000).toISOString()}))
  for(const day of days)saveScheduleSnapshot(join(workspace,'diary'),day)
  const projected=days.map(day=>({date:day.date,schedule:[],homework:[],homeworkDayToken:null,complete:true,sourceRevision:daySourceRevision(day)}))
  const rows={'dayDashboards/s':{...owner,kind:'student',days:projected},'dayDashboards/p':{...owner,kind:'parent',days:structuredClone(projected)}}
  const old={today,owners:[{...owner,workspace,days}],inventoryFailures:[]}
  const fresh={...old,runId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',owners:[{...owner,workspace,days:days.map(day=>({...day,fetchedAt:new Date().toISOString()}))}]}
  const readSource=vi.fn().mockReturnValueOnce(old).mockReturnValueOnce(fresh)
  const initial=await startSyncMode('mesh',null,{root,readSource,connect:()=>fake(rows)})
  const resumed=await startSyncMode('mesh',initial.runId,{root,readSource,connect:()=>fake(rows)})
  expect(resumed.runId).toBe(initial.runId)
  expect(resumed.outcome).toBe('complete')
  expect(readSource).toHaveBeenCalledTimes(2)
 }finally{rmSync(root,{recursive:true,force:true})}
})

it('claims a queued review and drains successive frozen generations before declaring completion',async()=>{
 const {drainQueuedReview}=await import('./sync-mode-dispatch.mjs')
 const {taskArtifactFingerprint}=await import('../sync/event-task-artifact.mjs')
 const root=mkdtempSync(join(tmpdir(),'review-queue-')),requestId='22222222-2222-4222-8222-222222222222'
 try{
  const manifests=[1,2].map(generation=>{
   const folder=join(root,'.local','education-sync-dispatch','tasks',requestId,`batch-${generation}`)
   mkdirSync(folder,{recursive:true})
   const tasks=generation===1?[]:[{jobId:'work',artifact:{eventType:'upload.confirmed'}}]
   const page={requestId,tasks}
   if(tasks.length)writeFileSync(join(folder,'page-1.json'),JSON.stringify(page))
   const manifestPath=join(folder,'manifest.json')
   writeFileSync(manifestPath,JSON.stringify({modeVersion:1,requestId,generation,requiredModes:tasks.length?['review']:[],state:tasks.length?'ready':'no-work',taskCount:tasks.length,pages:tasks.length?[{name:'page-1.json',count:1,fingerprint:taskArtifactFingerprint(page)}]:[]}))
   return {generation,manifestPath}
  })
  const command=vi.fn().mockReturnValueOnce({status:'queued',requestId,sendingKinds:['action']}).mockReturnValueOnce({status:'claimed',claimPath:'/private/claim'})
   .mockReturnValueOnce(manifests[0]).mockReturnValueOnce({status:'continued'})
   .mockReturnValueOnce(manifests[1]).mockReturnValueOnce({status:'completed'})
  const drive=vi.fn().mockResolvedValue({mode:'review',outcome:'complete',units:1})
  const result=await drainQueuedReview(root,drive,{command})
  expect(result).toMatchObject({outcome:'complete',dispatchStatus:'completed',units:1})
  expect(drive).toHaveBeenCalledExactlyOnceWith('review',null,{root,dispatchPath:manifests[1].manifestPath})
  expect(command.mock.calls.map(call=>call[0])).toEqual(['status','claim','tasks','next','tasks','next'])
 }finally{rmSync(root,{recursive:true,force:true})}
})

it('does not compete with a running dispatch or claim a waiting mixed Mesh batch',async()=>{
 const {drainQueuedReview}=await import('./sync-mode-dispatch.mjs')
 const drive=vi.fn(),command=vi.fn().mockReturnValueOnce({status:'running',requestId:'other'}).mockReturnValueOnce({status:'queued',requestId:'mixed',sendingKinds:['mesh','work']})
 expect(await drainQueuedReview('/fixture',drive,{command})).toMatchObject({outcome:'partial',reason:'dispatch-already-running'})
 expect(await drainQueuedReview('/fixture',drive,{command})).toMatchObject({outcome:'partial',reason:'dispatch-mixed-modes-awaiting-worker'})
 expect(command.mock.calls).toEqual([['status'],['status']])
 expect(drive).not.toHaveBeenCalled()
})

it('keeps opaque files and recognizes an actual PDF or text from captured bytes without treating them as photographs',async()=>{
 const {recognizeCapturedArtifact}=await import('./sync-mode-originals.mjs')
 const create=(name,bytes)=>({storageSha256:createHash('sha256').update(bytes).digest('hex'),routeInput:{source:{contentType:'application/octet-stream',originalName:name}}})
 const pdf=Buffer.from('%PDF-1.7\nsource')
 const text=Buffer.from('Учебный текст')
 const raw=Buffer.from([0,255,17,0])
 expect(recognizeCapturedArtifact(create('lesson.custom',pdf),pdf)).toMatchObject({state:'recognized',kind:'pdf'})
 expect(recognizeCapturedArtifact(create('notes.custom',text),text)).toMatchObject({state:'recognized',kind:'text'})
 expect(recognizeCapturedArtifact(create('unknown.custom',raw),raw)).toMatchObject({state:'unrecognized',kind:'file',originalName:'unknown.custom'})
})
