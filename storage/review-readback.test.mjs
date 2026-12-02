import { describe, expect, it } from 'vitest'
import { assertReviewReadback } from './review-readback.mjs'
import * as readback from './review-readback.mjs'

describe('cumulative source photos become one first work review', () => {
  const fixture = () => ({
    review: {taskId:'t',status:'partial',uploadIds:['first','last']},
    previous: {taskId:'t',purpose:'source-material',uploadIds:['last'],sourceAnalysis:{requestId:'request'},
      history:[{taskId:'t',purpose:'source-material',uploadIds:['first'],sourceAnalysis:{requestId:'request'}},
        {taskId:'t',status:'verified',uploadIds:['older-dialogue']}]},
    task: {materialRequest:{id:'request',state:'resolved',uploadIds:['first','last']}},
    uploads: ['first','last'].map(id=>({id,taskId:'t',status:'reviewed',storage:{state:'stored'}})),
  })
  const run = d => readback.assertSourceWorkTransition(d.review,d.previous,d.task,d.uploads)
  it('uses both independently received source receipts, preserving an unrelated accepted part',()=>expect(()=>run(fixture())).not.toThrow())
  it('preserves promotion of the last source alone',()=>{
    const d=fixture();d.review.uploadIds=['last'];d.uploads=d.uploads.slice(1)
    expect(()=>run(d)).not.toThrow()
  })
  it.each(['unread','graded','different-request','different-task','open','missing-latest','not-stored','duplicate'])('rejects %s',reason=>{
    const d=fixture()
    if(reason==='unread')d.previous.history=[]
    if(reason==='graded')d.previous.history.push({taskId:'t',status:'partial',uploadIds:['first']})
    if(reason==='different-request')d.previous.history[0].sourceAnalysis.requestId='another'
    if(reason==='different-task')d.previous.history[0].taskId='other'
    if(reason==='open')d.task.materialRequest.state='open'
    if(reason==='missing-latest')d.review.uploadIds=['first']
    if(reason==='not-stored')d.uploads[0].storage.state='pending'
    if(reason==='duplicate')d.review.uploadIds=['first','first','last']
    expect(()=>run(d)).toThrow()
  })
})

const fixture = () => ({ entries: [{ taskId: 'mesh-1', status: 'verified' }], planRevision: 3,
  privateDocs: [{ taskId: 'mesh-1', status: 'verified', planRevision: 3 }],
  publicDocs: [{ taskId: 'mesh-1', status: 'verified', planRevision: 3 }],
  uploads: [{ status: 'reviewed' }] })

describe('review publication readback', () => {
  it('verifies a source receipt in both roles without a homework grade', () => {
    const entry={taskId:'mesh-notes',purpose:'source-material',sourceAnalysis:{requestId:'notes-1',topic:'Баллада'}}
    const doc={...entry,planRevision:3}
    const data={entries:[entry],planRevision:3,privateDocs:[doc],publicDocs:[doc],uploads:[{status:'reviewed'}]}
    expect(assertReviewReadback(data).verified).toBe(true)
    expect(()=>assertReviewReadback({...data,publicDocs:[{...doc,sourceAnalysis:{...entry.sourceAnalysis,topic:'Другая тема'}}]})).toThrow('Source material publication differs')
    expect(()=>assertReviewReadback({...data,publicDocs:[{...doc,status:'verified'}]})).toThrow('differs')
  })
  it('accepts exactly the published expert, learner, and upload states', () => {
    expect(assertReviewReadback(fixture())).toEqual({ reviewedTasks: 1, reviewedUploads: 1, verified: true })
  })
  it('rejects a stale learner projection or missing upload update', () => {
    const stale = fixture(); stale.publicDocs[0].status = 'partial'
    expect(() => assertReviewReadback(stale)).toThrow('differs')
    const upload = fixture(); upload.uploads[0].status = 'pending'
    expect(() => assertReviewReadback(upload)).toThrow('not read back')
  })
})

