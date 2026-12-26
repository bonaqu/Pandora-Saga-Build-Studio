import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const load=p=>JSON.parse(read('data/os/'+p+'.json'));
const items=load('items'),itemForth=load('itemForth'),classes=load('classes'),tables=load('tables'),en=load('strings.en');
const rules=[
 ...[251,451,651,851,1051,1251,1492,2041,2261,2441].map(id=>
  [id,'ice',7,['EP_TOHIT_CONST'],/Ice Gem/i]),
 [1651,'ice',7,['EP_COLD_RESISTANCE_CONST'],/Ice Gem/i],
 [1861,'ice',7,['EP_TOHIT_CONST','EP_RACE_MANA_COSTCUT'],/Ice Gem/i],
 [2651,'ice',7,['EP_INTELIGENCE_CONST','EP_RACE_MANA_COSTCUT','EP_COLD_RESISTANCE_CONST'],/Ice Gem/i],
 [2851,'ice',7,['EP_INTELIGENCE_CONST','EP_RACE_MANA_COSTCUT'],/Ice Gem/i],
 [1641,'light',7,['EP_DAMAGERATE_SCALE','EP_ARMORCLASS_SCALE'],/Light gem/i],
 [1652,'fire',7,['EP_FIRE_RESISTANCE_CONST'],/Fire gem/i],
 [2652,'fire',7,['EP_SPIRITUAL_CONST','EP_FIRE_RESISTANCE_CONST'],/Fire gem/i],
 [2653,'dark',5,['EP_DARK_RESISTANCE_CONST'],/Dark gem/i],
 [2655,'poison',5,['EP_BUFF_TOHIT_SCALE','EP_BADEFFECT_TIME_CAST_SCALE'],/Poison gem/i],
 [2852,'fire',7,['EP_INTELIGENCE_CONST'],/Fire gem/i],
 [2855,'poison',5,['EP_BUFF_TOHIT_SCALE','EP_BADEFFECT_TIME_CAST_SCALE'],/Poison gem/i],
 [2857,'rainbow',1,['EP_ELEMENT_DAMAGE_SCALE'],/Rainbow gem/i]
];
const gear=[16001,11001,12001,14001,13001,15001].map(id=>['item:'+id,items[id],5]);
const gem=(id,grade,element,type='physical')=>({slot:'weapon',itemId:id,grade,gem:{element,type}});
function character(id,grade,gemSelections=[],forth=itemForth){
 const weapon=items[id],job=Object.keys(weapon.classes).find(k=>weapon.classes[k]===1);
 const classData=classes[job];
 return C.base({classData,raceData:tables.raceInit.ELF,
  jobData:tables.jobInit[classData.baseClass]||tables.jobInit.WARRIOR,
  allocation:{vit:0,str:0,agi:0,dex:0,spi:0,int:0},level:55,
  records:[['item:'+id,weapon,grade],...gear],itemForth:forth,gemSelections,
  combatContext:{weapon,weaponGrade:grade,weaponPlus:tables.weaponPlus,
   magicPlus:tables.magicPlus,jobKey:job}});
}
// Independently construct a table with just the affected rows removed.
// This is an expected-model calculation, not an observed game result.
const omit=(id,codes)=>({...itemForth,[id]:Object.fromEntries(
 Object.entries(itemForth[id]).map(([grade,rows])=>[grade,
  rows.filter(row=>!codes.includes(row.func))]))});
