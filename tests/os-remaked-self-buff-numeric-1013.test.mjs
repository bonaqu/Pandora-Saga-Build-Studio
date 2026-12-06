import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const host={};
Function('window',read('pandora-studio-remaked-buffs.js'))(host);
const B=host.PandoraRemakedBuffs;
const skills=JSON.parse(read('data/os/skills.json'));
const jobs=JSON.parse(read('data/os/classes.json'));
const original=JSON.stringify(skills);
const id=142051001,externalId=320002001;
const row=B.definitions.find(x=>x.id===id);
const valid={skills,jobKey:'JUGGERNAUT',level:45,
 branchCaps:jobs.JUGGERNAUT.branchCaps,
 branchMasteries:{brush:30},weapon:{kind:'1H_AXE'}};
const gate=(options={})=>B.enabled(row,{...valid,...options});
const applied=(options={})=>B.applied({...valid,selected:[id,externalId],...options});

 test('current original self-buff has real numerical readiness and stays source-modeled',()=>{
  assert.ok(row&&row.scope==='self');
  assert.equal(gate().allowed,true);
  assert.equal(gate({branchMasteries:{brush:20}}).allowed,false);
  const result=applied();
  assert.equal(result.coldBlood?.modeled,true);
  assert.equal(Number.isSafeInteger(result.coldBlood?.critical),true);
  assert.deepEqual(result.blessedRepose,{manaRecoverySpeed:90},
   'A party-sourced skill remains available to the receiving hero');
 });

 test('Boolean, numeric text, arrays, inherited or negative trained ranks cannot unlock self-buffs',()=>{
  for(const bad of ['30',true,[30],{},null,NaN,Infinity,-1,30.5]){
   assert.equal(gate({branchMasteries:{brush:bad}}).allowed,false,
    'Invalid trained mastery '+String(bad));
   const result=applied({branchMasteries:{brush:bad}});
   assert.equal(result.coldBlood,undefined);
   assert.deepEqual(result.blessedRepose,{manaRecoverySpeed:90});
  }
  const inherited=Object.create({brush:30});
  assert.equal(gate({branchMasteries:inherited}).allowed,false);
  assert.equal(applied({branchMasteries:inherited}).coldBlood,undefined);
 });

 test('only exact current-OS source identity, level, class, prereq and learnability authorize self-buff',()=>{
  const changes=[
   s=>{s.id=String(id)},s=>{s.id=[id]},s=>{s.id=id+1},
   s=>{s.charLevel='0'},s=>{s.charLevel=true},
   s=>{s.charLevel=[0]},s=>{s.charLevel=null},
   s=>{s.charLevel=56},s=>{s.charLevel=-1},
   s=>{s.learnable=undefined},s=>{s.learnable=false},
   s=>{s.prereq=undefined},s=>{s.prereq=77},
   s=>{s.classes.JUGGERNAUT='1'},s=>{s.classes.JUGGERNAUT=true}
  ];
  for(const mutate of changes){
   const altered=structuredClone(skills);
   mutate(altered[String(id)]);
   assert.equal(gate({skills:altered}).allowed,false,'Mutated source '+mutate);
   const result=applied({skills:altered});
   assert.equal(result.coldBlood,undefined);
   assert.deepEqual(result.blessedRepose,{manaRecoverySpeed:90});
  }
  const altered=structuredClone(skills);
  const classes=Object.create({JUGGERNAUT:1});
  altered[String(id)].classes=classes;
  assert.equal(gate({skills:altered}).allowed,false);
 });

 test('a forged source prerequisite or mastery threshold cannot unlock a self-buff',()=>{
  for(const wrong of ['21',true,[21],null,-1,{},21.5]){
   const altered=structuredClone(skills);
   altered[String(id)].reqs[0].amount=wrong;
   assert.equal(gate({skills:altered}).allowed,false,
    'Forged skill requirement '+String(wrong));
   assert.equal(applied({skills:altered}).coldBlood,undefined);
  }
  for(const field of ['branch','amount']){
   const altered=structuredClone(skills);
   const inherited=Object.create({[field]:altered[String(id)].reqs[0][field]});
   for(const [key,value] of Object.entries(altered[String(id)].reqs[0]))
    if(key!==field)inherited[key]=value;
   altered[String(id)].reqs=[inherited];
   assert.equal(gate({skills:altered}).allowed,false);
  }
 });

 test('current level-based MELEE self skills use their class and level with a genuine zero classification cap',()=>{
  let checked=0;
  for(const skillId of [100052001,100053001,100058001]){
   const definition=B.definitions.find(entry=>entry.id===skillId),source=skills[skillId];
   assert.equal(source.isLevelBased,true);
   assert.equal(source.reqLevel,0);
   assert.deepEqual(source.reqs,[]);
   for(const [job,klass] of Object.entries(jobs))
    for(const level of [source.charLevel-1,source.charLevel,55]){
     const options={skills,jobKey:job,level,branchCaps:klass.branchCaps,
      branchMasteries:{},selected:[skillId]};
     const expected=source.classes?.[job]===1&&level>=source.charLevel;
     assert.equal(B.enabled(definition,options).allowed,expected,skillId+' '+job+' L'+level);
     const choice=B.choices(options).find(entry=>entry.id===skillId);
     assert.equal(choice.available,expected);
     assert.equal(choice.counted,false,'Acquisition does not introduce an applied numeric model');
     if(skillId===100058001){
      assert.equal(choice.selected,true,'The saved personal choice remains separate from availability');
      assert.deepEqual(B.applied(options),{});
     }
     checked++;
    }
  }
  assert.equal(checked,252);
  const despair=B.definitions.find(entry=>entry.id===100058001);
  for(const ranks of [{},{slash:40,thrust:10,brush:20,blow:5,defense:10}]){
   assert.equal(B.enabled(despair,{...valid,branchMasteries:ranks}).allowed,true,
    'Acquisition needs neither an allocated martial branch nor a fabricated combined mastery threshold');
  }
  assert.equal(JSON.stringify(skills),original);
 });

 test('the zero-cap MELEE exception rejects incomplete acquisition metadata and malformed cap or rank inputs',()=>{
  const skillId=100058001,definition=B.definitions.find(entry=>entry.id===skillId);
  const allow=(options={})=>B.enabled(definition,{...valid,branchMasteries:{},...options}).allowed;
  assert.equal(allow(),true);
  for(const mutate of [
   s=>{s.isLevelBased=false},s=>{s.isLevelBased='true'},s=>{delete s.isLevelBased},
   s=>{s.reqLevel=1},s=>{s.reqLevel='0'},s=>{s.reqLevel=null},
   s=>{s.reqs=null},s=>{s.reqs={length:0}},
   s=>{s.reqs=[{branch:'martial',amount:0}]},
   s=>{s.charLevel=0},s=>{s.charLevel='45'},s=>{s.charLevel=56},
   s=>{s.branchRaw='MELEE_SLASH'},s=>{s.learnable=false},s=>{s.prereq=100051001},
   s=>{s.classes.JUGGERNAUT=true}
  ]){
   const altered=structuredClone(skills);mutate(altered[skillId]);
   assert.equal(allow({skills:altered}),false,String(mutate));
  }
  for(const type of [undefined,null,'ALLY','ENEMY','PASSIVE','UNVERIFIED']){
   const altered=structuredClone(skills);altered[skillId].skillType=type;
   assert.equal(allow({skills:altered}),false,'Unsupported self source type '+String(type));
  }
  assert.equal(allow({skills:Object.create(skills)}),false,'The source record must belong to this catalog');
  for(const field of ['id','skillType','classes','funcs','branch','branchRaw','isLevelBased','reqLevel',
   'reqs','charLevel','learnable','prereq']){
   const altered=structuredClone(skills),source=altered[skillId],inherited={[field]:source[field]};
   delete source[field];Object.setPrototypeOf(source,inherited);
   assert.equal(allow({skills:altered}),false,'Inherited source '+field+' cannot authorize zero-cap acquisition');
  }
  for(const cap of [undefined,null,'0',true,[],{},-1,0.5,NaN,Infinity])
   assert.equal(allow({branchCaps:{...jobs.JUGGERNAUT.branchCaps,martial:cap}}),false,
    'Invalid classification cap '+String(cap));
  assert.equal(allow({branchCaps:Object.create(jobs.JUGGERNAUT.branchCaps)}),false);
  assert.equal(allow({branchCaps:Object.assign([],{martial:0})}),false);
  for(const rank of [1,-1,0.5,'0',true,[0],{},NaN,Infinity])
   assert.equal(allow({branchMasteries:{martial:rank}}),false,'Invalid classification rank '+String(rank));
  // Ordinary level-acquired skills retain their existing branch validation.
  for(const [id,job,branch,weapon] of [
   [213702001,'SNIPER','archery','CROSSBOW'],
   [213605001,'SNIPER','archery','BOW'],
   [260002001,'SCOUT','warding','BARE_HAND']
  ]){
   const entry=B.definitions.find(row=>row.id===id),caps=jobs[job].branchCaps,
    options={skills,jobKey:job,level:45,branchCaps:caps,weapon:{kind:weapon}};
   assert.equal(B.enabled(entry,options).allowed,true,id+' current control');
   for(const rank of [caps[branch]+1,'0',true,[0],-1,0.5,NaN])
    assert.equal(B.enabled(entry,{...options,branchMasteries:{[branch]:rank}}).allowed,false,
     id+' invalid ordinary rank '+String(rank));
   assert.equal(B.enabled(entry,{...options,branchCaps:{...caps,[branch]:0}}).allowed,false);
  }
 });

 test('existing actual source buff inputs and 28-class recipient semantics remain unchanged',()=>{
  assert.equal(Object.keys(jobs).length,28);
  let count=0;
  for(const job of Object.keys(jobs))
   for(let level=1;level<=55;level++){
    const result=B.applied({selected:[externalId],skills,jobKey:job,
     level,branchMasteries:{}});
    assert.deepEqual(result.blessedRepose,{manaRecoverySpeed:90},job+' '+level);
    count++;
   }
  assert.equal(count,1540);
  assert.equal(JSON.stringify(skills),original);
 });

 test('standalone fixed-party compatibility agrees with the shared calculator on source and caster validity',()=>{
  const shared={};
  Function('window',read('pandora-studio-remaked-buffs.js'))(shared);
  Function('window',read('pandora-os-character-calculator.js'))(shared);
  const runtimes=[B,shared.PandoraRemakedBuffs];
  const specs=[
   [100055001,'thirdEye',{flat:20,percent:15},['AGENT','ASSASSIN','DISTURBANCE']],
   [330004001,'providence',{magic:25},['GENERAL','KNIGHT','PALADIN']],
   [320002001,'blessedRepose',{manaRecoverySpeed:90},['CLERIC','ENCHANTER','PRIEST']]
  ];
  for(const [partyId,key,expected,casters] of specs){
   const cases=[
    {label:'current',catalog:skills,classCatalog:jobs,allowed:true},
    {label:'omitted',catalog:skills,allowed:true},
    ...[null,{},[],Object.create(jobs)].map((classCatalog,index)=>({
     label:'invalid caster catalog '+index,catalog:skills,classCatalog,allowed:false})),
    {label:'inherited catalog',catalog:Object.create(skills),classCatalog:jobs,allowed:false}
   ];
   for(const mutate of [
    row=>{row.reqLevel=999},row=>{row.branchRaw='UNKNOWN'},
    row=>{row.isLevelBased=false},row=>{row.powerStat='SPI'},
    row=>{row.weaponUse=['2H_AXE']},row=>{row.damage={unmodeled:true}},
    row=>{row.funcs[0].newParameter=1},row=>{row.funcs[0].fv2[0]=1},
    row=>{delete row.funcs[0].fv1[0]},row=>{delete row.funcs[0]},
    row=>{row.funcs[0]=Object.create(row.funcs[0])},
    row=>{row.funcs[0].fv1[3]=-1},row=>{row.funcs[0].fv1[3]=0.5}
   ]){
    const catalog=structuredClone(skills);mutate(catalog[partyId]);
    cases.push({label:String(mutate),catalog,classCatalog:jobs,allowed:false});
   }
   for(const caster of casters)cases.push({label:'only '+caster,catalog:skills,
    classCatalog:{[caster]:jobs[caster]},allowed:true});
   const missing=structuredClone(jobs);
   for(const caster of casters)delete missing[caster];
   cases.push({label:'all casters missing',catalog:skills,classCatalog:missing,allowed:false});
   for(const entry of cases){
    const options={skills:entry.catalog,classCatalog:entry.classCatalog,selected:[partyId],
     jobKey:'MAGE',level:1,weapon:null,branchMasteries:{},branchCaps:{}};
    for(const runtime of runtimes){
     const row=runtime.choices(options).find(row=>row.id===partyId);
     assert.equal(row.available,entry.allowed,partyId+' '+entry.label+' availability');
     assert.equal(row.counted,entry.allowed,partyId+' '+entry.label+' modeled status');
     assert.equal(row.selected,true,partyId+' retains the saved choice');
     assert.deepEqual(runtime.applied(options)[key],entry.allowed?expected:undefined,
      partyId+' '+entry.label+' actual effect');
    }
   }
  }
  assert.equal(JSON.stringify(skills),original,'both runtimes read the same unchanged source');
 });

