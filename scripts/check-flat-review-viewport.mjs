/** Actual mounted components, production CSS and local synthetic transport.
 * @see ../docs/shared/design/compact-review.md#verification */
import{mkdirSync,writeFileSync,rmSync,existsSync}from'node:fs'
import{resolve,join}from'node:path'
import{createServer}from'node:http'
import{build}from'vite'
import{chromium}from'playwright'
process.env.NODE_ENV='production'
const root=resolve(import.meta.dirname,'..'),entry=join(root,'.local',`flat-review-entry-${process.pid}.tsx`)
mkdirSync(join(root,'.local'),{recursive:true})
const source=`import{createElement as h}from'react';import{createRoot}from'react-dom/client';
import{AssignmentReviewLayoutExample,EnglishWorkbookSourceExample}from'../src/ui-kit/AssignmentUnitsExample';import WorkReview from'../src/components/WorkReview';import ParentTaskGuide from'../src/components/ParentTaskGuide';import TaskDisclosure from'../src/components/TaskDisclosure';
import{reviewBriefPhoneExample,reviewBriefPhoneUploads}from'../src/lib/reviewBriefExamples';import{studentReviewProjection}from'../storage/review-projection.mjs';
import'../src/education-design-tokens.css';import'../src/index.css';import'../src/App.css';import'../src/DayPage.css';
const params=new URLSearchParams(location.search),parent=params.get('role')==='parent',review=structuredClone(reviewBriefPhoneExample);
if(params.has('long'))review.studentFeedback.presentation.sheet.blocks.push({id:'long',uploadId:'demo-photo',location:'Длинная учебная запись',parts:[{text:'Длинный фрагмент сохранён полностью. '.repeat(80)}]});
const conversation={ready:true,canReply:!parent,guidance:[],loadHistory:change=>{change([]);return()=>{}},send:async()=> 'demo-sent'};
const accepted=params.has('accepted');
const guide={kind:'worked-solution',presentation:'learning-route',overview:'Учебный пример.',stages:[{id:'check',title:'Проверка деления',expected:'Обратное умножение показывает, совпал ли результат с делимым.',source:{kind:'teacher-file',label:'Учебный пример',ref:'demo',excerpt:'Проверить деление.'}}]};
const upload={...reviewBriefPhoneUploads[0],taskId:review.taskId};
createRoot(document.getElementById('root')).render(h('main',{className:'day-page '+(params.has('dark')?'dark':''),style:{padding:8}},params.has('workbook')?h('section',{className:'day-subject'},h('div',{className:'day-subject-content'},h(EnglishWorkbookSourceExample,{parent,onPhotos:files=>{window.__workbookFiles=files.length}}))):params.has('assignment')?h(AssignmentReviewLayoutExample,{parent,paused:params.has('paused')}):h(TaskDisclosure,{title:'Учебный пример',status:accepted?'Принято':'Нужна правка',statusIcon:accepted?'complete':'needs-fix',statusLabel:accepted?'Принято':'Нужна правка',className:'day-task'},accepted?h('p',null,'Принятая учебная работа.'):h(WorkReview,{review:parent?review:{...studentReviewProjection(review),id:review.id},uploads:[upload],parent,conversation}),parent&&!accepted?h(ParentTaskGuide,{guide,review}):null)));`
writeFileSync(entry,source)
let outputs
try{const result=await build({root,configFile:join(root,'vite.config.ts'),base:'/',define:{'process.env.NODE_ENV':'"production"'},logLevel:'silent',build:{write:false,lib:{entry,formats:['es'],fileName:'flat-review'},cssCodeSplit:false}});outputs=(Array.isArray(result)?result:[result]).flatMap(x=>x.output)}finally{rmSync(entry,{force:true})}
const assets=new Map(outputs.map(a=>['/'+a.fileName,a.type==='asset'?a.source:a.code])),js=outputs.find(a=>a.type==='chunk'&&a.isEntry).fileName,css=outputs.filter(a=>a.type==='asset'&&a.fileName.endsWith('.css')).map(a=>`<link rel="stylesheet" href="/${a.fileName}">`).join('')
const server=createServer((req,res)=>{const path=new URL(req.url,'http://local').pathname;if(assets.has(path)){res.setHeader('Content-Type',path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(assets.get(path));return}res.setHeader('Content-Type','text/html;charset=utf-8');res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}<div id="root"></div><script type="module" src="/${js}"></script>`)})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const executablePath=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p)),browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})})
const assert=(value,message)=>{if(!value)throw Error(message)},metrics=[],errors=[]
try{const page=await browser.newPage();page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});page.setDefaultTimeout(5000)
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')||r.request().url().startsWith('data:')?r.continue():r.abort())
for(const width of[320,375,390,430])for(const parent of[false,true])for(const dark of[false,true]){
 await page.setViewportSize({width,height:844});await page.goto(`http://127.0.0.1:${server.address().port}/?role=${parent?'parent':'pupil'}${dark?'&dark':''}`);await page.locator('.edu-task-title').click();if(!parent)await page.getByRole('button',{name:'Отправить ответ',exact:true}).waitFor()
 assert(await page.locator('.edu-review-more').count()===1,'One More disclosure required');assert(await page.locator('.edu-written-sheet details').count()===0,'Sheet information fragmented');assert(await page.locator('.edu-review-header').count()===0,'Repeated review heading');assert(await page.locator('.edu-written-mark').count()===3,'Three original lines missing')
 for(const selector of['.edu-review-brief','.edu-written-paper'])assert(await page.locator(selector).evaluate(el=>getComputedStyle(el).borderLeftWidth)==='0px','Nested frame remains')
 assert(await page.locator('.edu-written-line').evaluate(el=>getComputedStyle(el).fontSize)==='16px','Text was shrunk')
 const top=await page.locator('.edu-written-line').evaluate(el=>el.getBoundingClientRect().top),confirmed=await page.locator('.edu-review-confirmed').evaluate(el=>el.getBoundingClientRect().top),question=await page.locator('.edu-review-question').evaluate(el=>el.getBoundingClientRect().top);assert(top<confirmed&&confirmed<question,'Wrong first-level order')
 const titleEnd=await page.locator('.edu-task-title').evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect().right}),statusStart=await page.locator('.edu-task-status-help svg').evaluate(el=>el.getBoundingClientRect().left)
 assert(statusStart-titleEnd>=0&&statusStart-titleEnd<=10,`Status must follow the title, gap=${statusStart-titleEnd}`)
 assert(await page.locator('.edu-task-status-help svg').evaluate(el=>getComputedStyle(el).color===getComputedStyle(el).getPropertyValue('--edu-status-error-ink').trim()||getComputedStyle(el).color===(()=>{const probe=document.createElement('span');probe.style.color='var(--edu-status-error-ink)';el.parentElement.append(probe);const colour=getComputedStyle(probe).color;probe.remove();return colour})()),'Needs-fix status must be red')
 const headingBottom=await page.locator('.edu-task-heading').evaluate(el=>el.getBoundingClientRect().bottom);assert(top-headingBottom<=8,'Empty gap before the source');const status=page.getByRole('button',{name:'Статус: Нужна правка',exact:true});await status.click();assert(await page.getByRole('dialog').getByText('Нужна правка',{exact:true}).isVisible(),'Full status missing');await page.keyboard.press('Escape');assert(await page.locator('.edu-task-disclosure').evaluate(el=>el.open),'Status toggled the task');
 const more=page.locator('.edu-review-more');await more.locator('summary').click();assert(await more.getByText('Проверь деление обратным умножением.',{exact:false}).isVisible(),'Supporting hint lost');await more.locator('summary').click();
 const bottom=parent?await page.locator('.edu-review-question').evaluate(el=>el.getBoundingClientRect().bottom):await page.getByRole('button',{name:'Отправить ответ',exact:true}).evaluate(el=>el.getBoundingClientRect().bottom)
 assert(bottom<=700,`Core review below first screen: ${width}/${parent}/${bottom}`)
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow')
 for(const el of await page.locator('.edu-written-mark,.edu-written-toggle,.edu-written-tabs button,.edu-step-reply-buttons button,.edu-task-status-help,.edu-review-more>summary').all())assert(await el.evaluate(el=>el.getBoundingClientRect().height)>=44,'Touch target under44px')
 const mark=page.locator('.edu-written-mark.incorrect');await mark.focus();await page.keyboard.press('Enter');assert(await page.locator('.edu-written-comment').isVisible(),'Comment not opened');await page.getByRole('button',{name:'Закрыть пояснение'}).click()
 await page.getByRole('button',{name:'Оригиналы · 1',exact:true}).click();assert(await page.locator('.edu-written-originals').isVisible(),'Original lost');await page.getByRole('button',{name:'Разбор',exact:true}).click()
 if(!parent){assert(await page.locator('.day-parent-guide').count()===0,'Parent guide in pupil view');await page.locator('.edu-step-write input').fill('свой ответ');assert(await page.getByRole('button',{name:'Отправить ответ',exact:true}).isEnabled(),'Reply disabled');await page.getByRole('button',{name:'Отправить ответ',exact:true}).click();await page.getByRole('button',{name:'Ответ отправлен',exact:true}).waitFor()}
 if(width===390&&!dark)metrics.push({parent,coreBottom:Math.round(bottom)})
}
// Reproduce the reported full composition: subject → assignment → unit → source → action.
for(const width of[320,390,430])for(const parent of[false,true]){
 await page.setViewportSize({width,height:844});await page.goto(`http://127.0.0.1:${server.address().port}/?assignment=1&role=${parent?'parent':'pupil'}`)
 await page.locator('.day-task>.edu-task-heading>.edu-task-title').click()
 const unit=page.locator('.assignment-unit');await unit.locator(':scope > summary').waitFor({state:'visible'});await page.locator('.edu-written-mark').first().waitFor();if(width===390&&process.env.EDUCATION_PREVIEW_DIR){mkdirSync(process.env.EDUCATION_PREVIEW_DIR,{recursive:true});await page.screenshot({path:join(process.env.EDUCATION_PREVIEW_DIR,`assignment-${parent?'parent':'pupil'}-closed.png`)})}await unit.locator(':scope > summary > .edu-task-title').click()
 assert(await unit.evaluate(el=>getComputedStyle(el).borderLeftWidth)==='0px','Assignment unit adds another card frame')
 assert(await unit.locator('.edu-task-body').evaluate(el=>getComputedStyle(el).paddingLeft)==='0px','Assignment unit indents the source again')
 assert(await unit.locator('.day-reader').count()===1,'One book repeated in separate source cards')
 assert(await unit.locator('.day-reader-thumb').count()===2,'Assigned sparse pages lost')
 for(const selector of['.day-reader','.day-submission-instructions'])assert(await unit.locator(selector).evaluate(el=>getComputedStyle(el).borderLeftWidth)==='0px',`Nested frame: ${selector}`)
 const progress=page.locator('.day-review-progress'),gap=await progress.evaluate(el=>el.getBoundingClientRect().top-el.parentElement.previousElementSibling.getBoundingClientRect().bottom)
 assert(gap>=8&&gap<=16,`Received status sticks to unit: ${gap}`)
 assert(await progress.evaluate(el=>getComputedStyle(el).borderLeftWidth)==='0px','Received state adds a card')
 const statusButton=progress.getByRole('button');assert(await statusButton.evaluate(el=>el.getBoundingClientRect().height)>=44,'Received status touch area shrunk')
 await statusButton.click();assert(await page.getByRole('dialog').getByText('Время уточняется',{exact:true}).isVisible(),'Unknown time lost from details');await page.keyboard.press('Escape')
 assert(await unit.evaluate(el=>el.open),'Received status toggled the unit')
 assert(await page.locator('.edu-written-mark').count()===2,'Previous marked work lost while new photo is pending')
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Full assignment overflows')
 await unit.getByRole('button',{name:'Открыть Страница 196',exact:true}).click();await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'Закрыть просмотрщик'}).click()
 if(width===390){const dir=process.env.EDUCATION_PREVIEW_DIR;if(dir){mkdirSync(dir,{recursive:true});await page.screenshot({path:join(dir,`assignment-${parent?'parent':'pupil'}.png`),fullPage:true})}}
}
for(const parent of[false,true]){
 await page.setViewportSize({width:320,height:844});await page.goto(`http://127.0.0.1:${server.address().port}/?assignment=1&paused=1&role=${parent?'parent':'pupil'}`);await page.locator('.day-task>.edu-task-heading>.edu-task-title').click()
 assert(await page.locator('.day-review-progress-text').getByText('Источник временно недоступен.',{exact:true}).isVisible(),'Paused cause must remain visible')
 assert(await page.locator('.edu-written-mark').count()===2,'Paused state removed previous work')
}
// The source request remains one concise instruction with a compact real uploader.
for(const width of[320,390,430])for(const parent of[false,true]){
 await page.setViewportSize({width,height:844});await page.goto(`http://127.0.0.1:${server.address().port}/?workbook=1&role=${parent?'parent':'pupil'}`)
 const workbook=page.locator('[id$="-workbook"]'),reading=page.locator('[id$="-reading"]')
 await workbook.locator(':scope > summary > .edu-task-title').click()
 assert(!await reading.evaluate(el=>el.open),'Reading unit unexpectedly opened')
 assert(await workbook.evaluate(el=>getComputedStyle(el).borderTopWidth)==='1px','Missing exercise divider')
 assert(await workbook.locator('.material-request-search').evaluate(el=>getComputedStyle(el).borderTopWidth)==='1px','Missing source divider')
 assert(!await workbook.locator('.material-request-facts').isVisible(),'Source metadata repeats the instruction')
 assert(await workbook.locator('.material-request-main p').count()===1,'Repeated action text')
 assert(await workbook.locator('.material-request').getAttribute('data-layout-version')==='2','Wrong source layout version')
 assert(await workbook.locator('.material-request').getAttribute('data-decision-nodes')==='artifact.source-request view.role','Source request not bound to graph')
 const input=workbook.locator('input[type=file]')
 assert(await input.count()===(parent?0:1),'Upload permission or placement is wrong')
 if(!parent){
  const button=workbook.locator('.day-upload'),size=await button.boundingBox(),section=await workbook.boundingBox()
  assert(size.height>=44&&size.height<=48&&size.width<section.width-12,'Upload control is oversized or inaccessible')
  assert((await button.textContent()).trim()==='Загрузить','Upload label repeats the material name')
  await input.setInputFiles([{name:'synthetic.txt',mimeType:'text/plain',buffer:Buffer.from('UI Kit test')},{name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7 UI Kit test')},{name:'synthetic.custom',mimeType:'application/octet-stream',buffer:Buffer.from([0,255,17,0])}])
  assert(await page.evaluate(()=>window.__workbookFiles)===3,'Upload callback did not receive arbitrary supported material types')
 }
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Workbook overflows')
 if(width===390&&process.env.EDUCATION_PREVIEW_DIR){mkdirSync(process.env.EDUCATION_PREVIEW_DIR,{recursive:true});await page.locator('.day-subject').screenshot({path:join(process.env.EDUCATION_PREVIEW_DIR,`workbook-${parent?'parent':'pupil'}.png`)})}
}
// The accepted state keeps its check shape and success colour in the same heading.
for(const parent of[false,true])for(const dark of[false,true]){
 await page.setViewportSize({width:390,height:844});await page.goto(`http://127.0.0.1:${server.address().port}/?accepted=1&role=${parent?'parent':'pupil'}${dark?'&dark':''}`)
 const icon=page.locator('.edu-task-status-help svg');assert(await icon.getAttribute('data-status')==='complete','Accepted check shape lost')
 assert(await icon.evaluate(el=>{const p=document.createElement('span');p.style.color='var(--edu-status-success-ink)';el.parentElement.append(p);const match=getComputedStyle(el).color===getComputedStyle(p).color;p.remove();return match}),'Accepted status must be green')
}
// Enlarged text and long work may grow vertically, never disappear or scroll sideways.
await page.setViewportSize({width:320,height:844});await page.goto(`http://127.0.0.1:${server.address().port}/?long=1`);await page.locator('.edu-task-title').click();await page.addStyleTag({content:'.edu-review-flat p,.edu-review-flat span,.edu-review-flat button,.edu-review-flat input,.edu-review-flat summary{font-size:32px!important}'});assert(await page.getByText(/Длинный фрагмент сохранён полностью/).isVisible(),'Long source hidden');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Enlarged text overflow');assert(!errors.length,errors.join('\n'))
console.log(JSON.stringify({flatMobileReview:true,fullAssignmentComposition:true,compactWorkbook:true,productionCss:true,mountedReply:true,roles:2,themes:2,widths:[320,375,390,430],metrics,longTextPreserved:true}))
}finally{await browser.close();await new Promise(done=>server.close(done))}
