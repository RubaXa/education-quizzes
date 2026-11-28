import {execFileSync} from 'node:child_process'
import {expect,it} from 'vitest'
it('keeps real parent examples and pupil privacy usable with production CSS on narrow phones',{timeout:60000},()=>{
 const output=execFileSync(process.execPath,['scripts/check-essay-viewport.mjs'],{cwd:new URL('..',import.meta.url),encoding:'utf8',timeout:55000})
 expect(output).toContain('"essayRoles":true')
 expect(output).toContain('"privateExamplesAbsentForPupil":true')
})
