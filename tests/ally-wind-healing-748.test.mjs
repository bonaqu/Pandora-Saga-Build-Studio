import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const host={};
Function('window',read('pandora-studio-remaked-buffs.js'))(host);
Function('window',read('pandora-os-character-calculator.js'))(host);
const C=host.PandoraOSCalculator;
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const source={classData:classes.MAGE,
 raceData:{vit:40,str:50,agi:30,dex:20,spi:70,int:15},
 jobData:zero,allocation:zero,level:45};
const hero=(buffs={},customSkills=skills,customClasses=classes)=>C.base({
 ...source,attributeBuffs:buffs,
 combatContext:{jobKey:'MAGE',skillCatalog:customSkills,
  allyClasses:customClasses,branchMasteries:{}}});
const inherited=(object,key)=>{
 const value=object[key];delete object[key];Object.setPrototypeOf(object,{[key]:value});
};
const sourceMutations=[
 ['missing record',(s,id)=>delete s[id]],
 ['inherited record',(s,id)=>inherited(s,String(id))],
 ['array record',(s,id)=>s[id]=Object.assign([],{...s[id]})],
 ['wrong id',(s,id)=>s[id].id=id+1],
 ['missing id',(s,id)=>delete s[id].id],
 ['inherited id',(s,id)=>inherited(s[id],'id')],
 ['branch',(s,id)=>s[id].branch='darkness'],
 ['raw branch',(s,id)=>s[id].branchRaw='PRAYER_DARKNESS'],
 ['required level',(s,id)=>s[id].reqLevel++],
 ['character level',(s,id)=>s[id].charLevel=56],
 ['level-based flag',(s,id)=>s[id].isLevelBased=true],
 ['power stat',(s,id)=>s[id].powerStat='STR'],
 ['prerequisite',(s,id)=>s[id].prereq=1],
 ['weapon',(s,id)=>s[id].weaponUse=['STAFF']],
 ['damage',(s,id)=>s[id].damage={}],
 ['classes absent',(s,id)=>delete s[id].classes],
 ['inherited classes',(s,id)=>inherited(s[id],'classes')],
 ['classes partial',(s,id)=>s[id].classes={CLERIC:1,SNIPER:1}],
 ['class flag string',(s,id)=>s[id].classes.WARRIOR='1'],
 ['unknown class',(s,id)=>s[id].classes.UNKNOWN=1],
 ['inherited requirement array',(s,id)=>inherited(s[id],'reqs')],
 ['missing requirement',(s,id)=>s[id].reqs=[]],
 ['wrong requirement',(s,id)=>s[id].reqs[0].amount++],
 ['inherited requirement rank',(s,id)=>inherited(s[id].reqs[0],'amount')],
 ['extra requirement field',(s,id)=>s[id].reqs[0].extra=1],
 ['inherited actions',(s,id)=>inherited(s[id],'funcs')],
 ['null actions',(s,id)=>s[id].funcs=null],
 ['null action',(s,id)=>s[id].funcs[0]=null],
 ['extra action',(s,id)=>s[id].funcs.push(structuredClone(s[id].funcs[0]))],
 ['inherited action direction',(s,id)=>inherited(s[id].funcs[0],'dir')],
 ['extra action property',(s,id)=>s[id].funcs[0].extra=1],
 ['sparse FV1',(s,id)=>delete s[id].funcs[0].fv1[0]],
 ['inherited FV1 element',(s,id)=>{
  const vector=s[id].funcs[0].fv1,value=vector[0];delete vector[0];
  Object.setPrototypeOf(vector,Object.assign(Object.create(Array.prototype),{0:value}));
 }],
 ['sparse FV2',(s,id)=>delete s[id].funcs[0].fv2[0]],
 ['inherited FV2',(s,id)=>inherited(s[id].funcs[0],'fv2')]
];
const casterMutations=[
 ['missing caster',(c,key)=>delete c[key]],
 ['inherited caster',(c,key)=>inherited(c,key)],
 ['array caster',(c,key)=>c[key]=Object.assign([],{...c[key]})],
 ['missing caster id',(c,key)=>delete c[key].id],
 ['wrong caster id',(c,key)=>c[key].id='WARRIOR'],
 ['inherited caster id',(c,key)=>inherited(c[key],'id')],
 ['missing caps',(c,key)=>delete c[key].branchCaps],
 ['inherited caps',(c,key)=>inherited(c[key],'branchCaps')],
 ['array caps',(c,key)=>c[key].branchCaps=Object.assign([],{...c[key].branchCaps})],
 ['inherited cap',(c,key,branch)=>inherited(c[key].branchCaps,branch)],
 ['string cap',(c,key,branch)=>c[key].branchCaps[branch]='90'],
 ['fractional cap',(c,key,branch)=>c[key].branchCaps[branch]=90.5],
 ['negative cap',(c,key,branch)=>c[key].branchCaps[branch]=-1],
 ['infinite cap',(c,key,branch)=>c[key].branchCaps[branch]=Infinity]
];

