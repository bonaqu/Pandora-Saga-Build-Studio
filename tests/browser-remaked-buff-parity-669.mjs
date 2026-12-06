import assert from 'node:assert/strict';

export async function runRemakedBuffParity669Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1100,height:860}});
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const probe=await page.evaluate(async()=>{
   await window.PandoraHeroBookLoader.ensure();
   const names=['data/os/skills.json','data/os/meta.json','data/os/strings.en.json',
    'data/os/classes.json'];
   const [skills,meta,english,classes]=await Promise.all(names.map(async name=>{
    const r=await fetch(name);if(!r.ok)throw Error('Missing '+name);
    return r.json();
   }));
   const buffs=window.PandoraRemakedBuffs,C=window.PandoraOSCalculator;
   if(!buffs||!C)throw Error('Missing buff and calculator source');
   const rows=buffs.choices({skills,classCatalog:classes,englishSkills:english.skills,
    jobKey:'WARRIOR',level:45,weapon:{kind:'1H_AXE'},
    branchMasteries:{brush:20,defense:21},
    branchLabels:meta.branchLabels||{},englishBranches:english.branches||{}});
   const host=document.createElement('div');
   host.id='buff-parity-qa';host.style='width:790px;min-height:680px;';
   document.body.append(host);
   const terms={skills,classes,englishSkills:english.skills,
    branchLabels:meta.branchLabels||{},englishBranches:english.branches||{}};
   window.__buffQARows=rows;window.__buffQATerms=terms;
   window.__buffQAUpdates=[];
   window.PandoraStageAttributes.render(host,{
    page:'buffs',remakedBuffRows:rows,modifiers:null,
    gameTerms:terms,buffs:{remakedSkillIds:[],priestEnabled:false},
    vitalsBuffs:{},honorTitles:C.honorTitles,
    skillIconForId:id=>'assets/skills/icons/skill_'+id+'.webp',
    availability:{combatWarCry:true,combatWindAssist:true,
     combatWindBlessing:true},
    onBuff:(key,value)=>window.__buffQAUpdates.push([key,value])
   });
   return {count:rows.length,extras:rows.filter(x=>!x.existing).length,
    mass:rows.find(x=>x.id===100055001)?.available,
    cold:rows.find(x=>x.id===142051001)?.reason,
    iron:rows.find(x=>x.id===168052001)?.available};
  });
  assert.equal(probe.count,36);
  assert.equal(probe.extras,21);
  assert.equal(probe.mass,true);
  assert.match(probe.cold,/21/);
  assert.equal(probe.iron,true);

  const party=page.locator('#buff-parity-qa .stage-book-buff-group')
   .filter({hasText:'Усиления от союзников'});
  const personal=page.locator('#buff-parity-qa .stage-book-buff-group')
   .filter({hasText:'Личные умения'});
  assert.equal(await party.count(),1);
  assert.equal(await personal.count(),1);
  assert.equal(await party.getAttribute('open'),null,
   'Party buffs start collapsed');
  assert.equal(await personal.getAttribute('open'),null,
   'Personal buffs start collapsed');
  await party.locator('summary').click();
  await personal.locator('summary').click();
  const groupBuff=party.locator('[data-book-setting="legacySkill:100055001"]');
  const blessing=party.locator('[data-book-setting="legacySkill:330004001"]');
  const coldBlood=personal.locator('[data-book-setting="legacySkill:142051001"]');
  const ironScale=personal.locator('[data-book-setting="legacySkill:168052001"]');
  assert.equal(await groupBuff.isEnabled(),true);
  assert.equal(await blessing.isEnabled(),true);
  assert.equal(await coldBlood.isDisabled(),true);
  assert.match(await coldBlood.locator('xpath=..').innerText(),/21/);
  assert.equal(await ironScale.isEnabled(),true);
  await groupBuff.check();
  assert.deepEqual(await page.evaluate(()=>window.__buffQAUpdates),
   [['legacySkill:100055001',true]]);

  await page.evaluate(()=>{
   document.documentElement.lang='en';
   const rows=window.__buffQARows,host=document.querySelector('#buff-parity-qa');
   window.PandoraStageAttributes.render(host,{
    page:'buffs',remakedBuffRows:rows,modifiers:null,
    gameTerms:window.__buffQATerms,buffs:{remakedSkillIds:[100055001],
     priestEnabled:false},vitalsBuffs:{},
    skillIconForId:id=>'assets/skills/icons/skill_'+id+'.webp',
    availability:{combatWarCry:true,combatWindAssist:true,combatWindBlessing:true}
   });
  });
  const ally=page.locator('#buff-parity-qa .stage-book-buff-group')
   .filter({hasText:'Ally buffs'});
  assert.equal(await ally.count(),1);
  assert.equal(await ally.locator('[data-book-setting="legacySkill:100055001"]').isChecked(),true);
  assert.equal(await ally.locator('[data-book-setting="legacySkill:330004001"]').isEnabled(),true);
  // Three old static Book labels must follow a TEST-COPY of the official
  // source FV1, never the number frozen in old Remaked descriptions.
  const sourceProof=await page.evaluate(async()=>{
   const classes=await (await fetch('data/os/classes.json')).json();
   const local=structuredClone(window.__buffQATerms.skills);
   local['260008001'].funcs[0].fv1[3]=107;
   local['260002001'].funcs[0].fv1[3]=36;
   local['213702001'].funcs[0].fv1[3]=44;
   const self=[260008001,260002001,213702001];
   const options={skills:local,classCatalog:classes,jobKey:'SNIPER',level:45,
    weapon:{kind:'CROSSBOW'},branchMasteries:{warding:41},
    branchCaps:classes.SNIPER.branchCaps,stats:{agi:70}};
   const rows=window.PandoraRemakedBuffs.choices({
    ...options,englishSkills:window.__buffQATerms.englishSkills
   });
   const info={skills:local,englishSkills:window.__buffQATerms.englishSkills,
    classes,branchLabels:window.__buffQATerms.branchLabels,
    englishBranches:window.__buffQATerms.englishBranches};
   const host=document.querySelector('#buff-parity-qa');
   const render=(language)=>{
    document.documentElement.lang=language;
    window.PandoraStageAttributes.render(host,{
     page:'buffs',remakedBuffRows:rows,modifiers:{stats:{agi:70}},
     gameTerms:info,buffs:{remakedSkillIds:self,priestEnabled:false},
     vitalsBuffs:{},heroJobKey:'SNIPER',heroLevel:45,
     heroMasteries:{warding:41},heroBranchCaps:classes.SNIPER.branchCaps,
     heroWeaponKind:'CROSSBOW',skillIconForId:()=>null
    });
    return Object.fromEntries(self.map(id=>{
     const checkbox=host.querySelector('[data-book-setting="legacySkill:'+id+'"]');
     return [id,checkbox?.parentElement?.textContent||''];
    }));
   };
   return {ru:render('ru'),en:render('en')};
  });
  for(const [language,labels] of [
   ['RU',[[260008001,'Уклонение +107'],[260002001,'Коэффициент передвижения +36'],
    [213702001,'Коэффициент интервала атаки +44']]],
   ['EN',[[260008001,'Evasion +107'],[260002001,'Movement coefficient +36'],
    [213702001,'Attack-interval coefficient +44']]]
  ])for(const [id,expected] of labels){
   const text=sourceProof[language.toLowerCase()][id];
   assert.ok(text.includes(expected),language+' source magnitude '+id+': '+text);
   assert.ok((language==='RU'?/\(модель\)/:/\(model\)/).test(text),
    language+' explicit model confidence '+id);
  }
  await runFixedPartySourceParity1111(page);
  await runAllySourceParity1106(page);
  await runPeaceSourceParity1108(page);
  await runFreeWindSourceParity1109(page);
  await runPriestSourceParity1110(page);
  await runFixedPartyNameBounds1111(page);
  assert.deepEqual(errors,[]);
  console.log('Chromium 975: 3 OS-sourced self-buff amounts and RU/EN copy follow edited FV1 test records');
  console.log('Chromium 669: 36 verified Remaked buff slots, 21 additional choices, any party recipient, self 21-mastery gate and RU/EN');
 }finally{await context.close()}
}

