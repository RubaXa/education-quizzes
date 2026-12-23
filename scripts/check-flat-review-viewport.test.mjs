/** @see ../docs/shared/design/compact-review.md#verification */
import{execFileSync}from'node:child_process'
import{expect,it}from'vitest'
it('fits the mounted written review and reply on one screen without nested frames',{timeout:60000},()=>{
 const output=execFileSync(process.execPath,['scripts/check-flat-review-viewport.mjs'],{cwd:new URL('..',import.meta.url),encoding:'utf8',timeout:55000})
 expect(output).toContain('"flatMobileReview":true');expect(output).toContain('"fullAssignmentComposition":true');expect(output).toContain('"compactWorkbook":true');expect(output).toContain('"mountedReply":true');expect(output).toContain('"longTextPreserved":true')
})
