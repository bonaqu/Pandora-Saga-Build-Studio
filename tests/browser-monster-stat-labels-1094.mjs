import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Real Chromium and the real inline owner editor; only HTTP/D1 transport is
// replaced. The immutable snapshot and complete catalog come from this repo.
export async function runMonsterStatLabels1094Smoke(browser,base){
 const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
 const snapshot=read('data/editorial-defaults/snapshot-0.948.0.json');
 const originalSnapshot=JSON.stringify(snapshot);
 const monsters=read('data/os/monsters.json');
 const monsterNameEn=read('data/os/strings.en.json').monsters[11101].n;
 assert.deepEqual([monsters[11101].agi,monsters[11101].dex],[9,10]);
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const origin='https://pandora-monster-labels.test';
 const token='a'.repeat(43);
 const agiKey='guideedit.book.wiki.monster.text.stat-agility';
 const dexKey='guideedit.book.wiki.monster.text.stat-dexterity';
 const headers={'access-control-allow-origin':'*',
  'access-control-allow-headers':'Authorization,Content-Type',
  'access-control-allow-methods':'GET,POST,OPTIONS'};
 const open=async({values={},missingStats=false,defaults=true}={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:880}});
  const errors=[],writes=[];
  const close=async()=>{
   await context.unrouteAll({behavior:'ignoreErrors'});
   await context.close();
  };
  await context.addInitScript(()=>{
   localStorage.setItem('ps-build-lang','ru');
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({
    race:1,gender:0,job:7,level:45,name:'Monster caption QA',
    stats:{},points:{},mastery:{},equipment:{},souls:{},refinements:{},gems:{}
   }));
  });
  await context.route('**/*',async route=>{
   const request=route.request(),url=request.url();
   if(url.startsWith(origin+'/'))return route.fulfill({
    response:await route.fetch({url:base+url.slice(origin.length)})
   });
   if(url.startsWith(base+'/'))return route.continue();
   if(!url.startsWith(api+'/'))return route.abort();
   const path=new URL(url).pathname;
   const reply=(payload,status=200)=>route.fulfill({status,headers,
    contentType:'application/json',body:JSON.stringify(payload)});
   if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(path==='/api/editorial-defaults'){
    assert.equal(request.method(),'GET');
    assert.equal(new URL(url).searchParams.get('snapshot'),snapshot.snapshot);
    return defaults?reply(snapshot):reply({error:'Not found'},404);
   }
   if(path==='/api/overrides')return reply({values:{...values}});
   if(path==='/api/admin/login')return reply({token,expires:Date.now()+600000});
   if(path==='/api/admin/override'||path==='/api/admin/reset'){
    assert.equal(request.method(),'POST');
    assert.equal(request.headers().authorization,'Bearer '+token);
    const body=request.postDataJSON();
    assert.ok([agiKey,dexKey].includes(body.key),
     'Caption edits must use their original keys and never write numeric monster records');
    assert.equal(body.expectedValue,Object.hasOwn(values,body.key)?values[body.key]:null,
     'Save and Undo must use current D1 expectedValue CAS');
    writes.push({path,...body});
    if(path==='/api/admin/reset'){
     delete values[body.key];
     return reply({ok:true,key:body.key,deleted:true,conditional:true});
    }
    values[body.key]=body.value;
    return reply({ok:true,key:body.key,value:body.value,conditional:true});
   }
   if(path.startsWith('/api/catalog/')&&path.endsWith('.json')){
    assert.equal(request.method(),'GET');
    const name=path.slice('/api/catalog/'.length,-5);
    const data=read('data/os/'+(name==='stringsEn'?'strings.en':name)+'.json');
    // An isolated incomplete monster exercises the existing add-stat UI.
    // The full, unmodified Coyote is checked in the main case below.
    if(name==='monsters'&&missingStats){delete data[11101].agi;delete data[11101].dex;}
    return route.fulfill({status:200,headers:{...headers,
     'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog',
     'x-ps-catalog-snapshot':'qa-monster-stat-labels',
     'x-ps-catalog':'d1'},contentType:'application/json',body:JSON.stringify(data)});
   }
   if(path==='/api/library')return reply({records:[]});
   if(path==='/api/runtime-capabilities')return reply({ownerProgressionD1:true});
   return reply({error:'Not found'},404);
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  try{
   await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   assert.equal(await page.evaluate(()=>window.PandoraEditorialDefaults.status().active),defaults);
   return {close,page,errors,writes,values};
  }catch(error){await close();throw error;}
 };
 const showMonster=async page=>{
  if(await page.locator('#dockClose').isVisible())await page.locator('#dockClose').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="monster"]').click();
  await page.waitForFunction(()=>{
   const tab=document.querySelector('[data-wiki-chapter="monster"]');
   return tab?.classList.contains('chosen')&&tab.dataset.ownerCaptionPending!=='1';
  });
  const search=page.locator('input[name="pandora-studio-encyclopedia-filter"]');
  await search.click();
  await search.fill(await page.evaluate(()=>document.documentElement.lang)==='en'?
   monsterNameEn:monsters[11101].name);
  await page.locator('[data-wiki-record="11101"]').click();
  await page.locator('#detailContent .wiki-monster-stats').waitFor({state:'visible'});
 };
 const login=async page=>{
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'}).waitFor({state:'visible'});
  await page.locator('input[placeholder="Пароль администратора"]').fill('Fixture password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
 };
 const label=(page,id)=>page.locator('#detailContent .wiki-monster-stat small'+
  '[data-owner-interface-key="'+id+'"]');
 const numeric=page=>page.locator('#detailContent .wiki-monster-stat strong').allInnerTexts();
 const checkLabels=async(page,agi,dex)=>{
  const en=await page.locator('html').getAttribute('lang')==='en';
  for(const [field,ru,english,key] of [
   ['statVitality','Выносливость','Stamina','vit'],['statStrength','Сила','Strength','str'],
   ['statSpirit','Сила духа','Spirit','spi'],['statIntelligence','Интеллект','Intellect','int']
  ]){
   assert.equal(await label(page,field).innerText(),en?english:ru);
   assert.equal(await label(page,field).locator('..').locator('strong').innerText(),
    String(monsters[11101][key]));
  }
  assert.equal(await label(page,'statAgility').innerText(),agi);
  assert.equal(await label(page,'statDexterity').innerText(),dex);
  assert.equal(await label(page,'statAgility').locator('..').locator('strong').innerText(),'9');
  assert.equal(await label(page,'statDexterity').locator('..').locator('strong').innerText(),'10');
 };
 const locale=async(page,lang)=>{
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="'+lang+'"]').click();
  await page.waitForFunction(value=>document.documentElement.lang===value,lang);
  await showMonster(page);
 };
 const active=await open();
 try{
  const {page,values,writes}=active;
  await showMonster(page);
  await checkLabels(page,'Проворность','Ловкость');
  assert.equal(await page.locator('#detailContent .studio-owner-interface-editor').count(),0);
  const before=await numeric(page);
  const hero=await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1'));
  await locale(page,'en');
  await checkLabels(page,'Agility','Dexterity');
  await locale(page,'ru');
  await login(page);
  const panel=page.locator('#detailContent .studio-owner-interface-editor')
   .filter({has:page.locator('[data-owner-copy-section="wiki.monster.text"]')});
  await panel.locator('summary').click();
  const edit=async(id,value)=>{
   const row=panel.locator('.studio-owner-interface-row').filter({
    has:page.locator('[data-owner-copy-id="'+id+'"]')});
   await row.locator('[data-owner-copy-id="'+id+'"]').dblclick();
   const input=row.locator('[data-owner-text-field]');
   await input.waitFor({state:'visible'});
   await input.fill(value);await input.press('Tab');
   await input.waitFor({state:'detached',timeout:15000});
  };
  // Deliberately save the exact historical strings: explicit authorship wins.
  await edit('statAgility','Ловкость');
  await edit('statDexterity','Проворство');
  assert.equal(JSON.parse(values[agiKey]).ru,'Ловкость');
  assert.equal(JSON.parse(values[dexKey]).ru,'Проворство');
  await checkLabels(page,'Ловкость','Проворство');
  assert.deepEqual(await numeric(page),before);
  if(await page.locator('#ownerDock').evaluate(el=>el.classList.contains('owner-dock-collapsed')))
   await page.locator('#ownerDock [data-owner-collapse]').click();
  for(const [id,key,expected] of [
   ['statDexterity',dexKey,'Ловкость'],['statAgility',agiKey,'Проворность']
  ]){
   await page.locator('#ownerDock [data-owner-undo]').click();
   await page.waitForFunction(({id,expected})=>document.querySelector(
    '#detailContent .wiki-monster-stat small[data-owner-interface-key="'+id+'"]')
     ?.textContent===expected,{id,expected},{timeout:15000});
   assert.equal(Object.hasOwn(values,key),false,'Undo removes only the explicit owner override');
  }
  await checkLabels(page,'Проворность','Ловкость');
  assert.deepEqual(await numeric(page),before,'Caption save/Undo never changes source numeric fields');
  assert.deepEqual(writes.map(row=>[row.path,row.key]),[
   ['/api/admin/override',agiKey],['/api/admin/override',dexKey],
   ['/api/admin/reset',dexKey],['/api/admin/reset',agiKey]
  ]);
  assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')),hero);
  assert.deepEqual(await page.evaluate(([agi,dex])=>[
   window.PandoraEditorialDefaults.value(agi,'ru'),
   window.PandoraEditorialDefaults.value(dex,'ru')
  ],[agiKey,dexKey]),['Ловкость','Проворство'],'Verified reader remains historically exact');
  assert.deepEqual(active.errors,[]);
 }finally{await active.close()}
 const incomplete=await open({missingStats:true,values:{
  [agiKey]:JSON.stringify({en:'Owner Agility'}),[dexKey]:JSON.stringify({ru:'Проворство'})
 }});
 try{
  const {page}=incomplete;
  await showMonster(page);await login(page);
  const checkOptions=async(agi,dex)=>{
   assert.equal(await label(page,'statAgility').count(),0);
   assert.equal(await label(page,'statDexterity').count(),0);
   await page.locator('#detailContent [data-owner-interface-key="addStat"]').click();
   const select=page.locator('#detailContent select.wiki-inline-select');
   assert.equal(await select.locator('option[value="agi"]').innerText(),agi);
   assert.equal(await select.locator('option[value="dex"]').innerText(),dex);
   await select.press('Tab');
  };
  await checkOptions('Проворность','Проворство');
  await locale(page,'en');
  await checkOptions('Owner Agility','Dexterity');
  assert.equal(incomplete.writes.length,0,'Inspecting add-stat choices cannot create numeric data');
  assert.deepEqual(incomplete.errors,[]);
 }finally{await incomplete.close()}
 const fallback=await open({defaults:false});
 try{
  await showMonster(fallback.page);
  await checkLabels(fallback.page,'Проворность','Ловкость');
  assert.equal(fallback.writes.length,0);
  assert.deepEqual(fallback.errors,[]);
 }finally{await fallback.close()}
 assert.equal(JSON.stringify(snapshot),originalSnapshot);
 assert.deepEqual([monsters[11101].agi,monsters[11101].dex],[9,10]);
 console.log('Chromium #98 monster captions: pinned defaults, RU/EN, source values, owner CAS/Undo, add-stat and fallback passed');
}
