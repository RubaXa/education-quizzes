/** @see ../../docs/decisions/parent-review-pilot-2026-11-17.md */
import ParentReviewPilotExample from '@/ui-kit/ParentReviewPilotExample'
import SourceSimilarityExample from '@/ui-kit/SourceSimilarityExample'
/** @see ../../docs/modules/reviews/source-similarity.md */
import WrittenReviewSheetExample from '@/ui-kit/WrittenReviewSheetExample'
/** @see ../../docs/decisions/quiz-review-dialogue-2026-11-17.md */
import QuizReviewDialogueExample from '@/ui-kit/QuizReviewDialogueExample'
import ReviewConversationExample from '@/ui-kit/ReviewConversationExample'
/** @see ../../docs/decisions/program-explanation-2026-11-01.md */
/** @see ../../docs/decisions/review-readability-repair-2026-10-31.md */
/** @see ../../docs/decisions/compact-review-rollout-2026-10-31.md */
/** @see ../../docs/shared/design/compact-review.md#showcase */
/** @see ../../docs/decisions/compact-review-ui-kit-2026-10-31.md */
import {studentReviewProjection} from '../../storage/review-projection.mjs'
import {reviewStepExamples} from '@/lib/reviewStepExamples'
import type {DayWorkReview} from '@/lib/dayStore'
import { useState } from 'react'
import WorkReview from './WorkReview'
import TaskDisclosure from './TaskDisclosure'
import QuizResultCard from './QuizResultCard'
import ParentTaskGuide from './ParentTaskGuide'
import {solutionGuideExample,solutionVisualExamples} from '@/lib/solutionExamples'
import SolutionBlocks from './SolutionBlocks'
import { reviewBriefExamples, reviewBriefUncertain, reviewBriefVerified,reviewBriefWorkExample,reviewBriefLegacy,reviewBriefPhoneExample,reviewBriefPhoneUploads } from '@/lib/reviewBriefExamples'

export default function ReviewBriefShowcase() {
  const [example, setExample] = useState(0)
  const [state, setState] = useState<'revise' | 'verified' | 'uncertain'|'legacy'|'phone'>('revise')
  const [parent,setParent]=useState(false)
  const examples=[...reviewBriefExamples,...reviewStepExamples]
  const data = state === 'verified' ? reviewBriefVerified : state === 'uncertain' ? reviewBriefUncertain : examples[example].data
  const review=state==='legacy'?reviewBriefLegacy:state==='phone'?reviewBriefPhoneExample:reviewBriefWorkExample(data)
  return <section aria-label="Компактный разбор">
    <h2>Компактный разбор</h2>
    <p>Условные данные. Те же компоненты показывают разбор на странице дня, в практике и после теста.</p>
    <div className="edu-kit-presets" aria-label="Предмет в примере">{examples.map((item, index) => <button type="button" key={item.name} aria-pressed={example === index} onClick={() => { setExample(index); setState('revise') }}>{item.name}</button>)}</div>
    <div className="edu-kit-presets" aria-label="Состояние разбора">{([['revise', 'Есть правка'], ['verified', 'Зачтено'], ['uncertain', 'Неясно'],['legacy','Старая подробная запись'],['phone','Три строки · iPhone']] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={state === value} onClick={() => setState(value)}>{label}</button>)}</div>
    <div className="edu-kit-presets" aria-label="Роль в примере"><button type="button" aria-pressed={!parent} onClick={()=>setParent(false)}>Ученик</button><button type="button" aria-pressed={parent} onClick={()=>setParent(true)}>Родитель</button></div>
    <div style={{ maxWidth: 390 }}>{state==='phone'?<TaskDisclosure className="day-task" title="Математика · № 1" status="Нужна правка" statusIcon="needs-fix" statusLabel="Нужна правка"><WorkReview parent={parent} review={parent?review:studentReviewProjection(review as unknown as Record<string,unknown>) as unknown as DayWorkReview} uploads={reviewBriefPhoneUploads} /></TaskDisclosure>:<WorkReview parent={parent} review={parent?review:studentReviewProjection(review as unknown as Record<string,unknown>) as unknown as DayWorkReview} uploads={[]} />}</div>
    <p>Запись, короткое подтверждение и один вопрос. Подробности — по нажатию.</p>
    {parent&&<><h3>Полный путь: метод и случаи</h3><p>Условные данные. Тот же родительский компонент, формулы и выбор случая; действий с семейными данными нет.</p><div style={{maxWidth:390}}><ParentTaskGuide guide={solutionGuideExample}/></div>
    <details style={{maxWidth:390}}><summary>Другие модели: сетка и граф</summary><SolutionBlocks blocks={solutionVisualExamples}/></details></>}
    <ReviewConversationExample/>
    <WrittenReviewSheetExample/>
    <QuizReviewDialogueExample/>
    <ParentReviewPilotExample/>
    {parent&&<SourceSimilarityExample/>}
    <h3>Разбор вопроса теста</h3><div style={{maxWidth:390}}><QuizResultCard index={0} result={{question:{id:'demo-question',kind:'short',prompt:'Назови единицу измерения длины.',points:1},answer:'минуты',points:0,guidance:{observation:'В ответе названа единица времени.',question:'Какую величину нужно измерить по условию?',source:{title:'Условный учебный источник',edition:'Пример UI Kit',section:'Величины',pages:'Условная страница',locator:'Таблица единиц'}}}} /></div>
    <h3>Программирование: объяснение ошибки</h3><div style={{maxWidth:390}}><QuizResultCard index={0} result={{question:{id:'demo-python',kind:'number',prompt:'Что выведет программа?',code:'n = 4\nx = 0\nwhile x > 0:\n    n += 1\nprint(n)',points:1},answer:'5',points:0,guidance:{mode:'program-explanation',observation:'while проверяет условие до первого прохода.',reason:'0 > 0 ложно: тело не запускается, n остаётся 4. Ответ 5 потребовал бы лишнего прохода.',source:{title:'Python Tutorial',edition:'Python 3',section:'while',pages:'Онлайн',locator:'Условный авторский пример',url:'https://docs.python.org/3/reference/compound_stmts.html#the-while-statement'},presentation:{version:1,visual:{kind:'comparison',label:'Ход выполнения',columns:['Что выполняется','n'],rows:[{cells:['Начало','4']},{cells:['0 > 0 → нет','4']},{cells:['Выход; print(n)','4']}]},details:[{label:'Как читать while',text:'Сначала условие, затем тело и возврат к условию. Если первая проверка ложна, тело не выполняется ни разу. Отступы показывают, какие строки принадлежат циклу.'}]}}}}/></div>
  </section>
}
