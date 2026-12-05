import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const host={};Function('window',read('pandora-os-character-calculator.js'))(host);
const C=host.PandoraOSCalculator;
const items=JSON.parse(read('data/os/items.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const tables=JSON.parse(read('data/os/tables.json'));
const skills=JSON.parse(read('data/os/skills.json'));
const pick=(element,grade,type='physical',slot='weapon')=>({
 slot,grade,itemId:1483,gem:{element,type}
});

// Fixed answers from direct execution of the current primary Mt function:
// BuildCalculator-B87CSUEA.js, SHA-256 1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455.
// These numbers are base aura units before target resistance/spread. The
// independent pinned replay is scripts/audit-os-physical-gems-1097.mjs.
const primary={
 fire:[3,4,5,7,9,12,15,18,22,26],
 ice:[1,2,3,5,6,9,11,14,16,20],
 lightning:[5,6,8,11,14,18,23,28,34,41],
 poison:[1,2,3,5,6,9,11,14,16,20],
 light:[4,5,7,9,12,16,20,24,30,36],
 dark:[4,5,7,9,12,16,20,24,30,36]
};
// Published wt returns this separate percentage component for each matching
// magical weapon element. The flat column belongs to a different stage.
const primaryMagic=[1,3,5,8,11,15,19,23,27,32];
for(const [element,expected] of Object.entries(primary)){
 test('published physical '+element+' gem base matches all ten refinement grades',()=>{
  const actual=expected.map((_,index)=>{
   const entry=pick(element,index+1),before=JSON.stringify(entry);
   const result=C.gemstonePreview([entry]);
   assert.equal(JSON.stringify(entry),before,'saved gem selection is read-only');
   assert.deepEqual(result.magic,{});
   assert.deepEqual(result.resistance,{});
   assert.equal(result.items.length,1);
   assert.equal(result.items[0].aura,result.auras[element]);
   return result.auras[element];
  });
  assert.deepEqual(actual,expected);
 });
}

test('grade zero and invalid physical selections never fabricate a base aura',()=>{
 for(const element of Object.keys(primary)){
  for(const grade of [0,-1,11,1.5,'10',true,[10],NaN,Infinity,Number.MAX_SAFE_INTEGER]){
   const result=C.gemstonePreview([pick(element,grade)]);
   assert.deepEqual(result.auras,{},element+' / '+String(grade));
   assert.equal(result.items.length,0);
  }
 }
 for(const element of ['NONE','rainbow','FIRE','__proto__',null]){
  assert.deepEqual(C.gemstonePreview([pick(element,10)]).auras,{});
 }
});

for(const element of Object.keys(primary)){
 test('published magical '+element+' gem percentage matches all ten grades',()=>{
  const actual=primaryMagic.map((_,index)=>{
   const entry=pick(element,index+1,'magical');
   const before=JSON.stringify({entry,magicPlus:tables.magicPlus});
   const result=C.gemstonePreview([entry],tables.magicPlus);
   assert.equal(JSON.stringify({entry,magicPlus:tables.magicPlus}),before);
   assert.deepEqual(result.auras,{});
   assert.deepEqual(result.resistance,{});
   assert.deepEqual(result.status,{});
   assert.equal(result.verified,false);
   assert.equal(result.items.length,1);
   assert.equal(result.items[0].magic,result.magic[element]);
   return result.magic[element];
  });
  assert.deepEqual(actual,primaryMagic);
 });
}

test('magical gem percentage fails closed on missing, inherited or malformed source rows',()=>{
 const broken=[undefined,null,[],{},Object.create(tables.magicPlus),
  {10:null},{10:[]},{10:{}},{10:{ratio:32}},{10:{flat:27}},
  {10:Object.assign(Object.create({ratio:32}),{flat:27})},
  {10:Object.assign(Object.create({flat:27}),{ratio:32})}];
 for(const field of ['ratio','flat'])for(const value of
  [null,undefined,'32',true,[],{},-1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
  broken.push({10:{ratio:32,flat:27,[field]:value}});
 }
 for(const magicPlus of broken){
  const result=C.gemstonePreview([
   pick('fire',10,'magical'),pick('ice',7),pick('dark',3,'physical','body')
  ],magicPlus);
  assert.deepEqual(result.magic,{});
  assert.equal(result.items.some(row=>row.type==='magical'),false);
  assert.deepEqual(result.auras,{ice:11});
  assert.deepEqual(result.resistance,{charm:3});
  assert.deepEqual(result.status,{ice:7});
  assert.equal(result.verified,false);
 }
});

test('magical source percentages remain fractional or zero and never consume flat',()=>{
 const entry=pick('fire',2,'magical');
 const fractional=C.gemstonePreview([entry],{2:{ratio:3.5,flat:900}});
 assert.deepEqual(fractional.magic,{fire:3.5});
 assert.deepEqual(fractional.auras,{});
 assert.equal(fractional.items[0].magic,3.5);
 const zero=C.gemstonePreview([entry],{2:{ratio:0,flat:900}});
 assert.deepEqual(zero.magic,{});
 assert.equal(zero.items.length,1);
 assert.equal(zero.items[0].magic,0);
});

test('magical gem grade, type, element and rainbow gates still apply with a complete table',()=>{
 for(const grade of [0,-1,11,1.5,'10',true,[10],NaN,Infinity,Number.MAX_SAFE_INTEGER]){
  const result=C.gemstonePreview([pick('fire',grade,'magical')],tables.magicPlus);
  assert.deepEqual(result.magic,{});
  assert.equal(result.items.length,0);
 }
 for(const element of ['NONE','rainbow','FIRE','__proto__',null]){
  const result=C.gemstonePreview([pick(element,10,'magical')],tables.magicPlus);
  assert.deepEqual(result.magic,{});
  assert.equal(result.items.length,0);
  assert.equal(result.uncertain.length,element==='rainbow'?1:0);
 }
 for(const type of ['MAGIC','magic','PHYSICAL',null,true]){
  assert.deepEqual(C.gemstonePreview([pick('fire',10,type)],tables.magicPlus).magic,{});
 }
});

test('unsafe duplicate magical totals are omitted without erasing safe elements',()=>{
 const result=C.gemstonePreview([
  pick('fire',10,'magical'),pick('fire',10,'magical'),
  pick('fire',1,'magical'),pick('ice',2,'magical')
 ],{...tables.magicPlus,10:{ratio:Number.MAX_SAFE_INTEGER,flat:27}});
 assert.deepEqual(result.magic,{ice:3});
});

test('current physical and magical bases remain separate from legacy armor and status channels',()=>{
 for(const element of Object.keys(primary)){
  const magical=C.gemstonePreview([pick(element,10,'magical')],tables.magicPlus);
  assert.deepEqual(magical.auras,{});
  assert.deepEqual(magical.magic,{[element]:32});
  assert.deepEqual(magical.status,{});
  const physical=C.gemstonePreview([pick(element,10)]);
  assert.deepEqual(physical.status,['fire','ice','poison'].includes(element)?
   {[element]:10}:{});
 }
 const armor=C.gemstonePreview([
  pick('light',10,'physical','body'),pick('dark',10,'magical','head'),
  pick('fire',6,'physical','shield')
 ]);
 assert.deepEqual(armor.auras,{});
 assert.deepEqual(armor.magic,{});
 assert.deepEqual(armor.resistance,{fire:11,ice:5,lightning:5,charm:10});
});

test('base forwards confirmed magicPlus without adding the gem percentage to other hero totals',()=>{
 // Literal before-change vectors captured on 0.1100 before this fix. The
 // general MATK refinement already uses current magicPlus and stays once.
 for(const [grade,percent,matk,mp] of [[2,3,103,275],[10,32,132,335]]){
  const setup={classData:classes.DRAGOON,raceData:tables.raceInit.ENKIDU,
   jobData:tables.jobInit.WARRIOR,allocation:{vit:0,str:59,agi:68,dex:28,spi:0,int:0},
   level:45,records:[['item:1483',items[1483],grade]],
   gemSelections:[pick('fire',grade,'magical')],
   combatContext:{jobKey:'DRAGOON',skillCatalog:skills,weapon:items[1483],
    weaponGrade:grade,weaponPlus:tables.weaponPlus,magicPlus:tables.magicPlus}};
  const result=C.base(setup);
  assert.deepEqual(result.gemstones.magic,{fire:percent});
  assert.equal(result.combat.magicAttack.known,matk);
  assert.equal(result.combat.magicAttack.refinement,percent);
  assert.equal(result.combat.attack.known,140);
  assert.equal(result.combat.attack.refinement,0);
  assert.deepEqual(result.auraDamage.elements,{});
  assert.deepEqual(result.stats,{vit:10,str:69,agi:71,dex:33,spi:5,int:2});
  assert.equal(result.hp,2676);
  assert.equal(result.mp,mp);
  const missing=C.base({...setup,combatContext:{...setup.combatContext,magicPlus:null}});
  assert.deepEqual(missing.gemstones.magic,{});
  assert.equal(missing.combat.magicAttack.known,null);
  assert.equal(missing.combat.attack.known,140);
 }
});

test('physical gem source units do not change character HP, MP or physical attack',()=>{
 const setup={classData:classes.DRAGOON,raceData:tables.raceInit.ENKIDU,
  jobData:tables.jobInit.WARRIOR,allocation:{vit:0,str:59,agi:68,dex:28,spi:0,int:0},
  level:45,records:[['item:1483',items[1483],8]],
  combatContext:{jobKey:'DRAGOON',skillCatalog:skills,weapon:items[1483],
   weaponGrade:8,weaponPlus:tables.weaponPlus,magicPlus:tables.magicPlus}};
 const plain=C.base(setup);
 for(const [element,expected] of Object.entries(primary)){
  const result=C.base({...setup,gemSelections:[pick(element,8)]});
  assert.equal(result.gemstones.auras[element],expected[7]);
  assert.equal(result.auraDamage.elements[element].known,expected[7]);
  assert.deepEqual(result.combat.attack,plain.combat.attack);
  assert.deepEqual(result.stats,plain.stats);
  assert.equal(result.hp,plain.hp);
  assert.equal(result.mp,plain.mp);
 }
});

test('mixed gemstone provenance does not mark armor, status or final magic damage verified',()=>{
 const result=C.gemstonePreview([pick('fire',10),pick('dark',10,'magical','body')]);
 assert.equal(result.verified,false);
 assert.match(result.source,/current published calculator.*physical weapon gem base/i);
 assert.match(result.source,/magical weapon gem ratio/i);
 assert.match(result.source,/legacy.*armor.*status/i);
 assert.ok(result.excluded.includes('final target-hit damage and resistance'));
 assert.ok(result.excluded.includes('magical gem flat and final spell behavior'));
});
