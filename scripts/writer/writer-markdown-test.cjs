// The original Writer regression suite explicitly exercises Markdown and
// Split. The visual integration suite independently tests the new defaults.
const {test: base, expect}=require('@playwright/test');
const test=base.extend({
 page: async ({page},use)=>{
  await page.addInitScript(()=>{
   try {
    if(!localStorage.getItem('matlock-writer:editor-mode'))localStorage.setItem('matlock-writer:editor-mode','markdown');
    if(!localStorage.getItem('mma-writer-view-mode'))localStorage.setItem('mma-writer-view-mode','split');
   } catch {}
  });
  await use(page);
 }
});
module.exports={test,expect};
