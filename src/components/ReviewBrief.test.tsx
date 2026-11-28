// @vitest-environment jsdom
/** @see ../../docs/shared/design/compact-review.md#verification */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import ReviewBrief from './ReviewBrief'
import { reviewBriefExamples, reviewBriefUncertain, reviewBriefVerified } from '@/lib/reviewBriefExamples'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const host = document.createElement('div')
let root: ReturnType<typeof createRoot> | undefined
afterEach(async () => { if (root) await act(async () => root!.unmount()); root = undefined; host.remove(); host.innerHTML = '' })
async function show(data = reviewBriefExamples[0].data) {
  if (!root) { document.body.append(host); root = createRoot(host) }
  await act(async () => root!.render(<ReviewBrief data={data} />))
}

it('shows the supplied fragment before findings and does not repeat identical explanations', async () => {
  await show({id:'plain',label:'Проверим запись',status:'revise',
    response:{label:'В работе',value:'35 : 7 = 3'},confirmed:'Разности найдены верно.',
    focus:'Проверь деление.',bridge:'Проверь деление.',
    details:[{label:'Пояснение',text:'Проверь деление.'}],question:'Какое частное получится?'})
  const html=host.innerHTML
  expect(html.indexOf('35 : 7 = 3')).toBeLessThan(html.indexOf('Разности найдены верно.'))
  expect(host.textContent!.match(/Проверь деление\./g)).toHaveLength(1)
  expect(host.textContent).toContain('Какое частное получится?')
})

it('puts a supplied annotation before the accepted part without inventing a fragment', async () => {
  await show({...reviewBriefExamples[1].data,activity:undefined})
  expect(host.innerHTML.indexOf('edu-review-annotation')).toBeLessThan(host.innerHTML.indexOf('edu-review-confirmed'))
})

it('keeps the single-field instruction in the optional hint when the question already identifies the action',async()=>{
  await show({...reviewBriefExamples[0].data,activity:undefined})
  await act(async()=>root!.render(<ReviewBrief compact data={{id:'phone',label:'Деление',status:'revise',confirmed:'Разности верны.',question:'Какое частное получится?',activity:{kind:'write',label:'Твоя запись',instruction:'Пересчитай одну строку.',tokens:[{id:'own',text:'Частное'}],frame:[{text:'24 : 8 = '},{slotId:'own'}]}}}/>))
  expect(host.querySelector('.edu-step-instruction')).toBeNull()
  const hint=host.querySelector<HTMLDetailsElement>('.edu-review-detail')!
  expect(hint.open).toBe(false);expect(hint.textContent).toContain('Пересчитай одну строку.')
  expect(host.querySelector('input')).not.toBeNull()
  expect(host.querySelector('.edu-review-question')?.textContent).toBe('Какое частное получится?')
})

it('keeps the accepted part and one action visible without opening explanatory content', async () => {
  await show()
  expect(host.querySelector('.edu-review-confirmed')?.textContent).toContain('3 + 2 = 5')
  expect(host.querySelector('.edu-review-question')?.textContent).toBe('Сколько карандашей всего?')
  expect(host.querySelectorAll('.edu-review-question')).toHaveLength(1)
  expect(host.querySelector('details')?.open).toBe(false)
  expect(host.querySelectorAll('.edu-step-tokens button')).toHaveLength(2)
  expect(host.querySelector('.edu-step-result output')).toBeNull()
})

it('protects every consumer from an old long paragraph without trimming its content or hiding the question', async () => {
  const long='Подробное пояснение к прежней записи. '.repeat(12)
  await show({...reviewBriefExamples[0].data,focus:long})
  expect(host.querySelector('.edu-review-focus')).toBeNull()
  expect(host.querySelector('details')?.textContent).toContain(long)
  expect(host.querySelector('details')?.open).toBe(false)
  expect(host.querySelector('.edu-review-question')?.textContent).toBe('Сколько карандашей всего?')
})

it('closes the previous optional explanation when a different review is shown', async () => {
  await show()
  host.querySelector('details')!.open = true
  await show({...reviewBriefExamples[1].data,activity:undefined})
  expect(host.querySelector('details')?.open).toBe(false)
  expect(host.querySelector('blockquote')?.textContent).toBe('В лесу росли высокая берёза.')
  expect(host.querySelector('.edu-review-mark-focus')?.textContent).toBe('росли')
  expect(host.textContent).not.toContain('росла')
})

it('does not turn a verified or unreadable record into an error or a new correction task', async () => {
  await show({ ...reviewBriefVerified, question: 'This stale question must not become a new task.' })
  expect(host.querySelector('.edu-review-question')).toBeNull()
  expect(host.querySelector('.edu-review-state')?.getAttribute('aria-label')).toBe('Зачтено')
  await show(reviewBriefUncertain)
  expect(host.querySelector('.edu-review-state')?.getAttribute('aria-label')).toBe('Уточняем')
  expect(host.textContent).not.toContain('Неверно')
  expect(host.querySelector('.edu-review-question')?.textContent).toContain('чёткий фрагмент')
})

it('preserves supplied timeline order rather than deriving chronology or an interval', async () => {
  const example = reviewBriefExamples[2].data
  if (example.visual?.kind !== 'timeline') throw new Error('Missing timeline fixture')
  await show({ ...example, activity:undefined, visual: { ...example.visual, events: [...example.visual.events].reverse() } })
  expect([...host.querySelectorAll('.edu-review-date')].map(el => el.textContent)).toEqual(['1721', '1703'])
  expect(host.querySelector('.edu-review-question')?.textContent).toContain('Сколько лет')
})

it('preserves separate addressable explanations and a supplied comparison without adding an answer', async () => {
  await show()
  const details = [...host.querySelectorAll('details')]
  expect(details.map(el => el.querySelector('summary')?.textContent)).toEqual(['Что нужно найти', 'Проверка найденного'])
  expect(details.every(el => !el.open)).toBe(true)
  expect([...host.querySelectorAll('table tbody td')].map(el => el.textContent)).toEqual(['3', '2', '5'])
  expect(host.querySelectorAll('.edu-review-question')).toHaveLength(1)
  expect(host.querySelector('table')?.getAttribute('aria-label')).toContain('уже найденного')
})
