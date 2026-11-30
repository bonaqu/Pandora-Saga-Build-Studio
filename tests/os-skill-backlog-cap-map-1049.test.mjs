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
const skill=reqs=>({
 id:1,name:'Synthetic',learnable:true,classes:{WIZARD:1},
 skillType:'ENEMY',branch:'element',charLevel:1,prereq:null,reqs,
 funcs:[{ep:'EP_FUTURE_UNKNOWN',dir:'TARGET',
  fv1:[0,0,0,20],fv2:[0,0,0,0]}]
});
const audit=(caps,reqs=[])=>buildOsSkillCoverageBacklog({
 skills:{1:skill(reqs)},classes:{WIZARD:{branchCaps:caps}},
 coverage:{summary:{skillRecords:1,statuses:{'unmodeled-learnable':1}},
  rows:[{id:1,status:'unmodeled-learnable',sourceModules:[]}]},
 graph:{summary:{skillCount:1},edges:[]}
});
const candidate=(caps,reqs=[])=>audit(caps,reqs).rows[0].classification;

test('all current class cap tables are canonical and snapshots stay immutable',()=>{
 const before=JSON.stringify(skills),beforeJobs=JSON.stringify(classes);
 for(const [job,source] of Object.entries(classes)){
  assert.ok(source.branchCaps && !Array.isArray(source.branchCaps),job);
  assert.ok(Object.keys(source.branchCaps).length>0,job);
  for(const [name,value] of Object.entries(source.branchCaps)){
   assert.match(name,/^[a-z][a-z0-9_]*$/);
   assert.ok(Number.isSafeInteger(value)&&value>=0,job+':'+name);
  }
 }
 const report=auditOsSkillCoverageBacklog({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights
 });
 assert.equal(report.summary.sourceSkills,571);
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeJobs);
});

test('real empty requirements with a valid class cap map remain source candidates',()=>{
 assert.equal(candidate({element:0}),'source-cap-candidate');
 assert.equal(candidate({element:80}),'source-cap-candidate');
 assert.match(audit({element:80}).certainty,/candidate != legal build/);
});

test('missing class cap maps cannot prove availability for zero requirements',()=>{
 for(const bad of [null,undefined,0,false,true,[],[10],'80']){
  assert.equal(candidate(bad),'source-cap-limited',String(bad));
 }
});

test('empty map and nonnumeric cap values cannot prove an empty requirement',()=>{
 assert.equal(candidate({}),'source-cap-limited');
 for(const bad of ['80','',null,undefined,true,false,NaN,
  Infinity,-1,20.5,Number.MAX_SAFE_INTEGER+1]){
  assert.equal(candidate({element:bad}),'source-cap-limited',
   String(bad));
 }
});

test('an unrelated damaged mastery branch invalidates class cap proof',()=>{
 for(const bad of ['80',NaN,Infinity,-1,0.5,undefined]){
  assert.equal(candidate({element:80,warding:bad}),
   'source-cap-limited',String(bad));
 }
});

test('bad cap branch names cannot be treated as trustworthy structure',()=>{
 for(const name of ['','Element','__proto__','element;polluted',
  'element space']){
  const caps=Object.fromEntries([[name,80]]);
  assert.equal(candidate(caps),'source-cap-limited',name);
 }
});

test('real requirement at exact threshold still uses safe numeric values',()=>{
 const req=[{branch:'element',amount:20}];
 assert.equal(candidate({element:20},req),'source-cap-candidate');
 assert.equal(candidate({element:19},req),'source-cap-limited');
 assert.equal(candidate({element:21},req),'source-cap-candidate');
});

test('a missing mastery key is not a valid zero-cost branch',()=>{
 const req=[{branch:'missing_branch',amount:0}];
 assert.equal(candidate({element:80},req),'source-cap-limited');
});

test('classification is stable and read-only with malformed optional caps',()=>{
 const caps={element:80,warding:'20'};
 const source=JSON.stringify(caps);
 const a=audit(caps),b=audit(caps);
 assert.deepEqual(a,b);
 assert.equal(a.summary.sourceCapCandidateSkills,0);
 assert.equal(a.rows[0].sourceVectors[0].fv1[3],20);
 assert.equal(JSON.stringify(caps),source);
});
