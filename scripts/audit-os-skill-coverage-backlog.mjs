#!/usr/bin/env node
// #476: triage source-only Skill Effects coverage gaps without inventing combat formulas.
// This tool reads checked-in JSON and existing deterministic inspector reports only.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditOsSkillFormulaCoverage} from './audit-os-skill-formulas.mjs';
import {auditOsSkillExecutionGraph,EXECUTION_REFERENCE_FAMILIES} from './audit-os-skill-execution-graph.mjs';

const numericSort=(a,b)=>a-b;
const statusSet=new Set(['unmodeled-learnable','source-access-limited']);
const coverageStatusNames=Object.freeze([
 'numeric-preview','coefficient-model','source-parameter',
 'qualitative-preview','passive-source','internal-or-triggered-source',
 'source-access-limited','unmodeled-learnable'
]);
const coverageStatusSet=new Set(coverageStatusNames);
const nonnegativeSourceInt=n=>Number.isSafeInteger(n)&&n>=0;
const validMasteryRequirements=skill=>Array.isArray(skill?.reqs)&&
 skill.reqs.every(req=>req&&typeof req==='object'&&!Array.isArray(req)&&
  typeof req.branch==='string'&&/^[a-z][a-z0-9_]*$/.test(req.branch)&&
  nonnegativeSourceInt(req.amount));
// An empty requirement list must not turn a missing or corrupted class
// mastery-cap map into positive evidence of skill availability.
const validSourceCapMap=job=>{
 const caps=job?.branchCaps;
 return caps&&typeof caps==='object'&&!Array.isArray(caps)&&
  Object.keys(caps).length>0&&Object.entries(caps).every(([branch,value])=>
   /^[a-z][a-z0-9_]*$/.test(branch)&&nonnegativeSourceInt(value));
};
const sourceCapCandidate=(skill,job)=>{
 const level=skill.charLevel;
 if(!nonnegativeSourceInt(level)||level>55||
    !validMasteryRequirements(skill)||!validSourceCapMap(job))return false;
 // Exact source integer caps only. Number("90"), missing branches or
 // negative / fractional thresholds cannot authorize a build candidate.
 return skill.reqs.every(req=>{
  const cap=job.branchCaps?.[req.branch];
  return nonnegativeSourceInt(cap)&&cap>=req.amount;
 });
};

