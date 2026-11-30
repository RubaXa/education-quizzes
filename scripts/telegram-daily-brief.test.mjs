/** @see ../docs/services/telegram-bot/daily-brief.md */
import { describe, expect, it, vi } from 'vitest'
import { createBriefEvent } from '../packages/telegram-notifications/domain/daily-brief.mjs'
import { renderNotificationParts, notificationMessageVersion } from '../packages/telegram-notifications/domain/renderer.mjs'
import { createDomainEvent } from '../packages/telegram-notifications/domain/events.mjs'
import { main } from './telegram-daily-brief.mjs'
import { main as botMain } from './telegram-bot.mjs'

const now = new Date('2026-11-29T18:00:00Z')
const target = { familyId: 'family-a', childId: 'child-a', linkId: 'link-a', personId: 'parent-a', telegramUserId: '55' }
const packet = () => ({ schemaVersion: 1, familyId: 'family-a', childId: 'child-a', date: '2026-11-29', slot: 'evening',
  targetDate: '2026-11-30', checkedAt: now.toISOString(), sourceState: 'complete', packingConfirmed: false,
  evidencePaths: { schedule: '/tmp/schedule.json', work: '/tmp/work.json', inbox: '/tmp/inbox.json' },
  tasks: [{ subject: 'Математика', title: '№1', state: 'ready', evidence: ['review:1'] },
    { subject: 'История', title: '§1', state: 'unknown', reason: 'Нет нужного учебника.', evidence: ['mesh:2'] }],
  packing: [{ label: 'Учебник истории России', basis: 'Требование учителя' }] })

describe('scheduled parent Telegram briefs', () => {
  it('puts the actual Monday first, keeps uncertainty and separates packing from readiness', () => {
    const event = createDomainEvent(createBriefEvent(packet(), target, now))
    const parts = renderNotificationParts(event, 'family')
    expect(notificationMessageVersion(parts)).toBe(2)
    expect(parts).toHaveLength(1)
    expect(parts[0].plaintext).toContain('понедельник, 30 ноября')
    expect(parts[0].plaintext).toContain('1 из 2')
    expect(parts[0].plaintext).toContain('Нет нужного учебника.')
    expect(parts[0].plaintext).toContain('Взять: Учебник истории России')
    expect(parts[0].plaintext).not.toContain('собран')
    expect(renderNotificationParts(event, 'team')).toEqual([])
  })
  it('uses one immutable identity for changed content in a slot, distinct across slots/owners', () => {
    const first = packet(), changed = packet()
    changed.tasks[1].reason = 'Работа ещё не проверена.'
    const id = p => createDomainEvent(createBriefEvent(p, target, now)).eventId
    expect(id(first)).toBe(id(changed))
    expect(id({ ...first, slot: 'morning' })).not.toBe(id(first))
    expect(createDomainEvent(createBriefEvent(first, { ...target, linkId: 'link-b' }, now)).eventId).not.toBe(id(first))
  })
  it('fails closed on stale evidence and foreign owners, never paints incomplete or empty data green', () => {
    expect(() => createBriefEvent(packet(), { ...target, childId: 'other' }, now)).toThrow('brief_owner_mismatch')
    expect(() => createBriefEvent(packet(), target, new Date(now.valueOf() + 31 * 60_000))).toThrow('brief_stale')
    const p = { ...packet(), sourceState: 'partial', sourceReason: 'Публикация истории не завершена.', tasks: [] }
    const text = renderNotificationParts(createDomainEvent(createBriefEvent(p, target, now)), 'family')[0].plaintext
    expect(text).toContain('Не всё подтверждено')
    expect(text).toContain('Публикация истории не завершена.')
    expect(text).not.toContain('Всё готово')
    expect(() => createBriefEvent({ ...packet(), sourceState: 'partial' }, target, now)).toThrow('brief_source_reason_required')
  })
  it('keeps many tasks compact and escapes untrusted HTML without leaking private evidence', () => {
    const p = packet()
    p.tasks = Array.from({ length: 50 }, () => ({ subject: '<b>История</b>', title: '§1', state: 'open', reason: 'Нужен источник.', evidence: ['private-key'] }))
    const part = renderNotificationParts(createDomainEvent(createBriefEvent(p, target, now)), 'family')[0]
    expect(part.plaintext.length).toBeLessThanOrEqual(1100)
    expect(part.plaintext).toContain('Ещё 47')
    expect(part.html).toContain('&lt;b&gt;')
    expect(JSON.stringify(part)).not.toContain('private-key')
    expect(JSON.stringify(part)).not.toContain('/tmp/')
  })
  it('uses the common notification service and readback; retry and receipt-only never duplicate a sent brief', async () => {
    const jobs = new Map(), outputs = [], deliveries = []
    const adapters = {
      eventLedger: { recordIfAbsent: async ({ jobs: rows }) => { for (const job of rows) if (!jobs.has(job.jobId)) jobs.set(job.jobId, job); return { created: true } } },
      outbox: { claim() {}, finish() {}, reschedule() {}, recoverExpired() {}, renew() {}, savePartReceipt() {} },
      membership: { isActiveMember: async () => true }, channel: { getState: async () => ({ status: 'available' }), markUnavailable() {} },
    }
    let fail = true
    const deps = { now: () => now, input: packet(), exists: () => true, env: { AGI_EDU_BOT: 'test', TELEGRAM_FIRESTORE_PROJECT_ID: 'demo-project' },
      db: { terminate() {} }, resolveTarget: async () => target, keepOpen: true,
      runtime: { adapters, notificationService: { delivery: {}, runOne: async ({ jobId }) => {
        deliveries.push(jobId); const job = jobs.get(jobId)
        job.state = fail ? 'retry_wait' : 'sent'; job.partReceipts = fail ? [] : [{ messageId: 123 }]
      } } }, readReceipt: async id => jobs.get(id), write: text => outputs.push(JSON.parse(text)) }
    const args = ['input.json', '--target-digest', 'a'.repeat(16), '--apply']
    expect(await main(args, deps)).toBe(1)
    expect(outputs.at(-1).status).toBe('incomplete')
    fail = false
    expect(await main(args, deps)).toBe(0)
    expect(await main(args, deps)).toBe(0)
    expect(jobs.size).toBe(1)
    expect(deliveries).toHaveLength(2)
    expect(await main(['input.json', '--target-digest', 'a'.repeat(16), '--receipt-only'], { ...deps, now: () => new Date(now.valueOf() + 86400_000) })).toBe(0)
    expect(deliveries).toHaveLength(2)
    expect([...jobs.values()][0].event.eventType).toBe('education.daily-summary')
    expect([...jobs.values()][0].groupingKey).toBeUndefined()
    expect(await botMain(['daily-brief', 'input.json', '--target-digest', 'a'.repeat(16), '--receipt-only'], { dailyBrief: deps })).toBe(0)
  })
  it('dry runs perform no writes or sends, and reject absent local evidence', async () => {
    const create = vi.fn()
    const deps = { now: () => now, input: packet(), exists: () => false, write() {}, runtime: create }
    expect(await main(['input.json', '--target-digest', 'a'.repeat(16)], deps)).toBe(1)
    expect(create).not.toHaveBeenCalled()
  })
})
