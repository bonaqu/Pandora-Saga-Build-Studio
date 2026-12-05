import assert from 'node:assert/strict';

// Old cloud records and both accounts stay isolated in memory. The actual
// app publishes, verifies and opens each link; no production request escapes.
export async function runRacialShareFidelity1098Smoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const users=[{username:'racial_sender',token:'s'.repeat(43)},
  {username:'racial_receiver',token:'r'.repeat(43)}];
 const cases=[
  {id:'a'.repeat(32),share:'R1098enk001',name:'Legacy Enkidu',race:4,
   passive:'900050003',critical:110,recovery:0},
  {id:'b'.repeat(32),share:'R1098rap001',name:'Legacy Rapin',race:5,
   passive:'900060002',critical:100,recovery:18}
 ];
 const library=cases.map((row,index)=>({id:row.id,name:row.name,at:100+index,
  data:{race:row.race,gender:0,job:0,level:45,name:row.name,stats:{},
   racialPassiveId:row.passive,attributeBuffs:{priestEnabled:false}}}));
 const untouched=JSON.stringify(library),shares=new Map(),posts=[],writes=[],contexts=[];
 const open=async(user,initial)=>{
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  contexts.push(context);
  await context.addInitScript(({user,initial})=>{
   localStorage.setItem('ps-account-session.v1',JSON.stringify({
    ...user,expires:Number.MAX_SAFE_INTEGER}));
   if(!localStorage.getItem('racial-1098-seeded')){
    localStorage.setItem('racial-1098-seeded','1');
    localStorage.setItem('ps-build-owner-scope.v1','account:'+user.username);
    localStorage.setItem('ps-build-studio.v1',JSON.stringify(initial));
    localStorage.setItem('ps-build-library.v1','[]');
   }
  },{user,initial});
  await context.route('**/*',async route=>{
   const request=route.request(),url=request.url(),method=request.method();
   if(url.startsWith(base+'/'))return route.continue();
   if(!url.startsWith(api+'/'))return route.abort();
   const path=new URL(url).pathname;
   const headers={'access-control-allow-origin':'*',
    'access-control-allow-headers':'authorization,content-type',
    'access-control-allow-methods':'GET,POST,OPTIONS'};
   const reply=(value,status=200)=>route.fulfill({status,headers,
    contentType:'application/json',body:JSON.stringify(value)});
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   assert.equal(request.headers().authorization,'Bearer '+user.token,
    'The request belongs to this isolated account');
   if(path==='/api/account/me')return reply({account:{username:user.username}});
   if(path==='/api/overrides'&&method==='GET')return reply({values:{}});
   if(path==='/api/library'&&method==='GET')return reply({records:user===users[0]?
    library.map(entry=>({id:entry.id,entry})):[]});
   if(path==='/api/shared'&&method==='POST'){
    assert.equal(user,users[0],'Only the sender explicitly publishes a link');
    const payload=request.postDataJSON(),row=cases.find(row=>row.id===payload.buildId);
    assert.ok(row,'The link refers to an actual saved cloud record');
    const saved=library.find(entry=>entry.id===row.id);
    shares.set(row.share,structuredClone(saved.data));posts.push(row.id);
    return reply({ok:true,id:row.share});
   }
   if(path.startsWith('/api/shared/')&&method==='GET'){
    const data=shares.get(path.split('/').pop());
    return data?reply({share:{schema:1,type:'build',data}}):
     reply({error:'Missing fixture share'},404);
   }
   if(method!=='GET')writes.push({user:user.username,path,method});
   return reply({error:'Unexpected fixture request'},403);
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
  await page.evaluate(()=>{
   const calculator=window.PandoraOSCalculator;
   window.PandoraOSCalculator={...calculator,base:(...args)=>{
    const result=calculator.base(...args);
    if(result)window.__racial1098Result={stats:result.stats,hp:result.hp,mp:result.mp,
     attack:result.combat?.attack,critical:result.combat?.criticalDamage,
     regeneration:result.regeneration,resistances:result.resistances};
    return result;
   }};
  });
  return {page,errors};
 };
 const current=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
 const book=async(page,chapter)=>{
  if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="'+chapter+'"]').click();
 };
 const closeBook=async page=>{
  if(await page.locator('#stageAttributes').isVisible())await page.locator('.stage-book-close').click();
 };
 const checkHero=async(page,row,english=false)=>{
  await book(page,'summary');
  const tile=page.locator('#stageBookPanel .stage-result-tile').filter({
   has:page.locator('span',{hasText:english?/^Critical damage$/:/^Крит\. урон$/})});
  assert.equal(await tile.locator('strong').innerText(),row.critical+'%');
  await book(page,'defense');
  assert.equal((await page.locator('#stageBookPanel [data-chapter-stat="mpRecoverySpeed"] strong')
   .innerText()).trim(),row.recovery+(english?' idx':' инд.'));
  const result=await page.evaluate(()=>window.__racial1098Result);
  assert.equal(result.critical,row.critical);
  assert.equal(result.regeneration.mp.total,row.recovery);
  return result;
 };
 try{
  const sender=await open(users[0],library[0].data);
  const receiver=await open(users[1],{race:0,job:0,level:22,name:'Unsaved receiver'});
  for(const row of cases){
   await closeBook(sender.page);
   if(!await sender.page.locator('.build-card').first().isVisible())
    await sender.page.locator('#snapshot').click();
   const card=sender.page.locator('.build-card').filter({
    has:sender.page.locator('.build-card-title',{hasText:row.name})});
   await card.getByRole('button',{name:'Открыть',exact:true}).click();
   const discard=card.locator('[data-owner-copy-key="libraryOpenWithoutSave"]');
   if(await discard.isVisible())await discard.click();
   assert.equal((await current(sender.page)).racialPassiveId,row.passive,
    'Opening the old card retains the original decimal-string representation');
   const expected=await checkHero(sender.page,row);
   await closeBook(sender.page);
   if(!await card.isVisible())await sender.page.locator('#snapshot').click();
   await card.getByRole('button',{name:'Поделиться',exact:true}).click();
   await card.locator('.share-result').waitFor({state:'visible'});
   assert.equal(shares.get(row.share).racialPassiveId,row.passive,
    'Publishing does not rewrite the stored sender snapshot');

   await closeBook(receiver.page);
   const before=JSON.stringify(await current(receiver.page));
   await receiver.page.evaluate(id=>{location.hash='#b/'+id},row.share);
   const dialog=receiver.page.getByRole('dialog',{name:'Открыть билд по ссылке?'});
   await dialog.waitFor({state:'visible'});
   assert.equal(JSON.stringify(await current(receiver.page)),before,
    'The preview cannot replace the unsaved current hero');
   await dialog.getByRole('button',{name:'Открыть без сохранения',exact:true}).click();
   assert.equal((await current(receiver.page)).racialPassiveId,Number(row.passive),
    'The received passive is the same race-owned canonical ID');
   assert.deepEqual(await checkHero(receiver.page,row),expected,
    'The actual receiver calculator retains every observed hero result');
  }
  await closeBook(receiver.page);
  await receiver.page.reload({waitUntil:'domcontentloaded'});
  await receiver.page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal((await current(receiver.page)).racialPassiveId,900060002);
  await receiver.page.locator('#locale [data-locale="en"]').click();
  await receiver.page.waitForFunction(()=>document.documentElement.lang==='en');
  await receiver.page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  // Reload removes the diagnostic observer; the actual rendered values are
  // still checked, independently of the observer used for full parity above.
  await book(receiver.page,'defense');
  assert.equal((await receiver.page.locator('[data-chapter-stat="mpRecoverySpeed"] strong')
   .innerText()).trim(),'18 idx');
  assert.deepEqual(posts,cases.map(row=>row.id),'Exactly one publication per selected stored build');
  assert.deepEqual(writes,[],'Viewing, sharing and opening never write either account library');
  assert.equal(JSON.stringify(library),untouched,'Sender records remain byte-for-byte unchanged');
  assert.equal(await receiver.page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-library.v1')).length),0);
  assert.deepEqual([...sender.errors,...receiver.errors],[]);
  console.log('Chromium racial share fidelity: cloud cards, publish/readback, Enkidu110%, Rapin18, receiver confirmation, reload/EN and isolated accounts');
 }finally{for(const context of contexts)await context.close()}
}