async function runFixedPartyNameBounds1111(page){
 // Exercise the real responsive Book, including its icons and narrow inner
 // column. A wide detached QA host cannot reveal clipped source-skill names.
 await page.evaluate(()=>document.querySelector('#buff-parity-qa')?.remove());
 await page.locator('#locale [data-locale="en"]').click();
 const records=[];
 for(const width of [390,768])for(const language of ['ru','en']){
  await page.setViewportSize({width,height:900});
  await page.locator('#locale [data-locale="'+language+'"]').click();
  await page.waitForFunction(language=>document.documentElement.lang===language,language);
  if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="buffs"]').click();
  const first=page.locator('#stageAttributes [data-book-setting="legacySkill:100055001"]'),
   group=first.locator('xpath=ancestor::details[1]');
  if(await group.getAttribute('open')===null)await group.locator(':scope > summary').click();
  await first.scrollIntoViewIfNeeded();
  await page.evaluate(()=>document.fonts.ready);
  const names=await page.evaluate(()=>[100055001,330004001,320002001].map(id=>{
   const input=document.querySelector('#stageAttributes [data-book-setting="legacySkill:'+id+'"]'),
    row=input.closest('.stage-book-check'),copy=row.querySelector('.stage-combat-buff-copy'),
    copyBox=copy.getBoundingClientRect(),rowBox=row.getBoundingClientRect(),
    walker=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT,{
     acceptNode:node=>node.parentElement.closest('small')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}),
    rects=[],parts=[];
   while(walker.nextNode()){
    const node=walker.currentNode;if(!node.textContent.trim())continue;
    parts.push(node.textContent);const range=document.createRange();range.selectNodeContents(node);
    for(const rect of range.getClientRects())if(rect.width&&rect.height)
     rects.push({left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom});
   }
   return {id,name:parts.join(''),rects,clientWidth:copy.clientWidth,scrollWidth:copy.scrollWidth,
    copy:{left:copyBox.left,right:copyBox.right,top:copyBox.top,bottom:copyBox.bottom},
    row:{left:rowBox.left,right:rowBox.right,top:rowBox.top,bottom:rowBox.bottom}};
  }));
  for(const name of names){
   const label=width+' '+language+' '+name.id+' '+name.name;
   assert.ok(name.name.length>0&&name.rects.length>0,label+' has rendered source text');
   assert.ok(name.scrollWidth<=name.clientWidth+1,label+' source copy does not overflow: '+
    name.scrollWidth+'/'+name.clientWidth);
   for(const rect of name.rects){
    assert.ok(rect.left>=name.copy.left-1&&rect.right<=name.copy.right+1,
     label+' every source-name line fits the copy column');
    assert.ok(rect.left>=name.row.left-1&&rect.right<=name.row.right+1&&
     rect.top>=name.row.top-1&&rect.bottom<=name.row.bottom+1,
     label+' every source-name line fits the skill row');
   }
  }
  records.push({width,language,names});
 }
 console.log('Chromium fixed party1111 names: '+records.length*3+
  ' actual source-name Range bounds, 390/768 RU/EN, no clipped text inside responsive Book rows');
}

async function runFixedPartySourceParity1111(page){
 const records=await page.evaluate(()=>{
  const C=window.PandoraOSCalculator,B=window.PandoraRemakedBuffs,
   original=window.__buffQATerms,host=document.querySelector('#buff-parity-qa'),
   entries=[[100055001,'massConcentration'],[330004001,'divineBlessing'],
    [320002001,'blessedRepose']],ids=entries.map(([id])=>id),
   zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0},out=[];
  const cases=['current','zero','hundred','source-level','source-fv2','source-negative',
   'source-overflow','source-power','source-weapon','source-damage','source-action',
   'missing-all','caster-missing','caster-id','caster-inherited-record','classes-empty']
   .map(name=>({name}));
  cases.push(...ids.map(id=>({name:'missing-one',id})));
  for(const entry of cases)for(const language of ['ru','en'])for(const alias of [false,true]){
   const skills=structuredClone(original.skills);
   let classes=structuredClone(original.classes);
   const casters=[...new Set(ids.flatMap(id=>Object.keys(skills[id].classes)))];
   for(const id of ids){
    const skill=skills[id];
    if(entry.name==='zero'||entry.name==='hundred')
     for(const effect of skill.funcs)effect.fv1[3]=entry.name==='zero'?0:100;
    if(entry.name==='source-level')skill.charLevel++;
    if(entry.name==='source-fv2')skill.funcs[0].fv2[3]=1;
    if(entry.name==='source-negative')skill.funcs[0].fv1[3]=-1;
    if(entry.name==='source-overflow')skill.funcs[0].fv1[3]=101;
    if(entry.name==='source-power')skill.powerStat='VIT';
    if(entry.name==='source-weapon')skill.weaponUse=['1H_AXE'];
    if(entry.name==='source-damage')skill.damage={type:'MAGIC'};
    if(entry.name==='source-action')skill.funcs.push(structuredClone(skill.funcs[0]));
    if(entry.name==='missing-all'||entry.name==='missing-one'&&entry.id===id)delete skills[id];
   }
   if(entry.name==='caster-missing')for(const key of casters)delete classes[key];
   if(entry.name==='caster-id')for(const key of casters)classes[key].id='WARRIOR';
   if(entry.name==='caster-inherited-record'){
    const inherited=Object.fromEntries(casters.map(key=>[key,classes[key]]));
    for(const key of casters)delete classes[key];
    Object.setPrototypeOf(classes,inherited);
   }
   if(entry.name==='classes-empty')classes={};
   const buffs={priestEnabled:false,priestSpi:134,priestBlessing:500,priestHymn:66,
    allyNaturalLevel:56,allyPeaceSpi:'134',allyPeaceHymn:46,
    remakedSkillIds:ids.filter(id=>!alias||id!==330004001),
    resistanceSkillIds:alias?[330004001,410003001]:[410003001]},before=JSON.stringify(buffs);
   const modifiers=C.base({classData:original.classes.WARRIOR,
    raceData:{vit:10,str:9,agi:3,dex:5,spi:5,int:2},jobData:zero,allocation:zero,level:45,
    attributeBuffs:buffs,combatContext:{jobKey:'WARRIOR',skillCatalog:skills,allyClasses:classes}}),
    rows=B.choices({skills,classCatalog:classes,selected:buffs.remakedSkillIds,
     englishSkills:original.englishSkills,jobKey:'WARRIOR',level:45,branchMasteries:{},
     branchCaps:original.classes.WARRIOR.branchCaps}),
    previews=C.alliedRecipientPreviews({skillCatalog:skills,classCatalog:classes,combat:modifiers.combat});
   const render=(direct=false)=>{
    document.documentElement.lang=language;
    window.PandoraStageAttributes.render(host,{page:'buffs',buffs,modifiers,
     remakedBuffRows:direct?[]:rows,gameTerms:{...original,skills,classes},
     resistanceSkillChoices:C.resistanceSkillChoices(skills),skillIconForId:()=>null});
    out.push({entry,language,alias,direct,unchanged:JSON.stringify(buffs)===before,
     configured:Number(host.querySelector('.stage-buff-overview>strong').textContent),
     rows:entries.map(([id,kind])=>{
      const key='legacySkill:'+id,input=host.querySelector('[data-book-setting="'+key+'"]'),
       summary=host.querySelector('[data-book-buff-summary="'+key+'"]'),
       reason=host.querySelector('[data-book-ally-unapplied="'+key+'"]'),row=rows.find(row=>row.id===id);
      return {id,exists:Boolean(input),checked:input?.checked,disabled:input?.disabled,
       source:Boolean(C.alliedBuffSource({id,skillCatalog:skills,classCatalog:classes})),
       available:row.available,counted:row.counted,bonus:previews[kind]?.bonus??null,
       base:previews[kind]?.base??null,summary:summary?.textContent,summaryHidden:summary?.hidden,
       reason:reason?.textContent,reasonHidden:reason?.hidden};
     })});
   };
   render();
   if(entry.name==='current'||entry.name==='missing-all')render(true);
  }
  return out;
 });
 for(const record of records){
  const label=JSON.stringify({entry:record.entry,language:record.language,alias:record.alias,direct:record.direct});
  assert.equal(record.unchanged,true,label+' rendering preserves the raw saved profile');
  assert.equal(record.configured,4,label+' counts all three saved party choices and one elemental choice');
  for(const row of record.rows){
   const valid=['current','zero','hundred'].includes(record.entry.name)||
    record.entry.name==='missing-one'&&record.entry.id!==row.id;
   assert.equal(row.exists,true,label+' visible '+row.id);
   assert.equal(row.checked,true,label+' selected '+row.id);
   assert.equal(row.disabled,false,label+' removable '+row.id);
   assert.equal(row.source,valid,label+' shared source '+row.id);
   assert.equal(row.available,valid,label+' choice availability '+row.id);
   assert.equal(row.counted,valid,label+' modeled status '+row.id);
   assert.equal(row.reasonHidden,valid,label+' source status '+row.id);
   if(valid){
    const value=record.entry.name==='zero'?0:record.entry.name==='hundred'?100:null,
     expected=row.id===100055001?(value??20)+Math.floor(row.base*(value??15)/100):
      value??(row.id===330004001?25:90);
    assert.equal(row.bonus,expected,label+' supported magnitude '+row.id);
    assert.equal(row.summaryHidden,false,label+' numerical summary '+row.id);
    assert.ok(row.summary.includes('+'+expected),label+' summary magnitude '+row.id+': '+row.summary);
   }else{
    assert.equal(row.bonus,null,label+' unsupported preview '+row.id);
    assert.equal(row.summaryHidden,true,label+' hidden summary '+row.id);
    assert.equal(row.summary,'',label+' no stale magnitude '+row.id);
    assert.equal(row.reason,record.language==='en'?'Not applied':'Не применяется',label+' reason '+row.id);
   }
  }
 }
 console.log('Chromium fixed party1111: '+records.length+' RU/EN comparisons, source/caster drift, 0/100 bounds, saved Divine alias and missing-row recovery');
}

