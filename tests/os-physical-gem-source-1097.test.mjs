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

test('current physical base remains separate from legacy magic, armor and status channels',()=>{
 for(const element of Object.keys(primary)){
  const magical=C.gemstonePreview([pick(element,10,'magical')]);
  assert.deepEqual(magical.auras,{});
  assert.deepEqual(magical.magic,{[element]:40});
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

test('mixed gemstone provenance does not mark armor, magic, status or target damage verified',()=>{
 const result=C.gemstonePreview([pick('fire',10),pick('dark',10,'magical','body')]);
 assert.equal(result.verified,false);
 assert.match(result.source,/current published calculator.*physical weapon gem base/i);
 assert.match(result.source,/legacy.*armor.*magical.*status/i);
 assert.ok(result.excluded.includes('final target-hit damage and resistance'));
});