export function buildOsSkillCoverageBacklog({skills,classes,coverage,graph}={}){
 if(!skills||typeof skills!=='object'||Array.isArray(skills)||
  !classes||typeof classes!=='object'||Array.isArray(classes)||
  !coverage?.rows||!Array.isArray(coverage.rows)||
  !graph?.edges||!Array.isArray(graph.edges))
  throw Error('Expected complete source, class, formula-coverage and execution-graph snapshots');
 const ids=Object.keys(skills).sort((a,b)=>Number(a)-Number(b));
 // Validate every source identity, including modeled and internal records
 // absent from the source-coverage backlog itself.
 for(const id of ids){
  const n=Number(id),record=skills[id];
  if(!Number.isSafeInteger(n)||n<=0||String(n)!==id||
     record?.id!==n||!Array.isArray(record.funcs))
   throw Error('Invalid full-source backlog skill identity '+id);
 }
 const known=new Set(ids);
 if(coverage.rows.length!==ids.length||
  coverage.summary?.skillRecords!==ids.length||
  graph.summary?.skillCount!==ids.length)
  throw Error('Coverage/graph/source snapshot sizes differ');
 const rowsById=new Map();
 const observedCoverageStatuses=Object.fromEntries(
  coverageStatusNames.map(name=>[name,0]));
 for(const entry of coverage.rows){
  const key=String(entry.id);
  if(!known.has(key)||rowsById.has(key))
   throw Error('Unmatched or duplicate formula coverage skill '+key);
  if(!coverageStatusSet.has(entry.status))
   throw Error('Unknown source formula-coverage status '+key);
  observedCoverageStatuses[entry.status]++;
  rowsById.set(key,entry);
 }
 const providedStatuses=coverage.summary?.statuses;
 if(!providedStatuses||typeof providedStatuses!=='object'||
    Array.isArray(providedStatuses))
  throw Error('Missing source formula-coverage status census');
 // Synthetic fixtures may omit counters or supply accurate partial
 // counters. Every supplied count must agree with the source rows; the
 // output always reconstructs the COMPLETE eight-status census.
 if(Object.entries(providedStatuses).some(([name,count])=>
    !coverageStatusSet.has(name)||count!==observedCoverageStatuses[name]))
  throw Error('Formula coverage status census mismatch');
 // Reconstruct the exact source execution links, not just endpoint IDs.
 // Every graph edge must correspond to one existing EP reference at its
 // original effect index, and none can disappear or be duplicated.
 const graphFamilies=new Set(EXECUTION_REFERENCE_FAMILIES),expectedEdges=new Map();
 for(const [from,skill] of Object.entries(skills)){
  for(const [effectIndex,effect] of (skill.funcs||[]).entries()){
   const to=effect?.fv1?.[3];
   if(!graphFamilies.has(effect?.ep)||!Number.isSafeInteger(to)||to<=0||
      !known.has(String(to)))continue;
   expectedEdges.set(from+':'+effectIndex,{
    from:Number(from),to,ep:effect.ep,effectIndex
   });
  }
 }
 if((graph.summary?.referenceEdges!==undefined&&
     graph.summary.referenceEdges!==expectedEdges.size)||
    graph.edges.length!==expectedEdges.size)
  throw Error('Execution graph edges disagree with source snapshot');
 const incoming=new Map(),outgoing=new Map();
 for(const edge of graph.edges){
  const key=edge.from+':'+edge.effectIndex;
  const source=expectedEdges.get(key);
  if(!source||edge.from!==source.from||edge.to!==source.to||
     edge.ep!==source.ep||edge.effectIndex!==source.effectIndex)
   throw Error('Execution graph edge does not match source effect '+key);
  expectedEdges.delete(key);
  if(!known.has(String(edge.from))||!known.has(String(edge.to)))
   throw Error('Execution edge points outside current skill snapshot');
  const target={from:edge.from,to:edge.to,ep:edge.ep,effectIndex:edge.effectIndex};
  if(!incoming.has(edge.to))incoming.set(edge.to,[]);
  if(!outgoing.has(edge.from))outgoing.set(edge.from,[]);
  incoming.get(edge.to).push(target);
  outgoing.get(edge.from).push(target);
 }
 if(expectedEdges.size)
  throw Error('Execution graph omitted source link '+expectedEdges.keys().next().value);
 const statusCounts={'unmodeled-learnable':0,'source-access-limited':0};
 const categoryCounts={
  'source-cap-candidate':0,
  'source-cap-limited':0,
  'no-source-class-assignment':0,
  'wiki-access-limited':0
 };
 const epFamilies=new Map(),types=new Map(),rows=[];
 for(const id of ids){
  const skill=skills[id],record=rowsById.get(id);
  if(skill?.id!==Number(id)||!Array.isArray(skill.funcs))
   throw Error('Malformed current OS skill '+id);
  if(!statusSet.has(record.status))continue;
  // A malformed source requirement is not "unavailable": refusing the
  // report prevents corrupted facts from being ranked as parity work.
  if(!nonnegativeSourceInt(skill.charLevel)||
     !validMasteryRequirements(skill))
   throw Error('Malformed source skill requirement '+id);
  if(skill.learnable!==true)
   throw Error('Nonlearnable source must not enter learnable backlog '+id);
  // Missing/null/zero/positive source predecessor identities are distinct.
  // Never synthesize a null parent from an absent or corrupted field.
  if(!Object.hasOwn(skill,'prereq')||!(skill.prereq===null||
   skill.prereq===0||(Number.isSafeInteger(skill.prereq)&&skill.prereq>0)))
   throw Error('Malformed source predecessor for skill '+id);
  // Source class membership is an exact integer flag. Truthy booleans,
  // strings or arrays must not impersonate a valid source class assignment.
  const sourceClasses=skill.classes;
  if(!sourceClasses||typeof sourceClasses!=='object'||
     Array.isArray(sourceClasses)||
     Object.entries(sourceClasses).some(([key,value])=>
      !/^[A-Z][A-Z0-9_]*$/.test(key)||value!==1))
   throw Error('Malformed source class assignment '+id);
  const classKeys=Object.keys(sourceClasses).sort();
  for(const key of classKeys)if(!Object.hasOwn(classes,key))
   throw Error('Unknown source class '+key+' for skill '+id);
  const capCandidateKeys=classKeys.filter(key=>sourceCapCandidate(skill,classes[key]));
  const classification=record.status==='source-access-limited'?
   'wiki-access-limited':classKeys.length===0?
    'no-source-class-assignment':capCandidateKeys.length===0?
     'source-cap-limited':'source-cap-candidate';
  const epNames=[...new Set(skill.funcs.map(f=>f.ep))].sort();
  const row={
   id:Number(id),name:String(skill.name||''),skillType:skill.skillType??null,
   status:record.status,classification,
   charLevel:skill.charLevel??null,branch:skill.branch??null,
   prereqSkillId:skill.prereq,
   requirements:(skill.reqs||[]).map(r=>({branch:r.branch,amount:r.amount})),
   sourceClassKeys:classKeys,
   sourceCapCandidateClassKeys:capCandidateKeys,
   sourceEffects:epNames,
   sourceVectors:skill.funcs.map((effect,index)=>({
    index,ep:effect.ep,dir:effect.dir??null,
    fv1:[...effect.fv1],fv2:[...effect.fv2]
   })),
   referencedBy:[...(incoming.get(Number(id))||[])],
   references:[...(outgoing.get(Number(id))||[])],
   sourceModules:[...(record.sourceModules||[])],
   accessNoticeKind:record.accessNoticeKind??null
  };
  if(row.sourceVectors.some(f=>f.fv1.length!==4||f.fv2.length!==4||
   ![...f.fv1,...f.fv2].every(Number.isFinite)))
   throw Error('Invalid source FV vector at skill '+id);
  rows.push(row);
  statusCounts[record.status]++;
  categoryCounts[classification]++;
  types.set(row.skillType,(types.get(row.skillType)||0)+1);
  for(const ep of epNames){
   if(!epFamilies.has(ep))epFamilies.set(ep,{
    ep,backlogSkillIds:[],capCandidateSkillIds:[],
    noClassSkillIds:[],sourceCapLimitedSkillIds:[],
    sourceAccessLimitedSkillIds:[]
   });
   const family=epFamilies.get(ep);
   family.backlogSkillIds.push(row.id);
   if(capCandidateKeys.length)family.capCandidateSkillIds.push(row.id);
   if(classification==='no-source-class-assignment')family.noClassSkillIds.push(row.id);
   if(classification==='source-cap-limited')family.sourceCapLimitedSkillIds.push(row.id);
   if(classification==='wiki-access-limited')family.sourceAccessLimitedSkillIds.push(row.id);
  }
 }
 const families=[...epFamilies.values()]
  .map(f=>({...f,backlogSkills:f.backlogSkillIds.length}))
  .sort((a,b)=>b.capCandidateSkillIds.length-a.capCandidateSkillIds.length||
   b.backlogSkills-a.backlogSkills||a.ep.localeCompare(b.ep,'en'));
 const typeCounts=Object.fromEntries([...types.entries()]
  .sort(([a],[b])=>String(a).localeCompare(String(b),'en')));
 return {
  source:'checked-in OS skill/classes JSON + existing read-only formula and reference audits',
  certainty:'source-coverage backlog only: class-cap candidate != legal build; EP/FV data != server formula; no production D1 access or writes',
  summary:{
   sourceSkills:ids.length,
   formulaCoverageStatuses:observedCoverageStatuses,
   backlogSkills:rows.length,
   statusCounts,categoryCounts,typeCounts,
   distinctBacklogEffectFamilies:families.length,
   distinctReferencedBacklogSkills:rows.filter(r=>r.referencedBy.length>0).length,
   sourceCapCandidateSkills:rows.filter(r=>r.sourceCapCandidateClassKeys.length>0).length
  },
  families,rows
 };
}

export function auditOsSkillCoverageBacklog({skills,classes,calculator,wikiInsights=null}={}){
 const coverage=auditOsSkillFormulaCoverage({skills,classes,calculator,wikiInsights});
 const graph=auditOsSkillExecutionGraph(skills);
 return buildOsSkillCoverageBacklog({skills,classes,coverage,graph});
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args.some(x=>x!=='--all')||args.length>1)
  throw Error('Usage: node scripts/audit-os-skill-coverage-backlog.mjs [--all]');
 const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const skills=JSON.parse(local('data/os/skills.json'));
 const classes=JSON.parse(local('data/os/classes.json'));
 const host={};
 Function('window',local('pandora-os-character-calculator.js'))(host);
 Function('window',local('pandora-studio-wiki-skill-insights.js'))(host);
 const report=auditOsSkillCoverageBacklog({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights
 });
 if(!args.includes('--all'))
  report.rows=report.rows.map(({sourceVectors,requirements,sourceModules,...row})=>row);
 console.log(JSON.stringify(report,null,2));
}
