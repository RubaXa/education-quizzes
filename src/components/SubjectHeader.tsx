import type {ComponentProps,ReactNode} from 'react'
import {ChevronDown} from 'lucide-react'
import SubjectIcon from './SubjectIcon'
import SubjectRequirementSwitch from './SubjectRequirementSwitch'
import './SubjectHeader.css'

/** One header composition in DayPage and UI Kit, no data reads or assessment decisions.
 * @see ../../docs/shared/design/README.md#mobile-card-headings
 * @see ../../docs/shared/design/components.md#registry */
export default function SubjectHeader({name,expanded,onToggle,requirements,metrics}:{name:string;expanded:boolean;onToggle:()=>void;requirements?:Omit<ComponentProps<typeof SubjectRequirementSwitch>,'renderParts'>;metrics?:ReactNode}){
 const compose=({context=null,control=null,issues=null}:{context?:ReactNode;control?:ReactNode;issues?:ReactNode})=><header className="day-subject-head edu-subject-header" data-decision-nodes={requirements?'view.component family.requirement':'view.component'} data-decision-edges={requirements?'clarification:family family:component':undefined} data-presentation-contract={requirements?'assignment-clarification':undefined}>
  <div className="edu-subject-header-main"><SubjectIcon name={name}/><div className="day-subject-title"><h2>{name}</h2></div>
   <div className="edu-subject-header-actions"><div className="edu-subject-header-context">{context}</div>
   {control&&<span className="edu-subject-header-control">{control}</span>}
   <button className="day-subject-toggle" type="button" aria-expanded={expanded} aria-label={`${expanded?'Свернуть':'Развернуть'} ${name}`} onClick={onToggle}><ChevronDown size={18} aria-hidden="true"/></button>
   </div>
  </div>
  <div className="day-subject-status edu-subject-header-metrics"><div className="edu-subject-header-count">{metrics}</div></div>
  {issues&&<div className="edu-subject-header-issues">{issues}</div>}
 </header>
 return requirements?<SubjectRequirementSwitch {...requirements} renderParts={compose}/>:compose({})
}
