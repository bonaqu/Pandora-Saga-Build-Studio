(function(root){
'use strict';
// Original Remaked js/ini.js Set.Buff has 39 entries: 36 skill effects and
// 3 rune toggles. Only the 36 independently matched OS primary skill IDs
// belong here. The 3 runes have no validated current-OS equivalents.
// [Legacy flag, current OS skill ID, recipient scope, existing Book control]
const raw=[
 ['0_7',320001001,'party','combatWarCry'],
 ['0_8',330004001,'party'],
 ['6_2',320004001,'party','combatWindBlessing'],
 ['6_3',100055001,'party'],
 ['14_0',320002001,'party'],
 ['14_1',320005001,'party','lifeSign'],
 ['14_2',320011001,'party'],
 ['15_1',260006001,'party','combatWindAssist'],
 ['1_4',100054001,'self','combatConcentration'],
 ['3_2',142051001,'self'],
 ['5_5',168052001,'self'],
 ['11_3',260005001,'self'],
 ['11_6',260008001,'self'],
 ['0_9',100052001,'self','combatRage'],
 ['0_10',100053001,'self','combatDefender'],
 ['0_11',100058001,'self'],
 ['7_0',213702001,'self'],
 ['7_1',213605001,'self'],
 ['11_0',260002001,'self'],
 ['8_1',220001001,'self'],
 ['20_3',430051001,'self'],
 ['14_3',320007001,'party','priestGratia'],
 ['14_4',320008001,'party','priestLapisMedio'],
 ['14_6',320003001,'party'],
 ['14_8',320006001,'party'],
 ['14_9',320012001,'party','priestEncouragement'],
 ['15_0',330005001,'party'],
 ['15_8',330051001,'party'],
 ['16_0',340001001,'party'],
 ['16_2',340003001,'party'],
 ['16_3',340004001,'party'],
 ['18_8',410003001,'party','resistanceSkillIds'],
 ['18_9',410015001,'party','resistanceSkillIds'],
 ['18_10',410025001,'party','resistanceSkillIds'],
 ['20_7',430054001,'party','resistanceSkillIds'],
 ['21_7',440005501,'party','resistanceSkillIds']
];
const definitions=Object.freeze(raw.map(([flag,id,scope,existing])=>
 Object.freeze({flag,id,scope,existing:existing||null})));
const byId=new Map(definitions.map(row=>[row.id,row]));
// These three current-OS recipient roots are cast by another character.
// Source quantities may change while this access shape stays supported.
// Class, level, prerequisite or root-identity drift must fail closed instead
// of allowing the recipient to apply a free/invalid buff.
const osPartySourceAccess=Object.freeze({
 100055001:{branch:'archery',raw:'TECHNIQUE',powerStat:'STR',level:28,
  classes:['AGENT','ASSASSIN','DISTURBANCE'],effects:['EP_TOHIT_CONST','EP_TOHIT_SCALE']},
 330004001:{branch:'martial',raw:'MELEE',powerStat:'INT',level:28,
  classes:['GENERAL','KNIGHT','PALADIN'],effects:['EP_MAGIC_RESISTANCE_CONST']},
 320002001:{branch:'blessing',raw:'PRAYER_BLESS',powerStat:'INT',level:20,
  classes:['CLERIC','ENCHANTER','PRIEST'],effects:['EP_HEAL_TIME_SCALE']}
});
const sourceObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function currentOsPartyAccess(record,id,classCatalog){
 const access=osPartySourceAccess[id];
 if(!access)return true;
 const identity={id,skillType:'PARTY_ALL',learnable:true,prereq:null,
  branch:access.branch,branchRaw:access.raw,charLevel:access.level,
  reqLevel:0,isLevelBased:true,powerStat:access.powerStat,weaponUse:null,damage:null};
 if(!sourceObject(record)||!Object.entries(identity).every(([key,value])=>
  Object.hasOwn(record,key)&&record[key]===value)||
  !['classes','reqs','funcs'].every(key=>Object.hasOwn(record,key))||
  !sourceObject(record.classes)||!Array.isArray(record.reqs)||record.reqs.length!==0)
  return false;
 const assigned=Object.keys(record.classes).sort();
 if(assigned.length!==access.classes.length||assigned.some((key,index)=>
  key!==access.classes[index]||record.classes[key]!==1))return false;
 // These roots are acquired by level, including Divine casters whose
 // martial cap is zero. No recipient mastery or invented caster rank applies.
 return classCatalog===undefined||(sourceObject(classCatalog)&&access.classes.some(key=>{
  if(!Object.hasOwn(classCatalog,key))return false;
  const caster=classCatalog[key];
  return sourceObject(caster)&&Object.hasOwn(caster,'id')&&caster.id===key&&
   Object.hasOwn(caster,'branchCaps')&&sourceObject(caster.branchCaps);
 }));
}
function fixedPartySource(id,skills,classCatalog){
 const access=osPartySourceAccess[id];if(!access)return null;
 // The application delegates to its authoritative calculator. This small
 // compatibility path preserves the existing standalone Remaked-buffs API;
 // its exact source/caster/numeric parity is covered with both load modes.
 const shared=root.PandoraOSCalculator?.alliedBuffSource;
 if(typeof shared==='function')return shared({id,skillCatalog:skills,classCatalog});
 if(!sourceObject(skills)||!Object.hasOwn(skills,String(id)))return null;
 const record=skills[String(id)];
 if(!currentOsPartyAccess(record,id,classCatalog)||!Array.isArray(record.funcs)||
  record.funcs.length!==access.effects.length)return null;
 for(let index=0;index<record.funcs.length;index++)
  if(!Object.hasOwn(record.funcs,index))return null;
 const effects={};
 for(const ep of access.effects){
  const amount=sourceConstant(record,ep);
  if(amount===null)return null;
  effects[ep]=amount;
 }
 return {id,record,effects};
}

const readableWeapon=record=>{
 const kinds=record?.weaponUse;
 if(!Array.isArray(kinds)||!kinds.length)return null;
 if(kinds.every(kind=>kind==='1H_AXE'||kind==='2H_AXE'))
  return ['Нужен топор','Requires an axe'];
 if(kinds.length===1&&kinds[0]==='CROSSBOW')
  return ['Нужен арбалет','Requires a crossbow'];
 if(kinds.every(kind=>kind==='BOW'||kind==='CROSSBOW'))
  return ['Нужен лук или арбалет','Requires a bow or crossbow'];
 return ['Не подходит выбранное оружие','Current weapon is incompatible'];
};
function enabled(row,{skills={},jobKey=null,level=1,weapon=null,branchMasteries={},
 branchCaps=null,branchLabels={},englishBranches={},classCatalog}={}){
 const source=skills?.[String(row.id)];
 if(!source||source.id!==row.id||
  !Array.isArray(source.funcs)||!source.funcs.some(effect=>effect?.dir==='TARGET'))
  return {allowed:false,ru:'Умение не найдено в игровом каталоге',
   en:'Skill is unavailable in the game catalog'};
 // A group/target spell may be cast BY a different party member.
 // Recipient eligibility MUST NOT be tested against caster class, level,
 // trained mastery, or weapon. Only self-cast skills need those checks.
 if(row.scope==='party'){
  // These ally models share their exact source/FV/caster
  // gate with the calculator. Profile input validity is checked separately.
  const sharedSource=[330005001,320006001,320001001,260006001,320004001,
   340003001].includes(row.id);
  const sourceAccess=osPartySourceAccess[row.id]?
   Boolean(fixedPartySource(row.id,skills,classCatalog)):
   sharedSource?Boolean(root.PandoraOSCalculator?.alliedBuffSource?.({
   id:row.id,skillCatalog:skills,classCatalog})):
   source.learnable===true&&source.prereq===null&&
   Number.isSafeInteger(source.charLevel)&&source.charLevel>=0&&
   source.charLevel<=55&&Array.isArray(source.reqs)&&
   source.reqs.every(req=>typeof req?.branch==='string'&&req.branch.length>0&&
    Number.isSafeInteger(req.amount)&&req.amount>=0)&&
   Object.values(source.classes||{}).some(v=>v===1)&&
   currentOsPartyAccess(source,row.id);
  return sourceAccess?{allowed:true,ru:'',en:''}:{allowed:false,
   ru:'Источник союзного умения изменён — требуется проверка',
   en:'Allied skill source changed — verification required'};
 }
 if(selfBuffSourceSpecs[row.id]&&!selfSourceFV(row.id,skills))
  return {allowed:false,ru:'Умение пока не доступно герою',
   en:'This skill is not yet available to your hero'};
 if(!source.classes||typeof source.classes!=='object'||
  !Object.hasOwn(source.classes,jobKey)||source.classes[jobKey]!==1)
  return {allowed:false,
  ru:'Недоступно для этой профессии',en:'Unavailable to this class'};
 // Source class assignment is broader than actual trainable branch caps.
 // A hypothetical 41 Warding on a Warrior (max 5) cannot activate a buff.
 if(branchCaps&&typeof branchCaps==='object'&&source.branch){
  const limit=branchCaps[source.branch],trained=branchMasteries?.[source.branch]??0;
  // MELEE/martial also classifies class-and-level skills; its zero-sized
  // internal branch is not an acquisition requirement. Only the exact
  // level-based source shape permits that zero cap. Keep ordinary caps,
  // malformed ranks and any actual mastery requirements fail-closed.
  const groupedLevelSource=Object.hasOwn(skills,String(row.id))&&
   source.branch==='martial'&&source.branchRaw==='MELEE'&&
   (source.skillType==='MYSELF'||source.skillType==='TOGGLE')&&
   ['id','skillType','classes','funcs','branch','branchRaw','isLevelBased','reqLevel',
    'reqs','charLevel','learnable','prereq']
    .every(key=>Object.hasOwn(source,key))&&
   source.isLevelBased===true&&source.reqLevel===0&&
   Array.isArray(source.reqs)&&source.reqs.length===0&&
   Number.isSafeInteger(source.charLevel)&&source.charLevel>0&&source.charLevel<=55&&
   source.learnable===true&&source.prereq===null;
  const zeroGroupCap=groupedLevelSource&&!Array.isArray(branchCaps)&&
   Object.hasOwn(branchCaps,source.branch)&&limit===0;
  if(!Number.isSafeInteger(limit)||limit<0||limit===0&&!zeroGroupCap||
   !Number.isSafeInteger(trained)||trained<0||trained>limit)
   return {allowed:false,ru:'Мастерство превышает предел профессии',
    en:'Skill mastery exceeds class cap'};
 }
 if(!Number.isSafeInteger(level)||level<1||
  !Number.isSafeInteger(source.charLevel)||source.charLevel<0||
  source.charLevel>55||level<source.charLevel)
  return {allowed:false,ru:'Требуется уровень '+source.charLevel,
   en:'Requires level '+source.charLevel};
 if(source.learnable!==true||source.prereq!==null)
  return {allowed:false,ru:'Умение пока не доступно герою',
   en:'This skill is not yet available to your hero'};
 if(!Array.isArray(source.reqs))return {allowed:false,
  ru:'Требования умения не уточнены',en:'Skill requirements are unknown'};
 for(const req of source.reqs){
  if(!req||typeof req!=='object'||
   !Object.hasOwn(req,'branch')||!Object.hasOwn(req,'amount')||
   typeof req.branch!=='string'||!req.branch||
   !Number.isSafeInteger(req.amount)||req.amount<0)
   return {allowed:false,ru:'Требования умения не уточнены',
    en:'Skill requirements are unknown'};
  // Inherited, string/Boolean/array or negative ranks cannot authorize a
  // source-backed self cast. Missing own mastery defaults to genuine zero.
  const rank=branchMasteries&&typeof branchMasteries==='object'&&
   Object.hasOwn(branchMasteries,req.branch)?branchMasteries[req.branch]:0;
  if(!Number.isSafeInteger(rank)||rank<0||rank<req.amount){
   const ru=branchLabels[req.branch]||req.branch;
   const en=englishBranches[req.branch]||ru;
   return {allowed:false,ru:'Требуется мастерство «'+ru+'»: '+req.amount,
    en:'Requires '+en+' mastery '+req.amount};
  }
 }
 const kinds=source.weaponUse;
 if(Array.isArray(kinds)&&kinds.length&&
  !kinds.includes(weapon?.kind??'BARE_HAND')){
  const [ru,en]=readableWeapon(source);
  return {allowed:false,ru,en};
 }
 return {allowed:true,ru:'',en:''};
}
// Do not infer an active effect from its name: these three source-gated
// constant effects are present in both the 2026 OS catalogue and Remaked's
// legacy buff slots. The game-client stacking order remains unverified.
const numericIds=new Set([100055001,330004001,142051001,260005001,260008001,
 260002001,213702001,320002001]);
// Current official OS FV1 drives five self buffs, not frozen Remaked
// constants. Math.floor stages remain MODELED (not proven server stacking).
// Unknown target/secondary effects or new FV channels fail closed.
// The full application uses the calculator's authoritative source proof.
// This identical bounded contract preserves the standalone buffs API; parity
// tests exercise both load orders and unsupported source mutations.
const selfBuffAllClasses=Object.freeze([
 'ACOLYTE','AGENT','ARCHER','ASCETIC','ASSASSIN','CALAMITY','CLERIC','CONJURER',
 'DARKROAR','DISTURBANCE','DRAGOON','ENCHANTER','EXORCIST','GENERAL','GLADIATOR',
 'JESTER','JUGGERNAUT','KNIGHT','MAGE','MONK','PALADIN','PREDATOR','PRIEST',
 'SCOUT','SNIPER','WARLOCK','WARRIOR','WIZARD'
]);
const selfBuffSourceSpecs=Object.freeze({
 142051001:{branch:'brush',raw:'MELEE_BRUSH',level:0,req:21,power:'STR',
  element:'NONE',classes:selfBuffAllClasses,weapons:['1H_AXE','2H_AXE'],
  ep:'EP_CRITICALRATE_CONST',stat:0,mastery:100,
  extra:['EP_LOST_CHANGE_WEAPON',[0,0,0,0]]},
 260005001:{branch:'warding',raw:'TECHNIQUE_WARDING',level:0,req:16,power:'AGI',
  element:'NONE',classes:selfBuffAllClasses,weapons:null,
  ep:'EP_AVOIDANCE_CONST',stat:100,mastery:100},
 260008001:{branch:'warding',raw:'TECHNIQUE_WARDING',level:0,req:41,power:'AGI',
  element:null,classes:selfBuffAllClasses,weapons:null,
  ep:'EP_AVOIDANCE_CONST',stat:0,mastery:0,
  extra:['EP_LOST_WARDING_DAMAGE',[0,0,0,2]]},
 260002001:{branch:'warding',raw:'TECHNIQUE_WARDING',level:12,req:0,power:'AGI',
  element:'NONE',classes:['AGENT','ARCHER','ASSASSIN','DISTURBANCE','PREDATOR','SCOUT','SNIPER'],
  weapons:null,ep:'EP_MOVESPEED_SCALE',stat:0,mastery:0},
 213702001:{branch:'archery',raw:'TECHNIQUE_ARCHERY',level:35,req:0,power:'DEX',
  element:null,classes:['ARCHER','PREDATOR','SNIPER'],weapons:['CROSSBOW'],
  ep:'EP_ATTACKINTERVAL_SCALE',stat:0,mastery:0,
  extra:['EP_LOST_CHANGE_WEAPON',[0,0,0,0]]}
});
function standaloneSelfBuffSource({id,skillCatalog}={}){
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const spec=selfBuffSourceSpecs[id];
 if(!Number.isSafeInteger(id)||!spec||!object(skillCatalog)||
  !Object.hasOwn(skillCatalog,String(id)))return null;
 const record=skillCatalog[String(id)];
 const identity={id,skillType:'MYSELF',learnable:true,prereq:null,damage:null,
  branch:spec.branch,branchRaw:spec.raw,charLevel:spec.level,reqLevel:spec.req,
  isLevelBased:spec.level>0,powerStat:spec.power,element:spec.element};
 if(!object(record)||!Object.entries(identity).every(([key,value])=>
  Object.hasOwn(record,key)&&record[key]===value)||
  !['classes','reqs','weaponUse','funcs'].every(key=>Object.hasOwn(record,key))||
  !object(record.classes))return null;
 const classes=Object.keys(record.classes).sort();
 if(classes.length!==spec.classes.length||classes.some((key,index)=>
  key!==spec.classes[index]||record.classes[key]!==1))return null;
 const reqs=record.reqs;
 if(!Array.isArray(reqs)||reqs.length!==(spec.req?1:0))return null;
 if(spec.req){
  const requirement=reqs[0];
  if(!Object.hasOwn(reqs,0)||!object(requirement)||
   Object.keys(requirement).sort().join(',')!=='amount,branch'||
   requirement.branch!==spec.branch||requirement.amount!==spec.req)return null;
 }
 const weapons=record.weaponUse;
 if(spec.weapons===null?weapons!==null:
  (!Array.isArray(weapons)||weapons.length!==spec.weapons.length||
   spec.weapons.some((kind,index)=>!Object.hasOwn(weapons,index)||weapons[index]!==kind)))return null;
 const vector=value=>Array.isArray(value)&&value.length===4&&
  [0,1,2,3].every(index=>Object.hasOwn(value,index)&&Number.isSafeInteger(value[index]));
 const funcs=record.funcs;
 if(!Array.isArray(funcs)||funcs.length!==(spec.extra?2:1))return null;
 for(let index=0;index<funcs.length;index++){
  if(!Object.hasOwn(funcs,index))return null;
  const effect=funcs[index];
  if(!object(effect)||Object.keys(effect).sort().join(',')!=='dir,ep,fv1,fv2'||
   effect.dir!=='TARGET'||!vector(effect.fv1)||!vector(effect.fv2)||
   effect.fv2.some(value=>value!==0))return null;
 }
 const primary=funcs[0],value=primary.fv1;
 if(primary.ep!==spec.ep||value[1]!==0||
  value[0]<0||value[0]>spec.stat||value[2]<0||value[2]>spec.mastery||
  value[3]<0||value[3]>200)return null;
 if(spec.extra){
  const [ep,expected]=spec.extra,extra=funcs[1];
  if(extra.ep!==ep||extra.fv1.some((amount,index)=>amount!==expected[index]))return null;
 }
 return {id,record,vector:value,ep:spec.ep};
}
function selfSourceFV(id,skills){
 const shared=root.PandoraOSCalculator?.selfBuffSource;
 const source=typeof shared==='function'?shared({id,skillCatalog:skills}):
  standaloneSelfBuffSource({id,skillCatalog:skills});
 return source?.vector??null;
}

function choices({skills={},englishSkills={},jobKey=null,level=1,weapon=null,
 branchMasteries={},branchCaps=null,branchLabels={},englishBranches={},selected=[],classCatalog}={}){
 const active=new Set(selectedIds(selected));
 return definitions.map(row=>{
  const record=skills?.[String(row.id)];
  const gate=enabled(row,{skills,jobKey,level,weapon,branchMasteries,
   branchCaps,branchLabels,englishBranches,classCatalog});
  return {...row,name:record?.name||'',nameEn:englishSkills[String(row.id)]?.n||
   record?.name||'',description:record?.desc||'',
   selected:active.has(row.id),available:gate.allowed,
   reason:gate.ru,reasonEn:gate.en,
   counted:numericIds.has(row.id)&&numericSourceAvailable(row.id,{skills,classCatalog})};
 });
}
function selectedIds(value){
 if(!Array.isArray(value))return[];
 return [...new Set(value.filter(id=>Number.isSafeInteger(id)&&
  byId.has(id)&&!byId.get(id).existing))].sort((a,b)=>a-b);
}
function effect(record,ep){
 if(!record?.funcs)return null;
 const rows=record.funcs.filter(x=>x.ep===ep&&x.dir==='TARGET');
 if(rows.length!==1||!Number.isFinite(rows[0].fv1?.[3]))return null;
 return rows[0].fv1[3];
}
// Same nonnegative integer TARGET FV1 form as the shared source proof.
// A changed official number may flow through; any new unknown channel fails.
function sourceConstant(record,ep){
 if(!Array.isArray(record?.funcs))return null;
 const rows=record.funcs.filter(f=>f?.ep===ep&&f.dir==='TARGET');
 if(rows.length!==1)return null;
 const f=rows[0],v=f.fv1;
 const vector=value=>Array.isArray(value)&&value.length===4&&
  [0,1,2,3].every(index=>Object.hasOwn(value,index)&&Number.isSafeInteger(value[index]));
 if(!sourceObject(f)||Object.keys(f).sort().join(',')!=='dir,ep,fv1,fv2'||!vector(v)||
  v.slice(0,3).some(n=>n!==0)||v[3]<0||v[3]>100||
  !vector(f.fv2)||
  f.fv2.some(n=>n!==0))return null;
 return v[3];
}
// Book's modeled/pending status must agree with the actual applied-source
// guard; a corrupted current-OS FV cannot be advertised as an active number.
function numericSourceAvailable(id,{skills,classCatalog}={}){
 if(osPartySourceAccess[id])return Boolean(fixedPartySource(id,skills,classCatalog));
 if(selfBuffSourceSpecs[id])return selfSourceFV(id,skills)!==null;
 return true;
}
// Current OS adds caster-mastery/recipient-attribute coefficient terms
// to two legacy toggles marked "not implemented" in archived Remaked.
// These are source-coefficient MODELS, not observed server action results.
function applied({selected=[],skills={},jobKey=null,level=1,weapon=null,
 branchMasteries={},branchCaps=null,stats={},classCatalog}={}){
 const chosen=new Set(selectedIds(selected)),result={};
 for(const row of definitions){
  if(!chosen.has(row.id)||!numericIds.has(row.id))continue;
  const gate=enabled(row,{skills,jobKey,level,weapon,branchMasteries,branchCaps,classCatalog});
  if(!gate.allowed)continue;
  const partyEffects=osPartySourceAccess[row.id]?
   fixedPartySource(row.id,skills,classCatalog)?.effects:null;
  if(row.id===100055001){
   // Both independent target effects and their FV2 vectors must match.
   // A corrupted or expanded source must not silently alter hero accuracy.
   if(partyEffects)result.thirdEye={flat:partyEffects.EP_TOHIT_CONST,
    percent:partyEffects.EP_TOHIT_SCALE};
  }else if(row.id===330004001){
   if(partyEffects)result.providence={magic:partyEffects.EP_MAGIC_RESISTANCE_CONST};
  }else if(row.id===142051001){
   const rank=branchMasteries?.brush;
   const vector=selfSourceFV(row.id,skills);
   if(vector&&Number.isSafeInteger(rank)&&rank>=0&&rank<=100)
    result.coldBlood={critical:vector[3]+Math.floor(rank*vector[2]/100),
     modeled:true};
  }else if(row.id===260005001){
   const rank=branchMasteries?.warding,agi=stats?.agi;
   const vector=selfSourceFV(row.id,skills);
   if(vector&&Number.isSafeInteger(rank)&&rank>=0&&rank<=100&&
    Number.isSafeInteger(agi)&&agi>=0&&agi<=500)
    result.quickStep={dodge:vector[3]+Math.floor(agi*vector[0]/100)+
     Math.floor(rank*vector[2]/100),modeled:true};
  }else if(row.id===260008001){
   const vector=selfSourceFV(row.id,skills);
   if(vector)result.avoidance={dodge:vector[3]};
  }else if(row.id===260002001){
   // Remaked Flag 11_0, Calc(MoveSPD): additive +30 speed index.
   const vector=selfSourceFV(row.id,skills);
   if(vector)result.lightness={movement:vector[3]};
  }else if(row.id===213702001){
   // Same OS EP_ATTACKINTERVAL_SCALE channel as the existing Lunge preview.
   const vector=selfSourceFV(row.id,skills);
   if(vector)result.swiftArrow={attackSpeed:vector[3]};
  }else if(row.id===320002001){
   // An allied buff, never gated by the receiving hero's priest class.
   // This is a recovery-speed index, NOT +90 MP per tick.
   if(partyEffects)result.blessedRepose={manaRecoverySpeed:partyEffects.EP_HEAL_TIME_SCALE};
  }
 }
 return result;
}
// One proven *source-value* for the displayed number and the applied buff.
// The returned magnitude is a model of its OS EP channel, not a proof of
// the game server's event timing, stacking or final attack interval.
function selfBuffSourcePreview({id,skills={},jobKey=null,level=1,
 weapon=null,branchMasteries={},branchCaps=null,stats={}}={}){
 const models={
  260008001:['avoidance','dodge','EP_AVOIDANCE_CONST'],
  260002001:['lightness','movement','EP_MOVESPEED_SCALE'],
  213702001:['swiftArrow','attackSpeed','EP_ATTACKINTERVAL_SCALE']
 };
 const spec=models[id];if(!spec)return null;
 const computed=applied({selected:[id],skills,jobKey,level,weapon,
  branchMasteries,branchCaps,stats});
 const amount=computed?.[spec[0]]?.[spec[1]];
 if(!Number.isSafeInteger(amount))return null;
 return {id,amount,ep:spec[2],source:'current OS FV1[3]',
  modelOnly:true,verified:false};
}
root.PandoraRemakedBuffs=Object.freeze({
 definitions,choices,enabled,selectedIds,applied,selfBuffSourcePreview
});
})(typeof window==='undefined'?globalThis:window);