import {sameReviewAssignmentAfterUpdate,reviewCorrectionStatusAllowed,sourceReviewPromotion} from './review-readback.mjs'
it('requires an explicit source receipt promotion, current criteria and the first academic result',()=>{
 const previous={purpose:'source-material',sourceAnalysis:{topic:'Filled work'}}
 const correction={previousPurpose:'source-material',status:'partial'}
 expect(sourceReviewPromotion(previous,correction,{criteriaFingerprint:'a'.repeat(64)})).toBe(true)
 expect(sourceReviewPromotion(previous,{status:'partial'})).toBe(false)
 expect(()=>sourceReviewPromotion(previous,correction)).toThrow()
 expect(()=>sourceReviewPromotion({...previous,status:'verified'},correction,{criteriaFingerprint:'a'.repeat(64)})).toThrow()
})
it('keeps an exact family assignment fence across a context-only page update',()=>{
 const p={planRevision:40},c={planRevision:37,familySourceId:'family-task',assignmentText:'Exact original task'},t={familyOrigin:{sourceId:'family-task'},detail:'Exact original task'}
 expect(sameReviewAssignmentAfterUpdate(p,c,t)).toBe(true)
 expect(sameReviewAssignmentAfterUpdate(p,c,{...t,detail:'Changed task'})).toBe(false)
 expect(sameReviewAssignmentAfterUpdate(p,c,{...t,familyOrigin:{sourceId:'other'}})).toBe(false)
 expect(reviewCorrectionStatusAllowed('needs-fix','partial')).toBe(true)
 expect(reviewCorrectionStatusAllowed('verified','needs-fix')).toBe(false)
 expect(reviewCorrectionStatusAllowed('verified','partial',{criteriaFingerprint:'a'.repeat(64)})).toBe(true)
})


describe('personal explanation publication proof', () => {
  const personal = () => {
    const data = fixture()
    const feedback = { title: 'Concrete next step', confirmed: 'The subtraction is correct.',
      focus: 'The next line changes the sign.', question: 'Which term changed its sign?',
      steps: [{ stageId: 'first', uploadId: 'photo', location: 'second line of this photo',
        observation: '3x = 15', explanation: 'Subtracting seven from both sides preserves equality.', status: 'correct' }] }
    data.entries[0] = { ...data.entries[0], studentFeedback: feedback, tutoringPlan: { version: 1, semanticChecked: true } }
    data.privateDocs[0] = { ...data.privateDocs[0], studentFeedback: structuredClone(feedback), tutoringPlan: structuredClone(data.entries[0].tutoringPlan) }
    data.publicDocs[0] = { ...data.publicDocs[0], studentFeedback: structuredClone(feedback) }
    return data
  }
  it('rejects a successful status with missing or stale personal steps in either role', () => {
    expect(assertReviewReadback(personal()).verified).toBe(true)
    for (const role of ['privateDocs', 'publicDocs']) {
      const missing = personal(); delete missing[role][0].studentFeedback
      expect(() => assertReviewReadback(missing)).toThrow('differs')
      const stale = personal(); stale[role][0].studentFeedback.steps[0].explanation = 'Stale generic explanation'
      expect(() => assertReviewReadback(stale)).toThrow('differs')
    }
  })
  it('rejects a private decision plan leaked into the student document', () => {
    const data = personal(); data.publicDocs[0].tutoringPlan = data.entries[0].tutoringPlan
    expect(() => assertReviewReadback(data)).toThrow('projection')
  })
})

it('resolves a numbered correction through the same assignment identity after a neighbouring edit',async()=>{
 const {reviewTarget}=await import('./review-readback.mjs')
 const parent={id:'mesh-sheet',meshText:'Решить задачи из файла',detail:'Лист учителя',problems:[{id:'p1'},{id:'p4'}]}
 const page={planRevision:5,subjects:[{tasks:[parent]}]}
 const target=reviewTarget(page,'p4')
 expect(target).toEqual({...parent,id:'p4',problems:[{id:'p4'}]})
 expect(sameReviewAssignmentAfterUpdate(page,{planRevision:4,meshText:parent.meshText},target)).toBe(true)
 expect(sameReviewAssignmentAfterUpdate(page,{planRevision:4,meshText:'Другое задание'},target)).toBe(false)
 expect(()=>reviewTarget(page,'missing')).toThrow('Задание отсутствует')
})