async function runPriestSourceParity1110(page){
 const records=await page.evaluate(()=>{
  const C=window.PandoraOSCalculator,B=window.PandoraRemakedBuffs,
   original=window.__buffQATerms,host=document.querySelector('#buff-parity-qa'),
   entries=[[320012001,'priestEncouragement'],[320007001,'priestGratia'],
    [320008001,'priestLapisMedio'],...[320003001,320011001,330051001,340001001,340004001]
     .map(id=>[id,'legacySkill:'+id])],
   zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0},out=[];
  const cases=[{name:'current'},{name:'dynamic-coefficients'},
   ...['source-classes','source-level','source-fv','source-learnable','missing-all',
    'caster-id','caster-inherited-record','caster-inherited-caps','caster-missing',
    'caster-cap-fraction','caster-cap-null','classes-missing','master-disabled']
    .map(name=>({name})),
   ...entries.map(([id])=>({name:'missing-one',id})),
   ...['priestSpi','priestBlessing','priestHymn'].flatMap(field=>[
    null,false,'', '134',-1,0.5,501].map(raw=>({name:'raw-profile',field,raw})))];
  for(const entry of cases)for(const language of ['ru','en']){
   const skills=structuredClone(original.skills);
   let classes=structuredClone(original.classes);
   const buffs={priestEnabled:true,priestSpi:134,priestBlessing:90,priestHymn:65,
    priestEncouragement:true,priestGratia:true,priestLapisMedio:true,
    remakedSkillIds:entries.slice(3).map(([id])=>id)};
   if(entry.name==='dynamic-coefficients'){
    skills[320007001].funcs.find(f=>f.ep==='EP_ATTACKINTERVAL_SCALE').fv1[3]+=1;
    for(const f of skills[320012001].funcs)f.fv1[2]=15;
   }
   for(const [id] of entries){
    if(entry.name==='source-classes')skills[id].classes={};
    if(entry.name==='source-level')skills[id].charLevel+=1;
    if(entry.name==='source-fv')skills[id].funcs[0].fv3=[0,0,0,0];
    if(entry.name==='source-learnable')skills[id].learnable=false;
    if(entry.name==='missing-all'||entry.name==='missing-one'&&entry.id===id)delete skills[id];
   }
   if(entry.name==='caster-id')classes.ENCHANTER.id='CLERIC';
   if(entry.name==='caster-inherited-record'){
    const caster=classes.ENCHANTER;delete classes.ENCHANTER;
    Object.setPrototypeOf(classes,{ENCHANTER:caster});
   }
   if(entry.name==='caster-inherited-caps'){
    const caps=classes.ENCHANTER.branchCaps,value=caps.hymn;delete caps.hymn;
    Object.setPrototypeOf(caps,{hymn:value});
   }
   if(entry.name==='caster-missing')delete classes.ENCHANTER;
   if(entry.name==='caster-cap-fraction')classes.ENCHANTER.branchCaps.hymn=65.5;
   if(entry.name==='caster-cap-null')classes.ENCHANTER.branchCaps.blessing=null;
   if(entry.name==='classes-missing')classes=undefined;
   if(entry.name==='master-disabled')buffs.priestEnabled=false;
   if(entry.name==='raw-profile')buffs[entry.field]=entry.raw;
   const source=C.priestSourceAvailability({skillCatalog:skills,classCatalog:classes}),
    modifiers=C.base({classData:original.classes.WARRIOR,
     raceData:{vit:10,str:9,agi:3,dex:5,spi:5,int:2},jobData:zero,allocation:zero,level:45,
     attributeBuffs:buffs,combatContext:{jobKey:'WARRIOR',skillCatalog:skills,allyClasses:classes,
      externalPriest:{enabled:buffs.priestEnabled,jobKey:'ENCHANTER',
       spi:buffs.priestSpi,blessing:buffs.priestBlessing,hymn:buffs.priestHymn,
       exorcism:26,benevolence:0,classCaps:classes?.ENCHANTER?.branchCaps??null}}}),
    rows=B.choices({skills,classCatalog:classes,selected:buffs.remakedSkillIds,
     englishSkills:original.englishSkills,jobKey:'WARRIOR',level:45,branchMasteries:{},
     branchCaps:original.classes.WARRIOR.branchCaps});
   document.documentElement.lang=language;
   window.PandoraStageAttributes.render(host,{page:'buffs',buffs,modifiers,
    remakedBuffRows:rows,gameTerms:{...original,skills,classes},skillIconForId:()=>null});
   const inspect=()=>entries.map(([id,key])=>{
    const input=host.querySelector('[data-book-setting="'+key+'"]'),
     summary=host.querySelector('[data-book-buff-summary="'+key+'"]'),
     reason=host.querySelector('[data-book-priest-unapplied="'+key+'"]');
    return {id,key,exists:Boolean(input),checked:input?.checked,disabled:input?.disabled,
     summary:summary?.textContent,summaryHidden:summary?.hidden,
     reason:reason?.textContent,reasonHidden:reason?.hidden,
     text:input?.parentElement?.textContent};
   });
   const fields=Object.fromEntries(['priestSpi','priestBlessing','priestHymn'].map(key=>{
    const input=host.querySelector('[data-book-setting="'+key+'"]');
    return [key,{value:input.value,min:input.min,max:input.max,invalid:input.getAttribute('aria-invalid'),
     valid:input.validity.valid,disabled:input.disabled}];
   }));
   out.push({entry,language,source,availability:modifiers.priestAvailability,
    priestCast:modifiers.priestCast,rows:inspect(),fields,
    configured:Number(host.querySelector('.stage-buff-overview>strong').textContent)});
   if(entry.name==='current'||entry.name==='missing-all'){
    window.PandoraStageAttributes.render(host,{page:'buffs',buffs,modifiers,
     remakedBuffRows:[],gameTerms:{...original,skills,classes},skillIconForId:()=>null});
    out.push({entry:{...entry,direct:true},language,source,availability:modifiers.priestAvailability,
     priestCast:modifiers.priestCast,rows:inspect(),fields,
     configured:Number(host.querySelector('.stage-buff-overview>strong').textContent)});
   }
  }
  return out;
 });
 for(const record of records){
  const {entry,language,source,availability,rows,fields}=record,
   label=JSON.stringify(entry)+' '+language;
  assert.equal(record.configured,entry.name==='master-disabled'?0:8,label+' selected count');
  if(entry.name.startsWith('caster-')||entry.name==='classes-missing'){
   assert.equal(source.valid,false,label);
   assert.equal(source.classCaps,null,label);
   for(const field of ['priestBlessing','priestHymn']){
    assert.equal(fields[field].min,'0',label);assert.equal(fields[field].max,'500',label);
   }
  }
  if(entry.name==='raw-profile'){
   assert.equal(fields[entry.field].invalid,'true',label);
   assert.equal(fields[entry.field].valid,false,label);
   assert.equal(fields[entry.field].value,typeof entry.raw==='number'?String(entry.raw):'',label);
  }
  if(entry.name==='missing-one')assert.equal(source.skills[entry.id],false,label);
  if(['source-classes','source-level','source-fv','source-learnable','missing-all'].includes(entry.name))
   assert.equal(Object.values(source.skills).every(value=>value===false),true,label);
  for(const row of rows){
   assert.equal(row.exists,true,label+' row '+row.id);
   assert.equal(row.checked,true,label+' checked '+row.id);
   assert.equal(row.disabled,false,label+' removable '+row.id);
   const applied=availability.skills[row.id]===true;
   assert.equal(row.reasonHidden,applied,label+' reason '+row.id);
   if(applied){assert.ok(row.summary,label+' summary '+row.id);assert.equal(row.summaryHidden,false,label)}
   else{
    assert.equal(row.summary,'',label+' numeric summary '+row.id);
    assert.equal(row.summaryHidden,true,label);
    assert.equal(row.reason,language==='en'?'Not applied':'Не применяется',label);
   }
   if(entry.name==='missing-all'&&language==='ru')assert.ok(row.text.includes('#'+row.id),label+' honest missing-source name');
  }
  if(entry.name==='dynamic-coefficients'){
   assert.match(rows.find(row=>row.id===320007001).summary,/23/,label);
   assert.match(rows.find(row=>row.id===320012001).summary,/13/,label);
  }
 }
 console.log('Chromium priest1110 renderer: '+records.length+' RU/EN source/profile snapshots, eight retained effects, dynamic supported coefficients, missing-row fallback and raw fields');
}

