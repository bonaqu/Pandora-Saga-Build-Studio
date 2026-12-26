import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const helperHost={};
Function('window',readFileSync(new URL('../pandora-studio-owner-bilingual.js',import.meta.url),'utf8'))(helperHost);
const rows=helperHost.PandoraOwnerBilingual.curated;
const sourceKeys=[
 'guideedit.wiki.labels',
 'guideedit.book.origin.heading',
 'guideedit.honor.rank.1'
];
const ruOnly=Object.fromEntries(sourceKeys.map(key=>[
 key,JSON.stringify(Object.fromEntries(Object.entries(rows[key].fields)
  .map(([field,data])=>[field,data.ru])))
]));

export async function runWikiOwnerEnglishSyncSmoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const savedPatch={sourceNote:'Owner note',W:61};
 const values={...ruOnly,'itemedit.651':JSON.stringify(savedPatch),
  'itemedit.851':JSON.stringify(savedPatch)},writes=[],errors=[],penAssets=[];
 let changedSnapshot=false;
 const context=await browser.newContext({viewport:{width:1200,height:860}});
 await context.route('**/*',route=>{
  const url=route.request().url(),method=route.request().method();
  if(url.startsWith(base+'/pandora-studio-pen-panel.'))penAssets.push(new URL(url).pathname);
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Content-Type,Authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  const json=data=>route.fulfill({status:200,headers,
   contentType:'application/json',body:JSON.stringify(data)});
  // The real app loads D1 catalog snapshots before applying owner overrides.
  // Without this stub it deliberately starts in archive mode, and a successful
  // default label would mask the missing D1 overlay under test.
  const path=new URL(url).pathname;
  if(path.startsWith('/api/catalog/')&&path.endsWith('.json')){
   const key=path.split('/').pop().slice(0,-5);
   const name=key==='stringsEn'?'strings.en':key;
   if(key==='legacyLocale')return json({});
   const content=JSON.parse(readFileSync(
    new URL('../data/os/'+name+'.json',import.meta.url),'utf8'));
   if(name==='items')for(const id of [251,451,651,851])content[id].PEN=null;
   return route.fulfill({status:200,headers:{
    ...headers,'access-control-expose-headers':'X-PS-Catalog-Snapshot, X-PS-Catalog',
    'x-ps-catalog-snapshot':changedSnapshot&&name==='meta'?'ps-browser-peer':'ps-browser-snapshot',
    'x-ps-catalog':'d1'},
    contentType:'application/json',body:JSON.stringify(content)});
  }
  if(path==='/api/library')return json({records:[]});
  if(path==='/api/overrides')return json({values});
  if(url.endsWith('/api/admin/login'))
   return json({token:'a'.repeat(43),expires:Date.now()+600000});
  if(url.endsWith('/api/admin/override')){
   assert.equal(route.request().headers().authorization,'Bearer '+'a'.repeat(43));
   const data=route.request().postDataJSON();
   assert.equal(data.expectedValue,
    Object.hasOwn(values,data.key)?values[data.key]:null,
    'The English-review fixture must require the same CAS precondition as Worker');
   writes.push(data);
   values[data.key]=data.value;
   return json({ok:true,key:data.key,value:data.value.trim(),conditional:true});
  }
  return route.abort();
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 const penButton=page.locator('#ownerDock .owner-dock-pen');
 const checkPen=async(id,en)=>{
  const before=writes.length;
  assert.equal((await penButton.innerText()).trim(),en?'Calculate PEN':'Расчёт PEN');
  await penButton.click();
  const panel=page.locator('.pen-dialog');
  await panel.waitFor({state:'visible',timeout:15000});
  assert.deepEqual([...penAssets].sort(),['/pandora-studio-pen-panel.css','/pandora-studio-pen-panel.js']);
  const search=panel.locator('.pen-find'),pick=key=>panel.locator('.pen-pick[data-weapon="'+key+'"]');
  const missing=panel.locator('.pen-tabs button').first(),all=panel.locator('.pen-tabs button').last();
  const count=await panel.locator('.pen-pick').count();
  assert.match(await missing.innerText(),en?/Missing PEN/:/Без PEN/);
  if(!en){
   assert.equal(await pick(251).count(),0,'An explicit zero is a known PEN');
   assert.equal(await pick(651).count(),0,'A saved value also survives reopening in the other locale');
  }
  await search.fill('№'+id);
  assert.equal(await panel.locator('.pen-pick').count(),1);
  await pick(id).click();
  const value=panel.locator('.pen-value'),result=panel.locator('.pen-output');
  const commit=panel.locator('.pen-commit'),rows=panel.locator('.pen-reading');
  const fill=async(i,values)=>{
   for(const [j,n] of values.entries())await rows.nth(i).locator('input').nth(j).fill(String(n));
  };
  await fill(0,[87,100,50]);
  assert.equal(await result.getAttribute('data-state'),'ambiguous');
  assert.equal(await value.innerText(),'65–69');
  assert.equal(await commit.isDisabled(),true);
  const preview=panel.locator('.pen-experiment');
  await preview.locator('summary').click();
  assert.match(await preview.innerText(),/77 → PEN 65/);
  await preview.locator('input[type=range]').press('ArrowRight');
  await preview.locator('input[type=text]').fill('125');
  assert.equal(await preview.locator('output').innerText(),'13');
  assert.equal(await value.innerText(),'65–69','A simulation never changes the observations');
  assert.equal(await commit.isDisabled(),true);
  await panel.locator('.pen-add').click();
  await fill(1,[77,100,'12.5']);
  assert.equal(await result.getAttribute('data-state'),'invalid');
  assert.equal(await commit.isDisabled(),true);
  await fill(1,[70,100,12]);
  assert.equal(await result.getAttribute('data-state'),'conflict');
  assert.equal(await commit.isDisabled(),true);
  await fill(1,[77,100,12]);
  assert.equal(await result.getAttribute('data-state'),'unique');
  assert.equal(await value.innerText(),'65');
  assert.equal(await panel.locator('.pen-check').count(),2);
  page.once('dialog',dialog=>dialog.dismiss());
  await commit.click();
  assert.equal(writes.length,before,'Cancelled measurements made no writes');
  assert.equal(await value.innerText(),'65');
  if(en){
   changedSnapshot=true;
   page.once('dialog',dialog=>dialog.accept());
   await commit.click();
   await panel.locator('.pen-notice').filter({hasText:'The catalog has changed'}).waitFor({state:'visible'});
   assert.equal(writes.length,before,'A stale catalog must not reach D1 writes');
   assert.equal(await value.innerText(),'65');
   changedSnapshot=false;
  }
  page.once('dialog',dialog=>dialog.accept());
  await commit.click();
  await panel.locator('.pen-next').waitFor({state:'visible',timeout:15000});
  assert.equal(writes.length,before+1);
  assert.equal(writes.at(-1).key,'itemedit.'+id);
  assert.equal(writes.at(-1).expectedValue,JSON.stringify(savedPatch));
  assert.deepEqual(JSON.parse(values['itemedit.'+id]),{...savedPatch,PEN:65});
  await search.fill('');
  assert.equal(await pick(id).count(),0);
  assert.equal(await panel.locator('.pen-pick').count(),count-1);
  await all.click();
  assert.match(await pick(id).innerText(),/PEN 65/);
  await pick(en?1:251).click();
  await fill(0,[87,100,50]);await panel.locator('.pen-add').click();await fill(1,[77,100,12]);
  assert.equal(await commit.isVisible(),false,'Known PEN is check-only, including zero');
  page.once('dialog',dialog=>dialog.accept());
  await panel.locator('button.close').click();
  await panel.waitFor({state:'hidden'});
  assert.equal(writes.length,before+1);
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  // Localhost correctly defaults to offline-archive mode. Switch this
  // isolated test to the real application's live-D1 retry path, where every
  // remote response is intercepted above. This is not a production backdoor.
  await page.evaluate(()=>document.querySelector('#startupRetry')?.click());
  await page.waitForFunction(()=>
   document.querySelector('.workspace>.left>.panel-heading h2')?.textContent
    ==='Происхождение героя' &&
   document.querySelector('#startupOverlay')?.hidden===true,
   null,{timeout:20000});
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="skill"]').click();
  const filter=page.locator('.wiki-skill-type');
  await filter.waitFor({state:'visible',timeout:20000});
  assert.ok((await filter.locator('option[value="unknown"]').innerText())
   .startsWith('Неуточнённые'));
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="en"]').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="skill"]').click();
  await filter.waitFor({state:'visible'});
  assert.ok((await filter.locator('option[value="unknown"]').innerText())
   .startsWith('Unresolved'),
   'EN category should reflect the exact RU-only override before any D1 write');
  assert.equal(Object.keys(JSON.parse(values['guideedit.wiki.labels'])).length,2,
   'Display translations must never silently modify D1');
  assert.equal(await penButton.count(),0);
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'}).waitFor({state:'visible'});
  await page.locator('input[placeholder="Пароль администратора"]')
   .fill('Test fixture password');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible'});
  await page.locator('#ownerDock [data-owner-collapse]').click();
  const button=page.locator('#ownerDock [data-owner-en-sync]');
  await button.waitFor({state:'visible'});
  assert.match(await button.innerText(),/EN translations · 4/);
  await button.click();
  const modal=page.getByRole('dialog',{name:'English translations'});
  await modal.waitFor({state:'visible'});
  assert.match(await modal.innerText(),/Hero origin/);
  assert.match(await modal.innerText(),/Unresolved/);
  assert.equal(writes.length,0,
   'Opening the English review must not mutate production data');
  assert.match(await modal.locator('.owner-dialog-live-count').innerText(),/4/);
  await modal.getByRole('button',{name:'Save English translations'}).click();
  await page.waitForFunction(()=>document.querySelector('.owner-manager [role="status"]')
   ?.textContent.includes('Done:'),null,{timeout:15000});
  assert.equal(writes.length,sourceKeys.length);
  assert.equal(JSON.parse(values['guideedit.wiki.labels']).skill_filter_unknown_en,'Unresolved');
  assert.equal(JSON.parse(values['guideedit.wiki.labels']).honor_monthly_en,'Monthly ranks');
  assert.equal(JSON.parse(values['guideedit.book.origin.heading']).en,'Hero origin');
  assert.equal(JSON.parse(values['guideedit.honor.rank.1']).benefitEn,
   'Rank privileges: Ability to create a guild.');
  await modal.locator('button.close').click();
  assert.deepEqual(penAssets,[],'The PEN tool is lazy even for a signed-in owner');
  await checkPen(651,true);
  await page.locator('#ownerDock [data-owner-collapse]').click();
  // Missing numeric fields are shared between the two languages. Selecting
  // PEN must start a blank draft, never publish a guessed zero.
  for(const [id,label,pen] of [[251,'Penetration',0],[451,'Пробитие',63]]){
   if(id===451){
    await page.locator('#dockClose').click();
    await page.locator('#locale [data-locale="ru"]').click();
    await page.waitForFunction(()=>document.documentElement.lang==='ru');
   }
   await page.goto(base+'/#wiki/item/'+id,{waitUntil:'domcontentloaded'});
   const before=writes.length,add=page.locator('.wiki-item-add-field');
   const input=page.getByRole('spinbutton',{name:label,exact:true});
   const start=async()=>{
    await add.click();
    await page.locator('select.wiki-inline-select').selectOption('PEN');
    assert.equal(await page.locator('dt[data-item-field="PEN"]').innerText(),label);
    assert.equal(await input.inputValue(),'');
    assert.ok(await input.evaluate(control=>document.activeElement===control));
   };
   await start();await input.press('Tab');
   await start();await input.fill('16.5');await input.press('Enter');
   assert.ok(await input.evaluate(control=>!control.validity.valid));
   await input.fill('27');await input.press('Escape');
   await start();assert.equal(writes.length,before);
   await input.fill(String(pen));await input.press(id===251?'Enter':'Tab');
   const value=page.locator('dt[data-item-field="PEN"] + dd');
   await value.filter({hasText:String(pen)}).waitFor({state:'visible'});
   assert.deepEqual(JSON.parse(values['itemedit.'+id]),{PEN:pen});
   await value.dblclick();await input.fill('0.5');await input.press('Tab');
   assert.ok(await input.evaluate(control=>!control.validity.valid));
   await input.press('Escape');
   assert.equal(writes.length,before+1);
  }
  await page.locator('#dockClose').click();
  await page.locator('#ownerDock [data-owner-collapse]').click();
  await checkPen(851,false);
  assert.deepEqual(errors,[]);
  console.log('Chromium owner PEN: lazy RU/EN, ambiguous and conflicting readings, cancellation, stale snapshot, verified CAS and known zero');
  console.log('Chromium owner EN sync: read-only fallback, explicit review, D1 writes only on click, 4 translated fields');
 }finally{await context.close()}
}
