/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,mkdirSync,writeFileSync,renameSync} from 'node:fs'
import {resolve} from 'node:path'
import {YandexDiskStorage} from '../storage/yandex-disk.mjs'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
export function verifiedOriginal(item) {
  return Boolean(item.originalPath && /^[a-f0-9]{64}$/.test(item.storageSha256??'') && existsSync(item.originalPath) && digest(readFileSync(item.originalPath))===item.storageSha256)
}
export async function prepareReviewOriginals(root,capture,{load=null}={}) {
  const directory=resolve(root,'.local/sync-modes/evidence')
  mkdirSync(directory,{recursive:true,mode:0o700})
  let disk
  for(const item of capture.items.filter(item=>item.kind==='student-work'&&item.lane==='review')){
    const storage=item.routeInput?.source?.storage
    if(!storage?.path||storage.state!=='stored'||storage.sha256!==item.storageSha256||!/^[a-f0-9]{64}$/.test(item.storageSha256??'')){item.originalError='original-storage-metadata-incomplete';continue}
    const extension=/\.([a-z0-9]{1,8})$/i.exec(storage.path)?.[1]??'bin'
    const owner= digest(JSON.stringify([item.familyId,item.childId]))
    const ownerDirectory=resolve(directory,owner)
    mkdirSync(ownerDirectory,{recursive:true,mode:0o700})
    item.originalPath=resolve(ownerDirectory,`${item.storageSha256}.${extension}`)
    try{
      if(!verifiedOriginal(item)){
        if(!load){disk??=new YandexDiskStorage(readFileSync(resolve(root,'.local/yandex-disk-token'),'utf8').trim())}
        const bytes=await(load?load(storage.path):disk.getAt(storage.path))
        if(digest(bytes)!==item.storageSha256)throw Error('review-original-sha-mismatch')
        const temp=`${item.originalPath}.${process.pid}.tmp`
        writeFileSync(temp,bytes,{mode:0o600});renameSync(temp,item.originalPath)
      }
      delete item.originalError
    }catch(error){item.originalError=String(error.message)}
  }
  return capture
}
