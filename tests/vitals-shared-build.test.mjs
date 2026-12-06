import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
const a=app.indexOf('function sanitizeSharedState(original){');
const b=app.indexOf('\nasync function createShared(',a);
assert.ok(a>0&&b>a,'shared sanitizer must exist');
const slice=app.slice(a,b);
const calculator={};
Function('window',readFileSync(new URL('../pandora-os-character-calculator.js',import.meta.url),'utf8'))(calculator);
Function('window',readFileSync(new URL('../pandora-studio-skill-progression.js',import.meta.url),'utf8'))(calculator);
function sanitizer(){
 const races=Array(6).fill(['Раса']),jobKeys=Array(28).fill('CLASS'),slots=Array(14);
 const branches=[{id:'slash'}],STATS=['Сила','Дух'];
 const fresh=()=>({
  race:0,gender:0,job:0,level:1,name:'Билд',branch:'slash',
  points:{slash:0},stats:{Сила:0,Дух:0},mastery:{},
  vitalsBuffs:{guildHp:0,guildMp:0,lifeSign:false},
  attributeBuffs:{guildAll:0,honorCuriosity:false,honorTitle:null,proelium:false,proeliumPotency:0,runeJoEun:false,potionEffectsEnabled:false},
  equipment:{},souls:{},refinements:{},gems:{},profile:{guild:'',nation:'',rank:'',about:''}
 });
 const window={PandoraSkillProgression:calculator.PandoraSkillProgression,
  PandoraEquipmentPlan:{asSocketArray:()=>[]},PandoraEnchantModel:{normalize:()=>null},
  PandoraOSCalculator:{...calculator.PandoraOSCalculator,
   honorTitles:Array.from({length:14},(_,id)=>({id}))}};
 return Function('races','jobKeys','slots','branches','STATS','fresh','window',
  slice+'\nreturn sanitizeSharedState')(races,jobKeys,slots,branches,STATS,fresh,window);
}
test('shared build retains explicit HP and MP guild buffs and Life Sign',()=>{
 const sanitize=sanitizer();
 const original={race:0,job:0,level:45,name:'Клирик',
  vitalsBuffs:{guildHp:6,guildMp:3,lifeSign:true}};
 const safe=sanitize(original);
 assert.deepEqual(safe.vitalsBuffs,{guildHp:6,guildMp:3,lifeSign:true});
 assert.equal(safe.level,45);
});
test('legacy shared builds default to disabled, rather than invented, buffs',()=>{
 const safe=sanitizer()({race:0,job:0,level:45});
 assert.deepEqual(safe.vitalsBuffs,{guildHp:0,guildMp:0,lifeSign:false});
});
test('remote invalid levels and non-boolean Life Sign cannot activate buffs',()=>{
 const safe=sanitizer()({race:0,job:0,level:45,
  vitalsBuffs:{guildHp:100,guildMp:-1,lifeSign:'true'}});
 assert.deepEqual(safe.vitalsBuffs,{guildHp:0,guildMp:0,lifeSign:false});
});

test('Remaked attribute bonuses survive export and sharing without changing invested stats',()=>{
 const sanitize=sanitizer();
 const safe=sanitize({race:0,job:0,level:45,stats:{Сила:8,Дух:9},
  attributeBuffs:{guildAll:4,honorCuriosity:true,proelium:true,proeliumPotency:70}});
 assert.deepEqual(safe.attributeBuffs,{
  guildAll:4,honorCuriosity:true,honorTitle:null,proelium:true,proeliumPotency:70,runeJoEun:false,potionEffectsEnabled:false,remakedSkillIds:[]});
 assert.equal(safe.stats['Сила'],8);
 assert.equal(safe.stats['Дух'],9);
});
test('malformed shared attribute buff values cannot activate Honor, guild or potion effects',()=>{
 const safe=sanitizer()({race:0,job:0,level:45,
  attributeBuffs:{guildAll:9,honorCuriosity:'true',proelium:1,proeliumPotency:10000}});
 assert.deepEqual(safe.attributeBuffs,{
  guildAll:0,honorCuriosity:false,honorTitle:null,proelium:false,proeliumPotency:0,runeJoEun:false,potionEffectsEnabled:false,remakedSkillIds:[]});
});

test('exclusive Honor title and Jo-eun rune survive validated links',()=>{
 const safe=sanitizer()({race:0,job:0,level:45,attributeBuffs:{
  honorTitle:11,honorCuriosity:true,runeJoEun:true,potionEffectsEnabled:true}});
 assert.equal(safe.attributeBuffs.honorTitle,11);
 assert.equal(safe.attributeBuffs.honorCuriosity,false);
 assert.equal(safe.attributeBuffs.runeJoEun,true);
 assert.equal(safe.attributeBuffs.potionEffectsEnabled,true);
});
test('invalid honor title is rejected, never activated from outside',()=>{
 const safe=sanitizer()({race:0,job:0,level:45,attributeBuffs:{
  honorTitle:999,honorCuriosity:'true',runeJoEun:'true',potionEffectsEnabled:'true'}});
 assert.equal(safe.attributeBuffs.honorTitle,null);
 assert.equal(safe.attributeBuffs.honorCuriosity,false);
 assert.equal(safe.attributeBuffs.runeJoEun,false);
 assert.equal(safe.attributeBuffs.potionEffectsEnabled,false);
});

