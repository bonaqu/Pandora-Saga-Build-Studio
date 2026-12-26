import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

// The flow under test is: Wiki -> explicit chapter -> combined catalog
// filters -> matching records with source facts -> source article -> return.
// HTTP stays in the isolated local fixture; no production writes are possible.
export async function runWikiCatalogFacets1130Smoke(browser,base){
 const artifacts=process.env.WIKI_CATALOG_ARTIFACTS;
 if(artifacts)mkdirSync(artifacts,{recursive:true});
 const evidence=[];
 for(const width of [390,700,1366,1920])for(const language of ['ru','en']){
  const context=await browser.newContext({viewport:{width,height:width===700?720:850}});
  const errors=[],writes=[];
  await context.addInitScript(locale=>localStorage.setItem('ps-build-lang',locale),language);
  await context.route('**/*',route=>{
   if(route.request().method()==='POST')writes.push(route.request().url());
   return route.request().url().startsWith(base+'/')?route.continue():route.abort();
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  const chapter=async type=>{
   await page.locator('.wiki-categories [data-wiki-chapter="'+type+'"]').click();
   await page.locator('.wiki-list [data-wiki-record]').first().waitFor({state:'visible'});
  };
  const picker=field=>page.locator('.wiki-browser-toolbar [data-catalog-filter="'+field+'"]');
  const records=()=>page.locator('.wiki-list [data-wiki-record]');
  const reset=async()=>{
   const button=page.locator('.wiki-catalog-filter-reset');
   if(await button.isVisible())await button.click();
  };
  const shot=async label=>{
   const geometry=await page.locator('#detailContent').evaluate(root=>{
    const toolbar=root.querySelector('.wiki-browser-toolbar');
    const visible=[...toolbar.querySelectorAll('input,select,button')].filter(node=>{
     const rect=node.getBoundingClientRect();return rect.width&&rect.height;
    });
    const rowTops=[];
    for(const node of visible){const top=node.getBoundingClientRect().top;
     if(!rowTops.some(other=>Math.abs(other-top)<8))rowTops.push(top)}
    const list=root.querySelector('.wiki-list'),gridCards=[];
    if(list.classList.contains('wiki-gear-grid'))for(const row of list.querySelectorAll('[data-wiki-record]')){
     const bounds=row.getBoundingClientRect(),outside=[];
     for(const node of row.querySelectorAll('.wiki-catalog-row-name,.wiki-catalog-meta,'+
      '.wiki-catalog-effect,.wiki-catalog-compatibility,.wiki-list-icon,.wiki-list-glyph')){
      const box=node.getBoundingClientRect();if(!box.width||!box.height)continue;
      if(box.top<bounds.top-1||box.bottom>bounds.bottom+1||
       box.left<bounds.left-1||box.right>bounds.right+1||
       node.scrollHeight>node.clientHeight+1||node.scrollWidth>node.clientWidth+1)
       outside.push({part:node.className,top:box.top-bounds.top,bottom:box.bottom-bounds.bottom,
        left:box.left-bounds.left,right:box.right-bounds.right});
     }
     gridCards.push({id:row.dataset.wikiRecord,width:bounds.width,height:bounds.height,outside});
    }
    return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,
     rows:rowTops.length,toolbarHeight:toolbar.getBoundingClientRect().height,
     listHeight:list.getBoundingClientRect().height,gridCards};
   });
   assert.ok(geometry.documentWidth<=width+1,label+' viewport overflow '+JSON.stringify(geometry));
   if(width>=1366)assert.ok(geometry.rows<=2,label+' desktop filters exceed two rows '+JSON.stringify(geometry));
   assert.ok(geometry.listHeight>200,label+' catalog must remain usable '+JSON.stringify(geometry));
   if(geometry.gridCards.length){
    const outside=geometry.gridCards.filter(row=>row.outside.length);
    assert.equal(outside.length,0,
     label+' names, icons and complete metadata must fit inside each Grid card: '+
     JSON.stringify(outside.slice(0,3)));
    assert.ok(geometry.gridCards.every(row=>row.width<200),
     label+' must exercise the narrow Grid beside an opened article');
   }
   evidence.push({label,language,...geometry});
   if(artifacts)await page.screenshot({path:join(artifacts,label+'-'+language+'-'+width+'.png')});
  };
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   assert.equal(await page.title(),'Pandora Saga | Build Studio');
   await page.locator('#nav [data-tab="wiki"]').click();
   await chapter('item');
   assert.equal(await page.locator('.wiki-equipment-view [data-layout="list"]').getAttribute('aria-pressed'),'true');
   if(width>780)await page.locator('[data-wiki-width="full"]').click();
   const spatha=page.locator('.wiki-list [data-wiki-record="1"]');
   assert.match(await spatha.innerText(),/40/);assert.match(await spatha.innerText(),/48/);
   if(width>780){
    assert.ok(await spatha.locator('.wiki-catalog-secondary').first().isVisible());
    assert.match(await spatha.innerText(),language==='en'?/Souls 1/:/Души 1/);
   }else assert.equal(await spatha.locator('.wiki-catalog-secondary').first().isVisible(),false);
   const chosenWidth=await page.locator('.wiki-layout').getAttribute('data-wiki-width');
   await page.locator('[data-layout="grid"]').click();
   assert.equal(await page.locator('.wiki-layout').getAttribute('data-wiki-width'),chosenWidth);
   await page.locator('.wiki-list .wiki-more').click();
   await page.locator('.wiki-list [data-wiki-record="1862"]').click();
   await page.locator('.wiki-layout[data-wiki-view="article"]').waitFor({state:'visible'});
   await page.locator('.wiki-list [aria-current="page"]').scrollIntoViewIfNeeded();
   await shot('equipment-grid-article');
   await page.locator('.wiki-page .wiki-return-button').click();
   await page.locator('.wiki-layout[data-wiki-view="browse"]').waitFor({state:'visible'});
   await page.locator('[data-layout="list"]').click();
   await page.locator('.wiki-list').evaluate(node=>node.scrollTop=0);
   await shot('equipment-facts');

   await chapter('utility');
   assert.match(await page.locator('.wiki-list [data-wiki-record="50001"] .wiki-catalog-effect').innerText(),/60/);
   await chapter('monster');
   await picker('minLevel').fill('10');await picker('maxLevel').fill('10');
   await picker('location').selectOption('map:2001001');await picker('loot').click();
   assert.equal(await picker('loot').getAttribute('aria-pressed'),'true');
   assert.ok(await page.locator('.wiki-list [data-wiki-record="11101"]').isVisible());
   for(const text of await records().locator('.wiki-catalog-meta').allTextContents())assert.match(text,/10/);
   await shot('monster-filtered');
   await picker('minLevel').fill('900');assert.equal(await records().count(),0);
   assert.ok(await page.locator('.wiki-empty-result').isVisible());
   await reset();assert.equal(await picker('minLevel').inputValue(),'');
   assert.equal(await picker('location').inputValue(),'all');
   assert.equal(await picker('loot').getAttribute('aria-pressed'),'false');

   await chapter('map');
   const north=page.locator('.wiki-list [data-wiki-record="2001001"]');
   assert.match(await north.innerText(),/31/);assert.match(await north.innerText(),/1–38/);
   await chapter('npc');
   await picker('location').selectOption('map:astir-kingdom');await picker('purpose').selectOption('chest');
   assert.equal(await records().count(),1);
   assert.equal(await records().first().getAttribute('data-wiki-record'),'astir-npc-kingdom-claris');
   assert.match(await records().first().innerText(),language==='en'?/Kingdom District/:/Территория Королевства/);
   await shot('npc-filtered');await reset();

   await chapter('chest');
   await picker('class').selectOption('ACOLYTE');await picker('level').selectOption('10');
   await picker('source').selectOption('level');
   assert.equal(await records().count(),1);
   assert.equal(await records().first().getAttribute('data-wiki-record'),'51020');
   await shot('chest-filtered');await reset();
   await chapter('instance');
   const fugitive=page.locator('.wiki-list [data-wiki-record="20030040"]');
   assert.match(await fugitive.innerText(),/12/);
   assert.match(await fugitive.innerText(),language==='en'?/Quest scenario/:/Сценарий задания/);

   await chapter('skill');
   await picker('class').selectOption('WARRIOR');await picker('branch').selectOption('martial');
   await picker('kind').selectOption('active');
   assert.ok(await page.locator('.wiki-list [data-wiki-record="100000501"]').isVisible());
   assert.equal(await page.locator('.wiki-skill-type').inputValue(),'player');
   await shot('skill-filtered');await reset();
   await chapter('soul');
   await picker('slot').selectOption('weapon');await picker('effect').selectOption('attack');
   assert.ok(await page.locator('.wiki-list [data-wiki-record="101000"]').isVisible());
   const giant=page.locator('.wiki-list [data-wiki-record="101004"] .wiki-catalog-effect');
   assert.match(await giant.innerText(),/15/);assert.match(await giant.innerText(),/-10/);
   assert.match(await giant.innerText(),/-25/);
   assert.equal(await giant.evaluate(node=>getComputedStyle(node).webkitLineClamp),'none');
   await shot('soul-penalties');
   await page.locator('[data-layout="grid"]').click();
   await page.locator('.wiki-list [data-wiki-record="101004"]').click();
   await page.locator('.wiki-layout[data-wiki-view="article"]').waitFor({state:'visible'});
   await page.locator('.wiki-list [aria-current="page"]').scrollIntoViewIfNeeded();
   await shot('soul-grid-article');
   assert.equal(await page.locator('.wiki-owner-tools,[data-owner-text-field],.studio-owner-interface-editor').count(),0,
    'Guest catalogs must not contain owner tools, editor drafts or copy editors');
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  }finally{await context.close()}
 }
 if(artifacts)writeFileSync(join(artifacts,'catalog-geometry.json'),JSON.stringify(evidence,null,2));
 await runCatalogCopyEditor(browser,base,artifacts);
 console.log('Chromium catalog facets: equipment/effects, monster/NPC/chest/skill/soul filters, penalties; RU/EN at 390/700/1366/1920 passed');
}

