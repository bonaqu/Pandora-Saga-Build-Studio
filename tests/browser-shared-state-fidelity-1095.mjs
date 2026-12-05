import assert from 'node:assert/strict';

// Account and share endpoints are isolated in memory. Catalog requests use
// this checkout's localhost fixtures; no production API request is forwarded.
export async function runSharedStateFidelity1095Smoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const shareId='F1095abc123';
 const users=[{username:'fidelity_sender',token:'s'.repeat(43)},
  {username:'fidelity_receiver',token:'r'.repeat(43)}];
 const records=new Map(users.map(user=>[user.username,new Map()]));
 const counts=new Map(users.map(user=>[user.username,{get:0,put:0}]));
 let shared=null,sharePosts=0,shareReads=0;
 const draft={race:1,gender:0,job:7,level:45,name:'AGI 11 · DEX 23',
  stats:{Выносливость:3,Сила:7,Ловкость:11,Сноровка:23,Дух:5,Интеллект:13},
  equipment:{5:{id:13041,name:'Железные поножи'}},
  souls:{5:[{id:103001},{id:103002}]},soulOwners:{5:'13041'},
  socketCapacities:{'5:13041':1},refinements:{'5:13041':4},
  gems:{'5:13041':{type:'physical',element:'fire'}},
  attributeBuffs:{priestEnabled:true,priestClass:'ENCHANTER',priestSpi:137,
   priestBlessing:81,priestHymn:31},
  profile:{guild:'Fidelity',nation:'Test',rank:'Scout',about:'Snapshot recipient test'}};
 const routeApi=async route=>{
  const request=route.request(),url=request.url();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const path=new URL(url).pathname,method=request.method();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'authorization,content-type',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const json=(data,status=200)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(data)});
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  const user=users.find(user=>request.headers().authorization==='Bearer '+user.token);
  if(!user)return json({error:'Unauthenticated fixture'},401);
  if(path==='/api/account/me')return json({account:{username:user.username}});
  if(path==='/api/library'){
   const own=records.get(user.username),requests=counts.get(user.username);
   if(method==='GET'){
    requests.get++;return json({records:[...own.values()].map(entry=>({id:entry.id,entry}))});
   }
   const payload=request.postDataJSON();
   if(payload?.action==='put'&&payload.entry?.id){
    requests.put++;own.set(payload.entry.id,structuredClone(payload.entry));
    return json({ok:true,revision:payload.entry.at});
   }
   return json({error:'Unexpected fixture library operation'},400);
  }
  if(path==='/api/shared'&&method==='POST'){
   const payload=request.postDataJSON();
   const entry=records.get(user.username).get(payload?.buildId);
   assert.ok(entry,'Share publication uses the authenticated stored record');
   shared=structuredClone(entry);sharePosts++;
   return json({ok:true,id:shareId});
  }
  if(path==='/api/shared/'+shareId&&method==='GET'){
   shareReads++;
   return shared?json({share:{schema:1,type:'build',data:shared.data}}):
    json({error:'Fixture share unavailable'},404);
  }
  return route.abort();
 };
 const contexts=[];
 const open=async(user,initial)=>{
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  contexts.push(context);
  await context.addInitScript(({user,initial})=>{
   localStorage.setItem('ps-account-session.v1',JSON.stringify({
    ...user,expires:Number.MAX_SAFE_INTEGER}));
   if(!localStorage.getItem('fidelity-fixture-seeded')){
    localStorage.setItem('fidelity-fixture-seeded','1');
    localStorage.setItem('ps-build-studio.v1',JSON.stringify(initial));
   }
  },{user,initial});
  await context.route('**/*',routeApi);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#originHp')?.textContent!=='—');
  return {page,errors};
 };
 const observe=page=>page.evaluate(()=>{
  const calculator=window.PandoraOSCalculator;
  window.PandoraOSCalculator={...calculator,base:(...args)=>{
   const value=calculator.base(...args);
   if(value)window.__fidelityResult={stats:value.stats,
    hp:value.hp,mp:value.mp,mounted:value.combat?.mounted?.enabled,
    accuracy:value.combat?.accuracy?.known,dodge:value.combat?.dodge?.known,
    attack:value.combat?.attack?.known,resistances:value.resistances?.elements};
   return value;
  }};
 });
 const snapshot=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
 const signature=value=>({race:value.race,job:value.job,level:value.level,stats:value.stats,
  mounted:value.attributeBuffs.mounted,encouragement:value.attributeBuffs.priestEncouragement,
  resistanceSkillIds:value.attributeBuffs.resistanceSkillIds,
  priestSpi:value.attributeBuffs.priestSpi,priestBlessing:value.attributeBuffs.priestBlessing,
  priestHymn:value.attributeBuffs.priestHymn,souls:value.souls[5]?.map(row=>row?.id),
  owner:value.soulOwners[5],capacity:value.socketCapacities['5:13041'],
  refinement:value.refinements['5:13041'],gem:value.gems['5:13041'],profile:value.profile});
 const book=async(page,chapter)=>{
  if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
  await page.locator('#stageAttributes .stage-book-page').waitFor({state:'visible'});
  await page.locator('#stageAttributes [data-book-page="'+chapter+'"]').click();
 };
 const revealBuffs=async page=>{
  await book(page,'buffs');
  for(const group of await page.locator('#stageBookPanel details').all())
   if(await group.getAttribute('open')===null)await group.locator(':scope > summary').click();
 };
 try{
  const sender=await open(users[0],draft);
  await observe(sender.page);
  await book(sender.page,'attack');
  await sender.page.locator('#stageBookMountedToggle').check();
  await revealBuffs(sender.page);
  await sender.page.locator('[data-book-setting="priestEncouragement"]').check();
  await sender.page.locator('[data-book-setting="resistSkill:410003001"]').check();
  const sent=signature(await snapshot(sender.page));
  const calculated=await sender.page.evaluate(()=>window.__fidelityResult);
  assert.equal(sent.mounted,true);assert.equal(sent.encouragement,true);
  assert.deepEqual(sent.resistanceSkillIds,[410003001]);
  assert.deepEqual(sent.souls,[103001,103002]);
  assert.notEqual(calculated.stats.agi,calculated.stats.dex);
  assert.equal(calculated.mounted,true);
  assert.ok(calculated.resistances.fire>0,'Selected fire resistance reaches the real calculator');
  await sender.page.locator('.stage-book-close').click();
  await sender.page.locator('#snapshot').click();
  await sender.page.locator('button[data-library-action-copy="librarySaveNew"]').click();
  await sender.page.waitForFunction(()=>document.querySelector('.cloud-library-status')
   ?.textContent.includes('Сохранено в облаке'));
  assert.equal(counts.get(users[0].username).put,1);
  const saved=[...records.get(users[0].username).values()][0];
  assert.deepEqual(signature(saved.data),sent,'The account PUT retains every selected value');
  const sourceProof=JSON.stringify(saved);
  // Remove only this isolated account's local library cache. The current
  // draft stays intact; the card must be restored by the authenticated GET.
  await sender.page.evaluate(username=>window.PandoraBuildScope.setOwned(
   localStorage,'account:'+username,'ps-build-library.v1','[]'),users[0].username);
  const accountReadback=sender.page.waitForResponse(response=>
   response.url()===api+'/api/library'&&response.request().method()==='GET'&&response.status()===200);
  await sender.page.reload({waitUntil:'domcontentloaded'});
  await accountReadback;
  await sender.page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  if(!await sender.page.locator('#detailPanel.is-open').isVisible())
   await sender.page.locator('#snapshot').click();
  await sender.page.locator('.build-card').first().waitFor({state:'visible'});
  assert.ok(counts.get(users[0].username).get>=2,'Reload performs an authenticated account readback');
  await sender.page.locator('.build-card').first()
   .getByRole('button',{name:'Поделиться',exact:true}).click();
  await sender.page.locator('.share-result').waitFor({state:'visible'});
  assert.equal(sharePosts,1);assert.equal(shareReads,1,'Publication verifies its exact stored snapshot');
  assert.deepEqual(signature(shared.data),sent);

  const receiver=await open(users[1],{race:0,job:0,level:22,name:'Receiver draft'});
  await observe(receiver.page);
  await receiver.page.evaluate(id=>{location.hash='#b/'+id},shareId);
  const confirmation=receiver.page.getByRole('dialog',{name:'Открыть билд по ссылке?'});
  await confirmation.waitFor({state:'visible'});
  assert.equal((await snapshot(receiver.page)).level,22,'Preview does not replace the current draft');
  await confirmation.getByRole('button',{name:'Открыть без сохранения',exact:true}).click();
  assert.deepEqual(signature(await snapshot(receiver.page)),sent,
   'Opening the shared snapshot preserves stats, enhancements and explicit Soul ownership');
  assert.deepEqual(await receiver.page.evaluate(()=>window.__fidelityResult),calculated,
   'The recipient calculates exactly the saved sender state');
  await book(receiver.page,'attack');
  assert.equal(await receiver.page.locator('#stageBookMountedToggle').isChecked(),true);
  await revealBuffs(receiver.page);
  assert.equal(await receiver.page.locator('[data-book-setting="priestEncouragement"]').isChecked(),true);
  assert.equal(await receiver.page.locator('[data-book-setting="resistSkill:410003001"]').isChecked(),true);
  await receiver.page.reload({waitUntil:'domcontentloaded'});
  await receiver.page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.deepEqual(signature(await snapshot(receiver.page)),sent,'Reload keeps the received draft intact');
  await receiver.page.locator('#locale [data-locale="en"]').click();
  await receiver.page.waitForFunction(()=>document.documentElement.lang==='en');
  await book(receiver.page,'attack');
  assert.equal(await receiver.page.locator('#stageBookMountedToggle').isChecked(),true);
  await receiver.page.locator('.stage-book-close').click();
  await receiver.page.locator('.equipment-slot[data-slot-index="5"]').click();
  assert.equal(await receiver.page.locator('#stagePicker [data-socket-capacity="1"]')
   .getAttribute('aria-pressed'),'true');
  await receiver.page.locator('#stagePicker [data-socket-capacity="2"]').click();
  assert.deepEqual((await snapshot(receiver.page)).souls[5].map(row=>row.id),[103001,103002],
   'Both received Souls are still available when the physical copy capacity is raised');
  assert.equal(await receiver.page.locator('#stagePicker .stage-rich-fields dd[data-soul-fill]')
   .getAttribute('data-soul-fill'),'full');
  assert.equal(counts.get(users[1].username).put,0,'Opening a link never auto-saves it to the recipient account');
  assert.equal(records.get(users[1].username).size,0);
  assert.equal(JSON.stringify(records.get(users[0].username).get(saved.id)),sourceProof,
   'Recipient edits cannot mutate the sender account record');
  assert.deepEqual([...sender.errors,...receiver.errors],[]);
  console.log('Chromium shared-state fidelity passed: save/readback/share/receive/reload, AGI/DEX, mounted, priest, resistance, inactive Souls and account isolation');
 }finally{for(const context of contexts)await context.close()}
}
