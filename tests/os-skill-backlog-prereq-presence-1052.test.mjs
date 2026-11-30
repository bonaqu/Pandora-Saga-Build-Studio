import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildOsSkillCoverageBacklog,auditOsSkillCoverageBacklog} from
 '../scripts/audit-os-skill-coverage-backlog.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const host={};
Function('window',read('pandora-os-character-calculator.js'))(host);
Function('window',read('pandora-studio-wiki-skill-insights.js'))(host);
const make=prereq=>({
 id:1,name:'Synthetic',learnable:true,classes:{WIZARD:1},
 skillType:'ENEMY',branch:'element',charLevel:1,prereq,reqs:[],
 funcs:[{ep:'EP_FUTURE_UNKNOWN',dir:'TARGET',
  fv1:[0,0,0,20],fv2:[0,0,0,0]}]
});
const audit=record=>buildOsSkillCoverageBacklog({
 skills:{1:record},classes:{WIZARD:{branchCaps:{element:80}}},
 coverage:{summary:{skillRecords:1,statuses:{'unmodeled-learnable':1}},
  rows:[{id:1,status:'unmodeled-learnable',sourceModules:[]}]},
 graph:{summary:{skillCount:1},edges:[]}
});

test('entire current prerequisite source census retains null, zero and positive',()=>{
 const original=JSON.stringify(skills),beforeJobs=JSON.stringify(classes);
 let nulls=0,zeros=0,positive=0;
 for(const row of Object.values(skills)){
  assert.ok(Object.hasOwn(row,'prereq'));
  if(row.prereq===null)nulls++;
  else if(row.prereq===0)zeros++;
  else {assert.ok(Number.isSafeInteger(row.prereq)&&row.prereq>0);positive++;}
 }
 assert.deepEqual({nulls,zeros,positive},{nulls:541,zeros:2,positive:28});
 const report=auditOsSkillCoverageBacklog({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights
 });
 assert.equal(report.summary.sourceSkills,571);
 assert.equal(JSON.stringify(skills),original);
 assert.equal(JSON.stringify(classes),beforeJobs);
});

test('explicit null source parent remains null without inference',()=>{
 const row=audit(make(null)).rows[0];
 assert.equal(row.prereqSkillId,null);
 assert.equal(row.classification,'source-cap-candidate');
});

test('explicit zero placeholder remains zero, distinct from null',()=>{
 const row=audit(make(0)).rows[0];
 assert.equal(row.prereqSkillId,0);
 assert.equal(row.classification,'source-cap-candidate');
});

test('positive predecessor ID is retained as identity, not execution evidence',()=>{
 const row=audit(make(100000501)).rows[0];
 assert.equal(row.prereqSkillId,100000501);
 assert.match(audit(make(100000501)).certainty,/candidate != legal build/);
});

test('missing source predecessor is not silently treated as null',()=>{
 const record=make(null);delete record.prereq;
 assert.throws(()=>audit(record),/Malformed source predecessor/);
});

test('undefined and bogus string source parents fail closed',()=>{
 for(const bad of [undefined,'0','100000501','',true,false]){
  const record=make(null);record.prereq=bad;
  assert.throws(()=>audit(record),/Malformed source predecessor/,String(bad));
 }
});

test('fractional, negative and unsafe source parents fail closed',()=>{
 for(const bad of [-1,0.5,NaN,Infinity,-Infinity,
  Number.MAX_SAFE_INTEGER+1]){
  const record=make(null);record.prereq=bad;
  assert.throws(()=>audit(record),/Malformed source predecessor/,String(bad));
 }
});

test('array and object predecessor values cannot masquerade as zero IDs',()=>{
 for(const bad of [[],[0],[1],{}, {id:100000501}]){
  const record=make(null);record.prereq=bad;
  assert.throws(()=>audit(record),/Malformed source predecessor/);
 }
});

test('future missing positive predecessor remains source-only identity',()=>{
 const row=audit(make(777777777)).rows[0];
 assert.equal(row.prereqSkillId,777777777);
 assert.match(audit(make(777777777)).certainty,/source-coverage backlog only/);
});

test('current unrelated requirements and original source vectors are immutable',()=>{
 const record=make(0),before=JSON.stringify(record);
 const first=audit(record),second=audit(record);
 assert.deepEqual(first,second);
 assert.deepEqual(first.rows[0].sourceVectors[0].fv1,[0,0,0,20]);
 assert.equal(JSON.stringify(record),before);
});
