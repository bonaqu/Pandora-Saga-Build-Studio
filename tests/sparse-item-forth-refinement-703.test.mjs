import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const data=JSON.parse(read('data/os/items.json'));
const forth=JSON.parse(read('data/os/itemForth.json'));
const host={};Function('window',read('pandora-os-character-calculator.js'))(host);
const C=host.PandoraOSCalculator;
const at=(id,grade)=>C.sourceEffects('item:'+id,data[String(id)],grade,forth);
const effect=(id,grade,code)=>at(id,grade).filter(row=>row.func===code)
 .reduce((sum,row)=>sum+row.a,0);

test('real OS breakpoints persist between grades for block break, knockback and silence',()=>{
 for(const [id,code,grades] of [
  [15077,'EP_BLOCK_BREAK_RESIST',[1,1,1,3,3,3,5,5,5,7,7]],
  [15024,'EP_IMMUNE_KNOCKBACK',[5,5,5,5,5,5,5,10,10,10,10]],
  [14603,'EP_IMMUNE_SILENCE',[0,0,2,2,4,4,6,6,8,8,10]],
  [14613,'EP_IMMUNE_SILENCE',[0,0,2,2,4,4,6,6,8,8,10]]
 ]){
  for(let grade=0;grade<=10;grade++)assert.equal(effect(id,grade,code),
   grades[grade],data[String(id)].name+' +'+grade);
 }
});

test('all 186 current game Forth item snapshots carry forward until the next breakpoint',()=>{
 assert.equal(Object.keys(forth).length,186);
 let inspected=0,plateaus=0;
 for(const [id,byGrade] of Object.entries(forth)){
  assert.ok(data[id]&&data[id].id===Number(id));
  const original=data[id].effects||[];
  for(let grade=0;grade<=10;grade++){
   const candidates=Object.keys(byGrade).map(Number)
    .filter(level=>level<=grade).sort((a,b)=>b-a);
   const last=candidates[0];
   const expected=last===undefined?[]:byGrade[String(last)];
   const applied=at(id,grade);
   assert.deepEqual(applied.slice(original.length),expected,id+' +'+grade);
   if(last!==undefined&&last!==grade)plateaus++;
   inspected++;
  }
 }
 assert.equal(inspected,186*11);
 assert.ok(plateaus>50,'source contains many sparse levels');
});

test('resistance displayed to the hero reflects intermediate-grade OS Forth bonus',()=>{
 for(const [id,grade,kind,expected] of [
  [15077,4,'blockBreak',3],
  [15077,8,'blockBreak',5],
  [15024,9,'knockback',10],
  [14603,3,'silence',2],
  [14603,9,'silence',8]
 ]){
  const dataRow=data[String(id)];
  const bonuses=C.gatherEffects([['item:'+id,dataRow,grade]],forth).bonuses;
  const status=C.resistancePreview({stats:{vit:0,spi:0},bonuses}).status;
  assert.equal(status[kind],expected,kind+' '+id+' +'+grade);
 }
 assert.deepEqual(C.sourceEffects('item:15078',data['15077'],4,forth),[],
  'wrong item ID never inherits other item Forth');
});

test('before first OS breakpoint no bonus is invented or read from legacy copy',()=>{
 for(const [id,grade,code] of [
  [15077,2,'EP_BLOCK_BREAK_RESIST'],
  [15024,6,'EP_IMMUNE_KNOCKBACK'],
  [14603,1,'EP_IMMUNE_SILENCE']
 ]){
  const base=(data[String(id)].effects||[])
   .filter(row=>row.func===code).reduce((sum,row)=>sum+row.a,0);
  assert.equal(effect(id,grade,code),base,id+' +'+grade);
 }
});

