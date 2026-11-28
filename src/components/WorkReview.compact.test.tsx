import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import WorkReview from './WorkReview'
import type { DayWorkReview } from '@/lib/dayStore'
import { workReviewBrief } from '@/lib/workReviewBrief'

describe('shared compact review', () => {
  it.each([false,true])('uses one flat section with short findings and optional explanation, parent=%s',parent=>{
    const r:DayWorkReview={id:'phone',taskId:'t',status:'needs-fix',studentFeedback:{title:'Проверим деление',confirmed:'Обе разности верны.',focus:'Проверь частное.',bridge:'Проверь обратным умножением.',question:'Какое частное получится?',presentation:{version:1,sheet:{version:1,title:'Фрагмент',blocks:[{id:'line',uploadId:'u',location:'Середина фото',parts:[{text:'35 : 7 = 3'}]}]}}}}
    const html=renderToStaticMarkup(<WorkReview parent={parent} uploads={[]} review={r}/> )
    expect(html).toContain('edu-review-flat')
    expect(html).toContain('edu-written-inline')
    expect(html).not.toContain('<strong>Проверка работы</strong>')
    expect(html).not.toContain('<h4>Фрагмент</h4>')
    expect(html).not.toContain('class="edu-review-copy edu-review-focus"')
    expect(html).toContain('Подсказка')
    expect(html.indexOf('35 : 7 = 3')).toBeLessThan(html.indexOf('Обе разности верны.'))
    expect(html).toContain('Какое частное получится?')
    expect(html).toContain('Проверь обратным умножением.')
  })
  it('uses an existing safe observation when a legacy feedback has no sheet or steps',()=>{
    const data=workReviewBrief({id:'r',taskId:'t',status:'partial',items:[{label:'Запись',status:'partial',observed:'35 : 7 = 3'}],studentFeedback:{title:'Деление',confirmed:'Разности верны.',focus:'Проверь частное.',question:'Какое частное получится?'}})
    expect(data.response).toEqual({label:'В работе',value:'35 : 7 = 3'})
  })
  it.each([false,true])('keeps a legacy observation before its finding, parent=%s',parent=>{
    const html=renderToStaticMarkup(<WorkReview parent={parent} uploads={[]} review={{id:'legacy',taskId:'legacy',status:'verified',summary:'Ответ и ход верны.',items:[{label:'Деление',status:'correct',observed:'35 : 7 = 5'}]}}/>)
    expect(html.indexOf('35 : 7 = 5')).toBeLessThan(html.indexOf('Ответ и ход верны.'))
    expect(html.match(/35 : 7 = 5/g)).toHaveLength(1)
  })
  it('keeps a legacy wall of explanation available without placing it before the next question', () => {
    const long = 'Одна цифра и сумма нескольких цифр имеют разные ограничения. '.repeat(8)
    const data = workReviewBrief({id:'legacy',taskId:'legacy',status:'partial',studentFeedback:{title:'Проверь набор целиком',confirmed:'Один способ зачтён.',focus:long,question:'Чему равна общая сумма?'}})
    expect(data.focus).toBeUndefined()
    expect(data.details?.some(detail=>detail.text===long.trim())).toBe(true)
    expect(data.question).toBe('Чему равна общая сумма?')
  })
  const review: DayWorkReview = { id: 'review', taskId: 'task', status: 'partial', uploadIds: ['photo'],
    studentFeedback: { title: 'Проверь третий случай', confirmed: 'Два найденных ответа зачтены.',
      focus: 'В двух пунктах перепутаны объяснения.', question: 'Что следует из роли каждого?',
      steps: [{ stageId: 'roles', uploadId: 'photo', location: 'пункт 3', observation: 'Первая запись ученика.', explanation: 'Проверь истинность фразы по роли жителя.', status: 'partial' }] },
    history: [{ status: 'partial', studentFeedback: { title: 'Прежняя попытка', confirmed: 'Начало верно.', focus: 'Прежнее замечание.', question: 'Прежний вопрос.' } }] }
  it.each([false, true])('keeps the written observation before its dialogue and explanations separate, parent=%s', parent => {
    const html = renderToStaticMarkup(<WorkReview review={review} uploads={[]} parent={parent} />)
    expect(html).toContain('edu-review-brief')
    expect(html.indexOf('Первая запись ученика.')).toBeLessThan(html.indexOf('Что следует из роли каждого?'))
    expect(html).toContain('Распознанные фрагменты')
    expect(html.match(/class="edu-review-copy edu-review-question"/g)).toHaveLength(1)
    expect(html).toContain('edu-review-detail')
    expect(html).toContain('Предыдущие попытки')
    expect(html).not.toContain('class="day-work-review-feedback"')
  })
  it('keeps receiving a new file separate from the earlier review and parent completion', () => {
    const html=renderToStaticMarkup(<WorkReview review={review} uploads={[{id:'pending',taskId:'task',status:'pending'}]} accepted parent />)
    expect(html).toContain('Предыдущая проверка')
    expect(html).toContain('Засчитано родителем')
    expect(html).not.toContain('Что следует из роли каждого?')
  })
})
