import { describe, expect, it } from 'vitest'
import { studentReviewProjection } from './review-projection.mjs'

describe('публичная проекция разбора', () => {
  it('keeps the authorized sheet in attempt history without forwarding historical keys or hints',()=>{
    const sheet={version:1,title:'Моя запись',blocks:[{id:'a',uploadId:'photo',location:'Строка 1',parts:[{text:'Моя запись'}]}]}
    const projected=studentReviewProjection({history:[{status:'partial',uploadIds:['photo'],studentFeedback:{title:'Первая проверка',focus:'PRIVATE',presentation:{version:1,sheet,details:[{label:'Не передавать старую подсказку',text:'PRIVATE'}]}},answerKey:'PRIVATE'}]})
    expect(projected.history[0].studentFeedback.presentation).toEqual({version:1,sheet});expect(JSON.stringify(projected)).not.toContain('PRIVATE')
  })
  it('preserves the source analysis without inventing a homework verdict or exposing a key', () => {
    const sourceAnalysis={requestId:'notes-1',topic:'Баллада',observed:'Виден заголовок',quality:'Записи читаются',limitation:'Самостоятельность неизвестна',nextStep:'Повтори записи',evidence:[]}
    const result=studentReviewProjection({taskId:'notes',purpose:'source-material',sourceAnalysis,answerKey:'private',assessmentBasis:{outcome:'met'}})
    expect(result.purpose).toBe('source-material')
    expect(result.sourceAnalysis).toEqual(sourceAnalysis)
    expect(result).not.toHaveProperty('status')
    expect(result).not.toHaveProperty('assessmentBasis')
    expect(result).not.toHaveProperty('answerKey')
  })
  it('оставляет статус и адресный вопрос, удаляя экспертный текст из текущей и старой попытки', () => {
    const result = studentReviewProjection({
      date: '2026-10-15', taskId: 'mesh-99', status: 'partial', checkedAt: 'now',
      summary: 'Экспертный вывод', nextStep: 'Готовый шаг', source: 'закрытый ключ',
      challengeReview: { initialConcern: 'Закрытая повторная сверка', creditableAlternative: 'Точный ответ' },
      studentFeedback: { title: 'Проверь ход', confirmed: 'Начало верно', focus: 'Пункт 3', question: 'Что следует из пункта 3?', expected: 'секрет' },
      mathReasoning: { answer: 'correct', argument: 'incomplete', observed: '10', minimumNeeded: 'Решение' },
      assessmentBasis: { outcome: 'not-met', requirement: 'экспертное ожидание', comparison: 'ключ', sources: [{ kind: 'official-key' }] },
      items: [{ label: 'План', status: 'partial', observed: '10', expected: '11', note: 'ответ' }],
      history: [{ status: 'needs-fix', summary: 'старый ответ', items: [{ note: 'ключ' }], studentFeedback: { title: 'Первая попытка', focus: 'секрет' } }],
    })
    expect(result.status).toBe('partial')
    expect(result.studentFeedback.question).toContain('пункта 3')
    expect(result).not.toHaveProperty('summary')
    expect(result).not.toHaveProperty('challengeReview')
    expect(result.mathReasoning).not.toHaveProperty('minimumNeeded')
    expect(result.assessmentBasis).not.toHaveProperty('comparison')
    expect(result.items[0]).toEqual({ label: 'План', status: 'partial' })
    expect(result.history[0]).toEqual({ status: 'needs-fix', studentFeedback: { title: 'Первая попытка' } })
  })

  it('передаёт только безопасную причину недостающего фото, без экспертного объяснения', () => {
    const result = studentReviewProjection({ date: '2026-10-15', taskId: 'mesh-218-223', status: 'cannot-assess',
      assessmentBasis: { outcome: 'unresolved', unresolvedReason: 'missing-evidence',
        limitation: 'Второй номер за кадром', requirement: 'Учитель назначил два номера' },
      studentFeedback: { title: '№ 218 проверен; № 223 не виден', confirmed: 'Первый номер виден',
        focus: 'Второй номер не виден', question: 'Покажи второй номер?' } })
    expect(result.assessmentBasis).toEqual({ outcome: 'unresolved', unresolvedReason: 'missing-evidence' })
    expect(result).not.toHaveProperty('summary')
  })
  it('показывает ребёнку только проверяемую цепочку по номеру без закрытого ключа', () => {
    const result = studentReviewProjection({ date: '2026-10-15', taskId: 'mesh-218-223', status: 'cannot-assess',
      requirementChecks: [{ id: 'mesh-223', action: 'Выписать олицетворения', meshExcerpt: 'Упр. 223: выписать средства выразительности',
        materialExcerpt: 'Найдите олицетворения', evidence: { state: 'outside-frame', uploadId: 'photo', observation: 'Запись за краем кадра', secret: 'ключ' },
        result: 'unknown', explanation: 'Покажи только этот номер', privateNote: 'ключ' }] })
    expect(result.requirementChecks[0]).toEqual({ id: 'mesh-223', action: 'Выписать олицетворения', meshExcerpt: 'Упр. 223: выписать средства выразительности',
      materialExcerpt: 'Найдите олицетворения', evidence: { state: 'outside-frame', uploadId: 'photo', observation: 'Запись за краем кадра' },
      result: 'unknown', explanation: 'Покажи только этот номер' })
    expect(JSON.stringify(result)).not.toContain('ключ')
  })
})

 it('keeps the public source observation for a received-material partial review',()=>{
  const workScope={kind:'received-material',requestId:'request',sourceRef:'request:request',scope:'Страница 29',observedContent:'Полученные ответы'}
  const sourceAnalysis={requestId:'request',topic:'Страница 29',observed:'Заполненные строки',limitation:'Полный объём неизвестен',nextStep:'Исправь отмеченные строки',quality:'Читается',evidence:[]}
  const publicView=studentReviewProjection({status:'partial',workScope,sourceAnalysis,answerKey:'private'})
  expect(publicView.workScope).toEqual(workScope);expect(publicView.sourceAnalysis).toEqual(sourceAnalysis);expect(publicView.answerKey).toBeUndefined()
 })
