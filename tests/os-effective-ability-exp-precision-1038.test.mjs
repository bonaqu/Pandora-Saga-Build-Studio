import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const items=JSON.parse(read('data/os/items.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const zero={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
const gear=(id,effects,grade=0)=>['item:'+id,{id,effects},grade];

test('original signed and fractional attribute floors are preserved',()=>{
 for(const [basic,flat,percent,expected] of [
  [20,3,12.5,25],[20,-30,0,1],[100,50,-25,125],
  [100,0,-150,1],[0,20,0,20],[20,1,-0.5,20]
 ]){
  assert.equal(C.effectiveAbility(basic,flat,percent),expected);
 }
});

test('unsafe attribute product is rejected even when division or a negative sign would hide it',()=>{
 assert.equal(C.effectiveAbility(Number.MAX_SAFE_INTEGER,0,-100),null);
 assert.equal(C.effectiveAbility(Number.MAX_SAFE_INTEGER,0,0.5),null);
 assert.equal(C.effectiveAbility(1e308,0,0),null);
 assert.equal(C.effectiveAbility(1,1,1e308),null);
});

test('intermediate attribute sum must not be rescued by later negative percent',()=>{
 const max=Number.MAX_SAFE_INTEGER;
 assert.equal(C.effectiveAbility(max,1,-100),null);
 assert.equal(C.effectiveAbility(max,-max,100),null);
 assert.equal(C.effectiveAbility(20,1e308,-1e308),null);
 assert.equal(C.effectiveAbility(10,Number.MAX_SAFE_INTEGER,0),null);
});

test('no malformed source type is silently coerced into a valid attribute',()=>{
 for(const value of [true,false,'30','',[],[7],null,undefined,NaN,Infinity])
  assert.equal(C.effectiveAbility(value,0,0),null,String(value));
});

test('real published experience bonus remains separate and unchanged',()=>{
 const cape=items[18073];
 assert.equal(cape.name,'Плащ новичка');
 const x=C.experienceBonusPreview({records:[['item:18073',cape,0]]});
 assert.equal(x.entries[0].percent,5);
 assert.equal(x.verified,false);
 const hero=C.base({classData:classes.WARRIOR,
  raceData:{...zero,vit:5,str:6,agi:5,dex:5,spi:6,int:7},
  jobData:zero,allocation:zero,level:1,
  records:[['item:18073',cape,0]]});
 assert.ok(hero);
 assert.equal(hero.experienceBonus.entries[0].percent,5);
});

test('invalid finite EXP effects are isolated while signed fractional effects survive',()=>{
 const rows=[gear(909381,[
  {func:'EP_VOLUME_EXP',a:Number.MAX_SAFE_INTEGER+1},
  {func:'EP_VOLUME_EXP',a:1e308},
  {func:'EP_VOLUME_EXP',a:1.5},
  {func:'EP_VOLUME_EXP',a:-2.25},
  {func:'EP_VOLUME_EXP',a:5,min:7,max:10}
 ])];
 const before=JSON.stringify(rows);
 const result=C.experienceBonusPreview({records:rows});
 assert.deepEqual(result.entries.map(x=>x.percent),[1.5,-2.25]);
 assert.equal(JSON.stringify(rows),before);
});

test('valid EXP grade gates and unrelated channels remain separate',()=>{
 const source=gear(909382,[
  {func:'EP_VOLUME_EXP',a:8,min:4,max:10},
  {func:'EP_VOLUME_EXP',a:3,min:8,max:10},
  {func:'EP_MAXLIFE_CONST',a:25}
 ],4);
 assert.deepEqual(C.experienceBonusPreview({records:[source]}).entries.map(x=>x.percent),[8]);
 source[2]=8;
 assert.deepEqual(C.experienceBonusPreview({records:[source]}).entries.map(x=>x.percent),[8,3]);
});
