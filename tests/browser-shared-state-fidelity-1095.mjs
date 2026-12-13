import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Account and share endpoints are isolated in memory. Catalog requests use
// this checkout's localhost fixtures; no production API request is forwarded.
export async function runSharedStateFidelity1095Smoke(browser,base){
 await checkResistanceSourceRecovery(browser,base);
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

// Rejected source arithmetic must not erase the user's known selections.
// Exercise the real loader, Book setter and shared receiver; only HTTP is fake.
async function checkResistanceSourceRecovery(browser,base){
 const original=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8'));
 const changed=structuredClone(original);changed[410003001].funcs[0].fv2[3]=1;
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const user={username:'resistance_receiver',token:'r'.repeat(43)},
  buildShare='R1116bld001',libraryShare='R1116lib001';
 for(const locale of ['ru','en']){
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  let invalid=false,sharedData=null;
  const uploads=[],ownerWrites=[],errors=[];
  await context.addInitScript(({user,locale})=>{
   localStorage.setItem('ps-build-lang',locale);
   localStorage.setItem('ps-account-session.v1',JSON.stringify({...user,expires:Number.MAX_SAFE_INTEGER}));
   if(!localStorage.getItem('resistance-fixture-seeded')){
    localStorage.setItem('resistance-fixture-seeded','1');
    localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:1,gender:0,job:9,
     level:45,name:'Element resistance recovery',stats:{'Сноровка':3},
     points:{warding:41},masteryAuto:false,masteryFormat:2,mastery:{warding:41},
     equipment:{0:{id:2401}},souls:{},refinements:{},gems:{},
     attributeBuffs:{honorTitle:null,priestEnabled:false,priestClass:'ENCHANTER',
      priestSpi:134,priestBlessing:500,priestHymn:66,allyPeaceSpi:'134',
      allyPeaceHymn:46,allyNaturalLevel:56,remakedSkillIds:[320002001],
      resistanceSkillIds:[330004001,410003001,410015001]}}));
   }
   window.__resistanceCalls=0;window.__resistanceWrites=0;
   const persist=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key==='ps-build-studio.v1')window.__resistanceWrites++;
    return persist.call(this,key,value);
   };
   let calculator,book;
   Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,
    get:()=>calculator,set:value=>{calculator={...value,base(options){
     window.__resistanceBaseOptions=options;window.__resistanceCalls++;
     const result=value.base(options);
     if(result)window.__resistanceResult={resistances:result.resistances,
      skills:result.resistanceSkills};
     return result;
    }}}});
   Object.defineProperty(window,'PandoraStageAttributes',{configurable:true,
    get:()=>book,set:value=>{book={...value,render(target,options){
     window.__resistanceBook={target,options};return value.render(target,options);
    }}}});
  },{user,locale});
  await context.route('**/*',route=>{
   const req=route.request(),url=req.url(),path=new URL(url).pathname;
   if(url.startsWith(base+'/')){
    if(path==='/data/os/skills.json')return route.fulfill({contentType:'application/json',
     body:JSON.stringify(invalid?changed:original)});
    return route.continue();
   }
   if(!url.startsWith(api+'/'))return route.abort();
   const headers={'access-control-allow-origin':'*',
    'access-control-allow-headers':'Authorization,Content-Type',
    'access-control-allow-methods':'GET,POST,OPTIONS'};
   const json=(body,status=200)=>route.fulfill({status,headers,
    contentType:'application/json',body:JSON.stringify(body)});
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(path==='/api/overrides')return json({values:{}});
   if(path==='/api/admin/login')return json({token:'a'.repeat(43),expires:Date.now()+600000});
   if(path==='/api/admin/override'){
    const data=req.postDataJSON();ownerWrites.push(data);
    return json({ok:true,key:data.key,value:data.value,conditional:true});
   }
   if(!['/api/account/me','/api/library','/api/shared/'+buildShare,
    '/api/shared/'+libraryShare].includes(path))return route.abort();
   assert.equal(req.headers().authorization,'Bearer '+user.token);
   if(path==='/api/account/me')return json({account:{username:user.username}});
   if(path==='/api/library'){
    if(req.method()==='GET')return json({records:uploads.map(entry=>({id:entry.id,entry}))});
    const data=req.postDataJSON();assert.equal(data.action,'put');
    uploads.push(structuredClone(data.entry));return json({ok:true,revision:data.entry.at});
   }
   if(path==='/api/shared/'+buildShare)return json({share:{schema:1,type:'build',data:sharedData}});
   if(path==='/api/shared/'+libraryShare)return json({share:{schema:1,type:'library',
    data:[{name:'Imported resistance recovery',data:sharedData}]}});
   return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  const result=()=>page.evaluate(()=>window.__resistanceResult);
  const field=id=>page.locator('#stageBookPanel [data-book-setting="resistSkill:'+id+'"]');
  const reason=page.locator('[data-book-resistance-unapplied="resistSkill:410003001"]');
  const summary=page.locator('[data-book-buff-summary="resistSkill:410003001"]');
  const ready=async()=>{
   await page.waitForFunction(()=>document.querySelector('#startupOverlay')?.hidden===true,
    null,{timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#profileTrigger')?.dataset.accountBootstrap==='verified');
  };
  const openBook=async()=>{
   if(await page.locator('#detailPanel.is-open').isVisible())await page.locator('#dockClose').click();
   if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
   await page.locator('#stageBookTab_buffs').click();
   const group=page.locator('#stageBookPanel [data-guide-key="buffs.section.elemental"]')
    .locator('xpath=ancestor::details[1]');
   if(await group.getAttribute('open')===null)await group.locator(':scope > summary').click();
  };
  const expectRetained=async()=>{
   assert.equal(await field(410003001).count(),1,locale+' rejected Fire source stays visible for removal');
   assert.equal(await field(410003001).isChecked(),true);
   assert.equal(await field(410003001).isEnabled(),true);
   assert.equal(await reason.innerText(),locale==='en'?'Not applied':'Не применяется');
   assert.equal(await summary.isVisible(),false);assert.equal(await summary.textContent(),'');
   assert.equal((await result()).skills.rows.some(row=>row.id===410003001),false,
    'A retained rejected ID contributes no Fire spell arithmetic');
  };
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});await ready();await openBook();
   const baseline=await result();
   assert.deepEqual(baseline.skills.bonuses,{fire:50,ice:-25,lightning:-25});
   sharedData=await snapshot();sharedData.attributeBuffs.resistanceSkillIds=[330004001,410003001];
   invalid=true;await page.reload({waitUntil:'domcontentloaded'});await ready();await openBook();
   await expectRetained();
   assert.equal(await field(410015001).isChecked(),true,'Every stored elemental choice remains checked');
   assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),'4');
   assert.deepEqual((await result()).skills.bonuses,{fire:-25,ice:50,lightning:-25},
    'The existing exclusive reader applies the other valid stored source');
   const before=(await snapshot()).attributeBuffs;
   await field(410003001).focus();await page.keyboard.press('Space');
   assert.deepEqual((await snapshot()).attributeBuffs,{...before,resistanceSkillIds:[330004001,410015001]},
    'Removing an unavailable inactive choice preserves the active choice, Divine alias and raw profiles');
   assert.equal(await field(410003001).count(),0,'An unavailable unselected source is not offered anew');
   const blocked=await page.evaluate(()=>{
    const read=()=>({state:localStorage.getItem('ps-build-studio.v1'),
     calls:window.__resistanceCalls,writes:window.__resistanceWrites});
    const before=read();window.__resistanceBook.options.onBuff('resistSkill:410003001',true);
    return {before,after:read()};
   });
   assert.deepEqual(blocked.after,blocked.before,'The real setter refuses a new invalid source without saving or recalculating');
   await field(410025001).check();
   assert.deepEqual((await snapshot()).attributeBuffs,{...before,resistanceSkillIds:[330004001,410025001]},
    'Choosing a valid alternate remains exclusive and preserves the unrelated Divine alias');
   assert.deepEqual((await result()).skills.bonuses,{fire:-25,ice:-25,lightning:50});

   await page.locator('.stage-book-close').click();
   await page.evaluate(id=>{location.hash='#b/'+id},buildShare);
   const prompt=page.getByRole('dialog',{name:locale==='en'?'Open build from link?':'Открыть билд по ссылке?'});
   await prompt.waitFor({state:'visible'});
   await prompt.getByRole('button',{name:locale==='en'?'Open without saving':'Открыть без сохранения',exact:true}).click();
   assert.deepEqual((await snapshot()).attributeBuffs.resistanceSkillIds,[330004001,410003001],
    'The actual shared receiver retains known IDs while their source is temporarily rejected');
   assert.equal(uploads.length,0,'Opening the link does not save to the recipient account');
   await openBook();await expectRetained();
   assert.deepEqual((await result()).skills.bonuses,{},'The rejected sole elemental selection applies zero bonus');
   const received=await snapshot();
   await page.locator('.stage-book-close').click();
   await page.evaluate(id=>{location.hash='#b/'+id},libraryShare);
   const importPrompt=page.getByRole('dialog',{name:locale==='en'?'Add builds from link?':'Добавить билды по ссылке?'});
   await importPrompt.waitFor({state:'visible'});
   const uploaded=page.waitForResponse(response=>response.url()===api+'/api/library'&&
    response.request().method()==='POST'&&response.status()===200);
   await importPrompt.getByRole('button',{name:locale==='en'?'Add to My Builds':'Добавить в мои билды',exact:true}).click();
   await uploaded;
   await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ps-build-library.v1')||'[]').length===1);
   assert.equal(uploads.length,1);
   assert.deepEqual(uploads[0].data.attributeBuffs.resistanceSkillIds,[330004001,410003001]);
   const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-library.v1'))[0]);
   assert.deepEqual(stored.data.attributeBuffs.resistanceSkillIds,[330004001,410003001]);
   assert.deepEqual(await snapshot(),received,'Import keeps the current draft unchanged');

   // The newly introduced unavailable status must use the existing owner
   // draft-preserving live patch when this same source becomes valid again.
   await openBook();await page.keyboard.press('Control+Alt+Shift+P');
   await page.locator('input[placeholder="Пароль администратора"]').fill('Correct admin password!');
   await page.locator('#modalRoot .modal').getByRole('button',{name:'Войти',exact:true}).click();
   await page.locator('#ownerDock').waitFor({state:'visible'});await openBook();
   assert.equal(await reason.getAttribute('data-guide-key'),'buffs.reason.resistanceUnavailable');
   // Owner caption clicks intentionally defer their tab action by 500ms to
   // allow double-click editing. Let the setup click finish, then exercise
   // a second real click on the already-active tab while another caption
   // receives focus. Crossing the actual timer must not redraw that caption
   // before its F2 editor starts. Capture it before clicking, so slow test
   // execution cannot hide replacement by focusing an already-new node.
   await page.waitForTimeout(550);
   await reason.evaluate(node=>{window.__resistanceFocusedCaption=node});
   await page.locator('#stageBookTab_buffs .stage-book-tab-copy').click();
   await reason.focus();
   await page.waitForTimeout(550);
   const activeTabFocus=await reason.evaluate(node=>({
    connected:window.__resistanceFocusedCaption.isConnected,
    sameNode:node===window.__resistanceFocusedCaption,
    focused:document.activeElement===window.__resistanceFocusedCaption
   }));
   assert.deepEqual(activeTabFocus,{connected:true,sameNode:true,focused:true},
    locale+' selecting the active Book tab must not discard a focused caption before F2');
   for(const finish of ['Escape','Enter']){
    if(finish==='Enter')await page.evaluate(skill=>{
     const {target,options}=window.__resistanceBook;
     options.gameTerms.skills['410003001']=skill;
     const modifiers=window.PandoraOSCalculator.base(window.__resistanceBaseOptions);
     window.PandoraStageAttributes.render(target,{...options,modifiers,liveRefresh:true});
    },changed[410003001]);
    assert.equal(await reason.isVisible(),true);
    const draft=finish==='Escape'?'Pending resistance '+locale:await reason.textContent();
    await reason.focus();await page.keyboard.press('F2');
    const editor=reason.locator('[data-owner-text-field]');
    // Enter keeps the original text: this completes the editor without CAS.
    if(finish==='Escape')await editor.fill(draft);
    await editor.evaluate(node=>{
     window.__resistanceOwnerDraft=node;getSelection().setBaseAndExtent(node.firstChild,4,node.firstChild,4);
    });
    const refresh=await page.evaluate(skill=>{
     const {target,options}=window.__resistanceBook,
      before=localStorage.getItem('ps-build-studio.v1'),writes=window.__resistanceWrites;
     options.gameTerms.skills['410003001']=skill;
     const modifiers=window.PandoraOSCalculator.base(window.__resistanceBaseOptions);
     window.PandoraStageAttributes.render(target,{...options,modifiers,liveRefresh:true});
     const node=window.__resistanceOwnerDraft,selection=getSelection();
     return {connected:node.isConnected,focused:document.activeElement===node,text:node.textContent,
      anchor:selection.anchorOffset,focus:selection.focusOffset,
      unchanged:localStorage.getItem('ps-build-studio.v1')===before,writes:window.__resistanceWrites-writes};
    },original[410003001]);
    assert.deepEqual(refresh,{connected:true,focused:true,text:draft,anchor:4,focus:4,unchanged:true,writes:0});
    assert.equal(await reason.isVisible(),true,'Recovery keeps an unfinished owner status accessible');
    assert.equal(await summary.isVisible(),true);assert.match(await summary.innerText(),/\+50/);
    assert.deepEqual((await result()).skills.bonuses,baseline.skills.bonuses);
    await page.keyboard.press(finish);
    assert.equal(await editor.count(),0);assert.equal(ownerWrites.length,0);
    assert.equal(await reason.isVisible(),false,locale+' '+finish+' immediately clears the recovered unavailable status');
    assert.equal(await summary.isVisible(),true);assert.match(await summary.innerText(),/\+50/);
    assert.deepEqual((await snapshot()).attributeBuffs.resistanceSkillIds,[330004001,410003001],
     'Completing the owner editor preserves the selected IDs before any reload');
   }

   // A fresh normal loader now sees the restored JSON, with no imported ID
   // lost during the preceding rejected-source open/import cycle.
   invalid=false;await page.reload({waitUntil:'domcontentloaded'});await ready();await openBook();
   assert.deepEqual((await snapshot()).attributeBuffs.resistanceSkillIds,[330004001,410003001]);
   assert.equal(await field(410003001).isChecked(),true);assert.equal(await reason.isVisible(),false);
   assert.deepEqual((await result()).skills.bonuses,baseline.skills.bonuses);
   assert.deepEqual((await result()).resistances.elements,baseline.resistances.elements,
    'The restored source calculates the original signed elemental totals again');
   assert.equal(uploads.length,1);assert.equal(ownerWrites.length,0);assert.deepEqual(errors,[]);
   console.log('Chromium resistance recovery '+locale+': retained selections, native removal, exclusive alternate, shared open/import and owner draft passed');
  }finally{await context.close()}
 }
}
