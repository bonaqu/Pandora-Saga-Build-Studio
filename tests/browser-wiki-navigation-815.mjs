import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';

const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
async function wikiGeometry(page){
 return page.locator('#detailContent').evaluate(root=>{
  const box=selector=>{
   const node=root.querySelector(selector),rect=node.getBoundingClientRect();
   return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,
    right:rect.right,bottom:rect.bottom,hidden:node.hidden};
  };
  return {view:root.querySelector('.wiki-layout')?.dataset.wikiView,
   layout:box('.wiki-layout'),panel:box('.wiki-list-panel'),
   list:box('.wiki-list'),article:box('.wiki-page'),controls:box('.wiki-controls'),
   selected:root.querySelector('.wiki-list [aria-current="page"]')?
    box('.wiki-list [aria-current="page"]'):null,
   listScroll:root.querySelector('.wiki-list')?.scrollTop,
   viewport:{width:innerWidth,height:innerHeight},
   pageWidth:document.documentElement.scrollWidth};
 });
}
async function assertBrowse(page,label,{compact=false,populated=true}={}){
 await page.locator('.wiki-layout[data-wiki-view="browse"]')
  .waitFor({state:'visible',timeout:15000});
 const g=await wikiGeometry(page),diagnostic=label+': '+JSON.stringify(g);
 assert.ok(g.layout.width>0,diagnostic);
 assert.ok(g.panel.width>=g.layout.width*.95,
  'Unselected browser must use at least 95% of the available layout width; '+diagnostic);
 assert.ok(g.list.width>=g.layout.width*.94,diagnostic);
 assert.equal(g.article.hidden,true,'No empty article before a record is selected; '+label);
 assert.equal(g.article.width,0,'Hidden article must not reserve a grid column; '+label);
 assert.equal(g.article.height,0,'Hidden article must not leave a blank mobile panel; '+label);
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
   const chapters=page.locator('.wiki-controls>.wiki-categories [data-wiki-chapter]');
   await chapters.first().waitFor({state:'visible',timeout:30000});
   assert.equal(await chapters.count(),10);
   const first=page.locator('.wiki-list [data-wiki-record]').first();
   await first.waitFor({state:'visible'});
   assert.equal(new URL(page.url()).hash,'','Opening a chapter must not select a record');
   await capture('initial-list');
   measurements.push({label,state:'initial-list',...await assertBrowse(page,label,{compact:true})});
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
    assert.equal(await ownerTools.locator('.studio-owner-interface-editor').count(),2,
     'Both existing label editors remain available inside the owner group');
    assert.equal(await ownerTools.locator('.wiki-speed-check').isVisible(),false);
    await ownerTools.locator(':scope > summary').click();
    await ownerTools.locator('.wiki-speed-check').waitFor({state:'visible'});
    assert.equal(await ownerTools.locator('.studio-owner-interface-editor>summary').count(),2);
    await ownerTools.locator(':scope > summary').click();
    assert.equal(await ownerTools.evaluate(node=>node.open),false);
   }
   // Both views use the same wide catalog. Choosing a real record restores
   // desktop master/detail; Back returns to that view without auto-selection.
   for(const mode of ['list','grid']){
    const view=page.locator('.wiki-equipment-view [data-layout="'+mode+'"]');
    await view.click();
    assert.equal(await view.getAttribute('aria-pressed'),'true');
    await assertBrowse(page,label+' '+mode);
    if(mode==='grid')await capture('initial-grid');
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
    }
    if(mode==='grid')await capture('selected-article');
    await page.locator('.wiki-page .wiki-return-button').click();
    await page.waitForFunction(()=>!location.hash);
    await assertBrowse(page,label+' Back from '+mode);
    assert.equal(await view.getAttribute('aria-pressed'),'true','Back preserves list/grid mode');
    if(mode==='grid')await page.waitForFunction(expected=>{
     const list=document.querySelector('.wiki-list');
     return list&&Math.abs(list.scrollTop-expected)<=3;
    },browseScroll,{timeout:10000});
   }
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
   await assertBrowse(page,label+' no matches',{populated:false});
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
   await assertBrowse(page,label+' cleared selection with old hash',{populated:false});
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
 console.log('Chromium #815 chapter UX: owner/guest RU/EN at 390/1920px; wide list/grid, compact tools, selected article/Back, chapter strip and search ('+(Date.now()-started)+'ms)');
}
