import {BookOpen,Globe,GraduationCap,Languages,Landmark,Leaf,Monitor,PenLine,Shapes,Sigma,Wrench} from 'lucide-react'
import './SubjectIcon.css'
import {lessonSubjectKey} from '../../day/subject-identity.mjs'

/** Decorative subject identity; completion stays a separate StatusIcon.
 * @see ../../docs/shared/design/README.md#mobile-card-headings */
export default function SubjectIcon({name,size=22}:{name:string;size?:number}){
 const key=lessonSubjectKey(name)
 const icons={math:Sigma,special:Shapes,practicum:Sigma,english:Languages,russian:PenLine,literature:BookOpen,history:Landmark,geography:Globe,biology:Leaf,informatics:Monitor,technology:Wrench}
 const Icon=key&&key in icons?icons[key as keyof typeof icons]:GraduationCap
 return <span className="edu-subject-icon" data-subject-icon={key??'other'} aria-hidden="true"><Icon size={size} strokeWidth={1.8}/></span>
}
