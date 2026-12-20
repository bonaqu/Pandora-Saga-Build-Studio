import assert from 'node:assert/strict';
// Isolated real Chromium; no production D1 or account mutations.
export async function runOwnerSocketCapacity1082Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const values={},writes=[],errors=[];
 await context.addInitScript(()=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:7,level:45,name:'Soul capacity owner QA',
   equipment:{5:{id:13041,name:'Железные поножи'}},
   socketCapacities:{'5:13041':2},souls:{},refinements:{},gems:{}
  }));
 });
 await context.route('**/*',route=>{
  const req=route.request(),url=req.url();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Authorization,Content-Type',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const reply=(payload,status=200)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(payload)});
  const path=new URL(url).pathname;
  if(path==='/api/overrides')return reply({values});
  if(path==='/api/admin/login')return reply({
   token:'a'.repeat(43),expires:Date.now()+600000
  });
  if(path==='/api/admin/override'){
   const data=req.postDataJSON();
   assert.equal(req.headers().authorization,'Bearer '+'a'.repeat(43));
   assert.equal(data.expectedValue,Object.hasOwn(values,data.key)?values[data.key]:null);
   if(data.key.startsWith('itemslots.')&&!/^[0-3]$/.test(data.value))
    return reply({error:'Invalid socket count (0-3)'},400);
   values[data.key]=data.value;writes.push({key:data.key,value:data.value});
   return reply({ok:true,key:data.key,value:data.value,conditional:true});
  }
  if(path==='/api/admin/reset'){
   const data=req.postDataJSON();
   assert.equal(data.expectedValue,values[data.key]);
   if(!Object.hasOwn(values,data.key))return reply({code:'OWNER_EDIT_CONFLICT'},409);
   delete values[data.key];writes.push({key:data.key,reset:true});
   return reply({ok:true,key:data.key,deleted:true,conditional:true});
  }
  return route.abort();
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('.equipment-slot[data-slot-index="5"].equipped')
   .waitFor({state:'visible',timeout:20000});
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'})
   .waitFor({state:'visible',timeout:15000});
  await page.locator('input[placeholder="Пароль администратора"]')
   .fill('Correct admin password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
  await page.locator('.equipment-slot[data-slot-index="5"]').click();
  await page.locator('#stagePicker [data-stage-tab="details"]').click();
  const row=page.locator('#stagePicker .stage-rich-fields dd[data-edit-key="itemslots.13041"]');
  await row.waitFor({state:'visible',timeout:12000});
  assert.equal((await row.innerText()).trim(),'0/2');
  const ownerBefore=await page.evaluate(()=>window.PandoraStudioOwnerUpdateState?.());
  assert.equal(ownerBefore?.editing,true,'Owner session must remain active before editing socket capacity');
  await row.dblclick();
  assert.deepEqual(errors,[],'Opening the owner socket editor must not throw a browser exception');
  // Capture the real DOM state before waiting: if some owner handler intercepts
  // the event, the diagnostic reveals its editable ancestor without credentials.
  const ownerClickState=await page.evaluate(()=>{
   const row=document.querySelector('#stagePicker .stage-rich-fields dd[data-edit-key="itemslots.13041"]');
   const ancestors=[];let node=row;
   for(let i=0;node&&i<6;i++,node=node.parentElement)
    ancestors.push({tag:node.tagName,cls:node.className,
     owner:node.getAttribute('data-owner-record'),
     field:node.getAttribute('data-owner-field'),
     edit:node.getAttribute('data-edit-key')});
   return {ancestry:ancestors,html:row?.outerHTML.slice(0,400),
    ownerState:window.PandoraStudioOwnerUpdateState?.(),
    authIndicator:document.querySelector('#authState')?.textContent,
    dialog:document.querySelector('.inline-owner-editor')?.textContent?.slice(0,200),
    focused:document.activeElement?.outerHTML?.slice(0,280),
    inputFound:!!row?.querySelector('input[type="number"]')};
  });
  assert.equal(ownerClickState.inputFound,true,
   'Owner double-click must mount numeric editor: '+JSON.stringify(ownerClickState));
  const input=row.locator('input[type="number"]');
  await input.waitFor({state:'visible',timeout:6000});
  assert.equal(await input.getAttribute('min'),'0');
  assert.equal(await input.getAttribute('max'),'3');
  assert.equal(await input.getAttribute('step'),'1');
  assert.equal(await input.getAttribute('aria-label'),'Базовые слоты душ предмета');
  assert.equal(await input.inputValue(),'1',
   'Source default must not be inferred from equipped copy status 0/2');
  for(const bad of ['4','32','-1','1.5','01']){
   await input.fill(bad);await input.press('Enter');
   assert.equal(await input.count(),1,'Bad '+bad+' must keep owner draft open');
   assert.equal(writes.length,0,'Bad '+bad+' must not send a D1 request');
  }
  await input.fill('0');await input.press('Enter');
  await page.waitForFunction(()=>
   document.querySelector('#stagePicker .stage-rich-fields dd[data-edit-key="itemslots.13041"] input')===null,
   null,{timeout:15000});
  assert.equal(values['itemslots.13041'],'0');
  assert.deepEqual(writes.map(x=>[x.key,x.value]),[['itemslots.13041','0']]);
  assert.equal((await row.innerText()).trim(),'0/2',
   'Existing equipped copy still uses its separately saved two Soul slots');
  const saved=JSON.parse(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')));
  assert.equal(saved.socketCapacities['5:13041'],2);
  await row.dblclick();
  const active=row.locator('input[type="number"]');
  await active.waitFor({state:'visible'});
  assert.equal(await active.inputValue(),'0');
  await active.press('Escape');
  assert.equal(writes.length,1,'Cancel must not produce an extra owner write');

  const picker=page.locator('#stagePicker');
  const tab=mode=>picker.locator('[data-stage-tab="'+mode+'"]');
  const readDraft=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  const documentLocaleLabel=()=>page.locator('html').getAttribute('lang');
  const setSource=async n=>{
   // Re-enter through the same verified direct edit gesture used above.
   // F2 focus can be reassigned during an owner-triggered whole-picker
   // render; direct dblclick is the supported independent native path.
   await row.waitFor({state:'visible',timeout:8000});
   await row.dblclick();
   const field=row.locator('input[type="number"]');
   await field.waitFor({state:'visible',timeout:8000});
   console.log('Owner source cap editor opened: source setting → '+n);
   await field.fill(String(n));await field.press('Enter');
   await page.waitForFunction(()=>{const cell=document.querySelector(
    '#stagePicker .stage-rich-fields dd[data-edit-key="itemslots.13041"]');
    return cell&&!cell.querySelector('input');},null,{timeout:15000});
   assert.equal(values['itemslots.13041'],n===1?undefined:String(n));
  };
  const backToDetails=async()=>{
   // Native Enter is immediate; owner pointer captions intentionally defer.
   await tab('details').focus();await page.keyboard.press('Enter');
   await row.waitFor({state:'visible',timeout:8000});
  };
  // First restore the catalog baseline and then explicitly use it on the copy.
  await setSource(1);
  await picker.locator('[data-socket-capacity="1"]').click();
  assert.equal((await readDraft()).socketCapacities['5:13041'],undefined);
  for(const [locale,low] of [['ru',1],['en',2]]){
   if(locale==='en'){
    await backToDetails();
    await page.locator('#locale [data-locale="en"]').click();
    await page.waitForFunction(()=>document.documentElement.lang==='en'&&
     [...document.querySelectorAll('#stagePicker .stage-rich-fields dt')]
      .some(el=>el.textContent?.trim()==='Soul slots'),null,{timeout:10000});
   }
   await setSource(3);
   for(const n of [0,1,2])assert.ok(await picker.locator('[data-socket-capacity="'+n+'"]').isDisabled());
   assert.equal(await picker.locator('[data-socket-capacity="3"]').getAttribute('aria-pressed'),'true');
   await tab('souls').click();
   await picker.locator('[data-socket-index="2"]').click();
   // In owner mode, a pointer click on an editable Soul caption is
   // intentionally delayed 500ms to distinguish double-click editing.
   // Assert the committed draft, not Playwright's click return time.
   // The EN pass already has a Soul at index 2 from RU. Pick a DIFFERENT
   // source row and await its actual state change; a non-null assertion alone
   // could incorrectly succeed before the delayed owner pointer click.
   const previousThird=(await readDraft()).souls?.[5]?.[2]?.id??null;
   const choice=picker.locator('.stage-rich-result').nth(locale==='en'?1:0);
   const countBefore=writes.length;
   const caption=choice.locator('.stage-soul-result-caption');
   await caption.dblclick();
   const draft=caption.locator('[data-owner-inline-draft]');
   await draft.waitFor({state:'visible',timeout:5000});
   await draft.press('Escape');
   await choice.press('F2');
   await draft.waitFor({state:'visible',timeout:5000});
   await draft.fill('Cancel this edit');await draft.press('Escape');
   assert.equal(writes.length,countBefore,'Cancelled edits do not send a catalog request');
   assert.equal((await readDraft()).souls?.[5]?.[2]?.id??null,previousThird);
   const name=locale==='en'?'QA leg Soul':'Проверка души поножей';
   const field=locale==='en'?'nameEn':'name';
   const key='wikiedit.'+(await caption.getAttribute('data-owner-record')).replace(':','.');
   await choice.press('F2');
   await draft.fill(name);await draft.press('Enter');
   await caption.filter({hasText:name}).waitFor({state:'visible',timeout:12000});
   await draft.waitFor({state:'detached',timeout:5000});
   assert.equal(JSON.parse(values[key])[field],name);
   assert.equal(writes.length,countBefore+1,'One intentional edit, one owner write');
   assert.equal((await readDraft()).souls?.[5]?.[2]?.id??null,previousThird);
   await caption.click();
   await choice.and(picker.locator('[aria-pressed="true"]')).waitFor({state:'visible',timeout:8000});
   await page.waitForFunction(previous=>{
    const current=JSON.parse(localStorage.getItem('ps-build-studio.v1'))
     ?.souls?.[5]?.[2]?.id;
    return current!=null&&(previous==null||current!==previous);
   },previousThird,{timeout:8000});
   const full=await readDraft();
   assert.ok(full.souls?.[5]?.[2]?.id!=null,'Actual third Soul is saved');
   await backToDetails();
   await setSource(low);
   const before=await readDraft();
   assert.deepEqual(before.souls,full.souls,'Catalog capacity change must not erase overflow');
   assert.deepEqual(before.refinements,full.refinements);
   assert.deepEqual(before.gems,full.gems);
   // The editable owner tab caption has the same 500ms pointer gesture
   // guard as Soul rows. Wait for the REAL available socket, not click return.
   await tab('souls').click();
   await picker.locator('[data-socket-index="'+(low-1)+'"]')
    .waitFor({state:'visible',timeout:8000});
   assert.equal(await picker.locator('[data-socket-index]').count(),low);
   assert.equal(await picker.locator('[data-socket-index="'+(low-1)+'"]').getAttribute('aria-pressed'),'true',
    locale+': shrink must select an available socket without clicking it');
   // Native keyboard Enter has detail=0, so it must activate immediately,
   // without the owner caption's pointer double-click delay.
   await picker.locator('.stage-rich-result').first().focus();
   await page.keyboard.press('Enter');
   assert.equal(await picker.locator('.stage-rich-result').first().getAttribute('aria-pressed'),'true');
   await page.waitForFunction(index=>Boolean(JSON.parse(localStorage.getItem(
    'ps-build-studio.v1'))?.souls?.[5]?.[index]?.id),low-1,{timeout:5000});
   const after=await readDraft();
   assert.ok(after.souls?.[5]?.[low-1]?.id!=null,'Click writes to the selected available socket');
   assert.deepEqual(after.souls[5][2],full.souls[5][2],'Inactive third Soul remains saved');
   assert.equal(after.socketCapacities['5:13041'],undefined);
   assert.deepEqual(after.refinements,full.refinements);
   assert.deepEqual(after.gems,full.gems);
  }
  assert.deepEqual(errors,[]);
  console.log('Chromium owner socket capacity: invalid inputs blocked, explicit zero CAS, per-copy 2 unchanged, RU/EN source shrink and saved overflow');
 }finally{await context.close()}
}
