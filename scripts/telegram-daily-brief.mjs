/** @see ../docs/services/telegram-bot/daily-brief.md */
/** @see ../docs/decisions/telegram-daily-brief-2026-11-30.md */
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createBriefEvent } from '../packages/telegram-notifications/domain/daily-brief.mjs'
import { createDomainEvent } from '../packages/telegram-notifications/domain/events.mjs'
import { renderNotificationParts } from '../packages/telegram-notifications/domain/renderer.mjs'
import { loadTelegramConfig } from '../packages/telegram-notifications/adapters/config.mjs'
import { createRuntime } from '../packages/telegram-notifications/adapters/runtime.mjs'
import { resolveProbeTarget } from '../packages/telegram-notifications/operations/probe-target.mjs'
import { NotificationService } from '../packages/telegram-notifications/application/notifications.mjs'

export async function main(args = process.argv.slice(2), deps = {}) {
  const write = deps.write ?? (value => process.stdout.write(value))
  const emit = value => write(`${JSON.stringify(value)}\n`)
  let db
  try {
    const [file, digestFlag, digest, mode] = args
    if (!file || digestFlag !== '--target-digest' || !/^[a-f0-9]{16}$/.test(digest ?? '') || args.length > 4
      || (mode !== undefined && !['--apply', '--receipt-only'].includes(mode))) throw new Error('brief_usage')
    const input = deps.input ?? JSON.parse(readFileSync(file, 'utf8'))
    const receiptOnly = mode === '--receipt-only'
    if (!receiptOnly && !['schedule', 'work', 'inbox'].every(kind => isAbsolute(input.evidencePaths?.[kind] ?? '')
      && (deps.exists ?? existsSync)(input.evidencePaths[kind]))) throw new Error('brief_evidence_missing')
    const env = deps.env ?? process.env
    const projectId = env.TELEGRAM_FIRESTORE_PROJECT_ID
    if (!/^[a-z][a-z0-9-]{4,62}$/.test(projectId ?? '')) throw new Error('brief_project_unavailable')
    const now = (deps.now ?? (() => new Date()))()
    const factory = deps.dbFactory ?? (await import('./lib/admin-firebase.mjs')).operatorFirestore
    db = deps.db ?? factory({ cwd: deps.root ?? process.cwd(), projectId })
    const target = await (deps.resolveTarget ?? resolveProbeTarget)(db, digest)
    if (!target) throw new Error('brief_recipient_unavailable')
    const event = createDomainEvent(createBriefEvent(input, target, now, { receiptOnly }))
    const parts = renderNotificationParts(event, 'family')
    if (parts.length !== 1) throw new Error('brief_render_failed')
    const jobId = `${event.eventId}_${target.linkId}`
    const readReceipt = deps.readReceipt ?? (async id => { const snap = await db.doc(`telegramNotificationOutbox/${id}`).get(); return snap.exists ? snap.data() : null })
    if (!mode) { emit({ status: 'ready', text: parts[0].plaintext, writes: 0, sends: 0 }); return 0 }
    if (!receiptOnly) {
      const token = deps.runtime ? '' : loadTelegramConfig(env).token
      const runtime = deps.runtime ?? createRuntime({ token, projectId, instanceId: `daily-brief-${process.pid}` }, { firestore: db })
      const sender = new NotificationService({ ...runtime.adapters, recipients: { resolveVerified: async () => [{ ...target, type: 'family-link' }] },
        renderer: renderNotificationParts, delivery: runtime.notificationService.delivery, clock: () => now, workerId: `daily-brief-${process.pid}` })
      await sender.accept(event)
      const prior = await readReceipt(jobId)
      if (prior?.state !== 'sent') await runtime.notificationService.runOne({ jobId, skipRecovery: true })
    }
    const receipt = await readReceipt(jobId)
    const verified = receipt?.state === 'sent' && receipt.partReceipts?.length === 1
      && Number.isSafeInteger(receipt.partReceipts[0]?.messageId) && receipt.partReceipts[0].messageId > 0
    emit({ status: verified ? 'sent' : 'incomplete', state: receipt?.state ?? 'absent', receiptParts: receipt?.partReceipts?.length ?? 0,
      ...(receipt?.safeErrorCode ? { code: receipt.safeErrorCode } : {}), ...(receiptOnly ? { writes: 0, sends: 0 } : {}) })
    return verified ? 0 : 1
  } catch (error) {
    emit({ status: 'failed', code: /^brief_[a-z_]+$/.test(error.message) ? error.message : 'brief_failed' })
    return 1
  } finally { if (db && !deps.keepOpen) { try { await db.terminate?.() } catch { /* private diagnostics stay private */ } } }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main()