test('Free Wind: the 200-point temporary buff can be cast by SNIPER, not the receiving mage',()=>{
 const skill=skills['260010001'];
 assert.equal(skill.name,'Вольный ветер');
 assert.deepEqual(skill.reqs,[{branch:'warding',amount:66}]);
 assert.equal(classes.SNIPER.branchCaps.warding,90);
 const applicable=Object.keys(classes).filter(job=>
  skill.classes?.[job]===1&&
  skill.reqs.every(req=>classes[job].branchCaps?.[req.branch]>=req.amount));
 assert.deepEqual(applicable,['SNIPER']);
 const effect=C.alliedFreeWindPreview({skillCatalog:skills,classCatalog:classes});
 assert.equal(effect?.bonus,200);
 assert.equal(effect?.endsOnMapChange,true);
 const without=hero(),withWind=hero({combatFreeWind:true});
 assert.equal(withWind.combat.movementSpeed.freeWind,200);
 assert.equal(withWind.combat.movementSpeed.known-without.combat.movementSpeed.known,200);
 assert.deepEqual(withWind.stats,without.stats);
});

test('Free Wind + Wind Blessing present separate bonuses without guessing joint stacking',()=>{
 const withBoth=hero({combatFreeWind:true,combatWindBlessing:true});
 assert.equal(withBoth.combat.movementSpeed.active,40);
 assert.equal(withBoth.combat.movementSpeed.freeWind,200);
 assert.equal(withBoth.combat.movementSpeed.unknownStacking,true);
 assert.equal(withBoth.combat.movementSpeed.known,null);
 assert.equal(withBoth.combat.movementSpeed.town,null);
 assert.equal(hero({combatWindBlessing:true}).combat.movementSpeed.known,
  hero().combat.movementSpeed.known+40);
});

test('Free Wind source guard rejects moved, extended and rank-inaccessible variants',()=>{
 const changed=structuredClone(skills);
 changed['260010001'].funcs[1].fv2[3]=1;
 assert.equal(C.alliedFreeWindPreview({skillCatalog:changed,classCatalog:classes}),null);
 assert.equal(hero({combatFreeWind:true},changed).combat.movementSpeed.freeWind,0);
 const extra=structuredClone(skills);
 extra['260010001'].funcs.push(extra['260010001'].funcs[0]);
 assert.equal(C.alliedFreeWindPreview({skillCatalog:extra,classCatalog:classes}),null);
 const below=structuredClone(classes);
 below.SNIPER.branchCaps.warding=65;
 assert.equal(C.alliedFreeWindPreview({skillCatalog:skills,classCatalog:below}),null);
 assert.equal(hero({combatFreeWind:true},skills,below).combat.movementSpeed.freeWind,0);
});

