import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { acquireWorkerLock } from './process-lock.mjs'

const directories = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

describe('worker singleton lock', () => {
  it('holds an OS lock across processes and can be reacquired after release', async () => {
    const stateDirectory = mkdtempSync(join(tmpdir(), 'telegram-worker-lock-'))
    directories.push(stateDirectory)
    const first = await acquireWorkerLock({ stateDirectory })
    await expect(acquireWorkerLock({ stateDirectory })).rejects.toMatchObject({ safeCode: 'worker_already_running' })
    await first.release()
    const second = await acquireWorkerLock({ stateDirectory })
    await second.release()
  }, 10_000)

  it('reports broker death after READY so the worker can stop before another instance proceeds', async () => {
    const stateDirectory = mkdtempSync(join(tmpdir(), 'telegram-worker-lock-loss-'))
    directories.push(stateDirectory)
    let broker
    const first = await acquireWorkerLock({ stateDirectory, spawnProcess: (...args) => (broker = spawn(...args)) })
    broker.kill('SIGKILL')
    await expect(first.lost).resolves.toMatchObject({ safeCode: 'worker_lock_lost' })
    expect(() => first.assertHeld()).toThrow('worker_lock_lost')
    const second = await acquireWorkerLock({ stateDirectory })
    await second.release()
    await first.release()
  }, 10_000)
})


it('uses the physical lock path from a relocated persistent vault without changing the inode',async()=>{
 const root=mkdtempSync(join(tmpdir(),'telegram-worker-vault-'));directories.push(root)
 const physical=join(root,'physical'),alias=join(root,'alias');mkdirSync(physical);symlinkSync(physical,alias,'dir')
 let selected
 const first=await acquireWorkerLock({stateDirectory:alias,spawnProcess:(program,args,options)=>{selected=args.at(-1);return spawn(program,args,options)}})
 try{
  expect(selected).toBe(join(realpathSync(physical),'worker.lock'))
  await expect(acquireWorkerLock({stateDirectory:physical})).rejects.toMatchObject({safeCode:'worker_already_running'})
 }finally{await first.release()}
})