// Exercise the real defaults and catalog-backed helpers for whole current
// snapshots. The small historic fixtures above deliberately retain their old
// sparse shape; neither fixture replaces the actual recipient sanitizer.
function currentSharedFixture(){
 const extract=(from,to)=>{
  const start=app.indexOf(from),end=app.indexOf(to,start+from.length);
  assert.ok(start>=0&&end>start,'Use the actual app function: '+from);
  return app.slice(start,end);
 };
 const window={};
 for(const path of ['pandora-studio-navigation.js','pandora-studio-skill-progression.js','pandora-os-character-calculator.js',
  'pandora-studio-equipment-plan.js','pandora-studio-enchantment.js',
  'pandora-studio-remaked-buffs.js','pandora-studio-encyclopedia-catalog.js',
  'pandora-studio-build-library-merge.js'])Function('window',read(path))(window);
 const branches=window.PandoraGameNavigation.groups.flatMap(group=>
  group.branches.map(id=>({id})));
 const STATS=['Выносливость','Сила','Ловкость','Сноровка','Дух','Интеллект'];
 const jobKeys=Function('return '+app.match(/const jobKeys=(\[[^\n]+\]);/)[1])();
 const begin=app.indexOf('function fresh(){'),end=app.indexOf('\nlet state=',begin);
 const fresh=Function('branches','STATS',app.slice(begin,end)+';return fresh;')(branches,STATS);
 const catalog={skills:JSON.parse(read('data/os/skills.json')),
  classes:JSON.parse(read('data/os/classes.json')),
  racialPassives:JSON.parse(read('data/os/racialPassives.json')),
  equipment:JSON.parse(read('data/os/items.json')),souls:JSON.parse(read('data/os/souls.json'))};
 const sanitize=Function('races','jobKeys','slots','branches','STATS','fresh','window','catalog',
  slice+'\nreturn sanitizeSharedState')(Array(6),jobKeys,Array(14),branches,STATS,fresh,window,catalog);
 const gameTables=JSON.parse(read('data/os/tables.json'));
 const prepare=Function('window','fresh',
  extract('function prepareSavedBuildSnapshot(raw){','\nfunction switchActiveDraft(')+
  '\nreturn prepareSavedBuildSnapshot;')(window,fresh);
 const preview=Function('window','catalog','gameTables','gameItemForth','catalogSource',
  'races','jobKeys','STATS','branches',
  extract('function innateBranches(','\nfunction allowedBranch(')+'\n'+
  extract('function branchCapacities(','\n// Compose screen-reader text')+
  '\nreturn previewBaseStats;')(window,catalog,gameTables,null,null,Array(6),jobKeys,STATS,branches);
 const hero=()=>({...fresh(),race:0,job:0,level:45});
 const validate=()=>window.PandoraWikiCatalog.validateCharacterCatalog({
  skills:catalog.skills,items:catalog.equipment,souls:catalog.souls,
  racialPassives:catalog.racialPassives,meta:JSON.parse(read('data/os/meta.json'))});
 return {sanitize,hero,window,catalog,prepare,preview,validate,fresh,extract};
}

test('saved and shared external priest profiles preserve raw values and apply only valid Encouragement',()=>{
 const {sanitize,hero,prepare,preview}=currentSharedFixture();
 const original={...hero(),race:4,attributeBuffs:{priestEnabled:true,priestSpi:134,
  priestBlessing:90,priestHymn:30,priestEncouragement:true,
  priestGratia:true,priestLapisMedio:true,remakedSkillIds:[320011001]}};
 for(const [path,restore] of [['saved',prepare],['shared',sanitize]]){
  const valid=preview(restore(original));
  assert.deepEqual(valid.stats,{vit:10,str:18,agi:12,dex:5,spi:5,int:11},path+' valid90 baseline');
  assert.equal(valid.combat.attack.known,10);
  assert.equal(valid.hp,934);assert.equal(valid.mp,141);
  assert.equal(valid.priestApplied.gratiaPreview,22);
  assert.deepEqual(valid.priestApplied.priestEnchantment,{
   rate:54,flat:20,magicRate:28,verified:false,
   model:'Remaked aura stages with current OS effect coefficients'});
  assert.equal(valid.attributeBuffs.trace.filter(row=>row.source.includes('Ободрение')).length,1);
  for(const invalid of [{priestBlessing:91},{priestBlessing:500},{priestHymn:66}]){
   const raw={...original,attributeBuffs:{...original.attributeBuffs,...invalid}};
   const before=structuredClone(raw),restored=restore(raw),result=preview(restored);
   assert.deepEqual(result.stats,{vit:10,str:9,agi:3,dex:5,spi:5,int:2},path+' invalid profile');
   assert.equal(result.combat.attack.known,5);
   assert.equal(result.hp,934);assert.equal(result.mp,141);
   assert.equal(result.priestApplied.gratiaPreview,null);
   assert.equal(result.priestApplied.priestEnchantment,null);
   for(const [key,value] of Object.entries(invalid))assert.equal(restored.attributeBuffs[key],value,
    'Reading an old profile does not silently rewrite '+key);
   assert.deepEqual(raw,before,'The source snapshot stays untouched');
  }
 }
});

