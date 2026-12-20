import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const host={};Function('window',read('pandora-os-character-calculator.js'))(host);
const calc=host.PandoraOSCalculator;
const skills=JSON.parse(read('data/os/skills.json'));
const z={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const race={vit:40,str:50,agi:30,dex:20,spi:70,int:15};
const classes=JSON.parse(read('data/os/classes.json'));
function base(enabled,blessing,selected=true,source=skills){
 return calc.base({classData:classes.WARRIOR,raceData:race,jobData:z,
  allocation:z,level:45,attributeBuffs:{
   priestEnabled:enabled,priestEncouragement:selected,priestGratia:false,
   priestLapisMedio:false},combatContext:{
   jobKey:'WARRIOR',externalPriest:{enabled,spi:134,blessing,hymn:30},
   skillCatalog:source,legacyBuffMasteries:{blessing:0,hymn:0,alchemy:0}}});
}
test('Ободрение / Battle Prayer applies Remaked Blessing mastery to STR AGI INT only',()=>{
 const initial=base(true,90,false),active=base(true,90,true);
 assert.ok(initial&&active);
 for(const key of ['str','agi','int'])assert.equal(active.stats[key]-initial.stats[key],9,key);
 for(const key of ['vit','dex','spi'])assert.equal(active.stats[key],initial.stats[key],key);
 assert.equal(active.legacyBuffs.encouragement.value,9);
 assert.equal(active.attributeBuffs.trace.find(x=>x.source.includes('Ободрение'))?.amount,9);
 for(const [enabled,blessing,selected] of [[true,60,true],[true,90,false],
  [false,90,true],[true,0,true]]){
  const r=base(enabled,blessing,selected);
  assert.equal(r.stats.str,initial.stats.str,String([enabled,blessing,selected]));
 }
 const renamed={...skills,320012001:{...skills[320012001],name:'Обновлённый перевод'}};
 assert.equal(base(true,90,true,renamed).stats.str,active.stats.str,
  'text-only rename preserves an already confirmed buff');
 const corrupt=structuredClone(skills);
 corrupt[320012001].funcs[0].fv2[3]=9;
 assert.equal(base(true,90,true,corrupt).stats.str,initial.stats.str,
  'unknown secondary effect cannot reuse a previously verified formula');
 assert.equal(skills[320012001].name,'Ободрение');
 assert.deepEqual(skills[320012001].reqs,[{branch:'blessing',amount:61}]);
});
function sourcedPriest(overrides={},source=skills){
 return calc.base({classData:classes.WARRIOR,raceData:race,jobData:z,
  allocation:z,level:45,attributeBuffs:{priestEnabled:true,
   priestEncouragement:true,priestGratia:true,priestLapisMedio:true},
  combatContext:{jobKey:'WARRIOR',skillCatalog:source,externalPriest:{
   enabled:true,spi:134,blessing:90,hymn:30,jobKey:'ENCHANTER',
   classCaps:classes.ENCHANTER.branchCaps,...overrides}}});
}
test('external Encouragement uses the same class and profile gate as the other priest buffs',()=>{
 const valid=sourcedPriest();
 assert.deepEqual(valid.stats,{vit:40,str:59,agi:39,dex:20,spi:70,int:24});
 assert.equal(valid.priestAvailability.valid,true);
 assert.equal(valid.priestAvailability.skills[320012001],true);
 assert.deepEqual(JSON.parse(JSON.stringify(valid.priestAvailability)),valid.priestAvailability,
  'Book availability is serializable metadata, without calculator closures');
 assert.equal(valid.attributeBuffs.trace.filter(row=>row.source.includes('Ободрение')).length,1,
  'The supported effect is applied once to each of STR, AGI and INT');
 for(const [label,overrides] of [
  ['Blessing above current cap',{blessing:91}],['Old Blessing 500',{blessing:500}],
  ['Hymn above current cap',{hymn:66}],['Fractional mastery',{blessing:89.5}],
  ['String mastery',{blessing:'90'}],['Wrong current caster class',{
   jobKey:'WARRIOR',classCaps:classes.WARRIOR.branchCaps}],
  ['Missing caster identity',{jobKey:undefined}],
  ...[null,undefined,false,[],{}, {blessing:'90',hymn:65},
   {blessing:90,hymn:-1},Object.create({blessing:90,hymn:65})]
   .map((classCaps,index)=>['Invalid supplied caps '+index,{classCaps}])
 ]){
  const result=sourcedPriest(overrides);
  assert.deepEqual(result.stats,race,label+' cannot change the recipient attributes');
  assert.equal(result.priestApplied.gratiaPreview,null,label+' uses the existing priest gate');
  assert.equal(result.priestAvailability.skills[320012001],false,
   label+' also prevents a misleading numeric Book preview');
 }
 assert.equal(base(true,90,true).stats.str,59,
  'An omitted classCaps argument still supports the legacy direct calculator API');
 const unavailable=structuredClone(skills);
 unavailable[320012001].classes.ENCHANTER=0;
 assert.deepEqual(sourcedPriest({},unavailable).stats,race,
  'A current source that excludes this caster cannot apply Encouragement');
});
test('active Encouragement and its cast preview use the same supported current FV1 contract',()=>{
 const baseline=sourcedPriest();
 assert.equal(baseline.priestCast.encouragement,9);
 for(const [rate,flat,want] of [[10,0,9],[15,0,13],[15,2,15],[0,2,2]]){
  const updated=structuredClone(skills);
  for(const effect of updated[320012001].funcs)effect.fv1=[0,0,rate,flat];
  const result=sourcedPriest({},updated);
  assert.equal(result.priestCast.encouragement,want,'Existing source vector preview');
  for(const key of ['str','agi','int'])assert.equal(result.stats[key],race[key]+want,
   key+' receives exactly the previewed magnitude');
  for(const key of ['vit','dex','spi'])assert.equal(result.stats[key],race[key]);
 }
 for(const mutate of [
  row=>{row.funcs[0].fv1[2]=15},row=>{row.funcs[0].fv2[3]=1},
  row=>{row.funcs[0].fv1[1]=1},row=>{row.funcs[0].dir='SELF'},
  row=>{row.funcs[0].fv3=[5,0,0,0]},
  row=>{row.prereq=320007001},row=>{row.charLevel=45},
  row=>{row.classes.CLERIC=0},row=>{row.reqs=[{branch:'hymn',amount:61}]}
 ]){
  const unknown=structuredClone(skills);mutate(unknown[320012001]);
  const result=sourcedPriest({},unknown);
  assert.equal(result.priestCast.encouragement,null);
  assert.equal(result.priestAvailability.skills[320012001],false);
  assert.deepEqual(result.stats,race,'An unrecognized source cannot add a partial effect');
 }
});
test('gem type is slot-specific; canonical source item names stay unmodified by aura',()=>{
 const w={};Function('window',read('pandora-studio-enchantment.js'))(w);
 const model=w.PandoraEnchantModel;
 const c=(type,element)=>({type,element});
 const cases=[
  ['Зеленое астирское платье','body',4,c('physical','fire'),
   'Зеленое астирское платье +4'],
  ['Лунные одежды','body',3,c('magical','dark'),
   'Лунные одежды +3'],
  ['Жилет для энкиду','body',3,c('physical','lightning'),
   'Жилет для энкиду +3'],
  ['Метеоритный нож','weapon',5,c('physical','fire'),
   'Метеоритный нож +5'],
  ['Огненный жезл искр','weapon',2,c('magical','fire'),
   'Огненный жезл искр +2']
 ];
 for(const [name,slot,grade,gem,expected] of cases)
  assert.equal(model.equipmentName(name,slot,grade,gem),expected);
 for(const slot of ['shield','head','body','gloves','legs','feet']){
  assert.deepEqual(model.normalizeForSlot(slot,c('magical','ice')),
   c('physical','ice'),slot);
 }
 assert.deepEqual(model.normalizeForSlot('weapon',c('magical','fire')),
  c('magical','fire'));
 assert.equal(model.normalizeForSlot('ring',c('physical','fire')),null);
 assert.equal(model.equipmentName('Жилет для энкиду молний','body',3,c('physical','lightning')),
  'Жилет для энкиду молний +3');
 assert.equal(model.equipmentName('Метеоритный нож','weapon',0,c('physical','fire')),
  'Метеоритный нож');
 const ui=read('pandora-studio-equipment-ui.js');
 assert.match(ui,/slot==='weapon'\)tools.append\(group\(tr\('Тип','Type'\)/);
 assert.match(ui,/group\(tr\('Стихия','Element'\)/);
});
