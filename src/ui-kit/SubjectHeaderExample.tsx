import {useState} from 'react'
import SubjectHeader from '@/components/SubjectHeader'
import StatusDetails from '@/components/StatusDetails'
import {GradeBadge} from '@/DayPage'
import type {DayTask} from '@/lib/dayStore'
/** Real header and controls; the transport only changes this example.
 * @see ../../docs/shared/design/ui-kit.md
 * @see ../../docs/shared/design/README.md#mobile-card-headings */
export default function SubjectHeaderExample(){
 const [parent,setParent]=useState(false),[required,setRequired]=useState(false),[expanded,setExpanded]=useState<Record<string,boolean>>({}),[status,setStatus]=useState<'ready'|'processing'|'waiting'|'complete'|'needs-fix'>('complete')
 return <section aria-label="Единая шапка предмета"><h3>Предметы: одинаковые места элементов</h3><p>Условные данные. Пояснение и переключатель родителя — у названия, отдельными кнопками. Измените состояние и раскройте карточку.</p>
  <div className="edu-kit-controls"><label>Роль<select value={parent?'parent':'student'} onChange={event=>setParent(event.target.value==='parent')}><option value="student">Ученик</option><option value="parent">Родитель</option></select></label><label>Статус<select value={status} onChange={event=>setStatus(event.target.value as typeof status)}><option value="ready">Не начато</option><option value="processing">Обновляем результат</option><option value="waiting">Ждёт проверки</option><option value="complete">Проверено</option><option value="needs-fix">Нужна правка</option></select></label></div>
  <div className="day-subject-list">{['Английский язык','Математика','Русский язык','Спецкурс по математике'].map((name,index)=>{
   const special=index===3,task={id:`header-${index}`,title:'Демонстрационное задание',optional:special,status:'unknown',kind:'written'} as DayTask
   return <section className={`day-subject${special?' has-numbered-sheet':''}${status==='complete'?' is-done':''}`} key={name}>
    <SubjectHeader name={name} expanded={Boolean(expanded[name])} onToggle={()=>setExpanded(current=>({...current,[name]:!current[name]}))} requirements={{name,tasks:[task],events:special&&required?[{id:'demo',taskId:task.id,action:'task-required',reviewCheckedAt:null,decidedAt:null}]:[],parent,ready:true,onChange:async next=>setRequired(next)}} metrics={!special&&<><StatusDetails className="day-subject-assignment-count" status={status} label={status==='complete'?'Все 3 задания проверены':status==='needs-fix'?'Нужна правка одного задания':status==='waiting'?'Ждёт проверки':status==='processing'?'Обновляем результат':'Не начато'} value={status==='complete'?'3 из 3':'0 из 3'}/><GradeBadge summary={{id:'demo',name,average:index===1?4:5,allFives:index!==1,watch:index===1}}/></>}/>
    {expanded[name]&&<div className="day-subject-content"><p>{special?'ДЗ-11: три задачи на движение':'Содержимое задания · пример'}</p></div>}
   </section>
  })}</div>
 </section>
}
