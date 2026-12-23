/** @see ../docs/decisions/canonical-evidence-and-learning-2026-11-17.md */
/** @see ../docs/decisions/parent-review-pilot-2026-11-17.md */
/** @see ../docs/decisions/adaptive-review-modes-2026-11-17.md */
import {subjectDecisionProfiles} from '../sync/subject-decisions.mjs'
import {presentationContractForRule,sourceRequestLayout,supportsSourceRequest} from '../packages/education-presentation/task-presentation.mjs'
/** Stable graph identity shared by the operator plan, real task frames and UI Kit.
 * @see ../docs/modules/reviews/criteria-and-knowledge.md#scenarios */
const decisionRef='docs/decisions/criteria-knowledge-ui-kit-2026-11-16.md'
const parentRef='docs/decisions/parent-review-pilot-2026-11-17.md'
const adaptiveRef='docs/decisions/adaptive-review-modes-2026-11-17.md'
const preparationRef='docs/decisions/three-day-assessment-preparation-2026-11-17.md'
const node=(id,label,actor,specRef,ref=decisionRef)=>({id,label,actor,specRef,decisionRef:ref})
export const decisionNodes=[
 node('source.mesh','Запись МЭШ','code','docs/modules/school-diary/README.md'),
 node('source.upload','Загруженный материал','code','docs/modules/materials/README.md'),
 node('source.parent','Контекст родителя','agent','docs/modules/synchronization/subject-decision-graph.md#inputs'),
 node('source.identity','Владелец и ревизия','code','docs/shared/data/firestore.md'),
 node('source.criteria','Полные условия и критерии','agent+gate','docs/modules/reviews/criteria-and-knowledge.md#criteria'),
 node('learner.recurrence','Повторная ошибка и адресная тренировка','agent+gate','docs/modules/reviews/criteria-and-knowledge.md#knowledge'),
 node('learner.evidence','Свидетельства навыков','code','docs/modules/reviews/criteria-and-knowledge.md#knowledge'),
 node('source.obligation','Какое действие прямо назначено?','agent+gate','docs/modules/synchronization/subject-decision-graph.md#teacher-obligation'),
 node('source.context','Служебные сведения без учебной обязанности','code','docs/modules/synchronization/subject-decision-graph.md#teacher-obligation'),
 node('subject.choose','Выбор предметного действия','agent+code','docs/modules/synchronization/subject-decision-graph.md#subjects'),
 node('artifact.units','Единицы задания по оригиналу','agent+gate','docs/modules/assignments/source-units.md','docs/decisions/source-bound-assignment-units-2026-11-19.md'),
 node('artifact.source-request','Запрос недостающего материала','code+gate','docs/modules/materials/material-clarification.md#request-presentation','docs/decisions/flat-assignment-composition-2026-11-29.md'),
 node('artifact.prepare','Нужный учебный продукт','agent+gate','docs/modules/reviews/card-generation-policy.md'),
 node('assessment.preparation','За три дня: материал учителя или курс и исследование','code+agent','docs/modules/assignments/deadline-control.md#control-preparation',preparationRef),
 node('view.role','Проекции ученика и родителя','code','docs/modules/reviews/subject-card-viewmodel.md'),
 node('view.parent-review','Полный ответ и разбор родителю','agent+gate','docs/modules/reviews/parent-review.md#roles',parentRef),
 node('view.student-support','Подсказка и текущий шаг ребёнку','agent+gate','docs/modules/reviews/parent-review.md#roles',parentRef),
 node('view.component','Общая карточка и UI Kit','code','docs/shared/design/ui-kit.md'),
 node('publish','Запись и обратное чтение','code','docs/services/operator-cli/README.md'),
 node('learner.context','Что уточнил ребёнок','agent+gate','docs/shared/design/student-review-step.md#assignment-clarification',adaptiveRef),
 node('family.requirement','Обязательность в семейном плане','parent+code','docs/shared/design/student-review-step.md#assignment-clarification',adaptiveRef),
 node('review.support','Режим помощи по проверенному ответу','agent+gate','docs/shared/design/student-review-step.md#adaptive-support',adaptiveRef),
 node('review','Проверка ответа','agent+gate','docs/modules/reviews/review-criteria-provenance.md'),
 node('knowledge','Запись нового наблюдения','code','docs/modules/reviews/criteria-and-knowledge.md#knowledge'),
 ...Object.entries(subjectDecisionProfiles).flatMap(([subject,p])=>p.rules.map(r=>({...r,id:r.nodeId,label:r.when,subject,actor:r.executor})))
]
const edge=(id,from,to,label,specRef,ref=decisionRef)=>({id,from,to,label,specRef,decisionRef:ref})
export const decisionEdges=[
 edge('prepare:source-request','artifact.prepare','artifact.source-request','Не хватает подтверждённого источника; запросить файл','docs/modules/materials/material-clarification.md#request-presentation','docs/decisions/flat-assignment-composition-2026-11-29.md'),
 edge('source-request:role','artifact.source-request','view.role','Одна инструкция, загрузчик и закрытые источники','docs/modules/materials/material-clarification.md#request-presentation','docs/decisions/flat-assignment-composition-2026-11-29.md'),
 edge('prepare:units','artifact.prepare','artifact.units','Выделить упражнения, главы или вопросы оригинала','docs/modules/assignments/source-units.md','docs/decisions/source-bound-assignment-units-2026-11-19.md'),
 edge('units:role','artifact.units','view.role','Одна поверхность: источник, действия и ролевой путь единицы','docs/modules/assignments/source-units.md','docs/decisions/flat-assignment-composition-2026-11-29.md'),
 edge('assessment:stage','review','view.component','Результат назначенного теста подтверждает связанный этап','docs/modules/school-diary/day-page.md#stage-assessments','docs/decisions/stage-assessment-evidence-2026-11-18.md'),
 ...['mesh','upload','parent'].map(source=>edge(`input:${source}`,`source.${source}`,'source.identity','Сопоставить назначение','docs/modules/synchronization/subject-decision-graph.md#inputs')),
 edge('identity:criteria','source.identity','source.criteria','Разобрать полный источник','docs/modules/reviews/criteria-and-knowledge.md#criteria'),
 edge('criteria:choose','source.criteria','source.obligation','Отделить назначение от служебных сведений','docs/modules/synchronization/subject-decision-graph.md#subjects'),
 edge('obligation:choose','source.obligation','subject.choose','Есть прямое назначение: выбрать действие','docs/modules/synchronization/subject-decision-graph.md#teacher-obligation'),
 edge('obligation:context','source.obligation','source.context','Только счётчик или метаданные: не создавать долг','docs/modules/synchronization/subject-decision-graph.md#teacher-obligation'),
 edge('evidence:recurrence','learner.evidence','learner.recurrence','Сопоставить подтверждённые ошибки разных работ','docs/modules/reviews/criteria-and-knowledge.md#knowledge'),
 edge('recurrence:prepare','learner.recurrence','artifact.prepare','Новая самостоятельная тренировка и критерии','docs/modules/reviews/criteria-and-knowledge.md#knowledge'),
 edge('obligation:preparation','source.obligation','assessment.preparation','Объявлена контрольная или самостоятельная: T−3','docs/modules/assignments/deadline-control.md#control-preparation',preparationRef),
 edge('preparation:teacher','assessment.preparation','artifact.prepare','Есть материалы учителя: проверить полный объём','docs/modules/assignments/deadline-control.md#control-preparation',preparationRef),
 edge('preparation:course','assessment.preparation','artifact.prepare','Нет точного варианта: курс ребёнка и исследование похожих работ','docs/modules/assignments/deadline-control.md#control-preparation',preparationRef),
 edge('evidence:choose','learner.evidence','subject.choose','Учесть прежние результаты и помощь','docs/modules/reviews/criteria-and-knowledge.md#knowledge'),
 ...Object.values(subjectDecisionProfiles).flatMap(p=>p.rules.flatMap(r=>[edge(r.edgeIds[0],'subject.choose',r.nodeId,r.when,r.specRef),edge(r.edgeIds[1],r.nodeId,'artifact.prepare',r.product,r.specRef)])),
 edge('component:context','view.component','learner.context','Получить ответ или уточнение','docs/shared/design/student-review-step.md#assignment-clarification',adaptiveRef),
 edge('family:component','family.requirement','view.component','Показать сохранённый семейный выбор без изменения оценки','docs/shared/design/student-review-step.md#assignment-clarification',adaptiveRef),
 edge('context:clarification','learner.context','review.support','Понять ответ и сверить источник','docs/shared/design/student-review-step.md#assignment-clarification',adaptiveRef),
 edge('clarification:family','review.support','family.requirement','Неразрешённое противоречие: решение родителя','docs/shared/design/student-review-step.md#assignment-clarification',adaptiveRef),
 edge('review:corrections','review','view.role','Все найденные правки сразу обеим ролям; помощь отдельно','docs/shared/design/compact-review.md#complete-corrections','docs/decisions/complete-review-corrections-2026-12-03.md'),
 edge('review:support','review','review.support','Ответ, затруднение или уточнение','docs/shared/design/student-review-step.md#adaptive-support',adaptiveRef),
 edge('support:component','review.support','view.component','Одна поверхность: запись → подтверждение → вопрос; одно «Подробнее», оригиналы отдельно','docs/shared/design/student-review-step.md#adaptive-support',adaptiveRef),
 edge('role:parent','view.role','view.parent-review','Родитель: ответ, отличие и полный ход','docs/modules/reviews/parent-review.md#graph',parentRef),
 edge('role:student','view.role','view.student-support','Ученик: безопасная опора и один шаг','docs/modules/reviews/parent-review.md#graph',parentRef),
 edge('parent:component','view.parent-review','view.component','Полная родительская композиция','docs/modules/reviews/parent-review.md#graph',parentRef),
 edge('student:component','view.student-support','view.component','Ученическая композиция без ключа','docs/modules/reviews/parent-review.md#graph',parentRef),
 ...[['view.component','publish'],['publish','review'],['review','knowledge'],['knowledge','learner.evidence']].map(([from,to])=>edge(`${from}:${to}`,from,to,'Проверенный переход',decisionNodes.find(n=>n.id===to).specRef))
]

