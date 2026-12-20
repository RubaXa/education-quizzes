/** @see ../docs/modules/reviews/review-criteria-provenance.md#context-evidence */
type Receipt={id:string;purpose:'context-evidence';title:string;uploadId:string;location:string;summary:string;checkedAt?:unknown}
export type ContextEvidence=Receipt&({type:'platform-result';points:number;maxPoints:number;/** Minutes observed on the screenshot. */duration:number;observedDate:string}|{type:'source-material'})
export function contextEvidenceErrors(packet:unknown):string[]
export function contextEvidenceProjection(receipts:unknown):ContextEvidence[]
export function appendContextEvidence(previous:Record<string,unknown>|undefined,packet:unknown,now:unknown):Record<string,unknown>
