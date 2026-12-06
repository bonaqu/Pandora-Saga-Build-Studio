import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const host={};
Function('window',read('pandora-studio-remaked-buffs.js'))(host);
Function('window',read('pandora-os-character-calculator.js'))(host);
const C=host.PandoraOSCalculator,B=host.PandoraRemakedBuffs;
const combat={attack:{walkingBase:219},accuracy:{base:123},dodge:{base:134}};
const inspect=source=>C.alliedRecipientPreviews({skillCatalog:source,combat});
const cases=[
 [320001001,'warCry'],[100055001,'massConcentration'],
 [260006001,'windAssist'],[320004001,'windBlessing'],
 [330004001,'divineBlessing'],[320002001,'blessedRepose']
];
const appliedKeys={100055001:'thirdEye',330004001:'providence',
 320002001:'blessedRepose'};
const metaKeys=['learnable','prereq','charLevel','branch','reqs','classes'];

test('current OS all six party roots remain identical across Book preview and Remaked selection',()=>{
 const snapshot=JSON.stringify(skills),models=inspect(skills);
 const shown=B.choices({skills});
 for(const [id,key] of cases){
  assert.ok(Number.isFinite(models[key]?.bonus),key+' official source coefficient');
  const choice=shown.find(row=>row.id===id);
  assert.ok(choice?.available,key+' can be supplied by a different character');
  if(appliedKeys[id]){
   assert.equal(choice.counted,true);
   const item=B.applied({selected:[id],skills});
   assert.ok(item[appliedKeys[id]],key+' remains opt-in and applied');
  }
 }
 assert.equal(JSON.stringify(skills),snapshot);
});

test('each of six OS source roots rejects changed class/level/requirements/identity, without blocking others',()=>{
 let attempts=0;
 for(const [id,key] of cases){
  const original=skills[id],mutations={
   learnable:s=>{s.learnable=false},
   prereq:s=>{s.prereq=999999001},
   charLevel:s=>{s.charLevel+=1},
   branch:s=>{s.branch='unknown-source-branch'},
   reqs:s=>{s.reqs=[{branch:'archery',amount:3}]},
   classes:s=>{s.classes={UNKNOWN_SOURCE_CLASS:1}},
   addedClass:s=>{s.classes.UNKNOWN_SOURCE_CLASS=1},
   disabledClass:s=>{s.classes[Object.keys(s.classes)[0]]=0}
  };
  for(const [kind,mutate] of Object.entries(mutations)){
   const current=structuredClone(skills);
   mutate(current[id]);
   const report=inspect(current);
   assert.equal(report[key],null,key+' '+kind+' must fail closed');
   const choice=B.choices({skills:current}).find(row=>row.id===id);
   assert.equal(choice.available,false,key+' '+kind+' Remaked opt-in');
   if(appliedKeys[id]){
    assert.equal(choice.counted,false,key+' '+kind+' no counted amount');
    assert.equal(B.applied({selected:[id],skills:current})[appliedKeys[id]],undefined,
     key+' '+kind+' cannot inflate real hero stats');
   }
   assert.deepEqual(inspect(current)[cases.find(([other])=>other!==id)[1]],
    inspect(skills)[cases.find(([other])=>other!==id)[1]],
    'unaffected external buff survives one modified caster source');
   attempts++;
  }
  assert.ok(original.classes);
 }
 assert.equal(attempts,48);
});

test('source FV values can still change with a supported shape, but unsupported channels reject',()=>{
 for(const [id,key] of cases){
  const next=structuredClone(skills);
  next[id].funcs[0].fv1[3]++;
  assert.ok(inspect(next)[key],'current OS coefficient change remains a modeled value '+key);
  const invalid=structuredClone(skills);
  invalid[id].funcs[0].fv2[2]=1;
  assert.equal(inspect(invalid)[key],null,'new FV2 mechanics require review '+key);
 }
});

test('all 28 jobs x levels 1..55 cannot gain a caster-specific free ally skill',()=>{
 const snapshot=JSON.stringify(skills),expected=inspect(skills);
 let scenarios=0;
 for(const [key,job] of Object.entries(classes))for(let level=1;level<=55;level++){
  assert.ok(job.branchCaps,key);
  assert.deepEqual(inspect(skills),expected,key+'/'+level);
  assert.ok(B.choices({skills,jobKey:key,level}).find(row=>row.id===330004001).available);
  scenarios++;
 }
 assert.equal(scenarios,1540);
 assert.equal(JSON.stringify(skills),snapshot);
});