export async function runCatalogCopyEditor(browser,base,artifacts){
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev',values={},writes=[],errors=[];
 const key='guideedit.book.wiki-ui.catalog-filter-all-soul-effects';
 let rejectNext=false;
 await context.route('**/*',route=>{
  const request=route.request(),url=request.url(),path=new URL(url).pathname;
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'Content-Type,Authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const reply=(value,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(value)});
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(path==='/api/admin/login')return reply({token:'a'.repeat(43),expires:Date.now()+600000});
  if(path==='/api/overrides')return reply({values});
  if(path==='/api/admin/override'||path==='/api/admin/reset'){
   assert.equal(request.headers().authorization,'Bearer '+'a'.repeat(43));
   const post=request.postDataJSON();
   assert.equal(post.expectedValue,Object.hasOwn(values,post.key)?values[post.key]:null);
   writes.push({path,...post});
   if(rejectNext){rejectNext=false;return reply({error:'Owner copy conflict',conflict:true,key:post.key,currentValue:null},409)}
   if(path==='/api/admin/reset'){
    delete values[post.key];return reply({ok:true,key:post.key,deleted:true,conditional:true});
   }
   values[post.key]=post.value;return reply({ok:true,key:post.key,value:post.value,conditional:true});
  }
  return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
 const picker=page.locator('[data-catalog-filter="effect"]');
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('.wiki-categories [data-wiki-chapter="soul"]').click();
  await page.locator('.wiki-list [data-wiki-record="101000"]').waitFor({state:'visible'});
  await page.locator('[data-catalog-filter="slot"]').selectOption('weapon');
  await picker.selectOption('attack');
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.locator('input[placeholder="Пароль администратора"]').fill('Catalog QA password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible'});
  await page.locator('.wiki-owner-tools>summary').click();
  const panel=page.locator('.studio-owner-interface-editor').filter({has:page.locator('summary').getByText('Подписи каталога',{exact:true})});
  await panel.locator(':scope > summary').click();
  const label=panel.locator('[data-owner-copy-id="catalogFilterAllSoulEffects"]');
  await label.focus();await label.press('F2');
  const draft=label.locator('[contenteditable]');await draft.fill('Черновик без записи');
  await draft.press('Escape');assert.equal(writes.length,0);
  assert.equal(await picker.inputValue(),'attack');
  const pickerIdentity=await picker.elementHandle();
  await label.focus();await label.press('F2');await draft.fill('Все подтверждённые эффекты');
  await draft.press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-catalog-filter="effect"] option[value="all"]')
   ?.textContent==='Все подтверждённые эффекты');
  assert.equal(writes.length,1);assert.equal(writes[0].key,key);
  assert.deepEqual(JSON.parse(values[key]),{ru:'Все подтверждённые эффекты'});
  assert.equal(await picker.inputValue(),'attack');
  assert.equal(await pickerIdentity.evaluate(node=>node===document.querySelector('[data-catalog-filter="effect"]')),true,
   'Copy save patches the mounted picker rather than replacing focusable controls');
  // A failed CAS must keep the authored draft, selected filter and result IDs.
  rejectNext=true;
  await label.focus();await label.press('F2');await draft.fill('Конфликтный черновик');await draft.press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-owner-copy-id="catalogFilterAllSoulEffects"] [contenteditable]')
   ?.textContent==='Конфликтный черновик');
  await label.locator('.ui-content-inline-error').waitFor({state:'visible'});
  assert.equal(await picker.inputValue(),'attack');
  await draft.press('Escape');
  const dock=page.locator('#ownerDock');
  if(await dock.locator('[data-owner-collapse]').getAttribute('aria-expanded')==='false')
   await dock.locator('[data-owner-collapse]').click();
  await dock.locator('[data-owner-undo]').click();
  await page.waitForFunction(()=>document.querySelector('[data-catalog-filter="effect"] option[value="all"]')?.textContent==='Все эффекты');
  assert.equal(Object.hasOwn(values,key),false);
  assert.equal(await picker.inputValue(),'attack');
  assert.equal(await page.locator('[data-catalog-filter="slot"]').inputValue(),'weapon');
  assert.deepEqual(writes.map(row=>row.path),['/api/admin/override','/api/admin/override','/api/admin/reset']);
  if(artifacts)await page.screenshot({path:join(artifacts,'owner-copy-cas-undo.png')});
  await dock.locator('[data-owner-collapse]').click();
  // Updating the effective catalog must refresh both a selected article and
  // its list facts, without replacing the filter controls or clearing choices.
  await page.locator('.wiki-categories [data-wiki-chapter="monster"]').click();
  const minimum=page.locator('[data-catalog-filter="minLevel"]');
  const maximum=page.locator('[data-catalog-filter="maxLevel"]');
  await minimum.fill('10');await maximum.fill('20');
  await page.locator('.wiki-list [data-wiki-record="600"]').click();
  const level=page.locator('.wiki-monster-stat').filter({has:page.locator('[data-owner-interface-key="statLevel"]')}).locator('strong');
  const editLevel=async value=>{
   await level.dblclick();
   const number=page.locator('.wiki-monster-stat input[type="number"]');
   await number.fill(value);await number.press('Enter');
   await page.waitForFunction(value=>[...document.querySelectorAll('.wiki-monster-stat')]
    .find(node=>node.querySelector('[data-owner-interface-key="statLevel"]'))?.querySelector('strong')?.textContent===value,value);
  };
  await editLevel('19');
  await page.waitForFunction(()=>document.querySelector('.wiki-list [data-wiki-record="600"] .wiki-catalog-meta')?.textContent.includes('19'));
  assert.equal(await minimum.inputValue(),'10');assert.equal(await maximum.inputValue(),'20');
  await editLevel('35');
  assert.equal(await page.locator('.wiki-list [data-wiki-record="600"]').count(),0,
   'An updated record outside the chosen range leaves the filtered list');
  assert.equal(await minimum.inputValue(),'10');assert.equal(await maximum.inputValue(),'20');
  assert.ok(await page.locator('.wiki-page h3').isVisible(),'The edited article stays selected');
  await dock.locator('[data-owner-collapse]').click();
  await dock.locator('[data-owner-undo]').click();
  await page.waitForFunction(()=>document.querySelector('.wiki-list [data-wiki-record="600"] .wiki-catalog-meta')?.textContent.includes('19'));
  await dock.locator('[data-owner-collapse]').click();
  if(artifacts)await page.screenshot({path:join(artifacts,'owner-effective-metadata.png')});
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
