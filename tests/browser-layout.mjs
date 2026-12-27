import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';

export async function runLayoutAudit(browser,base){
 const sizes=[[1366,768],[1920,1080],[2560,1440],[3840,2160],[390,844]];
 const rows=[];
 await mkdir('artifacts/layout',{recursive:true});
 await runCompactHomeLayoutAudit(browser,base,rows);
 for(const [width,height] of sizes){
  const context=await browser.newContext({viewport:{width,height},
   deviceScaleFactor:1,isMobile:width<500,hasTouch:width<500});
  await context.route('**/*',route=>
   route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage();
  const runtime=[];
  page.on('pageerror',error=>runtime.push(error.message));
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#raceGrid')?.children.length>0,
    null,{timeout:20000});
   await page.waitForFunction(()=>/^Version: 0\.\d+\.0$/.test(
    document.querySelector('#siteVersion')?.textContent||''),null,{timeout:20000});
   const release=await page.locator('meta[name="ps-studio-release"]').getAttribute('content');
   const expectedVersion='Version: 0.'+Number(release.split('.')[3])+'.0';
   assert.equal(await page.locator('#siteVersion').innerText(),expectedVersion,
    width+'px: footer must follow the version of this page');
   const geometry=await page.evaluate(()=>{
    const rect=selector=>{
     const element=document.querySelector(selector);
     if(!element)return null;
     const r=element.getBoundingClientRect();
     return{x:r.x,y:r.y,width:r.width,height:r.height,
      right:r.right,bottom:r.bottom};
    };
    const railSlots=[...document.querySelectorAll(
     '.workspace .equipment-rail .equipment-slot:not(.equipped)')]
     .map(slot=>{
      const glyph=slot.querySelector(':scope > .slot-glyph');
      const caption=slot.querySelector(':scope > small');
      if(!glyph||!caption)return null;
      const tile=slot.getBoundingClientRect();
      const icon=glyph.getBoundingClientRect();
      const label=caption.getBoundingClientRect();
      const middle=r=>r.left+r.width/2;
      return{slot:slot.dataset.slotIndex,name:caption.textContent,
       tileCenterX:middle(tile),glyphCenterX:middle(icon),
       labelCenterX:middle(label),tileCenterY:tile.top+tile.height/2,
       groupCenterY:(Math.min(icon.top,label.top)+Math.max(icon.bottom,label.bottom))/2,
       gap:label.top-icon.bottom,
       captionPosition:getComputedStyle(caption).position,
       clippedX:Math.max(0,caption.scrollWidth-caption.clientWidth),
       glyphInBounds:icon.left>=tile.left-1&&icon.right<=tile.right+1,
       labelInBounds:label.left>=tile.left-1&&label.right<=tile.right+1};
     }).filter(Boolean);
    return{
     railSlots,
     viewport:document.documentElement.clientWidth,
     fullWidth:Math.max(document.body.scrollWidth,document.documentElement.scrollWidth),
     catalogStatus:rect('#catalogStatus'),releaseTag:rect('#siteVersion'),
     workspace:rect('#workspace'),stage:rect('.workspace>.stage'),
     portrait:rect('.workspace>.stage .portrait-frame'),
     left:rect('.workspace>.left'),right:rect('.workspace>.right'),
     heroCursor:getComputedStyle(document.querySelector('#hero')).cursor,
     heroImage:getComputedStyle(document.querySelector('#hero')).objectFit
    };
   });
   const {stage,portrait,left,right,catalogStatus,releaseTag}=geometry;
   assert.ok(stage&&portrait&&left&&right,'Missing a primary editor column');
   assert.ok(catalogStatus&&releaseTag,'Footer catalog counts and release must exist');
   assert.ok(releaseTag.right<=geometry.viewport+1,
    width+'px: release label must stay inside the page');
   const sameRow=Math.abs(catalogStatus.y-releaseTag.y)<4;
   assert.ok(sameRow?catalogStatus.right<=releaseTag.x+2:
    catalogStatus.bottom<=releaseTag.y+2,
    width+'px: catalog counters must not overlap the release label');
   assert.ok(geometry.fullWidth-geometry.viewport<=12,
    width+'px: unexpected horizontal page overflow '+(geometry.fullWidth-geometry.viewport));
   assert.ok(portrait.width>=100&&portrait.height>=160,
    width+'px: unusably small portrait');
   assert.ok(portrait.x>=stage.x-5&&portrait.right<=stage.right+5,
    width+'px: portrait overflows the stage');
   assert.ok(Math.abs((portrait.x+portrait.width/2)-(stage.x+stage.width/2))<=
    Math.max(12,stage.width*.16),
    width+'px: portrait is no longer approximately centered in its main stage');
   assert.equal(geometry.heroCursor,'default',
    width+'px: pointer hand must not replace the portrait cursor');
   assert.equal(geometry.heroImage,'contain',
    width+'px: full race portrait should stay visible');
   assert.ok(geometry.railSlots.length>=6,
    width+'px: the hero appearance must render its empty slot rails');
   for(const tile of geometry.railSlots){
    const message=width+'px / slot '+tile.slot+' ('+tile.name+')';
    assert.equal(tile.captionPosition,'static',
     message+': caption must share the centered glyph flow');
    assert.ok(Math.abs(tile.glyphCenterX-tile.tileCenterX)<=1.5,
     message+': glyph must be horizontally centered');
    assert.ok(Math.abs(tile.labelCenterX-tile.tileCenterX)<=1.5,
     message+': caption must be horizontally centered');
    assert.ok(Math.abs(tile.groupCenterY-tile.tileCenterY)<=2,
     message+': glyph and caption must be vertically centered as one group');
    assert.ok(tile.gap>=-1&&tile.gap<=5,
     message+': caption must be under the glyph without overlap');
    assert.ok(tile.glyphInBounds&&tile.labelInBounds,
     message+': visual contents must stay inside the slot');
   }
   if(width>=1250){
    assert.ok(left.right<=stage.x+5&&stage.right<=right.x+5,
     width+'px: main panels overlap');
   }
   assert.deepEqual(runtime,[],width+'px: browser exception');
   rows.push({screen:width+'x'+height,...geometry});
   await page.screenshot({path:'artifacts/layout/'+width+'x'+height+'.jpg',
    type:'jpeg',quality:75,fullPage:true,animations:'disabled'});
   console.log('Layout audit passed '+width+'x'+height+
    ', hero '+Math.round(portrait.width)+'x'+Math.round(portrait.height));
  }finally{await context.close()}
 }
 await writeFile('artifacts/layout/geometry.json',JSON.stringify(rows,null,2)+'\n');
}

