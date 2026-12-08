import assert from 'node:assert/strict';

// Browser-level cloud reconciliation with a fake Worker: production D1 is untouched.
export async function runCloudConflictSmoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const id='e'.repeat(32),secret='f'.repeat(64),token='t'.repeat(43),
  username='conflict_user';
 const local={id,name:'Local Hero',at:100,data:{race:1,job:16,gender:0,level:55}};
 const remote={...local,name:'Cloud Hero',data:{...local.data,level:54}};
 const cloud=new Map([[id,remote]]),writes=[];
 const context=await browser.newContext({viewport:{width:1365,height:850}});
 await context.addInitScript(({secret,local,token,username})=>{
  if(sessionStorage.getItem('ps-cloud-conflict-test-seeded')==='1')return;
  sessionStorage.setItem('ps-cloud-conflict-test-seeded','1');
  localStorage.setItem('ps-build-library-secret.v1',secret);
  localStorage.setItem('ps-account-session.v1',JSON.stringify({token,username,expires:Number.MAX_SAFE_INTEGER}));
  localStorage.setItem('ps-build-owner-scope.v1','account:'+username);
  localStorage.setItem('ps-build-library.v1',JSON.stringify([local]));
  localStorage.setItem('ps-build-studio.v1',JSON.stringify(local.data));
  localStorage.setItem('ps-active-build-id.v1',local.id);
 },{secret,local,token,username});
 await context.route('**/*',async route=>{
  const url=route.request().url();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const path=new URL(url).pathname,method=route.request().method();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'content-type,authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  if(path==='/api/account/me')return route.fulfill({status:200,headers,
   contentType:'application/json',body:JSON.stringify({account:{username}})});
  const json=(data,status=200)=>route.fulfill({
   status,headers,contentType:'application/json',body:JSON.stringify(data)});
  if(path==='/api/library'){
   assert.equal(route.request().headers().authorization,'Bearer '+token,
    'Cloud conflict fixture must use an authenticated account, not a guest key');
   if(method==='GET')return json({records:[...cloud.values()].map(entry=>({
    id:entry.id,entry,deleted:false
   }))});
   const body=route.request().postDataJSON();
   if(body?.action==='put'){writes.push(body.entry);cloud.set(body.entry.id,body.entry);
    return json({ok:true,revision:body.entry.at})}
   return json({error:'Invalid test write'},400);
  }
  return route.abort();
 });
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>{
   try{return JSON.parse(localStorage.getItem('ps-build-library.v1')||'[]').length===2}
   catch{return false}
  },null,{timeout:20000});
  const result=await page.evaluate(()=>{
   const rows=JSON.parse(localStorage.getItem('ps-build-library.v1'));
   return{rows,active:localStorage.getItem('ps-active-build-id.v1')};
  });
  assert.equal(result.rows.find(b=>b.id===id).data.level,54);
  const copy=result.rows.find(b=>b.id!==id);
  assert.ok(copy,'Lost local build instead of preserving it as a new ID');
  assert.equal(copy.data.level,55);
  assert.equal(copy.localOnly,true);
  assert.match(copy.name,/локальная копия/);
  assert.equal(result.active,copy.id);
  await page.waitForFunction(id=>Array.from(JSON.parse(localStorage.getItem(
   'ps-build-library.v1')||'[]')).some(x=>x.id!==id),id);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#raceGrid')?.children.length>0);
  const retained=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-library.v1')||'[]'));
  assert.equal(retained.length,2,'Reload caused repeated conflict copies');
  assert.equal(retained.find(b=>b.id===id)?.data.level,54);
  assert.ok(retained.some(b=>b.id!==id&&b.data.level===55));
  assert.equal(cloud.size,1,'Conflict copy must never be uploaded by refresh');
  assert.equal(writes.length,0);
  await page.locator('#nav [data-tab="builds"]').click();
  const note=page.locator('.build-local-only-note');
  await note.waitFor({state:'visible'});
  await page.locator('.build-card').filter({has:note}).getByRole('button',{name:'Поделиться'}).click();
  assert.equal(writes.length,0,'Sharing a local-only copy must not create a cloud build');
  assert.match(await page.locator('.build-card').filter({has:note}).innerText(),/Сначала откройте эту локальную копию/);
  await page.locator('.build-card').filter({has:note}).getByRole('button',{name:'Перезаписать'}).click();
  assert.equal(writes.length,0,'Opening overwrite confirmation must not PUT');
  await page.getByRole('button',{name:'Подтвердить перезапись'}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ps-build-library.v1')||'[]')
   .some(x=>x.id!=='eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'&&x.localOnly!==true&&x.data.level===55));
  await page.waitForTimeout(400);
  assert.equal(writes.length,1,'Explicit overwrite must upload exactly once');
  assert.equal(cloud.size,2,'Both cloud original and deliberately saved copy remain');
  assert.deepEqual(errors,[]);
  console.log('Chromium cloud merge smoke passed: conflict retained in separate saved copy across reload');
 }finally{await context.close();}
 await runCreationOrderRoundtrip(browser,base);
 await runInvalidRemoteLocalEditionRecovery(browser,base);
}

