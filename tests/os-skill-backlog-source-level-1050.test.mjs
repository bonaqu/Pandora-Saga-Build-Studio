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
const skill=(level=1)=>({
 id:1,name:'Synthetic',learnable:true,classes:{WIZARD:1},
 skillType:'ENEMY',branch:'element',charLevel:level,prereq:null,reqs:[],
 funcs:[{ep:'EP_FUTURE_UNKNOWN',dir:'TARGET',
  fv1:[0,0,0,20],fv2:[0,0,0,0]}]
});
const audit=record=>buildOsSkillCoverageBacklog({
 skills:{1:record},classes:{WIZARD:{branchCaps:{element:80}}},
 coverage:{summary:{skillRecords:1,statuses:{'unmodeled-learnable':1}},
  rows:[{id:1,status:'unmodeled-learnable',sourceModules:[]}]},
 graph:{summary:{skillCount:1},edges:[]}
});

test('all current source skill levels are explicit nonnegative integers',()=>{
 const before=JSON.stringify(skills),beforeJobs=JSON.stringify(classes);
 for(const row of Object.values(skills))
  assert.ok(Number.isSafeInteger(row.charLevel)&&row.charLevel>=0);
 const report=auditOsSkillCoverageBacklog({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights
 });
 assert.equal(report.summary.sourceSkills,571);
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeJobs);
});

test('explicit source level zero remains valid when requirements are empty',()=>{
 const r=audit(skill(0));
 assert.equal(r.rows[0].classification,'source-cap-candidate');
 assert.equal(r.rows[0].charLevel,0);
});

test('exact source level 55 is supported without claiming a legal build',()=>{
 const r=audit(skill(55));
 assert.equal(r.rows[0].classification,'source-cap-candidate');
 assert.match(r.certainty,/candidate != legal build/);
});

test('source level above planner maximum stays visible, but limited',()=>{
 const r=audit(skill(56));
 assert.equal(r.rows[0].classification,'source-cap-limited');
 assert.equal(r.rows[0].charLevel,56);
});

test('null and missing source levels are never quietly normalized to zero',()=>{
 for(const bad of [null,undefined]){
  const row=skill(1);row.charLevel=bad;
  assert.throws(()=>audit(row),/Malformed source skill requirement/);
 }
 const missing=skill(1);delete missing.charLevel;
 assert.throws(()=>audit(missing),/Malformed source skill requirement/);
});

test('forged low-level types cannot enter the source-cap backlog',()=>{
 for(const bad of ['0','1',false,true,[],[0],{},'']){
  const row=skill(1);row.charLevel=bad;
  assert.throws(()=>audit(row),/Malformed source skill requirement/,String(bad));
 }
});

test('negative, fractional and unsafe source levels fail closed',()=>{
 for(const bad of [-1,0.5,NaN,Infinity,-Infinity,
  Number.MAX_SAFE_INTEGER+1]){
  const row=skill(1);row.charLevel=bad;
  assert.throws(()=>audit(row),/Malformed source skill requirement/,String(bad));
 }
});

test('valid source classless status is unchanged by level presence checks',()=>{
 const row=skill(1);row.classes={};
 const r=audit(row);
 assert.equal(r.rows[0].classification,'no-source-class-assignment');
 assert.deepEqual(r.rows[0].sourceCapCandidateClassKeys,[]);
});

test('source-level report stays deterministic and has no mutation',()=>{
 const row=skill(20),before=JSON.stringify(row);
 const a=audit(row),b=audit(row);
 assert.deepEqual(a,b);
 assert.equal(JSON.stringify(row),before);
});
