// Markdown remains the default for the original regressions. Workflows that
// share the canonical save, publishing and fighter dialogs can also exercise
// the same scenarios through the visual surface, with no duplicate fixtures.
const {test: base, expect}=require('@playwright/test');
const visualMode=process.env.WRITER_TEST_VISUAL==='1';
const test=base.extend({
 page: async ({page},use)=>{
  await page.addInitScript(({visualMode})=>{
   try {
    if(!localStorage.getItem('matlock-writer:editor-mode'))localStorage.setItem('matlock-writer:editor-mode',visualMode?'visual':'markdown');
    if(!localStorage.getItem('mma-writer-view-mode'))localStorage.setItem('mma-writer-view-mode','split');
   } catch {}
  },{visualMode});
  await use(page);
 }
});
async function waitForWriterSurface(page){
 const source=page.locator('#writer-body');
 if(!visualMode){await expect(source).toBeVisible();return source;}
 const root=page.locator('[data-writer-crepe-root] .ProseMirror');
 await expect(root).toBeVisible({timeout:30000});
 await expect(source).toBeHidden();
 await expect(page.locator('[data-writer-app]')).toHaveAttribute('data-crepe-active','true');
 return root;
}
// Used only for plain-prose save fixtures. Exercise the visible editor;
// never set the hidden textarea or simulate a host synchronization.
async function fillWriterBody(page,value){
 const surface=await waitForWriterSurface(page);
 await surface.fill(value);
 // The pinned Markdown serializer emits a terminal newline after an
 // edited paragraph. An untouched loaded article still retains its exact
 // source. Assert the expected serialization, then reuse that exact body
 // in the recovery assertions (never trim the recovered content).
 const expected=visualMode?value+'\n':value;
 await expect(page.locator('#writer-body')).toHaveValue(expected);
 return expected;
}
module.exports={test,expect,visualMode,waitForWriterSurface,fillWriterBody};