// Whole-catalog refinement audit (2026-12-12). The existing sourceEffects
// replay above checks table selection; this matrix checks the actual character
// channels that consume those rows, including flat/percent separation. The
// expected source snapshots and element conditions are read independently of
// the calculator's internal Forth filter or effect-to-field maps.
const classes=JSON.parse(read('data/os/classes.json'));
const tables=JSON.parse(read('data/os/tables.json'));
const sourceConditions=new Map([
 ...[251,451,651,851,1051,1251,1492,2041,2261,2441].map(id=>
  [id,{element:'ice',codes:['EP_TOHIT_CONST']}]),
 [1651,{element:'ice',codes:['EP_COLD_RESISTANCE_CONST']}],
 [1861,{element:'ice',codes:['EP_TOHIT_CONST','EP_RACE_MANA_COSTCUT']}],
 [2651,{element:'ice',codes:['EP_INTELIGENCE_CONST','EP_RACE_MANA_COSTCUT','EP_COLD_RESISTANCE_CONST']}],
 [2851,{element:'ice',codes:['EP_INTELIGENCE_CONST','EP_RACE_MANA_COSTCUT']}],
 ...[252,452,652,852,1052,1252,1493,2042,2262,2442].map(id=>
  [id,{element:'fire',codes:['EP_ONHIT_SKILL_EXEC']}]),
 [1641,{element:'light',codes:['EP_DAMAGERATE_SCALE','EP_ARMORCLASS_SCALE']}],
 [1652,{element:'fire',codes:['EP_ONHIT_SKILL_EXEC','EP_FIRE_RESISTANCE_CONST']}],
 [1862,{element:'fire',codes:['EP_ELEMENT_DAMAGE_SCALE_FIRE']}],
 [2652,{element:'fire',codes:['EP_SPIRITUAL_CONST','EP_FIRE_RESISTANCE_CONST']}],
 [2653,{element:'dark',codes:['EP_DARK_RESISTANCE_CONST']}],
 [2655,{element:'poison',codes:['EP_BUFF_TOHIT_SCALE','EP_BADEFFECT_TIME_CAST_SCALE']}],
 [2852,{element:'fire',codes:['EP_INTELIGENCE_CONST']}],
 [2855,{element:'poison',codes:['EP_BUFF_TOHIT_SCALE','EP_BADEFFECT_TIME_CAST_SCALE']}],
 [2857,{element:'rainbow',codes:['EP_ELEMENT_DAMAGE_SCALE']}],
 [17033,{element:'light',codes:['EP_CAST_HEAL_LIFE_SCALE']}]
]);
const sum=rows=>rows.reduce((total,row)=>total+row,0);
const channelReaders={
 EP_MAXLIFE_CONST:c=>c.vitalsBonus.hp.flat,
 EP_MAXMANA_CONST:c=>c.vitalsBonus.mp.flat,
 EP_MAXLIFE_SCALE:c=>sum(c.vitalsBonus.hp.percentParts.map(row=>row.rate)),
 EP_MAXMANA_SCALE:c=>sum(c.vitalsBonus.mp.percentParts.map(row=>row.rate)),
 EP_STRENGTH_CONST:c=>c.stats.str-c.basic.str,
 EP_VITARITY_CONST:c=>c.stats.vit-c.basic.vit,
 EP_AGILITY_CONST:c=>c.stats.agi-c.basic.agi,
 EP_DEXTERITY_CONST:c=>c.stats.dex-c.basic.dex,
 EP_SPIRITUAL_CONST:c=>c.stats.spi-c.basic.spi,
 EP_INTELIGENCE_CONST:c=>c.stats.int-c.basic.int,
 EP_TOHIT_CONST:c=>c.combat.accuracy.equipment,
 EP_CRITICALRATE_CONST:c=>c.combat.critical.equipment,
 EP_CRITICAL_REGIST:c=>0-c.combat.criticalIncoming,
 EP_ARMORCLASS_CONST:c=>c.combat.defense.equipment,
 EP_ARMORCLASS_SCALE:c=>sum(c.combat.defense.percentParts.map(row=>row.rate)),
 EP_DAMAGERATE_CONST:c=>c.combat.attack.flatEquipment,
 EP_DAMAGERATE_SCALE:c=>sum(c.combat.attack.percentEquipment.map(row=>row.rate)),
 EP_ATTACKINTERVAL_SCALE:c=>c.combat.attackSpeed.equipment,
 EP_SKILL_DELAY:c=>c.combat.skillDelayEquipment,
 EP_SKILL_BENCH:c=>c.combat.secondary.cooldown,
 EP_RACE_MANA_COSTCUT:c=>c.combat.manaCost.equipment,
 EP_CASTINGCANCEL_RESISTANCE_CONST:c=>c.combat.castInterruption,
 EP_ELEMENT_DAMAGE_SCALE:c=>c.combat.spellDamageEquipmentRate,
 EP_ELEMENT_DAMAGE_SCALE_FIRE:c=>sum(c.elementalRefinement.entries.map(row=>row.rate)),
 EP_ATTACK_BACKATK_RATE:c=>c.combat.backAttackEquipmentRate,
 EP_CAST_HEAL_LIFE_SCALE:c=>c.healingSkill.equipment,
 EP_MASTERY_POTION:c=>c.potion.equipment,
 EP_HEAL_TIME_SCALE:c=>c.regeneration.mp.equipment,
 EP_MOVESPEED_SCALE:c=>c.combat.movementSpeed.equipment,
 EP_AURADAMAGE_CONST:c=>c.auraDamage.sharedFlat,
 EP_AURADAMAGE_SCALE:c=>c.auraDamage.rate,
 EP_ONDAMAGE_FIN_DAMAGE_CONST:c=>c.resistances.mitigation.physicalFlat,
 EP_ONDAMAGE_FIN_DAMAGE_SCALE:c=>c.resistances.mitigation.physical,
 EP_ONDAMAGE_ELEM_SCALE:c=>c.resistances.mitigation.magic,
 EP_BUFF_TOHIT_SCALE:c=>c.otherEquipment.debuffSuccess,
 EP_BADEFFECT_TIME_CAST_SCALE:c=>c.otherEquipment.outgoingDebuffDuration,
 EP_SPECIAL_WARDING_TYPE2:c=>c.resistances.damageNegation
};
for(const [code,key] of [
 ['FIRE_RESISTANCE_CONST','fire'],['COLD_RESISTANCE_CONST','ice'],
 ['DARK_RESISTANCE_CONST','dark'],['CHARM_RESISTANCE_CONST','charm'],
 ['MAGIC_RESISTANCE_CONST','magic']
])channelReaders['EP_'+code]=c=>c.resistances.elements[key]-(c.gemstones.resistance[key]||0);
for(const [code,key] of [
 ['IMMUNE_STUN','stun'],['IMMUNE_BURN','burn'],['IMMUNE_SLEEP','sleep'],
 ['IMMUNE_NUMB','numb'],['IMMUNE_TUMBLE','tumble'],['IMMUNE_SILENCE','silence'],
 ['IMMUNE_KNOCKBACK','knockback'],['BLOCK_BREAK_RESIST','blockBreak']
])channelReaders['EP_'+code]=c=>c.resistances.status[key];
function wholeCatalogCharacter(id,grade,gemSelections=[],itemForth=forth){
 const item=data[id],job=Object.keys(item.classes).find(key=>item.classes[key]===1);
 const classData=classes[job],weapon=item.slot==='weapon'?item:null;
 return C.base({classData,raceData:tables.raceInit.ELF,
  jobData:tables.jobInit[classData.baseClass],allocation:{},level:55,
  records:[['item:'+id,item,grade]],itemForth,gemSelections,
  combatContext:{jobKey:job,weapon,weaponGrade:weapon?grade:0,
   weaponPlus:tables.weaponPlus,magicPlus:tables.magicPlus}});
}
test('all 51 current Forth channels reach their actual character results at every grade and element gate',()=>{
 const actualCodes=[...new Set(Object.values(forth).flatMap(byGrade=>
  Object.values(byGrade).flatMap(rows=>rows.map(row=>row.func))))].sort();
 assert.deepEqual(actualCodes,[...Object.keys(channelReaders),'EP_ONHIT_SKILL_EXEC'].sort());
 assert.equal(actualCodes.length,51);
 const raw=JSON.stringify(forth);let vectors=0;
 for(const [id,byGrade] of Object.entries(forth))for(let grade=0;grade<=10;grade++){
  const item=data[id],condition=sourceConditions.get(Number(id));
  const options=condition?[null,
   {element:condition.element,type:'physical'},
   {element:condition.element,type:'magical'},
   {element:condition.element==='ice'?'fire':'ice',type:'physical'}]:[null];
  for(const gem of options){
   const key=id+' +'+grade+' '+JSON.stringify(gem),gems=gem?
    [{slot:item.slot,itemId:Number(id),grade,gem}]:[];
   const result=wholeCatalogCharacter(id,grade,gems);
   assert.ok(result?.combat,key+' valid character');
   const level=Object.keys(byGrade).map(Number).filter(n=>n<=grade).sort((a,b)=>b-a)[0];
   const selected=level===undefined?[]:byGrade[level];
   const active=condition&&gem?.element===condition.element;
   const extra=selected.filter(row=>!condition||active||!condition.codes.includes(row.func));
   const expected=[...(item.effects||[]),...extra];
   for(const [code,reader] of Object.entries(channelReaders)){
    const quantity=sum(expected.filter(row=>row.func===code).map(row=>row.a));
    assert.equal(reader(result),quantity,key+' '+code);
   }
   // A skill ID is not a damage value or a probability. Check the original
   // event identity and grade-dependent b field, without inventing a roll.
   const procs=expected.filter(row=>row.func==='EP_ONHIT_SKILL_EXEC');
   const observed=result.procPreview.entries.filter(row=>row.code==='EP_ONHIT_SKILL_EXEC');
   assert.deepEqual(observed.map(row=>{
    const identity=JSON.parse(row.procIdentity);return [row.skillId,identity[3]];
   }),procs.map(row=>[row.a,row.b]),key+' proc identity');
   assert.ok(observed.every(row=>row.chance===null),key+' unverified server proc chance');
   // Preserve two separate HP% sources for the Ivory Dress. Combining its
   // every-two/every-three rows would change existing per-source rounding.
   assert.deepEqual(result.vitalsBonus.hp.percentParts.map(row=>row.rate),
    expected.filter(row=>row.func==='EP_MAXLIFE_SCALE').map(row=>row.a),key+' HP percentages');
   assert.equal(result.verified,false);vectors++;
  }
 }
 assert.equal(vectors,3168);
 assert.equal(JSON.stringify(forth),raw,'neither preview nor contextual gating edits source tables');
});

