import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const items=JSON.parse(read('data/os/items.json'));
const forth=JSON.parse(read('data/os/itemForth.json'));
const synthetic=(description,effects=[])=>({
 id:985231,name:'Regression item',slot:'weapon',effects,
 sourceDesc:description
});

test('current narrative enhancement sources keep exact breakpoint floors',()=>{
 for(const [id,grade,code,expected] of [
  [2,2,'EP_MAXMANA_CONST',20],
  [2,10,'EP_MAXMANA_CONST',100],
  [1015,4,'EP_MAXLIFE_CONST',30],
  [833,6,'EP_VITARITY_CONST',2]
 ]){
  const found=C.refinementEffects(items[String(id)],grade).filter(x=>x.func===code);
  assert.deepEqual(found.map(x=>x.a),[expected],id+' +'+grade);
  assert.ok(found.every(x=>x.fromRefinement));
 }
});

test('threshold fallback does not grant effects before the grade requirement',()=>{
 const record=synthetic('При улучшении на +7 и выше: ОЗ +30, ОМ -10');
 assert.deepEqual(C.refinementEffects(record,6),[]);
 assert.deepEqual(C.refinementEffects(record,7).map(x=>[x.func,x.a]),[
  ['EP_MAXLIFE_CONST',30],['EP_MAXMANA_CONST',-10]
 ]);
});

test('one unsafe magnitude is omitted without losing a nearby healthy effect',()=>{
 const record=synthetic('За каждые 2 единицы улучшения: ОЗ +9007199254740992, ОМ +20');
 const result=C.refinementEffects(record,10);
 assert.deepEqual(result.map(x=>[x.func,x.a]),[['EP_MAXMANA_CONST',100]]);
});

test('individually exact magnitude becomes invalid after grade multiplication',()=>{
 const record=synthetic('За каждые 2 единицы улучшения: ОЗ +9007199254740991, ОМ -2');
 const result=C.refinementEffects(record,10);
 assert.deepEqual(result.map(x=>[x.func,x.a]),[['EP_MAXMANA_CONST',-10]]);
});

test('damaged source text cannot inject magnitude into unrelated hero totals',()=>{
 const record=synthetic('За каждые 2 единицы улучшения: ОЗ +9007199254740991, ОМ +12');
 const effects=C.sourceEffects('item:985231',record,10);
 assert.deepEqual(effects.map(x=>[x.func,x.a]),[['EP_MAXMANA_CONST',60]]);
 const totals=C.gatherEffects([['item:985231',record,10]]);
 assert.equal(totals.health.hp,0);
 assert.equal(totals.health.mp,60);
});

test('authoritative Forth snapshots supersede narrative fallback without mutation',()=>{
 assert.equal(Object.keys(forth).length,172);
 const id=Object.keys(forth)[0],record=items[id];
 assert.ok(record);
 const actual=C.sourceEffects('item:'+id,record,10,forth);
 const last=Math.max(...Object.keys(forth[id]).map(Number));
 assert.deepEqual(actual,[...(record.effects||[]),...forth[id][String(last)]]);
});

test('malformed fractional and exponent text never becomes a smaller fake bonus',()=>{
 const record=synthetic(
  'За каждые 2 единицы улучшения: ОЗ +20.5, ОМ +1e309, СД +3');
 const effects=C.refinementEffects(record,10);
 assert.deepEqual(effects.map(x=>[x.func,x.a]),[['EP_SPIRITUAL_CONST',15]]);
 const good=synthetic('За каждые 2 единицы улучшения: ОЗ +20%, ОМ -5. СД +3');
 assert.deepEqual(C.refinementEffects(good,2).map(x=>[x.func,x.a]),[
  ['EP_MAXLIFE_SCALE',20],['EP_MAXMANA_CONST',-5],
  ['EP_SPIRITUAL_CONST',3]
 ]);
});

test('direct fallback rejects invalid grade and malformed effect structure',()=>{
 const record=synthetic('За каждые 2 единицы улучшения: ОЗ +100');
 for(const grade of [0,11,-1,1.5,NaN,Infinity])
  assert.deepEqual(C.refinementEffects(record,grade),[]);
 assert.deepEqual(C.sourceEffects('item:985231',record,11),[]);
 assert.deepEqual(C.refinementEffects({...record,effects:null},10),[]);
});
