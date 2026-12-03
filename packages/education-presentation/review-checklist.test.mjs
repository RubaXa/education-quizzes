import {expect,it} from 'vitest'
import {reviewChecklistValid,reviewCorrectionSummary} from './review-checklist.mjs'
import {studentReviewProjection} from '../../storage/review-projection.mjs'
const checklist=()=>({version:1,title:'О сочинении',items:[{id:'thought',label:'Своя мысль',state:'developing',explanation:'Мысль есть. Не хватает объяснения.',improvement:'Покажи связь с событием.',evidence:[{uploadId:'p',location:'Начало',quote:'Он не сдался.'}]}]})
it('retains every known correction and accepted fix without emitting evidence or private answers',()=>{
 const c={...checklist(),purpose:'corrections',items:Array.from({length:20},(_,i)=>({...checklist().items[0],id:`c-${i}`,label:`№ ${i+1} · проверь связь`,state:i===0?'confirmed':'not-met'}))}
 expect(reviewChecklistValid(c)).toBe(true)
 const summary=reviewCorrectionSummary(c)
 expect(summary).toContain('Осталось: 19')
 for(const item of c.items)expect(summary).toContain(item.label)
 expect(summary).toContain('✓ № 1');expect(summary).not.toContain('Он не сдался.')
 expect(reviewCorrectionSummary(checklist())).toBeUndefined()
})
it('projects only an explicitly authored short checklist, never the private guide or its answer',()=>{
 const c=checklist(),r=studentReviewProjection({status:'partial',essayGuide:{secret:'Отпуск; private.example'},studentFeedback:{presentation:{version:1,checklist:c}}})
 expect(r.studentFeedback.presentation.checklist).toEqual(c);expect(JSON.stringify(r)).not.toContain('Отпуск')
})
it('rejects closed keys, prose walls, unsupported states, duplicate items and invented metadata',()=>{
 expect(reviewChecklistValid(checklist())).toBe(true)
 for(const change of[c=>c.items[0].answer='secret',c=>c.items[0].explanation='x'.repeat(221),c=>c.items[0].improvement='x'.repeat(161),c=>c.items[0].state='failed',c=>c.items.push({...c.items[0]}),c=>c.items[0].evidence=[]]){const c=checklist();change(c);expect(reviewChecklistValid(c)).toBe(false)}
})
