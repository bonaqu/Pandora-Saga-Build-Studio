#!/usr/bin/env node
// #476: conservative catalog ID-match census. Numeric equality is NOT
// evidence that an effect executes another skill or proves combat semantics.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditOsEffectFamilies} from './audit-os-effect-families.mjs';

const possibleExecutionName=ep=>/^EP_SKILL_EXEC(?:_|$)|^EP_ONHIT_SKILL_EXEC|^EP_ONMISS_SKILL_EXEC|^EP_ONHIT_CASTING_TARGET/.test(ep);
const byCountThenName=(a,b)=>b.count-a.count||a.name.localeCompare(b.name);
const groupCounts=(items,getName)=>[...items.reduce((map,item)=>{
 const name=getName(item);
 map.set(name,(map.get(name)||0)+1);
 return map;
},new Map()).entries()].map(([name,count])=>({name,count})).sort(byCountThenName);

export function auditOsSkillIdReferences(skills){
 // Share source-shape, canonical-ID and source numeric bounds with the
 // existing audit so malformed records cannot masquerade as graph edges.
 const validated=auditOsEffectFamilies(skills);
 const idSet=new Set(Object.keys(skills).map(Number));
 const candidates=[],unresolvedPotentialRefs=[];
 for(const [key,skill] of Object.entries(skills).sort((a,b)=>Number(a[0])-Number(b[0]))){
  for(const [effectIndex,effect] of skill.funcs.entries()){
   for(const field of ['fv1','fv2']){
    const values=effect[field];
    for(let index=0;index<4;index++){
     const target=values[index];
     if(!Number.isSafeInteger(target)||target<=0||!idSet.has(target))continue;
     candidates.push({from:skill.id,to:target,ep:effect.ep,dir:effect.dir,
      effectIndex,field,index});
    }
   }
   // Values in a final coefficient slot may also be flags, counters or
   // unavailable skill IDs. Report high-magnitude unknowns as POSSIBLE
   // references only; never treat them as proven broken links.
   if(possibleExecutionName(effect.ep)){
    for(const field of ['fv1','fv2']){
     const value=effect[field][3];
     if(Number.isSafeInteger(value)&&value>=1000000&&!idSet.has(value))
      unresolvedPotentialRefs.push({
       from:skill.id,ep:effect.ep,effectIndex,field,index:3,value
      });
    }
   }
  }
 }
 const byFamily=groupCounts(candidates,entry=>entry.ep);
 const byPosition=groupCounts(candidates,entry=>entry.field+'['+entry.index+']');
 return {
  certainty:'source-id-equality-only',
  summary:{
   skillCount:validated.summary.skillCount,
   effectCount:validated.summary.effectCount,
   candidateCount:candidates.length,
   distinctSourceSkills:new Set(candidates.map(x=>x.from)).size,
   distinctTargetSkills:new Set(candidates.map(x=>x.to)).size,
   candidateFamilies:byFamily.length,
   executionNamedCandidates:candidates.filter(x=>x.ep.includes('EXEC')).length,
   unresolvedPossibleReferences:unresolvedPotentialRefs.length
  },
  byFamily,byPosition,candidates,unresolvedPotentialRefs
 };
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const skills=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8'));
 const report=auditOsSkillIdReferences(skills);
 const all=process.argv.includes('--all');
 process.stdout.write(JSON.stringify({
  certainty:report.certainty,summary:report.summary,
  byFamily:report.byFamily,byPosition:report.byPosition,
  candidates:all?report.candidates:report.candidates.slice(0,20),
  unresolvedPotentialRefs:report.unresolvedPotentialRefs,
  truncated:!all&&report.candidates.length>20
 },null,2)+'\n');
}
