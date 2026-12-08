import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {legacyWeaponStage,currentWeaponStage,auditWeaponStages}
 from '../scripts/audit-remaked-weapon-stages.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};Function('window',read('pandora-os-character-calculator.js'))(env);
const T=JSON.parse(read('data/os/tables.json')).weaponPlus;
test('1540 OS source-stage vectors retain their real current calculator outcome',()=>{
 const original=JSON.stringify(T),result=auditWeaponStages({
  weaponPlus:T,calculator:env.PandoraOSCalculator});
 assert.equal(result.vectorCount,28*5*11);
 assert.equal(result.modelMatches,1540);
 assert.equal(result.differentFromRemaked,1435);
 assert.equal(result.noGradeDifferent,98);
 assert.equal(result.gradeTenDifferent,140);
 assert.deepEqual(result.example,{str:120,weaponBase:100,grade:10,
  remakedLegacy:358,studioSourceModel:289});
 assert.equal(result.serverParityProved,false);
 assert.equal(result.modelStatus,'unverified-final-attack');
 assert.equal(JSON.stringify(T),original);
});
test('historical Remaked STR tiers differ from current OS source stages',()=>{
 for(const [str,grade,old,now] of [
  [20,0,112,112],[100,10,305,257],[120,0,235,232],
  [120,10,358,289],[130,10,388,306],[140,10,393,325]
 ]){
  assert.equal(legacyWeaponStage({str,weaponBase:100,grade}),old);
  assert.equal(currentWeaponStage({str,weaponBase:100,grade,weaponPlus:T}),now);
  assert.equal(env.PandoraOSCalculator.weaponAttackPreview({str,weapon:{W:100},
   grade,weaponPlus:T})?.known,now);
 }
});
test('unknown source and false verified status cannot pass the audit',()=>{
 const altered=structuredClone(T);altered[10].ratio='25';
 assert.throws(()=>auditWeaponStages({weaponPlus:altered,
  calculator:env.PandoraOSCalculator}),/tier 10/);
 assert.throws(()=>auditWeaponStages({weaponPlus:{...T,11:{ratio:30,flat:33}},
  calculator:env.PandoraOSCalculator}),/ten OS/);
 assert.throws(()=>auditWeaponStages({weaponPlus:T,
  calculator:{weaponAttackPreview:()=>({known:42,verified:false})}}),/diverged/);
 assert.throws(()=>auditWeaponStages({weaponPlus:T,
  calculator:{weaponAttackPreview:opts=>({
   ...env.PandoraOSCalculator.weaponAttackPreview(opts),verified:true})}}),/diverged/);
 for(const args of [{str:-1,weaponBase:100,grade:0},
  {str:120,weaponBase:1.5,grade:0},{str:120,weaponBase:100,grade:11}])
  assert.throws(()=>legacyWeaponStage(args),/Invalid bounded/);
});
test('full audit report retains every deterministic source-stage pair',()=>{
 const full=auditWeaponStages({weaponPlus:T,
  calculator:env.PandoraOSCalculator,includeRows:true});
 assert.equal(full.rows.length,1540);
 assert.equal(full.rows.filter(x=>x.remakedLegacy!==x.studioSourceModel).length,
  full.differentFromRemaked);
});
