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
  await runAllySourceParity1106(page);
  assert.deepEqual(errors,[]);
  console.log('Chromium 975: 3 OS-sourced self-buff amounts and RU/EN copy follow edited FV1 test records');
  console.log('Chromium 669: 36 verified Remaked buff slots, 21 additional choices, any party recipient, self 21-mastery gate and RU/EN');
 }finally{await context.close()}
}

// Copy source records only inside this isolated browser. The real calculator,
// choices and Book must agree on whether a different character can cast them.
async function runAllySourceParity1106(page){
 const records=await page.evaluate(()=>{
  const original=window.__buffQATerms,C=window.PandoraOSCalculator;
  const host=document.querySelector('#buff-parity-qa');
  const zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
  const cases=[
   {name:'current',expected:[4,50]},
   {name:'level-one recipient',recipient:'MAGE',level:1,expected:[4,50]},
   {name:'Natural classes empty',expected:[null,50],
    mutate:skills=>{skills[330005001].classes={}}},
   {name:'Natural classes disabled',expected:[null,50],
    mutate:skills=>{skills[330005001].classes={ASCETIC:0,MONK:0,EXORCIST:0}}},
   {name:'Natural caster classes missing',expected:[null,50],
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
   {name:'empty class catalog',expected:[null,100],
    mutate:(_skills,classes)=>{for(const key of Object.keys(classes))delete classes[key]}},
   {name:'supported coefficient revision',expected:[6,40],casterLevel:55,
    mutate:skills=>{skills[330005001].funcs[0].fv1[1]=11;
     skills[320006001].funcs[0].fv1[3]=40}}
  ];
  window.__allySourceMount1106=(name,lang)=>{
   const entry=cases.find(row=>row.name===name),skills=structuredClone(original.skills),
    classes=structuredClone(original.classes),recipient=entry.recipient||'WARRIOR',level=entry.level||45;
   entry.mutate?.(skills,classes);
   const buffs={priestEnabled:false,allyNaturalLevel:entry.casterLevel||45,
    remakedSkillIds:[330005001,320006001]},changes=[];
   document.documentElement.lang=lang;
   let modifiers,rows;
   const render=(liveRefresh=false)=>{
    modifiers=C.base({classData:original.classes[recipient],
     raceData:{vit:10,str:9,agi:3,dex:5,spi:5,int:2},jobData:zero,allocation:zero,
     level,attributeBuffs:buffs,combatContext:{jobKey:recipient,skillCatalog:skills,
      allyClasses:classes,branchMasteries:{}}});
    rows=window.PandoraRemakedBuffs.choices({skills,classCatalog:classes,
     englishSkills:original.englishSkills,jobKey:recipient,level,
     branchCaps:original.classes[recipient].branchCaps,branchMasteries:{},selected:buffs.remakedSkillIds});
    window.PandoraStageAttributes.render(host,{page:'buffs',buffs,modifiers,
     gameTerms:{...original,skills,classes},remakedBuffRows:rows,liveRefresh,
     heroJobKey:recipient,heroLevel:level,heroMasteries:{},
     heroBranchCaps:original.classes[recipient].branchCaps,vitalsBuffs:{},skillIconForId:()=>null,
     onBuff:(key,value)=>{
      changes.push([key,value]);const id=Number(key.slice('legacySkill:'.length));
      if(value)buffs.remakedSkillIds.push(id);
      else buffs.remakedSkillIds=buffs.remakedSkillIds.filter(selected=>selected!==id);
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
    })});
   window.__allySourceInspect1106=inspect;render();return inspect();
  };
  return cases.flatMap(({name})=>['ru','en'].map(lang=>window.__allySourceMount1106(name,lang)));
 });
 for(const entry of records){
  assert.equal(entry.configured,2,entry.name+' counts retained choices');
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
 }
 for(const lang of ['ru','en']){
  await page.evaluate(lang=>window.__allySourceMount1106('missing source records',lang),lang);
  for(const [index,id] of [330005001,320006001].entries()){
   await page.locator('#buff-parity-qa [data-book-setting="legacySkill:'+id+'"]').click();
   const state=await page.evaluate(()=>window.__allySourceInspect1106());
   assert.equal(state.selected.includes(id),false,'A physical click removes the missing-source selection');
   assert.equal(state.configured,1-index);
   assert.equal(state.casterLevel,45,'Removal does not rewrite the caster profile');
   assert.equal(await page.locator('#buff-parity-qa [data-book-setting="legacySkill:'+id+'"]').count(),0,
    'A missing record may disappear only after its saved selection is removed');
   assert.deepEqual(state.changes[index],['legacySkill:'+id,false]);
  }
 }
 console.log('Chromium ally source1106: 13 source states, RU/EN, real C.base parity, recipient independence and removable missing-source selections');
}
