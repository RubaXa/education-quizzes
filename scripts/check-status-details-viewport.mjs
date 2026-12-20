/** @see ../docs/shared/design/README.md#mobile-card-headings */
/** @see ../docs/shared/design/statuses.md#tap-details */
import {createServer} from 'node:http'
import {mkdirSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from 'vite'
import {chromium} from 'playwright'
process.env.NODE_ENV='production'

/** Real React controls with production CSS. No family data or service connection. */
export async function checkStatusDetailsViewport(){
 const root=resolve(import.meta.dirname,'..'),entry=resolve(root,'.local/status-viewport-entry.tsx')
 mkdirSync(resolve(root,'.local'),{recursive:true})
 writeFileSync(entry,`import{createRoot}from'react-dom/client';import{useState}from'react';import SubjectHeaderExample from'../src/ui-kit/SubjectHeaderExample';import StatusDetails from'../src/components/StatusDetails';import TaskDisclosure from'../src/components/TaskDisclosure';import{ProblemCard}from'../src/components/ProblemCard';import ProblemGroup from'../src/components/ProblemGroup';import'../src/index.css';import'../src/App.css';import'../src/DayPage.css';function Demo(){const[v,set]=useState('Сохранённая запись');const parent=new URLSearchParams(location.search).has('parent');return <main className="day-page" style={{padding:8}}><TaskDisclosure title="Учебная работа" status={null} statusIcon="waiting" statusLabel="Фото получено" statusExplanation="Ждёт проверки, исходник недоступен."><input aria-label="Моя запись" value={v} onChange={e=>set(e.target.value)}/></TaskDisclosure><ProblemCard parent={parent} problem={{id:'n1',number:1,title:'Длинное название учебной задачи',detail:'',source:'Учитель'}} state={{tone:'error',label:'Нужна правка: проверь строку'}}><p>Прежнее условие</p></ProblemCard><ProblemGroup id="sheet" title="Лист учителя" problems={[{id:'n1',number:1,title:'Задача',detail:'',source:'Учитель'}]} uploads={[]} reviews={[]} ready localPendingCount={0} sourceCount={1}><p>Прежний лист</p></ProblemGroup><div className="day-subject-status"><StatusDetails className="day-subject-result day-subject-assignment-count" status="needs-fix" label="Предмет: нужна правка"/><StatusDetails className="day-subject-result day-subject-assignment-count" status="complete" label="Предмет: проверено"/></div><div aria-label="Все состояния">{['ready','started','uploading','waiting','processing','paused','complete','partial','needs-fix','incorrect','unknown','failed','new'].map(status=><StatusDetails key={status} status={status} label={'Состояние '+status}/> )}</div><SubjectHeaderExample/></main>}createRoot(document.getElementById('root')).render(<Demo/>);`)
 let output
 try{const result=await build({root,configFile:resolve(root,'vite.config.ts'),define:{'process.env.NODE_ENV':'"production"'},base:'/',logLevel:'silent',build:{write:false,lib:{entry,formats:['es'],fileName:'status-viewport'},cssCodeSplit:false}});output=(Array.isArray(result)?result:[result]).flatMap(x=>x.output)}finally{rmSync(entry,{force:true})}
 const server=createServer((req,res)=>{const path=new URL(req.url,'http://local').pathname.slice(1),asset=output.find(a=>a.fileName===path);if(asset){res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':'text/css');res.end(asset.type==='asset'?asset.source:asset.code)}else{res.setHeader('Content-Type','text/html;charset=utf-8');res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${output.filter(a=>a.fileName.endsWith('.css')).map(a=>`<link rel="stylesheet" href="/${a.fileName}">`).join('')}<div id="root"></div><script type="module" src="/${output.find(a=>a.type==='chunk'&&a.isEntry).fileName}"></script>`)}})
 await new Promise(done=>server.listen(0,'127.0.0.1',done))
 const executablePath=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&existsSync(p))
 const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})}),errors=[]
 const page=await browser.newPage();await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')||route.request().url().startsWith('data:')?route.continue():route.abort());page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message))
 const assert=(condition,message)=>{if(!condition)throw Error(message)}
 const roleGeometry=new Map()
 try{
 for(const width of[320,390,540,1024])for(const parent of[false,true]){
  await page.setViewportSize({width,height:844});await page.goto(`http://127.0.0.1:${server.address().port}/?${parent?'parent':''}`)
  const task=page.locator('.edu-task-disclosure'),trigger=task.locator('.edu-task-status-help')
  await trigger.waitFor();assert(await trigger.innerText()==='','Visible qualitative status')
  assert(await page.locator('[aria-label="Все состояния"] button').count()===13,'Missing canonical state')
  assert(await page.locator('.edu-status-details').evaluateAll(elements=>elements.every(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44})),'Touch target under44px')
  await trigger.focus();await trigger.press('Enter');assert((await page.getByRole('dialog').innerText()).includes('исходник недоступен'),'Cause lost')
  assert(!await task.evaluate(el=>el.open),'Status tap toggled assignment')
  await page.keyboard.press('Escape');await page.waitForFunction(()=>document.activeElement?.matches('.edu-task-status-help'));assert(await trigger.evaluate(el=>el===document.activeElement),'Focus not restored')
  await trigger.press('Space');await page.getByRole('dialog').getByRole('button',{name:'Понятно'}).click()
  await task.locator('.edu-task-title').click();await page.getByRole('textbox',{name:'Моя запись'}).fill('Моя мысль')
  await trigger.click();await page.keyboard.press('Escape');assert(await task.evaluate(el=>el.open),'Open task closed by status')
  assert(await page.getByRole('textbox').inputValue()==='Моя мысль','Draft lost')
  const number=page.locator('.problem-card');await number.locator('.problem-card-state').click()
  assert((await page.getByRole('dialog').innerText()).includes('проверь строку'),'Number explanation lost')
  assert(!await number.evaluate(el=>el.open),'Status opened numbered task');await page.keyboard.press('Escape')
  const group=page.locator('.problem-group');await group.locator('.problem-group-result').click()
  assert(!await group.locator('.problem-group-toggle').getAttribute('aria-expanded').then(x=>x==='true'),'Status opened sheet')
  assert((await page.getByRole('dialog').innerText()).includes('0 из 1 проверено'),'Count meaning lost');await page.keyboard.press('Escape')
  for(const state of['needs-fix','complete'])assert(await page.locator(`.day-subject-result[data-status="${state}"]`).evaluate((el,state)=>{const probe=document.createElement('span');probe.style.color=`var(--edu-status-${state==='complete'?'success':'error'}-ink)`;el.append(probe);const ok=getComputedStyle(probe).color===getComputedStyle(el).color;probe.remove();return ok},state),'Subject status colour lost')
  const headerDemo=page.locator('section[aria-label="Единая шапка предмета"]')
  await headerDemo.locator('select').first().selectOption(parent?'parent':'student')
  await page.evaluate(()=>document.fonts.ready)
  assert(await headerDemo.locator('.edu-subject-header').first().evaluate(header=>{const t=header.querySelector('h2').getBoundingClientRect(),g=header.querySelector('.day-grade-button').getBoundingClientRect();return Math.abs((t.top+t.bottom-g.top-g.bottom)/2)<2&&t.right<=g.left}),'Grade is not aligned with subject title')
  let baseline
  for(const state of['ready','processing','waiting','complete','needs-fix']){
   await headerDemo.locator('select').nth(1).selectOption(state)
   const geometry=await headerDemo.locator('.edu-subject-header').evaluateAll(headers=>headers.map(header=>{
    const r=header.getBoundingClientRect(),relative=selector=>{const b=header.querySelector(selector).getBoundingClientRect();return {x:Math.round((b.x-r.x)*100)/100,y:Math.round((b.y-r.y)*100)/100,width:b.width,height:b.height}}
    return {icon:relative('.edu-subject-icon'),title:relative('h2'),chevron:relative('.day-subject-toggle'),weight:parseFloat(getComputedStyle(header.querySelector('h2')).fontWeight),height:r.height}
   }))
   baseline??=geometry
   if(state==='ready'){
    const previous=roleGeometry.get(width)
    if(previous)assert(geometry.every((g,i)=>['icon','title','chevron'].every(key=>g[key].x===previous[i][key].x)),'Role changes horizontal subject heading anchors')
    else roleGeometry.set(width,geometry)
   }
   assert(geometry.every((g,i)=>['icon','title','chevron'].every(key=>g[key].x===baseline[i][key].x&&g[key].y===baseline[i][key].y)),`Subject header moves for ${state}/${width}/${parent}`)
   assert(geometry.every(g=>g.icon.width>0&&g.weight<=700&&g.chevron.width>=44&&g.chevron.height>=44),'Inconsistent icon/type/touch target')
   assert(await headerDemo.locator('.day-subject').evaluateAll(elements=>elements.every(el=>{const probe=document.createElement('span');probe.style.background='var(--edu-surface)';el.append(probe);const ok=getComputedStyle(el).backgroundColor===getComputedStyle(probe).backgroundColor&&getComputedStyle(el).boxShadow==='none';probe.remove();return ok})),'Subject container is coloured by completion')
  }
  const lastHeader=headerDemo.locator('.edu-subject-header').last()
  assert(await lastHeader.locator('.edu-subject-header-main .edu-status-details').isVisible(),'Optional context left title row')
  assert(await lastHeader.evaluate(el=>{const toggle=el.querySelector('.day-subject-toggle').getBoundingClientRect(),r=el.getBoundingClientRect();return r.height-toggle.height<=24}),'Action reserves a separate row without metrics')
  if(parent){
   assert(await headerDemo.locator('.edu-subject-header h2').nth(1).evaluate(el=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+1),'Math subject word breaks on narrow parent header')
   const switchButton=lastHeader.locator('.edu-subject-header-main [role="switch"]')
   assert(await switchButton.isVisible(),'Parent switch left title row')
   assert(await lastHeader.locator('.edu-subject-header-metrics').evaluate(el=>getComputedStyle(el).display==='none'),'Empty metrics row remains')
   const actionGeometry=()=>lastHeader.locator('.edu-subject-header-actions').evaluate(el=>{
    const buttons=[...el.querySelectorAll('button')].map(button=>{const r=button.getBoundingClientRect();return {x:r.x-el.getBoundingClientRect().x,y:r.y-el.getBoundingClientRect().y,width:r.width,height:r.height}})
    return {buttons,overlap:buttons.some((a,i)=>buttons.slice(i+1).some(b=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y))}
   })
   const before=await actionGeometry();assert(before.buttons.length===3&&before.buttons.every(b=>b.width>=44&&b.height>=44)&&!before.overlap,'Header touch targets shrink or overlap')
   const positions=()=>lastHeader.locator('h2,.edu-subject-icon,.day-subject-toggle,[role="switch"]').evaluateAll(elements=>elements.map(el=>{const h=el.closest('.edu-subject-header').getBoundingClientRect(),r=el.getBoundingClientRect();return {x:r.x-h.x,y:r.y-h.y}}))
   const beforeChoice=await positions();await switchButton.click();assert(JSON.stringify(beforeChoice)===JSON.stringify(await positions()),'Requirement update moves heading actions')
   await switchButton.click()
  }
  const headingPosition=()=>lastHeader.evaluate(el=>{const a=el.getBoundingClientRect(),b=el.querySelector('h2').getBoundingClientRect();return {x:b.x-a.x,y:b.y-a.y}});const before=await headingPosition();await lastHeader.locator('.day-subject-toggle').click();const after=await headingPosition();assert(before.x===after.x&&before.y===after.y,'Disclosure moves heading')
  assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),'Horizontal overflow')
 }
 assert(!errors.length,errors.join('\n'));return {widths:[320,390,540,1024],roles:2,states:13,keyboard:'Enter/Space/Escape',draftPreserved:true,headerLayoutStable:true,errors}
 }finally{await browser.close();await new Promise(done=>server.close(done))}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)console.log(JSON.stringify(await checkStatusDetailsViewport()))
