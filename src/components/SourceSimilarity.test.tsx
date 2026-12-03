// @vitest-environment jsdom
import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {expect,it} from 'vitest'
import SourceSimilarity from './SourceSimilarity'
import WorkReview from './WorkReview'
import QuizResultCard from './QuizResultCard'
import type {DayWorkReview} from '@/lib/dayStore'
import {compareSources} from '../../storage/source-similarity.mjs'
import {studentReviewProjection} from '../../storage/review-projection.mjs'
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
const text='Один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать'
const report=compareSources({contentKind:'prose',learnerText:text,transcriptionVerified:true,coverage:'complete',exclusions:[],sources:[{id:'book',kind:'textbook',title:'Проверенный учебник',ref:'family-book:10',text,checkedAt:'2026-12-03T14:00:00Z',verified:true}],search:{state:'performed',queries:['Обезличенный запрос'],checkedAt:'2026-12-03T14:00:00Z'}})
const review={id:'r',taskId:'t',status:'verified',summary:'Верная работа.',sourceSimilarity:{...report,context:{taskId:'t'}},studentFeedback:{title:'Принято',confirmed:'Ответ верен.',focus:'Работа сохранена.',question:'Новых заданий нет.'}} as DayWorkReview
it('shows the numeric basis, expandable exact source and bounded meaning',async()=>{
 const host=document.createElement('div'),root=createRoot(host)
 try{await act(async()=>root.render(<SourceSimilarity report={report}/>));expect(host.querySelector('summary')?.textContent).toContain('100%');expect(host.textContent).toContain('14/14');expect(host.textContent).toContain('не доказывает списывание');expect(host.textContent).toContain('Проверенный учебник');expect(host.querySelector('details')?.open).toBe(false);host.querySelector('summary')!.click();expect(host.querySelector('details')?.open).toBe(true)}finally{await act(async()=>root.unmount())}
})
it('keeps legacy unknown distinct from zero and reports not-comparable content',async()=>{
 const host=document.createElement('div'),root=createRoot(host)
 try{await act(async()=>root.render(<SourceSimilarity/>));expect(host.textContent).toContain('не проверено');expect(host.textContent).not.toContain('0%');await act(async()=>root.render(<SourceSimilarity report={{...report,percentage:null,status:'not-comparable',contentKind:'platform-result'}}/>));expect(host.textContent).toContain('неприменимо')}finally{await act(async()=>root.unmount())}
})
it('hides a day comparison once another review or upload replaces its evidence',async()=>{
 const host=document.createElement('div'),root=createRoot(host)
 try{await act(async()=>root.render(<SourceSimilarity report={{...report,context:{taskId:'t',checkedAt:'old',uploadIds:['one']}}} review={{taskId:'t',checkedAt:'new',uploadIds:['one','two']}}/>));expect(host.textContent).toContain('не проверено');expect(host.textContent).not.toContain('100%')}finally{await act(async()=>root.unmount())}
})
it.each([false,true])('preserves grade and feedback while showing private comparison only to parent=%s',async parent=>{
 const host=document.createElement('div'),root=createRoot(host)
 try{
  const safe=studentReviewProjection(review)
  expect(safe).not.toHaveProperty('sourceSimilarity');expect(safe.history??[]).not.toContainEqual(expect.objectContaining({sourceSimilarity:expect.anything()}))
  await act(async()=>root.render(<WorkReview review={parent?review:{...safe,id:'r'} as DayWorkReview} uploads={[]} parent={parent}/>))
  expect(Boolean(host.querySelector('[data-testid="source-similarity"]'))).toBe(parent)
  await act(async()=>root.render(<QuizResultCard parent={parent} index={0} sourceSimilarity={report} result={{question:{id:'q',kind:'short',prompt:'Объясни ответ.',points:1},answer:'Мой ответ',points:1,explanation:'Ответ верен.'}}/>))
  expect(Boolean(host.querySelector('[data-testid="source-similarity"]'))).toBe(parent)
  expect(host.textContent).toContain('Мой ответ');expect(host.textContent).toContain('1 из 1 баллов')
 }finally{await act(async()=>root.unmount())}
})
