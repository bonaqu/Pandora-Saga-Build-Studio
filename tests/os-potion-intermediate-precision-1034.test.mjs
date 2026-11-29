import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const sourceItems=JSON.parse(read('data/os/items.json'));
const item=(id,effects)=>({[id]:{id,name:'Precision regression',kind:'POTION',effects}});
const hp=(func,a)=>({func,a,dir:'TARGET'});
const mp=amount=>hp('EP_HEAL_MANA',amount);

test('historical potion preview retains exact rounding for real-sized inputs',()=>{
 const rows=C.potionPreview({enabled:true,potionRate:104,maxHp:3145});
 assert.equal(rows[0].value,'20');
 assert.equal(rows[11].value,'490');
 assert.equal(C.potionPreview({enabled:false,potionRate:Infinity,maxHp:Infinity})[11].value,'15%');
});

test('potion preview rejects unsafe percent numerator instead of trusting a divided result',()=>{
 const maximum=Number.MAX_SAFE_INTEGER;
 assert.equal(Number.isSafeInteger(maximum*1560),false);
 assert.equal(Number.isSafeInteger(Math.floor(maximum*1560/10000)),true);
 const preview=C.potionPreview({enabled:true,potionRate:104,maxHp:maximum});
 assert.equal(preview[0].value,'20','independent fixed-dose value remains valid');
 assert.equal(preview[11].value,null,'unsafe percent intermediate must not be shown');
});

test('potion preview rejects unsafe fixed-dose multiplication before division',()=>{
 const rate=Number.MAX_SAFE_INTEGER;
 assert.equal(Number.isSafeInteger(20*rate),false);
 assert.equal(Number.isSafeInteger(Math.floor(20*rate/100)),true);
 const preview=C.potionPreview({enabled:true,potionRate:rate,maxHp:100});
 assert.equal(preview[0].value,null);
});

test('recovery preview skips unsafe fractional rate product, preserving independent MP and HP',()=>{
 const id=980101,max=Number.MAX_SAFE_INTEGER;
 const rows=C.consumableRecoveryPreview({items:item(id,[
  hp('EP_HEAL_LIFE_RATE',100),hp('EP_HEAL_LIFE',20),mp(7)
 ]),maxHp:max,maxMp:200});
 assert.equal(rows.allRows.length,1);
 assert.equal(rows.allRows[0].hp,20);
 assert.equal(rows.allRows[0].mp,7);
 assert.deepEqual(rows.allRows[0].effects.map(e=>e.func),['EP_HEAL_LIFE','EP_HEAL_MANA']);
});

test('boosted rate validation catches imprecise product even when HP maximum is zero',()=>{
 const id=980102,maximum=Number.MAX_SAFE_INTEGER;
 const rows=C.consumableRecoveryPreview({items:item(id,[
  hp('EP_HEAL_LIFE_RATE',maximum),hp('EP_HEAL_LIFE',20),mp(3)
 ]),maxHp:0,maxMp:200,potionRate:100,applyHpPotionBonus:true});
 assert.equal(rows.allRows.length,1);
 assert.equal(rows.allRows[0].hp,20);
 assert.equal(rows.allRows[0].mp,3);
 assert.deepEqual(rows.allRows[0].effects.map(x=>x.func),['EP_HEAL_LIFE','EP_HEAL_MANA']);
});

test('boosted fixed dose validates its product before the existing floor',()=>{
 const id=980103,maximum=Number.MAX_SAFE_INTEGER;
 const rows=C.consumableRecoveryPreview({items:item(id,[
  hp('EP_HEAL_LIFE',maximum),hp('EP_HEAL_LIFE',10),mp(7)
 ]),maxHp:100,maxMp:200,potionRate:100,applyHpPotionBonus:true});
 assert.equal(rows.allRows.length,1);
 assert.equal(rows.allRows[0].hp,10);
 assert.equal(rows.allRows[0].mp,7);
 assert.equal(rows.allRows[0].effects.length,2);
});

test('unchanged catalog and legitimate 120-percent potion bonus preserve game values',()=>{
 const rows=C.consumableRecoveryPreview({items:sourceItems,maxHp:1000,maxMp:1000,
  potionRate:120,applyHpPotionBonus:true});
 assert.equal(rows.allRows.length,20);
 assert.equal(rows.rows.find(x=>x.id===50061).hp,174);
 assert.equal(rows.rows.find(x=>x.id===50061).mp,75);
});
