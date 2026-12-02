import { createHash } from 'node:crypto'
import { createDomainEvent } from '../domain/events.mjs'
import { normalizeSourceRecords } from '../application/source-pipeline.mjs'

/** Addressed repair; never rewrites a checkpoint or replays a tracked grade.
 * @see ../../../docs/services/telegram-bot/operations.md#проверка-реальных-изменений-мэш */
export async function recoverGradeNotifications({ inventory, source, readCheckpoint, isTracked, enqueue,
  since, apply = false, clock = () => new Date() }) {
  if (!Number.isFinite(Date.parse(since)) || !inventory?.enumerate || !source?.observe || !source?.validateScope
    || !readCheckpoint || !isTracked || !enqueue) throw Error('grade_recovery_invalid')
  const found = await inventory.enumerate()
  if (found.complete !== true) throw Error('grade_recovery_inventory_incomplete')
  const scopes = found.scopes.filter(item => item.source === 'mesh' && item.scope.kind === 'grades')
  const counts = { scopes: scopes.length, records: 0, eligible: 0, alreadyTracked: 0, missing: 0, queued: 0, unconfirmed: 0 }
  const events = []
  for (const { scope } of scopes) {
    const key = source.scopeKey(scope)
    const checkpoint = await readCheckpoint(key)
    const observation = await source.observe(scope)
    if (observation?.completeness !== 'complete' || observation.scopeKey !== key || observation.source !== 'mesh'
      || observation.familyId !== scope.familyId || observation.childId !== scope.childId) throw Error('grade_recovery_source_incomplete')
    const records = normalizeSourceRecords(observation.records)
    if (!records) throw Error('grade_recovery_source_incomplete')
    for (const record of records) {
      counts.records++
      if (record.kind !== 'grade' || !Number.isFinite(Date.parse(record.occurredAt))
        || Date.parse(record.occurredAt) < Date.parse(since)) continue
      counts.eligible++
      const prior = checkpoint?.baseline?.records?.find(row => row.recordKey === record.recordKey)
      if (checkpoint?.baseline?.complete !== true || prior?.semanticHash !== record.semanticHash) { counts.unconfirmed++; continue }
      if (await isTracked(record.recordKey, key, scope)) { counts.alreadyTracked++; continue }
      const event = createDomainEvent({ source: 'mesh', scopeKey: key, familyId: scope.familyId, childId: scope.childId,
        sourceEventKey: record.recordKey, sourceRevision: `grade-recovery-v1:${record.semanticHash}`,
        eventType: 'grade.created', occurredAt: record.occurredAt, detectedAt: clock().toISOString(),
        privacyClass: 'family-summary', fields: record.fields })
      counts.missing++
      events.push(event.eventId)
      if (!apply) continue
      if (!await source.validateScope(scope)) throw Error('grade_recovery_owner_changed')
      if (await isTracked(record.recordKey, key, scope)) { counts.alreadyTracked++; counts.missing--; continue }
      await enqueue(event)
      counts.queued++
    }
  }
  return { schemaVersion: 1, operation: 'grade-recovery', applied: apply, since, counts, eventIds: events,
    writesCheckpoints: 0, sends: 0 }
}

export const gradeRecordDigest = value => createHash('sha256').update(value).digest('hex')
