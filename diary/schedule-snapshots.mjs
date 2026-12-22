/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { readJson, writeJson } from './local-store.mjs'

// Schedule-only captures never overwrite the period-wide grade journal.
export function readScheduleSnapshot(directory, date) {
  const full = readJson(directory, `snapshot-${date}.json`)
  const scoped = readJson(directory, `schedule-${date}.json`)
  if (scoped?.complete && scoped.date === date && (!full?.complete || Date.parse(scoped.fetchedAt) > Date.parse(full.fetchedAt))) return scoped
  return full
}

export function scheduleSnapshotDates(directory) {
  return existsSync(directory) ? [...new Set(readdirSync(directory).flatMap(name => {
    const date = /^(?:snapshot|schedule)-(\d{4}-\d{2}-\d{2})\.json$/.exec(name)?.[1]
    return date ? [date] : []
  }))].sort() : []
}

export function saveScheduleSnapshot(directory, snapshot) {
  if (!snapshot?.complete || !/^\d{4}-\d{2}-\d{2}$/.test(snapshot.date) || !Array.isArray(snapshot.schedule) || !Array.isArray(snapshot.assignments)) throw Error('incomplete-schedule-snapshot')
  const latest = readJson(directory, `schedule-${snapshot.date}.json`)
  if (latest?.complete && Date.parse(latest.fetchedAt) > Date.parse(snapshot.fetchedAt)) throw Error('schedule-snapshot-superseded')
  writeJson(directory, `schedule-${snapshot.date}.json`, { ...snapshot, source: 'mesh', scope: 'schedule-and-homework' })
}

export const workspaceDiary = workspace => resolve(workspace, 'diary')
