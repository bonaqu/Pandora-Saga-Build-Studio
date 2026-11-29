import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsSkillIdReferences} from '../scripts/audit-os-skill-id-references.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const effect=(ep,dir='TARGET',a=[0,0,0,0],b=[0,0,0,0])=>({
 ep,dir,fv1:a,fv2:b
});

test('all present catalog skill-ID equalities are counted without semantic claims',()=>{
 const actual=auditOsSkillIdReferences(skills),keys=Object.keys(skills);
 const ids=new Set(keys.map(Number));
 const independent=Object.values(skills).flatMap(s=>
  (s.funcs||[]).flatMap(f=>
   [...f.fv1,...f.fv2].filter(v=>Number.isSafeInteger(v)&&v>0&&ids.has(v))
  )).length;
 assert.equal(actual.certainty,'source-id-equality-only');
 assert.ok(actual.summary.skillCount>=500);
 assert.ok(actual.summary.effectCount>=1000);
 assert.ok(actual.summary.candidateCount>=100);
 assert.equal(actual.summary.candidateCount,independent);
 assert.equal(actual.candidates.length,independent);
 assert.equal(actual.byPosition.reduce((n,r)=>n+r.count,0),independent);
 assert.equal(actual.byFamily.reduce((n,r)=>n+r.count,0),independent);
 assert.equal(actual.summary.candidateFamilies,actual.byFamily.length);
 assert.ok(actual.candidates.every(x=>Number.isSafeInteger(x.from)&&
  Number.isSafeInteger(x.to)&&Object.hasOwn(skills,String(x.to))));
 assert.deepEqual(auditOsSkillIdReferences(skills),actual,
  'stable output for the exact same source');
});

test('candidate graph retains both linked ID slots, repeated effects and distinct categories',()=>{
 const fixture={
  120:{id:120,funcs:[
   effect('EP_SKILL_EXEC','TARGET',[0,0,0,121]),
   effect('EP_SKILL_EXEC_COMBO','TARGET',[0,0,0,122],[0,0,0,121]),
   effect('EP_SEAL_SKILL','TARGET',[0,0,0,121])
  ]},
  121:{id:121,funcs:[effect('EP_SKILL_EXEC','TARGET',[0,0,0,120])]},
  122:{id:122,funcs:[]}
 };
 const graph=auditOsSkillIdReferences(fixture);
 assert.equal(graph.summary.candidateCount,5);
 assert.equal(graph.summary.distinctSourceSkills,2);
 assert.equal(graph.summary.distinctTargetSkills,3);
 assert.equal(graph.candidates.filter(x=>x.from===120&&x.to===121).length,3);
 assert.ok(graph.candidates.some(x=>x.from===120&&x.to===121&&x.field==='fv2'));
 assert.ok(graph.candidates.some(x=>x.ep==='EP_SEAL_SKILL'),
  'non-execution references remain visible, never treated as proof of execution');
});

test('zero sentinels and unknown possible targets never become proven edges',()=>{
 const sample={
  120:{id:120,funcs:[
   effect('EP_SKILL_EXEC','TARGET',[0,0,0,0]),
   effect('EP_SKILL_EXEC','TARGET',[0,0,0,123456789]),
   effect('EP_SKILL_EXEC','TARGET',[0,0,0,121])
  ]},
  121:{id:121,funcs:[]}
 };
 const report=auditOsSkillIdReferences(sample);
 assert.equal(report.summary.candidateCount,1);
 assert.equal(report.summary.unresolvedPossibleReferences,1);
 assert.equal(report.unresolvedPotentialRefs[0].value,123456789);
 assert.equal(report.candidates[0].to,121);
});

test('malformed catalog identity and unsafe coefficient vectors cannot yield false links',()=>{
 const fixture={
  120:{id:120,funcs:[effect('EP_SKILL_EXEC','TARGET',[0,0,0,121])]},
  121:{id:121,funcs:[]}
 };
 assert.throws(()=>auditOsSkillIdReferences({
  ...fixture,'0120':fixture[120]
 }),/Invalid source skill/);
 const malformed=structuredClone(fixture);
 malformed[120].funcs[0].fv1[3]=Number.MAX_SAFE_INTEGER+1;
 assert.throws(()=>auditOsSkillIdReferences(malformed),/Invalid EP\/vector/);
});
