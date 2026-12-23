import {presentationBindingForRule} from '../packages/education-presentation/task-presentation.mjs'
/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import {describe,expect,it,vi} from 'vitest'
import {guidanceFingerprint} from '../storage/guidance-correction.mjs'
import {buildMeshUnits,buildModeGraph} from './sync-modes.mjs'
import {subjectInventory,validateSubjectScreen,subjectStatus} from './sync-mode-screening.mjs'
import {executeReadyOperations,validateOperationBatch} from './sync-mode-execution.mjs'
const owner={familyId:'family',childId:'child'}
const date='2026-12-22'
const entry={id:'1',description:'Читать текст. Прослушать аудио.'}
const capture={today:date,owners:[{...owner,days:[{date,complete:true,schedule:[{id:'english',subject_name:'Английский язык'},{id:'math',subject_name:'Математика'}],assignments:[{sourceItemId:'english',subjectName:'Английский язык',homeworkEntries:[entry],teacherFiles:[{id:'attachment'}]}]}]}]}
const graph=buildModeGraph('mesh',buildMeshUnits(capture.owners,date))
const inventory=subjectInventory('mesh',capture,graph)
const english=inventory.find(group=>group.subject==='english')
const unit=english.units[0]
const screening={schemaVersion:1,subjectId:english.id,entries:[{unitId:unit.id,actions:[{id:'reading',ruleId:'english.reading',requirement:'Читать текст.'},{id:'listening',ruleId:'english.listening',requirement:'Прослушать аудио.'}],segments:[{text:'Читать текст. ',actionIds:['reading']},{text:'Прослушать аудио.',actionIds:['listening']}],files:[{id:'attachment',actionIds:['reading','listening']}]}]}

describe('screening and checkpoint execution',()=>{
 it('includes every scheduled subject and classifies each text segment and attachment',()=>{
  expect(inventory.map(group=>group.subject).sort()).toEqual(['english','math'])
  expect(inventory.find(group=>group.subject==='math').lessons).toHaveLength(1)
  const screens=validateSubjectScreen(english,screening)
  expect(screens[unit.id].actions.map(action=>action.product)).toEqual(['source-covered-quiz','audio-linked-assessment'])
  expect(screens[unit.id].actions.map(action=>action.presentationContractId)).toEqual(['assessment','assessment'])
  const proposed=structuredClone(screening)
  proposed.entries[0].actions[0].presentationContractId='random-layout'
  proposed.entries[0].actions[0].component='random-component'
  const validated=validateSubjectScreen(english,proposed)[unit.id].actions[0]
  expect(validated.presentationContractId).toBe('assessment')
  expect(validated.component).toBeUndefined()

  const planned=buildModeGraph('mesh',buildMeshUnits(capture.owners,date),screens)
  expect(planned.find(item=>item.id===unit.id).nodes.map(node=>node.step)).toContain('product:english.listening')
  const bad=structuredClone(screening);bad.entries[0].files=[]
  expect(()=>validateSubjectScreen(english,bad)).toThrow('screen-file-coverage')
  bad.entries[0].files=screening.entries[0].files;bad.entries[0].segments.pop()
  expect(()=>validateSubjectScreen(english,bad)).toThrow('screen-text-coverage')
 })
 it('preflights operation ownership, required screens and cyclic dependencies',()=>{
  const screens=validateSubjectScreen(english,screening)
  const manifest={runId:'run',mode:'mesh',graph,screens}
  const op={id:'audio',kind:'audio-sync',units:[unit.id],input:{trackId:'starlight-6-1-1'}}
  expect(validateOperationBatch({schemaVersion:1,runId:'run',operations:[op]},manifest)).toHaveLength(1)
  expect(()=>validateOperationBatch({schemaVersion:1,runId:'run',operations:[{...op,units:['unknown']}]},manifest)).toThrow('owner-mismatch')
  expect(()=>validateOperationBatch({schemaVersion:1,runId:'run',operations:[{...op,dependsOn:['other']},{...op,id:'other',dependsOn:['audio']}]},manifest)).toThrow('operation-cycle')
 })
 it('drains ready independent operations and reuses verified work on retry',async()=>{
  const ops=[{id:'a',kind:'native',units:[],unitIds:['unit-a'],input:{a:1}},{id:'b',kind:'native',units:[],input:{b:1},dependsOn:['a']},{id:'c',kind:'native',units:[],input:{c:1} }]
  const receipts={},execute=vi.fn(async operation=>{if(operation.id==='a')throw Error('source unavailable');return {reference:operation.id}})
  const result=await executeReadyOperations(ops,receipts,execute)
  expect(result.a).toMatchObject({state:'blocked',operationId:'a',unitIds:['unit-a'],kind:'native',reason:'source unavailable'});expect(result.b.state).toBe('pending');expect(result.c.state).toBe('verified')
  const retry=vi.fn(async operation=>({reference:operation.id}))
  expect((await executeReadyOperations(ops,receipts,retry)).b.state).toBe('verified')
  expect(retry.mock.calls.map(([op])=>op.id)).toEqual(['a','b'])
 })
})

