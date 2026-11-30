import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildOsSkillCoverageBacklog} from '../scripts/audit-os-skill-coverage-backlog.mjs';
import {auditOsSkillCoverageBacklog} from '../scripts/audit-os-skill-coverage-backlog.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
Function('window',read('pandora-studio-wiki-skill-insights.js'))(env);
const skill=(options={})=>({
 id:1,name:'Synthetic',learnable:true,skillType:'ENEMY',classes:{WIZARD:1},
 branch:'element',charLevel:1,prereq:null,
 reqs:[{branch:'element',amount:20}],
 funcs:[{ep:'EP_FUTURE_UNKNOWN',dir:'TARGET',
  fv1:[0,0,0,20],fv2:[0,0,0,0]}],...options
});
const one=(source=skill(),cap)=>buildOsSkillCoverageBacklog({
 skills:{1:source},
 classes:{WIZARD:{branchCaps:{element:cap}}},
 coverage:{summary:{skillRecords:1,statuses:{'unmodeled-learnable':1}},
  rows:[{id:1,status:'unmodeled-learnable',sourceModules:[]}]},
 graph:{summary:{skillCount:1},edges:[]}
});

test('current checked-in 571 skills and 28 classes retain original source-only triage',()=>{
 const before=JSON.stringify(skills),beforeClasses=JSON.stringify(classes);
 const report=auditOsSkillCoverageBacklog({
  skills,classes,calculator:env.PandoraOSCalculator,
  wikiInsights:env.PandoraWikiSkillInsights
 });
 assert.equal(report.summary.sourceSkills,571);
 assert.equal(Object.keys(classes).length,28);
 assert.equal(report.rows.length,report.summary.backlogSkills);
 assert.equal(report.summary.sourceCapCandidateSkills,
  report.rows.filter(x=>x.sourceCapCandidateClassKeys.length>0).length);
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeClasses);
});

test('valid source integer cap at threshold remains eligible for triage',()=>{
 assert.deepEqual(one(skill(),20).rows[0].sourceCapCandidateClassKeys,['WIZARD']);
 assert.equal(one(skill(),19).rows[0].classification,'source-cap-limited');
 assert.equal(one(skill({charLevel:55}),20).rows[0].classification,'source-cap-candidate');
 assert.equal(one(skill({charLevel:56}),20).rows[0].classification,'source-cap-limited');
});

test('class mastery values cannot become source-cap proof through number coercion',()=>{
 for(const bad of ['80','',true,false,[],[80],null,undefined,NaN,
  Infinity,-1,20.5,Number.MAX_SAFE_INTEGER+1]){
  const r=one(skill(),bad);
  assert.equal(r.rows[0].classification,'source-cap-limited',String(bad));
  assert.deepEqual(r.rows[0].sourceCapCandidateClassKeys,[]);
 }
});

test('missing mastery branch never counts as a zero-cost candidate',()=>{
 const r=one(skill({reqs:[{branch:'missing_branch',amount:0}]}),80);
 assert.equal(r.rows[0].classification,'source-cap-limited');
 assert.deepEqual(r.rows[0].sourceCapCandidateClassKeys,[]);
});

test('malformed current source mastery thresholds fail before backlog ranking',()=>{
 const invalid=[-1,2.5,'20',NaN,Infinity,Number.MAX_SAFE_INTEGER+1,
  null,undefined,true,[20]];
 for(const amount of invalid)
  assert.throws(()=>one(skill({reqs:[{branch:'element',amount}]})),
   /Malformed source skill requirement/,'bad '+String(amount));
});

test('malformed source requirements and char levels fail explicitly',()=>{
 for(const requirements of [null,{},'element',[],[null],
  [{branch:'',amount:20}],[{branch:'element',amount:-20}],
  [{branch:'element',amount:20.5}]]){
  if(Array.isArray(requirements)&&requirements.length===0)continue;
  assert.throws(()=>one(skill({reqs:requirements})),
   /Malformed source skill requirement/);
 }
 for(const level of [-2,1.5,NaN,Infinity,'10',true]){
  assert.throws(()=>one(skill({charLevel:level})),
   /Malformed source skill requirement/);
 }
});

test('legitimate empty requirements remain source class candidates',()=>{
 const r=one(skill({reqs:[]}),80);
 assert.equal(r.rows[0].classification,'source-cap-candidate');
 assert.deepEqual(r.rows[0].sourceCapCandidateClassKeys,['WIZARD']);
 assert.match(r.certainty,/source-coverage backlog only/);
});

test('a real unmet mastery cap does not erase source vectors or references',()=>{
 const s=skill({reqs:[{branch:'element',amount:81}]});
 const r=one(s,80),row=r.rows[0];
 assert.equal(row.classification,'source-cap-limited');
 assert.deepEqual(row.requirements,[{branch:'element',amount:81}]);
 assert.deepEqual(row.sourceVectors[0].fv1,[0,0,0,20]);
 assert.deepEqual(row.sourceEffects,['EP_FUTURE_UNKNOWN']);
});
