/** @see ../docs/modules/reviews/source-similarity.md */
import {readFileSync,writeFileSync,mkdirSync,realpathSync,statSync} from 'node:fs'
import {resolve,dirname,sep} from 'node:path'
import {operatorFirestore} from './lib/admin-firebase.mjs'
import {exportSourceSimilarity,publishSourceSimilarity} from '../storage/source-similarity-publication.mjs'
const [command,first,second,third,fourth]=process.argv.slice(2)
function privatePath(name,existing=false){
 const root=realpathSync('.local'),path=resolve(name??'')
 if(!path.startsWith(root+sep)||!path.endsWith('.json')||existing&&(realpathSync(path)!==path||(statSync(path).mode&0o777)!==0o600))throw Error('Нужен закрытый JSON0600 в .local/.')
 return path
}
const db=operatorFirestore()
try{
 if(command==='export'&&fourth){
  const path=privatePath(fourth),packet=await exportSourceSimilarity(db,{kind:first,token:second,itemId:third})
  mkdirSync(dirname(path),{recursive:true,mode:0o700});writeFileSync(path,JSON.stringify(packet,null,2)+'\n',{mode:0o600,flag:'wx'})
  console.log(JSON.stringify({exported:true,path}))
 }else if(command==='publish'&&first&&(!second||second==='--apply')&&!third){
  const result=await publishSourceSimilarity(db,JSON.parse(readFileSync(privatePath(first,true),'utf8')),{apply:second==='--apply'})
  const {report,...receipt}=result
  console.log(JSON.stringify({...receipt,status:report.status,percentage:report.percentage,rawPercentage:report.rawPercentage,matchedWords:report.matchedWords,comparableWords:report.comparableWords,sources:report.sources.length}))
 }else throw Error('source-similarity export day|quiz TOKEN ITEM .local/PACKET.json | publish .local/PACKET.json [--apply]')
}finally{await db.terminate()}