it('allows a native rubric for a missing long-question rubric only on its frozen attempt',()=>{
  const unit={...owner,kind:'quiz',id:'test-token',testId:'test-id',source:{quizPacket:{attemptFingerprint:'frozen'}}}
  const manifest={runId:'run',mode:'review',graph:[{id:'attempt',unit}],screens:{attempt:{purpose:'quiz'}}}
  const operation={id:'rubric',kind:'quiz-rubric',units:['attempt'],input:{token:unit.id,packet:{attemptFingerprint:'frozen',entries:{q:[{id:'criterion'}]}}}}
  expect(validateOperationBatch({schemaVersion:1,runId:'run',operations:[operation]},manifest)).toHaveLength(1)
  operation.input.packet.attemptFingerprint='different'
  expect(()=>validateOperationBatch({schemaVersion:1,runId:'run',operations:[operation]},manifest)).toThrow('quiz-rubric-outside-frozen-attempt')
})

it('checks independent product nodes even when a sibling product is blocked',async()=>{
 const {auditModeGraph}=await import('./sync-modes.mjs')
 const screens=validateSubjectScreen(english,screening)
 const planned=buildModeGraph('mesh',buildMeshUnits(capture.owners,date),screens).filter(entry=>entry.id===unit.id)
 const report=await auditModeGraph(planned,async(_unit,step)=>step==='product:english.reading'?{verified:false,reason:'source missing'}:{verified:true,reference:step,presentationBindings:[presentationBindingForRule({id:'english.reading',product:'source-covered-quiz'})]})
 expect(report.nodes.find(node=>node.step==='product:english.reading').state).toBe('blocked')
 expect(report.nodes.find(node=>node.step==='product:english.listening').state).toBe('verified')
 expect(report.nodes.find(node=>node.step==='assignment-readback').state).toBe('pending')
})

it('reports separately on subjects that use a generic pedagogical route',async()=>{
 const {buildReviewUnits}=await import('./sync-modes.mjs')
 const items=['Музыка','Физкультура'].map((subject,index)=>({...owner,kind:'quiz',lane:'review',id:`quiz-${index}`,testId:`test-${index}`,routeInput:{context:{subject}}}))
 const graph=buildModeGraph('review',buildReviewUnits({complete:true,items}))
 const subjects=subjectInventory('review',{items},graph)
 expect(subjects.map(item=>item.title).sort()).toEqual(['Музыка','Физкультура'])
})

it('requires every known rubric criterion in both independent passes',async()=>{
 const {coversExpectedReviewCriteria}=await import('./sync-mode-screening.mjs')
 const expected=['q1','q2:content']
 const pass=expected.map(criterionId=>({criterionId,location:'ответ',observation:'проверено'}))
 expect(coversExpectedReviewCriteria({passes:{first:pass,second:pass}},expected)).toBe(true)
 expect(coversExpectedReviewCriteria({passes:{first:pass,second:[{criterionId:'q2'},pass[0]]}},expected)).toBe(false)
})