test('Free Wind rejects malformed source and allied caster identities in actual character totals',()=>{
 const plain=hero(),withWind=hero({combatFreeWind:true});
 assert.equal(withWind.combat.movementSpeed.known,plain.combat.movementSpeed.known+200);
 const check=(catalog,classCatalog,label)=>{
  assert.equal(C.alliedFreeWindPreview({skillCatalog:catalog,classCatalog}),null,label);
  const rejected=hero({combatFreeWind:true},catalog,classCatalog);
  assert.equal(rejected.combat.movementSpeed.freeWind,0,label);
  assert.equal(rejected.combat.movementSpeed.known,plain.combat.movementSpeed.known,label);
  const neighbor=hero({combatFreeWind:true,combatWindBlessing:true},catalog,classCatalog);
  assert.equal(neighbor.combat.movementSpeed.active,40,label+' preserves the other wind');
  assert.equal(neighbor.combat.movementSpeed.known,plain.combat.movementSpeed.known+40,label);
 };
 for(const [name,mutate] of sourceMutations){
  const catalog=structuredClone(skills);mutate(catalog,260010001);check(catalog,classes,name);
 }
 for(const [name,mutate] of casterMutations){
  const classCatalog=structuredClone(classes);mutate(classCatalog,'SNIPER','warding');
  check(skills,classCatalog,name);
 }
 for(const classCatalog of [undefined,null,{},[],true]){
  assert.equal(C.alliedFreeWindPreview({skillCatalog:skills,classCatalog}),null);
 }
});

test('Free Wind keeps live FV values, current and archived sources, and any recipient class',()=>{
 for(const prefix of ['data/os/','data/catalog-history/pre-2026-11-15/']){
  const catalog=JSON.parse(read(prefix+'skills.json'));
  const classCatalog=JSON.parse(read(prefix+'classes.json'));
  const before=JSON.stringify({catalog,classCatalog});
  assert.equal(C.alliedFreeWindPreview({skillCatalog:catalog,classCatalog})?.bonus,200);
  for(const bonus of [0,1,200,201,1000]){
   const changed=structuredClone(catalog);
   changed['260010001'].funcs.find(f=>f.ep==='EP_MOVESPEED_SCALE').fv1[3]=bonus;
   const out=C.alliedFreeWindPreview({skillCatalog:changed,classCatalog});
   assert.equal(out?.bonus,bonus);
   assert.equal(out.endsOnMapChange,true);
   const computed=hero({combatFreeWind:true},changed,classCatalog).combat.movementSpeed;
   assert.equal(computed.freeWind,bonus);
   assert.equal(computed.known,100+bonus);
  }
  assert.equal(JSON.stringify({catalog,classCatalog}),before);
 }
 for(const [jobKey,classData] of Object.entries(classes))for(const level of [1,20,45,55]){
  const ctx={...source,classData,level,combatContext:{jobKey,skillCatalog:skills,
   allyClasses:classes,branchMasteries:{}}};
  const baseline=C.base(ctx),selected=C.base({...ctx,attributeBuffs:{combatFreeWind:true}});
  assert.equal(selected.combat.movementSpeed.known-baseline.combat.movementSpeed.known,200,
   jobKey+' '+level);
 }
 const minimal={SNIPER:{id:'SNIPER',branchCaps:{warding:66}}};
 assert.equal(C.alliedFreeWindPreview({skillCatalog:skills,classCatalog:minimal})?.bonus,200);
 const nullPrototype=Object.assign(Object.create(null),minimal);
 assert.equal(C.alliedFreeWindPreview({skillCatalog:skills,classCatalog:nullPrototype})?.bonus,200);
});

test('Allied CLERIC Regeneration and Restoration use only source values and caster inputs',()=>{
 const preview=C.alliedHpPulsePreview({skillCatalog:skills,classCatalog:classes,
  casterLevel:45,casterSpi:134,casterHealing:41});
 assert.equal(preview.regeneration?.hpPerPulse,31);
 assert.equal(preview.restoration?.hpPerPulse,35);
 assert.equal(preview.regeneration?.required,21);
 assert.equal(preview.restoration?.required,41);
 assert.equal(preview.restoration?.intervalSourceValue,2);
 const low=C.alliedHpPulsePreview({skillCatalog:skills,classCatalog:classes,
  casterLevel:45,casterSpi:134,casterHealing:21});
 assert.equal(low.regeneration?.hpPerPulse,29);
 assert.equal(low.restoration,undefined);
 const max=C.alliedHpPulsePreview({skillCatalog:skills,classCatalog:classes,
  casterLevel:55,casterSpi:134,casterHealing:90});
 assert.equal(max.regeneration?.hpPerPulse,37);
 assert.equal(max.restoration?.hpPerPulse,37);
 const over=C.alliedHpPulsePreview({skillCatalog:skills,classCatalog:classes,
  casterLevel:45,casterSpi:134,casterHealing:91});
 assert.equal(over,null);
});