// Exercise the actual app setter with its real equipment and trained-mastery
// helpers. This is a local saved-build fixture; no browser storage or D1 write.
const setterHost={};
for(const file of ['pandora-studio-remaked-buffs.js','pandora-os-character-calculator.js',
 'pandora-studio-equipment-rules.js','pandora-studio-equipment-plan.js',
 'pandora-studio-ui-planner.js','pandora-studio-skill-progression.js',
 'pandora-studio-navigation.js'])Function('window',read(file))(setterHost);
const app=read('pandora-studio-app.js'),gameTables=JSON.parse(read('data/os/tables.json')),
 equipment=JSON.parse(read('data/os/items.json'));
const section=(start,end)=>{
 const from=app.indexOf(start),to=app.indexOf(end,from);
 assert.ok(from>=0&&to>from,start+' is present');return app.slice(from,to);
};
const setterSource=[
 app.match(/^const jobKeys=.+;$/m)[0],app.match(/^const slotKeys=.+;$/m)[0],
 'const branches=window.PandoraGameNavigation.groups.flatMap(group=>group.branches.map(id=>({id})));',
 section('function equipmentIssue(', '\nfunction previewBaseStats('),
 section('function innateBranches(', '\nfunction allowedBranch('),
 section('function setAttributeBuff(key,value){', '\nfunction budgetSummary(){')
].join('\n');
const jobKeys=Function(app.match(/^const jobKeys=.+;$/m)[0]+';return jobKeys;')();
const rawBuffs=()=>({guildAll:0,honorCuriosity:false,honorTitle:null,proelium:false,
 proeliumPotency:0,potionEffectsEnabled:false,guildLifeRecovery:0,guildManaRecovery:0,guildHealing:0,
 priestEnabled:true,priestClass:'ENCHANTER',priestSpi:134,priestBlessing:500,priestHymn:66,
 priestGratia:true,priestLapisMedio:true,priestEncouragement:true,
 allyNaturalLevel:56,allyPeaceSpi:'134',allyPeaceHymn:46,
 remakedSkillIds:[320006001,330005001,340003001],resistanceSkillIds:[330004001,410003001]});
