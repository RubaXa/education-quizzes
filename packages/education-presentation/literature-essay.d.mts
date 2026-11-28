export type EssayGenre = 'reasoning'|'character'|'comparison'|'creative'
export type EssayDimension = 'topic'|'reasoning'|'text-evidence'|'composition'|'language'|'revision'
export type EssayStructure = {label:string;description:string}[]
export type EssayGuide = {
 version:1;profileId:'literature-essay-grade6';grade:6;gradeSourceRef:string;
 genre:EssayGenre;genreReason:string;topic:string;
 expectations:{id:EssayDimension;label:string;expected:string;state:'confirmed'|'developing'|'unknown';observation:string;location:string}[];
 structure:EssayStructure;
 examples:{id:string;title:string;genre:EssayGenre;source:{url:string;title:string;author:string;attribution:'student-publication'|'editorial-model';publishedAt:string;checkedAt:string};structure:EssayStructure;takeaway:string;limitations:string}[];
}
export const literatureEssayProfile:{id:'literature-essay-grade6';grade:6;specRef:string;dimensions:EssayDimension[];genres:Record<EssayGenre,{title:string;structure:string[];focus:string}>;boundary:string}
export function essaySourceUrl(value:unknown):boolean
export function essayGuideErrors(guide:unknown):string[]
