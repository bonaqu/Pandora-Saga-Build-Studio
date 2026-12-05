import assert from 'node:assert/strict';

// Old cloud records are deliberately kept verbatim. Every external request is
// intercepted; these checks never use a real account or write production D1.
export async function runMasteryStateFidelity1096Smoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const oldId='a'.repeat(32),textId='b'.repeat(32);
 const old={race:0,gender:0,job:16,level:45,name:'Legacy manual mastery',
  stats:{},points:{benevolence:40},mastery:{benevolence:5},masteryAuto:false,
  attributeBuffs:{priestEnabled:false}};
 const numericText={...structuredClone(old),name:'Numeric text mastery',masteryFormat:2,
  points:{benevolence:'40'},mastery:{benevolence:'25'}};
 const library=[{id:oldId,name:old.name,at:100,data:old},
  {id:textId,name:numericText.name,at:101,data:numericText}];
 const untouched=JSON.stringify(library),writes=[],contexts=[];
 const shares=new Map([['M1096old001',old],['M1096text01',numericText]]);
 const users=[{username:'mastery_sender',token:'s'.repeat(43)},
  {username:'mastery_receiver',token:'r'.repeat(43)}];
 const reads=new Map(users.map(user=>[user.username,0]));
 const open=async(user,initial)=>{
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  contexts.push(context);
  await context.addInitScript(({user,initial})=>{
   localStorage.setItem('ps-account-session.v1',JSON.stringify({
    ...user,expires:Number.MAX_SAFE_INTEGER}));
   if(!localStorage.getItem('mastery-1096-seeded')){
    localStorage.setItem('mastery-1096-seeded','1');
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
   if(method!=='GET'){
    writes.push({user:user.username,path,method});
    return reply({error:'Read-only fixture'},403);
   }
   assert.equal(request.headers().authorization,'Bearer '+user.token,
    'Every account read uses this isolated account token');
   if(path==='/api/account/me')return reply({account:{username:user.username}});
   if(path==='/api/overrides')return reply({values:{}});
   if(path==='/api/library'){
    reads.set(user.username,reads.get(user.username)+1);
    return reply({records:user===users[0]?
     library.map(entry=>({id:entry.id,entry})):[]});
   }
   if(path.startsWith('/api/shared/')){
    const data=shares.get(path.split('/').pop());
    return data?reply({share:{schema:1,type:'build',data}}):reply({error:'Missing fixture'},404);
   }
   return reply({error:'Unexpected fixture request'},404);
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
  return {page,errors};
 };
 const current=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
 const mp=async(page,expected)=>{
  await page.waitForFunction(value=>document.querySelector('#originMp')?.textContent===String(value),expected);
  assert.equal(Number(await page.locator('#originMp').innerText()),expected);
 };
 const showLibrary=async page=>{
  if(!await page.locator('.build-card').first().isVisible())
   await page.locator('#snapshot').click();
  await page.locator('.build-card').first().waitFor({state:'visible',timeout:20000});
 };
 const openCard=async(page,name)=>{
  await showLibrary(page);
  const card=page.locator('.build-card').filter({has:page.locator('.build-card-title',{hasText:name})});
  await card.getByRole('button',{name:'Открыть',exact:true}).click();
  const discard=card.locator('[data-owner-copy-key="libraryOpenWithoutSave"]');
  if(await discard.isVisible())await discard.click();
 };
 try{
  const sender=await open(users[0],old);
  await mp(sender.page,825);
  await showLibrary(sender.page);
  assert.equal(await sender.page.locator('.build-card').count(),2);
  assert.ok(reads.get(users[0].username)>0,'Both cards came from authenticated cloud GET');
  const panel=sender.page.locator('[data-build-compare]');
  await panel.getByRole('button',{name:'Развернуть сравнение'}).click();
  await panel.locator('[data-compare-select]').nth(0).selectOption(oldId);
  await panel.locator('[data-compare-select]').nth(1).selectOption(textId);
  const first=panel.locator('[data-compare-a="stat.mp"]');
  await first.waitFor({state:'visible'});
  assert.equal((await first.innerText()).trim(),'825');
  assert.equal((await panel.locator('[data-compare-b="stat.mp"]').innerText()).trim(),'835');
  assert.equal(JSON.stringify(library),untouched,'A/B must leave stored snapshots untouched');

  await openCard(sender.page,old.name);
  await mp(sender.page,825);
  assert.equal((await current(sender.page)).masteryFormat,1);
  await openCard(sender.page,numericText.name);
  await mp(sender.page,835);
  const opened=await current(sender.page);
  assert.equal(opened.mastery.benevolence,'25','Opening does not rewrite legacy numeric text');
  assert.equal(opened.points.benevolence,'40');
  await sender.page.reload({waitUntil:'domcontentloaded'});
  await sender.page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await mp(sender.page,835);

  const receiver=await open(users[1],{race:0,job:0,level:22,name:'Receiver draft'});
  for(const [id,expected,format,green] of [
   ['M1096old001',825,1,5],['M1096text01',835,2,25]
  ]){
   const before=JSON.stringify(await current(receiver.page));
   await receiver.page.evaluate(id=>{location.hash='#b/'+id},id);
   const dialog=receiver.page.getByRole('dialog',{name:'Открыть билд по ссылке?'});
   await dialog.waitFor({state:'visible'});
   assert.equal(JSON.stringify(await current(receiver.page)),before,
    'Shared preview cannot replace the current draft before confirmation');
   await dialog.getByRole('button',{name:'Открыть без сохранения',exact:true}).click();
   await mp(receiver.page,expected);
   const received=await current(receiver.page);
   assert.equal(received.masteryFormat,format);
   assert.equal(received.masteryAuto,false);
   assert.equal(received.points.benevolence,40);
   assert.equal(received.mastery.benevolence,green);
  }
  await receiver.page.reload({waitUntil:'domcontentloaded'});
  await receiver.page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await mp(receiver.page,835);
  await receiver.page.locator('#locale [data-locale="en"]').click();
  await receiver.page.waitForFunction(()=>document.documentElement.lang==='en');
  await mp(receiver.page,835);
  assert.equal(await receiver.page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-library.v1')).length),0);
  assert.equal(JSON.stringify(library),untouched,'Receiver never changes sender records');
  assert.deepEqual(writes,[],'Comparison/open/reload/share preview must not save either account');
  assert.deepEqual([...sender.errors,...receiver.errors],[]);
  console.log('Chromium mastery fidelity: legacy +5 and text 25 preserve MP825/835 across cloud, A/B, open, share, reload and RU/EN');
 }finally{for(const context of contexts)await context.close()}
}
