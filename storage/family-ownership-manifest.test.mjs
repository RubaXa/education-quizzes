/** @see ../docs/modules/materials/family-library.md#operator */
import { describe, expect, it } from 'vitest'
import { familyOwnershipManifestPath } from './family-ownership-manifest.mjs'

describe('addressed family ownership evidence', () => {
  it('keeps the existing legacy manifest as the default', () => {
    expect(familyOwnershipManifestPath('/family/.local', [])).toBe('/family/.local/family-library-evidence/legacy-seed.json')
  })
  it('selects a separate private intake without replacing earlier evidence', () => {
    expect(familyOwnershipManifestPath('/family/.local', ['--manifest', '/family/.local/family-library-evidence/new-book.json']))
      .toBe('/family/.local/family-library-evidence/new-book.json')
  })
  it.each([[], ['--dry-run'], ['/outside/book.json'], ['/family/.local/family-library-evidence/../other.json'], ['/family/.local/family-library-evidence-copy/book.json']])('rejects a missing or non-private argument %j', (values) => {
    expect(() => familyOwnershipManifestPath('/family/.local', ['--manifest', ...values])).toThrow()
  })
})