test('HP preview validates its own Cleric identity and preserves valid low-mastery result semantics',()=>{
 const preview=(classCatalog,profile={})=>C.alliedHpPulsePreview({
  skillCatalog:skills,classCatalog,casterLevel:45,casterSpi:134,casterHealing:41,...profile});
 for(const [name,mutate] of casterMutations){
  const classCatalog=structuredClone(classes);mutate(classCatalog,'CLERIC','benevolence');
  assert.equal(preview(classCatalog),null,name);
 }
 for(const classCatalog of [undefined,null,{},[],true])assert.equal(preview(classCatalog),null);
 for(const profile of [{casterLevel:0},{casterLevel:56},{casterLevel:'45'},
  {casterLevel:null},{casterSpi:-1},{casterSpi:501},{casterSpi:'134'},
  {casterSpi:null},{casterHealing:-1},{casterHealing:91},{casterHealing:'41'},
  {casterHealing:null},{casterHealing:21.5}])assert.equal(preview(classes,profile),null);
 for(const cap of [0,20,21,40,41,90]){
  const classCatalog={CLERIC:{id:'CLERIC',branchCaps:{benevolence:cap}}};
  const result=preview(classCatalog,{casterHealing:cap});
  assert.ok(result);
  assert.equal(Boolean(result.regeneration),cap>=21);
  assert.equal(Boolean(result.restoration),cap>=41);
  assert.equal(preview(classCatalog,{casterHealing:cap+1}),null);
 }
 const classCatalog=Object.assign(Object.create(null),{
  CLERIC:{id:'CLERIC',branchCaps:{benevolence:90}}});
 assert.equal(preview(classCatalog)?.regeneration.hpPerPulse,31);
});

test('HP source damage isolates one pulse and never authorizes malformed action vectors',()=>{
 const preview=catalog=>C.alliedHpPulsePreview({skillCatalog:catalog,classCatalog:classes,
  casterLevel:45,casterSpi:134,casterHealing:41});
 const baseline=preview(skills);
 for(const [id,key,other] of [[310002001,'regeneration','restoration'],
  [310022001,'restoration','regeneration']]){
  for(const [name,mutate] of sourceMutations){
   const catalog=structuredClone(skills);mutate(catalog,id);
   const result=preview(catalog);
   assert.equal(result[key],undefined,id+' '+name);
   assert.deepEqual(result[other],baseline[other],id+' '+name+' preserves sibling');
  }
 }
 for(const catalog of [null,undefined,{},[],true])assert.deepEqual(preview(catalog),{});
});

test('HP helper retains coefficient floors while its legacy flags never change any character result',()=>{
 for(const prefix of ['data/os/','data/catalog-history/pre-2026-11-15/']){
  const catalog=JSON.parse(read(prefix+'skills.json'));
  const classCatalog=JSON.parse(read(prefix+'classes.json'));
  for(const vector of [[10,10,10,10],[20,5,5,5],[0,0,0,1],
   [1,0,0,0],[0,1,0,0],[0,0,1,0],[5000,5000,5000,20000]]){
   const changed=structuredClone(catalog);
   for(const id of [310002001,310022001])changed[id].funcs[0].fv1=[...vector];
   for(const [level,spi,healing] of [[1,0,41],[45,134,41],[55,500,90]]){
    const result=C.alliedHpPulsePreview({skillCatalog:changed,classCatalog,
     casterLevel:level,casterSpi:spi,casterHealing:healing});
    const expected=vector[3]+Math.floor(spi*vector[0]/100)+
     Math.floor(level*vector[1]/100)+Math.floor(healing*vector[2]/100);
    assert.equal(result.regeneration?.hpPerPulse,expected);
    assert.equal(result.restoration?.hpPerPulse,expected);
   }
  }
 }
 for(const [jobKey,classData] of Object.entries(classes))for(const level of [1,20,45,55]){
  const ctx={...source,classData,level,combatContext:{jobKey,skillCatalog:skills,
   allyClasses:classes,branchMasteries:{}}};
  const baseline=C.base(ctx),selected=C.base({...ctx,attributeBuffs:{
   allyRegeneration:true,allyRestoration:true,allyHealingLevel:55,
   allyHealingSpi:500,allyHealingMastery:90}});
  assert.deepEqual(selected,baseline,jobKey+' '+level);
 }
});

