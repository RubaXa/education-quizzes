/** @see ../../docs/decisions/compact-day-status-details-2026-11-29.md */
/** @see ../../docs/decisions/archive-and-compact-written-review-2026-11-27.md */
/** @see ../../docs/modules/assignments/source-units.md
 * @see ../../docs/decisions/source-bound-assignment-units-2026-11-19.md */
import type {ReactNode} from 'react'
import {ExternalLink} from 'lucide-react'
import {assignmentMaterialRequestUnit,type AssignmentUnit} from '../../day/assignment-units.mjs'
import {materialRequestView} from '@/lib/materialRequest'
import MaterialRequest, {MaterialContinuation} from './MaterialRequest'
import {sourceRequestLayout} from '../../packages/education-presentation/task-presentation.mjs'
import {materialRequestUploadTarget} from '@/lib/photoUploadPolicy'
import type {DayTask,DayMaterialLink,DayWorkReview,ParentTaskGuide as Guide} from '@/lib/dayStore'
import type {DayGuidance} from '@/lib/dayGuidance'
import type {ParentCompletionEvent} from '@/lib/parentCompletion'
import {stageCompletion} from '@/lib/parentCompletion'
import {assignmentUnitGuide,assignmentUnitReview,assignmentUnitSourceRef,assignmentUnitStatus} from '@/lib/assignmentUnitView'
import {groupAdjacentMaterialPages} from '@/lib/dayMaterialRefs'
import type {StageAssessmentResult} from '@/lib/stageAssessment'
import DecisionTaskDisclosure from './DecisionTaskDisclosure'
import MaterialReader,{canReadInside} from './MaterialReader'
import ParentTaskGuide from './ParentTaskGuide'
import TaskGuidance from './TaskGuidance'
import LearnerFlow from './LearnerFlow'
import PhotoUploadControl from './PhotoUploadControl'
import AudioPlayer from './AudioPlayer'
import StageAssessment from './StageAssessment'
/** Composes existing components; subject changes source data, never this shell. */
export default function AssignmentUnits({task,subjectId,links,parent,guide,review,decisions=[],guidance=[],guidanceReady,stageAssessments=[],onSend,onStageChoice,onPhotos,renderQuiz,imageResolver,materialView}:{
 task:DayTask;subjectId:string;links:DayMaterialLink[];parent:boolean;guide?:Guide;review?:DayWorkReview;decisions?:ParentCompletionEvent[];guidance?:DayGuidance[];guidanceReady?:boolean;stageAssessments?:StageAssessmentResult[];
 onSend?:(stage:Guide['stages'][number],level:'hint'|'reveal')=>Promise<void>;onStageChoice?:(stage:Guide['stages'][number],required:boolean)=>Promise<void>;onPhotos:(files:File[])=>void;renderQuiz?:(unit:AssignmentUnit)=>ReactNode;imageResolver?:(source:string,size:string,refresh:boolean)=>Promise<string>;materialView?:ReturnType<typeof materialRequestView>
}){
 const requestUnit=assignmentMaterialRequestUnit(task)
 const sourceUpload=materialRequestUploadTarget(task,parent)
 const requestView=materialView??materialRequestView(task,[],review)
 return <div className="assignment-units day-task-list">{task.assignmentUnits!.items.map(unit=>{
  const unitLinks=links.filter(link=>unit.sourceRefs.includes(assignmentUnitSourceRef(link)))
  const unitReview=assignmentUnitReview(review,unit),unitGuide=assignmentUnitGuide(guide,unit)
  const completion=stageCompletion(unitReview,decisions)
  const confirmed=completion?completion.actualConfirmed===completion.total:unitReview?.status==='verified'
  const sourcePending=requestView&&requestUnit?.id===unit.id
  const continuation=task.materialRequest?.state==='resolved'&&unit.materialRequestId===task.materialRequest.id?task.materialRequest.presentation?.continuation:undefined
  const status=sourcePending?{status:'waiting' as const,label:requestView.phase==='waiting'?'Нужен материал':requestView.label,explanation:task.materialRequest!.question}:assignmentUnitStatus(unit,unitReview,confirmed)
  const flow=task.learnerFlow&&unit.learnerStageIds?.length?{...task.learnerFlow,scope:unit.title,stages:task.learnerFlow.stages.filter(stage=>unit.learnerStageIds!.includes(stage.id))}:undefined
  return <DecisionTaskDisclosure subjectId={subjectId} task={task} key={unit.id} id={`day-unit-${task.id}-${unit.id}`} className="assignment-unit" title={unit.title} status={null} statusIcon={status.status} statusLabel={status.label} statusExplanation={status.explanation} meta={[...new Set(groupAdjacentMaterialPages(unitLinks.filter(link=>link.printedPage)).map(group=>`с. ${group[0].printedPage}${group.length>1?`–${group.at(-1)!.printedPage}`:''}`)),...(sourcePending?[requestView!.phase==='waiting'?sourceRequestLayout.waitingLabel:requestView!.label]:[])].join(' · ')}>
   <div>
    {groupAdjacentMaterialPages(unitLinks.filter(link=>canReadInside(link)||link.url.startsWith('data:image/')),true).map(group=><MaterialReader key={group[0].url} links={group} parent={parent} imageResolver={imageResolver}/>)}
    {unitLinks.filter(link=>link.sourceType==='audio').map(link=><AudioPlayer key={link.url} link={link}/>)}
    {unitLinks.filter(link=>link.sourceType!=='audio'&&!canReadInside(link)&&!link.url.startsWith('data:image/')).map(link=><a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.title} <ExternalLink size={13} aria-hidden="true"/></a>)}
    {!unitLinks.length&&!unit.sourceRefs.includes(task.id)&&<p className="day-loading">Открываем связанный оригинал…</p>}
    {!sourcePending&&<details className="day-assignment-brief-compact"><summary>Оригинал задания</summary><p>{unit.original}</p></details>}
    {!sourcePending&&<div className="assignment-unit-instructions day-submission-instructions"><strong>Что сделать</strong><ol>{unit.instructions.map((line,index)=><li key={index}>{line}</li>)}</ol></div>}
    {continuation&&<MaterialContinuation continuation={continuation}/>}
    {sourcePending&&task.materialRequest&&<MaterialRequest request={task.materialRequest} label={requestView!.label} detail={requestView!.detail} phase={requestView!.phase} analysis={review?.sourceAnalysis} parent={parent} onPhotos={sourceUpload?.unitId===unit.id?onPhotos:undefined} original={unit.original}/>}
    {!parent&&<TaskGuidance items={guidance.filter(item=>unit.guideStageIds?.includes(item.stageId))}/>}
    {flow&&<LearnerFlow flow={flow} reviewed={Boolean(unitReview?.status)} briefProvided/>}
    {parent&&unitGuide&&<ParentTaskGuide guide={unitGuide} review={unitReview} decisions={decisions} guidance={guidance.filter(item=>unit.guideStageIds?.includes(item.stageId))} guidanceReady={guidanceReady} stageAssessments={stageAssessments.filter(result=>unit.guideStageIds?.includes(result.stageId))} onSend={onSend} onStageChoice={onStageChoice}/>}
    {!parent&&!unit.quizToken&&stageAssessments.filter(result=>unit.guideStageIds?.includes(result.stageId)).map(result=><StageAssessment key={result.stageId} result={result} parent={false}/>)}
    {renderQuiz?.(unit)}
    {!parent&&!sourcePending&&['written','mixed'].includes(unit.kind)&&<div className="day-task-actions"><PhotoUploadControl label={sourceRequestLayout.uploadLabel} onPhotos={onPhotos}/></div>}
   </div>
  </DecisionTaskDisclosure>
 })}</div>
}
