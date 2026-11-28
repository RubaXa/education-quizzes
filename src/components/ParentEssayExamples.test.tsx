// @vitest-environment jsdom
import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {renderToStaticMarkup} from 'react-dom/server'
import {expect,it} from 'vitest'
import ParentTaskGuide from './ParentTaskGuide'
import WorkReview from './WorkReview'
import {essayGuideFixture,essayChecklistFixture} from '../ui-kit/essayGuideFixture'
import {scenarioData} from '../ui-kit/decisionScenarioFixtures'
import {studentReviewProjection} from '../../storage/review-projection.mjs'
import type {DayWorkReview} from '@/lib/dayStore'

it('parent opens real examples and sources in the existing route; legacy route still renders',async()=>{
 const {guide}=scenarioData('literature.writing')
 const host=document.createElement('div'),root=createRoot(host)
 try{
  await act(async()=>root.render(<ParentTaskGuide guide={guide}/>))
  const summary=[...host.querySelectorAll('summary')].find(s=>s.textContent==='Примеры сочинений')!
  const details=summary.parentElement as HTMLDetailsElement
  expect(details.open).toBe(false)
  await act(async()=>summary.click())
  expect(details.open).toBe(true)
  expect(details.querySelectorAll('a')).toHaveLength(2)
  expect(details.textContent).toContain('Опубликованная ученическая работа')
  expect(details.textContent).toContain('Образец автора сайта')
  for(const link of details.querySelectorAll('a'))expect(link.rel).toContain('noopener')
  await act(async()=>root.render(<ParentTaskGuide guide={{...guide,essayGuide:undefined}}/>))
  expect(host.textContent).not.toContain('Примеры сочинений')
  expect(host.textContent).toContain('Ход решения')
 }finally{await act(async()=>root.unmount())}
})
it('a pupil receives neither private example URLs nor the holistic parent observations',()=>{
 const review={id:'r',taskId:'essay',status:'partial',essayGuide:essayGuideFixture,studentFeedback:{title:'Мысль уже есть',confirmed:'Начало и итог связаны',focus:'Найди связь в своей записи',question:'Что объясняет выбранный эпизод?'}}
 const pupil=studentReviewProjection(review) as DayWorkReview
 expect(JSON.stringify(pupil)).not.toContain('nsportal.ru')
 const html=renderToStaticMarkup(<WorkReview parent={false} review={pupil} uploads={[]}/>)
 expect(html).not.toContain('Примеры сочинений')
 expect(html).not.toContain('Литрекон')
})
it('shows the pupil the shared checklist without private examples or the teacher answer',()=>{
 const review={id:'r',taskId:'essay',status:'partial',essayGuide:essayGuideFixture,answerKey:'PRIVATE_FACT',studentFeedback:{title:'Мысль уже есть',confirmed:'Начало и итог связаны',focus:'Найди связь',question:'Что показывает поступок?',presentation:{version:1,checklist:essayChecklistFixture}}}
 const pupil=studentReviewProjection(review) as DayWorkReview
 const html=renderToStaticMarkup(<WorkReview parent={false} review={pupil} uploads={[]}/>)
 expect(html).toContain('О сочинении');expect(html).toContain('Почему этот пример подходит');expect(html).toContain('Попробуй:')
 for(const secret of ['PRIVATE_FACT','nsportal.ru','Литрекон','Примеры сочинений'])expect(html).not.toContain(secret)
})
it('opens the reason and exact pupil fragment for each checklist point, keeps unknown distinct and supports old guides',async()=>{
 const {guide}=scenarioData('literature.writing'),host=document.createElement('div'),root=createRoot(host)
 try{
  await act(async()=>root.render(<ParentTaskGuide guide={guide}/>))
  const checks=host.querySelectorAll<HTMLDetailsElement>('.day-essay-check')
  expect(checks.length).toBe(4)
  expect(checks[0].querySelector('summary small')).toBeNull()
  expect(checks[0].querySelector('summary')!.textContent).not.toContain('Подтверждено')
  expect(checks[0].open).toBe(false)
  await act(async()=>checks[0].querySelector('summary')!.click())
  expect(checks[0].open).toBe(true)
  expect(checks[0].querySelector('blockquote')!.textContent).toBe('Я думаю, что поступок героя показывает его смелость.')
  expect(checks[0].querySelector('.edu-review-check-body')!.firstElementChild?.tagName).toBe('FIGURE')
  expect(checks[1].querySelector('summary')!.getAttribute('aria-label')).toContain('Можно усилить')
  expect(checks[2].querySelector('summary')!.getAttribute('aria-label')).toContain('Пока неясно')
  expect(checks[3].querySelector('summary')!.getAttribute('aria-label')).toContain('Не требуется')
  expect(checks[2].querySelector('blockquote')).toBeNull()
  const revised={...essayGuideFixture,checks:essayGuideFixture.checks!.map((c,i)=>i===1?{...c,state:'not-met' as const}:c)}
  await act(async()=>root.render(<ParentTaskGuide guide={{...guide,essayGuide:revised}}/>))
  expect(host.querySelectorAll('.day-essay-check summary')[1].getAttribute('aria-label')).toContain('Нужно поправить')
  await act(async()=>root.render(<ParentTaskGuide guide={{...guide,essayGuide:{...essayGuideFixture,version:1,checks:undefined}}}/>))
  expect(host.querySelector('.day-essay-checklist')).toBeNull()
  expect(host.textContent).toContain('Ожидания · 6 класс')
 }finally{await act(async()=>root.unmount())}
})
