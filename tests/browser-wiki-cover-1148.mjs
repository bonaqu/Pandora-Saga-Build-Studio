import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createCatalogD1Fixture,API,PASSWORD} from './helpers/catalog-d1-fixture.mjs';
import {relayLocalAsset} from './helpers/local-asset-relay.mjs';

const key='visual.wikiCover',origin='https://pandora-cover.test';
const file=fileURLToPath(new URL('../assets/pandora-logo.png',import.meta.url));
const cover='.wiki-home .folio-portrait';
const edit=cover+' .folio-cover-edit',photo=cover+' .folio-crop img';
const editor='.wiki-cover-editor';

async function openHome(page){
 await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
 if(!await page.locator('.wiki-home').isVisible())
  await page.locator('#nav [data-tab="wiki"]').click();
 await page.locator(cover).waitFor({state:'visible'});
}

async function checkChapters(page){
 const chapters=page.locator('.wiki-home-chapters [data-wiki-chapter]');
 assert.equal(await chapters.count(),10);
 for(const button of await chapters.all()){
  await button.hover();
  const title=await button.locator('.wiki-category-text').textContent();
  await page.waitForFunction(title=>
   document.querySelector('.folio-portrait.is-chapter .folio-chapter-name')?.textContent===title,title);
 }
 const search=page.locator('.wiki-home-finder input');
 await search.hover();
 await page.locator(cover+':not(.is-chapter)').waitFor({state:'visible'});
 await search.press('Tab');
 assert.ok(await chapters.first().evaluate(node=>node===document.activeElement));
 assert.equal(await page.locator(cover+'.is-chapter .folio-chapter-name').textContent(),
  await chapters.first().locator('.wiki-category-text').textContent());
 await page.keyboard.press('Shift+Tab');
 await page.locator(cover+':not(.is-chapter)').waitFor({state:'visible'});
}