// Old Workers omit creation metadata. Keep known local dates without inventing
// dates for old cloud-only rows, and exercise an independently deployed Worker.
async function runCreationOrderRoundtrip(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const token='c'.repeat(43),username='creation_order_user';
 const A='a'.repeat(32),B='b'.repeat(32),C='c'.repeat(32);
 const rows=[
  {id:A,name:'A first created',createdAt:100,at:300},
  {id:B,name:'B second created',createdAt:200,at:200},
  {id:C,name:'C unknown creation',at:400}
 ].map((row,index)=>({...row,data:{race:1,job:16,gender:0,level:45+index,
  name:row.name,stats:{'Сила':2}}}));
 const cloud=new Map(rows.map(({createdAt,...entry})=>[entry.id,entry]));
 const writes=[],errors=[],contexts=[];
 let legacyWorker=true;
 const draft={...rows[0].data,name:'Unsaved sorting draft',level:48};
 const open=async(local,current,active)=>{
  const context=await browser.newContext({viewport:{width:1365,height:850}});
  contexts.push(context);
  await context.addInitScript(({token,username,local,current,active})=>{
   if(sessionStorage.getItem('creation-order-seeded'))return;
   sessionStorage.setItem('creation-order-seeded','1');
   localStorage.setItem('ps-account-session.v1',JSON.stringify({
    token,username,expires:Number.MAX_SAFE_INTEGER}));
   localStorage.setItem('ps-build-owner-scope.v1','account:'+username);
   localStorage.setItem('ps-build-library.v1',JSON.stringify(local));
   localStorage.setItem('ps-build-studio.v1',JSON.stringify(current));
   if(active){
    sessionStorage.setItem('ps-active-build-id.v1',active);
    localStorage.setItem('ps-active-build-id.v1',active);
   }
  },{token,username,local,current,active});
  await context.route('**/*',async route=>{
   const request=route.request(),url=request.url(),method=request.method();
   if(url.startsWith(base+'/'))return route.continue();
   if(!url.startsWith(api+'/'))return route.abort();
   const headers={'access-control-allow-origin':'*',
    'access-control-allow-headers':'content-type,authorization',
    'access-control-allow-methods':'GET,POST,OPTIONS'};
   const json=(value,status=200)=>route.fulfill({status,headers,
    contentType:'application/json',body:JSON.stringify(value)});
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   const path=new URL(url).pathname;
   if(path==='/api/account/me')return json({account:{username}});
   if(path!=='/api/library')return route.abort();
   assert.equal(request.headers().authorization,'Bearer '+token);
   if(method==='GET')return json({records:[...cloud.values()]
    .sort((a,b)=>b.at-a.at).map(entry=>({id:entry.id,entry,deleted:false}))});
   const payload=request.postDataJSON();
   assert.equal(payload.action,'put','The ordering scenario must never delete a build');
   writes.push(structuredClone(payload.entry));
   const {createdAt,...oldEntry}=payload.entry;
   cloud.set(payload.entry.id,legacyWorker?oldEntry:structuredClone(payload.entry));
   return json({ok:true,revision:payload.entry.at});
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await showLibrary(page);
  return page;
 };
 const showLibrary=async page=>{
  if(!await page.locator('.build-card').first().isVisible())
   await page.locator('#nav [data-tab="builds"]').click();
  await page.locator('.build-card').first().waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('.cloud-library-status')
   ?.textContent.includes('библиотека подключена'));
 };
 const read=page=>page.evaluate(()=>({
  rows:JSON.parse(localStorage.getItem('ps-build-library.v1')),
  current:JSON.parse(localStorage.getItem('ps-build-studio.v1')),
  active:localStorage.getItem('ps-active-build-id.v1')
 }));
 const refresh=async page=>{
  const response=page.waitForResponse(response=>response.url()===api+'/api/library'&&
   response.request().method()==='GET');
  await page.locator('[data-library-action-copy="libraryRefresh"]').click();
  await response;
  await page.waitForFunction(()=>document.querySelector('.cloud-library-status')
   ?.textContent.includes('библиотека подключена'));
 };
 const ordered=async page=>{
  assert.deepEqual((await read(page)).rows.map(row=>row.id),[A,B,C],
   'Cloud refresh must retain creation order after A has a newer save revision');
  assert.deepEqual(await page.locator('.build-card-title').allInnerTexts(),
   rows.map(row=>row.name),'Visible cards must follow the retained creation order');
 };
 const overwrite=async(page,id)=>{
  const row=rows.find(row=>row.id===id);
  const card=page.locator('.build-card').filter({
   has:page.locator('.build-card-title',{hasText:row.name})});
  const prior=writes.length;
  await card.getByRole('button',{name:'Перезаписать',exact:true}).click();
  assert.equal(writes.length,prior,'Opening confirmation is not a cloud write');
  const response=page.waitForResponse(response=>response.url()===api+'/api/library'&&
   response.request().method()==='POST');
  await card.getByRole('button',{name:'Подтвердить перезапись',exact:true}).click();
  assert.equal((await response).status(),200);
  assert.equal(writes.length,prior+1);
  assert.equal(writes.at(-1).id,id);
 };
 try{
  const page=await open(rows,draft,A);
  await ordered(page);
  const initial=await read(page);
  assert.equal(initial.current.name,draft.name);
  assert.equal(initial.current.level,draft.level);
  assert.equal(initial.active,A);
  assert.equal(initial.rows.find(row=>row.id===A).createdAt,100);
  assert.equal(initial.rows.find(row=>row.id===B).createdAt,200);
  assert.equal(Object.hasOwn(initial.rows.find(row=>row.id===C),'createdAt'),false);
  assert.equal(writes.length,0,'Retaining local metadata must not write it back implicitly');

  await refresh(page);await ordered(page);
  assert.deepEqual(await read(page),initial,
   'Manual cloud refresh must keep the active unsaved hero and known dates');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await showLibrary(page);await ordered(page);
  assert.deepEqual(await read(page),initial,
   'Reload must not reset dates or replace the active unsaved hero');
  assert.equal(writes.length,0,'Refresh and reload may not publish metadata repairs');

  await overwrite(page,C);
  assert.equal(Object.hasOwn(writes[0],'createdAt'),false,
   'Overwriting an old build must not turn its last save time into an invented creation date');
  assert.equal(Object.hasOwn((await read(page)).rows.find(row=>row.id===C),'createdAt'),false);
  await refresh(page);await ordered(page);

  // The new Worker may arrive after Pages. An explicit save can now carry the
  // known date; neither this switch nor a GET rewrites untouched legacy rows.
  legacyWorker=false;
  await overwrite(page,A);
  assert.equal(writes[1].createdAt,100);
  assert.equal(cloud.get(A).createdAt,100);
  const saved=await read(page);
  assert.equal(saved.active,A);
  assert.deepEqual(saved.current,{...initial.current,name:rows[0].name});
  await refresh(page);await ordered(page);
  assert.deepEqual(await read(page),saved);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await showLibrary(page);await ordered(page);
  assert.deepEqual(await read(page),saved);
  assert.equal(writes.length,2,'Only the two confirmed overwrites may reach the cloud');

  const newDraft={...draft,name:'Separate browser draft',level:44};
  const second=await open([],newDraft,null);
  await ordered(second);
  const received=await read(second);
  assert.equal(received.rows.find(row=>row.id===A).createdAt,100,
   'A new browser receives the date now kept by the Worker');
  for(const id of [B,C])assert.equal(Object.hasOwn(received.rows.find(row=>row.id===id),'createdAt'),false,
   'A cloud-only legacy row must retain an unknown creation date');
  assert.equal(received.current.name,newDraft.name);
  assert.equal(received.current.level,newDraft.level);
  assert.equal(received.active,null);
  assert.equal(writes.length,2,'Loading a fresh browser cannot backfill unknown dates');
  assert.deepEqual(errors,[]);
  console.log('Chromium creation order passed: legacy cloud, overwrite, refresh, reload and a fresh browser');
 }finally{for(const context of contexts)await context.close();}
}

async function runInvalidRemoteLocalEditionRecovery(browser,base){
 // Use the actual signed-in app + transport; only HTTP is intercepted.
 // An invalid D1 response must not erase a historical local refinement edition.
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const id='a'.repeat(32),token='q'.repeat(43),username='merge_hist_user';
 const editions=[51,52,53].map((level,i)=>({
  id,name:'Historical '+level,at:(i+1)*100,
  data:{race:1,gender:0,job:0,level,
   equipment:{5:{id:13041,name:'Железные поножи'}},
   souls:{5:[{id:103001}]},soulOwners:{5:'13041'},
   refinements:{'5:13041':level-50}}
 }));
 const writes=[],errors=[],ctx=await browser.newContext({viewport:{width:1366,height:900}});
 await ctx.addInitScript(({token,username,editions})=>{
  if(sessionStorage.getItem('qa-invalid-cloud-history'))return;
  sessionStorage.setItem('qa-invalid-cloud-history','1');
  localStorage.setItem('ps-account-session.v1',JSON.stringify({
   token,username,expires:Number.MAX_SAFE_INTEGER}));
  localStorage.setItem('ps-build-owner-scope.v1','account:'+username);
  localStorage.setItem('ps-build-library.v1',JSON.stringify(editions));
  localStorage.setItem('ps-build-studio.v1',JSON.stringify(editions.at(-1).data));
  localStorage.setItem('ps-active-build-id.v1',editions[0].id);
 },{token,username,editions});
 await ctx.route('**/*',route=>{
  const request=route.request(),url=request.url(),method=request.method();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const path=new URL(url).pathname;
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'content-type,authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const json=(data,status=200)=>route.fulfill({
   status,headers,contentType:'application/json',body:JSON.stringify(data)});
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  if(path==='/api/account/me')return json({account:{username}});
  if(path!=='/api/library')return route.abort();
  assert.equal(request.headers().authorization,'Bearer '+token);
  if(method==='GET')return json({records:[{
   id,deleted:false,unavailable:true,entry:editions[0]
  }]});
  writes.push({method,data:request.postDataJSON()});
  return json({error:'Invalid test write'},400);
 });
 const page=await ctx.newPage();page.on('pageerror',error=>errors.push(error.message));
 const read=()=>page.evaluate(()=>({
  rows:JSON.parse(localStorage.getItem('ps-build-library.v1')||'[]'),
  active:localStorage.getItem('ps-active-build-id.v1'),
  draft:JSON.parse(localStorage.getItem('ps-build-studio.v1'))
 }));
 const verify=async()=>{
  await page.waitForFunction(()=>{try{
   const rows=JSON.parse(localStorage.getItem('ps-build-library.v1')||'[]');
   return rows.length===3&&rows.every(row=>row.localOnly===true&&
    row.id!=='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  }catch{return false}},null,{timeout:25000});
  const now=await read();
  assert.deepEqual(now.rows.map(row=>row.data.level).sort((a,b)=>a-b),[51,52,53]);
  assert.equal(new Set(now.rows.map(row=>row.id)).size,3);
  assert.deepEqual(now.rows.map(row=>row.data.refinements['5:13041']).sort((a,b)=>a-b),[1,2,3]);
  assert.equal(now.rows.find(row=>row.id===now.active)?.data.level,53);
  assert.equal(now.draft.level,53,'Recovery must not replace the current unsaved hero');
  assert.equal(writes.length,0,'Invalid cloud ID must never be auto-overwritten');
  return now;
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const recovered=await verify();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const retained=await verify();
  assert.deepEqual(retained,recovered,'Reload must not re-copy historical revisions');
  assert.deepEqual(errors,[]);
  console.log('Chromium invalid D1 library: all three historical equipment/Soul/refinement editions preserved, no cloud writes, stable F5');
 }finally{await ctx.close()}
}
