import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Replays reported player failures with an OPEN Hero Book, offline OS data and
// the real browser editor. No account login or production D1 writes.
export async function runHeroBookLiveRecalcSmoke(browser,base){
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 const saved={race:1,gender:0,job:8,level:45,name:'Live Hero Book regression',
  stats:{'Сноровка':3},points:{archery:50,alchemy:26},
  masteryAuto:false,masteryFormat:2,mastery:{archery:55,alchemy:30},
  equipment:{},souls:{},refinements:{},gems:{},
  vitalsBuffs:{guildHp:0,guildMp:0},attributeBuffs:{guildAll:0,priestEnabled:false}};
 await context.addInitScript(({saved})=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify(saved));
  sessionStorage.setItem('ps-studio-navigation.v2',JSON.stringify({
   origin:'stats',skillGroup:'tactics',groupTouched:true,expandedBranch:'alchemy'
  }));
 },{saved});
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  // Wait until the mandatory D1 modal actually releases native inert.
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>
   document.querySelector('#catalogStatus')?.textContent?.includes('навыков') &&
   document.querySelector('#originStats .origin-stat-input')?.value,
   null,{timeout:25000});
  const dex=page.locator('#originStats .origin-stat-input').nth(3);
  assert.equal(await dex.inputValue(),'9');
  const book=page.locator('#stageAttributes');
  await page.locator('#hero').click();
  await book.waitFor({state:'visible'});
  const result=label=>page.locator('#stageBookPanel .stage-result-tile').filter({hasText:label}).locator('strong');
  const numeric=async label=>Number((await result(label).innerText()).replace(/[^\d.-]/g,''));
  assert.equal(await numeric('Шанс крита'),1);
  const chapter=page.locator('#stageAttributes [data-book-page="summary"]');
  assert.equal(await chapter.getAttribute('aria-selected'),'true');
  // Four accessible results sections start OPEN and may be collapsed
  // independently with native keyboard disclosure; no duplicate intro.
  const groups=page.locator('#stageBookPanel details.stage-result-section');
  assert.equal(await groups.count(),4);
  assert.equal(await page.locator('#stageBookPanel .stage-result-intro').count(),0);
  for(let i=0;i<4;i++)assert.equal(await groups.nth(i).getAttribute('open'),'');
  const first=groups.first();
  await first.locator('summary').click();
  assert.equal(await first.getAttribute('open'),null);
  assert.equal(await groups.nth(1).getAttribute('open'),'');
  await first.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await first.getAttribute('open'),'');
  // Change a stat while a section is collapsed: the Book rerenders
  // totals, but remembers the user's chosen disclosure state.
  await groups.nth(2).locator('summary').click();
  assert.equal(await groups.nth(2).getAttribute('open'),null);

  // Spy on the real calculator without changing its return values. Previously
  // Origin and the open Book independently repeated the full base() pass.
  await page.evaluate(()=>{
   const calc=window.PandoraOSCalculator;
   window.__psCalculationCalls=0;
   window.PandoraOSCalculator={...calc,base:(...args)=>{
    window.__psCalculationCalls++;return calc.base(...args);
   }};
  });
  await dex.fill('10');await dex.press('Tab');
  assert.ok((await page.evaluate(()=>window.__psCalculationCalls))<=2,
   'Editing one stat must not run the same combat calculator again just for the Book');
  assert.equal(await numeric('Шанс крита'),2,'10 DEX did not update OPEN Book');
  assert.equal(await groups.nth(2).getAttribute('open'),null,
   'Results accordion should retain collapse during live character calculation');
  await groups.nth(2).locator('summary').click();
  assert.equal(await groups.nth(2).getAttribute('open'),'');
  await dex.fill('20');await dex.press('Tab');
  assert.equal(await numeric('Шанс крита'),3,'20 DEX did not update OPEN Book');
  assert.equal(await chapter.getAttribute('aria-selected'),'true','Book chapter changed on stat update');

  // The Archer passive reads the COMBINED green Tactics, not the blue bars.
  const accuracy85=await numeric('Точность');
  const alchemy=page.locator('[data-branch-control="alchemy:mastery-number"]');
  await alchemy.waitFor({state:'visible'});
  assert.equal(await alchemy.inputValue(),'30');
  await alchemy.fill('10');await alchemy.press('Tab');
  const accuracy65=await numeric('Точность');
  assert.equal(accuracy85-accuracy65,2,'85→65 Tactics did not update accuracy live');

  // Auto-mastering and resetting points use the same live calculation path.
  await page.locator('#pathAutoMastery').check();
  const accuracyAuto=await numeric('Точность');
  // Auto also trains SCOUT's 3 Assassin + 3 Warding starting points.
  assert.equal(accuracyAuto-accuracy85,1);
  await page.locator('#pathAutoMastery').uncheck();
  assert.equal(await numeric('Точность'),accuracy65);
  await page.locator('#pathAutoMastery').check();
  const slider=page.locator('[data-branch-control="alchemy:potential-range"]');
  await slider.evaluate(node=>{
   node.value='10';node.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.equal(await numeric('Точность'),accuracy65+1,
   'Dragging allocated points with auto mastery must recalculate live');
  assert.equal(await book.isVisible(),true);
  // A whole-site rerender previously rendered the same open Book three times
  // (stage picker, explicit Book call, and Origin vitals). Bound this cost.
  await page.evaluate(()=>{
   const book=window.PandoraStageAttributes;
   window.__psBookRenderCalls=0;
   window.PandoraStageAttributes={...book,render:(...args)=>{
    window.__psBookRenderCalls++;return book.render(...args);
   }};
  });
  await page.locator('#level').evaluate(node=>{
   node.value='46';node.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.ok((await page.evaluate(()=>window.__psBookRenderCalls))<=2,
   'A full redraw must not mount the already-open Hero Book three times');
  assert.equal(await book.isVisible(),true);
  assert.equal(await chapter.getAttribute('aria-selected'),'true');
  // Real RU/EN rendering contract for owner-editable Buff chapter headings.
  // These guide labels must receive independent RU/EN defaults even when no
  // D1 override has been saved. No production owner session is needed.
  await page.locator('#locale [data-locale="en"]').click();
  await page.locator('#stageAttributes [data-book-page="buffs"]').click();
  const guild=page.locator('#stageBookPanel [data-book-section="guild"]');
  assert.equal(await guild.getAttribute('open'),null,'Guild starts closed');
  await guild.locator('summary').click();
  const authored=key=>page.locator('#stageBookPanel [data-guide-key="'+key+'"]');
  for(const [key,text] of [
   ['buffs.section.0','Priest buffs'],['buffs.guild','Guild'],
   ['buffs.section.honor','Honor'],
   ['buffs.honor','passive skill'],
   ['buffs.section.self','Self buffs'],['buffs.section.party','Ally buffs'],
   ['buffs.setting.guildHp','Physical'],
   ['buffs.setting.guildMp','Spirit'],
   ['buffs.setting.guildAll','Combat'],
   ['buffs.setting.guildLifeRecovery','Physical Recovery']
  ])assert.equal(await authored(key).innerText(),text,'EN '+key);
  await page.locator('#locale [data-locale="ru"]').click();
  for(const [key,text] of [
   ['buffs.section.0','Усиления жреца'],['buffs.guild','Гильдия'],
   ['buffs.section.honor','Честь'],
   ['buffs.honor','пассивное умение'],
   ['buffs.section.self','Личные умения'],['buffs.section.party','Усиления от союзников'],
   ['buffs.setting.guildHp','Сила гильдии'],
   ['buffs.setting.guildAll','Магистр битвы']
  ])assert.equal(await authored(key).innerText(),text,'RU '+key);
  // The old hidden Origin form is retired. The live Hero Book must remain
  // the single interaction point for guild bonuses and local draft storage.
  assert.equal(await page.locator('#legacyBuffControls').count(),0);
  assert.equal(await page.locator('#originGuildHp').count(),0);
  const guildHpField=page.locator('#stageBookPanel [data-book-setting="guildHp"]');
  const hpBefore=Number(await page.locator('#originHp').innerText());
  await guildHpField.selectOption('1');
  await page.waitForFunction(()=>
   JSON.parse(localStorage.getItem('ps-build-studio.v1')||'{}').vitalsBuffs?.guildHp===1,
   null,{timeout:10000});
  assert.equal(await page.locator('#stageBookPanel [data-book-setting="guildHp"]').inputValue(),'1',
   'Book must retain the chosen manual guild buff');
  const hpAfter=Number(await page.locator('#originHp').innerText());
  assert.ok(hpAfter>hpBefore,
   'The Hero Book buff must recalculate real HP without any ghost Origin controls');
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  assert.equal(await page.locator('#stageBookPanel [data-book-setting="guildHp"]').inputValue(),'1',
   'Language change must retain the buff selection');
  assert.equal(await page.evaluate(()=>
   JSON.parse(localStorage.getItem('ps-build-studio.v1')).vitalsBuffs.guildHp),1);
  // Book settings can change tooltips and conditional row structure. Their
  // redraw must not use the narrower external numeric-recalculation patch.
  for(const locale of ['ru','en']){
   await page.locator('#locale [data-locale="'+locale+'"]').click();
   const reveal=async input=>{
    const detail=input.locator('xpath=ancestor::details[1]');
    if(await detail.getAttribute('open')===null)await detail.locator(':scope > summary').click();
   };
   const honor=page.locator('[data-book-setting="honorTitle"]');
   await reveal(honor);await honor.selectOption('0');await honor.selectOption('1');
   const description=locale==='en'?'All attributes +1':'Все характеристики +1';
   assert.equal(await page.locator('.stage-honor-selected-hint').getAttribute('aria-label'),description,
    'Selecting Honor must refresh the selected tooltip, not only the select value');
   assert.equal(await honor.evaluate(node=>node.selectedOptions[0].title),description);
   const guildLevel=page.locator('[data-book-setting="guildLevel"]');
   await reveal(guildLevel);await guildLevel.selectOption('0');
   for(const [level,expected] of [
    ['1',{experience:'+2%'}],
    ['2',{guildHp:'+2%',guildMp:'+2%',experience:'+2%'}],
    ['6',{guildHp:'+6%',guildMp:'+6%',guildLifeRecovery:'+5%',guildManaRecovery:'+5%',
     physicalReduction:'−3%',magicReduction:'−3%',experience:'+4%'}]
   ]){
    await guildLevel.selectOption(level);
    assert.deepEqual(await page.locator('[data-guild-passive]').evaluateAll(nodes=>
     Object.fromEntries(nodes.map(node=>[node.dataset.guildPassive,node.querySelector('strong').textContent]))),expected,
    'Guild '+level+' must rebuild every available passive and its current value');
   }
  }
  assert.deepEqual(errors,[]);
  console.log('Chromium live Hero Book passed: DEX 9→10→20, green Tactics 85→65, auto and slider');
 }finally{await context.close()}
 await checkSummaryShapeRefresh(browser);
 await checkBuffMasteryTransitions(browser,base);
 await checkSelfSelectionTransitions(browser,base);
 await checkDespairSourceSummaries(browser,base);
 await checkNumericSelfSourceParity(browser,base);
 await checkNumericCommitWorkflow(browser,base);
}

// Synthetic calculator snapshots isolate renderer shape changes; these numbers
// are not assertions about game formulas. Real numeric navigation is below.
async function checkSummaryShapeRefresh(browser){
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const context=await browser.newContext();
 await context.route('**/*',route=>route.abort());
 try{
  for(const locale of ['ru','en'])for(const mode of [
   'ordinary','conditional','later-order','later-fallback','conditional-pending','removed-pending'
  ]){
   const page=await context.newPage();
   await page.setContent('<html lang="'+locale+'"><body><div id="live"></div><div id="expected"></div></body></html>');
   for(const name of ['pandora-studio-honor-guide.js','pandora-studio-ui-locale.js','pandora-studio-hero-book.js'])
    await page.addScriptTag({content:read(name)});
   const result=await page.evaluate(({mode,locale})=>{
    const live=document.querySelector('#live'),expected=document.querySelector('#expected');
    const options={page:'summary',copy:{},canEdit:true,heroJobKey:'SCOUT',heroLevel:45,
     onTextEdit:(label,key)=>{
      label.hidden=true;
      const host=document.createElement('span');host.className='ui-content-edit-host';
      const editor=document.createElement('span');editor.contentEditable='true';
      editor.className='wiki-inline-input';editor.textContent='Pending author caption';
      host.append(editor);label.after(host);
      window.__shapePending={tile:label.parentElement,label,host,editor,key};
     }};
    const before={hp:100,mp:30,combat:{attack:{known:40},accuracy:{known:80,confidence:'legacy-model'},
     dodge:{known:20,confidence:'legacy-model'}}};
    const after={hp:120,mp:50,combat:{attack:{known:50},accuracy:{known:90},dodge:{known:25}}};
    if(mode!=='ordinary'){
     after.priestApplied={priestEnchantment:{magicRate:15}};
     after.combat.priestSong={sageElementDamage:9};
    }
    if(['later-order','later-fallback','removed-pending'].includes(mode)){
     before.priestApplied={priestEnchantment:{magicRate:10}};delete after.priestApplied;
    }
    window.PandoraStageAttributes.render(live,{...options,modifiers:before});
    const headings=[...live.querySelectorAll('.stage-result-section > summary')];
    const grid=live.querySelector('[data-result-index="2"] > .stage-result-grid');
    if(mode==='later-order')grid.insertBefore(grid.children[1],grid.children[0]);
    if(mode==='later-fallback')grid.append(grid.firstElementChild.cloneNode(true));
    if(mode.endsWith('-pending')){
     const title=mode==='removed-pending'?
      (locale==='en'?'Enhancement · elemental damage':'Чары усиления · стихийный урон'):
      (locale==='en'?'Accuracy':'Точность');
     const label=[...live.querySelectorAll('.stage-result-tile > span')].find(node=>node.textContent===title);
     label.dispatchEvent(new KeyboardEvent('keydown',{key:'F2',bubbles:true}));
    }
    window.PandoraStageAttributes.render(live,{...options,modifiers:after,liveRefresh:true});
    window.PandoraStageAttributes.render(expected,{...options,modifiers:after});
    const pending=window.__shapePending;
    const snapshot=(node,{skip=null,ignoreKey=null}={})=>[...node.querySelectorAll('.stage-result-section')].map(section=>
     [...section.querySelectorAll('.stage-result-tile')].filter(tile=>tile!==skip).map(tile=>({
      label:tile.firstElementChild.textContent,value:tile.querySelector('strong').textContent,
      key:tile===ignoreKey?null:tile.firstElementChild.dataset.guideKey,
      confidence:tile.dataset.sourceConfidence??null,aria:tile.querySelector('strong').getAttribute('aria-label')})));
    const expectedPending=mode==='conditional-pending'?[...expected.querySelectorAll('.stage-result-tile')]
     .find(tile=>tile.firstElementChild.textContent===pending.label.textContent):null;
    const observed={mode,locale,
     live:snapshot(live,{skip:mode==='removed-pending'?pending.tile:null,ignoreKey:pending?.tile}),
     expected:snapshot(expected,{ignoreKey:expectedPending}),
     sameHeadings:headings.every((node,i)=>node===live.querySelectorAll('.stage-result-section > summary')[i]),
     pending:pending?{connected:pending.editor.isConnected,text:pending.editor.textContent,
      value:pending.tile.querySelector('strong').textContent,originalKey:pending.key,
      retainedKey:pending.label.dataset.guideKey}:null};
    if(pending){
     pending.host.remove();pending.label.hidden=false;
     window.PandoraStageAttributes.render(live,{...options,modifiers:after});
     observed.afterEditor=snapshot(live);observed.expectedAfterEditor=snapshot(expected);
    }
    return observed;
   },{mode,locale});
   assert.deepEqual(result.live,result.expected,locale+' '+mode+' matches a complete fresh render');
   if(mode!=='later-fallback')assert.equal(result.sameHeadings,true);
   if(result.pending){
    assert.equal(result.pending.connected,true);assert.equal(result.pending.text,'Pending author caption');
    assert.equal(result.pending.value,mode==='removed-pending'?'—':'90');
    assert.equal(result.pending.retainedKey,result.pending.originalKey,
     'A pending author edit keeps its original D1 key and callback');
    assert.deepEqual(result.afterEditor,result.expectedAfterEditor,
     'Ordinary rendering after the editor closes removes any retained obsolete result');
   }
   await page.close();
  }
 }finally{await context.close()}
 console.log('Chromium Summary: atomic fallback, conditional semantic rows and pending captions in RU/EN');
}

// Reusing mounted controls must also update eligibility and computed effects.
// The saved choice survives temporarily falling below the skill requirement.
async function checkBuffMasteryTransitions(browser,base){
 for(const locale of ['ru','en'])for(const magic of [false,true]){
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addInitScript(({locale,magic})=>{
   const branch=magic?'element':'slash';
   localStorage.setItem('ps-build-lang',locale);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:1,gender:0,job:magic?23:8,
    level:45,name:'Book mastery transition',branch,stats:{'Сноровка':3},
    points:magic?{element:0,slash:26}:{slash:22},masteryAuto:false,masteryFormat:2,
    mastery:magic?{element:4,slash:26}:{slash:26},equipment:{},souls:{},refinements:{},gems:{},
    attributeBuffs:{priestEnabled:false,combatConcentration:true,nextMagicConcentration:magic}}));
   sessionStorage.setItem('ps-studio-navigation.v2',JSON.stringify({origin:'stats',
    skillGroup:magic?'magic':'melee',groupTouched:true,expandedBranch:branch}));
  },{locale,magic});
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
   route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
   await page.locator('#hero').click();
   await page.locator('#stageAttributes [data-book-page="buffs"]').waitFor();
   await page.evaluate(()=>{
    const book=window.PandoraStageAttributes;
    window.PandoraStageAttributes={...book,render(target,options){
     window.__liveBuffOptions=options;return book.render(target,options);
    }};
   });
   await page.locator('#stageAttributes [data-book-page="buffs"]').click();
   const key=magic?'nextMagicConcentration':'combatConcentration',branch=magic?'element':'slash';
   const checkbox=page.locator('[data-book-setting="'+key+'"]');
   const field=page.locator('[data-branch-control="'+branch+':mastery-number"]');
   await checkbox.evaluate(node=>window.__liveBuffOriginal=node);
   await page.locator('#stageBookTab_attack').evaluate(node=>window.__liveBuffTab=node);
   const initialCount=Number(await page.locator('.stage-buff-overview>strong').innerText());
   if(magic){
    const physical=page.locator('[data-book-setting="combatConcentration"]');
    assert.equal(await physical.isChecked(),true);
    assert.equal(await physical.locator('xpath=..').evaluate(node=>node.hidden),false,
     'An eligible saved physical Concentration remains visible beside the magic skill');
    assert.match(await page.locator('[data-book-buff-summary="combatConcentration"]').textContent(),/100/);
   }
   for(const amount of magic?[3,4]:[25,26]){
    await field.fill(String(amount));await field.press('Tab');
    const result=await page.evaluate(({key,branch})=>{
     const saved=JSON.parse(localStorage.getItem('ps-build-studio.v1'));
     const input=document.querySelector('[data-book-setting="'+key+'"]');
     const reason=document.querySelector('[data-book-buff-reason="'+key+'"]');
     const unapplied=document.querySelector('[data-book-self-unapplied="'+key+'"]');
     const summary=document.querySelector('[data-book-buff-summary="'+key+'"]');
     const glyph=getComputedStyle(input,'::after');
     return {mastery:saved.mastery[branch],selected:saved.attributeBuffs[key],
      checked:input.checked,disabled:input.disabled,
      reason:reason.hidden?'':reason.textContent,
      summary:summary.textContent,summaryHidden:summary.hidden,
      unapplied:unapplied.hidden?'':unapplied.textContent,
      count:Number(document.querySelector('.stage-buff-overview>strong').textContent),
      glyph:{content:glyph.content,opacity:glyph.opacity},
      sameInput:input===window.__liveBuffOriginal,
      sameTab:document.querySelector('#stageBookTab_attack')===window.__liveBuffTab,
      accuracyBonus:window.__liveBuffOptions.modifiers.combat.accuracy.activeBonus,
      nextMagic:window.__liveBuffOptions.nextMagicConcentrationPreview};
    },{key,branch});
    assert.equal(result.mastery,amount);assert.equal(result.selected,true);
    assert.equal(result.sameInput,true);assert.equal(result.sameTab,true);
    assert.equal(result.checked,true);assert.equal(result.disabled,false);
    assert.equal(result.count,initialCount,'A saved choice remains counted below its requirement');
    assert.deepEqual(result.glyph,{content:'"✓"',opacity:'1'},'The selected Book checkbox has a visible tick');
    if(magic){
     const expected=amount===3?20:21;
     assert.equal(result.nextMagic.damageRate,expected);
     assert.ok(result.summary.includes('+'+expected+'%'));
    }else{
     assert.equal(result.accuracyBonus,amount>=26?100:0);
     assert.equal(result.summaryHidden,amount<26,'An unapplied choice must not show an applied numeric summary');
     assert.equal(result.unapplied,amount>=26?'':locale==='en'?'Not applied':'Не применяется');
     assert.equal(result.reason,amount>=26?'':locale==='en'?
      'Requires 26 Slash mastery':'Требуется мастерство «Секущий удар»: 26');
    }
   }
   const section=checkbox.locator('xpath=ancestor::details[1]');
   if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
   // Keep the working native focus-restoration path: no refocus between Space presses.
   await checkbox.focus();await page.keyboard.press('Space');
   assert.equal(await checkbox.isChecked(),false);
   assert.equal(await checkbox.evaluate(node=>getComputedStyle(node,'::after').opacity),'0');
   await page.keyboard.press('Space');assert.equal(await checkbox.isChecked(),true);
   assert.equal(await checkbox.evaluate(node=>document.activeElement===node&&node.matches(':focus-visible')),true);
   if(magic){
    // A selected next-spell enhancement stays removable when the hero loses its level requirement.
    for(const level of [44,45]){
     await page.locator('#level').evaluate((node,value)=>{
      node.value=String(value);node.dispatchEvent(new Event('input',{bubbles:true}));
     },level);
     assert.equal(await checkbox.isChecked(),true);assert.equal(await checkbox.isDisabled(),false);
     assert.equal(await page.locator('[data-book-self-unapplied="'+key+'"]').isHidden(),level===45);
     assert.equal(Number(await page.locator('.stage-buff-overview>strong').innerText()),initialCount);
    }
    const physical=page.locator('[data-book-setting="combatConcentration"]');
    await physical.focus();await page.keyboard.press('Space');
    assert.equal(await physical.isChecked(),false);assert.equal(await checkbox.isChecked(),true,
     'Removing physical Concentration leaves the independently selected magic enhancement');
    assert.equal(await physical.locator('xpath=..').evaluate(node=>node.hidden),false,
     'An eligible unselected physical skill remains a usable choice');
    await checkSelfOwnerContextPatches(page,locale);
   }else{
    await field.fill('25');await field.press('Tab');
    await checkbox.scrollIntoViewIfNeeded();const box=await checkbox.boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    assert.equal(await checkbox.isChecked(),false,'One physical click removes the unavailable saved choice');
    assert.equal(await checkbox.isDisabled(),true,'An unavailable unselected skill cannot be newly enabled');
    const afterRemoval=await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1'));
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')),afterRemoval);
    assert.equal(await checkbox.isChecked(),false);
    await field.fill('26');await field.press('Tab');
    assert.equal(await checkbox.isChecked(),false,'Meeting the requirement again must not restore a choice the user removed');
    assert.equal(await checkbox.isDisabled(),false);
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium live Buffs: retained RU/EN choices, visible ticks, two Space presses, invalid removal and magic level restoration');
}

// Current catalog controls with isolated editorial callbacks: this checks DOM
// retention, not combat magnitudes. Native calculator transitions are below.
async function checkSelfOwnerContextPatches(page,locale){
 const results=await page.evaluate(locale=>{
  const base=window.__liveBuffOptions,book=window.PandoraStageAttributes,
   calculator=window.PandoraOSCalculator,results=[];
  for(const mode of ['self','unrelated'])for(const change of ['level','class','weapon']){
   const live=document.createElement('section'),fresh=document.createElement('section');
   document.body.append(live,fresh);let pending=null;
   const onTextEdit=(label,key,field,initial)=>{
    const host=document.createElement('span');host.className='ui-content-edit-host';
    const editor=document.createElement('span');editor.contentEditable='true';
    editor.className='wiki-inline-input';editor.textContent='Pending context caption';
    host.append(editor);label.hidden=true;label.after(host);editor.focus();
    pending={label,host,editor,key,field,initial};
   };
   const makeOptions=({level=44,jobKey='WARLOCK',weapon='BARE_HAND'}={})=>{
    const skills=base.gameTerms.skills,classes=base.gameTerms.classes,
     branchCaps=classes[jobKey].branchCaps,masteries={element:4,slash:0},
     buffs={...base.buffs,combatConcentration:false,nextMagicConcentration:true};
    const access=calculator.activeCombatSkills({selected:{combatLunge:true,combatRage:true,
     combatDefender:true,combatConcentration:true},skillCatalog:skills,classCatalog:classes,
     jobKey,level,branchMasteries:masteries,weapon:{kind:weapon},hasShield:false});
    return {...base,buffs,canEdit:true,onTextEdit,heroJobKey:jobKey,heroLevel:level,
     heroWeaponKind:weapon,heroHasShield:false,heroMasteries:masteries,heroBranchCaps:branchCaps,
     availability:{...base.availability,combatLunge:access.lunge,combatRage:access.raging,
      combatDefender:access.defender,combatConcentration:access.concentration},
     remakedBuffRows:window.PandoraRemakedBuffs.choices({skills,jobKey,level,
      weapon:{kind:weapon},branchMasteries:masteries,branchCaps,selected:buffs.remakedSkillIds}),
     nextMagicConcentrationPreview:calculator.nextMagicConcentrationPreview({
      skillCatalog:skills,classes,jobKey,level,masteries,branchCaps})};
   };
   const before=makeOptions(),after=makeOptions(change==='level'?{level:45}:
    change==='class'?{jobKey:'WIZARD'}:{weapon:'STAFF'});
   book.render(live,before);
   const selector=mode==='self'?'[data-book-self-unapplied="nextMagicConcentration"]':
    '[data-guide-key="buffs.section.party"]';
   const label=live.querySelector(selector);label.dispatchEvent(new KeyboardEvent('keydown',{key:'F2',bubbles:true}));
   const original=live.querySelector('[data-book-setting="nextMagicConcentration"]');
   book.render(live,{...after,liveRefresh:true});
   const result={mode,change,key:pending.key,field:pending.field,
    connected:pending.editor.isConnected,focused:document.activeElement===pending.editor,
    text:pending.editor.textContent,sameInput:original===live.querySelector('[data-book-setting="nextMagicConcentration"]'),
    summaryDuringEdit:live.querySelector('[data-book-buff-summary="nextMagicConcentration"]').textContent,
    summaryHiddenDuringEdit:live.querySelector('[data-book-buff-summary="nextMagicConcentration"]').hidden};
   pending.host.remove();pending.label.hidden=false;
   book.render(live,{...after,liveRefresh:true});book.render(fresh,after);
   const snapshot=node=>({controls:[...node.querySelectorAll('[data-book-setting]')].map(input=>({
    key:input.dataset.bookSetting,checked:input.checked,disabled:input.disabled,
    hidden:input.closest('.stage-book-check')?.hidden||false})),
    statuses:[...node.querySelectorAll('[data-book-self-unapplied]')].map(status=>({
     key:status.dataset.bookSelfUnapplied,hidden:status.hidden,text:status.textContent})),
    summaries:[...node.querySelectorAll('[data-book-buff-summary]')].map(summary=>({
     key:summary.dataset.bookBuffSummary,hidden:summary.hidden,text:summary.textContent})),
    count:node.querySelector('.stage-buff-overview>strong').textContent});
   result.live=snapshot(live);result.fresh=snapshot(fresh);results.push(result);
   live.remove();fresh.remove();
  }
  return results;
 },locale);
 for(const result of results){
  assert.equal(result.key,result.mode==='self'?'buffs.reason.selfUnavailable':'buffs.section.party');
  assert.equal(result.field,locale);assert.equal(result.connected,true,result.mode+' '+result.change+' draft stays connected');
  assert.equal(result.focused,true,result.mode+' '+result.change+' does not detach the focused editor');
  assert.equal(result.text,'Pending context caption');assert.equal(result.sameInput,true);
  const expectedSummary=result.fresh.summaries.find(row=>row.key==='nextMagicConcentration');
  assert.equal(result.summaryDuringEdit,expectedSummary.text,'Calculations refresh while an owner draft remains open');
  assert.equal(result.summaryHiddenDuringEdit,expectedSummary.hidden);
  assert.deepEqual(result.live,result.fresh,'Context patch and full render agree after the editor closes');
 }
}

// Current-character choices survive real mastery, level, class and equipment
// changes. They can still be removed while their effects are unavailable.
async function checkSelfSelectionTransitions(browser,base){
 const cases=[
  {id:142051001,job:2,branch:'brush',rank:21,group:'melee',item:601,stat:'critical',amount:'coldBlood'},
  {id:260005001,job:9,branch:'warding',rank:16,group:'tactics',stat:'dodge',amount:'additionalSelf'},
  {id:260008001,job:9,branch:'warding',rank:41,group:'tactics',stat:'dodge',amount:'additionalSelf'},
  {id:100051001,key:'combatLunge',job:0,level:18},
  {id:100052001,key:'combatRage',job:1,level:35},
  {id:100053001,key:'combatDefender',job:4,level:35,shield:17001},
  {id:100058001,job:2,level:45,branch:'slash',group:'melee',
   masteries:{slash:40,brush:21,thrust:10},unmodeled:true},
  {id:168052001,job:2,branch:'defense',rank:21,group:'melee',unmodeled:true},
  {id:213605001,job:9,level:45,branch:'archery',group:'tactics',item:2202,unmodeled:true},
  {id:220001001,job:12,branch:'alchemy',rank:12,group:'tactics',unmodeled:true},
  {id:430051001,job:23,branch:'darkness',rank:16,group:'magic',unmodeled:true}
 ];
 const items=JSON.parse(readFileSync(new URL('../data/os/items.json',import.meta.url),'utf8'));
 for(const locale of ['ru','en'])for(const spec of cases){
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addInitScript(({spec,locale})=>{
   localStorage.setItem('ps-build-lang',locale);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:1,gender:0,job:spec.job,
    level:spec.level||45,name:'Retained self choice',branch:spec.branch||'slash',stats:{'Сноровка':3},
    points:spec.masteries||(spec.rank?{[spec.branch]:spec.rank}:{}),masteryAuto:false,masteryFormat:2,
    mastery:spec.masteries||(spec.rank?{[spec.branch]:spec.rank}:{}),
    equipment:{...(spec.item?{0:{id:spec.item}}:{}),...(spec.shield?{1:{id:spec.shield}}:{})},
    souls:{},refinements:{},gems:{},attributeBuffs:{honorTitle:null,priestEnabled:false,priestClass:'ENCHANTER',
     priestBlessing:500,priestHymn:66,allyPeaceSpi:'134',resistanceSkillIds:[410003001],
     remakedSkillIds:(spec.key?[320002001]:[spec.id,320002001]).sort((a,b)=>a-b),
     ...(spec.key?{[spec.key]:true}:{})}}));
   sessionStorage.setItem('ps-studio-navigation.v2',JSON.stringify({origin:'stats',
    skillGroup:spec.group||'melee',groupTouched:true,expandedBranch:spec.branch||'slash'}));
  },{spec,locale});
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
   route.continue():route.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  const key=spec.key||'legacySkill:'+spec.id;
  const checkbox=page.locator('#stageBookPanel [data-book-setting="'+key+'"]');
  const openBook=async()=>{
   if(await page.locator('#stagePicker').isVisible())
    await page.locator('#stagePicker .stage-picker-head > button').click();
   if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
   await page.locator('#stageBookTab_buffs').click();
   const section=checkbox.locator('xpath=ancestor::details[1]');
   if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
  };
  const read=()=>page.evaluate(({key,spec})=>{
   const saved=JSON.parse(localStorage.getItem('ps-build-studio.v1')),options=window.__selectionBookOptions;
   const input=document.querySelector('#stageBookPanel [data-book-setting="'+key+'"]');
   const unapplied=document.querySelector('#stageBookPanel [data-book-self-unapplied="'+key+'"]');
   const notIncluded=document.querySelector('#stageBookPanel [data-book-self-not-included="'+key+'"]');
   const summary=document.querySelector('#stageBookPanel [data-book-buff-summary="'+key+'"]');
   const glyph=getComputedStyle(input,'::after');
   return {selected:spec.key?saved.attributeBuffs[key]===true:saved.attributeBuffs.remakedSkillIds.includes(spec.id),
    checked:input.checked,disabled:input.disabled,unapplied:unapplied.hidden?'':unapplied.textContent,
    summary:summary.textContent,summaryHidden:summary.hidden,raw:saved.attributeBuffs,
    notIncluded:notIncluded&&!notIncluded.hidden?notIncluded.textContent:'',
    combat:options.modifiers.combat,calls:window.__selectionCalls,writes:window.__selectionWrites,
    count:Number(document.querySelector('#stageBookPanel .stage-buff-overview>strong').textContent),
    amount:spec.stat?options.modifiers.combat[spec.stat][spec.amount]:null,
    available:spec.key?options.availability[key]:options.remakedBuffRows.find(row=>row.id===spec.id)?.available,
    glyph:{content:glyph.content,opacity:glyph.opacity}};
  },{key,spec});
  const setLevel=level=>page.locator('#level').evaluate((node,value)=>{
   node.value=String(value);node.dispatchEvent(new Event('input',{bubbles:true}));
  },level);
  const removeEquipment=async slot=>{
   const equipped=page.locator('.equipment-slot[data-slot-index="'+slot+'"]');
   await equipped.scrollIntoViewIfNeeded();
   await equipped.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const menu=page.locator('.stage-gear-context-menu[data-gear-context-slot="'+slot+'"]');
   const activeAction=()=>page.evaluate(()=>document.activeElement?.dataset.gearContextAction);
   const context=locale+'/'+key+'/slot '+slot;
   await equipped.click({button:'right'});
   await menu.waitFor({state:'visible',timeout:5000});
   assert.equal(await activeAction(),'replace',context+': right-click must focus the first action');
   await page.keyboard.press('End');
   assert.equal(await activeAction(),'remove',context+': End must focus Remove item');
   await page.keyboard.press('Enter');
   assert.equal(await menu.count(),0,context+': Remove item closes the context menu');
   assert.equal(await equipped.evaluate(node=>node.classList.contains('equipped')),false,context+': item removed from rail');
   assert.equal(await page.evaluate(slot=>Boolean(JSON.parse(localStorage.getItem('ps-build-studio.v1')).equipment?.[slot]),slot),false,
    context+': item removed from saved draft');
   await openBook();
  };
  const equip=async(slot,id)=>{
   await page.locator('.equipment-slot[data-slot-index="'+slot+'"]').click();
   await page.locator('#stagePicker input[type="search"]').fill(items[String(id)].name);
   await page.locator('#stagePicker [data-stage-choice="'+id+'"]').click();await openBook();
  };
  const selectProfession=async indices=>{
   await page.locator('[data-origin-tab="class"]').click();
   await page.locator('#classGrid .class-wizard-step').first().click();
   for(const index of indices)await page.locator('#classGrid .class-wizard-choice').nth(index).click();
   await page.locator('#classGrid .class-current-select').click();await openBook();
  };
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
   await page.locator('#hero').click();
   await page.locator('#stageBookTab_buffs').waitFor();
   await page.evaluate(()=>{
    const book=window.PandoraStageAttributes,calculator=window.PandoraOSCalculator;
    window.__selectionCalls=0;window.__selectionWrites=0;
    window.PandoraOSCalculator={...calculator,base(options){
     window.__selectionCalls++;return calculator.base(options);
    }};
    const persist=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
     if(key==='ps-build-studio.v1')window.__selectionWrites++;
     return persist.call(this,key,value);
    };
    window.PandoraStageAttributes={...book,render(target,options){
     if(window.__selfStatusOwner)options={...options,canEdit:true,onTextEdit:window.__selfStatusOwner};
     window.__selectionBookOptions=options;return book.render(target,options);
    }};
   });
   await openBook();const initial=await read();
   const assertState=async allowed=>{
    const current=await read();
    assert.equal(current.selected,true,key+' saved choice');assert.equal(current.checked,true);
    assert.equal(current.disabled,false,key+' saved choice stays removable');
    assert.equal(current.count,initial.count,key+' configured count survives availability loss');
    assert.equal(current.available,allowed);assert.deepEqual(current.raw,initial.raw);
    assert.equal(current.unapplied,allowed?'':locale==='en'?'Not applied':'Не применяется');
    assert.equal(current.notIncluded,allowed&&spec.unmodeled?
     locale==='en'?'Not included in character stats':'Не учитывается в характеристиках':'');
    assert.deepEqual(current.glyph,{content:'"✓"',opacity:'1'});
    if(!allowed)assert.equal(current.summaryHidden,true);
    if(spec.stat)assert.equal(current.amount,allowed?initial.amount:0,'Applied self effect follows the requirement');
   };
   await assertState(true);
   if(spec.unmodeled){
    // A real native click and Space both reach the application's setter.
    // These five source previews must never alter persistent combat totals.
    await checkbox.scrollIntoViewIfNeeded();const box=await checkbox.boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    const removed=await read();assert.equal(removed.selected,false);
    assert.equal(removed.notIncluded,'');assert.equal(removed.calls-initial.calls,1);
    assert.equal(removed.writes-initial.writes,1);assert.deepEqual(removed.combat,initial.combat);
    await page.keyboard.press('Space');const restored=await read();
    assert.equal(restored.selected,true);assert.equal(restored.calls-removed.calls,1);
    assert.equal(restored.writes-removed.writes,1);assert.deepEqual(restored.combat,initial.combat);
    assert.equal(await checkbox.evaluate(node=>document.activeElement===node),true);
    await page.keyboard.press('Tab');assert.equal(await checkbox.evaluate(node=>document.activeElement===node),false);
    await page.keyboard.press('Shift+Tab');assert.equal(await checkbox.evaluate(node=>document.activeElement===node),true);
    await assertState(true);
   }
   if(spec.id===100058001){
    assert.match(initial.summary,/\+64%/,'Despair uses all five trained melee branches');
    assert.match(initial.summary,locale==='en'?/model/:/модель/);
    await checkUnmodeledSelfOwnerDraft(page,key,locale,openBook,setLevel);
   }
   const setAllowed=async allowed=>{
    if(spec.rank){
     const field=page.locator('[data-branch-control="'+spec.branch+':mastery-number"]');
     await field.fill(String(spec.rank-(allowed?0:1)));await field.press('Tab');
    }else if(spec.shield){
     if(allowed)await equip(1,spec.shield);else await removeEquipment(1);
    }else await setLevel(spec.level-(allowed?0:1));
   };
   await setAllowed(false);await assertState(false);
   // The author's unapplied caption is separate from the immutable source name.
   // Its pending inline draft survives the same live availability patch.
   if(spec.id===142051001)await checkSelfStatusOwnerDraft(page,key,locale);
   await setAllowed(true);await assertState(true);
   if(spec.item){await removeEquipment(0);await assertState(false);await equip(0,spec.item);await assertState(true)}
   if(spec.key==='combatRage'){
    await selectProfession([0]);await assertState(false); // Warrior lacks the Gladiator skill.
    await selectProfession([0,0]);await assertState(true);
   }
   if(spec.id===100058001){
    await selectProfession([0]);await assertState(false);
    await selectProfession([0,0,0]);await assertState(true);
   }
   // Check the retained unavailable row at both narrow layouts before removing it.
   await setAllowed(false);await assertState(false);
   for(const width of [390,768]){
    await page.setViewportSize({width,height:1000});await checkbox.scrollIntoViewIfNeeded();
    const geometry=await checkbox.evaluate(node=>{const box=node.getBoundingClientRect();return{
     width:box.width,height:box.height,overflow:document.documentElement.scrollWidth-innerWidth}});
    assert.deepEqual(geometry,{width:18,height:18,overflow:0});
   }
   await page.setViewportSize({width:1440,height:1000});await checkbox.focus();
   await page.keyboard.press('Space');
   assert.equal(await checkbox.isChecked(),false);assert.equal(await checkbox.isDisabled(),true);
   const removed=await read(),expected=structuredClone(initial.raw);
   if(spec.key)expected[key]=false;else expected.remakedSkillIds=expected.remakedSkillIds.filter(id=>id!==spec.id);
   assert.deepEqual(removed.raw,expected,'Removing one self choice preserves neighbours and raw caster profiles');
   assert.equal(removed.count,initial.count-1);
   const stored=await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1'));
   await page.keyboard.press('Space');
   assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')),stored,
    'A second Space cannot re-enable the disabled unselected skill');
   if(spec.unmodeled){
    const before=await read();await page.evaluate(key=>window.__selectionBookOptions.onBuff(key,true),key);
    const after=await read();assert.equal(after.selected,false);
    assert.equal(after.calls,before.calls);assert.equal(after.writes,before.writes);
    assert.deepEqual(after.raw,before.raw,'The actual setter refuses an unavailable new choice');
   }
   await setAllowed(true);
   assert.equal(await checkbox.isChecked(),false);assert.equal(await checkbox.isDisabled(),false);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium self choices: 22 RU/EN mastery/level/class/weapon flows, applied/model-only status, native setters and owner draft');
}

