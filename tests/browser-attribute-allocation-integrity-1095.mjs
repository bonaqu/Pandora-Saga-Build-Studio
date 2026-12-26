import assert from 'node:assert/strict';

// Restored local drafts stay intact until the player explicitly repairs the
// invalid allocations. Real app/DOM/calculator; all external requests blocked.
export async function runAttributeAllocationIntegrity1095Smoke(browser,base){
 const names=['Выносливость','Сила','Ловкость','Сноровка','Дух','Интеллект'];
 const seed={race:1,gender:0,job:0,level:45,name:'Allocation recovery',
  stats:{'Выносливость':1,'Сила':'2','Ловкость':11,'Сноровка':23,'Дух':0,'Интеллект':0},
  points:{slash:5},masteryAuto:true,equipment:{},souls:{},
  refinements:{},gems:{},attributeBuffs:{priestEnabled:false}};
 const start=async(saved,width=1366,{owner=false}={})=>{
  const context=await browser.newContext({viewport:{width,height:900}});
  await context.addInitScript(value=>{
   // Seed once, so reload exercises the application's own saved result.
   if(!localStorage.getItem('ps-build-studio.v1'))
    localStorage.setItem('ps-build-studio.v1',JSON.stringify(value));
  },saved);
  const remote=[],ownerWrites=[],ownerLogins=[];
  const api='https://ps-build-studio-cloud.bonaqu.workers.dev',ownerValues={};
  await context.route('**/*',route=>{
   const request=route.request(),url=request.url(),method=request.method();
   if(url.startsWith(base+'/'))return route.continue();
   if(owner&&url.startsWith(api+'/')){
    const path=new URL(url).pathname;
    const headers={'access-control-allow-origin':'*',
     'access-control-allow-headers':'Authorization,Content-Type',
     'access-control-allow-methods':'GET,POST,OPTIONS'};
    const reply=payload=>route.fulfill({status:200,headers,
     contentType:'application/json',body:JSON.stringify(payload)});
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(path==='/api/overrides'&&method==='GET')return reply({values:ownerValues});
    if(path==='/api/admin/login'&&method==='POST'){
     ownerLogins.push(path);
     return reply({token:'a'.repeat(43),expires:Date.now()+600000});
    }
    if(path==='/api/admin/override'&&method==='POST'){
     const data=request.postDataJSON();
     assert.equal(request.headers().authorization,'Bearer '+'a'.repeat(43));
     assert.equal(data.expectedValue,Object.hasOwn(ownerValues,data.key)?ownerValues[data.key]:null);
     ownerWrites.push(data);ownerValues[data.key]=data.value;
     return reply({ok:true,key:data.key,value:data.value,conditional:true});
    }
   }
   if(method!=='GET')remote.push(url);
   return route.abort();
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const ready=async()=>{
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#catalogStatus')?.textContent.includes('навыков'),
    null,{timeout:25000});
  };
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});await ready();
  await page.locator('[data-origin-tab="stats"]').click();
  const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  return{context,page,errors,remote,ownerWrites,ownerLogins,ready,stored};
 };
 const checkStatNames=async(page,lang)=>{
  const labels=await page.locator('#originStats .origin-stat-title').evaluateAll(nodes=>
   nodes.map(node=>[node.querySelector('b').textContent,node.querySelector('span').textContent]));
  assert.deepEqual(labels,lang==='ru'?[
   ['ВЫН','Выносливость'],['СИЛ','Сила'],['ПРВ','Проворность'],
   ['ЛВК','Ловкость'],['СД','Сила духа'],['ИНТ','Интеллект']
  ]:[
   ['STA','Stamina'],['STR','Strength'],['AGI','Agility'],
   ['DEX','Dexterity'],['SPR','Spirit'],['INT','Intellect']
  ]);
 };
 for(const [vit,dex] of [[true,[1]],['1e0','0x10']]){
  const saved=structuredClone(seed);saved.stats[names[0]]=vit;saved.stats[names[3]]=dex;
  const f=await start(saved),{page}=f;
  try{
   assert.equal(await page.locator('#originHp').innerText(),'—',
    'Malformed allocations must not become real vitality through Number()');
   assert.deepEqual((await f.stored()).stats,saved.stats,
    'Loading and displaying the error must preserve the original draft');
   await checkStatNames(page,'ru');
   const repair=page.locator('#originStatSummary [data-stat-allocation-repair]');
   await repair.waitFor({state:'visible'});
   assert.match(await page.locator('#originStatSummary').innerText(),/некорректны/);
   assert.equal(await page.locator('#originStats input:enabled').count(),0,
    'Unknown point budget cannot authorize unrelated spending');
   await repair.click();
   const dialog=page.getByRole('dialog',{name:'Восстановить характеристики?'});
   await dialog.waitFor({state:'visible'});
   assert.match(await dialog.innerText(),/Выносливость/);
   assert.match(await dialog.innerText(),/Ловкость/);
   assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'H2');
   await page.keyboard.press('Escape');
   await dialog.waitFor({state:'hidden'});
   assert.deepEqual((await f.stored()).stats,saved.stats,'Cancel is read-only');
   assert.equal(await repair.evaluate(node=>document.activeElement===node),true);

   await page.locator('#locale [data-locale="en"]').click();
   await page.waitForFunction(()=>document.documentElement.lang==='en');
   assert.match(await page.locator('#originStatSummary').innerText(),/invalid/);
   await checkStatNames(page,'en');
   await page.locator('#originStatSummary [data-stat-allocation-repair]').click();
   const english=page.getByRole('dialog',{name:'Restore attributes?'});
   await english.waitFor({state:'visible'});
   assert.match(await english.innerText(),/Stamina/);
   assert.match(await english.innerText(),/Dexterity/);
   await page.evaluate(()=>{
    window.__allocationStorageFail=true;
    const native=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
     if(window.__allocationStorageFail&&key==='ps-build-studio.v1')
      throw new DOMException('Allocation test quota','QuotaExceededError');
     return native.call(this,key,value);
    };
   });
   await english.getByRole('button',{name:'Reset invalid values',exact:true}).click();
   await english.getByRole('alert').waitFor({state:'visible'});
   assert.match(await english.getByRole('alert').innerText(),/Could not save/);
   assert.deepEqual((await f.stored()).stats,saved.stats,'Failed repair cannot replace the persisted draft');
   assert.equal(await page.locator('#originHp').innerText(),'—');
   await page.evaluate(()=>{window.__allocationStorageFail=false});
   await english.getByRole('button',{name:'Reset invalid values',exact:true}).click();
   await english.waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.querySelector('#originHp')?.textContent!=='—');
   const expected={...saved.stats,[names[0]]:0,[names[3]]:0};
   assert.deepEqual((await f.stored()).stats,expected,
    'Repair resets only invalid entries, preserving numeric-string legacy and AGI');
   for(const field of ['points','equipment','souls','refinements','gems'])
    for(const [key,value] of Object.entries(saved[field]||{}))
     assert.deepEqual((await f.stored())[field][key],value);
   assert.equal(await page.locator('[data-stat-allocation-repair]').count(),0);
   const hp=await page.locator('#originHp').innerText();
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.waitForFunction(expected=>document.querySelector('#originHp')?.textContent===expected,hp);
   assert.deepEqual((await f.stored()).stats,expected,'Explicit repair survives reload');
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.remote,[]);
  }finally{await f.context.close()}
 }
 for(const invalid of [true,'1',[7]]){
  const saved={...structuredClone(seed),stats:invalid};
  const f=await start(saved),{page}=f;
  try{
   assert.equal(await page.locator('#originHp').innerText(),'—',
    'A malformed whole stats container must not silently become an unallocated hero');
   assert.deepEqual((await f.stored()).stats,invalid,
    'Initial materialization keeps the whole malformed container unchanged');
   await page.reload({waitUntil:'domcontentloaded'});await f.ready();
   assert.deepEqual((await f.stored()).stats,invalid,
    'Reload keeps the original malformed container available for explicit recovery');
   assert.equal(await page.locator('#originHp').innerText(),'—');
   await page.locator('[data-origin-tab="stats"]').click();
   const repair=page.locator('#originStatSummary [data-stat-allocation-repair]');
   await repair.click();
   const dialog=page.getByRole('dialog',{name:'Восстановить характеристики?'});
   await dialog.waitFor({state:'visible'});
   assert.deepEqual(await dialog.locator('.stat-allocation-recovery ul > li').allTextContents(),
    ['Выносливость','Сила','Проворность','Ловкость','Сила духа','Интеллект'],
    'Invalid outer containers require explicit confirmation for all six allocations');
   await dialog.getByRole('button',{name:'Отмена',exact:true}).click();
   await dialog.waitFor({state:'hidden'});
   assert.deepEqual((await f.stored()).stats,invalid,'Cancelling does not normalize the raw container');
   await repair.click();
   await dialog.getByRole('button',{name:'Сбросить некорректные значения',exact:true}).click();
   await dialog.waitFor({state:'hidden'});
   assert.deepEqual((await f.stored()).stats,Object.fromEntries(names.map(name=>[name,0])),
    'Explicit recovery replaces the malformed container with six zero allocations');
   assert.notEqual(await page.locator('#originHp').innerText(),'—');
   assert.equal(await page.locator('[data-stat-allocation-repair]').count(),0);
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.remote,[]);
  }finally{await f.context.close()}
 }
 const valid=await start(seed,390);
 try{
  const {page}=valid;
  assert.notEqual(await page.locator('#originHp').innerText(),'—');
  assert.equal(await page.locator('[data-stat-allocation-repair]').count(),0);
  assert.deepEqual(await page.locator('#originStats .origin-stat-input').evaluateAll(nodes=>nodes.map(n=>n.value)),
   ['6','8','16','28','6','7']);
  assert.deepEqual((await valid.stored()).stats,seed.stats,
   'Rendering valid old decimal strings does not rewrite the saved representation');
  assert.deepEqual(valid.errors,[]);assert.deepEqual(valid.remote,[]);
 }finally{await valid.context.close()}
 const ownerSaved=structuredClone(seed);
 ownerSaved.stats[names[0]]=true;ownerSaved.stats[names[3]]=[1];
 const owner=await start(ownerSaved,1366,{owner:true});
 try{
  const {page}=owner;
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'}).waitFor({state:'visible'});
  await page.locator('input[placeholder="Пароль администратора"]').fill('Fixture owner password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
  const dockToggle=page.locator('#ownerDock [data-owner-collapse]');
  if(await dockToggle.getAttribute('aria-expanded')==='true')await dockToggle.click();
  assert.deepEqual(owner.ownerLogins,['/api/admin/login'],
   'Exercise the real owner login against the isolated Worker fixture');

  const repair=page.locator('#originStatSummary [data-stat-allocation-repair]');
  const repairCaption=repair.locator('[data-owner-copy-id="repairAllocation"]');
  await repairCaption.dblclick();
  const repairEdit=repairCaption.locator('[data-owner-text-field]');
  await repairEdit.waitFor({state:'visible'});
  await repairEdit.fill('Черновик подписи исправления');
  // The shared owner-caption guard defers mouse actions for 500 ms. Wait
  // beyond that boundary to catch a stale first click opening the dialog.
  await page.waitForTimeout(650);
  assert.equal(await page.locator('#modalRoot').isVisible(),false,
   'Double-click edits the repair caption without opening recovery');
  assert.deepEqual((await owner.stored()).stats,ownerSaved.stats);
  await repairEdit.press('Escape');
  await repairEdit.waitFor({state:'detached'});
  assert.equal(await repairCaption.innerText(),'Исправить значения');
  assert.deepEqual(owner.ownerWrites,[],'Cancelling an owner caption cannot submit D1 copy');

  await repair.focus();await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Восстановить характеристики?'});
  await dialog.waitFor({state:'visible'});
  const heading=dialog.locator('h2[data-owner-copy-id="repairAllocationTitle"]');
  await heading.focus();await page.keyboard.press('F2');
  const titleEdit=heading.locator('[data-owner-text-field]');
  await titleEdit.waitFor({state:'visible'});
  await titleEdit.fill('Черновик заголовка восстановления');
  await titleEdit.press('Escape');
  await titleEdit.waitFor({state:'detached'});
  assert.equal(await heading.innerText(),'Восстановить характеристики?');
  assert.equal(await dialog.getAttribute('aria-label'),'Восстановить характеристики?');
  assert.equal(await dialog.isVisible(),true,'Editor Escape keeps recovery open');

  // The button's accessible name follows the editable caption. Keep the
  // editor locator anchored to its stable identity while its draft changes.
  const confirmCaption=dialog.locator('[data-owner-copy-id="repairAllocationConfirm"]');
  await confirmCaption.dblclick();
  const confirmEdit=confirmCaption.locator('[data-owner-text-field]');
  await confirmEdit.waitFor({state:'visible'});
  await confirmEdit.fill('Черновик подписи подтверждения');
  await page.waitForTimeout(650);
  assert.equal(await dialog.isVisible(),true,
   'Double-click edits confirmation without resetting allocations or closing recovery');
  assert.deepEqual((await owner.stored()).stats,ownerSaved.stats);
  assert.equal(await page.locator('#originHp').innerText(),'—');
  await confirmEdit.press('Escape');
  await confirmEdit.waitFor({state:'detached'});
  assert.equal(await confirmCaption.innerText(),'Сбросить некорректные значения');
  await dialog.getByRole('button',{name:'Отмена',exact:true}).click();
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual((await owner.stored()).stats,ownerSaved.stats,
   'Cancelling owner editors and the recovery dialog leaves every raw allocation intact');
  assert.deepEqual(owner.ownerWrites,[]);

  // Native keyboard actions remain immediate after both cancelled edits.
  await repair.focus();await page.keyboard.press('Enter');
  await dialog.waitFor({state:'visible'});
  await dialog.getByRole('button',{name:'Сбросить некорректные значения',exact:true}).focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual((await owner.stored()).stats,
   {...ownerSaved.stats,[names[0]]:0,[names[3]]:0});
  assert.notEqual(await page.locator('#originHp').innerText(),'—');
  assert.deepEqual(owner.ownerWrites,[],'Local stat recovery does not write owner copy');
  assert.deepEqual(owner.errors,[]);assert.deepEqual(owner.remote,[]);
 }finally{await owner.context.close()}
 console.log('Chromium allocation integrity1095 passed: malformed fields and containers, RU/EN recovery, cancel, reload, canonical legacy strings and owner caption guards');
}
