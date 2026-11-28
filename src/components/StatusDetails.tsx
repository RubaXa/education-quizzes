/** @see ../../docs/decisions/compact-day-status-details-2026-11-29.md */
import {useState,type ReactNode} from 'react'
import {Popover} from 'radix-ui'
import StatusIcon,{type EducationStatus} from './StatusIcon'
import {STATUS_PRESENTATION} from '../../packages/education-presentation/notification.mjs'
import './StatusDetails.css'

/** A status is a tappable icon; facts/counts may stay visible, explanations live in the popup.
 * No outcome computation or additional data access.
 * @see ../../docs/shared/design/statuses.md#tap-details */
export default function StatusDetails({status='unknown',label,triggerLabel,value,children,icon,className=''}:{status?:EducationStatus;label:string;triggerLabel?:string;value?:ReactNode;children?:ReactNode;icon?:ReactNode;className?:string}){
 const [open,setOpen]=useState(false)
 return <Popover.Root open={open} onOpenChange={setOpen}>
  <Popover.Trigger asChild><button type="button" className={`edu-status-details ${className}`} data-status={status} data-tone={STATUS_PRESENTATION[status].tone} aria-label={triggerLabel??label} onClick={event=>{event.preventDefault();event.stopPropagation();setOpen(previous=>!previous)}} onKeyDown={event=>event.stopPropagation()}>
   {icon??<StatusIcon status={status} size={18}/>}{value!=null&&<span className="edu-status-count">{value}</span>}
  </button></Popover.Trigger>
  <Popover.Portal><Popover.Content role="dialog" className="edu-status-popup" aria-label={label} sideOffset={6} collisionPadding={12} onClick={event=>event.stopPropagation()} onKeyDown={event=>event.stopPropagation()}>
   <strong>{label}</strong>{children}<Popover.Close asChild><button type="button" className="edu-status-close">Понятно</button></Popover.Close>
  </Popover.Content></Popover.Portal>
 </Popover.Root>
}
