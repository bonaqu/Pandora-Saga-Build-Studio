import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Browser Back must restore the last viewed article, not a reset chapter.
export async function runWikiReturn799Smoke(browser,base){
 const maps=JSON.parse(readFileSync(new URL('../data/os/maps.json',import.meta.url),'utf8'));
 const rosterSize=new Set(maps['2001001'].mobs).size;
 const context=await browser.newContext({viewport:{width:1250,height:850}});
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/#wiki/item/50056',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const article=page.locator('#detailContent .wiki-page');
  const back=article.locator('button.wiki-return-button');
  await back.waitFor({state:'visible',timeout:30000});
  assert.match(await article.locator('h3').first().innerText(),/Ядовитое зелье/);
  const browse=page.locator('#detailContent .wiki-list');
  await browse.waitFor({state:'visible'});
  const before=await browse.evaluate(node=>{
   node.scrollTop=430;
   return node.scrollTop;
  });
  assert.ok(before>50,'List must be long enough to test scroll restoration');
  await back.click();
  await page.waitForFunction(()=>!location.hash);
  assert.equal(await page.locator('#detailContent .wiki-page .wiki-return-button').count(),0,
   'Chapter list is shown after Back in a direct-linked article');
  await page.goBack();
  await page.waitForFunction(()=>location.hash==='#wiki/item/50056');
  await back.waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(expected=>{
   const node=document.querySelector('#detailContent .wiki-list');
   return !!node&&Math.abs(node.scrollTop-expected)<=3;
  },before,{timeout:12000});
  assert.match(await article.locator('h3').first().innerText(),/Ядовитое зелье/);
  await page.goForward();
  await page.waitForFunction(()=>!location.hash);
  await page.goBack();
  await back.waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(expected=>
   Math.abs((document.querySelector('#detailContent .wiki-list')?.scrollTop||0)-expected)<=3,
   before,{timeout:12000});
  for(const viewport of [{width:1250,height:850},{width:390,height:844}]){
   await page.setViewportSize(viewport);
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#nav [data-tab="wiki"]').click();
   await page.locator('[data-wiki-chapter="npc"]').click();
   await page.locator('[data-wiki-record="53"]').click();
   await article.locator('.wiki-trade-card').first().waitFor({state:'visible',timeout:20000});
   assert.equal(await article.locator('.wiki-trade-card').count(),36);
   assert.equal(await article.locator('[data-owner-interface-key="fieldEmpty"]').count(),0,
    'Guests never see an editor placeholder for an absent NPC service');
   const query=article.locator('[data-wiki-npc-query="53"]');
   await query.fill('кольцо');
   assert.equal(await article.locator('.wiki-trade-card:not([hidden])').count(),7);
   assert.match(await article.locator('.wiki-result-counter').innerText(),/7\s+из\s+36/);
   const reward=article.locator('.wiki-trade-card:not([hidden]) .wiki-trade-output a.wiki-link')
    .filter({hasText:'Кольцо безумия'});
   await reward.scrollIntoViewIfNeeded();
   const position=await page.evaluate(()=>({inner:document.querySelector('#detailContent').scrollTop,
    article:document.querySelector('.wiki-page').scrollTop}));
   await reward.click();await page.waitForURL(/#wiki\/item\//);
   await back.click();await page.waitForURL(/#wiki\/npc\/53$/);
   await page.waitForFunction(()=>document.querySelector('[data-wiki-npc-query="53"]')?.textContent==='кольцо');
   assert.equal(await article.locator('.wiki-trade-card:not([hidden])').count(),7);
   await page.waitForFunction(saved=>Math.abs(document.querySelector('#detailContent').scrollTop-saved.inner)<=4&&
    Math.abs(document.querySelector('.wiki-page').scrollTop-saved.article)<=4,position);
   await reward.click();await page.waitForURL(/#wiki\/item\//);
   await article.locator('.wiki-source-primary[href^="#wiki/npc/53/"]').first().click();
   await page.waitForURL(/#wiki\/npc\/53\//);
   assert.equal(await query.textContent(),'','A new link to the same NPC owns a fresh local search');
   assert.equal(await article.locator('.wiki-trade-card:not([hidden])').count(),36);
   await back.click();await page.waitForURL(/#wiki\/item\//);
   await back.click();await page.waitForURL(/#wiki\/npc\/53$/);
   await page.waitForFunction(()=>document.querySelector('[data-wiki-npc-query="53"]')?.textContent==='кольцо');
   // The History API snapshot also carries the same local query through F5.
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('[data-wiki-npc-query="53"]')?.textContent==='кольцо',
    null,{timeout:20000});
   assert.equal(await article.locator('.wiki-trade-card:not([hidden])').count(),7);
   await page.locator('[data-wiki-chapter="map"]').click();
   await page.locator('[data-wiki-record="2001001"]').click();
   const anchor=article.locator('.wiki-map-jump[data-map-section="monsters"]');
   await anchor.waitFor({state:'visible'});
   assert.equal(Number((await anchor.innerText()).match(/(\d+)\s*$/)?.[1]),rosterSize);
   assert.equal(await article.locator('.wiki-map-monsters .wiki-mob-row').count(),rosterSize);
   await anchor.click();
   const rosterQuery=article.locator('[name="monster-roster-filter"]');
   await rosterQuery.fill('койот');
   const visible=article.locator('.wiki-map-monsters .wiki-mob-row:not([hidden])');
   const count=await visible.count();assert.ok(count>0&&count<rosterSize);
   const monster=visible.locator('a.wiki-link').first();
   await monster.scrollIntoViewIfNeeded();
   const mapPosition=await page.evaluate(()=>({inner:document.querySelector('#detailContent').scrollTop,
    article:document.querySelector('.wiki-page').scrollTop}));
   await monster.click();await page.waitForURL(/#wiki\/monster\//);await back.click();
   await page.waitForURL(/#wiki\/map\/2001001$/);
   await page.waitForFunction(()=>document.querySelector('[name="monster-roster-filter"]')?.textContent==='койот');
   assert.equal(await visible.count(),count);
   await page.waitForFunction(saved=>Math.abs(document.querySelector('#detailContent').scrollTop-saved.inner)<=4&&
    Math.abs(document.querySelector('.wiki-page').scrollTop-saved.article)<=4,mapPosition);
   await page.locator('[data-wiki-chapter="map"]').click();
   await page.locator('[data-wiki-record="astir-kingdom"]').click();
   assert.equal(await article.locator('.wiki-map-jumps').count(),0,
    'A short town card does not get empty navigation sections');
  }
  // The committed snapshot has no recipe with four ingredients. Exercise
  // the supported long-recipe shape in this isolated HTTP fixture only.
  const trades=JSON.parse(readFileSync(new URL('../data/os/trades.json',import.meta.url),'utf8'));
  const longRecipe=trades.trades.find(row=>row.id===107);
  longRecipe.mats=[...longRecipe.mats,{i:50001,n:2},{i:50002,n:3},{i:50003,n:4}];
  await context.route('**/data/os/trades.json*',route=>route.fulfill({
   status:200,contentType:'application/json',body:JSON.stringify(trades)}));
  await page.goto(base+'/#wiki/npc/53',{waitUntil:'domcontentloaded'});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const longTrade=article.locator('.wiki-trade-card[data-trade-id="107"]');
  const materials=longTrade.locator('.wiki-trade-material-details');
  await materials.waitFor({state:'visible',timeout:20000});
  assert.equal(await materials.getAttribute('open'),null);
  assert.equal(await longTrade.locator('.wiki-recipe-mats > .wiki-owner-mat:visible').count(),2);
  await article.locator('[data-wiki-npc-query="53"]').fill('кольцо');
  assert.equal(await article.locator('.wiki-trade-card:not([hidden])').count(),7);
  await materials.locator('summary').click();
  assert.equal(await materials.evaluate(node=>node.open),true);
  await materials.locator('a.wiki-link').first().click();
  await page.waitForURL(/#wiki\/item\//);await back.click();
  await page.waitForURL(/#wiki\/npc\/53$/);
  await page.waitForFunction(()=>document.querySelector(
   '.wiki-trade-card[data-trade-id="107"] .wiki-trade-material-details')?.open===true);
  assert.equal(await article.locator('[data-wiki-npc-query="53"]').textContent(),'кольцо');
  assert.equal(await materials.locator('.wiki-owner-mat:visible').count(),2,
   'A return restores the expanded remaining materials without duplicating them');
  assert.deepEqual(errors,[]);
  console.log('Chromium wiki Back 799: article/list scroll survives Back/Forward');
 }finally{await context.close()}
}
