import assert from 'node:assert/strict';

// Real Chromium: a required classic script fails before the main app module
// evaluates. D1 must not be used as an unsafe substitute for missing JS.
export async function runBootstrapDependencyGuard1075Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 let refused=0;
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(base+'/'))return route.abort();
  if(/\/pandora-studio-online-gate\.js(?:\?|$)/.test(url)){
   refused++;return route.abort('failed');
  }
  return route.continue();
 });
 const page=await context.newPage();
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:30000});
  const error=page.locator('#startupOverlay[data-state="error"][data-boot-asset-error="1"]');
  await error.waitFor({state:'visible',timeout:15000});
  assert.match(await page.locator('#startupStatus').textContent(),/код приложения/);
  assert.equal(await page.locator('header.top').evaluate(node=>node.inert),true);
  assert.equal(await page.locator('#startupRetry').isVisible(),true);
  assert.equal(refused,1);
  // A late-loaded main app must keep reload, not call an incomplete D1 loader.
  await page.locator('#startupRetry').click();
  await error.waitFor({state:'visible',timeout:15000});
  assert.ok(refused>=2,'Manual reload requests the missing dependency again');
  console.log('Chromium 1075: blocked core dependency -> instant fail-closed, inert background, manual reload');
 }finally{await context.close()}
}
