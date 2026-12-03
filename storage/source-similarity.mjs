/** Deterministic overlap with an explicitly reviewed corpus; never an authorship verdict.
 * @see ../docs/modules/reviews/source-similarity.md */
const validText=(value,max=100000)=>typeof value==='string'&&value.trim()&&value.length<=max
const kinds=new Set(['prose','word-list','formula','platform-result'])
export const similarityTokens=value=>String(value).normalize('NFKC').toLocaleLowerCase().replaceAll('ё','е').match(/[\p{L}\p{N}]+/gu)??[]
function occurrences(haystack,needle){const found=[];for(let i=0;i<=haystack.length-needle.length;i++)if(needle.every((word,j)=>haystack[i+j]===word))found.push(i);return found}
const percent=(count,total)=>total?Math.round(count*100/total):null
export function compareSources(input,checkedAt=new Date().toISOString()){
 if(new TextEncoder().encode(JSON.stringify(input)??'').byteLength>500000)throw Error('Пакет источников слишком велик; оставьте проверенные относящиеся к работе фрагменты.')
 if(!kinds.has(input?.contentKind)||typeof input.learnerText!=='string'||input.learnerText.length>100000
  ||!['complete','partial'].includes(input.coverage)||typeof input.transcriptionVerified!=='boolean'
  ||!Array.isArray(input.sources)||input.sources.length>40||!Array.isArray(input.exclusions)
  ||!['performed','not-applicable','unavailable'].includes(input.search?.state)
  ||!Array.isArray(input.search.queries)||input.search.queries.some(q=>!validText(q,500))
  ||input.search.state==='performed'&&!input.search.queries.length
  ||input.search.state!=='performed'&&!validText(input.search.reason,1000)
  ||!Number.isFinite(Date.parse(input.search.checkedAt))||!Number.isFinite(Date.parse(checkedAt)))throw Error('Нужны проверенная расшифровка, охват и журнал поиска источников.')
 const words=similarityTokens(input.learnerText),excluded=new Set(),union=new Set(),ids=new Set()
 for(const item of input.exclusions){
  const tokens=similarityTokens(item.text??''),places=tokens.length?occurrences(words,tokens):[]
  if(!validText(item.reason,1000)||!places.length)throw Error('Исключение должно дословно присутствовать в работе и иметь основание.')
  for(const start of places)for(let j=0;j<tokens.length;j++)excluded.add(start+j)
 }
 const list=input.contentKind==='word-list',comparable=words.length-excluded.size
 const sources=input.sources.map(source=>{
  if(!/^[a-z0-9-]{1,80}$/.test(source.id??'')||ids.has(source.id)||!['textbook','teacher-example','internet','previous-work'].includes(source.kind)
   ||!validText(source.title,240)||!validText(source.text)||!validText(source.ref,2000)||source.verified!==true
   ||!Number.isFinite(Date.parse(source.checkedAt)))throw Error('Каждый источник требует уникальный ID, точную ссылку, проверенный текст и дату.')
  if(source.kind==='internet'&&!/^https:\/\//.test(source.ref))throw Error('Интернет-источнику нужна прямая HTTPS-ссылка.')
  ids.add(source.id)
  const other=similarityTokens(source.text),matched=new Set(),spans=[]
  if(list){const known=new Set(other);words.forEach((word,i)=>{if(known.has(word))matched.add(i)})}
  else{
   // Index five-word seeds, extend only exact sequences. No semantic or fuzzy score.
   const seeds=new Map()
   for(let j=0;j<=other.length-5;j++){const seed=other.slice(j,j+5).join(' ');if(!seeds.has(seed))seeds.set(seed,[]);seeds.get(seed).push(j)}
   for(let i=0;i<=words.length-5;i++){
    const candidates=seeds.get(words.slice(i,i+5).join(' '))??[]
    let best=null
    for(const j of candidates){if(best&&other.length-j<=best.words)continue;let length=5;while(i+length<words.length&&j+length<other.length&&words[i+length]===other[j+length])length++;if(!best||length>best.words)best={learnerStart:i,sourceStart:j,words:length,text:words.slice(i,i+length).join(' ')};if(length===words.length-i)break}
    if(best){for(let k=0;k<best.words;k++)matched.add(i+k);const previous=spans.at(-1);if(!previous||i+best.words>previous.learnerStart+previous.words)spans.push(best)}
   }
  }
  for(const i of matched)union.add(i)
  const eligible=[...matched].filter(i=>!excluded.has(i)).length
  return {id:source.id,kind:source.kind,title:source.title,ref:source.ref,checkedAt:source.checkedAt,
   rawMatchedWords:matched.size,rawPercentage:input.transcriptionVerified&&input.coverage==='complete'?percent(matched.size,words.length):null,matchedWords:eligible,
   percentage:input.transcriptionVerified&&input.coverage==='complete'?percent(eligible,comparable):null,spans}
 })
 const matchedWords=[...union].filter(i=>!excluded.has(i)).length
 const cannotCompare=['word-list','formula','platform-result'].includes(input.contentKind)
 const insufficient=!input.transcriptionVerified||input.coverage!=='complete'||comparable<12||!sources.length
 const status=cannotCompare?'not-comparable':insufficient?'insufficient-text':input.search.state==='unavailable'?'partial':'checked'
 return {schemaVersion:1,method:'verbatim-5-v1',checkedAt,contentKind:input.contentKind,status,
  learnerText:input.learnerText,coverage:input.coverage,transcriptionVerified:input.transcriptionVerified,
  totalWords:words.length,comparableWords:comparable,excludedWords:excluded.size,matchedWords,
  percentage:cannotCompare||insufficient?null:percent(matchedWords,comparable),
  rawMatchedWords:union.size,rawPercentage:sources.length&&input.transcriptionVerified&&input.coverage==='complete'?percent(union.size,words.length):null,
  sources,exclusions:input.exclusions,search:input.search,
  limitations:['Только перечисленные проверенные источники; весь интернет не проверен.','Точное совпадение слов не доказывает списывание. Перефразирование этим методом не определяется.',
   ...(cannotCompare?['Список слов, стандартная формула или экран результата не являются авторским связным текстом.']:[]),
   ...(insufficient?['Нет достаточного полного проверенного текста или источников для надёжной доли.']:[])]}
}
