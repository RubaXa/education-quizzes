import { describe, expect, it } from 'vitest'
import { assignmentProgress, assignmentTitle, contextualAssignmentTitle } from './assignmentPresentation'

const geometry = { id: 'geometry', title: 'Геометрия: задачи 3, 4, 6 и 7' }
const ratios = { id: 'ratios', title: 'Пропорции: решить задания из файла' }

describe('отдельные назначения МЭШ внутри одного предмета', () => {
  it('не объявляет математику готовой по четырём проверенным номерам первого листа', () => {
    const progress = assignmentProgress([geometry, ratios], (task) => task.id === 'geometry'
      ? [{ state: 'done' }, { state: 'done' }, { state: 'done' }, { state: 'done' }]
      : [{ state: 'todo' }])
    expect(progress).toEqual({ total: 2, requiredTotal: 2, completed: 1, complete: false, multiple: true })
    expect(assignmentTitle(geometry, 0, 2)).toBe('Задание 1 · Геометрия: задачи 3, 4, 6 и 7')
    expect(assignmentTitle(ratios, 1, 2)).toBe('Задание 2 · Пропорции: решить задания из файла')
  })
  it('не вводит дополнительный номер при одном назначении', () => {
    expect(assignmentTitle(geometry, 0, 1)).toBe(geometry.title)
  })
  it('не закрывает лист по частично проверенным пунктам', () => {
    expect(assignmentProgress([ratios], () => [{ state: 'done' }, { state: 'checking' }]).complete).toBe(false)
  })
  it('не включает необязательную самопроверку в счётчик назначений', () => {
    expect(assignmentProgress([geometry, ratios], (task) => task.id === 'geometry' ? [{ state: 'done' }] : []))
      .toEqual({ total: 2, requiredTotal: 1, completed: 1, complete: true, multiple: true })
  })
})


describe('contextual task heading',()=>{
 it('removes only a delimited leading subject and keeps the teacher title untouched',()=>{
  const source='Спецкурс · ДЗ-11: три задачи на движение'
  expect(contextualAssignmentTitle(source,'Спецкурс по математике')).toBe('ДЗ-11: три задачи на движение')
  expect(source).toBe('Спецкурс · ДЗ-11: три задачи на движение')
  expect(contextualAssignmentTitle('Математика: дроби','Математика')).toBe('дроби')
  for(const title of ['Задачи по математике','Математика и логика','Математика','Повтори слово Спецкурс'])expect(contextualAssignmentTitle(title,'Математика')).toBe(title)
 })
})
