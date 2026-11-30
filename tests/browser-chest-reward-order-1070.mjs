import assert from 'node:assert/strict';
export async function runChestRewardOrder1070Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:860}});
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
  route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const open=async id=>{
  if(await page.locator('#dockClose').isVisible())
   await page.locator('#dockClose').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="chest"]').click();
  await page.locator('[data-wiki-record="'+id+'"]').click();
  await page.locator('.wiki-chest-board').waitFor({state:'visible',timeout:30000});
 };
 const sort=()=>page.locator('.wiki-chest-sort-select');
 const cards=()=>page.locator('.wiki-chest-options .wiki-chest-reward');
 const ordered=()=>cards().evaluateAll(nodes=>nodes.map(node=>({
  chance:Number(node.dataset.rewardChance),
  position:node.dataset.sourcePosition,
  item:node.dataset.rewardItem,
  hidden:node.hidden
 })));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await open(51036);
  assert.equal(await sort().count(),1);
  assert.equal(await sort().inputValue(),'chance-desc');
  assert.equal(await cards().count(),140);
  let rows=await ordered();
  assert.ok(rows.every((x,i)=>i===0||rows[i-1].chance>=x.chance));
  const baseline=new Set(rows.map(x=>x.position));
  await sort().selectOption('chance-asc');
  rows=await ordered();
  assert.equal(rows[0].chance,0.02);
  assert.ok(rows.every((x,i)=>i===0||rows[i-1].chance<=x.chance));
  assert.deepEqual(new Set(rows.map(x=>x.position)),baseline);
  await page.locator('.wiki-chest-reward-search').fill('21001');
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward:not([hidden])').count(),3);
  const optionText=async threshold=>page.locator(
   '.wiki-chest-chance-select option[value="'+threshold+'"]').textContent();
  assert.match(await optionText('0.1'),/ · 3$/);
  assert.match(await optionText('0.5'),/ · 0$/);
  assert.equal(await page.locator('.wiki-chest-variant-soul').count(),0);
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward[data-reward-item="21001"]:visible').count(),1);
  await page.locator('.wiki-chest-chance-select').selectOption('max:0.5');
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward:not([hidden])').count(),3);
  assert.match(await optionText('0.1'),/ · 3$/);
  assert.match(await optionText('0.5'),/ · 0$/);
  assert.equal(await sort().inputValue(),'chance-asc');
  await page.locator('.wiki-chest-filter-reset').click();
  assert.equal(await cards().count(),140);
  assert.match(await optionText('0.5'),/ · 49$/);
  assert.equal(await sort().inputValue(),'chance-asc','Filter reset must preserve ordering');
  await sort().selectOption('source');
  rows=await ordered();
  assert.deepEqual(rows.map(x=>x.position),rows.map((_,i)=>'1:'+i));
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="en"]').click();
  await open(51036);
  assert.equal(await sort().inputValue(),'source');
  assert.match(await sort().getAttribute('aria-label'),/Reward order/);
  await sort().selectOption('chance-asc');
  rows=await ordered();
  assert.ok(rows.every((x,i)=>i===0||rows[i-1].chance<=x.chance));
  await page.locator('.wiki-chest-reward-search').fill('21001');
  assert.match(await optionText('0.5'),/ · 0$/);
  await page.locator('.wiki-chest-filter-reset').click();
  assert.match(await optionText('0.5'),/ · 49$/);
  await page.setViewportSize({width:390,height:844});
  const overflow=await page.evaluate(()=>
   Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-
    document.documentElement.clientWidth);
  assert.ok(overflow<=15,'Mobile reward sort overflow '+overflow);
  await page.setViewportSize({width:1366,height:860});
  await open(51020);
  assert.equal(await sort().count(),0,'Level box has no sorting controls');
  await open(80106);
  assert.equal(await sort().count(),0,'Short box has no sorting controls');
  assert.deepEqual(errors,[]);
  console.log('Chromium chest sorting: both odds, source positions, reset, RU/EN and mobile');
 }finally{await context.close()}
}
