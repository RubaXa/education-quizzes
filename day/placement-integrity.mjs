/** @see ../docs/decisions/source-completion-consistency-2026-11-01.md */
/** @see ../docs/decisions/informatics-assessment-2026-11-01.md */
import { assignmentShapeErrors, dayPageShapeErrors } from './data-contract.mjs'

/** Deterministic graph checks for a staged/published day. An assignment document
 * is checked separately by the publisher before the Firestore batch commits.
 * @see ../docs/modules/families/access-and-state.md#integrity-gates */
export function placementIntegrityErrors(page) {
  const errors = dayPageShapeErrors(page)
  if (!page || !Array.isArray(page.subjects)) return errors
  const tasks = new Map()
  for (const subject of page?.subjects ?? []) for (const task of subject.tasks ?? []) {
    if (tasks.has(task.id)) errors.push(`Повторяется taskId ${task.id}.`)
    tasks.set(task.id, { task, subjectId: subject.id })
  }
  const byTask = new Set(), byToken = new Set()
  for (const placement of page?.testPlacements ?? []) {
    const token = placement?.token
    if (!/^[A-Za-z0-9_-]{24,64}$/.test(token ?? '')) errors.push(`Некорректный токен теста у ${placement?.taskId ?? 'отдельного теста'}.`)
    if (byToken.has(token)) errors.push('Один токен теста указан дважды.')
    byToken.add(token)
    if (placement.relatedTaskId && placement.optional !== undefined) {
      const related = tasks.get(placement.relatedTaskId)
      if (placement.taskId || placement.optional !== true || !related || related.subjectId !== placement.subjectId
        || related.task.outputKind !== 'platform-result' || related.task.testToken) errors.push('Дополнительный тест платформы должен быть отдельным optional-пунктом того же предмета.')
    }
    if (!placement.taskId) continue
    const owner = tasks.get(placement.taskId)
    if (!owner) errors.push(`Тест ссылается на отсутствующее задание ${placement.taskId}.`)
    else if (owner.subjectId !== placement.subjectId || owner.task.testToken !== token) {
      errors.push(`Тест ${placement.taskId} не совпадает с токеном и предметом задания.`)
    }
    if (byTask.has(placement.taskId)) errors.push(`Два теста привязаны к одному заданию ${placement.taskId}.`)
    byTask.add(placement.taskId)
  }
  for (const [taskId, { task }] of tasks) {
    if (task.testToken && !byTask.has(taskId)) errors.push(`Задание ${taskId} имеет testToken без testPlacement.`)
  }
  // Old day pages keep an archive of prior material links for cross-day evidence.
  // Only a current task claiming linked pages must have its own readable link.
  for (const [taskId, { task }] of tasks) if (task.materialStatus?.state === 'textbook-page-linked'
    && !(page?.materialLinks?.[taskId] ?? []).some((link) => link.sourceType === 'textbook-page')) {
    errors.push(`Для задания ${taskId} нет заявленной страницы учебника.`)
  }
  for (const taskId of Object.keys(page?.taskPageRefs ?? {})) if (!tasks.has(taskId)) {
    errors.push(`Страницы учебника ссылаются на отсутствующее задание ${taskId}.`)
  }
  return errors
}

export function assertPlacementIntegrity(page) {
  const errors = placementIntegrityErrors(page)
  if (errors.length) throw new Error(`Нарушена целостность страницы дня: ${errors.join(' ')}`)
}

/** Historical evidence subscriptions must resolve to an actual student page of this child.
 * A publisher may refer to another student page staged in the same atomic batch. */
export async function assertEvidencePageLinksExist(db, page, stagedPages = {}) {
  await Promise.all([...new Set(page.evidenceDayTokens ?? [])].map(async token => {
    const staged = stagedPages[token]
    const [linked, owner] = staged ? [staged, staged] : await Promise.all([
      db.doc(`dayPages/${token}`).get().then(snapshot => snapshot.data()),
      db.doc(`dayOwners/${token}`).get().then(snapshot => snapshot.data()),
    ])
    if (!linked || linked.kind !== 'student' || linked.familyId !== page.familyId || linked.childId !== page.childId) {
      throw new Error('Связанная страница истории отсутствует или принадлежит другой семье.')
    }
    if (!owner || owner.familyId !== page.familyId || owner.childId !== page.childId) {
      throw new Error('Владелец связанной страницы истории не подтверждён.')
    }
  }))
}

/** A resolved source may reuse an original attached to another day of the same child.
 * Validate each retained original and the precise continuation target before accepting that edge. */
