import StatusDetails from './StatusDetails'
import {sourceRequestLayout} from '../../packages/education-presentation/task-presentation.mjs'
import {sourceRequestGraphBinding} from '../../day/decision-registry.mjs'
import {FileUploadControl} from './PhotoUploadControl'
import type { MaterialRequest as Request, SourceAnalysis } from '@/lib/materialRequest'
import { formatReviewObservation, formatReviewProse } from '@/lib/reviewProse'
import './MaterialRequest.css'

type Continuation = NonNullable<NonNullable<Request['presentation']>['continuation']>
export function MaterialContinuation({continuation}: {continuation: Continuation}) {
  return <a className="material-request-continuation" href={`#/day/${continuation.dayToken}`} onClick={()=>{
    sessionStorage.setItem('education-day-initial-tab','homework')
    sessionStorage.setItem('education-day-focus-task',JSON.stringify({dayToken:continuation.dayToken,taskId:continuation.taskId}))
  }}>{continuation.label} →</a>
}

/** Source request and its standard uploader form one actionable surface.
 * @see ../../docs/modules/materials/material-clarification.md */
export default function MaterialRequest({ request, label, detail, analysis, parent=false, phase='waiting', onPhotos, original }: {
  request: Request; label: string; detail: string; analysis?: SourceAnalysis;parent?:boolean;phase?:string;onPhotos?:(files:File[])=>void;original?:string
}) {
  const binding=sourceRequestGraphBinding()
  const p=request.presentation,waiting=phase==='waiting'&&request.state==='open'
  return <section className="day-submission-instructions material-request" aria-label="Уточнение материала" data-presentation-contract={binding.contractId} data-layout-version={binding.version} data-decision-nodes={binding.nodes.join(' ')} data-decision-edges={binding.edges.join(' ')}>
    {request.state==='open'&&p?<>
      <div className="material-request-main">
        {waiting ? <><strong className="material-request-heading">{sourceRequestLayout.actionHeading}</strong><p className="material-request-action">{formatReviewProse(p.action)}</p></> : <><strong className="material-request-heading">{label}</strong>{detail!==request.question&&<p className="material-request-action">{formatReviewProse(detail)}</p>}</>}
        {!parent&&onPhotos&&<div className="material-request-actions"><FileUploadControl label={sourceRequestLayout.uploadLabel} onPhotos={onPhotos}/></div>}
        {p.continuation&&<MaterialContinuation continuation={p.continuation}/>}
      </div>
      <details className="material-request-search"><summary>{sourceRequestLayout.sourcesLabel}</summary>
        <dl className="material-request-facts">
          {original&&<div><dt>Запись учителя</dt><dd>{formatReviewProse(original)}</dd></div>}
          <div><dt>{analysis?.requestId===request.id?'Что запрашивали':'Чего не хватает'}</dt><dd><ul>{p.missing.map(item=><li key={item}>{formatReviewProse(item)}</li>)}</ul></dd></div>
          <div><dt>Уже есть</dt><dd><ul>{p.available.map(item=><li key={item}>{formatReviewProse(item)}</li>)}</ul></dd></div>
          <div><dt>Почему этого недостаточно</dt><dd>{formatReviewProse(p.reason)}</dd></div>
          <div><dt>Где проверено</dt><dd><ul>{p.checkedSources.map(item=><li key={item}>{formatReviewProse(item)}</li>)}</ul><small>Проверено {new Date(p.checkedAt).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})}</small></dd></div>
        </dl>
      </details>
    </>:request.state === 'open' && waiting?<><strong>Уточним задание</strong><p>{formatReviewProse(request.question)}</p>
    <p className="day-submission-photo"><b>Материал</b><span>{formatReviewProse(request.photoPrompt)}</span></p></>:null}
    {!p&&original&&<details className="material-request-search"><summary>Запись учителя</summary><p>{formatReviewProse(original)}</p></details>}
    {!p&&!parent&&onPhotos&&<div className="material-request-actions"><FileUploadControl label={sourceRequestLayout.uploadLabel} onPhotos={onPhotos}/></div>}
    {!p&&<><StatusDetails status={phase==='identified'?'complete':phase==='uploading'?'uploading':waiting?'unknown':'waiting'} label={label}>{!waiting&&phase!=='identified'&&detail!==request.question&&<p>{formatReviewProse(detail)}</p>}</StatusDetails>{(waiting||phase==='identified')&&detail!==request.question&&<span>{formatReviewProse(detail)}</span>}</>}

    {analysis?.requestId === request.id && <><p><b>Что видно:</b> {formatReviewObservation(analysis.observed)}</p><p><b>О записях:</b> {formatReviewProse(analysis.quality)}</p><p>{formatReviewProse(analysis.limitation)}</p></>}
  </section>
}
