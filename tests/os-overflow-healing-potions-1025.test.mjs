import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const items=JSON.parse(read('data/os/items.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const six=['vit','str','agi','dex','spi','int'];
const zero=Object.fromEntries(six.map(x=>[x,0]));
const hero={classData:classes.CLERIC,raceData:{...zero,vit:49,spi:53},
 jobData:zero,allocation:zero,level:45};

test('source consumables: damaged null/array records do not crash or erase valid potions',()=>{
 const baseline=C.consumableRecoveryPreview({items,maxHp:1000,maxMp:750});
 const corrupted={...items,999991:null,999992:[],999993:false,
  999994:{id:1234,kind:'POTION',effects:[
   {func:'EP_HEAL_LIFE',dir:'TARGET',a:9000}]}};
 const result=C.consumableRecoveryPreview({items:corrupted,maxHp:1000,maxMp:750});
 assert.equal(result.allRows.length,20);
 assert.deepEqual(result,baseline);
 assert.equal(result.rows.find(x=>x.id===50009).mp,112);
 assert.equal(result.rows.find(x=>x.id===50063).mp,75);
});

test('one corrupt source effect cannot erase a legitimate independent MP recovery',()=>{
 const item={id:999995,kind:'POTION',name:'Custom',effects:[
  {func:'EP_HEAL_LIFE',dir:'TARGET',a:1e308},
  {func:'EP_HEAL_LIFE_RATE',dir:'TARGET',a:[25]},
  {func:'EP_HEAL_MANA',dir:'TARGET',a:30},
  {func:'EP_HEAL_LIFE',dir:'TARGET',a:50}
 ]};
 const result=C.consumableRecoveryPreview({items:{999995:item},
  maxHp:800,maxMp:100});
 assert.equal(result.rows.length,1);
 assert.equal(result.rows[0].hp,50);
 assert.equal(result.rows[0].mp,30);
 assert.deepEqual(result.rows[0].effects.map(e=>e.amount),[30,50]);
});

test('percent maxima, potion buffs and multi-effect sums never return unsafe integers',()=>{
 const item={id:999996,kind:'POTION',name:'Overflow',effects:[
  {func:'EP_HEAL_LIFE_RATE',dir:'TARGET',a:100},
  {func:'EP_HEAL_LIFE_RATE',dir:'TARGET',a:100},
  {func:'EP_HEAL_MANA',dir:'TARGET',a:90}
 ]};
 const bad=C.consumableRecoveryPreview({items:{999996:item},
  maxHp:Number.MAX_SAFE_INTEGER,maxMp:300});
 assert.equal(bad.allRows[0].hp,Number.MAX_SAFE_INTEGER);
 assert.equal(bad.allRows[0].mp,90);
 assert.equal(bad.allRows[0].effects.length,2);
 assert.equal(C.consumableRecoveryPreview({items:{999996:item},
  maxHp:1e308,maxMp:300}),null);
 const boosted=C.consumableRecoveryPreview({items:{999996:item},
  maxHp:1000,maxMp:300,potionRate:1e308,applyHpPotionBonus:true});
 assert.equal(boosted,null);
 const normal=C.consumableRecoveryPreview({items,maxHp:1000,maxMp:1000,
  potionRate:120,applyHpPotionBonus:true});
 assert.equal(normal.rows.find(x=>x.id===50061).hp,174);
 assert.equal(normal.rows.find(x=>x.id===50061).mp,75);
});

test('opt-in historical potion preview keeps ceil/floor but never returns Infinity text',()=>{
 const baseline=C.potionPreview({enabled:true,potionRate:104,maxHp:3145});
 assert.equal(baseline[11].value,'490');
 const bigRate=C.potionPreview({enabled:true,potionRate:1e308,maxHp:3145});
 assert.ok(bigRate.every(x=>x.value===null));
 const bigHp=C.potionPreview({enabled:true,potionRate:120,maxHp:1e308});
 assert.ok(bigHp.every(x=>x.value===null));
 const disabled=C.potionPreview({enabled:false,potionRate:1e308,maxHp:1e308});
 assert.equal(disabled[11].value,'15%','opt-out historic labels unchanged');
});

test('potion effect and healing scale ignore unsafe equipment but preserve signed valid bonuses',()=>{
 const item=id=>['item:'+id,{id,effects:[]},0];
 const basePotion=C.potionRecovery({vit:49});
 assert.equal(basePotion.base,104);
 assert.equal(C.potionRecovery({vit:1e308}),null);
 const records=[['item:999997',{id:999997,effects:[
  {func:'EP_MASTERY_POTION',a:1e308},
  {func:'EP_MASTERY_POTION',a:8},
  {func:'EP_CAST_HEAL_LIFE_SCALE',a:1e308},
  {func:'EP_CAST_HEAL_LIFE_SCALE',a:-3},
  {func:'EP_CAST_HEAL_LIFE_SCALE',a:4}
 ]},0]];
 const pot=C.potionRecovery({vit:49,records});
 assert.equal(pot.equipment,8);
 assert.equal(pot.percent,112);
 const heal=C.healingSkillPreview({records,honorTitle:2});
 assert.equal(heal.equipment,1);
 assert.equal(heal.percent,111);
 assert.equal(C.healingSkillPreview({records:[['item:999998',{
  id:999998,effects:[{func:'EP_CAST_HEAL_LIFE_SCALE',
   a:Number.MAX_SAFE_INTEGER}]},0]]}),null);
 assert.ok(item(1));
});

test('standing HP/MP recovery preserves historical floor steps but rejects precision loss',()=>{
 const result=C.recoveryAmountPreview({maxHp:3500,maxMp:1250,
  stats:{vit:60,spi:45}});
 assert.equal(result.hp.known,120);
 assert.equal(result.mp.known,65);
 for(const invalid of [1e308,Number.MAX_SAFE_INTEGER+1])
  assert.equal(C.recoveryAmountPreview({maxHp:invalid,maxMp:1250,
   stats:{vit:60,spi:45}}),null);
 assert.equal(C.recoveryAmountPreview({maxHp:3500,maxMp:1250,
  stats:{vit:1e308,spi:45}}),null);
 const heroResult=C.base(hero);
 assert.equal(heroResult.hp,3145);
 assert.equal(heroResult.mp,1279);
 assert.equal(heroResult.recoveryAmount.hp.known,
  Math.floor(3145/35)+Math.floor(49/3));
});
