/** @see ../../docs/shared/design/telegram.md#grade-summary */
/** @see ../../docs/decisions/compact-grade-notifications-2026-12-03.md */
const numeric = value => typeof value === 'number' && Number.isFinite(value)
const average = rows => rows.reduce((s,r)=>s+r.value*r.weight,0)/rows.reduce((s,r)=>s+r.weight,0)
const validDate = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
 && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value
const round = value => Math.round((value+Number.EPSILON)*100)/100
const number = value => value.toFixed(2).replace('.',',')
const delta = value => `${Math.abs(value)<0.005?'→':value>0?'↑':'↓'}${number(Math.abs(value))}`

/** Only a complete, internally consistent weighted journal supplies analytics. */
export function gradeContext(subject, observedAt) {
 if(!Array.isArray(subject?.marks)||!subject.marks.length||subject.count!==subject.marks.length)return null
 const rows=subject.marks.map(m=>({value:Number(m.value),weight:m.weight,date:validDate(m.date)?m.date:null,id:String(m.id)}))
 if(rows.some(r=>!Number.isInteger(r.value)||r.value<1||r.value>5||!numeric(r.weight)||r.weight<=0||r.weight>100))return null
 const mean=average(rows)
 if(!Number.isFinite(Number(subject.average))||Math.abs(Number(subject.average)-round(mean))>0.011)return null
 if(!Number.isFinite(Date.parse(observedAt)))return null
 const asOf=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(observedAt))
 const cutoff=new Date(Date.parse(asOf)-7*86400000).toISOString().slice(0,10)
 const dated=rows.every(r=>r.date && r.date>=subject.start && r.date<=asOf)
 const prior=dated?rows.filter(r=>r.date<=cutoff):[]
 const recent=dated?[...rows].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)).slice(-5).map(r=>[r.value,r.weight]):null
 const target=subject.target?.value===5 && Number.isSafeInteger(subject.target.remain) && subject.target.remain>=0 && subject.target.remain<=1000?subject.target.remain:null
 return {v:1,average:round(mean),count:rows.length,recent,weekDelta:prior.length?round(mean-average(prior)):null,
  fivesPercent:Math.round(rows.filter(r=>r.value===5).length/rows.length*100),target}
}

/** A bounded number-only payload, shared by the source normalizer and presentation. */
export function parseGradeContext(value) {
 if(typeof value!=='string'||value.length>700)return null
 let c
 try{c=JSON.parse(value)}catch{return null}
 if(!c||Array.isArray(c)||Object.keys(c).some(k=>!['v','average','count','recent','weekDelta','fivesPercent','target'].includes(k))
  ||c.v!==1||!numeric(c.average)||c.average<1||c.average>5||!Number.isSafeInteger(c.count)||c.count<1||c.count>10000
  ||!Number.isInteger(c.fivesPercent)||c.fivesPercent<0||c.fivesPercent>100
  ||!(c.weekDelta===null||numeric(c.weekDelta)&&Math.abs(c.weekDelta)<=4)
  ||!(c.target===null||Number.isSafeInteger(c.target)&&c.target>=0&&c.target<=1000)
  ||!(c.recent===null||Array.isArray(c.recent)&&c.recent.length>0&&c.recent.length<=5&&c.recent.length<=c.count
   &&c.recent.every(r=>Array.isArray(r)&&r.length===2&&Number.isInteger(r[0])&&r[0]>=1&&r[0]<=5&&numeric(r[1])&&r[1]>0&&r[1]<=100)))return null
 return c
}

/** Compare the same subject/period. Legacy baselines can reuse a weight only when that mark's semantic hash is unchanged. */
export function previousGradeAverage(record, previous, current) {
 const key=record.partitionKey
 if(!key)return null
 const next=new Map(current.map(r=>[r.recordKey,r]))
 const old=previous.filter(r=>r.kind==='grade'&&(r.partitionKey===key||!r.partitionKey&&next.get(r.recordKey)?.partitionKey===key))
 if(!old.length)return null
 const trusted=old.map(r=>parseGradeContext(r.fields?.gradeContext)).filter(Boolean)
 if(trusted.length && trusted.every(c=>c.count===old.length&&c.average===trusted[0].average))return trusted[0].average
 const rows=old.map(r=>{
  const same=next.get(r.recordKey)
  const weight=Number(r.fields?.weight ?? (same?.semanticHash===r.semanticHash?same?.fields?.weight:NaN))
  return {value:Number(r.fields?.value),weight}
 })
 if(rows.some(r=>!Number.isInteger(r.value)||r.value<1||r.value>5||!numeric(r.weight)||r.weight<=0||r.weight>100))return null
 return round(average(rows))
}

export function gradeDate(label) {
 if(!validDate(label))return label
 return new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(label))
}

/** Compact facts, not a forecast of the teacher's final decision. */
export function gradeNotificationLines(entry) {
 const c=parseGradeContext(entry.gradeContext)
 const grade=Number(entry.value)
 const icon=grade===5?'🟢':grade===4?'🟡':grade>=1&&grade<=3?'🔴':'📝'
 const mark=entry.eventType==='grade.changed'?`${entry.previousValue?entry.previousValue+' → ':''}${entry.value??'—'} ↺`:`+${entry.value??'—'}`
 const first=`${icon} ${mark}${entry.title?' · '+entry.title:''}`
 if(!c)return [first,'Ø — · динамика: нет данных']
 const before=typeof entry.previousAverage==='string'&&/^[1-5](?:\.\d{1,2})?$/.test(entry.previousAverage)?Number(entry.previousAverage):null
 const impact=before===null?`Ø ${number(c.average)} · ${c.count===1?'первая':'до: нет данных'}`:`Ø ${number(before)} → ${number(c.average)} · ${delta(round(c.average-before))}`
 const latest=c.recent?c.recent.map(([v,w])=>`${v}${w===1?'':'×'+w}`).join(' · '):'— даты неясны'
 const risk=c.average<4.5?'🔴 риск':c.count<3?'🟡 мало оценок':c.weekDelta!==null&&c.weekDelta<0?'🟡 снижение':c.average<4.7?'🟡 малый запас':'🟢 запас'
 const target=c.target===null?'':c.target>0?` · ещё ${c.target}×5 по МЭШ`:''
 return [first,`Последние: ${latest}`,impact,`7д ${c.weekDelta===null?'—':delta(c.weekDelta)} · 5: ${c.fivesPercent}%`,`🎯 5: ${risk}${target}`]
}
