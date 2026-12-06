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
