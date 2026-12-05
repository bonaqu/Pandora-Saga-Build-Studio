#!/usr/bin/env node
// Offline comparison with the published independent magical-gem modifier.
// Execute only wt and its two enum constants: no skill, target or hit model.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';

const sourceUrl='https://pandorasaga-os.com/assets/BuildCalculator-B87CSUEA.js';
const expectedSha='1ad55520bdc9a9acd6323e03e1e2da8c7d10b4d5ee4c7e7c80463b92585cb455';
const expectedMagicPlusSha='de83147c195e88536b6cacfb7913457c880b6690e4cd1f41432106189917f066';
const usage='Usage: node scripts/audit-os-magical-gems-1101.mjs --source /path/to/BuildCalculator-B87CSUEA.js';
const args=process.argv.slice(2);
if(args.length===1&&args[0]==='--help'){
 console.log(usage);process.exit(0);
}
if(args.length!==2||args[0]!=='--source'||!args[1]){
 console.error(usage);process.exit(1);
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=readFileSync(args[1]),sha256=hash(bytes);
assert.equal(sha256,expectedSha,'Unreviewed primary asset: SHA-256 does not match');
assert.equal(bytes.length,39952);
const source=bytes.toString('utf8');
const attributes=source.match(/\bj=(\{[^}]+\})/)?.[1];
const gemElements=source.match(/\bDe=(\{[^}]+\})/)?.[1];
const start=source.indexOf('function wt(');
assert.ok(attributes&&gemElements&&start>=0,'The reviewed modifier and enums must remain identifiable');
// The pinned wt has no quoted braces. Extract the exact original body,
// including its returned objects, instead of reimplementing its arithmetic.
let end=source.indexOf('{',start),depth=0;
assert.ok(end>start);
do{
 if(source[end]==='{')depth++;
 else if(source[end]==='}')depth--;
 end++;
}while(depth>0&&end<source.length);
assert.equal(depth,0);
const expression=source.slice(start,end);
// Static context establishes that per is a separate percentage and cons a
// separate flat component. None of the enclosing consumer is executed.
assert.ok(source.includes('B=wt(m,x.attr,e,a)'));
assert.ok(source.includes('auraPlus:B'));
assert.ok(source.includes('let i=e+(n.cons||0)+H(e*((a.elemDamageScale||0)+(n.per||0))/100)'));
const context=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
vm.runInContext('const j='+attributes+';const De='+gemElements+';'+expression+
 ';globalThis.primary=wt;globalThis.attributes=De;',context,
 {timeout:2000,filename:'pinned-independent-magical-gem-modifier.js'});

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const magicPlus=JSON.parse(read('data/os/tables.json')).magicPlus;
const magicPlusSha256=hash(JSON.stringify(magicPlus));
// This exact subtable was independently compared with current /gamedata/tables.json.
// Pin it too, so both sides cannot silently agree on an unreviewed local table.
assert.equal(magicPlusSha256,expectedMagicPlusSha,'Unreviewed magicPlus source table');
const host={};Function('window',read('pandora-os-character-calculator.js'))(host);
const C=host.PandoraOSCalculator;
const elements=[['fire','FIRE'],['ice','COLD'],['lightning','LIGHTNING'],
 ['poison','POISON'],['light','HOLY'],['dark','DARK']];
