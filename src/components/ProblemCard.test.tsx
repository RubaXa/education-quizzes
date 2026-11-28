// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProblemCard } from './ProblemCard'
import {PracticeVariantStatus} from './PracticeVariantStatus'

const problem = { id: 'p1', number: 1, title: 'Марки Ивана', detail: '', source: 'teacher' }

// @see ../../docs/shared/design/statuses.md#components
describe('compact problem status', () => {
  it('encodes required corrections by the icon in the real numbered card',()=>{
    const host=document.createElement('div');host.innerHTML=renderToStaticMarkup(<ProblemCard problem={problem} state={{tone:'error',label:'Нужна правка'}}><p>Запись</p></ProblemCard>)
    expect(host.querySelector('.problem-card-state')?.textContent).toBe('')
    expect(host.querySelector('.problem-card-state [data-status="needs-fix"]')).not.toBeNull()
    expect(host.querySelector('summary')?.getAttribute('aria-label')).toContain('Нужна правка')
  })
  it.each(['№ 1', '№ 1. Марки Ивана'])('does not repeat a number already in title %s', title => {
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(<ProblemCard problem={{ ...problem, title }} state={{ tone: 'ready', label: 'Не начато' }}>Условие</ProblemCard>)
    expect(host.querySelector('summary strong')?.textContent).toBe(title)
    expect(host.querySelector('summary')?.getAttribute('aria-label')).not.toContain('№ 1. № 1')
  })
  it('shows one ready icon without repeating Не начато in every numbered row', () => {
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(<ProblemCard problem={problem} state={{ tone: 'ready', label: 'Не начато' }}><p>Условие</p></ProblemCard>)
    const summary = host.querySelector('summary')!
    expect(summary.textContent).toBe('№ 1. Марки Ивана')
    expect(summary.getAttribute('aria-label')).toContain('Не начато')
    expect(summary.querySelector('[data-status="ready"]')).not.toBeNull()
    expect(host.querySelector('details')?.open).toBe(false)
  })
  it('keeps the exact waiting status accessible without a visible status phrase', () => {
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(<ProblemCard problem={problem} state={{ tone: 'waiting', label: 'Фото получено · ждёт проверки' }}><p>Условие</p></ProblemCard>)
    expect(host.querySelector('summary')?.textContent).toBe('№ 1. Марки Ивана')
    expect(host.querySelector('summary')?.getAttribute('aria-label')).toContain('Фото получено · ждёт проверки')
    expect(host.querySelector('[data-status="waiting"]')).not.toBeNull()
  })
})

it('keeps a single variant status as an icon and preserves its exact accessible result',()=>{
 const host=document.createElement('div');host.innerHTML=renderToStaticMarkup(<PracticeVariantStatus problems={[problem]} reviews={[{id:'r',taskId:problem.id,status:'needs-fix'}]} uploads={[]} decisions={[]}/>)
 expect(host.textContent).toBe('');expect(host.querySelector('[aria-label]')?.getAttribute('aria-label')).toContain('Исправить');expect(host.querySelector('[data-status="needs-fix"]')).not.toBeNull()
})
it('preserves numerical progress for a variant with several problems',()=>{
 const host=document.createElement('div');host.innerHTML=renderToStaticMarkup(<PracticeVariantStatus problems={[problem,{...problem,id:'p2'}]} reviews={[]} uploads={[]} decisions={[]}/>)
 expect(host.textContent).toBe('0 из 2');expect(host.querySelector('[aria-label]')?.getAttribute('aria-label')).toContain('Не начато')
})