async function checkUnmodeledSelfOwnerDraft(page,key,locale,openBook,setLevel){
 await page.evaluate(()=>{
  window.__selfStatusOwner=(label,editorKey,field,initial)=>{
   const host=document.createElement('span');host.className='ui-content-edit-host';
   const editor=document.createElement('span');editor.contentEditable='true';
   editor.className='wiki-inline-input';editor.textContent='Pending model-only caption';
   host.append(editor);label.hidden=true;label.after(host);editor.focus();
   window.__unmodeledDraft={label,host,editor,editorKey,field,initial};
  };
 });
 // Enter the real Book with isolated owner callbacks; every level change
 // below still runs the actual app handler, calculator and render path.
 await page.locator('#stageBookTab_attack').click();await openBook();
 const status=page.locator('[data-book-self-not-included="'+key+'"]');
 await status.focus();await page.keyboard.press('F2');
 await page.evaluate(key=>{
  window.__unmodeledInput=document.querySelector('[data-book-setting="'+key+'"]');
  window.__unmodeledSource=window.__unmodeledInput.closest('.stage-book-check').querySelector('.stage-combat-buff-copy > label');
 },key);
 for(const level of [44,45]){
  await setLevel(level);
  const result=await page.evaluate(key=>{
   const draft=window.__unmodeledDraft,input=document.querySelector('[data-book-setting="'+key+'"]');
   return {key:draft.editorKey,field:draft.field,initial:draft.initial,
    connected:draft.editor.isConnected,focused:document.activeElement===draft.editor,
    text:draft.editor.textContent,sameInput:input===window.__unmodeledInput,
    sameSource:input.closest('.stage-book-check').querySelector('.stage-combat-buff-copy > label')===window.__unmodeledSource,
    sourceKey:window.__unmodeledSource.getAttribute('data-guide-key')};
  },key);
  assert.deepEqual(result,{key:'buffs.reason.selfNotIncluded',field:locale,
   initial:locale==='en'?'Not included in character stats':'Не учитывается в характеристиках',
   connected:true,focused:true,text:'Pending model-only caption',sameInput:true,sameSource:true,sourceKey:null});
 }
 await page.evaluate(()=>{window.__unmodeledDraft.host.remove();window.__unmodeledDraft.label.hidden=false});
 await setLevel(44);assert.equal(await status.isHidden(),true);
 await setLevel(45);assert.equal(await status.isVisible(),true);
 await page.evaluate(()=>{window.__selfStatusOwner=null});
 await page.locator('#stageBookTab_attack').click();await openBook();
}

