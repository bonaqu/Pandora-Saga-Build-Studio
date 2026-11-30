import assert from 'node:assert/strict';

// Real Chromium: fail the primary app module before the 105-second loader can
// begin. The independent inline watchdog must expose Retry without D1 writes.
export async function runBootstrapAssetGuard1074Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 let refused=0;
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(base+'/'))return route.abort();
  if(/\/pandora-studio-app\.js(?:\?|$)/.test(url)){
   refused++;return route.abort('failed');
  }
  return route.continue();
 });
 const page=await context.newPage();
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:30000});
  const error=page.locator('#startupOverlay[data-state="error"]');
  await error.waitFor({state:'visible',timeout:15000});
  assert.match(await page.locator('#startupStatus').textContent(),/код приложения/);
  const retry=page.locator('#startupRetry');
  assert.equal(await retry.isVisible(),true);
  assert.match(await retry.innerText(),/Обновить страницу/);
  assert.equal(await page.locator('header.top').evaluate(node=>node.inert),true,
   'Unverified editor must not be keyboard-focusable before app JS');
  assert.equal(refused,1);
  // A click is a user-authorized refresh; it must not open the editor or
  // bypass the D1-only catalog gate while the app module is still missing.
  await retry.click();
  await error.waitFor({state:'visible',timeout:15000});
  assert.ok(refused>=2,'Manual Retry requests the primary app script again');
  assert.equal(await page.locator('#startupOverlay').isVisible(),true);
  console.log('Chromium 1074: broken JS module -> localized fail-closed overlay, manual retry, no stale catalog');
 }finally{await context.close()}
}
