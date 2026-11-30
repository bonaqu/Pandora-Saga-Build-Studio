#!/usr/bin/env node
// Source-only predecessor references, NOT runtime ability execution.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditOsEffectFamilies} from './audit-os-effect-families.mjs';

export function auditOsSkillPrerequisites(skills){
 const census=auditOsEffectFamilies(skills);
 const ids=Object.keys(skills).sort((a,b)=>Number(a)-Number(b));
 const known=new Set(ids),byChild=new Map();
 const links=[],unresolved=[],zeroPlaceholders=[],noPredecessor=[];
 for(const id of ids){
  const skill=skills[id],raw=skill.prereq;
  if(raw===null){noPredecessor.push(Number(id));continue;}
  if(raw===0){zeroPlaceholders.push(Number(id));continue;}
  if(!Number.isSafeInteger(raw)||raw<0)
   throw Error('Malformed source predecessor for skill '+id);
  const entry={skillId:Number(id),predecessorId:raw,
   status:known.has(String(raw))?'source-id-reference':'unresolved-source-id',
   executionVerified:false};
  if(entry.status==='source-id-reference'){links.push(entry);byChild.set(Number(id),raw);}
  else unresolved.push(entry);
 }
 // Every source record has at most one explicit predecessor. Explore all
 // records, including unlearnable and classless skills, to detect cycles.
 const visited=new Set(),active=new Map(),stack=[],cycles=[];
 const visit=id=>{
  if(visited.has(id))return;
  if(active.has(id)){
   cycles.push([...stack.slice(active.get(id)),id]);return;
  }
  active.set(id,stack.length);stack.push(id);
  const parent=byChild.get(id);
  if(parent!==undefined)visit(parent);
  stack.pop();active.delete(id);visited.add(id);
 };
 for(const key of ids)visit(Number(key));
 return {
  source:'checked-in current game skill source snapshot, no network/D1 operation',
  certainty:'source-prerequisite-identity-only: a source parent ID does not prove learning conditions, skill execution, cooldown or damage',
  summary:{
   sourceSkills:census.summary.skillCount,
   sourceEffects:census.summary.effectCount,
   explicitPredecessors:links.length+unresolved.length,
   resolvedPredecessors:links.length,
   unresolvedPredecessors:unresolved.length,
   zeroPlaceholders:zeroPlaceholders.length,
   noPredecessor:noPredecessor.length,
   distinctParentIds:new Set(links.map(x=>x.predecessorId)).size,
   cycleCount:cycles.length
  },
  links,unresolved,zeroPlaceholders,noPredecessor,cycles
 };
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args.some(x=>x!=='--all')||args.length>1)
  throw Error('Usage: node scripts/audit-os-skill-prerequisites.mjs [--all]');
 const skills=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8'));
 const report=auditOsSkillPrerequisites(skills);
 if(!args.includes('--all')){
  delete report.noPredecessor;
  delete report.zeroPlaceholders;
 }
 console.log(JSON.stringify(report,null,2));
}
