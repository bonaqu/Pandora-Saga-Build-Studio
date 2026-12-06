import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-studio-remaked-buffs.js'))(env);
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator,B=env.PandoraRemakedBuffs;
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const clone=value=>structuredClone(value);
const kinds=Object.keys(C.combatSkillIds);
const stats={vit:40,str:50,agi:70,dex:35,spi:30,int:50};
const source=(catalog,kind)=>C.combatSkillSource(catalog,kind);

test('all five current combat sources keep actual ID, type, coefficients and refinement effects',()=>{
 const values={
  lunge:{EP_ATTACKINTERVAL_SCALE:15},
  warCry:{EP_DAMAGERATE_CONST:10,EP_DAMAGERATE_SCALE:20},
  raging:{EP_DAMAGERATE_SCALE:30,EP_ARMORCLASS_SCALE:-60},
  defender:{EP_DAMAGERATE_SCALE:-20,EP_ARMORCLASS_SCALE:40},
  concentration:{EP_TOHIT_CONST:100}
 };
 for(const kind of kinds){
  const id=C.combatSkillIds[kind],record=skills[String(id)];
  assert.equal(record.id,id);
  assert.deepEqual(source(skills,kind)?.effects,values[kind],kind);
 }
 assert.equal(kinds.length,5);
});

test('wrong numeric/string skill identities and source access cannot authorize a combat buff',()=>{
 let attempts=0;
 for(const kind of kinds){
  const id=C.combatSkillIds[kind];
  const mutations=[
   s=>{s.id=String(id)},
   s=>{s.id=id+1},
   s=>{s.learnable=undefined},
   s=>{s.learnable=null},
   s=>{s.learnable=false},
   s=>{s.prereq=undefined},
   s=>{s.prereq=99},
   s=>{s.skillType='ENEMY'},
   s=>{s.branch='unknown'}
  ];
  for(const change of mutations){
   const altered=clone(skills);
   change(altered[String(id)]);
   assert.equal(source(altered,kind),null,kind+' source rejected');
   attempts++;
  }
 }
 assert.equal(attempts,45);
});

test('malformed, extra and incompatible actions cannot corrupt combat previews',()=>{
 let attempts=0;
 for(const kind of kinds){
  const id=C.combatSkillIds[kind];
  const mutations=[
   s=>{s.funcs[0]=null},
   s=>{s.funcs[0]={}},
   s=>{s.funcs[0].fv1=[0,0,1,7]},
   s=>{s.funcs[0].fv1=[0,0,7]},
   s=>{s.funcs[0].fv2=[0,0,1,0]},
   s=>{s.funcs[0].dir='SELF'},
   s=>{s.funcs.push({ep:'EP_EXTRA',dir:'TARGET',fv1:[0,0,0,99],fv2:[0,0,0,0]})},
   s=>{s.funcs[0]=clone(s.funcs[1])}
  ];
  for(const change of mutations){
   const altered=clone(skills);
   change(altered[String(id)]);
   assert.doesNotThrow(()=>source(altered,kind),kind+' malformed source');
   assert.equal(source(altered,kind),null,kind+' malformed source untrusted');
   attempts++;
  }
 }
 assert.equal(attempts,40);
});

test('known-shape current FV1 coefficient updates remain live rather than frozen',()=>{
 for(const kind of kinds){
  const id=C.combatSkillIds[kind],altered=clone(skills);
  const primary=altered[String(id)].funcs[0];
  const original=primary.fv1[3],newValue=original===100?99:original+1;
  primary.fv1[3]=newValue;
  assert.equal(source(altered,kind)?.effects[primary.ep],newValue);
  assert.equal(source(skills,kind)?.effects[primary.ep],original);
 }
});

