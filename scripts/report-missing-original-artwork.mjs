#!/usr/bin/env node
// Deterministic original-art recovery queue. This inventories missing OS image
// identities; matching a name is only a REVIEW CANDIDATE, not an icon mapping.
import {readFile} from 'node:fs/promises';
import {originalIconUrl,originalIconUrls} from './icon-utils.mjs';
import {normalizeSkillName} from './skill-icon-display-aliases.mjs';
const read=async file=>JSON.parse(await readFile(new URL('../'+file,import.meta.url),'utf8'));
const [manifest,items,skills,remaked,remakedIdentity]=await Promise.all([
 read('assets/os-icon-manifest.json'),read('data/os/items.json'),
 read('data/os/skills.json'),read('data/localization/remaked-skill-artwork.v1.json'),
 read('data/localization/remaked-skill-identity.v1.json')
]);
// Owner-approved alternative artwork source. Never convert its PNG path or
// a name match into an asserted original OS WebP or a new automatic alias.
const historicalByName=new Map();
for(const source of remaked.entries){
 const key=source.key.match(/^skill_entry\.(\d{1,2})\.(\d{1,2})$/);
 if(!key||source.path!=='image/icon/'+key[1].padStart(2,'0')+key[2].padStart(2,'0')+'.png'||
  !/^[a-f0-9]{40}$/.test(source.blobSha)||!Number.isSafeInteger(source.bytes)||source.bytes<1)
  throw Error('Invalid historical artwork source: '+source.key);
 const name=normalizeSkillName(source.ru);
 if(!name)continue;
 if(!historicalByName.has(name))historicalByName.set(name,[]);
 historicalByName.get(name).push(source);
}
const missing=(manifest.missing||[]).filter(row=>row?.error==='HTTP 404');
const skillRows=Object.values(skills),itemRows=Object.values(items);
const iconNames=new Map();
for(const row of skillRows){
 const key=String(row.name||'').trim().toLocaleLowerCase('ru');
 if(!key)continue;
 if(!iconNames.has(key))iconNames.set(key,[]);
 iconNames.get(key).push(row);
}
// A triggered game effect is not proof of a separate learnable skill or shared artwork.
const skillParents=new Map();
for(const source of skillRows){
 for(const effect of source.funcs||[]){
  if(effect?.ep!=='EP_SKILL_EXEC')continue;
  const target=Number(effect.fv1?.[3]);
  if(!Number.isSafeInteger(target))continue;
  if(!skillParents.has(target))skillParents.set(target,new Map());
  skillParents.get(target).set(source.id,{id:source.id,name:source.name});
 }
}
const queue=missing.map(row=>{
 const entries=row.kind==='skills'?
  skillRows.filter(skill=>'skill_'+skill.iconId===row.stem):
  row.kind==='items'?itemRows.filter(item=>item.icon===row.stem):[];
 const record=entries[0]||null;
 const iconCandidates=row.kind==='skills'&&record?
  (iconNames.get(String(record.name||'').trim().toLocaleLowerCase('ru'))||[])
   .filter(other=>String(other.iconId)!==String(record.iconId)&&
    Boolean(manifest.icons?.skills?.['skill_'+other.iconId]))
   .map(other=>({id:other.id,iconId:other.iconId,
    path:manifest.icons.skills['skill_'+other.iconId]})).slice(0,8):[];
 const historicalRemakedCandidates=row.kind==='skills'?entries.flatMap(skill=>
  (historicalByName.get(normalizeSkillName(skill.name))||[]).map(source=>({
   recordId:skill.id,skillName:skill.name,legacyKey:source.key,path:source.path,
   blobSha:source.blobSha,bytes:source.bytes,
   url:'https://github.com/'+remaked.repository+'/blob/'+remaked.commit+'/'+source.path,
   identityCrosswalk:remakedIdentity.entries[source.key]?.osIds.includes(skill.id)===true,
   evidence:'exact approved RU name; historical image path, not OS ID proof'
  }))):[];
 const classAssignments=entries.some(entry=>
  Object.values(entry.classes||{}).some(v=>v===1||v===true));
 const masteryRequirements=entries.some(entry=>
  Array.isArray(entry.reqs)&&entry.reqs.length>0);
 const sharedFrom=row.kind==='skills'?manifest.displayAliases?.skills?.[row.stem]:null;
 const invokedBy=[...new Map(entries.flatMap(entry=>
  [...(skillParents.get(Number(entry.id))?.values()||[])]).map(parent=>
  [String(parent.id),parent])).values()];
 return {kind:row.kind,stem:row.stem,
  displayReuse:sharedFrom?{originalSkillStem:sharedFrom,
   originalIconPath:manifest.icons?.skills?.[sharedFrom]}:null,
  skillContext:row.kind==='skills'?{
   metadataLearnable:entries.some(entry=>entry.learnable===true),
   hasClassAssignments:classAssignments,
   hasMasteryRequirements:masteryRequirements,
   invokedBySkills:invokedBy
  }:null,
  originalUrl:originalIconUrl(row.kind,row.stem),
  verifiedSourceCandidates:originalIconUrls(row.kind,row.stem),
  recordIds:entries.map(item=>item.id),
  names:[...new Set(entries.map(item=>item.name).filter(Boolean))],
  status:'Original OS URL returned 404 when last mirrored',
  candidatesForManualVisualReview:iconCandidates,historicalRemakedCandidates};
});
const absentSkills=queue.filter(row=>row.kind==='skills');
const report={
 source:'assets/os-icon-manifest.json',
 provenance:'Pandora Saga OS; alternatives require exact-game-image proof',
 count:queue.length,
 byKind:Object.fromEntries(['skills','items','souls'].map(k=>[k,
  queue.filter(row=>row.kind===k).length])),
 withSameNameLocalCandidate:queue.filter(row=>row.candidatesForManualVisualReview.length>0).length,
 automaticSubstitutions:0,
 remakedSkillArtwork:{repository:remaked.repository,commit:remaked.commit,
  checkedImages:remaked.entries.length,withApprovedName:remaked.entries.filter(x=>normalizeSkillName(x.ru)).length,
  matchedMissingStems:absentSkills.filter(row=>row.historicalRemakedCandidates.length).length,
  alreadyUsingLocalAlias:absentSkills.filter(row=>row.historicalRemakedCandidates.length&&row.displayReuse).length,
  withoutLocalAlias:absentSkills.filter(row=>row.historicalRemakedCandidates.length&&!row.displayReuse).length,
  crosswalkMatches:absentSkills.flatMap(row=>row.historicalRemakedCandidates).filter(x=>x.identityCrosswalk).length,
  restoredOriginals:0},
 // Reuse is deliberately presentation-only. Nothing is considered recovered.
 displaySharedCount:queue.filter(row=>row.displayReuse!==null).length,
 displayUnknownFallbackCount:queue.filter(row=>
  row.kind==='skills'&&row.displayReuse===null).length,
 skillImpact:{
  withClassAssignments:absentSkills.filter(row=>row.skillContext.hasClassAssignments).length,
  withClassAndMasteryRequirements:absentSkills.filter(row=>
   row.skillContext.hasClassAssignments&&row.skillContext.hasMasteryRequirements).length,
  referencedByOtherSkills:absentSkills.filter(row=>
   row.skillContext.invokedBySkills.length>0).length,
  learnableWithClassAssignments:absentSkills.filter(row=>
   row.skillContext.metadataLearnable&&row.skillContext.hasClassAssignments).length
 },
 entries:queue
};
console.log(JSON.stringify(report,null,2));
