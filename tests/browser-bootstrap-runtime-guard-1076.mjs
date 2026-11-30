import assert from 'node:assert/strict';

// Real Chromium: the required JS file returns HTTP 200 but throws while
// evaluating. The site must fail closed immediately instead of waiting for
// the last-resort 120-second startup watchdog.
export async function runBootstrapRuntimeGuard1076Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 let injected=0;
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(base+'/'))return route.abort();
  if(/\/pandora-studio-online-gate\.js(?:\?|$)/.test(url)){
   injected++;
   return route.fulfill({status:200,contentType:'application/javascript',
    body:'throw new Error("Forced critical JS runtime failure for smoke 1076");'});
  }
  return route.continue();
 });
 const page=await context.newPage();
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:30000});
  const failure=page.locator('#startupOverlay[data-state="error"][data-boot-asset-error="1"]');
  await failure.waitFor({state:'visible',timeout:15000});
  assert.match(await page.locator('#startupStatus').textContent(),/Ошибка выполнения кода/);
  assert.equal(await page.locator('header.top').evaluate(node=>node.inert),true);
  assert.ok(errors.some(x=>x.includes('Forced critical JS runtime failure')),'Code executed and failed; not a network 404');
  assert.equal(injected,1);
  await page.locator('#startupRetry').click();
  await failure.waitFor({state:'visible',timeout:15000});
  assert.ok(injected>=2,'Manual reload should request the critical script again');
  console.log('Chromium 1076: HTTP-200 script throws -> immediate safe failure, inert editor, manual reload');
 }finally{await context.close()}
}