async function runFreeWindSourceParity1109(page){
 const records=await page.evaluate(()=>{
  const original=window.__buffQATerms,C=window.PandoraOSCalculator,
   host=document.querySelector('#buff-parity-qa'),id=260010001;
  const cases=[
   {name:'current',bonus:200},
   {name:'zero amount',bonus:0,mutate:s=>{s[id].funcs[0].fv1[3]=0}},
   {name:'revised amount',bonus:201,mutate:s=>{s[id].funcs[0].fv1[3]=201}},
   {name:'upper supported amount',bonus:1000,mutate:s=>{s[id].funcs[0].fv1[3]=1000}},
   {name:'level-one recipient',bonus:200,recipient:'MAGE',level:1},
   {name:'wrong caster identity',mutate:(_s,c)=>{c.SNIPER.id='WARRIOR'}},
   {name:'missing caster identity',mutate:(_s,c)=>{delete c.SNIPER.id}},
   {name:'inherited caster record',mutate:(_s,c)=>{const entry=c.SNIPER;delete c.SNIPER;Object.setPrototypeOf(c,{SNIPER:entry})}},
   {name:'inherited caster caps',mutate:(_s,c)=>{const caps=c.SNIPER.branchCaps;delete c.SNIPER.branchCaps;Object.setPrototypeOf(c.SNIPER,{branchCaps:caps})}},
   {name:'inherited caster rank',mutate:(_s,c)=>{delete c.SNIPER.branchCaps.warding;Object.setPrototypeOf(c.SNIPER.branchCaps,{warding:90})}},
   {name:'inherited source classes',mutate:s=>{s[id].classes=Object.create(s[id].classes)}},
   {name:'missing caster',mutate:(_s,c)=>{delete c.SNIPER}},
   {name:'Warding cap 65',mutate:(_s,c)=>{c.SNIPER.branchCaps.warding=65}},
   {name:'string Warding cap',mutate:(_s,c)=>{c.SNIPER.branchCaps.warding='90'}},
   {name:'missing source',mutate:s=>{delete s[id]}},
   {name:'inherited source',mutate:s=>{const entry=s[id];delete s[id];Object.setPrototypeOf(s,{[id]:entry})}},
   {name:'unsupported level',mutate:s=>{s[id].charLevel=56}},
   {name:'unsupported requirement',mutate:s=>{s[id].reqs[0].amount=65}},
   {name:'malformed action',mutate:s=>{s[id].funcs=[null]}},
   {name:'missing map action',mutate:s=>{s[id].funcs=s[id].funcs.filter(f=>f.ep!=='EP_LOST_MAPCHANGE')}},
   {name:'unsupported amount',mutate:s=>{s[id].funcs[0].fv1[3]=1001}}
  ];
  window.__freeWindMount1109=(name,lang)=>{
   const entry=cases.find(row=>row.name===name),skills=structuredClone(original.skills),
    classes=structuredClone(original.classes),recipient=entry.recipient||'WARRIOR';
   entry.mutate?.(skills,classes);
   const buffs={priestEnabled:false,allyPeaceSpi:134,allyPeaceHymn:30,allyNaturalLevel:56,
    remakedSkillIds:[330005001,320006001,340003001],combatWarCry:true,
    combatWindAssist:true,combatWindBlessing:true,combatFreeWind:true},changes=[];
   document.documentElement.lang=lang;
   let source,modifiers,solo;
   const render=(liveRefresh=false)=>{
    const z={vit:0,str:0,agi:0,dex:0,spi:0,int:0},
     calculate=attributeBuffs=>C.base({classData:original.classes[recipient],
      raceData:{vit:10,str:9,agi:3,dex:5,spi:5,int:2},jobData:z,allocation:z,
      level:entry.level||45,attributeBuffs,combatContext:{jobKey:recipient,
       skillCatalog:skills,allyClasses:classes,branchMasteries:{}}});
    source=C.alliedFreeWindPreview({skillCatalog:skills,classCatalog:classes});
    modifiers=calculate(buffs);solo=calculate({...buffs,combatWindBlessing:false});
    const rows=window.PandoraRemakedBuffs.choices({skills,classCatalog:classes,
     englishSkills:original.englishSkills,jobKey:recipient,level:entry.level||45,
     branchCaps:original.classes[recipient].branchCaps,branchMasteries:{},selected:buffs.remakedSkillIds});
    window.PandoraStageAttributes.render(host,{page:'buffs',buffs,modifiers,
     gameTerms:{...original,skills,classes},remakedBuffRows:rows,liveRefresh,
     vitalsBuffs:{},skillIconForId:()=>null,onBuff:(key,value)=>{
      changes.push([key,value]);buffs[key]=value;render();
     }});
    host.querySelectorAll('details').forEach(node=>{node.open=true});
   };
   const inspect=()=>{
    const key='combatFreeWind',input=host.querySelector('[data-book-setting="'+key+'"]'),
     summary=host.querySelector('[data-book-buff-summary="'+key+'"]'),
     status=host.querySelector('[data-book-ally-unapplied="'+key+'"]');
    return {name,lang,expected:entry.bonus??null,source:source?.bonus??null,
     movement:modifiers.combat.movementSpeed,solo:solo.combat.movementSpeed.known,
     checked:input?.checked,disabled:input?.disabled,
     summary:summary?.textContent,hidden:summary?.hidden,
     status:status?.textContent,statusHidden:status?.hidden,
     sourceName:input?.closest('.stage-combat-buff')?.querySelector('.stage-combat-buff-copy')?.firstChild?.textContent,
     configured:Number(host.querySelector('.stage-buff-overview>strong').textContent),
     buffs:structuredClone(buffs),changes:structuredClone(changes)};
   };
   window.__freeWindInspect1109=inspect;
   window.__freeWindRecover1109=()=>{
    for(const key of Object.keys(classes))delete classes[key];Object.setPrototypeOf(classes,Object.prototype);
    Object.assign(classes,structuredClone(original.classes));
    Object.setPrototypeOf(skills,Object.prototype);skills[id]=structuredClone(original.skills[id]);
    render(true);return inspect();
   };
   render();return inspect();
  };
  return cases.flatMap(({name})=>['ru','en'].map(lang=>window.__freeWindMount1109(name,lang)));
 });
 for(const row of records){
  const label=row.name+' '+row.lang,available=row.expected!==null,bonus=row.expected??0;
  assert.equal(row.source,row.expected,label+' source');
  assert.equal(row.movement.freeWind,bonus,label+' actual C.base contribution');
  assert.equal(row.solo,100+bonus,label+' single-buff movement');
  assert.equal(row.movement.active,40,label+' separate Wind Blessing');
  assert.equal(row.movement.unknownStacking,bonus>0,label+' joint server total remains unknown');
  assert.equal(row.movement.known,bonus>0?null:140,label+' no fabricated combined total');
  assert.equal(row.movement.endsOnMapChange,available,label+' source-backed end condition');
  assert.equal(row.checked,true,label+' retains selection');
  assert.equal(row.disabled,false,label+' removable selection');
  assert.equal(row.hidden,!available,label+' summary visibility');
  assert.equal(row.statusHidden,available,label+' application status');
  if(available){
   assert.match(row.summary,new RegExp('\\+'+bonus+'(?: |$)'),label+' current source amount');
   assert.match(row.summary,row.lang==='en'?/ends on map change/:/исчезает при смене карты/);
  }else{
   assert.equal(row.summary,'');assert.equal(row.status,row.lang==='en'?'Not applied':'Не применяется');
  }
  if(row.name==='missing source'&&row.lang==='ru')assert.equal(row.sourceName,'#260010001');
  assert.equal(row.configured,7,label+' selected count');
  assert.deepEqual([row.buffs.allyNaturalLevel,row.buffs.allyPeaceSpi,row.buffs.allyPeaceHymn],[56,134,30]);
 }
 for(const lang of ['ru','en']){
  await page.evaluate(lang=>window.__freeWindMount1109('missing source',lang),lang);
  const input=page.locator('#buff-parity-qa [data-book-setting="combatFreeWind"]');
  await input.click();
  const removed=await page.evaluate(()=>window.__freeWindInspect1109());
  assert.equal(removed.buffs.combatFreeWind,false);assert.equal(removed.configured,6);
  assert.equal(await input.isDisabled(),true);assert.equal(removed.movement.freeWind,0);
  assert.deepEqual(removed.buffs.remakedSkillIds,[330005001,320006001,340003001]);
  assert.deepEqual([removed.buffs.allyNaturalLevel,removed.buffs.allyPeaceSpi,removed.buffs.allyPeaceHymn],[56,134,30]);
  await page.evaluate(lang=>window.__freeWindMount1109('Warding cap 65',lang),lang);
  const recovered=await page.evaluate(()=>window.__freeWindRecover1109());
  assert.equal(recovered.source,200);assert.equal(recovered.movement.freeWind,200);
  assert.equal(recovered.checked,true);assert.equal(recovered.statusHidden,true);
  assert.deepEqual(recovered.changes,[],'Source recovery does not toggle the saved choice');
 }
 console.log('Chromium Free Wind1109: 21 states × RU/EN, own source/caster validation, live amounts 0/201/1000, removable invalid sources, six neighbors and unknown stacking preserved');
}

