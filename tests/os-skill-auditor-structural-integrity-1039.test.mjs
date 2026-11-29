import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsEffectFamilies} from '../scripts/audit-os-effect-families.mjs';
import {auditOsSkillFormulaCoverage} from '../scripts/audit-os-skill-formulas.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const host={};
Function('window',read('pandora-os-character-calculator.js'))(host);
const coverage=catalog=>auditOsSkillFormulaCoverage({
 skills:catalog,classes,calculator:host.PandoraOSCalculator});
const firstId=Object.keys(skills).find(id=>skills[id].funcs.length>0);
const edit=fn=>{
 const next={...skills,[firstId]:structuredClone(skills[firstId])};
 fn(next[firstId].funcs[0]);
 return next;
};
const simple=(dir,ep='EP_UNKNOWN_FUTURE')=>({
 1:{id:1,funcs:[{ep,dir,fv1:[-2.5,0,0,3.75],fv2:[0,0,4,0]}]}
});

test('coverage and canonical shape census agree for current 571 skills and 1076 effects',()=>{
 const before=JSON.stringify(skills);
 const form=coverage(skills),struct=auditOsEffectFamilies(skills);
 assert.deepEqual([
  form.summary.skillRecords,form.summary.effectRecords,form.summary.uniqueEffectTypes
 ],[struct.summary.skillCount,struct.summary.effectCount,struct.summary.distinctFamilies]);
 assert.deepEqual([
  struct.summary.skillCount,struct.summary.effectCount,struct.summary.distinctFamilies
 ],[571,1076,283]);
 assert.equal(JSON.stringify(skills),before);
});

test('unmodeled damaged effect cannot silently enter the formula coverage census',()=>{
 for(const mutate of [
  f=>{f.fv1[0]=Number.MAX_SAFE_INTEGER+1},
  f=>{f.fv2[2]=NaN},
  f=>{f.fv1=[0,0,0]},
  f=>{f.fv2=null},
  f=>{f.ep='NOT_AN_EP'}
 ]){
  assert.throws(()=>coverage(edit(mutate)),/Invalid EP\/vector/);
 }
});

test('malformed directions fail closed in both structural and formula auditors',()=>{
 for(const dir of ['','__proto__','constructor','TARGET;fv1=3','a b']){
  assert.throws(()=>auditOsEffectFamilies(simple(dir)),/Invalid EP\/vector/);
  assert.throws(()=>coverage(edit(f=>{f.dir=dir})),/Invalid EP\/vector/);
 }
});

test('a truly absent direction is rejected; explicit null is kept as unspecified',()=>{
 assert.throws(()=>auditOsEffectFamilies({1:{id:1,funcs:[{
  ep:'EP_UNKNOWN',fv1:[0,0,0,1],fv2:[0,0,0,0]}]}}),/Invalid EP\/vector/);
 const source=simple(null),a=auditOsEffectFamilies(source);
 assert.equal(a.effectFamilies[0].directions.UNSPECIFIED,1);
});

test('future uppercase direction names and signed fractional FVs remain source-shape only',()=>{
 const row=auditOsEffectFamilies(simple('UNKNOWN_RUNE_TARGET'));
 assert.equal(row.effectFamilies.length,1);
 const item=row.effectFamilies[0];
 assert.equal(item.certainty,'source-shape-only');
 assert.equal(item.directions.UNKNOWN_RUNE_TARGET,1);
 assert.equal(item.samples[0].fv1[0],-2.5);
 assert.equal(item.samples[0].fv1[3],3.75);
 assert.equal(row.summary.effectCount,1);
});

test('direction histogram is prototype-free and maps distinct source directions exactly',()=>{
 const source={1:{id:1,funcs:[
  {ep:'EP_TEST',dir:'TARGET',fv1:[0,0,0,1],fv2:[0,0,0,0]},
  {ep:'EP_TEST',dir:'CASTER',fv1:[0,0,0,2],fv2:[0,0,0,0]},
  {ep:'EP_TEST',dir:'TARGET',fv1:[0,0,0,3],fv2:[0,0,0,0]}
 ]}};
 const result=auditOsEffectFamilies(source).effectFamilies[0];
 assert.equal(Object.getPrototypeOf(result.directions),null);
 assert.deepEqual({...result.directions},{TARGET:2,CASTER:1});
 assert.equal(result.sourceShapes.reduce((n,x)=>n+x.effects,0),3);
});

test('malformed skill keys still fail with the existing explicit identity error',()=>{
 const wrong={...skills,[firstId]:{...skills[firstId],id:99}};
 assert.throws(()=>coverage(wrong),/Malformed source skill identity/);
});

test('well-formed changed future FV coefficients are never globally promoted to parity proof',()=>{
 const snapshot=JSON.stringify(skills);
 const change=edit(f=>{f.fv1[0]+=.5});
 const census=auditOsEffectFamilies(change);
 assert.equal(census.summary.skillCount,571);
 assert.equal(census.summary.effectCount,1076);
 assert.equal(census.summary.distinctFamilies,283);
 assert.equal(census.certainty.includes('do not prove'),true);
 assert.equal(JSON.stringify(skills),snapshot);
});