// The virtual public origin exercises real online bootstrap and refresh,
// while the Worker uses only an isolated SQLite implementation of D1.
export async function runWikiCover1148Smoke(browser,base){
 const fixture=createCatalogD1Fixture(),contexts=[],errors=[],writes=[],editorLoads=[];
 const read=()=>fixture.sqlite.prepare('SELECT value FROM overrides WHERE key=?').get(key)?.value;
 async function session(language){
  const ctx=await browser.newContext({viewport:{width:1538,height:900}});
  contexts.push(ctx);
  await ctx.addInitScript(({lang,origin})=>{
   if(location.origin!==origin)return;
   localStorage.setItem('ps-build-lang',lang);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:1,gender:0,job:2,level:45}));
  },{lang:language,origin});
  await ctx.route('**/*',async route=>{
   const request=route.request(),url=request.url(),path=new URL(url).pathname;
   if(url.startsWith(origin+'/')){
    if(path.endsWith('/pandora-studio-wiki-cover-editor.js'))editorLoads.push(language);
    return relayLocalAsset(route,base+url.slice(origin.length));
   }
   if(!url.startsWith(API+'/'))return route.abort();
   const method=request.method(),headers={'access-control-allow-origin':origin,
    'access-control-allow-headers':'Content-Type,Authorization',
    'access-control-allow-methods':'GET,POST,OPTIONS',
    'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog'};
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   const response=await fixture.handle(new Request(url,{method,
    headers:{...request.headers(),Origin:'https://bonaqu.github.io'},
    ...(method==='GET'?{}:{body:request.postData()})}));
   if(method==='POST'&&path!=='/api/admin/login')
    writes.push([path,request.postDataJSON().key,response.status]);
   return route.fulfill({status:response.status,headers:{...Object.fromEntries(response.headers),...headers},
    body:await response.text()});
  });
  const page=await ctx.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await openHome(page);
  assert.equal(await page.locator('html').getAttribute('lang'),language);
  assert.equal(await page.locator(edit+', '+editor+', #ownerDock').count(),0);
  return page;
 }
 try{
  const owner=await session('ru'),seal=owner.locator(cover+' .folio-seal');
  const portrait=await owner.locator('#hero').getAttribute('src');
  await seal.evaluate(img=>img.decode());
  assert.equal(await owner.locator(cover+' img[src*="elf_f"]').count(),0);
  await checkChapters(owner);
  assert.deepEqual(editorLoads,[]);
  await owner.keyboard.press('Control+Alt+Shift+P');
  await owner.locator('input[placeholder="Пароль администратора"]').fill(PASSWORD);
  await owner.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  const pencil=owner.locator(edit),dialog=owner.locator(editor);
  const action=name=>dialog.locator('[data-cover-action="'+name+'"]');
  const preview=dialog.locator('.wiki-cover-preview .folio-crop img');
  await pencil.click();
  const upload=dialog.locator('input[type=file]');
  await upload.setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('not a picture')});
  await dialog.locator('.wiki-cover-status.error').waitFor({state:'visible'});
  assert.ok(await action('save').isDisabled());
  await upload.setInputFiles(file);
  await preview.evaluate(img=>img.decode());
  await dialog.locator('button[data-shape="panel"]').click();
  await dialog.locator('button[data-mode="contain"]').click();
  const zoom=dialog.locator('input[type=range]');
  await zoom.press('ArrowRight');
  const scale=Number(await zoom.inputValue());
  assert.ok(scale>100);
  await dialog.locator('.wiki-cover-preview .folio-crop').press('ArrowDown');
  assert.equal(read(),undefined,'A preview must not publish the image');
  await action('save').click();
  await dialog.waitFor({state:'hidden'});
  const saved=read(),config=JSON.parse(saved);
  assert.ok(config.src.startsWith('data:image/webp;base64,'));
  assert.ok(saved.length<=96000);
  assert.deepEqual([config.shape,config.mode,config.zoom],['panel','contain',scale]);
  assert.ok(config.y>0,'Repositioning must survive save');
  await owner.locator(photo).evaluate(img=>img.decode());
  assert.equal(await owner.locator('#hero').getAttribute('src'),portrait);
  await pencil.press('F2');
  await preview.waitFor({state:'visible'});
  assert.equal(Number(await zoom.inputValue()),scale);
  await dialog.locator('button[data-shape="arch"]').click();
  await action('cancel').click();
  assert.ok(read()===saved);
  assert.deepEqual(writes,[['/api/admin/override',key,200]]);

  const guest=await session('en');
  await guest.reload({waitUntil:'domcontentloaded'});
  await openHome(guest);
  await checkChapters(guest);
  await guest.locator(photo).evaluate(img=>img.decode());
  assert.ok(await guest.locator(photo).getAttribute('src')===config.src);
  assert.equal(await guest.locator(edit+', '+editor).count(),0);
  await guest.setViewportSize({width:390,height:844});
  const rect=await guest.locator(cover+' .folio-crop').boundingBox();
  assert.ok(rect&&rect.width>40&&rect.x>=0&&rect.x+rect.width<=390);
  await guest.locator('.wiki-home [data-wiki-chapter="monster"]').click();
  await guest.locator('.wiki-list [data-wiki-record]').first().waitFor({state:'visible'});
  assert.deepEqual(editorLoads,['ru'],'Only a verified editor needs upload code');

  await owner.bringToFront();
  await pencil.click();await action('reset').click();
  assert.ok(read()===saved,'Reset requires an explicit save');
  await action('save').click();
  await dialog.waitFor({state:'hidden'});
  await seal.waitFor({state:'visible'});
  assert.equal(read(),undefined);
  const dock=owner.locator('#ownerDock [data-owner-collapse]');
  if(await dock.getAttribute('aria-expanded')!=='true')await dock.click();
  await owner.locator('#ownerDock [data-owner-undo]').click();
  await owner.locator(photo).waitFor({state:'visible'});
  assert.ok(read()===saved);

  // Simulate another editor winning the race while this draft is open.
  await pencil.click();
  await dialog.locator('button[data-shape="oval"]').click();
  const other=JSON.stringify({...config,shape:'arch'});
  const result=await fixture.request('/api/admin/override',
   {key,value:other,expectedValue:saved},await fixture.login());
  assert.equal(result.status,200);
  await action('save').click();
  await dialog.locator('.wiki-cover-status.error').waitFor({state:'visible'});
  assert.equal(await owner.locator('#ownerDock [data-owner-save-state]').getAttribute('data-state'),'error');
  assert.ok(await preview.isVisible(),'The losing edit must retain its draft');
  assert.ok(read()===other);
  await owner.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(writes,[['/api/admin/override',key,200],['/api/admin/reset',key,200],
   ['/api/admin/override',key,200],['/api/admin/override',key,409]]);
  assert.deepEqual(errors,[]);
  console.log('Chromium 1148: seal, 10 RU/EN chapters, upload, crop, public readback, reset, undo and CAS conflict');
 }finally{
  await Promise.all(contexts.map(ctx=>ctx.close()));
  fixture.close();
 }
}