async function runPeaceSourceParity1108(page){
 const records=await page.evaluate(()=>{
  const original=window.__buffQATerms,C=window.PandoraOSCalculator,
   host=document.querySelector('#buff-parity-qa'),id=340003001;
  const cases=[
   {name:'current',value:99},
   {name:'level-one recipient',recipient:'MAGE',level:1,value:99},
   {name:'wrong caster identity',mutate:(_s,c)=>{c.CLERIC.id='WARRIOR'}},
   {name:'missing caster identity',mutate:(_s,c)=>{delete c.CLERIC.id}},
   {name:'inherited caster record',mutate:(_s,c)=>{const entry=c.CLERIC;delete c.CLERIC;Object.setPrototypeOf(c,{CLERIC:entry})}},
   {name:'inherited caster caps',mutate:(_s,c)=>{const caps=c.CLERIC.branchCaps;delete c.CLERIC.branchCaps;Object.setPrototypeOf(c.CLERIC,{branchCaps:caps})}},
   {name:'inherited caster rank',mutate:(_s,c)=>{delete c.CLERIC.branchCaps.hymn;Object.setPrototypeOf(c.CLERIC.branchCaps,{hymn:45})}},
   {name:'inherited source classes',mutate:s=>{s[id].classes=Object.create(s[id].classes)}},
   {name:'missing caster',mutate:(_s,c)=>{delete c.CLERIC}},
   {name:'Healing cap 60',mutate:(_s,c)=>{c.CLERIC.branchCaps.benevolence=60}},
   {name:'Hymn cap 29',mutate:(_s,c)=>{c.CLERIC.branchCaps.hymn=29}},
   {name:'string Hymn cap',mutate:(_s,c)=>{c.CLERIC.branchCaps.hymn='45'}},
   {name:'supported Hymn cap 35',value:99,maximumHymn:35,mutate:(_s,c)=>{c.CLERIC.branchCaps.hymn=35}},
   {name:'missing source',mutate:s=>{delete s[id]}},
   {name:'missing intermediate',mutate:s=>{delete s[340003002]}},
   {name:'missing final effect',mutate:s=>{delete s[340003003]}},
   {name:'redirected chain',mutate:s=>{s[340003002].funcs[0].fv1[3]=340004003}},
   {name:'unsupported requirements',mutate:s=>{s[id].reqs[0].amount=60}},
   {name:'invalid restored SPR',source:true,spi:'134'},
   {name:'invalid restored Hymn',source:true,hymn:46},
   {name:'valid changed profile',value:100,hymn:34}
  ];
  window.__peaceMount1108=(name,lang)=>{
   const entry=cases.find(row=>row.name===name),skills=structuredClone(original.skills),
    classes=structuredClone(original.classes),recipient=entry.recipient||'WARRIOR';
   entry.mutate?.(skills,classes);
   const buffs={priestEnabled:false,allyPeaceSpi:entry.spi??134,allyPeaceHymn:entry.hymn??30,
    allyNaturalLevel:56,remakedSkillIds:[330005001,320006001,id],
    combatWarCry:true,combatWindAssist:true,combatWindBlessing:true},changes=[];
   document.documentElement.lang=lang;
   let rows,preview,source,modifiers,baseEqual;
   const render=(liveRefresh=false)=>{
    const z={vit:0,str:0,agi:0,dex:0,spi:0,int:0},
     calculate=attributeBuffs=>C.base({classData:original.classes[recipient],
      raceData:{vit:10,str:9,agi:3,dex:5,spi:5,int:2},jobData:z,allocation:z,
      level:entry.level||45,attributeBuffs,combatContext:{jobKey:recipient,
       skillCatalog:skills,allyClasses:classes,branchMasteries:{}}});
    modifiers=calculate(buffs);
    baseEqual=JSON.stringify(modifiers)===JSON.stringify(calculate({...buffs,
     remakedSkillIds:buffs.remakedSkillIds.filter(value=>value!==id)}));
    source=C.alliedBuffSource({id,skillCatalog:skills,classCatalog:classes});
    preview=C.alliedPeaceSongPreview({skills,classes,spi:buffs.allyPeaceSpi,hymn:buffs.allyPeaceHymn});
    rows=window.PandoraRemakedBuffs.choices({skills,classCatalog:classes,
     englishSkills:original.englishSkills,jobKey:recipient,level:entry.level||45,
     branchCaps:original.classes[recipient].branchCaps,branchMasteries:{},selected:buffs.remakedSkillIds});
    window.PandoraStageAttributes.render(host,{page:'buffs',buffs,modifiers,
     gameTerms:{...original,skills,classes},remakedBuffRows:rows,liveRefresh,
     vitalsBuffs:{},skillIconForId:()=>null,onBuff:(key,value)=>{
      changes.push([key,value]);
      if(key.startsWith('legacySkill:')){
       const valueId=Number(key.slice(12));
       buffs.remakedSkillIds=value?buffs.remakedSkillIds.concat(valueId):
        buffs.remakedSkillIds.filter(selected=>selected!==valueId);
      }else buffs[key]=Number(value);
      render();
     }});
    host.querySelectorAll('details').forEach(node=>{node.open=true});
   };
   const inspect=()=>{
    const key='legacySkill:'+id,input=host.querySelector('[data-book-setting="'+key+'"]'),
     summary=host.querySelector('[data-book-buff-summary="'+key+'"]'),
     status=host.querySelector('[data-book-ally-unapplied="'+key+'"]'),
     hymn=host.querySelector('[data-book-setting="allyPeaceHymn"]');
    return {name,lang,sourceExpected:entry.source===true||entry.value!==undefined,
     valueExpected:entry.value??null,maximumExpected:entry.maximumHymn??45,
     source:Boolean(source),available:rows.find(row=>row.id===id).available,
     preview:preview?.value??null,baseEqual,selected:[...buffs.remakedSkillIds],
     profile:[buffs.allyPeaceSpi,buffs.allyPeaceHymn,buffs.allyNaturalLevel],
     checked:input?.checked,disabled:input?.disabled,
     summary:summary?.textContent,summaryHidden:summary?.hidden,
     status:status?.textContent,statusHidden:status?.hidden,
     minimum:hymn?.min,maximum:hymn?.max,profileDisabled:hymn?.disabled,
     note:host.querySelector('.stage-ally-peace-note')?.textContent??null,
     configured:Number(host.querySelector('.stage-buff-overview>strong').textContent),
     changes:structuredClone(changes)};
   };
   window.__peaceInspect1108=inspect;
   window.__peaceRecover1108=()=>{
    for(const key of Object.keys(classes))delete classes[key];Object.setPrototypeOf(classes,Object.prototype);
    Object.assign(classes,structuredClone(original.classes));
    for(const skillId of [id,340003002,340003003])skills[skillId]=structuredClone(original.skills[skillId]);
    render(true);return inspect();
   };
   render();return inspect();
  };
  return cases.flatMap(({name})=>['ru','en'].map(lang=>window.__peaceMount1108(name,lang)));
 });
 for(const row of records){
  const label=row.name+' '+row.lang;
  assert.equal(row.source,row.sourceExpected,label+' source contract');
  assert.equal(row.available,row.sourceExpected,label+' choices');
  assert.equal(row.preview,row.valueExpected,label+' preview');
  assert.equal(row.baseEqual,true,label+' Peace remains a Book preview, not a C.base defense modifier');
  assert.equal(row.checked,true,label+' retained selection');
  assert.equal(row.disabled,false,label+' removable selection');
  assert.equal(row.summaryHidden,row.valueExpected===null,label+' numeric visibility');
  assert.equal(row.statusHidden,row.valueExpected!==null,label+' applied status');
  if(row.valueExpected===null){
   assert.equal(row.summary,'',label+' no stale amount');
   assert.equal(row.status,row.lang==='en'?'Not applied':'Не применяется');
  }else assert.match(row.summary,new RegExp(String(row.valueExpected)));
  assert.equal(row.profileDisabled,false,label+' profile stays editable');
  assert.equal(row.minimum,row.sourceExpected?'30':'0',label+' verified minimum only');
  assert.equal(row.maximum,String(row.sourceExpected?row.maximumExpected:500),label+' verified cap only');
  assert.equal(row.note!==null,row.sourceExpected,label+' acquisition note requires a valid source');
  assert.equal(row.profile[2],56,label+' neighboring raw profile');
  assert.equal(row.configured,6,label+' retained count');
 }
 for(const lang of ['ru','en']){
  await page.evaluate(lang=>window.__peaceMount1108('missing source',lang),lang);
  const input=page.locator('#buff-parity-qa [data-book-setting="legacySkill:340003001"]');
  await input.click();
  const removed=await page.evaluate(()=>window.__peaceInspect1108());
  assert.equal(removed.selected.includes(340003001),false);
  assert.deepEqual(removed.selected,[330005001,320006001]);
  assert.deepEqual(removed.profile,[134,30,56]);
  assert.equal(removed.configured,5);assert.equal(await input.count(),0);
  await page.evaluate(lang=>window.__peaceMount1108('wrong caster identity',lang),lang);
  const hymn=page.locator('#buff-parity-qa [data-book-setting="allyPeaceHymn"]');
  await hymn.fill('46');await hymn.press('Tab');
  const recovered=await page.evaluate(()=>window.__peaceRecover1108());
  assert.equal(recovered.source,true);assert.equal(recovered.preview,null);
  assert.deepEqual(recovered.profile,[134,46,56],'Source recovery does not clamp a saved invalid profile');
  assert.equal(recovered.checked,true);assert.equal(recovered.statusHidden,false);
  for(const missing of [false,true]){
   const direct=await page.evaluate(({lang,missing})=>{
    const original=window.__buffQATerms,skills=structuredClone(original.skills),
     host=document.querySelector('#buff-parity-qa');
    if(missing)delete skills[340003001];
    document.documentElement.lang=lang;
    window.PandoraStageAttributes.render(host,{page:'buffs',gameTerms:{...original,skills},
     buffs:{remakedSkillIds:[340003001],allyPeaceSpi:134,allyPeaceHymn:30}});
    const key='legacySkill:340003001',input=host.querySelector('[data-book-setting="'+key+'"]'),
     summary=host.querySelector('[data-book-buff-summary="'+key+'"]');
    return {checked:input?.checked,disabled:input?.disabled,
     count:Number(host.querySelector('.stage-buff-overview>strong').textContent),
     summary:summary?.textContent,hidden:summary?.hidden};
   },{lang,missing});
   assert.equal(direct.checked,true,'Direct render retains a Peace selection without a choices array');
   assert.equal(direct.disabled,false);assert.equal(direct.count,1);
   assert.equal(direct.hidden,missing);
   if(missing)assert.equal(direct.summary,'');else assert.match(direct.summary,/99/);
  }
 }
 console.log('Chromium Peace source1108: 21 states × RU/EN, own caster identity/caps and complete source chain, honest editable profiles, removable missing source, unchanged C.base and raw recovery');
}