test('wind source requires explicit learnable true, prerequisite null and valid effects',()=>{
 for(const kind of Object.keys(C.supportSkillIds)){
  const id=C.supportSkillIds[kind],toggle=kind==='windAssist'?
   'combatWindAssist':'combatWindBlessing';
  const base={selected:{[toggle]:true},skillCatalog:skills,classCatalog:classes,
   jobKey:'KNIGHT',level:1,branchMasteries:{}};
  assert.equal(C.supportSkillAvailability(base)[kind],true,kind);
  for(const change of [
   s=>{s.learnable=null},s=>{delete s.learnable},
   s=>{delete s.prereq},s=>{s.prereq=8},
   s=>{s.funcs[0]=null}
  ]){
   const altered=clone(skills);
   change(altered[String(id)]);
   assert.doesNotThrow(()=>C.supportSkillAvailability({...base,skillCatalog:altered}));
   assert.equal(C.supportSkillAvailability({...base,skillCatalog:altered})[kind],false);
  }
  // The exact current external source works for a level-one recipient without
  // mastery. Invented source requirements need review even for a trained hero.
  const changed=clone(skills);
  changed[String(id)].reqs=[{branch:'exorcism',amount:26}];
  for(const branchMasteries of [{},{exorcism:99}])
   assert.equal(C.supportSkillAvailability({...base,skillCatalog:changed,
    branchMasteries})[kind],false);
 }
});

test('nullable ally action rows reject their own source without erasing others',()=>{
 const inspiration=C.alliedInspirationPreview({skillCatalog:skills});
 const freeWind=C.alliedFreeWindPreview({skillCatalog:skills,classCatalog:classes});
 assert.equal(inspiration.castTimePercent,50);
 assert.equal(freeWind.bonus,200);
 const malformedInspiration=clone(skills);
 malformedInspiration['320006001'].funcs=[null];
 assert.doesNotThrow(()=>C.alliedInspirationPreview({skillCatalog:malformedInspiration}));
 assert.equal(C.alliedInspirationPreview({skillCatalog:malformedInspiration}),null);
 const malformedWind=clone(skills);
 malformedWind['260010001'].funcs[0]=null;
 assert.doesNotThrow(()=>C.alliedFreeWindPreview({
  skillCatalog:malformedWind,classCatalog:classes}));
 assert.equal(C.alliedFreeWindPreview({
  skillCatalog:malformedWind,classCatalog:classes}),null);
 assert.equal(C.alliedFreeWindPreview({
  skillCatalog:malformedInspiration,classCatalog:classes})?.bonus,200);
 assert.equal(C.alliedInspirationPreview({skillCatalog:malformedWind})?.castTimePercent,50);
});

test('all 28 recipient classes and 55 levels keep ally buffs independent of recipient class',()=>{
 let checked=0;
 for(const job of Object.keys(classes))
  for(let level=1;level<=55;level++){
   const active=C.activeCombatSkills({selected:{combatWarCry:true},
    jobKey:job,level,skillCatalog:skills});
   assert.equal(active.warCry,true,job+' L'+level);
   const wind=C.supportSkillAvailability({selected:{combatWindAssist:true,
    combatWindBlessing:true},jobKey:job,level,skillCatalog:skills});
   assert.equal(wind.windAssist,true,job+' L'+level);
   assert.equal(wind.windBlessing,true,job+' L'+level);
   checked++;
  }
 assert.equal(checked,1540);
});

const allyIds=[330005001,320006001];
const zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const allyState={priestEnabled:false,allyNaturalLevel:45,
 remakedSkillIds:allyIds};
const allyHero=({catalog=skills,classCatalog=classes,job='WARRIOR',level=45,
 attributes=allyState,context={}}={})=>C.base({
 classData:classes[job],raceData:stats,jobData:zero,allocation:zero,level,
 attributeBuffs:attributes,combatContext:{jobKey:job,
  skillCatalog:catalog,allyClasses:classCatalog,branchMasteries:{},...context}
});
const allyChoices=(catalog=skills,classCatalog=classes,other={})=>
 B.choices({skills:catalog,classCatalog,jobKey:'WARRIOR',level:45,
  branchCaps:classes.WARRIOR.branchCaps,branchMasteries:{},
  selected:allyIds,...other});
