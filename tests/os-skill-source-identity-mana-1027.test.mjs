import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsEffectFamilies} from '../scripts/audit-os-effect-families.mjs';
import {auditOsSkillFormulaCoverage} from '../scripts/audit-os-skill-formulas.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const host={};
Function('window',read('pandora-os-character-calculator.js'))(host);
const calculator=host.PandoraOSCalculator;

test('the checked-in OS skill catalog has only canonical safe source IDs and vectors',()=>{
 const result=auditOsEffectFamilies(skills);
 const sourceRecords=Object.values(skills);
 const effectCount=sourceRecords.reduce((sum,s)=>sum+s.funcs.length,0);
 const families=new Set(sourceRecords.flatMap(s=>s.funcs.map(f=>f.ep)));
 assert.ok(sourceRecords.length>=500&&effectCount>=1000&&families.size>=250,
  'check a full current source snapshot, not an empty/malformed subset');
 assert.equal(result.summary.skillCount,sourceRecords.length);
 assert.equal(result.summary.effectCount,effectCount);
 assert.equal(result.summary.distinctFamilies,families.size);
 assert.ok(result.effectFamilies.every(f=>f.certainty==='source-shape-only'));
});

test('effect census rejects an ID alias instead of double-counting a skill',()=>{
 const sample={123:{id:123,funcs:[{
  ep:'EP_DAMAGERATE_CONST',dir:'TARGET',
  fv1:[0,0,10,5],fv2:[0,0,0,0]
 }]}};
 assert.equal(auditOsEffectFamilies(sample).summary.skillCount,1);
 for(const key of ['00123','1.23e2','123.0']){
  assert.throws(()=>auditOsEffectFamilies({[key]:sample[123]}),
   /Invalid source skill/);
 }
});

test('effect census refuses unsafe magnitudes but preserves valid fractional source shapes',()=>{
 const sample={123:{id:123,funcs:[{
  ep:'EP_DAMAGERATE_CONST',dir:'TARGET',
  fv1:[0,0,10,5],fv2:[0,0,0,0]
 }]}};
 const bad=structuredClone(sample);
 bad[123].funcs[0].fv1[2]=Number.MAX_SAFE_INTEGER+1;
 assert.throws(()=>auditOsEffectFamilies(bad),/Invalid EP\/vector/);
 const fractional=structuredClone(sample);
 fractional[123].funcs[0].fv1[2]=0.5;
 assert.equal(auditOsEffectFamilies(fractional).summary.effectCount,1);
});

test('formula coverage rejects alias skill identities before inspecting any model',()=>{
 const modules=['scalingSkillPreview','healingSpellsPreview',
  'periodicRecoveryPreview','songSkillPreview','resistanceSkillChoices',
  'skillExecutionChains','craftingSkillPreview','trapSkillCostPreview',
  'complexSkillSourcePreview','statusApplicationPreview','enemyDebuffPreview',
  'tacticalSkillPreview','rangedAmmoPreview','combatTechniquePreview',
  'specializedSkillPreview','supportEffectPreview','situationalSkillPreview'];
 const stub=Object.fromEntries(modules.map(x=>[x,()=>({})]));
 for(const key of ['00123','123.0']){
  assert.throws(()=>auditOsSkillFormulaCoverage({
   skills:{[key]:{id:123,funcs:[]}},classes:{},calculator:stub
  }),/Malformed source skill identity/);
 }
});

test('mana cost preserves the Remaked INT-squared floor for safe source values',()=>{
 const result=calculator.combatPreview({
  stats:{str:10,dex:10,agi:10,int:50},level:1,jobKey:'WARRIOR'
 });
 assert.ok(result,'ordinary combat preview remains available');
 assert.equal(result.manaCost.intReduction,2);
 assert.equal(result.manaCost.base,98);
 assert.equal(result.manaCost.remaining,98);
});

test('unsafe INT-squared intermediate cannot be advertised as a mana-cost coefficient',()=>{
 const result=calculator.combatPreview({
  stats:{str:10,dex:10,agi:10,int:100000000},level:1,jobKey:'WARRIOR'
 });
 assert.ok(result,'unrelated combat parameters remain available');
 assert.equal(result.manaCost,null);
 assert.ok(Number.isSafeInteger(result.castingSpeed.known));
});