export async function assertResolvedMaterialLinksExist(db, page, stagedPages = {}) {
  for (const subject of page.subjects ?? []) for (const task of subject.tasks ?? []) {
    const request = task.materialRequest, continuation = request?.presentation?.continuation
    if (request?.state !== 'resolved' || !continuation) continue
    const target = stagedPages[continuation.dayToken] ?? (await db.doc(`dayPages/${continuation.dayToken}`).get()).data()
    const targetOwner = (await db.doc(`dayOwners/${continuation.dayToken}`).get()).data()
    if (target?.kind !== 'student' || ![target, targetOwner].every(value => value?.familyId === page.familyId && value.childId === page.childId)
      || !target.subjects?.some(subject => subject.tasks?.some(task => task.id === continuation.taskId))) throw Error('Источник разрешённого запроса указывает на неподтверждённое назначение.')
    const own = page.canonicalToken ?? page.viewTokens?.student ?? page.studentToken
    const sources = [...new Set([own, ...(page.evidenceDayTokens ?? []), continuation.dayToken].filter(Boolean))]
    let linkedOriginal = false
    for (const uploadId of request.uploadIds ?? []) {
      const matches = await Promise.all(sources.map(async token => ({token, upload:(await db.doc(`dayUploads/${token}/files/${uploadId}`).get()).data()})))
      const valid = matches.filter(({token,upload}) => (upload?.taskId===task.id && (token!==continuation.dayToken||token===own) || upload?.taskId===continuation.taskId && token===continuation.dayToken)
        && upload.status === 'reviewed' && upload.storage?.state === 'stored' && /^[a-f0-9]{64}$/.test(upload.storage?.sha256 ?? ''))
      if (valid.length !== 1) throw Error('Исходный файл разрешённого запроса отсутствует или неоднозначен.')
      if (valid[0].token === continuation.dayToken && valid[0].upload.taskId===continuation.taskId) linkedOriginal = true
    }
    if (!linkedOriginal) throw Error('Связанный запрос не содержит оригинала из указанного назначения.')
  }
}

/** Validate the actual Firestore edges before a new day revision is committed.
 * Legacy assignments without owner fields remain readable; conflicting owners do not. */
export async function assertAssignmentLinksExist(db, page) {
  assertPlacementIntegrity(page)
  for (const placement of page.testPlacements ?? []) {
    const [assignment, boardEntry] = await Promise.all([
      db.doc(`assignments/${placement.token}`).get(),
      db.doc(`dashboard/${page.boardToken}/assignments/${placement.token}`).get(),
    ])
    if (!assignment.exists || !boardEntry.exists) {
      throw new Error(`Тест ${placement.taskId ?? placement.subjectId} отсутствует в задании или списке роли; день не выпускается.`)
    }
    const owner = assignment.data()
    const assignmentErrors = assignmentShapeErrors(owner)
    if (assignmentErrors.length) throw new Error(`Тест ${placement.taskId ?? placement.subjectId} нарушает схему: ${assignmentErrors.join(' ')}`)
    if (boardEntry.data()?.testId !== owner.testId) throw new Error(`Список роли указывает не на тот тест ${placement.taskId ?? placement.subjectId}.`)
    if (page.familyId && page.childId && (owner.familyId && owner.familyId !== page.familyId
      || owner.childId && owner.childId !== page.childId)) {
      throw new Error(`Тест ${placement.taskId ?? placement.subjectId} связан с другой семьёй или ребёнком.`)
    }
  }
}


/** Refuse a checkout whose saved role boards disagree with an existing family day. */
export async function assertRoleBoardContinuity(db, links, owner, roleTokens, { allowBootstrap = false } = {}) {
  if (!owner?.familyId || !owner?.childId) throw Error('Нет подтверждённого владельца ролевых списков.')
  for (const role of ['student', 'parent']) {
    const token = roleTokens[role]
    if (!/^[A-Za-z0-9_-]{24,64}$/.test(token ?? '')) throw Error('Ролевой список не подтверждён.')
    let confirmed = false
    for (const date of Object.keys(links).sort().reverse()) {
      if (!links[date]?.[role]) continue
      const snapshot = await db.doc(`dayPages/${links[date][role]}`).get()
      if (!snapshot.exists) continue
      const page = snapshot.data()
      if (page.familyId !== owner.familyId || page.childId !== owner.childId) continue
      if (page.kind !== role || page.boardToken !== token) throw Error('Рабочий каталог содержит другой ролевой список. Проверьте семейную привязку.')
      confirmed = true
      break
    }
    if (!confirmed && !allowBootstrap) throw Error('Не найден опубликованный день, подтверждающий ролевой список ребёнка.')
  }
  if (roleTokens.owner !== undefined) {
    if (!/^[A-Za-z0-9_-]{24,64}$/.test(roleTokens.owner)) throw Error('Список владельца тестов не подтверждён.')
    const recent = await db.collection(`dashboard/${roleTokens.parent}/assignments`).orderBy('createdAt', 'desc').limit(10).get()
    for (const entry of recent.docs) {
      const assignment = (await db.doc(`assignments/${entry.id}`).get()).data()
      if (assignment?.familyId !== owner.familyId || assignment?.childId !== owner.childId) continue
      const indices = await Promise.all(['owner','student'].map(role => db.doc(`dashboard/${roleTokens[role]}/assignments/${entry.id}`).get()))
      if (indices.some(index => !index.exists || index.data().testId !== assignment.testId || index.data().previewToken !== entry.data().previewToken)) throw Error('Список владельца или ученика не совпадает с действующим родительским списком.')
      return
    }
    if (!recent.empty) throw Error('Не найден подтверждённый тест семьи в родительском списке.')
    const other = await Promise.all(['owner','student'].map(role => db.collection(`dashboard/${roleTokens[role]}/assignments`).limit(1).get()))
    if (other.some(index => !index.empty)) throw Error('Первый тест требует пустых согласованных ролевых списков.')
  }
}
