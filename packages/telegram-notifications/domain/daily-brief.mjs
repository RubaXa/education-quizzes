/** @see ../../../docs/services/telegram-bot/daily-brief.md */
/** @see ../../../docs/decisions/telegram-daily-brief-2026-11-30.md */
const validDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max
export const moscowDate = now => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(now)

/** A reviewed evidence projection, never a new grader or a school-calendar guess. */
export function createBriefEvent(input, target, now = new Date(), { receiptOnly = false } = {}) {
  if (input?.schemaVersion !== 1 || !['morning', 'evening'].includes(input.slot)
    || !validDay(input.date) || !validDay(input.targetDate) || input.targetDate < input.date
    || !['complete', 'partial', 'unavailable'].includes(input.sourceState)
    || typeof input.packingConfirmed !== 'boolean' || !Array.isArray(input.tasks) || input.tasks.length > 100
    || !Array.isArray(input.packing) || input.packing.length > 15) throw new Error('brief_invalid')
  if (!target?.linkId || input.familyId !== target.familyId || input.childId !== target.childId) throw new Error('brief_owner_mismatch')
  const age = now.valueOf() - Date.parse(input.checkedAt)
  if (!receiptOnly && (input.date !== moscowDate(now) || !Number.isFinite(age) || age < -60_000 || age > 30 * 60_000)) throw new Error('brief_stale')
  if (input.sourceState !== 'complete' && !text(input.sourceReason, 150)) throw new Error('brief_source_reason_required')
  for (const task of input.tasks) {
    if (!text(task.subject, 60) || !text(task.title, 100) || !['ready', 'open', 'unknown'].includes(task.state)
      || (task.state !== 'ready' && !text(task.reason, 120)) || !Array.isArray(task.evidence)
      || !task.evidence.length || task.evidence.length > 10 || !task.evidence.every(ref => text(ref, 500))) throw new Error('brief_task_invalid')
  }
  if (!input.packing.every(item => text(item?.label, 100) && text(item.basis, 300))) throw new Error('brief_packing_invalid')
  const dateLabel = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(`${input.targetDate}T12:00:00Z`))
  const ready = input.tasks.filter(task => task.state === 'ready')
  const open = input.tasks.filter(task => task.state !== 'ready')
  const allReady = input.sourceState === 'complete' && input.tasks.length > 0 && !open.length
  const summary = allReady ? `✅ Всё готово · ${ready.length} из ${input.tasks.length}`
    : input.tasks.length ? `✅ Готово ${ready.length} из ${input.tasks.length}` : '◻️ Готовность не подтверждена'
  const readyNames = [...new Set(ready.map(task => task.subject))].join(', ')
  const openLines = open.slice(0, 3).map(task => `${task.state === 'unknown' ? '◻️' : '🔴'} ${task.subject} · ${task.title}: ${task.reason}`)
  if (open.length > 3) openLines.push(`Ещё ${open.length - 3} — в приложении.`)
  const packing = [...new Set(input.packing.map(item => item.label))].join(', ')
  const fields = {
    when: `${input.slot === 'morning' ? '🌅' : '🌙'} ${dateLabel}`,
    summary: `${summary}${readyNames ? ` · ${readyNames}` : ''}`.slice(0, 220),
    open: openLines.join('\n'),
    packing: `🎒 ${input.packingConfirmed ? 'Собрано по подтверждению семьи' : 'Взять'}: ${packing || 'список вещей пока не подтверждён'}`.slice(0, 240),
    sourceNote: input.sourceState !== 'complete' ? `⚠️ Не всё подтверждено: ${input.sourceReason}` : '',
  }
  const scopeKey = `daily-brief:${input.familyId}:${input.childId}:${target.linkId}:${input.date}:${input.slot}`
  return { source: 'firestore', eventType: 'education.daily-summary', familyId: input.familyId, childId: input.childId,
    scopeKey, sourceEventKey: scopeKey, sourceRevision: '1', detectedAt: now.toISOString(), privacyClass: 'family-summary', fields }
}
