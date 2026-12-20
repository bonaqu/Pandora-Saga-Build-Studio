import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';

const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
async function wikiGeometry(page){
 return page.locator('#detailContent').evaluate(root=>{
  const box=selector=>{
   const node=root.querySelector(selector),rect=node.getBoundingClientRect();
   return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,
    right:rect.right,bottom:rect.bottom,hidden:node.hidden,
    display:getComputedStyle(node).display};
  };
  return {view:root.querySelector('.wiki-layout')?.dataset.wikiView,
   catalogWidth:root.querySelector('.wiki-layout')?.dataset.wikiWidth,
   layout:box('.wiki-layout'),panel:box('.wiki-list-panel'),
   list:box('.wiki-list'),article:box('.wiki-page'),controls:box('.wiki-controls'),
   selected:root.querySelector('.wiki-list [aria-current="page"]')?
    box('.wiki-list [aria-current="page"]'):null,
   listScroll:root.querySelector('.wiki-list')?.scrollTop,
   viewport:{width:innerWidth,height:innerHeight},
   pageWidth:document.documentElement.scrollWidth};
 });
}
async function assertBrowse(page,label,{compact=false,populated=true,catalogWidth=null}={}){
 if(catalogWidth===null)catalogWidth=page.viewportSize().width>780?'full':'split';
 await page.locator('.wiki-layout[data-wiki-view="browse"]')
  .waitFor({state:'visible',timeout:15000});
 const g=await wikiGeometry(page),diagnostic=label+': '+JSON.stringify(g);
 assert.ok(g.layout.width>0,diagnostic);
 assert.equal(g.catalogWidth,catalogWidth,'Catalog width is independent of list/grid; '+label);
 const full=g.viewport.width<=780||catalogWidth==='full';
 if(full){
  assert.ok(g.panel.width>=g.layout.width*.95,
   'Explicit full catalog/mobile catalog must use the available width; '+diagnostic);
  assert.ok(g.list.width>=g.layout.width*.94,diagnostic);
  assert.equal(g.article.width,0,'Full catalog must not reserve an article column; '+label);
  assert.equal(g.article.height,0,'Full catalog must not leave a blank mobile panel; '+label);
 }else{
  assert.ok(g.panel.width<g.layout.width*.5,'Default desktop catalog remains a sidebar; '+diagnostic);
  assert.ok(g.article.x>=g.panel.right&&g.article.width>g.panel.width,
   'Default desktop includes the adjacent reading area; '+diagnostic);
  await page.locator('.wiki-page.wiki-selection-prompt').waitFor({state:'visible'});
 }
 assert.equal(await page.locator('.wiki-page > h3,.wiki-page .wiki-return-button').count(),0,
  'Opening a catalog does not silently select a record; '+label);
 assert.ok(g.pageWidth<=g.viewport.width+1,'No horizontal document overflow; '+diagnostic);
 if(populated){
  assert.ok(g.list.height>=g.viewport.height*.4,
   'The browse list must not retain the 240px mobile article-sidebar cap; '+diagnostic);
 }
 if(compact){
  const mobile=g.viewport.width<780;
  assert.ok(g.controls.height<=(mobile?230:150),
   'Initial browse controls must leave the catalog visible; '+diagnostic);
  assert.ok(g.panel.y-g.controls.y<=(mobile?245:170),
   'Catalog should begin directly below the compact controls; '+diagnostic);
  const visibleHeight=Math.min(g.panel.bottom,g.viewport.height)-Math.max(g.panel.y,0);
  assert.ok(visibleHeight>=g.viewport.height*.4,
   'Initial list must occupy a usable part of the visible screen; '+diagnostic);
 }
 return g;
}
async function assertMode(page,mode,label){
 assert.equal(await page.locator('.wiki-equipment-view [data-layout="'+mode+'"]')
  .getAttribute('aria-pressed'),'true',label);
 assert.equal(await page.locator('.wiki-list').evaluate(node=>node.classList.contains('wiki-gear-grid')),
  mode==='grid',label+' real list/grid DOM');
}
async function assertListPosition(page,expected){
 await page.waitForFunction(expected=>{
  const list=document.querySelector('.wiki-list');
  return list&&Math.abs(list.scrollTop-expected)<=3;
 },expected,{timeout:10000}).catch(async error=>{
  const actual=await page.locator('.wiki-list').evaluate(node=>node.scrollTop);
  error.message+='; expected catalog scroll '+expected+', actual '+actual;
  throw error;
 });
}
async function assertSidebarSelection(page){
 await page.waitForFunction(()=>{
  const list=document.querySelector('.wiki-list'),row=list?.querySelector('[aria-current="page"]');
  if(!list||!row)return false;
  const a=list.getBoundingClientRect(),b=row.getBoundingClientRect();
  return b.top>=a.top-1&&b.bottom<=a.bottom+1;
 },null,{timeout:5000});
}

