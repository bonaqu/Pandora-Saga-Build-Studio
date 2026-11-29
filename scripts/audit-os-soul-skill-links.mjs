#!/usr/bin/env node
// Source-ID equality between Soul on-hit fields and skill catalog identities
// is not evidence that a proc fires, nor of probability or damage formulas.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditOsSoulEffectFamilies} from './audit-os-soul-effects.mjs';
import {auditOsEffectFamilies} from './audit-os-effect-families.mjs';

export function auditOsSoulSkillLinks({souls,skills}={}){
 const soulAudit=auditOsSoulEffectFamilies(souls);
 const skillAudit=auditOsEffectFamilies(skills);
 const known=new Set(Object.keys(skills));
 const links=[];
 for(const [key,soul] of Object.entries(souls).sort((a,b)=>Number(a[0])-Number(b[0]))){
  soul.effects.forEach((effect,effectIndex)=>{
   if(effect.func!=='EP_ONHIT_SKILL_EXEC')return;
   const rawA=effect.a,knownId=Number.isSafeInteger(rawA)&&rawA>0&&
    known.has(String(rawA));
   links.push({soulId:Number(key),effectIndex,ep:effect.func,
    dir:effect.dir,rawA,rawB:effect.b,min:effect.min,max:effect.max,
    matchedSkillId:knownId?rawA:null,
    status:knownId?'source-id-equality-candidate':'unresolved-or-non-id',
    executionVerified:false,probabilityVerified:false});
  });
 }
 return {
  source:'checked-in Soul and skill source catalogs; no D1 operations',
  certainty:'source-id-equality-only: on-hit parameter equality does not prove execution, probability or damage',
  summary:{
   soulRecords:soulAudit.summary.soulRecords,
   skillRecords:skillAudit.summary.skillCount,
   onHitSourceRows:links.length,
   matchedSkillIds:links.filter(x=>x.matchedSkillId!==null).length,
   unresolvedOrNonId:links.filter(x=>x.matchedSkillId===null).length,
   distinctSourceSouls:new Set(links.map(x=>x.soulId)).size
  },
  links
 };
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const souls=JSON.parse(readFileSync(new URL('../data/os/souls.json',import.meta.url),'utf8'));
 const skills=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8'));
 console.log(JSON.stringify(auditOsSoulSkillLinks({souls,skills}),null,2));
}