const rejectAllySource=(catalog,id,label)=>{
 let result,rows;
 assert.doesNotThrow(()=>{
  result=allyHero({catalog});rows=allyChoices(catalog);
 },label);
 assert.equal(rows.find(row=>row.id===id).available,false,label+' choice');
 assert.equal(rows.find(row=>row.id===id).selected,true,
  label+' preserves the saved selection for removal');
 assert.ok(result?.combat,label+' preserves the hero');
 assert.equal(result.allyNaturalRecovery?.mpPerPulse??null,
  id===330005001?null:4,label+' MP pulse');
 assert.equal(result.combat.castTime.known,id===320006001?100:50,
  label+' casting index');
 assert.equal(C.alliedBuffSource({id,skillCatalog:catalog,classCatalog:classes}),
  null,label+' source');
};

test('one allied source contract keeps current and archived choices and numeric models aligned',()=>{
 const original=JSON.stringify(skills);
 for(const catalog of [skills,
  JSON.parse(read('data/catalog-history/pre-2026-11-15/skills.json'))]){
  for(const id of allyIds){
   const source=C.alliedBuffSource({id,skillCatalog:catalog,classCatalog:classes});
   assert.equal(source?.id,id);
   assert.equal(allyChoices(catalog).find(row=>row.id===id).available,true);
  }
  const result=allyHero({catalog});
  assert.equal(result.allyNaturalRecovery.mpPerPulse,4);
  assert.equal(result.combat.castTime.known,50);
 }
 assert.equal(JSON.stringify(skills),original,'source reads never mutate the catalog');
});

test('removed, forged and unknown ally source access cannot survive in choices or a selected hero',()=>{
 const mutations=[
  row=>{row.classes={}},
  row=>{Object.keys(row.classes).forEach(key=>row.classes[key]=0)},
  row=>{row.classes=[1]},row=>{row.classes={UNKNOWN:1}},
  row=>{row.classes={WARRIOR:1}},
  row=>{row.classes=Object.create(row.classes)},
  row=>{row.classes[Object.keys(row.classes)[0]]='1'},
  row=>{row.classes[Object.keys(row.classes)[0]]=true},
  row=>{row.branch='unknown'},row=>{delete row.branch},
  row=>{row.branchRaw='unknown'},row=>{row.charLevel=56},
  row=>{row.charLevel=1},row=>{delete row.charLevel},
  row=>{row.reqLevel=99},row=>{row.isLevelBased=!row.isLevelBased},
  row=>{row.learnable=false},row=>{row.prereq=99},
  row=>{row.weaponUse=['CROSSBOW']},row=>{row.damage={kernel:'physical'}},
  row=>{row.powerStat='INT'},row=>{row.reqs=[{branch:'blessing',amount:55}]},
  row=>{row.reqs=[null]},row=>{row.id=String(row.id)}
 ];
 for(const id of allyIds)for(const [index,mutate] of mutations.entries()){
  const catalog=clone(skills);mutate(catalog[id]);
  rejectAllySource(catalog,id,id+' access '+index);
 }
 for(const id of allyIds)for(const replace of [
  row=>Object.create(row),row=>Object.assign([],row),()=>null
 ]){
  const catalog=clone(skills);catalog[id]=replace(catalog[id]);
  rejectAllySource(catalog,id,id+' source record');
 }
});

