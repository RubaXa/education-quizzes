/** @see ../../docs/decisions/title-status-icon-2026-11-28.md */
/** @see ../../docs/decisions/unified-review-more-2026-11-28.md */
/** One compact assignment heading; the authorized body stays mounted while closed.
 * @see ../../docs/modules/school-diary/day-page.md#task-disclosure */
import {type ReactNode} from 'react'
import {ChevronDown} from 'lucide-react'
import {type EducationStatus} from './StatusIcon'
import StatusDetails from './StatusDetails'
import './TaskDisclosure.css'
/** @see ../../docs/modules/reviews/criteria-and-knowledge.md#scenarios */
export default function TaskDisclosure({id,title,status,statusExplanation,meta,assignmentLabel,className='',children,decision,statusIcon,statusLabel}:{id?:string;title:string;status:ReactNode;statusIcon?:EducationStatus;statusLabel?:string;statusExplanation?:string;meta?:string;assignmentLabel?:string;className?:string;children:ReactNode;decision?:{nodes:string[];edges:string[];contracts?:string[]}}){
 const iconOnly=Boolean(statusIcon&&statusLabel)
 return <details id={id} className={`edu-task-disclosure ${className}${iconOnly?' edu-task-disclosure-icon-status':''}`} data-assignment-unit={id?.startsWith('day-unit-')?id:undefined} data-decision-nodes={decision?.nodes.join(' ')} data-decision-edges={decision?.edges.join(' ')} data-presentation-contracts={decision?.contracts?.join(' ')}>
  <summary className="edu-task-heading" aria-label={iconOnly?`${title}. ${statusLabel}`:undefined}>
   <h3 className="edu-task-title">{title}</h3><ChevronDown className="edu-task-chevron" size={18} aria-hidden="true"/>
   <span className="edu-task-summary-status">{statusExplanation||iconOnly?<StatusDetails className="edu-task-status-help" status={statusIcon} triggerLabel={iconOnly?`Статус: ${statusLabel}`:undefined} label={iconOnly?statusLabel!:'Почему такой статус'} value={iconOnly?undefined:status}>
    {statusExplanation&&<p>{statusExplanation}</p>}
   </StatusDetails>:<span className="edu-task-status-value">{status}</span>}</span>
   {(assignmentLabel||meta)&&<span className="edu-task-summary-meta">{[assignmentLabel,meta].filter(Boolean).join(' · ')}</span>}
  </summary>
  <div className="edu-task-body">{children}</div>
 </details>
}