const bookHost={};Function('window','document',read('pandora-studio-hero-book.js'))(
 bookHost,{documentElement:{lang:'ru'}});
const book=bookHost.PandoraStageAttributes;
const equipmentMagicRow=calc=>book.attackChapterGroups(calc)
 .flatMap(group=>group.rows).filter(row=>row.key==='magicEquipment');
test('all nine generic-magic Forth items show their current source percentage in the actual Hero Book',()=>{
 const rainbow=[0,1,2,3,5,8,11,15,21,27,33];
 const expectedRates=new Map([
  [1804,g=>Math.floor(g/2)],[2824,g=>15+Math.floor(g/2)],
  [2857,g=>15+rainbow[g]],[12605,g=>Math.floor(g/2)],
  [12615,g=>Math.floor(g/2)],[14007,g=>1+(g>=7?2:0)],
  [14017,g=>1+Math.floor(g/4)],[14605,g=>Math.floor(g/2)],
  [14615,g=>Math.floor(g/2)]
 ]);
 const sourceIds=Object.entries(forth).filter(([,byGrade])=>
  Object.values(byGrade).flat().some(row=>row.func==='EP_ELEMENT_DAMAGE_SCALE'))
  .map(([id])=>Number(id)).sort((a,b)=>a-b);
 assert.deepEqual(sourceIds,[...expectedRates.keys()].sort((a,b)=>a-b));
 let vectors=0;
 for(const [id,expectedRate] of expectedRates){
  const without={...forth,[id]:Object.fromEntries(Object.entries(forth[id])
   .map(([grade,rows])=>[grade,rows.filter(row=>row.func!=='EP_ELEMENT_DAMAGE_SCALE')]))};
  for(let grade=0;grade<=10;grade++){
   const gems=id===2857?[{slot:'weapon',itemId:id,grade,
    gem:{element:'rainbow',type:'physical'}}]:[];
   const actual=wholeCatalogCharacter(id,grade,gems),rows=equipmentMagicRow(actual);
   const quantity=expectedRate(grade),key=id+' +'+grade;
   assert.equal(actual.combat.spellDamageEquipmentRate,quantity,key+' source percentage');
   assert.equal(rows.length,quantity?1:0,key+' one visible source row');
   if(quantity)assert.deepEqual(rows[0],{key:'magicEquipment',
    ru:'Магическая атака · экипировка',en:'Magic attack · equipment',
    value:quantity,unit:'%'});
   const withoutMagic=wholeCatalogCharacter(id,grade,gems,without);
   assert.deepEqual(actual.combat.magicAttack,withoutMagic.combat.magicAttack,
    key+' source channel is not folded into MATK or its staff base');
   if(id===2857){
    for(const element of [null,'fire']){
     const off=wholeCatalogCharacter(id,grade,element?[{
      slot:'weapon',itemId:id,grade,gem:{element,type:'physical'}}]:[]);
     assert.equal(equipmentMagicRow(off)[0]?.value,15,
      key+' wrong or absent gem retains only the intrinsic staff percentage');
    }
   }
   vectors++;
  }
 }
 assert.equal(vectors,99);
});
test('equipment magic keeps independent sources distinct and omits unavailable or zero values',()=>{
 for(const value of [undefined,null,false,true,0,NaN,Infinity,-Infinity,'15'])
  assert.deepEqual(equipmentMagicRow({combat:{spellDamageEquipmentRate:value}}),[]);
 const sample={combat:{spellDamageEquipmentRate:20},elementalMagic:{fire:5},
  gemstones:{magic:{fire:7}},elementalRefinement:{entries:[
   {itemId:13034,grade:10,element:'fire',rate:5}]}},rows=book.attackChapterGroups(sample)
   .find(group=>group.key==='magic').rows;
 for(const [key,value] of [['magicEquipment',20],['magicHonor:fire',5],
  ['magicGem:fire',7],['magicRefinement:13034:10',5]]){
  assert.equal(rows.filter(row=>row.key===key).length,1,key);
  assert.equal(rows.find(row=>row.key===key).value,value,key);
 }
 assert.deepEqual(book.summaryRows(sample),book.summaryRows({
  ...sample,combat:{...sample.combat,spellDamageEquipmentRate:0}}),
 'the source breakdown does not add a second MATK or duplicate summary total');
});
