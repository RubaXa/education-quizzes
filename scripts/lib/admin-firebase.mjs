/** @see ../../docs/decisions/scoped-sync-modes-2026-12-22.md */
import { localEmulatorProject } from './emulator-project.mjs'
import { resolve } from 'node:path'
import { createEducationFirestore } from '../../packages/education-runtime/firestore.mjs'

/** Local operator compatibility wrapper. Server Firestore/ADC setup lives in education-runtime.
 * @see ../../docs/shared/server-runtime.md#границы-и-порты
 * @see ../../docs/modules/families/README.md#provisioning
 */
export function operatorFirestore(options = {}) {
  return createEducationFirestore({ projectId: options.projectId ?? localEmulatorProject() ?? 'education-9d7c6',
    cwd: options.cwd ?? resolve('.'), ...options })
}
