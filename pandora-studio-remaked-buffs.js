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
// The same six current-OS recipient roots are cast by another character.
// Source quantities may change while this access shape stays supported.
// Class, level, prerequisite or root-identity drift must fail closed instead
// of allowing the recipient to apply a free/invalid buff.
const osPartySourceAccess=Object.freeze({
 320001001:{branch:'martial',level:28,classes:['DRAGOON','GLADIATOR','JUGGERNAUT']},
 100055001:{branch:'archery',level:28,classes:['AGENT','ASSASSIN','DISTURBANCE']},
 260006001:{branch:'exorcism',level:28,classes:['ASCETIC','EXORCIST','MONK']},
 320004001:{branch:'archery',level:28,classes:['ARCHER','PREDATOR','SNIPER']},
 330004001:{branch:'martial',level:28,classes:['GENERAL','KNIGHT','PALADIN']},
 320002001:{branch:'blessing',level:20,classes:['CLERIC','ENCHANTER','PRIEST']}
});
function currentOsPartyAccess(record,id){
 const access=osPartySourceAccess[id];
 if(!access)return true;
 const assigned=Object.keys(record?.classes||{}).sort();
 return record?.id===id&&record.learnable===true&&
  record.prereq===null&&record.charLevel===access.level&&
  record.branch===access.branch&&
  Array.isArray(record.reqs)&&record.reqs.length===0&&
  assigned.length===access.classes.length&&assigned.every((key,index)=>
   key===access.classes[index]&&record.classes[key]===1);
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
  // These two independent ally models share their exact source/FV/caster
  // gate with the calculator. Profile input validity is checked separately.
  const sharedSource=row.id===330005001||row.id===320006001;
  const sourceAccess=sharedSource?Boolean(root.PandoraOSCalculator?.alliedBuffSource?.({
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
 if(!source.classes||typeof source.classes!=='object'||
  !Object.hasOwn(source.classes,jobKey)||source.classes[jobKey]!==1)
  return {allowed:false,
  ru:'Недоступно для этой профессии',en:'Unavailable to this class'};
 // Source class assignment is broader than actual trainable branch caps.
 // A hypothetical 41 Warding on a Warrior (max 5) cannot activate a buff.
 if(branchCaps&&typeof branchCaps==='object'&&source.branch){
  const limit=branchCaps[source.branch],trained=branchMasteries?.[source.branch]??0;
  if(!Number.isSafeInteger(limit)||limit<=0||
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
const selfSourceSpecs=Object.freeze({
 142051001:{branch:'brush',level:0,reqs:[['brush',21]],
  ep:'EP_CRITICALRATE_CONST',shape:'mastery',
  extra:['EP_LOST_CHANGE_WEAPON',[0,0,0,0]]},
 260005001:{branch:'warding',level:0,reqs:[['warding',16]],
  ep:'EP_AVOIDANCE_CONST',shape:'stat-mastery'},
 260008001:{branch:'warding',level:0,reqs:[['warding',41]],
  ep:'EP_AVOIDANCE_CONST',shape:'constant',
  extra:['EP_LOST_WARDING_DAMAGE',[0,0,0,2]]},
 260002001:{branch:'warding',level:12,reqs:[],
  ep:'EP_MOVESPEED_SCALE',shape:'constant'},
 213702001:{branch:'archery',level:35,reqs:[],
  ep:'EP_ATTACKINTERVAL_SCALE',shape:'constant',
  extra:['EP_LOST_CHANGE_WEAPON',[0,0,0,0]]}
});
function selfSourceFV(record,id){
 const spec=selfSourceSpecs[id];
 if(!spec||record?.id!==id||record.skillType!=='MYSELF'||
  record.learnable!==true||record.prereq!==null||
  record.charLevel!==spec.level||record.branch!==spec.branch||
  !Array.isArray(record.reqs)||record.reqs.length!==spec.reqs.length||
  !spec.reqs.every(([branch,amount],i)=>record.reqs[i]?.branch===branch&&
   record.reqs[i]?.amount===amount)||
  !record.classes||!Object.values(record.classes).some(v=>v===1)||
  !Array.isArray(record.funcs)||
  record.funcs.length!==(spec.extra?2:1))return null;
 const parts=record.funcs.filter(f=>f?.ep===spec.ep&&f.dir==='TARGET');
 if(parts.length!==1)return null;
 const primary=parts[0],v=primary.fv1;
 if(!Array.isArray(v)||v.length!==4||!v.every(Number.isSafeInteger)||
  v[1]!==0||v.some(x=>x<0)||v.some(x=>x>200)||
  !Array.isArray(primary.fv2)||primary.fv2.length!==4||
  primary.fv2.some(x=>x!==0))return null;
 if(spec.shape==='constant'&&(v[0]!==0||v[2]!==0))return null;
 if(spec.shape==='mastery'&&v[0]!==0)return null;
 if(spec.shape==='stat-mastery'&&(v[0]>100||v[2]>100))return null;
 if(spec.shape==='mastery'&&v[2]>100)return null;
 if(spec.extra){
  const [ep,expected]=spec.extra;
  const extras=record.funcs.filter(f=>f?.ep===ep&&f.dir==='TARGET');
  if(extras.length!==1||
   JSON.stringify(extras[0].fv1)!==JSON.stringify(expected)||
   JSON.stringify(extras[0].fv2)!=='[0,0,0,0]')return null;
 }
 return v;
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
   counted:numericIds.has(row.id)&&numericSourceAvailable(record,row.id)};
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
// Same signed, flat TARGET FV1 form as the independent Hero Book inspector.
// A changed official number may flow through; any new unknown channel fails.
function sourceConstant(record,ep){
 const rows=(record?.funcs||[]).filter(f=>f?.ep===ep&&f.dir==='TARGET');
 if(rows.length!==1)return null;
 const f=rows[0],v=f.fv1;
 if(!Array.isArray(v)||v.length!==4||!v.every(Number.isSafeInteger)||
  v.slice(0,3).some(n=>n!==0)||v[3]<0||v[3]>100||
  !Array.isArray(f.fv2)||f.fv2.length!==4||
  f.fv2.some(n=>n!==0))return null;
 return v[3];
}
// Book's modeled/pending status must agree with the actual applied-source
// guard; a corrupted current-OS FV cannot be advertised as an active number.
function numericSourceAvailable(record,id){
 if(!currentOsPartyAccess(record,id))return false;
 if(selfSourceSpecs[id])return selfSourceFV(record,id)!==null;
 if(id===100055001)return record?.skillType==='PARTY_ALL'&&
  record.funcs?.length===2&&
  sourceConstant(record,'EP_TOHIT_CONST')!==null&&
  sourceConstant(record,'EP_TOHIT_SCALE')!==null;
 if(id===330004001)return record?.skillType==='PARTY_ALL'&&
  record.funcs?.length===1&&
  sourceConstant(record,'EP_MAGIC_RESISTANCE_CONST')!==null;
 if(id===320002001)return record?.skillType==='PARTY_ALL'&&
  record.funcs?.length===1&&
  sourceConstant(record,'EP_HEAL_TIME_SCALE')!==null;
 return true;
}
// Current OS adds caster-mastery/recipient-attribute coefficient terms
// to two legacy toggles marked "not implemented" in archived Remaked.
// These are source-coefficient MODELS, not observed server action results.
function applied({selected=[],skills={},jobKey=null,level=1,weapon=null,
 branchMasteries={},branchCaps=null,stats={}}={}){
 const chosen=new Set(selectedIds(selected)),result={};
 for(const row of definitions){
  if(!chosen.has(row.id)||!numericIds.has(row.id))continue;
  const gate=enabled(row,{skills,jobKey,level,weapon,branchMasteries,branchCaps});
  if(!gate.allowed)continue;
  const record=skills[String(row.id)];
  if(row.id===100055001){
   // Both independent target effects and their FV2 vectors must match.
   // A corrupted or expanded source must not silently alter hero accuracy.
   if(record.skillType==='PARTY_ALL'&&record.funcs.length===2){
    const flat=sourceConstant(record,'EP_TOHIT_CONST');
    const percent=sourceConstant(record,'EP_TOHIT_SCALE');
    if(flat!==null&&percent!==null)result.thirdEye={flat,percent};
   }
  }else if(row.id===330004001){
   if(record.skillType==='PARTY_ALL'&&record.funcs.length===1){
    const magic=sourceConstant(record,'EP_MAGIC_RESISTANCE_CONST');
    if(magic!==null)result.providence={magic};
   }
  }else if(row.id===142051001){
   const rank=branchMasteries?.brush;
   const vector=selfSourceFV(record,row.id);
   if(vector&&Number.isSafeInteger(rank)&&rank>=0&&rank<=100)
    result.coldBlood={critical:vector[3]+Math.floor(rank*vector[2]/100),
     modeled:true};
  }else if(row.id===260005001){
   const rank=branchMasteries?.warding,agi=stats?.agi;
   const vector=selfSourceFV(record,row.id);
   if(vector&&Number.isSafeInteger(rank)&&rank>=0&&rank<=100&&
    Number.isSafeInteger(agi)&&agi>=0&&agi<=500)
    result.quickStep={dodge:vector[3]+Math.floor(agi*vector[0]/100)+
     Math.floor(rank*vector[2]/100),modeled:true};
  }else if(row.id===260008001){
   const vector=selfSourceFV(record,row.id);
   if(vector)result.avoidance={dodge:vector[3]};
  }else if(row.id===260002001){
   // Remaked Flag 11_0, Calc(MoveSPD): additive +30 speed index.
   const vector=selfSourceFV(record,row.id);
   if(vector)result.lightness={movement:vector[3]};
  }else if(row.id===213702001){
   // Same OS EP_ATTACKINTERVAL_SCALE channel as the existing Lunge preview.
   const vector=selfSourceFV(record,row.id);
   if(vector)result.swiftArrow={attackSpeed:vector[3]};
  }else if(row.id===320002001){
   // An allied buff, never gated by the receiving hero's priest class.
   // This is a recovery-speed index, NOT +90 MP per tick.
   if(record.skillType==='PARTY_ALL'&&record.funcs.length===1){
    const manaRecoverySpeed=sourceConstant(record,'EP_HEAL_TIME_SCALE');
    if(manaRecoverySpeed!==null)result.blessedRepose={manaRecoverySpeed};
   }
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