test('explicit invalid priest profile values cannot acquire a valid caster during saved or shared restore',()=>{
 const {sanitize,prepare,preview,hero}=currentSharedFixture();
 const original={...hero(),race:4,attributeBuffs:{priestEnabled:true,
  priestSpi:134,priestBlessing:90,priestHymn:30,priestEncouragement:true,
  priestGratia:true,priestLapisMedio:true,
  remakedSkillIds:[320003001,320011001,330051001,340001001,340004001],
  allyNaturalLevel:56,allyPeaceSpi:131,allyPeaceHymn:46}};
 const emptyStats={vit:10,str:9,agi:3,dex:5,spi:5,int:2};
 for(const [path,restore] of [['saved',prepare],['shared',sanitize]]){
  for(const key of ['priestSpi','priestBlessing','priestHymn']){
   const cap=key==='priestSpi'?500:key==='priestBlessing'?90:65;
   for(const value of new Set([null,false,true,'','134',[],{},NaN,Infinity,-1,0.5,cap+1,501])){
    const raw={...original,attributeBuffs:{...original.attributeBuffs,[key]:value}};
    const before=structuredClone(raw),restored=restore(raw),result=preview(restored);
    const label=path+' / '+key+' / '+String(value);
    assert.equal(result.priestAvailability.valid,false,label+' is not a valid external profile');
    assert.ok(Object.values(result.priestAvailability.skills).every(available=>!available),label);
    assert.deepEqual(result.stats,emptyStats,label+' cannot add Encouragement');
    assert.equal(result.priestApplied.gratiaPreview,null,label);
    assert.equal(result.priestApplied.priestEnchantment,null,label);
    assert.equal(result.combat.defense.priestBonus,0,label);
    assert.equal(result.combat.attackSpeed.priestBonus,0,label);
    assert.equal(result.combat.priestSong.minstrel,0,label);
    assert.equal(result.combat.priestSong.sageElementDamage,0,label);
    assert.deepEqual(restored.attributeBuffs[key],
     path==='shared'&&!Number.isFinite(value)?null:value,
     label+' retains a finite value or the nonnumeric unavailable sentinel');
    for(const field of ['priestEnabled','priestEncouragement','priestGratia',
     'priestLapisMedio','remakedSkillIds','allyNaturalLevel','allyPeaceSpi','allyPeaceHymn'])
     assert.deepEqual(restored.attributeBuffs[field],before.attributeBuffs[field],label+' preserves '+field);
    assert.deepEqual(raw,before,label+' never rewrites the original snapshot');
   }
  }
 }
});

test('missing priest profiles retain real defaults while explicit zero and current caps keep saved/shared parity',()=>{
 const {sanitize,prepare,preview,hero}=currentSharedFixture();
 const base={...hero(),race:4,attributeBuffs:{priestEnabled:true,priestSpi:134,
  priestBlessing:90,priestHymn:30,priestGratia:true,priestLapisMedio:true,
  priestEncouragement:true,remakedSkillIds:[320011001]}};
 const defaults={priestSpi:134,priestBlessing:90,priestHymn:30};
 for(const [key,fallback] of Object.entries(defaults)){
  const missing=structuredClone(base);delete missing.attributeBuffs[key];
  for(const restore of [prepare,sanitize]){
   const restored=restore(missing);
   assert.equal(restored.attributeBuffs[key],fallback,'Missing '+key+' uses the actual fresh default');
   assert.deepEqual(preview(restored),preview(prepare(base)));
  }
  for(const value of [0,key==='priestSpi'?500:key==='priestBlessing'?90:65]){
   const raw={...base,attributeBuffs:{...base.attributeBuffs,[key]:value}};
   const saved=prepare(raw),shared=sanitize(raw);
   assert.equal(saved.attributeBuffs[key],value);
   assert.equal(shared.attributeBuffs[key],value);
   assert.equal(preview(saved).priestAvailability.valid,true,'An explicit supported '+key+' remains valid');
   assert.deepEqual(preview(shared),preview(saved),'A valid '+key+' survives both paths unchanged');
  }
 }
});