function actualSelfSetter({job='JUGGERNAUT',level=45,mastery={},items={},buffs={},source=skills}={}){
 const state={race:1,gender:0,job:jobKeys.indexOf(job),level,points:{...mastery},
  mastery:{...mastery},masteryAuto:false,masteryFormat:2,
  equipment:Object.fromEntries(Object.entries(items).map(([slot,id])=>[slot,{id}])),
  attributeBuffs:{...rawBuffs(),...buffs}},calls={persist:0,preview:0};
 const catalog={skills:source,classes:jobs,equipment};
 const setter=Function('state','window','catalog','gameTables','persist','previewBaseStats',
  'renderOriginStats','renderOriginVitals',setterSource+';return setAttributeBuff;')(
   state,setterHost,catalog,gameTables,()=>calls.persist++,()=>{calls.preview++;return{}},()=>{},()=>{});
 return{state,calls,setter,catalog};
}
const selfCases=[
 {id:100058001,job:'JUGGERNAUT',level:45,
  lose:state=>{state.level=44}},
 {id:142051001,job:'JUGGERNAUT',mastery:{brush:21},items:{0:601},
  lose:state=>{state.mastery.brush=20}},
 {id:168052001,job:'GENERAL',mastery:{defense:21},
  lose:state=>{state.mastery.defense=20}},
 {id:260005001,job:'SNIPER',mastery:{warding:16},
  lose:state=>{state.mastery.warding=15}},
 {id:260008001,job:'SNIPER',mastery:{warding:41},
  lose:state=>{state.mastery.warding=40}},
 {id:213702001,job:'SNIPER',items:{0:2401},
  lose:state=>{state.equipment[0]={id:2201}}},
 {id:213605001,job:'SNIPER',items:{0:2201},
  lose:state=>{state.level=44}},
 {id:260002001,job:'SCOUT',level:12,
  lose:state=>{state.job=jobKeys.indexOf('WARRIOR')}},
 {id:220001001,job:'SCOUT',mastery:{alchemy:12},
  lose:state=>{state.mastery.alchemy=11}},
 {id:430051001,job:'WARLOCK',mastery:{darkness:16},
  lose:state=>{state.mastery.darkness=15}}
];
const booleanCases=[
 {key:'combatConcentration',job:'ARCHER',mastery:{slash:26},
  lose:state=>{state.mastery.slash=25}},
 {key:'combatRage',job:'GLADIATOR',level:35,
  lose:state=>{state.level=34}},
 {key:'combatDefender',job:'KNIGHT',level:35,items:{1:16001},
  lose:state=>{state.equipment={}}},
 {key:'combatLunge',job:'WARRIOR',level:18,
  lose:state=>{state.level=17}},
 {key:'nextMagicConcentration',job:'WARLOCK',level:45,
  lose:state=>{state.level=44}}
];
const selectedIn=(state,spec)=>spec.key?state.attributeBuffs[spec.key]===true:
 state.attributeBuffs.remakedSkillIds.includes(spec.id);