// The old empty-character screenshots only proved horizontal geometry. The
// reported regression needs a populated hero with the tallest live branch
// editor open, and checks the actual document and accessible panel contents.
export async function runCompactHomeLayoutAudit(browser,base,rows=[]){
 await mkdir('artifacts/layout',{recursive:true});
 const longRoles={
  ru:'Подробное авторское описание профессии для проверки свободного места, переноса строк и доступности кнопки выбора. '.repeat(3).trim(),
  en:'A longer authorial profession description checks available space, readable wrapping and the accessible Apply control. '.repeat(3).trim()
 };
 for(const value of Object.values(longRoles))assert.ok(value.length>300&&value.length<=360);
 // Localhost boots the archived catalog and deliberately skips public
 // /api/overrides. Install a verified, isolated editorial fixture through
 // the real reader; owner CAS is exercised by ui-content-inline instead.
 const roleDefaults={schema:1,release:'0.1.0',records:Object.entries(longRoles)
  .sort(([a],[b])=>a.localeCompare(b)).map(([field,value])=>({
   recordKey:'guideedit.book.origin.class-description-calamity',field,value
  }))};
 const roleDigest=createHash('sha256').update(JSON.stringify(roleDefaults)).digest('hex');
 Object.assign(roleDefaults,{sha256:roleDigest,snapshot:roleDefaults.release+'-'+roleDigest.slice(0,16)});
 const draft={race:1,gender:0,job:10,level:50,name:'Compact home regression',
  points:{archery:36,alchemy:8,assassin:0,trap:21,warding:5,riding:49},
  mastery:{archery:35},masteryFormat:2,masteryAuto:true,
  // Saved values are additions to the ELF/SCOUT base [3,5,7,6,6,7],
  // whereas the screenshot's inputs display [3,49,89,28,6,7].
  stats:{'Выносливость':0,'Сила':44,'Ловкость':82,'Сноровка':22,'Дух':0,'Интеллект':0},
  equipment:{0:{id:2422},2:{id:11084},3:{id:12021},4:{id:14008},
   5:{id:13032},6:{id:15012},11:{id:21004}},
  refinements:{'0:2422':3},gems:{'0:2422':{type:'physical',element:'ice'}},
  attributeBuffs:{priestEnabled:false}};
 for(const locale of ['ru','en']){
  const context=await browser.newContext({viewport:{width:1920,height:900},deviceScaleFactor:1});
  await context.addInitScript(({draft,locale})=>{
   if(sessionStorage.getItem('compact-home-seeded'))return;
   sessionStorage.setItem('compact-home-seeded','1');
   localStorage.setItem('ps-build-studio.v1',JSON.stringify(draft));
   localStorage.setItem('ps-build-lang',locale);
   sessionStorage.setItem('ps-studio-navigation.v2',JSON.stringify({
    origin:'stats',skillGroup:'tactics',expandedBranch:'archery',
    pathPage:'growth',groupTouched:true
   }));
  },{draft,locale});
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
   route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const current=()=>page.evaluate(()=>{
   const saved=JSON.parse(localStorage.getItem('ps-build-studio.v1'));
   return Object.fromEntries(['race','gender','job','level','points','mastery',
    'masteryFormat','masteryAuto','stats','equipment','souls','soulOwners',
    'refinements','gems','attributeBuffs','vitalsBuffs'].map(key=>[key,saved[key]]));
  });
  const budget=()=>page.locator('#budgetState [data-path-budget-row] strong')
   .evaluateAll(nodes=>nodes.map(node=>Number(node.textContent)));
  const fit=async label=>{
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const geometry=await page.evaluate(()=>{
    const rect=node=>{const r=node.getBoundingClientRect();return{
     top:r.top,left:r.left,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const isShown=node=>Boolean(node.getClientRects().length)&&getComputedStyle(node).visibility!=='hidden';
    const containers=['#workspace','.workspace>.left','.workspace>.stage',
     '.workspace>.right','.hero-actions','footer'];
    const panels=containers.map(selector=>({selector,...rect(document.querySelector(selector))}));
    const important=['#pathGrowthTab','#pathSkillsTab','#pathAutoMastery',
     '#pathResetPoints','#pathSkillSearch','#pathSkillStatus',
     '[data-branch-control="archery:potential-number"]',
     '[data-branch-control="archery:mastery-number"]',
     '#originTabs [data-origin-tab]','#originLevelNumber','#level',
     '#originStats .origin-stat-input','#originStats .stat-step-decrement',
     '#originStats .stat-step-increment','[data-race-preview]',
     '[data-race-gender]','#originRaceConfirm','#originPassives .origin-passive',
     '#classGrid button','.hero-actions button','#portraitBookOpen',
     '.equipment-rail .equipment-slot','#pathResetConfirm button'];
    const controls=important.flatMap(selector=>[...document.querySelectorAll(selector)]
     .filter(isShown).map(node=>{
      const box=rect(node),panel=rect(node.closest('.panel'));
      const center=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
      return{selector,...box,panelBottom:panel.bottom,panelTop:panel.top,
       hit:center===node||node.contains(center),fontSize:parseFloat(getComputedStyle(node).fontSize)};
     }));
    return{viewport:{width:innerWidth,height:innerHeight},
     fullHeight:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight),
     fullWidth:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),
     scrollY,rootOverflow:getComputedStyle(document.documentElement).overflowY,
     bodyOverflow:getComputedStyle(document.body).overflowY,
     panels,controls,origin: [...document.querySelectorAll('[data-origin-section]')]
      .filter(isShown).map(node=>({tab:node.dataset.originSection,scrollTop:node.scrollTop,
       overflow:node.scrollHeight-node.clientHeight})),
     portrait:rect(document.querySelector('.portrait-frame')),
     portraitImage:rect(document.querySelector('#hero')),
     bookEntry:rect(document.querySelector('#portraitBookOpen')),
     rails:[...document.querySelectorAll('.equipment-rail')].map(rail=>({
      side:rail.id,slots:[...rail.querySelectorAll('.equipment-slot')].map(node=>({
       slot:Number(node.dataset.slotIndex),...rect(node)
      }))
     })),
     heroFit:getComputedStyle(document.querySelector('#hero')).objectFit};
   });
   rows.push({screen:'compact-home-'+locale+'-'+label,...geometry});
   try{
    assert.ok(geometry.fullHeight<=geometry.viewport.height+1,
     `${locale}/${label}: home document overflows by ${geometry.fullHeight-geometry.viewport.height}px`);
    assert.ok(geometry.fullWidth<=geometry.viewport.width+1,
     `${locale}/${label}: home document must not overflow horizontally`);
    assert.ok(geometry.scrollY<=1,`${locale}/${label}: an interaction scrolled the whole home page`);
    for(const mode of [geometry.rootOverflow,geometry.bodyOverflow])assert.ok(!['hidden','clip'].includes(mode),
     `${locale}/${label}: hiding document overflow cannot stand in for fitting the controls`);
    for(const panel of geometry.panels)assert.ok(panel.top>=-1&&panel.bottom<=geometry.viewport.height+1,
     `${locale}/${label}: ${panel.selector} extends outside the viewport (${panel.bottom})`);
    for(const control of geometry.controls){
     assert.ok(control.top>=control.panelTop-1&&control.bottom<=control.panelBottom+1,
      `${locale}/${label}: ${control.selector} is outside its panel`);
     assert.ok(control.hit,`${locale}/${label}: ${control.selector} is clipped or covered`);
    }
    assert.equal(geometry.controls.filter(control=>
     control.selector==='.equipment-rail .equipment-slot').length,14,
     `${locale}/${label}: all fourteen actual equipment slots must remain visible`);
    for(const origin of geometry.origin){
     assert.ok(origin.overflow<=1,
      `${locale}/${label}: Origin ${origin.tab} requires ${origin.overflow}px local scroll`);
     assert.equal(origin.scrollTop,0,`${locale}/${label}: Origin must not retain hidden scroll`);
     if(origin.tab==='stats'){
      assert.equal(geometry.controls.filter(control=>
       control.selector==='#originStats .origin-stat-input').length,6);
      assert.equal(geometry.controls.filter(control=>
       /#originStats \.stat-step-(decrement|increment)/.test(control.selector)).length,12);
     }
     if(origin.tab==='race')assert.equal(geometry.controls.filter(control=>
      control.selector==='[data-race-preview]').length,6);
    }
    assert.ok(geometry.portrait.height>=300&&geometry.portrait.width>=300,
     `${locale}/${label}: fit must preserve a useful portrait size`);
    assert.equal(geometry.heroFit,'contain');
    const left=geometry.panels.find(panel=>panel.selector==='.workspace>.left');
    const right=geometry.panels.find(panel=>panel.selector==='.workspace>.right');
    assert.ok(Math.abs(left.width-right.width)<=1,
     `${locale}/${label}: equally sized side panels must preserve the viewport's visual centre`);
    assert.ok(Math.abs(geometry.portrait.left+geometry.portrait.width/2-geometry.viewport.width/2)<=1,
     `${locale}/${label}: the hero must be centred in the whole viewport`);
    assert.ok(geometry.bookEntry.height>=20&&geometry.bookEntry.height<=21,
     `${locale}/${label}: the Hero Book caption must stay a thin 20–21px strip`);
    assert.ok(Math.abs(geometry.bookEntry.top-geometry.portraitImage.bottom)<=1,
     `${locale}/${label}: the image and Book caption must share one continuous frame`);
    assert.ok(Math.abs(geometry.bookEntry.width-geometry.portraitImage.width)<=1);
    assert.deepEqual(Object.fromEntries(geometry.rails.map(rail=>
     [rail.side,rail.slots.map(slot=>slot.slot)])),{
      railLeft:[0,2,3,4,5,6],railRight:[1,7,8,9,10,11,12,13]
     },`${locale}/${label}: preserve the six left and eight right slots in their original order`);
    for(const rail of geometry.rails)for(const slot of rail.slots){
     assert.ok(slot.width<=60&&slot.height<=60,
      `${locale}/${label}: equipment must keep the original compact tiles`);
     assert.ok(rail.side==='railLeft'?slot.right<=geometry.portrait.left:
      slot.left>=geometry.portrait.right,
      `${locale}/${label}: equipment tiles must remain beside the portrait`);
    }
   }catch(error){
    await page.screenshot({path:`artifacts/layout/compact-home-${locale}-failure.jpg`,
     type:'jpeg',quality:80,fullPage:true,animations:'disabled'});
    await writeFile('artifacts/layout/compact-home-failure.json',JSON.stringify(rows,null,2)+'\n');
    throw error;
   }
  };
  const openArchery=async()=>{
   const group=page.locator('[data-path-group="tactics"]');
   if(await group.getAttribute('aria-expanded')!=='true')await group.click();
   const branch=page.locator('[data-path-branch="archery"]');
   if(await branch.getAttribute('aria-expanded')!=='true')await branch.click();
  };
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   assert.equal(await page.evaluate(payload=>
    window.PandoraEditorialDefaults.installVerified(payload,payload.snapshot),roleDefaults),true,
    'Long role text must reach the real verified editorial reader before measuring its layout');
   await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
   assert.equal(await page.locator('html').getAttribute('lang'),locale);
   await openArchery();
   const invested=page.locator('[data-branch-control="archery:potential-number"]');
   const trained=page.locator('[data-branch-control="archery:mastery-number"]');
   assert.equal(await invested.inputValue(),'36');
   assert.equal(await trained.inputValue(),'41');
   assert.deepEqual(await budget(),[0,119,119]);
   assert.deepEqual(await page.locator('#originStats .origin-stat-input')
    .evaluateAll(nodes=>nodes.map(node=>Number(node.value))),[3,49,89,28,6,7]);
   assert.deepEqual((await page.locator('#originStatSummary').innerText()).match(/\d+/g).map(Number),
    [72,504,432],'The screenshot fixture must retain a valid attribute allocation');
   await fit('900-initial-expanded');
   const initialGroups=await page.locator('#skillBranches').evaluate(host=>{
    const box=host.getBoundingClientRect();return{
     overflow:host.scrollHeight-host.clientHeight,scrollTop:host.scrollTop,
     heads:[...host.querySelectorAll('[data-path-group]')].map(node=>{
      const r=node.getBoundingClientRect();return{id:node.dataset.pathGroup,
       inside:r.top>=box.top-1&&r.bottom<=box.bottom+1};
     })};
   });
   assert.ok(initialGroups.overflow<=1,
    locale+': the default 900px automatic-mastery view must show every group without scrolling ('+
     initialGroups.overflow+'px overflow)');
   assert.equal(initialGroups.scrollTop,0);
   assert.equal(initialGroups.heads.length,5);
   assert.ok(initialGroups.heads.every(group=>group.inside),
    locale+': every initial group heading must be completely visible');

   // Both parts of the shared portrait entry open the existing Book. The
   // original slot auto flow remains empty→choose / equipped→details.
   const appearanceBefore=await current();
   const opener=page.locator('#portraitBookOpen'),hero=page.locator('#hero');
   assert.equal(await opener.innerText(),locale==='en'?'Hero Book':'Книга героя');
   assert.equal(await page.locator('#jumpEquipment').count(),0,
    'The retired extra item action must be absent, not merely hidden');
   const frame=page.locator('.portrait-frame');
   const framePaint=()=>frame.evaluate(node=>{
    const css=getComputedStyle(node),image=getComputedStyle(node.querySelector('#hero'));
    return [css.borderColor,css.boxShadow,image.filter,image.opacity];
   });
   await page.mouse.move(1,1);
   const labelPaint=()=>opener.evaluate(node=>{
    const css=getComputedStyle(node);return [css.color,css.boxShadow,css.borderTopColor];
   });
   const idlePaint=await framePaint(),idleLabel=await labelPaint();
   await hero.hover();
   // The former workbench tooltip was delayed by 350 ms.
   await page.waitForTimeout(450);
   assert.deepEqual(await framePaint(),idlePaint,locale+': pointer hover must keep the original frame and artwork');
   const hoverLabel=await labelPaint();
   assert.notEqual(hoverLabel[0],idleLabel[0]);
   assert.notEqual(hoverLabel[1],idleLabel[1],'Hover must light up the caption strip as well as the text');
   assert.notEqual(hoverLabel[2],idleLabel[2]);
   assert.equal(await page.locator('#stage-guide-tooltip:visible').count(),0);
   for(const attr of ['title','data-guide-hint','aria-description'])
    assert.equal(await hero.getAttribute(attr),null,locale+' portrait '+attr);
   assert.ok((await hero.getAttribute('aria-label'))?.trim());
   assert.equal(await frame.locator('.chronicle-cover:visible').count(),1);
   const binding=frame.locator('canvas.stage-book-binding');
   await page.emulateMedia({reducedMotion:'no-preference'});
   for(const target of [opener,hero]){
    // Observe at the end of the actual click, independently of CI frame rate.
    await target.evaluate(node=>node.addEventListener('click',()=>{
     const frame=node.closest('.portrait-frame'),layer=frame.querySelector('.stage-book-binding');
     const lid=frame.querySelector('.stage-book-lid');
     window.bindingProbe=layer&&[layer.width===frame.clientWidth,layer.height===frame.clientHeight,
      layer.getAttribute('aria-hidden'),lid?.getAttribute('aria-hidden'),
      Boolean(lid?.querySelector('canvas')?.width),getComputedStyle(lid).pointerEvents];
    },{once:true}));
    await target.click();
    assert.deepEqual(await page.evaluate(()=>window.bindingProbe),[true,true,'true','true',true,'none']);
    await page.locator('#stageAttributes .stage-book-page').waitFor({state:'visible',timeout:15000});
    assert.equal(await opener.isHidden(),true,'An open Book must hide its portrait caption');
    assert.equal(await hero.getAttribute('aria-expanded'),'true');
    if(target===opener){
     await binding.waitFor({state:'detached',timeout:3000});
     assert.equal(await frame.locator('.stage-book-lid').count(),0);
     const spread=await frame.evaluate(node=>{
      const rect=sel=>document.querySelector(sel).getBoundingClientRect();
      const bounds=node.getBoundingClientRect(),nav=rect('.stage-attribute-tabs'),panel=rect('#stageBookPanel');
      return {
       profile:node.querySelector('.chronicle-oval img').src===node.querySelector('#hero').src,
       ornaments:node.querySelectorAll('.chronicle-flourish svg').length,
       chapters:node.querySelectorAll('.stage-attribute-tabs [data-book-page]').length,
       spread:nav.right<panel.left&&panel.width>350&&panel.right<bounds.right,
       tabsFit:node.querySelector('.stage-attribute-tabs').scrollHeight<=nav.height+1,
       centered:Math.abs(bounds.left+bounds.width/2-innerWidth/2)<=1,
       slots:rect('#railLeft .equipment-slot').right<=bounds.left&&rect('#railRight .equipment-slot').left>=bounds.right,
       fits:document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth
      };
     });
     assert.deepEqual(spread,{profile:true,ornaments:2,chapters:6,spread:true,tabsFit:true,
      centered:true,slots:true,fits:true},locale+' Chronicle at 1920 × 900');
     await page.evaluate(()=>document.addEventListener('keydown',()=>{
      const layer=document.querySelector('canvas.stage-book-return');
      window.returnProbe=layer&&[layer.width===layer.parentElement.clientWidth,layer.getAttribute('aria-hidden')];
     },{once:true}));
    }
    await page.keyboard.press('Escape');
    if(target===opener)assert.deepEqual(await page.evaluate(()=>window.returnProbe),[true,'true']);
    assert.equal(await binding.count(),0,'Esc must cancel any remaining page turn');
    await page.locator('#stageAttributes').waitFor({state:'hidden'});
    assert.equal(await opener.isVisible(),true);
    assert.equal(await opener.getAttribute('aria-expanded'),'false');
    assert.equal(await target.evaluate(node=>document.activeElement===node),true,
     'Closing the Book must restore focus to the control that opened it');
   }
   // Interrupt at a deterministic intermediate frame, independent of CI
   // frame rate. A new turn must never inherit a moving rail or stale lid.
   const interrupt=await hero.evaluate(node=>{
    const loader=window.PandoraHeroBookLoader,frame=node.closest('.portrait-frame');
    const stage=frame.parentElement,rails=[...stage.querySelectorAll('.equipment-rail')];
    const opener=frame.querySelector('#portraitBookOpen');
    loader.stopBinding();
    const raf=window.requestAnimationFrame;
    let step;
    try{
     window.requestAnimationFrame=fn=>{step=fn;return 0};
     loader.playBinding(node,opener,'');
     frame.classList.add('attributes');
     step(1000);
     for(let i=1;i<=9;i++)step(1000+i*20);
     const lid=frame.querySelector('.stage-book-lid');
     const moving=lid?.style.transform.includes('rotateY(')&&
      parseFloat(rails[0].style.translate)>0&&parseFloat(rails[1].style.translate)<0&&
      !stage.style.getPropertyValue('--book-inset');
     const progress=loader.stopBinding();
     const clean=!frame.style.clipPath&&rails.every(rail=>!rail.style.translate)&&
      !frame.querySelector('.stage-book-lid,.stage-book-binding,.stage-book-return');
     return [moving,progress>0&&progress<1,clean];
    }finally{
     window.requestAnimationFrame=raf;
     loader.stopBinding();
     frame.classList.remove('attributes');
    }
   });
   assert.deepEqual(interrupt,[true,true,true]);
   await page.emulateMedia({reducedMotion:'reduce'});
   await hero.focus();
   await page.keyboard.press('Enter');
   assert.equal(await frame.locator('.stage-book-binding,.stage-book-lid').count(),0,'Reduced motion skips the entire binding');
   await page.locator('#stageAttributes .stage-book-page').waitFor({state:'visible'});
   await page.keyboard.press('Escape');
   assert.equal(await frame.locator('.stage-book-return').count(),0,'Reduced motion skips closing too');
   assert.equal(await hero.evaluate(node=>document.activeElement===node),true);
   await page.emulateMedia({reducedMotion:'no-preference'});
   await opener.press('Space');
   await page.locator('#stageAttributes .stage-book-page').waitFor({state:'visible'});
   await page.keyboard.press('Escape');
   assert.equal(await opener.evaluate(node=>document.activeElement===node),true);
   for(const [slot,view] of [[1,'choose'],[0,'details']]){
    await page.locator(`.equipment-rail [data-slot-index="${slot}"]`).click();
    await page.locator('#stagePicker').waitFor({state:'visible'});
    assert.equal(await page.locator('#stagePicker').getAttribute('data-view'),view);
    assert.equal(await opener.isHidden(),true,'An open item picker must hide the Book caption');
    assert.equal(await page.locator('#stageAttributes').isHidden(),true);
    // Hovering equipped gear can give its preview first use of Escape.
    // Close via the picker itself, then check focus on the rebuilt rail.
    await page.locator('#stagePicker .stage-picker-head>button:last-child').click();
    await page.locator('#stagePicker').waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>document.activeElement?.dataset.slotIndex),String(slot));
    assert.equal(await opener.isVisible(),true);
   }
   const weapon=page.locator('.equipment-rail [data-slot-index="0"]');
   assert.equal(await weapon.locator('.stage-enhance').innerText(),'+3');
   assert.equal(await weapon.locator('.stage-sockets').count(),1,
    'The equipped weapon keeps its actual Soul-capacity marker');
   await weapon.click({button:'right'});
   await page.locator('[data-gear-context-action="properties"]').waitFor({state:'visible'});
   await page.keyboard.press('Escape');
   assert.deepEqual(await current(),appearanceBefore,
    'Book and equipment navigation must preserve the complete saved hero');
   await fit('900-appearance-navigation');

   // The branch list is now the scroll container. A focused milestone must
   // escape that clipping ancestor, stay in the viewport, and clean up when
   // the user dismisses it or replaces the owning branch.
   const notch=page.locator('.inline-branch-editor .path-unlock-notch').first();
   await notch.focus();
   const floating=page.locator('body>.path-milestone-floating');
   await floating.waitFor({state:'visible',timeout:3000});
   const tip=await floating.evaluate(node=>{
    const r=node.getBoundingClientRect();return{left:r.left,top:r.top,
     right:r.right,bottom:r.bottom,width:r.width,height:r.height,
     viewportWidth:innerWidth,viewportHeight:innerHeight};
   });
   assert.ok(tip.width>100&&tip.height>30&&tip.left>=0&&tip.top>=0&&
    tip.right<=tip.viewportWidth&&tip.bottom<=tip.viewportHeight,
    locale+': milestone preview must remain readable inside the viewport');
   await page.keyboard.press('Escape');
   await floating.waitFor({state:'detached'});
   assert.equal(await notch.locator('.path-milestone-tooltip').isHidden(),true,
    locale+': Escape must not reopen the nested tooltip through :focus styling');
   await notch.evaluate(node=>node.blur());
   await notch.focus();
   await floating.waitFor({state:'visible'});
   // Programmatic activation intentionally leaves focus on the departing
   // notch, proving cleanup does not rely only on a pointer-induced blur.
   await page.locator('[data-path-group="melee"]').evaluate(node=>node.click());
   await floating.waitFor({state:'detached'});
   await openArchery();

   // Real minus/plus interactions must preserve the branch budget and leave
   // focus/controls available; CSS-only success with a clipped input is not enough.
   const pointGroup=page.locator('.path-point-group:not(.path-point-mastery)');
   await pointGroup.locator('.path-point-decrement').click();
   assert.equal(await invested.inputValue(),'35');
   assert.deepEqual(await budget(),[1,118,119]);
   await pointGroup.locator('.path-point-increment').click();
   assert.equal(await invested.inputValue(),'36');
   assert.deepEqual(await budget(),[0,119,119]);
   const baseline=await current();
   const vitals=await page.locator('#originHp,#originMp').allTextContents();
   await page.locator('#pathResetPoints').click();
   await page.locator('#pathResetConfirm').waitFor({state:'visible'});
   await invested.scrollIntoViewIfNeeded();
   await fit('900-reset-confirmation');
   await page.locator('#pathResetConfirm .path-reset-cancel').click();
   assert.deepEqual(await current(),baseline,'Cancelling reset must preserve the populated hero');
   await page.locator('#pathAutoMastery').uncheck();
   assert.equal(await trained.isEnabled(),true);
   assert.equal(await trained.inputValue(),'35');
   await page.locator('.path-point-mastery .path-point-decrement').click();
   assert.equal(await trained.inputValue(),'34');
   assert.deepEqual(await budget(),[0,119,119]);
   await page.locator('.path-point-mastery .path-point-increment').click();
   assert.equal(await trained.inputValue(),'35');
   await fit('900-manual-mastery');

   // One editor, all groups and both mastery modes at the smallest Full HD
   // content height. Browser chrome consumes the rest of the physical screen.
   for(const height of [850,900,930,1080]){
    await page.setViewportSize({width:1920,height});
    await openArchery();
    await fit(height+'-manual');
    await page.locator('#pathAutoMastery').check();
    assert.equal(await trained.inputValue(),'41');
    await fit(height+'-automatic');
    await page.locator('#pathAutoMastery').uncheck();
    assert.equal(await trained.inputValue(),'35');
   }
   await page.setViewportSize({width:1920,height:900});
   for(const group of ['melee','tactics','prayer','magic','special']){
    const target=page.locator('[data-path-group="'+group+'"]');
    if(await target.getAttribute('aria-expanded')!=='true')await target.click();
    const branch=page.locator('#skillBranches .branch-row:not(:disabled)').first();
    if(await branch.count()&&await branch.getAttribute('aria-expanded')!=='true')await branch.click();
    await fit('900-group-'+group);
   }
   await openArchery();
   // The optional milestone list may scroll locally, but reset and the
   // growth/skills tabs remain in the viewport. No root clipping is allowed.
   const milestone=page.locator('.inline-branch-editor details');
   if(await milestone.count()){
    await milestone.locator('summary').click();
    await page.locator('[data-branch-control="archery:potential-number"]').scrollIntoViewIfNeeded();
    await fit('900-expanded-milestones');
    await milestone.locator('summary').click();
   }
   for(const height of [850,900]){
    await page.setViewportSize({width:1920,height});
    for(const tab of ['race','class','stats']){
     await page.locator('[data-origin-tab="'+tab+'"]').click();
     await fit(height+'-origin-'+tab);
     if(tab==='class'){
      const before=await current();
      assert.equal(await page.locator('[data-class-root]').count(),4);
      assert.equal(await page.locator('[data-class-preview]').count(),7);
      await page.locator('[data-class-root="MAGE"]').click();
      await page.locator('[data-class-preview="CALAMITY"]').click();
      await page.waitForFunction(expected=>document.querySelector('.origin-class-description')?.textContent===expected,
       longRoles[locale],{timeout:15000});
      await fit(height+'-profession-long-description');
      const description=page.locator('.origin-class-description');
      assert.equal(await description.evaluate(node=>node.scrollWidth<=node.clientWidth),true,
       locale+': a complete long owner description wraps within the preview');
      const textAccess=await description.evaluate(node=>{
       node.scrollTop=node.scrollHeight;
       return{overflow:node.scrollHeight-node.clientHeight,end:node.scrollTop,
        mode:getComputedStyle(node).overflowY};
      });
      if(textAccess.overflow>1){
       assert.ok(['auto','scroll'].includes(textAccess.mode),locale+': long text remains scrollable, not clipped');
       assert.ok(textAccess.end>=textAccess.overflow-1,locale+': the end of the complete description remains reachable');
       await fit(height+'-profession-description-end');
      }
      await description.evaluate(node=>{node.scrollTop=0});
      assert.deepEqual(await current(),before,'Browsing a long profession description is read-only');
      await page.locator('[data-class-root="SCOUT"]').click();
      await page.locator('[data-class-preview="PREDATOR"]').click();
      await fit(height+'-profession-restored');
     }
     await page.screenshot({path:`artifacts/layout/clear-origin-${locale}-${height}-${tab}.png`,
      fullPage:false,animations:'disabled'});
    }
   }
   await page.locator('#pathSkillsTab').click();
   await page.locator('#pathSkillGallery .path-skill-card').first().waitFor({state:'visible'});
   await fit('900-skills-list');
   await page.locator('#pathSkillGallery .path-skill-card').first().click();
   await page.locator('#pathSkillDetails').waitFor({state:'visible'});
   await fit('900-skills-detail');
   const skillsPage=page.locator('#pathSkillsPage'),gallery=page.locator('#pathSkillGallery');
   const more=gallery.locator('.path-show-more');
   assert.equal(await more.count(),1,'The populated class has another page of skills');
   const selectedBefore=await gallery.getAttribute('data-selected-skill-id');
   const countBefore=await gallery.locator('.path-skill-card').count();
   await more.scrollIntoViewIfNeeded();
   const scrollBefore=await skillsPage.evaluate(node=>node.scrollTop);
   assert.ok(scrollBefore>0,'Show more must exercise the actual skills-page scroller');
   await more.click();
   assert.ok(await gallery.locator('.path-skill-card').count()>countBefore);
   assert.equal(await gallery.getAttribute('data-selected-skill-id'),selectedBefore);
   assert.ok(Math.abs(await skillsPage.evaluate(node=>node.scrollTop)-scrollBefore)<=1,
    locale+': expanding the same skill list must preserve its scroll position');
   await gallery.locator('.path-skill-card').last().click();
   await page.waitForFunction(()=>document.querySelector('#pathSkillsPage').scrollTop<=1);
   assert.notEqual(await gallery.getAttribute('data-selected-skill-id'),selectedBefore);
   await fit('900-new-skill-revealed');
   await page.locator('#pathGrowthTab').click();
   await openArchery();
   assert.equal(await invested.inputValue(),'36');
   assert.equal(await trained.inputValue(),'35');
   await page.locator('#pathAutoMastery').check();
   assert.deepEqual(await current(),baseline,
    locale+': navigation, resizing and restored controls must preserve the actual saved hero');
   assert.deepEqual(await page.locator('#originHp,#originMp').allTextContents(),vitals,
    locale+': resizing and navigation must preserve calculated HP/MP');
   await fit('900-final');
   await page.screenshot({path:`artifacts/layout/compact-home-${locale}-1920x900.jpg`,
    type:'jpeg',quality:85,fullPage:false,animations:'disabled'});
   // The wide reader has extra pointer controls. They must not interrupt
   // native keyboard navigation between the priest's numeric fields.
   await hero.click();
   await page.locator('#stageAttributes [data-book-page="buffs"]').click();
   await page.locator('[data-book-setting="priestEnabled"]').check();
   const spirit=page.locator('[data-book-setting="priestSpi"]');
   await spirit.press('Tab');
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.bookSetting),'priestBlessing');
   await page.keyboard.press('Shift+Tab');
   assert.equal(await spirit.evaluate(node=>document.activeElement===node),true);
   const steps=page.locator('.chronicle-field:has([data-book-setting="priestSpi"]) .chronicle-step');
   const before=Number(await spirit.inputValue());
   await steps.last().click();
   assert.equal(Number(await spirit.inputValue()),before+1);
   await steps.first().click();
   assert.equal(Number(await spirit.inputValue()),before);
   assert.deepEqual(errors,[],locale+': populated home browser exceptions');
   console.log(`Compact home layout passed ${locale}: populated Predator50, 1920x850/900/930/1080, `+
    'all groups/origin tabs, manual/auto mastery, floating milestones, skill scrolling and preserved draft');
  }finally{await context.close()}
 }
}