test('allied profiles distinguish missing defaults from explicit invalid values through saved/shared restore',()=>{
 const {sanitize,prepare,preview,hero,window,catalog}=currentSharedFixture();
 const selected={priestEnabled:false,remakedSkillIds:[330005001,340003001]};
 const defaults={allyNaturalLevel:45,allyPeaceSpi:134,allyPeaceHymn:30};
 const peace=attributes=>window.PandoraOSCalculator.alliedPeaceSongPreview({
  spi:attributes.allyPeaceSpi===undefined?134:attributes.allyPeaceSpi,
  hymn:attributes.allyPeaceHymn===undefined?30:attributes.allyPeaceHymn,
  skills:catalog.skills,classes:catalog.classes});
 for(const [path,restore] of [['saved',prepare],['shared',sanitize]]){
  for(const [key,fallback] of Object.entries(defaults)){
   for(const own of [false,true]){
    const raw={...hero(),attributeBuffs:{...selected,...(own?{[key]:undefined}:{})}};
    const result=restore(raw);
    assert.equal(result.attributeBuffs[key]??fallback,fallback,path+' missing '+key);
    assert.equal(preview(result).allyNaturalRecovery?.mpPerPulse,4);
    assert.equal(peace(result.attributeBuffs)?.value,99);
   }
   for(const bad of [null,'45',true,false,[45],{},[],NaN,Infinity,-Infinity]){
    const raw={...hero(),attributeBuffs:{...selected,[key]:bad}};
    const before=structuredClone(raw),restored=restore(raw);
    const expected=path==='shared'?null:bad;
    assert.deepEqual(restored.attributeBuffs[key],expected,path+' explicit '+key);
    if(key==='allyNaturalLevel')assert.equal(preview(restored).allyNaturalRecovery,null);
    else assert.equal(peace(restored.attributeBuffs),null);
    assert.deepEqual(raw,before,'Restoring a profile never changes its source');
   }
  }
 }
});

test('shared allied numeric invalids remain invalid after JSON roundtrip and re-sharing',()=>{
 const {sanitize,preview,hero,window,catalog}=currentSharedFixture();
 const invalids={allyNaturalLevel:[19,56,45.5,Number.MAX_SAFE_INTEGER+1],
  allyPeaceSpi:[-1,501,134.5,Number.MAX_SAFE_INTEGER+1],
  allyPeaceHymn:[29,46,30.5,Number.MAX_SAFE_INTEGER+1]};
 for(const [key,values] of Object.entries(invalids))for(const value of [...values,null,'45',{},[45]]){
  const raw={...hero(),attributeBuffs:{priestEnabled:false,
   remakedSkillIds:[330005001,340003001],[key]:value}};
  const received=sanitize(raw),expected=typeof value==='number'?value:null;
  assert.equal(received.attributeBuffs[key],expected,key);
  const roundtrip=sanitize(JSON.parse(JSON.stringify(received)));
  assert.deepEqual(roundtrip,received,'JSON/re-share preserves the invalid marker');
  assert.deepEqual(sanitize(received),received,'Sanitizing twice is idempotent');
  if(key==='allyNaturalLevel')assert.equal(preview(roundtrip).allyNaturalRecovery,null);
  else assert.equal(window.PandoraOSCalculator.alliedPeaceSongPreview({
   spi:roundtrip.attributeBuffs.allyPeaceSpi,hymn:roundtrip.attributeBuffs.allyPeaceHymn,
   skills:catalog.skills,classes:catalog.classes}),null);
 }
 const attributes=Object.assign(Object.create({allyNaturalLevel:20,allyPeaceSpi:0,allyPeaceHymn:45}),{
  remakedSkillIds:[330005001,340003001],priestEnabled:false});
 const inherited=sanitize({...hero(),attributeBuffs:attributes});
 assert.deepEqual([inherited.attributeBuffs.allyNaturalLevel,inherited.attributeBuffs.allyPeaceSpi,
  inherited.attributeBuffs.allyPeaceHymn],[45,134,30],'Inherited fields cannot replace the genuine defaults');
 assert.equal(preview(inherited).allyNaturalRecovery.mpPerPulse,4);
});

test('all eighteen current racial choices retain identity and calculated results through legacy shared IDs',()=>{
 const {sanitize,hero,window,catalog,prepare,preview}=currentSharedFixture();
 for(const [race,key] of window.PandoraGameNavigation.raceKeys.entries()){
  for(const id of catalog.racialPassives[key].skills)for(const savedId of [id,String(id)]){
   const original={...hero(),race,racialPassiveId:savedId};
   original.stats={Выносливость:3,Сила:7,Ловкость:11,Сноровка:23,Дух:5,Интеллект:13};
   const before=structuredClone(original),local=prepare(original),received=sanitize(original);
   assert.equal(received.racialPassiveId,id,key+' / '+String(savedId)+' is canonical after sharing');
   assert.deepEqual(preview(received),preview(local),key+' / '+String(savedId)+' keeps the full hero result');
   assert.deepEqual(original,before,'Sharing cannot rewrite the sender saved record');
  }
 }
});

test('legacy Enkidu critical damage and Rapin MP recovery survive the actual shared preview',()=>{
 const {sanitize,hero,prepare,preview}=currentSharedFixture();
 for(const [race,id,select,want] of [
  [4,'900050003',result=>result.combat.criticalDamage,110],
  [5,'900060002',result=>result.regeneration.mp.total,18]
 ]){
  const original={...hero(),race,racialPassiveId:id};
  assert.equal(select(preview(prepare(original))),want,'The saved local hero has the published effect');
  assert.equal(select(preview(sanitize(original))),want,'The recipient retains the same numerical effect');
 }
});

