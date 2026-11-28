// @vitest-environment jsdom
import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {expect,it} from 'vitest'
import ReviewChecklist from './ReviewChecklist'
it('has only an icon and title when collapsed; reveals the exact fragment before simple feedback',async()=>{
 const rootEl=document.createElement('div'),root=createRoot(rootEl)
 try{
  await act(async()=>root.render(<ReviewChecklist data={{version:1,title:'О сочинении',items:[{id:'thought',label:'Своя мысль',state:'developing',explanation:'Мысль есть. Пока неясно, чем её подтверждает пример.',improvement:'Объясни связь с одним событием.',evidence:[{uploadId:'photo',location:'Начало',quote:'Герой не сдался.'}]}]}}/>))
  const row=rootEl.querySelector('details')!,summary=row.querySelector('summary')!
  expect(row.open).toBe(false);expect(summary.textContent).toBe('◐Своя мысль');expect(summary.getAttribute('aria-label')).toContain('Можно усилить')
  await act(async()=>summary.click());expect(row.open).toBe(true)
  const body=row.querySelector('.edu-review-check-body')!
  expect(body.firstElementChild?.tagName).toBe('FIGURE');expect(body.querySelector('blockquote')!.textContent).toBe('Герой не сдался.')
  expect(body.textContent).toContain('Попробуй:')
 }finally{await act(async()=>root.unmount())}
})
