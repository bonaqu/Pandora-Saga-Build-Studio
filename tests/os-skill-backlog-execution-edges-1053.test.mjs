import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildOsSkillCoverageBacklog,auditOsSkillCoverageBacklog} from
 '../scripts/audit-os-skill-coverage-backlog.mjs';
import {auditOsSkillExecutionGraph} from
 '../scripts/audit-os-skill-execution-graph.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
Function('window',read('pandora-studio-wiki-skill-insights.js'))(env);
const skill=(id,funcs=[],learnable=true)=>({
 id,name:'Synthetic',learnable,classes:{WIZARD:1},skillType:'ENEMY',
 charLevel:1,prereq:null,reqs:[],branch:'element',funcs
});
const effect=(ep,to)=>({ep,dir:'TARGET',
 fv1:[0,0,0,to],fv2:[0,0,0,0]});
const source=()=>({
 1:skill(1,[effect('EP_SKILL_EXEC',2),effect('EP_SKILL_EXEC',3)]),
 2:skill(2,[effect('EP_ONHIT_SKILL_EXEC',3)]),
 3:skill(3,[effect('EP_UNKNOWN_EFFECT',0)],false)
});
const coverage=sourceSkills=>({
 summary:{skillRecords:Object.keys(sourceSkills).length,statuses:{}},
 rows:Object.values(sourceSkills).map(s=>({
  id:s.id,status:s.learnable?'unmodeled-learnable':'internal-or-triggered-source',
  sourceModules:[]
 }))
});
const report=(sourceSkills,graph=auditOsSkillExecutionGraph(sourceSkills))=>
 buildOsSkillCoverageBacklog({skills:sourceSkills,
  classes:{WIZARD:{branchCaps:{element:80}}},
  coverage:coverage(sourceSkills),graph});

test('entire current skill execution graph remains grounded in source identities',()=>{
 const before=JSON.stringify(skills),beforeJobs=JSON.stringify(classes);
 const graph=auditOsSkillExecutionGraph(skills);
 assert.equal(graph.summary.skillCount,571);
 assert.equal(graph.summary.referenceEdges,112);
 const report=auditOsSkillCoverageBacklog({
  skills,classes,calculator:env.PandoraOSCalculator,
  wikiInsights:env.PandoraWikiSkillInsights
 });
 assert.equal(report.summary.sourceSkills,571);
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeJobs);
});

test('one source effect per edge, even when two effects target same skill',()=>{
 const src=source(),graph=auditOsSkillExecutionGraph(src);
 assert.equal(graph.summary.referenceEdges,3);
 const output=report(src,graph);
 assert.equal(output.rows.length,2);
 assert.deepEqual(output.rows[0].references.map(x=>[x.to,x.effectIndex]),[
  [2,0],[3,1]
 ]);
 assert.deepEqual(output.rows[1].references.map(x=>x.to),[3]);
});

test('fake edge between real IDs cannot enter a source-only report',()=>{
 const src=source(),graph=auditOsSkillExecutionGraph(src);
 graph.edges[0].to=3;
 assert.throws(()=>report(src,graph),/does not match source effect/);
});

test('wrong source EP family or effect index is rejected',()=>{
 for(const property of ['ep','effectIndex']){
  const src=source(),graph=auditOsSkillExecutionGraph(src);
  graph.edges[0][property]=property==='ep'?'EP_FUTURE':99;
  assert.throws(()=>report(src,graph),/does not match source effect/,property);
 }
});

test('duplicate existing source reference does not inflate priorities',()=>{
 const src=source(),graph=auditOsSkillExecutionGraph(src);
 graph.edges[1]=graph.edges[0];
 assert.throws(()=>report(src,graph),/does not match source effect/);
});

test('missing source reference fails before computing incoming priorities',()=>{
 const src=source(),graph=auditOsSkillExecutionGraph(src);
 graph.edges.pop();
 assert.throws(()=>report(src,graph),/edges disagree with source snapshot/);
});

test('a forged summary count never authorizes incorrect source relationships',()=>{
 const src=source(),graph=auditOsSkillExecutionGraph(src);
 graph.summary.referenceEdges+=1;
 assert.throws(()=>report(src,graph),/edges disagree with source snapshot/);
});

test('stringified numeric IDs are not equivalent to exact source endpoints',()=>{
 for(const property of ['from','to']){
  const src=source(),graph=auditOsSkillExecutionGraph(src);
  graph.edges[0][property]=String(graph.edges[0][property]);
  assert.throws(()=>report(src,graph),/does not match source effect/,property);
 }
});

test('stale graphs fail when a source EP target changes without size change',()=>{
 const src=source(),graph=auditOsSkillExecutionGraph(src);
 src[1].funcs[0].fv1[3]=3;
 assert.throws(()=>report(src,graph),/does not match source effect/);
});

test('non-execution EP numeric vectors never become source graph links',()=>{
 const src=source();src[2].funcs.push(effect('EP_FUTURE_NUMBER',1));
 const graph=auditOsSkillExecutionGraph(src);
 assert.equal(graph.summary.referenceEdges,3);
 const result=report(src,graph);
 assert.equal(result.rows[1].references.length,1);
});

test('valid source effects and synthetic reports stay immutable',()=>{
 const src=source(),prior=JSON.stringify(src);
 const a=report(src),b=report(src);
 assert.deepEqual(a,b);
 assert.equal(JSON.stringify(src),prior);
 assert.match(a.certainty,/source-coverage backlog only/);
});

test('synthetic summary can omit edge count without skipping edge verification',()=>{
 const src=source(),graph=auditOsSkillExecutionGraph(src);
 delete graph.summary.referenceEdges;
 assert.equal(report(src,graph).rows.length,2);
 graph.edges[0].to=3;
 assert.throws(()=>report(src,graph),/does not match source effect/);
});
