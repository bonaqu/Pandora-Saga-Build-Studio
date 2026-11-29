import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const classes=JSON.parse(read('data/os/classes.json'));
const tables=JSON.parse(read('data/os/tables.json'));

test('source integer-cent projections retain both 28-class channels at levels 1..55',()=>{
 let checked=0;
 for(const [job,cls] of Object.entries(classes))for(let level=1;level<=55;level++)
  for(const [field,key] of [['hp','vit'],['mp','spi']]){
   const value=30+(level%6),part=cls[field];
   const expected=Math.round(part.base*100)+level*Math.round(part.lv*100)+
    value*Math.round(part[key]*100);
   const result=C.classBaseComponents(part,level,value,key);
   assert.equal(result?.rawCents,expected,job+' L'+level+' '+field);
   assert.equal(result?.base,Math.floor(expected/100));
   checked++;
  }
 assert.equal(checked,28*55*2);
});

test('class HP and MP leave known actual client fixtures unchanged',()=>{
 const elf=tables.raceInit.ELF,initial=tables.jobInit.WARRIOR,warrior=classes.WARRIOR;
 const vit=elf.vit+initial.vit,spi=elf.spi+initial.spi;
 assert.equal(C.classBase(warrior.hp,1,vit,'vit'),149);
 assert.equal(C.classBase(warrior.mp,1,spi,'spi'),44);
 assert.equal(C.classBase(classes.CLERIC.hp,45,49,'vit'),3145);
 assert.equal(C.classBase(classes.CLERIC.mp,45,53,'spi'),1279);
});

test('unsafe coefficient multiplication cannot hide behind signed compensation',()=>{
 const rows=[{base:100,lv:2e13,vit:-2e13},
  {base:100,lv:-2e13,vit:2e13}];
 for(const part of rows){
  const before=JSON.stringify(part);
  assert.equal(C.classBaseComponents(part,55,55,'vit'),null);
  assert.equal(C.classBase(part,55,55,'vit'),null);
  assert.equal(JSON.stringify(part),before);
 }
});

test('safe individual products with an unsafe intermediate sum fail closed',()=>{
 const part={base:2e13,lv:2e13,vit:-2e13};
 assert.equal(Number.isSafeInteger(Math.round(part.base*100)),true);
 assert.equal(Number.isSafeInteger(4*Math.round(part.lv*100)),true);
 assert.equal(Number.isSafeInteger(4*Math.round(part.vit*100)),true);
 assert.equal(C.classBaseComponents(part,4,4,'vit'),null);
});

test('unsafe coefficient cents are rejected even with zero attribute',()=>{
 assert.equal(C.classBaseComponents({base:25,lv:1e14,vit:1},1,0,'vit'),null);
 assert.equal(C.classBaseComponents({base:1e14,lv:0,vit:0},1,0,'vit'),null);
});

test('normal hundredths and fractional attributes retain signed flooring',()=>{
 const part={base:25.75,lv:1.25,vit:2.5},before=JSON.stringify(part);
 const x=C.classBaseComponents(part,3,0.5,'vit');
 assert.equal(x.rawCents,3075);
 assert.equal(x.base,30);
 assert.equal(C.classBase(part,3,0.5,'vit'),30);
 assert.equal(C.classBaseComponents({base:20,lv:-1.25,vit:2.5},3,2,'vit')?.rawCents,2125);
 assert.equal(JSON.stringify(part),before);
});

test('invalid input cannot convert unsafe level or stat into vitals',()=>{
 const part=classes.WARRIOR.hp;
 for(const level of [0,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])
  assert.equal(C.classBaseComponents(part,level,5,'vit'),null);
 for(const attribute of [-1,NaN,Infinity,1e308])
  assert.equal(C.classBaseComponents(part,1,attribute,'vit'),null);
});