test('shared racial choice rejects a foreign race and malformed scalar or container values',()=>{
 const {sanitize,hero,preview}=currentSharedFixture();
 const neutral={...hero(),race:4,racialPassiveId:null},expected=preview(neutral);
 for(const id of [900030003,'900030003',900050099,'900050099',true,false,
  [900050003],['900050003'],{},[],0,-1,900050003.5,NaN,Infinity,
  Number.MAX_SAFE_INTEGER+1,'0900050003','900050003.0','9.00050003e8',
  ' 900050003 ','',null,undefined]){
  const original={...neutral,racialPassiveId:id},before=structuredClone(original);
  const received=sanitize(original);
  assert.equal(received.racialPassiveId,null,'Rejected ID: '+String(id));
  assert.deepEqual(preview(received),expected,'Rejected input cannot activate a racial effect');
  assert.deepEqual(original,before,'Rejected input remains untouched in the sender');
 }
});

test('shared racial choice needs the same current race ownership catalog as the hero preview',()=>{
 const {sanitize,hero,catalog}=currentSharedFixture();
 for(const missing of [null,{}, {HUMAN:catalog.racialPassives.HUMAN}]){
  catalog.racialPassives=missing;
  for(const id of [900050003,'900050003']){
   const original={...hero(),race:4,racialPassiveId:id},before=structuredClone(original);
   assert.equal(sanitize(original).racialPassiveId,null,'No Enkidu ownership source, no accepted choice');
   assert.deepEqual(original,before);
  }
 }
});

test('shared current hero retains all active buff controls and asymmetric AGI/DEX',()=>{
 const {sanitize,hero,window}=currentSharedFixture(),original=hero();
 original.stats={Выносливость:3,Сила:7,Ловкость:11,Сноровка:23,Дух:5,Интеллект:13};
 Object.assign(original.attributeBuffs,{
  mounted:true,priestEncouragement:true,resistanceSkillIds:[330004001,410003001],
  guildAll:3,honorTitle:1,honorCuriosity:true,proelium:true,proeliumPotency:70,
  potionEffectsEnabled:true,priestClass:'ENCHANTER',priestEnabled:true,
  priestSpi:137,priestBlessing:81,priestHymn:31,priestBenevolence:22,priestExorcism:27,
  allyPeaceSpi:131,allyPeaceHymn:39,allyNaturalLevel:49,
  allyHealingLevel:51,allyHealingSpi:133,allyHealingMastery:41,
  allyRegeneration:true,allyRestoration:true,priestGratia:true,priestLapisMedio:true,
  combatWarCry:true,combatRage:true,combatDefender:false,combatLunge:true,
  combatWindAssist:true,combatWindBlessing:true,combatConcentration:true,
  combatFreeWind:true,nextMagicConcentration:true,
  guildLevel:8,guildLifeRecovery:2,guildManaRecovery:3,guildHealing:4,guildArouse:3,
  guildPhysicalReduction:2,guildMagicReduction:1,guildExperience:6,
  runeJoEun:true,remakedSkillIds:[330005001]
 });
 original.vitalsBuffs={guildHp:4,guildMp:3,lifeSign:true};
 const before=JSON.stringify(original),received=sanitize(original);
 assert.deepEqual(received.stats,original.stats);
 assert.deepEqual(received.vitalsBuffs,original.vitalsBuffs);
 for(const [key,value] of Object.entries(original.attributeBuffs))
  assert.deepEqual(received.attributeBuffs[key],value,'Current setting survives sharing: '+key);
 const combat=attributes=>window.PandoraOSCalculator.combatPreview({
  stats:{vit:50,str:50,agi:60,dex:50,spi:50,int:50},level:45,
  jobKey:'WARRIOR',combatBuffs:attributes});
 const beforeCombat=combat(original.attributeBuffs);
 assert.ok(beforeCombat,'The comparison must contain an actual calculated sheet');
 assert.deepEqual(combat(received.attributeBuffs),beforeCombat);
 assert.equal(JSON.stringify(original),before,'Recipient validation never edits the saved sender');
});

test('shared buff booleans and selected resistance IDs reject forged values',()=>{
 const {sanitize,hero}=currentSharedFixture();
 for(const invalid of ['true',1,[true],{},null]){
  const original=hero();
  Object.assign(original.attributeBuffs,{mounted:invalid,priestEncouragement:invalid,
   resistanceSkillIds:[410003001,'410015001',true,[410025001],999999999,410003001]});
  const received=sanitize(original);
  assert.equal(received.attributeBuffs.mounted,false);
  assert.equal(received.attributeBuffs.priestEncouragement,false);
  assert.deepEqual(received.attributeBuffs.resistanceSkillIds,[410003001],
   'Only unique integer resistance identities survive; numeric strings and containers cannot select effects');
 }
});

