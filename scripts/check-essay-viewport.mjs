/** @see ../docs/decisions/literature-essay-examples-2026-11-28.md */
/** Actual shared parent guide, pupil projection and production CSS; no Computer Use.
 * @see ../docs/modules/reviews/literature-essay-grade6.md#scenarios */
import {existsSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer,build} from 'vite'
import {chromium} from 'playwright'
import {studentReviewProjection} from '../storage/review-projection.mjs'

const root=resolve(import.meta.dirname,'..')
const vite=await createServer({root,server:{middlewareMode:true,hmr:false},appType:'custom'})
let parentHtml,pupilHtml
try{
 const [{default:ParentTaskGuide},{default:WorkReview},{scenarioData},{essayChecklistFixture}]=await Promise.all([
  vite.ssrLoadModule('/src/components/ParentTaskGuide.tsx'),vite.ssrLoadModule('/src/components/WorkReview.tsx'),vite.ssrLoadModule('/src/ui-kit/decisionScenarioFixtures.ts'),vite.ssrLoadModule('/src/ui-kit/essayGuideFixture.ts')])
 const {guide,task}=scenarioData('literature.writing')
 const review={id:'essay-demo',taskId:task.id,status:'partial',studentFeedback:{title:'Мысль уже есть',confirmed:'Начало и итог связаны.',focus:'Найди связь примера с мыслью.',question:'Что объясняет выбранный эпизод?',presentation:{version:1,checklist:essayChecklistFixture}}}
 parentHtml=renderToStaticMarkup(createElement(ParentTaskGuide,{guide,review}))
 pupilHtml=renderToStaticMarkup(createElement(WorkReview,{review:studentReviewProjection(review),uploads:[],parent:false}))
}finally{await vite.close()}
const built=await build({root,configFile:join(root,'vite.config.ts'),logLevel:'silent',build:{write:false}})
const outputs=(Array.isArray(built)?built:[built]).flatMap(result=>result.output)
const css=outputs.filter(asset=>asset.type==='asset'&&asset.fileName.endsWith('.css')).map(asset=>String(asset.source)).join('\n')
const executablePath=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p))
const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})})
const assert=(value,message)=>{if(!value)throw Error(message)}
const errors=[]
try{
 const page=await browser.newPage();page.on('pageerror',error=>errors.push(error.message))
 for(const width of [320,375,390,430,540])for(const theme of ['light','dark'])for(const parent of [true,false]){
  await page.setViewportSize({width,height:844})
  await page.setContent(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{margin:0;padding:8px}</style><main class="day-page ${theme==='dark'?'dark':''}"><article class="day-task">${parent?parentHtml:pupilHtml}</article></main>`)
  if(parent){
   const route=page.locator('.day-parent-guide');await route.locator(':scope > summary').click()
   const checks=page.locator('.day-essay-check')
   assert(await checks.count()===4,'Real checklist missing from the parent route')
   await checks.first().locator('summary').focus();await page.keyboard.press('Enter')
   assert(await checks.first().evaluate(el=>el.open),'Checklist keyboard disclosure failed')
   assert(await checks.first().locator('blockquote').count()===1,'Pupil fragment missing')
   for(const check of await checks.all()){
    assert(await check.locator('summary').evaluate(el=>el.getBoundingClientRect().height)>=44,'Small checklist touch target')
   }
   const examples=page.locator('.day-essay-examples')
   assert(!await examples.evaluate(el=>el.open),'Examples must start collapsed')
   await examples.locator(':scope > summary').focus();await page.keyboard.press('Enter')
   assert(await examples.evaluate(el=>el.open),'Keyboard disclosure failed')
   for(const detail of await examples.locator('.day-essay-example').all())await detail.locator(':scope > summary').click()
   assert(await examples.getByRole('link').count()===2,'Actual example sources missing')
   const targets=await examples.getByRole('link').evaluateAll(nodes=>nodes.map(a=>({height:a.getBoundingClientRect().height,display:getComputedStyle(a).display,minHeight:getComputedStyle(a).minHeight,token:getComputedStyle(a).getPropertyValue('--edu-touch-target')})))
   assert(targets.every(a=>a.height>=44),`Small source touch target: ${width}/${theme} ${JSON.stringify(targets)}`)
   assert(await page.locator('.day-essay-guide').evaluate(el=>el.scrollWidth<=el.clientWidth),'Essay guide overflow')
   if(width===390&&theme==='light'&&process.env.ESSAY_SCREENSHOT_DIR){mkdirSync(process.env.ESSAY_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:join(process.env.ESSAY_SCREENSHOT_DIR,'essay-parent-390.png'),fullPage:true})}
  }else{
   assert(await page.locator('.day-essay-guide').count()===0,'Private examples in pupil DOM')
   const checks=page.locator('.edu-review-check')
   assert(await checks.count()===4,'Pupil checklist absent')
   assert(await checks.first().locator('summary small').count()===0,'Repeated status subtitle')
   await checks.first().locator('summary').focus();await page.keyboard.press('Enter')
   assert(await checks.first().evaluate(el=>el.open),'Pupil keyboard disclosure failed')
   assert(await checks.first().locator('.edu-review-check-body > :first-child').evaluate(el=>el.tagName==='FIGURE'),'Fragment is not first')
   const heights=await checks.locator('summary').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height))
   assert(heights.every(h=>h>=44),'Pupil touch target too small')
   assert(!(await page.content()).includes('nsportal.ru'),'Private source fetched for pupil')
   assert(await page.getByText('Что объясняет выбранный эпизод?',{exact:true}).count()>0,'Current pupil question lost')
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'Page overflow')
 }
 assert(!errors.length,errors.join('\n'))
 console.log(JSON.stringify({essayRoles:true,productionCss:true,keyboardDisclosure:true,widths:[320,375,390,430,540],themes:2,privateExamplesAbsentForPupil:true,errors}))
}finally{await browser.close()}
