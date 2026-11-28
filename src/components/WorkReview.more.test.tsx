// @vitest-environment jsdom
/** @see ../../docs/shared/design/compact-review.md#geometry */
import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {expect,it} from 'vitest'
import WorkReview from './WorkReview'
import {writtenSheetExample,writtenSheetUploads} from '@/ui-kit/WrittenReviewSheetExample'
import {studentReviewProjection} from '../../storage/review-projection.mjs'
import type {DayWorkReview} from '@/lib/dayStore'

it.each([false,true])('keeps all supporting information in one More and originals outside, parent=%s',async parent=>{
 const review=structuredClone(writtenSheetExample),before=JSON.stringify(review)
 review.assessmentBasis={requirement:'PRIVATE REQUIREMENT',outcome:'met'} as DayWorkReview['assessmentBasis']
 const projected=parent?review:{...studentReviewProjection(review),id:review.id} as DayWorkReview
 const host=document.createElement('div'),root=createRoot(host);document.body.append(host)
 try{
  await act(async()=>root.render(<WorkReview review={projected} uploads={writtenSheetUploads} parent={parent}/>))
  const summaries=()=>Array.from(host.querySelectorAll('summary')).map(s=>s.textContent)
  expect(summaries()).toEqual(['Подробнее'])
  const more=host.querySelector<HTMLDetailsElement>('details')!
  expect(more.open).toBe(false)
  const original=Array.from(host.querySelectorAll('button')).find(b=>b.textContent?.startsWith('Оригиналы'))!
  expect(original.closest('details')).toBeNull()
  await act(async()=>more.querySelector('summary')!.click())
  expect(more.textContent).toContain('My school day')
  expect(more.textContent).toContain('Зачтено')
  expect(more.textContent).toContain('Предыдущие попытки')
  expect(host.textContent?.includes('PRIVATE REQUIREMENT')).toBe(parent)
  const history=host.querySelector<HTMLSelectElement>('.edu-written-tools select')!
  await act(async()=>{history.value='0';history.dispatchEvent(new Event('change',{bubbles:true}))})
  expect(more.textContent).toContain('Первая запись · учебный пример')
  await act(async()=>original.click())
  expect(host.querySelector('.education-image')).not.toBeNull()
  expect(more.open).toBe(true)
  const next=structuredClone(projected);next.id='another-review';next.studentFeedback!.presentation!.sheet!.title='Новая запись'
  await act(async()=>root.render(<WorkReview review={next} uploads={writtenSheetUploads} parent={parent}/>))
  expect(host.querySelector<HTMLSelectElement>('.edu-written-tools select')!.value).toBe('current')
  expect(host.querySelector('.edu-written-info strong')?.textContent).toBe('Новая запись')
  delete review.assessmentBasis;expect(JSON.stringify(review)).toBe(before)
 }finally{await act(async()=>root.unmount());host.remove()}
})