const resistanceCases=[
 [330004001,{magic:25}],
 [410003001,{fire:50,ice:-25,lightning:-25}],
 [410015001,{fire:-25,ice:50,lightning:-25}],
 [410025001,{fire:-25,ice:-25,lightning:50}],
 [430054001,{charm:-50,poison:25,dark:25}],
 [440005501,{charm:50,poison:-25,dark:-25}]
];
const canonicalResistanceIds=resistanceCases.map(([id])=>id);
function changedResistanceCatalog(original,id,mode){
 const skills=structuredClone(original);
 if(mode==='missing')delete skills[id];
 else skills[id].funcs[0].fv2[0]=1;
 return JSON.parse(JSON.stringify(skills));
}

for(const mode of ['unknown FV2','missing'])
test('1116 sharing retains all six canonical resistance identities with '+mode+' source',()=>{
 const f=currentSharedFixture(),originalSource=structuredClone(f.catalog.skills);
 for(const [id,effects] of resistanceCases){
  f.catalog.skills=changedResistanceCatalog(originalSource,id,mode);
  assert.equal(f.validate(),true,'This ordinary JSON catalog passes the actual character validator');
  const raw=f.hero();raw.attributeBuffs.resistanceSkillIds=[id];
  raw.attributeBuffs.allyPeaceSpi=131;raw.attributeBuffs.allyPeaceHymn=39;
  raw.attributeBuffs.priestSpi=137;raw.attributeBuffs.priestBlessing=81;
  const before=structuredClone(raw),sourceBefore=structuredClone(f.catalog.skills);
  const neutral=f.sanitize({...raw,attributeBuffs:{...raw.attributeBuffs,resistanceSkillIds:[]}});
  const received=f.sanitize(raw);
  assert.deepEqual(received,{...neutral,attributeBuffs:{...neutral.attributeBuffs,resistanceSkillIds:[id]}},
   id+' keeps the saved selection independently of source applicability');
  assert.deepEqual(f.sanitize(JSON.parse(JSON.stringify(received))),received,'Re-sharing is idempotent');
  assert.deepEqual(f.prepare(received).attributeBuffs.resistanceSkillIds,[id],'Reopening keeps the choice');
  assert.deepEqual(f.window.PandoraOSCalculator.resistanceSkillPreview({
   skillCatalog:f.catalog.skills,selected:received.attributeBuffs.resistanceSkillIds}).bonuses,{});
  assert.deepEqual(f.preview(received).resistances,f.preview(neutral).resistances,
   'Retaining an unavailable ID cannot add any actual resistance');
  assert.deepEqual(f.catalog.skills,sourceBefore,'Reading the selection cannot repair or mutate game data');
  f.catalog.skills=originalSource;
  assert.deepEqual(f.window.PandoraOSCalculator.resistanceSkillPreview({
   skillCatalog:f.catalog.skills,selected:received.attributeBuffs.resistanceSkillIds}).bonuses,effects,
   'The original selected effect returns when its supported source returns');
  assert.deepEqual(raw,before,'The sender snapshot stays immutable');
 }
});

test('1116 canonical retention still rejects forged scalars, containers, unknown IDs and duplicates',()=>{
 const f=currentSharedFixture();
 for(const id of canonicalResistanceIds)f.catalog.skills[id].funcs[0].fv2[0]=1;
 assert.equal(f.validate(),true);
 const raw=f.hero();
 raw.attributeBuffs.resistanceSkillIds=[...canonicalResistanceIds,'410003001',true,
  [410015001],{id:410025001},999999999,0,-1,410003001.5,NaN,Infinity,...canonicalResistanceIds];
 const before=structuredClone(raw),received=f.sanitize(raw);
 assert.deepEqual(received.attributeBuffs.resistanceSkillIds,canonicalResistanceIds);
 assert.deepEqual(f.window.PandoraOSCalculator.resistanceSkillPreview({
  skillCatalog:f.catalog.skills,selected:received.attributeBuffs.resistanceSkillIds}).bonuses,{});
 assert.deepEqual(raw,before);
 for(const invalid of ['410003001',410003001,true,null,{0:410003001,length:1}]){
  const malformed=f.hero();malformed.attributeBuffs.resistanceSkillIds=invalid;
  assert.deepEqual(f.sanitize(malformed).attributeBuffs.resistanceSkillIds,[],
   'A malformed selection container cannot acquire a canonical choice');
 }
});

test('1116 sharing continues to accept additional current reader-approved resistance IDs only while supported',()=>{
 const f=currentSharedFixture(),extra=445555555;
 assert.equal(f.catalog.skills[extra],undefined);
 f.catalog.skills[extra]={...structuredClone(f.catalog.skills[410003001]),id:extra,name:'Additional source resistance'};
 assert.equal(f.validate(),true);
 const raw=f.hero();raw.attributeBuffs.resistanceSkillIds=[extra,String(extra),extra,999999999];
 const before=structuredClone(raw),received=f.sanitize(raw);
 assert.deepEqual(received.attributeBuffs.resistanceSkillIds,[extra]);
 assert.deepEqual(f.window.PandoraOSCalculator.resistanceSkillPreview({
  skillCatalog:f.catalog.skills,selected:received.attributeBuffs.resistanceSkillIds}).bonuses,
  {fire:50,ice:-25,lightning:-25});
 f.catalog.skills[extra].funcs[0].fv2[0]=1;
 assert.deepEqual(f.sanitize(raw).attributeBuffs.resistanceSkillIds,[],
  'An unrecognized ID never gains permanent canonical retention merely by resembling a skill');
 assert.deepEqual(raw,before);
});

