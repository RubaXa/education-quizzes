import { describe, it, expect, vi } from 'vitest'
import { recoverGradeNotifications } from './grade-recovery.mjs'

function fixture() {
  const scope = { kind: 'grades', familyId: 'family', childId: 'child' }
  const record = { recordKey: 'b'.repeat(64), kind: 'grade', semanticHash: 'a'.repeat(64), occurredAt: '2026-12-01T12:00:00Z', fields: { value: '5', subject: 'Biology' } }
  const options = { since: '2026-11-20T00:00:00Z', inventory: { enumerate: async () => ({ complete: true, scopes: [{ source: 'mesh', scope }] }) },
    source: { scopeKey: () => 'scope', validateScope: vi.fn(async () => true), observe: async () => ({ source: 'mesh', scopeKey: 'scope', completeness: 'complete', familyId: 'family', childId: 'child', records: [record] }) },
    readCheckpoint: async () => ({ baseline: { complete: true, records: [record] } }), isTracked: vi.fn(async () => false), enqueue: vi.fn(async () => {}) }
  return { options, record }
}
describe('natural grade notification recovery', () => {
  it('plans without writes, queues through the shared ingress, and has a stable retry identity', async () => {
    const { options } = fixture()
    const planned = await recoverGradeNotifications(options)
    expect(planned.counts).toMatchObject({ missing: 1, queued: 0 })
    expect(options.enqueue).not.toHaveBeenCalled()
    const applied = await recoverGradeNotifications({ ...options, apply: true })
    expect(applied.eventIds).toEqual(planned.eventIds)
    expect(options.enqueue).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'grade.created', fields: { value: '5', subject: 'Biology' } }))
    options.isTracked.mockResolvedValue(true)
    expect((await recoverGradeNotifications({ ...options, apply: true })).counts).toMatchObject({ missing: 0, queued: 0, alreadyTracked: 1 })
    expect(options.enqueue).toHaveBeenCalledTimes(1)
  })
  it('does not recover a first unconfirmed snapshot, partial observation, or changed owner', async () => {
    const { options } = fixture()
    expect((await recoverGradeNotifications({ ...options, readCheckpoint: async () => null, apply: true })).counts.unconfirmed).toBe(1)
    await expect(recoverGradeNotifications({ ...options, source: { ...options.source, observe: async () => ({ completeness: 'partial' }) }, apply: true })).rejects.toThrow('source_incomplete')
    options.source.validateScope.mockResolvedValue(false)
    await expect(recoverGradeNotifications({ ...options, apply: true })).rejects.toThrow('owner_changed')
    expect(options.enqueue).not.toHaveBeenCalled()
  })
  it('skips a grade already in the shared queue and refuses an incomplete inventory', async () => {
    const { options } = fixture()
    options.isTracked.mockResolvedValue(true)
    expect((await recoverGradeNotifications({ ...options, apply: true })).counts.queued).toBe(0)
    await expect(recoverGradeNotifications({ ...options, inventory: { enumerate: async () => ({ complete: false }) }, apply: true })).rejects.toThrow('inventory_incomplete')
  })
})
