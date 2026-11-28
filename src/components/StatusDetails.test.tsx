// @vitest-environment jsdom
// @see ../../docs/shared/design/statuses.md#tap-details
import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {describe,it,expect} from 'vitest'
import StatusDetails from './StatusDetails'
(globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true

describe('status detail control',()=>{
 it('shows only the icon, opens exact details without toggling its task, and closes by Escape',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  await act(async()=>root.render(<details><summary>Задача<StatusDetails status="waiting" label="Фото получено. Ждёт проверки"><p>Проверка задержана: недоступен исходник.</p></StatusDetails></summary><input defaultValue="черновик"/></details>))
  const trigger=host.querySelector('button')!;expect(trigger.textContent).toBe('');expect(trigger.getAttribute('aria-label')).toBe('Фото получено. Ждёт проверки')
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  await act(async()=>trigger.click());expect(host.querySelector('details')!.open).toBe(false)
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('недоступен исходник')
  await act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})))
  expect(document.querySelector('[role="dialog"]')).toBeNull();expect(host.querySelector('input')!.value).toBe('черновик')
  await act(async()=>root.unmount());host.remove()
 })
 it('keeps numerical counts while putting the full meaning behind the trigger',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  await act(async()=>root.render(<StatusDetails status="partial" label="1 из 3 проверено, исправить 1" value="1/3"/>))
  expect(host.textContent).toBe('1/3');await act(async()=>host.querySelector('button')!.click())
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('1 из 3 проверено, исправить 1')
  await act(async()=>root.unmount());host.remove()
 })
})