test('malformed ally actions fail closed without throwing or removing the other active ally',()=>{
 const mutations=[
  row=>{row.funcs='bad'},row=>{row.funcs={}},row=>{row.funcs=null},
  row=>{row.funcs=[null]},row=>{row.funcs=[false]},row=>{row.funcs=[{}]},
  row=>{row.funcs=Array(1)},
  row=>{row.funcs[0]=Object.create(row.funcs[0])},
  row=>{row.funcs[0]=Object.assign([],row.funcs[0])},
  row=>{row.funcs[0].extra=1},
  row=>{row.funcs[0].dir='CASTER'},row=>{row.funcs[0].ep='EP_UNKNOWN'},
  row=>{row.funcs[0].fv1=[0,0,0]},
  row=>{row.funcs[0].fv1[1]='0'},row=>{row.funcs[0].fv1[0]=1},
  row=>{delete row.funcs[0].fv1[1]},
  row=>{delete row.funcs[0].fv1[3]},
  row=>{row.funcs[0].fv2[0]=1},row=>{delete row.funcs[0].fv2[0]},
  row=>{row.funcs.push(clone(row.funcs[0]))}
 ];
 for(const id of allyIds)for(const [index,mutate] of mutations.entries()){
  const catalog=clone(skills);mutate(catalog[id]);
  rejectAllySource(catalog,id,id+' action '+index);
 }
});

test('missing or malformed whole skill catalogs cannot crash the ally choices or hero model',()=>{
 for(const catalog of [null,{},[],false,'skills',0,Object.create(skills)]){
  let result,rows;
  assert.doesNotThrow(()=>{
   result=allyHero({catalog});rows=allyChoices(catalog);
  });
  assert.equal(result.allyNaturalRecovery,null);
  assert.equal(result.combat.castTime.known,100);
  for(const id of allyIds){
   assert.equal(C.alliedBuffSource({id,skillCatalog:catalog,classCatalog:classes}),null);
   assert.equal(rows.find(row=>row.id===id).available,false);
  }
 }
});

test('supplied caster catalogs must contain a real feasible caster instead of using a legacy fallback',()=>{
 for(const classCatalog of [null,{},[],false,'classes',
  Object.create(classes)]){
  const result=allyHero({classCatalog});
  for(const id of allyIds){
   assert.equal(C.alliedBuffSource({id,skillCatalog:skills,classCatalog}),null);
   assert.equal(allyChoices(skills,classCatalog).find(row=>row.id===id).available,false);
  }
  assert.equal(result.allyNaturalRecovery,null);
  assert.equal(result.combat.castTime.known,100);
 }
 const blessingClasses=['PRIEST','CLERIC','ENCHANTER'];
 for(const cap of [53,'54',true,[54],null,NaN,Infinity,-1,54.5]){
  const classCatalog=clone(classes);
  for(const key of blessingClasses)classCatalog[key].branchCaps.blessing=cap;
  const result=allyHero({classCatalog});
  assert.equal(result.combat.castTime.known,100,'invalid caster cap '+String(cap));
  assert.equal(result.allyNaturalRecovery.mpPerPulse,4,'unrelated ally remains');
  assert.equal(allyChoices(skills,classCatalog).find(row=>row.id===320006001).available,false);
 }
 for(const mutate of [
  row=>{row.id='WARRIOR'},row=>{delete row.id},
  row=>{row.branchCaps=null},row=>{row.branchCaps=[]},
  row=>{row.branchCaps=Object.create(row.branchCaps)},
  row=>{delete row.branchCaps.blessing}
 ]){
  const classCatalog=clone(classes);
  for(const key of blessingClasses)mutate(classCatalog[key]);
  assert.equal(allyHero({classCatalog}).combat.castTime.known,100);
 }
 const capped=clone(classes);
 for(const key of blessingClasses)capped[key].branchCaps.blessing=53;
 capped.CLERIC.branchCaps.blessing=54;
 assert.equal(allyHero({classCatalog:capped}).combat.castTime.known,50,
  'one genuine class at the exact required cap is sufficient');
 capped.CLERIC=Object.create(capped.CLERIC);
 assert.equal(allyHero({classCatalog:capped}).combat.castTime.known,100,
  'inherited class identity and caps are not a real class record');
 const naturalOnly={ASCETIC:{...classes.ASCETIC,branchCaps:{}}};
 assert.equal(C.alliedNaturalRecoveryPreview({skillCatalog:skills,
  classCatalog:naturalOnly,casterLevel:20})?.mpPerPulse,2,
  'level-based Natural has no invented mastery or advanced-class level requirement');
});

