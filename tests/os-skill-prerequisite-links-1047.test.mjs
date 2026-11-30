import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsSkillPrerequisites} from '../scripts/audit-os-skill-prerequisites.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const fx=(id,prereq,funcs=[])=>({id,name:'Synthetic',
 learnable:true,classes:{},prereq,funcs});
const EP=(num=0)=>({ep:'EP_FUTURE',dir:'TARGET',
 fv1:[0,0,0,num],fv2:[0,0,0,0]});

test('entire 571 source skill catalog yields 28 exact predecessor links',()=>{
 const original=JSON.stringify(skills),r=auditOsSkillPrerequisites(skills);
 assert.deepEqual(r.summary,{
  sourceSkills:571,sourceEffects:1076,explicitPredecessors:28,
  resolvedPredecessors:28,unresolvedPredecessors:0,
  zeroPlaceholders:2,noPredecessor:541,distinctParentIds:24,cycleCount:0
 });
 assert.deepEqual(r.links.map(x=>x.skillId),
  [...r.links.map(x=>x.skillId)].sort((a,b)=>a-b));
 assert.equal(JSON.stringify(skills),original);
});

test('verified source ID equality is not claimed to be runtime execution',()=>{
 const r=auditOsSkillPrerequisites(skills);
 assert.ok(r.links.some(x=>x.skillId===100002002&&x.predecessorId===100002001));
 assert.ok(r.links.some(x=>x.skillId===110101002&&x.predecessorId===110101001));
 assert.ok(r.links.every(x=>x.status==='source-id-reference'&&
  x.executionVerified===false));
 assert.match(r.certainty,/does not prove learning/);
});

test('null and explicit zero remain distinct source facts',()=>{
 const r=auditOsSkillPrerequisites({
  1:fx(1,null),2:fx(2,0),3:fx(3,1)
 });
 assert.deepEqual(r.noPredecessor,[1]);
 assert.deepEqual(r.zeroPlaceholders,[2]);
 assert.equal(r.links.length,1);
});

test('unresolved positive parent is reported, not invented or silently removed',()=>{
 const r=auditOsSkillPrerequisites({1:fx(1,999999999)});
 assert.equal(r.summary.unresolvedPredecessors,1);
 assert.equal(r.summary.resolvedPredecessors,0);
 assert.equal(r.unresolved[0].predecessorId,999999999);
 assert.equal(r.unresolved[0].status,'unresolved-source-id');
});

test('fractional, coerced, negative and unsafe source predecessors fail closed',()=>{
 for(const bad of ['1',true,false,-1,-1.5,2.5,NaN,Infinity,
  Number.MAX_SAFE_INTEGER+1,undefined]){
  assert.throws(()=>auditOsSkillPrerequisites({1:fx(1,bad)}),
   /Malformed source predecessor/);
 }
});

test('single self-cycle and multi-skill parent cycles are inventoried',()=>{
 const self=auditOsSkillPrerequisites({1:fx(1,1)});
 assert.deepEqual(self.cycles,[[1,1]]);
 const loop=auditOsSkillPrerequisites({
  1:fx(1,2),2:fx(2,3),3:fx(3,1)
 });
 assert.deepEqual(loop.cycles,[[1,2,3,1]]);
 assert.equal(loop.summary.cycleCount,1);
});

test('even unrelated malformed EP/FV data blocks the full-source report',()=>{
 const invalid={1:fx(1,null,[EP(0)]),2:fx(2,null,[EP(1)])};
 invalid[2].funcs[0].fv2[2]=Number.MAX_SAFE_INTEGER+1;
 assert.throws(()=>auditOsSkillPrerequisites(invalid),/Invalid EP\/vector/);
});

test('predecessor audit is deterministic, read-only and independent of class access',()=>{
 const src={1:fx(1,null),2:fx(2,1)};
 src[2].classes={WARRIOR:1};
 const before=JSON.stringify(src);
 assert.deepEqual(auditOsSkillPrerequisites(src),auditOsSkillPrerequisites(src));
 assert.equal(JSON.stringify(src),before);
 assert.equal(auditOsSkillPrerequisites(src).summary.resolvedPredecessors,1);
});
