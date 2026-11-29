import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const classes=JSON.parse(read('data/os/classes.json'));
const tables=JSON.parse(read('data/os/tables.json'));
const items=JSON.parse(read('data/os/items.json'));
const six=['vit','str','agi','dex','spi','int'];
const zero=Object.fromEntries(six.map(x=>[x,0]));
const warrior={classData:classes.WARRIOR,raceData:tables.raceInit.ELF,
 jobData:tables.jobInit.WARRIOR,allocation:zero,level:1,
 combatContext:{jobKey:'WARRIOR',skillCatalog:{},
  weapon:items[21],weaponGrade:0,weaponPlus:tables.weaponPlus}};
const gear=(id,effects)=>['item:'+id,{id,effects},0];

test('current checked-in equip combat EP magnitudes are integral',()=>{
 const funcs=new Set([
  'EP_DAMAGERATE_CONST','EP_SKILL_EQUIP_DAMAGERATE',
  'EP_DAMAGERATE_SCALE','EP_TOHIT_SCALE',
  'EP_ATTACKINTERVAL_SCALE','EP_RACE_MANA_COSTCUT',
  'EP_MOVESPEED_SCALE','EP_SKILL_DELAY','EP_ATTACK_BACKATK_RATE',
  'EP_ELEMENT_DAMAGE_SCALE','EP_CASTINGCANCEL_RESISTANCE_CONST',
  'EP_HEAL_TIME_SCALE','EP_SKILL_DELAY_FIN'
 ]);
 let examined=0;
 for(const catalog of ['items','souls','itemForth']){
  const data=JSON.parse(read('data/os/'+catalog+'.json'));
  for(const record of Object.values(data))
   for(const rows of (catalog==='itemForth'?Object.values(record):
    [record.effects||[]]))
    for(const effect of rows){
     if(!funcs.has(effect.func)||effect.a===null)continue;
     assert.ok(Number.isSafeInteger(effect.a),effect.func);
     examined++;
    }
 }
 assert.ok(examined>30,'inspect original combat effects, not synthetic values alone');
});

test('direct equipped stat sources preserve signed effects, omit unsafe records and sums',()=>{
 const records=[gear(901941,[
  {func:'EP_DAMAGERATE_CONST',a:9},
  {func:'EP_DAMAGERATE_CONST',a:1e308},
  {func:'EP_MOVESPEED_SCALE',a:-5},
  {func:'EP_TOHIT_SCALE',a:2}
 ])];
 const good=C.equippedCombatModifiers(records);
 assert.equal(good.attackFlat,9);
 assert.equal(good.movement,-5);
 assert.equal(good.accuracyPercent[0].rate,2);
 assert.equal(good.traces.length,3);
 const overflow=C.equippedCombatModifiers([gear(901942,[
  {func:'EP_DAMAGERATE_CONST',a:Number.MAX_SAFE_INTEGER},
  {func:'EP_DAMAGERATE_CONST',a:1},
  {func:'EP_MOVESPEED_SCALE',a:7}
 ])]);
 assert.equal(overflow.attackFlat,Number.MAX_SAFE_INTEGER);
 assert.equal(overflow.movement,7);
 assert.equal(overflow.traces.length,2);
});

test('combat final ATK cannot silently lose precision from flat or percentage gear',()=>{
 const baseline=C.base(warrior);
 assert.equal(baseline.combat.attack.known,12);
 const flat=C.base({...warrior,records:[gear(901943,[
  {func:'EP_DAMAGERATE_CONST',a:Number.MAX_SAFE_INTEGER}
 ])]});
 assert.ok(flat&&flat.hp>0);
 assert.equal(flat.combat,null,'HP/MP survive when combat result is imprecise');
 const percent=C.base({...warrior,records:[gear(901944,[
  {func:'EP_DAMAGERATE_SCALE',a:Number.MAX_SAFE_INTEGER}
 ])]});
 // A huge percent applied to the source weapon may still be a safe integer
 // at low attack; fail-closed when the percent's rounded contribution overflows.
 const large=C.combatPreview({stats:{str:100,dex:20,agi:20,int:20},
  level:45,jobKey:'WARRIOR',weapon:{W:100000,kind:'1H_SWORD'},
  bonuses:{},records:[gear(901945,[
   {func:'EP_DAMAGERATE_SCALE',a:Number.MAX_SAFE_INTEGER}
  ])]});
 assert.equal(large,null);
 assert.ok(percent?.combat===null||
  Number.isSafeInteger(percent?.combat?.attack?.known),
  'cannot emit an unsafe displayed ATK');
});

test('PEN / mastery spread must use safe intermediate integers',()=>{
 const safe=C.characterSheetPhysicalAttackRange({
  maximum:100,weapon:{kind:'CROSSBOW',PEN:50},
  branchMasteries:{archery:0}});
 assert.equal(safe.rate,25);
 assert.equal(safe.minimum,75);
 assert.equal(C.characterSheetPhysicalAttackRange({
  maximum:1000,weapon:{kind:'CROSSBOW',PEN:1e14},
  branchMasteries:{archery:1e14}}),null);
 assert.equal(C.characterSheetPhysicalAttackRange({
  maximum:1000,weapon:{kind:'CROSSBOW',PEN:50},
  branchMasteries:{archery:2e15}}),null);
});

test('magic attack keeps source refinement and fractional MATK, rejecting overflow',()=>{
 const options={int:80,jobKey:'WIZARD',magicMastery:60,
  weapon:{slot:'weapon',kind:'STAFF',id:2841},weaponGrade:7,
  weaponEnhancementType:'magical',magicPlus:tables.magicPlus};
 const result=C.magicAttackPreview(options);
 assert.ok(result?.known>100);
 assert.equal(result.refinement,tables.magicPlus['7'].ratio);
 assert.equal(result.verified,false);
 for(const invalid of [1e308,Number.MAX_SAFE_INTEGER+1])
  assert.equal(C.magicAttackPreview({...options,int:invalid}),null);
 assert.equal(C.magicAttackPreview({...options,magicMastery:1e308}),null);
 assert.equal(C.magicAttackPreview({...options,magicPlus:{
  7:{ratio:1e308}}}),null);
});

test('normal source-backed first-level equipment preview remains unchanged',()=>{
 const actual=C.base({...warrior,
  records:[[ 'item:21',items[21],0 ],['item:12001',items[12001],0],
   ['item:13001',items[13001],0],['item:15061',items[15061],0]]});
 assert.equal(actual.combat.attack.known,12);
 assert.equal(actual.combat.defense.known,12);
 assert.equal(actual.combat.accuracy.known,6);
 assert.equal(actual.combat.dodge.known,6);
 assert.equal(actual.combat.verified,false);
});