it('allows a complete day plan with deterministic no-homework notices and still requires actionable screens',()=>{
 const notice={id:'notice',unit:{...owner,kind:'assignment',date,route:{next:'information-only'}}}
 const action={id:'action',unit:{...owner,kind:'assignment',date,route:{next:'needs-analysis'}}}
 const candidate={...owner,id:'candidate',path:'/fixture',targetDate:date}
 const manifest={mode:'mesh',runId:'run',graph:[notice,action],screens:{action:{}},candidates:[candidate]}
 const operation={id:'day',kind:'day-plan',units:['notice','action'],input:{candidateId:candidate.id,plan:{targetDate:date}}}
 const packet={schemaVersion:1,runId:'run',operations:[operation]}
 expect(validateOperationBatch(packet,manifest)).toHaveLength(1)
 expect(()=>validateOperationBatch(packet,{...manifest,screens:{}})).toThrow('operation-before-screening')
})

it('screens a machine-classified no-homework notice before publication', async()=>{
 const {createModeVerifier}=await import('./sync-mode-readback.mjs')
 const unit={...owner,id:'notice',kind:'assignment',date,route:{next:'information-only'}}
 const db={doc:vi.fn(()=>{throw Error('publication must not precede screening')})}
 const verify=createModeVerifier(db,'mesh',{owners:[owner]},'/fixture')
 expect(await verify(unit,'screening')).toMatchObject({verified:true})
 expect(db.doc).not.toHaveBeenCalled()
})


it('persists a blocked operation before executing the next independent branch',async()=>{
 const seen=[]
 const operations=[{id:'a',kind:'native',unitIds:['a'],units:[],input:{}},{id:'b',kind:'native',unitIds:['b'],units:[],input:{b:true}}]
 await executeReadyOperations(operations,{},async op=>{
   if(op.id==='a')throw Error('exact source unavailable')
   expect(seen[0]).toMatchObject({operationId:'a',state:'blocked',reason:'exact source unavailable'})
   return {reference:'b'}
 },(_receipts,status)=>seen.push(status))
 expect(seen.map(s=>s.state)).toEqual(['blocked','verified'])
})