test('Legacy allied-healing settings no longer affect the current hero',()=>{
 const baseline=hero();
 const historic=hero({allyRegeneration:true,allyRestoration:true,
  allyHealingLevel:45,allyHealingSpi:134,allyHealingMastery:41});
 assert.deepEqual(historic.allyHealing,{regeneration:null,restoration:null});
 assert.equal(historic.hp,baseline.hp);
 assert.equal(historic.regeneration.hp.total,baseline.regeneration.hp.total);
 assert.deepEqual(historic.stats,baseline.stats);
 assert.deepEqual(historic.periodicRecovery,baseline.periodicRecovery);
});

test('HP source invalid interval fails closed; changed valid FV1 replays rather than freezing coefficients',()=>{
 const changed=structuredClone(skills);
 changed['310002001'].funcs[0].fv2[3]=3;
 const after=C.alliedHpPulsePreview({
  skillCatalog:changed,classCatalog:classes,casterLevel:45,casterSpi:134,
  casterHealing:41});
 assert.equal(after.regeneration,undefined);
 assert.equal(after.restoration.hpPerPulse,35);
 const other=structuredClone(skills);
 other['310022001'].funcs[0].fv1[2]=7;
 const replay=C.alliedHpPulsePreview({
  skillCatalog:other,classCatalog:classes,casterLevel:45,casterSpi:134,
  casterHealing:90});
 const original=C.alliedHpPulsePreview({
  skillCatalog:skills,classCatalog:classes,casterLevel:45,casterSpi:134,
  casterHealing:90});
 assert.equal(replay.regeneration.hpPerPulse,original.regeneration.hpPerPulse);
 assert.equal(replay.restoration.hpPerPulse,original.restoration.hpPerPulse+2,
  'Source healing mastery rate 5 -> 7 changes floor(90*rate/100) by 2');
 const damaged=structuredClone(skills);
 damaged['310022001'].funcs[0].fv1[2]='unknown';
 const rejected=C.alliedHpPulsePreview({
  skillCatalog:damaged,classCatalog:classes,casterLevel:45,casterSpi:134,
  casterHealing:41});
 assert.equal(rejected.restoration,undefined);
 assert.equal(rejected.regeneration.hpPerPulse,31);
});

test('Hero Book renders self-healing but not ally healing controls',()=>{
 const book=read('pandora-studio-hero-book.js');
 const app=read('pandora-studio-app.js');
 assert.doesNotMatch(book,/stage-ally-hp-fields/);
 assert.doesNotMatch(book,/Регенерация от союзника/);
 assert.match(book,/const healingRows=\[...spells,...periodicHeals\]/);
 assert.match(book,/!directIds.has\(row.id\)/);
 assert.match(book,/combatFreeWind/);
 assert.match(app,/allyHealingLevel/);
 const start=book.indexOf(' const guildSelected=Number(buffs.guildLevel)>0;');
 const stop=book.indexOf(' const status=make(',start);
 assert.ok(start>=0&&stop>start);
 const count=Function('buffs','vitalsBuffs','remakedBuffRows',
  book.slice(start,stop)+'\nreturn configured;');
 assert.equal(count({allyRegeneration:true,allyRestoration:true,
  allyHealingLevel:45,allyHealingSpi:134,allyHealingMastery:41}, {},[]),0);
});
