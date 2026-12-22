/** @see ../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { readJson } from '../diary/local-store.mjs'
import { assertDispatchFence } from '../sync/dispatch-fence.mjs'
import { daySourceRevision } from '../sync/day-source-revision.mjs'
import { dashboardSchedule } from '../day/dashboard-index.mjs'
import { dayDashboardShapeErrors } from '../day/data-contract.mjs'

export const scheduleRevision = snapshot => createHash('sha256').update(JSON.stringify([snapshot.date,dashboardSchedule(snapshot.schedule)])).digest('hex')
const matches = (value,owner,role) => value?.familyId===owner.familyId && value?.childId===owner.childId && value?.kind===role

/** Schedule projection can be published before analysis without claiming homework readiness. */
export async function publishInitialSchedule(db,owner,{fencePath=null}={}) {
  const tokens=owner.workspace && readJson(owner.workspace,'day-dashboard-links.json')
  if (!tokens?.student || !tokens.parent) return {state:'blocked',reason:'dashboard-links-missing'}
  const snapshots=(owner.days??[]).filter(day=>day.complete)
  const refs=['student','parent'].map(role=>db.doc(`dayDashboards/${tokens[role]}`))
  const expected=await db.runTransaction(async tx=>{
    await assertDispatchFence(db,tx,fencePath)
    const existing=await Promise.all(refs.map(ref=>tx.get(ref)))
    const result=[]
    for(const [index,role] of ['student','parent'].entries()){
      const current=existing[index].data()
      if(!matches(current,owner,role))throw Error('schedule-dashboard-owner-mismatch')
      const days=new Map((current.days??[]).map(day=>[day.date,day]))
      for(const snapshot of snapshots){
        const prior=days.get(snapshot.date)??{date:snapshot.date,complete:false,checkedAt:null,sourceRevision:null,homework:[],dayToken:null,homeworkDayToken:null}
        if(Date.parse(prior.scheduleCheckedAt??prior.checkedAt??'')>Date.parse(snapshot.fetchedAt))throw Error('schedule-revision-superseded')
        days.set(snapshot.date,{...prior,complete:prior.complete===true&&prior.sourceRevision===daySourceRevision(snapshot),schedule:dashboardSchedule(snapshot.schedule),scheduleRevision:scheduleRevision(snapshot),scheduleCheckedAt:snapshot.fetchedAt,scheduleComplete:true})
      }
      const next=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date))
      if(dayDashboardShapeErrors({...current,days:next}).length)throw Error('schedule-dashboard-shape-invalid')
      if(!isDeepStrictEqual(current.days,next))tx.update(refs[index],{days:next})
      result.push(next)
    }
    return result
  })
  for(const [index,role] of ['student','parent'].entries()){
    const actual=(await refs[index].get()).data()
    if(!matches(actual,owner,role)||!isDeepStrictEqual(actual.days,expected[index]))throw Error('schedule-dual-role-readback-mismatch')
  }
  return {state:'verified',dates:snapshots.length,reference:`schedule:${owner.familyId}:${owner.childId}:both-roles`}
}