test('omitted legacy class catalogs remain compatible while explicit corrupt catalogs stay unavailable',()=>{
 const standalone={};
 Function('window',read('pandora-os-character-calculator.js'))(standalone);
 const direct=standalone.PandoraOSCalculator;
 assert.equal(direct.alliedNaturalRecoveryPreview({skillCatalog:skills})?.mpPerPulse,4);
 assert.equal(direct.alliedInspirationPreview({skillCatalog:skills})?.castTimePercent,50);
 assert.equal(direct.alliedNaturalRecoveryPreview({skillCatalog:skills,
  classCatalog:undefined})?.mpPerPulse,4,'undefined keeps the optional-argument default');
 assert.equal(direct.alliedInspirationPreview({skillCatalog:skills,
  classCatalog:undefined})?.castTimePercent,50);
 const args={stats,level:45,jobKey:'WARRIOR',skillCatalog:skills,
  combatBuffs:{remakedSkillIds:[320006001]}};
 assert.equal(direct.combatPreview(args).castTime.known,50);
 assert.equal(direct.combatPreview({...args,allyClasses:undefined}).castTime.known,50);
 for(const classCatalog of [null,{}]){
  assert.equal(direct.alliedNaturalRecoveryPreview({skillCatalog:skills,classCatalog}),null);
  assert.equal(direct.alliedInspirationPreview({skillCatalog:skills,classCatalog}),null);
  assert.equal(direct.combatPreview({...args,allyClasses:classCatalog}).castTime.known,100);
 }
 for(const row of B.choices({skills}).filter(row=>allyIds.includes(row.id)))
  assert.equal(row.available,true,'both runtime modules share the legacy omitted contract');
 const onlyBuffs={};Function('window',read('pandora-studio-remaked-buffs.js'))(onlyBuffs);
 const pending=onlyBuffs.PandoraRemakedBuffs.choices({skills,classCatalog:classes});
 for(const id of allyIds)assert.equal(pending.find(row=>row.id===id).available,false,
  'a missing source validator cannot authorize the numeric ally source');
 assert.equal(pending.find(row=>row.id===320002001).available,true,
  'standalone unrelated party buffs keep their own existing contract');
});

test('shared source checks preserve live FV revisions and every recipient class at representative levels',()=>{
 const catalog=clone(skills);
 catalog[330005001].funcs[0].fv1[1]=11;
 catalog[330005001].funcs[0].fv1[3]=3;
 catalog[320006001].funcs[0].fv1[3]=75;
 const expectedSnapshot=JSON.stringify(catalog);
 let compared=0;
 for(const job of Object.keys(classes))for(const level of [1,20,45,55]){
  const attributes={...allyState,allyNaturalLevel:55};
  const result=allyHero({catalog,job,level,attributes});
  assert.equal(result.allyNaturalRecovery.mpPerPulse,9);
  assert.equal(result.combat.castTime.known,75);
  const rows=allyChoices(catalog,classes,{jobKey:job,level,
   branchCaps:classes[job].branchCaps,branchMasteries:{},weapon:null});
  for(const id of allyIds)assert.equal(rows.find(row=>row.id===id).available,true);
  compared++;
 }
 assert.equal(compared,112);
 assert.equal(JSON.stringify(catalog),expectedSnapshot);
 const invalidProfile=allyHero({catalog,attributes:{...allyState,allyNaturalLevel:'55'}});
 assert.equal(invalidProfile.allyNaturalRecovery,null);
 assert.equal(invalidProfile.combat.castTime.known,75);
 assert.equal(allyChoices(catalog).find(row=>row.id===330005001).available,true,
  'source availability is independent of repairing an invalid saved caster profile');
});

