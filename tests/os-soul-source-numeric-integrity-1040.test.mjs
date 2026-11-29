import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsSoulEffectFamilies} from '../scripts/audit-os-soul-effects.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const real=JSON.parse(read('data/os/souls.json'));
const fx=(a=1,dir='SELF')=>({func:'EP_FUTURE_SOURCE',dir,a,b:0,min:0,max:10});
const soul=(id,effects,slots=['body'])=>({id,name:'Synthetic Soul',slots,effects});
const make=effects=>({1:soul(1,effects)});

test('entire current Soul catalog is accepted without changing any source records',()=>{
 const before=JSON.stringify(real),r=auditOsSoulEffectFamilies(real);
 const numEffects=Object.values(real).reduce((n,s)=>n+s.effects.length,0);
 const uniqueFamilies=new Set(Object.values(real).flatMap(s=>s.effects.map(e=>e.func))).size;
 assert.equal(r.summary.soulRecords,Object.keys(real).length);
 assert.equal(r.summary.effectRecords,numEffects);
 assert.equal(r.summary.uniqueEffectFamilies,uniqueFamilies);
 assert.equal(r.effectFamilies.reduce((n,f)=>n+f.effectRecords,0),numEffects);
 assert.equal(JSON.stringify(real),before);
});

test('textually noncanonical Soul keys cannot alias the same numeric ID',()=>{
 for(const key of ['01','001','1.0','1e0','+1',' 1 ']){
  const source={[key]:soul(1,[fx()])};
  assert.throws(()=>auditOsSoulEffectFamilies(source),/Malformed source Soul/);
 }
});

test('finite but unsafe Soul source magnitude is rejected in all four numeric fields',()=>{
 for(const field of ['a','b','min','max']){
  for(const amount of [1e308,-1e308,Number.MAX_SAFE_INTEGER+1,
   -(Number.MAX_SAFE_INTEGER+1)]){
   const f=fx();
   f[field]=amount;
   assert.throws(()=>auditOsSoulEffectFamilies(make([f])),/Malformed Soul effect/,
    field+'='+String(amount));
  }
 }
});

test('original signed, bounded decimal and negative Soul source values remain source only',()=>{
 const first=fx(-7.5),second={...fx(0),b:-2.25,min:-1,max:10};
 const result=auditOsSoulEffectFamilies(make([first,second]));
 assert.equal(result.summary.effectRecords,2);
 assert.equal(result.summary.negativeValues,3);
 assert.equal(result.effectFamilies[0].examples[0].a,-7.5);
 assert.equal(result.effectFamilies[0].examples[1].b,-2.25);
 assert.equal(result.effectFamilies[0].certainty,'source-parameters-only');
});

test('malformed directions cannot inject keys or ambiguous histogram signatures',()=>{
 for(const dir of ['','__proto__','constructor','TARGET;min=1','a b']){
  assert.throws(()=>auditOsSoulEffectFamilies(make([fx(1,dir)])),
   /Malformed Soul effect/);
 }
});

test('null and future uppercase digit directions remain distinct source facts',()=>{
 const r=auditOsSoulEffectFamilies(make([fx(1,null),fx(2,'FUTURE_2027_TARGET')]));
 const dirs=r.effectFamilies[0].directions;
 assert.equal(dirs.UNSPECIFIED,1);
 assert.equal(dirs.FUTURE_2027_TARGET,1);
 assert.equal(r.effectFamilies[0].certainty,'source-parameters-only');
});

test('Soul direction histogram is prototype-free and accurate across repeated EP records',()=>{
 const r=auditOsSoulEffectFamilies({
  1:soul(1,[fx(1,'SELF'),fx(-3,'SELF'),fx(0,'TARGET')]),
  2:soul(2,[fx(4,'TARGET')])
 });
 const f=r.effectFamilies[0];
 assert.equal(Object.getPrototypeOf(f.directions),null);
 assert.deepEqual({...f.directions},{SELF:2,TARGET:2});
 assert.equal(f.soulCount,2);
 assert.deepEqual(f.soulIds,[1,2]);
 assert.equal(f.effectRecords,4);
});

test('invalid future source values fail without modifying original or neighboring Soul records',()=>{
 const original=JSON.stringify(real);
 const source=make([fx(7),{...fx(8),a:Infinity}]);
 assert.throws(()=>auditOsSoulEffectFamilies(source),/Malformed Soul effect/);
 assert.equal(source[1].effects[0].a,7);
 assert.equal(JSON.stringify(real),original);
});
