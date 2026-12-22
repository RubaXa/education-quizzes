import { describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { buildDayDashboardIndex, meshScopedDashboard } from './dashboard-index.mjs'

/** @see ../docs/modules/school-diary/school-calendar.md#сбор */
it('retains an owned calendar across day republishing and rejects another child’s local source', () => {
  const local = mkdtempSync(resolve(tmpdir(), 'education-calendar-'))
  const owner = { familyId: 'family', childId: 'child' }
  const calendar = { schemaVersion: 1, source: 'mesh', from: '2026-09-01', to: '2027-08-31', checkedAt: '2026-10-19T00:00:00Z',
    revision: 'a'.repeat(64), vacations: [{ from: '2026-10-24', to: '2026-11-01', title: 'Каникулы' }] }
  try {
    mkdirSync(resolve(local, 'diary'))
    writeFileSync(resolve(local, 'context.json'), JSON.stringify(owner))
    writeFileSync(resolve(local, 'diary', 'school-calendar.json'), JSON.stringify({ ...calendar, owner }))
    for (const role of ['parent', 'student']) {
      const index = buildDayDashboardIndex(local, {}, role, new Date('2026-10-19T10:00:00Z'))
      expect(index.schoolCalendar).toEqual(calendar)
      expect(index.days.at(-1).date).toBe('2026-11-29')
    }
    rmSync(resolve(local, 'diary', 'school-calendar.json'))
    expect(buildDayDashboardIndex(local, {}, 'parent', new Date('2026-10-19T10:00:00Z'), calendar).schoolCalendar).toEqual(calendar)
    writeFileSync(resolve(local, 'diary', 'school-calendar.json'), JSON.stringify({ ...calendar, owner: { ...owner, childId: 'other' } }))
    expect(() => buildDayDashboardIndex(local, {}, 'parent')).toThrow('school_calendar_owner_mismatch')
  } finally { rmSync(local, { recursive: true, force: true }) }
})

describe('dashboard homework references', () => {
  it('keeps control preparation alongside the existing course slot in both roles',()=>{
    const local=mkdtempSync(resolve(tmpdir(),'education-control-preparation-'))
    try{
      mkdirSync(resolve(local,'diary'))
      const slot={mode:'until-complete',dates:['2026-11-16'],availableFrom:'2026-11-16',preparationThrough:'2026-11-18',dueDate:'2026-11-19'}
      const source={targetDate:'2026-11-19',subjects:[{name:'Спецкурс',tasks:[{id:'sheet',problems:[{id:'p'}]}]},{name:'Русский язык',tasks:[{id:'control',kind:'check',testToken:'quiz-token'}]}],testPlacements:[{taskId:'control',token:'quiz-token'}],weekendSlot:{...slot,title:'Текущий лист',taskIds:['sheet']},controlPreparationSlot:{...slot,title:'Подготовка',taskIds:['control']}}
      writeFileSync(resolve(local,'day-source-2026-11-18.json'),JSON.stringify(source))
      for(const role of ['student','parent']){
        const rows=buildDayDashboardIndex(local,{'2026-11-18':{[role]:role+'-page'}},role,new Date('2026-11-17T10:00:00Z')).weekendWork
        expect(rows).toHaveLength(2)
        expect(rows.map(row=>[row.kind,row.taskIds])).toEqual([['course',['sheet']],['control',['control']]])
      }
    }finally{rmSync(local,{recursive:true,force:true})}
  })
  it('projects a source-linked self-check into both weekend roles without inventing photo problems', () => {
    const local = mkdtempSync(resolve(tmpdir(), 'education-weekend-quiz-'))
    try {
      mkdirSync(resolve(local, 'diary'))
      const source = { targetDate: '2026-11-16', subjects: [{ id: 'russian', name: 'Русский язык', tasks: [{ id: 'control', kind: 'check', testToken: 'quiz-token', lessonDate: '2026-11-16' }] }],
        testPlacements: [{ token: 'quiz-token', taskId: 'control', subjectId: 'russian' }],
        weekendSlot: { dates: ['2026-11-14', '2026-11-15'], title: 'Подготовка к контрольной', taskIds: ['control'] } }
      writeFileSync(resolve(local, 'day-source-2026-11-15.json'), JSON.stringify(source))
      for (const role of ['student', 'parent']) expect(buildDayDashboardIndex(local, { '2026-11-15': { [role]: role + '-page' } }, role, new Date('2026-11-14T10:00:00Z')).weekendWork).toContainEqual(expect.objectContaining({ dayToken: role + '-page', taskIds: ['control'], dueDate: '2026-11-16' }))
      source.testPlacements = []
      writeFileSync(resolve(local, 'day-source-2026-11-15.json'), JSON.stringify(source))
      expect(() => buildDayDashboardIndex(local, { '2026-11-15': { student: 'page' } }, 'student')).toThrow('Выходная работа')
    } finally { rmSync(local, { recursive: true, force: true }) }
  })
  it('keeps continuous preparation linked to the original Thursday page on Monday and beyond its lesson week', () => {
    const local = mkdtempSync(resolve(tmpdir(), 'education-continuous-'))
    try {
      mkdirSync(resolve(local, 'diary'))
      writeFileSync(resolve(local, 'day-source-2026-11-11.json'), JSON.stringify({ targetDate: '2026-11-12',
        subjects: [{ name: 'Спецкурс', tasks: [{ id: 'sheet', lessonDate: '2026-11-12', problems: [{ id: 'p1' }] }] }],
        weekendSlot: { mode: 'until-complete', availableFrom: '2026-11-07', preparationThrough: '2026-11-10', dates: ['2026-11-07'], title: 'Спецкурс', taskIds: ['sheet'] } }))
      for (const role of ['student', 'parent']) {
        const index = buildDayDashboardIndex(local, { '2026-11-11': { [role]: 'original-page' } }, role, new Date('2026-11-16T10:00:00Z'))
        expect(index.weekendWork).toContainEqual(expect.objectContaining({ dayToken: 'original-page', taskIds: ['sheet'], availableFrom: '2026-11-07', preparationThrough: '2026-11-10' }))
      }
    } finally { rmSync(local, { recursive: true, force: true }) }
  })
  it('links an exact Friday pointer to the published Thursday assignment', () => {
    const local = mkdtempSync(resolve(tmpdir(), 'education-week-'))
    try {
      mkdirSync(resolve(local, 'diary'))
      const base = (date, id, description) => ({ complete: true, date, fetchedAt: '2026-10-12T12:00:00Z',
        schedule: [], assignments: [{ sourceItemId: id, subjectName: 'Спецкурс по математике',
          homeworkEntries: [{ id, description }], detailStatus: 'loaded' }] })
      for (const [date, id, description] of [
        ['2026-10-15', '1', 'Решать задачи из файла.'],
        ['2026-10-16', '2', 'Смотри задание на четверг.'],
      ]) writeFileSync(resolve(local, 'diary', `snapshot-${date}.json`), JSON.stringify(base(date, id, description)))
      writeFileSync(resolve(local, 'day-source-2026-10-14.json'), JSON.stringify({ targetDate: '2026-10-15' }))
      const index = buildDayDashboardIndex(local, { '2026-10-14': { student: 'thursday-page' } }, 'student', new Date('2026-10-12T12:00:00Z'))
      expect(index.days.find((day) => day.date === '2026-10-16').homeworkDayToken).toBe('thursday-page')
    } finally { rmSync(local, { recursive: true, force: true }) }
  })

  it('routes a family task due Friday from Thursday and Friday dashboard entries to the Thursday page', () => {
    const local = mkdtempSync(resolve(tmpdir(), 'education-family-homework-'))
    try {
      mkdirSync(resolve(local, 'diary'))
      const snapshot = (date, assignments = []) => ({ complete: true, date, fetchedAt: `${date}T08:00:00Z`,
        schedule: date === '2026-10-22' ? [{ subject_name: 'Русский язык', start_at: '09:00', finish_at: '09:45' }] : [], assignments })
      for (const date of ['2026-10-22', '2026-10-23']) writeFileSync(resolve(local, 'diary', `snapshot-${date}.json`), JSON.stringify(snapshot(date)))
      writeFileSync(resolve(local, 'day-source-2026-10-22.json'), JSON.stringify({ targetDate: '2026-10-23' }))
      const familyTask = { id: 'family-russian-essay-2026-10-23', sourceSystem: 'family', dayProjectionVersion: 1, dueDate: '2026-10-23',
        title: 'Подготовка к сочинению', publication: 'active' }
      const index = buildDayDashboardIndex(local, { '2026-10-22': { student: 'thursday-page' } }, 'student', new Date('2026-10-22T10:00:00Z'), null, [familyTask])
      expect(index.days.find((day) => day.date === '2026-10-23').homework).toContainEqual({ subject: 'Русский язык', text: 'Подготовка к сочинению' })
      expect(index.days.find((day) => day.date === '2026-10-22').homeworkDayToken).toBeNull()
      expect(index.days.find((day) => day.date === '2026-10-23').homeworkDayToken).toBe('thursday-page')
    } finally { rmSync(local, { recursive: true, force: true }) }
  })
})

it('preserves old confirmed weekend work and dates outside the actual mesh window',()=>{
 const prior={days:[{date:'2026-10-14',homework:['old']},{date:'2026-12-22',homework:['prior']}],weekendWork:[{lessonDate:'2026-10-14',taskIds:['old-slot']}],dayCanonicalTokens:{old:'old-ref'}}
 const candidate={today:'2026-12-22',days:[{date:'2026-10-14',homework:[]},{date:'2026-12-22',homework:['new']}],weekendWork:[],dayCanonicalTokens:{new:'new-ref'}}
 const merged=meshScopedDashboard(candidate,prior)
 expect(merged.days).toEqual([prior.days[0],candidate.days[1]])
 expect(merged.weekendWork).toEqual(prior.weekendWork)
 expect(merged.dayCanonicalTokens).toEqual({old:'old-ref',new:'new-ref'})
})