// Current source copies enter through the normal catalog loader. This catches
// an obsolete Book label even when the calculator correctly rejects a source.
async function checkDespairSourceSummaries(browser,base){
 const original=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8'));
 for(const locale of ['ru','en'])for(const variant of ['coefficient','ending']){
  const skills=structuredClone(original);
  if(variant==='coefficient')skills['100058001'].funcs[0].fv1=[0,0,50,30];
  else skills['100058001'].funcs[2].ep='EP_LOST_CHANGE_WEAPON';
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('**/*',route=>{
   const url=route.request().url();
   if(!url.startsWith(base+'/'))return route.abort();
   if(new URL(url).pathname==='/data/os/skills.json')
    return route.fulfill({contentType:'application/json',body:JSON.stringify(skills)});
   return route.continue();
  });
  await context.addInitScript(locale=>{
   localStorage.setItem('ps-build-lang',locale);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:1,gender:0,job:2,
    level:45,name:'Despair source proof',branch:'slash',stats:{'Сноровка':3},
    points:{slash:40,brush:21,thrust:10},masteryAuto:false,masteryFormat:2,
    mastery:{slash:40,brush:21,thrust:10},equipment:{0:{id:601}},souls:{},refinements:{},gems:{},
    attributeBuffs:{priestEnabled:false,remakedSkillIds:[100058001]}}));
  },locale);
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
   await page.locator('#hero').click();await page.locator('#stageBookTab_buffs').waitFor();
   await page.evaluate(()=>{
    const book=window.PandoraStageAttributes;
    window.PandoraStageAttributes={...book,render(target,options){
     window.__despairSourceOptions=options;return book.render(target,options);
    }};
   });
   await page.locator('#stageBookTab_buffs').click();
   const checkbox=page.locator('[data-book-setting="legacySkill:100058001"]'),
    section=checkbox.locator('xpath=ancestor::details[1]');
   if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
   assert.equal(await checkbox.isChecked(),true);assert.equal(await checkbox.isDisabled(),false);
   assert.equal(await page.locator('[data-book-self-not-included="legacySkill:100058001"]').isVisible(),true);
   const summary=await page.locator('[data-book-buff-summary="legacySkill:100058001"]').innerText();
   if(variant==='coefficient'){
    assert.match(summary,/\+65%/,'A supported changed source coefficient is not frozen at64%');
    assert.match(summary,/\+100%/,'The exact proved incoming-damage penalty remains visible');
   }else{
    assert.equal(summary,locale==='en'?'No effect amount calculated for this build.':
     'Для этого билда величина эффекта не рассчитана.');
    assert.doesNotMatch(summary,/\+?\d+%/,'Unknown ending must not fall back to stale numeric prose');
   }
   const before=await page.evaluate(()=>window.__despairSourceOptions.modifiers.combat);
   await checkbox.click();assert.equal(await checkbox.isChecked(),false);
   assert.deepEqual(await page.evaluate(()=>window.__despairSourceOptions.modifiers.combat),before);
   await page.locator('#stageBookTab_effects').click();
   assert.equal(await page.locator('[data-book-skill-more="scaling-offense:100058001"]').count(),
    variant==='coefficient'?1:0,'Buffs and Skill Effects share the complete source proof');
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium Despair source: four RU/EN live catalog flows, changed coefficient, full ending proof and unchanged combat totals');
}