const fixedPartySources=[
 {id:100055001,key:'thirdEye',preview:'massConcentration',
  effects:{EP_TOHIT_CONST:20,EP_TOHIT_SCALE:15},
  applied:{flat:20,percent:15},casters:['AGENT','ASSASSIN','DISTURBANCE']},
 {id:330004001,key:'providence',preview:'divineBlessing',
  effects:{EP_MAGIC_RESISTANCE_CONST:25},applied:{magic:25},
  casters:['GENERAL','KNIGHT','PALADIN']},
 {id:320002001,key:'blessedRepose',preview:'blessedRepose',
  effects:{EP_HEAL_TIME_SCALE:90},applied:{manaRecoverySpeed:90},
  casters:['CLERIC','ENCHANTER','PRIEST']}
];
const fixedPartyIds=fixedPartySources.map(row=>row.id);
const fixedPartyState=(catalog,classCatalog)=>({
 skills:catalog,classCatalog,selected:fixedPartyIds,
 jobKey:'MAGE',level:1,branchMasteries:{},branchCaps:{},weapon:null
});
const rejectFixedParty=(catalog,id,label,classCatalog=classes)=>{
 const state=fixedPartyState(catalog,classCatalog);
 const rows=B.choices(state),applied=B.applied(state);
 const previews=C.alliedRecipientPreviews({skillCatalog:catalog,classCatalog,
  combat:{accuracy:{base:65}}});
 for(const spec of fixedPartySources){
  const invalid=spec.id===id,row=rows.find(row=>row.id===spec.id);
  assert.equal(row.available,!invalid,label+' availability '+spec.id);
  assert.equal(row.counted,!invalid,label+' modeled status '+spec.id);
  assert.equal(row.selected,true,label+' retained selection '+spec.id);
  assert.deepEqual(applied[spec.key],invalid?undefined:spec.applied,
   label+' applied '+spec.id);
  if(invalid){
   assert.equal(C.alliedBuffSource({id,skillCatalog:catalog,classCatalog}),null,
    label+' shared source');
   assert.equal(previews[spec.preview],null,label+' preview');
  }else assert.ok(previews[spec.preview],label+' unrelated preview');
 }
};

test('three fixed party sources share exact current and archived source values without recipient gates',()=>{
 const calculatorOnly={};
 Function('window',read('pandora-os-character-calculator.js'))(calculatorOnly);
 for(const catalog of [skills,
  JSON.parse(read('data/catalog-history/pre-2026-11-15/skills.json'))]){
  for(const spec of fixedPartySources){
   for(const calculator of [C,calculatorOnly.PandoraOSCalculator])
    assert.deepEqual(calculator.alliedBuffSource({id:spec.id,skillCatalog:catalog,
     classCatalog:classes})?.effects,spec.effects,'standalone calculator source '+spec.id);
   assert.deepEqual(B.applied(fixedPartyState(catalog,classes))[spec.key],spec.applied);
   assert.deepEqual(C.alliedBuffSource({id:spec.id,skillCatalog:catalog})?.effects,
    spec.effects,'omitting the optional caster catalog preserves legacy callers');
  }
 }
});

test('fixed party metadata and owned dense actions reject only the affected source in every consumer',()=>{
 const mutations=[
  row=>{row.reqLevel=999},row=>{row.branchRaw='UNKNOWN'},
  row=>{row.isLevelBased=false},row=>{row.powerStat='SPI'},
  row=>{row.weaponUse=['2H_AXE']},row=>{row.damage={unmodeled:true}},
  row=>{row.classes=Object.create(row.classes)},row=>{row.reqs=[null]},
  row=>{row.funcs[0].newParameter=1},row=>{row.funcs[0].fv2[0]=1},
  row=>{delete row.funcs[0].fv1[0]},row=>{delete row.funcs[0].fv2[0]},
  row=>{row.funcs[0]=Object.create(row.funcs[0])},
  row=>{delete row.funcs[0]},
  row=>{const inherited=row.funcs[0];delete row.funcs[0];
   Object.setPrototypeOf(row.funcs,Object.assign(Object.create(Array.prototype),{0:inherited}));},
  row=>{const funcs=row.funcs;delete row.funcs;Object.setPrototypeOf(row,{funcs});}
 ];
 for(const spec of fixedPartySources){
  for(const [index,mutate] of mutations.entries()){
   const catalog=clone(skills);mutate(catalog[spec.id]);
   rejectFixedParty(catalog,spec.id,spec.id+' source mutation '+index);
  }
  for(const replace of [row=>Object.create(row),()=>null]){
   const catalog=clone(skills);catalog[spec.id]=replace(catalog[spec.id]);
   rejectFixedParty(catalog,spec.id,spec.id+' source record');
  }
 }
});