test('other external Remaked roots reject no longer learnable source without recipient-class gating',()=>{
 const id=320005001;
 assert.equal(B.choices({skills}).find(x=>x.id===id).available,true);
 for(const update of [s=>{s.learnable=false},s=>{s.prereq=88},
  s=>{s.classes={}},s=>{s.reqs=null}]){
  const current=structuredClone(skills);
  update(current[id]);
  const row=B.choices({skills:current}).find(x=>x.id===id);
  assert.equal(row.available,false,'invalid source no longer selectable');
 }
});

const runtimeAllies=[
 {id:320001001,key:'warCry',setting:'combatWarCry',
  lane:result=>result.combat.attack.activeBonus,expected:35},
 {id:260006001,key:'windAssist',setting:'combatWindAssist',
  lane:result=>result.combat.dodge.windAssist,expected:27},
 {id:320004001,key:'windBlessing',setting:'combatWindBlessing',
  lane:result=>result.combat.movementSpeed.active,expected:40}
];
const allSelected={combatWarCry:true,combatWindAssist:true,combatWindBlessing:true,
 remakedSkillIds:[330005001,320006001,320002001],allyNaturalLevel:45};
const zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const runtimeHero=({catalog=skills,classCatalog=classes,job='MAGE',level=45,
 buffs=allSelected}={})=>C.base({classData:classes[job],level,
 raceData:{vit:40,str:50,agi:30,dex:20,spi:70,int:15},jobData:zero,allocation:zero,
 attributeBuffs:buffs,combatContext:{jobKey:job,skillCatalog:catalog,
  allyClasses:classCatalog,branchMasteries:{},weapon:{id:1001,kind:'1H_SWORD',W:90},
  weaponGrade:0}});
const runtimeGate=(entry,catalog=skills,classCatalog=classes)=>{
 const args={selected:{[entry.setting]:true},skillCatalog:catalog,classCatalog,
  jobKey:'MAGE',level:45,branchMasteries:{}};
 return (entry.key==='warCry'?C.activeCombatSkills(args):C.supportSkillAvailability(args))[entry.key];
};
const runtimeSource=(entry,catalog=skills,classCatalog=classes)=>
 entry.key==='warCry'?C.combatSkillSource(catalog,entry.key,classCatalog):
  C.supportSkillSource(catalog,entry.key,classCatalog);
const rejectRuntimeSource=(entry,catalog,label)=>{
 let result,choices,preview;
 assert.doesNotThrow(()=>{
  result=runtimeHero({catalog});
  choices=B.choices({skills:catalog,classCatalog:classes,jobKey:'MAGE',level:45});
  preview=C.alliedRecipientPreviews({skillCatalog:catalog,classCatalog:classes,
   combat:result.combat});
 },label);
 assert.equal(entry.lane(result),0,label+' actual applied lane');
 assert.equal(runtimeGate(entry,catalog),false,label+' actual app availability');
 assert.equal(runtimeSource(entry,catalog),null,label+' source magnitude');
 assert.equal(choices.find(row=>row.id===entry.id).available,false,label+' choice');
 assert.equal(preview[entry.key],null,label+' Book magnitude');
 assert.equal(C.alliedBuffSource({id:entry.id,skillCatalog:catalog,classCatalog:classes}),null);
 for(const other of runtimeAllies.filter(row=>row.id!==entry.id)){
  assert.equal(other.lane(result),other.expected,label+' preserves '+other.key);
  assert.equal(runtimeGate(other,catalog),true);
 }
 assert.equal(result.allyNaturalRecovery.mpPerPulse,4,'independent MP pulse survives');
 assert.equal(result.combat.castTime.known,50,'independent Inspiration survives');
 assert.equal(result.regeneration.mp.allyBuff,90,'independent Repose survives');
};

test('all three selected runtime ally effects retain current and archived source baselines',()=>{
 const snapshot=JSON.stringify(skills);
 for(const catalog of [skills,
  JSON.parse(read('data/catalog-history/pre-2026-11-15/skills.json'))]){
  const result=runtimeHero({catalog});
  const choices=B.choices({skills:catalog,classCatalog:classes,jobKey:'MAGE',level:45});
  const previews=C.alliedRecipientPreviews({skillCatalog:catalog,classCatalog:classes,
   combat:result.combat});
  for(const entry of runtimeAllies){
   assert.equal(entry.lane(result),entry.expected);
   assert.equal(runtimeGate(entry,catalog),true);
   assert.equal(choices.find(row=>row.id===entry.id).available,true);
   assert.equal(C.alliedBuffSource({id:entry.id,skillCatalog:catalog,
    classCatalog:classes})?.id,entry.id);
   assert.equal(previews[entry.key].bonus,entry.expected);
  }
 }
 assert.equal(JSON.stringify(skills),snapshot);
});

