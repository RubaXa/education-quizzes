/** @see ../../docs/modules/materials/material-clarification.md */
import type { DayTask } from './dayStore'
import {openMaterialRequest} from './materialRequest.ts'
import {assignmentMaterialRequestUnit} from '../../day/assignment-units.mjs'

/** Every current, non-test task accepts learner evidence; status does not
 * determine whether the pupil can submit or add another photo.
 * Test-only cards use QuizLineageCard and never reach this control.
 * @see ../../docs/modules/school-diary/day-page.md#upload-queue
 * @see ../../docs/decisions/non-test-result-upload-2026-10-19.md */
export function pupilCanAddPhoto(task: DayTask, parent: boolean): boolean {
  return !parent && !task.referenceDate && !task.problems?.length
}

/** A source request uses the same real file queue as ordinary learner evidence. */
export function materialRequestUploadTarget(task: DayTask, parent: boolean): {taskId:string;unitId:string|null}|null {
  if(parent||task.referenceDate||!openMaterialRequest(task))return null
  const unit=assignmentMaterialRequestUnit(task)
  if(task.assignmentUnits&&!unit)return null
  return {taskId:task.id,unitId:unit?.id??null}
}
