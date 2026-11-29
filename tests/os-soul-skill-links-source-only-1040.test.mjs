import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditOsSoulSkillLinks} from '../scripts/audit-os-soul-skill-links.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const souls=JSON.parse(read('data/os/souls.json'));
const audit=(modifiedSouls=souls,modifiedSkills=skills)=>
 auditOsSoulSkillLinks({souls:modifiedSouls,skills:modifiedSkills});
const cloneSoul=id=>({...souls,[id]:structuredClone(souls[id])});

test('six current Soul on-hit source IDs equal six actual skill catalog IDs',()=>{
 const r=audit();
 assert.deepEqual([r.summary.soulRecords,r.summary.skillRecords,
  r.summary.onHitSourceRows,r.summary.matchedSkillIds,r.summary.unresolvedOrNonId],
  [115,571,6,6,0]);
 const expected=[
  [101009,430001002,5],[101010,500000002,4],
  [101011,500000003,4],[101012,500000001,4],
  [101021,500000004,4],[101022,500000000,5]
 ];
 assert.deepEqual(r.links.map(x=>[x.soulId,x.matchedSkillId,x.rawB]),expected);
 for(const row of r.links){
  assert.equal(row.status,'source-id-equality-candidate');
  assert.equal(row.executionVerified,false);
  assert.equal(row.probabilityVerified,false);
 }
});

test('an absent target stays unresolved without guessing a proc or inventing a missing skill',()=>{
 const next=cloneSoul(101009);
 next[101009].effects.find(e=>e.func==='EP_ONHIT_SKILL_EXEC').a=Number.MAX_SAFE_INTEGER;
 const r=audit(next);
 assert.equal(r.summary.matchedSkillIds,5);
 assert.equal(r.summary.unresolvedOrNonId,1);
 const first=r.links[0];
 assert.equal(first.rawA,Number.MAX_SAFE_INTEGER);
 assert.equal(first.matchedSkillId,null);
 assert.equal(first.status,'unresolved-or-non-id');
 assert.equal(first.executionVerified,false);
});

test('fractional a is never rounded into a linked skill ID',()=>{
 const next=cloneSoul(101010);
 next[101010].effects.find(e=>e.func==='EP_ONHIT_SKILL_EXEC').a=500000002.5;
 const r=audit(next);
 assert.equal(r.links[1].matchedSkillId,null);
 assert.equal(r.links[1].rawA,500000002.5);
 assert.equal(r.summary.unresolvedOrNonId,1);
});

test('raw b field can change without asserting an observed trigger probability',()=>{
 const next=cloneSoul(101009);
 next[101009].effects.find(e=>e.func==='EP_ONHIT_SKILL_EXEC').b=12.5;
 const r=audit(next);
 assert.equal(r.links[0].matchedSkillId,430001002);
 assert.equal(r.links[0].rawB,12.5);
 assert.equal(r.links[0].probabilityVerified,false);
 assert.match(r.certainty,/does not prove execution/);
});

test('invalid Soul or skill source vector rejects the entire ID-link census',()=>{
 const invalid=cloneSoul(101009);
 invalid[101009].effects[0].a=1e308;
 assert.throws(()=>audit(invalid),/Malformed Soul effect/);
 const brokenSkills=structuredClone(skills);
 const first=Object.keys(brokenSkills).find(id=>brokenSkills[id].funcs.length>0);
 brokenSkills[first].funcs[0].fv2[3]=Infinity;
 assert.throws(()=>audit(souls,brokenSkills),/Invalid EP\/vector/);
});

test('read-only report is deterministic and does not change any original source record',()=>{
 const a=JSON.stringify(souls),b=JSON.stringify(skills);
 assert.deepEqual(audit(),audit());
 assert.equal(JSON.stringify(souls),a);
 assert.equal(JSON.stringify(skills),b);
});
