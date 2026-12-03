/** @see ../docs/shared/design/student-review-step.md */
import{expect,it}from'vitest'
import{editStudentReview,studentReviewDigest}from'./student-review-edit.mjs'
import{studentReviewProjection}from'./review-projection.mjs'
it('uses the addressed export fingerprint across Firestore and serialized timestamp shapes',()=>{
 expect(studentReviewDigest({checkedAt:{seconds:12,nanoseconds:7}})).toBe(studentReviewDigest({checkedAt:{_seconds:12,_nanoseconds:7}}))
})
it('accepts sourced corrections from the same reviewed history while retaining current dialogue and refusing unrelated or private guide text',()=>{
 const v=fixture();v.privateReview.studentFeedback=structuredClone(v.edit.feedback)
 v.privateReview.history=[{uploadIds:['old-page'],criteriaChecks:[{uploadId:'old-page',observation:'Записано My own words.'}],parentGuide:{answer:'PRIVATE_ANSWER'}}]
 v.publicReview=studentReviewProjection(v.privateReview);v.edit.expectedPrivateDigest=studentReviewDigest(v.privateReview);v.edit.expectedPublicDigest=studentReviewDigest(v.publicReview)
 v.edit.feedback.presentation.checklist={version:1,purpose:'corrections',title:'Все правки',items:[{id:'c',label:'Реплика',state:'not-met',explanation:'Проверь связь.',evidence:[{uploadId:'old-page',location:'№ 2',quote:'My own words.'}]}]}
 const r=editStudentReview(v)
 expect(r.privateReview.correctedAt).toBeUndefined();expect(r.privateReview.checkedAt).toEqual(v.privateReview.checkedAt)
 expect(r.privateReview.history).toEqual(v.privateReview.history)
 for(const [key,value]of[['quote','PRIVATE_ANSWER'],['quote','Invented.'],['uploadId','foreign']]){const wrong=structuredClone(v);wrong.edit.feedback.presentation.checklist.items[0].evidence[0][key]=value;expect(()=>editStudentReview(wrong)).toThrow(/evidence/)}
})
const fixture=()=>{const priv={taskId:'t',status:'partial',checkedAt:{seconds:12},uploadIds:['u'],history:[{status:'partial'}],assessmentBasis:{outcome:'not-met',limitation:'private'},tutoringPlan:{responseCriterion:'closed'},studentFeedback:{title:'Old'}};const pub=studentReviewProjection(priv);return{privateReview:priv,publicReview:pub,at:{seconds:20},edit:{pageId:'p',taskId:'t',reason:'One current visual step',expectedPrivateDigest:studentReviewDigest(priv),expectedPublicDigest:studentReviewDigest(pub),semanticChecked:true,noAnswerChecked:true,feedback:{title:'Current step',confirmed:'Accepted connection',focus:'A specific gap',question:'What follows?',presentation:{version:1,activity:{kind:'mark',label:'Two groups',instruction:'Mark the current data.',tokens:[{id:'a',text:'3'},{id:'b',text:'5'}]}}}}}}
it('allows a shorter explanation but preserves the observed work, verdict and dialogue',()=>{
 const v=fixture();const step={stageId:'s',uploadId:'u',location:'строка1',observation:'35 : 7 = 3',status:'incorrect',explanation:'Прежнее длинное пояснение.'}
 v.privateReview.studentFeedback={...structuredClone(v.edit.feedback),steps:[step]};v.privateReview.correctedAt={seconds:15}
 v.publicReview=studentReviewProjection(v.privateReview);v.edit.expectedPrivateDigest=studentReviewDigest(v.privateReview);v.edit.expectedPublicDigest=studentReviewDigest(v.publicReview)
 v.edit.feedback.steps=[{...step,explanation:'Проверь деление обратным умножением.'}]
 const r=editStudentReview(v);expect(r.privateReview.correctedAt).toEqual(v.privateReview.correctedAt);expect(r.archive.previousFeedback.steps).toEqual([step]);expect(r.publicReview.studentFeedback.steps[0].observation).toBe(step.observation)
 for(const key of ['observation','location','status','uploadId']){const wrong=structuredClone(v);wrong.edit.feedback.steps[0][key]='changed';expect(()=>editStudentReview(wrong)).toThrow(/evidence/)}
 const wrong=structuredClone(v);wrong.edit.feedback.steps=[];expect(()=>editStudentReview(wrong)).toThrow(/evidence/)
})
it('archives presentation while preserving the reviewed attempt and excluding the private criterion',()=>{const v=fixture(),before=JSON.stringify(v),r=editStudentReview(v);for(const k of['status','checkedAt','history','uploadIds'])expect(r.privateReview[k]).toEqual(v.privateReview[k]);expect(r.publicReview.assessmentBasis).toEqual({outcome:'not-met'});expect(JSON.stringify(r.publicReview)).not.toContain('closed');expect(r.archive.previousFeedback).toEqual(v.privateReview.studentFeedback);expect(JSON.stringify(v)).toBe(before)})
it('rejects stale data, operator prose, injected keys and an anchor outside the attempt',()=>{for(const mutate of[v=>v.privateReview.checkedAt.seconds++,v=>v.edit.feedback.expected='closed',v=>v.edit.feedback.focus='Объём полученной помощи неизвестен',v=>v.edit.feedback.anchor={uploadId:'other',location:'line'},v=>v.edit.noAnswerChecked=false]){const v=fixture();mutate(v);expect(()=>editStudentReview(v)).toThrow()}})
it('keeps the dialogue clock and accepted steps when adding a sourced checklist; refuses invented or foreign quotations',()=>{
 const v=fixture();v.privateReview.studentFeedback={...structuredClone(v.edit.feedback),steps:[{stageId:'accepted',status:'correct'}]};v.privateReview.correctedAt={seconds:15}
 v.privateReview.studentFeedback.presentation.sheet={version:1,title:'Фото',blocks:[{id:'line',uploadId:'u',location:'Начало',parts:[{text:'Герой не сдался.'}]}]}
 v.publicReview=studentReviewProjection(v.privateReview);v.edit.expectedPrivateDigest=studentReviewDigest(v.privateReview);v.edit.expectedPublicDigest=studentReviewDigest(v.publicReview)
 v.edit.feedback.presentation.checklist={version:1,title:'О сочинении',items:[{id:'thought',label:'Своя мысль',state:'confirmed',explanation:'Мысль названа.',evidence:[{uploadId:'u',location:'Начало',quote:'Герой не сдался.'}]}]}
 const r=editStudentReview(v);expect(r.privateReview.correctedAt).toEqual(v.privateReview.correctedAt);expect(r.privateReview.studentFeedback.steps).toEqual(v.privateReview.studentFeedback.steps)
 for(const [key,value]of[['quote','Придуманная запись.'],['uploadId','foreign']]){const wrong=structuredClone(v);wrong.edit.feedback.presentation.checklist.items[0].evidence[0][key]=value;expect(()=>editStudentReview(wrong)).toThrow(/evidence/)}
})
