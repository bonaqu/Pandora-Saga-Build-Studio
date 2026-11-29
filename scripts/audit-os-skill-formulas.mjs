#!/usr/bin/env node
// Audit *every* current skill identity against existing read-only projections.
// No cloud read/write and no invented server-combat parity claims.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {auditOsEffectFamilies} from './audit-os-effect-families.mjs';

const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

export function auditOsSkillFormulaCoverage({skills,classes,calculator,wikiInsights=null}={}){
 const modules=['scalingSkillPreview','healingSpellsPreview',
  'periodicRecoveryPreview','songSkillPreview','resistanceSkillChoices','skillExecutionChains','craftingSkillPreview','trapSkillCostPreview','complexSkillSourcePreview','statusApplicationPreview','enemyDebuffPreview','tacticalSkillPreview','rangedAmmoPreview','combatTechniquePreview','specializedSkillPreview','supportEffectPreview','situationalSkillPreview'];
 if(!skills||!classes||!modules.every(name=>typeof calculator?.[name]==='function'))
  throw Error('Expected pinned skill/class catalog and all OS formula inspectors');
 const entries=Object.entries(skills).sort((a,b)=>Number(a[0])-Number(b[0]));
 const coverage=new Map();
 const effectNames=new Set();
 let effectRecords=0;
 for(const [key,source] of entries){
  const id=Number(key);
  if(!Number.isSafeInteger(id)||id<1||key!==String(id)||
   source?.id!==id||
   !Array.isArray(source.funcs))
   throw Error('Malformed source skill identity/effects '+key);
  effectRecords+=source.funcs.length;
  for(const effect of source.funcs)if(typeof effect?.ep==='string')
   effectNames.add(effect.ep);
  coverage.set(id,{id,name:String(source.name||''),skillType:source.skillType||null,
   learnable:source.learnable===true,
   sourceEffects:[...new Set(source.funcs.map(x=>x?.ep).filter(Boolean))].sort(),
   classCount:Object.values(source.classes||{}).filter(Boolean).length,
   sourcePreview:false,numericPreview:false,coefficientModel:false,
   sourceParameter:false,sourceModules:[],targetSideOnly:false});
 }
 // Validate every canonical EP/dir/FV pair before asking the independent
 // calculators to assign coverage; corrupted or unknown-format source rows
 // must not enter the census as a plausible modeled/verified skill.
 const structure=auditOsEffectFamilies(skills);
 if(structure.summary.skillCount!==coverage.size||
    structure.summary.effectCount!==effectRecords||
    structure.summary.distinctFamilies!==effectNames.size)
  throw Error('Cross-audit source skill/effect census mismatch');
 // Theoretical class-cap inspection, NOT a legal single build or proof
 // of server parity. Walk existing formula modules before flagging gaps.
 // A skill already modeled by Healing must NOT be called "unmodeled"
 // merely because it does not belong in the combat Skill Effects inspector.
 const mark=(id,module,{numeric=false,targetSide=false}={})=>{
  const record=coverage.get(Number(id));
  if(!record||!record.learnable)
   throw Error('Unexpected formula source skill '+id+' from '+module);
  record.sourcePreview=true;
  if(numeric)record.numericPreview=true;
  if(targetSide)record.targetSideOnly=true;
  if(!record.sourceModules.includes(module))record.sourceModules.push(module);
  return record;
 };
 // Certain OS sphere/area execution records carry learnable=true despite
 // having no caster classes. If another ability explicitly EP_SKILL_EXECs
 // that ID, it is a triggered child, not a missing selectable spell.
 const skillExecChildren=new Set(entries.flatMap(([,entry])=>
  entry.funcs.filter(f=>f?.ep==='EP_SKILL_EXEC'&&
   Number.isSafeInteger(f?.fv1?.[3])).map(f=>f.fv1[3])));
 for(const item of coverage.values())
  item.triggeredChild=item.classCount===0&&skillExecChildren.has(item.id);

 const classNames=Object.keys(classes).sort();
 const combat={attack:{walkingBase:200},defense:{directRaw:100},
  accuracy:{base:140},dodge:{base:120}};
 const stats={vit:80,str:100,agi:100,dex:90,spi:110,int:110};
  // Fixed OS ingredient and output counts are numerically exact, while
  // live inventory ownership and execution success remain unverified.
  for(const jobKey of classNames){
   const caps=classes[jobKey].branchCaps;
   const data=calculator.craftingSkillPreview({skillCatalog:skills,
    jobKey,level:45,branchCaps:caps,branchMasteries:caps});
   for(const recipe of data.rows)mark(recipe.id,'skill-crafting',{numeric:true});
  }
 for(const jobKey of classNames){
  const branchCaps=classes[jobKey]?.branchCaps;
  if(!branchCaps||typeof branchCaps!=='object')
   throw Error('Missing class mastery caps '+jobKey);
  const branchMasteries=Object.fromEntries(Object.entries(branchCaps).map(
   ([name,limit])=>[name,Number.isSafeInteger(limit)&&limit>=0?limit:0]));
  const result=calculator.scalingSkillPreview({skillCatalog:skills,
   jobKey,level:55,branchCaps,branchMasteries,stats,combat,
   weaponKind:'BARE_HAND',hasShield:true});
  for(const row of [...(result.offense||[]),...(result.defense||[]),...(result.movement||[]),...(result.utility||[])]){
   const record=mark(row.id,'skill-effects',{numeric:Number.isFinite(row.amount)});
   if(Array.isArray(row.coefficientModels)&&row.coefficientModels.length>0)
    record.coefficientModel=true;
   if(Array.isArray(row.sourceParameters)&&row.sourceParameters.some(p=>
    p?.confidence==='source-parameter'&&Number.isSafeInteger(p.amount)))
    record.sourceParameter=true;
  }
  // The Healing chapter has its own Remaked numerical stages and OS skill
  // gates. Include BOTH 45 and 55: level-50 CLERIC upgrades replace
  // the original skill ID, but the originals are still valid at 45.
  // The 55 snapshot is audit-only, never a claim about today's level cap.
  for(const level of [45,55]){
   const benevolenceCap=branchCaps.benevolence??0;
   const parameters={level,jobKey,skillCatalog:skills,
    benevolenceCap,benevolence:benevolenceCap,spi:stats.spi};
   if(typeof calculator.healingSpellsPreview==='function'){
    const spells=calculator.healingSpellsPreview({
     ...parameters,int:stats.int,healingPercent:100});
    for(const row of spells?.rows||[]){
     if(row.available&&Number.isSafeInteger(row.skillId)&&
      Number.isFinite(row.amount))
      mark(row.skillId,'healing-spells',{numeric:true});
    }
   }
   if(typeof calculator.periodicRecoveryPreview==='function'){
    const periodic=calculator.periodicRecoveryPreview(parameters);
    for(const row of periodic?.rows||[]){
     if(row.available&&Number.isSafeInteger(row.id)&&
      Number.isFinite(row.amount))
      mark(row.id,'periodic-recovery',{numeric:true});
    }
   }
  }
  if(typeof calculator.songSkillPreview==='function'){
   const songs=calculator.songSkillPreview({skillCatalog:skills,jobKey,
    level:45,branchMasteries,branchCaps});
   for(const row of songs?.rows||[])if(row.available)
    mark(row.id,'song-source');
  }
 }
 // These party-wide effects already have source-based calculations elsewhere:
 // Blessed Repose changes MP recovery SPEED, and Life Sign adds max HP.
 // Audit exact live OS vectors without re-applying either effect to a hero.
 const partyBuffProofs=[
  {id:320002001,module:'party-recovery-buff',vectors:[['EP_HEAL_TIME_SCALE',90]]},
  {id:320005001,module:'party-max-hp-buff',
   vectors:[['EP_MAXLIFE_CONST',250],['EP_MAXLIFE_SCALE',15]]}
 ];
 for(const proof of partyBuffProofs){
  const source=skills[String(proof.id)];
  if(source?.id!==proof.id||source?.skillType!=='PARTY_ALL'||
   source?.learnable!==true||source?.prereq!==null||
   !Array.isArray(source?.funcs)||source.funcs.length!==proof.vectors.length)
   continue;
  const correct=proof.vectors.every(([ep,value],index)=>{
   const effect=source.funcs[index];
   return effect?.ep===ep&&effect?.dir==='TARGET'&&
    Array.isArray(effect.fv1)&&effect.fv1.length===4&&
    effect.fv1.every((amount,i)=>amount===(i===3?value:0))&&
    Array.isArray(effect.fv2)&&effect.fv2.length===4&&
    effect.fv2.every(amount=>amount===0);
  });
  if(correct)mark(proof.id,proof.module,{numeric:true});
 }
 // Audit two effects that already have their own Book / Remaked paths.
 // Avoidance is a numerical +100 with an exact two-hit end condition.
 // Inspiration is a source-only effect; never infer final cast duration.
 const existingBuffProofs=[
  {id:260008001,type:'MYSELF',numeric:true,module:'existing-self-avoidance',
   vectors:[['EP_AVOIDANCE_CONST',100],['EP_LOST_WARDING_DAMAGE',2]]},
  {id:320006001,type:'ALLY',numeric:false,module:'existing-ally-casting-source',
   vectors:[['EP_CANCEL_IDENTITY',0],['EP_SKILL_DELAY_FIN',50]]}
 ];
 for(const proof of existingBuffProofs){
  const source=skills[String(proof.id)];
  if(source?.id!==proof.id||source?.skillType!==proof.type||
   source?.learnable!==true||source?.prereq!==null||
   !Array.isArray(source?.funcs))continue;
  // The newer D1 Inspiration removes CANCEL_IDENTITY but preserves the
  // exact target-side SKILL_DELAY_FIN 50. The old and new source shapes
  // remain independent, strict, no guessed cast-time stacking.
  const variants=proof.id===320006001?
   [proof.vectors,[['EP_SKILL_DELAY_FIN',50]]]:[proof.vectors];
  const valid=variants.some(vectors=>source.funcs.length===vectors.length&&
   vectors.every(([ep,value],index)=>{
    const effect=source.funcs[index];
    return effect?.ep===ep&&effect?.dir==='TARGET'&&
     Array.isArray(effect.fv1)&&effect.fv1.length===4&&
     effect.fv1.every((n,i)=>n===(i===3?value:0))&&
     Array.isArray(effect.fv2)&&effect.fv2.length===4&&
     effect.fv2.every(n=>n===0);
   }));
  if(valid)mark(proof.id,proof.module,{numeric:proof.numeric});
 }
 // The five enemy elemental spells are modeled on the hero as incoming
 // target and are NOT own passive resistance. Divine Blessing is an
 // independent party buff. These exact signed source values are numeric
 // previews, but never a verified final resistance-roll probability.
 if(typeof calculator.resistanceSkillChoices==='function'){
  for(const row of calculator.resistanceSkillChoices(skills)){
   if(!row||!Object.values(row.effects||{}).every(Number.isFinite))
    continue;
   mark(row.id,'target-resistance',{
    numeric:true,targetSide:row.incoming===true});
  }
 }
 const execRows=entries.flatMap(([,s])=>s.funcs.filter(f=>f?.ep==='EP_SKILL_EXEC'));
 const eligibleExecRoots=new Set();
 for(const key of classNames){
  const caps=classes[key].branchCaps;
  const preview=calculator.skillExecutionChains({skillCatalog:skills,jobKey:key,
   level:55,branchCaps:caps,branchMasteries:caps});
  for(const chain of preview.rows){
   eligibleExecRoots.add(chain.id);
   const record=coverage.get(chain.id);
   // Complete OS execution chains are qualitative source evidence only.
   // Sandstorm 420007101 has a valid child but no final damage formula.
   // This is the specific fully validated, new source-only Sandstorm chain;
   // existing execution roots retain their independently proven modules.
   if(chain.id===420007101&&!record.sourcePreview&&
    chain.paths.length===1&&
    JSON.stringify(chain.paths[0])==='[420007101,420007102]')
    mark(chain.id,'execution-chain-source');
   record.executionChain=true;
   record.executionPaths=Math.max(record.executionPaths||0,chain.paths.length);
  }
 }
 const onHitSourceRows=entries.flatMap(([,s])=>s.funcs.filter(f=>f?.ep==='EP_ONHIT_SKILL_EXEC'));
 const eligibleOnHitRoots=new Set();
 for(const jobKey of classNames){
  const caps=classes[jobKey].branchCaps;
  const conditional=calculator.skillExecutionChains({skillCatalog:skills,jobKey,
   level:55,branchCaps:caps,branchMasteries:caps,onHit:true});
  for(const skill of conditional.rows){
   eligibleOnHitRoots.add(skill.id);
   coverage.get(skill.id).onHitExecution=true;
  }
 }
 // Exact count of OS trap items used, distinct from unknown damage.
 for(const key of classNames){
  const caps=classes[key].branchCaps;
  const source=calculator.trapSkillCostPreview({skillCatalog:skills,jobKey:key,
   level:45,branchCaps:caps,branchMasteries:caps});
  for(const row of source.rows)mark(row.id,'trap-materials',{numeric:true});
 }
 // These six source-verified mechanics are qualitative only: do NOT
 // misclassify their nonzero damage vectors as final numerical formulas.
 for(const key of classNames){
  const caps=classes[key].branchCaps;
  const results=calculator.complexSkillSourcePreview({skillCatalog:skills,jobKey:key,
   level:55,branchCaps:caps,branchMasteries:caps});
  for(const row of results.rows)mark(row.id,'complex-source-mechanics');
 }
 // These are qualitative incoming TARGET effects, never permanent buffs.
 for(const key of classNames){
  const caps=classes[key].branchCaps;
  const status=calculator.statusApplicationPreview({skillCatalog:skills,
   jobKey:key,level:55,branchCaps:caps,branchMasteries:caps});
  for(const row of status.rows)mark(row.id,'status-application-source',{targetSide:true});
 }
 // Four class-gated, source-verified target effects are qualitative, not
 // character attack/defense bonuses or final enemy damage formulae.
 for(const jobKey of classNames){
  const caps=classes[jobKey].branchCaps;
  const skill=calculator.enemyDebuffPreview({skillCatalog:skills,jobKey,
   level:55,branchCaps:caps,branchMasteries:caps});
  for(const row of skill.rows)mark(row.id,'enemy-debuff-source',{targetSide:true});
 }
 // Tactical support: source resource/cooldown parameters, not final combat results.
 for(const jobKey of classNames){
  const caps=classes[jobKey].branchCaps;
  const tactical=calculator.tacticalSkillPreview({skillCatalog:skills,jobKey,
   level:55,branchCaps:caps,branchMasteries:caps});
  for(const row of tactical.rows)mark(row.id,'tactical-skill-source');
 }
 // Exact OS ammunition counts; child effect results remain unmodeled.
 for(const jobKey of classNames){
  const caps=classes[jobKey].branchCaps;
  for(const weaponKind of ['BOW','CROSSBOW']){
   const ammo=calculator.rangedAmmoPreview({skillCatalog:skills,jobKey,
    level:55,branchCaps:caps,branchMasteries:caps,weaponKind});
   for(const row of ammo.rows)if(row.requirementsMet)
    mark(row.id,'skill-ammunition',{numeric:true});
  }
 }
 // Exact source records are qualitative: cast cost does not prove hit
 // probability, mitigation, server target selection or final damage.
 for(const jobKey of classNames){
  const caps=classes[jobKey].branchCaps;
  const techniques=calculator.combatTechniquePreview({skillCatalog:skills,jobKey,
   level:55,branchCaps:caps,branchMasteries:caps,weaponKind:'2H_SWORD'});
  for(const row of techniques.rows)mark(row.id,'combat-techniques-source');
 }
 // Separate source-qualified defense and magic entries without final-roll claims.
 for(const jobKey of classNames){
  const caps=classes[jobKey].branchCaps;
  const special=calculator.specializedSkillPreview({skillCatalog:skills,jobKey,
   level:55,branchCaps:caps,branchMasteries:caps});
  for(const row of [...special.defense,...special.magic])
   mark(row.id,'specialized-skill-source');
 }
 // Revive's exact Holy Water count is a numerical source, while other
 // cures, exchanges and dispels have no proved final numerical outcome.
 for(const jobKey of classNames){
  const caps=classes[jobKey].branchCaps;
  const support=calculator.supportEffectPreview({skillCatalog:skills,jobKey,
   level:55,branchCaps:caps,branchMasteries:caps});
  for(const row of [...support.help,...support.magic])
   mark(row.id,'support-effects-source',{numeric:Number.isSafeInteger(row.requiredItemCount)});
 }
 // Five contextual actions have verified OS signatures but no final roll.
 for(const jobKey of classNames){
  const caps=classes[jobKey].branchCaps;
  const situational=calculator.situationalSkillPreview({skillCatalog:skills,
   jobKey,level:55,branchCaps:caps,branchMasteries:caps,weaponKind:'LANCE'});
  for(const row of [...situational.stealth,...situational.other])
   mark(row.id,'situational-skill-source',{
    numeric:Number.isSafeInteger(row.requiredItemCount)});

 }
 // Skills that cannot normally be learned may still have a rigorously
 // source-matched access explanation in the Encyclopedia. The explanation
 // is NOT a damage/effect model, and must never mark a numeric preview.
 // An unmatched or drifted record remains explicitly unmodeled.
 if(wikiInsights?.inspect)for(const item of coverage.values()){
  if(!item.learnable||item.triggeredChild||item.numericPreview||
   item.coefficientModel||item.sourceParameter||item.sourcePreview||
   item.skillType==='PASSIVE')continue;
  const notice=wikiInsights.inspect({skillCatalog:skills,classes,
   id:item.id,calculator});
  if(notice?.sourceOnly!==true||notice.finalAmount!==null||
   !['no-class-variant','above-class-cap'].includes(notice.accessNotice?.kind))
   continue;
  item.accessNoticeKind=notice.accessNotice.kind;
  item.accessRequired=notice.accessNotice.required??null;
  item.accessMaximum=notice.accessNotice.maximum??null;
  item.relatedSkillId=notice.accessNotice.relatedSkillId??null;
 }
 const statusKeys=['numeric-preview','coefficient-model','source-parameter','qualitative-preview',
  'passive-source','internal-or-triggered-source','source-access-limited',
  'unmodeled-learnable'];
 const byStatus=Object.fromEntries(statusKeys.map(key=>[key,0]));
 const rows=[...coverage.values()].map(item=>{
  let status;
  if(!item.learnable||item.triggeredChild)status='internal-or-triggered-source';
  else if(item.numericPreview)status='numeric-preview';
  else if(item.coefficientModel)status='coefficient-model';
  else if(item.sourceParameter)status='source-parameter';
  else if(item.sourcePreview)status='qualitative-preview';
  else if(item.skillType==='PASSIVE')status='passive-source';
  else if(item.accessNoticeKind)status='source-access-limited';
  else status='unmodeled-learnable';
  byStatus[status]++;
  return {...item,status};
 });
 return {source:'checked-in data/os/skills.json (no production D1 writes)',
  methodology:'28 theoretical class-max snapshots at levels 45/55; cross-module census, not legal full character builds',
  certainty:'numbers are simulator previews/models, NOT server parity proof; incoming TARGET effects are not self passives',
  summary:{skillRecords:rows.length,effectRecords,uniqueEffectTypes:effectNames.size,
   inspectedClasses:classNames.length,statuses:byStatus,
   executionChains:{sourceLinks:execRows.length,
    zeroTargetSentinels:execRows.filter(f=>f.fv1?.[3]===0).length,
    eligibleSkillRoots:eligibleExecRoots.size,
    onHitSourceLinks:onHitSourceRows.length,
    onHitEligibleSkillRoots:eligibleOnHitRoots.size}},
  rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const host={};
 Function('window',local('pandora-os-character-calculator.js'))(host);
 Function('window',local('pandora-studio-wiki-skill-insights.js'))(host);
 const skills=JSON.parse(local('data/os/skills.json'));
 const classes=JSON.parse(local('data/os/classes.json'));
 const report=auditOsSkillFormulaCoverage({
  skills,classes,calculator:host.PandoraOSCalculator,
  wikiInsights:host.PandoraWikiSkillInsights});
 const all=process.argv.includes('--all');
 console.log(JSON.stringify(all?report:{
  source:report.source,methodology:report.methodology,
  certainty:report.certainty,summary:report.summary},null,2));
}
