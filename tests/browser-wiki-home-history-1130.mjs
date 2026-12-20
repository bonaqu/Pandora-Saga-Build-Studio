import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const navigationKey='ps-studio-navigation.v2';
async function openHome(page,base){
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
 await page.locator('#nav [data-tab="wiki"]').click();
 await page.locator('.wiki-home').waitFor({state:'visible'});
}
async function openChapter(page,chapter){
 await page.locator('.wiki-categories [data-wiki-chapter="'+chapter+'"]').click();
 await page.locator(chapter==='honor'?'.wiki-honor-title':'.wiki-list [data-wiki-record]')
  .first().waitFor({state:'visible',timeout:30000});
}
async function recordIds(page){
 return page.locator('.wiki-list [data-wiki-record]').evaluateAll(nodes=>
  nodes.map(node=>node.dataset.wikiRecord));
}
async function settleHonorAssets(page){
 await page.evaluate(async()=>{
  await document.fonts.ready;
  await Promise.all([...document.querySelectorAll('#detailContent img')].map(img=>
   img.complete?null:new Promise(resolve=>{
    img.addEventListener('load',resolve,{once:true});
    img.addEventListener('error',resolve,{once:true});
    // F5 can restore past an illustration before its first intersection.
    // Finish loading all offscreen art before checking the final offset.
    if(img.loading==='lazy')img.loading='eager';
   })));
 });
}
async function viewState(page){
 return page.evaluate(()=>{
  const root=document.querySelector('#detailContent'),layout=root?.querySelector('.wiki-layout');
  const input=field=>root?.querySelector('[data-catalog-filter="'+field+'"]')?.value;
  return {hash:location.hash,open:document.querySelector('#detailPanel')?.classList.contains('is-open'),
   home:!!root?.querySelector('.wiki-home'),view:layout?.dataset.wikiView,
   width:layout?.dataset.wikiWidth,grid:root?.querySelector('.wiki-list')?.classList.contains('wiki-gear-grid'),
   query:root?.querySelector('.wiki-search-row input')?.value,
   minLevel:input('minLevel'),maxLevel:input('maxLevel'),
   loot:root?.querySelector('[data-catalog-filter="loot"]')?.getAttribute('aria-pressed'),
   inner:root?.scrollTop,browse:root?.querySelector('.wiki-list')?.scrollTop,
   article:root?.querySelector('.wiki-page h3')?.textContent};
 });
}