// Real create/open/import/reopen app functions; only network and local-storage
// boundaries are isolated. No external API or production write is performed.
function sharedResistanceFlow(f){
 const {window,fresh,extract,sanitize}=f;
 window.PandoraAccountUI={token:()=> 'isolated-owner-token'};
 window.PandoraUILocale={localize(){},ui:value=>value};
 window.PandoraUIPlanner={normalizeGender:(_r,_race,gender)=>gender};
 const h=(tag,attrs={},children=[])=>({tag,attrs,isConnected:true,
  children:Array.isArray(children)?children:[children],
  append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},
  focus(){},select(){}});
 const requests=[],drafts=[],stored=[],uploads=[],modalRoot=h('div');let modalView;
 window.PandoraBuildScope={setOwned:(_store,_owner,_key,value)=>stored.push(JSON.parse(value))};
 const receiver=Function('window','fresh','races','sanitizeSharedState','h','modal','modalRoot','drafts','uploads',
  'let state=fresh(),builds=[],activeBuildId=null,libraryChangeId=0;'+
  'const lang="ru",adminEditing=false,adminToken="",localStorage={};'+
  'const libraryScopeId=()=>"account:test",requireBuildAccount=()=>true;'+
  'const sharedText=(ru,en)=>ru,showStudioToast=()=>{},reportCloudStatus=()=>{};'+
  'const selectActiveBuild=id=>{activeBuildId=id},persist=()=>{drafts.push(structuredClone(state));return true};'+
  'const restoreLoadedBuildUI=()=>{},render=()=>{},changeTab=()=>{},$=()=>modalRoot;'+
  'const location={hash:"#b/A1234567890",pathname:"/",search:""},history={state:{},replaceState(){}};'+
  'const newId=()=>"c".repeat(32),uploadSharedBuildBatch=async rows=>uploads.push(structuredClone(rows));'+
  'const saveBuild=()=>{throw Error("Unexpected overwrite branch")};'+
  extract('function prepareSavedBuildSnapshot(raw){','\nfunction unsavedBuild(){')+'\n'+
  extract('function openSharedSnapshot(share){','\nlet studioToastTimer=')+
  '\nreturn {open:openSharedSnapshot,reopen:openSavedBuild,state:()=>state,builds:()=>builds};')(
  window,fresh,Array(6),sanitize,h,(_title,node)=>{modalView=node},modalRoot,drafts,uploads);
 const walk=node=>[node,...(node.children||[]).filter(n=>n&&typeof n==='object').flatMap(walk)];
 const click=text=>{
  const button=walk(modalView).find(node=>node.tag==='button'&&node.attrs.text===text);
  assert.ok(button,'The actual shared dialog exposes '+text);button.attrs.onclick();
 };
 const publish=async entry=>{
  const share={schema:1,type:'build',data:JSON.parse(JSON.stringify(entry.data))},host=h('div');
  const create=Function('window','libraryScopeId','requireBuildAccount','h','sanitizeSharedState','apiRequest',
   'location','navigator','const lang="ru",adminEditing=false,adminToken="";'+
   extract('function isVerifiedSharedBuild(','\nfunction openSharedSnapshot(share){')+
   '\nreturn createShared;')(window,()=> 'account:test',()=>true,h,sanitize,
   async(path,body)=>{requests.push({path,body:structuredClone(body)});return body?{id:'A1234567890'}:{share}},
   {origin:'https://example.invalid',pathname:'/'},{clipboard:{writeText:async()=>{}}});
  await create(entry,host);
  assert.equal(host.children[0]?.attrs.class,'share-result','Sender completes the immutable snapshot readback');
  return share;
 };
 return {...receiver,publish,click,requests,drafts,stored,uploads};
}

