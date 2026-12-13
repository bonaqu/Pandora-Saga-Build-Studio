import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const sourceFile=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const originTables=JSON.parse(sourceFile('data/os/tables.json'));
const originClasses=JSON.parse(sourceFile('data/os/classes.json'));
const originJobKeys=JSON.parse(sourceFile('pandora-studio-app.js')
 .match(/const jobKeys=(\[[^\n]+\]);/)[1].replaceAll("'",'"'));
const originStatNames=['Выносливость','Сила','Ловкость','Сноровка','Дух','Интеллект'];

// Real calculator invocation count under current game data. No synthetic
// formula and no production API calls: every remote request is blocked.
export async function runOriginSharedSnapshotSmoke(browser,base){
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 const saved={race:1,gender:0,job:8,level:45,name:'Single-pass derived stats',
  stats:{'Сноровка':3},points:{archery:25},masteryAuto:true,
  equipment:{},souls:{},refinements:{},gems:{},
  vitalsBuffs:{guildHp:0,guildMp:0},attributeBuffs:{guildAll:0,priestEnabled:false}};
 await context.addInitScript(value=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify(value));
 },saved);
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  // Wait until the mandatory D1 modal actually releases native inert.
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>
   document.querySelector('#catalogStatus')?.textContent.includes('навыков')&&
   document.querySelector('#originHp')?.textContent!=='—',
   null,{timeout:25000});
  await page.locator('#hero').click();
  const book=page.locator('#stageAttributes');
  await book.waitFor({state:'visible'});
  const total=label=>page.locator('#stageBookPanel .stage-result-tile')
   .filter({hasText:label}).locator('strong');
  assert.equal(Number(await total('Шанс крита').innerText().then(v=>v.replace('%',''))),1);
  const firstHp=Number(await page.locator('#originHp').innerText());

  await page.evaluate(()=>{
   const original=window.PandoraOSCalculator;
   window.__originBaseCalls=0;
   window.PandoraOSCalculator={...original,base:(...args)=>{
    window.__originBaseCalls++;return original.base(...args);
   }};
  });
  const count=()=>page.evaluate(()=>window.__originBaseCalls);
  const clear=()=>page.evaluate(()=>{window.__originBaseCalls=0});
  await book.locator('[data-book-page="buffs"]').click();
  const guild=page.locator('#stageBookPanel [data-book-section="guild"]');
  assert.equal(await guild.getAttribute('open'),null,'Guild starts collapsed');
  await guild.locator('summary').click();
  await clear();
  await page.locator('#stageBookPanel [data-book-setting="guildAll"]').selectOption('1');
  assert.equal(await count(),1,
   'A guild-stat change must calculate once, not separately for Origin, Book and vitals');
  await book.locator('[data-book-page="summary"]').click();
  assert.equal(Number((await total('Шанс крита').innerText()).replace('%','')),2,
   '9 DEX + one guild stat must cross the 10 DEX critical breakpoint');
  await book.locator('[data-book-page="buffs"]').click();

  await clear();
  await page.locator('#stageBookPanel [data-book-setting="guildHp"]').selectOption('5');
  assert.equal(await count(),1,
   'A guild-HP change must reuse one snapshot between vitals and enhancement readout');
  const secondHp=Number(await page.locator('#originHp').innerText());
  assert.ok(secondHp>firstHp,'Guild HP changed but the Origin vitals did not');

  await clear();
  await page.locator('#level').evaluate(node=>{
   node.value='46';node.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.ok(await count()<=3,
   'A full site redraw should reuse one snapshot across the three Origin panels');
  await book.locator('[data-book-page="summary"]').click();
  assert.equal(Number((await total('Шанс крита').innerText()).replace('%','')),2);
  assert.equal(await book.isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log('Chromium shared Origin snapshot passed: guild+1 DEX, guild HP and level redraw with bounded base() passes');
 }finally{await context.close()}
 await runClearOriginTabsRegression(browser,base);
}

// Exercise the approved picker through its real controls and source models.
// This belongs to the existing Origin flow, not a second test entrypoint.
async function runClearOriginTabsRegression(browser,base){
 const seed={race:1,gender:0,job:10,level:50,name:'Clear Origin regression',
  racialPassiveId:900020002,stats:Object.fromEntries(originStatNames.map(name=>[name,0])),
  points:{archery:15},masteryAuto:true,
  equipment:{0:{id:2422},5:{id:13041},11:{id:21001}},
  souls:{5:[{id:103001},{id:103002}]},soulOwners:{5:'13041'},
  socketCapacities:{'5:13041':2,'11:21001':1},
  refinements:{'0:2422':3,'5:13041':4},
  gems:{'0:2422':{type:'physical',element:'ice'},'5:13041':{type:'physical',element:'ice'}},
  attributeBuffs:{priestEnabled:false}};
 const gearKeys=['equipment','souls','soulOwners','socketCapacities','refinements','gems'];
 const classRecords=originJobKeys.map((key,index)=>({key,index,
  parent:originClasses[key]?.parent||null}));
 assert.equal(classRecords.length,28,'All source classes remain part of the selection flow');
 const start=async(locale,draft)=>{
  const context=await browser.newContext({viewport:{width:1920,height:850},deviceScaleFactor:1});
  await context.addInitScript(({locale,draft})=>{
   if(sessionStorage.getItem('origin-clear-seeded'))return;
   sessionStorage.setItem('origin-clear-seeded','1');
   localStorage.setItem('ps-build-lang',locale);
   if(draft)localStorage.setItem('ps-build-studio.v1',JSON.stringify(draft));
  },{locale,draft});
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
   route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelectorAll('[data-race-preview]').length===6);
  const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  const gear=async()=>{
   const saved=await stored();
   return Object.fromEntries(gearKeys.map(key=>[key,saved?.[key]]));
  };
  const chooseClass=async(key)=>{
   await page.locator('[data-origin-tab="class"]').click();
   await page.locator('#classGrid .class-wizard-step').first().click();
   const path=[];
   for(let current=classRecords.find(row=>row.key===key);current;
    current=classRecords.find(row=>row.key===current.parent))path.unshift(current);
   for(const node of path){
    const peers=classRecords.filter(row=>row.parent===node.parent);
    const previous=(await stored())?.job;
    await page.locator('#classGrid .class-wizard-choice').nth(
     peers.findIndex(row=>row.key===node.key)).click();
    const hasChildren=classRecords.some(row=>row.parent===node.key);
    if(hasChildren)assert.equal((await stored())?.job,previous,
     locale+': navigating to '+node.key+' must not silently select that class');
   }
   const target=classRecords.find(row=>row.key===key);
   if(classRecords.some(row=>row.parent===key))
    await page.locator('#classGrid .class-current-select').click();
   assert.equal((await stored()).job,target.index,locale+': explicit source class '+key);
   assert.equal(await page.locator('#originSummary').getAttribute('data-job'),String(target.index));
   assert.equal(await page.locator('#classGrid .class-current-select').getAttribute('aria-pressed'),'true');
  };
  const sourceStats=()=>page.evaluate(({tables,classes,jobKeys,names})=>{
   const state=JSON.parse(localStorage.getItem('ps-build-studio.v1'));
   const klass=classes[jobKeys[state.job]],model=window.PandoraAttributeProgression;
   const snapshot=model.snapshot({tables,
    race:window.PandoraGameNavigation.raceKeys[state.race],
    klass:klass.baseClass||jobKeys[state.job],level:state.level,
    added:names.map(name=>window.PandoraOSCalculator.statAllocationValue(state.stats?.[name])),
    caps:klass.statCaps});
   return{...snapshot,costs:names.map((_name,i)=>model.nextCost(snapshot,i))};
  },{tables:originTables,classes:originClasses,jobKeys:originJobKeys,names:originStatNames});
  const assertFit=async(label)=>{
   await page.mouse.move(1,1);
   const fit=await page.evaluate(()=>{
    const panel=document.querySelector('[data-origin-section]:not([hidden])');
    const nodes=[...document.querySelectorAll('.workspace>.left button,.workspace>.left input')]
     .filter(node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden');
    const bounds=document.querySelector('.workspace>.left').getBoundingClientRect();
    return{height:innerHeight,full:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight),
     scroll:scrollY,originOverflow:panel.scrollHeight-panel.clientHeight,
     missed:nodes.filter(node=>{
      const box=node.getBoundingClientRect(),hit=document.elementFromPoint(
       box.left+box.width/2,box.top+box.height/2);
      return box.top<bounds.top-1||box.bottom>bounds.bottom+1||!(hit===node||node.contains(hit));
     }).map(node=>node.id||node.className),
     gear:[...document.querySelectorAll('.equipment-rail .equipment-slot')].filter(node=>{
      const box=node.getBoundingClientRect();return box.top>=0&&box.bottom<=innerHeight;
     }).length};
   });
   assert.ok(fit.full<=fit.height+1,locale+'/'+label+': document overflow '+JSON.stringify(fit));
   assert.ok(fit.originOverflow<=1,locale+'/'+label+': Origin must fit '+JSON.stringify(fit));
   assert.equal(fit.scroll,0,locale+'/'+label+': controls must not scroll the page');
   assert.equal(fit.gear,14,locale+'/'+label+': every equipment slot stays visible');
   assert.deepEqual(fit.missed,[],locale+'/'+label+': actual Origin controls must be reachable');
  };
  return{context,page,stored,gear,chooseClass,sourceStats,assertFit,errors};
 };
 for(const locale of ['ru','en']){
  const fresh=await start(locale,null);
  try{
   const {page,stored}=fresh;
   const untouched=await stored();
   assert.equal(untouched?.race??null,null);assert.equal(untouched?.job??null,null);
   for(let race=0;race<6;race++){
    await page.locator('[data-race-preview="'+race+'"]').click();
    assert.equal(await page.locator('#raceGrid').getAttribute('data-preview-race'),String(race));
    assert.equal(await page.locator('[data-race-gender]:visible').count(),race<2?2:0);
    assert.deepEqual(await stored(),untouched,locale+': a preview may not persist a fresh hero');
    await fresh.assertFit('fresh-race-'+race);
   }
   for(const height of [850,900]){
    await page.setViewportSize({width:1920,height});
    for(const tab of ['race','class','stats']){
     await page.locator('[data-origin-tab="'+tab+'"]').click();
     await fresh.assertFit('fresh-'+height+'-'+tab);
    }
   }
   assert.deepEqual(fresh.errors,[]);
  }finally{await fresh.context.close()}

  const filled=await start(locale,seed);
  try{
   const {page,stored,gear,chooseClass,sourceStats}=filled;
   const baseline=await stored(),preservedGear=await gear();
   assert.equal(await page.locator('#originSummary').getAttribute('data-race'),'1');
   assert.equal(await page.locator('#originSummary').getAttribute('data-gender'),'0');
   assert.equal(await page.locator('#originSummary').getAttribute('data-level'),'50');
   for(let race=0;race<6;race++){
    await page.locator('[data-race-preview="'+race+'"]').click();
    assert.deepEqual(await stored(),baseline,locale+': changing a race preview is read-only');
    assert.equal(await page.locator('#originSummary').getAttribute('data-race'),'1',
     'The summary describes the committed hero, not the current preview');
   }
   await page.locator('[data-race-preview="1"]').click();
   await page.locator('[data-race-gender="1"]').click();
   assert.deepEqual(await stored(),baseline,locale+': changing preview gender waits for confirmation');
   await page.locator('#originRaceConfirm').click();
   assert.equal((await stored()).gender,1);
   assert.equal((await stored()).racialPassiveId,baseline.racialPassiveId,
    'A gender-only confirmation preserves the selected racial passive');
   assert.deepEqual(await gear(),preservedGear);
   await page.locator('[data-race-preview="0"]').click();
   await page.locator('[data-race-gender="0"]').click();
   await page.locator('#originRaceConfirm').click();
   assert.equal((await stored()).race,0);assert.equal((await stored()).gender,0);
   assert.equal((await stored()).racialPassiveId,null,
    'Committing a different race clears only the incompatible passive');
   assert.deepEqual(await gear(),preservedGear);
   await page.locator('[data-race-preview="1"]').click();
   await page.locator('[data-race-gender="0"]').click();
   await page.locator('#originRaceConfirm').click();

   for(const row of classRecords){
    await chooseClass(row.key);
    await filled.assertFit('class-'+row.key);
    assert.deepEqual(await gear(),preservedGear,'Class requirements may not delete stored item customizations');
   }
   await chooseClass('PREDATOR');
   await page.locator('[data-origin-tab="stats"]').click();
   assert.equal(await page.locator('#originStats .origin-stat-input:visible').count(),6);
   assert.equal(await page.locator('#originStats .stat-step-decrement:visible,#originStats .stat-step-increment:visible').count(),12);
   const checkStats=async()=>{
    const model=await sourceStats();
    assert.deepEqual(await page.locator('#originStats .origin-stat-input')
     .evaluateAll(nodes=>nodes.map(node=>Number(node.value))),model.values);
    assert.deepEqual((await page.locator('#originStatSummary').innerText()).match(/\d+/g).map(Number),
     [model.remaining,model.total,model.spent]);
    assert.deepEqual(await page.locator('#originStats .origin-stat-row')
     .evaluateAll(nodes=>nodes.map(node=>node.dataset.originStatCost?Number(node.dataset.originStatCost):null)),model.costs);
    for(let i=0;i<6;i++)assert.match(await page.locator('#originStats .origin-stat-cost').nth(i).innerText(),
     new RegExp(String(model.costs[i])),'Visible cost must come from the same real attribute progression');
    assert.deepEqual(await gear(),preservedGear);
    return model;
   };
   const before=await checkStats(),hpBefore=Number(await page.locator('#originHp').innerText());
   const vit=page.locator('#originStats .origin-stat-row').first();
   const input=vit.locator('.origin-stat-input'),plus=vit.locator('.stat-step-increment'),minus=vit.locator('.stat-step-decrement');
   await input.fill(String(before.values[0]+1));await input.press('Tab');
   const after=await checkStats();
   assert.equal(after.spent-before.spent,before.costs[0]);
   assert.equal((await stored()).stats[originStatNames[0]],1,
    'Typing an absolute stat must save only its investment above the racial base');
   assert.ok(Number(await page.locator('#originHp').innerText())>hpBefore,
    'Committing Vitality must refresh the existing HP formula immediately');
   await plus.focus();await page.keyboard.press('Enter');
   assert.equal(Number(await input.inputValue()),before.values[0]+2,'Keyboard plus adds exactly one');
   await minus.click();
   assert.equal(Number(await input.inputValue()),before.values[0]+1,'Pointer release must not double-count');
   await plus.hover();await page.mouse.down();await page.waitForTimeout(600);await page.mouse.up();
   const repeated=Number(await input.inputValue());
   assert.ok(repeated>=before.values[0]+3,'Holding plus must repeat through the real allocation model');
   await page.waitForTimeout(180);
   assert.equal(Number(await input.inputValue()),repeated,'Release must stop repeated investment');
   await checkStats();
   const level=page.locator('#originLevelNumber');
   await level.fill('45');await level.press('Tab');
   assert.equal((await stored()).level,45);assert.equal(await page.locator('#level').inputValue(),'45');
   assert.equal(await page.locator('#originSummary').getAttribute('data-level'),'45');
   await checkStats();
   await level.fill('50');await level.press('Tab');
   const validLevelState=await stored();
   for(const invalid of ['', '50.5']){
    await level.fill(invalid);await level.press('Tab');
    assert.equal(await level.inputValue(),'50','A blank or fractional level restores the last valid source value');
    assert.deepEqual(await stored(),validLevelState,'Invalid direct level input cannot change the saved hero');
   }
   for(const height of [850,900]){
    await page.setViewportSize({width:1920,height});
    await filled.assertFit('filled-'+height+'-stats');
   }
   const final=await stored();
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   assert.deepEqual(await stored(),final,'The same persisted hero must survive a full reload');
   assert.deepEqual(filled.errors,[]);
   console.log('Clear Origin passed '+locale+': six previews, explicit commit, gender/passives, '+
    'all 28 source classes, original equipment, real costs/HP, keyboard/hold and 850/900px bounds');
  }finally{await filled.context.close()}
 }
}
