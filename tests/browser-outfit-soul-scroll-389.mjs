import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const items=JSON.parse(readFileSync(new URL('../data/os/items.json',import.meta.url),'utf8'));
const dress=items['12616'];
const weapon=Object.values(items).find(item=>item?.slot==='weapon'&&
 Number(item.soulslot)>=2&&Number(item.soulslot)<=3&&
 Number(item.level||1)<=55&&item.isCostumeOverlay!==true);
assert.ok(dress?.slot==='body'&&weapon,'Local OS equipment test fixtures are missing');

async function contextFor(browser,base,equipment){
 const context=await browser.newContext({viewport:{width:1365,height:900}});
 await context.addInitScript(equipment=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:3,gender:0,job:21,level:55,equipment
  }));
 },equipment);
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
  route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#catalogStatus')?.textContent?.includes('предметов')&&
  document.querySelector('.equipment-slot[data-slot-index="5"]'),null,{timeout:25000});
 await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
 return {page,context,errors};
}
const scrollState=page=>page.locator('#stagePicker').evaluate(root=>({
 body:root.querySelector('.stage-rich-body')?.scrollTop||0,
 list:root.querySelector('.stage-rich-list')?.scrollTop||0
}));

export async function runOutfitSoulScrollSmoke(browser,base){
 const first=await contextFor(browser,base,{3:{id:dress.id,name:dress.name}});
 try{
  const {page,errors}=first;
  const loadedStyles=await page.evaluate(()=>[...document.styleSheets]
   .map(sheet=>sheet.href?.split('?')[0].split('/').pop()).filter(Boolean));
  assert.ok(loadedStyles.includes('pandora-studio-owner-inline-ui.css'),
   'Owner pencil stylesheet must be loaded as a separate CSS resource: '+JSON.stringify(loadedStyles));
  await page.locator('[data-origin-tab="class"]').click();
  const roots=page.locator('[data-class-root]');
  assert.equal(await roots.count(),4,'All four profession directions are visible');
  const rootGeometry=await roots.evaluateAll(rows=>rows.map(row=>{
   const rect=row.getBoundingClientRect();return{top:Math.round(rect.top),
    bottom:Math.round(rect.bottom),left:Math.round(rect.left),width:Math.round(rect.width)};
  }));
  assert.equal(rootGeometry[0].top,rootGeometry[1].top,'The first two roots share a row');
  assert.equal(rootGeometry[2].top,rootGeometry[3].top,'The last two roots share a row');
  assert.equal(rootGeometry[0].width,rootGeometry[1].width);
  assert.equal(rootGeometry[2].width,rootGeometry[3].width);
  assert.ok(rootGeometry[2].top>=rootGeometry[0].bottom,
   'The two compact direction rows do not overlap');
  assert.equal(await page.locator('[data-class-preview]').count(),7,
   'The selected direction shows the complete source branch');
  const armor=page.locator('.equipment-slot[data-slot-index="3"]');
  const pants=page.locator('.equipment-slot[data-slot-index="5"]');
  assert.match(await armor.getAttribute('class'),/equipped/);
  assert.match(await pants.getAttribute('class'),/equipped/);
  assert.match(await pants.getAttribute('class'),/shared-outfit/);
  assert.match(await pants.getAttribute('aria-label'),/Занято бронёй/);
  assert.equal(await pants.locator('.stage-shared-mark').innerText(),'🔒',
   'Projected one-piece garment has an unobtrusive lock icon');
  assert.equal(await pants.isEnabled(),true,
   'The visual lock is not a disabled button; pants must remain replaceable');
  const dimmed=await pants.locator('small').first().evaluate(el=>getComputedStyle(el).filter);
  assert.match(dimmed,/brightness/,'Projected dress appearance must be visually subdued');
  assert.match(await page.locator('#catalogStatus').innerText(),
   /^В энциклопедии: \d+ навыков · \d+ предметов · \d+ душ$/);
  assert.equal(await page.locator('#iconStatus').isHidden(),true);
  assert.equal(await page.locator('header a small').first().innerText(),'CHARACTER PLANNER');
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')).equipment);
  assert.equal(before[3].id,dress.id);
  assert.equal(before[5],undefined,'one outfit is stored once, not double counted');

  // The mirrored pants projection must not repeat the +6 refinement badge.
  await armor.click();
  assert.equal(await page.locator('#stagePicker .stage-refine-fieldset legend').innerText(),
   'Заточка: +0…+10');
  assert.equal(await page.locator('#stagePicker .stage-enchant-heading').count(),0,
   'Type and Element already have their own fieldset legends');
  await page.locator('#stagePicker [data-grade="6"]').click();
  assert.equal(await armor.locator('.stage-enhance').innerText(),'+6');
  assert.equal(await pants.locator('.stage-enhance').count(),0,
   'Two-slot dress refinement may appear only on the armor rail');
  await pants.click();
  const list=page.locator('#stagePicker .stage-picker-list');
  const choices=list.locator('.stage-picker-item');
  assert.ok(await choices.count()>0,'Pants remain selectable despite the dress');
  const selected=choices.first();
  assert.match(await selected.locator('.stage-picker-item-label small').innerText(),
   /^Уровень (?:\d+|—) · Слоты: (?:\d+|—)$/,
   'Every equipment candidate exposes its exact source-backed socket capacity');
  await selected.hover();
  await page.locator('#stage-gear-tooltip').waitFor({state:'visible',timeout:5000});
  assert.ok((await page.locator('#stage-gear-tooltip').innerText()).trim().length>5,
   'actual rich item hover works inside equipment choice lists');
  const selectedId=Number(await selected.getAttribute('data-stage-choice'));
  await selected.click();
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')).equipment);
  assert.equal(after[3],undefined,'Choosing pants removes the dress from armor');
  assert.equal(Number(after[5].id),selectedId,'Chosen pants occupy the pants slot');
  assert.doesNotMatch(await pants.getAttribute('class'),/shared-outfit/);
  await page.locator('.equipment-slot[data-slot-index="0"]').click();
  const weapons=page.locator('#stagePicker .stage-picker-item');
  assert.ok(await weapons.count()>0,'Weapon picker has equipment choices');
  await weapons.first().hover();
  await page.locator('#stage-gear-tooltip').waitFor({state:'visible',timeout:5000});
  assert.deepEqual(errors,[]);
 }finally{await first.context.close()}

 const second=await contextFor(browser,base,{0:{id:weapon.id,name:weapon.name},5:{id:13041,name:items['13041'].name}});
 try{
  const {page,errors}=second;
  await page.locator('.equipment-slot[data-slot-index="0"]').click();
  const gradeButtons=page.locator('#stagePicker .stage-grade button');
  assert.equal(await gradeButtons.count(),11,'All forge levels +0…+10 must remain available');
  // Match approved concept 02 at actual site widths, including the 320px mobile layout.
  for(const viewportWidth of [1365,900,620,430,360,320]){
   await page.setViewportSize({width:viewportWidth,height:900});
   const layout=await page.locator('#stagePicker .stage-grade').evaluate(container=>{
    const bounds=container.getBoundingClientRect();
    const cells=[...container.querySelectorAll('button')].map(el=>{
     const r=el.getBoundingClientRect();
     return {top:Math.round(r.top),left:r.left,right:r.right,
      width:r.width,contentFits:el.scrollWidth<=el.clientWidth+1};
    });
    return {width:bounds.width,scroll:container.scrollWidth-container.clientWidth,
     cells,inside:cells.every(c=>c.left>=bounds.left-1&&c.right<=bounds.right+1)};
   });
   assert.equal(new Set(layout.cells.map(c=>c.top)).size,1,
    'All 11 grades must share ONE joined row at '+viewportWidth+'px: '+JSON.stringify(layout));
   assert.ok(layout.scroll<=1&&layout.inside&&layout.cells.every(c=>c.contentFits),
    'Grade +10 and all others must fully fit at '+viewportWidth+'px: '+JSON.stringify(layout));
  }
  await page.setViewportSize({width:1365,height:900});
  const types=page.locator('#stagePicker [data-enchant-key="type"]');
  assert.equal(await types.count(),2);
  const typeGeometry=await types.evaluateAll(nodes=>nodes.map(el=>{
   const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,top:r.top};
  }));
  assert.ok(typeGeometry[0].width<=118&&typeGeometry[0].width>=75&&
   Math.abs(typeGeometry[0].right-typeGeometry[1].left)<=1&&
   Math.abs(typeGeometry[0].top-typeGeometry[1].top)<=1,
   'Physical / Magical must form a small seamless two-segment switch');
  const elements=page.locator('#stagePicker [data-enchant-key="element"]');
  assert.equal(await elements.count(),7,'All seven source elements are still selectable');
  const elementGeometry=await elements.evaluateAll(nodes=>nodes.map(el=>{
   const r=el.getBoundingClientRect();
   return {top:Math.round(r.top),width:r.width,left:r.left,right:r.right};
  }));
  assert.equal(new Set(elementGeometry.map(c=>c.top)).size,2,
   'The element selector must use exactly two rows');
  assert.ok(elementGeometry.slice(0,4).every(c=>c.top===elementGeometry[0].top));
  assert.ok(elementGeometry.slice(4).every(c=>c.top===elementGeometry[4].top));
  assert.ok(elementGeometry.slice(0,6).every(c=>
   Math.abs(c.width-elementGeometry[0].width)<=1),
   'Previous concept 05: first six elements all have the same cell width');
  assert.ok(Math.abs(elementGeometry[6].width-
   (elementGeometry[0].width*2+5))<=2,
   'Rainbow must span exactly two cells, with no blank space in row two');
  for(const [element,label] of [['fire','Огонь'],['rainbow','Радуга']]){
   const control=page.locator('#stagePicker [data-enchant-value="'+element+'"]');
   assert.equal((await control.innerText()).trim(),label);
   assert.equal(await control.locator('svg[data-ui-icon="'+element+'"] path').count(),1);
  }
  await page.locator('#stagePicker [data-enchant-key="element"][data-enchant-value="ice"]').click();
  assert.equal(await page.locator('#stagePicker [data-enchant-key="element"][data-enchant-value="ice"]').getAttribute('aria-pressed'),'true',
   'Choosing a compact element remains a functional, persisted selection');
  await gradeButtons.nth(4).click();
  assert.equal(await page.locator('#stagePicker [data-grade="4"]').getAttribute('aria-pressed'),'true',
   'Condensed grade controls must still change the actual selected grade');
  const choose=page.locator('#stagePicker [data-stage-tab="choose"]');
  assert.equal(await choose.count(),1);
  await page.locator('#stagePicker [data-stage-tab="souls"]').click();
  const soulTab=page.locator('#stagePicker .stage-rich-tabs [data-stage-tab="souls"]');
  assert.equal((await soulTab.innerText()).trim(),'Управление душами');
  assert.equal(await soulTab.getAttribute('aria-pressed'),'true');
  const socketCards=page.locator('#stagePicker .stage-rich-sockets button');
  const socketMetrics=await socketCards.evaluateAll(nodes=>nodes.map(node=>{
   const rect=node.getBoundingClientRect();
   return {width:rect.width,height:rect.height,label:node.getAttribute('aria-label')};
  }));
  assert.ok(socketMetrics.length>=2&&socketMetrics.every(card=>
   card.width>=52&&card.width<=66&&card.height>=48&&card.height<=62),
   'Soul slot cards must stay compact (about 60 × 54 px): '+JSON.stringify(socketMetrics));
  assert.match(socketMetrics[0].label,/Слот души 1/);
  assert.equal(await socketCards.first().getAttribute('aria-pressed'),'true',
   'The active Soul slot remains visibly selected');
  const results=page.locator('#stagePicker .stage-rich-result');
  assert.ok(await results.count()>2,'Soul catalog is available in the first socket');
  const target=results.nth(Math.min(15,(await results.count())-1));
  await target.scrollIntoViewIfNeeded();
  await page.locator('#stagePicker .stage-rich-list').evaluate(list=>{
   list.scrollTop=Math.min(list.scrollHeight-list.clientHeight,Math.max(0,Math.floor(list.scrollHeight*.3)));
   list.dispatchEvent(new Event('scroll'));
  });
  // A real click naturally scrolls its own target into view. Align it BEFORE
  // taking the baseline; otherwise the test confuses browser auto-scroll with
  // a picker rerender jumping to the top.
  await target.scrollIntoViewIfNeeded();
  const initial=await scrollState(page);
  assert.ok(initial.list>0,'Soul scroll retention must be exercised away from the top');
  await target.click();
  await page.locator('#stagePicker [data-apply-soul]').click();
  const afterSoul=await scrollState(page);
  assert.ok(Math.abs(afterSoul.list-initial.list)<=10,
   'Inserting a soul must not jump the soul list back to the beginning: '+
   JSON.stringify({initial,afterSoul}));
  await page.locator('#stagePicker [data-socket-index="1"]').click();
  const afterSwitch=await scrollState(page);
  assert.ok(Math.abs(afterSwitch.list-initial.list)<=10,
   'Changing from first to second socket retains the soul-list position: '+
   JSON.stringify({initial,afterSwitch}));
  assert.ok(Math.abs(afterSwitch.body-afterSoul.body)<=10,
   'Soul picker main body must also retain scroll state');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.ok(saved.souls?.[0]?.[0]?.id!=null,'The chosen soul must actually be saved');
  // Owner requirement 07.12: a second socket can be filled from the same
  // browsing position. Removing it must retain the list and the first Soul.
  await target.scrollIntoViewIfNeeded();
  const beforeSecond=await scrollState(page);
  assert.ok(beforeSecond.list>0,'Second socket starts with a nonzero browsing position');
  await target.click();
  await page.locator('#stagePicker [data-apply-soul]').click();
  const afterSecond=await scrollState(page);
  assert.ok(Math.abs(afterSecond.list-beforeSecond.list)<=10,'Inserting into socket 2 retains scroll');
  const filled=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.ok(filled.souls?.[0]?.[1]?.id!=null,'Second Soul is actually inserted');
  await page.locator('#stagePicker .stage-enchant-reset').click();
  const afterRemove=await scrollState(page);
  assert.ok(Math.abs(afterRemove.list-afterSecond.list)<=10,'Removing from socket 2 retains scroll');
  const removed=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(removed.souls?.[0]?.[1]??null,null,'Only the second Soul was removed');
  assert.deepEqual(removed.souls?.[0]?.[0],saved.souls?.[0]?.[0]);
  // The accepted 0.1118 also carries the still-open list position between
  // equipment slots (limited only by the next list's actual scroll range).
  const sourceList=page.locator('#stagePicker .stage-rich-list');
  const sourceTop=await sourceList.evaluate(list=>{
   list.scrollTop=Math.min(120,list.scrollHeight-list.clientHeight);
   list.dispatchEvent(new Event('scroll'));
   return list.scrollTop;
  });
  assert.ok(sourceTop>0,'Fixture must have real scrollable Soul results');
  await page.locator('.equipment-slot[data-slot-index="5"]').click();
  await page.locator('#stagePicker [data-stage-tab="souls"]').click();
  assert.ok(await page.locator('#stagePicker .stage-rich-result').count()>0,'Second equipment slot has Soul results');
  const pantsScroll=await sourceList.evaluate(list=>({top:list.scrollTop,max:list.scrollHeight-list.clientHeight}));
  assert.ok(pantsScroll.max>0,'Second equipment slot has a scrollable list');
  assert.ok(Math.abs(pantsScroll.top-Math.min(sourceTop,pantsScroll.max))<=2,'A still-open Soul flow retains position across equipment slots');
  await page.locator('.equipment-slot[data-slot-index="0"]').click();
  await page.locator('#stagePicker [data-stage-tab="souls"]').click();
  const weaponScroll=await sourceList.evaluate(list=>({top:list.scrollTop,max:list.scrollHeight-list.clientHeight}));
  assert.ok(Math.abs(weaponScroll.top-Math.min(pantsScroll.top,weaponScroll.max))<=2,'Returning to weapon retains the browsing position');
  const retained=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.deepEqual(retained.souls,removed.souls,'Slot navigation never mutates the selected Souls');
  // The separate inventory picker replaces the rich properties tabs.
  // Visit it AFTER the Soul workflow, as a real player would.
  await page.locator('#stagePicker [data-stage-tab="choose"]').click();
  const selectedEquipment=page.locator('#stagePicker .stage-picker-item').first();
  assert.match(await selectedEquipment.locator('.stage-picker-item-label small').innerText(),
   /^Уровень (?:\d+|—) · Слоты: (?:\d+|—)$/);
  const differentWeapon=page.locator('#stagePicker .stage-picker-item:not([data-stage-choice="'+weapon.id+'"])').first();
  assert.ok(await differentWeapon.count()>0,'The inventory must offer a different weapon');
  const replacingId=Number(await differentWeapon.getAttribute('data-stage-choice'));
  await differentWeapon.click();
  const afterSwap=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(Number(afterSwap.equipment[0].id),replacingId);
  assert.equal(afterSwap.souls?.[0],undefined,
   'Soul sockets from the previous weapon must be cleared on item replacement');
  assert.deepEqual(errors,[]);
 }finally{await second.context.close()}

 const underlevelWeapon=Object.values(items).find(item=>item?.slot==='weapon'&&
  Number(item.level)>10&&Number(item.level)<=55&&!item.isCostumeOverlay);
 assert.ok(underlevelWeapon,'Missing under-level weapon fixture');
 const third=await contextFor(browser,base,{0:{id:underlevelWeapon.id,name:underlevelWeapon.name}});
 try{
  const {page,errors}=third;
  await page.evaluate(()=>{
   const saved=JSON.parse(localStorage.getItem('ps-build-studio.v1'));
   saved.level=1;localStorage.setItem('ps-build-studio.v1',JSON.stringify(saved));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('.equipment-slot[data-slot-index="0"] .stage-conflict').waitFor({state:'visible'});
  const issue=page.locator('.equipment-slot[data-slot-index="0"] .stage-conflict');
  assert.match(await issue.getAttribute('aria-label'),/Предмет не действует:/);
  await issue.hover();
  const popup=page.locator('.stage-rail-warning-popover');
  await popup.waitFor({state:'visible'});
  assert.match(await popup.innerText(),/Предмет не действует:/);
  // Measure the popover while it is visible; a later pointer/layout move may
  // legitimately dismiss it before the unrelated delayed-tooltip assertion.
  const bounds=await popup.boundingBox();
  await page.waitForTimeout(850);
  assert.equal(await page.locator('#stage-gear-tooltip').count(),0,
   'Hovering the warning badge must NEVER open the full item description tooltip');
  assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=1365,
   'Reason tooltip must not be clipped by the equipment icon or viewport');
  await page.locator('.equipment-slot[data-slot-index="0"] .equipped-icon').hover();
  await page.locator('#stage-gear-tooltip').waitFor({state:'visible',timeout:3000});
  assert.equal(await page.locator('.stage-rail-warning-popover').count(),0,
   'Hovering the item icon should show only the rich item description');
  await page.mouse.move(2,2);
  await popup.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
 }finally{await third.context.close()}

 console.log('Chromium 0.389 accepted: shared armor+pants, choice hover, pants replacement, soul list scroll');
}
