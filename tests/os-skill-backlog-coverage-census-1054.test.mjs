import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildOsSkillCoverageBacklog,auditOsSkillCoverageBacklog} from
 '../scripts/audit-os-skill-coverage-backlog.mjs';
import {auditOsSkillExecutionGraph} from
 '../scripts/audit-os-skill-execution-graph.mjs';
import {auditOsSkillFormulaCoverage} from
 '../scripts/audit-os-skill-formulas.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const classes=JSON.parse(read('data/os/classes.json'));
const host={};
Function('window',read('pandora-os-character-calculator.js'))(host);
Function('window',read('pandora-studio-wiki-skill-insights.js'))(host);
const keys=['numeric-preview','coefficient-model','source-parameter',
 'qualitative-preview','passive-source','internal-or-triggered-source',
 'source-access-limited','unmodeled-learnable'];
const skill=(id,learnable=true)=>({
 id,name:'Synthetic',learnable,classes:learnable?{WIZARD:1}:{},
 skillType:'ENEMY',charLevel:1,prereq:null,reqs:[],branch:'element',
 funcs:[{ep:'EP_FUTURE_EFFECT',dir:'TARGET',
  fv1:[0,0,0,20],fv2:[0,0,0,0]}]
});
const source=()=>({1:skill(1),2:skill(2),3:skill(3,false)});
const coverage=src=>{
 const statuses=['numeric-preview','unmodeled-learnable',
  'internal-or-triggered-source'];
 return {summary:{skillRecords:3,statuses:{}},
  rows:Object.values(src).map((s,i)=>({
   id:Number(Object.keys(src)[i]),status:statuses[i],sourceModules:[]
  }))};
};
const report=(src,c=coverage(src),g=auditOsSkillExecutionGraph(source()))=>
 buildOsSkillCoverageBacklog({skills:src,
  classes:{WIZARD:{branchCaps:{element:80}}},coverage:c,graph:g});

test('entire current formula source census equals exact coverage statuses',()=>{
 const before=JSON.stringify(skills),beforeJobs=JSON.stringify(classes);
 const sourceCoverage=auditOsSkillFormulaCoverage({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights
 });
 const actual=auditOsSkillCoverageBacklog({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights
 });
 assert.equal(actual.summary.sourceSkills,571);
 assert.equal(Object.keys(sourceCoverage.summary.statuses).length,8);
 assert.deepEqual(actual.summary.formulaCoverageStatuses,
  sourceCoverage.summary.statuses);
 assert.equal(Object.values(actual.summary.formulaCoverageStatuses)
  .reduce((n,count)=>n+count,0),571);
 assert.equal(JSON.stringify(skills),before);
 assert.equal(JSON.stringify(classes),beforeJobs);
});

test('full synthetic census reconstructs all statuses without mutating data',()=>{
 const src=source(),original=JSON.stringify(src);
 const out=report(src);
 assert.equal(out.summary.backlogSkills,1);
 assert.equal(out.summary.formulaCoverageStatuses['numeric-preview'],1);
 assert.equal(out.summary.formulaCoverageStatuses['unmodeled-learnable'],1);
 assert.equal(out.summary.formulaCoverageStatuses['internal-or-triggered-source'],1);
 assert.equal(Object.keys(out.summary.formulaCoverageStatuses).length,8);
 assert.equal(JSON.stringify(src),original);
});

test('a wrong complete summary count cannot suppress an unmodeled source',()=>{
 const src=source(),c=coverage(src);
 c.summary.statuses=Object.fromEntries(keys.map(k=>[k,0]));
 assert.throws(()=>report(src,c),/Formula coverage status census mismatch/);
});

test('valid partial synthetic summary is independently completed',()=>{
 const src=source(),c=coverage(src);
 c.summary.statuses={'unmodeled-learnable':1};
 const out=report(src,c).summary.formulaCoverageStatuses;
 assert.equal(Object.keys(out).length,8);
 assert.equal(out['numeric-preview'],1);
 assert.equal(out['unmodeled-learnable'],1);
});

test('a false partial status count cannot masquerade as real source data',()=>{
 const src=source(),c=coverage(src);
 c.summary.statuses={'unmodeled-learnable':0};
 assert.throws(()=>report(src,c),/Formula coverage status census mismatch/);
});

test('an extra unknown status key cannot inflate source coverage',()=>{
 const src=source(),c=coverage(src);
 c.summary.statuses=Object.fromEntries([...keys.map(k=>[k,0]),['forged',1]]);
 assert.throws(()=>report(src,c),/Formula coverage status census mismatch/);
});

test('unknown or missing row statuses cannot disappear without error',()=>{
 for(const bad of ['unknown-status','',null,undefined,123]){
  const src=source(),c=coverage(src);c.rows[0].status=bad;
  assert.throws(()=>report(src,c),/Unknown source formula-coverage status/);
 }
});

test('missing or malformed overall summary is not accepted as evidence',()=>{
 for(const bad of [null,undefined,false,[],123]){
  const src=source(),c=coverage(src);
  c.summary.statuses=bad;
  assert.throws(()=>report(src,c),/Missing source formula-coverage status census/);
 }
});

test('noncanonical IDs and corrupted records are detected even when modeled',()=>{
 const baseline=source(),graph=auditOsSkillExecutionGraph(baseline);
 for(const mutation of [
  src=>{src['01']=src[1];delete src[1];},
  src=>{src[1].id=999;},
  src=>{delete src[1].funcs;}
 ]){
  const src=source();mutation(src);
  const c=coverage(src);
  assert.throws(()=>report(src,c,graph),/Invalid full-source backlog skill identity/);
 }
});

test('full status count can be independently verified and accepted',()=>{
 const src=source(),c=coverage(src);
 const counts=Object.fromEntries(keys.map(k=>[k,0]));
 for(const row of c.rows)counts[row.status]++;
 c.summary.statuses=counts;
 assert.deepEqual(report(src,c).summary.formulaCoverageStatuses,counts);
});

test('all source status rows must remain distinct and in the catalog',()=>{
 const src=source(),c=coverage(src);
 c.rows[1].id=c.rows[0].id;
 assert.throws(()=>report(src,c),/Unmatched or duplicate formula coverage skill/);
});

test('valid source census is deterministic and does not invent formula parity',()=>{
 const src=source(),c=coverage(src),before=JSON.stringify(c);
 assert.deepEqual(report(src,c),report(src,c));
 assert.equal(JSON.stringify(c),before);
 assert.match(report(src,c).certainty,/EP\/FV data != server formula/);
});
