/** A lesson subject owns N independent MESH assignments. Nested problem counts
 * describe only their own assignment. @see ../../docs/modules/school-diary/day-page.md#multiple-assignments */
export function assignmentProgress<T extends { id: string }>(tasks: T[], itemsFor: (task: T) => { state: string }[]) {
  const required = tasks.map(itemsFor).filter((items) => items.length > 0)
  const completed = required.filter((items) => items.every((item) => item.state === 'done')).length
  return { total: tasks.length, requiredTotal: required.length, completed, complete: required.length > 0 && completed === required.length, multiple: tasks.length > 1 }
}

export function assignmentTitle(task: { title: string }, index: number, count: number) {
  return count > 1 ? `Задание ${index + 1} · ${task.title}` : task.title
}

/** Display-only context removal, preserving the original teacher title in storage/aria.
 * @see ../../docs/decisions/consistent-subject-headers-2026-11-29.md */
export function contextualAssignmentTitle(title:string,subjectName:string){
 const prefixes=[subjectName,...(/спецкурс|специальный курс/i.test(subjectName)?['Спецкурс','Специальный курс']:[])]
 for(const prefix of prefixes.sort((a,b)=>b.length-a.length)){
  if(title.slice(0,prefix.length).toLocaleLowerCase('ru')!==prefix.toLocaleLowerCase('ru'))continue
  const rest=title.slice(prefix.length)
  const match=rest.match(/^\s*(?:[·:—–]|-\s)\s*(.+)$/u)
  if(match?.[1].trim())return match[1].trim()
 }
 return title
}