const changeSelection=(state,spec,selected)=>{
 if(spec.key){state.attributeBuffs[spec.key]=selected;return}
 const ids=new Set(state.attributeBuffs.remakedSkillIds);
 if(selected)ids.add(spec.id);else ids.delete(spec.id);
 state.attributeBuffs.remakedSkillIds=[...ids].sort((a,b)=>a-b);
};
test('real personal-buff setter follows ordinary mastery, weapon, class and level changes without altering raw profiles',()=>{
 for(const spec of [...selfCases,...booleanCases]){
  const {state,calls,setter}=actualSelfSetter(spec),key=spec.key||'legacySkill:'+spec.id,
   originalHero=structuredClone(state),enabled=structuredClone(state);
  changeSelection(enabled,spec,true);
  if(spec.key==='combatRage')enabled.attributeBuffs.combatDefender=false;
  if(spec.key==='combatDefender')enabled.attributeBuffs.combatRage=false;
  setter(key,true);
  assert.deepEqual(state,enabled,key+' enables under current requirements');
  assert.deepEqual(calls,{persist:1,preview:1});
  spec.lose(state);
  const unavailable=structuredClone(state);
  setter(key,true);
  assert.deepEqual(state,unavailable,key+' cannot re-enable after an ordinary requirement change');
  assert.deepEqual(calls,{persist:1,preview:1},key+' rejected enable writes and recalculates nothing');
  const removed=structuredClone(state);changeSelection(removed,spec,false);
  setter(key,false);
  assert.deepEqual(state,removed,key+' removal changes only its own saved selection');
  assert.equal(selectedIn(state,spec),false);
  assert.deepEqual(calls,{persist:2,preview:2});
  setter(key,true);
  assert.deepEqual(state,removed,key+' stays unselected while requirements are unmet');
  assert.deepEqual(calls,{persist:2,preview:2});
  // Restoring eligibility alone does not recreate a removed saved choice.
  for(const field of ['job','level','mastery','equipment'])state[field]=structuredClone(originalHero[field]);
  assert.equal(selectedIn(state,spec),false);
  setter(key,true);assert.equal(selectedIn(state,spec),true);
  assert.deepEqual(calls,{persist:3,preview:3});
 }
 assert.deepEqual(B.definitions.filter(row=>row.scope==='self'&&!row.existing)
  .map(row=>row.id).sort((a,b)=>a-b),selfCases.map(row=>row.id).sort((a,b)=>a-b),
  'Every current legacy self choice is covered, including the level-acquired unmodeled choice');
});
const numericSelfCases=selfCases.filter(entry=>
 [142051001,260005001,260008001,260002001,213702001].includes(entry.id));
