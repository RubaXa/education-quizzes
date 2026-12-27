/* @see ../../docs/decisions/telegram-result-blocks-2026-11-07.md */
/* @see ../../docs/decisions/telegram-compact-digest-2026-10-18.md */
import { gradeContext } from '../../packages/education-presentation/grade-notification.mjs'
import { Fragment, useMemo, useState } from 'react'
import { getNotificationDigestPresentation, NOTIFICATION_EXAMPLES } from '../../packages/education-presentation/notification.mjs'
import type { NotificationEvent } from '../../packages/education-presentation/notification.mjs'
import './TelegramNotificationPreview.css'

/** @see ../../docs/shared/design/telegram.md#компактная-сводка */
type ContentMode = 'short' | 'long' | 'no-context'
const longText = 'Проверить и решить задания по теме «Сложение многозначных чисел с переходом через разряд» — № 12, 13 и 14 на странице 128; записать решение в тетрадь и проверить вычисления обратным действием.'
const demoWorkRef = { kind: 'day-task' as const, id: 'a'.repeat(64) }

function linkedHistoryEvents(): NotificationEvent[] {
  const fields = { childName: 'Ученик А', subject: 'Спецкурс', title: '№1 · Книги на полках', occurredLabel: 'Задание к 2026-10-22' }
  return [
    { eventType: 'upload.confirmed', source: 'demo', workRef: demoWorkRef, fields },
    { eventType: 'review.changed', source: 'demo', workRef: demoWorkRef, fields: { ...fields, status: 'needs-fix', previousStatus: 'waiting', nextStep: 'Не объяснён второй случай.' } },
    { eventType: 'review.changed', source: 'demo', workRef: demoWorkRef, fields: { ...fields, status: 'verified', previousStatus: 'needs-fix', nextStep: 'Объяснение добавлено. Замечание снято.' } },
  ]
}

function demoEvents(exampleId: string, mode: ContentMode): NotificationEvent[] {
  if (mode === 'no-context') return [{
    eventType: 'review.changed', source: 'demo', fields: { childName: 'Ученик А', subject: 'Математика', status: 'needs-fix' },
  }]
  const example = NOTIFICATION_EXAMPLES.find(item => item.id === exampleId) ?? NOTIFICATION_EXAMPLES[0]
  if (exampleId === 'review') {
    const common = {
      childName: mode === 'long' ? 'Александр Иванов — демонстрационное имя с длинной подписью' : 'Ученик А',
      subject: mode === 'long' ? 'Математика: многозначные числа и действия с величинами' : 'Спецкурс',
      occurredLabel: 'Задание к 2026-10-22',
    }
    const titles = ['№1 · Этажи соседей', '№3 · Цифровые часы', '№4 · Блины']
    return titles.map((sampleTitle, index) => ({
      eventType: 'review.changed', source: 'demo', workRef: index === 1 ? demoWorkRef : { ...demoWorkRef, id: String(index + 1).padStart(64, '0') },
      fields: { ...common, title: mode === 'long' ? `№${index + 1} · ${longText}` : sampleTitle,
        status: index === 2 ? 'verified' : 'needs-fix', answerResult: index === 0 ? 'incorrect' : 'correct', argumentResult: index === 1 ? 'incomplete' : 'sufficient', ...(index === 0 ? { confirmed: 'Вычисления верные.', focus: 'Перепутаны этажи и пролёты.' } : index === 1 ? { focus: 'Не объяснён второй случай.' } : { confirmed: 'Ответ и ход решения верные.' }) },
    }))
  }
  const fields: Record<string, unknown> = { ...example.event.fields, childName: 'Ученик А', subject: 'Математика' }
  if (exampleId === 'grade' && mode === 'short') {
    // Three earlier marks with weights 4, 3 and 3 give 46/10. The pair adds 9/2.
    const marks = [4, 5, 5, 4, 5].map((value, i) => ({
      id: i + 1, value, weight: [4, 3, 3, 1, 1][i], date: i < 3 ? '2026-11-30' : '2026-12-03',
    }))
    const context = gradeContext({ start: '2026-11-23', count: marks.length, average: '4.58', marks }, '2026-12-03T09:00:00Z')
    return marks.slice(-2).map(mark => ({
      ...example.event, source: 'demo', scopeKey: 'a'.repeat(64), eventId: `demo-grade-${mark.id}`,
      fields: { ...fields, subject: 'Русский язык', title: 'Сочинение', value: String(mark.value),
        occurredLabel: mark.date, previousAverage: '4.60', gradeContext: JSON.stringify(context) },
    }))
  }
  if (mode === 'long') {
    fields.childName = 'Александр Иванов — демонстрационное имя с длинной подписью'
    fields.subject = 'Математика: многозначные числа и действия с величинами'
    fields.title = longText
    fields.occurredLabel = 'Задание к 2026-10-22'
  }
  return [{ ...example.event, source: 'demo', fields }]
}

