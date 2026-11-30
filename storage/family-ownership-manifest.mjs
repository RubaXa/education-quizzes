import { resolve, sep } from 'node:path'

/** Select evidence for one intake while preserving the legacy ownership ledger.
 * @see ../docs/modules/materials/family-library.md#operator
 */
export function familyOwnershipManifestPath(local, args) {
  const directory = resolve(local, 'family-library-evidence')
  const position = args.indexOf('--manifest')
  if (position < 0) return resolve(directory, 'legacy-seed.json')
  const value = args[position + 1]
  if (!value || value.startsWith('--')) throw new Error('После --manifest нужен закрытый JSON с доказательствами передачи PDF.')
  const target = resolve(value)
  if (!target.startsWith(directory + sep) || !target.endsWith('.json')) {
    throw new Error('Файл подтверждения должен находиться в .local/family-library-evidence/ и иметь расширение .json.')
  }
  return target
}
