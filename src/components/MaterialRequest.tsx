import StatusDetails from './StatusDetails'
import PhotoUploadControl from './PhotoUploadControl'
import type { MaterialRequest as Request, SourceAnalysis } from '@/lib/materialRequest'
import { formatReviewObservation, formatReviewProse } from '@/lib/reviewProse'
import './MaterialRequest.css'

/** Source request and its standard uploader form one actionable surface.
 * @see ../../docs/modules/materials/material-clarification.md */
export default function MaterialRequest({ request, label, detail, analysis, parent=false, phase='waiting', onPhotos, uploadLabel='Загрузить фото материала' }: {
  request: Request; label: string; detail: string; analysis?: SourceAnalysis;parent?:boolean;phase?:string;onPhotos?:(files:File[])=>void;uploadLabel?:string
}) {
  const p=request.presentation,waiting=phase==='waiting'&&request.state==='open'
  return <section className="day-submission-instructions material-request" aria-label="Уточнение материала" data-presentation-contract="source-request">
    {request.state==='open'&&p?<>
      <strong>{waiting?'Чего не хватает':'Материал уточняется'}</strong>
      <ul className="material-request-missing">{p.missing.map(item=><li key={item}>{formatReviewProse(item)}</li>)}</ul>
      {waiting&&<p className="material-request-action">{formatReviewProse(p.action)}</p>}
      {!parent&&onPhotos&&<div className="day-task-actions"><PhotoUploadControl label={waiting?uploadLabel:'Добавить ещё фото'} onPhotos={onPhotos}/></div>}
      {p.continuation&&<a className="material-request-continuation" href={`#/day/${p.continuation.dayToken}`} onClick={()=>{sessionStorage.setItem('education-day-initial-tab','homework');sessionStorage.setItem('education-day-focus-task',JSON.stringify({dayToken:p.continuation!.dayToken,taskId:p.continuation!.taskId}))}}>{p.continuation.label} →</a>}
      <details className="material-request-search"><summary>Об источнике</summary><dl className="material-request-facts"><div><dt>Уже есть</dt><dd><ul>{p.available.map(item=><li key={item}>{formatReviewProse(item)}</li>)}</ul></dd></div><div><dt>Почему этого недостаточно</dt><dd>{formatReviewProse(p.reason)}</dd></div></dl><strong>Где проверено</strong><ul>{p.checkedSources.map(item=><li key={item}>{formatReviewProse(item)}</li>)}</ul><small>Проверено {new Date(p.checkedAt).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})}</small></details>
    </>:request.state === 'open' && waiting?<><strong>Уточним задание</strong><p>{formatReviewProse(request.question)}</p>
    <p className="day-submission-photo"><b>На фото</b><span>{formatReviewProse(request.photoPrompt)}</span></p></>:null}
    {!p&&!parent&&onPhotos&&<div className="day-task-actions"><PhotoUploadControl label={waiting?uploadLabel:'Добавить ещё фото'} onPhotos={onPhotos}/></div>}
    {(!waiting||!p)&&<><StatusDetails status={phase==='identified'?'complete':phase==='uploading'?'uploading':waiting?'unknown':'waiting'} label={label}>{!waiting&&phase!=='identified'&&detail!==request.question&&<p>{formatReviewProse(detail)}</p>}</StatusDetails>{(waiting||phase==='identified')&&detail!==request.question&&<span>{formatReviewProse(detail)}</span>}</>}

    {analysis?.requestId === request.id && <><p><b>Что видно:</b> {formatReviewObservation(analysis.observed)}</p><p><b>О записях:</b> {formatReviewProse(analysis.quality)}</p><p>{formatReviewProse(analysis.limitation)}</p></>}
  </section>
}
