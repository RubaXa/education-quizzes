// @vitest-environment jsdom
/** @see ../../docs/shared/design/compact-review.md#complete-corrections */
import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {expect,it} from 'vitest'
import WorkReview from './WorkReview'
import type {DayWorkReview} from '@/lib/dayStore'
import {studentReviewProjection} from '../../storage/review-projection.mjs'
const review={id:'r',taskId:'t',status:'partial',checkedAt:{seconds:1},uploadIds:['p'],privateAnswer:'SECRET',studentFeedback:{title:'Проверено целиком',confirmed:'Часть записи верна.',focus:'Нужна другая форма.',bridge:'Посмотри на время события.',question:'Какую форму ты выберешь?',presentation:{version:1,activity:{kind:'write',label:'Один пункт',instruction:'Запиши свою форму.',tokens:[{id:'w',text:'Моя форма'}],frame:[{slotId:'w'}]},checklist:{version:1,purpose:'corrections',title:'Что поправить',items:[{id:'a',label:'№ 1 · форма',state:'not-met',explanation:'Здесь событие в прошлом.',evidence:[{uploadId:'p',location:'№ 1',quote:'I walk yesterday.'}]},{id:'b',label:'№ 2 · связь',state:'not-met',explanation:'Реплики пока не связаны.',evidence:[{uploadId:'p',location:'№ 2',quote:'Yes.'}]},{id:'c',label:'№ 3 · принято',state:'confirmed',explanation:'Исправление принято.',evidence:[{uploadId:'p',location:'№ 3',quote:'I went.'}]}]}}}} as unknown as DayWorkReview
it.each([false,true])('shows the entire correction list before optional help for both roles, parent=%s',async parent=>{
 const host=document.createElement('div'),root=createRoot(host);document.body.append(host)
 const value=parent?review:{...studentReviewProjection(review),id:review.id} as DayWorkReview
 try{
  await act(async()=>root.render(<WorkReview review={value} uploads={[]} parent={parent}/>))
  const list=host.querySelector('.edu-review-checklist')!
  expect(list).not.toBeNull();expect(host.querySelectorAll('.edu-review-checklist')).toHaveLength(1)
  expect(list.textContent).toContain('№ 1 · форма');expect(list.textContent).toContain('№ 2 · связь');expect(list.textContent).toContain('№ 3 · принято')
  const help=Array.from(host.querySelectorAll('details')).find(d=>d.querySelector('summary')?.textContent==='Разобрать один пункт')!
  expect(help).toBeDefined();expect(help.open).toBe(false)
  expect(list.compareDocumentPosition(help)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(host.textContent).toContain('Можно исправить всё сразу')
  expect(host.textContent).not.toContain('SECRET')
  await act(async()=>list.querySelector('summary')!.click())
  expect(list.querySelector('blockquote')?.textContent).toBe('I walk yesterday.')
  await act(async()=>help.querySelector('summary')!.click())
  expect(help.textContent).toContain('Какую форму ты выберешь?')
 }finally{await act(async()=>root.unmount());host.remove()}
})