it('treats only proven role-paired source waits as terminal for the current MESH snapshot',async()=>{
 const {meshSourceDeferred,meshDashboardReady}=await import('./sync-modes.mjs')
 const {sourceRequestGraphBinding}=await import('../day/decision-registry.mjs')
 const graph=[{unit:{kind:'assignment',id:'mesh-1'},nodes:[
  {id:'screen',step:'screening',dependsOn:[]},{id:'product',step:'product:history.reading',dependsOn:['screen']},{id:'readback',step:'assignment-readback',dependsOn:['product']}]}]
 const nodes=[{id:'screen',state:'verified',evidence:{verified:true,reference:'screen'}},
  {id:'product',state:'blocked',evidence:{verified:false,reason:'source-awaiting-learner-context',reference:'source-request:mesh-1:history.reading:notes:both-roles',sourceRequest:{assignmentId:'mesh-1',taskId:'mesh-1',ruleId:'history.reading',requestId:'notes',roles:['student','parent'],uploadTarget:{taskId:'mesh-1',unitId:null},presentation:sourceRequestGraphBinding()}}},
  {id:'readback',state:'pending',evidence:null}]
 expect(meshSourceDeferred(graph,{outcome:'partial',nodes})).toBe(true)
 const oldLayout=structuredClone(nodes);oldLayout[1].evidence.sourceRequest.presentation.version=1
 expect(meshSourceDeferred(graph,{outcome:'partial',nodes:oldLayout})).toBe(false)
 const noUpload=structuredClone(nodes);delete noUpload[1].evidence.sourceRequest.uploadTarget
 expect(meshSourceDeferred(graph,{outcome:'partial',nodes:noUpload})).toBe(false)
 const wrong=structuredClone(nodes);wrong[1].evidence.sourceRequest.roles=['student']
 expect(meshSourceDeferred(graph,{outcome:'partial',nodes:wrong})).toBe(false)
 const otherTask=structuredClone(nodes);otherTask[1].evidence.sourceRequest.taskId='mesh-2'
 expect(meshSourceDeferred(graph,{outcome:'partial',nodes:otherTask})).toBe(false)
 expect(meshSourceDeferred(graph,{outcome:'partial',nodes:nodes.slice(0,2)})).toBe(false)
 const invalidPrecondition=structuredClone(nodes);invalidPrecondition[0].state='pending';invalidPrecondition[0].evidence=null
 expect(meshSourceDeferred(graph,{outcome:'partial',nodes:invalidPrecondition})).toBe(false)
 const failure=structuredClone(nodes);failure[1].evidence.reason='missing-test'
 expect(meshSourceDeferred(graph,{outcome:'partial',nodes:failure})).toBe(false)
 const index={unit:{kind:'homework-index'},nodes:[{id:'index',step:'homework-index-readback',dependsOn:[]}]}
 const mismatch={id:'index',state:'blocked',evidence:{verified:false,reason:'student-homework-index-revision-mismatch'}}
 expect(meshDashboardReady([...graph,index],{nodes:[...nodes,mismatch]})).toBe(true)
 expect(meshDashboardReady([...graph,index],{nodes:[...wrong,mismatch]})).toBe(false)
 expect(meshDashboardReady([...graph,index],{nodes:[...failure,mismatch]})).toBe(false)

})

 it('only allows marked sheet repair for the frozen photo, owner and task',()=>{
  const unit={...owner,kind:'student-work',id:'photo',dayToken:'day',taskId:'parent',planRevision:1,storageSha256:'a'.repeat(64),routeInput:{context:{task:{problems:[{id:'p1'},{id:'p2'}]}}}}
  const expected={review:'original'},sourceIdentity={assignmentId:'parent'}
  const bindingHash=guidanceFingerprint([expected,sourceIdentity])
  const manifest={runId:'run',mode:'review',graph:[{id:'work',unit}],screens:{work:{purpose:'written'}},reviewSheetCandidates:[{...owner,dayToken:'day',taskId:'p2',bindingHash,planRevision:1,uploads:[{id:'photo',sha256:'a'.repeat(64)}]}]}
  const input={packet:{...owner,studentToken:'day',taskId:'p2',expected,sourceIdentity,sheet:{blocks:[{uploadId:'photo'}]}}}
  const operation={id:'sheet',kind:'review-sheet',units:['work'],input}
  const packet={schemaVersion:1,runId:'run',operations:[operation]}
  expect(validateOperationBatch(packet,manifest)).toHaveLength(1)
  input.packet.expected={review:'new'}
  expect(()=>validateOperationBatch(packet,manifest)).toThrow('review-sheet-outside-frozen-input')
  input.packet.expected=expected
  unit.storageSha256='b'.repeat(64)
  expect(()=>validateOperationBatch(packet,manifest)).toThrow('review-sheet-outside-frozen-input')
  unit.storageSha256='a'.repeat(64)
  input.packet.sheet.blocks[0].uploadId='other'
  expect(()=>validateOperationBatch(packet,manifest)).toThrow('review-sheet-outside-frozen-input')
  input.packet.sheet.blocks[0].uploadId='photo'
  input.packet.taskId='other'
  expect(()=>validateOperationBatch(packet,manifest)).toThrow('review-sheet-outside-frozen-input')
  input.packet.taskId='p1';input.packet.studentToken='other'
  expect(()=>validateOperationBatch(packet,manifest)).toThrow('review-sheet-outside-frozen-input')
 })

it('rejects successful product readback without the exact registered component binding',async()=>{
 const {auditModeGraph}=await import('./sync-modes.mjs')
 const screens=validateSubjectScreen(english,screening)
 const plan=buildModeGraph('mesh',buildMeshUnits(capture.owners,date),screens)
 const result=await auditModeGraph(plan,async()=>({verified:true,reference:'proof',presentationBindings:[{id:'assessment',version:1,components:['UnregisteredLayout']}]}))
 expect(result.nodes.filter(n=>n.step.startsWith('product:')).every(n=>n.state==='blocked'&&n.evidence.reason==='product-presentation-binding-missing')).toBe(true)
})
