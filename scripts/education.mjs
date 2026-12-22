#!/usr/bin/env node
/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
/** @see ../docs/decisions/sync-phase-report-2026-10-29.md */
/** @see ../docs/decisions/sync-task-routing-2026-10-23.md */
/** @see ../docs/modules/synchronization/task-routing.md */
/**
 * @see ../docs/operations/README.md
 */
/** Single deterministic entry point for Education operator operations.
 * @see ../docs/services/operator-cli/README.md#operation-contract */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { operationCatalog } from '../operator/operation-contract.mjs'
import { executeOperation } from '../operator/run-operation.mjs'
import { executeRecipe } from '../operator/recipes.mjs'
import { inspectRoutePlan } from '../operator/route-plan.mjs'
import { saveRunReport } from '../operator/run-report.mjs'

const [command, argument, flag] = process.argv.slice(2)
const apply = process.argv.includes('--apply')
const root = resolve(import.meta.dirname, '..')
const run = (data) => executeOperation(data, { apply, root })
const output = (value) => process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)

try {
  if (command === 'sync' && argument === '--mode' && ['mesh', 'review'].includes(flag) ) {
    const { startSyncMode } = await import('./sync-mode.mjs')
    const args = process.argv.slice(5)
    if (args.at(-1) !== '--apply') throw Error('sync requires --apply')
    const options = args.slice(0,-1)
    if (options.length % 2 || options.some((value,index) => index % 2 === 0 && !['--run','--packet','--dispatch','--since'].includes(value))) throw Error('invalid-sync-options')
    const names = options.filter((_,index)=>index%2===0)
    if (new Set(names).size !== names.length) throw Error('duplicate-sync-option')
    const opts = Object.fromEntries(names.map((name,index)=>[name,options[index*2+1]]))
    const packetPath = opts['--packet'] ? resolve(opts['--packet']) : null
    if (packetPath && (!opts['--run'] || !packetPath.startsWith(resolve(root,'.local')+'/') || !packetPath.endsWith('.json'))) throw Error('sync-packet-private-path-required')
    const { driveSyncMode } = await import('../operator/sync-mode-agent.mjs')
    const optionsForMode = { packet: packetPath ? JSON.parse(readFileSync(packetPath,'utf8')) : null, dispatchPath: opts['--dispatch'] ?? null, reviewSince: opts['--since'] ?? null }
    const { drainQueuedReview } = await import('../operator/sync-mode-dispatch.mjs')
    const queuedReview = flag==='review' && !options.length ? await drainQueuedReview(root,driveSyncMode) : null
    const result = queuedReview ?? (packetPath ? await startSyncMode(flag,opts['--run'],optionsForMode) : await driveSyncMode(flag,opts['--run']??null,optionsForMode))
    output(result)
    if (result.outcome !== 'complete' && !(flag==='mesh' && result.outcome==='awaiting-source')) process.exitCode = 2
  } else if (command === 'report' && argument === '-' && !flag) output(saveRunReport(root, JSON.parse(readFileSync(0, 'utf8'))))
  else if (command === 'catalog' && !argument) output({ schemaVersion: 1, operations: operationCatalog() })
  else if (command === 'plan' && argument && !flag) output(inspectRoutePlan(root, argument))
  else if (command === 'describe' && argument && !flag) {
    const operation = operationCatalog().find((item) => item.id === argument)
    if (!operation) throw new Error(`Unknown operation: ${argument}`)
    output(operation)
  }
  else if (command === 'run' && argument && (!flag || flag === '--apply')) {
    output(await run(JSON.parse(readFileSync(resolve(argument), 'utf8'))))
  } else if (command === 'status' && !argument) {
    output(await executeRecipe('status', run))
  } else if (command === 'begin' && argument === '--apply') {
    output(await executeRecipe('begin', run))
  } else if (command === 'reconcile' && argument === '--apply') {
    output(await executeRecipe('reconcile', run))
  } else if (command === 'discover' && argument === '--apply') {
    output(await executeRecipe('discover', run))
  } else if (command === 'finalize' && argument === '--apply') {
    output(await executeRecipe('finalize', run))
  } else if (command === 'result' && argument && !flag) {
    const id = /^[a-f0-9-]{36}$/.test(argument) ? argument : null
    if (!id) throw new Error('Result requires a run UUID.')
    const item = JSON.parse(readFileSync(resolve(root, `.local/operator-runs/${id}.json`), 'utf8'))
    output({ schemaVersion: 1, runId: item.runId, operation: item.operation, status: item.status,
      summary: item.summary ?? null, metrics: item.metrics ?? null, startedAt: item.startedAt,
      finishedAt: item.finishedAt ?? null })
  } else {
    throw new Error('Usage: npm run education -- sync --mode mesh|review [--run ID] [--packet PRIVATE.json] [--dispatch MANIFEST.json] [--since ISO_DATE] --apply | report - (JSON stdin) | catalog | describe OPERATION | status | begin --apply | discover --apply | finalize --apply | plan SCAN_RUN_UUID | run REQUEST.json [--apply] | result RUN_UUID')
  }
} catch (error) {
  console.error(String(error?.message ?? error))
  process.exitCode = 1
}
