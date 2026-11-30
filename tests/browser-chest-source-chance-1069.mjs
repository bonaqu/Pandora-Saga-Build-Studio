import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=JSON.parse(readFileSync(new URL('../data/os/chests.json',import.meta.url),'utf8'));
const all=[...source.boxes,...source.npc];
const rows=id=>all.find(box=>box.i===id).rolls.flat();
const matched=(id,min)=>rows(id).filter(row=>
 typeof row.p==='number'&&Number.isFinite(row.p)&&row.p>=min).length;
export async function runChestChance1069Smoke(browser,base){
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
 const chances=()=>page.locator('.wiki-chest-chance-filter select');
 const select=async choice=>{await chances().selectOption(choice);return visible().count()};
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await open(51036);
  assert.equal(await visible().count(),140);
  assert.equal(await chances().count(),1);
  assert.match(await chances().getAttribute('aria-label'),/Шанс в строке/);
  assert.equal(await select('0.1'),113);
  assert.equal(await select('0.5'),49);
  assert.equal(await select('1'),18);
  assert.equal(await select('5'),2);
  assert.ok((await visible().evaluateAll(nodes=>nodes.map(x=>Number(x.dataset.rewardChance))))
   .every(x=>Number.isFinite(x)&&x>=5),
   'Minimum chance threshold retains only source values of 5% or higher');
  assert.equal(await select('max:0.5'),
   rows(51036).filter(row=>typeof row.p==='number'&&row.p<=0.5).length);
  assert.ok((await visible().evaluateAll(nodes=>nodes.map(x=>Number(x.dataset.rewardChance))))
   .every(x=>Number.isFinite(x)&&x<=0.5),
   'Maximum chance threshold retains only source values of 0.5% or lower');
  assert.equal(await page.locator('.wiki-chest-board').getAttribute('data-filtered'),'true');
  await page.locator('.wiki-chest-filter-reset').click();
  assert.equal(await chances().inputValue(),'all');
  assert.equal(await visible().count(),140);
  // A chance threshold is an AND facet with source equipment identity.
  await chances().selectOption('0.1');
  await page.locator('.wiki-chest-reward-search').fill('21001');
  assert.equal(await visible().count(),3);
  assert.equal(await select('0.5'),0);
  assert.equal(await page.locator('.wiki-chest-filter-empty').isVisible(),true);
  await page.locator('.wiki-chest-filter-reset').click();
  assert.equal(await visible().count(),140);
  await chances().selectOption('1');
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="en"]').click();
  await open(51036);
  assert.equal(await chances().inputValue(),'1');
  assert.equal(await visible().count(),18);
  assert.match(await chances().getAttribute('aria-label'),/Listed reward chance/);
  await page.setViewportSize({width:390,height:844});
  const overflow=await page.evaluate(()=>
   Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-
    document.documentElement.clientWidth);
  assert.ok(overflow<=15,'Mobile chance dropdown overflow '+overflow);
  await page.setViewportSize({width:1366,height:860});
  await open(52011);
  assert.equal(await chances().count(),1);
  assert.equal(await select('10'),matched(52011,10));
  await open(51020);
  assert.equal(await chances().count(),0,'Multi-roll level chests must not show this facet');
  await open(80106);
  assert.equal(await chances().count(),0,'Compact chests must not show this facet');
  assert.deepEqual(errors,[]);
  console.log('Chromium chance thresholds: source p, combined facets, RU/EN, mobile and exemptions');
 }finally{await context.close()}
}
