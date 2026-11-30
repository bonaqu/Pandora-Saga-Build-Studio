import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsClassLevelSkillMatrix} from
 '../scripts/audit-os-class-level-skill-matrix-476.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const scenario=(catalog=skills,jobs=classes,maxLevel=3)=>
 auditOsClassLevelSkillMatrix({skills:catalog,classes:jobs,
  calculator:env.PandoraOSCalculator,maxLevel});
const miniSkill=(id,funcs=[])=>({id,name:'Synthetic',learnable:true,
 classes:{WIZARD:1},funcs});
const validEffect=()=>({ep:'EP_FUTURE_MODEL_UNKNOWN',dir:'TARGET',
 fv1:[-2.5,0,0,3.75],fv2:[0,0,4,0]});
const noPreview={scalingSkillPreview:()=>({
 verified:false,offense:[],defense:[],movement:[],utility:[]
})};
const synthetic=source=>auditOsClassLevelSkillMatrix({
 skills:source,classes:{WIZARD:{branchCaps:{element:80}}},
 calculator:noPreview,maxLevel:3
});

test('entire current source census accompanies the 28-class source matrix',()=>{
 const before=JSON.stringify(skills),beforeClasses=JSON.stringify(classes);
 const report=scenario(skills,classes,55);
 assert.deepEqual(report.sourceCounts,{
  skillRecords:571,effectRecords:1076,distinctEffectFamilies:283
 });
 assert.equal(report.parameters.classes,28);
 assert.equal(report.totals.scenarios,1540);
 assert.equal(report.totals.errors,0,JSON.stringify(report.problems));
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeClasses);
});

test('a malformed source never disappears merely because preview ignores its skill',()=>{
 const broken={1:miniSkill(1,[validEffect()]),
  2:miniSkill(2,[{...validEffect(),fv1:[0,0,0]}])};
 assert.throws(()=>synthetic(broken),/Invalid EP\/vector/);
});

test('nonfinite and unsafe FV magnitudes fail the whole class matrix',()=>{
 for(const bad of [NaN,Infinity,-Infinity,1e308,Number.MAX_SAFE_INTEGER+1]){
  const broken={1:miniSkill(1,[{...validEffect(),fv2:[bad,0,0,0]}])};
  assert.throws(()=>synthetic(broken),/Invalid EP\/vector/);
 }
});

test('invalid EP family and source directions are rejected before scenario loops',()=>{
 for(const patch of [
  {ep:'UNSAFE_NAME'},
  {dir:'__proto__'},
  {dir:'TARGET;fv1=0'},
  {dir:undefined}
 ]){
  assert.throws(()=>synthetic({1:miniSkill(1,[{...validEffect(),...patch}])}),
   /Invalid EP\/vector/);
 }
});

test('malformed key aliases and mismatched skill IDs cannot be silently ignored',()=>{
 assert.throws(()=>synthetic({'01':miniSkill(1,[validEffect()])}),
  /Invalid source skill/);
 assert.throws(()=>synthetic({1:miniSkill(2,[validEffect()])}),
  /Invalid source skill/);
});

test('future well-formed signed fractional EP source remains source-only',()=>{
 const row=synthetic({1:miniSkill(1,[validEffect()])});
 assert.deepEqual(row.sourceCounts,{
  skillRecords:1,effectRecords:1,distinctEffectFamilies:1
 });
 assert.equal(row.totals.scenarios,3);
 assert.equal(row.totals.numericRows,0);
 assert.equal(row.totals.errors,0);
 assert.match(row.certainty,/source-contract regression only/);
});

test('one valid zero-effect skill still runs synthetic class-level cases',()=>{
 const row=synthetic({1:miniSkill(1,[])});
 assert.deepEqual(row.sourceCounts,{
  skillRecords:1,effectRecords:0,distinctEffectFamilies:0
 });
 assert.equal(row.totals.scenarios,3);
 assert.deepEqual(row.problems,[]);
});
