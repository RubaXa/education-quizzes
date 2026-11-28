export type ReviewCheckState='confirmed'|'developing'|'not-met'|'unknown'|'not-applicable'
export type ReviewChecklistData={version:1;title:string;items:{id:string;label:string;state:ReviewCheckState;explanation:string;improvement?:string;evidence:{uploadId:string;location:string;quote:string}[]}[]}
export const reviewCheckStates:Record<ReviewCheckState,{icon:string;label:string}>
export function reviewChecklistValid(value:unknown):boolean