// Reproduce real UI origins and native navigation in isolated local fixtures.
// Every case has its own browser history and session/local storage. The only
// artificial timing is the Honor module's deliberately delayed network load.
export async function runWikiHomeHistory1130Smoke(browser,base){
 const artifacts=process.env.PS_WIKI_HISTORY_CAPTURE_DIR,evidence=[],failures=[];
 if(artifacts)mkdirSync(artifacts,{recursive:true});
 const run=async(name,scenario,{hero=false,delayHonor=null}={})=>{
  const context=await browser.newContext({viewport:{width:1366,height:850}});
  const errors=[],writes=[];
  if(hero)await context.addInitScript(()=>localStorage.setItem('ps-build-studio.v1',
   JSON.stringify({race:1,gender:0,job:2,level:45,points:{slash:73},masteryAuto:true})));
  await context.route('**/*',async route=>{
   const request=route.request(),url=request.url();
   if(!['GET','HEAD','OPTIONS'].includes(request.method()))writes.push({url,method:request.method()});
   if(!url.startsWith(base+'/'))return route.abort();
   if(delayHonor?.enabled&&new URL(url).pathname.endsWith('/pandora-studio-honor-view.js')){
    delayHonor.requests++;
    await new Promise(resolve=>setTimeout(resolve,900));
   }
   return route.continue();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  try{
   await scenario(page);
   assert.deepEqual(errors,[],name+' must not emit browser errors');
   assert.deepEqual(writes,[],name+' is a read-only guest flow');
   evidence.push({name,...await viewState(page)});
   if(artifacts)await page.screenshot({path:join(artifacts,name+'.png')});
  }catch(error){
   if(artifacts){
    await page.screenshot({path:join(artifacts,name+'-failed.png')}).catch(()=>{});
    writeFileSync(join(artifacts,name+'-failed.json'),JSON.stringify({name,
     message:error.message,errors,writes,state:await viewState(page).catch(()=>null)},null,2));
   }
   error.message=name+': '+error.message;failures.push(error);
  }finally{await context.close()}
 };

 await run('home-bilingual-search',async page=>{
  await openHome(page,base);
  const input=page.locator('.wiki-home-finder input');
  await input.click();await input.fill("Marksman's Soul");
  const result=page.locator('[data-home-result="soul:101000"]');
  await result.waitFor({state:'visible',timeout:6000});
  assert.match(await result.innerText(),/Душа стрелка/);
  await input.press('Enter');
  await page.waitForURL('**/#wiki/soul/101000');
  await page.locator('.wiki-page h3').first().waitFor({state:'visible'});
  assert.equal(await page.locator('.wiki-catalog-return').count(),0);
  const bookmark=page.locator('.folio-bookmark');
  await bookmark.click();
  assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
  await page.goBack();await result.waitFor({state:'visible',timeout:6000});
  assert.equal(await input.inputValue(),"Marksman's Soul");
  await input.click();await input.press('Escape');
  assert.equal(await input.inputValue(),'');
  assert.equal(await page.locator('.wiki-home-chapters:visible [data-wiki-chapter]').count(),10);
  await input.fill('zzz_no_match_1141');
  assert.equal(await page.locator('.wiki-home-results [role="status"]').count(),1);
  await page.locator('.wiki-home-finder .wiki-search-row button').click();
  await input.fill('меч');
  assert.ok(await page.locator('[data-home-result^="item:"]').count()>0);
  const recent=page.locator('.folio-tools>button').first();
  const marks=page.locator('.folio-tools>button').last();
  const entry=page.locator('.folio-popover button').first();
  await recent.click();assert.match(await entry.innerText(),/Душа стрелка/);
  await entry.press('Escape');
  assert.equal(await recent.getAttribute('aria-expanded'),'false');
  await marks.click();await entry.click();
  await page.waitForURL('**/#wiki/soul/101000');
  assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
  await bookmark.click();
  assert.equal(await bookmark.getAttribute('aria-pressed'),'false');
  await page.goBack();await result.waitFor({state:'hidden'});
  await input.waitFor({state:'visible'});
  assert.equal(await input.inputValue(),'меч');
  await marks.click();assert.equal(await page.locator('.folio-popover p:visible').count(),1);
 });

 await run('closed-home-hero-origin',async page=>{
  await openHome(page,base);
  await page.locator('#dockClose').click();
  assert.equal((await viewState(page)).open,false);
  assert.equal(await page.locator('#dockClose').isVisible(),false,
   'The inert exit animation must not expose a second close action');
  await page.locator('#pathSkillsTab').click();
  await page.locator('#pathSkillSearch').fill('Двойной удар');
  await page.locator('#pathSkillGallery [data-skill-id="110101001"]').click();
  const source=page.locator('#pathSkillDetails'),sourceText=await source.innerText();
  assert.match(sourceText,/Двойной удар/);
  await source.locator('.wiki-link').click();
  await page.locator('.wiki-page .wiki-return-button').waitFor({state:'visible'});
  assert.equal(new URL(page.url()).hash,'#wiki/skill/110101001');
  await page.locator('.wiki-page .wiki-return-button').click();
  await page.waitForFunction(()=>!document.querySelector('#detailPanel')?.classList.contains('is-open'));
  assert.equal(new URL(page.url()).hash,'','Back restores the hero source without a Wiki deep link');
  assert.equal(await source.isVisible(),true,'Back returns to the actual Hero Path source');
  assert.equal(await source.innerText(),sourceText,'The selected Hero Path skill survives the round trip');
 },{hero:true});

 const delayHonor={enabled:false,requests:0};
 await run('honor-lazy-reload-scroll',async page=>{
  await openHome(page,base);await openChapter(page,'honor');
  await settleHonorAssets(page);
  const expected=await page.locator('#detailContent').evaluate(node=>{
   node.scrollTop=1800;return node.scrollTop;
  });
  assert.ok(expected>500,'Honor must have a meaningful outer scroll to restore');
  await page.waitForFunction(({key,expected})=>{
   const position=JSON.parse(sessionStorage.getItem(key)||'{}').wikiPosition;
   return position?.chapter==='honor'&&Math.abs(position.inner-expected)<=3;
  },{key:navigationKey,expected});
  delayHonor.enabled=true;
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('.wiki-honor-title').waitFor({state:'visible',timeout:30000});
  // A transient correct position before image layout completes is not a
  // restored reader position: scroll anchoring must not move it afterwards.
  await settleHonorAssets(page);
  assert.equal(delayHonor.requests,1,'F5 must exercise the delayed Honor module, not a warm renderer');
  await page.waitForFunction(expected=>
   Math.abs((document.querySelector('#detailContent')?.scrollTop||0)-expected)<=3,
  expected,{timeout:10000});
  assert.equal((await viewState(page)).home,false,'F5 restores Honor rather than encyclopedia Home');
 },{delayHonor});

 await run('native-home-forward-catalog',async page=>{
  await openHome(page,base);await openChapter(page,'monster');
  const picker=field=>page.locator('[data-catalog-filter="'+field+'"]');
  await picker('minLevel').fill('20');await picker('maxLevel').fill('30');
  await picker('loot').click();
  await page.locator('[data-wiki-width="full"]').click();
  await page.locator('[data-layout="grid"]').click();
  const before=await viewState(page),ids=await recordIds(page);
  assert.equal(before.minLevel,'20');assert.equal(before.maxLevel,'30');
  assert.equal(before.loot,'true');assert.equal(before.width,'full');assert.equal(before.grid,true);
  assert.ok(ids.length>0,'The combined catalog filter must have real matching records');
  // There is no app button here that could save outgoing controls for us.
  await page.goBack();await page.locator('.wiki-home').waitFor({state:'visible'});
  await page.goForward();
  await page.locator('.wiki-layout[data-wiki-view="browse"]').waitFor({state:'visible'});
  const after=await viewState(page);
  for(const field of ['minLevel','maxLevel','loot','width','grid'])
   assert.equal(after[field],before[field],'Native Forward preserves '+field);
  assert.deepEqual(await recordIds(page),ids,'Forward preserves actual filtered catalog membership');
  assert.equal(await page.locator('[data-layout="grid"]').getAttribute('aria-pressed'),'true');
 });

 await run('query-cleared-article-reload',async page=>{
  await openHome(page,base);await openChapter(page,'monster');
  await page.locator('.wiki-list [data-wiki-record="600"]').click();
  await page.locator('.wiki-page h3').waitFor({state:'visible'});
  await page.locator('.wiki-search-row input').fill('Койот');
  await page.locator('.wiki-layout[data-wiki-view="browse"]').waitFor({state:'visible'});
  const ids=await recordIds(page);
  assert.ok(ids.includes('11101'),'The visible list must contain the searched Coyote');
  assert.equal(new URL(page.url()).hash,'#wiki/monster/600',
   'Typing clears the visible selection while retaining the previous article URL');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('.wiki-layout[data-wiki-view="browse"]').waitFor({state:'visible',timeout:30000});
  assert.equal(await page.locator('.wiki-search-row input').inputValue(),'Койот',
   'F5 restores the visible query rather than the obsolete article hash');
  assert.equal(await page.locator('.wiki-page h3').count(),0,'The old article must stay deselected');
  assert.deepEqual(await recordIds(page),ids,'F5 preserves the matching browse results');
 });

 if(artifacts)writeFileSync(join(artifacts,'home-history-results.json'),JSON.stringify(evidence,null,2));
 if(failures.length)throw new AggregateError(failures,'Wiki home/history regressions: '+
  failures.map(error=>error.message).join('\n'));
 console.log('Chromium wiki home/history 1130: closed Hero origin, lazy Honor F5 scroll, native Back/Forward filters/full/Grid, query-cleared article F5 passed');
}
