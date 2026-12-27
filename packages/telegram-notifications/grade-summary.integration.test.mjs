/** @see ../../docs/shared/design/telegram.md#grade-summary */
import {normalizeEducationEvent} from '../education-runtime/event-queue.mjs'
import {createEducationEventHandlers} from './application/education-event-routing.mjs'
import {createMemoryStore} from './adapters/memory.mjs'
import {NotificationService} from './application/notifications.mjs'
import {describe,it,expect} from 'vitest'
import {normalizeMeshObservation} from './adapters/source-mesh.mjs'
import {normalizeSourceRecords} from './application/source-pipeline.mjs'
import {diffCompleteSnapshots} from './domain/diff.mjs'
import {renderNotificationDigestParts,isValidNotificationPart,renderEvent} from './domain/renderer.mjs'
import {gradeContext,parseGradeContext} from '../education-presentation/grade-notification.mjs'

const scope={source:'mesh',kind:'grades',familyId:'f',childId:'c',sourceAccountId:'a'.repeat(64),sourcePersonId:'p',subjectId:'1',periodKey:'2026-11-23'}
const mark=(id,value,date,weight=1)=>({id,value:String(value),date,weight,control_form_name:'Учебная работа'})
const observe=(marks,average,at='2026-12-03T09:00:00Z')=>{
 const result=normalizeMeshObservation({scope,childName:'Ученик А',observedAt:at,marks:[{subject_id:1,subject_name:'Математика',start:'2026-11-23',end:'2027-02-21',count:marks.length,average:String(average),marks,target:{value:5,remain:0}}]})
 return {complete:true,records:normalizeSourceRecords(result.records),observationSequence:1}
}
const difference=(previous,current)=>diffCompleteSnapshots({source:'mesh',scopeKey:'scope',familyId:'f',childId:'c',previous,current:{...current,observationSequence:2},detectedAt:'2026-12-03T09:00:00Z'})
describe('full Mesh grade journal → compact Telegram digest',()=>{
 it('keeps both same-day marks and the weighted change through actual Mesh queue normalization',async()=>{
  const initial=[5,3,5,5,4,5,4,5].map((v,i)=>mark(i+1,v,'2026-11-26',[3,7].includes(i)?2:1))
  const pair=[4,5].map((v,i)=>({...mark(i+9,v,'2026-12-03'),control_form_name:'Сочинение'}))
  const {events}=difference(observe(initial,4.60),observe([...initial,...pair],4.58))
  const store=createMemoryStore()
  const notificationService=new NotificationService({
   eventLedger:store.eventLedger,outbox:store.outbox,renderer:renderEvent,
   recipients:{async resolveVerified(){return []}},membership:{async isActiveMember(){return false}},
   delivery:{async send(){throw Error('unexpected transport')}},workerId:'grade-test',clock:()=>new Date('2026-12-03T09:00:00Z'),
  })
  const routes=createEducationEventHandlers({notificationService})
  for (const event of events) {
   const row=await normalizeEducationEvent({source:'mesh',sourceRef:{kind:'mesh',documentPath:`meshEvents/${event.scopeKey}/${event.sourceEventKey}`},
    familyId:event.familyId,childId:event.childId,actor:{type:'system',id:'mesh'},operationId:event.sourceRevision,eventType:event.eventType,payload:event})
   const handler=routes[row.eventType].find(phase=>phase.phase==='telegram-notification')
   await handler.handle(row)
   await handler.handle(row)
  }
  const delivered=[...store.events.values()]
  expect(delivered.map(event=>event.eventId)).toEqual(events.map(event=>event.eventId))
  expect(delivered).toHaveLength(2)
  const text=renderNotificationDigestParts(delivered,'family')[0].plaintext
  expect(text.split('\n')).toEqual(['Ученик А · Математика · 3 декабря','Сочинение · 4 и 5 · 4,58 ↓0,02'])
  for (const change of [{scopeKey:'c'.repeat(64)}, {fields:{subject:'Биология'}},
    {fields:{occurredLabel:'2026-12-02'}}, {fields:{childName:'Ученик Б'}},
    {eventType:'grade.changed',fields:{previousValue:'3'}}]){
   const separate={...delivered[1],...change,fields:{...delivered[1].fields,...change.fields}}
   const body=renderNotificationDigestParts([delivered[0],separate],'family')[0].plaintext
   expect(body.match(/Сочинение/g)).toHaveLength(2)
   if (change.eventType) expect(body).toContain('3 → 5 ↺')
  }
  const other=structuredClone(delivered[1])
  other.fields.title='Диктант'
  expect(renderNotificationDigestParts([delivered[0],other],'family')[0].plaintext).toContain('Диктант')
  const invalid=structuredClone(delivered[0])
  invalid.fields.gradeContext='{"url":"https://invalid.test"}'
  const discarded=await normalizeEducationEvent({source:'mesh',sourceRef:{kind:'mesh',documentPath:`meshEvents/${invalid.scopeKey}/${invalid.sourceEventKey}`},
   familyId:'f',childId:'c',actor:{type:'system',id:'mesh'},operationId:invalid.sourceRevision,eventType:'grade.created',payload:invalid})
  expect(discarded.payload.fields).not.toHaveProperty('gradeContext')
  expect(discarded.payload.fields).not.toHaveProperty('previousAverage')
 })
 it('shows the weighted change in one line beneath the header',()=>{
  const a=mark(1,4,'2026-11-24'),b=mark(2,5,'2026-11-30',2),c=mark(3,5,'2026-12-03')
  const diff=difference(observe([a,b],4.67),observe([a,b,c],4.75))
  expect(diff.events).toHaveLength(1)
  const parts=renderNotificationDigestParts(diff.events,'family')
  expect(parts.every(isValidNotificationPart)).toBe(true)
  const text=parts[0].plaintext
  expect(text.split('\n')).toHaveLength(2)
  expect(text).toContain('Учебная работа · 5 · 4,75 ↑0,08')
  expect(text).not.toMatch(/Новая оценка|Старая оценка|вероятност|2026-12-03/)
 })
 it('does not replay old grades when context is added or the weekly window rolls',()=>{
  const current=observe([mark(1,5,'2026-11-26'),mark(2,5,'2026-12-03')],5)
  const legacy=structuredClone(current)
  for(const r of legacy.records){delete r.fields.gradeContext;delete r.fields.weight;delete r.partitionKey}
  expect(difference(legacy,current).events).toEqual([])
  const later=observe([mark(1,5,'2026-11-26'),mark(2,5,'2026-12-03')],5,'2026-12-04T09:00:00Z')
  expect(difference(current,later).events).toEqual([])
  const updated=observe([mark(1,5,'2026-11-26'),mark(2,5,'2026-12-03'),mark(3,4,'2026-12-03')],4.67)
  const newEvent=difference(legacy,updated).events
  expect(newEvent).toHaveLength(1)
  expect(newEvent[0].fields.previousAverage).toBe('5')
 })
 it('compares multiple new grades with one previous period average, not each other',()=>{
  const old=mark(1,4,'2026-11-24')
  const diff=difference(observe([old],4),observe([old,mark(2,5,'2026-12-02'),mark(3,5,'2026-12-03')],4.67))
  expect(diff.events).toHaveLength(2)
  expect(diff.events.every(e=>e.fields.previousAverage==='4')).toBe(true)
  const text=renderNotificationDigestParts(diff.events,'family')[0].plaintext
  expect(text.match(/4,67 ↑0,67/g)).toHaveLength(1)
  expect(text.split('\n')).toHaveLength(3)
  expect(text).toContain('2 декабря')
  expect(text).toContain('3 декабря')
 })
 it('keeps a corrected old mark distinct and shows the drop only once',()=>{
  const diff=difference(observe([mark(1,5,'2026-11-24'),mark(2,5,'2026-12-02')],5),observe([mark(1,5,'2026-11-24'),mark(2,3,'2026-12-02')],4))
  const text=renderNotificationDigestParts(diff.events,'family')[0].plaintext
  expect(text).toContain('5 → 3')
  expect(text).toContain('4,00 ↓1,00')
  expect(text).toContain('↓1,00')
  expect(text).not.toContain('шанс')
 })
 it('does not invent a previous average for the first mark, a week without a baseline, or unknown weights',()=>{
  const diff=difference(observe([],0),observe([mark(1,5,'2026-12-03')],5))
  const text=renderNotificationDigestParts(diff.events,'family')[0].plaintext
  expect(text).toContain('Учебная работа · 5 · 5,00')
  expect(text).not.toMatch(/↑|↓|нет данных|0,00 → 5,00/)
  const unknown=observe([mark(1,4,'2026-11-24',null),mark(2,5,'2026-12-03')],4.5)
  expect(unknown.records[0].fields.gradeContext).toBeUndefined()
 })
 it('shows a real zero, excludes fabricated dynamics and keeps two identical marks',()=>{
  const before=[mark(1,5,'2026-11-24')]
  const pair=[mark(2,5,'2026-12-03'),mark(3,5,'2026-12-03')]
  const events=difference(observe(before,5),observe([...before,...pair],5)).events
  expect(renderNotificationDigestParts(events,'family')[0].plaintext.split('\n').slice(1))
    .toEqual(['Учебная работа · 5 и 5 · 5,00 →0,00'])
  const incomplete=events.map(event=>({...event,fields:{...event.fields,gradeContext:undefined}}))
  expect(renderNotificationDigestParts(incomplete,'family')[0].plaintext.split('\n').slice(1))
    .toEqual(['Учебная работа · 5 и 5'])
 })
 it('separates periods and refuses untrusted context or contradictory averages',()=>{
  const old=observe([mark(1,3,'2026-11-24')],3)
  const next=observe([mark(2,5,'2026-12-03')],5)
  next.records[0].partitionKey='b'.repeat(64)
  expect(difference(old,next).events[0].fields.previousAverage).toBeUndefined()
  const context=gradeContext({start:'2026-11-23',count:2,average:5,marks:[mark(1,5,'2026-11-26'),mark(2,5,'2026-12-03')]},'2026-12-03T09:00:00Z')
  expect(parseGradeContext(JSON.stringify({...context,secret:'https://private.test'}))).toBeNull()
  expect(parseGradeContext(JSON.stringify({...context,target:-1}))).toBeNull()
  expect(gradeContext({start:'2026-11-23',count:1,average:5,marks:[mark(1,3,'2026-12-03')]},'2026-12-03T09:00:00Z')).toBeNull()
  const unknownDates=gradeContext({start:'2026-11-23',count:2,average:5,marks:[mark(1,5,null),mark(2,5,'2026-12-03')]},'2026-12-03T09:00:00Z')
  expect(unknownDates).toMatchObject({average:5,recent:null,weekDelta:null})
 })
})