test('fixed party sources require one owned caster and retain level-based zero-mastery access',()=>{
 for(const classCatalog of [null,{},[],false,Object.create(classes)]){
  const state=fixedPartyState(skills,classCatalog);
  for(const spec of fixedPartySources){
   assert.equal(C.alliedBuffSource({id:spec.id,skillCatalog:skills,classCatalog}),null);
   assert.equal(B.choices(state).find(row=>row.id===spec.id).available,false);
   assert.equal(B.applied(state)[spec.key],undefined);
  }
 }
 for(const spec of fixedPartySources){
  for(const mutate of [
   row=>Object.create(row),row=>({...row,id:'MAGE'}),
   row=>({...row,branchCaps:null}),row=>({...row,branchCaps:[]})
  ]){
   const classCatalog=clone(classes);
   for(const key of spec.casters)classCatalog[key]=mutate(classCatalog[key]);
   rejectFixedParty(skills,spec.id,spec.id+' malformed caster',classCatalog);
  }
  const missing=clone(classes);
  for(const key of spec.casters)delete missing[key];
  rejectFixedParty(skills,spec.id,spec.id+' absent caster',missing);
  for(const key of spec.casters){
   const oneCaster={[key]:{...classes[key],branchCaps:{}}};
   assert.deepEqual(C.alliedBuffSource({id:spec.id,skillCatalog:skills,
    classCatalog:oneCaster})?.effects,spec.effects,key+' level acquisition needs no mastery');
   assert.deepEqual(B.applied(fixedPartyState(skills,oneCaster))[spec.key],spec.applied);
  }
 }
 for(const key of ['GENERAL','KNIGHT','PALADIN']){
  assert.equal(classes[key].branchCaps.martial,0);
  assert.deepEqual(C.alliedBuffSource({id:330004001,skillCatalog:skills,
   classCatalog:{[key]:classes[key]}})?.effects,{EP_MAGIC_RESISTANCE_CONST:25});
 }
});

test('fixed party coefficients accept live integer endpoints and reject fractional or signed values',()=>{
 for(const spec of fixedPartySources)for(const value of [0,100,-1,0.5,100.5,101,'20',NaN]){
  const catalog=clone(skills);
  for(const effect of catalog[spec.id].funcs)effect.fv1[3]=value;
  const valid=value===0||value===100,state=fixedPartyState(catalog,classes);
  const proof=C.alliedBuffSource({id:spec.id,skillCatalog:catalog,classCatalog:classes});
  assert.equal(Boolean(proof),valid,spec.id+' coefficient '+String(value));
  assert.equal(B.choices(state).find(row=>row.id===spec.id).available,valid);
  assert.equal(B.choices(state).find(row=>row.id===spec.id).counted,valid);
  assert.equal(Boolean(B.applied(state)[spec.key]),valid);
  if(valid)assert.deepEqual(proof.effects,Object.fromEntries(
   Object.keys(spec.effects).map(ep=>[ep,value])));
 }
 assert.deepEqual(B.applied(fixedPartyState(skills,undefined)),{
  providence:{magic:25},thirdEye:{flat:20,percent:15},blessedRepose:{manaRecoverySpeed:90}
 },'the optional caster catalog remains optional for legacy direct callers');
});
