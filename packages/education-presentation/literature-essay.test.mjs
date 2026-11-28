import {expect,it} from 'vitest'
import {essayGuideErrors,essaySourceUrl,literatureEssayProfile} from './literature-essay.mjs'
import {essayGuideFixture} from '../../src/ui-kit/essayGuideFixture.ts'
import {guidePresentationErrors} from './task-presentation.mjs'
import {eventTaskRoute} from '../../sync/task-route.mjs'
import {projectGuidanceReveal} from '../../day/guidance-release.mjs'

it('accepts a sourced holistic packet and preserves guides without the new field',()=>{
 expect(essayGuideErrors({})).toEqual([])
 expect(essayGuideErrors({essayGuide:essayGuideFixture})).toEqual([])
 const partial=structuredClone(essayGuideFixture);partial.expectations=partial.expectations.filter(e=>e.id!=='reasoning')
 expect(guidePresentationErrors({essayGuide:partial})).not.toEqual([])
})
it('requires provenance, checked real examples and their applicability limits',()=>{
 for(const change of [g=>g.grade=7,g=>g.gradeSourceRef='',g=>g.examples.splice(1),g=>g.examples[0].source.checkedAt='',g=>g.examples[0].source.url='javascript:alert(1)',g=>g.examples[0].limitations='']){
  const g=structuredClone(essayGuideFixture);change(g);expect(essayGuideErrors({essayGuide:g})).not.toEqual([])
 }
 expect(essaySourceUrl('https://user:password@example.com/')).toBe(false)
})
it('validates a genre-specific checklist with cited pupil fragments and no invented binary verdict for missing evidence',()=>{
 const g=structuredClone(essayGuideFixture)
 g.version=2;g.checks=[{id:'opening',dimension:'composition',label:'Вступление вводит мысль',state:'confirmed',expected:'Обозначить вопрос темы.',reason:'Вопрос назван в начале.',evidence:[{uploadId:'demo-photo',location:'Начало',quote:'Почему герой так поступил?'}]}]
 expect(essayGuideErrors({essayGuide:g})).toEqual([])
 for(const change of [v=>v.checks[0].evidence[0].quote='',v=>v.checks[0].reason='',v=>v.checks.push({...v.checks[0]}),v=>v.checks[0].state='failed',v=>v.checks=[]]){
  const invalid=structuredClone(g);change(invalid);expect(essayGuideErrors({essayGuide:invalid})).not.toEqual([])
 }
 delete g.checks;expect(essayGuideErrors({essayGuide:g})).not.toEqual([])
})
it('keeps genre-specific models distinct without making an example a required answer',()=>{
 const p=literatureEssayProfile
 expect(p.genres.comparison.focus).toContain('одним основаниям')
 expect(p.genres.creative.structure).not.toEqual(p.genres.reasoning.structure)
 expect(p.boundary).toContain('не назначает')
})
it('selects only the supplied confirmed profile and does not copy private examples into the event plan or pupil release',()=>{
 const guide={essayGuide:essayGuideFixture,stages:[]}
 const route=eventTaskRoute('upload.confirmed',{context:{subject:'Литература',task:{kind:'written',meshText:'Сочинение'}},parentGuide:{guide}})
 expect(route.subjectPlan.actions[0].reviewProfile).toMatchObject({id:'literature-essay-grade6',genre:'reasoning'})
 expect(JSON.stringify(route)).not.toContain('nsportal.ru')
 const stage={title:'Композиция',expected:'Вступление → развитие → итог',source:{label:'Учитель'},essayGuide:essayGuideFixture}
 expect(JSON.stringify(projectGuidanceReveal(stage))).not.toContain('nsportal.ru')
 expect(eventTaskRoute('upload.confirmed',{context:{subject:'Математика',task:{kind:'written'}},parentGuide:{guide}}).subjectPlan.actions.some(a=>a.reviewProfile)).toBe(false)
})