// Copy source records only inside this isolated browser. The real calculator,
// choices and Book must agree on whether a different character can cast them.
async function runAllySourceParity1106(page){
 const records=await page.evaluate(()=>{
  const original=window.__buffQATerms,C=window.PandoraOSCalculator;
  const host=document.querySelector('#buff-parity-qa');
  const zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
  const runtime=[['combatWarCry',320001001,'warCry'],
   ['combatWindAssist',260006001,'windAssist'],['combatWindBlessing',320004001,'windBlessing']];
  const cases=[
   {name:'current',expected:[4,50]},
   {name:'level-one recipient',recipient:'MAGE',level:1,expected:[4,50]},
   {name:'Natural classes empty',expected:[null,50],
    mutate:skills=>{skills[330005001].classes={}}},
   {name:'Natural classes disabled',expected:[null,50],
    mutate:skills=>{skills[330005001].classes={ASCETIC:0,MONK:0,EXORCIST:0}}},
   {name:'Natural caster classes missing',expected:[null,50],runtimeAvailable:[true,false,true],
    mutate:(_skills,classes)=>{for(const key of ['ASCETIC','MONK','EXORCIST'])delete classes[key]}},
   {name:'Inspiration classes empty',expected:[4,100],
    mutate:skills=>{skills[320006001].classes={}}},
   {name:'Inspiration level 56',expected:[4,100],
    mutate:skills=>{skills[320006001].charLevel=56}},
   {name:'Inspiration Warrior only',expected:[4,100],
    mutate:skills=>{skills[320006001].classes={WARRIOR:1}}},
   {name:'Inspiration caps below requirement',expected:[4,100],
    mutate:(_skills,classes)=>{for(const value of Object.values(classes))
     value.branchCaps.blessing=Math.min(value.branchCaps.blessing,53)}},
   {name:'Inspiration one capable caster',expected:[4,50],
    mutate:(_skills,classes)=>{classes.PRIEST.branchCaps.blessing=53;
     classes.ENCHANTER.branchCaps.blessing=53;classes.CLERIC.branchCaps.blessing=54}},
   {name:'missing source records',expected:[null,100],
    mutate:skills=>{delete skills[330005001];delete skills[320006001]}},
   {name:'empty class catalog',expected:[null,100],runtimeAvailable:[false,false,false],
    mutate:(_skills,classes)=>{for(const key of Object.keys(classes))delete classes[key]}},
   {name:'supported coefficient revision',expected:[6,40],casterLevel:55,
    mutate:skills=>{skills[330005001].funcs[0].fv1[1]=11;
     skills[320006001].funcs[0].fv1[3]=40}},
   ...runtime.flatMap(([,id],index)=>[
    {name:'Runtime requirement '+id,expected:[4,50],
     runtimeAvailable:runtime.map((_,i)=>i!==index),
     mutate:skills=>{skills[id].reqs=[{branch:'blessing',amount:999}]}},
    {name:'Runtime level '+id,expected:[4,50],
     runtimeAvailable:runtime.map((_,i)=>i!==index),
     mutate:skills=>{skills[id].charLevel=29}}
   ]),
   {name:'Runtime classes disabled',expected:[4,50],runtimeAvailable:[false,false,false],
    mutate:skills=>{for(const [,id] of runtime)for(const key of Object.keys(skills[id].classes))
     skills[id].classes[key]=0}},
   {name:'Runtime records missing',expected:[4,50],runtimeAvailable:[false,false,false],
    mutate:skills=>{for(const [,id] of runtime)delete skills[id]}},
   {name:'Runtime signed and fractional source',expected:[4,50],
    mutate:skills=>{
     skills[320001001].funcs.find(f=>f.ep==='EP_DAMAGERATE_SCALE').fv1[3]=20.5;
     skills[260006001].funcs.find(f=>f.ep==='EP_AVOIDANCE_CONST').fv1[3]=15.5;
     skills[320004001].funcs.find(f=>f.ep==='EP_MOVESPEED_SCALE').fv1[3]=-40;
    }}
  ];
  window.__allySourceMount1106=(name,lang)=>{
   const entry=cases.find(row=>row.name===name),skills=structuredClone(original.skills),
    classes=structuredClone(original.classes),recipient=entry.recipient||'WARRIOR',level=entry.level||45;
   entry.mutate?.(skills,classes);
   const buffs={priestEnabled:false,allyNaturalLevel:entry.casterLevel||45,
    remakedSkillIds:[330005001,320006001],
    combatWarCry:true,combatWindAssist:true,combatWindBlessing:true},changes=[];
   document.documentElement.lang=lang;
   let modifiers,baseline,rows,previews,availability;
   const render=(liveRefresh=false)=>{
    const calculate=attributeBuffs=>C.base({classData:original.classes[recipient],
     raceData:{vit:10,str:9,agi:3,dex:5,spi:5,int:2},jobData:zero,allocation:zero,
     level,attributeBuffs,combatContext:{jobKey:recipient,skillCatalog:skills,
      allyClasses:classes,branchMasteries:{}}});
    modifiers=calculate(buffs);
    baseline=calculate({...buffs,combatWarCry:false,combatWindAssist:false,combatWindBlessing:false});
    const access={selected:buffs,skillCatalog:skills,classCatalog:classes,jobKey:recipient,
     level,branchMasteries:{},branchCaps:original.classes[recipient].branchCaps},
     active=C.activeCombatSkills(access),support=C.supportSkillAvailability(access);
    availability={combatWarCry:active.warCry,combatWindAssist:support.windAssist,
     combatWindBlessing:support.windBlessing};
    previews=C.alliedRecipientPreviews({skillCatalog:skills,classCatalog:classes,combat:modifiers.combat});
    const combatSkillCards=Object.fromEntries(runtime.map(([key,id])=>[key,{id,
     name:skills[id]?.name||'#'+id,nameEn:original.englishSkills[id]?.n,
     summary:'Stale source fallback +999'}]));
    rows=window.PandoraRemakedBuffs.choices({skills,classCatalog:classes,
     englishSkills:original.englishSkills,jobKey:recipient,level,
     branchCaps:original.classes[recipient].branchCaps,branchMasteries:{},selected:buffs.remakedSkillIds});
    window.PandoraStageAttributes.render(host,{page:'buffs',buffs,modifiers,
     gameTerms:{...original,skills,classes},remakedBuffRows:rows,liveRefresh,
     availability,combatSkillCards,
     heroJobKey:recipient,heroLevel:level,heroMasteries:{},
     heroBranchCaps:original.classes[recipient].branchCaps,vitalsBuffs:{},skillIconForId:()=>null,
     onBuff:(key,value)=>{
      changes.push([key,value]);
      if(key.startsWith('legacySkill:')){
       const id=Number(key.slice('legacySkill:'.length));
       if(value)buffs.remakedSkillIds.push(id);
       else buffs.remakedSkillIds=buffs.remakedSkillIds.filter(selected=>selected!==id);
      }else buffs[key]=value;
      render();
     }});
    host.querySelectorAll('details').forEach(node=>{node.open=true});
   };
   const inspect=()=>({name,lang,expected:entry.expected,changes:structuredClone(changes),
    selected:[...buffs.remakedSkillIds],casterLevel:buffs.allyNaturalLevel,
    configured:Number(host.querySelector('.stage-buff-overview>strong').textContent),
    effects:[330005001,320006001].map((id,index)=>{
     const key='legacySkill:'+id,input=host.querySelector('[data-book-setting="'+key+'"]'),
      summary=host.querySelector('[data-book-buff-summary="'+key+'"]'),
      unapplied=host.querySelector('[data-book-ally-unapplied="'+key+'"]');
     return {id,available:rows.find(row=>row.id===id).available,
      checked:input?.checked,disabled:input?.disabled,
      summary:summary?.textContent,summaryHidden:summary?.hidden,
      unapplied:unapplied?.textContent,unappliedHidden:unapplied?.hidden,
      name:input?.closest('.stage-combat-buff')?.querySelector('.stage-combat-buff-copy')?.firstChild?.textContent,
      number:index===0?modifiers.allyNaturalRecovery?.mpPerPulse??null:modifiers.combat.castTime.known};
    }),runtime:runtime.map(([key,id,effect],index)=>{
     const input=host.querySelector('[data-book-setting="'+key+'"]'),
      summary=host.querySelector('[data-book-buff-summary="'+key+'"]'),
      unapplied=host.querySelector('[data-book-ally-unapplied="'+key+'"]');
     const metric=['attack','dodge','movementSpeed'][index];
     return {key,id,expected:entry.runtimeAvailable?.[index]??true,selected:buffs[key],
      available:rows.find(row=>row.id===id).available,activation:availability[key],
      checked:input?.checked,disabled:input?.disabled,
      name:input?.closest('.stage-combat-buff')?.querySelector('.stage-combat-buff-copy')?.firstChild?.textContent,
      summary:summary?.textContent,summaryHidden:summary?.hidden,
      unapplied:unapplied?.textContent,unappliedHidden:unapplied?.hidden,
      delta:modifiers.combat[metric].known-baseline.combat[metric].known,
      preview:previews[effect]?.bonus??null};
    })});
   window.__allySourceInspect1106=inspect;render();return inspect();
  };
  return cases.flatMap(({name})=>['ru','en'].map(lang=>window.__allySourceMount1106(name,lang)));
 });
 for(const entry of records){
  assert.equal(entry.configured,5,entry.name+' counts retained choices');
  assert.deepEqual(entry.selected,[330005001,320006001]);
  for(const [index,effect] of entry.effects.entries()){
   const expected=entry.expected[index],applied=index===0?expected!==null:expected!==100,
    message=entry.name+' '+entry.lang+' '+effect.id;
   assert.equal(effect.number,expected,message+' model');
   assert.equal(effect.available,applied,message+' availability');
   assert.equal(effect.checked,true,message+' keeps selection');
   assert.equal(effect.disabled,false,message+' can remove selection');
   assert.equal(effect.summaryHidden,!applied,message+' summary visibility');
   assert.equal(effect.unappliedHidden,applied,message+' application status');
   if(applied)assert.match(effect.summary,new RegExp(String(expected)),message+' same amount');
   else{
    assert.equal(effect.summary,'',message+' no effect amount');
    assert.equal(effect.unapplied,entry.lang==='en'?'Not applied':'Не применяется');
   }
   if(entry.name==='missing source records'&&entry.lang==='ru')
    assert.equal(effect.name,'#'+effect.id,'Missing source uses an identifier without inventing a name');
  }
  for(const effect of entry.runtime){
   const message=entry.name+' '+entry.lang+' '+effect.key;
   assert.equal(effect.available,effect.expected,message+' source choice');
   assert.equal(effect.activation,effect.expected,message+' actual runtime activation');
   assert.equal(effect.checked,true,message+' retains selection');
   assert.equal(effect.disabled,false,message+' can remove selection');
   assert.equal(effect.summaryHidden,!effect.expected,message+' summary visibility');
   assert.equal(effect.unappliedHidden,effect.expected,message+' application status');
   if(effect.expected){
    assert.equal(effect.delta,effect.preview,message+' C.base matches recipient preview');
    assert.ok(effect.summary.startsWith((effect.delta>0?'+':'')+effect.delta+' '),
     message+' Book uses the actual signed runtime bonus');
    assert.ok(!effect.summary.includes('+-'),message+' signed prefix');
   }else{
    assert.equal(effect.delta,0,message+' no runtime contribution');
    assert.equal(effect.preview,null,message+' no source preview');
    assert.equal(effect.summary,'',message+' no stale card fallback');
    assert.equal(effect.unapplied,entry.lang==='en'?'Not applied':'Не применяется');
   }
   if(entry.name==='Runtime records missing'&&entry.lang==='ru')
    assert.equal(effect.name,'#'+effect.id,'Missing runtime source uses its identifier');
  }
 }
 for(const lang of ['ru','en']){
  await page.evaluate(lang=>window.__allySourceMount1106('missing source records',lang),lang);
  for(const [index,id] of [330005001,320006001].entries()){
   await page.locator('#buff-parity-qa [data-book-setting="legacySkill:'+id+'"]').click();
   const state=await page.evaluate(()=>window.__allySourceInspect1106());
   assert.equal(state.selected.includes(id),false,'A physical click removes the missing-source selection');
   assert.equal(state.configured,4-index);
   assert.equal(state.casterLevel,45,'Removal does not rewrite the caster profile');
   assert.equal(await page.locator('#buff-parity-qa [data-book-setting="legacySkill:'+id+'"]').count(),0,
    'A missing record may disappear only after its saved selection is removed');
   assert.deepEqual(state.changes[index],['legacySkill:'+id,false]);
  }
  await page.evaluate(lang=>window.__allySourceMount1106('Runtime records missing',lang),lang);
  for(const [index,key] of ['combatWarCry','combatWindAssist','combatWindBlessing'].entries()){
   const checkbox=page.locator('#buff-parity-qa [data-book-setting="'+key+'"]');
   await checkbox.click();
   const state=await page.evaluate(()=>window.__allySourceInspect1106()),effect=state.runtime[index];
   assert.equal(effect.selected,false,'A physical click removes the missing runtime source');
   assert.equal(effect.delta,0);assert.equal(state.configured,4-index);
   assert.equal(await checkbox.isDisabled(),true,'Missing runtime source cannot be re-enabled');
   assert.equal(state.casterLevel,45,'Other external profiles remain untouched');
  }
 }
 console.log('Chromium ally source1106/1107: 22 source states, RU/EN, five recipient effects, real C.base totals, signed coefficients and removable missing-source selections');
}