/** Bind every graph element to real compositions; shared steps retain the selected subject.
 * Technical steps have no independent family screen: the inspector names their observable consequence.
 * @see ../docs/modules/reviews/criteria-and-knowledge.md#scenarios */
const rules=Object.values(subjectDecisionProfiles).flatMap(profile=>profile.rules)
const ruleIds=rules.map(rule=>rule.id)
const productContractIds=[...new Set(rules.map(rule=>presentationContractForRule(rule).id))]
const technicalNotes={
 'source.context':'Отдельной семейной карточки нет. Учебного долга нет. Счётчик материалов помогает оператору найти источник, но не требует от ребёнка выполнения или загрузки результата.',
 'source.identity':'Отдельной семейной карточки нет. Сопоставление определяет, к какому назначению относятся оригинал и работа.',
 'learner.recurrence':'Отдельной семейной карточки нет. Агент объясняет повторение родителю и готовит обычный адресный тест по двум источникам; создание не доказывает освоение.',
 'learner.evidence':'Отдельной семейной карточки нет. Подтверждённые результаты влияют на следующий вопрос и объём помощи.',
 publish:'Отдельной семейной карточки нет. Результат виден в опубликованной карточке обеих ролей после обратного чтения.',
 knowledge:'Отдельной семейной карточки нет. Новое наблюдение сохраняется отдельно от зачёта и учитывается при следующей подготовке.',
}
function bind(item,rule,scope,technicalNote){
 item.uiScenarioIds=rule?[rule.id]:scope==='source-request'?rules.filter(supportsSourceRequest).map(rule=>rule.id):[...ruleIds]
 if(rule)item.uiScenarioId=rule.id
 item.presentationScope=scope
 item.presentationContractIds=scope==='source-request'?['source-request']:scope==='units'?['assignment-units']:scope==='parent-review'?['parent-review']:scope==='student-support'?['review-result']:scope==='source'?['source-context']:scope==='result'?['review-result']:scope==='clarification'?['assignment-clarification']:rule?[presentationContractForRule(rule).id]:[...productContractIds]
 if(['parent-review','student-support'].includes(scope))item.uiScenarioId='literature.reading'
 item.technical=Boolean(technicalNote)
 if(technicalNote)item.presentationNote=technicalNote
}
const commonNodeScopes={
 'source.mesh':'source','source.upload':'source','source.parent':'source','source.identity':'source','source.criteria':'source','source.obligation':'source','source.context':'source',
 'learner.recurrence':'context','learner.evidence':'result','subject.choose':'context','artifact.prepare':'context','artifact.source-request':'source-request','artifact.units':'units','assessment.preparation':'context','view.role':'context','view.component':'context',
 'view.parent-review':'parent-review','view.student-support':'student-support',
 'learner.context':'clarification','family.requirement':'clarification','review.support':'result',publish:'context',review:'result',knowledge:'result',
}
const commonEdgeScopes={
 'review:corrections':'result',
 'prepare:units':'units','units:role':'units','prepare:source-request':'source-request','source-request:role':'source-request',
 'assessment:stage':'context',
 'input:mesh':'source','input:upload':'source','input:parent':'source','identity:criteria':'source',
 'obligation:preparation':'context','preparation:teacher':'context','preparation:course':'context',
 'evidence:recurrence':'result','recurrence:prepare':'context','criteria:choose':'source','obligation:choose':'context','obligation:context':'source','evidence:choose':'result','role:parent':'parent-review','role:student':'student-support','parent:component':'parent-review','student:component':'student-support',
 'component:context':'clarification','family:component':'clarification','context:clarification':'clarification','clarification:family':'clarification','review:support':'result','support:component':'result','view.component:publish':'context','publish:review':'context','review:knowledge':'result','knowledge:learner.evidence':'result',
}
/** New common graph elements require an explicit binding, never an inferred generic card. */
export function decisionCommonScope(kind,id){
 const scopes=kind==='node'?commonNodeScopes:kind==='edge'?commonEdgeScopes:undefined
 if(!scopes||!Object.hasOwn(scopes,id))throw Error(`Нет утверждённого макета общего элемента ${kind}:${id}.`)
 return scopes[id]
}
for(const item of decisionNodes){
 const rule=rules.find(rule=>rule.nodeId===item.id)
 bind(item,rule,rule?'rule':decisionCommonScope('node',item.id),technicalNotes[item.id])
}
for(const item of decisionEdges){
 const rule=rules.find(rule=>rule.edgeIds.includes(item.id))
 bind(item,rule,rule?'rule':decisionCommonScope('edge',item.id),item.to==='knowledge'||item.to==='learner.evidence'?technicalNotes.knowledge:item.to==='publish'?technicalNotes.publish:undefined)
}
export function decisionPresentationBinding(itemId,scenarioId){
 const item=[...decisionNodes,...decisionEdges].find(item=>item.id===itemId)
 if(!item)return undefined
 const rule=rules.find(rule=>rule.id===scenarioId)
 if(!rule||!item.uiScenarioIds.includes(rule.id))return undefined
 const contractIds=item.presentationScope==='source-request'?['source-request']:item.presentationScope==='units'?['assignment-units']:item.presentationScope==='parent-review'?['parent-review']:item.presentationScope==='student-support'?['review-result']:item.presentationScope==='source'?['source-context']:item.presentationScope==='result'?['review-result']:item.presentationScope==='clarification'?['assignment-clarification']:[presentationContractForRule(rule).id]
 return {item,uiScenarioId:rule.id,contractIds,technical:item.technical,note:item.presentationNote}
}

/** Exact source-request presentation receipt; current layout identity is code-owned. */
export function sourceRequestGraphBinding(){
 return {contractId:sourceRequestLayout.contractId,version:sourceRequestLayout.version,component:sourceRequestLayout.component,uploadComponent:sourceRequestLayout.uploadComponent,
  artifactKind:sourceRequestLayout.artifactKind,uploadLabel:sourceRequestLayout.uploadLabel,
  nodes:['artifact.source-request','view.role'],edges:['prepare:source-request','source-request:role']}
}
