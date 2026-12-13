import assert from 'node:assert/strict';

export async function runCloudSaveFailureSmoke(browser,base){
 const API='https://ps-build-studio-cloud.bonaqu.workers.dev',secret='6'.repeat(64),
  token='t'.repeat(43),username='offline_user';
 const id='c'.repeat(32),entry={id,at:101,name:'Offline Hero',
  data:{race:1,gender:0,job:16,level:45,name:'Offline Hero'}};
 const writes=[];
 const context=await browser.newContext({viewport:{width:1365,height:850}});
 await context.addInitScript(({entry,secret,token,username})=>{
  if(sessionStorage.getItem('ps-save-failure-seeded'))return;
  sessionStorage.setItem('ps-save-failure-seeded','1');
  localStorage.setItem('ps-build-library-secret.v1',secret);
  localStorage.setItem('ps-account-session.v1',JSON.stringify({token,username,expires:Number.MAX_SAFE_INTEGER}));
  localStorage.setItem('ps-build-owner-scope.v1','account:'+username);
  localStorage.setItem('ps-build-library.v1',JSON.stringify([entry]));
  localStorage.setItem('ps-build-studio.v1',JSON.stringify(entry.data));
  localStorage.setItem('ps-active-build-id.v1',entry.id);
 },{entry,secret,token,username});
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(API+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Content-Type,Authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  if(route.request().method()==='OPTIONS')
   return route.fulfill({status:204,headers});
  const reply=(status,body)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(body)});
  if(new URL(url).pathname==='/api/account/me')return reply(200,{account:{username}});
  if(new URL(url).pathname!=='/api/library')return route.abort();
  assert.equal(route.request().headers().authorization,'Bearer '+token);
  if(route.request().method()==='GET')
   return reply(200,{records:[{id,entry,deleted:false}]});
  writes.push(route.request().postDataJSON());
  return reply(503,{error:'Cloud temporarily unavailable'});
 });
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#raceGrid')?.children.length>0);
  await page.locator('[data-origin-tab="stats"]').click();
  await page.locator('#level').focus();
  await page.locator('#level').press('ArrowRight');
  await page.waitForFunction(()=>document.querySelector('#originLevelNumber')?.value==='46');
  await page.locator('#nav [data-tab="builds"]').click();
  await page.getByRole('button',{name:'Перезаписать'}).click();
  await page.getByRole('button',{name:'Подтвердить перезапись'}).click();
  await page.waitForFunction(()=>document.querySelector('.cloud-library-status')?.textContent.includes('облако недоступно'));
  assert.ok((await page.locator('#studioToast').innerText()).includes(
   'Сохранено в браузере. Проверяем запись в облаке…'));
  assert.ok(!(await page.locator('#studioToast').innerText()).includes(
   'Билд перезаписан по вашему запросу.'));
  assert.equal(writes.length,1);
  assert.equal(writes[0].entry.data.level,46);
  const locallySaved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-library.v1')));
  assert.equal(locallySaved.find(x=>x.id===id).data.level,46);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>{
   const rows=JSON.parse(localStorage.getItem('ps-build-library.v1')||'[]');
   return rows.some(x=>x.localOnly===true&&x.data.level===46);
  });
  assert.equal(writes.length,1,'Refresh must not auto-PUT a conflict recovery copy');
  assert.deepEqual(errors,[]);
  console.log('Chromium cloud failure passed: local overwrite preserved, no fake D1 success, conflict retained');
 }finally{await context.close()}
 await runSaveValidation(browser,base);
 await runRefreshBatchStatus(browser,base);
}