// Revised source records enter through the normal loader. Each retained choice
// must have the same proof in its checkbox, Book summary and actual combat pass.
async function checkNumericSelfSourceParity(browser,base){
 const original=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8'));
 const specs=[
  {id:142051001,key:'coldBlood',field:'critical',branch:'brush'},
  {id:260005001,key:'quickStep',field:'dodge',branch:'warding',stat:'agi'},
  {id:260008001,key:'avoidance',field:'dodge'},
  {id:260002001,key:'lightness',field:'movement'},
  {id:213702001,key:'swiftArrow',field:'attackSpeed'}
 ];
 const heroes=[
  {job:2,item:601,mastery:{brush:30},ids:[142051001]},
  {job:9,item:2401,mastery:{warding:41,archery:35},
   ids:[260005001,260008001,260002001,213702001]}
 ];
 for(const locale of ['ru','en'])for(const hero of heroes)
  for(const variant of ['coefficient','identity']){
  const skills=structuredClone(original);
  for(const {id} of specs){
   if(variant==='coefficient')skills[id].funcs[0].fv1[3]+=7;
   else skills[id].powerStat=skills[id].powerStat==='INT'?'DEX':'INT';
  }
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('**/*',route=>{
   const url=route.request().url();
   if(!url.startsWith(base+'/'))return route.abort();
   if(new URL(url).pathname==='/data/os/skills.json')
    return route.fulfill({contentType:'application/json',body:JSON.stringify(skills)});
   return route.continue();
  });
  await context.addInitScript(({hero,locale})=>{
   localStorage.setItem('ps-build-lang',locale);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:1,gender:0,job:hero.job,
    level:45,name:'Numeric self source proof',stats:{'Сноровка':3},
    points:hero.mastery,masteryAuto:false,masteryFormat:2,mastery:hero.mastery,
    equipment:{0:{id:hero.item}},souls:{},refinements:{},gems:{},
    attributeBuffs:{honorTitle:null,priestEnabled:false,priestClass:'ENCHANTER',priestBlessing:500,
     priestHymn:66,allyPeaceSpi:'134',resistanceSkillIds:[410003001],
     remakedSkillIds:[...hero.ids,320002001].sort((a,b)=>a-b)}}));
  },{hero,locale});
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  const read=id=>page.evaluate(id=>{
   const key='legacySkill:'+id,options=window.__numericSelfOptions,
    input=document.querySelector('[data-book-setting="'+key+'"]'),
    summary=document.querySelector('[data-book-buff-summary="'+key+'"]'),
    unapplied=document.querySelector('[data-book-self-unapplied="'+key+'"]'),
    notIncluded=document.querySelector('[data-book-self-not-included="'+key+'"]'),
    row=options.remakedBuffRows.find(row=>row.id===id);
   return {checked:input.checked,disabled:input.disabled,
    available:row.available,counted:row.counted,
    summary:summary.textContent,summaryHidden:summary.hidden,
    unapplied:unapplied.hidden?'':unapplied.textContent,notIncludedHidden:notIncluded.hidden,
    raw:JSON.parse(localStorage.getItem('ps-build-studio.v1')).attributeBuffs,
    combat:options.modifiers.combat,stats:options.modifiers.stats,masteries:options.heroMasteries,
    calls:window.__numericSelfCalls,writes:window.__numericSelfWrites,
    count:Number(document.querySelector('#stageBookPanel .stage-buff-overview>strong').textContent)};
  },id);
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#startupOverlay')?.hidden===true,
    null,{timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
   await page.locator('#hero').click();await page.locator('#stageBookTab_buffs').waitFor();
   await page.evaluate(()=>{
    const book=window.PandoraStageAttributes,calculator=window.PandoraOSCalculator;
    window.__numericSelfCalls=0;window.__numericSelfWrites=0;
    window.PandoraOSCalculator={...calculator,base(options){
     window.__numericSelfCalls++;return calculator.base(options);
    }};
    const persist=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
     if(key==='ps-build-studio.v1')window.__numericSelfWrites++;
     return persist.call(this,key,value);
    };
    window.PandoraStageAttributes={...book,render(target,options){
     window.__numericSelfOptions=options;return book.render(target,options);
    }};
   });
   await page.locator('#stageBookTab_buffs').click();
   const first=page.locator('[data-book-setting="legacySkill:'+hero.ids[0]+'"]'),
    section=first.locator('xpath=ancestor::details[1]');
   if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
   for(const id of hero.ids){
    const spec=specs.find(row=>row.id===id),key='legacySkill:'+id,
     checkbox=page.locator('[data-book-setting="'+key+'"]'),before=await read(id);
    assert.equal(before.checked,true,key+' retained choice');
    assert.equal(before.disabled,false,key+' retained choice can be removed');
    assert.equal(before.available,variant==='coefficient',key+' source eligibility');
    assert.equal(before.counted,variant==='coefficient',key+' numeric source proof');
    assert.equal(before.notIncludedHidden,true,'An unavailable numeric source is not an unmodeled SELF choice');
    if(variant==='coefficient'){
     const vector=original[id].funcs[0].fv1,
      expected=vector[3]+7+Math.floor((spec.stat?before.stats[spec.stat]:0)*vector[0]/100)+
       Math.floor((spec.branch?before.masteries[spec.branch]:0)*vector[2]/100);
     assert.equal(before.combat.otherBuffs[spec.key]?.[spec.field],expected,
      key+' actual calculation follows revised FV1');
     assert.equal(before.summaryHidden,false);
     assert.match(before.summary,new RegExp('\\+'+expected+'(?:\\D|$)'),
      key+' visible summary matches actual applied amount');
     assert.equal(before.unapplied,'');
    }else{
     assert.equal(before.combat.otherBuffs[spec.key],undefined,key+' changed identity has no numerical effect');
     assert.equal(before.summaryHidden,true,'Rejected source cannot expose an obsolete numerical summary');
     assert.equal(before.unapplied,locale==='en'?'Not applied':'Не применяется');
    }
    await checkbox.focus();await page.keyboard.press('Tab');
    assert.equal(await checkbox.evaluate(node=>document.activeElement===node),false);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await checkbox.evaluate(node=>document.activeElement===node),true);
    await page.keyboard.press('Space');
    const removed=await read(id),expectedRaw=structuredClone(before.raw);
    expectedRaw.remakedSkillIds=expectedRaw.remakedSkillIds.filter(value=>value!==id);
    assert.equal(removed.checked,false);assert.equal(removed.disabled,variant==='identity');
    assert.equal(removed.writes-before.writes,1);assert.equal(removed.calls-before.calls,1);
    assert.equal(removed.count,before.count-1);assert.deepEqual(removed.raw,expectedRaw);
    assert.equal(removed.combat.otherBuffs[spec.key],undefined);
    if(variant==='identity'){
     assert.deepEqual(removed.combat,before.combat,'Removing a rejected choice cannot change combat totals');
     const saved=await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1'));
     await page.keyboard.press('Space');
     await page.evaluate(key=>window.__numericSelfOptions.onBuff(key,true),key);
     const blocked=await read(id);
     assert.equal(blocked.checked,false);assert.equal(blocked.disabled,true);
     assert.equal(blocked.calls,removed.calls);assert.equal(blocked.writes,removed.writes);
     assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')),saved,
      'The real setter refuses a new source-invalid selection without changing sibling profiles');
    }else{
     assert.equal(await checkbox.evaluate(node=>document.activeElement===node),true);
     await page.keyboard.press('Space');const restored=await read(id);
     assert.equal(restored.checked,true);assert.equal(restored.calls-removed.calls,1);
     assert.equal(restored.writes-removed.writes,1);assert.deepEqual(restored.raw,before.raw);
     assert.deepEqual(restored.combat,before.combat,'Supported coefficient uses the ordinary reversible setter');
    }
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium numeric SELF source1114: 8 RU/EN live loads, 5 shared proofs, supported FV1, rejected identity, native removal/re-enable and raw sibling profiles');
}

