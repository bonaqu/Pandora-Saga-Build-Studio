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
const baseSkill=assigned=>({
 id:1,name:'Synthetic',learnable:true,classes:assigned,
 charLevel:1,prereq:null,reqs:[{branch:'element',amount:20}],
 skillType:'ENEMY',branch:'element',
 funcs:[{ep:'EP_FUTURE_TEST',dir:'TARGET',
  fv1:[0,0,0,20],fv2:[0,0,0,0]}]
});
const audit=assigned=>buildOsSkillCoverageBacklog({
 skills:{1:baseSkill(assigned)},
 classes:{WIZARD:{branchCaps:{element:80}}},
 coverage:{summary:{skillRecords:1,statuses:{'unmodeled-learnable':1}},
  rows:[{id:1,status:'unmodeled-learnable',sourceModules:[]}]},
 graph:{summary:{skillCount:1},edges:[]}
});

test('all current learnable source class flags retain exact identity',()=>{
 const before=JSON.stringify(skills),beforeClasses=JSON.stringify(classes);
 let flags=0;
 for(const skill of Object.values(skills)){
  for(const v of Object.values(skill.classes||{})){
   assert.equal(v,1);
   flags++;
  }
 }
 assert.equal(flags,5700);
 const report=auditOsSkillCoverageBacklog({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights
 });
 assert.equal(report.summary.sourceSkills,571);
 assert.equal(report.summary.backlogSkills,report.rows.length);
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeClasses);
});

test('a numeric one is a real source class candidate, not an actual legal hero proof',()=>{
 const report=audit({WIZARD:1});
 assert.deepEqual(report.rows[0].sourceClassKeys,['WIZARD']);
 assert.deepEqual(report.rows[0].sourceCapCandidateClassKeys,['WIZARD']);
 assert.equal(report.rows[0].classification,'source-cap-candidate');
 assert.match(report.certainty,/class-cap candidate != legal build/);
});

test('invalid truthy class flags cannot silently become source membership',()=>{
 for(const bad of [true,'1','yes',[],[1],{},2,0.5,-1,
  Number.MAX_SAFE_INTEGER+1,Infinity]){
  assert.throws(()=>audit({WIZARD:bad}),/Malformed source class assignment/,
   String(bad));
 }
});

test('invalid falsy class flags are rejected instead of hiding source assignments',()=>{
 for(const bad of [false,0,'',null,undefined,NaN]){
  assert.throws(()=>audit({WIZARD:bad}),/Malformed source class assignment/,
   String(bad));
 }
});

test('unknown or delimiter-injection source class keys fail safely',()=>{
 assert.throws(()=>audit({UNKNOWN_CLASS:1}),/Unknown source class/);
 for(const key of ['__proto__','WIZARD;skill=1','wizard','WIZARD SPACE']){
  const assigned=Object.fromEntries([[key,1]]);
  assert.throws(()=>audit(assigned),/Malformed source class assignment/);
 }
});

test('source record with no assigned class remains unproven, not WIZARD',()=>{
 const report=audit({});
 assert.deepEqual(report.rows[0].sourceClassKeys,[]);
 assert.deepEqual(report.rows[0].sourceCapCandidateClassKeys,[]);
 assert.equal(report.rows[0].classification,'no-source-class-assignment');
});

test('an array or absent source membership map cannot masquerade as empty class access',()=>{
 for(const invalid of [[],[1],null,undefined,'WIZARD',true]){
  assert.throws(()=>audit(invalid),/Malformed source class assignment/);
 }
});

test('current source assignment report stays deterministic and immutable',()=>{
 const source=JSON.stringify(skills),job=JSON.stringify(classes);
 const report=()=>auditOsSkillCoverageBacklog({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights
 });
 const first=report(),second=report();
 assert.deepEqual(first,second);
 assert.equal(JSON.stringify(skills),source);
 assert.equal(JSON.stringify(classes),job);
});