async function saveValidationContext(browser,base,{entries,hero,active=null,replies=[],
 readReply=null,readyText='подключена'}){
 const API='https://ps-build-studio-cloud.bonaqu.workers.dev',username='save_validation',
  token='v'.repeat(43),secret='7'.repeat(64),writes=[],errors=[];
 let reads=0;
 const context=await browser.newContext({viewport:{width:1365,height:850}});
 await context.addInitScript(({entries,hero,active,username,token,secret})=>{
  if(sessionStorage.getItem('ps-save-validation-seeded'))return;
  sessionStorage.setItem('ps-save-validation-seeded','1');
  localStorage.setItem('ps-build-library-secret.v1',secret);
  localStorage.setItem('ps-account-session.v1',JSON.stringify({token,username,expires:Number.MAX_SAFE_INTEGER}));
  localStorage.setItem('ps-build-owner-scope.v1','account:'+username);
  localStorage.setItem('ps-build-library.v1',JSON.stringify(entries));
  localStorage.setItem('ps-build-studio.v1',JSON.stringify(hero));
  if(active)localStorage.setItem('ps-active-build-id.v1',active);
 },{entries,hero,active,username,token,secret});
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(API+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Content-Type,Authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const reply=(status,body)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
  if(new URL(url).pathname==='/api/account/me')return reply(200,{account:{username}});
  if(new URL(url).pathname!=='/api/library')return route.abort();
  assert.equal(route.request().headers().authorization,'Bearer '+token);
  if(route.request().method()==='GET'){
   const response=readReply?.(++reads)||{status:200,
    body:{records:entries.map(entry=>({id:entry.id,entry,deleted:false}))}};
   return reply(response.status,response.body);
  }
  writes.push(route.request().postDataJSON());
  const response=replies[writes.length-1]||{status:200,body:{ok:true}};
  return reply(response.status,response.body);
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#raceGrid')?.children.length>0);
 await page.locator('#nav [data-tab="builds"]').click();
 await page.waitForFunction(text=>document.querySelector('.cloud-library-status')?.textContent.includes(text),readyText);
 return {context,page,writes,errors};
}

async function runRefreshBatchStatus(browser,base){
 for(const firstFails of [true,false]){
  const first={id:'a'.repeat(32),name:'Old local hero',at:10,createdAt:1,
   data:{race:1,job:firstFails?null:0,level:45,name:'Old local hero'}},
   second={id:'b'.repeat(32),name:'Other local hero',at:20,createdAt:2,
    data:{race:1,job:0,level:45,name:'Other local hero'}};
  const failed=firstFails?
   {status:400,body:{error:'Invalid character',reason:'invalid_character'}}:
   {status:413,body:{error:'Library limit reached',reason:'library_limit'}};
  const good={status:200,body:{ok:true}},entries=[first,second];
  const h=await saveValidationContext(browser,base,{entries,
   hero:{...second.data,level:46,name:'Unsaved current hero'},active:second.id,
   replies:firstFails?[failed,good]:[good,failed],
   // Start with a read failure so the old local invalid row remains private
   // until the player explicitly requests Refresh; no invalid cloud GET row.
   readReply:count=>count===1?{status:503,body:{error:'Temporary read outage'}}:
    {status:200,body:{records:[]}},readyText:'Не удалось загрузить облачные билды'});
  try{
   const {page,writes,errors}=h,before=await savedState(page);
   assert.equal(writes.length,0);
   await page.locator('[data-library-action-copy="libraryRefresh"]').click();
   await page.waitForFunction(()=>document.querySelector('.cloud-library-status')?.textContent.includes('1 из 2'));
   const ru=await page.locator('.cloud-library-status').innerText();
   assert.match(ru,firstFails?/проверь параметры героя/:/облачная библиотека заполнена/);
   assert.notEqual(ru,'Сохранено в облаке');assert.equal(writes.length,2);
   assert.deepEqual(writes.map(row=>row.entry.id),[first.id,second.id]);
   assert.deepEqual(await savedState(page),before,
    'Refresh acknowledgements/refusals cannot replace the unsaved current hero or erase failed local rows');
   await language(page,'en');
   const en=await page.locator('.cloud-library-status').innerText();
   assert.match(en,/1 of 2/);assert.match(en,firstFails?/check the character details/:/your cloud library is full/);
   assert.doesNotMatch(en,/[А-Яа-яЁё]/);
   await language(page,'ru');
   assert.equal(await page.locator('.cloud-library-status').innerText(),ru);
   assert.deepEqual(await savedState(page),before);assert.equal(writes.length,2);
   assert.deepEqual(errors,[]);
  }finally{await h.context.close()}
 }
 console.log('Chromium Refresh batch passed: both failure orders retain exact reasons, partial counts, RU/EN and untouched draft');
}
const savedState=page=>page.evaluate(()=>Object.fromEntries([
 'ps-build-studio.v1','ps-build-library.v1','ps-active-build-id.v1'
].map(key=>[key,localStorage.getItem(key)])));
async function language(page,locale){
 const reopen=await page.locator('#detailPanel').evaluate(node=>node.classList.contains('is-open'));
 if(reopen)await page.locator('#dockClose').click();
 await page.locator('#locale [data-locale="'+locale+'"]').click();
 await page.waitForFunction(locale=>document.documentElement.lang===locale,locale);
 if(reopen)await page.locator('#nav [data-tab="builds"]').click();
}

async function runSaveValidation(browser,base){
 const incomplete=await saveValidationContext(browser,base,{entries:[],
  hero:{race:1,gender:0,job:null,level:12,name:'Unfinished hero',stats:{str:3}}});
 try{
  const {page,writes,errors}=incomplete,before=await savedState(page);
  await page.locator('.build-name-input').fill('Keep this draft');
  await page.locator('.build-name-input').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#studioToast')?.textContent.includes('Проверь расу, профессию и уровень'));
  assert.deepEqual(await savedState(page),before,'An incomplete Enter save cannot change draft, library or active ID');
  assert.equal(writes.length,0);
  assert.equal(await page.locator('.build-card').count(),0);
  await language(page,'en');
  await page.locator('[data-library-action-copy="librarySaveNew"]').click();
  await page.waitForFunction(()=>document.querySelector('#studioToast')?.textContent.includes("Check the character's race, class and level"));
  assert.deepEqual(await savedState(page),before);
  await page.locator('#newBuildButton').click();
  await page.locator('[data-library-action-copy="librarySaveAndCreate"]').click();
  assert.equal(await page.locator('.new-build-choice').isVisible(),true,
   'Save-and-create must leave the unsaved character open when validation fails');
  assert.deepEqual(await savedState(page),before);assert.equal(writes.length,0);
  assert.deepEqual(errors,[]);
 }finally{await incomplete.context.close()}

 const entries=Array.from({length:200},(_,i)=>({id:(i+1).toString(16).padStart(32,'0'),
  at:1000+i,createdAt:i,name:'Saved hero '+i,
  data:{race:1,gender:0,job:16,level:45,name:'Saved hero '+i}}));
 const rejectionCases=[
  {status:400,body:{error:'Invalid character',reason:'invalid_character'},
   ru:'проверь параметры героя',en:'check the character details'},
  {status:413,body:{error:'Library limit reached',reason:'library_limit'},
   ru:'облачная библиотека заполнена',en:'your cloud library is full'},
  {status:413,body:{error:'Build too large',reason:'build_too_large'},
   ru:'этот билд слишком большой',en:'this build is too large'},
  {status:200,body:{ok:true},ru:'Сохранено в облаке',en:'Saved to cloud'}
 ];
 const full=await saveValidationContext(browser,base,{entries,hero:entries[0].data,
  active:entries[0].id,replies:rejectionCases});
 try{
  const {page,writes,errors}=full;
  await page.locator('#dockClose').click();
  await page.locator('[data-origin-tab="stats"]').click();
  await page.locator('#level').focus();await page.locator('#level').press('ArrowRight');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')||'{}').level===46);
  await page.locator('#nav [data-tab="builds"]').click();
  const before=await savedState(page);
  for(const action of ['librarySaveNew','librarySaveCopy']){
   await page.locator('[data-library-action-copy="'+action+'"]').click();
   await page.waitForFunction(()=>document.querySelector('#studioToast')?.textContent.includes('до 200 билдов'));
   assert.deepEqual(await savedState(page),before,action+' must preserve the open unsaved draft');
  }
  await page.locator('.build-name-input').press('Enter');
  assert.deepEqual(await savedState(page),before);assert.equal(writes.length,0);
  await language(page,'en');
  await page.locator('[data-library-action-copy="librarySaveCopy"]').click();
  await page.waitForFunction(()=>document.querySelector('#studioToast')?.textContent.includes('up to 200 builds'));
  assert.deepEqual(await savedState(page),before);assert.equal(writes.length,0);
  await language(page,'ru');
  for(const [index,response] of rejectionCases.entries()){
   const card=page.locator('.build-card').filter({has:page.getByRole('heading',{name:entries[0].name,exact:true})});
   await card.getByRole('button',{name:'Перезаписать',exact:true}).click();
   await page.getByRole('button',{name:'Подтвердить перезапись',exact:true}).click();
   await page.waitForFunction(text=>document.querySelector('.cloud-library-status')?.textContent.includes(text),response.ru);
   assert.equal(writes.length,index+1,'An explicit overwrite must be allowed at the 200-build limit');
   assert.equal(writes[index].entry.id,entries[0].id);
   assert.equal(writes[index].entry.data.level,46);
   assert.equal(writes[index].entry.createdAt,entries[0].createdAt);
   const stored=await savedState(page),rows=JSON.parse(stored['ps-build-library.v1']);
   assert.equal(rows.length,200);assert.equal(rows[0].data.level,46);
   assert.equal(stored['ps-active-build-id.v1'],entries[0].id);
   assert.deepEqual(JSON.parse(stored['ps-build-studio.v1']),JSON.parse(before['ps-build-studio.v1']),
    'A cloud acknowledgement or refusal cannot replace the current hero');
   await language(page,'en');
   assert.ok((await page.locator('.cloud-library-status').innerText()).includes(response.en));
   assert.doesNotMatch(await page.locator('.cloud-library-status').innerText(),/[А-Яа-яЁё]/);
   await language(page,'ru');
  }
  assert.deepEqual(errors,[]);
  console.log('Chromium save validation passed: incomplete draft retained, capacity rejects new/copy, full-library overwrite, RU/EN permanent reasons');
 }finally{await full.context.close()}
}
