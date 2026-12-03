/** @see ../../docs/shared/design/telegram.md#grade-summary */
import {describe,it,expect} from 'vitest'
import {normalizeMeshObservation} from './adapters/source-mesh.mjs'
import {normalizeSourceRecords} from './application/source-pipeline.mjs'
import {diffCompleteSnapshots} from './domain/diff.mjs'
import {renderNotificationDigestParts,isValidNotificationPart} from './domain/renderer.mjs'
import {gradeContext,parseGradeContext} from '../education-presentation/grade-notification.mjs'

const scope={source:'mesh',kind:'grades',familyId:'f',childId:'c',sourceAccountId:'a'.repeat(64),sourcePersonId:'p',subjectId:'1',periodKey:'2026-11-23'}
const mark=(id,value,date,weight=1)=>({id,value:String(value),date,weight,control_form_name:'Учебная работа'})
const observe=(marks,average,at='2026-12-03T09:00:00Z')=>{
 const result=normalizeMeshObservation({scope,childName:'Ученик А',observedAt:at,marks:[{subject_id:1,subject_name:'Математика',start:'2026-11-23',end:'2027-02-21',count:marks.length,average:String(average),marks,target:{value:5,remain:0}}]})
 return {complete:true,records:normalizeSourceRecords(result.records),observationSequence:1}
}
const difference=(previous,current)=>diffCompleteSnapshots({source:'mesh',scopeKey:'scope',familyId:'f',childId:'c',previous,current:{...current,observationSequence:2},detectedAt:'2026-12-03T09:00:00Z'})
describe('full Mesh grade journal → compact Telegram digest',()=>{
 it('shows the weighted change, recent marks, seven-day change and a real percentage',()=>{
  const a=mark(1,4,'2026-11-24'),b=mark(2,5,'2026-11-30',2),c=mark(3,5,'2026-12-03')
  const diff=difference(observe([a,b],4.67),observe([a,b,c],4.75))
  expect(diff.events).toHaveLength(1)
  const parts=renderNotificationDigestParts(diff.events,'family')
  expect(parts.every(isValidNotificationPart)).toBe(true)
  const text=parts[0].plaintext
  expect(text).toContain('+5')
  expect(text).toContain('4,67 → 4,75')
  expect(text).toContain('↑0,08')
  expect(text).toContain('7д ↑0,75')
  expect(text).toContain('5: 67%')
  expect(text).toContain('4 · 5×2 · 5')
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
  expect(text.match(/Ø/g)).toHaveLength(1)
  expect(text.match(/\+5/g)).toHaveLength(2)
 })
 it('keeps a corrected old mark distinct and flags a decline rather than inventing a probability',()=>{
  const diff=difference(observe([mark(1,5,'2026-11-24'),mark(2,5,'2026-12-02')],5),observe([mark(1,5,'2026-11-24'),mark(2,3,'2026-12-02')],4))
  const text=renderNotificationDigestParts(diff.events,'family')[0].plaintext
  expect(text).toContain('5 → 3')
  expect(text).toContain('5,00 → 4,00')
  expect(text).toContain('↓1,00')
  expect(text).toContain('🔴 риск')
  expect(text).not.toContain('шанс')
 })
 it('does not invent a previous average for the first mark, a week without a baseline, or unknown weights',()=>{
  const diff=difference(observe([],0),observe([mark(1,5,'2026-12-03')],5))
  const text=renderNotificationDigestParts(diff.events,'family')[0].plaintext
  expect(text).toContain('первая')
  expect(text).toContain('7д —')
  expect(text).toContain('мало оценок')
  expect(text).not.toContain('0,00 → 5,00')
  const unknown=observe([mark(1,4,'2026-11-24',null),mark(2,5,'2026-12-03')],4.5)
  expect(unknown.records[0].fields.gradeContext).toBeUndefined()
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