export default function TelegramNotificationPreview() {
  const [exampleId, setExampleId] = useState('review')
  const [contentMode, setContentMode] = useState<ContentMode>('short')
  const digest = useMemo(() => getNotificationDigestPresentation(demoEvents(exampleId, contentMode)), [contentMode, exampleId])
  const history = exampleId === 'review' ? linkedHistoryEvents().map((event, index, events) => {
    const current = getNotificationDigestPresentation([event])?.entries[0]
    const previous = index > 0 ? getNotificationDigestPresentation([events[index - 1]])?.entries[0] : null
    const reply = previous ? `${previous.title ?? 'Работа'} · ${previous.detail ?? previous.status?.label ?? 'Фото получено'}` : null
    return { text: current?.text ?? '', time: ['14:10', '14:18', '14:42'][index], reply }
  }) : []

  return <section aria-labelledby="telegram-preview-title" className="edu-telegram-kit">
    <h2 id="telegram-preview-title">Telegram-уведомления</h2>
    <p>Пример использует ту же компактную модель, что и production-сообщение.</p>
    <div className="edu-telegram-controls">
      <label>Шаблон<select aria-label="Шаблон уведомления" value={exampleId} onChange={event => setExampleId(event.target.value)}>
        {NOTIFICATION_EXAMPLES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
      <label>Содержание<select aria-label="Содержание уведомления" value={contentMode} onChange={event => setContentMode(event.target.value as ContentMode)}>
        <option value="short">Короткое</option><option value="long">Длинное</option><option value="no-context">Без контекста</option>
      </select></label>
    </div>
    <div className="edu-telegram-stage">
      {digest?.text ? <>
        <article className="edu-telegram-message" aria-label={`Предпросмотр сводки: ${digest.childName ?? ''}`}>
          <div className="edu-telegram-message-text"><strong className="edu-telegram-message-header">{digest.header}</strong>{digest.context && <>{'\n'}<span className="edu-telegram-message-context">{digest.context}</span></>}{'\n'}{digest.entries.map((entry, index) => <Fragment key={index}>{index > 0 && '\n'}{entry.blockTitle ? <blockquote className="edu-telegram-work"><strong>{entry.blockTitle}</strong>{'\n'}{entry.text.slice(entry.blockTitle.length + 1)}</blockquote> : <p>{entry.text}</p>}</Fragment>)}</div>
        </article>
        {history.length > 0 && <div className="edu-telegram-history" aria-label="Связанная история одной работы">
          <h3>История одной работы</h3>
          <div className="edu-telegram-history-chat">{history.map((item, index) => <article className="edu-telegram-history-bubble" key={index}>
            <pre className="edu-telegram-history-text">{item.text}</pre>
            <time>{item.time}</time>
          </article>)}</div>
        </div>}
      </> : <p className="edu-telegram-no-message" role="status">Событие без подтверждённого задания не включено в Telegram-сводку.</p>}
      <p className="edu-telegram-demo-note">Демонстрация. Шрифт и цвета Telegram задаёт выбранная тема клиента.</p>
    </div>
  </section>
}