test('changed level and impossible external requirements cannot survive in the actual selected hero',()=>{
 for(const entry of runtimeAllies)for(const [label,mutate] of [
  ['source level29',row=>{row.charLevel=29}],
  ['source level55',row=>{row.charLevel=55}],
  ['impossible Blessing999',row=>{row.reqs=[{branch:'blessing',amount:999}]}],
  ['new source requirement',row=>{row.reqs=[{branch:row.branch,amount:1}]}]
 ]){
  const catalog=structuredClone(skills);mutate(catalog[entry.id]);
  rejectRuntimeSource(entry,catalog,entry.key+' '+label);
 }
});

test('damaged shared ally access and action shapes suppress only the affected actual bonus',()=>{
 const mutations=[
  row=>{row.classes={}},row=>{row.classes=[1]},
  row=>{row.classes={WARRIOR:1}},row=>{row.classes=Object.create(row.classes)},
  row=>{row.branch='unknown'},row=>{row.branchRaw='unknown'},
  row=>{row.reqLevel=1},row=>{row.isLevelBased=false},
  row=>{row.powerStat='unknown'},row=>{row.weaponUse=['CROSSBOW']},
  row=>{row.damage={kernel:'physical'}},row=>{delete row.learnable},
  row=>{row.reqs=null},row=>{row.reqs=[null]},row=>{row.prereq=99},
  row=>{row.funcs=null},row=>{row.funcs='bad'},row=>{row.funcs=[null]},
  row=>{row.funcs=Array(row.funcs.length)},
  row=>{row.funcs[0]=Object.create(row.funcs[0])},
  row=>{row.funcs[0].extra=1},row=>{row.funcs[0].dir='CASTER'},
  row=>{row.funcs[0].fv1[0]=1},row=>{row.funcs[0].fv1[3]=101},
  row=>{row.funcs[0].fv1[3]=NaN},row=>{row.funcs[0].fv1[3]='15'},
  row=>{delete row.funcs[0].fv1[0]},row=>{delete row.funcs[0].fv1[3]},
  row=>{row.funcs[0].fv2[0]=1},row=>{delete row.funcs[0].fv2[0]},
  row=>{row.funcs.push(structuredClone(row.funcs[0]))}
 ];
 for(const entry of runtimeAllies)for(const [index,mutate] of mutations.entries()){
  const catalog=structuredClone(skills);mutate(catalog[entry.id]);
  rejectRuntimeSource(entry,catalog,entry.key+' mutation'+index);
 }
 for(const entry of runtimeAllies){
  const catalog=structuredClone(skills);delete catalog[entry.id];
  rejectRuntimeSource(entry,catalog,entry.key+' missing source');
 }
});

test('a supplied catalog must prove at least one real caster without inventing level-skill mastery',()=>{
 for(const classCatalog of [null,{},[],false,'classes',Object.create(classes)]){
  const result=runtimeHero({classCatalog});
  const preview=C.alliedRecipientPreviews({skillCatalog:skills,classCatalog,combat:result.combat});
  const choices=B.choices({skills,classCatalog});
  for(const entry of runtimeAllies){
   assert.equal(entry.lane(result),0);
   assert.equal(runtimeGate(entry,skills,classCatalog),false);
   assert.equal(runtimeSource(entry,skills,classCatalog),null);
   assert.equal(preview[entry.key],null);
   assert.equal(choices.find(row=>row.id===entry.id).available,false);
  }
  assert.equal(result.regeneration.mp.allyBuff,undefined,
   'Blessed Repose also requires a valid explicitly supplied external caster catalog');
 }
 for(const entry of runtimeAllies){
  const casterKey=Object.keys(skills[entry.id].classes)[0];
  const minimal={[casterKey]:{id:casterKey,branchCaps:{}}};
  assert.equal(runtimeGate(entry,skills,minimal),true,
   'a genuine permitted caster suffices; exact source has no mastery requirement');
  for(const wrong of [
   {id:'UNKNOWN',branchCaps:{}},
   {branchCaps:{}},
   {id:casterKey,branchCaps:null},
   Object.create(minimal[casterKey])
  ])assert.equal(runtimeGate(entry,skills,{[casterKey]:wrong}),false);
  assert.equal(runtimeGate(entry,skills,{UNKNOWN:{id:'UNKNOWN',branchCaps:{}}}),false);
 }
});

