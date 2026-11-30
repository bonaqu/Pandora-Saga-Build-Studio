import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=JSON.parse(readFileSync(new URL('../data/os/chests.json',import.meta.url),'utf8'));
const items=JSON.parse(readFileSync(new URL('../data/os/items.json',import.meta.url),'utf8'));
const english=JSON.parse(readFileSync(new URL('../data/os/strings.en.json',import.meta.url),'utf8')).items;
const chests=[...source.boxes,...source.npc];
const rows=id=>chests.find(x=>x.i===id).rolls.flat();
export async function runChestRewardSearch1068Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:860}});
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
  route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const open=async id=>{
  if(await page.locator('#dockClose').isVisible())
   await page.locator('#dockClose').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="chest"]').click();
  await page.locator('[data-wiki-record="'+id+'"]').click();
  await page.locator('.wiki-chest-board').waitFor({state:'visible',timeout:30000});
 };
 const visible=()=>page.locator('.wiki-chest-board .wiki-chest-reward:not([hidden])');
 const search=()=>page.locator('.wiki-chest-reward-filters .wiki-chest-reward-search');
 const filter=async value=>{await search().fill(value);return visible().count()};
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await open(51036);
  assert.equal(await visible().count(),140);
  assert.equal(await search().count(),1);
  assert.equal(await search().getAttribute('type'),'search');
  assert.equal(await search().getAttribute('data-ps-noncredential-search'),'true');
  assert.equal(await filter('21001'),3);
  assert.equal(await visible().filter({has:page.locator('[data-reward-item="21001"]')}).count(),0);
  assert.deepEqual((await visible().evaluateAll(nodes=>nodes.map(x=>x.dataset.rewardItem))),
   ['21001','21001','21001']);
  assert.ok((await search().inputValue()).includes('21001'));
  assert.ok(rows(51036).some(row=>row.i===2221));
  assert.equal(await filter('221'),rows(51036).filter(row=>row.i===221).length);
  assert.ok((await visible().evaluateAll(nodes=>nodes.map(x=>x.dataset.rewardItem)))
   .every(id=>id==='221'));
  assert.equal(await filter('2221'),rows(51036).filter(row=>row.i===2221).length);
  assert.equal(await filter('Пояс')>=3,true);
  await filter('BELT');
  await page.waitForFunction(()=>
   [...document.querySelectorAll('.wiki-chest-board .wiki-chest-reward')]
    .filter(card=>!card.hidden).length>=3,null,{timeout:30000});
  assert.equal(await visible().count()>=3,true);
  assert.equal(await filter('несуществующий-предмет'),0);
  assert.equal(await page.locator('.wiki-chest-filter-empty').isVisible(),true);
  assert.equal(await page.locator('.wiki-chest-filter-reset').isVisible(),true);
  await page.locator('.wiki-chest-filter-reset').click();
  assert.equal(await search().inputValue(),'');
  assert.equal(await visible().count(),140);
  // Search must intersect, not replace, other user-selected facets.
  await page.locator('.wiki-chest-filter-type').selectOption('equipment');
  assert.equal(await filter('21001'),3);
  assert.equal(await page.locator('.wiki-chest-filter-type').inputValue(),'equipment');
  await page.locator('.wiki-chest-filter-reset').click();
  assert.equal(await visible().count(),140);
  // When entering a chest via a particular item, user input must release
  // both the source-row restriction and the visually selected gear slot.
  await page.goto(base+'/#wiki/item/21001',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const sourceLink=page.locator('.wiki-source-token a[href^="#wiki/chest/51036/"]').first();
  await sourceLink.waitFor({state:'visible',timeout:30000});
  await sourceLink.click();
  const slotPicker=page.locator('.wiki-chest-slot-select');
  await slotPicker.waitFor({state:'visible',timeout:30000});
  assert.equal(await page.locator('.wiki-chest-source-focus').isVisible(),true);
  await slotPicker.selectOption('weapon');
  assert.equal(await page.locator('.wiki-chest-filter-type').inputValue(),'equipment');
  assert.equal(await slotPicker.inputValue(),'weapon');
  // At 820px the fully engaged toolbar must not spread to a third row.
  await page.setViewportSize({width:820,height:860});
  const layout=await page.locator('.wiki-chest-reward-filters').evaluate(el=>{
   const visible=[...el.children].filter(node=>{
    const rect=node.getBoundingClientRect();
    return !node.hidden&&rect.width>0&&rect.height>0&&
     getComputedStyle(node).display!=='none';
   });
   // Grid children align at the bottom: captions and shorter inputs have
   // different TOP coordinates even when they occupy the same CSS row.
   // The computed grid tracks reveal the true layout, not fake row counts.
   const style=getComputedStyle(el);
   const tracks=value=>value.trim().split(/\\s+/).filter(Boolean).length;
   const pageOverflow=Math.max(document.body.scrollWidth,
    document.documentElement.scrollWidth)-document.documentElement.clientWidth;
   return {rows:tracks(style.gridTemplateRows),
    columns:tracks(style.gridTemplateColumns),pageOverflow,
    controls:visible.length};
  });
  assert.ok(layout.columns>=4,'820px chest controls lost compact columns: '+JSON.stringify(layout));
  assert.ok(layout.rows<=2,'Active 820px chest filters exceed two grid rows: '+JSON.stringify(layout));
  assert.ok(layout.pageOverflow<=15,'820px chest filters overflow: '+JSON.stringify(layout));
  await page.setViewportSize({width:1366,height:860});
  await filter('21001');
  assert.equal(await page.locator('.wiki-chest-source-focus').isVisible(),false);
  assert.equal(await page.locator('.wiki-chest-filter-type').inputValue(),'all');
  assert.equal(await slotPicker.inputValue(),'all');
  assert.equal(await visible().count(),3);
  assert.deepEqual((await visible().evaluateAll(nodes=>nodes.map(node=>node.dataset.rewardSoul)))
   .sort(),['1','2','3']);
  await filter('нет-такой-награды');
  await page.locator('.wiki-chest-filter-reset').click();
  assert.equal(await search().inputValue(),'');
  assert.equal(await slotPicker.inputValue(),'all');
  assert.equal(await search().evaluate(el=>el===document.activeElement),true,
   'After reset the now-hidden Reset button must yield focus to chest search');
  assert.equal(await visible().count(),140);

  // The same search remains selected after a locale switch and Wiki redraw.
  await filter('21001');
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="en"]').click();
  await open(51036);
  assert.equal(await search().inputValue(),'21001');
  assert.equal(await visible().count(),3);
  assert.equal(await filter('Belt')>=3,true);
  assert.equal(await filter('Пояс')>=3,true);
  await page.setViewportSize({width:390,height:844});
  const overflow=await page.evaluate(()=>
   Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-
    document.documentElement.clientWidth);
  assert.ok(overflow<=15,'Mobile search input overflow: '+overflow);
  await page.setViewportSize({width:1366,height:860});
  await open(51060);
  assert.equal(await visible().count(),15);
  assert.equal(await search().count(),1);
  const sameId=String(rows(51060)[0].i);
  assert.equal(await filter(sameId),15);
  await open(80106);
  assert.equal(await visible().count(),4);
  assert.equal(await search().count(),0,
   'Small chests do not need an intrusive search input');
  assert.deepEqual(errors,[]);
  console.log('Chromium reward search: 140-row chest, RU/EN identity, filters, reset, mobile and small chests');
 }finally{await context.close()}
}