const pick=(element,grade,type='magical',slot='weapon')=>({
 slot,itemId:1483,grade,gem:{element,type}
});
const zero=value=>assert.deepEqual({per:value.per,cons:value.cons},{per:0,cons:0});
const rows=[],differences=[];
let vectors=0,primaryControls=0,guardControls=0;
const before=JSON.stringify(magicPlus);
for(const [element,aura] of elements){
 const values=[];
 for(let grade=1;grade<=10;grade++){
  const expected=context.primary({aura,gem:'MAGIC',plus:grade},
   context.attributes[aura],null,{tables:{magicPlus}});
  assert.ok(Number.isFinite(expected.per)&&expected.per>=0);
  const result=C.gemstonePreview([pick(element,grade)],magicPlus);
  const actual=result.magic[element];
  assert.equal(result.verified,false);
  assert.deepEqual(result.auras,{});
  assert.deepEqual(result.status,{});
  values.push(expected.per);
  if(actual!==expected.per)differences.push({element,grade,expected:expected.per,actual});
  vectors++;
 }
 // Primary matching-element/type/grade-zero controls are independent of any
 // spell or target. The helper itself already returns zero in these cases.
 const call=(gem,plus,attr=context.attributes[aura])=>
  context.primary({aura,gem,plus},attr,null,{tables:{magicPlus}});
 zero(call('PHYSICAL',10));primaryControls++;
 zero(call('MAGIC',0));primaryControls++;
 zero(call('MAGIC',10,context.attributes.NONE));primaryControls++;
 assert.deepEqual(C.gemstonePreview([pick(element,0)],magicPlus).magic,{});
 assert.deepEqual(C.gemstonePreview([pick(element,10,'physical')],magicPlus).magic,{});
 rows.push({element,primaryElement:aura,percentages:values});
}
for(const weapon of [null,{aura:'NONE',gem:'MAGIC',plus:10}]){
 zero(context.primary(weapon,context.attributes.FIRE,null,{tables:{magicPlus}}));
 primaryControls++;
}

// Malformed/unverified source controls intentionally do not replay raw wt:
// Studio must reject them before consuming data, even where raw JS would
// default a missing field, coerce a value or read an inherited property.
const broken=[undefined,null,[],{},Object.create(magicPlus),
 {10:null},{10:[]},{10:{}},{10:{ratio:32}},{10:{flat:27}},
 {10:Object.assign(Object.create({ratio:32}),{flat:27})},
 {10:Object.assign(Object.create({flat:27}),{ratio:32})}];
for(const field of ['ratio','flat'])for(const value of
 [null,undefined,'32',true,[],{},-1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
 broken.push({10:{ratio:32,flat:27,[field]:value}});
}
for(const table of broken){
 const result=C.gemstonePreview([pick('fire',10),pick('ice',7,'physical')],table);
 assert.deepEqual(result.magic,{});
 assert.deepEqual(result.auras,{ice:11});
 assert.equal(result.items.some(row=>row.type==='magical'),false);
 guardControls++;
}
for(const grade of [0,-1,11,1.5,'10',true,[10],NaN,Infinity,Number.MAX_SAFE_INTEGER]){
 assert.deepEqual(C.gemstonePreview([pick('fire',grade)],magicPlus).magic,{});
 guardControls++;
}
for(const element of ['NONE','rainbow','FIRE','__proto__',null]){
 assert.deepEqual(C.gemstonePreview([pick(element,10)],magicPlus).magic,{});
 guardControls++;
}
assert.deepEqual(C.gemstonePreview([pick('fire',2)],{2:{ratio:3.5,flat:900}}).magic,{fire:3.5});
const zeroRate=C.gemstonePreview([pick('fire',2)],{2:{ratio:0,flat:900}});
assert.equal(zeroRate.items[0].magic,0);
assert.deepEqual(zeroRate.magic,{});
const unsafe=C.gemstonePreview([pick('fire',10),pick('fire',10),pick('fire',1),pick('ice',2)],
 {...magicPlus,10:{ratio:Number.MAX_SAFE_INTEGER,flat:27}});
assert.deepEqual(unsafe.magic,{ice:3});
guardControls+=3;
assert.equal(JSON.stringify(magicPlus),before,'Source data must remain read-only');
console.log(JSON.stringify({sourceUrl,sha256,bytes:bytes.length,magicPlusSha256,
 expression,vectors,primaryControls,guardControls,mismatches:differences.length,differences,rows,
 scope:'Separate magical weapon-gem percentage only. Flat is not applied. No target, skill, resistance, spread, damage or overall MATK/ATK formula execution.'
},null,2));
if(differences.length)process.exitCode=1;
