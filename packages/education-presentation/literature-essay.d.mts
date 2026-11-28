export type EssayGenre = 'reasoning'|'character'|'comparison'|'creative'
export type EssayDimension = 'topic'|'reasoning'|'text-evidence'|'composition'|'language'|'revision'
export type EssayStructure = {label:string;description:string}[]
export type EssayCheck = {id:string;dimension:EssayDimension;label:string;state:'confirmed'|'developing'|'not-met'|'unknown'|'not-applicable';expected:string;reason:string;improvement?:string;evidence:{uploadId:string;location:string;quote:string}[]}
export type EssayGuide = {
 version:1|2;profileId:'literature-essay-grade6';grade:6;gradeSourceRef:string;
 genre:EssayGenre;genreReason:string;topic:string;
 expectations:{id:EssayDimension;label:string;expected:string;state:'confirmed'|'developing'|'unknown';observation:string;location:string}[];
 checks?:EssayCheck[];
 structure:EssayStructure;
 examples:{id:string;title:string;genre:EssayGenre;source:{url:string;title:string;author:string;attribution:'student-publication'|'editorial-model';publishedAt:string;checkedAt:string};structure:EssayStructure;takeaway:string;limitations:string}[];
}
export const literatureEssayProfile:{id:'literature-essay-grade6';grade:6;specRef:string;dimensions:EssayDimension[];genres:Record<EssayGenre,{title:string;structure:string[];focus:string}>;boundary:string}
export function essaySourceUrl(value:unknown):boolean
export function essayGuideErrors(guide:unknown):string[]
