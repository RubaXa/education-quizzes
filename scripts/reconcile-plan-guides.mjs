/** @see ../docs/modules/synchronization/plan-generation.md#private-guide-fingerprints */
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { Timestamp } from '@google-cloud/firestore'
import { operatorFirestore } from './lib/admin-firebase.mjs'
import { planGuideReconciliation, hydratePublishedGuides } from '../day/plan-guide-reconciliation.mjs'
import { sourcePlanFingerprint } from '../day/pipeline-contract.mjs'

/** One bounded transaction per exact day, no public content or pupil-result writes. */
export async function main(args = process.argv.slice(2), deps = {}) {
  const [dateList, ...flags] = args
  const apply = flags.includes('--apply'), hydrateOnly = flags.includes('--hydrate-for-publication')
  const dates = [...new Set((dateList ?? '').split(','))]
  if (flags.length > 2 || new Set(flags).size !== flags.length || !dates.length || dates.length > 40 || dates.some(date => !/^\d{4}-\d{2}-\d{2}$/.test(date))
    || flags.some(flag => !['--apply', '--dry-run', '--hydrate-for-publication'].includes(flag))
    || apply && flags.includes('--dry-run')) throw new Error('guide_plan_usage')
  const root = deps.root ?? process.cwd(), local = resolve(root, '.local')
  const read = deps.read ?? (file => readFileSync(file, 'utf8'))
  const json = name => JSON.parse(read(resolve(local, name)))
  const links = json('day-links.json'), owner = json('family-access.json').legacyDayOwner
  const db = deps.db ?? operatorFirestore({ cwd: root })
  const output = deps.write ?? (value => process.stdout.write(value))
  const rows = []
  const sha = value => createHash('sha256').update(value).digest('hex')
  try {
    for (const date of dates) {
      const sourcePath = resolve(local, `day-source-${date}.json`), before = read(sourcePath), source = JSON.parse(before), pair = links[date]
      if (!pair?.student || !pair.parent) throw new Error('guide_plan_missing_pair')
      const ids = [...new Set(source.subjects.flatMap(subject => subject.tasks.flatMap(task => [task.id, ...(task.problems ?? []).map(problem => problem.id)])))]
      const pageRefs = [db.doc(`dayPages/${pair.student}`), db.doc(`dayPages/${pair.parent}`)]
      const ownerRef = db.doc(`dayOwners/${pair.student}`)
      const guideRefs = ids.map(id => db.doc(`dayTaskGuides/${pair.student}/items/${id}`))
      const result = await db.runTransaction(async transaction => {
        const [liveOwner, student, parent, ...guides] = await transaction.getAll(ownerRef, ...pageRefs, ...guideRefs)
        if (liveOwner.data()?.familyId !== owner.familyId || liveOwner.data()?.childId !== owner.childId
          || sha(read(sourcePath)) !== sha(before)) throw new Error('guide_plan_concurrent_change')
        const pages = { student: student.data(), parent: parent.data() }
        for (const role of ['student', 'parent']) if (pages[role]?.kind !== role || pages[role].familyId !== owner.familyId
          || pages[role].childId !== owner.childId || pages[role].date !== date || pages[role].targetDate !== source.targetDate) throw new Error('guide_plan_owner_or_role_mismatch')
        const records = guides.map((snapshot, index) => ({ taskId: ids[index], guide: snapshot.exists ? snapshot.data() : null }))
        if (hydrateOnly) {
          const hydrated = hydratePublishedGuides({ source, records, owner })
          return { source: hydrated, changed: JSON.stringify(hydrated) !== JSON.stringify(source), proven: false,
            fingerprint: sourcePlanFingerprint(hydrated), previousFingerprint: pages.student.sourcePlanFingerprint, candidates: 0 }
        }
        let familyAssignments = []
        if ([...pages.student?.subjects ?? [], ...pages.parent?.subjects ?? []].some(subject => subject.tasks?.some(task => task.familyOrigin))) {
          const snapshot = await transaction.get(db.collection(`families/${owner.familyId}/children/${owner.childId}/tasks`)
            .where('dueDate', '==', source.targetDate))
          familyAssignments = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
        }
        const plan = planGuideReconciliation({ source, pages, records, owner, familyAssignments })
        if (apply && plan.changed && plan.fingerprint !== plan.previousFingerprint) {
          const updatedAt = Timestamp.now()
          for (const ref of pageRefs) transaction.update(ref, { sourcePlanFingerprint: plan.fingerprint, updatedAt })
          for (const [index, snapshot] of guides.entries()) if (snapshot.exists) {
            transaction.update(guideRefs[index], { sourcePlanFingerprint: plan.fingerprint, updatedAt })
          }
        }
        return plan
      })
      if (apply) {
        if (sha(read(sourcePath)) !== sha(before)) throw new Error('guide_plan_concurrent_local_change')
        if (result.changed) {
          const backup = `${sourcePath}.before-guide-reconciliation-${Date.now()}`
          writeFileSync(backup, before, { mode: 0o600, flag: 'wx' })
          const temporary = `${sourcePath}.${process.pid}.tmp`
          writeFileSync(temporary, `${JSON.stringify(result.source, null, 2)}\n`, { mode: 0o600 }); renameSync(temporary, sourcePath)
        }
        const [student, parent] = await db.getAll(...pageRefs)
        if ([student, parent].some(snapshot => snapshot.data()?.sourcePlanFingerprint !== (hydrateOnly ? result.previousFingerprint : result.fingerprint))) throw new Error('guide_plan_readback_mismatch')
      }
      const row = { date, proven: result.proven, changed: result.changed, candidates: result.candidates,
        previousFingerprint: result.previousFingerprint, fingerprint: result.fingerprint, applied: apply,
        ...(hydrateOnly ? { publicationStillRequired: true } : {}), ...(apply ? { bothRolesVerified: true } : {}) }
      rows.push(row); output(`${JSON.stringify(row)}\n`)
    }
    if (apply && !deps.noReceipt) {
      writeFileSync(resolve(local, `plan-guide-reconciliation-${Date.now()}.json`), JSON.stringify({ schemaVersion: 1, owner, rows }, null, 2), { mode: 0o600, flag: 'wx' })
    }
    return rows
  } finally { if (!deps.keepOpen) await db.terminate() }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
