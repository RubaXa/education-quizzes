// @see ../docs/shared/design/statuses.md#tap-details
import {execFileSync} from 'node:child_process'
import {it,expect} from 'vitest'
it('keeps canonical status details usable on phone widths in both roles',()=>{
 const output=execFileSync(process.execPath,['scripts/check-status-details-viewport.mjs'],{cwd:new URL('..',import.meta.url),encoding:'utf8',timeout:55000,env:process.env})
 const result=JSON.parse(output.trim().split('\n').at(-1));expect(result.errors).toEqual([]);expect(result.roles).toBe(2);expect(result.draftPreserved).toBe(true);expect(result.headerLayoutStable).toBe(true)
},60000)
