/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveEducationSyncExecution } from '../packages/telegram-notifications/application/education-sync-dispatcher.mjs'

function configured(path=process.env.EDUCATION_SYNC_FENCE_FILE) {
  if(!path)return null
  const absolute=realpathSync(path)
  const value=JSON.parse(readFileSync(absolute,'utf8'))
  if(!/^[a-f0-9-]{36}$/.test(value.requestId??'')||!Number.isSafeInteger(value.generation)||absolute!==resolve(realpathSync(resolve(value.root,'.local/sync-modes')),value.runId,'fence.json'))throw Error('sync-fence-invalid')
  if(!/^[a-f0-9]{64}$/.test(value.tokenHash??''))throw Error('sync-fence-claim-missing')
  return value
}
function verify(snapshot,fence){
  const state=snapshot.data(),execution=resolveEducationSyncExecution(state,{requestId:fence.requestId,tokenHash:fence.tokenHash,now:new Date().toISOString()})
  const generation=execution?.scope==='action'?state.actionLane.sendingGeneration:state?.sendingGeneration
  if(!execution||generation!==fence.generation)throw Error('sync-fence-stale')
}
/** Must be called before any writes in a native publisher transaction. */
export async function assertDispatchFence(db,tx,path) {
  const fence=configured(path);if(!fence)return
  const ref=db.doc('educationSyncDispatch/current')
  verify(await (tx?tx.get(ref):ref.get()),fence)
}
/** Enforce the same claim update-time in the atomic batch, not just before it. */
export async function fenceDispatchBatch(db,batch,path){
  const fence=configured(path);if(!fence)return
  const ref=db.doc('educationSyncDispatch/current'),snapshot=await ref.get()
  verify(snapshot,fence)
  if(!snapshot.updateTime)throw Error('sync-fence-update-time-missing')
  batch.update(ref,{modeFenceGeneration:fence.generation},{lastUpdateTime:snapshot.updateTime})
}