// Real isolated browser checks. No credentials or Cloudflare writes.
export async function runWikiChapterNavigation815Smoke(browser,base){
 const started=Date.now(),measurements=[];
 const captureDir=process.env.PS_WIKI_CAPTURE_DIR||'artifacts/layout/wiki-opening';
 if(captureDir)mkdirSync(captureDir,{recursive:true});
 for(const width of [390,1920])for(const locale of ['ru','en'])for(const owner of [false,true]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:920}});
  // Reproduce the reported regression: a Grid preference saved by an older
  // release must not make every newly opened chapter start in Grid.
  await context.addInitScript(()=>{
   if(!sessionStorage.getItem('ps-studio-navigation.v2'))
    sessionStorage.setItem('ps-studio-navigation.v2',
     JSON.stringify({tab:'character',open:false,wikiLayout:'grid',wikiCatalogWidth:'full'}));
  });
  const writes=[],errors=[],label=(owner?'owner':'guest')+'-'+locale+'-'+width;
  await context.route('**/*',route=>{
   const req=route.request(),url=req.url(),method=req.method();
   if(url.startsWith(base+'/'))return route.continue();
   if(!owner||!url.startsWith(api+'/'))return route.abort();
   const headers={'access-control-allow-origin':'*',
    'access-control-allow-headers':'Content-Type,Authorization',
    'access-control-allow-methods':'GET,POST,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   const json=value=>route.fulfill({status:200,headers,
    contentType:'application/json',body:JSON.stringify(value)});
   if(url.endsWith('/api/admin/login')&&method==='POST'){
    assert.equal(req.postDataJSON().password,'Correct admin password!');
    return json({token:'a'.repeat(43),expires:Date.now()+600000});
   }
   if(url.endsWith('/api/overrides')&&method==='GET')return json({values:{}});
   if(method!=='GET')writes.push({url,method});
   return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const capture=async state=>{
   if(!captureDir)return;
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:captureDir+'/'+label+'-'+state+'.png'});
  };
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   if(owner){
    await page.keyboard.press('Control+Alt+Shift+P');
    await page.getByRole('dialog',{name:'Служебный вход'}).waitFor({state:'visible'});
    await page.locator('input[placeholder="Пароль администратора"]')
     .fill('Correct admin password!');
    await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
    await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
    const handle=page.locator('#ownerDock [data-owner-collapse]');
    if(await handle.getAttribute('aria-expanded')==='true')await handle.click();
   }
   // Choose the locale while top-level navigation is available; the
   // Encyclopedia is a modal, so clicking controls behind it is not valid UX.
   if(locale==='en'){
    await page.locator('#locale [data-locale="en"]').click();
    await page.waitForFunction(()=>document.documentElement.lang==='en');
   }
   await page.locator('#nav [data-tab="wiki"]').click();
   await page.locator('.wiki-home').waitFor({state:'visible',timeout:30000});
   const chapters=page.locator('.wiki-categories [data-wiki-chapter]');
   await chapters.first().waitFor({state:'visible',timeout:30000});
   assert.equal(await chapters.count(),10);
   assert.equal(await page.locator('.wiki-list,.wiki-page,[data-wiki-chapter][aria-pressed="true"]').count(),0,
    'Fresh Encyclopedia shows its own chapter index without selecting an entry or chapter');
   assert.equal(await page.locator('.folio-tools,.folio-popover,.folio-bookmark').count(),0);
   await capture('home');
   if(owner){
    // Use real pointer hits: the collapsed owner handle must not occlude
    // the home disclosure at the bottom of the narrow viewport.
    const tools=page.locator('.wiki-home + .wiki-owner-tools');
    await tools.locator(':scope > summary').click();
    await tools.locator('.studio-owner-interface-editor > summary').click();
    assert.equal(await tools.locator('[data-owner-copy-id="folioMarks"],[data-owner-copy-id="folioRecent"]').count(),0);
    const titleCaption=tools.locator('[data-owner-copy-id="folioTitle"]');
    await titleCaption.focus();await titleCaption.press('F2');
    const draft=titleCaption.locator('[contenteditable]');
    await draft.fill('Temporary title');await draft.press('Escape');
    assert.equal(await page.locator('.folio-title').textContent(),
     locale==='ru'?'Энциклопедия':'Encyclopedia');
    await tools.locator(':scope > summary').click();
    await page.locator('#detailContent').evaluate(node=>node.scrollTop=0);
   }
   await page.locator('[data-wiki-chapter="item"]').click();
   await page.locator('.wiki-list').waitFor({state:'visible'});
   await page.goBack();
   await page.locator('.wiki-home').waitFor({state:'visible'});
   await page.goForward();
   const first=page.locator('.wiki-list [data-wiki-record]').first();
   await first.waitFor({state:'visible'});
   assert.equal(new URL(page.url()).hash,'','Opening a chapter must not select a record');
   await assertMode(page,'list','A fresh opening defaults to List even after a saved Grid preference');
   await capture('initial-split-list');
   measurements.push({label,state:'initial-split-list',
    ...await assertBrowse(page,label,{compact:true,catalogWidth:'split'})});
   await first.click();
   await page.locator('.wiki-page h3').waitFor({state:'visible'});
   assert.equal(await page.locator('.wiki-catalog-return').count(),0,
    'Saved width, mobile layout and an ordinary selection never imply an explicit full-catalog choice');
   await page.locator('.wiki-page .wiki-return-button').click();
   await first.waitFor({state:'visible'});
   if(width>780){
    assert.equal(await page.locator('[data-wiki-width="split"][aria-pressed="true"]').count(),1);
    await page.locator('button[data-wiki-width="full"]').click();
    await assertMode(page,'list','Changing width does not change List/Grid');
    await assertBrowse(page,label+' explicit full');
    await page.locator('button[data-wiki-width="split"]').click();
    await assertBrowse(page,label+' explicit split',{catalogWidth:'split'});
    await page.locator('button[data-wiki-width="full"]').click();
   }else{
    assert.equal(await page.locator('.wiki-width-view').isVisible(),false,
     'A narrow viewport must not offer two identical catalog widths');
   }
   await capture('full-list');
   measurements.push({label,state:'full-list',...await assertBrowse(page,label,
    {catalogWidth:width>780?'full':'split'})});
   if(width>780){
    const row=await first.boundingBox(),list=await page.locator('.wiki-list').boundingBox();
    assert.ok(row.width<list.width*.6,
     'Full List uses readable compact rows instead of stretching one label across the panel');
    await assertMode(page,'list','Compact full-width rows remain List, not the optional Grid');
   }
   const ownerTools=page.locator('.wiki-controls details.wiki-owner-tools');
   assert.equal(await ownerTools.count(),owner?1:0,
    'Guest never receives the owner-only editorial and diagnostics group');
   assert.equal(await page.locator('.wiki-controls>.studio-owner-interface-editor,'+
    '.wiki-controls>.wiki-speed-tools').count(),0,
    'Service tools may not create extra always-visible browse control bands');
   if(owner){
    assert.equal(await ownerTools.evaluate(node=>node.open),false);
    const toolsHeight=await ownerTools.evaluate(node=>node.getBoundingClientRect().height);
    assert.ok(toolsHeight<=44,'Collapsed owner group must be one compact disclosure: '+toolsHeight);
    assert.equal(await ownerTools.locator('.studio-owner-interface-editor').count(),3,
     'Existing labels and the approved catalog captions remain in the owner group');
    assert.equal(await ownerTools.locator('.wiki-speed-check').isVisible(),false);
    await ownerTools.locator(':scope > summary').click();
    await ownerTools.locator('.wiki-speed-check').waitFor({state:'visible'});
    assert.equal(await ownerTools.locator('.studio-owner-interface-editor>summary').count(),3);
    await ownerTools.locator(':scope > summary').click();
    assert.equal(await ownerTools.evaluate(node=>node.open),false);
   }
   // Width and List/Grid are separate controls. Both navigation actions
   // restore the intentional catalog state, but generic Back stays one step.
   for(const mode of ['list','grid']){
    const view=page.locator('.wiki-equipment-view [data-layout="'+mode+'"]');
    await view.click();
    assert.equal(await view.getAttribute('aria-pressed'),'true');
    const expectedWidth=width>780?'full':'split';
    await assertBrowse(page,label+' '+mode,{catalogWidth:expectedWidth});
    if(mode==='grid'&&width>780){
     await page.locator('button[data-wiki-width="split"]').click();
     await assertMode(page,'grid','Choosing split width does not reset Grid');
     await assertBrowse(page,label+' split grid',{catalogWidth:'split'});
     await page.locator('button[data-wiki-width="full"]').click();
     await assertMode(page,'grid','Choosing full width does not reset Grid');
    }
    if(mode==='grid')await capture('full-grid');
    let chosen=first;
    if(mode==='grid'){
     await page.locator('.wiki-list .wiki-more').click();
     assert.ok(await page.locator('.wiki-list [data-wiki-record]').count()>140,
      'Expanded grid must expose records beyond the first batch');
     chosen=page.locator('.wiki-list [data-wiki-record]').nth(140);
     await chosen.scrollIntoViewIfNeeded();
    }
    const browseScroll=await page.locator('.wiki-list').evaluate(node=>node.scrollTop);
    if(mode==='grid')assert.ok(browseScroll>50,'Exercise a real nonzero grid scroll');
    const id=await chosen.getAttribute('data-wiki-record');
    await chosen.click();
    await page.locator('.wiki-layout[data-wiki-view="article"] .wiki-page h3')
     .waitFor({state:'visible'});
    assert.equal(new URL(page.url()).hash,'#wiki/item/'+id);
    const selected=await wikiGeometry(page);
    assert.equal(selected.article.hidden,false);
    assert.equal(await page.locator('.wiki-width-view').isVisible(),false,
     'The width chooser belongs to the catalog, not the article');
    const catalogReturn=page.locator('.wiki-catalog-return');
    if(width>780){
     await catalogReturn.waitFor({state:'visible'});
     assert.equal((await catalogReturn.innerText()).trim(),locale==='en'?'Full catalog':'Весь каталог');
    }else assert.equal(await catalogReturn.count(),0,'Mobile layout alone does not enable Full catalog');
    if(width>780){
     assert.ok(selected.panel.width<selected.layout.width*.5,
      'Selected desktop article must restore a compact adjacent browse list');
     assert.ok(selected.article.x>=selected.panel.right,
      'Desktop article and browse list must occupy separate columns');
     assert.ok(selected.article.width>selected.panel.width,
      'Selected article receives the remaining desktop width');
     await assertSidebarSelection(page);
    }else{
     await page.waitForFunction(()=>{
      const bounds=document.querySelector('.wiki-page')?.getBoundingClientRect();
      return bounds&&bounds.top<innerHeight*.6&&bounds.bottom>70;
     },null,{timeout:15000});
     const returnBox=await page.locator('.wiki-page .wiki-return-button').boundingBox();
     assert.ok(returnBox&&returnBox.y>=0&&returnBox.y+returnBox.height<=844,
      'Mobile Back remains visible immediately without an inapplicable catalog control');
    }
    if(mode==='grid')await capture('selected-article');
    if(mode==='grid'&&!owner&&width>780){
     await page.reload({waitUntil:'domcontentloaded'});
     await page.locator('.wiki-page h3').waitFor({state:'visible',timeout:30000});
     await page.locator('.wiki-catalog-return').waitFor({state:'visible'});
     assert.equal(new URL(page.url()).hash,'#wiki/item/'+id,
      'F5 keeps the requested article and the explicit full-panel origin');
     await assertMode(page,'grid','F5 preserves an intentional Grid within the current visit');
    }
    await page.locator('.wiki-page .wiki-return-button').click();
    await page.waitForFunction(()=>!location.hash);
    await assertBrowse(page,label+' Back from '+mode,{catalogWidth:expectedWidth});
    await assertMode(page,mode,'Back preserves intentional list/grid mode');
    if(mode==='grid')await assertListPosition(page,browseScroll);
    // The dedicated action is a real, visible control, not an alias for Back.
    await page.locator('.wiki-list [data-wiki-record="'+id+'"]').click();
    if(width>780){
     await catalogReturn.waitFor({state:'visible'});
     await catalogReturn.click();
    }else{
     assert.equal(await catalogReturn.count(),0);
     await page.locator('.wiki-page .wiki-return-button').click();
    }
    await page.waitForFunction(()=>!location.hash);
    await assertBrowse(page,label+' full catalog action');
    await assertMode(page,mode,'Explicit catalog return preserves intentional list/grid mode');
    if(width>780)await page.waitForFunction(id=>document.activeElement?.dataset.wikiRecord===id,id,
     {timeout:5000});
    if(mode==='grid'){
     assert.ok(await page.locator('.wiki-list [data-wiki-record]').count()>140,
      'Return keeps the expanded catalog instead of truncating it to 100');
     await assertListPosition(page,browseScroll);
     await capture('returned-full-grid');
    }
   }
   if(owner){
    const handle=page.locator('#ownerDock [data-owner-collapse]');
    await handle.click();
    for(const nextLocale of [locale==='ru'?'en':'ru',locale]){
     await page.locator('#ownerDock [data-owner-locale="'+nextLocale+'"]').click();
     await page.waitForFunction(value=>document.documentElement.lang===value,nextLocale);
     await page.waitForFunction(value=>document.querySelector(
      '#ownerDock [data-owner-locale="'+value+'"]')?.getAttribute('aria-disabled')==='false',nextLocale);
     await assertMode(page,'grid','Translation keeps the deliberate Grid choice');
    }
    await handle.click();
    await assertBrowse(page,label+' translated full catalog');
   }
   // Choosing another chapter starts List, even while full catalog width is
   // retained. Exercise every chapter once, plus Soul in every viewport/role.
   const chapterKeys=width===1920&&locale==='ru'&&!owner?
    ['utility','monster','map','honor','npc','chest','instance','skill','soul','item']:['soul'];
   for(const key of chapterKeys){
    const grid=page.locator('.wiki-equipment-view [data-layout="grid"]');
    if(await grid.isVisible())await grid.click();
    await page.locator('[data-wiki-chapter="'+key+'"]').click();
    await page.locator('[data-wiki-chapter="'+key+'"][aria-pressed="true"]')
     .waitFor({state:'visible'});
    if(key==='honor'){
     await page.locator('.wiki-page .wiki-honor-title').waitFor({state:'visible'});
     assert.equal(await page.locator('.wiki-width-view').isVisible(),false);
     continue;
    }
    await first.waitFor({state:'visible'});
    await assertMode(page,'list','New chapter '+key+' defaults to List');
   }
   if(width===1920&&locale==='ru'&&!owner){
    const query=page.locator('.wiki-search-row input[type="search"]');
    await page.locator('.wiki-equipment-type').selectOption('weapon');
    await query.fill('о');
    await page.waitForFunction(()=>[...document.querySelectorAll('.wiki-list [data-wiki-record]')]
     .every(node=>node.textContent.toLowerCase().includes('о')));
    await page.locator('.wiki-list .wiki-more').waitFor({state:'visible'});
    await page.locator('.wiki-list .wiki-more').click();
    await page.locator('.wiki-equipment-view [data-layout="grid"]').click();
    const distant=page.locator('.wiki-list [data-wiki-record]').nth(110);
    await distant.scrollIntoViewIfNeeded();
    // The in-flow scroll footer reduces the viewport after the scroll event.
    // Measure the position that the actual click will see, after it is visible.
    await page.locator('.wiki-list-top').waitFor({state:'visible'});
    await distant.scrollIntoViewIfNeeded();
    const originScroll=await page.locator('.wiki-list').evaluate(node=>node.scrollTop);
    const originCount=await page.locator('.wiki-list [data-wiki-record]').count();
    assert.ok(originScroll>50&&originCount>110,'Filtered full catalog has real expanded/scroll state');
    await distant.click();
    await page.locator('.wiki-catalog-return').click();
    await page.waitForFunction(()=>!location.hash);
    assert.equal(await query.inputValue(),'о','Catalog return restores the original query');
    assert.equal(await page.locator('.wiki-equipment-type').inputValue(),'weapon',
     'Catalog return restores the original type filter');
    assert.equal(await page.locator('.wiki-list [data-wiki-record]').count(),originCount);
    await assertMode(page,'grid','Filtered return keeps the selected Grid');
    await assertListPosition(page,originScroll);
    // A cross-linked monster must return to the originating Soul catalog,
    // rather than the monster chapter that happens to be displayed now.
    await page.locator('[data-wiki-chapter="soul"]').click();
    await first.waitFor({state:'visible'});
    await page.locator('.wiki-equipment-view [data-layout="grid"]').click();
    const soul=page.locator('.wiki-list [data-wiki-record="101000"]');
    const soulName=(await soul.locator('.wiki-catalog-row-name').innerText()).trim();
    await query.fill(soulName);
    await soul.click();
    await page.locator('.wiki-source-flow .wiki-source-primary').first().click();
    await page.waitForFunction(()=>location.hash.startsWith('#wiki/monster/'));
    await page.locator('.wiki-catalog-return').click();
    await page.waitForFunction(()=>!location.hash);
    await page.locator('[data-wiki-chapter="soul"][aria-pressed="true"]')
     .waitFor({state:'visible'});
    await assertBrowse(page,label+' return from a cross-link');
    await assertMode(page,'grid','Cross-link return keeps the source catalog mode');
    assert.equal(await query.inputValue(),soulName);
    await page.locator('.wiki-search-clear').click();
    // Starting a different search in split mode is a new browse context.
    // It must not inherit the full catalog that led to an earlier article.
    await page.locator('[data-wiki-chapter="item"]').click();
    await page.locator('[data-wiki-chapter="item"][aria-pressed="true"]')
     .waitFor({state:'visible'});
    await query.fill('Спата');
    await page.locator('.wiki-list [data-wiki-record="1"]').click();
    await page.locator('.wiki-page h3').waitFor({state:'visible'});
    await query.fill('Короткий меч');
    const shortSword=page.locator('.wiki-list [data-wiki-record="21"]');
    await shortSword.waitFor({state:'visible'});
    await page.locator('button[data-wiki-width="split"]').click();
    await shortSword.click();
    await page.waitForFunction(()=>location.hash==='#wiki/item/21');
    assert.equal(await page.locator('.wiki-catalog-return').count(),0,
     'Choosing split explicitly clears the older full-catalog origin');
    await page.locator('.wiki-page .wiki-return-button').click();
    await page.waitForFunction(()=>!location.hash);
    await assertBrowse(page,label+' fresh split query return',{catalogWidth:'split'});
    assert.equal(await query.inputValue(),'Короткий меч',
     'A new split query replaces an older full-catalog origin');
    assert.equal(await page.locator('.wiki-list [data-wiki-record]').count(),1);
    await page.locator('.wiki-search-clear').click();
   }
   await page.locator('.wiki-equipment-view [data-layout="grid"]').click();
   await page.locator('#dockClose').click();
   await page.locator('#nav [data-tab="wiki"]').click();
   await page.locator('.wiki-home').waitFor({state:'visible'});
   assert.equal(await page.locator('.wiki-catalog-return,.wiki-list,.wiki-page').count(),0);
   await page.locator('[data-wiki-chapter="item"]').click();
   await first.waitFor({state:'visible'});
   await assertMode(page,'list','Closing and reopening starts List');
   await assertBrowse(page,label+' reopened catalog',{catalogWidth:'split'});
   if(width===390){
    const strip=await page.locator('.wiki-controls>.wiki-categories').evaluate(node=>{
     const box=node.getBoundingClientRect();
     return {height:box.height,scrollWidth:node.scrollWidth,clientWidth:node.clientWidth,
      group:node.getAttribute('role'),label:node.getAttribute('aria-label')};
    });
    assert.equal(strip.group,'group');
    assert.ok(strip.label);
    assert.ok(strip.height<=76,'Chapter navigation must fit in one row: '+strip.height);
    assert.ok(strip.scrollWidth>strip.clientWidth+10,'Chapter row should scroll');
    await page.locator('[data-wiki-chapter="soul"]').click();
    await page.waitForFunction(()=>{
     const c=document.querySelector('.wiki-controls>.wiki-categories');
     const b=c?.querySelector('[data-wiki-chapter="soul"]');
     if(!c||!b)return false;
     const x=c.getBoundingClientRect(),y=b.getBoundingClientRect();
     return b.getAttribute('aria-pressed')==='true' &&
      y.left>=x.left-2&&y.right<=x.right+2;
    },null,{timeout:10000});
    await first.waitFor({state:'visible'});
   }
   // A filter never traps the owner/player in an empty Wiki result set.
   const wikiQuery=page.locator('.wiki-search-row input[type="search"]');
   const clear=page.locator('.wiki-search-clear');
   assert.equal(await clear.isHidden(),true);
   await wikiQuery.fill('___missing_encyclopedia_record___');
   await clear.waitFor({state:'visible'});
   assert.equal(await clear.getAttribute('aria-label'),
    locale==='en'?'Clear encyclopedia search':'Очистить поиск по энциклопедии');
   await page.locator('.wiki-list .wiki-empty-result').waitFor({state:'visible'});
   await assertBrowse(page,label+' no matches',{populated:false,catalogWidth:'split'});
   assert.equal(await first.count(),0,'An empty search never opens an unrelated article');
   await clear.click();
   assert.equal(await wikiQuery.inputValue(),'');
   assert.equal(await wikiQuery.evaluate(n=>document.activeElement===n),true);
   await wikiQuery.fill('___missing_encyclopedia_record___');
   await wikiQuery.press('Escape');
   assert.equal(await wikiQuery.inputValue(),'');
   assert.equal(await wikiQuery.evaluate(n=>document.activeElement===n),true);
   await first.waitFor({state:'visible'});
   let lastRecord=first;
   if(width>780){
    // Return to the long equipment chapter for the distant-record check.
    await page.locator('[data-wiki-chapter="item"]').click();
    await page.locator('[data-wiki-chapter="item"][aria-pressed="true"]')
     .waitFor({state:'visible'});
    await first.waitFor({state:'visible'});
    await page.locator('.wiki-list .wiki-more').click();
    lastRecord=page.locator('.wiki-list [data-wiki-record]').nth(140);
    await lastRecord.scrollIntoViewIfNeeded();
   }
   const lastId=await lastRecord.getAttribute('data-wiki-record');
   await lastRecord.click();
   await page.locator('.wiki-page h3').waitFor({state:'visible'});
   assert.match(new URL(page.url()).hash,/^#wiki\/(?:item|soul)\//);
   // Search clears the actual selection before the existing URL changes.
   // Layout must follow the rendered selection, not an old article hash.
   const previousHash=new URL(page.url()).hash;
   await wikiQuery.fill('___missing_encyclopedia_record___');
   await page.locator('.wiki-list .wiki-empty-result').waitFor({state:'visible'});
   assert.equal(new URL(page.url()).hash,previousHash);
   await assertBrowse(page,label+' cleared selection with old hash',{populated:false,catalogWidth:'split'});
   await clear.click();
   await first.waitFor({state:'visible'});
   if(width>780)await page.locator('.wiki-list .wiki-more').click();
   const sameRecord=page.locator('.wiki-list [data-wiki-record="'+lastId+'"]');
   await sameRecord.scrollIntoViewIfNeeded();
   assert.equal(new URL(page.url()).hash,previousHash);
   await sameRecord.click();
   await page.locator('.wiki-layout[data-wiki-view="article"] .wiki-page h3')
    .waitFor({state:'visible'});
   assert.equal(new URL(page.url()).hash,previousHash,
    'An explicit same-URL click must still reveal the selected article');
   if(width>780)await assertSidebarSelection(page);
   assert.deepEqual(writes,[],'Browsing or opening owner tools must never save an override');
   assert.deepEqual(errors,[],'Unexpected '+label+' browser exceptions');
  }catch(error){
   const geometry=await wikiGeometry(page).catch(()=>null);
   if(captureDir)await capture('failure').catch(()=>{});
   console.error(label+': '+error.message+'; geometry='+JSON.stringify(geometry));
   throw error;
  }finally{await context.close()}
 }
 if(captureDir)writeFileSync(captureDir+'/geometry.json',JSON.stringify(measurements,null,2)+'\n');
 console.log('Chromium #815/#1130 chapter UX: owner/guest RU/EN at 390/1920px; List default, optional full catalog, independent modes, explicit catalog/history return, filters/scroll, compact tools and search ('+(Date.now()-started)+'ms)');
}