for(const mode of ['unknown FV2','missing'])
test('1116 actual sender, recipient and library reopen retain resistance choices with '+mode+' source',async()=>{
 const f=currentSharedFixture(),source=structuredClone(f.catalog.skills),raw=f.hero();
 raw.name='Resistance share';raw.attributeBuffs.resistanceSkillIds=[330004001,410003001];
 raw.attributeBuffs.allyPeaceSpi=131;raw.attributeBuffs.allyPeaceHymn=39;
 raw.attributeBuffs.priestSpi=137;raw.attributeBuffs.priestBlessing=81;
 for(const id of [330004001,410003001])f.catalog.skills=changedResistanceCatalog(f.catalog.skills,id,mode);
 assert.equal(f.validate(),true);
 const before=structuredClone(raw),expected=f.sanitize({...raw,
  attributeBuffs:{...raw.attributeBuffs,resistanceSkillIds:[]}});
 expected.attributeBuffs.resistanceSkillIds=[330004001,410003001];
 const entry={id:'a'.repeat(32),name:raw.name,at:1,data:raw};
 const flow=sharedResistanceFlow(f),share=await flow.publish(entry);
 assert.deepEqual(share.data,before,'The sender publishes the unmodified saved snapshot');
 flow.open(share);flow.click('Открыть без сохранения');
 assert.deepEqual(flow.state(),expected,'Opening the link retains the unavailable selections');
 assert.deepEqual(flow.drafts[0],expected,'The committed recipient draft retains the same choice');
 flow.open({schema:1,type:'library',data:[{name:raw.name,data:share.data}]});
 flow.click('Добавить в мои билды');
 assert.deepEqual(flow.builds()[0].data,expected);
 assert.deepEqual(flow.stored[0][0].data,expected,'The imported local library preserves it');
 assert.deepEqual(flow.uploads[0][0].data,expected,'The pending isolated cloud payload preserves it');
 assert.equal(flow.reopen(flow.builds()[0]),true);
 assert.deepEqual(flow.state().attributeBuffs.resistanceSkillIds,[330004001,410003001]);
 assert.deepEqual(f.window.PandoraOSCalculator.resistanceSkillPreview({
  skillCatalog:f.catalog.skills,selected:flow.state().attributeBuffs.resistanceSkillIds}).bonuses,{});
 f.catalog.skills=source;
 assert.deepEqual(f.window.PandoraOSCalculator.resistanceSkillPreview({
  skillCatalog:f.catalog.skills,selected:flow.state().attributeBuffs.resistanceSkillIds}).bonuses,
  {magic:25,fire:50,ice:-25,lightning:-25});
 assert.deepEqual(raw,before,'No sharing or reopening path mutates the sender');
});

test('shared legacy canonical stat decimals preserve allocations without permissive coercion',()=>{
 const {sanitize,hero}=currentSharedFixture(),original=hero();
 original.stats={Выносливость:'3',Сила:' 7 ',Ловкость:'11',Сноровка:23,Дух:'0',Интеллект:13};
 assert.deepEqual(sanitize(original).stats,
  {Выносливость:3,Сила:7,Ловкость:11,Сноровка:23,Дух:0,Интеллект:13});
 for(const invalid of [true,[1],'1e0','0x10','01','1.0',1.5,-1,1001,{}]){
  original.stats.Ловкость=invalid;
  assert.equal(sanitize(original).stats.Ловкость,0,'Invalid AGI stays unallocated: '+String(invalid));
  assert.equal(sanitize(original).stats.Сноровка,23,'Independent DEX allocation remains intact');
 }
});

test('shared explicitly owned Souls retain inactive positions on the same equipped copy',()=>{
 const {sanitize,hero,window,catalog}=currentSharedFixture(),original=hero();
 original.equipment={5:{id:13041,name:'Железные поножи'}};
 original.souls={5:[{id:103001},{id:103002}]};
 original.soulOwners={5:'13041'};
 original.socketCapacities={'5:13041':1};
 const before=JSON.stringify(original),received=sanitize(original);
 assert.equal(received.soulOwners[5],'13041');
 window.PandoraEquipmentPlan.reconcileSoulOwnership(received,catalog.equipment,catalog.souls);
 assert.deepEqual(received.souls[5].map(x=>x.id),[103001,103002]);
 assert.equal(window.PandoraEquipmentPlan.socketReport(received.souls[5],1).excess,1);
 assert.equal(JSON.stringify(original),before);
 original.soulOwners[5]=13041;
 assert.equal(sanitize(original).soulOwners[5],'13041','An exact safe numeric item ID is normalized');
});

test('shared Souls cannot claim another item or forge ownership through numeric coercion',()=>{
 const {sanitize,hero,window,catalog}=currentSharedFixture();
 for(const owner of ['13042',true,['13041'],{},'1.3041e4','013041']){
  const original=hero();
  original.equipment={5:{id:13041}};original.souls={5:[{id:103001}]};
  original.soulOwners={5:owner};original.socketCapacities={'5:13041':2};
  const received=sanitize(original);
  window.PandoraEquipmentPlan.reconcileSoulOwnership(received,catalog.equipment,catalog.souls);
  assert.equal(received.souls[5],undefined,'Invalid owner cannot become an unowned legacy save: '+String(owner));
  assert.equal(received.soulOwners[5],undefined);
 }
 const legacy=hero();
 legacy.equipment={5:{id:13041}};legacy.souls={5:[{id:103001},{id:103002}]};
 legacy.socketCapacities={'5:13041':1};
 const received=sanitize(legacy);
 window.PandoraEquipmentPlan.reconcileSoulOwnership(received,catalog.equipment,catalog.souls);
 assert.equal(received.souls[5],undefined,'Missing historical ownership retains strict legacy capacity rules');
 for(const owners of [[],true,'13041',1]){
  const malformed=structuredClone(legacy);
  malformed.soulOwners=owners;malformed.socketCapacities['5:13041']=2;
  assert.equal(sanitize(malformed).souls[5],undefined,'Malformed owner containers cannot claim Souls');
 }
});
