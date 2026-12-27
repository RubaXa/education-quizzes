/** @see ../../docs/shared/design/telegram.md#grade-summary */
export type GradeContext = {v:1;average:number;count:number;recent:[number,number][]|null;weekDelta:number|null;fivesPercent:number;target:number|null}
export function gradeContext(subject:unknown,observedAt:string):GradeContext|null
export function parseGradeContext(value:unknown):GradeContext|null
export function previousGradeAverage(record:unknown,previous:unknown[],current:unknown[]):number|null
export function gradeDate(label:string):string
export function gradeNotificationLines(entry:Record<string,unknown>,showAverage?:boolean):string[]