async function checkSelfStatusOwnerDraft(page,key,locale){
 const result=await page.evaluate(({key,locale})=>{
  const live=document.createElement('section');document.body.append(live);
  const options={...window.__selectionBookOptions,canEdit:true,onTextEdit:(label,editorKey,field,initial)=>{
   const host=document.createElement('span');host.className='ui-content-edit-host';
   const editor=document.createElement('span');editor.contentEditable='true';
   editor.className='wiki-inline-input';editor.textContent='Pending self status';
   host.append(editor);label.hidden=true;label.after(host);
   window.__selfOwnerDraft={label,host,editor,editorKey,field,initial};
  }};
  const book=window.PandoraStageAttributes;book.render(live,options);
  const input=live.querySelector('[data-book-setting="'+key+'"]'),
   status=live.querySelector('[data-book-self-unapplied="'+key+'"]'),
   source=input.closest('.stage-book-check').querySelector('.stage-combat-buff-copy > label');
  status.dispatchEvent(new KeyboardEvent('keydown',{key:'F2',bubbles:true}));
  const draft=window.__selfOwnerDraft,next={...options,liveRefresh:true,
   remakedBuffRows:options.remakedBuffRows.map(row=>row.id===Number(key.slice(12))?{...row,available:true}:row)};
  book.render(live,next);
  const result={key:draft.editorKey,field:draft.field,initial:draft.initial,
   connected:draft.editor.isConnected,text:draft.editor.textContent,
   sameInput:input===live.querySelector('[data-book-setting="'+key+'"]'),
   sourceStable:source===input.closest('.stage-book-check').querySelector('.stage-combat-buff-copy > label'),
   sourceKey:source.getAttribute('data-guide-key')};
  draft.host.remove();draft.label.hidden=false;book.render(live,next);
  result.statusHidden=status.hidden;live.remove();return result;
 },{key,locale});
 assert.deepEqual(result,{key:'buffs.reason.selfUnavailable',field:locale,
  initial:locale==='en'?'Not applied':'Не применяется',connected:true,text:'Pending self status',
  sameInput:true,sourceStable:true,sourceKey:null,statusHidden:true});
}