const numericSourceChanges=spec=>[
 ['power stat',source=>{source.powerStat='INT'}],
 ['acquisition kind',source=>{source.isLevelBased=!source.isLevelBased}],
 ['weapon restriction',source=>{source.weaponUse=source.weaponUse===null?['BARE_HAND']:null}],
 ['unknown FV2',source=>{source.funcs[0].fv2[0]=1}],
 ...(skills[spec.id].funcs.length===2?
  [['changed ending',source=>{source.funcs[1].fv1[3]+=1}]]:[])
];

test('real setter rejects new numeric SELF selections when an ordinary source revision no longer proves the model',()=>{
 let rejected=0;
 for(const spec of numericSelfCases){
  const control=actualSelfSetter(spec),key='legacySkill:'+spec.id;
  control.setter(key,true);
  assert.equal(selectedIn(control.state,spec),true,key+' current source remains selectable');
  assert.deepEqual(control.calls,{persist:1,preview:1});
  for(const [label,mutate] of numericSourceChanges(spec)){
   const source=structuredClone(skills);mutate(source[spec.id]);
   const fixture=actualSelfSetter({...spec,source:JSON.parse(JSON.stringify(source))}),
    before=structuredClone(fixture.state),sourceBefore=JSON.stringify(fixture.catalog.skills);
   fixture.setter(key,true);
   assert.deepEqual(fixture.state,before,key+' '+label+' cannot create a saved selection or alter profiles');
   assert.deepEqual(fixture.calls,{persist:0,preview:0},
    key+' '+label+' rejects before persistence and recalculation');
   assert.equal(JSON.stringify(fixture.catalog.skills),sourceBefore,key+' source is not rewritten');
   rejected++;
  }
 }
 assert.equal(rejected,23);
 assert.equal(JSON.stringify(skills),original);
});

