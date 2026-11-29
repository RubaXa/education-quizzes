// @vitest-environment jsdom
// @see ../../docs/shared/design/README.md#mobile-card-headings
import {act,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {it,expect,vi} from 'vitest'
import SubjectHeader from './SubjectHeader'
import StatusDetails from './StatusDetails'
import {GradeBadge} from '@/DayPage'
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
it('keeps context explanation, expansion, family choice and grade details independent in both roles',async()=>{
 const host=document.createElement('div'),root=createRoot(host);document.body.append(host);const change=vi.fn(async()=>{})
 const task={id:'demo-task',optional:true,title:'Лист'}
 function Scene({parent}:{parent:boolean}){const[expanded,set]=useState(false);return <SubjectHeader name="Спецкурс по математике" expanded={expanded} onToggle={()=>set(!expanded)} requirements={{name:'Спецкурс по математике',tasks:[task],events:[],parent,ready:true,onChange:change}} metrics={<><StatusDetails className="day-subject-result day-subject-assignment-count" status="complete" label="3 из 3 проверено" value="3 из 3"/><GradeBadge summary={{id:'math',name:'Математика',average:4,watch:true}}/></>}/>}
 try{
  await act(async()=>root.render(<Scene parent/>))
  const header=host.querySelector('.edu-subject-header')!,context=header.querySelector<HTMLButtonElement>('.edu-subject-header-context button')!
  expect(header.getAttribute('data-presentation-contract')).toBe('assignment-clarification')
  expect(header.getAttribute('data-decision-edges')).toBe('clarification:family family:component')
  expect(header.querySelector('.edu-subject-icon [data-status]')).toBeNull()
  expect(header.querySelector('[data-subject-icon="special"] svg')).not.toBeNull()
  expect(header.querySelector('[role="switch"]')?.closest('.edu-subject-header-main')).not.toBeNull()
  expect(header.querySelector('.edu-subject-header-metrics [role="switch"]')).toBeNull()
  await act(async()=>context.click());expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Необязательно');expect(change).not.toHaveBeenCalled();expect(header.querySelector('.day-subject-toggle')?.getAttribute('aria-expanded')).toBe('false')
  await act(async()=>document.querySelector<HTMLButtonElement>('.edu-status-close')!.click())
  await act(async()=>header.querySelector<HTMLButtonElement>('[role="switch"]')!.click());expect(change).toHaveBeenCalledExactlyOnceWith(true)
  await act(async()=>header.querySelector<HTMLButtonElement>('.day-subject-toggle')!.click());expect(header.querySelector('.day-subject-toggle')?.getAttribute('aria-expanded')).toBe('true')
  await act(async()=>header.querySelector<HTMLButtonElement>('.day-grade-button')!.click());expect(header.querySelector('.day-grade-expand')?.textContent).toContain('Текущий средний — 4,00')
  await act(async()=>root.render(<Scene parent={false}/>));expect(header.querySelector('[role="switch"]')).toBeNull();expect(header.querySelector('.edu-subject-header-context button')).not.toBeNull()
 }finally{await act(async()=>root.unmount());host.remove()}
})