test('legacy omitted source contexts remain explicit while supplied invalid contexts cannot use them',()=>{
 const args={jobKey:'GLADIATOR',level:45,selected:{combatWarCry:true}};
 assert.equal(C.activeCombatSkills(args).warCry,true,'old no-catalog direct fixture');
 assert.equal(C.activeCombatSkills({...args,classCatalog:{}}).warCry,false);
 for(const entry of runtimeAllies){
  assert.ok(entry.key==='warCry'?C.combatSkillSource(skills,entry.key):
   C.supportSkillSource(skills,entry.key));
  assert.ok(C.alliedBuffSource({id:entry.id,skillCatalog:skills}));
  assert.ok(C.alliedBuffSource({id:entry.id,skillCatalog:skills,classCatalog:undefined}));
  assert.equal(C.alliedBuffSource({id:entry.id,skillCatalog:skills,classCatalog:null}),null);
 }
 const standalone={};Function('window',read('pandora-studio-remaked-buffs.js'))(standalone);
 const rows=standalone.PandoraRemakedBuffs.choices({skills,classCatalog:classes});
 for(const entry of runtimeAllies)assert.equal(rows.find(row=>row.id===entry.id).available,false);
 assert.equal(rows.find(row=>row.id===320002001).available,true);
});

test('signed fractional live FV values keep the same existing runtime floors and recipient previews',()=>{
 for(const sign of [-1,1]){
  const catalog=structuredClone(skills);
  for(const entry of runtimeAllies)for(const effect of catalog[entry.id].funcs){
   const fractional=entry.key==='windAssist'||effect.ep==='EP_DAMAGERATE_SCALE';
   effect.fv1[3]=sign*(effect.fv1[3]+(fractional?0.5:0));
  }
  const result=runtimeHero({catalog});
  const preview=C.alliedRecipientPreviews({skillCatalog:catalog,classCatalog:classes,
   combat:result.combat});
  const attack=result.combat.attack.walkingBase,dodge=result.combat.dodge.base;
  const expected={warCry:sign*10+Math.floor(attack*sign*20.5/100),
   windAssist:Math.floor(sign*15.5+dodge*sign*15.5/100),windBlessing:sign*40};
  for(const entry of runtimeAllies){
   assert.equal(entry.lane(result),expected[entry.key]);
   assert.equal(preview[entry.key].bonus,expected[entry.key]);
   assert.equal(runtimeGate(entry,catalog),true);
   assert.equal(B.choices({skills:catalog,classCatalog:classes})
    .find(row=>row.id===entry.id).available,true);
  }
  const unselected=runtimeHero({catalog,buffs:{}});
  assert.equal(result.combat.attack.known,Math.ceil(
   unselected.combat.attack.known+expected.warCry));
  assert.equal(result.combat.dodge.known-unselected.combat.dodge.known,expected.windAssist);
  assert.equal(result.combat.movementSpeed.known-unselected.combat.movementSpeed.known,
   expected.windBlessing);
 }
 // A fractional flat attack or movement coefficient was already accepted by
 // source helpers, while the aggregate model requires integer totals. Keep
 // both boundaries; this source-access fix must not silently round the result.
 for(const key of ['warCry','windBlessing']){
  const entry=runtimeAllies.find(row=>row.key===key),catalog=structuredClone(skills);
  catalog[entry.id].funcs[0].fv1[3]+=.5;
  assert.ok(runtimeSource(entry,catalog));
  assert.equal(runtimeGate(entry,catalog),true);
  const baseline=runtimeHero({buffs:{}});
  const preview=C.alliedRecipientPreviews({skillCatalog:catalog,classCatalog:classes,
   combat:baseline.combat});
  assert.equal(preview[key].bonus,entry.expected+.5);
  assert.equal(runtimeHero({catalog,buffs:{[entry.setting]:true}}).combat,null);
 }
});

test('all 28 recipient jobs at representative levels receive exact supported ally sources without mastery',()=>{
 const snapshot=JSON.stringify(skills);let checked=0;
 for(const job of Object.keys(classes))for(const level of [1,20,45,55]){
  const result=runtimeHero({job,level});
  const preview=C.alliedRecipientPreviews({skillCatalog:skills,classCatalog:classes,
   combat:result.combat});
  for(const entry of runtimeAllies){
   assert.equal(entry.lane(result),preview[entry.key].bonus,job+' L'+level+' '+entry.key);
   const args={selected:{[entry.setting]:true},skillCatalog:skills,classCatalog:classes,
    jobKey:job,level,branchMasteries:{}};
   assert.equal((entry.key==='warCry'?C.activeCombatSkills(args):
    C.supportSkillAvailability(args))[entry.key],true);
  }
  checked++;
 }
 assert.equal(checked,112);
 assert.equal(JSON.stringify(skills),snapshot);
});
