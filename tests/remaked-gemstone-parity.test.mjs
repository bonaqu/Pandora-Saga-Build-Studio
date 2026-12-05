import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const c={};Function('window',read('pandora-os-character-calculator.js'))(c);
const calc=c.PandoraOSCalculator;
const {magicPlus}=JSON.parse(read('data/os/tables.json'));
const pick=(slot,grade,type,element)=>({slot,grade,gem:{type,element},itemId:21});
test('current physical weapon gemstone keeps the matching +7 ice base and separate legacy status',()=>{
 const result=calc.gemstonePreview([pick('weapon',7,'physical','ice')]);
 assert.equal(result.auras.ice,11);
 assert.equal(result.status.ice,7);
 assert.equal(result.magic.ice,undefined);
 assert.equal(result.verified,false);
});
test('current magical weapon +10 and +1 use the supplied table without legacy fallback',()=>{
 assert.equal(calc.gemstonePreview([pick('weapon',10,'magical','fire')],magicPlus).magic.fire,32);
 assert.equal(calc.gemstonePreview([pick('weapon',1,'magical','fire')],magicPlus).magic.fire,1);
 assert.equal(calc.gemstonePreview([pick('weapon',0,'magical','fire')],magicPlus).items.length,0);
 assert.deepEqual(calc.gemstonePreview([pick('weapon',10,'magical','fire')]).magic,{});
});
test('Legacy light armor gemstone gives half-grade three elemental resistances',()=>{
 const v=calc.gemstonePreview([
  pick('body',7,'physical','light'),pick('head',5,'magical','light')
 ]);
 assert.deepEqual(v.resistance,{fire:5,ice:5,lightning:5});
});
test('Legacy dark armor adds charm resistance, not a fabricated Dark bonus',()=>{
 const v=calc.gemstonePreview([pick('gloves',7,'magical','dark')]);
 assert.deepEqual(v.resistance,{charm:7});
 assert.equal(v.resistance.dark,undefined);
});
test('rainbow and unsupported stored legacy gem combinations remain uncounted',()=>{
 const v=calc.gemstonePreview([pick('weapon',10,'physical','rainbow'),
  pick('ring',10,'physical','fire'),pick('weapon',500,'magical','ice')]);
 assert.equal(v.items.length,0);
 assert.equal(v.uncertain.length,1);
});
test('integration reads existing saved gem choices and shows separate breakdown',()=>{
 const source=read('pandora-studio-app.js'),book=read('pandora-studio-hero-book.js');
 assert.match(source,/PandoraEnchantModel\.normalize\(/);
 assert.match(source,/gemSelections\.push\(/);
 assert.match(source,/itemForth:gameItemForth,gemSelections/);
 assert.match(book,/calc\.gemstones\?\.magic/);
 assert.match(book,/row\('Сопр\. огню','Fire',elements.fire/);
});
