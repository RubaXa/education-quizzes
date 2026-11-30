import {expect,it} from 'vitest'
import {parentGuideEditErrors,guidePublication,parentGuideTask,stageGuidePublication} from './parent-guide-edit.mjs'
import {essayGuideFixture} from '../src/ui-kit/essayGuideFixture.ts'
it('addresses a numbered problem in its existing task without accepting a foreign id',()=>{
 const problem={id:'sheet-p1'},task={id:'sheet',problems:[problem]},page={subjects:[{tasks:[task]}]}
 expect(parentGuideTask(page,'sheet-p1')).toBe(problem)
 expect(parentGuideTask(page,'sheet')).toBe(task)
 expect(parentGuideTask(page,'other')).toBeUndefined()
})
it('does not invent sending actions when correcting a legacy guide without hint or reveal',()=>{
 const guide={kind:'structured-notes',presentation:'learning-route',pattern:'source-evidence',revision:1,stages:[{id:'s',title:'Проверка',expected:'Прежний текст.',source:{kind:'mesh',label:'МЭШ',ref:'s'}}]}
 const input={version:1,expectedGuideRevision:1,reason:'По просьбе семьи только сокращён текст пояснения.',guide:{...guide,revision:2,stages:[{...guide.stages[0],expected:'Короткое пояснение.'}]}}
 expect(parentGuideEditErrors({guide},input)).toEqual([])
 guide.stages[0].hintPreview='Сохранённая подсказка.'
 expect(parentGuideEditErrors({guide},input).join()).toContain('Первый уровень')
})
it('validates an essay addition within the same fenced guide, preserving stage identity',()=>{
 const stage={id:'composition',title:'Композиция',expected:'Начало, развитие и итог мысли.',source:{kind:'mesh',ref:'essay',label:'Учитель',excerpt:'Сочинение'},reviewLabels:['Композиция'],hintPreview:'Какая мысль связывает части?',revealPreview:'У каждой части своя функция.'}
 const guide={kind:'structured-notes',presentation:'learning-route',pattern:'source-units',revision:1,stages:[stage]}
 const input={version:1,expectedGuideRevision:1,sourceRevision:3,reason:'Родитель запросил возрастные ожидания и реальные примеры.',guide:{...guide,revision:2,essayGuide:structuredClone(essayGuideFixture)}}
 expect(parentGuideEditErrors({guide,sourceRevision:3},input)).toEqual([])
 input.guide.essayGuide.expectations.pop()
 expect(parentGuideEditErrors({guide,sourceRevision:3},input).join()).toContain('шесть')
})
it('replaces the entire published guide and clears stale optional sources while preserving edit history',async()=>{
 const deletion=Symbol('delete'),prior={guide:{revision:1,obsolete:'old'},guideEdits:[{guide:{revision:0}}],sourceResearch:{old:true},sourceRevision:2}
 const [data,options]=guidePublication({familyId:'synthetic',childId:'synthetic',taskId:'synthetic',guide:{revision:3},updatedAt:'now'},deletion)
 const after={...prior};for(const key of options.mergeFields){if(data[key]===deletion)delete after[key];else after[key]=data[key]}
 expect(after.guide).toEqual({revision:3});expect(after.guideEdits).toEqual(prior.guideEdits);expect(after.sourceResearch).toBeUndefined();expect(after.sourceRevision).toBeUndefined()
 const live={...prior}
 const ref={get:async()=>({exists:true,data:()=>live,updateTime:'before'})}
 const batch={update:(target,patch,precondition)=>{expect(target).toBe(ref);expect(precondition).toEqual({lastUpdateTime:'before'});for(const [key,value] of Object.entries(patch)){if(value===deletion)delete live[key];else live[key]=value}}}
 await stageGuidePublication({ref,batch,value:{guide:{revision:3},updatedAt:'now'},deleteField:deletion})
 expect(live.guide).toEqual({revision:3});expect(live.guideEdits).toEqual(prior.guideEdits)
 expect(live.sourceResearch).toBeUndefined();expect(live.sourceRevision).toBeUndefined()
})
it('fences a presentation-only edit without changing source, stage identity or checked work',()=>{
 const source={kind:'family',ref:'task',excerpt:'Точное условие',label:'Исходник'}
 const guide={kind:'structured-notes',presentation:'learning-route',pattern:'source-evidence',revision:3,stages:[{id:'evidence',source,reviewLabels:['Проверка']}]}
 const input={version:1,expectedGuideRevision:3,sourceRevision:6,reason:'Родитель попросил понятный структурированный путь.',guide:{...guide,revision:4,stages:[{...guide.stages[0],title:'Проверяем случаи',expected:'Общая сумма задаёт конечный перебор.',hintPreview:'Как ограничить сумму?',revealPreview:'Полный шаг показан в блоках.',blocks:[{kind:'text',text:'Все случаи должны быть учтены.'}]}]}}
 expect(parentGuideEditErrors({guide,sourceRevision:6},input)).toEqual([])
 input.guide.table=[['invalid nested array']]
 expect(parentGuideEditErrors({guide,sourceRevision:6},input).join()).toContain('Firestore')
 delete input.guide.table
 input.guide.deep=Array.from({length:19}).reduce(v=>({child:v}),{leaf:'too deep to archive'})
 expect(parentGuideEditErrors({guide,sourceRevision:6},input).join()).toContain('Firestore')
 delete input.guide.deep
 expect(parentGuideEditErrors({guide,sourceRevision:7},input).join()).toContain('Ревизия')
 input.guide.stages[0].id='new-stage';expect(parentGuideEditErrors({guide,sourceRevision:6},input).join()).toContain('ID')
})
