/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Firestore } from '@google-cloud/firestore'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, getDoc, doc } from 'firebase/firestore'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { meshWindow, answerFingerprint } from './sync-modes.mjs'
import { nativeModeExecutor, prepareReviewCandidates, validateOperationBatch } from './sync-mode-execution.mjs'
import { saveScheduleSnapshot } from '../diary/schedule-snapshots.mjs'
import { startSyncMode } from '../scripts/sync-mode.mjs'
import { driveSyncMode } from './sync-mode-agent.mjs'
import { assertModeDispatchReceipts } from './sync-mode-dispatch.mjs'
import { exportEventTaskManifest } from '../sync/event-task-export.mjs'
import { createFirestoreEducationSyncStore } from '../packages/telegram-notifications/application/education-sync-dispatcher.mjs'
import { prepareReviewOriginals } from './sync-mode-originals.mjs'

const enabled=!!process.env.FIRESTORE_EMULATOR_HOST&&!!process.env.FIREBASE_AUTH_EMULATOR_HOST&&/^demo-/.test(process.env.GCLOUD_PROJECT??'')
describe.skipIf(!enabled)('scoped modes: native publication and actual authenticated Firestore roles',()=>{
  const projectId=process.env.GCLOUD_PROJECT,root=resolve('.'),suffix=randomUUID(),owner={familyId:`family-${suffix}`,childId:'child'}
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
  const studentToken=`student-${suffix}`,parentToken=`parent-${suffix}`,studentBoard=`student-board-${suffix}`,parentBoard=`parent-board-${suffix}`
  const taskId='mesh-1',uploadId=`photo-${suffix}`,bytes=Buffer.from('synthetic original'),sha=createHash('sha256').update(bytes).digest('hex')
  const connect=()=>new Firestore({projectId})
  let admin,workspace,student,parent,studentApp,parentApp
  const runIds=[]
  async function roleClient(role,personId){
    const app=initializeApp({apiKey:'fake',projectId},`${role}-${suffix}`)
    const auth=getAuth(app);connectAuthEmulator(auth,`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`,{disableWarnings:true})
    const db=getFirestore(app),[host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');connectFirestoreEmulator(db,host,Number(port))
    const uid=(await signInAnonymously(auth)).user.uid,link=createHash('sha256').update(`${suffix}-${role}`).digest('base64url')
    await admin.doc(`deviceSessions/${uid}`).set({linkToken:link})
    await admin.doc(`accessLinks/${link}`).set({active:true,personId})
    return {app,db}
  }
  beforeAll(async()=>{
    admin=connect();mkdirSync(resolve(root,'.local'),{recursive:true});workspace=mkdtempSync(resolve(root,'.local','sync-emulator-'))
    const sourceAccountId='source-account',sourcePersonId='source-person'
    writeFileSync(resolve(workspace,'context.json'),JSON.stringify({...owner,sourceAccountId,sourcePersonId}))
    writeFileSync(resolve(workspace,'day-dashboard-links.json'),JSON.stringify({student:studentBoard,parent:parentBoard}))
    writeFileSync(resolve(workspace,'day-links.json'),JSON.stringify({}))
    const page={...owner,kind:'student',date:today,targetDate:today,planRevision:1,taskIds:[taskId],subjects:[{id:'math',name:'Математика',tasks:[{id:taskId,title:'Читать',kind:'read',meshText:'Читать'}]}]}
    const rows={
      [`families/${owner.familyId}`]:{active:true},[`families/${owner.familyId}/children/${owner.childId}`]:{active:true,meshPersonId:sourcePersonId},
      [`sourceAccounts/${sourceAccountId}`]:{familyId:owner.familyId},[`sourceIdentities/${createHash('sha256').update(`mesh-child:${sourcePersonId}`).digest('hex')}`]:owner,
      [`families/${owner.familyId}/members/student`]:{active:true,role:'student',childIds:[owner.childId]},
      [`families/${owner.familyId}/members/parent`]:{active:true,role:'parent',childIds:[owner.childId]},
      [`dayDashboards/${studentBoard}`]:{...owner,schemaVersion:1,kind:'student',timezone:'Europe/Moscow',today,days:[],weekendWork:[]},
      [`dayDashboards/${parentBoard}`]:{...owner,schemaVersion:1,kind:'parent',timezone:'Europe/Moscow',today,days:[],weekendWork:[]},
      [`dayOwners/${studentToken}`]:{...owner,date:today},[`dayPages/${studentToken}`]:page,[`dayPages/${parentToken}`]:{...page,kind:'parent',studentToken},
      [`dayUploads/${studentToken}/files/${uploadId}`]:{taskId,status:'pending',purpose:'source-material',planRevision:1,storage:{state:'stored',sha256:sha,path:'app:/synthetic.jpg'}},
    }
    await Promise.all(Object.entries(rows).map(([path,value])=>admin.doc(path).set(value)))
    const s=await roleClient('student','student'),p=await roleClient('parent','parent');student=s.db;parent=p.db;studentApp=s.app;parentApp=p.app
  },90000)
  afterAll(async()=>{
    await Promise.all([studentApp?deleteApp(studentApp):null,parentApp?deleteApp(parentApp):null,admin?.terminate()])
    if(workspace)rmSync(workspace,{recursive:true,force:true})
    for(const id of runIds){rmSync(resolve(root,'.local/sync-modes',id),{recursive:true,force:true});rmSync(resolve(root,'.local/sync-modes',`${id}.json`),{force:true})}
  },30000)
  it('publishes the complete fourteen-day scope through the real dashboard publisher and scoped role rules',async()=>{
    const days=meshWindow(today).map(date=>({date,complete:true,schedule:[],assignments:[],fetchedAt:new Date().toISOString()}))
    for(const day of days)saveScheduleSnapshot(resolve(workspace,'diary'),day)
    const readSource=vi.fn(()=>({today,owners:[{...owner,workspace,days}],inventoryFailures:[]}))
    const result=await startSyncMode('mesh',null,{root,readSource,connect})
    runIds.push(result.runId)
    expect(result,JSON.stringify(result.actionable)).toMatchObject({outcome:'complete',units:28})
    expect((await getDoc(doc(student,'dayDashboards',studentBoard))).data()?.days).toHaveLength(14)
    expect((await getDoc(doc(parent,'dayDashboards',parentBoard))).data()?.days).toHaveLength(14)
    await expect(getDoc(doc(student,'dayDashboards',parentBoard))).rejects.toThrow()
    await expect(getDoc(doc(parent,'dayDashboards',studentBoard))).rejects.toThrow()
    expect(readSource.mock.calls).toEqual([['scripts/sync-project.mjs','window']])
  },60000)
  it('requires a live generation claim and machine receipt for the migrated dispatcher',async()=>{
    const requestId=randomUUID(),token='synthetic-claim',tokenHash=createHash('sha256').update(token).digest('hex'),generation=2
    const claims=resolve(root,'.local/education-sync-dispatch/claims')
    mkdirSync(claims,{recursive:true,mode:0o700});writeFileSync(resolve(claims,`${requestId}.json`),JSON.stringify({requestId,token}),{mode:0o600})
    await admin.doc('educationSyncDispatch/current').set({requestId,claimTokenHash:tokenHash,status:'running',sendingGeneration:generation,sendingKinds:['mesh'],workflowLeaseUntil:'2099-01-01T00:00:00.000Z'})
    try {
      const exported=await exportEventTaskManifest(admin,createFirestoreEducationSyncStore(admin),{root,requestId,tokenHash})
      expect(()=>assertModeDispatchReceipts(root,exported.manifestPath,requestId,generation)).toThrow('dispatch-mode-incomplete:mesh')
      const days=meshWindow(today).map(date=>({date,complete:true,schedule:[],assignments:[],fetchedAt:new Date().toISOString()}))
      for(const day of days)saveScheduleSnapshot(resolve(workspace,'diary'),day)
      const result=await driveSyncMode('mesh',null,{root,connect,dispatchPath:exported.manifestPath,readSource:()=>({today,owners:[{...owner,workspace,days}],inventoryFailures:[]})})
      runIds.push(result.runId)
      expect(result).toMatchObject({outcome:'complete'})
      expect(()=>assertModeDispatchReceipts(root,exported.manifestPath,requestId,generation)).not.toThrow()
      await admin.doc('educationSyncDispatch/current').update({claimTokenHash:'b'.repeat(64)})
      await expect(startSyncMode('mesh',result.runId,{root,connect,dispatchPath:exported.manifestPath})).rejects.toThrow('dispatch-generation-changed')
    }finally{
      await admin.doc('educationSyncDispatch/current').delete()
      rmSync(resolve(claims,`${requestId}.json`),{force:true})
      for(const directory of ['tasks','work'])rmSync(resolve(root,'.local/education-sync-dispatch',directory,requestId),{recursive:true,force:true})
    }
  },90000)
  it('automatically publishes two separate subject notices through native day plans',async()=>{
    const dates=meshWindow(today),date=dates[3],subjects=[['math','Математика'],['russian','Русский язык']]
    const assignments=subjects.map(([id,name],index)=>({sourceItemId:`lesson-${id}`,subjectName:name,subjectId:index+1,detailStatus:'loaded',teacherFiles:[],homeworkEntries:[{id:`${index+10}`,description:'Всем хороших каникул!'}]}))
    const schedule=subjects.map(([id,name],index)=>({id:`lesson-${id}`,subject_name:name,subject_id:index+1,start_at:`${date}T0${8+index}:00:00+03:00`,finish_at:`${date}T0${8+index}:45:00+03:00`,homework:{total_count:1,descriptions:['Всем хороших каникул!']}}))
    const days=dates.map(value=>({date:value,complete:true,schedule:value===date?schedule:[],assignments:value===date?assignments:[],fetchedAt:new Date().toISOString()}))
    for(const day of days)saveScheduleSnapshot(resolve(workspace,'diary'),day)
    const readSource=()=>({today,owners:[{...owner,workspace,days}],inventoryFailures:[]})
    const agent=async(_root,result,request)=>{
      const payload=JSON.parse(readFileSync(request.path,'utf8'))
      const work=request.paths?request.paths.map(path=>JSON.parse(readFileSync(path,'utf8'))):[payload]
      if(request.stage==='screen')return {schemaVersion:1,runId:result.runId,screens:work.map(group=>({schemaVersion:1,subjectId:group.id,entries:group.units.map(unit=>({unitId:unit.id,actions:[{id:'notice',ruleId:'common.information',requirement:'Информация учителя'}],segments:[{text:unit.text,actionIds:['notice']}],files:[]}))})),operations:[]}
      return {schemaVersion:1,runId:result.runId,screens:[],operations:work.map((group,index)=>{const candidate=group.candidates[0],draft=JSON.parse(readFileSync(candidate.path,'utf8'));return {id:`day-plan-${index}`,kind:'day-plan',units:group.units.map(unit=>unit.unitId),input:{candidateId:candidate.id,plan:draft.plan}}})}
    }
    const result=await driveSyncMode('mesh',null,{root,readSource,connect,agent})
    runIds.push(result.runId)
    expect(result,JSON.stringify({actionable:result.actionable,failures:result.agentFailures,operations:result.operationResults,publications:result.publications,candidates:result.candidates})).toMatchObject({outcome:'complete',units:30})
    expect(result.subjects).toHaveLength(2)
    expect(result.subjects.every(subject=>subject.state==='complete')).toBe(true)
  },120000)
  it('drives screening and native context publication automatically, with actual role security',async()=>{
    const initial={complete:true,items:[{...owner,kind:'student-work',lane:'review',dayDate:today,dayToken:studentToken,id:uploadId,taskId,planRevision:1,storageSha256:sha}]}
    let settled=false
    const readSource=vi.fn(()=>settled?{complete:true,items:[]}:initial)
    const agent=vi.fn(async(_root,result,request)=>{
      const work=JSON.parse(readFileSync(request.path,'utf8'))
      if(request.stage==='screen')return {schemaVersion:1,runId:result.runId,screens:[{schemaVersion:1,subjectId:work.id,entries:[{unitId:work.units[0].id,purpose:'context',reason:'Самостоятельно присланная страница учебника.'}]}],operations:[]}
      if(request.stage!=='execute')throw Error('unexpected stage')
      settled=true
      return {schemaVersion:1,runId:result.runId,screens:[],operations:[{id:'publish-context',kind:'review-publish',units:[work.units[0].unitId],input:{review:{date:today,taskId,planRevision:1,uploadIds:[uploadId],purpose:'context-evidence',evidence:{type:'source-material',title:'Страница учебника',uploadId,location:'страница',summary:'Сохранён источник для последующей работы.'}}}}]}
    })
    const result=await driveSyncMode('review',null,{root,readSource,connect,agent,prepareOriginals:(root,capture)=>prepareReviewOriginals(root,capture,{load:async()=>bytes})})
    runIds.push(result.runId)
    expect(result,JSON.stringify(result.actionable)).toMatchObject({outcome:'complete',units:1,agentRequests:2})
    expect((await getDoc(doc(student,'dayProgress',studentToken,'items',taskId))).data()?.contextEvidence).toHaveLength(1)
    expect((await getDoc(doc(parent,'dayReviewPrivate',studentToken,'items',taskId))).data()?.contextEvidence).toHaveLength(1)
    await expect(getDoc(doc(student,'dayReviewPrivate',studentToken,'items',taskId))).rejects.toThrow()
    expect((await admin.doc(`dayUploads/${studentToken}/files/${uploadId}`).get()).data()?.status).toBe('reviewed')
    expect(agent).toHaveBeenCalledTimes(2)
  },60000)
  it('exports and registers a complete native rubric for a submitted long answer without an old rubric',async()=>{
    const token=`quiz-${suffix}`,assignment={...owner,testId:'fixture-test',status:'submitted',subject:'Английский язык',title:'Письмо',questions:[{id:'q1',kind:'long',prompt:'Напиши о любимом блюде',points:2}],answers:{q1:'I like soup.'}}
    await admin.doc(`assignments/${token}`).set(assignment)
    await admin.doc(`answerKeys/${token}`).set({entries:{q1:{}}})
    const unit={...owner,id:token,kind:'quiz',lane:'review',testId:assignment.testId,inputCaptured:true,answerFingerprint:answerFingerprint(assignment)}
    const dir=resolve(workspace,'quiz-products');mkdirSync(dir,{recursive:true})
    prepareReviewCandidates(root,{items:[unit]},dir)
    expect(unit.quizPacket).toHaveProperty('attemptFingerprint')
    const entry={id:'quiz-unit',unit:{...unit,source:unit}},manifest={runId:'rubric-smoke',mode:'review',capture:{items:[unit]},graph:[entry],screens:{'quiz-unit':{purpose:'quiz'}}}
    const operation={id:'rubric',kind:'quiz-rubric',units:['quiz-unit'],input:{token,packet:{attemptFingerprint:unit.quizPacket.attemptFingerprint,entries:{q1:[{id:'content',description:'Название блюда',skillId:'english-food',skillLabel:'Содержание',maxPoints:2}]}}}}
    const [checked]=validateOperationBatch({schemaVersion:1,runId:manifest.runId,operations:[operation]},manifest)
    const receipt=await nativeModeExecutor(root,manifest,dir)(checked)
    expect(JSON.parse(readFileSync(receipt.reference,'utf8')).output).toContain('"verified":true')
    expect((await admin.doc(`quizReviewPrivate/${token}`).get()).data()?.rubrics.q1[0]).toMatchObject({id:'content',maxPoints:2})
    expect((await admin.doc(`answerKeys/${token}`).get()).data()?.entries.q1).not.toHaveProperty('criteria')
  },60000)

  it('drives a long-answer attempt from frozen inventory through rubric, review, comparison and final audit',async()=>{
    const token=`quiz-full-${suffix}`,text='I like soup because my family makes it with vegetables and we eat it together.'
    const assignment={...owner,testId:'fixture-full-test',status:'submitted',subject:'Английский язык',title:'Письмо',submittedAt:1,questions:[{id:'q1',kind:'long',prompt:'Напиши о любимом блюде',points:2}],answers:{q1:text}}
    await admin.doc(`assignments/${token}`).set(assignment);await admin.doc(`answerKeys/${token}`).set({entries:{q1:{}}})
    const item={...owner,id:token,kind:'quiz',lane:'review',testId:assignment.testId,answerFingerprint:answerFingerprint(assignment),pendingQuestionIds:['q1']}
    const agent=vi.fn(async(_root,result,request)=>{
      const work=JSON.parse(readFileSync(request.path,'utf8')),unit=work.units[0]
      const packet={schemaVersion:1,runId:result.runId,screens:[],operations:[]}
      if(request.stage==='screen'){
        const checks=unit.expectedCriterionIds.map(criterionId=>({criterionId,location:'q1',observation:'Названо блюдо, дано связное объяснение.'}))
        packet.screens=[{schemaVersion:1,subjectId:work.id,entries:[{unitId:unit.id,purpose:'quiz',reason:'Отправлен собственный ответ.',passes:{first:checks,second:checks.map(check=>({...check,observation:'Повторно подтверждены содержание и полнота.'}))}}]}]
      }else{
        const receipts=work.receipts,attempt=JSON.parse(readFileSync(unit.source.quizPacket.path,'utf8'))
        let op
        if(unit.similarityPackets.length){
          const comparison=JSON.parse(readFileSync(unit.similarityPackets[0].path,'utf8'))
          comparison.input.sources=[{id:'fixture-book',kind:'textbook',title:'Синтетический учебник',ref:'fixture:page:1',text:'The boy plays football in the garden every afternoon after school.',verified:true,checkedAt:new Date().toISOString()}]
          comparison.input.search={state:'not-applicable',queries:[],reason:'Изолированный синтетический тест без реального интернета.',checkedAt:new Date().toISOString()}
          op={id:'similarity',kind:'similarity',input:{packet:comparison}}
        }else if(receipts.some(receipt=>receipt.operationId==='rubric')){
          const rubric=receipts.find(receipt=>receipt.operationId==='rubric'),published=JSON.parse(JSON.parse(readFileSync(rubric.evidence.reference,'utf8')).output)
          op={id:'review-long',kind:'quiz-review',input:{token,review:{attemptFingerprint:published.attemptFingerprint,priorReviewFingerprint:attempt.priorReviewFingerprint,entries:{q1:{points:2,explanation:'Ученик назвал любимое блюдо и объяснил свой выбор.',criteriaChecks:[{id:'content',points:2,observation:'Содержательный ответ полностью соответствует условию.'}]}}}}}
        }else op={id:'rubric',kind:'quiz-rubric',input:{token,packet:{attemptFingerprint:attempt.attemptFingerprint,entries:{q1:[{id:'content',description:'Названо блюдо и объяснён выбор',skillId:'english-food',skillLabel:'Содержание',maxPoints:2}]}}}}
        packet.operations=[{...op,units:[unit.unitId]}]
      }
      return packet
    })
    const result=await driveSyncMode('review',null,{root,connect,agent,readSource:()=>({complete:true,items:[item]})})
    runIds.push(result.runId)
    expect(result,JSON.stringify({actionable:result.actionable,failures:result.agentFailures})).toMatchObject({outcome:'complete',units:1})
    expect((await admin.doc(`reviews/${token}`).get()).data()?.entries.q1.points).toBe(2)
    expect((await admin.doc(`quizParentReviews/${token}/items/q1`).get()).data()?.sourceSimilarity.method).toBe('verbatim-5-v1')
    expect(agent).toHaveBeenCalledTimes(5)
  },120000)

})