// Number changes and the next native action must form one coherent sequence.
// Keep this beside the existing Origin/Path/live-Book integration scenario.
async function checkNumericCommitWorkflow(browser,base){
 for(const locale of ['ru','en']){
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addInitScript(()=>{
   if(localStorage.getItem('numeric-commit-seeded'))return;
   localStorage.setItem('numeric-commit-seeded','1');
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({
    race:1,gender:0,job:8,level:45,branch:'alchemy',name:'Numeric commit regression',
    stats:{'Сноровка':3},points:{archery:50,alchemy:26},
    masteryAuto:false,masteryFormat:2,mastery:{archery:55,alchemy:30},
    equipment:{},souls:{},refinements:{},gems:{},attributeBuffs:{priestEnabled:false}
   }));
   sessionStorage.setItem('ps-studio-navigation.v2',JSON.stringify({
    origin:'stats',skillGroup:'tactics',groupTouched:true,expandedBranch:'alchemy'
   }));
  });
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
   route.continue():route.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const field=kind=>page.locator('[data-branch-control="alchemy:'+kind+'-number"]');
  const step=(input,sign)=>input.locator('xpath=..').locator(
   sign==='+'?'.path-point-increment':'.path-point-decrement');
  const active=locator=>locator.evaluate(node=>document.activeElement===node);
  const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  const clearWrites=()=>page.evaluate(()=>{window.__numericWrites=[]});
  const pointWrites=()=>page.evaluate(()=>window.__numericWrites.map(x=>x.points.alchemy));
  const recordWrites=()=>page.evaluate(()=>{
   const native=Storage.prototype.setItem;window.__numericWrites=[];
   Storage.prototype.setItem=function(key,value){
    if(key==='ps-build-studio.v1')window.__numericWrites.push(JSON.parse(value));
    return native.call(this,key,value);
   };
  });
  const pointerClick=async locator=>{
   await locator.scrollIntoViewIfNeeded();
   const box=await locator.boundingBox();
   await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  };
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.waitForFunction(()=>
    document.querySelector('#catalogStatus')?.textContent?.includes('навыков')&&
    document.querySelector('#originMp')?.textContent!=='—',null,{timeout:25000});
   await field('potential').waitFor({state:'visible'});
   if(locale==='en')await page.locator('#locale [data-locale="en"]').click();
   await page.waitForFunction(value=>document.documentElement.lang===value,locale);
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await recordWrites();
   await page.evaluate(()=>{
    window.__numericNodes={};
    for(const kind of ['potential','mastery'])window.__numericNodes[kind]=
     document.querySelector('[data-branch-control="alchemy:'+kind+'-number"]');
   });
   const initial=await stored();
   await page.locator('#hero').click();
   await page.locator('#stageAttributes [data-book-page="buffs"]').click();
   const priest=page.locator('#stageBookPanel [data-book-setting="priestEnabled"]');
   const priestGroup=priest.locator('xpath=ancestor::details[1]');
   if(await priestGroup.getAttribute('open')===null)
    await priestGroup.locator(':scope > summary').click();
   await priest.evaluate(node=>{
    window.__pathBookNativeClick=null;
    node.addEventListener('click',()=>{
     window.__pathBookNativeClick={connected:node.isConnected,
      points:JSON.parse(localStorage.getItem('ps-build-studio.v1')).points.alchemy};
    },{capture:true,once:true});
   });
   await field('potential').fill('20');await pointerClick(priest);
   assert.equal(await priest.isChecked(),true,
    'Accepting pending Path investment preserves one physical Book checkbox click');
   assert.equal((await stored()).points.alchemy,20);
   assert.equal((await stored()).attributeBuffs.priestEnabled,true);
   assert.deepEqual(await page.evaluate(()=>window.__pathBookNativeClick),{connected:true,points:20},
    'The original checkbox receives the native click after the pending number commits');
   assert.equal(await active(priest),true);
   await field('mastery').fill('10');
   await pointerClick(page.locator('#stageAttributes [data-book-page="attack"]'));
   assert.equal(await page.locator('#stageBookPanel').getAttribute('data-book-visible'),'attack',
    'Accepting pending mastery preserves one physical Book chapter click');
   assert.equal((await stored()).mastery.alchemy,10);
   // Attack and Recovery have their own native settings outside Buffs.
   for(const [chapter,key,amount] of [['attack','mounted',11],['recovery','potionEffectsEnabled',12]]){
    await page.locator('[data-book-page="'+chapter+'"]').click();
    const target=page.locator('[data-book-setting="'+key+'"]');
    const group=target.locator('xpath=ancestor::details[1]');
    if(await group.count()&&await group.getAttribute('open')===null)
     await group.locator(':scope > summary').click();
    await target.evaluate(node=>{
     window.__bookSettingClick=null;
     node.addEventListener('click',()=>{window.__bookSettingClick={connected:node.isConnected,
      mastery:JSON.parse(localStorage.getItem('ps-build-studio.v1')).mastery.alchemy}},
     {capture:true,once:true});
    });
    await field('mastery').fill(String(amount));await pointerClick(target);
    assert.deepEqual(await page.evaluate(()=>window.__bookSettingClick),{connected:true,mastery:amount});
    assert.equal((await stored()).attributeBuffs[key],true);
    assert.equal(await target.isChecked(),true,
     chapter+' accepts the original native click after pending mastery');
   }
   await page.locator('[data-book-page="summary"]').click();
   for(let index=0;index<4;index++){
    const group=page.locator('.stage-result-section[data-result-index="'+index+'"]');
    const heading=group.locator(':scope > summary');
    const wasOpen=await group.evaluate(node=>node.open);
    await heading.evaluate(node=>{
     window.__bookSummaryTarget=node;
     window.__bookSummaryAncestor=node.parentElement;
    });
    await field('mastery').fill(String(13+index));await pointerClick(heading);
    assert.equal(await group.evaluate(node=>node.open),!wasOpen,
     'Pending mastery preserves native disclosure '+index);
    assert.equal(await heading.evaluate(node=>node===window.__bookSummaryTarget&&
     node.parentElement===window.__bookSummaryAncestor&&node.isConnected),true);
   }
   await page.locator('#stageAttributes .stage-book-close').click();
   await field('potential').fill('26');await field('potential').press('Tab');
   await field('mastery').fill('30');await field('mastery').press('Tab');
   const originVit=page.locator('#originStats .origin-stat-input').first();
   const originPlus=originVit.locator('xpath=..').locator('.stat-step-increment');
   await page.evaluate(()=>{window.__originalOriginVit=document.querySelector('#originStats .origin-stat-input')});
   await field('potential').fill('20');await pointerClick(originPlus);
   assert.equal(await originVit.inputValue(),'4',
    'Accepting pending Path investment must preserve a single native Origin step');
   assert.equal((await stored()).points.alchemy,20);
   assert.equal((await stored()).mastery.alchemy,24);
   assert.equal(await active(originPlus),true);
   await field('mastery').fill('10');await pointerClick(originPlus);
   assert.equal(await originVit.inputValue(),'5',
    'Accepting pending mastery must preserve a single native Origin step');
   assert.equal((await stored()).mastery.alchemy,10);
   await field('potential').fill('21');await pointerClick(originVit);
   assert.equal(await active(originVit),true,'A single cross-panel pointer click must focus the existing Origin field');
   assert.equal((await stored()).points.alchemy,21);
   await field('mastery').fill('11');await pointerClick(originVit);
   assert.equal(await active(originVit),true);
   assert.equal(await originVit.evaluate(node=>node===window.__originalOriginVit),true);
   await originVit.fill('20');await pointerClick(step(field('potential'),'+'));
   assert.equal(await originVit.inputValue(),'20','The reverse step preserves the newly accepted attribute');
   assert.equal(await field('potential').inputValue(),'22');
   await originVit.fill('3');await originVit.press('Tab');
   assert.equal(await active(originPlus),true,'Native Origin Tab still follows cross-panel refreshes');
   await field('potential').fill('26');await field('potential').press('Tab');
   await field('mastery').fill('30');await field('mastery').press('Tab');
   await clearWrites();await field('potential').fill('026');await field('potential').press('Tab');
   assert.equal(await field('potential').inputValue(),'26');
   assert.equal(await active(step(field('potential'),'+')),true);
   assert.deepEqual(await pointWrites(),[],'Canonicalizing an unchanged number does not save it');
   await field('potential').fill('20');await field('potential').press('Tab');
   assert.equal(await field('potential').inputValue(),'20',locale+' commits potential on Tab');
   assert.equal(await active(step(field('potential'),'+')),true,
    'Committing branch points with Tab must reach the native next button');
   await field('potential').fill('21');await field('potential').press('Shift+Tab');
   assert.equal(await active(step(field('potential'),'-')),true,
    'Shift+Tab must reach the previous button after committing branch points');
   await field('mastery').fill('10');await field('mastery').press('Tab');
   assert.equal(await active(step(field('mastery'),'+')),true,
    'Manual mastery must preserve native Tab');
   await field('mastery').fill('11');await field('mastery').press('Shift+Tab');
   assert.equal(await active(step(field('mastery'),'-')),true);
   assert.equal(await page.evaluate(()=>Object.entries(window.__numericNodes).every(([kind,node])=>
    node===document.querySelector('[data-branch-control="alchemy:'+kind+'-number"]'))),true,
    'Ordinary numeric commits keep both original fields mounted');
   await field('mastery').fill('999');await field('mastery').press('Tab');
   assert.equal(await field('mastery').inputValue(),'11','Unavailable mastery is rejected');
   assert.equal(await active(step(field('mastery'),'+')),true);
   await field('potential').fill('2.5');await field('potential').press('Tab');
   assert.equal(await field('potential').inputValue(),'21','Fractional branch allocation is rejected');
   assert.equal(await active(step(field('potential'),'+')),true);

   await field('potential').fill('22');
   await page.locator('[data-path-branch="assassin"]').click();
   await page.locator('[data-branch-control="assassin:potential-number"]').waitFor({state:'visible'});
   assert.equal((await stored()).points.alchemy,22,
    'The edit commits before a single click opens another branch');
   await page.locator('[data-path-branch="alchemy"]').click();

   await clearWrites();await field('potential').fill('20');
   await step(field('potential'),'+').click();
   assert.equal(await field('potential').inputValue(),'21',
    'A pointer step must start from the newly accepted typed value');
   assert.deepEqual(await pointWrites(),[20,21],
    'Native blur after explicit pending commit must not save either number again');
   await clearWrites();await field('potential').fill('25');
   await step(field('potential'),'-').click();
   assert.equal(await field('potential').inputValue(),'24');
   assert.deepEqual(await pointWrites(),[25,24]);
   await field('potential').fill('2.5');await step(field('potential'),'+').click();
   assert.equal(await field('potential').inputValue(),'25',
    'Rejected pending branch input restores the accepted state before stepping');
   await clearWrites();await field('potential').fill('999');
   await step(field('potential'),'+').click();
   assert.equal(await field('potential').inputValue(),'46',
    'ARCHER Alchemy stays within source cap 50 minus four starting points');
   assert.deepEqual(await pointWrites(),[46]);
   await clearWrites();await field('mastery').fill('20');await step(field('mastery'),'+').click();
   assert.equal(await field('mastery').inputValue(),'21');
   assert.deepEqual(await page.evaluate(()=>window.__numericWrites.map(x=>x.mastery.alchemy)),[20,21],
    'Manual mastery does not repeat either save during native blur or pointerup');
   await field('mastery').fill('25');await step(field('mastery'),'-').click();
   assert.equal(await field('mastery').inputValue(),'24');
   await clearWrites();await field('mastery').fill('999');await step(field('mastery'),'+').click();
   assert.equal(await field('mastery').inputValue(),'25');
   assert.deepEqual(await page.evaluate(()=>window.__numericWrites.map(x=>x.mastery.alchemy)),[25]);

   const range=page.locator('[data-branch-control="alchemy:potential-range"]');
   await range.focus();await range.press('ArrowLeft');await range.press('ArrowLeft');
   assert.equal(await range.inputValue(),'48');assert.equal(await active(range),true);
   const rect=await range.boundingBox();
   await page.mouse.move(rect.x+rect.width*.34,rect.y+rect.height/2);await page.mouse.down();
   await page.mouse.move(rect.x+rect.width*.4,rect.y+rect.height/2,{steps:10});await page.mouse.up();
   assert.equal(await range.inputValue(),'35');assert.equal(await active(range),true,
    'Existing native range drag still commits and retains its control');
   const beforeHold=Number(await field('potential').inputValue());
   const hold=step(field('potential'),'+'),button=await hold.boundingBox();
   await page.mouse.move(button.x+button.width/2,button.y+button.height/2);
   await page.mouse.down();await page.waitForTimeout(600);await page.mouse.up();
   const afterHold=Number(await field('potential').inputValue());
   assert.ok(afterHold>beforeHold+1&&afterHold<=46,'Press-hold repeats within the source cap');
   await page.waitForTimeout(180);
   assert.equal(Number(await field('potential').inputValue()),afterHold,'Release stops repetition');

   const vit=page.locator('#originStats .origin-stat-input').first();
   const originStep=sign=>vit.locator('xpath=..').locator(
    sign==='+'?'.stat-step-increment':'.stat-step-decrement');
   await clearWrites();await vit.fill('20');await originStep('+').click();
   assert.equal(await vit.inputValue(),'21','Origin step accepts pending absolute VIT first');
   assert.deepEqual(await page.evaluate(()=>window.__numericWrites.map(x=>x.stats['Выносливость'])),
    [17,18],'Race/class base three stays separate from invested VIT; blur does not save again');
   await vit.fill('20');await originStep('-').click();assert.equal(await vit.inputValue(),'19');
   await vit.fill('20.5');await originStep('+').click();assert.equal(await vit.inputValue(),'21',
    'Origin retains its existing truncation rule before applying the step');
   await vit.fill('');await originStep('-').click();assert.equal(await vit.inputValue(),'20',
    'An empty Origin value restores the current accepted value before decrement');
   await vit.fill('999');await originStep('+').click();
   assert.ok(Number(await vit.inputValue())<=99);
   assert.equal(await originStep('+').isDisabled(),true,'Level budget still bounds the accepted attribute');
   // Native pointerdown can accept pending text before deciding whether the
   // previously disabled step is now allowed. Do not force-enable the button.
   await vit.fill('20');await pointerClick(originStep('+'));
   assert.equal(await vit.inputValue(),'21','A previously capped + uses the newly freed budget');
   await vit.fill('3');await vit.press('Tab');
   assert.equal(await originStep('-').isDisabled(),true);
   await vit.fill('20');await pointerClick(originStep('-'));
   assert.equal(await vit.inputValue(),'19','A previously disabled - can refund the newly accepted value');
   const originBefore=Number(await vit.inputValue()),originButton=await originStep('+').boundingBox();
   await page.mouse.move(originButton.x+originButton.width/2,originButton.y+originButton.height/2);
   await page.mouse.down();await page.waitForTimeout(600);await page.mouse.up();
   const originAfter=Number(await vit.inputValue());
   assert.ok(originAfter>originBefore+1,'Origin pointer hold still repeats after pending-number commits');
   await page.waitForTimeout(180);assert.equal(Number(await vit.inputValue()),originAfter);
   const ending=await stored();
   for(const key of ['race','gender','job','level','equipment','souls','refinements','gems'])
    assert.deepEqual(ending[key],initial[key],key+' must remain unchanged');
   assert.equal(ending.stats['Сноровка'],initial.stats['Сноровка']);
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   assert.deepEqual((await stored()).points,ending.points);
   assert.deepEqual((await stored()).mastery,ending.mastery);
   assert.deepEqual((await stored()).stats,ending.stats);
   assert.equal(await page.locator('html').getAttribute('lang'),locale);
   // Refunding a forbidden legacy branch changes Growth's structure only.
   // Its final full render must still retain the clicked Origin control.
   await page.evaluate(()=>{
    const saved=JSON.parse(localStorage.getItem('ps-build-studio.v1'));
    Object.assign(saved,{job:0,branch:'alchemy',points:{alchemy:2},stats:{},
     masteryAuto:false,masteryFormat:2,mastery:{}});
    localStorage.setItem('ps-build-studio.v1',JSON.stringify(saved));
    sessionStorage.setItem('ps-studio-navigation.v2',JSON.stringify({
     origin:'stats',skillGroup:'tactics',groupTouched:true,expandedBranch:'alchemy'}));
   });
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await field('potential').waitFor({state:'visible'});
   const baseVit=Number(await originVit.inputValue());
   await recordWrites();
   await originPlus.evaluate(node=>{window.__legacyOriginStep=node});
   await field('potential').fill('0');await pointerClick(originPlus);
   assert.equal(await field('potential').isDisabled(),true);
   assert.equal((await stored()).points.alchemy,0);
   assert.equal(Number(await originVit.inputValue()),baseVit+1);
   assert.equal(await originPlus.evaluate(node=>node===window.__legacyOriginStep),true);
   assert.equal(await active(originPlus),true);
   assert.deepEqual(await page.evaluate(()=>window.__numericWrites.map(x=>
    [x.points.alchemy,x.stats['Выносливость']??0])),[[0,0],[0,1]],
    'The final refund saves once before exactly one Origin step, without reentrant writes');
   await page.locator('[data-path-branch="archery"]').click();
   const next=page.locator('[data-branch-control="archery:potential-number"]');
   await clearWrites();
   await next.fill('1');await next.press('Tab');
   await next.fill('2');await next.press('Tab');
   assert.equal(await next.inputValue(),'2');
   assert.equal(await active(step(next,'+')),true);
   assert.deepEqual(await page.evaluate(()=>window.__numericWrites.map(x=>x.points.archery)),[1,2],
    'Subsequent ordinary numeric commits remain enabled after the structural refund');
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium numeric commit: native Tab/Shift+Tab, single click, pending +/- without duplicate saves, caps, hold, range and RU/EN reload');
}