test('retained numeric SELF choices remain removable after a source revision without normalizing sibling profiles',()=>{
 let removed=0;
 for(const spec of numericSelfCases)for(const [label,mutate] of numericSourceChanges(spec)){
  const fixture=actualSelfSetter({...spec,source:structuredClone(skills)}),key='legacySkill:'+spec.id;
  fixture.setter(key,true);
  assert.equal(selectedIn(fixture.state,spec),true,key+' positive control');
  assert.deepEqual(fixture.calls,{persist:1,preview:1});
  mutate(fixture.catalog.skills[spec.id]);
  const before=structuredClone(fixture.state),sourceBefore=JSON.stringify(fixture.catalog.skills);
  fixture.setter(key,true);
  assert.deepEqual(fixture.state,before,key+' '+label+' preserves a saved selection while refusing a new enable');
  assert.deepEqual(fixture.calls,{persist:1,preview:1},key+' refused re-enable does no work');
  const expected=structuredClone(before);changeSelection(expected,spec,false);
  fixture.setter(key,false);
  assert.deepEqual(fixture.state,expected,
   key+' '+label+' removal changes only this choice, including the raw priest/allied profiles');
  assert.deepEqual(fixture.calls,{persist:2,preview:2});
  fixture.setter(key,true);
  assert.deepEqual(fixture.state,expected,key+' cannot reselect until its source is proved');
  assert.deepEqual(fixture.calls,{persist:2,preview:2});
  assert.equal(JSON.stringify(fixture.catalog.skills),sourceBefore,key+' preserves the changed source for review');
  removed++;
 }
 assert.equal(removed,23);
 assert.equal(JSON.stringify(skills),original);
});
test('a saved level-acquired self choice remains removable after a class or acquisition-source change',()=>{
 const spec={id:100058001},key='legacySkill:'+spec.id;
 for(const change of [
  fixture=>{fixture.state.job=jobKeys.indexOf('GLADIATOR')},
  fixture=>{fixture.catalog.skills[spec.id].isLevelBased=false},
  fixture=>{fixture.catalog.skills[spec.id].reqLevel=10},
  fixture=>{fixture.catalog.skills[spec.id].reqs=[{branch:'martial',amount:1}]}
 ]){
  const fixture=actualSelfSetter({source:structuredClone(skills)});
  fixture.setter(key,true);
  assert.equal(selectedIn(fixture.state,spec),true,'Current JUGGERNAUT45 can select Despair');
  assert.deepEqual(fixture.calls,{persist:1,preview:1});
  change(fixture);const before=structuredClone(fixture.state);
  fixture.setter(key,true);
  assert.deepEqual(fixture.state,before);
  assert.deepEqual(fixture.calls,{persist:1,preview:1});
  changeSelection(before,spec,false);fixture.setter(key,false);
  assert.deepEqual(fixture.state,before);
  assert.deepEqual(fixture.calls,{persist:2,preview:2});
 }
});
test('the five selectable personal choices without an applied model leave every hero total unchanged',()=>{
 const C=setterHost.PandoraOSCalculator,stats={vit:50,str:70,agi:60,dex:55,spi:80,int:45},
  zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0},unmodeled=[100058001,168052001,213605001,220001001,430051001];
 for(const id of unmodeled){
  const spec=selfCases.find(row=>row.id===id),job=spec.job,caps=jobs[job].branchCaps,
   source=skills[id],masteries=spec.mastery||{},level=spec.level||45,
   options={skills,jobKey:job,level,branchCaps:caps,branchMasteries:masteries,
    weapon:{kind:source.weaponUse?.[0]||'BARE_HAND'},selected:[id]};
  const choice=B.choices(options).find(row=>row.id===id);
  assert.equal(choice.available,true,id+' eligibility control');
  assert.equal(choice.counted,false,id+' remains outside the applied model');
  assert.deepEqual(B.applied(options),{});
  const hero={classData:jobs[job],raceData:stats,jobData:zero,allocation:zero,level,
   combatContext:{jobKey:job,skillCatalog:skills,branchCaps:caps,branchMasteries:masteries}};
  const baseline=C.base({...hero,attributeBuffs:{priestEnabled:false,remakedSkillIds:[]}}),
   selected=C.base({...hero,attributeBuffs:{priestEnabled:false,remakedSkillIds:[id]}});
  assert.ok(baseline?.combat);
  assert.deepEqual(selected,baseline,id+' selection does not invent a numeric effect');
 }
 assert.equal(JSON.stringify(skills),original);
});
test('new self buffs require usable equipped items, and defender respects the real offhand occupation',()=>{
 const arrow='legacySkill:213702001';
 for(const items of [{},{0:2201},{0:2431},{1:2401},{0:16001}]){
  const fixture=actualSelfSetter({job:'SNIPER',items}),before=structuredClone(fixture.state);
  fixture.setter(arrow,true);assert.deepEqual(fixture.state,before,JSON.stringify(items));
  assert.deepEqual(fixture.calls,{persist:0,preview:0});
 }
 for(const setup of [
  {job:'KNIGHT',items:{0:401,1:16001}}, // two-handed weapon hides the saved shield
  {job:'KNIGHT',items:{1:2401}}, // a weapon is not a shield in this slot
  {job:'WARRIOR',items:{1:16001}}, // another class cannot equip this shield
  {job:'KNIGHT',level:21,items:{1:16001}} // planned item is above the hero's level
 ]){
  const fixture=actualSelfSetter({...setup,buffs:{combatRage:true}}),before=structuredClone(fixture.state);
  fixture.setter('combatDefender',true);
  assert.deepEqual(fixture.state,before,'Invalid shield cannot select Defender or clear the saved Rage');
  assert.deepEqual(fixture.calls,{persist:0,preview:0});
 }
 const lunge=actualSelfSetter({job:'WARRIOR',items:{0:2401}}),before=structuredClone(lunge.state);
 lunge.setter('combatLunge',true);assert.deepEqual(lunge.state,before,'Lunge rejects an equipped crossbow');
 assert.deepEqual(lunge.calls,{persist:0,preview:0});
 lunge.state.equipment={};lunge.setter('combatLunge',true);
 assert.equal(lunge.state.attributeBuffs.combatLunge,true,'Current Lunge source permits bare hands');
 assert.deepEqual(lunge.calls,{persist:1,preview:1});
 for(const [key,mastery] of [['legacySkill:260008001',{warding:41}],
  ['combatConcentration',{slash:26}]]){
  const fixture=actualSelfSetter({job:'WARRIOR',mastery}),before=structuredClone(fixture.state);
  fixture.setter(key,true);
  assert.deepEqual(fixture.state,before,'Saved green above the current class cap cannot enable '+key);
  assert.deepEqual(fixture.calls,{persist:0,preview:0});
 }
 for(const spec of booleanCases){
  const fixture=actualSelfSetter({...spec,source:null}),before=structuredClone(fixture.state);
  fixture.setter(spec.key,true);
  assert.deepEqual(fixture.state,before,'A loading catalog cannot fall back to legacy availability for '+spec.key);
  assert.deepEqual(fixture.calls,{persist:0,preview:0});
 }
});
test('personal switches remove saved choices with missing sources or identity, preserving unrelated raw values',()=>{
 for(const spec of [...selfCases,...booleanCases]){
  const source=structuredClone(skills),sourceId=spec.id||{
   combatLunge:100051001,combatRage:100052001,combatDefender:100053001,
   combatConcentration:100054001,nextMagicConcentration:410000101}[spec.key];
  delete source[sourceId];
  const fixture=actualSelfSetter({...spec,source});
  changeSelection(fixture.state,spec,true);fixture.state.job=null;fixture.state.race=null;
  const expected=structuredClone(fixture.state);changeSelection(expected,spec,false);
  fixture.setter(spec.key||'legacySkill:'+spec.id,false);
  assert.deepEqual(fixture.state,expected,'Missing source '+sourceId+' never prevents removing its saved selection');
  assert.deepEqual(fixture.calls,{persist:1,preview:1});
 }
});
test('Rage and Defender exclude each other only after a permitted enable; invalid enables and removals preserve the neighbour',()=>{
 for(const [key,other,setup] of [
  ['combatRage','combatDefender',{job:'GLADIATOR'}],
  ['combatDefender','combatRage',{job:'KNIGHT',items:{1:16001}}]
 ]){
  const fixture=actualSelfSetter({...setup,buffs:{[other]:true,[key]:false}});
  fixture.setter(key,true);
  assert.equal(fixture.state.attributeBuffs[key],true);
  assert.equal(fixture.state.attributeBuffs[other],false);
  fixture.state.attributeBuffs[other]=true;
  fixture.state.job=jobKeys.indexOf('MAGE');
  const unavailable=structuredClone(fixture.state),calls={...fixture.calls};
  fixture.setter(key,true);
  assert.deepEqual(fixture.state,unavailable);assert.deepEqual(fixture.calls,calls);
  fixture.setter(key,false);
  unavailable.attributeBuffs[key]=false;
  assert.deepEqual(fixture.state,unavailable,'Removing the unavailable choice keeps its selected neighbour');
 }
 const magic=actualSelfSetter({job:'WARRIOR'}),before=structuredClone(magic.state);
 magic.setter('nextMagicConcentration',true);
 assert.deepEqual(magic.state,before,'Warlock next-spell concentration cannot be enabled on another class');
 assert.deepEqual(magic.calls,{persist:0,preview:0});
});