test('22 elemental conditions match current RU/EN descriptions and Forth rows',()=>{
 for(const [id,element,min,codes,english] of rules){
  const record=items[id];
  assert.equal(record.id,id);assert.equal(record.slot,'weapon');
  assert.match(record.desc,/самоцвет/i);
  assert.match(en.items[id].d,english);
  const first=Object.entries(itemForth[id]).filter(([,rows])=>
   rows.some(row=>codes.includes(row.func)&&row.a!==0)).map(([g])=>Number(g));
  assert.equal(Math.min(...first),min,id+' first source value');
  assert.ok(codes.every(code=>Object.values(itemForth[id]).flat().some(row=>row.func===code)));
 }
});
test('2178 equipped-character vectors require exact selected element and item/grade identity',()=>{
 const original=JSON.stringify(itemForth);let count=0;
 for(const [id,element,min,codes] of rules)for(let grade=0;grade<=10;grade++){
  const correct=gem(id,grade,element),wrong=gem(id,grade,element==='ice'?'fire':'ice');
  const inactive=omit(id,codes);
  const cases=[
   ['correct physical',[correct],true],
   ['correct magical',[gem(id,grade,element,'magical')],true],
   ['no gem',[],false],
   ['wrong element',[wrong],false],
   ['stale grade',[{...correct,grade:(grade+1)%11}],false],
   ['wrong item',[{...correct,itemId:99999}],false],
   ['wrong slot',[{...correct,slot:'shield'}],false],
   ['malformed type',[{...correct,gem:{element,type:'other'}}],false],
   ['ambiguous duplicate',[correct,wrong],false]
  ];
  for(const [label,gems,active] of cases){
   const actual=character(id,grade,gems);
   assert.ok(actual,id+'/'+grade+'/'+label);
   // Correct element keeps the exact current table. For each incorrect
   // selection, compare the complete calculation with a manually filtered
   // source; intrinsic effects, all other equipment and procs are untouched.
   const expected=character(id,grade,gems,active?itemForth:inactive);
   assert.deepEqual(actual,expected,id+'/'+grade+'/'+label);
   count++;
  }
 }
 assert.equal(count,2178);
 assert.equal(JSON.stringify(itemForth),original,'raw source remains immutable');
});
test('actual +10 examples suppress only the documented elemental bonus',()=>{
 const none=character(1641,10),light=character(1641,10,[gem(1641,10,'light')]);
 assert.deepEqual([none.combat.attack.known,light.combat.attack.known],[118,130]);
 assert.deepEqual([none.combat.defense.known,light.combat.defense.known],[69,73]);
 assert.equal(none.combat.defense.verified,false);assert.equal(light.combat.defense.verified,false);
 for(const [id,element,select,amount] of [
  [251,'ice',x=>x.combat.accuracy.equipment,28],
  [1651,'ice',x=>x.resistances.elements.ice,12],
  [1861,'ice',x=>x.combat.manaCost.equipment,8],
  [2261,'ice',x=>x.combat.accuracy.equipment,20],
  [2651,'ice',x=>x.resistances.elements.ice,16],
  [2651,'ice',x=>x.stats.int,4],
  [2851,'ice',x=>x.stats.int,4],
  [1652,'fire',x=>x.resistances.elements.fire,12],
  [2652,'fire',x=>x.resistances.elements.fire,16],
  [2652,'fire',x=>x.stats.spi,4],
  [2653,'dark',x=>x.resistances.elements.dark,35],
  [2852,'fire',x=>x.stats.int,4],
  [2655,'poison',x=>x.otherEquipment.debuffSuccess,41],
  [2655,'poison',x=>x.otherEquipment.outgoingDebuffDuration,41],
  [2855,'poison',x=>x.otherEquipment.debuffSuccess,41]
 ]){
  const off=character(id,10),on=character(id,10,[gem(id,10,element)]);
  assert.equal(select(on)-select(off),amount,id+'/'+element);
 }
 const staff=character(2655,10),poison=character(2655,10,[gem(2655,10,'poison')]);
 assert.equal(staff.combat.castInterruption,55);
 assert.equal(poison.combat.castInterruption,55,
  'separately described interruption resistance is not element-gated');
 const plainRainbow=character(2857,10),rainbow=character(2857,10,[gem(2857,10,'rainbow')]);
 assert.equal(plainRainbow.combat.spellDamageEquipmentRate,15);
 assert.equal(rainbow.combat.spellDamageEquipmentRate,48);
 assert.deepEqual(plainRainbow.specialEquipment,rainbow.specialEquipment,
  'separate physical-damage-negation source is not gated by magic attack element');
 assert.deepEqual(character(1641,6).combat.defense,
  character(1641,6,[gem(1641,6,'light')]).combat.defense);
});
test('source inspection and independent Forth rows remain unchanged',()=>{
 assert.deepEqual(C.sourceEffects('item:1641',items[1641],10,itemForth)
  .filter(e=>e.func==='EP_ARMORCLASS_SCALE').map(e=>e.a),[5]);
 assert.deepEqual(C.sourceEffects('item:2653',items[2653],10,itemForth)
  .filter(e=>e.func==='EP_INTELIGENCE_CONST').map(e=>e.a),[3,2]);
 const no=character(2653,10),dark=character(2653,10,[gem(2653,10,'dark')]);
 assert.equal(no.stats.int,dark.stats.int);
 const bad=structuredClone(itemForth);
 bad[2653][10][0].a=NaN;
 const invalid=character(2653,10,[],bad);
 // Filtering must not turn a malformed tier into a usable earlier/other row.
 assert.equal(invalid.stats.int,character(2653,10,[],{...itemForth,2653:{}}).stats.int);
});
test('Frost Wand distinguishes the legacy unconditional table from the winter release with the same ID',()=>{
 const current=items[2651],legacy={...current,desc:'При усовершенствовании с помощью самоцвета льда больше, чем на +6, есть 3% шанс при ударе заморозить противника.'};
 const oldRows=[{func:'EP_INTELIGENCE_CONST',a:2,b:0},{func:'EP_MAXMANA_SCALE',a:5,b:0}];
 const old={2651:{6:oldRows,7:oldRows}};
 const vector=(weapon,grade,element,forth)=>{
  const calc=C.base({classData:classes.MAGE,jobData:tables.jobInit.MAGE,
   raceData:tables.raceInit.ELF,allocation:{},level:45,records:[['item:2651',weapon,grade]],
   itemForth:forth,gemSelections:element?[gem(2651,grade,element)]:[],
   combatContext:{jobKey:'MAGE',weapon,weaponGrade:grade,weaponPlus:tables.weaponPlus}});
  return [calc.stats.int-calc.basic.int,calc.combat.manaCost.equipment,
   calc.vitalsBonus.mp.percentParts.reduce((s,p)=>s+p.rate,0)];
 };
 for(const element of [null,'fire','ice'])for(const grade of [6,7,10]){
  const levels=element==='ice'?grade-6:0;
  assert.deepEqual(vector(legacy,grade,element,old),[5,0,5]);
  assert.deepEqual(vector(current,grade,element,itemForth),[3+levels,2*levels,0]);
  assert.deepEqual(vector(current,grade,element,old),[3,0,0]);
  assert.deepEqual(vector(legacy,grade,element,itemForth),[3,0,0]);
 }
});
