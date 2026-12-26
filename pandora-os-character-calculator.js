(function(root){
'use strict';
const plannerMaxLevel=()=>root.PandoraLevelProgression?.maxLevel()??55;
// Five opt-in self buffs share one source contract with their read-only
// previews. Source identity is separate from the current hero's eligibility.
// Keep legitimate FV1 revisions within the existing modeled domain; unknown
// acquisition, target, loss or secondary channels must not apply an old model.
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
function selfBuffSource({id,skillCatalog}={}){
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
// Current OS Warlock Concentration is consumed after one attack. Report only
// its source-checked current-hero modifiers; no opponent or final hit is modeled.
function nextMagicConcentrationPreview({skillCatalog,classes,jobKey,level,
 masteries={},branchCaps={}}={}){
 const natural=value=>Number.isSafeInteger(value)&&value>=0;
 if(jobKey!=='WARLOCK'||!natural(level)||level<45||level>55)return null;
 const job=classes?.WARLOCK,skill=skillCatalog?.['410000101'];
 const cap=branchCaps?.element,mastery=masteries.element??0;
 if(job?.id!=='WARLOCK'||job.branchCaps?.element!==cap||
  !natural(cap)||cap>100||!natural(mastery)||mastery>cap||
  skill?.id!==410000101||skill.learnable!==true||
  skill.skillType!=='MYSELF'||skill.branch!=='element'||
  skill.branchRaw!=='SORCERY_ELEMENTAL'||skill.element!==null||
  skill.charLevel!==45||skill.powerStat!=='INT'||
  skill.prereq!==null||skill.damage!==null||skill.weaponUse!==null||
  JSON.stringify(skill.reqs)!=='[]'||
  JSON.stringify(skill.classes)!=='{"WARLOCK":1}'||
  skill.funcs?.length!==3)return null;
 const effects=[
  ['EP_ELEMENT_DAMAGE_SCALE',[0,0,30,20]],
  ['EP_ELEMENT_BONUS',[0,0,0,30]],
  ['EP_LOST_ELEM_ATK_END',[0,0,0,0]]
 ];
 if(!effects.every(([name,values],i)=>{
  const fx=skill.funcs[i];
  return fx?.ep===name&&fx.dir==='TARGET'&&
   JSON.stringify(fx.fv1)===JSON.stringify(values)&&
   JSON.stringify(fx.fv2)==='[0,0,0,0]';
 }))return null;
 return {skillId:410000101,damageRate:20+Math.floor(30*mastery/100),
  penetration:30,mastery};
}
// Formula source: current game server class coefficients, cross-checked with
// Pandora-Saga-Simulator-remaked/modern/current-vitals.js (Modern 4.25+).
// Game-client formula coverage is NOT complete without all enhancement/set/skill sources.
const keys=['vit','str','agi','dex','spi','int'];
// Keep signed/fractional supported modifiers while rejecting unsafe
// source magnitudes and totals before they reach visible hero statistics.
const boundedMetric=value=>Number.isFinite(value)&&
 Math.abs(value)<=Number.MAX_SAFE_INTEGER;
const keyByEffect={EP_VITARITY_CONST:'vit',EP_STRENGTH_CONST:'str',EP_AGILITY_CONST:'agi',
 EP_DEXTERITY_CONST:'dex',EP_SPIRITUAL_CONST:'spi',EP_INTELIGENCE_CONST:'int'};
const percentByEffect={EP_MAXLIFE_SCALE:'hp',EP_MAXMANA_SCALE:'mp'};
const guildRates=Object.freeze([0,2,4,6,9,12,15]);
const bonusByEffect=Object.freeze({
 EP_FIRE_RESISTANCE_CONST:'fire',EP_COLD_RESISTANCE_CONST:'ice',
 EP_LIGHTNING_RESISTANCE_CONST:'lightning',EP_POISON_RESISTANCE_CONST:'poison',
 EP_CHARM_RESISTANCE_CONST:'charm',EP_HOLY_RESISTANCE_CONST:'light',
 EP_DARK_RESISTANCE_CONST:'dark',EP_MAGIC_RESISTANCE_CONST:'magic',
 EP_TOHIT_CONST:'accuracy',EP_AVOIDANCE_CONST:'dodge',
 EP_CRITICALRATE_CONST:'criticalChance',
 EP_IMMUNE_VIT_TYPE:'physicalStatus',EP_IMMUNE_SPI_TYPE:'mentalStatus',
 EP_IMMUNE_BURN:'burn',EP_IMMUNE_STUN:'stun',
 EP_IMMUNE_NUMB:'numb',EP_IMMUNE_TUMBLE:'tumble',
 EP_IMMUNE_KNOCKBACK:'knockback',EP_IMMUNE_SLEEP:'sleep',
 EP_IMMUNE_SILENCE:'silence',EP_IMMUNE_EVIL:'evil',
 EP_IMMUNE_CURSE:'curse',EP_IMMUNE_DISEASE:'disease',
 EP_IMMUNE_RAVING:'madness',EP_BLOCK_BREAK_RESIST:'blockBreak',
 EP_CRITICAL_REGIST:'incomingCriticalReduction'
});
function halfToEven(value){
 if(!Number.isFinite(value))return null;
 const lower=Math.floor(value),fraction=value-lower;
 return fraction<0.5?lower:fraction>0.5?lower+1:lower%2===0?lower:lower+1;
}
function effectiveAbility(basic,flat=0,percent=0){
 // Keep the original basic-based percentage and floor order, but do not
 // trust a plausible final value after an unsafe positive/negative product.
 if(![basic,flat,percent].every(boundedMetric))return null;
 const sum=basic+flat,numerator=basic*percent;
 if(!boundedMetric(sum)||!boundedMetric(numerator))return null;
 const percentage=Math.floor(numerator/100);
 if(!boundedMetric(percentage))return null;
 const exact=sum+percentage;
 return boundedMetric(exact)?Math.max(1,exact):null;
}
// Match current class-client integer-cents truncation instead of JS float drift.
function classBaseComponents(classPart,level,attribute,key){
 if(!classPart||!Number.isSafeInteger(level)||level<1||
   !boundedMetric(attribute)||attribute<0)return null;
 const parts=[classPart.base,classPart.lv,classPart[key]];
 if(!parts.every(n=>Number.isFinite(n)&&Math.abs(n*100-Math.round(n*100))<1e-6))
  return null;
 const hundredths=parts.map(n=>Math.round(n*100));
 if(!hundredths.every(Number.isSafeInteger))return null;
 const levelCents=level*hundredths[1],attributeCents=attribute*hundredths[2];
 // Reject damaged input before an imprecise product is divided by 100 or
 // concealed by opposite-signed terms. Retain the old integer-cent flooring.
 if(!Number.isSafeInteger(levelCents)||!Number.isSafeInteger(attributeCents))
  return null;
 const afterLevel=hundredths[0]+levelCents;
 if(!Number.isSafeInteger(afterLevel))return null;
 const cents=afterLevel+attributeCents;
 if(!Number.isSafeInteger(cents))return null;
 return {constant:classPart.base,levelRate:classPart.lv,attributeRate:classPart[key],
  level,attribute,rawCents:cents,base:Math.floor(cents/100)};
}
function classBase(classPart,level,attribute,key){
 return classBaseComponents(classPart,level,attribute,key)?.base??null;
}
// Parse only the explicit improvement clauses in the preserved OS item text.
// These bonuses are absent from the base effects array; unknown prose is ignored.
function refinementEffects(record,grade){
 // Keep numeric fallback stable when a localized item description replaces RU text.
 const description=record?.sourceDesc??record?.desc;
 if(!record||!Number.isSafeInteger(grade)||grade<1||grade>10||typeof description!=='string'||
  (Object.hasOwn(record,'effects')&&!Array.isArray(record.effects)))return [];
 const structured=Array.isArray(record.effects)?record.effects:[];
 const result=[],candidates=[
  // Match a whole magnitude token; malformed decimals/exponents must not
  // be partially read as smaller, invented integral bonuses.
  [/ОЗ\s*([+-])\s*(\d+)\s*(%)?(?![\p{L}\d]|[.,]\d)/gu,'hp'],
  [/ОМ\s*([+-])\s*(\d+)\s*(%)?(?![\p{L}\d]|[.,]\d)/gu,'mp'],
  [/ВЫН\s*([+-])\s*(\d+)(?![\p{L}\d]|[.,]\d)/gu,'vit'],
  [/СД\s*([+-])\s*(\d+)(?![\p{L}\d]|[.,]\d)/gu,'spi']
 ];
 const kinds={hp:['EP_MAXLIFE_CONST','EP_MAXLIFE_SCALE'],
  mp:['EP_MAXMANA_CONST','EP_MAXMANA_SCALE'],
  vit:['EP_VITARITY_CONST'],spi:['EP_SPIRITUAL_CONST']};
 const sections=[
  {match:description.match(/За каждые\s+(\d+)\s+единиц[ыу]\s+улучшения\s*:\s*([\s\S]*?)(?=При улучшении на|За каждые|$)/i),
   count:g=>Math.floor(g/Number(description.match(/За каждые\s+(\d+)/i)?.[1]||Infinity)),index:2},
  {match:description.match(/При улучшении на\s*\+(\d+)\s+и выше\s*:\s*([\s\S]*)/i),
   count:g=>g>=Number(description.match(/При улучшении на\s*\+(\d+)/i)?.[1])?1:0,index:2}
 ];
 for(const part of sections){
  if(!part.match)continue;
  const times=part.count(grade);
  if(!Number.isSafeInteger(times)||times<=0)continue;
  for(const [regexp,kind] of candidates){
   regexp.lastIndex=0;
   for(const match of part.match[part.index].matchAll(regexp)){
    const rate=Boolean(match[3]),func=kinds[kind][rate?1:0];
    if(!func)continue;
    // A structured grade-gated effect takes precedence over textual fallback.
    if(structured.some(e=>e&&typeof e==='object'&&!Array.isArray(e)&&
      e.func===func&&Number.isFinite(e.min)&&e.min>0))continue;
    // Imported text magnitudes must stay exact before scaling to +10.
    // Reject only the damaged clause, keeping valid sibling bonuses.
    const magnitude=Number(match[2]);
    if(!Number.isSafeInteger(magnitude))continue;
    const scaled=magnitude*times;
    if(!Number.isSafeInteger(scaled))continue;
    const sign=match[1]==='-'?-1:1;
    result.push({func,a:sign*scaled,fromRefinement:true});
   }
  }
 }
 return result;
}
// Official current OS itemForth level snapshots override narrative parsing.
// Official OS itemForth rows are cumulative breakpoint snapshots: a +3
// bonus remains at +4 and +5, until a new breakpoint appears. The checked-in
// items never remove a previous effect channel at a higher breakpoint.
// [] is authoritative zero below the first step; null means no OS Forth row.
// Only validated grade boundaries may affect numeric character results.
// Invalid source gates are excluded rather than treated as unrestricted.
function validEffectGradeBounds(effect){
 if(!effect||typeof effect!=='object'||Array.isArray(effect))return false;
 for(const field of ['min','max']){
  if(Object.hasOwn(effect,field)&&
    (!Number.isSafeInteger(effect[field])||effect[field]<0||effect[field]>10))
   return false;
 }
 return !(Object.hasOwn(effect,'min')&&Object.hasOwn(effect,'max')&&
  effect.min>effect.max);
}
function forthSnapshotAtGrade(itemForth,id,grade){
 const byGrade=itemForth?.[String(id)];
 if(!byGrade||typeof byGrade!=='object'||Array.isArray(byGrade))
  return itemForth&&typeof itemForth==='object'&&
   Object.hasOwn(itemForth,String(id))?[]:null;
 // An incomplete/malformed grade must never silently use an older Forth
 // level or the fallback text: [] denotes no authoritative extra effects.
 if(Object.entries(byGrade).some(([key,rows])=>
   !/^(?:[1-9]|10)$/.test(key)||!Array.isArray(rows)||
   rows.some(row=>row&&typeof row==='object'&&!Array.isArray(row)&&
    typeof row.func==='string'&&
    (!validEffectGradeBounds(row)||!Number.isFinite(row.a)||
    (Object.hasOwn(row,'b')&&!Number.isFinite(row.b))))))return [];
 let nearest=-1;
 for(const [key,rows] of Object.entries(byGrade)){
  const level=Number(key);
  if(!Number.isSafeInteger(level)||level<1||level>grade||
   !Array.isArray(rows)||level<=nearest)continue;
  nearest=level;
 }
 return nearest<0?[]:byGrade[String(nearest)];
}
// Published item descriptions specify elemental conditions for these
// particular numeric Forth rows. Keep the raw catalog/inspection API intact:
// only the equipped-character computation uses this contextual view.
// Keep current Forth amounts and thresholds. An owner-confirmed boundary
// resolves ambiguous description wording without rewriting raw source data.
// This does not establish unverified final server arithmetic or stacking.
// Ordinary vs magical gem type is not inferred where descriptions do not
// distinguish it; a wrong/missing element never qualifies.
const ELEMENT_GATED_FORTH=Object.freeze({
 // Ice Blast, its freeze roll and the ordinary Freeze chance are described
 // separately. Never add those rolls to innate EP_IMMUNE_NUMB resistance.
 ...Object.fromEntries([251,451,651,851,1051,1251,1492,2041,2261,2441]
  .map(id=>[id,{element:'ice',minGrade:7,codes:['EP_TOHIT_CONST']}])),
 1651:{element:'ice',minGrade:7,codes:['EP_COLD_RESISTANCE_CONST']},
 1861:{element:'ice',minGrade:7,codes:['EP_TOHIT_CONST','EP_RACE_MANA_COSTCUT']},
 2651:{element:'ice',minGrade:7,codes:['EP_INTELIGENCE_CONST','EP_RACE_MANA_COSTCUT','EP_COLD_RESISTANCE_CONST']},
 2851:{element:'ice',minGrade:7,codes:['EP_INTELIGENCE_CONST','EP_RACE_MANA_COSTCUT']},
 // The current Forth rows for these ten fire weapons describe only Burn;
 // gate the exact triggered skill, never an unrelated future proc.
 ...Object.fromEntries([252,452,652,852,1052,1252,1493,2042,2262,2442]
  .map(id=>[id,{element:'fire',codes:[],burn:true}])),
 1641:{element:'light',codes:['EP_DAMAGERATE_SCALE','EP_ARMORCLASS_SCALE']},
 1652:{element:'fire',codes:['EP_FIRE_RESISTANCE_CONST'],burn:true},
 2652:{element:'fire',codes:['EP_SPIRITUAL_CONST','EP_FIRE_RESISTANCE_CONST']},
 2653:{element:'dark',codes:['EP_DARK_RESISTANCE_CONST']},
 2655:{element:'poison',codes:['EP_BUFF_TOHIT_SCALE','EP_BADEFFECT_TIME_CAST_SCALE']},
 2852:{element:'fire',codes:['EP_INTELIGENCE_CONST']},
 2855:{element:'poison',codes:['EP_BUFF_TOHIT_SCALE','EP_BADEFFECT_TIME_CAST_SCALE']},
 2857:{element:'rainbow',codes:['EP_ELEMENT_DAMAGE_SCALE']},
 // Current Forth starts at 7; the owner confirmed +7 and above on 2026-12-12.
 // Preserve the Light condition and raw RU/EN prose; see the shield audit.
 17033:{slot:'shield',element:'light',minGrade:7,codes:['EP_CAST_HEAL_LIFE_SCALE']}
});
function matchingElementGem(gemSelections,slot,itemId,grade,element){
 if(!Array.isArray(gemSelections))return false;
 const candidates=gemSelections.filter(row=>row?.slot===slot);
 if(candidates.length!==1)return false;
 const choice=candidates[0];
 return choice.itemId===itemId&&choice.grade===grade&&
  ['physical','magical'].includes(choice.gem?.type)&&choice.gem.element===element;
}
function equippedElementForth(itemForth,records,gemSelections){
 if(!itemForth||typeof itemForth!=='object'||Array.isArray(itemForth))return itemForth;
 let result=itemForth;
 for(const [id,rule] of Object.entries(ELEMENT_GATED_FORTH)){
  if(!Object.hasOwn(itemForth,id))continue;
  const slot=rule.slot||'weapon';
  const equipped=[...equippedTuples(records)].filter(([source,record])=>
   source==='item:'+id&&record?.id===Number(id));
  if(!equipped.length)continue;
  const byGrade=itemForth[id];
  if(!byGrade||typeof byGrade!=='object'||Array.isArray(byGrade))continue;
  if(id==='2651'){
   // Before the winter update this ID had unconditional INT/MP at +6
   // and +7. Keep that intact for the old catalogue. If snapshots are
   // mixed, neither the old nor the new upgrade bonus can be trusted.
   const oldTable=Array.isArray(byGrade[6])&&byGrade[6].some(e=>e?.func==='EP_MAXMANA_SCALE');
   const oldWand=equipped.every(([,item])=>
    /самоцвета льда больше, чем на \+6|enhanced beyond \+6 with an Ice Gem/i.test(item.sourceDesc??item.desc));
   if(oldWand!==oldTable){
    if(result===itemForth)result={...itemForth};
    result[id]={};
    continue;
   }
   if(oldWand)continue;
  }
  // One exact equipped item, grade and one selection for its own slot.
  // Reject stale, ambiguous, malformed, wrong-slot or foreign identities.
  if(equipped.length===1&&equipped[0][1].slot===slot){
   const grade=equipped[0][2];
   if(Number.isInteger(grade)&&grade>=(rule.minGrade??0)&&grade<=10&&
    matchingElementGem(gemSelections,slot,Number(id),grade,rule.element))continue;
  }
  // Do not turn malformed source data into a healthy snapshot by filtering
  // away invalid rows; the existing authoritative validation still applies.
  const filtered=Object.fromEntries(Object.entries(byGrade).map(([grade,rows])=>
   [grade,Array.isArray(rows)?rows.filter(row=>
    !(rule.codes.includes(row?.func)||
     (rule.burn===true&&row?.func==='EP_ONHIT_SKILL_EXEC'&&row.a===500000005))||
    !validEffectGradeBounds(row)||
    !Number.isFinite(row.a)||(Object.hasOwn(row,'b')&&!Number.isFinite(row.b))):rows]));
  if(result===itemForth)result={...itemForth};
  result[id]=filtered;
 }
 return result;
}
function sourceEffects(source,record,grade,itemForth=null){
 if(!record||typeof record!=='object'||
  !Number.isInteger(grade)||grade<0||grade>10)return [];
 const key=String(source);
 // A stored/imported record may contain a stale ID after a catalog update.
 // The source and the canonical item/Soul record must agree before any
 // effects (including HP and MP) are used in character calculations.
 const exact=key.match(/^(item|soul):(\d+)$/);
 if(exact&&(!Object.hasOwn(record,'id')||
  !Number.isSafeInteger(record.id)||String(record.id)!==exact[2]))return [];
 // Imported or owner-edited structured data can be incomplete. A null
 // row must never crash the stat rebuild or be interpreted as an effect.
 const safeRows=rows=>Array.isArray(rows)?rows.filter(row=>
  validEffectGradeBounds(row)&&typeof row.func==='string'):[];
 const primary=safeRows(record.effects);
 if(!key.startsWith('item:'))return primary;
 // A Forth snapshot is tied to the official ID, not to a synthetic record
 // label; otherwise arbitrary imported records could inherit the grade
 // bonuses of an unrelated equipment entry.
 const canonical=Number.isSafeInteger(record.id)&&
  key==='item:'+record.id;
 const snapshot=canonical?forthSnapshotAtGrade(itemForth,record.id,grade):null;
 if(Array.isArray(snapshot))return [...primary,...safeRows(snapshot)];
 // Only an item without a structured Forth record uses narrative fallback;
 // never double count it alongside the official cumulative grade snapshots.
 return [...primary,...refinementEffects(record,grade)];
}

// Current OS unison.json defines companion item IDs and root-item improvement
// thresholds. Count companions excluding root, as the actual item descriptions
// specify; grade applies to the set's root item. Only known linear coefficients
// (f=0, b=0) are numeric. Status-type zero codes remain named effects, not
// invented resistance percentages.
function unisonPreview({records=[],catalog=null}={}){
 const active=[],supplemental=[],pending=[];
 if(!catalog||typeof catalog!=='object'||!Array.isArray(records))
  return {active,supplemental,pending};
 const equipped=new Map();
 for(const tuple of records){
  if(!Array.isArray(tuple)||tuple.length<3)continue;
  const [source,item,grade]=tuple;
  // Invalid or mismatched imported records must never count as set pieces.
  // Equipment eligibility (slot, class, race, level) is checked upstream.
  if(!item||typeof item!=='object'||Array.isArray(item)||
   !Object.hasOwn(item,'id')||!Number.isSafeInteger(item.id)||item.id<0||
   String(source)!=='item:'+item.id||
   !Number.isInteger(grade)||grade<0||grade>10)continue;
  equipped.set(String(item.id),{item,grade});
 }
 for(const [id,set] of Object.entries(catalog)){
  if(!Array.isArray(set?.members)||!Array.isArray(set?.rows)||
   !Object.hasOwn(set,'id')||!Number.isSafeInteger(set.id)||String(set.id)!==id||
   !set.members.every(member=>Number.isSafeInteger(member)&&member>0))continue;
  const root=equipped.get(id);
  if(!root)continue;
  // The item itself cannot also count as one of its set companions.
  const companionIds=[...new Set(set.members.map(String).filter(key=>key!==id))];
  const count=companionIds.filter(key=>equipped.has(key)).length;
  const matched=companionIds.filter(key=>equipped.has(key));
  const effects=[],conditions=[];
  for(const row of set.rows){
   // A damaged/partial set entry is not an implicit grade-0 bonus. Ignore
   // only that row, retaining independently verified companion effects.
   if(!row||typeof row!=='object'||Array.isArray(row)||
    !Number.isSafeInteger(row.minC)||!Number.isSafeInteger(row.maxC)||
    !Number.isSafeInteger(row.minL)||!Number.isSafeInteger(row.maxL)||
    row.minC<0||row.minC>row.maxC||row.maxC>companionIds.length||
    row.minL<0||row.minL>row.maxL||row.maxL>10||
    count<row.minC||count>row.maxC||
    root.grade<row.minL||root.grade>row.maxL)continue;
   const a=row.a,b=row.b;
   if(!a||!b||a.f!==0||
    !boundedMetric(a.p)||!boundedMetric(a.c)||
    b.f!==0||b.p!==0||b.c!==0){
    pending.push({id,func:row.func});continue;
   }
   // Source grade slope and constant are independent numeric parameters.
   // Their multiplication must remain representable before summation; an
   // opposite signed constant cannot restore lost precision.
   const product=a.p*root.grade,value=product+a.c;
   if(!boundedMetric(product)||!boundedMetric(value)){
    pending.push({id,func:row.func});continue;
   }
   if(typeof row.func!=='string')continue;
   if(row.func==='EP_PROTECTION_TUMBLE'){
    conditions.push({func:row.func,label:'Защита от падения'});
    continue;
   }
   effects.push({func:row.func,a:value,b:0,fromUnison:true});
  }
  if(effects.length||conditions.length){
   active.push({id:Number(id),name:root.item.name||'Комплект',
    companionCount:count,required:companionIds.length,matched,
    grade:root.grade,effects,conditions});
   if(effects.length)supplemental.push(['set:'+id,
    {name:root.item.name||'Комплект',effects},root.grade]);
  }
 }
 return {active,supplemental,pending};
}
// Read only genuine [source, record, grade] tuples across all individual
// equipment previews. A damaged saved entry cannot suppress the valid ones.
function* equippedTuples(records){
 if(!Array.isArray(records))return;
 for(const tuple of records)
  if(Array.isArray(tuple)&&tuple.length>=3)yield tuple;
}
// Active shield-only skills must use the same canonical item identity and
// grade boundaries as the displayed armor preview. Synthetic ID-less source
// labels in isolated legacy tests retain their established compatibility.
function hasEquippedShield(records){
 for(const [source,record,grade] of equippedTuples(records)){
  if(!String(source).startsWith('item:')||!record||
   typeof record!=='object'||Array.isArray(record)||
   record.slot!=='shield'||record.name==='-'||
   !Number.isSafeInteger(grade)||grade<0||grade>10)continue;
  const exact=String(source).match(/^item:(\d+)$/);
  if(exact&&(!Number.isSafeInteger(record.id)||
   String(record.id)!==exact[1]))continue;
  return true;
 }
 return false;
}
function gatherEffects(records=[],itemForth=null){
 const flat=Object.fromEntries(keys.map(k=>[k,0]));
 const health={hp:0,mp:0},percent={hp:[],mp:[]},bonuses={},ignored=new Set(),trace=[];
 // Imported, saved and catalog-backed lists must not let one malformed
 // tuple interrupt every other legitimate numeric character effect.
 for(const tuple of Array.isArray(records)?records:[]){
  if(!Array.isArray(tuple)||tuple.length<3)continue;
  const [source,record,grade]=tuple;
  for(const eff of sourceEffects(source,record,grade,itemForth)){
   if(Number.isFinite(eff.min)&&grade<eff.min)continue;
   if(Number.isFinite(eff.max)&&grade>eff.max)continue;
   // Explicit OS effect numeric fields are numbers. Coercing null, "" or
   // true to 0/1 silently disagreed with effectCoverage's own source audit.
   const value=eff?.a,key=Object.hasOwn(keyByEffect,eff?.func)?
    keyByEffect[eff.func]:null;
   // Current item, Soul and Forth effect quantities are signed integers.
   // Ignore an unsafe imported magnitude rather than overflow a stat total.
   if(!Number.isSafeInteger(value)){ignored.add(eff?.func);continue}
   // Each input may be safe by itself while a multi-item sum loses
   // integer precision. Drop only the offending effect, not the build.
   const add=(bucket,name)=>{
    const total=(bucket[name]||0)+value;
    if(!Number.isSafeInteger(total)){ignored.add(eff.func);return false;}
    bucket[name]=total;return true;
   };
   if(key){if(!add(flat,key))continue;}
   else if(eff.func==='EP_MAXLIFE_CONST'){
    if(!add(health,'hp'))continue;
   }else if(eff.func==='EP_MAXMANA_CONST'){
    if(!add(health,'mp'))continue;
   }else if(Object.hasOwn(percentByEffect,eff.func))
    percent[percentByEffect[eff.func]].push({source,value});
   else if(Object.hasOwn(bonusByEffect,eff.func)){
    if(!add(bonuses,bonusByEffect[eff.func]))continue;
   }else{ignored.add(eff.func);continue}
   trace.push({source,func:eff.func,value});
  }
 }
 return {flat,health,percent,bonuses,ignored:[...ignored],trace};
}
// Old browser drafts may store integer ranks as decimal text. Parse only
// canonical decimal integers; never coerce booleans, arrays, objects, hex,
 // exponent notation or fractions into granted skill/passive levels.
function guildRank(raw){
 if(Number.isSafeInteger(raw))return raw;
 if(typeof raw!=='string'||!/^(?:0|[1-9][0-9]*)$/.test(raw.trim()))return null;
 const n=Number(raw.trim());
 return Number.isSafeInteger(n)?n:null;
}
function bonusFor(kind,base,effects,enhancements){
 const flat=effects?.health?.[kind],parts=effects?.percent?.[kind];
 if(!Number.isSafeInteger(base)||base<0||
  !Number.isSafeInteger(flat)||!Array.isArray(parts)||
  parts.some(p=>!p||!Number.isSafeInteger(p.value)))return null;
 // Source percentages are applied individually, but an unsafe base*rate
 // cannot become reliable simply because dividing by 100 looks small.
 const percentProducts=parts.map(p=>base*p.value);
 if(percentProducts.some(product=>!Number.isSafeInteger(product)))return null;
 const percentParts=parts.map((p,i)=>({
  source:p.source,rate:p.value,amount:Math.floor(percentProducts[i]/100)
 }));
 // Floor each source component independently, but never render a
 // nonfinite or imprecise HP/MP value from damaged equipment data.
 if(percentParts.some(p=>!Number.isFinite(p.rate)||
   !Number.isSafeInteger(p.amount)))return null;
 const level=guildRank(enhancements?.[kind==='hp'?'guildHp':'guildMp']??0);
 // Retain legacy decimal text, never coerce booleans or arrays to levels.
 if(level===null||level<0||level>=guildRates.length)return null;
 const guildRate=guildRates[level];
 const guildProduct=base*guildRate;
 const hasLifeSign=kind==='hp'&&enhancements?.lifeSign===true;
 const lifeSignProduct=hasLifeSign?base*15:0;
 if(!Number.isSafeInteger(guildProduct)||
  !Number.isSafeInteger(lifeSignProduct))return null;
 const guild=Math.floor(guildProduct/100);
 const lifeSign=hasLifeSign?250+Math.floor(lifeSignProduct/100):0;
 // An oversized partial sum must never cancel back into a plausible total.
 let total=flat;
 for(const part of [...percentParts.map(x=>x.amount),guild,lifeSign]){
  total+=part;
  if(!Number.isSafeInteger(total))return null;
 }
 if(![guild,lifeSign,total,base+total].every(Number.isSafeInteger))return null;
 return {flat,percentParts,guildRate,guild,lifeSign,total};
}
// Preserved Remaked js/calc.js attribute rules (Calc STA/STR/AGI/DEX/SPR/INT):
// SelBuffClan_9 adds its selectedIndex to all six attributes;
// Flag.Honor === 1 adds 1 to all six (including SPR in executed formula);
// Flag 14_9 adds floor(InBuff_1 / 10) to STR, AGI and INT.
// Remaked Legacy js/ini.js Skill['Honor'][0..12] and js/calc.js Flag.Honor=1..13.
// A title is mutually exclusive: one active honor at a time.
const honorTitles=Object.freeze([
 ['Нет титула','None',{}],
 ['Сила познания','Curiosity to strength',{allAttributes:1}],
 ['Золотое сердце','Heart of love',{healingSkills:10}],
 ['Том огня','Signs of fire',{attackPercent:2,fireMagic:5,fire:10,ice:-15,burn:5}],
 ['Том льда','Signs of ice',{iceMagic:5,castingResist:2,ice:10,lightning:-15,freeze:5}],
 ['Том грозы','Signs of lightning',{accuracy:5,lightningMagic:5,fire:-15,lightning:10,knockdown:5}],
 ['Бешенство','Raging strong arm',{weaponPhysical:15}],
 ['Мастер наездника','Reconciled rider',{mountedRelease:10}],
 ['Тайна стража','Guardian secret',{incomingCriticalChance:-10,incomingCriticalDamage:-10}],
 ['Том тьмы','Signs of darkness',{light:-5,dark:10,charm:5,mentalState:6}],
 ['Том света','Signs of light',{light:10,dark:-5,magic:3,physicalState:6}],
 ['Сила воли','Solid body',{potionRecovery:5,defense:5,incomingPhysical:-5}],
 ['Невероятная ловкость','Acrobat secret',{accuracy:-10,dodge:10,rangedDodge:3}],
 ['Мастер боя','Swordsman secret',{accuracy:10,dodge:-10,frontAttack:10}]
].map(([ru,en,effects],id)=>Object.freeze({id,ru,en,effects:Object.freeze(effects)})));
function selectedHonor(options={}){
 const raw=options.honorTitle;
 const id=raw==null?(options.honorCuriosity===true?1:0):raw;
 return Number.isInteger(id)&&id>=0&&id<honorTitles.length?honorTitles[id]:null;
}
// Modern Remaked modern/calculator-controls.js 4.23: original 14 preview slots.
// Identity is confirmed for ten; four remain historical and are hidden from player lists.
const potionSources=Object.freeze([
 [50060,'Мясо','Chunk of Meat'],[50001,'Легкое исцеляющее зелье','Painkiller'],
 [50002,'Слабое исцеляющее зелье','Salve'],[50003,'Простое исцеляющее зелье','Remedy'],
 null,[50061,'Таинственное зелье','Mysterious Potion'],
 [50023,'Подснежник','Hepatica'],null,
 [50062,'Тыквенное печенье','Pumpkin Cookie'],[50065,'Астирская конфета','Astian Candy'],
 [50063,'Вкусное шампанское','Elegant Champagne'],
 [50004,'Сильное исцеляющее зелье','Restoration Potion'],null,null
]);
const potionFixed=Object.freeze([20,60,120,180,450,145,20,25,200,150]);
const potionPercent=Object.freeze([5,15,30,18]);
function potionPreview({enabled=false,potionRate=null,maxHp=null}={}){
 const valid=boundedMetric(potionRate)&&potionRate>=0&&
  Number.isSafeInteger(maxHp)&&maxHp>=0;
 return potionSources.map((item,i)=>{
  const percent=i>=potionFixed.length;
  const original=percent?potionPercent[i-potionFixed.length]:potionFixed[i];
  let value;
  if(!enabled)value=percent?original+'%':String(original);
  else if(!valid)value=null;
  else{
   // Preserve the Remaked ceil-then-floor order; never show an
   // Infinity or imprecise integer as a verified potion amount.
   // The existing ceil/floor order is preserved. Validate each product
   // before division; an inexact numerator can otherwise look like a safe
   // final potion amount after dividing by 100 or 10000.
   let amount=null;
   if(percent){
    const percentProduct=original*potionRate;
    const percentStep=Math.ceil(percentProduct);
    const numerator=maxHp*percentStep;
    if(boundedMetric(percentProduct)&&boundedMetric(percentStep)&&
     boundedMetric(numerator))amount=Math.floor(numerator/10000);
   }else{
    const numerator=original*potionRate;
    if(boundedMetric(numerator))amount=Math.floor(numerator/100);
   }
   value=Number.isSafeInteger(amount)?String(amount):null;
  }
  return {id:item?.[0]??null,ru:item?.[1]||null,en:item?.[2]||null,
   current:Boolean(item),percent,base:original,value,enabled:enabled===true};
 });
}
// Source: Remaked Legacy js/calc.js:90-100 Calc('POT').
// Human's third racial passive, "Знахарство", adds 15%; it is NOT a profession.
// Status.Skill[0][0]+[1] is aggregate *trained* green melee mastery, not blue
// potential plus trained. 10 points bonus per 10 green for warrior lineage Lv12+.
const warriorLineage=new Set(['WARRIOR','GLADIATOR','JUGGERNAUT','DRAGOON','KNIGHT','GENERAL','PALADIN']);
// Authoritative OS GAME-DATA channels for nine independent racial passives.
// The values are source-confirmed; server application/rounding stays modeled.
const racialCombatSourceContracts=Object.freeze({
 900040001:['EP_CRITICALRATE_CONST','fv1',0],
 900040002:['EP_TOHIT_SCALE','fv1',0],
 900040003:['EP_AVOIDANCE_SCALE','fv1',0],
 900020001:['EP_RACE_MANA_COSTCUT','fv1',0],
 900050003:['EP_ONHIT_CRITICAL_DAMAGERATE','fv1',0],
 900030003:['EP_CRITICAL_REGIST','fv1',0],
 900060003:['EP_CRITICAL_REGIST','fv2',0],
 900060002:['EP_HEAL_TIME_SCALE','fv1',0],
  // FV2[3]=1 is required for potion, but never counted as a second bonus.
 900010003:['EP_MASTERY_POTION','fv1',1]
});
function racialCombatSourcePreview({racialPassiveId=null,skillCatalog=null}={}){
 const contract=racialCombatSourceContracts[racialPassiveId];
 const record=skillCatalog?.[String(racialPassiveId)];
 if(!contract||record?.id!==racialPassiveId||
  record.skillType!=='PASSIVE'||record.learnable!==false||
  record.branch!=='race'||record.branchRaw!=='SPECIAL_RACE'||
  record.charLevel!==0||record.reqLevel!==0||
  record.prereq!==null||record.isLevelBased!==true||
  !Array.isArray(record.reqs)||record.reqs.length!==0||
  Object.keys(record.classes||{}).length!==0||
  !Array.isArray(record.funcs)||record.funcs.length!==1)return null;
 const [ep,position,aux]=contract,fx=record.funcs[0],a=fx?.fv1,b=fx?.fv2;
 if(fx?.ep!==ep||fx.dir!=='TARGET'||!Array.isArray(a)||a.length!==4||
  !Array.isArray(b)||b.length!==4||
  !a.slice(0,3).every(n=>n===0)||
  !b.slice(0,3).every(n=>n===0))return null;
 const amount=position==='fv2'?b[3]:a[3];
 if(!Number.isSafeInteger(amount)||amount<0||amount>100||
  (position==='fv2'?a[3]!==0:b[3]!==aux))return null;
 return {id:racialPassiveId,ep,sourcePosition:position+'[3]',
  amount,source:'current OS racial passive',modelOnly:true,verified:false};
}
function potionRecovery({vit,records=[],honorTitle=0,runeJoEun=false,
 racialPassiveId=null,jobKey=null,level=null,meleeMastery=null,itemForth=null,
 skillCatalog=null}={}){
 if(!Number.isSafeInteger(vit)||vit<0||!Number.isInteger(honorTitle)||
  honorTitle<0||honorTitle>=honorTitles.length)return null;
 const squared=vit*vit*2;
 if(!Number.isSafeInteger(squared))return null;
 const base=100+Math.floor(squared/1000),honor=honorTitle===11?5:0;
 let equipment=0;
 for(const [source,record,grade] of equippedTuples(records)){
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   if(effect.func!=='EP_MASTERY_POTION')continue;
   if(Number.isFinite(effect.min)&&grade<effect.min)continue;
   if(Number.isFinite(effect.max)&&grade>effect.max)continue;
   if(!Number.isSafeInteger(effect.a))continue;
   const next=equipment+effect.a;
   if(Number.isSafeInteger(next))equipment=next;
  }
 }
 const rune=runeJoEun===true?5:0;
 const sourceAvailable=skillCatalog!==null&&typeof skillCatalog==='object';
 const racial=racialPassiveId===900010003?(
  sourceAvailable?(racialCombatSourcePreview({racialPassiveId,skillCatalog})?.amount??0):15
 ):0;
 if(meleeMastery!==null&&(!Number.isSafeInteger(meleeMastery)||meleeMastery<0))return null;
 const mastery=warriorLineage.has(jobKey)&&Number.isInteger(level)&&level>=12
  ?Math.floor((meleeMastery??0)/10)*10:0;
 const percent=base+honor+equipment+rune+racial+mastery;
 if(![base,mastery,percent].every(Number.isSafeInteger))return null;
 return {percent,
  base,honor,equipment,rune,racial,mastery,
  source:'Remaked Legacy Calc(POT); verified OS racial ID 900010003',
  excluded:['non-legacy/current-server conditional recovery modifiers']};
}
// Current OS skill 260007001 requires Warding 26 and supplies exactly
// three TARGET resistance effects. The duplicate CASTER Numb is not additive.
// Read the *complete* current OS four-channel passive, not a stale +15 constant.
// Three distinct TARGET channels enter the character's status breakdown;
// CASTER Numb is an independent source record and must never add a fourth bonus.
// The paired CASTER parameter is validated, but its activation is not inferred.
function wardingStatusPassive({jobKey=null,wardingMastery=0,wardingCap=null,skillCatalog=null}={}){
 if(!Number.isSafeInteger(wardingMastery)||wardingMastery<26||
  !Number.isSafeInteger(wardingCap)||wardingCap<26||
  wardingMastery>wardingCap||!jobKey||!skillCatalog)return null;
 const skill=skillCatalog['260007001'];
 if(skill?.id!==260007001||skill.learnable!==true||
  skill.skillType!=='PASSIVE'||skill.branch!=='warding'||
  skill.charLevel!==0||skill.reqLevel!==26||
  skill.prereq!==null||skill.classes?.[jobKey]!==1||
  !Array.isArray(skill.reqs)||skill.reqs.length!==1||
  skill.reqs[0]?.branch!=='warding'||skill.reqs[0]?.amount!==26||
  !Array.isArray(skill.funcs)||skill.funcs.length!==4)return null;
 const contract=[
  ['EP_IMMUNE_TUMBLE','TARGET','tumble'],
  ['EP_IMMUNE_STUN','TARGET','stun'],
  ['EP_IMMUNE_NUMB','TARGET','numb'],
  ['EP_IMMUNE_NUMB','CASTER',null]
 ];
 const values={};
 for(let index=0;index<contract.length;index++){
  const [ep,dir,key]=contract[index],effect=skill.funcs[index],
   fv=effect?.fv1;
  if(effect?.ep!==ep||effect.dir!==dir||
   !Array.isArray(fv)||fv.length!==4||
   !fv.slice(0,3).every(n=>n===0)||
   !Number.isSafeInteger(fv[3])||fv[3]<-100||fv[3]>100||
   !Array.isArray(effect.fv2)||effect.fv2.length!==4||
   !effect.fv2.every(n=>n===0))return null;
  if(key)values[key]=fv[3];
  else if(fv[3]!==values.numb)return null;
 }
 return values;
}
// Remaked Legacy js/calc.js RES* formulas: only confirmed base terms,
// chosen Honor, selected racial passive and structured OS equipment effects.
// Active casts, guild resistances, gem conditions and other buffs are excluded.
// Only explicitly enabled, source-backed TARGET elemental resistance spells.
// Learnability applies to the caster, not necessarily this character: ENEMY
// skills model an incoming status, never a permanent self passive.
const skillResistanceKeys=Object.freeze({
 EP_FIRE_RESISTANCE_CONST:'fire',EP_COLD_RESISTANCE_CONST:'ice',
 EP_LIGHTNING_RESISTANCE_CONST:'lightning',EP_POISON_RESISTANCE_CONST:'poison',
 EP_CHARM_RESISTANCE_CONST:'charm',EP_HOLY_RESISTANCE_CONST:'light',
 EP_DARK_RESISTANCE_CONST:'dark',EP_MAGIC_RESISTANCE_CONST:'magic'
});
function resistanceSkillChoices(catalog=null){
 if(!catalog||typeof catalog!=='object')return [];
 const choices=[];
 for(const [key,skill] of Object.entries(catalog)){
  if(!Number.isSafeInteger(skill?.id)||String(skill.id)!==key||
   skill.learnable!==true||
   !['ALLY','PARTY_ALL','ENEMY'].includes(skill.skillType)||
   typeof skill.name!=='string'||!Array.isArray(skill.funcs))continue;
  const effects={};
  let incompatible=false;
  for(const effect of skill.funcs){
   const stat=skillResistanceKeys[effect?.ep];
   if(!stat)continue;
   // Current OS resistance spells expose absolute TARGET FV1[3] only.
   // A changed FV2, direction or duplicate row invalidates the ENTIRE
   // signed +/- spell; partial effects would mislead character builds.
   if(effect.dir!=='TARGET'||!Array.isArray(effect.fv1)||
    effect.fv1.length!==4||!effect.fv1.every(Number.isSafeInteger)||
    effect.fv1.slice(0,3).some(n=>n!==0)||
    !Array.isArray(effect.fv2)||effect.fv2.length!==4||
    effect.fv2.some(n=>n!==0)||Object.hasOwn(effects,stat)){
    incompatible=true;
    break;
   }
   effects[stat]=effect.fv1[3];
  }
  if(incompatible||!Object.keys(effects).length)continue;
  choices.push({id:skill.id,name:skill.name,skillType:skill.skillType,
   incoming:skill.skillType==='ENEMY',effects});
 }
 return choices.sort((a,b)=>a.id-b.id);
}
// Saved identity is independent of whether today's source can be applied.
// Keep the six historical choices removable during a source change, while
// preserving every additional choice accepted by the existing live reader.
const canonicalResistanceSkills=Object.freeze({
 330004001:['Божественное благословление','Providence'],
 410003001:['Сопротивляемость огню','Resist Fire'],
 410015001:['Сопротивляемость льду','Resist Ice'],
 410025001:['Сопротивляемость молниям','Resist Lightning'],
 430054001:['Сопротивляемость магии тьмы','Resist Malice'],
 440005501:['Сопротивляемость чарам','Resist Charm']
});
function resistanceSkillSelection({skillCatalog=null,selected=[]}={}){
 const choices=resistanceSkillChoices(skillCatalog),available=new Set(choices.map(row=>row.id));
 const allowed=new Set([...Object.keys(canonicalResistanceSkills).map(Number),...available]);
 const ids=[...new Set(Array.isArray(selected)?selected.filter(id=>
  Number.isSafeInteger(id)&&allowed.has(id)):[])],chosen=new Set(ids);
 // Match the unchanged preview's first applicable elemental choice. Older
 // saves may retain more checkboxes, but they never create a second effect.
 const activeId=choices.find(row=>row.id!==330004001&&chosen.has(row.id))?.id??null;
 const rows=choices.map(row=>({...row,available:true,selected:chosen.has(row.id),
  applied:chosen.has(row.id)&&(row.id===330004001||row.id===activeId)}));
 for(const id of ids){
  if(available.has(id))continue;
  const [name,nameEn]=canonicalResistanceSkills[id],record=skillCatalog?.[String(id)];
  rows.push({id,name:record?.id===id&&typeof record.name==='string'&&record.name.trim()?
   record.name:name,nameEn,skillType:id===330004001?'PARTY_ALL':'ENEMY',
   incoming:id!==330004001,effects:{},available:false,selected:true,applied:false});
 }
 return {ids,rows:rows.sort((a,b)=>a.id-b.id),activeId};
}
function resistanceSkillPreview({skillCatalog=null,selected=[]}={}){
 const all=resistanceSkillChoices(skillCatalog),chosen=new Set(
  Array.isArray(selected)?selected.filter(Number.isSafeInteger):[]);
 const bonuses={},rows=[];
 // Divine Blessing is a separate buff and a historical alias in older
 // saves; the five elemental resistance spells are mutually exclusive.
 const divine=all.find(s=>s.id===330004001&&chosen.has(s.id));
 const elemental=all.find(s=>s.id!==330004001&&chosen.has(s.id));
 for(const choice of [divine,elemental].filter(Boolean)){
  rows.push(choice);
  for(const [key,value] of Object.entries(choice.effects))
   bonuses[key]=(bonuses[key]||0)+value;
 }
 return {bonuses,rows,verified:false};
}
// Current OS racial source identities, NOT a reconstruction of server
// chance rolls or mitigation timing. All effects of the selected racial
// passive must be recognized or the entire racial result fails closed.
const racialStatusSourceContracts=Object.freeze({
 900020003:[['EP_CHARM_RESISTANCE_CONST','charm',0,100]],
 900010002:[['EP_IMMUNE_VIT_TYPE','physicalState',0,100]],
 900050001:[['EP_ONDAMAGE_FIN_DAMAGE_SCALE','incomingPhysical',-100,0]],
 900060001:[['EP_ONDAMAGE_ELEM_SCALE','incomingMagic',-100,0]],
 900030001:[
  ['EP_RACE_TOUGH_HEART','survivalUnapplied',0,100],
  ['EP_IMMUNE_TUMBLE','tumble',0,100],
  ['EP_IMMUNE_STUN','stun',0,100],
  ['EP_IMMUNE_NUMB','numb',0,100]
 ]
});
function racialStatusSourcePreview({racialPassiveId=null,skillCatalog=null}={}){
 const expected=racialStatusSourceContracts[racialPassiveId];
 const record=skillCatalog?.[String(racialPassiveId)];
 if(!expected||record?.id!==racialPassiveId||
  record.skillType!=='PASSIVE'||record.learnable!==false||
  record.branch!=='race'||record.branchRaw!=='SPECIAL_RACE'||
  record.charLevel!==0||record.reqLevel!==0||
  record.prereq!==null||record.isLevelBased!==true||
  !Array.isArray(record.reqs)||record.reqs.length!==0||
  Object.keys(record.classes||{}).length!==0||
  !Array.isArray(record.funcs)||record.funcs.length!==expected.length)
  return null;
 const values={};
 for(let index=0;index<expected.length;index++){
  const [ep,key,min,max]=expected[index],effect=record.funcs[index],
   fv=effect?.fv1;
  if(effect?.ep!==ep||effect.dir!=='TARGET'||
   !Array.isArray(fv)||fv.length!==4||
   !fv.slice(0,3).every(n=>n===0)||
   !Number.isSafeInteger(fv[3])||fv[3]<min||fv[3]>max||
   !Array.isArray(effect.fv2)||effect.fv2.length!==4||
   !effect.fv2.every(n=>n===0))return null;
  values[key]=fv[3];
 }
 return {id:racialPassiveId,charm:values.charm||0,
  physicalState:values.physicalState||0,
  incomingPhysical:values.incomingPhysical||0,
  incomingMagic:values.incomingMagic||0,
  status:{stun:values.stun||0,numb:values.numb||0,
   tumble:values.tumble||0},
  // The source survival value is observed, not an applied HP stat.
  survivalChanceSource:values.survivalUnapplied??null,
  modelOnly:true,verified:false};
}
function resistancePreview({stats={},bonuses={},honorTitle=0,racialPassiveId=null,
 jobKey=null,wardingMastery=0,wardingCap=null,skillCatalog=null}={}){
 if(!stats||typeof stats!=='object'||Array.isArray(stats)||
  !bonuses||typeof bonuses!=='object'||Array.isArray(bonuses)||
  !boundedMetric(stats.vit)||!boundedMetric(stats.spi)||
  !Number.isInteger(honorTitle)||honorTitle<0||honorTitle>=honorTitles.length)return null;
 const title=honorTitles[honorTitle].effects,elementKeys=[
  'fire','ice','lightning','poison','charm','light','dark','magic'
 ];
 // Normal live mode reads CURRENT SOURCE FV1. The no-catalog branch
 // preserves the older callable Remaked preview contract for isolated
 // tests/legacy consumers only; production supplies skillCatalog from D1.
 const hasSource=skillCatalog!==null&&typeof skillCatalog==='object';
 const raceFromOS=hasSource?racialStatusSourcePreview({
  racialPassiveId,skillCatalog
 }):null;
 const legacyRacial={
  charm:racialPassiveId===900020003?20:0,
  physicalState:racialPassiveId===900010002?15:0,
  incomingPhysical:racialPassiveId===900050001?-10:0,
  incomingMagic:racialPassiveId===900060001?-10:0
 };
 const racial=hasSource?{
  charm:raceFromOS?.charm||0,
  physicalState:raceFromOS?.physicalState||0,
  incomingPhysical:raceFromOS?.incomingPhysical||0,
  incomingMagic:raceFromOS?.incomingMagic||0
 }:legacyRacial;
 const elements={};
 const statusKeys=['burn','stun','numb','tumble','knockback','sleep',
  'silence','evil','curse','disease','madness','blockBreak'];
 const safeBonus=key=>{
  const value=bonuses[key];
  return value===undefined?0:boundedMetric(value)?value:null;
 };
 // A damaged saved bonus must never become +1 via Boolean coercion, an
 // arbitrary string/array number, or silently disappear from the total.
 if([...statusKeys,...elementKeys,'physicalStatus','mentalStatus'].some(
  key=>safeBonus(key)===null))return null;
 const status={},passive=wardingStatusPassive({jobKey,wardingMastery,wardingCap,skillCatalog});
 const honorStatus={burn:honorTitle===3?5:0,numb:honorTitle===4?5:0,
  tumble:honorTitle===5?5:0};
 // The dwarf's three TARGET statuses are independent current OS values.
 // An unknown fourth survival action invalidates the entire source proof.
 const dwarfStatus=hasSource?(raceFromOS?.status||{}):
  (racialPassiveId===900030001?{stun:10,numb:10,tumble:10}:{});
 for(const key of statusKeys){
  const amount=safeBonus(key);
  if(!Number.isFinite(amount))return null;
  status[key]=amount+(honorStatus[key]||0)+(dwarfStatus[key]||0)+(passive?.[key]||0);
  if(!boundedMetric(status[key]))return null;
 }
 for(const key of elementKeys){
  const equip=safeBonus(key);
  if(!Number.isFinite(equip))return null;
  elements[key]=equip+(Number(title[key])||0)+(Number(racial[key])||0);
  if(!boundedMetric(elements[key]))return null;
 }
 const states={
  physical:Math.floor(stats.vit/28)*7+(Number(title.physicalState)||0)+
   racial.physicalState+safeBonus('physicalStatus'),
  mental:Math.floor(stats.spi/28)*7+(Number(title.mentalState)||0)+
   safeBonus('mentalStatus')
 };
 if(!boundedMetric(states.physical)||!boundedMetric(states.mental))return null;
 return {elements,status,wardingPassive:passive,states,
  mitigation:{
   physical:(Number(title.incomingPhysical)||0)+racial.incomingPhysical,
   magic:racial.incomingMagic
  },
  verified:false,excluded:['active skills','conditional passives','other guild bonuses','missing equipment effects']};
}
// Remaked calc.js LPRecSPD / MPRecSPD: natural recovery *speed indices*.
// Guild 3 and 4: +5/+8; guild 8 Healing: +10/+20/+30 to both.
// These are not HP/MP per tick; no inferred time unit or conversion.
// Legacy Calc('LPSkill','LPRec','MPRec'): the ordinary standing recovery
// amount and healing-skill efficiency are independent from speed indices.
function recoveryAmountPreview({maxHp,maxMp,stats={}}={}){
 if(!stats||typeof stats!=='object'||Array.isArray(stats)||
  ![maxHp,maxMp,stats.vit,stats.spi].every(n=>Number.isSafeInteger(n)&&n>=0))
  return null;
 const hpMax=Math.floor(maxHp/35),hpVit=Math.floor(stats.vit/3);
 const mpMax=Math.floor(maxMp/25),mpSpi=Math.floor(stats.spi/3);
 const hp=hpMax+hpVit,mp=mpMax+mpSpi;
 if(!Number.isSafeInteger(hp)||!Number.isSafeInteger(mp))return null;
 return {hp:{maxContribution:hpMax,
   attributeContribution:hpVit,known:hp},
  mp:{maxContribution:mpMax,
   attributeContribution:mpSpi,known:mp},
  source:"Remaked Legacy LPRec/MPRec standing values",verified:false,
  excluded:['conditional recovery effects','sitting recovery']};
}
function healingSkillPreview({honorTitle=0,records=[],itemForth=null}={}){
 if(!Number.isInteger(honorTitle)||honorTitle<0||honorTitle>=honorTitles.length)return null;
 let equipment=0;
 for(const [source,record,grade] of equippedTuples(records))
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   if(effect.func!=='EP_CAST_HEAL_LIFE_SCALE')continue;
   if(Number.isFinite(effect.min)&&grade<effect.min)continue;
   if(Number.isFinite(effect.max)&&grade>effect.max)continue;
   if(!Number.isSafeInteger(effect.a))continue;
   const next=equipment+effect.a;
   if(Number.isSafeInteger(next))equipment=next;
  }
 const honor=honorTitle===2?10:0;
 const percent=100+honor+equipment;
 if(!Number.isSafeInteger(percent))return null;
 return {base:100,honor,equipment,percent,verified:false,
  excluded:['active healing skills','special healing conversions']};
}
function regenerationPreview({stats={},guild={}}={}){
 if(!stats||typeof stats!=='object'||Array.isArray(stats)||
  !guild||typeof guild!=='object'||Array.isArray(guild)||
  !boundedMetric(stats.vit)||!boundedMetric(stats.spi))return null;
 const recovery=[0,5,8,11,15],healing=[0,10,20,30,40,50];
 const keys=['guildLifeRecovery','guildManaRecovery','guildHealing'];
 const levels=keys.map((key,i)=>guild[key]??0);
 if(levels.some((value,i)=>!Number.isInteger(value)||value<0||value>=(i===2?healing.length:recovery.length)))return null;
 const common=healing[levels[2]];
 const hpBase=Math.floor(stats.vit/10),mpBase=Math.floor(stats.spi/10);
 if(!boundedMetric(hpBase+recovery[levels[0]]+common)||
  !boundedMetric(mpBase+recovery[levels[1]]+common))return null;
 return {
  hp:{base:hpBase,guild:recovery[levels[0]],healing:common,
   total:hpBase+recovery[levels[0]]+common},
  mp:{base:mpBase,guild:recovery[levels[1]],healing:common,
   total:mpBase+recovery[levels[1]]+common},
  verified:false,excluded:['equipment effects','active skill modifiers']};
}
// OS game-client parity: apply STR% to unrefined weapon W before adding OS
// physical refinement. Legacy included refinement in the STR multiplier,
// overestimating ATK. Unsupported secondary effects remain unverified.
function weaponAttackPreview({str,weapon=null,grade=0,weaponPlus=null,honorTitle=0}={}){
 // The source STR and weapon attack fields are integral. Reject malformed
 // fractional/unsafe figures rather than silently flooring fake character
 // points, overflowing a multiplier or emitting non-finite HTML values.
 if(!Number.isSafeInteger(str)||str<0||!Number.isInteger(grade)||grade<0||grade>10||
  !Number.isInteger(honorTitle)||honorTitle<0||honorTitle>=honorTitles.length)return null;
 const physical=Math.floor(str/2);
 if(!weapon)return {known:physical+1,unarmed:true,physical,
  weaponDamage:0,refinement:0,strengthRate:0,honor:0,verified:false};
 const damage=weapon.W;
 if(!Number.isSafeInteger(damage)||damage<0)return null;
 let refinement=0;
 if(grade){
  const tier=weaponPlus?.[grade]||weaponPlus?.[String(grade)];
  if(!tier||!Number.isFinite(tier.ratio)||!Number.isFinite(tier.flat))return null;
  const refinementProduct=damage*tier.ratio;
  if(!boundedMetric(refinementProduct)||!boundedMetric(tier.flat))return null;
  refinement=Math.floor(refinementProduct/100)+tier.flat;
 }
 // Current OS BuildCalculator uses floor(floor(STR/10)^2/2)% (not a capped table).
 // Validate the STR-square and attack multiplier BEFORE rounding: a rounded
 // result can look safe even when its intermediate integer was inexact.
 const decade=Math.floor(str/10),decadeSquared=decade*decade;
 if(!Number.isSafeInteger(decadeSquared))return null;
 const strengthPercent=Math.floor(decadeSquared/2);
 const strengthRate=strengthPercent/100;
 const strengthMultiplier=100+strengthPercent;
 const scaledProduct=damage*strengthMultiplier;
 if(!Number.isSafeInteger(strengthMultiplier)||
  !Number.isSafeInteger(scaledProduct))return null;
 const scaledWeapon=Math.floor(scaledProduct/100);
 const raw=physical+scaledWeapon+refinement;
 const honor=honorTitle===3?Math.floor(raw*.02):0;
 if(![strengthPercent,refinement,scaledWeapon,raw,honor,raw+honor]
   .every(Number.isSafeInteger))return null;
 return {known:raw+honor,raw,unarmed:false,physical,
  weaponDamage:damage,scaledWeapon,refinement,strengthRate,honor,verified:false};
}
// Current game's news #4: all forgeable armor and shields now gain +1.2
// DEF per enhancement level, replacing the archival +1.5. Keep tenths as
// integers until the equipped total is known; separately flooring each
// piece would discard fractional contributions accumulated across items.
const ARMOR_REFINEMENT_TENTHS_PER_LEVEL=12;
function defensePreview({records=[],honorTitle=0,itemForth=null}={}){
 if(!Array.isArray(records)||!Number.isInteger(honorTitle)||
  honorTitle<0||honorTitle>=honorTitles.length)return null;
 let armor=0,equipment=0,refinementTenths=0,armorPieces=0;
 const percentage=[];
 const enhanceable=new Set(['shield','head','body','gloves','legs','feet']);
 for(const [source,record,grade] of equippedTuples(records)){
  if(!record||typeof record!=='object')continue;
  // Structured EP bonuses already reject mismatched numeric item sources.
  // Base AC and armor refinement must obey the SAME identity requirement.
  const sourceId=String(source).match(/^item:(\d+)$/);
  if(sourceId&&(!Object.hasOwn(record,'id')||
    !Number.isSafeInteger(record.id)||String(record.id)!==sourceId[1]))continue;
  // Only equipped items carry the armor-class field. Souls provide effects
  // but their own item metadata must never inflate physical armor totals.
  if(String(source).startsWith('item:')&&Object.hasOwn(record,'AC')&&record.AC!=null){
   if(!Number.isSafeInteger(record.AC)||record.AC<0)return null;
   armor+=record.AC;
   if(!Number.isSafeInteger(armor))return null;
   // The six OS forgeable armor slots: shield, helmet, body, gloves,
   // leggings, boots. Localized names must never influence numbers.
   // Legacy '-' is an absent-piece sentinel, not equipped armor.
   if(enhanceable.has(record.slot)&&record.name!=='-'){
    if(!Number.isInteger(grade)||grade<0||grade>10)return null;
    refinementTenths+=grade*ARMOR_REFINEMENT_TENTHS_PER_LEVEL;armorPieces++;
    if(!Number.isSafeInteger(refinementTenths))return null;
   }
  }
  for(const e of sourceEffects(source,record,grade,itemForth)){
   if(e.func!=='EP_ARMORCLASS_CONST'&&e.func!=='EP_ARMORCLASS_SCALE')continue;
   if(Number.isFinite(e.min)&&grade<e.min)continue;
   if(Number.isFinite(e.max)&&grade>e.max)continue;
   if(!Number.isSafeInteger(e.a))return null;
   if(e.func==='EP_ARMORCLASS_CONST'){
    equipment+=e.a;
    if(!Number.isSafeInteger(equipment))return null;
   }else percentage.push({source,rate:e.a});
  }
 }
 const refinementRaw=refinementTenths/10;
 const refinement=Math.floor(refinementTenths/10);
 const directInteger=armor+equipment;
 if(!Number.isSafeInteger(directInteger))return null;
 const directRaw=directInteger+refinementRaw;
 // Keep the existing fractional defense ordering, but reject values that
 // cannot preserve the source tenth-unit refinement resolution.
 if(!boundedMetric(directRaw*10))return null;
 const percentParts=percentage.map(e=>{
  const product=directRaw*e.rate;
  return {...e,bonus:boundedMetric(product)?Math.ceil(product/100):null};
 });
 if(percentParts.some(x=>!Number.isSafeInteger(x.bonus)))return null;
 let percentBonus=0;
 for(const part of percentParts){
  percentBonus+=part.bonus;
  if(!Number.isSafeInteger(percentBonus))return null;
 }
 const honor=honorTitle===11?5:0;
 const raw=directRaw+percentBonus+honor;
 if(!boundedMetric(raw*10))return null;
 if(![armor,equipment,percentBonus,Math.floor(raw)]
  .every(Number.isSafeInteger)||
  percentParts.some(x=>!Number.isSafeInteger(x.bonus)))return null;
 return {armor,equipment,refinement,refinementRaw,refinementTenths,
  directRaw,raw,armorPieces,honor,percentParts,
  percentBonus,known:Math.floor(raw),
  verified:false,excluded:['other armor conditional multipliers',
   'Defender and Raging Soul active skills','OS server damage mitigation']};
}
// Character-sheet minimum ATK is now reproduced by 41 independently observed
// client ranges across a spear, pike, two crossbows, and a sword.
// Unlike the published OS web combat preview, the character sheet floors
// the PEN/green-mastered percentage before flooring the loss from maximum.
// These live vectors support the model but do not prove all possible skills
// and PEN-altering effects; unknown source inputs fail closed.
// Empirical game-client character-sheet MIN ATK (2026-11-10):
// Two floors are required. The published web combat preview instead rounds
// the intermediate percent to nearest-even, which fails observed client ATK.
// This uses the weapon's own PEN, not a constant or an item-specific lookup.
// Active trained green mastery comes from branchMasteries, already capped by
// PandoraSkillProgression.branchMastery; learned blue potential is not used.
// No minimum is reported if inputs/weapon category cannot be established.
const characterAttackBranch=Object.freeze({
 '1H_SWORD':'slash','2H_SWORD':'slash','1H_TRUMP_WEAPON':'slash',
 '1H_AXE':'brush','2H_AXE':'brush',
 '1H_BLUNT_WEAPON':'blow','2H_BLUNT_WEAPON':'blow','WAND':'blow','STAFF':'blow',
 'POLE_ARM':'thrust','LANCE':'thrust',
 'BOW':'archery','CROSSBOW':'archery',
 '2H_TRUMP_WEAPON':'assassin',
 'BARE_HAND':'martial','MARTIAL_WEAPON':'martial'
});
function characterSheetPhysicalAttackRange({maximum=null,weapon=null,branchMasteries={}}={}){
 const branch=characterAttackBranch[weapon?.kind];
 const mastery=branch?branchMasteries?.[branch]:undefined;
 if(!branch)return null;
 const spread=characterSheetSpread(maximum,weapon?.PEN,mastery);
 return spread?{...spread,branch}:null;
}
function characterSheetSpread(maximum,pen,mastery){
 if(!Number.isSafeInteger(maximum)||maximum<0||
  !Number.isSafeInteger(pen)||pen<0||
  !Number.isSafeInteger(mastery)||mastery<0)return null;
 const numerator=100*pen,denominator=200+6*mastery;
 if(!Number.isSafeInteger(numerator)||!Number.isSafeInteger(denominator))return null;
 const rate=Math.floor(numerator/denominator);
 if(!Number.isSafeInteger(rate)||rate<0||rate>100)return null;
 // The PEN spread floors only AFTER the full source multiplication.
 // Reject unsafe products even when the divided loss looks representable.
 const lossProduct=maximum*rate;
 if(!Number.isSafeInteger(lossProduct))return null;
 const loss=Math.floor(lossProduct/100),minimum=maximum-loss;
 if(!Number.isSafeInteger(loss)||!Number.isSafeInteger(minimum))return null;
 return {minimum,maximum,rate,pen,mastery};
}

// Invert both floors for the character-sheet readings of ONE unchanged
// weapon. The maximum is the observed physical ATK, never the item's W.
// For loss L, L <= maximum * rate / 100 < L+1. For each whole rate,
// rate <= 100 * PEN / denominator < rate+1. Both integer preimages are
// intervals. There is no catalog-derived PEN cap or guessed default.
function solveWeaponPen(readings,options={}){
 const result={status:'invalid',pen:null,from:null,to:null,count:0,
  candidates:[],rows:[],invalidIndex:null,suggestion:null};
 const cap=root.PandoraSkillProgression?.TRACK_MAX??90;
 const validMastery=m=>Number.isSafeInteger(m)&&m>=0&&m<=cap;
 if(!Array.isArray(readings)||!options||typeof options!=='object'||Array.isArray(options))return result;
 const {masteryMin=0,masteryMax=cap}=options;
 if(!validMastery(masteryMin)||!validMastery(masteryMax)||masteryMin>masteryMax)return result;
 if(!readings.length)return {...result,status:'empty'};
 let from=0,to=Infinity;
 for(const [index,reading] of readings.entries()){
  const {minimum,maximum,mastery}=reading||{};
  if(!Number.isSafeInteger(minimum)||!Number.isSafeInteger(maximum)||
   minimum<0||maximum<=0||minimum>maximum||!Number.isSafeInteger(maximum*100)||
   !validMastery(mastery))return {...result,invalidIndex:index};
  const loss=maximum-minimum,denominator=200+6*mastery;
  const rateMin=Math.ceil(100*loss/maximum);
  const rateMax=minimum===0?100:Math.ceil(100*(loss+1)/maximum)-1;
  const lo=Math.ceil(rateMin*denominator/100);
  const hi=Math.ceil((rateMax+1)*denominator/100)-1;
  const possible=lo<=hi;
  result.rows.push({from:possible?lo:null,to:possible?hi:null,count:hi-lo+1,
   rateMin:possible?rateMin:null,rateMax:possible?rateMax:null});
  from=Math.max(from,lo);
  to=Math.min(to,hi);
 }
 if(from>to)return {...result,status:'conflict'};
 const count=to-from+1;
 const candidates=Array.from({length:count},(_,i)=>from+i);
 // Check the interval endpoints against the very same Hero Book operation.
 // Monotonicity then guarantees the same minimum for all interior values.
 for(const {maximum,minimum,mastery} of readings){
  if(characterSheetSpread(maximum,from,mastery)?.minimum!==minimum||
     characterSheetSpread(maximum,to,mastery)?.minimum!==minimum)return result;
 }
 if(count===1)return {...result,status:'unique',pen:from,from,to,count,candidates};
 return {...result,status:'ambiguous',from,to,count,candidates,
  suggestion:suggestPenReading(candidates,readings[readings.length-1],masteryMin,masteryMax)};
}

// Choose a measurement that shrinks the worst remaining interval, then
// prefer more distinct outcomes and less change to the last setup.
// At maximum >= 100 all distinct integer rates are already distinguishable.
// A 100-ATK alternative is illustrative only. Never infer a missing reading.
function suggestPenReading(candidates,last,low,high){
 let best=null;
 const maxima=last.maximum<100?[last.maximum,100]:[last.maximum];
 for(const maximum of maxima)for(let mastery=low;mastery<=high;mastery++){
  const groups=[];
  let worst=0;
  for(const pen of candidates){
   const spread=characterSheetSpread(maximum,pen,mastery);
   if(!spread){worst=Infinity;break}
   const prev=groups[groups.length-1];
   if(prev&&prev.minimum===spread.minimum)prev.to=pen;
   else groups.push({from:pen,to:pen,minimum:spread.minimum});
   worst=Math.max(worst,pen-groups[groups.length-1].from+1);
  }
  if(!Number.isFinite(worst)||groups.length<2)continue;
  if(!best||worst<best.worst||(worst===best.worst&&(
   groups.length>best.groups.length||(groups.length===best.groups.length&&
    maximum===best.maximum&&Math.abs(mastery-last.mastery)<Math.abs(best.mastery-last.mastery)))))
   best={mastery,maximum,groups,worst};
 }
 return best;
}
// Source-backed equipment modifiers from current OS item/Soul structured EP codes.
 // Apply Remaked's ceil(base * rate / 100) separately to every source effect.
 // Deliberately ignore unstructured gear description text and conditional skills.
function equippedCombatModifiers(records=[],itemForth=null){
 const out={attackFlat:0,attackPercent:[],accuracyPercent:[],
  attackSpeedFlat:0,manaDiscount:0,movement:0,skillDelay:0,
  backAttackRate:0,elementDamageRate:0,castInterruptResist:0,
  mpRecoveryRate:0,skillDelayFinal:0,traces:[]};
 if(!Array.isArray(records))return null;
 const lookup={EP_DAMAGERATE_CONST:'attackFlat',
  EP_SKILL_EQUIP_DAMAGERATE:'attackFlat',
  EP_DAMAGERATE_SCALE:'attackPercent',EP_TOHIT_SCALE:'accuracyPercent',
  EP_ATTACKINTERVAL_SCALE:'attackSpeedFlat',
  EP_RACE_MANA_COSTCUT:'manaDiscount',EP_MOVESPEED_SCALE:'movement',
  EP_SKILL_DELAY:'skillDelay',EP_ATTACK_BACKATK_RATE:'backAttackRate',
  EP_ELEMENT_DAMAGE_SCALE:'elementDamageRate',
  EP_CASTINGCANCEL_RESISTANCE_CONST:'castInterruptResist',
  EP_HEAL_TIME_SCALE:'mpRecoveryRate',
  EP_SKILL_DELAY_FIN:'skillDelayFinal'};
 for(const [source,record,grade] of equippedTuples(records)){
  if(!record||typeof record!=='object')continue;
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   const target=lookup[effect.func];
   if(!target)continue;
   if(Number.isFinite(effect.min)&&grade<effect.min)continue;
   if(Number.isFinite(effect.max)&&grade>effect.max)continue;
   const amount=effect.a;
   // Numeric equipment modifiers are signed integers in the source.
   // Preserve the valid neighbors when an imported source or sum overflows.
   if(!Number.isSafeInteger(amount))continue;
   if(target==='attackPercent'||target==='accuracyPercent')
    out[target].push({source,rate:amount});
   else{
    const next=out[target]+amount;
    if(!Number.isSafeInteger(next))continue;
    out[target]=next;
   }
   out.traces.push({source,ep:effect.func,value:amount});
  }
 }
 return out;
}

// Remaked Modern 4.x enhancement-effects.js EFFECT_MAP. These source-backed
// gear effects target their original Legacy result slots; never infer a
// damage packet, triggered skill, or percentage effect from an arbitrary EP.
const secondaryEffectTargets=Object.freeze({
 EP_ONDAMAGE_FIN_DAMAGE_CONST:'incomingPhysicalFlat',
 EP_ONDAMAGE_FIN_DAMAGE_SCALE:'incomingPhysicalPercent',
 EP_ONDAMAGE_ELEM_SCALE:'incomingMagicPercent',
 EP_AURADAMAGE_CONST:'auraFlat',
 EP_AURADAMAGE_SCALE:'auraPercent',
 EP_SKILL_BENCH:'cooldown',
 EP_RESTMAP_MOVESPEED_SCALE:'townMovement',
 EP_BADEFFECT_TIME_CAST_SCALE:'outgoingDebuffDuration',
 EP_BADEFFECT_TIME_SCALE:'incomingDebuffDurationReduction',
 EP_ONDAMAGE_REFLECTION:'physicalReflection',
 EP_BUFF_TOHIT_SCALE:'debuffSuccess',
 EP_SPECIAL_WARDING_TYPE2:'damageNegation',
 EP_HEAL_TIME_SCALE:'manaRecoverySpeed',
 EP_SKILL_DELAY:'castSpeedReduction',
 EP_SKILL_DELAY_FIN:'castSpeedFinal'
});
function secondaryEffectsPreview({records=[],itemForth=null}={}){
 if(!Array.isArray(records))return null;
 const stats=Object.fromEntries(Object.values(secondaryEffectTargets).map(x=>[x,0]));
 const traces=[];
 for(const [source,record,grade] of equippedTuples(records)){
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   const field=secondaryEffectTargets[effect.func];
   if(!field)continue;
   if((Number.isFinite(effect.min)&&grade<effect.min)||
      (Number.isFinite(effect.max)&&grade>effect.max))continue;
   if(!Number.isSafeInteger(effect.a))continue;
   // These two effects are explicitly 'negate' in Remaked's EFFECT_MAP.
   const amount=['EP_BADEFFECT_TIME_SCALE','EP_SKILL_DELAY'].includes(effect.func)?
    -effect.a:effect.a;
   const next=stats[field]+amount;
   if(!Number.isSafeInteger(next))continue;
   stats[field]=next;
   traces.push({source,ep:effect.func,field,value:amount});
  }
 }
 return {...stats,traces};
}
// Legacy MATK step table: INT does not scale linearly.
const magicSteps=[[115,50],[110,49],[105,41],[100,40],[95,35.25],
 [90,34.25],[85,29.75],[80,28.75],[75,24.75],[70,23.75],
 [65,20.25],[60,19.25],[55,16],[50,15],[45,12.25],[40,11.25],
 [35,8.75],[30,7.75],[25,5.75],[20,4.75],[15,3],[10,2],[5,1]];
const magicLineage=new Set(['WIZARD','WARLOCK','CONJURER']);
const meleeLineage=new Set(['GLADIATOR','JUGGERNAUT','DRAGOON']);
const archerLineage=new Set(['ARCHER','SNIPER','PREDATOR']);
const knightLineage=new Set(['KNIGHT','GENERAL','PALADIN']);
const warriorBuffClasses=new Set(['WARRIOR','GLADIATOR','JUGGERNAUT','DRAGOON','KNIGHT','GENERAL','PALADIN']);
// The four current OS toggles have fixed, ID-backed skill records. When an
// OS catalog is supplied, validate both access and EP effect values against it.
const combatSkillIds=Object.freeze({
 lunge:100051001,warCry:320001001,raging:100052001,defender:100053001,
 concentration:100054001
});
const combatSkillRequirements=Object.freeze({
 lunge:['EP_ATTACKINTERVAL_SCALE'],
 warCry:['EP_DAMAGERATE_CONST','EP_DAMAGERATE_SCALE'],
 raging:['EP_DAMAGERATE_SCALE','EP_ARMORCLASS_SCALE'],
 defender:['EP_DAMAGERATE_SCALE','EP_ARMORCLASS_SCALE'],
 concentration:['EP_TOHIT_CONST']
});
const combatSkillDefaults=Object.freeze({
 lunge:{EP_ATTACKINTERVAL_SCALE:15},
 warCry:{EP_DAMAGERATE_CONST:10,EP_DAMAGERATE_SCALE:20},
 raging:{EP_DAMAGERATE_SCALE:30,EP_ARMORCLASS_SCALE:-60},
 defender:{EP_DAMAGERATE_SCALE:-20,EP_ARMORCLASS_SCALE:40},
 concentration:{EP_TOHIT_CONST:100}
});
// Ally effects are cast by a valid current-game class, but received by any
// party member. Validate the caster's source-defined classes, never require
// the recipient to learn another class's skill.
function ownedAllyCasterClasses(skill,id){
 const contract=osAllyRecipientAccess[id],classes=skill?.classes;
 if(!contract||!classes||typeof classes!=='object'||Array.isArray(classes)||
  skill.branch!==contract.branch)return false;
 const keys=Object.keys(classes).sort();
 return keys.length===contract.classes.length&&
  keys.every((key,i)=>key===contract.classes[i]&&classes[key]===1);
}
// A named hypothetical caster needs its own matching class record and
// numeric caps. Inherited identities/caps cannot stand in for source data.
function ownedAllyCaster(classCatalog,key,requirements){
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 if(!object(classCatalog)||!Object.hasOwn(classCatalog,key))return null;
 const caster=classCatalog[key],caps=caster?.branchCaps;
 if(!object(caster)||!Object.hasOwn(caster,'id')||caster.id!==key||
  !Object.hasOwn(caster,'branchCaps')||!object(caps)||
  !Object.entries(requirements).every(([branch,amount])=>
   Object.hasOwn(caps,branch)&&Number.isSafeInteger(caps[branch])&&caps[branch]>=amount))
  return null;
 return caster;
}
function combatSkillSource(skillCatalog,kind,classCatalog){
 const id=combatSkillIds[kind],required=combatSkillRequirements[kind];
 if(!Number.isSafeInteger(id)||!Array.isArray(required))return null;
 if(kind==='warCry'&&(skillCatalog||classCatalog!==undefined)){
  const source=alliedBuffSource({id,skillCatalog,classCatalog});
  return source?{effects:source.effects,fromCatalog:true,record:source.record}:null;
 }
 if(!skillCatalog)return {effects:combatSkillDefaults[kind],fromCatalog:false};
 const skill=skillCatalog[String(id)];
 // Every source needs its exact numeric ID and permitted action channels.
 // Known 'lost on...' actions are not independent stat bonuses.
 const contract={
  lunge:{type:'MYSELF',branch:'martial',extra:'EP_LOST_CHANGE_WEAPON'},
  raging:{type:'TOGGLE',branch:'martial',extra:null},
  defender:{type:'MYSELF',branch:'martial',extra:null},
  concentration:{type:'MYSELF',branch:'slash',extra:'EP_LOST_ATK_END'}
 }[kind];
 if(!contract||skill?.id!==id||skill.skillType!==contract.type||
  skill.branch!==contract.branch||skill.learnable!==true||
  skill.prereq!==null||!Array.isArray(skill.funcs)||
  skill.funcs.length!==required.length+(contract.extra?1:0))return null;
 const effects={},seen=new Set();
 for(const row of skill.funcs){
  if(!row||typeof row!=='object'||Array.isArray(row)||
   typeof row.ep!=='string'||row.dir!=='TARGET'||seen.has(row.ep)||
   !Array.isArray(row.fv1)||row.fv1.length!==4||
   !row.fv1.every(Number.isFinite)||row.fv1.slice(0,3).some(x=>x!==0)||
   !Array.isArray(row.fv2)||row.fv2.length!==4||
   row.fv2.some(x=>x!==0))return null;
  seen.add(row.ep);
  if(row.ep===contract.extra){
   if(row.fv1[3]!==0)return null;
  }else if(required.includes(row.ep)){
   const value=row.fv1[3];
   if(Math.abs(value)>100)return null;
   effects[row.ep]=value;
  }else return null;
 }
 if(required.some(ep=>!seen.has(ep))||
  (contract.extra&&!seen.has(contract.extra)))return null;
 return {effects,fromCatalog:true,record:skill};
}
const evasionLineage=new Set(['AGENT','ASSASSIN','DISTURBANCE']);

// Two further OS skill records match explicit live effects and retained Remaked
// ACC/Dodge/MoveSPD formulas. Only opt-in selections can affect the build.
const supportSkillIds=Object.freeze({windAssist:260006001,windBlessing:320004001});
const supportRequirements=Object.freeze({
 windAssist:['EP_AVOIDANCE_CONST','EP_AVOIDANCE_SCALE'],
 windBlessing:['EP_MOVESPEED_SCALE']
});
function supportSkillSource(skillCatalog,kind,classCatalog){
 const source=alliedBuffSource({id:supportSkillIds[kind],skillCatalog,classCatalog});
 return source?{record:source.record,values:source.effects}:null;
}
function supportSkillAvailability({selected={},skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},classCatalog}={}){
 const result={windAssist:false,windBlessing:false};
 if(!Number.isInteger(level)||level<1||level>plannerMaxLevel())return result;
 for(const [kind,setting] of [['windAssist','combatWindAssist'],
  ['windBlessing','combatWindBlessing']]){
  const source=supportSkillSource(skillCatalog,kind,classCatalog);
  // Both wind skills can be cast by an ally. Requirements gate the caster,
  // not the hero receiving the chosen party effect.
  result[kind]=Boolean(selected?.[setting]===true&&source);
 }
 return result;
}
function magicAttackPreview({int,jobKey=null,magicMastery=0,weapon=null,guildArouse=0,
 weaponGrade=0,weaponEnhancementType='physical',magicPlus=null}={}){
 if(!Number.isSafeInteger(int)||int<0||
  !Number.isSafeInteger(magicMastery)||magicMastery<0||
  !Number.isInteger(guildArouse)||guildArouse<0||guildArouse>5||
  !Number.isSafeInteger(weaponGrade)||weaponGrade<0||weaponGrade>10)return null;
 const step=magicSteps.find(([n])=>int>=n)?.[1]??0;
 const passive=magicLineage.has(jobKey)?10+Math.floor(magicMastery/10):0;
 // Remaked Legacy Cursed Rod / Iron Staff / Might Staff exceptions.
 // Current OS uses stable IDs; names are translated by the RU/EN selector.
 const staffId=Number.isSafeInteger(weapon?.id)?weapon.id:null;
 const staff=weapon?.kind==='WAND'?10:weapon?.kind==='STAFF'?
  (staffId===2841?20:(staffId===2802||staffId===2812)?0:15):0;
 const guild=[0,2,4,6,8,10][guildArouse],baseExact=100+step+passive+staff+guild;
 // OS news #4: magical weapon refinement adds MATK percent points from
 // tables.magicPlus[grade].ratio. The source's additional "flat" column
 // belongs to a separate element stage; never count it as a second MATK bonus.
 const magical=weaponEnhancementType==='magical'&&weapon?.slot==='weapon'&&weaponGrade>0;
 const tier=magical?magicPlus?.[String(weaponGrade)]:null;
 const refinement=magical?(Number.isFinite(tier?.ratio)?tier.ratio:null):0;
 const exact=refinement===null?null:baseExact+refinement;
 // Preserve genuine fractional source increments, but exclude totals
 // beyond safe display precision before fractional-tenth rounding.
 if(!boundedMetric(baseExact)||exact!==null&&
  (!boundedMetric(refinement)||!boundedMetric(exact)||
   !boundedMetric(exact*10)))return null;
 return {known:exact===null?null:(exact>=100?Math.floor(exact*10)/10:exact),
  base:100,intelligence:step,passive,staff,guild,refinement,
  beforeRefinement:baseExact,verified:false};
}
// Strictly opt-in skill effects. Own skills require the current hero's class,
// level and training; an external War Cry requires a valid caster source.
function activeCombatSkills({selected={},jobKey=null,level=1,hasShield=false,
 weapon=null,skillCatalog=null,branchMasteries={},classCatalog}={}){
 const validLevel=Number.isInteger(level)&&level>=1&&level<=plannerMaxLevel();
 const trained=branch=>branchMasteries?.[branch]===undefined?0:branchMasteries[branch];
 const permitted=(key,selectedKey,legacyClasses,minLevel)=>{
  if(!validLevel||selected?.[selectedKey]!==true)return false;
  if(skillCatalog){
   const source=combatSkillSource(skillCatalog,key);
   const record=source?.record;
   if(!source||record?.classes?.[jobKey]!==1||
    !Number.isInteger(record.charLevel)||level<record.charLevel||
    record.learnable!==true||record.prereq!==null)return false;
   // A branch-gated skill is not learned until the green Adeptness
   // requirement is met. Potential/blue points do not substitute for it.
   if(!Array.isArray(record.reqs)||!record.reqs.every(req=>
    typeof req.branch==='string'&&Number.isInteger(req.amount)&&req.amount>=0&&
    Number.isSafeInteger(trained(req.branch))&&trained(req.branch)>=req.amount))return false;
   if(record.prereq!=null)return false; // unverified prerequisites fail closed
   // OS skill 100051001 (Lunge) explicitly lists compatible weapon kinds.
   // With no equipped weapon the source lists BARE_HAND as a valid kind.
   if(key==='lunge'&&Array.isArray(record.weaponUse)&&record.weaponUse.length&&
    !record.weaponUse.includes(weapon?.kind??'BARE_HAND'))return false;
   return true;
  }
  return legacyClasses.has(jobKey)&&level>=minLevel;
 };
 // An ally's War Cry affects any party member. Retain the old direct-call
 // fallback only when no skill or caster-class source context is provided.
 const warCry=validLevel&&selected?.combatWarCry===true&&
  (skillCatalog||classCatalog!==undefined?
   Boolean(combatSkillSource(skillCatalog,'warCry',classCatalog)):
   meleeLineage.has(jobKey)&&level>=28);
 const raging=permitted('raging','combatRage',meleeLineage,35);
 const defender=permitted('defender','combatDefender',knightLineage,35)&&hasShield&&!raging;
 const lunge=permitted('lunge','combatLunge',warriorBuffClasses,18);
 const concentration=permitted('concentration','combatConcentration',new Set(),0);
 return {warCry,raging,defender,lunge,concentration};
}
// Current OS racial weapon passives expose independent flat and percentage
// channels of EP_SKILL_EQUIP_DAMAGERATE. Remaked Legacy Calc('ATK') adds the
// weapon-matched flat amount and ceil(base ATK * rate / 100) to final ATK.
// Weapon categorisation is a source-property comparison, not a statement
// about all mounted, magical or skill-specific combat restrictions.
const racialWeaponRules=Object.freeze({
 900010001:Object.freeze({kind:'oneHanded',ru:'Бойцовский дух',en:'Fighting spirit'}),
 900030002:Object.freeze({kind:'axeBlunt',ru:'Дух цверга',en:'Dwarven spirit'}),
 900050002:Object.freeze({kind:'twoHanded',ru:'Сильные руки',en:'Strong arms'})
});
const axeBluntKinds=new Set(['1H_AXE','2H_AXE','1H_BLUNT_WEAPON','2H_BLUNT_WEAPON']);
// Only understood OS weapon categories can contribute a numeric racial model.
// A new upstream weapon category requires review rather than guessed mapping.
const racialWeaponSourceKinds=Object.freeze({
 oneHanded:new Set(['1H_SWORD','LANCE','1H_AXE','1H_BLUNT_WEAPON','1H_TRUMP_WEAPON','WAND']),
 axeBlunt:axeBluntKinds,
 twoHanded:new Set(['BARE_HAND','2H_SWORD','POLE_ARM','2H_AXE',
  '2H_BLUNT_WEAPON','2H_TRUMP_WEAPON','BOW','CROSSBOW','STAFF'])
});
function racialWeaponPreview({racialPassiveId=null,skillCatalog=null,weapon=null}={}){
 const rule=racialWeaponRules[racialPassiveId];
 if(!rule||!skillCatalog||typeof skillCatalog!=='object')return null;
 const skill=skillCatalog[String(racialPassiveId)];
 // Require the complete PASSIVE/race identity and the exact single TARGET
 // source action. A partial match is not a verified source contract.
 if(skill?.id!==Number(racialPassiveId)||skill.skillType!=='PASSIVE'||
  skill.learnable!==false||skill.branch!=='race'||
  skill.branchRaw!=='SPECIAL_RACE'||skill.charLevel!==0||
  skill.reqLevel!==0||skill.prereq!==null||skill.isLevelBased!==true||
  !Array.isArray(skill.reqs)||skill.reqs.length!==0||
  Object.keys(skill.classes||{}).length!==0||
  !Array.isArray(skill.funcs)||skill.funcs.length!==1)return null;
 const effect=skill.funcs[0],a=effect?.fv1,b=effect?.fv2;
 if(effect?.ep!=='EP_SKILL_EQUIP_DAMAGERATE'||effect.dir!=='TARGET'||
  !Array.isArray(a)||a.length!==4||!Array.isArray(b)||b.length!==4||
  !a.slice(0,3).every(n=>n===0)||!b.slice(0,3).every(n=>n===0))return null;
 const flat=a[3],percent=b[3];
 if(!Number.isSafeInteger(flat)||flat<0||flat>1000||
  !Number.isSafeInteger(percent)||percent<0||percent>100)return null;
 const validWeapon=weapon?.slot==='weapon'&&typeof weapon.kind==='string'&&
  typeof weapon.twoHanded==='boolean';
 // The game catalog declares the allowed weapon kinds explicitly; a blanket
 // twoHanded test accepts unsupported kinds and misses future rule changes.
 const categories=racialWeaponSourceKinds[rule.kind];
 const allowedKinds=Array.isArray(skill.weaponUse)&&skill.weaponUse.length>0&&
  new Set(skill.weaponUse).size===skill.weaponUse.length&&
  skill.weaponUse.every(kind=>categories?.has(kind))?skill.weaponUse:null;
 if(!allowedKinds)return null;
 const matchesCategory=!validWeapon?null:allowedKinds.includes(weapon.kind)&&
  (rule.kind==='oneHanded'?weapon.twoHanded===false:
   rule.kind==='twoHanded'?weapon.twoHanded===true:
    axeBluntKinds.has(weapon.kind));
 return {id:skill.id,ru:rule.ru,en:rule.en,kind:rule.kind,
  flat,percent,weaponKind:validWeapon?weapon.kind:null,
  matchesCategory,verified:false,source:'current OS skills.json',
  excluded:['server attack-stage rounding','mounted restrictions',
   'magic and skill damage interactions','weapon class-specific exceptions']};
}
// Defensive-skill previews use current OS records, not translations or
// estimated end-of-combat formulas. Source-only magnitudes are distinguished
// from actually enabled effects. A null number means mastery scaling or
// state-machine behavior cannot yet be calculated exactly.
const defensivePreviewSkillIds=Object.freeze([
 100053001,100057001,168052001,260001001,260005001,
 260008001,168055001,920120001
]);
const defensiveEffectIds=Object.freeze(new Set([
 'EP_DAMAGERATE_SCALE','EP_ARMORCLASS_SCALE','EP_AVOIDANCE_CONST',
 'EP_AVOIDANCE_SCALE','EP_PROTECTION_NUMB','EP_PROTECTION_TUMBLE',
 'EP_PROTECTION_MOVEBAN','EP_CRITICAL_SAFE','EP_BLOCK_ATK'
]));
function defensiveSkillPreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},weaponKind='BARE_HAND',hasShield=false,
 branchLabels={},englishBranches={}}={}){
 if(!skillCatalog||typeof skillCatalog!=='object'||typeof jobKey!=='string'||
  !Number.isSafeInteger(level)||level<1||level>plannerMaxLevel())return [];
 return defensivePreviewSkillIds.flatMap(id=>{
  const record=skillCatalog[String(id)];
  if(selfBuffSourceSpecs[id]&&!selfBuffSource({id,skillCatalog}))return [];
  if(!record||record.id!==id||record.classes?.[jobKey]!==1||
   !Number.isSafeInteger(record.charLevel)||record.charLevel<0||
   record.charLevel>plannerMaxLevel()||
   !Array.isArray(record.funcs)||!Array.isArray(record.reqs)||
   !record.reqs.every(req=>req&&typeof req.branch==='string'&&
    req.branch.length>0&&Number.isSafeInteger(req.amount)&&req.amount>=0)||
   (record.weaponUse!=null&&!Array.isArray(record.weaponUse))||
   !['MYSELF','TOGGLE','PASSIVE'].includes(record.skillType))return [];
  const effects=(record.funcs||[]).filter(f=>f?.dir==='TARGET'&&
   defensiveEffectIds.has(f.ep));
  if(!effects.length)return [];
  const reasons=[],reasonsEn=[];
  if(record.charLevel>level){
   reasons.push('Требуется уровень '+record.charLevel);
   reasonsEn.push('Requires level '+record.charLevel);
  }
  for(const req of record.reqs){
   const mastery=branchMasteries?.[req.branch];
   if(!Number.isSafeInteger(mastery)||mastery<req.amount){
    reasons.push('Требуется мастерство «'+
     (branchLabels?.[req.branch]||req.branch)+'»: '+req.amount);
    reasonsEn.push('Requires '+(englishBranches?.[req.branch]||req.branch)+
     ' mastery '+req.amount);
   }
  }
  if(Array.isArray(record.weaponUse)&&record.weaponUse.length&&
   !record.weaponUse.includes(weaponKind)){
   reasons.push('Не подходит экипированное оружие');
   reasonsEn.push('Equipped weapon is incompatible');
  }
  // Bastion is shield-only in activeCombatSkills as well. The raw skill
  // record has no weaponUse restriction, so enforce the same equipped-shield
  // condition here instead of misleading the player with an available label.
  if(id===100053001&&!hasShield){
   reasons.push('Необходимо экипировать щит');
   reasonsEn.push('A shield must be equipped');
  }
  if(record.learnable!==true||record.prereq!=null){
   reasons.push('Изучение умения не подтверждено');
   reasonsEn.push('Skill learning not confirmed');
  }
  const values=effects.map(f=>({
   ep:f.ep,
   // Only source constants with zero coefficients may be shown as exact
   // static magnitudes; conditional or scaled magnitudes stay unknown.
   amount:Array.isArray(f.fv1)&&f.fv1.length===4&&
    f.fv1.every(Number.isFinite)&&f.fv1.slice(0,3).every(x=>x===0)?
    f.fv1[3]:null,
   coefficients:Array.isArray(f.fv1)?f.fv1.slice():[]
  }));
  return [{id,name:record.name,description:record.desc||'',
   type:record.skillType,available:reasons.length===0,
   reason:reasons.join(' · '),reasonEn:reasonsEn.join(' · '),
   minimumLevel:record.charLevel||0,requirements:record.reqs||[],
   effects:values,source:'Current game skill catalog'}];
 });
}
// A narrowly bounded **hypothesis**, not a final elemental spell damage
// formula. The Legacy spell-damage kernel was not available for independent
// OS confirmation. Only six learnable source identities with a zero fv1[1]
// term qualify; other elemental spells have a different vector structure.
const modeledElementalSpellBranches=Object.freeze({
 410001001:'element',410002001:'element',410004001:'element',
 430001001:'darkness',430052001:'darkness',430053001:'darkness'
});
function elementalSpellCoefficientPreview({skillCatalog,jobKey,level,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={},stats={}}={}){
 if(!skillCatalog||typeof skillCatalog!=='object'||Array.isArray(skillCatalog)||
  typeof jobKey!=='string'||!Number.isSafeInteger(level)||level<1||level>plannerMaxLevel())
  return [];
 const intelligence=stats?.int;
 if(!Number.isSafeInteger(intelligence)||intelligence<0||intelligence>1000)
  return [];
 const out=[];
 for(const [key,branch] of Object.entries(modeledElementalSpellBranches)){
  const id=Number(key),skill=skillCatalog[key];
  if(!skill||skill.id!==id||skill.learnable!==true||
   skill.prereq!=null||skill.branch!==branch||
   !Number.isSafeInteger(skill.charLevel)||skill.charLevel<0||
   skill.charLevel>plannerMaxLevel()||
   skill.classes?.[jobKey]!==1||
   !['BOLT','RADIATION','ENEMY'].includes(skill.skillType)||
   !Array.isArray(skill.reqs)||!Array.isArray(skill.funcs))continue;
  const cap=branchCaps?.[branch],rank=branchMasteries?.[branch]??0;
  if(!Number.isSafeInteger(cap)||cap<=0||
   !Number.isSafeInteger(rank)||rank<0||rank>cap||
   !skill.reqs.every(req=>req?.branch===branch&&
    Number.isSafeInteger(req.amount)&&req.amount>=0&&
    req.amount<=cap))continue;
  const effects=skill.funcs.filter(effect=>
   effect?.ep==='EP_ELEMENT_DAMAGE'&&effect.dir==='TARGET');
  if(effects.length!==1)continue;
  const {fv1,fv2}=effects[0];
  if(!Array.isArray(fv1)||fv1.length!==4||
   !fv1.every(Number.isSafeInteger)||fv1[1]!==0||
   fv1[0]<0||fv1[0]>350||fv1[2]<0||fv1[2]>350||
   fv1[3]< -100||fv1[3]>500||
   !Array.isArray(fv2)||fv2.length!==4||fv2.some(n=>n!==0))continue;
  // Remaked coefficient-pattern preview: floor each contribution separately.
  // The server's actual final elemental damage stages remain unverified.
  const fromInt=Math.floor(intelligence*fv1[0]/100);
  const fromMastery=Math.floor(rank*fv1[2]/100);
  const amount=fv1[3]+fromInt+fromMastery;
  if(!Number.isSafeInteger(amount))continue;
  const reasons=[],reasonsEn=[];
  if(level<skill.charLevel){
   reasons.push('Требуется уровень '+skill.charLevel);
   reasonsEn.push('Requires level '+skill.charLevel);
  }
  for(const req of skill.reqs)if(rank<req.amount){
   reasons.push('Требуется мастерство «'+(branchLabels[branch]||branch)+'»: '+req.amount);
   reasonsEn.push('Requires '+(englishBranches[branch]||branch)+' mastery: '+req.amount);
  }
  // Project the next INTEGER step from this exact OS coefficient vector.
  // These are coefficient steps, not the final damage to a particular target.
  const intNext=fv1[0]>0?Math.ceil((fromInt+1)*100/fv1[0]):null;
  const masteryNext=fv1[2]>0?Math.ceil((fromMastery+1)*100/fv1[2]):null;
  const hasRequirements=reasons.length===0;
  const nextStat=hasRequirements&&Number.isSafeInteger(intNext)&&
   intNext>intelligence&&intNext<=1000?
   {stat:'int',value:intNext,remaining:intNext-intelligence,gain:1}:null;
  const nextMastery=hasRequirements&&Number.isSafeInteger(masteryNext)&&
   masteryNext>rank&&masteryNext<=cap?
   {branch,value:masteryNext,remaining:masteryNext-rank,
    gain:1,effect:'spell'}:null;
  out.push({id,name:skill.name,description:skill.desc||'',
   amount:null,unit:'',available:reasons.length===0,
   reason:reasons.join(' · '),reasonEn:reasonsEn.join(' · '),
   uncertain:true,recipient:false,nextStat,nextMastery,
   detailRu:'Зависит от ИНТ и освоенного мастерства',
   detailEn:'Scales with INT and trained mastery',
   coefficientModels:[{ep:'EP_ELEMENT_DAMAGE',
    labelRu:'Коэффициент заклинания (модель)',
    labelEn:'Spell coefficient (model)',
    amount,unit:'',confidence:'coefficient-model',
    roundingParts:{base:fv1[3],int:fromInt,mastery:fromMastery,
     method:'floor-components'}}],
   source:'current OS elemental spell source; provisional INT/mastery hypothesis'});
 }
 return out.sort((a,b)=>a.id-b.id);
}
// Direct strike coefficient projections for currently learnable OS skills.
// The source coefficient is NOT a final damage number: hit count, weapon,
// target defense, procs and stage rounding remain explicitly unknown.
// A provisional scaling coefficient has no independently confirmed percent unit.
function directStrikeCoefficientPreview({skillCatalog,jobKey,level,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={},
 weaponKind='BARE_HAND'}={}){
 if(!skillCatalog||typeof skillCatalog!=='object'||Array.isArray(skillCatalog)||
  typeof jobKey!=='string'||!Number.isSafeInteger(level)||level<1||level>plannerMaxLevel())
  return [];
 const entries=Object.values(skillCatalog),output=[];
 const branchRank=b=>branchMasteries?.[b]===undefined?0:branchMasteries[b];
 const cap=b=>branchCaps?.[b]===undefined?0:branchCaps[b];
 const trainedAt=(b,min=0)=>Number.isSafeInteger(branchRank(b))&&
  branchRank(b)>=min&&branchRank(b)<=cap(b);
 const validRecord=s=>s?.learnable===true&&
  Number.isSafeInteger(s.id)&&s.id>0&&
  skillCatalog[String(s.id)]===s&&s.classes?.[jobKey]===1&&
  typeof s.branch==='string'&&
  Number.isSafeInteger(s.charLevel)&&s.charLevel>=0&&
  s.charLevel<=plannerMaxLevel()&&
  (s.weaponUse==null||Array.isArray(s.weaponUse))&&
  Array.isArray(s.funcs)&&Number.isSafeInteger(cap(s.branch))&&
  cap(s.branch)>0&&
  Array.isArray(s.reqs)&&s.reqs.every(req=>typeof req?.branch==='string'&&
   Number.isSafeInteger(req.amount)&&req.amount>=0&&
   Number.isSafeInteger(cap(req.branch))&&cap(req.branch)>=req.amount)&&
  ['ENEMY','BOLT','BREATH','RADIATION','SPHERE'].includes(s.skillType);
 // Validate the strike effect and its triggering attack as one source
 // signature, including successor validity before suppressing a predecessor.
 const strikeVector=s=>{
  if(!Array.isArray(s?.funcs))return null;
  const hit=s.funcs.filter(x=>x?.ep==='EP_ONHIT_DAMAGE_SCALE'&&
   x?.dir==='CASTER');
  if(hit.length!==1||!Array.isArray(hit[0].fv1)||
   hit[0].fv1.length!==4||
   !hit[0].fv1.every(Number.isSafeInteger)||
   !Array.isArray(hit[0].fv2)||
   hit[0].fv2.length!==4||hit[0].fv2.some(x=>x!==0))return null;
  const [statPart,reserved,masteryPart,constant]=hit[0].fv1;
  if(statPart!==0||reserved!==0||masteryPart<0||masteryPart>100||
   constant< -100||constant>150)return null;
  if(!(s.funcs||[]).some(x=>
   ['EP_PLAYER_ATTACK','EP_PLAYER_ATTACK2'].includes(x?.ep)&&
   x?.dir==='TARGET'))return null;
  return {masteryPart,constant};
 };
 for(const s of entries){
  if(!validRecord(s))continue;
  const rank=branchRank(s.branch);
  if(!Number.isSafeInteger(rank)||rank<0||rank>cap(s.branch))continue;
  const vector=strikeVector(s);
  if(!vector)continue;
  const {masteryPart,constant}=vector;
  if(s.prereq!=null){
   const previous=skillCatalog[String(s.prereq)];
   if(!previous||previous.id!==s.prereq||previous.learnable!==true||
    previous.branch!==s.branch||previous.classes?.[jobKey]!==1)continue;
   // An advanced skill is a REPLACEMENT, not an extra theoretical rank:
   // show it only after its current OS level/mastery conditions are met.
   if(level<s.charLevel||
    s.reqs.some(req=>!trainedAt(req.branch,req.amount)))continue;
  }
  // A learned successor with the same supported source family replaces
  // its predecessor, as in Double Slash -> Cut. It does not add a second hit.
  const upgraded=entries.some(next=>next?.prereq===s.id&&
   validRecord(next)&&strikeVector(next)&&next.branch===s.branch&&
   level>=next.charLevel&&
   next.reqs.every(req=>trainedAt(req.branch,req.amount)));
  if(upgraded)continue;
  const coefficient=constant+Math.floor(rank*masteryPart/100);
  if(!Number.isSafeInteger(coefficient))continue;
  const reasons=[],reasonsEn=[];
  if(level<s.charLevel){
   reasons.push('Требуется уровень '+s.charLevel);
   reasonsEn.push('Requires level '+s.charLevel);
  }
  for(const req of s.reqs)if(!trainedAt(req.branch,req.amount)){
   reasons.push('Требуется мастерство «'+(branchLabels[req.branch]||req.branch)+'»: '+req.amount);
   reasonsEn.push('Requires '+(englishBranches[req.branch]||req.branch)+' mastery: '+req.amount);
  }
  if(Array.isArray(s.weaponUse)&&s.weaponUse.length&&
   !s.weaponUse.includes(weaponKind)){
   reasons.push('Не подходит экипированное оружие');
   reasonsEn.push('Incompatible equipped weapon');
  }
  // Do not promise a rank milestone past the point where a learned
  // successor REPLACES this skill (e.g. Double Slash -> Cut at 71).
  const step=masteryPart>0?
   Math.ceil((Math.floor(rank*masteryPart/100)+1)*100/masteryPart):null;
  const replacedAtStep=Number.isSafeInteger(step)&&entries.some(next=>
   next?.prereq===s.id&&validRecord(next)&&strikeVector(next)&&
   next.branch===s.branch&&level>=next.charLevel&&
   next.reqs.every(req=>req.branch===s.branch?
    Number.isSafeInteger(step)&&step>=req.amount&&step<=cap(req.branch):
    trainedAt(req.branch,req.amount)));
  const nextMastery=reasons.length===0&&Number.isSafeInteger(step)&&
   step>rank&&step<=cap(s.branch)&&
   constant+Math.floor(step*masteryPart/100)>coefficient&&!replacedAtStep?
   {branch:s.branch,value:step,remaining:step-rank,
    gain:1,effect:'strike'}:null;
  output.push({id:s.id,name:s.name,description:s.desc||'',
   amount:null,unit:'',available:reasons.length===0,
   reason:reasons.join(' · '),reasonEn:reasonsEn.join(' · '),
   uncertain:true,recipient:false,nextMastery,
   detailRu:'Зависит от освоенного мастерства и оружия',
   detailEn:'Scales with trained mastery and equipped weapon',
   coefficientModels:[{
    ep:'EP_ONHIT_DAMAGE_SCALE',labelRu:'Коэффициент удара (модель)',
    labelEn:'Strike coefficient (model)',amount:coefficient,unit:'',
    confidence:'coefficient-model'}],
   source:'current OS skill attack effect coefficient model'});
 }
 return output.sort((a,b)=>a.id-b.id);
}
// Hero Book Skill Effects is a READ-ONLY magnitude inspector, NOT active
// skill toggles. Only build-dependent outcomes belong here. Whitelisted
// source vectors are cross-checked against the live OS catalog; unknown
// rounding never becomes an invented number. An unavailable skill can still
// show its theoretical value, like the five Healing previews.
// Source-only OS resource/target effects. Do not add to permanent totals.
const utilitySkillRules=[
 {id:100061001,type:'MYSELF',branch:'martial',lv:50,byLevel:true,req:null,
  expected:[['EP_BENCHTIME_CUT',[0,0,0,50]],['EP_CONSUME_LIFE_SCALE',[0,0,0,30]]],
  parts:[['Сокращение перезарядки','Cooldown reduction',50,'%'],
   ['Расход ОЗ','HP cost',30,'%']]},
 {id:440008001,type:'ENEMY',branch:'charm',lv:0,byLevel:false,req:33,
  expected:[['EP_AVOIDANCE_CONST',[0,0,0,-40]],['EP_AVOIDANCE_SCALE',[0,0,-25,-25]]],
  parts:[['Уклонение · константа','Evasion · constant',-40,''],
   ['Уклонение · базовый коэффициент','Evasion · base coefficient',-25,''],
   ['Уклонение · коэффициент мастерства','Evasion · mastery coefficient',-25,'']]},
 {id:440006001,type:'ENEMY',branch:'charm',lv:45,byLevel:true,req:null,
  expected:[['EP_STOP_TIME',[0,0,0,0]],['EP_HEAL_LIFE_FIN_SCALE',[0,0,-50,-50]]],
  parts:[['Лечение · базовый коэффициент','Healing · base coefficient',-50,''],
   ['Лечение · коэффициент мастерства','Healing · mastery coefficient',-50,'']]}
];
function utilitySkillSourcePreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={}}={}){
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return [];
 const out=[];
 for(const rule of utilitySkillRules){
  const s=skillCatalog[String(rule.id)];
  if(s?.id!==rule.id||s.learnable!==true||s.skillType!==rule.type||
   s.branch!==rule.branch||s.charLevel!==rule.lv||
   s.isLevelBased!==rule.byLevel||s.prereq!==null||
   s.classes?.[jobKey]!==1||!Array.isArray(s.reqs)||
   s.reqs.length!==(rule.req===null?0:1)||
   (rule.req!==null&&(s.reqs[0]?.branch!==rule.branch||
    s.reqs[0]?.amount!==rule.req))||
   !Array.isArray(s.funcs)||s.funcs.length!==rule.expected.length)continue;
  // Reject whole record on any missing, changed, duplicated or mistargeted EP.
  const exact=rule.expected.every(([ep,v])=>{
   const rows=s.funcs.filter(f=>f?.ep===ep);
   return rows.length===1&&rows[0].dir==='TARGET'&&
    Array.isArray(rows[0].fv1)&&rows[0].fv1.length===4&&
    rows[0].fv1.every((n,i)=>n===v[i])&&
    Array.isArray(rows[0].fv2)&&rows[0].fv2.length===4&&
    rows[0].fv2.every(n=>n===0);
  });
  if(!exact)continue;
  const cap=branchCaps?.[rule.branch],rank=branchMasteries?.[rule.branch]??0;
  if(!Number.isSafeInteger(cap)||cap<0||
   (rule.req!==null&&cap<rule.req))continue;
  const reasons=[],reasonsEn=[];
  if(!Number.isSafeInteger(rank)||rank<0||rank>cap){
   reasons.push('Мастерство вне пределов профессии');
   reasonsEn.push('Mastery exceeds class limit');
  }
  if(level<rule.lv){
   reasons.push('Требуется уровень '+rule.lv);
   reasonsEn.push('Requires level '+rule.lv);
  }
  if(rule.req!==null&&(!Number.isSafeInteger(rank)||rank<rule.req)){
   reasons.push('Требуется мастерство «'+
    (branchLabels?.[rule.branch]||rule.branch)+'»: '+rule.req);
   reasonsEn.push('Requires '+
    (englishBranches?.[rule.branch]||branchLabels?.[rule.branch]||rule.branch)+
    ' mastery: '+rule.req);
  }
  const hostile=rule.type==='ENEMY';
  out.push({id:s.id,name:s.name,description:s.desc||'',amount:null,unit:'',
   available:reasons.length===0,reason:reasons.join(' · '),
   reasonEn:reasonsEn.join(' · '),recipient:false,hostile,
   modelOnly:true,uncertain:true,
   sourceParameters:rule.parts.map(([labelRu,labelEn,amount,unit])=>({
    labelRu,labelEn,amount,unit,confidence:'source-parameter'})),
   detailRu:hostile?
    'Умение действует на цель; итоговое уклонение, лечение и сочетание эффектов пока не установлены':
    'Итоговый расход ОЗ и время перезарядки умения пока не установлены',
   detailEn:hostile?
    'Skill affects the target; final evasion, healing and combined effects remain unknown':
    'Final HP cost and cooldown calculation are not known yet',
   source:'Current OS effect vectors, source parameters only'});
 }
 return out;
}

// Read-only OS skill movement parameter family. The Remaked MoveSPD
// +30/+40 terms are already applied elsewhere; OS +200, negative toggles
// and enemy debuffs have no proven duration, stacking or final-speed stage.
const movementSkillRules=Object.freeze([
 [168002001,'TOGGLE_RADIATION','defense','CASTER',null,-1],
 [168002003,'TOGGLE_RADIATION','defense','CASTER',168002001,-1],
 [230002001,'TOGGLE','assassin','TARGET',null,-1],
 [230002005,'TOGGLE','assassin','TARGET',230002001,-1],
 [260002001,'MYSELF','warding','TARGET',null,1],
 [260003001,'MYSELF','warding','TARGET',0,1],
 [260010001,'ALLY','warding','TARGET',null,1],
 [320004001,'ALLY','archery','TARGET',null,1],
 [320009001,'ENEMY','blessing','TARGET',null,-1]
]);
function movementSkillSourcePreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={}}={}){
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return [];
 const result=[];
 for(const [id,type,branch,direction,prereq,sign] of movementSkillRules){
  const record=skillCatalog[String(id)];
  const personalSource=id===260002001?selfBuffSource({id,skillCatalog}):null;
  if(id===260002001&&!personalSource)continue;
  if(record?.id!==id||record.learnable!==true||record.skillType!==type||
   record.branch!==branch||record.prereq!==prereq||
   !Array.isArray(record.reqs)||!Array.isArray(record.funcs)||
   !Number.isSafeInteger(record.charLevel)||record.charLevel<0||
   record.charLevel>plannerMaxLevel())continue;
  if(prereq!==null&&prereq!==0){
   const parent=skillCatalog[String(prereq)];
   if(parent?.id!==prereq||parent.learnable!==true||
    parent.name!==record.name||parent.skillType!==type||
    parent.classes?.[jobKey]!==1)continue;
  }
  const effects=record.funcs.filter(f=>f?.ep==='EP_MOVESPEED_SCALE');
  if(effects.length!==1||effects[0].dir!==direction)continue;
  const effect=effects[0],v=effect.fv1;
  if(!Array.isArray(v)||v.length!==4||!v.every(Number.isSafeInteger)||
   v.slice(0,3).some(n=>n!==0)||
   (!personalSource&&(v[3]*sign<=0||Math.abs(v[3])>300))||
   !Array.isArray(effect.fv2)||effect.fv2.length!==4||
   effect.fv2.some(n=>n!==0))continue;
  const recipient=type==='ALLY',hostile=type==='ENEMY',
   cap=branchCaps?.[branch]??0;
  // Allied recipients need no caster mastery; the *source* must still
  // belong to real numeric caster classes at its current OS level.
  if(recipient?(!ownedAllyCasterClasses(record,id)||
    record.charLevel!==osAllyRecipientAccess[id].level):
   (record.classes?.[jobKey]!==1||
    !Number.isSafeInteger(cap)||cap<=0))continue;
  if(!record.reqs.every(req=>typeof req?.branch==='string'&&
   Number.isSafeInteger(req.amount)&&req.amount>=0&&
   (recipient||(Number.isSafeInteger(branchCaps[req.branch])&&
    branchCaps[req.branch]>=req.amount))))continue;
  const reasons=[],reasonsEn=[],rank=branchMasteries?.[branch]??0;
  if(!recipient){
   if(!Number.isSafeInteger(rank)||rank<0||rank>cap){
    reasons.push('Мастерство вне пределов профессии');
    reasonsEn.push('Mastery exceeds the class limit');
   }
   if(level<record.charLevel){
    reasons.push('Требуется уровень '+record.charLevel);
    reasonsEn.push('Requires level '+record.charLevel);
   }
   for(const req of record.reqs){
    const trained=branchMasteries?.[req.branch]??0;
    if(Number.isSafeInteger(trained)&&trained>=req.amount&&
     trained<=branchCaps?.[req.branch])continue;
    const ru=branchLabels?.[req.branch]||req.branch;
    const en=englishBranches?.[req.branch]||ru;
    reasons.push('Требуется мастерство «'+ru+'»: '+req.amount);
    reasonsEn.push('Requires '+en+' mastery: '+req.amount);
   }
  }
  const ruScope=hostile?'на противнике':direction==='CASTER'?'на применяющем':
   recipient?'на союзнике':'на персонаже';
  const enScope=hostile?'on the enemy':direction==='CASTER'?'on the caster':
   recipient?'on an ally':'on the character';
  result.push({id,name:record.name,description:record.desc||'',amount:v[3],
   unit:'',available:reasons.length===0,reason:reasons.join(' · '),
   reasonEn:reasonsEn.join(' · '),recipient,hostile,modelOnly:true,uncertain:true,
   detailRu:'Скорость передвижения '+ruScope,
   detailEn:'Movement speed '+enScope,
   source:'current OS EP_MOVESPEED_SCALE; source magnitude only'});
 }
 return result;
}

// Explicit, deliberately small source contracts whose CURRENT coefficient
// preview is fully driven by FV1, not by baked-in numeric literals.
// The contract does NOT prove server damage, timing, mitigation or proc rules.
// Other Skill Effects and Remaked buff IDs retain strict exact-vector gates.
const dynamicSkillContracts=Object.freeze({
  330002001:Object.freeze({ep:'EP_ABSOLUTE_MAGIC',
   fv1:Object.freeze([20,0,20,10]),fv2:Object.freeze([0,0,0,0]),
   branch:'exorcism',additional:Object.freeze([])}),
  420002001:Object.freeze({ep:'EP_MANA_SHIELD',
   fv1:Object.freeze([0,0,10,10]),fv2:Object.freeze([0,0,0,15]),
   branch:'embody',additional:Object.freeze([
    Object.freeze({ep:'EP_TOGGLE',dir:'TARGET',
     fv1:Object.freeze([0,0,0,0]),fv2:Object.freeze([0,0,0,0])})
   ])}),
  420002002:Object.freeze({ep:'EP_MANA_SHIELD',
   fv1:Object.freeze([0,0,20,10]),fv2:Object.freeze([0,0,0,15]),
   branch:'embody',additional:Object.freeze([
    Object.freeze({ep:'EP_TOGGLE',dir:'TARGET',
     fv1:Object.freeze([0,0,0,0]),fv2:Object.freeze([0,0,0,0])})
   ])}),
  420004001:Object.freeze({ep:'EP_CASTINGCANCEL_RESISTANCE_CONST',
   fv1:Object.freeze([10,0,10,1]),fv2:Object.freeze([0,0,0,15]),
   branch:'embody',additional:Object.freeze([])}),
  // The level-50 upgrade has TWO modeled coefficients. Keep its secondary
  // resistance vector exactly signed while the main FV1 numeric lanes move.
  420004002:Object.freeze({ep:'EP_CASTINGCANCEL_RESISTANCE_CONST',
   fv1:Object.freeze([15,0,15,1]),fv2:Object.freeze([0,0,0,15]),
   branch:'embody',additional:Object.freeze([
    Object.freeze({ep:'EP_ALL_RESISTANCE_CONST',dir:'TARGET',modeled:true,
     fv1:Object.freeze([11,0,0,1]),fv2:Object.freeze([0,0,0,0])})
   ])})
});
function dynamicSkillSourceMatches(record,ep,baseline){
 const contract=dynamicSkillContracts[String(record?.id)];
 if(!contract||contract.ep!==ep||
  JSON.stringify(baseline)!==JSON.stringify(contract.fv1)||
  !Array.isArray(record?.funcs)||
  record.funcs.length!==contract.additional.length+1)return false;
 const row=record.funcs[0],fv=row?.fv1;
 if(row?.ep!==ep||row.dir!=='TARGET'||
  Object.keys(row).sort().join(',')!=='dir,ep,fv1,fv2'||
  !Array.isArray(fv)||fv.length!==4||
  !fv.every(Number.isSafeInteger)||fv[0]<0||fv[2]<0||
  fv[1]!==contract.fv1[1]||
  contract.fv1[0]===0&&fv[0]!==0||
  contract.fv1[2]===0&&fv[2]!==0||
  JSON.stringify(row.fv2)!==JSON.stringify(contract.fv2))return false;
 return contract.additional.every((reference,index)=>{
  const actual=record.funcs[index+1];
  return actual&&Object.keys(actual).sort().join(',')==='dir,ep,fv1,fv2'&&
   actual.ep===reference.ep&&actual.dir===reference.dir&&
   JSON.stringify(actual.fv1)===JSON.stringify(reference.fv1)&&
   JSON.stringify(actual.fv2)===JSON.stringify(reference.fv2);
 });
}

function scalingSkillPreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={},
 stats={},combat=null,weaponKind='BARE_HAND',hasShield=false}={}){
 const result={offense:[],defense:[],movement:[],utility:[],verified:false,
  source:'Remaked SkillView floors and current OS skill effect vectors'};
 if(!skillCatalog||!combat||typeof jobKey!=='string'||
  !Number.isInteger(level)||level<1||level>plannerMaxLevel())return result;
 const validStat=key=>Number.isFinite(stats[key])&&stats[key]>=0;
 const skill=id=>skillCatalog[String(id)];
 const exact=(record,ep,values)=>{
  const rows=(Array.isArray(record?.funcs)?record.funcs:[]).filter(f=>
   f?.dir==='TARGET'&&f.ep===ep);
  return rows.length===1&&Array.isArray(rows[0].fv1)&&
   rows[0].fv1.length===4&&rows[0].fv1.every((n,i)=>n===values[i])&&
   Array.isArray(rows[0].fv2)&&rows[0].fv2.length===4&&
   rows[0].fv2.every((n,i)=>n===(
    ep==='EP_SKILL_EXEC_COUNT'?[0,0,0,4]:
    ['EP_MANA_SHIELD','EP_CASTINGCANCEL_RESISTANCE_CONST'].includes(ep)?
     [0,0,0,15]:[0,0,0,0])[i]);
 };
 const mastery=branch=>branchMasteries?.[branch]??0;
 const cap=branch=>branchCaps?.[branch]??0;
 // The user's verified MELEE parent uses combined TRAINED green mastery,
 // not the zero-sized internal `martial` branch (0.741.0 class source).
 const sourceRank=(skill,branch)=>skill?.branchRaw==='MELEE'&&
  skill?.branch==='martial'&&branch==='martial'?
  meleeSourceGroupValue(branchMasteries,branchCaps):mastery(branch);
 const sourceCap=(skill,branch)=>skill?.branchRaw==='MELEE'&&
  skill?.branch==='martial'&&branch==='martial'?
  meleeSourceGroupValue(branchCaps,branchCaps):cap(branch);
 // Never auto-translate or approximate official OS mastery names.
 // The app passes Russian meta.branchLabels and English strings.en.branches.
 const branchName=(key,english=false)=>{
  const label=(english?englishBranches:branchLabels)?.[key];
  return typeof label==='string'&&label.trim()?label.trim():key;
 };
 // Source-backed, READ-ONLY coefficient projections for OS skill effects.
 // Interpretation of fv1: [attribute %, reserved, mastery %, constant] matches
 // the known Remaked coefficient families. Unknown server rounding/stacking is
 // explicitly NOT asserted: these models never feed character/combat totals.
 const coefficientModel=(id,ep,statKey,branch,labelRu,labelEn,unit='')=>{
  const funcs=skill(id)?.funcs;
  const matches=(Array.isArray(funcs)?funcs:[]).filter(f=>
   f?.ep===ep&&f?.dir==='TARGET');
  if(matches.length!==1)return null;
  const f=matches[0],v=f.fv1;
  if(!Array.isArray(v)||v.length!==4||
   !v.every(Number.isSafeInteger)||v[1]!==0||
   !Array.isArray(f.fv2)||f.fv2.length!==4||
   !f.fv2.every(Number.isSafeInteger))return null;
  if((!statKey&&v[0]!==0)||(!branch&&v[2]!==0))return null;
  const stat=statKey?stats[statKey]:0;
  // Source MELEE/martial is a sum of the five trained green branches, NOT
  // Slash alone and NOT the zero-cap non-allocatable 'martial' pseudo-branch.
  const rank=branch?sourceRank(skill(id),branch):0;
  const limit=branch?sourceCap(skill(id),branch):0;
  if(!Number.isSafeInteger(stat)||stat<0||
   !Number.isSafeInteger(rank)||rank<0||
   (branch&&(!Number.isSafeInteger(limit)||
    limit<=0||rank>limit)))return null;
  const amount=v[3]+Math.floor(stat*v[0]/100)+
   Math.floor(rank*v[2]/100);
  if(!Number.isSafeInteger(amount))return null;
  return {ep,labelRu,labelEn,amount,unit,
   // Model assumption, not a confirmed server result.
   confidence:'coefficient-model'};
 };
 // A paired self skill is safe only when EVERY original TARGET effect
 // preserves its OS channel/position/direction. Do not ignore a changed
 // penalty or a newly added side effect just because the bonus still parses.
 // Its live FV1[3] magnitude may change, but gameplay rounding is modeled.
 const pairedSourceRates=(id,contracts)=>{
  const record=skill(id);
  if(!Array.isArray(record?.funcs)||record.funcs.length!==contracts.length)
   return null;
  const values={};
  for(let i=0;i<contracts.length;i++){
   const [ep,min,max]=contracts[i],effect=record.funcs[i],v=effect?.fv1;
   if(effect?.ep!==ep||effect.dir!=='TARGET'||
    !Array.isArray(v)||v.length!==4||
    !v.slice(0,3).every(n=>n===0)||
    !Number.isSafeInteger(v[3])||v[3]<min||v[3]>max||
    !Array.isArray(effect.fv2)||effect.fv2.length!==4||
    !effect.fv2.every(n=>n===0))return null;
   values[ep]=v[3];
  }
  return values;
 };
 // Poison and Dark Aura have different, explicitly sourced FV1 role maps:
 // [unused, level %, green Alchemy %, flat] and [SPI %, unused, unused, flat].
 // Only these two known forms may feed a Remaked coefficient model. A poison
 // cost/loss event must match the complete OS root, not just its first effect.
 const osAuraFV=(id,kind)=>{
  const record=skill(id),poison=kind==='poison';
  if(record?.id!==id||record.skillType!=='MYSELF'||
   record.learnable!==true||
   record.branch!==(poison?'alchemy':'darkness')||
   !Array.isArray(record.funcs)||
   record.funcs.length!==(poison?3:1))return null;
  const effect=record.funcs[0],v=effect?.fv1;
  if(effect?.ep!==(poison?'EP_AURAPOISON_CONSTANT':'EP_AURADARK_CONSTANT')||
   effect.dir!=='TARGET'||!Array.isArray(v)||v.length!==4||
   !v.every(Number.isSafeInteger)||v.some(x=>x<0||x>100)||
   !Array.isArray(effect.fv2)||effect.fv2.length!==4||
   !effect.fv2.every(x=>x===0)||
   (poison?v[0]!==0:v[1]!==0||v[2]!==0))return null;
  if(poison){
   const cost=record.funcs[1],loss=record.funcs[2];
   if(cost?.ep!=='EP_CONSUME_ITEM'||cost.dir!=='CASTER'||
    JSON.stringify(cost.fv1)!=='[0,0,0,50056]'||
    JSON.stringify(cost.fv2)!=='[0,0,0,1]'||
    loss?.ep!=='EP_LOST_CHANGE_WEAPON'||loss.dir!=='TARGET'||
    JSON.stringify(loss.fv1)!=='[0,0,0,0]'||
    JSON.stringify(loss.fv2)!=='[0,0,0,0]')return null;
  }
  return v;
 };
 // Explicit full-root proof for the OS MELEE group skill "Despair".
 // It has three coupled effects; ignoring incoming damage or the stop-on-hit
 // channel would falsely turn an incomplete source into a usable coefficient.
 // All three original FV2 vectors must remain zero and no new EP is allowed.
 const sourceDespairFV=()=>{
  const record=skill(100058001);
  if(!Object.hasOwn(skillCatalog,'100058001')||
   record?.id!==100058001||record.skillType!=='MYSELF'||
   record.learnable!==true||record.branch!=='martial'||
   record.branchRaw!=='MELEE'||record.charLevel!==45||
   !['id','skillType','classes','funcs','branch','branchRaw','isLevelBased','reqLevel',
    'reqs','charLevel','learnable','prereq']
    .every(key=>Object.hasOwn(record,key))||
   record.isLevelBased!==true||record.reqLevel!==0||
   record.prereq!==null||!Array.isArray(record.reqs)||
   record.reqs.length!==0||
   JSON.stringify(record.classes)!=='{"JUGGERNAUT":1}'||
   !Array.isArray(record.funcs)||record.funcs.length!==3)return null;
  // An array hole or inherited zero is not a complete source vector.
  // Require all three own effect rows and both four-position channels.
  const completeVector=v=>Array.isArray(v)&&v.length===4&&
   [0,1,2,3].every(index=>Object.hasOwn(v,index));
  if(![0,1,2].every(index=>{
   if(!Object.hasOwn(record.funcs,index))return false;
   const effect=record.funcs[index];
   return effect&&typeof effect==='object'&&!Array.isArray(effect)&&
    ['ep','dir','fv1','fv2'].every(key=>Object.hasOwn(effect,key))&&
    completeVector(effect.fv1)&&completeVector(effect.fv2);
  }))return null;
  const bonus=record.funcs[0],penalty=record.funcs[1],ending=record.funcs[2];
  const isZero=v=>completeVector(v)&&[0,1,2,3].every(index=>v[index]===0);
  if(bonus?.ep!=='EP_DAMAGERATE_SCALE'||bonus.dir!=='TARGET'||
   !Array.isArray(bonus.fv1)||bonus.fv1.length!==4||
   bonus.fv1[0]!==0||bonus.fv1[1]!==0||
   !Number.isSafeInteger(bonus.fv1[2])||bonus.fv1[2]<0||
   bonus.fv1[2]>100||
   !Number.isSafeInteger(bonus.fv1[3])||bonus.fv1[3]<0||
   bonus.fv1[3]>100||!isZero(bonus.fv2)||
   penalty?.ep!=='EP_ONDAMAGE_FIN_DAMAGE_SCALE'||
   penalty.dir!=='TARGET'||!Array.isArray(penalty.fv1)||
   JSON.stringify(penalty.fv1)!=='[0,0,0,100]'||
   !isZero(penalty.fv2)||
   ending?.ep!=='EP_LOST_ATK_END'||ending.dir!=='TARGET'||
   !isZero(ending.fv1)||!isZero(ending.fv2))return null;
  return bonus.fv1;
 };
 // The three channels of Enchantment are independently source backed.
 // This is a recipient coefficient preview, not confirmation of server-side
 // aura application, stacking or elemental damage arithmetic.
 const sourceEnchantmentFV=()=>{
  const record=skill(320011001);
  if(record?.id!==320011001||record.skillType!=='ALLY'||
   record.learnable!==true||record.branch!=='blessing'||
   record.charLevel!==45||record.prereq!==null||
   !Array.isArray(record.reqs)||record.reqs.length!==0||
   JSON.stringify(record.classes)!=='{"ENCHANTER":1}'||
   !Array.isArray(record.funcs)||record.funcs.length!==3)return null;
  const ep=['EP_AURADAMAGE_SCALE','EP_AURADAMAGE_CONST',
   'EP_ELEMENT_DAMAGE_SCALE'],values=[];
  for(let i=0;i<ep.length;i++){
   const effect=record.funcs[i],v=effect?.fv1;
   if(effect?.ep!==ep[i]||effect.dir!=='TARGET'||
    !Array.isArray(v)||v.length!==4||
    !v.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100)||
    v[1]!==0||(i===2&&v[0]!==0)||
    !Array.isArray(effect.fv2)||effect.fv2.length!==4||
    !effect.fv2.every(n=>n===0))return null;
   values.push(v);
  }
  return values;
 };
 const seen=new Set();
 const add=(id,group,required,compute,options={})=>{
  const record=skill(id);
  const predecessor=options.predecessor==null?null:skill(options.predecessor);
  const sourceChainValid=options.predecessor==null?record?.prereq==null:
   record?.prereq===options.predecessor&&predecessor?.id===options.predecessor&&
   // Names are translations/labels, not a gameplay dependency contract.
   // Require the actual source branch identity of both linked versions.
   predecessor?.learnable===true&&
   predecessor?.branch===record?.branch&&
   predecessor?.branchRaw===record?.branchRaw&&
   predecessor?.skillType===record?.skillType&&
   predecessor?.classes?.[jobKey]===1;
  if(!record||record.id!==id||record.learnable!==true||
   !sourceChainValid||!Array.isArray(record.reqs)||
   !Array.isArray(record.funcs)||
   !(options.completeSourceProof===true||required.every(([ep,coeff])=>
    exact(record,ep,coeff)||dynamicSkillSourceMatches(record,ep,coeff)))||
   seen.has(id))return;
  const recipient=options.recipient===true;
  if(!recipient&&record.classes?.[jobKey]!==1)return;
  // Source metadata must contain a real numeric learn level. A string
  // such as "0" is not proof of an owned/available self skill.
  if(!recipient&&(!Number.isSafeInteger(record.charLevel)||
   record.charLevel<0||record.charLevel>plannerMaxLevel()))return;
  // Painlessness now has a dedicated full five-effect OS proof below.
  // The archival technique inspector pins FV1[3]=-50 and therefore cannot
  // gate a legitimate supported signed source revision of that same field.
  // Never allow this skill without the complete new source proof.
  if(id===100057001&&options.completeSourceProof!==true)return;
  if(!recipient&&record.reqs.some(req=>typeof req?.branch!=='string'||
   !Number.isInteger(req.amount)||req.amount<0||
   !Number.isSafeInteger(sourceCap(record,req.branch))||
   sourceCap(record,req.branch)<req.amount))return;
  if(!recipient&&options.branch&&!cap(options.branch))return;
  if(!recipient&&options.song===true&&!songSkillPreview({
   skillCatalog,jobKey,level,branchMasteries,branchCaps}).rows.some(x=>x.id===id))return;
  const issues=[],issuesEn=[];
  // An impossible allocation may still have a mathematically valid source
  // coefficient. It must never show as a usable skill for this profession.
  if(!recipient&&options.branch&&
   (!Number.isSafeInteger(mastery(options.branch))||
    mastery(options.branch)<0||mastery(options.branch)>cap(options.branch)))
   {issues.push('Мастерство превышает предел профессии');
    issuesEn.push('Mastery exceeds class maximum');}
  if(!recipient&&level<record.charLevel){
   issues.push('Требуется уровень '+record.charLevel);
   issuesEn.push('Requires level '+record.charLevel);
  }
  if(!recipient)for(const req of record.reqs){
   const trained=sourceRank(record,req.branch),limit=sourceCap(record,req.branch);
   if(!Number.isSafeInteger(trained)||trained<req.amount||trained>limit){
    const label=record.branchRaw==='MELEE'&&req.branch==='martial'?
     (branchLabels.melee||'Ближний бой'):branchName(req.branch);
    const englishLabel=record.branchRaw==='MELEE'&&req.branch==='martial'?
     (englishBranches.melee||'Melee'):branchName(req.branch,true);
    issues.push('Требуется мастерство «'+label+'»: '+req.amount);
    issuesEn.push('Requires '+englishLabel+' mastery: '+req.amount);
   }
  }
  if(!recipient&&Array.isArray(record.weaponUse)&&record.weaponUse.length&&
   !record.weaponUse.includes(weaponKind)){
   issues.push('Не подходит оружие');
   issuesEn.push('Incompatible weapon');
  }
  if(!recipient&&options.shield&&!hasShield){
   issues.push('Нужен щит');
   issuesEn.push('Requires shield');
  }
  const amount=compute();
  if(amount!==null&&(!Number.isFinite(amount)||!Number.isSafeInteger(amount)))return;
  result[group].push({id,name:record.name,description:record.desc||'',
   amount,unit:options.unit||'',available:issues.length===0,
   reason:issues.join(' · '),reasonEn:issuesEn.join(' · '),recipient,
   // A skill cast by a party member may still have an exactly calculable
   // recipient effect for this hero. Never apply it to base stats implicitly.
   recipientBasis:recipient&&options.recipientBasis?
    options.recipientBasis:null,
   detailRu:options.detailRu||'',detailEn:options.detailEn||'',
   uncertain:amount===null||options.modelOnly===true,
   modelOnly:options.modelOnly===true,
   coefficientModels:Array.isArray(options.models)?
    options.models.filter(x=>x?.confidence==='coefficient-model'):[],
   source:'Remaked + OS skill catalog'});
  seen.add(id);
 };
 const baseAtk=combat.attack?.mountedBase??combat.attack?.walkingBase;
 const unmountedAtk=combat.attack?.walkingBase;
 const baseDef=combat.defense?.directRaw;
 const dodgeBase=combat.dodge?.base;
 const accuracyBase=combat.accuracy?.base;
 const pct=(base,percent,round=Math.floor)=>
  Number.isFinite(base)?round(base*percent/100):null;
 const manual=()=>null;
 const partyBasis=(source,base,flat,percent)=>{
  if(!Number.isSafeInteger(base)||base<0)return null;
  const component=Math.floor(base*percent/100);
  const next=Math.ceil((component+1)*100/percent);
  return {source,base,flat,percent,component,
   nextBase:Number.isSafeInteger(next)&&next>base?next:null,
   model:'flat-plus-floor-percent',applied:false};
 };
 // One official, fully source-validated OS pair for both Hero Book and
 // Skill Effects. The source values are current; recipient rounding is a
 // Remaked-model and the buff is NOT automatically applied to the hero.
 const targetParty=alliedRecipientPreviews({
  skillCatalog,combat,includeSource:true});
 const warCry=targetParty.warCry;
 if(warCry)add(320001001,'offense',[],()=>warCry.bonus,
  {completeSourceProof:true,recipient:true,modelOnly:true,unit:' ATK',
   recipientBasis:partyBasis('physicalAttack',warCry.base,
    warCry.flat,warCry.percent),
   detailRu:'Прибавка для получателя (модель)',
   detailEn:'Recipient attack bonus (model)'});
 const massFocus=targetParty.massConcentration;
 if(massFocus)add(100055001,'offense',[],()=>massFocus.bonus,
  {completeSourceProof:true,recipient:true,modelOnly:true,
   recipientBasis:partyBasis('accuracy',massFocus.base,
    massFocus.flat,massFocus.percent),
   detailRu:'Точность получателя (модель)',
   detailEn:'Recipient accuracy (model)'});
 const windAssist=targetParty.windAssist;
 if(windAssist)add(260006001,'defense',[],()=>windAssist.bonus,
  {completeSourceProof:true,recipient:true,modelOnly:true,
   recipientBasis:partyBasis('evasion',windAssist.base,
    windAssist.flat,windAssist.percent),
   detailRu:'Уклонение получателя (модель)',
   detailEn:'Recipient evasion (model)'});
 // Purify is a two-step current OS cast. The root triggers a distinct
 // internal TARGET resistance effect; +100 is NOT permanent character status
 // resistance, nor proof of duration, proc probability or a server hit roll.
 const purify=skill(310014001),inner=skill(310014002);
 const purifyChain=purify?.id===310014001&&purify.learnable===true&&
  purify.skillType==='ALLY'&&purify.branchRaw==='PRAYER_HEALING'&&
  purify.branch==='benevolence'&&purify.prereq==null&&
  Array.isArray(purify.reqs)&&purify.reqs.length===1&&
  purify.reqs[0]?.branch==='benevolence'&&purify.reqs[0]?.amount===71&&
  Array.isArray(purify.funcs)&&purify.funcs.length===2&&
  inner?.id===310014002&&inner.learnable===false&&
  inner.skillType==='ALLY'&&inner.branch===purify.branch&&
  inner.branchRaw===purify.branchRaw&&inner.prereq===null&&
  inner.charLevel===0&&Array.isArray(inner.reqs)&&inner.reqs.length===0&&
  Array.isArray(inner.funcs)&&inner.funcs.length===2&&
  exact(inner,'EP_IMMUNE_VIT_TYPE',[0,0,0,100])&&
  exact(inner,'EP_IMMUNE_SPI_TYPE',[0,0,0,100]);
 if(purifyChain)add(310014001,'defense',[
  ['EP_RECOVERY_HEALTH',[0,0,0,0]],
  ['EP_SKILL_EXEC',[0,0,0,310014002]]
 ],manual,{recipient:true,modelOnly:true,
  models:[
   {ep:'EP_IMMUNE_VIT_TYPE',labelRu:'Состояния тела',labelEn:'Body ailments',
    amount:100,unit:'',confidence:'coefficient-model'},
   {ep:'EP_IMMUNE_SPI_TYPE',labelRu:'Состояния духа',labelEn:'Mind ailments',
    amount:100,unit:'',confidence:'coefficient-model'}
  ],
  detailRu:'Полное исцеление при наложении союзником. Эти значения не прибавляются к постоянным сопротивлениям героя',
  detailEn:'Purify from an ally. These values are not permanent status resistance bonuses'});
 // Personal combat effects: previews use the unbuffed weapon/armor/dodge
 // kernel already available in the calculator, without activating anything.
 const ragingRates=pairedSourceRates(100052001,[
  ['EP_DAMAGERATE_SCALE',1,100],['EP_ARMORCLASS_SCALE',-100,-1]
 ]);
 if(ragingRates)add(100052001,'offense',[
  ['EP_DAMAGERATE_SCALE',[0,0,0,30]],
  ['EP_ARMORCLASS_SCALE',[0,0,0,-60]]
 ],()=>pct(unmountedAtk,ragingRates.EP_DAMAGERATE_SCALE,Math.ceil),
 {completeSourceProof:true,modelOnly:true,unit:' АТК',
  detailRu:'Прибавка к базовой атаке (модель); защита снижается на '+
   (-ragingRates.EP_ARMORCLASS_SCALE)+'%',
  detailEn:'Modeled base attack bonus; defense decreases by '+
   (-ragingRates.EP_ARMORCLASS_SCALE)+'%'});
 const defenderRates=pairedSourceRates(100053001,[
  ['EP_DAMAGERATE_SCALE',-100,-1],['EP_ARMORCLASS_SCALE',1,100]
 ]);
 if(defenderRates)add(100053001,'defense',[
  ['EP_ARMORCLASS_SCALE',[0,0,0,40]],
  ['EP_DAMAGERATE_SCALE',[0,0,0,-20]]
 ],()=>pct(baseDef,defenderRates.EP_ARMORCLASS_SCALE),
 {completeSourceProof:true,modelOnly:true,shield:true,unit:' защиты',
  detailRu:'Прибавка от базовой защиты (модель); атака снижается на '+
   (-defenderRates.EP_DAMAGERATE_SCALE)+'%',
  detailEn:'Modeled base defense bonus; attack decreases by '+
   (-defenderRates.EP_DAMAGERATE_SCALE)+'%'});
 // Five simultaneous current OS TARGET effects make up "Painlessness":
 // resist Numb, resist Tumble, a signed ATK penalty, movement protection,
 // and a Toggle marker. Never extrapolate one field without the other four.
 // The exported FV1 magnitude is source-confirmed; applying/rounding the
 // final attack penalty is still a Remaked candidate model.
 const painlessRate=(()=>{
  const record=skill(100057001);
  if(record?.id!==100057001||record.skillType!=='TOGGLE'||
   record.learnable!==true||record.prereq!==null||
   record.branchRaw!=='MELEE'||record.branch!=='martial'||
   record.charLevel!==0||record.reqLevel!==100||
   !Array.isArray(record.reqs)||record.reqs.length!==1||
   record.reqs[0]?.branch!=='martial'||record.reqs[0]?.amount!==100||
   Object.keys(record.classes||{}).length!==28||
   !Object.values(record.classes).every(v=>v===1)||
   !Array.isArray(record.funcs)||record.funcs.length!==5)return null;
  const expected=[
   ['EP_PROTECTION_NUMB',[0,0,0,100]],
   ['EP_PROTECTION_TUMBLE',[0,0,0,100]],
   ['EP_DAMAGERATE_SCALE',null],
   ['EP_PROTECTION_MOVEBAN',[0,0,0,0]],
   ['EP_TOGGLE',[0,0,0,0]]
  ];
  for(let i=0;i<expected.length;i++){
   const fx=record.funcs[i],v=fx?.fv1;
   if(fx?.ep!==expected[i][0]||fx.dir!=='TARGET'||
    !Array.isArray(v)||v.length!==4||
    !Array.isArray(fx.fv2)||fx.fv2.length!==4||
    !fx.fv2.every(x=>x===0))return null;
   if(i===2){
    if(!v.slice(0,3).every(x=>x===0)||
     !Number.isSafeInteger(v[3])||v[3]<-100||v[3]>=0)return null;
   }else if(v.some((x,k)=>x!==expected[i][1][k]))return null;
  }
  return record.funcs[2].fv1[3];
 })();
 if(painlessRate!==null)add(100057001,'defense',[],
  ()=>pct(unmountedAtk,painlessRate),
  {completeSourceProof:true,modelOnly:true,unit:' АТК',
   models:[{ep:'EP_DAMAGERATE_SCALE',
    labelRu:'Снижение атаки (модель)',labelEn:'Attack penalty (model)',
    amount:painlessRate,unit:'%',confidence:'coefficient-model'}],
   detailRu:'Снижение физической атаки (модель); защита от состояний и включение навыка проверены по исходным данным',
   detailEn:'Modeled physical attack penalty; source verifies the protection states and toggle'});
 const ironScaleRates=pairedSourceRates(168052001,[
  ['EP_CRITICAL_SAFE',0,0],['EP_AVOIDANCE_SCALE',-100,-1]
 ]);
 if(ironScaleRates)add(168052001,'defense',[
  ['EP_CRITICAL_SAFE',[0,0,0,0]],
  ['EP_AVOIDANCE_SCALE',[0,0,0,-50]]
 ],()=>pct(dodgeBase,ironScaleRates.EP_AVOIDANCE_SCALE),
 {completeSourceProof:true,modelOnly:true,unit:' уклонения',
  detailRu:'Уклонение снижается на '+
   (-ironScaleRates.EP_AVOIDANCE_SCALE)+'% (модель); защита от критов без числовой шкалы',
  detailEn:'Evasion decreases by '+
   (-ironScaleRates.EP_AVOIDANCE_SCALE)+'% (model); critical protection has no numeric magnitude'});
 // Warding 26 is applied to Defense separately. Skill Effects is read-only,
 // and reuses the identical three-TARGET source gate, ignoring CASTER Numb.
 const wardingProof=wardingStatusPassive({jobKey,wardingMastery:26,
  wardingCap:cap('warding'),skillCatalog});
 if(wardingProof){
  // If the three source coefficients diverge, do not report the first one
  // as a universal resistance. List all three individually instead.
  const uniform=wardingProof.stun===wardingProof.numb&&
   wardingProof.stun===wardingProof.tumble;
  const signed=n=>n>=0?'+'+n:String(n);
  add(260007001,'defense',[],()=>uniform?wardingProof.stun:null,{
   branch:'warding',completeSourceProof:true,modelOnly:true,
   unit:' сопротивления',
   detailRu:'Оглушение '+signed(wardingProof.stun)+
    ', заморозка '+signed(wardingProof.numb)+
    ', падение '+signed(wardingProof.tumble),
   detailEn:'Stun '+signed(wardingProof.stun)+
    ', numb '+signed(wardingProof.numb)+
    ', tumble '+signed(wardingProof.tumble)
  });
 }
 // Selected buffs already use these two OS coefficient vectors and the
 // matching floor stages. Share those exact results with Skill Effects.
 const quickDodgeFV=selfBuffSource({id:260005001,skillCatalog})?.vector;
 const quickDodge=quickDodgeFV?coefficientModel(260005001,'EP_AVOIDANCE_CONST',
  'agi','warding','Уклонение','Evasion'):null;
 if(quickDodgeFV)add(260005001,'defense',[],
  ()=>quickDodge?.amount??null,{branch:'warding',
  completeSourceProof:true,modelOnly:true,
  unit:' уклонения',models:[quickDodge],
  detailRu:'ПРВ и мастерство уклонения (модель)',
  detailEn:'AGI and Warding mastery (model)'});
 const skillRangeSource=skillAttackRangePreview({skillCatalog,jobKey,level,
  branchMasteries,branchCaps,weapon:{slot:'weapon',kind:weaponKind}});
 const verifiedRangeSource=id=>skillRangeSource.rows.some(row=>row.id===id);
 // Require all six Sniper action channels before projecting its source
 // rates. A permitted FV1 update changes this model without freezing 20/30.
 const sniperSourceValid=verifiedRangeSource(213605001);
 const sniperAttackRate=sniperSourceValid?coefficientModel(213605001,
  'EP_DAMAGERATE_SCALE',null,'archery',
  'Усиление атаки','Attack bonus','%'):null;
 if(sniperSourceValid&&sniperAttackRate)add(213605001,'offense',[],
  ()=>Number.isFinite(unmountedAtk)?
   Math.ceil(unmountedAtk*sniperAttackRate.amount/100):null,
 {branch:'archery',completeSourceProof:true,modelOnly:true,unit:' АТК',
  models:[
   sniperAttackRate,
   coefficientModel(213605001,'EP_TOHIT_CONST',null,'archery',
    'Точность','Accuracy'),
   coefficientModel(213605001,'EP_ATTACKRANGE_CONST',null,'archery',
    'Прибавка дальности','Range bonus')
  ],
  detailRu:'Зависит от мастерства стрельбы (модель)',
  detailEn:'Scales with Archery mastery (model)'});
 const coldBloodFV=selfBuffSource({id:142051001,skillCatalog})?.vector;
 const coldBlood=coldBloodFV?coefficientModel(142051001,'EP_CRITICALRATE_CONST',
  null,'brush','Шанс критического удара','Critical chance','%'):null;
 if(coldBloodFV)add(142051001,'offense',[],
  ()=>coldBlood?.amount??null,{branch:'brush',
  completeSourceProof:true,modelOnly:true,unit:'%',models:[coldBlood],
  detailRu:'Мастерство рубящих (модель)',detailEn:'Cleaving mastery (model)'});
 // The same poison enchant has a mastery-61 OS variant. Show only the
 // version the current green mastery can actually cast, never both at once.
 const advancedPoison=mastery('alchemy')>=61;
 const poisonId=advancedPoison?220001003:220001001;
 const poisonFV=osAuraFV(poisonId,'poison');
 if(poisonFV)add(poisonId,'offense',[
  ['EP_AURAPOISON_CONSTANT',advancedPoison?[0,10,15,6]:[0,10,5,5]]
 ],()=>poisonFV[3]+Math.floor(level*poisonFV[1]/100)+
  Math.floor(mastery('alchemy')*poisonFV[2]/100),
 {completeSourceProof:true,branch:'alchemy',
  predecessor:advancedPoison?220001001:null,
  modelOnly:true,unit:' урона ядом',
  detailRu:advancedPoison?'Улучшенный яд · мастерство Алхимии 61 · модель':
   'От уровня и мастерства Алхимии · модель',
  detailEn:advancedPoison?'Advanced poison · Alchemy mastery 61 · model':
   'Scales with level and Alchemy mastery · model'});
 // Elemental Absorption: this value is the source-scaled protection
 // parameter, not a claim about enemy damage or the final mitigation packet.
 const absorbParameter=coefficientModel(330002001,'EP_ABSOLUTE_MAGIC',
  'spi','exorcism','Поглощение стихий','Elemental absorption');
 add(330002001,'defense',[
  ['EP_ABSOLUTE_MAGIC',[20,0,20,10]]
 ],()=>absorbParameter?.amount??null,{branch:'exorcism',modelOnly:true,
  unit:'',models:[absorbParameter],
  detailRu:'Параметр защиты от огня, льда и молнии',
  detailEn:'Protection parameter against fire, ice and lightning'});
 // Conjurer level 50 receives distinct OS source variants; show one rank
 // per skill identity instead of duplicating a legacy and advanced row.
 const conjurerUpgrade=jobKey==='CONJURER'&&level>=50;
 const shieldId=conjurerUpgrade?420002002:420002001;
 const shieldParameter=coefficientModel(shieldId,'EP_MANA_SHIELD',
  null,'embody','Сила щита','Shield strength');
 add(shieldId,'defense',[
  ['EP_MANA_SHIELD',conjurerUpgrade?[0,0,20,10]:[0,0,10,10]]
 ],()=>shieldParameter?.amount??null,{branch:'embody',modelOnly:true,
  predecessor:conjurerUpgrade?420002001:null,
  unit:'',models:[shieldParameter],
  detailRu:'Сила магического щита от Воплощения',
  detailEn:'Magic shield strength from Embodiment mastery'});
 const windTrailId=conjurerUpgrade?420004002:420004001;
 const windTrailParameter=coefficientModel(windTrailId,
  'EP_CASTINGCANCEL_RESISTANCE_CONST','spi','embody',
  'Сопротивление прерыванию','Cast interruption resistance');
 const windSource=skill(windTrailId);
 // The new D1 variant (Conjurer level 50+) adds a separate,
 // SPI-derived EP_ALL_RESISTANCE_CONST vector. Require the exact
 // two-effect source and cast/cooldown values. Keep it as a read-only
 // coefficient, never a passive resistance or permanent hero stat.
 const windAdditional=conjurerUpgrade&&windSource?.id===420004002&&
  windSource.skillType==='MYSELF'&&windSource.cast===1&&
  windSource.cooldown===1.5&&windSource.funcs?.length===2&&
  dynamicSkillSourceMatches(windSource,
   'EP_CASTINGCANCEL_RESISTANCE_CONST',[15,0,15,1])&&
  exact(windSource,'EP_ALL_RESISTANCE_CONST',[11,0,0,1])?
  coefficientModel(windTrailId,'EP_ALL_RESISTANCE_CONST','spi',null,
   'Сопротивление всем стихиям','All-element resistance'):null;
 add(windTrailId,'defense',[
  ['EP_CASTINGCANCEL_RESISTANCE_CONST',
   conjurerUpgrade?[15,0,15,1]:[10,0,10,1]]
 ],()=>windTrailParameter?.amount??null,{branch:'embody',modelOnly:true,
  predecessor:conjurerUpgrade?420004001:null,
  unit:'',models:[windTrailParameter,windAdditional],
  detailRu:'СД и мастерство Воплощения',
  detailEn:'SPR and Embodiment mastery'});
 const enchantmentFV=sourceEnchantmentFV();
 if(enchantmentFV)add(320011001,'offense',[],manual,{
  completeSourceProof:true,branch:'blessing',modelOnly:true,
  models:[
   coefficientModel(320011001,'EP_AURADAMAGE_SCALE','spi','blessing',
    'Коэффициент ауры (модель)','Aura scaling (model)','%'),
   coefficientModel(320011001,'EP_AURADAMAGE_CONST','spi','blessing',
    'Добавка к ауре (модель)','Aura parameter (model)'),
   coefficientModel(320011001,'EP_ELEMENT_DAMAGE_SCALE',null,'blessing',
    'Коэффициент стихийного урона (модель)','Elemental scaling (model)','%')
  ],
  detailRu:'Три исходных FV1 OS; расчётные коэффициенты СД и Благословения, применение ауры не подтверждено',
  detailEn:'Three OS FV1 channels; modeled SPR and Blessing coefficients, aura application not verified'});
 // Further independently verified VARIABLE self-cast effect vectors.
 // Current OS proves scaling but not damage packet semantics; do not
 // manufacture arithmetic by assuming a fixed per-point denominator.
 const despairFV=sourceDespairFV();
 const despairModel=despairFV?coefficientModel(100058001,
  'EP_DAMAGERATE_SCALE',null,'martial',
  'Коэффициент атаки (модель)','Attack coefficient (model)','%'):null;
 if(despairModel)add(100058001,'offense',[],
  ()=>pct(unmountedAtk,despairModel.amount,Math.ceil),
  {completeSourceProof:true,modelOnly:true,unit:' АТК',
   models:[despairModel],
   detailRu:'По сумме тренированного мастерства пяти боевых веток (модель); получаемый урон +100%, эффект заканчивается после удара',
   detailEn:'Modeled from the five trained melee branches; incoming damage +100%, ends after an attack'});
 // Swift Arrow is an attack-interval enhancement. Its current source
 // coefficient shares the applied-buff domain and does not become weapon
 // damage or an unproven firing-frequency conversion.
 const swiftArrowSource=selfBuffSource({id:213702001,skillCatalog});
 const swiftArrowRate=swiftArrowSource?.vector[3];
 if(swiftArrowSource)add(213702001,'offense',[],()=>swiftArrowRate,
 {completeSourceProof:true,modelOnly:true,branch:'archery',
  unit:'% скорости стрельбы',
  detailRu:'Коэффициент темпа стрельбы: +'+swiftArrowRate+'% (модель)',
  detailEn:'Firing rate coefficient: +'+swiftArrowRate+'% (model)'});
 // Self-cast Dark Aura uses the modern OS source vector rather than the
 // historical Remaked 73–206 tier table (a different ruleset).
 // An exact NEXT breakpoint can be derived from the OS coefficient [8,0,0,15].
 // This is a threshold of the model, not verified on the live server.
 const darkAuraFV=osAuraFV(430051001,'dark');
 const darkAuraTier=darkAuraFV&&Number.isSafeInteger(stats.spi)&&stats.spi>=0?
  Math.floor(stats.spi*darkAuraFV[0]/100):null;
 const darkAuraNextSpi=darkAuraTier===null||darkAuraFV[0]===0?null:
  Math.ceil((darkAuraTier+1)*100/darkAuraFV[0]);
 if(darkAuraFV)add(430051001,'offense',[
  ['EP_AURADARK_CONSTANT',[8,0,0,15]]
 ],()=>darkAuraTier===null?null:darkAuraFV[3]+darkAuraTier,
 {completeSourceProof:true,branch:'darkness',modelOnly:true,
  unit:' урона тьмой',
  detailRu:'Тёмная аура (модель): '+darkAuraFV[3]+
   ' + целая часть от '+darkAuraFV[0]+'% СД'+
   (darkAuraNextSpi===null?'':'; следующий порог СД: '+darkAuraNextSpi),
  detailEn:'Dark Aura (model): '+darkAuraFV[3]+
   ' + whole-number part of '+darkAuraFV[0]+'% Spirit'+
   (darkAuraNextSpi===null?'':'; next SPR breakpoint: '+darkAuraNextSpi)});
 // For multi-projectile attacks the source exposes multiple independent
 // coefficients. Never fold a secondary hit modifier into the character ATK,
 // infer shot count damage, or treat a range field as confirmed metres.
 if(verifiedRangeSource(213703001))add(213703001,'offense',[
  ['EP_DOUBLE_MISSILE',[20,0,30,-85]],
  ['EP_ATTACKRANGE_CONST',[0,0,900,100]],
  ['EP_ATTACKCARRY_CONST',[0,0,900,100]]
 ],manual,{branch:'archery',
  models:[
   coefficientModel(213703001,'EP_DOUBLE_MISSILE','str','archery',
    'Изменение силы выстрела','Projectile strength change'),
   coefficientModel(213703001,'EP_ATTACKRANGE_CONST',null,'archery',
    'Прибавка дальности','Range bonus'),
   // Paired carry data is validated but not displayed as another bonus.
  ],
  detailRu:'Повторный выстрел из арбалета: сила и дальность от СИЛ и Стрельбы',
  detailEn:'Second crossbow shot: STR and Archery scaling'});
 // The follow-up attack changes with Assassin mastery. Its coefficient is
 // available; actual second-hit damage and triggering remain separate.
 add(233200101,'offense',[
  ['EP_INCREASE_ATTACK',[0,0,45,-100]]
 ],manual,{branch:'assassin',
  models:[coefficientModel(233200101,'EP_INCREASE_ATTACK',null,'assassin',
   'Сила повторного удара','Follow-up hit strength')],
  detailRu:'Дополнительный удар при подходящем оружии от мастерства Убийства',
  detailEn:'Follow-up hit from Assassination mastery with compatible weapon'});
 const concentrationRate=coefficientModel(410000101,
  'EP_ELEMENT_DAMAGE_SCALE',null,'element',
  'Сила следующей магической атаки','Next elemental spell rate','%');
 add(410000101,'offense',[
  ['EP_ELEMENT_DAMAGE_SCALE',[0,0,30,20]],
  ['EP_ELEMENT_BONUS',[0,0,0,30]]
 ],()=>concentrationRate?.amount??null,{branch:'element',modelOnly:true,
  unit:'% к стихийному урону',models:[concentrationRate],
  detailRu:'Усиление следующей магической атаки от мастерства Стихий',
  detailEn:'Next spell enhancement from Elemental mastery'});
 // Legacy SkillView uses separate floor steps. For these entries the current
 // OS fv1 preserves the coefficient roles while updating the flat constant.
 add(320007001,'offense',[
  ['EP_ATTACKINTERVAL_SCALE',[10,0,5,5]]
 ],()=>validStat('spi')?5+Math.floor(stats.spi*.10)+Math.floor(mastery('blessing')*.05):null,
 {branch:'blessing',unit:' инд.',detailRu:'СД и мастерство Благословения',
  detailEn:'SPR and Blessing mastery'});
 add(320008001,'defense',[
  ['EP_ARMORCLASS_CONST',[3,0,4,5]]
 ],()=>validStat('spi')?5+Math.floor(stats.spi*.03)+Math.floor(mastery('blessing')*.04):null,
 {branch:'blessing',unit:' защиты',detailRu:'СД и мастерство Благословения',
  detailEn:'SPR and Blessing mastery'});
 add(320003001,'defense',[
  ['EP_ONDAMAGE_FIN_DAMAGE_SCALE',[0,0,-20,-10]]
 ],()=>-10-Math.floor(mastery('blessing')/5),
 {branch:'blessing',unit:'%',detailRu:'Снижение получаемого урона от мастерства Благословения',
  detailEn:'Damage received reduction from Blessing mastery'});
 add(320012001,'offense',[
  ['EP_STRENGTH_CONST',[0,0,10,0]],
  ['EP_AGILITY_CONST',[0,0,10,0]],
  ['EP_INTELIGENCE_CONST',[0,0,10,0]]
 ],()=>Math.floor(mastery('blessing')/10),
 {branch:'blessing',unit:' к СИЛ, ПРВ и ИНТ',
  detailRu:'Прибавка к трём характеристикам от Благословения',
  detailEn:'Bonus to STR, AGI and INT from Blessing mastery'});
 add(330051001,'offense',[
  ['EP_AURAHOLY_CONSTANT',[6,0,0,2]]
 ],()=>validStat('spi')?2+Math.floor(stats.spi*.06):null,
 {branch:'exorcism',unit:' урона светом',detailRu:'От СД заклинателя',
  detailEn:'From caster SPR'});

 // The real song is a three-hop effect chain; never trust a forged inner
 // record. The validated ROOT skill name provides the on-page identity.
 const songAvailable=id=>songSkillPreview({skillCatalog,jobKey,level,
  branchMasteries,branchCaps}).rows.some(row=>row.id===id);
 if(songAvailable(340001001)&&exact(skill(340001003),'EP_TOHIT_CONST',[13,0,13,4])&&
  exact(skill(340001003),'EP_AVOIDANCE_CONST',[13,0,13,4])){
  add(340001001,'offense',[
   ['EP_SKILL_EXEC_COUNT',[0,0,0,340001002]]
  ],()=>validStat('spi')?4+Math.floor(stats.spi*.13)+
   Math.floor(mastery('hymn')*.13):null,
  {song:true,branch:'hymn',unit:' точности и уклонения',
   detailRu:'СД и мастерство Песнопения',detailEn:'SPR and Hymn mastery'});
 }
 if(songAvailable(340004001)&&exact(skill(340004003),'EP_ELEMENT_DAMAGE_SCALE',[8,0,8,4])){
  add(340004001,'offense',[
   ['EP_SKILL_EXEC_COUNT',[0,0,0,340004002]]
  ],()=>validStat('spi')?4+Math.floor(stats.spi*.08)+
   Math.floor(mastery('hymn')*.08):null,
  {song:true,branch:'hymn',unit:'% стихийного урона',
   detailRu:'СД и мастерство Песнопения',detailEn:'SPR and Hymn mastery'});
 }
 for(const strike of directStrikeCoefficientPreview({
  skillCatalog,jobKey,level,branchMasteries,branchCaps,weaponKind,
  branchLabels,englishBranches
 })){
  if(!seen.has(strike.id))result.offense.push(strike);
 }
 for(const spell of elementalSpellCoefficientPreview({
  skillCatalog,jobKey,level,branchMasteries,branchCaps,stats,
  branchLabels,englishBranches
 })){
  if(!seen.has(spell.id))result.offense.push(spell);
 }
 result.movement=movementSkillSourcePreview({skillCatalog,jobKey,level,
  branchMasteries,branchCaps,branchLabels,englishBranches});
 result.utility=utilitySkillSourcePreview({skillCatalog,jobKey,level,
  branchMasteries,branchCaps,branchLabels,englishBranches});
 return result;
}

// Source-only class passive: EP_ONHIT_FIN_DAMAGE_CONST describes per-hit
// final damage, not the character-sheet ATK total. The server's hit kernel
// is not verified; show its availability without manufacturing a flat bonus.
function incredibleStrengthPreview({skillCatalog=null,jobKey=null,level=null}={}){
 const skill=skillCatalog?.['910110001'];
 if(!skill||skill.id!==910110001||skill.skillType!=='PASSIVE'||
  skill.learnable!==true||skill.classes?.[jobKey]!==1||
  !Number.isSafeInteger(level)||level<1||level>plannerMaxLevel()||
  level<skill.charLevel||
  !Array.isArray(skill.reqs)||skill.reqs.length!==0||
  !Array.isArray(skill.funcs)||skill.funcs.length!==1)return null;
 const row=skill.funcs[0];
 if(row.ep!=='EP_ONHIT_FIN_DAMAGE_CONST'||row.dir!=='TARGET'||
  !Array.isArray(row.fv1)||row.fv1.length!==4||
  !row.fv1.every(Number.isFinite))return null;
 return {id:skill.id,applies:true,effect:row.ep,
  sourceParameters:row.fv1.slice(),addsAttack:0,
  source:'current OS skills.json',verified:false};
}
function combatPreview({stats={},level=null,bonuses={},honorTitle=0,racialPassiveId=null,
 weapon=null,weaponGrade=0,weaponPlus=null,magicPlus=null,
 weaponEnhancementType='physical',records=[],itemForth=null,
 jobKey=null,meleeMastery=0,magicMastery=0,techniqueInnate=0,
 techniqueTrained=0,guildArouse=0,combatBuffs={},skillCatalog=null,
 priestEffects={},branchMasteries={},branchCaps=null,ridingMastery=0,
 allyClasses}={}){
 if(!stats||typeof stats!=='object'||Array.isArray(stats)||
  !bonuses||typeof bonuses!=='object'||Array.isArray(bonuses)||
  !Number.isInteger(level)||level<1||level>plannerMaxLevel()||
  !['dex','agi','str'].every(key=>Number.isFinite(stats[key])&&stats[key]>=0)||
  !Number.isInteger(honorTitle)||honorTitle<0||honorTitle>=honorTitles.length)return null;
 // Remaked Calc(ATK/ACC/Dodge/MoveSPD/CastSPD/Cooldown) uses a
 // class/riding/honor-dependent percentage while Flag[7] is enabled.
 // Keep the unmounted path byte-for-byte numerically identical.
 const mounted=combatBuffs?.mounted===true;
 const mountedStatus=mountedReleasePreview({jobKey,ridingMastery,honorTitle});
 if(mounted&&!mountedStatus)return null;
 const mountedRate=mounted?Math.min(100,Math.max(0,mountedStatus.known))/100:1;
 // Forged saved values are not source-proven numeric priest modifiers.
 // Keep signed valid Sage/holy values, while invalid data contributes zero.
 const priestValue=key=>Number.isFinite(priestEffects?.[key])?
  priestEffects[key]:0;
 const title=honorTitles[honorTitle].effects,read=key=>{
  const n=bonuses[key]??0;return Number.isFinite(n)?n:null;
 };
 const accEquip=read('accuracy'),evEquip=read('dodge'),critEquip=read('criticalChance');
 if(accEquip===null||evEquip===null||critEquip===null)return null;
 // Direct Remaked Legacy stepped AGI-to-Dodge table, not a linear coefficient.
 const dodgeSteps=[[140,98],[130,85],[120,72],[110,61],[100,50],[90,41],
  [80,32],[70,25],[60,18],[50,13],[40,8],[30,5],[20,2],[10,1]];
 const dodgeStep=dodgeSteps.find(([threshold])=>stats.agi>=threshold)?.[1]??0;
 const accuracyBase=level+stats.dex,dodgeBase=level+stats.agi+dodgeStep;
 const critBase=1+Math.floor(stats.dex/10);
 const otherBuffs=root.PandoraRemakedBuffs?.applied({
  selected:combatBuffs?.remakedSkillIds,skills:skillCatalog,jobKey,level,
  weapon,branchMasteries,branchCaps,stats,classCatalog:allyClasses})||{};
 if(![techniqueInnate,techniqueTrained,meleeMastery,magicMastery]
  .every(v=>Number.isSafeInteger(v)&&v>=0))return null;
 // Executed Legacy ACC/Dodge: floor(innate + trained/10), not
 // floor((innate + trained)/10). Do not silently fix original precedence.
 const hunterEye=archerLineage.has(jobKey)?
  10+Math.floor(techniqueInnate+techniqueTrained/10):0;
 const quickStep=evasionLineage.has(jobKey)?
  10+Math.floor(techniqueInnate+techniqueTrained/10):0;
 const accuracy=accuracyBase+accEquip+(title.accuracy||0);
 const dodge=dodgeBase+evEquip+(title.dodge||0);
 // Current OS EP_CRITICALRATE_CONST (Myrine +5) differs from old Remaked +2.
 const raceValue=(id,legacy)=>racialPassiveId===id?(
  skillCatalog!==null&&typeof skillCatalog==='object'?
   (racialCombatSourcePreview({racialPassiveId,skillCatalog})?.amount??0):legacy
 ):0;
 const critical=critBase+critEquip+raceValue(900040001,5)+
  (otherBuffs.coldBlood?.critical||0);
 // Current OS race skills are percentage effects; rounding/effect stage is
 // unknown, so do not fold them into the Legacy flat accuracy/dodge subtotal.
 const racialRate={accuracy:raceValue(900040002,10),
  dodge:raceValue(900040003,5)};
 const racialWeapon=racialWeaponPreview({racialPassiveId,skillCatalog,weapon});
 const incredibleStrength=incredibleStrengthPreview({skillCatalog,jobKey,level});
 const attack=weaponAttackPreview({str:stats.str,weapon,
  grade:weaponEnhancementType==='magical'?0:weaponGrade,
  weaponPlus,honorTitle});
 const defense=defensePreview({records,honorTitle,itemForth});
 const equipped=equippedCombatModifiers(records,itemForth);
 const secondary=secondaryEffectsPreview({records,itemForth});
 if(!defense||!equipped||!secondary)return null;
 const actives=activeCombatSkills({selected:combatBuffs,jobKey,level,skillCatalog,weapon,branchMasteries,
  classCatalog:allyClasses,hasShield:hasEquippedShield(records)});
 const supportSkills=supportSkillAvailability({selected:combatBuffs,skillCatalog,jobKey,level,
  branchMasteries,classCatalog:allyClasses});
 const supportSkillValues=Object.fromEntries(Object.keys(supportSkillIds).map(kind=>
  [kind,supportSkillSource(skillCatalog,kind,allyClasses)?.values||{}]));
 const activeValues=Object.fromEntries(Object.keys(combatSkillIds).map(kind=>[
  kind,combatSkillSource(skillCatalog,kind,allyClasses)?.effects||{}]));
 const effect=(kind,ep)=>activeValues[kind][ep]??0;
 const walkingBaseAtk=attack?.raw??attack?.known??null;
 const baseAtk=walkingBaseAtk===null?null:
  (mounted?Math.ceil(walkingBaseAtk*mountedRate):walkingBaseAtk);
 const guildRate=[0,.02,.04,.06,.08,.10][guildArouse];
 if(guildRate===undefined)return null;
 const guildAtk=baseAtk===null?null:Math.ceil(baseAtk*guildRate);
 const activeAtk=baseAtk===null?null:
  (actives.warCry?effect('warCry','EP_DAMAGERATE_CONST')+
   Math.floor(baseAtk*effect('warCry','EP_DAMAGERATE_SCALE')/100):0)+
  (actives.raging?Math.ceil(baseAtk*effect('raging','EP_DAMAGERATE_SCALE')/100):0)+
  (actives.defender?Math.floor(baseAtk*effect('defender','EP_DAMAGERATE_SCALE')/100):0);
 const directDef=defense.directRaw;
 const activeDef=(actives.raging?Math.ceil(directDef*effect('raging','EP_ARMORCLASS_SCALE')/100):0)+
  (actives.defender?Math.floor(directDef*effect('defender','EP_ARMORCLASS_SCALE')/100):0);
 const priestDefense=Math.max(0,priestValue('lapisMedio'));
 const effectiveDefense={...defense,activeBonus:activeDef,
  priestBonus:priestDefense,raw:defense.raw+activeDef+priestDefense,
  known:mounted?null:Math.floor(defense.raw+activeDef+priestDefense)};
 const atkPct=attack?equipped.attackPercent.map(e=>({
  ...e,bonus:Math.ceil(baseAtk*e.rate/100)})):[];
 const atkExtras=equipped.attackFlat+atkPct.reduce((sum,e)=>sum+e.bonus,0);
 // Racial percentage uses the weapon+refinement base, before unrelated
 // flat equipment ATK/buffs. Real client confirms integer truncation.
 const racialAttackBonus=baseAtk!==null&&racialWeapon?.matchesCategory===true?
  racialWeapon.flat+Math.floor(baseAtk*racialWeapon.percent/100):0;
 const effectiveAttack=attack?{...attack,flatEquipment:equipped.attackFlat,
  walkingBase:walkingBaseAtk,mountedBase:mounted?baseAtk:null,
  percentEquipment:atkPct,racialBonus:racialAttackBonus,
  activeBonus:activeAtk,guildBonus:guildAtk,
  known:Math.ceil(baseAtk+(mounted&&honorTitle===3?Math.floor(baseAtk*.02):attack.honor)+atkExtras+
   racialAttackBonus+activeAtk+guildAtk)}:null;
 const accuracyPercent=equipped.accuracyPercent.map(e=>({
  ...e,bonus:Math.ceil(accuracyBase*e.rate/100)}));
 const accuracyBonus=accuracyPercent.reduce((sum,e)=>sum+e.bonus,0);
 // Legacy Calc('ATKSPD'): 100 + 2*floor(AGI/10) +
 // 3*floor(AGI/20) + floor(AGI/10); typed as a speed index, not hits/sec.
 const speedBase=100+3*Math.floor(stats.agi/10)+3*Math.floor(stats.agi/20);
 const priestSpeed=Math.max(0,priestValue('gratia'));
 const priestMinstrel=Math.max(0,priestValue('minstrel'));
 const swiftArrow=otherBuffs.swiftArrow?.attackSpeed||0;
 const attackSpeed={base:speedBase,equipment:equipped.attackSpeedFlat,
  lunge:actives.lunge?effect('lunge','EP_ATTACKINTERVAL_SCALE'):0,
  swiftArrow,priestBonus:priestSpeed,
  known:(mounted?null:speedBase+equipped.attackSpeedFlat+priestSpeed+swiftArrow+
   (actives.lunge?effect('lunge','EP_ATTACKINTERVAL_SCALE'):0)),verified:false};
 // Legacy Calc('CastSPD'): 100 + 5*floor(DEX/10), without temporary casts.
 const castingBase=100+5*Math.floor(stats.dex/10);
 const castingEquipment=secondary.castSpeedReduction+secondary.castSpeedFinal;
 const castingSpeed={base:castingBase,equipment:castingEquipment,
  known:(mounted?100+Math.ceil((castingBase-100)*mountedRate):castingBase)+castingEquipment,
  verified:false,excluded:['active spell buffs','unknown Soul conditions']};
 // Legacy Calc('ReduceMP'): 100-floor(INT^2/1000). OS Elf
 // EP_RACE_MANA_COSTCUT 900020001 = 15; equipped same-EP reductions stack.
 // Only an exactly representable INT² may support the Remaked mana-cost model.
 // Do not display a rounded coefficient from an unsafe intermediate product.
 const intSquared=Number.isSafeInteger(stats.int)&&stats.int>=0?
  stats.int*stats.int:null;
 const intReduction=intSquared!==null&&Number.isSafeInteger(intSquared)?
  Math.floor(intSquared/1000):null;
 const elfReduction=raceValue(900020001,15);
 const manaCost=intReduction===null?null:{
  base:100-intReduction,intReduction,racial:elfReduction,
  equipment:equipped.manaDiscount,
  remaining:100-intReduction-elfReduction-equipped.manaDiscount,
  verified:false,excluded:['gear enhancement-dependent zero-valued effects',
   'conditional active skill discounts']};
 const magicAttack=magicAttackPreview({int:stats.int,jobKey,magicMastery,
  weapon,weaponGrade,weaponEnhancementType,magicPlus,guildArouse});
 // Current OS EP_ELEMENT_DAMAGE_SCALE often represents the same staff bonus
 // already counted as +10/+15 above. Expose it, never double-add it to MATK.
 const spellDamageEquipmentRate=equipped.elementDamageRate;
 const castInterruption=equipped.castInterruptResist+(title.castingResist||0);
 const windMove=supportSkills.windBlessing?
  supportSkillValues.windBlessing.EP_MOVESPEED_SCALE:0;
 const lightness=otherBuffs.lightness?.movement||0;
 const freeWind=combatBuffs?.combatFreeWind===true?
  alliedFreeWindPreview({skillCatalog,classCatalog:allyClasses}):null;
 const freeWindBonus=freeWind?.bonus||0;
 const windStackUnknown=freeWindBonus>0&&windMove!==0;
 const walkingMove=(mounted?Math.ceil(100*mountedRate):100)+
  equipped.movement+windMove+lightness+freeWindBonus;
 const townMove=100+equipped.movement+windMove+lightness+
  secondary.townMovement+freeWindBonus;
 const movementSpeed={base:100,equipment:equipped.movement,
  active:windMove,freeWind:freeWindBonus,endsOnMapChange:freeWind?.endsOnMapChange===true,
  unknownStacking:windStackUnknown,lightness,
  // Both the Free Wind and Wind Blessing source values are certain, but
  // the joint server stacking rule is unknown. Never invent a total.
  known:windStackUnknown?null:walkingMove,
  townEquipment:secondary.townMovement,
  town:windStackUnknown?null:townMove,verified:false};
 const skillDelayEquipment=equipped.skillDelay;
 const skillDelayFinalEquipment=equipped.skillDelayFinal;
 const mpRecoveryEquipmentRate=equipped.mpRecoveryRate;
 const backAttackEquipmentRate=equipped.backAttackRate;
 const weaponPhysical=(meleeLineage.has(jobKey)?1+Math.floor(meleeMastery/10):0)
  +(title.weaponPhysical||0);
 const backAttack=15,frontAttack=title.frontAttack||0;
 // Song of Enchantment uses EP_SKILL_BENCH_FIN (TARGET), a cooldown-index
 // adjustment for the RECIPIENT. This is separate from cast-time reduction
 // (Inspiration) and is not a claim about seconds or skill-specific minimums.
 const cooldownBase=Number.isFinite(stats.int)?100+
  (mounted?Math.ceil(-2*Math.floor(stats.int/10)*mountedRate):
   -2*Math.floor(stats.int/10))+secondary.cooldown:null;
 const sageCooldown=Number.isFinite(priestEffects?.sageCooldownDelta)&&
  priestEffects.sageCooldownDelta<0?priestEffects.sageCooldownDelta:0;
 const cooldown=cooldownBase===null?null:cooldownBase+sageCooldown;
 const cooldownParts={base:cooldownBase,sageSong:sageCooldown,
  source:'Current OS EP_SKILL_BENCH_FIN + Remaked cooldown-index model',
  verified:false,excluded:['final per-skill cooldown seconds','server minimum cooldown caps','unknown buff stacking']};
 // Remaked Calc('ACC') writes the regular and front accuracy from the
 // same computed subtotal, plus independent EquipOpt[63] for front. Current
 // OS data has no verified front-only field mapping, so the explicitly
 // supported front component equals regular accuracy (not a new buff).
 const accuracyKnown=accuracy+
  (mounted?Math.ceil(accuracyBase*mountedRate)-accuracyBase:0)+accuracyBonus+hunterEye+
  (actives.concentration?effect('concentration','EP_TOHIT_CONST'):0)+
  (otherBuffs.thirdEye?Math.floor(otherBuffs.thirdEye.flat+
   accuracyBase*otherBuffs.thirdEye.percent/100):0)+priestMinstrel;
 const observedDodge=dodge+
  (mounted?Math.ceil(dodgeBase*mountedRate)-dodgeBase:0)+quickStep+
  (supportSkills.windAssist?Math.floor(
  supportSkillValues.windAssist.EP_AVOIDANCE_CONST+
  dodgeBase*supportSkillValues.windAssist.EP_AVOIDANCE_SCALE/100):0)+
  (otherBuffs.quickStep?.dodge||0)+(otherBuffs.avoidance?.dodge||0)+priestMinstrel;
 // Distinct from OS web-calculator combat damage: the observed client
 // character sheet floors both the PEN/mastery percentage and the final gap.
 // Leave the minimum unavailable if the weapon or actual green is unknown.
 const clientRange=characterSheetPhysicalAttackRange({
  maximum:effectiveAttack?.known??null,weapon,branchMasteries});
 const attackWithRange=effectiveAttack?
  {...effectiveAttack,minimum:clientRange?.minimum??null,
   minimumVerified:clientRange!==null,
   minimumSpreadPercent:clientRange?.rate??null}:null;
 const frontAccuracy={known:accuracyKnown,positionalBonus:0,verified:false,
  source:"Remaked Calc('ACC'), Status_62 / Status_63",
  excluded:['unmapped front-only item and skill effects']};
 // Remaked Calc('EVARange') has an explicit +3 from Honor 12.
 // Keep separate from Dodge and Myrine overall avoidance scaling.
 const rangedEvasion={known:title.rangedDodge||0,honor:title.rangedDodge||0,
  verified:false,source:"Remaked Calc('EVARange'), Status_67",
  excluded:['unmapped equipment and status-based ranged evasion']};
 // Remaked Calc('CastSPD') sets Status_78 to 50 when legacy Flag 14_8
 // is enabled. Current OS confirms the same target-side 50 effect vector.
 // The selected ally buff changes the displayed percentage after its source
 // proves a feasible external caster. The recipient needs no class/mastery.
 const inspiration=Array.isArray(combatBuffs?.remakedSkillIds)&&
  combatBuffs.remakedSkillIds.includes(320006001)?
  alliedInspirationPreview({skillCatalog,classCatalog:allyClasses}):null;
 const castTime={known:inspiration?.castTimePercent??100,base:100,
  allyReduction:inspiration?.castTimeReductionPercent??0,verified:false,
  source:"Remaked Calc('CastSPD'), Status_78 + current OS Воодушевление",
  excluded:['unverified cast-time stacking and individual spell duration']};
 // Exact TARGET passive effects from OS skills.json:
 // Enkidu 900050003: EP_ONHIT_CRITICAL_DAMAGERATE fv1[3]=10.
 // Dwarf 900030003: EP_CRITICAL_REGIST fv1[3]=5 (incoming crit chance).
 // Rapin 900060003: EP_CRITICAL_REGIST fv2[3]=10 (incoming crit damage).
 // These are mutually exclusive racial selections, not always-on race traits.
 const criticalDamage=100+raceValue(900050003,10);
 // Damaged item/Soul critical-reduction data must not fabricate a new
 // character-sheet resistance via Boolean or single-element array coercion.
 const incomingCriticalReduction=bonuses.incomingCriticalReduction;
 if(incomingCriticalReduction!==undefined&&
  !Number.isFinite(incomingCriticalReduction))return null;
 const criticalIncoming=(title.incomingCriticalChance||0)-
  (incomingCriticalReduction??0)-
  raceValue(900030003,5);
 const criticalIncomingDamage=100+(title.incomingCriticalDamage||0)-
  raceValue(900060003,10);
 // A saved gear coefficient can be finite on its own yet overflow the
 // final stat after buffs, titles, refinement and individual percent floors.
 // The caller can still display valid HP/MP when this preview returns null.
 const integerTotals=[baseAtk,guildAtk,activeAtk,activeDef,
  effectiveDefense.known,effectiveAttack?.known,
  accuracyKnown,observedDodge,critical,criticalIncoming,
  criticalIncomingDamage,attackSpeed.known,castingSpeed.known,
  manaCost?.remaining,walkingMove,townMove,skillDelayEquipment,
  skillDelayFinalEquipment,mpRecoveryEquipmentRate,backAttackEquipmentRate,
  cooldown,critBase,speedBase,accuracyBase,dodgeBase];
 if(integerTotals.some(x=>x!=null&&!Number.isSafeInteger(x))||
  atkPct.some(x=>!Number.isSafeInteger(x.bonus))||
  accuracyPercent.some(x=>!Number.isSafeInteger(x.bonus)))return null;
 return {attack:attackWithRange,magicAttack,defense:effectiveDefense,activeSkills:actives,
  racialWeapon,incredibleStrength,
  priestSong:{minstrel:priestMinstrel,
   sageElementDamage:priestValue('sageElementDamage'),
   sageCooldownDelta:priestValue('sageCooldownDelta'),
   verified:false,source:'Remaked SPR/Hymn scaling + current OS skill function'},
  activeSkillValues:activeValues,secondary,supportSkills,supportSkillValues,
  guildArouse,guildAtk,attackSpeed,castingSpeed,castTime,manaCost,
  frontAccuracy,rangedEvasion,
  weaponPhysical,backAttack,frontAttack,cooldown,cooldownParts,
  mounted:{enabled:mounted,rate:mountedStatus?.known??null,verified:false,
   source:'Remaked Legacy Calc: Flag[7]'},
  spellDamageEquipmentRate,castInterruption,movementSpeed,skillDelayEquipment,
  skillDelayFinalEquipment,mpRecoveryEquipmentRate,backAttackEquipmentRate,
  criticalDamage,criticalIncoming,criticalIncomingDamage,otherBuffs,
  accuracy:{base:accuracyBase,equipment:accEquip,passive:hunterEye,
   percentage:accuracyPercent,honor:title.accuracy||0,
   activeBonus:actives.concentration?effect('concentration','EP_TOHIT_CONST'):0,
   thirdEye:otherBuffs.thirdEye?Math.floor(otherBuffs.thirdEye.flat+
    accuracyBase*otherBuffs.thirdEye.percent/100):0,
   minstrel:priestMinstrel,known:accuracyKnown,
   verified:false,confidence:'legacy-model',
   source:"Remaked Calc('ACC') + current OS source-gated effect parameters"},
  dodge:{base:dodgeBase,agilityStep:dodgeStep,equipment:evEquip,
   passive:quickStep,honor:title.dodge||0,
   windAssist:supportSkills.windAssist?Math.floor(
    supportSkillValues.windAssist.EP_AVOIDANCE_CONST+
    dodgeBase*supportSkillValues.windAssist.EP_AVOIDANCE_SCALE/100):0,
   additionalSelf:(otherBuffs.quickStep?.dodge||0)+(otherBuffs.avoidance?.dodge||0),
   minstrel:priestMinstrel,known:observedDodge,
   verified:false,confidence:'legacy-model',
   source:"Remaked Calc('Dodge') + current OS source-gated effect parameters"},
  critical:{base:critBase,equipment:critEquip,
   racial:racialPassiveId===900040001?5:0,
   coldBlood:otherBuffs.coldBlood?.critical||0,known:critical},
  racialRate,verified:false,
  excluded:['active combat skills','class offensive passives','other conditional Souls and sets',
   'mounted penalties','current OS percent-bonus rounding']};
}
// Every external priest effect uses this profile/caster gate, including the
// attribute bonus needed before the recipient's derived stats are assembled.
function externalPriestAvailability(priest,skills,context={}){
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const hasCaps=object(priest)&&'classCaps' in priest;
 const hasCatalog=object(context)&&'allyClasses' in context;
 const source=hasCatalog&&Object.hasOwn(context,'allyClasses')?
  priestSourceAvailability({skillCatalog:skills,classCatalog:context.allyClasses}):null;
 const caps=object(priest)&&Object.hasOwn(priest,'classCaps')?priest.classCaps:null;
 const validCap=branch=>caps&&typeof caps==='object'&&!Array.isArray(caps)&&
  Object.hasOwn(caps,branch)&&Number.isSafeInteger(caps[branch])&&caps[branch]>=0;
 const valid=object(priest)&&['enabled','spi','blessing','hymn'].every(key=>
  Object.hasOwn(priest,key))&&priest.enabled===true&&[priest.spi,priest.blessing,priest.hymn]
  .every(n=>Number.isSafeInteger(n)&&n>=0&&n<=500)&&
  (!hasCaps||['blessing','hymn'].every(branch=>
   validCap(branch)&&priest[branch]<=caps[branch]))&&
  (!hasCatalog||source?.valid===true&&Object.hasOwn(priest,'jobKey')&&
   priest.jobKey===source.casterClass&&['blessing','hymn'].every(branch=>
    priest[branch]<=source.classCaps[branch]));
 const canCast=id=>{
  if(!valid)return false;
  const proof=priestBuffSource(skills,id),skill=proof?.record;
  // Only an omitted argument keeps the legacy direct calculator contract.
  // The app supplies actual class caps; a damaged supplied source fails closed.
  if(!proof||(hasCatalog&&source.skills[id]!==true)||
   (hasCaps&&(!Object.hasOwn(priest,'jobKey')||skill.classes[priest.jobKey]!==1)))return false;
  const branchValues={blessing:priest.blessing,hymn:priest.hymn,
   benevolence:priest.benevolence,exorcism:priest.exorcism??26};
  return proof.requirements.every(req=>
   Object.hasOwn(branchValues,req.branch)&&
   Number.isSafeInteger(branchValues[req.branch])&&branchValues[req.branch]>=req.amount&&
   (!hasCaps||(validCap(req.branch)&&caps[req.branch]>=req.amount&&
    branchValues[req.branch]<=caps[req.branch]))&&
   (!hasCatalog||branchValues[req.branch]<=source.classCaps[req.branch]));
 };
 return {valid,canCast};
}
function encouragementSourceMagnitude(blessing,skills){
 if(!Number.isSafeInteger(blessing)||blessing<0||blessing>500)return null;
 // Equal STR/AGI/INT values use the same supported OS FV1 contract for the
 // cast preview and active effect. The historical floor stage is unchanged.
 const common=priestBuffSource(skills,320012001)?.values.EP_STRENGTH_CONST;
 if(!common)return null;
 return common[3]+Math.floor(blessing*common[2]/100);
}
// Remaked Skill[0][14][9] = Ободрение / Battle Prayer, NOT a potion.
function encouragementBonus(options={},context={}){
 const priest=context.externalPriest,skills=context.skillCatalog;
 if(options.priestEnabled!==true||options.priestEncouragement!==true||
  !externalPriestAvailability(priest,skills,context).canCast(320012001))return 0;
 return encouragementSourceMagnitude(priest.blessing,skills)??0;
}
function attributeBuffBonus(options={},context={}){
 const out=Object.fromEntries(keys.map(k=>[k,0])),trace=[];
 const selected=selectedHonor(options);
 if(!selected)return null;
 const guild=guildRank(options.guildAll??0);
 if(guild===null||guild<0||guild>5)return null;
 if(guild){
  for(const key of keys)out[key]+=guild;
  trace.push({source:'Remaked SelBuffClan_9',amount:guild,keys:keys.slice()});
 }
 const encouragement=encouragementBonus(options,context);
 if(encouragement){
  for(const key of ['str','agi','int'])out[key]+=encouragement;
  trace.push({source:'Ободрение / Remaked Skill[0][14][9]',
   amount:encouragement,keys:['str','agi','int']});
 }
 if(selected.id===1){
  for(const key of keys)out[key]++;
  trace.push({source:'Remaked Honor=1',amount:1,keys:keys.slice()});
 }
 return {flat:out,trace,honor:selected};
}



// Creature damage reductions are source-backed, not a license to apply an
// arbitrary same-shaped effect or equate today's OS families with Remaked.
const osTargetFamilies=Object.freeze({
 502:{key:'animal',name:'животных',nameEn:'animals'},
 504:{key:'devil',name:'демонов',nameEn:'demons'},
 505:{key:'immortal',name:'нежити',nameEn:'undead'},
 508:{key:'reptilian',name:'ящеров',nameEn:'reptiles'},
 511:{key:'ghost',name:'призраков',nameEn:'ghosts'},
 // Source EN explicitly says "Unliving"; its equivalence to old
 // Remaked RESInanimate is NOT proven by the numeric OS family ID.
 512:{key:'golem',name:'големов',nameEn:'unliving creatures'}
});
const osCreatureSoulProof=Object.freeze({
 103029:{raceId:502,ru:'Урон, наносимый животными, -3%.',
  en:'Damage Reduction against Animals +3%'},
 103030:{raceId:504,ru:'Урон, наносимый демонами, -3%.',
  en:'Damage Reduction against Demons +3%'},
 103031:{raceId:505,ru:'Урон, наносимый нежитью, -3%.',
  en:'Damage Reduction against Undead +3%'},
 103032:{raceId:508,ru:'Урон, наносимый ящерами, -3%.',
  en:'Damage Reduction against Reptiles +3%'},
 103033:{raceId:511,ru:'Урон, наносимый призраками, -3%.',
  en:'Damage Reduction against Ghosts +3%'},
 103034:{raceId:512,ru:'Урон, наносимый големами, -3%.',
  en:'Damage Reduction against Unliving +3%'}
});
function targetResistancePreview({records=[],itemForth=null}={}){
 const entries=[];
 if(!Array.isArray(records))return {entries,verified:false};
 for(const row of records){
  if(!Array.isArray(row)||row.length<3)continue;
  const [source,record,grade]=row;
  const proof=osCreatureSoulProof[record?.id];
  if(!proof||!Number.isInteger(record.id)||
   source!=='soul:'+record.id||
   !Number.isInteger(grade)||grade<0||grade>10||
   !Array.isArray(record.slots)||!record.slots.includes('body')||
   ![proof.ru,proof.en].includes(String(record.desc||'').trim()))continue;
  // All six original sources have one grade-bound SELF effect. Fail
  // closed on a forged extra event, swapped family, direction or range.
  const effects=sourceEffects(source,record,grade,itemForth);
  if(effects.length!==1)continue;
  const effect=effects[0];
  if(effect.func!=='EP_ONDAMAGE_FDS_RACE'||
   effect.dir!=='SELF'||effect.b!==proof.raceId||
   effect.a!==-3||effect.min!==0||effect.max!==10)continue;
  const family=osTargetFamilies[proof.raceId];
  entries.push({key:family.key,name:family.name,nameEn:family.nameEn,
   raceId:proof.raceId,change:-3,source:String(record.name||source)});
 }
 // No aggregation: duplicate Soul stacking and OS damage packets are unverified.
 return {entries,verified:false,source:'current game server EP_ONDAMAGE_FDS_RACE'};
}

// Nine official OS cloak records activate a separate passive only on battle
// maps. This is intentionally an informational situational preview: the normal
// HP, attribute, armor and resistance totals remain map-neutral.
const battleMapCloakSkills=Object.freeze({
 18022:500000044,18023:500000045,18024:500000046,
 18025:500000044,18026:500000045,18027:500000046,
 18028:500000044,18029:500000045,18030:500000046
});
const battleMapCloakTiers=Object.freeze({
 500000044:Object.freeze({all:2,armor:1,hp:300,resistance:0,magic:0}),
 500000045:Object.freeze({all:3,armor:3,hp:1000,resistance:0,magic:0}),
 500000046:Object.freeze({all:5,armor:5,hp:2000,resistance:5,magic:10})
});
function battleMapCloakPreview({records=[],skills=null,itemForth=null}={}){
 const entries=[];
 if(!Array.isArray(records)||!skills||typeof skills!=='object')
  return {entries,verified:false};
 for(const [source,record,grade] of equippedTuples(records)){
  if(!record||!Number.isInteger(record.id)||
   !Object.hasOwn(battleMapCloakSkills,record.id)||
   source!=='item:'+record.id||record.slot!=='cloak'||
   !Number.isInteger(grade)||grade<0||grade>10)continue;
  const skillId=battleMapCloakSkills[record.id],expected=battleMapCloakTiers[skillId];
  const mapProcs=sourceEffects(source,record,grade,itemForth).filter(effect=>
   effect?.func==='EP_SKILL_EXEC_MAPIN'&&
   (!Number.isFinite(effect.min)||grade>=effect.min)&&
   (!Number.isFinite(effect.max)||grade<=effect.max));
  if(mapProcs.length!==1||mapProcs[0].a!==skillId||
   mapProcs[0].b!==7||mapProcs[0].dir!=='TARGET')continue;
  // Never infer map support from effect ID alone; both original locales
  // explicitly say these cloak bonuses are battle-map-only.
  const desc=String(record.desc||'');
  const isRu=desc.includes('Действует только на военных картах.')&&
   desc.includes('Защита +'+expected.armor+', ОЗ +'+expected.hp+
    ', все характеристики +'+expected.all+'.');
  const isEn=desc.includes('Effective only on battle maps.')&&
   desc.includes('Defense +'+expected.armor+', HP +'+expected.hp+
    ', all stats +'+expected.all+'.');
  if(!isRu&&!isEn)continue;
  if(expected.resistance&&!(isRu?
   desc.includes('Сопротивляемость всем видам урона +'+expected.resistance+
    ', магии +'+expected.magic+'.'):
   desc.includes('Resistance to all damage types +'+expected.resistance+
    ', Magic +'+expected.magic+'.')))continue;
  const skill=skills[String(skillId)];
  if(!skill||skill.id!==skillId||!Array.isArray(skill.funcs))continue;
  const effects={
   EP_ABILITY_ALL_CONST:expected.all,
   EP_ARMORCLASS_CONST:expected.armor,
   EP_MAXLIFE_CONST:expected.hp,
   EP_LOST_MAPCHANGE:0,
   ...(expected.resistance?{
    EP_ALL_RESISTANCE_CONST:expected.resistance,
    EP_MAGIC_RESISTANCE_CONST:expected.magic}: {})
  };
  if(skill.funcs.length!==Object.keys(effects).length||
   Object.entries(effects).some(([ep,value])=>{
    const found=skill.funcs.filter(row=>row?.ep===ep&&row.dir==='TARGET');
    return found.length!==1||found[0].fv1?.[3]!==value;
   }))continue;
  entries.push({source:String(record.name||source),itemId:record.id,skillId,
   all:expected.all,armor:expected.armor,hp:expected.hp,
   resistance:expected.resistance,magic:expected.magic,
   verified:false});
 }
 return {entries,verified:false,condition:'battle maps only',
  source:'current game server EP_SKILL_EXEC_MAPIN and catalog skill effects'};
}

// Conditional skill procs: report actual OS triggers without assuming a successful hit.
const procTriggers=Object.freeze({
 EP_ONHIT_SKILL_EXEC:'При ударе',
 EP_ONHIT_STUN:'При физической атаке',
 EP_ONHIT_SKILL_EXEC_ATTACKER:'При ударе',
 EP_ONDAMAGE_SKILL_EXEC:'При получении урона',
 EP_ONDAMAGE_SKILL_EXEC_ATTACKER:'При получении урона',
 EP_ONDAMAGE_ELEM_SKILL_EXEC:'При получении стихийного урона'
});
const procTriggersEn=Object.freeze({
 EP_ONHIT_SKILL_EXEC:'On hit',
 EP_ONHIT_STUN:'On physical attack',
 EP_ONHIT_SKILL_EXEC_ATTACKER:'On hit',
 EP_ONDAMAGE_SKILL_EXEC:'On taking damage',
 EP_ONDAMAGE_SKILL_EXEC_ATTACKER:'On taking damage',
 EP_ONDAMAGE_ELEM_SKILL_EXEC:'On taking elemental damage'
});
// Identity must include the catalog source AND every relevant proc field.
// Names are localized/display-only and cannot safely identify distinct items.
const procIdentity=(source,effect)=>JSON.stringify([
 String(source),effect.func,effect.a,effect.b,effect.dir??null
]);
function conditionalProcPreview({records=[],itemForth=null,skills=null}={}){
 if(!Array.isArray(records))return null;
 const entries=[];
 for(const [source,record,grade] of equippedTuples(records)){
  if(!record||!Number.isInteger(grade)||grade<0||grade>10)continue;
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   const trigger=procTriggers[effect?.func];
   if(!trigger||!Number.isInteger(effect.a)||!Number.isFinite(effect.b))continue;
   if((Number.isFinite(effect.min)&&grade<effect.min)||
      (Number.isFinite(effect.max)&&grade>effect.max))continue;
   const isStun=effect.func==='EP_ONHIT_STUN';
   const skill=isStun?null:skills?.[String(effect.a)];
   const recordDescription=String(record.desc||'');
   // RU/EN source descriptions both describe rates. If two distinct rates
   // appear on one item, never assume which event each percentage belongs to.
   const textRates=[...recordDescription.matchAll(/(\d+(?:[.,]\d+)?)\s*%\s*(?:шанс|вероятност|chance|probabilit)/gi)]
    .map(match=>Number(match[1].replace(',','.')));
   const distinctRates=[...new Set(textRates)];
   const namedChance=distinctRates.length===1?distinctRates[0]:null;
   const sourceChance=effect.b>=0&&effect.b<=100?effect.b:null;
   // The EN catalog sometimes concatenates an adjacent attribute and proc
   // percentage (e.g. "INT +24% Chance" means INT +2 and a 4% chance).
   // Exact source/skill/action corroboration takes precedence over the loose
   // prose number heuristic. Uncorroborated mismatches remain disputed.
   const corroborated=matchesCorroboratedProc(source,record,effect);
   const mismatch=!corroborated&&namedChance!==null&&sourceChance!==null&&
    namedChance!==sourceChance;
   entries.push({trigger,triggerEn:procTriggersEn[effect.func],skillId:isStun?null:effect.a,
    skillName:isStun?'Оглушение':String(skill?.name||'Особый эффект'),
    skillNameEn:isStun?'Stun':String(skill?.name||'Special effect'),
    chance:corroborated?sourceChance:null,source:String(record.name||source),
    disputedChance:mismatch,code:effect.func,
    procIdentity:procIdentity(source,effect)});
  }
 }
 return {entries,verified:false};
}

// Current OS equipment-sourced earned-experience preview, not a combat stat.
function experienceBonusPreview({records=[],itemForth=null}={}){
 if(!Array.isArray(records))return null;
 const entries=[];
 for(const [source,record,grade] of equippedTuples(records)){
  if(!record||!Number.isInteger(grade)||grade<0||grade>10)continue;
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   if(effect?.func!=='EP_VOLUME_EXP'||!boundedMetric(effect.a))continue;
   if((Number.isFinite(effect.min)&&grade<effect.min)||
      (Number.isFinite(effect.max)&&grade>effect.max))continue;
   entries.push({source:String(record.name||source),percent:effect.a});
  }
 }
 return {entries,verified:false};
}

// Only selected, source-identical OS racial passives. The live skill catalog
// is required: if an effect changes, do not silently keep a stale constant.
// An EP_RACE_CARRY pair is metadata, never an extra range bonus. Conditional
// survivability is a skill-source preview, never guaranteed HP or block.
function racialUtilityPreview({racialPassiveId=null,skillCatalog=null}={}){
 if(!skillCatalog||typeof skillCatalog!=='object')return null;
 const id=racialPassiveId;
 if(id!==900020002&&id!==900030001)return null;
 const skill=skillCatalog[String(id)];
 if(skill?.id!==id||skill.skillType!=='PASSIVE'||
  skill.learnable!==false||skill.branch!=='race'||
  skill.branchRaw!=='SPECIAL_RACE'||skill.charLevel!==0||
  skill.reqLevel!==0||skill.prereq!==null||skill.isLevelBased!==true||
  !Array.isArray(skill.reqs)||skill.reqs.length!==0||
  Object.keys(skill.classes||{}).length!==0||
  !Array.isArray(skill.funcs))return null;
 if(id===900030001){
  // Four DWARF actions must agree with the same complete source contract
  // used by resistancePreview; the survival chance is not unconditional HP.
  if(skill.weaponUse!==null)return null;
  const source=racialStatusSourcePreview({racialPassiveId:id,skillCatalog});
  if(!source||!Number.isSafeInteger(source.survivalChanceSource))return null;
  return {id,range:null,survival:{
   chance:source.survivalChanceSource,trigger:'conditional survival',
   verified:false
  },verified:false};
 }
 // ELF range/carry are one paired bonus, not independent +500 additions.
 // Unknown side actions, malformed FV2 or changed weapon eligibility fail closed.
 if(skill.funcs.length!==2||!Array.isArray(skill.weaponUse)||
  skill.weaponUse.length!==2||
  [...skill.weaponUse].sort().join(',')!=='BOW,CROSSBOW')return null;
 const values={};
 for(const effect of skill.funcs){
  if(!['EP_RACE_RANGE','EP_RACE_CARRY'].includes(effect?.ep)||
   Object.hasOwn(values,effect.ep)||effect.dir!=='TARGET'||
   !Array.isArray(effect.fv1)||effect.fv1.length!==4||
   !effect.fv1.slice(0,3).every(n=>n===0)||
   !Number.isSafeInteger(effect.fv1[3])||effect.fv1[3]<0||
   effect.fv1[3]>20000||!Array.isArray(effect.fv2)||
   effect.fv2.length!==4||!effect.fv2.every(n=>n===0))return null;
  values[effect.ep]=effect.fv1[3];
 }
 if(values.EP_RACE_RANGE===undefined||
  values.EP_RACE_RANGE!==values.EP_RACE_CARRY)return null;
 return {id,range:{general:values.EP_RACE_RANGE,
  carry:values.EP_RACE_CARRY},survival:null,verified:false};
}

// Two class-specific OS skill effects affect shooting distance only while
// their own action is in force. The source vector is a modeled bonus, never
// the permanent weapon reach or a proven final skill-specific distance.
const skillRangeProofs=Object.freeze([
 {id:213605001,job:'SNIPER',level:45,type:'TOGGLE',powerStat:'DEX',
  weapons:['BOW','CROSSBOW'],effects:[
   ['EP_DAMAGERATE_SCALE',[0,0,30,20],[0,0,0,0]],
   ['EP_TOHIT_CONST',[0,0,30,20],[0,0,0,0]],
   ['EP_ATTACKRANGE_CONST',[0,0,300,200],[0,0,0,0]],
   ['EP_ATTACKCARRY_CONST',[0,0,300,200],[0,0,0,0]],
   ['EP_UNABLE_MOVE',[0,0,0,0],[0,0,0,0]],
   ['EP_TOGGLE',[0,0,0,3],[0,0,-1,2]]
  ]},
 {id:213703001,job:'PREDATOR',level:50,type:'MYSELF',powerStat:'STR',
  weapons:['CROSSBOW'],effects:[
   ['EP_DOUBLE_MISSILE',[20,0,30,-85],[0,0,0,0]],
   ['EP_ATTACKRANGE_CONST',[0,0,900,100],[0,0,0,0]],
   ['EP_ATTACKCARRY_CONST',[0,0,900,100],[0,0,0,0]]
  ]}
]);
function skillAttackRangePreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={},weapon=null}={}){
 const output={rows:[],rejected:[],verified:false,
  appliedToPermanentRange:false};
 if(!skillCatalog||typeof jobKey!=='string'||
  !Number.isSafeInteger(level)||level<1||level>plannerMaxLevel())return output;
 const mastery=branchMasteries?.archery;
 const cap=branchCaps?.archery;
 for(const proof of skillRangeProofs){
  if(proof.job!==jobKey)continue;
  const s=skillCatalog[String(proof.id)];
  const sourceValid=s?.id===proof.id&&s.learnable===true&&
   s.prereq===null&&s.charLevel===proof.level&&
   s.isLevelBased===true&&s.skillType===proof.type&&
   s.branch==='archery'&&s.branchRaw==='TECHNIQUE_ARCHERY'&&
   s.powerStat===proof.powerStat&&s.reqLevel===0&&
   s.classes?.[jobKey]===1&&
   Object.keys(s.classes||{}).length===1&&
   Array.isArray(s.reqs)&&s.reqs.length===0&&
   Array.isArray(s.weaponUse)&&
   s.weaponUse.length===proof.weapons.length&&
   s.weaponUse.every((kind,i)=>kind===proof.weapons[i])&&
   Array.isArray(s.funcs)&&s.funcs.length===proof.effects.length&&
   proof.effects.every(([ep,fv1,fv2],i)=>{
    const f=s.funcs[i],v=f?.fv1;
    if(f?.ep!==ep||f.dir!=='TARGET'||
     Object.keys(f).sort().join(',')!=='dir,ep,fv1,fv2'||
     !Array.isArray(v)||v.length!==4||
     !v.every(Number.isSafeInteger)||
     !Array.isArray(f.fv2)||f.fv2.length!==4||
     !f.fv2.every((n,j)=>n===fv2[j]))return false;
    if(ep==='EP_ATTACKRANGE_CONST'||ep==='EP_ATTACKCARRY_CONST'){
     // Distinct fields, but the values MUST be identical: never add twice.
     return v[0]===0&&v[1]===0&&v[2]>=0&&v[2]<=2000&&
      v[3]>=0&&v[3]<=20000;
    }
    if(proof.id===213605001&&
     (ep==='EP_DAMAGERATE_SCALE'||ep==='EP_TOHIT_CONST')){
     // Only current non-negative mastery/flat lanes are understood.
     return v[0]===0&&v[1]===0&&v[2]>=0&&v[2]<=100&&
      v[3]>=0&&v[3]<=100;
    }
    return v.every((n,j)=>n===fv1[j]);
   });
  if(!sourceValid){output.rejected.push(proof.id);continue}
  const range=s.funcs.find(f=>f.ep==='EP_ATTACKRANGE_CONST');
  const paired=s.funcs.find(f=>f.ep==='EP_ATTACKCARRY_CONST');
  // Carry is a mirror of range, never a second additive value.
  if(!range||!paired||range.fv1.some((n,i)=>n!==paired.fv1[i])||
   range.fv2.some((n,i)=>n!==paired.fv2[i])){
   output.rejected.push(proof.id);continue;
  }
  const legal=Number.isSafeInteger(mastery)&&mastery>=0&&
   Number.isSafeInteger(cap)&&cap>0&&mastery<=cap;
  const fromMastery=legal?Math.floor(mastery*range.fv1[2]/100):null;
  const magnitude=fromMastery===null?null:range.fv1[3]+fromMastery;
  const reasonsRu=[],reasonsEn=[];
  if(level<proof.level){reasonsRu.push('Нужен уровень '+proof.level);
   reasonsEn.push('Requires level '+proof.level)}
  if(!legal){reasonsRu.push('Нужно допустимое мастерство стрельбы');
   reasonsEn.push('Requires valid Ranged mastery')}
  if(weapon?.slot!=='weapon'||!proof.weapons.includes(weapon?.kind)){
   reasonsRu.push(proof.weapons.length===1?'Нужен арбалет':'Нужен лук или арбалет');
   reasonsEn.push(proof.weapons.length===1?'Requires a crossbow':'Requires a bow or crossbow');
  }
  output.rows.push({id:proof.id,name:s.name,
   sourceBonus:magnitude,sourceConstant:range.fv1[3],
   sourceMasteryPart:fromMastery,mode:proof.type==='TOGGLE'?'toggle':'use',
   available:reasonsRu.length===0,
   reasonRu:reasonsRu.join(' · '),reasonEn:reasonsEn.join(' · '),
   sourceOnly:true,finalSkillRange:null,
   appliedToPermanentRange:false});
 }
 return output;
}
// These two OS effects are explicit additions to attack/bow range, not
// complete weapon range formulas. Their paired *_CARRY effects are separate
// server fields and must not silently double the displayed distance bonus.
const rangeEffectKeys=Object.freeze({EP_RACE_RANGE:'general',EP_BOW_RANGE:'bow'});
function attackRangePreview({records=[],itemForth=null,weapon=null,racialEffects=null}={}){
 if(!Array.isArray(records))return null;
 // Preserve genuine signed/fractional range deltas, but never let a later
 // opposite sign conceal an unsafe intermediate from an imported catalog.
 const safeRangeSum=parts=>{
  let value=0;
  for(const part of parts){
   if(!boundedMetric(part))return null;
   const next=value+part;
   if(!boundedMetric(next))return null;
   value=next;
  }
  return value;
 };
 const totals={general:0,bow:0},entries=[];
 for(const [source,record,grade] of equippedTuples(records)){
  if(!record||!Number.isInteger(grade)||grade<0||grade>10)continue;
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   const key=rangeEffectKeys[effect?.func];
   if(!key||!boundedMetric(effect.a)||
    (Number.isFinite(effect.min)&&grade<effect.min)||
    (Number.isFinite(effect.max)&&grade>effect.max))continue;
   const next=safeRangeSum([totals[key],effect.a]);
   if(next===null)continue;
   totals[key]=next;
   entries.push({source:String(record.name||source),kind:key,amount:effect.a});
  }
 }
 // Combine the OS weapon base with direct flat modifiers for a useful
 // build-planning total. The full live combat-engine stacking is unverified.
 // Mirrored *_CARRY fields are never an additional distance bonus.
 const kind=weapon?.kind;
 const ranged=kind==='BOW'||kind==='CROSSBOW';
 const validWeapon=weapon?.slot==='weapon'&&
  boundedMetric(weapon.range)&&weapon.range>0;
 const racialGeneral=racialEffects?.range?.general??0;
 const racialCarry=racialEffects?.range?.carry??0;
 // Elf Eagle Eye explicitly applies only to bows and crossbows.
 const racialRanged=validWeapon&&ranged&&racialEffects?.id===900020002&&
  boundedMetric(racialGeneral)&&racialGeneral===racialCarry?
  racialGeneral:0;
 const baseMelee=validWeapon&&!ranged?weapon.range:null;
 const baseRanged=validWeapon&&ranged?weapon.range:null;
 const totalMelee=baseMelee===null?null:safeRangeSum([baseMelee,totals.general]);
 const totalRanged=baseRanged===null?null:
  safeRangeSum([baseRanged,totals.general,totals.bow,racialRanged]);
 return {...totals,entries,racialGeneral,racialCarry,racialRanged,
  baseMelee,baseRanged,totalMelee,totalRanged,
  equipmentMelee:totals.general,equipmentRanged:safeRangeSum([totals.general,totals.bow]),
  baseOnly:validWeapon,verified:false};
}

// Source-backed conditional properties; no chance, tick rate or damage packet is inferred.
// The scanner receives ONLY currently eligible equipped items and Souls from base().
const specialEquipmentRules=Object.freeze({
 EP_ALL_CRITICAL:Object.freeze({
  ru:'Получаемые физические атаки — критические удары',
  en:'Incoming physical attacks are critical hits'
 }),
 EP_RACE_TOUGH_HEART:Object.freeze({
  ru:'«Упрямое сердце»: условное срабатывание',
  en:'Stronghearted: conditional trigger'
 }),
 EP_HEAL_LIFE_REGENERATOR:Object.freeze({
  ru:'Постепенное уменьшение ОЗ от предмета',
  en:'Gradual HP loss caused by equipment'
 }),
 // Verified exact current OS item 11552; a conditional evasion chance,
 // never an additive bonus to the regular Dodge stat.
 EP_DESTINE_WARDING:Object.freeze({
  ru:'Шанс уклониться от физической атаки +3%',
  en:'Physical attack evasion chance +3%'
 })
});
// Only effects whose chance and action are explicitly corroborated by BOTH
// the official OS item/Soul description and its structured chance field.
// Do not generalize this list to unverified EP_ONHIT records: for example,
// Vampire Soul's description says 4%, while its source chance is 5%.
const confirmedOnHitRules=Object.freeze({
 'item:422':Object.freeze({id:422,func:'EP_ONHIT_SKILL_EXEC',a:500000015,b:9,dir:'TARGET',
  sourcePhrase:'При атаке есть 9% шанс сбить противника с ног',sourcePhraseEn:'Attacks have a 9% chance to knock the enemy off their feet',
  ru:'При атаке: 9% шанс сбить противника с ног',
  en:'On attack: 9% chance to knock down the target'}),
 'item:1041':Object.freeze({id:1041,func:'EP_ONHIT_SKILL_EXEC',a:500000002,b:9,dir:'TARGET',
  sourcePhrase:'При атаке есть 9% шанс оглушить противника',sourcePhraseEn:'On attack, it has a 9% chance to stun the foe',
  ru:'При атаке: 9% шанс оглушить противника',
  en:'On attack: 9% chance to stun the target'}),
 'item:1211':Object.freeze({id:1211,func:'EP_ONHIT_SKILL_EXEC',a:500000015,b:4,dir:'TARGET',
  sourcePhrase:'При физической атаке 4% шанс Уронить врага',sourcePhraseEn:'4% Chance to Knock Down on Physical Attack',
  ru:'При физической атаке: 4% шанс уронить врага',
  en:'On physical attack: 4% chance to knock down the target'}),
 'item:2802':Object.freeze({id:2802,func:'EP_ONHIT_STUN',a:3,b:4,dir:'TARGET',
  sourcePhrase:'При физической атаке 4% шанс Оглушить врага',sourcePhraseEn:'4% Chance to Stun on Physical Attack',
  ru:'При физической атаке: 4% шанс оглушить врага',
  en:'On physical attack: 4% chance to stun the target'}),
 'soul:101010':Object.freeze({id:101010,func:'EP_ONHIT_SKILL_EXEC',a:500000002,b:4,dir:'SELF',
  sourcePhrase:'4% вероятность оглушить цель при атаке',sourcePhraseEn:'4% chance to inflict Stun with a successful attack',
  ru:'При атаке: 4% шанс оглушить цель',
  en:'On attack: 4% chance to stun the target'}),
 'soul:101011':Object.freeze({id:101011,func:'EP_ONHIT_SKILL_EXEC',a:500000003,b:4,dir:'SELF',
  sourcePhrase:'4% вероятность ослабить цель при атаке',sourcePhraseEn:'4% chance to inflict Weaken with a successful attack',
  ru:'При атаке: 4% шанс ослабить цель',
  en:'On attack: 4% chance to weaken the target'}),
 'soul:101012':Object.freeze({id:101012,func:'EP_ONHIT_SKILL_EXEC',a:500000001,b:4,dir:'SELF',
  sourcePhrase:'4% вероятность усыпить цель при атаке',sourcePhraseEn:'4% chance to inflict Sleep with a successful attack',
  ru:'При атаке: 4% шанс усыпить цель',
  en:'On attack: 4% chance to put the target to sleep'}),
 'soul:101021':Object.freeze({id:101021,func:'EP_ONHIT_SKILL_EXEC',a:500000004,b:4,dir:'SELF',
  sourcePhrase:'4% вероятность отравить цель при атаке',sourcePhraseEn:'4% chance to inflict Poison with a successful attack',
  ru:'При атаке: 4% шанс отравить цель',
  en:'On attack: 4% chance to poison the target'}),
 'soul:101022':Object.freeze({id:101022,func:'EP_ONHIT_SKILL_EXEC',a:500000000,b:5,dir:'SELF',
  sourcePhrase:'5% вероятность замедлить цель при атаке',sourcePhraseEn:'5% chance to reduce target\'s Movement Speed with a successful attack',
  ru:'При атаке: 5% шанс замедлить цель',
  en:'On attack: 5% chance to slow the target'})
});
// Current OS text explicitly names the physical-damage trigger and 8% Gust chance.
// Keep this separate from on-hit effects; never claim a server-verified proc roll.
const corroboratedProcRules=Object.freeze({
 ...confirmedOnHitRules,
 'item:15082':Object.freeze({id:15082,func:'EP_ONDAMAGE_SKILL_EXEC',
  a:260003001,b:8,dir:'TARGET',
  sourcePhrase:'При получении физического урона есть 8% вероятность получения эффекта порыва',
  sourcePhraseEn:"When taking physical damage, there's an 8% chance of gaining a Surge effect.",
  ru:'При получении физического урона: 8% шанс получить «Порыв»',
  en:'On taking physical damage: 8% chance to trigger Dash'})
});
// Fully anchored OS-only descriptions. A matching EP code on another item is
// not evidence that its gameplay effect or trigger is identical.
const corroboratedSpecialRules=Object.freeze({
 'soul:103013':Object.freeze({id:103013,func:'EP_ALL_CRITICAL',a:0,b:0,dir:'SELF',
  sourcePhrase:'Все получаемые атаки будут критическими ударами',
  sourcePhraseEn:'All enemy physical attacks become critical hits'}),
 'soul:103019':Object.freeze({id:103019,func:'EP_RACE_TOUGH_HEART',a:5,b:0,dir:'SELF',
  sourcePhrase:"Вероятность срабатывания умения 'Упрямое сердце' при 5% ОЗ",
  sourcePhraseEn:'5% chance to activate Stronghearted when LP reaches 0'}),
 'item:2841':Object.freeze({id:2841,func:'EP_HEAL_LIFE_REGENERATOR',a:-20,b:5,dir:'TARGET',
  sourcePhrase:'Постепенное уменьшение ОЗ',sourcePhraseEn:'Gradual HP loss'}),
 'item:11552':Object.freeze({id:11552,func:'EP_DESTINE_WARDING',a:3,b:null,dir:'TARGET',
  sourcePhrase:'Шанс уклониться от физической атаки +3%',
  sourcePhraseEn:'Physical Attack Evasion Chance +3%'})
});
const matchesOriginalDescription=(record,rule)=>typeof record?.desc==='string'&&
 (record.desc.includes(rule.sourcePhrase)||
  (rule.sourcePhraseEn&&record.desc.includes(rule.sourcePhraseEn)));
function matchesCorroboratedProc(source,record,effect){
 const rule=Object.hasOwn(corroboratedProcRules,String(source))?
  corroboratedProcRules[String(source)]:null;
 return Boolean(rule&&record?.id===rule.id&&
  effect?.func===rule.func&&effect.a===rule.a&&effect.b===rule.b&&
  effect.dir===rule.dir&&matchesOriginalDescription(record,rule));
}
function specialEquipmentPreview({records=[],itemForth=null}={}){
 if(!Array.isArray(records))return null;
 const entries=[];
 for(const [source,record,grade] of equippedTuples(records)){
  if(!record||!Number.isInteger(grade)||grade<0||grade>10)continue;
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   if(!effect)continue;
   if((Number.isFinite(effect.min)&&grade<effect.min)||
      (Number.isFinite(effect.max)&&grade>effect.max))continue;
   const proc=Object.hasOwn(corroboratedProcRules,String(source))?
    corroboratedProcRules[String(source)]:null;
   if(proc&&matchesCorroboratedProc(source,record,effect)){
    entries.push({code:effect.func,source:String(record.name||source),
     ru:proc.ru,en:proc.en,verified:false,
     procIdentity:procIdentity(source,effect)});
    continue;
   }
   const precise=Object.hasOwn(corroboratedSpecialRules,String(source))?
    corroboratedSpecialRules[String(source)]:null;
   if(!precise||record.id!==precise.id||
      effect.func!==precise.func||effect.a!==precise.a||
      effect.b!==precise.b||effect.dir!==precise.dir||
      !matchesOriginalDescription(record,precise))continue;
   const labels=specialEquipmentRules[effect.func];
   entries.push({code:effect.func,source:String(record.name||source),
    ru:labels.ru,en:labels.en,
    // No arbitrary chance, frequency or damage value is presented.
    verified:false});
  }
 }
 return {entries,verified:false,source:'current game server item/Soul descriptions'};
}

// The hero book already shows a precise verified-description preview for these
// procs. Avoid repeating the same event as a separate generic proc summary.
function deduplicateProcDescriptions(generic,precise){
 if(!generic?.entries?.length||!precise?.entries?.length)return generic;
 const described=new Map();
 for(const entry of precise.entries){
  if(typeof entry.procIdentity!=='string')continue;
  described.set(entry.procIdentity,(described.get(entry.procIdentity)||0)+1);
 }
 return {...generic,entries:generic.entries.filter(entry=>{
  const remaining=described.get(entry.procIdentity)||0;
  if(!remaining)return true;
  described.set(entry.procIdentity,remaining-1);
  return false;
 })};
}

// Classify item effects by what THIS calculator can genuinely support.
// A code being present in OS does not mean it has been included in a stat.
// Keep conditional procs and unmapped effects visible, not silently counted.
const calculatedCodes=new Set([
 ...Object.keys(keyByEffect),...Object.keys(percentByEffect),...Object.keys(bonusByEffect),
 'EP_MAXLIFE_CONST','EP_MAXMANA_CONST',
 'EP_ARMORCLASS_CONST','EP_ARMORCLASS_SCALE',
 ...Object.keys(secondaryEffectTargets),
 'EP_MASTERY_POTION','EP_CAST_HEAL_LIFE_SCALE',
 'EP_DAMAGERATE_CONST','EP_SKILL_EQUIP_DAMAGERATE','EP_DAMAGERATE_SCALE',
 'EP_TOHIT_SCALE','EP_ATTACKINTERVAL_SCALE','EP_RACE_MANA_COSTCUT'
]);
const previewCodes=new Set([
 'EP_MOVESPEED_SCALE','EP_SKILL_DELAY','EP_SKILL_DELAY_FIN',
 'EP_ATTACK_BACKATK_RATE','EP_ELEMENT_DAMAGE_SCALE',
 'EP_ELEMENT_DAMAGE_SCALE_FIRE','EP_ONDAMAGE_FDS_RACE','EP_VOLUME_EXP',
 'EP_CASTINGCANCEL_RESISTANCE_CONST','EP_HEAL_TIME_SCALE',
 'EP_RACE_RANGE','EP_BOW_RANGE',
 'EP_ALL_CRITICAL','EP_RACE_TOUGH_HEART','EP_HEAL_LIFE_REGENERATOR'
]);
function effectCoverage({records=[],itemForth=null}={}){
 const counts={calculated:0,preview:0,conditional:0,missing:0,inactive:0};
 const pending=[],sources=new Set();
 for(const [source,record,grade] of equippedTuples(records)){
  if(!record)continue;
  const label=String(record.name||source||'Предмет');
  for(const effect of sourceEffects(source,record,grade,itemForth)){
   if(!effect||typeof effect.func!=='string')continue;
   sources.add(String(source));
   if((Number.isFinite(effect.min)&&grade<effect.min)||
    (Number.isFinite(effect.max)&&grade>effect.max)){
    counts.inactive++;continue;
   }
   const ep=effect.func;
   let type=calculatedCodes.has(ep)?'calculated':
    previewCodes.has(ep)?'preview':
    /^EP_(ONHIT|ONDAMAGE|SKILL_EXEC|RANDOM_BOX|PLAYER_ATTACK|DESTINED|DESTINE)/.test(ep)?
    'conditional':'missing';
   if(!Number.isFinite(effect.a)&&type==='calculated')type='missing';
   counts[type]++;
   if(type==='conditional'||type==='missing'){
    const cause=type==='conditional'?'Условное боевое срабатывание':
     'Пока нет подтверждённой формулы';
    if(!pending.some(x=>x.item===label&&x.type===type))
     pending.push({item:label,type,reason:cause});
   }
  }
 }
 return {counts,total:counts.calculated+counts.preview+counts.conditional+
  counts.missing+counts.inactive,sources:sources.size,
  pending:pending.slice(0,25),additionalPending:Math.max(0,pending.length-25),
  verified:false,source:'Current game server structured equipment/Soul/Forth effects'};
}
// Executed Remaked Legacy Calc('FirstAid'/'Heal'/'HealingAura'/
// 'Sanctuary'/'Restoration') from js/calc.js Flag[5].
// Spell unlocks are informative gates. Exact current OS server damage/heal
// packets remain unverified; show unavailable spells as theoretical previews.
// Remaked computes magnitudes; the OS skill catalogue decides whether the
// corresponding spell is available to this character. Keep these independent.
// Find the next TRUE increase after each source-specific integer floor.
// The search limit is only a bounded preview, not an in-game stat cap.
function nextHealingIncrease(current,amountAt,limit=1000){
 if(!Number.isSafeInteger(current)||current<0||
  !Number.isSafeInteger(limit)||limit<current||
  typeof amountAt!=='function')return null;
 const base=amountAt(current);
 if(!Number.isFinite(base))return null;
 for(let value=current+1;value<=limit;value++){
  const result=amountAt(value);
  if(Number.isFinite(result)&&result>base)
   return {value,remaining:value-current,gain:result-base};
 }
 return null;
}

// Read-only action metadata for a CURRENT hero skill already gated above.
// Only verified Inspiration/Remaked Status_78 scales cast seconds.
// Casting-speed, cooldown and MP-cost indices do not prove final seconds.
const healingActionSkillIds=new Set([
 310001001,310001002,310002001,310004001,310004002,
 310021001,310021002,310022001,310023001,330005001
]);
function healingActionPreview({skillCatalog=null,skillId=null,combat=null}={}){
 if(!healingActionSkillIds.has(skillId))return null;
 const record=skillCatalog?.[String(skillId)];
 if(record?.id!==skillId||record.learnable!==true||
  !Number.isFinite(record.mana)||record.mana<0||
  !Number.isFinite(record.cast)||record.cast<0||
  !Number.isFinite(record.cooldown)||record.cooldown<0||
  !Array.isArray(record.funcs)||record.funcs.length===0)return null;
 const spell=record.cast;
 const time=combat?.castTime;
 const inspiration=time?.known===50&&time.allyReduction===50&&
  typeof time.source==='string'&&time.source.includes("Remaked Calc('CastSPD')");
 const normal=time?.known===100&&time.allyReduction===0&&
  typeof time.source==='string'&&time.source.includes("Remaked Calc('CastSPD')");
 const castModel=inspiration||normal?{
  seconds:inspiration?spell/2:spell,baseSeconds:spell,
  percent:inspiration?50:100,inspiration,verified:false,
  excluded:['casting-speed index','server cast-time rounding',
   'unverified additional speed buffs']
 }:null;
 const cd=combat?.cooldown,mp=combat?.manaCost?.remaining;
 const sourceIndex=n=>Number.isFinite(n)&&n>=0&&n<=100?n:null;
 return {skillId,mana:record.mana,cast:spell,cooldown:record.cooldown,
  castModel,cooldownIndex:sourceIndex(cd),manaRemainingIndex:sourceIndex(mp),
  source:'current OS skills.json + Remaked CastSPD/ReduceMP/Cooldown indices',
  verified:false};
}

const healingSourceSpecs=Object.freeze({
 firstAid:Object.freeze({standard:[310001001,'ALLY',0,8,null],
  cleric:[310001002,'ALLY',50,8,310001001],
  ep:'EP_HEAL_LIFE',nameEn:'First Aid'}),
 heal:Object.freeze({standard:[310004001,'ALLY',18,0,null],
  cleric:[310004002,'ALLY',50,0,310004001],
  ep:'EP_HEAL_LIFE',nameEn:'Heal'}),
 healingAura:Object.freeze({standard:[310021001,'PARTY_ALL',0,54,null],
  cleric:[310021002,'PARTY_ALL',50,54,310021001],
  ep:'EP_HEAL_LIFE',nameEn:'Healing Aura'}),
 sanctuary:Object.freeze({standard:[310023001,'POINT',45,0,null],
  ep:'EP_SKILL_EXEC',nameEn:'Sanctuary'}),
 restoration:Object.freeze({standard:[310022001,'PARTY_ALL',0,41,null],
  ep:'EP_HEAL_LIFE_REGENERATOR',nameEn:'Restoration'})
});
// Read the current OS skill catalog's exact FV1; preserve the historical
// Remaked computation as an explicitly unverified coefficient model.
// NEVER infer a numeric healing vector from a linked child-skill ID.
const safeHealingFV=v=>Array.isArray(v)&&v.length===4&&
 v.every((value,i)=>Number.isSafeInteger(value)&&value>=0&&
  value<=(i===3?20000:5000))&&v.some(value=>value>0);
function healingSourceGate({id,cleric,jobKey,level,benevolence,benevolenceCap,
 skillCatalog}){
 const spec=healingSourceSpecs[id];
 const [skillId,type,requiredLevel,requiredMastery,prereq]=
  cleric&&spec?.cleric?spec.cleric:(spec?.standard||[]);
 const skill=skillCatalog?.[String(skillId)];
 if(!skill||skill.id!==skillId||skill.skillType!==type||
  skill.branch!=='benevolence'||skill.branchRaw!=='PRAYER_HEALING'||
  !Number.isInteger(benevolenceCap)||benevolenceCap<0||
  !Number.isInteger(benevolence)||benevolence<0||
  benevolence>benevolenceCap||requiredMastery>benevolenceCap||
  benevolence<requiredMastery||skill.classes?.[jobKey]!==1||
  skill.learnable!==true||skill.charLevel!==requiredLevel||
  level<requiredLevel||skill.prereq!==prereq||
  !Array.isArray(skill.reqs)||skill.reqs.length!==(requiredMastery?1:0)||
  (requiredMastery&&(skill.reqs[0]?.branch!=='benevolence'||
   skill.reqs[0]?.amount!==requiredMastery))||
  !Array.isArray(skill.funcs)||skill.funcs.length!==1)return null;
 const effect=skill.funcs[0];
 const expectedFV2=id==='restoration'?[0,0,0,2]:[0,0,0,0];
 if(effect?.ep!==spec.ep||effect.dir!=='TARGET'||
  !Array.isArray(effect.fv1)||effect.fv1.length!==4||
  (id==='sanctuary'?
   JSON.stringify(effect.fv1)!=='[0,0,0,310023002]':
   !safeHealingFV(effect.fv1))||
  !Array.isArray(effect.fv2)||effect.fv2.length!==4||
  effect.fv2.some((n,i)=>n!==expectedFV2[i]))return null;
 if(prereq!=null){
  // Enhanced CLERIC heals must reference a genuine learnable root, not
  // just a truthy object under the expected catalog key.
  const previous=skillCatalog?.[String(prereq)],standard=spec.standard;
  if(!Array.isArray(standard)||prereq!==standard[0]||
   previous?.id!==prereq||previous.learnable!==true||
   previous.prereq!==null||previous.skillType!==type||
   previous.branch!=='benevolence'||
   previous.branchRaw!=='PRAYER_HEALING'||
   previous.classes?.[jobKey]!==1||
   previous.charLevel!==standard[2]||
   !Array.isArray(previous.reqs)||
   previous.reqs.length!==(standard[3]?1:0)||
   (standard[3]&&(previous.reqs[0]?.branch!=='benevolence'||
    previous.reqs[0]?.amount!==standard[3]))||
   !Array.isArray(previous.funcs)||previous.funcs.length!==1||
   previous.funcs[0]?.ep!==spec.ep||
   previous.funcs[0].dir!=='TARGET'||
   !safeHealingFV(previous.funcs[0].fv1)||
   JSON.stringify(previous.funcs[0].fv2)!=='[0,0,0,0]')return null;
 }
 if(id==='sanctuary'){
  const linked=skillCatalog?.['310023002'];
  if(linked?.id!==310023002||linked.learnable!==true||
   linked.skillType!=='SPHERE'||linked.branch!=='benevolence'||
   linked.branchRaw!=='PRAYER_HEALING'||linked.prereq!==null||
   linked.charLevel!==0||!linked.classes||
   typeof linked.classes!=='object'||Array.isArray(linked.classes)||
   Object.keys(linked.classes).length!==0||
   !Array.isArray(linked.funcs)||
   linked.funcs.length!==1||linked.funcs[0]?.ep!=='EP_HEAL_LIFE'||
   linked.funcs[0].dir!=='TARGET'||
   !safeHealingFV(linked.funcs[0].fv1)||
   JSON.stringify(linked.funcs[0].fv2)!=='[0,0,0,0]')return null;
 }
 return skillId;
}
function healingSpellsPreview({level,int,spi,benevolence=0,healingPercent=100,
 jobKey=null,skillCatalog=null,benevolenceCap=null}={}){
 if(!Number.isInteger(level)||level<1||level>plannerMaxLevel()||
  ![int,spi,benevolence,healingPercent].every(n=>Number.isSafeInteger(n)&&n>=0))
  return null;
 const cleric=jobKey==='CLERIC'&&level>=50;
 // Remaked Healing-view stages, CURRENT OS coefficients [INT,level,mastery,
 // constant]. The archival enhanced Heal and Sanctuary level terms are stale.
 // Preserve raw fractions until the final skill-healing percentage floor.
 const fv=key=>{
  const spec=healingSourceSpecs[key];
  const option=cleric&&spec?.cleric?spec.cleric:spec?.standard;
  const sourceId=key==='sanctuary'?310023002:option?.[0];
  const source=skillCatalog?.[String(sourceId)]?.funcs?.[0]?.fv1;
  return safeHealingFV(source)?source:null;
 };
 const calc=(key,mastery=benevolence,healingInt=int,trialLevel=level)=>{
  const v=fv(key);
  if(!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite))return null;
  const statProduct=healingInt*v[0],levelProduct=trialLevel*v[1],
   masteryProduct=mastery*v[2];
  // Guard every exact source-coefficient multiplication before the
  // historical final floor. The coefficients themselves are unchanged.
  if(![statProduct,levelProduct,masteryProduct].every(Number.isSafeInteger))
   return null;
  const raw=v[3]+statProduct/100+levelProduct/100+masteryProduct/100;
  const boosted=raw*healingPercent;
  if(!boundedMetric(raw)||!boundedMetric(boosted))return null;
  const amount=Math.floor(boosted/100);
  return Number.isSafeInteger(amount)?amount:null;
 };
 // Current OS FV2[3]=2 matches Remaked Calc('LPsec') «every 2 seconds».
 // Its duration/stacking in live OS still needs independent confirmation.
 const recoveryFV=fv('restoration');
 const restoreAt=(mastery,healingSpi=spi,trialLevel=level)=>{
  if(!recoveryFV)return null;
  const parts=[healingSpi*recoveryFV[0],trialLevel*recoveryFV[1],
   mastery*recoveryFV[2]];
  if(!parts.every(Number.isSafeInteger))return null;
  const amount=recoveryFV[3]+Math.floor(parts[0]/100)+
   Math.floor(parts[1]/100)+Math.floor(parts[2]/100);
  return Number.isSafeInteger(amount)?amount:null;
 };
 const restore=restoreAt(benevolence);
 const rows=[
  {id:'firstAid',name:'Первая помощь',amount:calc('firstAid'),requires:'Мастерство исцеления 8',
   requiresEn:'Healing mastery 8',scaledBySkill:true},
  {id:'heal',name:'Лечение',amount:calc('heal'),requires:'Ветвь аколита, уровень 18',
   requiresEn:'Acolyte class, level 18',scaledBySkill:true},
  {id:'healingAura',name:'Массовое исцеление',amount:calc('healingAura'),
   requires:'Мастерство исцеления 54',requiresEn:'Healing mastery 54',scaledBySkill:true},
  {id:'sanctuary',name:'Храм',amount:calc('sanctuary'),
   requires:'Клирик, уровень 45',requiresEn:'Cleric class, level 45',scaledBySkill:true},
  {id:'restoration',name:'Восстановление',amount:restore,
   requires:'Мастерство исцеления 41',requiresEn:'Healing mastery 41',scaledBySkill:false}
 ];
 for(const row of rows){
  const skillId=healingSourceGate({id:row.id,cleric,jobKey,level,benevolence,
   benevolenceCap,skillCatalog});
  row.skillId=skillId;
  row.nameEn=healingSourceSpecs[row.id].nameEn;
  row.available=skillId!==null&&Number.isSafeInteger(row.amount);
  row.nextMastery=null;
  row.nextAttribute=null;
  row.nextLevel=null;
  row.breakdown=null;
  if(row.available){
   const periodic=row.id==='restoration',v=periodic?recoveryFV:fv(row.id);
   const stat=periodic?spi:int;
   row.breakdown={kind:periodic?'periodic':'direct',stat:periodic?'spi':'int',
    flat:v[3],statPart:periodic?Math.floor(stat*v[0]/100):stat*v[0]/100,
    levelPart:periodic?Math.floor(level*v[1]/100):level*v[1]/100,
    masteryPart:periodic?Math.floor(benevolence*v[2]/100):benevolence*v[2]/100,
    healingPercent:periodic?null:healingPercent};
   row.nextAttribute=nextHealingIncrease(stat,
    value=>periodic?restoreAt(benevolence,value):calc(row.id,benevolence,value));
   // Preview only within the SAME confirmed OS skill variant. CLERIC gets
   // upgraded spell IDs at level 50; don't extrapolate old coefficients
   // past that boundary as if they were a real skill.
   const sameVariantLimit=jobKey==='CLERIC'&&level<50&&
    healingSourceSpecs[row.id].cleric?49:55;
   row.nextLevel=nextHealingIncrease(level,
    trialLevel=>periodic?restoreAt(benevolence,spi,trialLevel):
     calc(row.id,benevolence,int,trialLevel),sameVariantLimit);
  }
  if(row.available&&Number.isSafeInteger(benevolence)&&
   Number.isSafeInteger(benevolenceCap)){
   // Next actual increase, not merely the next +1 green mastery point.
   for(let rank=benevolence+1;rank<=Math.min(120,benevolenceCap);rank++){
    const value=row.id==='restoration'?restoreAt(rank):calc(row.id,rank);
    if(value>row.amount){row.nextMastery={rank,remaining:rank-benevolence,
     gain:value-row.amount};break;}
   }
  }
 }
 return {formulaSource:'Remaked Healing-view stages + current OS FV1; triggered Sanctuary 310023002',
  clericLevel50:cleric,verified:false,rows,
  notes:'Восстановление — периодическая величина; множитель лечения навыками не применяется.'};
}
// Real OS used-on-demand cleansing items. Their effects remove named
// conditions; no numeric healing, duration or server-side cooldown is inferred.
const statusCureCodes=Object.freeze({
 EP_RECOVERY_BURN:'Ожоги',
 EP_RECOVERY_CURSE:'Слабость и проклятие',
 EP_RECOVERY_RAVING:'Безумие',
 EP_RECOVERY_DISEASE:'Болезнь',
 EP_RECOVERY_NUMB:'Заморозка',
 EP_RECOVERY_POISON:'Яд',
 EP_RECOVERY_SILENCE:'Немота'
});
const statusCureCodesEn=Object.freeze({
 EP_RECOVERY_BURN:'Burn',EP_RECOVERY_CURSE:'Weakness and curse',
 EP_RECOVERY_RAVING:'Madness',EP_RECOVERY_DISEASE:'Disease',
 EP_RECOVERY_NUMB:'Freeze',EP_RECOVERY_POISON:'Poison',
 EP_RECOVERY_SILENCE:'Silence'
});

function statusCurePreview({items=null,skills=null}={}){
 if(!items||typeof items!=='object'||Array.isArray(items))return null;
 const rows=[];
 for(const [key,item] of Object.entries(items)){
  const id=Number(key);
  // Keys with leading zeros and a mismatched owned item ID are not catalog
  // identities; ID-less synthetic fixtures remain usable in isolated tests.
  if(!Number.isSafeInteger(id)||id<0||String(id)!==key||!item||
   (Object.hasOwn(item,'id')&&(!Number.isSafeInteger(item.id)||item.id!==id))||
   !Array.isArray(item.effects))continue;
  const targeted=item.effects.filter(e=>e?.dir==='TARGET');
  const conditions=[...new Set(targeted.filter(e=>
   Object.hasOwn(statusCureCodes,e.func)).map(e=>statusCureCodes[e.func]))];
  const conditionsEn=[...new Set(targeted.filter(e=>
   Object.hasOwn(statusCureCodesEn,e.func)).map(e=>statusCureCodesEn[e.func]))];
  // An on-use item can trigger a cleansing skill instead of having an
  // EP_RECOVERY_* modifier. Only a resolved EP_REMOVE_BAD_EFFECT proves it.
  // A swapped linked skill ID or malformed effect list must never promise
  // a cleansing result that the published skill actually cannot provide.
  const resolvesCure=id=>{
   if(!Number.isSafeInteger(id)||id<1)return false;
   const skill=skills?.[String(id)];
   return skill?.id===id&&Array.isArray(skill.funcs)&&
    skill.funcs.some(f=>f?.ep==='EP_REMOVE_BAD_EFFECT'&&f.dir==='TARGET');
  };
  if(targeted.some(e=>e?.func==='EP_SKILL_EXEC'&&resolvesCure(e.a))){
   conditions.push('Один отрицательный эффект');
   conditionsEn.push('One negative status effect');
  }
  if(conditions.length)rows.push({id,name:String(item.name||id),
   conditions:[...new Set(conditions)],conditionsEn:[...new Set(conditionsEn)]});
 }
 rows.sort((a,b)=>a.id-b.id);
 return {rows,verified:false};
}

// The OS catalogue contains two explicit non-healing poison consumables.
// Their EP_DESTINED_POISON a=50 is an unknown server parameter, NOT a proven
// percent chance, tick damage or duration. Expose only a neutral warning.
const knownPoisonConsumables=Object.freeze([50022,50056]);
function harmfulConsumablePreview({items=null}={}){
 const rows=[];
 if(!items||typeof items!=='object'||Array.isArray(items))
  return {rows,verified:false};
 for(const id of knownPoisonConsumables){
  const item=items[String(id)];
  if(item?.id!==id||item.kind!=='POTION'||
   !Array.isArray(item.effects))continue;
  const poison=item.effects.filter(e=>e?.func==='EP_DESTINED_POISON'&&
   e.dir==='TARGET'&&Number.isFinite(e.a));
  if(poison.length!==1||item.effects.some(e=>
   ['EP_HEAL_LIFE','EP_HEAL_LIFE_RATE','EP_HEAL_MANA','EP_HEAL_MANA_RATE']
    .includes(e?.func)))continue;
  rows.push({id,name:String(item.name||id),sourceValue:poison[0].a,
   verified:false});
 }
 return {rows,verified:false,
  source:'current OS items.json EP_DESTINED_POISON',
  excluded:['poison damage','duration','server activation chance']};
}

// Current OS consumables may trigger a *catalogued* skill when used. Display
// their direct skill IDs, not invented buff amounts, durations or active effects.
function consumableSkillPreview({items=null,skills=null}={}){
 const rows=[];
 if(!items||typeof items!=='object'||Array.isArray(items)||
  !skills||typeof skills!=='object'||Array.isArray(skills))return {rows,verified:false};
 for(const [key,item] of Object.entries(items)){
  const id=Number(key);
  if(!Number.isSafeInteger(id)||id<0||String(id)!==key||item?.id!==id||
   !['POTION','BALM'].includes(item.kind)||!Array.isArray(item.effects))continue;
  const triggered=[],seen=new Set();
  for(const effect of item.effects){
   if(!['EP_SKILL_EXEC','EP_SKILL_EXEC_BALM'].includes(effect?.func)||
    effect.dir!=='TARGET'||!Number.isSafeInteger(effect.a)||
    effect.a<1||seen.has(effect.a))continue;
   const skill=skills[String(effect.a)];
   if(!skill||skill.id!==effect.a||typeof skill.name!=='string'||
    !skill.name.trim()||!Array.isArray(skill.funcs))continue;
   triggered.push({id:effect.a,name:skill.name});
   seen.add(effect.a);
  }
  if(triggered.length)rows.push({id,name:String(item.name||id),
   kind:item.kind,skills:triggered});
 }
 rows.sort((a,b)=>a.id-b.id);
 return {rows,verified:false,source:'current game server consumable EP_SKILL_EXEC / EP_SKILL_EXEC_BALM'};
}

// Two-second spell recovery previews from Remaked Legacy Calc('LPsec'/'MPsec').
// The source's InBuff_0 input is SPI (not character level). Use the actual
// effective SPI after equipment, racial stats, and chosen attribute buffs.
// These historical pulse values are never added to natural HP/MP or server HP/MP.
// Availability is gated by current OS skill IDs and actual trained mastery.


// Explicit current OS item EP_HEAL_MANA(_RATE) and EP_HEAL_LIFE(_RATE).
// These are used-on-demand values, never a bonus to maximum HP/MP or passive regen.
// Remaked POT scaling is established for HP; mana POT scaling remains unverified.

function consumableRecoveryPreview({items=null,maxHp=null,maxMp=null,potionRate=null,
 applyHpPotionBonus=false}={}){
 if(!items||typeof items!=='object'||Array.isArray(items)||
  !Number.isSafeInteger(maxHp)||maxHp<0||
  !Number.isSafeInteger(maxMp)||maxMp<0||
  (applyHpPotionBonus&&(!boundedMetric(potionRate)||potionRate<0)))return null;
 const rows=[],healthRows=[],allRows=[];
 for(const [key,item] of Object.entries(items)){
  const id=Number(key);
  if(!Number.isSafeInteger(id)||id<0||String(id)!==key||
   !item||typeof item!=='object'||Array.isArray(item)||
   (Object.hasOwn(item,'id')&&(!Number.isSafeInteger(item.id)||item.id!==id))||
   item.kind!=='POTION'||!Array.isArray(item.effects))continue;
  const effects=[];
  let hp=0,mp=0;
  for(const effect of item.effects){
   const {func,a}=effect||{};
   if(!['EP_HEAL_LIFE','EP_HEAL_LIFE_RATE',
     'EP_HEAL_MANA','EP_HEAL_MANA_RATE'].includes(func)||
     effect.dir!=='TARGET'||!Number.isSafeInteger(a)||a<0)continue;
   const isHp=func.startsWith('EP_HEAL_LIFE'),rate=func.endsWith('_RATE');
   const maximum=isHp?maxHp:maxMp;
   // Percent sources use the current maximum mana / health, not current mana.
   const basicNumerator=rate?maximum*a:a;
   if(!boundedMetric(basicNumerator))continue;
   const basic=rate?Math.floor(basicNumerator/100):a;
   const hpBoost=isHp&&applyHpPotionBonus;
   let adjusted=basic;
   if(hpBoost){
    if(rate){
     const scaledRate=a*potionRate;
     const roundedRate=Math.ceil(scaledRate);
     const numerator=maximum*roundedRate;
     if(!boundedMetric(scaledRate)||!boundedMetric(roundedRate)||
      !boundedMetric(numerator))continue;
     adjusted=Math.floor(numerator/10000);
    }else{
     const numerator=a*potionRate;
     if(!boundedMetric(numerator))continue;
     adjusted=Math.floor(numerator/100);
    }
   }
   // A valid individual source can still overflow when its output is added
   // to another effect. Do not lose independent valid recovery effects.
   const sum=(isHp?hp:mp)+adjusted;
   if(!Number.isSafeInteger(basic)||!Number.isSafeInteger(adjusted)||
    !Number.isSafeInteger(sum))continue;
   effects.push({func,amount:a,rate,basic,adjusted,kind:isHp?'hp':'mp'});
   if(isHp)hp=sum;
   else mp=sum;
  }
  if(!effects.length)continue;
  const entry={id,name:item.name||'Предмет',hp,mp,
   effects,source:'current game server item effects',verified:false};
  allRows.push(entry);
  if(effects.some(x=>x.kind==='mp'))rows.push(entry);
  else healthRows.push(entry);
 }
 const sort=(a,b)=>a.id-b.id;
 rows.sort(sort);healthRows.sort(sort);allRows.sort(sort);
 return {rows,healthRows,allRows,verified:false};
}

// Preserve historical LPsec/MPsec formula magnitudes while proving that the
// corresponding current OS skill is genuine and accessible to this class.
const periodicSkillProof=Object.freeze({
 310002001:{skillType:'ALLY',charLevel:0,required:21,ep:'EP_HEAL_LIFE_REGENERATOR',
  fv2:[0,0,0,2]},
 310022001:{skillType:'PARTY_ALL',charLevel:0,required:41,ep:'EP_HEAL_LIFE_REGENERATOR',
  fv2:[0,0,0,2]},
 330005001:{skillType:'ALLY',charLevel:20,required:0,ep:'EP_HEAL_MANA_REGENERATOR',
  fv2:[0,0,0,2]}
});
const naturalManaJobs=new Set(['ASCETIC','MONK','EXORCIST']);
function periodicSourceMatches(skill,proof){
 if(!skill||!proof||skill.learnable!==true||skill.prereq!==null||
  skill.skillType!==proof.skillType||skill.charLevel!==proof.charLevel||
  !Array.isArray(skill.reqs)||skill.reqs.length!==(proof.required?1:0)||
  (proof.required&&(skill.reqs[0]?.branch!=='benevolence'||
   skill.reqs[0]?.amount!==proof.required))||
  !Array.isArray(skill.funcs)||skill.funcs.length!==1)return false;
 const effect=skill.funcs[0];
 return effect?.ep===proof.ep&&effect?.dir==='TARGET'&&
  safeHealingFV(effect.fv1)&&Array.isArray(effect.fv2)&&
  effect.fv2.length===4&&effect.fv2.every((value,index)=>
   value===proof.fv2[index]);
}
function periodicRecoveryPreview({level,spi,benevolence=0,jobKey=null,
 skillCatalog=null,benevolenceCap=null}={}){
 if(!Number.isInteger(level)||level<1||level>plannerMaxLevel()||
  !Number.isSafeInteger(spi)||spi<0||
  !Number.isSafeInteger(benevolence)||benevolence<0||typeof jobKey!=='string')
  return null;
 // Current OS periodic event FV1: [SPI%, level%, Healing%, constant].
 // Separate Remaked floors, current OS coefficients. Matching FV2[3]=2
 // agrees with Remaked's «every 2 seconds» model, not live tick measurement.
 const osMagnitude=(id,mastery=benevolence,healingSpi=spi,heroLevel=level)=>{
  const v=skillCatalog?.[String(id)]?.funcs?.[0]?.fv1;
  if(!safeHealingFV(v))return null;
  const parts=[healingSpi*v[0],heroLevel*v[1],mastery*v[2]];
  if(!parts.every(Number.isSafeInteger))return null;
  const amount=v[3]+Math.floor(parts[0]/100)+Math.floor(parts[1]/100)+
   Math.floor(parts[2]/100);
  return Number.isSafeInteger(amount)?amount:null;
 };
 const candidates=[
  {id:310002001,key:'regenerate',amount:osMagnitude(310002001),
   kind:'hp',name:'Регенерация'},
  {id:310022001,key:'restoration',amount:osMagnitude(310022001),
   kind:'hp',name:'Восстановление'},
  {id:330005001,key:'natural',amount:osMagnitude(330005001),
   kind:'mp',name:'Природное восстановление'}
 ];
 const rows=[];
 for(const candidate of candidates){
  const proof=periodicSkillProof[candidate.id],skill=skillCatalog?.[String(candidate.id)];
  // Identity and coefficients are not sufficient to prove an overflowing
  // final numeric model; omit only this unrepresentable source result.
  if(!Number.isSafeInteger(candidate.amount))continue;
  // A mutated ID, direction or effect vector is not a verified skill.
  if(skill?.classes?.[jobKey]!==1||skill.id!==candidate.id||
   !periodicSourceMatches(skill,proof))continue;
  if(candidate.kind==='mp'&&!naturalManaJobs.has(jobKey))continue;
  const capValid=Number.isInteger(benevolenceCap)&&benevolenceCap>=proof.required;
  if(candidate.kind==='hp'&&!capValid)continue;
  const validAllocation=Number.isInteger(benevolenceCap)&&benevolenceCap>=0&&
   benevolence<=benevolenceCap;
  // MP regeneration is unrelated to Healing mastery; invalid unrelated
  // mastery should not block its verified, class-appropriate level-20 skill.
  const available=level>=proof.charLevel&&(
   candidate.kind==='mp'||validAllocation&&benevolence>=proof.required);
  let nextMastery=null;
  if(candidate.kind==='hp'&&available&&
   Number.isSafeInteger(benevolenceCap)){
   for(let rank=benevolence+1;rank<=Math.min(120,benevolenceCap);rank++){
    const amount=osMagnitude(candidate.id,rank);
    if(amount>candidate.amount){nextMastery={rank,
     remaining:rank-benevolence,gain:amount-candidate.amount};break;}
   }
  }
  const v=skill.funcs[0].fv1;
  const breakdown=available?{kind:'periodic',stat:'spi',flat:v[3],
   statPart:Math.floor(spi*v[0]/100),levelPart:Math.floor(level*v[1]/100),
   masteryPart:Math.floor(benevolence*v[2]/100),healingPercent:null}:null;
  const nextAttribute=available?nextHealingIncrease(spi,
   value=>osMagnitude(candidate.id,benevolence,value)):null;
  const nextLevel=available?nextHealingIncrease(level,
   value=>osMagnitude(candidate.id,benevolence,spi,value),55):null;
  rows.push({...candidate,available,required:proof.required,
   skillLevel:proof.charLevel,intervalSeconds:2,
   nextMastery,nextAttribute,nextLevel,breakdown,verified:false});
 }
 return {rows,verified:false,source:'Remaked 2-second LPsec/MPsec model + source-validated OS FV1/FV2; live timing not measured'};
}

// Current published Mt base aura, before target resistance or damage spread.
// The old Remaked high-grade rows contained provisional (未) placeholders.
// Keep the source's physical-weapon/+1..+10 gate; its raw helper is not valid
// for +0. Source replay and exact answers: OS_PHYSICAL_GEM_SOURCE_AUDIT_2026-12-06.md.
const physicalWeaponGemParameters=Object.freeze({
 fire:[3,26],ice:[1,20],lightning:[5,41],poison:[1,20],
 light:[4,36],dark:[4,36]
});
function physicalWeaponGemAura(element,grade){
 if(typeof element!=='string'||!Object.hasOwn(physicalWeaponGemParameters,element)||
  !Number.isInteger(grade)||grade<1||grade>10)return null;
 const [basic,max]=physicalWeaponGemParameters[element];
 return grade+basic-1+
  Math.trunc((max-basic-9)*(grade-1)**2/81);
}
// Armor and status previews retain their separate Legacy models.
const legacyGemElements=Object.freeze(['fire','ice','lightning','poison','light','dark','rainbow']);

// Explicit, source-checked chains for the three current OS hymn toggles.
// A learnable song invokes an area spell, which in turn applies a distinct
// recipient effect. These previews never assume that a toggle is enabled.
const songChains=Object.freeze([
 {key:'minstrel',id:340001001,middle:340001002,last:340001003,
  ru:'Песнь поэта',en:"Minstrel's Song",
  description:'Повышает точность и уклонение игроков в области действия.',
  descriptionEn:'Raises accuracy and evasion of players in the area.',
  requirements:{hymn:8},
  root:[['EP_SKILL_EXEC_COUNT','TARGET',[0,0,0,340001002]],
   ['EP_MOVESPEED_CONST','CASTER',[0,0,0,0]],
   ['EP_TOGGLE','CASTER',[0,0,-20,50]],
   ['EP_STATE_CHANT','CASTER',[0,0,0,0]]],
  final:[['EP_TOHIT_CONST','TARGET',[13,0,13,4]],
   ['EP_AVOIDANCE_CONST','TARGET',[13,0,13,4]]]},
 {key:'peaceful',id:340003001,middle:340003002,last:340003003,
  ru:'Песнь мира',en:'Peaceful Hymn',
  description:'Игроки в области действия не получают урон ниже заданного порога.',
  descriptionEn:'Players in the area take no damage below a set threshold.',
  requirements:{benevolence:61,hymn:30},
  root:[['EP_SKILL_EXEC_COUNT','TARGET',[0,0,0,340003002]],
   ['EP_MOVESPEED_CONST','CASTER',[0,0,225,0]],
   ['EP_TOGGLE','CASTER',[0,0,-20,50]],
   ['EP_STATE_CHANT','CASTER',[0,0,0,0]]],
  final:[['EP_DAMAGE_CLEAR','TARGET',[60,0,30,10]]]},
 {key:'sage',id:340004001,middle:340004002,last:340004003,
  ru:'Песнь чар',en:"Sage's Song",
  description:'Усиливает атакующие заклинания и сокращает перезарядку умений.',
  descriptionEn:'Strengthens attack spells and shortens skill cooldowns.',
  requirements:{blessing:71,hymn:30},
  root:[['EP_SKILL_EXEC_COUNT','TARGET',[0,0,0,340004002]],
   ['EP_MOVESPEED_CONST','CASTER',[0,0,225,0]],
   ['EP_TOGGLE','CASTER',[0,0,-20,50]],
   ['EP_STATE_CHANT','CASTER',[0,0,0,0]]],
  final:[['EP_SKILL_BENCH_FIN','TARGET',[-28,0,-17,-5]],
   ['EP_ELEMENT_DAMAGE_SCALE','TARGET',[8,0,8,4]]]}
]);
// The current OS also defines a separate learnable version of Minstrel's Song.
// It uses different action IDs; never reuse the old song's exact values.
const additionalSongSource=Object.freeze({"id":340001004,"root":{"skillType":"TOGGLE","element":null,"learnable":true,"mana":30,"cast":0,"cooldown":5,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1,1],"branch":"hymn","reqLevel":8,"charLevel":0,"isLevelBased":false,"prereq":340001001,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["hymn",8]],"funcs":[["EP_SKILL_EXEC_COUNT","TARGET",[0,0,0,340001005],[0,0,0,4]],["EP_MOVESPEED_CONST","CASTER",[0,0,225,0],[0,0,0,0]],["EP_TOGGLE","CASTER",[0,0,-20,50],[0,0,0,5]],["EP_STATE_CHANT","CASTER",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"middleId":340001005,"middle":{"skillType":"SPHERE","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[400,0],"branch":"hymn","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,340001006],[0,0,0,0]]],"damage":null,"weaponUse":null},"lastId":340001006,"last":{"skillType":"ALLY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"hymn","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_TOHIT_CONST","TARGET",[13,0,13,4],[0,0,0,0]],["EP_AVOIDANCE_CONST","TARGET",[13,0,13,4],[0,0,0,0]]],"damage":null,"weaponUse":null}});
function songFunctionsMatch(funcs,expected){
 return Array.isArray(funcs)&&funcs.length===expected.length&&
  expected.every(([ep,dir,values])=>funcs.some(row=>{
   // The current D1 changes this CASTER control from STATE_CHANT to
   // UNABLE_CAST. Neither is used as an ally's numeric magnitude. Accept
   // only these two individually source-confirmed variants while checking
   // the complete three-stage song chain and every FV2 value.
   const epMatches=row?.ep===ep||
    ep==='EP_STATE_CHANT'&&dir==='CASTER'&&row?.ep==='EP_UNABLE_CAST';
   const expectedFv2=ep==='EP_SKILL_EXEC_COUNT'?[0,0,0,4]:
    ep==='EP_TOGGLE'?[0,0,0,5]:[0,0,0,0];
   return epMatches&&row?.dir===dir&&
    Array.isArray(row.fv1)&&row.fv1.length===values.length&&
    row.fv1.every((value,index)=>value===values[index])&&
    JSON.stringify(row.fv2)===JSON.stringify(expectedFv2);
  }));
}
// These live FV1 vectors drive *modeled* recipient magnitudes. Only a
// previously known song, exact root and intermediate execution graph, and
// unchanged FV direction/channels permit source-coefficient updates.
// A new level dependency, signed family, FV2 meaning, or extra effect fails closed.
function songFinalSourceModelsMatch(funcs,spec){
 if(!Array.isArray(funcs)||funcs.length!==spec.final.length)return false;
 const values=[];
 for(const [ep,dir] of spec.final){
  const found=funcs.filter(f=>f?.ep===ep&&f.dir===dir);
  if(dir!=='TARGET'||found.length!==1)return false;
  const f=found[0],v=f.fv1;
  if(!Array.isArray(v)||v.length!==4||
   !v.every(Number.isSafeInteger)||v[1]!==0||
   !Array.isArray(f.fv2)||f.fv2.length!==4||
   f.fv2.some(n=>n!==0))return false;
  const negative=ep==='EP_SKILL_BENCH_FIN';
  if(negative){
   if(v[0]>0||v[0]<-500||v[2]>0||v[2]<-500||
    v[3]>0||v[3]<-500)return false;
  }else if(v[0]<0||v[0]>500||v[2]<0||v[2]>500||
   v[3]<0||v[3]>5000)return false;
  values.push(v);
 }
 // The Book has one shared Minstrel value for both accuracy and evasion;
 // never misrepresent divergent OS vectors as an equal pair.
 if(spec.key==='minstrel'&&
  JSON.stringify(values[0])!==JSON.stringify(values[1]))return false;
 return true;
}
function songSourceMatches(catalog,spec){
 const root=catalog?.[String(spec.id)],
  middle=catalog?.[String(spec.middle)],last=catalog?.[String(spec.last)];
 if(!root||root.id!==spec.id||root.skillType!=='TOGGLE'||
  root.learnable!==true||root.prereq!==null||root.charLevel!==0||
  !Array.isArray(root.reqs)||root.reqs.length!==Object.keys(spec.requirements).length||
  !Object.entries(spec.requirements).every(([branch,amount])=>root.reqs.some(req=>
   req?.branch===branch&&req?.amount===amount))||
  !songFunctionsMatch(root.funcs,spec.root))return false;
 if(!middle||middle.id!==spec.middle||middle.skillType!=='SPHERE'||
  middle.learnable!==false||!Array.isArray(middle.reqs)||middle.reqs.length||
  !songFunctionsMatch(middle.funcs,[['EP_SKILL_EXEC','TARGET',[0,0,0,spec.last]]]))return false;
 if(!last||last.id!==spec.last||last.skillType!=='ALLY'||
  last.learnable!==false||!Array.isArray(last.reqs)||last.reqs.length||
  !songFinalSourceModelsMatch(last.funcs,spec))return false;
 return true;
}
function songSkillPreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={}}={}){
 const rows=[];
 if(!Number.isInteger(level)||level<1||level>plannerMaxLevel()||!skillCatalog||
  typeof skillCatalog!=='object'||typeof jobKey!=='string')return {rows,verified:false};
 for(const spec of songChains){
  const requirements=Object.entries(spec.requirements).map(([branch,amount])=>({branch,amount}));
  const capsValid=requirements.every(({branch,amount})=>
   Number.isInteger(branchCaps?.[branch])&&branchCaps[branch]>=amount);
  if(!capsValid)continue; // Never offer an impossible song for this class.
  const root=skillCatalog[String(spec.id)];
  if(root?.classes?.[jobKey]!==1||!songSourceMatches(skillCatalog,spec))continue;
  const masteryValid=requirements.every(({branch})=>
   Number.isInteger(branchMasteries?.[branch])&&branchMasteries[branch]>=0&&
   branchMasteries[branch]<=branchCaps[branch]);
  const available=masteryValid&&requirements.every(({branch,amount})=>
   branchMasteries[branch]>=amount);
  rows.push({id:spec.id,key:spec.key,name:spec.ru,nameEn:spec.en,
   description:spec.description,descriptionEn:spec.descriptionEn,
   requirements,available,active:false,verified:false});
 }
 // Additional current OS version: show the song when all three current
 // source records match exactly, including full FV1/FV2. This is not a
 // second automatic buff; it is a separate learnable skill ID.
 const extra=additionalSongSource,source=skillCatalog[String(extra.id)],
  middle=skillCatalog[String(extra.middleId)],
  last=skillCatalog[String(extra.lastId)];
 // Keep the full historical skill signature as the proof. Only the
 // exactly documented CASTER-control rename is allowed in the newer D1
 // root. Do not generalize this to any arbitrary changed effect.
 const rootSignature=sourceVerifiedSkillSignature(source);
 if(rootSignature?.funcs?.length===4&&
    rootSignature.funcs[3]?.[0]==='EP_UNABLE_CAST'&&
    rootSignature.funcs[3]?.[1]==='CASTER'&&
    JSON.stringify(rootSignature.funcs[3].slice(2))===
     JSON.stringify(extra.root.funcs[3].slice(2)))
  rootSignature.funcs[3]=[extra.root.funcs[3][0],...rootSignature.funcs[3].slice(1)];
 // All three current source-only song stages may change their existing
 // mana/cooldown; every EP, FV, requirement, class and link remains exact.
 const safeSongMetadata=x=>Number.isFinite(x?.mana)&&x.mana>=0&&
  x.mana<=10000&&Number.isFinite(x?.cooldown)&&
  x.cooldown>=0&&x.cooldown<=3600;
 const expectedSongMetadata=(template,record)=>({...template,
  mana:record.mana,cooldown:record.cooldown});
 const exact=safeSongMetadata(source)&&safeSongMetadata(middle)&&
  safeSongMetadata(last)&&source.id===extra.id&&
  middle.id===extra.middleId&&last.id===extra.lastId&&
  JSON.stringify(rootSignature)===
   JSON.stringify(expectedSongMetadata(extra.root,source))&&
  JSON.stringify(sourceVerifiedSkillSignature(middle))===
   JSON.stringify(expectedSongMetadata(extra.middle,middle))&&
  JSON.stringify(sourceVerifiedSkillSignature(last))===
   JSON.stringify(expectedSongMetadata(extra.last,last));
 const cap=branchCaps?.hymn;
 if(exact&&source.classes?.[jobKey]===1&&Number.isSafeInteger(cap)&&cap>=8){
  const points=branchMasteries?.hymn;
  rows.push({id:extra.id,key:'minstrel-os-variant',name:source.name,
   nameEn:"Minstrel's Song",
   description:'Песнь повышает точность и уклонение союзников.',
   descriptionEn:'The song raises allies’ accuracy and evasion.',
   requirements:[{branch:'hymn',amount:8}],
   available:Number.isSafeInteger(points)&&points>=8&&points<=cap,
   active:false,verified:false,sourceOnly:true});
 }
 return {rows,verified:false,condition:'skill must be activated in game'};
}

// Guild level unlock order from Remaked localization/guild-skills.v1.json,
// not inferred from the player's character level. This models the passive
// effects that the existing OS calculator knows how to apply. Physical/magic
// damage reduction and EXP are exposed separately, not added to unknown math.
function guildPassiveAtLevel(level=0){
 if(!Number.isInteger(level)||level<0||level>12)return null;
 const hp=[0,0,1,1,2,2,3,3,4,4,5,5,5][level];
 const regen=[0,0,0,0,1,1,1,1,2,2,2,2,2][level];
 const reduction=level>=10?6:level>=6?3:0;
 const exp=[0,2,2,3,3,4,4,5,5,6,6,6,6][level];
 return Object.freeze({level,guildHp:hp,guildMp:hp,guildLifeRecovery:regen,
  guildManaRecovery:regen,physicalReduction:reduction,magicReduction:reduction,experience:exp});
}
// One source-only contract for Natural Recovery, Inspiration, Peace Song,
// War Cry and both wind buffs. Choices and numerical models share every access
// and action guard; the recipient's class, level and masteries are irrelevant.
// Undefined classCatalog preserves the five older direct helper contracts.
// Peace Song retains its required Cleric catalog; any supplied catalog must
// prove a feasible caster rather than borrowing the recipient's class.
function alliedBuffSource({id,skillCatalog=null,classCatalog}={}){
 if(id===340003001)return alliedPeaceSongSource({skillCatalog,classCatalog});
 const flatEffects=id===320001001?combatSkillRequirements.warCry:
  id===260006001?supportRequirements.windAssist:
  id===320004001?supportRequirements.windBlessing:null;
 const fixedEffects=osAllyRecipientAccess[id]?.effects,
  expectedEffects=flatEffects||fixedEffects;
 if(id!==330005001&&id!==320006001&&!expectedEffects)return null;
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 if(!object(skillCatalog)||!Object.hasOwn(skillCatalog,String(id)))return null;
 const skill=skillCatalog[String(id)],natural=id===330005001,inspiration=id===320006001,
  access=osAllyRecipientAccess[id];
 const identity={id,skillType:access.type,learnable:true,prereq:null,
  branch:access.branch,branchRaw:access.raw,
  charLevel:access.level,reqLevel:inspiration?54:0,isLevelBased:!inspiration,
  powerStat:access.powerStat,weaponUse:null,damage:null};
 if(!object(skill)||!Object.entries(identity).every(([key,value])=>
   Object.hasOwn(skill,key)&&skill[key]===value)||
  !['classes','reqs','funcs'].every(key=>Object.hasOwn(skill,key))||
  !ownedAllyCasterClasses(skill,id)||
  !Array.isArray(skill.reqs)||skill.reqs.length!==(inspiration?1:0))return null;
 if(inspiration){
  const req=skill.reqs[0];
  if(!object(req)||Object.keys(req).sort().join(',')!=='amount,branch'||
   req.branch!=='blessing'||req.amount!==54)return null;
 }
 if(classCatalog!==undefined){
  if(!object(classCatalog)||!access.classes.some(key=>{
   if(!Object.hasOwn(classCatalog,key))return false;
   const caster=classCatalog[key],caps=caster?.branchCaps;
   return object(caster)&&Object.hasOwn(caster,'id')&&caster.id===key&&
    Object.hasOwn(caster,'branchCaps')&&object(caps)&&
    skill.reqs.every(req=>Object.hasOwn(caps,req.branch)&&
     Number.isSafeInteger(caps[req.branch])&&caps[req.branch]>=req.amount);
  }))return null;
 }
 if(!Array.isArray(skill.funcs)||
  (expectedEffects?skill.funcs.length!==expectedEffects.length:
   natural?skill.funcs.length!==1:![1,2].includes(skill.funcs.length)))return null;
 const vector=(value,number=Number.isSafeInteger)=>Array.isArray(value)&&value.length===4&&
  [0,1,2,3].every(index=>Object.hasOwn(value,index)&&
   number(value[index]));
 for(const [index,effect] of skill.funcs.entries()){
  if(!Object.hasOwn(skill.funcs,index)||!object(effect)||
   Object.keys(effect).sort().join(',')!=='dir,ep,fv1,fv2'||
   effect.dir!=='TARGET'||!vector(effect.fv1,flatEffects?Number.isFinite:Number.isSafeInteger)||
   !vector(effect.fv2))return null;
 }
 if(expectedEffects){
  const effects={};
  for(const effect of skill.funcs){
   const fv=effect.fv1;
   if(!expectedEffects.includes(effect.ep)||Object.hasOwn(effects,effect.ep)||
    fv.slice(0,3).some(value=>value!==0)||Math.abs(fv[3])>100||
    (fixedEffects&&fv[3]<0)||
    effect.fv2.some(value=>value!==0))return null;
   // War Cry and winds retain finite signed/fractional values. The three
   // fixed party roots retain their integer 0..100 source domain instead.
   // Recipient floor stages and aggregate integer guards remain unchanged.
   effects[effect.ep]=fv[3];
  }
  return {id,record:skill,effects};
 }
 if(natural){
  const effect=skill.funcs[0],fv=effect.fv1;
  if(effect.ep!=='EP_HEAL_MANA_REGENERATOR'||!safeHealingFV(fv)||
   fv[0]!==0||fv[2]!==0||
   !effect.fv2.every((value,index)=>value===(index===3?2:0)))return null;
  return {id,record:skill,fv1:fv};
 }
 // Archived OS includes one zero-vector cancellation action. Current OS
 // omits it; both shapes retain exactly one independent casting-time action.
 if(skill.funcs.some(effect=>effect.fv2.some(value=>value!==0)))return null;
 const effects=skill.funcs.filter(effect=>effect.ep==='EP_SKILL_DELAY_FIN');
 if(effects.length!==1)return null;
 if(skill.funcs.length===2){
  const cancellation=skill.funcs.filter(effect=>effect.ep==='EP_CANCEL_IDENTITY');
  if(cancellation.length!==1||cancellation[0].fv1.some(value=>value!==0))return null;
 }
 const fv=effects[0].fv1;
 if(fv.slice(0,3).some(value=>value!==0)||fv[3]<1||fv[3]>100)return null;
 return {id,record:skill,fv1:fv};
}
// The archived and current exact source shapes give the same recipient-side
// casting-time model. Never infer server duration, stacking or cast-speed rules.
function alliedInspirationPreview({skillCatalog=null,classCatalog}={}){
 const source=alliedBuffSource({id:320006001,skillCatalog,classCatalog});
 if(!source)return null;
 // The current OS final target index is confirmed; interpreting it as
 // cast-time percent and reciprocally as speed is a Remaked model, not
 // measured current-server cast time or effective attack speed.
 const castTimePercent=source.fv1[3];
 return {id:320006001,castTimePercent,
  castTimeReductionPercent:100-castTimePercent,
  speedMultiplier:100/castTimePercent,sourceConfirmed:true};
}
// A separate ASCETIC/MONK/EXORCIST supplies this ally-targeted MP pulse.
// The current OS vector uses the Level coefficient slot [1] = 10 and
// interval slot fv2[3] = 2. Remaked's existing periodic-recovery formula
// supplies independent floors. Caster level is hypothetical: never consume
// the recipient's level, masteries or skill points to compute this spell.
function alliedNaturalRecoveryPreview({skillCatalog=null,casterLevel=45,classCatalog}={}){
 const source=alliedBuffSource({id:330005001,skillCatalog,classCatalog});
 if(!source||!Number.isSafeInteger(casterLevel)||
  casterLevel<20||casterLevel>plannerMaxLevel())
  return null;
 // Current official FV1 supplies level/base terms, while a new SPI or
 // mastery dependency is rejected: this preview has no such caster inputs.
 // The 2-second interval agrees with legacy Remaked MPsec and OS FV2[3].
 // Do not infer total duration or server-side stacking.
 return {id:330005001,mpPerPulse:source.fv1[3]+
   Math.floor(casterLevel*source.fv1[1]/100),
  casterLevel,intervalSourceValue:2,intervalSeconds:2,modeled:true};
}
// Existing party skills are received by the current hero. Their relevant
// baseline is from the hero's actual current character sheet, not from
// a hypothetical ally's class or mastery. Keep these previews read-only;
// opt-in combat is handled separately by the same formula channels.
// Read known target-side ally bonus lanes from the current official OS
// catalog. Values are source-confirmed; combat stacking/floor stages are
// still Remaked/client MODELS and not a server execution guarantee.
// Current official OS root-skill access contracts for supported external
// recipient effects. Their FV1 amounts stay live/source-driven. Changes to
// caster lineage, class count, required mastery or skill level need review:
// the recipient cannot treat a structurally unknown root as a proven buff.
const allAllyCasterClasses=Object.freeze([
 'ACOLYTE','AGENT','ARCHER','ASCETIC','ASSASSIN','CALAMITY','CLERIC',
 'CONJURER','DARKROAR','DISTURBANCE','DRAGOON','ENCHANTER','EXORCIST',
 'GENERAL','GLADIATOR','JESTER','JUGGERNAUT','KNIGHT','MAGE','MONK',
 'PALADIN','PREDATOR','PRIEST','SCOUT','SNIPER','WARLOCK','WARRIOR','WIZARD'
]);
const osAllyRecipientAccess=Object.freeze({
 320007001:{branch:'blessing',classes:allAllyCasterClasses},
 320008001:{branch:'blessing',classes:allAllyCasterClasses},
 320012001:{branch:'blessing',classes:allAllyCasterClasses},
 320003001:{branch:'blessing',classes:allAllyCasterClasses},
 330051001:{branch:'exorcism',classes:allAllyCasterClasses},
 320011001:{branch:'blessing',classes:['ENCHANTER']},
 340001001:{branch:'hymn',classes:allAllyCasterClasses},
 340004001:{branch:'hymn',classes:allAllyCasterClasses},
 340003001:{branch:'hymn',classes:allAllyCasterClasses},
 310002001:{branch:'benevolence',classes:allAllyCasterClasses},
 310022001:{branch:'benevolence',classes:allAllyCasterClasses},
 320006001:{branch:'blessing',raw:'PRAYER_BLESS',type:'ALLY',powerStat:'SPI',
  level:0,classes:allAllyCasterClasses},
 330005001:{branch:'exorcism',raw:'PRAYER_EXORCISM',type:'ALLY',powerStat:'SPI',
  level:20,classes:['ASCETIC','EXORCIST','MONK']},
 320001001:{branch:'martial',raw:'MELEE',type:'PARTY_ALL',powerStat:'STR',
  level:28,classes:['DRAGOON','GLADIATOR','JUGGERNAUT']},
 100055001:{branch:'archery',raw:'TECHNIQUE',type:'PARTY_ALL',powerStat:'STR',
  level:28,classes:['AGENT','ASSASSIN','DISTURBANCE'],
  effects:['EP_TOHIT_CONST','EP_TOHIT_SCALE']},
 260006001:{branch:'exorcism',raw:'PRAYER_EXORCISM',type:'PARTY_ALL',powerStat:'SPI',
  level:28,classes:['ASCETIC','EXORCIST','MONK']},
 320004001:{branch:'archery',raw:'TECHNIQUE',type:'ALLY',powerStat:'SPI',
  level:28,classes:['ARCHER','PREDATOR','SNIPER']},
 260010001:{branch:'warding',level:0,classes:allAllyCasterClasses},
 330004001:{branch:'martial',raw:'MELEE',type:'PARTY_ALL',powerStat:'INT',
  level:28,classes:['GENERAL','KNIGHT','PALADIN'],effects:['EP_MAGIC_RESISTANCE_CONST']},
 320002001:{branch:'blessing',raw:'PRAYER_BLESS',type:'PARTY_ALL',powerStat:'INT',
  level:20,classes:['CLERIC','ENCHANTER','PRIEST'],effects:['EP_HEAL_TIME_SCALE']}
});
function alliedRecipientPreviews({skillCatalog=null,combat=null,includeSource=false,classCatalog}={}){
 const source=id=>alliedBuffSource({id,skillCatalog,classCatalog})?.effects??null;
 const result={warCry:null,massConcentration:null,windAssist:null,
  windBlessing:null,divineBlessing:null,blessedRepose:null};
 // Default public shape is unchanged for existing Book/buff callers.
 // Internal Skill Effects can request the SAME validated OS source pair
 // instead of freezing a second copy of the flat and scaled FV1 values.
 const expose=(base,bonus,flat,percent)=>includeSource===true?
  {base,bonus,flat,percent}:{base,bonus};
 // The receiving hero's actual numeric sheet is the only allowed basis.
 // Do not turn a damaged string/array/Boolean into source-proven attack,
 // accuracy or avoidance for another character's ally buff.
 const atk=combat?.attack?.mountedBase??combat?.attack?.walkingBase;
 const acc=combat?.accuracy?.base,ev=combat?.dodge?.base;
 const cry=source(320001001);
 if(cry&&Number.isFinite(atk)&&atk>=0)
  result.warCry=expose(atk,cry.EP_DAMAGERATE_CONST+
   Math.floor(atk*cry.EP_DAMAGERATE_SCALE/100),
   cry.EP_DAMAGERATE_CONST,cry.EP_DAMAGERATE_SCALE);
 const focus=source(100055001);
 if(focus&&Number.isFinite(acc)&&acc>=0)
  result.massConcentration=expose(acc,Math.floor(
   focus.EP_TOHIT_CONST+acc*focus.EP_TOHIT_SCALE/100),
   focus.EP_TOHIT_CONST,focus.EP_TOHIT_SCALE);
 const wind=source(260006001);
 if(wind&&Number.isFinite(ev)&&ev>=0)
  result.windAssist=expose(ev,Math.floor(
   wind.EP_AVOIDANCE_CONST+ev*wind.EP_AVOIDANCE_SCALE/100),
   wind.EP_AVOIDANCE_CONST,wind.EP_AVOIDANCE_SCALE);
 const blessing=source(320004001);
 if(blessing)result.windBlessing={bonus:blessing.EP_MOVESPEED_SCALE};
 const divine=source(330004001);
 if(divine)result.divineBlessing={bonus:divine.EP_MAGIC_RESISTANCE_CONST};
 const repose=source(320002001);
 if(repose)result.blessedRepose={bonus:repose.EP_HEAL_TIME_SCALE};
 return result;
}
// Exact acquired roots used by allied movement, HP-pulse and priest models.
// Optional level acquisition retains its separate class/level signature.
// These helpers share ownership checks, not arithmetic.
function ownedMasteryAllySource(skillCatalog,{id,type,branch,raw,required,powerStat,count,
 charLevel=0,isLevelBased=false,requirements=[{branch,amount:required}]}){
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 if(!object(skillCatalog)||!Object.hasOwn(skillCatalog,String(id)))return null;
 const skill=skillCatalog[String(id)];
 const identity={id,skillType:type,learnable:true,branch,branchRaw:raw,
  reqLevel:required,charLevel,isLevelBased,prereq:null,powerStat,
  weaponUse:null,damage:null};
 if(!object(skill)||!Object.entries(identity).every(([key,value])=>
   Object.hasOwn(skill,key)&&skill[key]===value)||
  !['classes','reqs','funcs'].every(key=>Object.hasOwn(skill,key))||
  !ownedAllyCasterClasses(skill,id)||
  !Array.isArray(skill.reqs)||skill.reqs.length!==requirements.length||
  !requirements.every((expected,index)=>{
   if(!Object.hasOwn(skill.reqs,index))return false;
   const req=skill.reqs[index];
   return object(req)&&Object.keys(req).sort().join(',')==='amount,branch'&&
    req.branch===expected.branch&&req.amount===expected.amount;
  })||
  !Array.isArray(skill.funcs)||skill.funcs.length!==count)return null;
 const vector=value=>Array.isArray(value)&&value.length===4&&
  [0,1,2,3].every(index=>Object.hasOwn(value,index)&&Number.isSafeInteger(value[index]));
 for(let index=0;index<count;index++){
  if(!Object.hasOwn(skill.funcs,index))return null;
  const effect=skill.funcs[index];
  if(!object(effect)||Object.keys(effect).sort().join(',')!=='dir,ep,fv1,fv2'||
   !vector(effect.fv1)||!vector(effect.fv2))return null;
 }
 return skill;
}
// OS-only allied movement buff: the only ordinary learnable caster is
// SNIPER (Warding 90 >= the skill requirement 66). This does not require
// the receiving hero to learn Warding. Lost on changing the map.
// Don't infer stacking with Wind Blessing (+40) from either source record.
function alliedFreeWindPreview({skillCatalog=null,classCatalog=null}={}){
 if(!ownedAllyCaster(classCatalog,'SNIPER',{warding:66}))return null;
 const skill=ownedMasteryAllySource(skillCatalog,{id:260010001,type:'ALLY',
  branch:'warding',raw:'TECHNIQUE_WARDING',required:66,powerStat:'AGI',count:2});
 if(!skill)return null;
 const exactly=(ep,first)=>{
  const rows=skill.funcs.filter(f=>f?.ep===ep&&f.dir==='TARGET');
  return rows.length===1&&
   JSON.stringify(rows[0].fv1)===JSON.stringify(first)&&
   JSON.stringify(rows[0].fv2)==='[0,0,0,0]';
 };
 const movement=skill.funcs.filter(f=>f?.ep==='EP_MOVESPEED_SCALE');
 const first=movement[0]?.fv1;
 if(movement.length!==1||movement[0].dir!=='TARGET'||
  !Array.isArray(first)||first.length!==4||
  !first.every(Number.isSafeInteger)||first.slice(0,3).some(n=>n!==0)||
  first[3]<0||first[3]>1000||
  JSON.stringify(movement[0].fv2)!=='[0,0,0,0]'||
  !exactly('EP_LOST_MAPCHANGE',[0,0,0,0]))return null;
 // Only OS flat movement index changes are supported. Any new percentage,
 // stat, level, mastery or FV2 channel needs independent mechanics review.
 return {id:skill.id,bonus:first[3],source:'current OS EP_MOVESPEED_SCALE',
  endsOnMapChange:true,sourceConfirmed:true};
}

// Current OS target-side recovery: ally CLERIC may cast both. Mastery is
// an independent coefficient input for the *hypothetical caster*, not skill
// points spent by the receiving hero. Same independent floor stages as
// Remaked LPsec/MPsec, but current OS FV1 values take precedence.
// A source interval value of 2 is not proof of real-time tick seconds.
function alliedHpPulsePreview({skillCatalog=null,classCatalog=null,
 casterLevel=45,casterSpi=134,casterHealing=41}={}){
 const cleric=ownedAllyCaster(classCatalog,'CLERIC',{benevolence:0});
 if(!cleric||!Number.isSafeInteger(casterLevel)||casterLevel<1||casterLevel>plannerMaxLevel()||
  !Number.isSafeInteger(casterSpi)||casterSpi<0||casterSpi>500||
  !Number.isSafeInteger(casterHealing)||casterHealing<0||
  casterHealing>cleric.branchCaps.benevolence)return null;
 const specs=[
  {id:310002001,key:'regeneration',required:21,type:'ALLY'},
  {id:310022001,key:'restoration',required:41,type:'PARTY_ALL'}
 ];
 const result={};
 for(const spec of specs){
  const skill=ownedMasteryAllySource(skillCatalog,{...spec,
   branch:'benevolence',raw:'PRAYER_HEALING',powerStat:'SPI',count:1});
  if(!skill||casterHealing<spec.required||
   cleric.branchCaps.benevolence<spec.required)continue;
  const fx=skill.funcs[0];
  if(fx?.ep!=='EP_HEAL_LIFE_REGENERATOR'||fx.dir!=='TARGET'||
   !safeHealingFV(fx.fv1)||
   JSON.stringify(fx.fv2)!=='[0,0,0,2]')continue;
  const [spiRate,levelRate,healingRate,flat]=fx.fv1;
  result[spec.key]={id:spec.id,hpPerPulse:flat+
   Math.floor(casterSpi*spiRate/100)+
   Math.floor(casterLevel*levelRate/100)+
   Math.floor(casterHealing*healingRate/100),
   casterLevel,casterSpi,casterHealing,required:spec.required,
   intervalSourceValue:2,model:true};
 }
 return result;
}
// Preserved Remaked Legacy Calc('Velox'...'ToxicAura') branch previews.
// These are read-only magnitudes: never apply to combat stats merely because
// the hero's level/mastery is high. The corresponding spell must be selected
// and its current OS identity verified before it becomes an active buff.
// Read-only external-priest per-cast magnitudes. The exact Remaked floor
// rules are retained, but every coefficient and constant is checked against
// current OS data. No selection flag or combat mutation is involved.
// Eight selectable spells from the independent ENCHANTER profile. Source
// recognition is shared by availability, standalone previews and C.base;
// the numeric functions below keep their existing separate floor stages.
const priestSourceContracts=Object.freeze({
 320007001:{type:'ALLY',branch:'blessing',raw:'PRAYER_BLESS',required:8,
  effects:['EP_ATTACKINTERVAL_SCALE','EP_LOST_CHANGE_WEAPON'],kind:'positive'},
 320008001:{type:'PARTY_ALL',branch:'blessing',raw:'PRAYER_BLESS',required:12,
  effects:['EP_ARMORCLASS_CONST'],kind:'positive'},
 320012001:{type:'ALLY',branch:'blessing',raw:'PRAYER_BLESS',required:61,
  effects:['EP_STRENGTH_CONST','EP_AGILITY_CONST','EP_INTELIGENCE_CONST'],kind:'encouragement'},
 320003001:{type:'PARTY_ALL',branch:'blessing',raw:'PRAYER_BLESS',required:26,
  effects:['EP_ONDAMAGE_FIN_DAMAGE_SCALE'],kind:'barrier'},
 330051001:{type:'ALLY',branch:'exorcism',raw:'PRAYER_EXORCISM',required:26,
  effects:['EP_AURAHOLY_CONSTANT'],kind:'holy'},
 320011001:{type:'ALLY',branch:'blessing',raw:'PRAYER_BLESS',required:0,
  charLevel:45,isLevelBased:true,requirements:[],kind:'enchantment',
  effects:['EP_AURADAMAGE_SCALE','EP_AURADAMAGE_CONST','EP_ELEMENT_DAMAGE_SCALE']},
 340001001:{song:true},340004001:{song:true}
});
function priestBuffSource(skillCatalog,id){
 const spec=Number.isSafeInteger(id)?priestSourceContracts[id]:null;
 if(!spec)return null;
 if(spec.song){
  const song=songChains.find(row=>row.id===id);
  return ownedSongSource(skillCatalog,song);
 }
 const record=ownedMasteryAllySource(skillCatalog,{...spec,id,powerStat:'SPI',
  count:spec.effects.length});
 if(!record)return null;
 const values={};
 for(const ep of spec.effects){
  const matches=record.funcs.filter(effect=>effect.ep===ep&&effect.dir==='TARGET');
  if(matches.length!==1)return null;
  const effect=matches[0],fv=effect.fv1;
  if(effect.fv2.some(value=>value!==0))return null;
  if(ep==='EP_LOST_CHANGE_WEAPON'){
   if(fv.some(value=>value!==0))return null;
  }else if(spec.kind==='encouragement'){
   if(fv[0]!==0||fv[1]!==0||fv[2]<0||fv[2]>500||fv[3]<0||fv[3]>5000)return null;
  }else{
   if(fv.some((value,index)=>Math.abs(value)>(index===3?20000:5000))||fv[1]!==0)
    return null;
   if(['positive','enchantment'].includes(spec.kind)&&[fv[0],fv[2],fv[3]].some(value=>value<0))
    return null;
   if(spec.kind==='holy'&&(fv[0]<0||fv[2]!==0||fv[3]<0))return null;
   if(spec.kind==='barrier'&&(fv[0]!==0||fv[2]>0||fv[3]>0))return null;
   if(ep==='EP_ELEMENT_DAMAGE_SCALE'&&fv[0]!==0)return null;
  }
  values[ep]=fv;
 }
 if(spec.kind==='encouragement'&&!Object.values(values).every(value=>
  JSON.stringify(value)===JSON.stringify(values.EP_STRENGTH_CONST)))return null;
 return {id,record,requirements:record.reqs,values};
}
function priestSourceAvailability({skillCatalog=null,classCatalog=null}={}){
 const branches=['blessing','hymn','exorcism','benevolence'];
 const caster=ownedAllyCaster(classCatalog,'ENCHANTER',
  Object.fromEntries(branches.map(branch=>[branch,0])));
 const classCaps=caster?Object.fromEntries(branches.map(branch=>
  [branch,caster.branchCaps[branch]])):null;
 const result={casterClass:'ENCHANTER',valid:!!caster,classCaps,skills:{},requirements:{}};
 for(const key of Object.keys(priestSourceContracts)){
  const source=priestBuffSource(skillCatalog,Number(key));
  const available=!!(caster&&source&&source.record.classes.ENCHANTER===1&&
   source.requirements.every(req=>classCaps[req.branch]>=req.amount));
  result.skills[key]=available;
  result.requirements[key]=available?source.requirements.map(req=>({...req})):[];
 }
 return result;
}
function priestCastPreviews({spi,blessing,hymn,exorcism=26,skills=null}={}){
 const result={gratia:null,lapisMedio:null,encouragement:null,
  groupBarrier:null,holyWeapon:null,minstrel:null,sage:null,sageCooldownDelta:null,
  peaceful:null,enchantAuraRate:null,enchantAuraFlat:null,
  enchantElementRate:null,holyEnhanced:null,verified:false};
 if(![spi,blessing,hymn,exorcism].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=500)||
  !skills||typeof skills!=='object')return result;

 // Read the current OS coefficient vector; the Remaked floor stages below
 // remain a model. Unknown level/extra-effect dependencies fail closed.
 const modelFv=(id,ep)=>priestBuffSource(skills,id)?.values[ep]??null;
 const staged=(fv,attribute,mastery)=>fv[3]+
  Math.floor(attribute*fv[0]/100)+Math.floor(mastery*fv[2]/100);
 const gratiaFv=modelFv(320007001,'EP_ATTACKINTERVAL_SCALE');
 if(gratiaFv)result.gratia=staged(gratiaFv,spi,blessing);
 const lapisFv=modelFv(320008001,'EP_ARMORCLASS_CONST');
 if(lapisFv)result.lapisMedio=staged(lapisFv,spi,blessing);
 result.encouragement=encouragementSourceMagnitude(blessing,skills);
 const barrierFv=modelFv(320003001,'EP_ONDAMAGE_FIN_DAMAGE_SCALE');
 if(barrierFv)
  // Floor magnitude BEFORE applying a minus; floor(negative) is different.
  result.groupBarrier=barrierFv[3]-Math.floor(blessing*(-barrierFv[2])/100);
 const holyFv=modelFv(330051001,'EP_AURAHOLY_CONSTANT');
 if(exorcism>=26&&holyFv)
  result.holyWeapon=holyFv[3]+Math.floor(spi*holyFv[0]/100);
 // OS Enchantment is THREE independent caster-driven vectors. The current
 // published aura stage uses base+flat+trunc(base×rate/100).
 // The resulting combination remains a labeled source-derived model.
 // One linked skill, three independently signed target effects.
 // All three must remain a recognized source structure before displaying or
 // applying any Enchantment result: partial replay would invent a mixed buff.
 const enchantValues=priestBuffSource(skills,320011001)?.values;
 if(enchantValues){
  const rate=enchantValues.EP_AURADAMAGE_SCALE;
  const flat=enchantValues.EP_AURADAMAGE_CONST;
  const element=enchantValues.EP_ELEMENT_DAMAGE_SCALE;
  result.enchantAuraRate=staged(rate,spi,blessing);
  result.enchantAuraFlat=staged(flat,spi,blessing);
  result.enchantElementRate=element[3]+Math.floor(blessing*element[2]/100);
  if(Number.isFinite(result.holyWeapon))
   result.holyEnhanced=auraMagnitude(result.holyWeapon,
    result.enchantAuraFlat,result.enchantAuraRate)?.known??null;
 }
 // Song roots and intermediate executions must still pass their exact
 // source graph. The final FV1 coefficients are read from current OS instead
 // of repeating old Remaked numbers, preserving independent floor stages.
 const songRecipientFv=(rootId,ep)=>{
  if(rootId!==340003001)return modelFv(rootId,ep);
  const spec=songChains.find(x=>x.id===rootId);
  if(!spec||!songSourceMatches(skills,spec))return null;
  return skills[String(spec.last)].funcs.find(f=>f.ep===ep&&f.dir==='TARGET')?.fv1??null;
 };
 const peacefulFv=songRecipientFv(340003001,'EP_DAMAGE_CLEAR');
 if(peacefulFv)result.peaceful=staged(peacefulFv,spi,hymn);
 const minstrelFv=songRecipientFv(340001001,'EP_TOHIT_CONST');
 if(minstrelFv)result.minstrel=staged(minstrelFv,spi,hymn);
 const sageFv=songRecipientFv(340004001,'EP_ELEMENT_DAMAGE_SCALE');
 if(sageFv)result.sage=staged(sageFv,spi,hymn);
 // This signed index is a theoretical recipient-side cooldown coefficient,
 // not verified server seconds or proven stacking behavior.
 const cooldownFv=songRecipientFv(340004001,'EP_SKILL_BENCH_FIN');
 if(cooldownFv)result.sageCooldownDelta=cooldownFv[3]-
  Math.floor(spi*(-cooldownFv[0])/100)-
  Math.floor(hymn*(-cooldownFv[2])/100);
 return result;
}
// Owned source fields complement the existing three-stage action matcher.
// Caster/profile rules stay outside this shared source-graph check.
function ownedSongSource(skillCatalog,spec){
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 if(!object(skillCatalog)||!spec)return null;
 const requirements=Object.entries(spec.requirements);
 const vector=value=>Array.isArray(value)&&value.length===4&&
  [0,1,2,3].every(index=>Object.hasOwn(value,index)&&Number.isSafeInteger(value[index]));
 for(const [id,type,learnable] of [[spec.id,'TOGGLE',true],
  [spec.middle,'SPHERE',false],[spec.last,'ALLY',false]]){
  if(!Object.hasOwn(skillCatalog,String(id)))return null;
  const record=skillCatalog[String(id)];
  const identity={id,skillType:type,learnable,branch:'hymn',branchRaw:'PRAYER_GOSPELL',
   reqLevel:learnable?spec.requirements.hymn:0,charLevel:0,isLevelBased:!learnable,
   prereq:null,powerStat:'SPI',weaponUse:null,damage:null};
  if(!object(record)||!Object.entries(identity).every(([key,value])=>
    Object.hasOwn(record,key)&&record[key]===value)||
   !['classes','reqs','funcs'].every(key=>Object.hasOwn(record,key))||
   !object(record.classes)||
   (learnable?!ownedAllyCasterClasses(record,id):Object.keys(record.classes).length!==0)||
   !Array.isArray(record.reqs)||record.reqs.length!==(learnable?requirements.length:0))
   return null;
  if(learnable&&!requirements.every(([branch,amount],index)=>{
   if(!Object.hasOwn(record.reqs,index))return false;
   const req=record.reqs[index];
   return object(req)&&Object.keys(req).sort().join(',')==='amount,branch'&&
    req.branch===branch&&req.amount===amount;
  }))return null;
  // The graph matcher owns exact action/channel semantics and permits the
  // confirmed current/archived CASTER variant. These ownership/density checks
  // prevent inherited or sparse records from satisfying its array callbacks.
  if(!Array.isArray(record.funcs)||!Array.from(record.funcs.keys()).every(index=>{
   if(!Object.hasOwn(record.funcs,index))return false;
   const effect=record.funcs[index];
   return object(effect)&&Object.keys(effect).sort().join(',')==='dir,ep,fv1,fv2'&&
    vector(effect.fv1)&&vector(effect.fv2);
  }))return null;
 }
 if(!songSourceMatches(skillCatalog,spec))return null;
 const record=skillCatalog[String(spec.id)];
 return {id:spec.id,record,requirements:record.reqs,values:Object.fromEntries(
  skillCatalog[String(spec.last)].funcs.map(effect=>[effect.ep,effect.fv1]))};
}
// An independent CLERIC ally may give Peace Song to any recipient,
// irrespective of the current hero's class or the chosen ENCHANTER priest.
// Healing 61 is a fixed acquisition gate; it does not amplify the spell.
// Only SPR and Hymn enter the preserved current-OS coefficient formula.
function alliedPeaceSongSource({skillCatalog,classCatalog}){
 const cleric=ownedAllyCaster(classCatalog,'CLERIC',{benevolence:61,hymn:30});
 if(!cleric)return null;
 const source=ownedSongSource(skillCatalog,songChains.find(row=>row.id===340003001));
 if(!source)return null;
 return {id:source.id,record:source.record,fv1:source.values.EP_DAMAGE_CLEAR,
  casterClass:'CLERIC',minimumHymn:30,maximumHymn:cleric.branchCaps.hymn,requiredHealing:61};
}
function alliedPeaceSongPreview({spi,hymn,skills=null,classes=null}={}){
 const source=alliedBuffSource({id:340003001,skillCatalog:skills,classCatalog:classes});
 if(!source||
  !Number.isSafeInteger(spi)||spi<0||spi>500||
  !Number.isSafeInteger(hymn)||hymn<source.minimumHymn||hymn>source.maximumHymn)
  return null;
 const value=priestCastPreviews({spi,blessing:0,hymn,exorcism:26,skills}).peaceful;
 return Number.isSafeInteger(value)?{
  id:340003001,value,spi,hymn,minimumHymn:30,
  maximumHymn:source.maximumHymn,requiredHealing:source.requiredHealing,
  casterClass:'CLERIC',model:'current OS + Remaked floor'
 }:null;
}
function legacyBuffPreview({spi,blessing=0,hymn=0,alchemy=0}={}){
 if(![spi,blessing,hymn,alchemy].every(n=>Number.isInteger(n)&&n>=0))return null;
 const quotient=(value,parts)=>Math.floor(value/(100/parts));
 const next=(step,parts)=>Math.ceil((step+1)*(100/parts));
 const gratiaStep=quotient(spi,6),lapisSpirit=quotient(spi,3),
  lapisBlessing=quotient(blessing,4),
  holyStep=quotient(spi,6),gloomStep=quotient(spi,8),
  enchantSpirit4=spi>=101?4:quotient(spi,4),
  enchantSpirit5=quotient(spi,5),
  minstrelSpirit=quotient(spi,13),minstrelHymn=quotient(hymn,13),
  sageSpirit=quotient(spi,8),sageHymn=quotient(hymn,8);
 return {
  gratia:{value:5+Math.floor(gratiaStep*1.9),nextSpi:next(gratiaStep,6)},
  lapisMedio:{value:5+lapisSpirit+lapisBlessing,nextSpi:next(lapisSpirit,3)},
  encouragement:{value:Math.floor(blessing/10)},
  groupBarrier:{value:-(10+Math.floor(blessing/5))},
  holyWeapon:{value:holyStep,nextSpi:next(holyStep,6)},
  gloomyEffect:{value:gloomStep,nextSpi:next(gloomStep,8)},
  enchantEnhance:{value:10+Math.floor(blessing/5)},
  enchantMagic:{value:enchantSpirit4+enchantSpirit5,
   nextSpi:Math.min(next(enchantSpirit4,4),next(enchantSpirit5,5))},
  minstrelSong:{value:5+minstrelSpirit+minstrelHymn,
   nextSpi:next(minstrelSpirit,13)},
  sageSong:{value:sageSpirit+sageHymn,nextSpi:next(sageSpirit,8)},
  toxify:{value:quotient(alchemy,5)},
  toxicAura:{value:quotient(alchemy,15)}
 };
}
function gemstonePreview(loadouts=[],magicPlus=null){
 if(!Array.isArray(loadouts))return null;
 const results=[],uncertain=[];
 const physicalSlots=new Set(['weapon','shield','head','body','gloves','legs','feet']);
 const names={fire:'Огонь',ice:'Лёд',lightning:'Молния',poison:'Яд',
  light:'Свет',dark:'Тьма',rainbow:'Радуга'};
 for(const entry of loadouts){
  if(!entry||!physicalSlots.has(entry.slot)||!entry.gem)continue;
  const {slot,grade,gem}=entry;
  if(!Number.isInteger(grade)||grade<0||grade>10||
   !['physical','magical'].includes(gem.type)||
   !legacyGemElements.includes(gem.element))continue;
  if(!grade)continue;
  const item={slot,grade,itemId:entry.itemId,type:slot==='weapon'?gem.type:'physical',element:gem.element,
   name:names[gem.element],aura:0,magic:0,resistance:{},statusChance:0};
  if(gem.element==='rainbow'){
   uncertain.push({itemId:entry.itemId,slot,reason:'Особый радужный самоцвет зависит от списка уникального оружия'});
   continue;
  }
  if(slot==='weapon'){
   if(gem.type==='physical'){
    const aura=physicalWeaponGemAura(gem.element,grade);
    if(aura===null)continue;
    item.aura=aura;
    // Legacy equip.js: status infliction grade on physical fire / ice / poison.
    if(['fire','ice','poison'].includes(gem.element))item.statusChance=grade;
   }else{
    // Published wt returns the matching element's percentage from the same
    // confirmed table already used by the general MATK refinement preview.
    // Require the source row; neither the legacy percentage nor zero is a
    // fallback. Validate both columns, but never apply the separate flat.
    if(!magicPlus||typeof magicPlus!=='object'||Array.isArray(magicPlus)||
     !Object.hasOwn(magicPlus,String(grade)))continue;
    const tier=magicPlus[String(grade)];
    if(!tier||typeof tier!=='object'||Array.isArray(tier)||
     !['ratio','flat'].every(key=>Object.hasOwn(tier,key)&&
      boundedMetric(tier[key])&&tier[key]>=0))continue;
    item.magic=tier.ratio;
   }
  }else if(gem.element==='light'){
   const amount=Math.floor(grade/2);
   item.resistance={fire:amount,ice:amount,lightning:amount};
  }else if(gem.element==='dark')item.resistance={charm:grade};
  else item.resistance={[gem.element]:grade};
  results.push(item);
 }
 const resistance={},auras={},magic={},status={},unsafeMagic=new Set();
 for(const row of results){
  for(const [key,value] of Object.entries(row.resistance))
   resistance[key]=(resistance[key]||0)+value;
  if(row.aura)auras[row.element]=(auras[row.element]||0)+row.aura;
  if(row.magic&&!unsafeMagic.has(row.element)){
   const total=(magic[row.element]||0)+row.magic;
   if(boundedMetric(total))magic[row.element]=total;
   else{delete magic[row.element];unsafeMagic.add(row.element);}
  }
  if(row.statusChance)status[row.element]=(status[row.element]||0)+row.statusChance;
 }
 return {items:results,uncertain,auras,magic,resistance,status,verified:false,
  source:'Current published calculator: physical weapon gem base and magical weapon gem ratio; Remaked legacy armor and status models',
  excluded:['final target-hit damage and resistance',
   'current armor and status behavior','magical gem flat and final spell behavior',
   'special rainbow weapon exceptions',
   'gem-dependent Soul passives','conditional procs and damage conversion']};
}

// Remaked Calc('MATKFire'...'MATKDark'): element-specific bonuses are
// independent of the global elemental weapon/staff rate. Honor titles are
// exclusive, so exactly one source-specific +5 can be in this preview.
function elementalMagicPreview({honorTitle=0}={}){
 const title=honorTitles[honorTitle]?.effects;
 if(!title)return null;
 return {fire:title.fireMagic||0,ice:title.iceMagic||0,
  lightning:title.lightningMagic||0,poison:0,light:0,dark:0};
}
// Two explicit source descriptions support the fire-magic Forth channel.
// Dagger 1862 requires Fire +7; Runic Pants 13034 give a bonus per two
// enhancement levels, without a gemstone condition. Keep both separate from
// generic MATK, gem magic and Honor: server stacking remains unverified.
function elementalRefinementPreview({records=[],itemForth=null,gemSelections=[]}={}){
 const entries=[],seen=new Set();
 if(!Array.isArray(records)||!Array.isArray(gemSelections)||
  !itemForth||typeof itemForth!=='object')return {entries,verified:false};
 for(const [source,item,grade] of equippedTuples(records)){
  const dagger=item?.id===1862&&item.slot==='weapon';
  const pants=item?.id===13034&&item.slot==='legs';
  if((!dagger&&!pants)||source!=='item:'+item.id||
   !Number.isInteger(grade)||grade<(dagger?7:2)||grade>10||seen.has(item.id))continue;
  if(dagger&&!matchingElementGem(gemSelections,'weapon',item.id,grade,'fire'))continue;
  const gradeEffects=forthSnapshotAtGrade(itemForth,item.id,grade);
  if(!Array.isArray(gradeEffects))continue;
  const matches=gradeEffects.filter(e=>e?.func==='EP_ELEMENT_DAMAGE_SCALE_FIRE');
  if(matches.length!==1||!boundedMetric(matches[0].a)||
   matches[0].a<0||matches[0].b!==0)continue;
  seen.add(item.id);
  entries.push({itemId:item.id,source:'itemForth.json',grade,
   element:'fire',rate:matches[0].a,gemElement:dagger?'fire':null,
   verified:false});
 }
 return {entries,verified:false,
  excluded:['final fire magic attack stacking','Phoenix proc trigger and damage',
   'current server gemstone type restrictions']};
}

// Current published aura stage truncates the combined percentage channel
// before adding the independent flat. No spread, target or minimum-hit clamp.
// Guard every integer intermediate before any signed later compensation.
function auraMagnitude(base,flat,rate){
 if(![base,flat,rate].every(Number.isSafeInteger))return null;
 const numerator=base*rate,first=base+flat;
 if(!Number.isSafeInteger(numerator)||!Number.isSafeInteger(first))return null;
 const percent=Math.trunc(numerator/100);
 // The primary stage adds its percentage before flat. Preserve both safe
 // additive orders: a later signed flat must not hide primary precision loss.
 if(!Number.isSafeInteger(base+percent))return null;
 const known=first+percent;
 return Number.isSafeInteger(known)?{percent,known}:null;
}
// The executed Remaked aura branch assembles elemental bases (gem + Holy)
// before applying shared flat and percentage channels. Equipment and the
// selected, source-checked Enchantment contribute to those same channels.
// Current physical gem bases and percentage truncation feed that pooled
// composition; external caster stages remain independently source-gated.
// This is not a final damage packet against a target.
function auraDamagePreview({gemstones=null,records=[],itemForth=null,
 holyWeapon=0,enchantment=null}={}){
 const extras=secondaryEffectsPreview({records,itemForth});
 if(!extras||!gemstones||!gemstones.auras||
  typeof gemstones.auras!=='object'||Array.isArray(gemstones.auras))return null;
 const holy=Number.isSafeInteger(holyWeapon)&&holyWeapon>0?holyWeapon:0;
 const enhance=enchantment&&typeof enchantment==='object'&&
  !Array.isArray(enchantment)&&['flat','rate'].every(key=>
   Number.isSafeInteger(enchantment[key])&&enchantment[key]>=0)?enchantment:null;
 const names=['fire','ice','lightning','poison','light','dark'],elements={};
 for(const element of names){
  const raw=gemstones.auras[element];
  // Preserve genuine neighboring auras, but never manufacture a weapon
  // source magnitude from a numeric-looking string or array. A separately
  // source-validated Holy aura can still exist without a valid light gem.
  const base=Number.isSafeInteger(raw)?raw:0;
  const priestHoly=element==='light'?holy:0;
  const combinedBase=base+priestHoly;
  if(!Number.isSafeInteger(combinedBase)||combinedBase===0)continue;
  const flat=extras.auraFlat;
  const equipment=auraMagnitude(combinedBase,flat,extras.auraPercent);
  if(!equipment)continue;
  const entry={base,flat,...equipment};
  if(priestHoly)entry.priestHoly=priestHoly;
  if(enhance&&combinedBase>0){
   // Calculate the final pooled channels, not a percent of the already
   // enhanced equipment result. The latter scaled flat bonuses twice.
   const total=auraMagnitude(combinedBase,flat+enhance.flat,
    extras.auraPercent+enhance.rate);
   if(!total)continue;
   const bonus=total.known-equipment.known;
   if(!Number.isSafeInteger(bonus))continue;
   Object.assign(entry,{priestEnhanceFlat:enhance.flat,
    priestEnhanceRate:enhance.rate,priestEnhanceBonus:bonus,
    known:total.known,modeled:true});
  }
  elements[element]=entry;
 }
 return {elements,sharedFlat:extras.auraFlat,rate:extras.auraPercent,
  source:'Current published base/percentage aura stage; source-gated external aura composition',
  verified:false};
}
function mountedReleasePreview({jobKey,ridingMastery=0,honorTitle=0}={}){
 // Remaked js/calc.js:555–566, Calc('RelHorse').
 if(typeof jobKey!=='string'||!Number.isInteger(ridingMastery)||ridingMastery<0||
  !Number.isInteger(honorTitle)||honorTitle<0||honorTitle>=honorTitles.length)return null;
 const jobBase=jobKey==='DRAGOON'||jobKey==='PALADIN'?50:
  jobKey==='PREDATOR'?30:jobKey==='CALAMITY'?40:10;
 const honor=honorTitle===7?10:0;
 return {known:jobBase+ridingMastery+honor,jobBase,mastery:ridingMastery,honor,
  verified:false,source:"Remaked js/calc.js:555–566"};
}
// Persisted stat allocations are added points, never a JS coercion target.
// Keep missing legacy values and canonical decimal text compatible without
// granting points for booleans, arrays, exponent/hex notation or fractions.
function statAllocationValue(raw){
 if(raw==null||(typeof raw==='string'&&!raw.trim()))return 0;
 if(Number.isSafeInteger(raw))return raw>=0?raw:null;
 if(typeof raw!=='string'||!/^(?:0|[1-9][0-9]*)$/.test(raw.trim()))return null;
 const value=Number(raw.trim());
 return Number.isSafeInteger(value)?value:null;
}
function base({classData,raceData,jobData,allocation,level,records=[],itemForth=null,
 consumableItems=null,
 unisonCatalog=null,supplementalFlat={},supplementalSource=null,
 enhancements={},attributeBuffs={},potionContext={},combatContext={},gemSelections=[]}={}){
 if(!classData||!raceData||!jobData||!Number.isInteger(level)||level<1||level>plannerMaxLevel())return null;
 // Optional build inputs may be null or corrupt in older saved snapshots.
 // Normalize locally; never mutate the original persisted build object.
 const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 if(allocation!=null&&!plain(allocation))return null;
 if(!plain(attributeBuffs))attributeBuffs={};
 if(!plain(combatContext))combatContext={};
 if(!plain(supplementalFlat))supplementalFlat={};
 if(!Array.isArray(gemSelections))gemSelections=[];
 const selectedResistanceIds=Array.isArray(attributeBuffs.resistanceSkillIds)?
  attributeBuffs.resistanceSkillIds:[];
 const selectedRemakedIds=Array.isArray(attributeBuffs.remakedSkillIds)?
  attributeBuffs.remakedSkillIds:[];
 // Older or partially restored builds may supply a null/non-array gear list.
 // Normalize only the outer container; preserve each valid tuple unchanged.
 const equippedRecords=Array.isArray(records)?records:[];
 const unison=unisonPreview({records:equippedRecords,catalog:unisonCatalog});
 const combinedRecords=[...equippedRecords,...unison.supplemental];
 itemForth=equippedElementForth(itemForth,equippedRecords,gemSelections);
 const effects=gatherEffects(combinedRecords,itemForth),basic={},stats={},extra=attributeBuffBonus(attributeBuffs,combatContext);
 if(!extra)return null;
 // Boolean, null and array values in a partially restored build must not
 // silently become 0, 1 or 7 through Number() coercion.
 const safeNumeric=value=>{
  if((typeof value!=='number'&&typeof value!=='string')||
   (typeof value==='string'&&!value.trim()))return NaN;
  return Number(value);
 };
 for(const key of keys){
  const race=safeNumeric(raceData[key]),job=safeNumeric(jobData[key]);
  const spent=statAllocationValue(allocation?.[key]);
  if(!Number.isSafeInteger(race)||!Number.isSafeInteger(job)||
   !Number.isSafeInteger(spent)||spent<0)return null;
  const rawSupplement=supplementalFlat[key];
  const parsedSupplement=rawSupplement==null?0:safeNumeric(rawSupplement);
  // Invalid supplements remain non-applied, as with legacy saved builds.
  const added=Number.isSafeInteger(parsedSupplement)?parsedSupplement:0;
  basic[key]=race+job+spent;
  stats[key]=effectiveAbility(basic[key],effects.flat[key]+extra.flat[key]+added,0);
  if(!Number.isSafeInteger(basic[key])||
   !Number.isSafeInteger(stats[key]))return null;
 }
 const rawHp=classData.hp,rawMp=classData.mp;
 const hpFormula=classBaseComponents(rawHp,level,stats.vit,'vit');
 const mpFormula=classBaseComponents(rawMp,level,stats.spi,'spi');
 const hpBase=hpFormula?.base??null,mpBase=mpFormula?.base??null;
 if(hpBase===null||mpBase===null)return null;
 const hpBonus=bonusFor('hp',hpBase,effects,enhancements);
 const mpBonus=bonusFor('mp',mpBase,effects,enhancements);
 if(!hpBonus||!mpBonus)return null;
 const potion=potionRecovery({vit:stats.vit,records:combinedRecords,honorTitle:extra.honor.id,
  level,itemForth,...potionContext,runeJoEun:false,
  skillCatalog:combatContext.skillCatalog});
 // Saved pre-670 Divine Blessing resistance selections remain valid.
 // Consolidate its single effect under Allied Buffs without double counting.
 const oldDivineBlessing=selectedResistanceIds.includes(330004001);
 const mergedBuffIds=new Set(selectedRemakedIds);
 if(oldDivineBlessing)mergedBuffIds.add(330004001);
 const resistanceSkills=resistanceSkillPreview({
  skillCatalog:combatContext.skillCatalog,
  selected:root.PandoraRemakedBuffs?.applied?
   selectedResistanceIds.filter(id=>id!==330004001):
   selectedResistanceIds
 });
 const resistanceBonuses={...effects.bonuses};
 const groupBuffs=root.PandoraRemakedBuffs?.applied({
  selected:[...mergedBuffIds],skills:combatContext.skillCatalog,
  jobKey:combatContext.jobKey,level,weapon:combatContext.weapon,
  branchMasteries:combatContext.branchMasteries,
  classCatalog:combatContext.allyClasses})||{};
 if(groupBuffs.providence)
  resistanceBonuses.magic=(Number(resistanceBonuses.magic)||0)+groupBuffs.providence.magic;
 for(const [key,value] of Object.entries(resistanceSkills.bonuses))
  resistanceBonuses[key]=(resistanceBonuses[key]||0)+value;
 const resistances=resistancePreview({stats,bonuses:resistanceBonuses,
  honorTitle:extra.honor.id,racialPassiveId:potionContext?.racialPassiveId,
  jobKey:combatContext.jobKey,wardingMastery:combatContext.wardingMastery,
  wardingCap:classData.branchCaps?.warding,skillCatalog:combatContext.skillCatalog});
 const regeneration=regenerationPreview({stats,guild:attributeBuffs});
 const gemstones=gemstonePreview(gemSelections,combatContext.magicPlus);
 const otherEquipment=secondaryEffectsPreview({records:combinedRecords,itemForth});
 const targetResistance=targetResistancePreview({records:combinedRecords,itemForth});
 const rawProcPreview=conditionalProcPreview({records:combinedRecords,itemForth,skills:combatContext.skillCatalog});
 const experienceBonus=experienceBonusPreview({records:combinedRecords,itemForth});
 // Guild passives are selected together at a guild level, not just displayed
 // as a reference. Their mitigation and EXP effects are independent of HP/MP.
 const rawGuildLevel=guildRank(attributeBuffs?.guildLevel??0);
 const guildLevel=rawGuildLevel!==null&&rawGuildLevel>=0&&
  rawGuildLevel<=12?rawGuildLevel:0;
 const guildPassives=guildPassiveAtLevel(guildLevel);
 // Manual mode lets players choose every passive independently. Use the
 // published OS guild-skill ranks; automatic mode uses the Remaked unlocks.
 const guildManualRate=(key,values)=>{
  const rank=guildRank(attributeBuffs?.[key]??0);
  return rank!==null&&rank>=0&&rank<values.length?values[rank]:0;
 };
 const guildPhysical=guildLevel>0?(guildPassives?.physicalReduction||0):
  guildManualRate('guildPhysicalReduction',[0,3,6,10]);
 const guildMagical=guildLevel>0?(guildPassives?.magicReduction||0):
  guildManualRate('guildMagicReduction',[0,3,6,10]);
 const guildExperience=guildLevel>0?(guildPassives?.experience||0):
  guildManualRate('guildExperience',[0,2,3,4,5,6,7,8,10]);
 if(resistances){
  resistances.mitigation.physical-=guildPhysical;
  resistances.mitigation.magic-=guildMagical;
 }
 if(guildExperience>0&&experienceBonus)
  experienceBonus.entries.push({source:'Гильдия · Опыт',
   percent:guildExperience});
 const battleMapCloaks=battleMapCloakPreview({
  records:combinedRecords,itemForth,skills:combatContext.skillCatalog
 });
 const specialEquipment=specialEquipmentPreview({records:combinedRecords,itemForth});
 const procPreview=deduplicateProcDescriptions(rawProcPreview,specialEquipment);
 if(otherEquipment&&resistances){
  resistances.mitigation.physical+=otherEquipment.incomingPhysicalPercent;
  resistances.mitigation.magic+=otherEquipment.incomingMagicPercent;
  resistances.mitigation.physicalFlat=otherEquipment.incomingPhysicalFlat;
  resistances.incomingDebuffDurationReduction=
   otherEquipment.incomingDebuffDurationReduction;
  resistances.physicalReflection=otherEquipment.physicalReflection;
  resistances.damageNegation=otherEquipment.damageNegation;
 }
 if(otherEquipment&&regeneration){
  regeneration.mp.equipment=otherEquipment.manaRecoverySpeed;
  regeneration.mp.total+=otherEquipment.manaRecoverySpeed;
 }
 // This selected PARTY_ALL skill increases the recovery-speed index, not the
 // quantity of MP restored per tick. Keep equipment and ally sources separate.
 if(regeneration&&groupBuffs.blessedRepose){
  regeneration.mp.allyBuff=groupBuffs.blessedRepose.manaRecoverySpeed;
  regeneration.mp.total+=groupBuffs.blessedRepose.manaRecoverySpeed;
 }
 // Rapin EP_HEAL_TIME_SCALE modifies MP recovery SPEED index, not
 // MP gained per tick. The production OS value is source-validated.
 if(regeneration&&potionContext?.racialPassiveId===900060002){
  const hasSource=combatContext.skillCatalog!==null&&
   typeof combatContext.skillCatalog==='object';
  const amount=hasSource?(racialCombatSourcePreview({
   racialPassiveId:900060002,skillCatalog:combatContext.skillCatalog
  })?.amount??0):18;
  if(amount){
   regeneration.mp.racial=amount;
   regeneration.mp.total+=amount;
  }
 }
 // Armor gemstone resistances have an exact Remaked rule. Apply these to the
 // displayed elemental defense totals once; aura and spell damage stay
 // independent from physical attack and require no invented damage formula.
 if(resistances&&gemstones){
  for(const [key,amount] of Object.entries(gemstones.resistance))
   resistances.elements[key]=(resistances.elements[key]||0)+amount;
  resistances.gemstones={...gemstones.resistance};
 }
 const racialEffects=racialUtilityPreview({
  racialPassiveId:potionContext?.racialPassiveId,
  skillCatalog:combatContext.skillCatalog
 });
 const attackRange=attackRangePreview({records:combinedRecords,itemForth,
  weapon:combatContext.weapon,racialEffects});
 const skillAttackRange=skillAttackRangePreview({
  skillCatalog:combatContext.skillCatalog,jobKey:combatContext.jobKey,
  level,branchMasteries:combatContext.branchMasteries,
  branchCaps:classData.branchCaps,weapon:combatContext.weapon
 });
 const elementalMagic=elementalMagicPreview({honorTitle:extra.honor.id});
 const elementalRefinement=elementalRefinementPreview({
  records:combinedRecords,itemForth,gemSelections
 });
 const mountedRelease=mountedReleasePreview({jobKey:combatContext.jobKey,
  ridingMastery:combatContext.ridingMastery??0,honorTitle:extra.honor.id});
 const priest=combatContext.externalPriest;
 const priestActive=priest?.enabled===true;
 const {valid:priestValid,canCast:priestCanCast}=
  externalPriestAvailability(priest,combatContext.skillCatalog,combatContext);
 const priestCast=priestCastPreviews({
  spi:priest?.spi,blessing:priest?.blessing,hymn:priest?.hymn,
  exorcism:priest?.exorcism??26,skills:combatContext.skillCatalog
 });
 // The Book consumes this serializable gate, not a second caps validator.
 // Availability is independent of the user's saved per-skill selection.
 const priestAvailability={valid:priestValid,skills:Object.fromEntries([
  [320012001,['encouragement']],[320007001,['gratia']],[320008001,['lapisMedio']],
  [320003001,['groupBarrier']],[330051001,['holyWeapon']],
  [320011001,['enchantAuraRate','enchantAuraFlat','enchantElementRate']],
  [340001001,['minstrel']],[340004001,['sage','sageCooldownDelta']]
 ].map(([id,fields])=>[id,priestCanCast(id)&&
  fields.every(field=>Number.isFinite(priestCast[field]))]))};
 const legacyBuffs=legacyBuffPreview({
  spi:priestValid?priest.spi:stats.spi,
  blessing:priestValid?priest.blessing:combatContext.legacyBuffMasteries?.blessing??0,
  hymn:priestValid?priest.hymn:combatContext.legacyBuffMasteries?.hymn??0,
  alchemy:combatContext.legacyBuffMasteries?.alchemy??0
 })||legacyBuffPreview({spi:0});
 const songSkills=songSkillPreview({skillCatalog:combatContext.skillCatalog,
  jobKey:combatContext.jobKey,level,
  branchMasteries:combatContext.branchMasteries,
  branchCaps:classData.branchCaps});
 const coverage=effectCoverage({records:combinedRecords,itemForth});
 const recoveryAmount=recoveryAmountPreview({maxHp:hpBase+hpBonus.total,
  maxMp:mpBase+mpBonus.total,stats});
 const healingSkill=healingSkillPreview({honorTitle:extra.honor.id,records:combinedRecords,itemForth});
 const healingSpells=healingSkill?healingSpellsPreview({
  level,int:stats.int,spi:stats.spi,
  benevolence:combatContext.benevolenceMastery??0,
  jobKey:combatContext.jobKey,healingPercent:healingSkill.percent,
  benevolenceCap:classData.branchCaps?.benevolence??null,
  skillCatalog:combatContext.skillCatalog
 }):null;
 const statusCures=statusCurePreview({items:consumableItems,skills:combatContext.skillCatalog});
 const harmfulConsumables=harmfulConsumablePreview({items:consumableItems});
 const consumableSkills=consumableSkillPreview({
  items:consumableItems,skills:combatContext.skillCatalog
 });
 const consumableRecovery=consumableRecoveryPreview({
  items:consumableItems,maxHp:hpBase+hpBonus.total,
  maxMp:mpBase+mpBonus.total,potionRate:potion?.percent??null,
  applyHpPotionBonus:attributeBuffs?.potionEffectsEnabled===true
 });
 const periodicRecovery=periodicRecoveryPreview({
  level,spi:stats.spi,benevolence:combatContext.benevolenceMastery??0,
  jobKey:combatContext.jobKey,skillCatalog:combatContext.skillCatalog,
  benevolenceCap:classData.branchCaps?.benevolence??null
 });
 // This is an INDEPENDENT pulse applied by a hypothetical allied caster.
 // Keep it outside standing MP recovery and never reuse recipient level.
 const allyNaturalRecovery=selectedRemakedIds.includes(330005001)?
  alliedNaturalRecoveryPreview({
   skillCatalog:combatContext.skillCatalog,
   classCatalog:combatContext.allyClasses,
   casterLevel:attributeBuffs.allyNaturalLevel===undefined?
     45:attributeBuffs.allyNaturalLevel
  }):null;
 // Historic allied-healing fields no longer apply to the built character.
 // Own Regeneration and Restoration are shown in Skill Effects only.
 const allyHealing={regeneration:null,restoration:null};
 // OS skill 320007001 requires Blessing 8; 320008001 requires Blessing 12.
 // A previously selected checkbox must not bypass these requirements.
 // Current OS spell-effect records carry a new constant term relative to
 // historic Remaked. Keep its floor-by-stat structure, but use the OS source
 // parameters instead of hardcoding the historical +5 or +0 offsets.
 // Active songs must use the SAME current-OS-source-gated values as the
 // priest skill rows; a syntactically valid but different effect vector must
 // not become an unintended attack-speed, accuracy or magic-damage bonus.
 const chosenPriestSong=new Set(selectedRemakedIds);
 // The two current OS coefficients extend the original Remaked step formula:
 // barrier EP_ONDAMAGE_FIN_DAMAGE_SCALE [0,0,-20,-10] and holy aura
 // EP_AURAHOLY_CONSTANT [6,0,0,2]. Only the receiving hero's explicitly
 // selected external-priest buff is applied, never all available spells.
 // The selected buff and the Hero Book MUST use the same OS FV1 replay.
 // Old independent fixed-vector guards made valid source updates disagree.
 const gratiaPreview=priestCanCast(320007001)&&
  Number.isSafeInteger(priestCast.gratia)?priestCast.gratia:null;
 const groupBarrier=priestCanCast(320003001)&&
  chosenPriestSong.has(320003001)&&
  Number.isSafeInteger(priestCast.groupBarrier)?priestCast.groupBarrier:0;
 const holyWeapon=priestCanCast(330051001)&&combatContext.weapon&&
  chosenPriestSong.has(330051001)&&
  Number.isSafeInteger(priestCast.holyWeapon)?
  priestCast.holyWeapon:0;
 const priestEnchantment=priestCanCast(320011001)&&
  chosenPriestSong.has(320011001)&&
  Number.isFinite(priestCast.enchantAuraRate)&&
  Number.isFinite(priestCast.enchantAuraFlat)&&
  Number.isFinite(priestCast.enchantElementRate)?{
   rate:priestCast.enchantAuraRate,
   flat:priestCast.enchantAuraFlat,
   magicRate:priestCast.enchantElementRate,
   verified:false,model:'Remaked aura stages with current OS effect coefficients'
  }:null;
 const auraDamage=auraDamagePreview({gemstones,records:combinedRecords,
  itemForth,holyWeapon,
  enchantment:combatContext.weapon?priestEnchantment:null});
 if(resistances&&groupBarrier){
  resistances.mitigation.physical+=groupBarrier;
  resistances.mitigation.magic+=groupBarrier;
  resistances.mitigation.priestGroupBarrier=groupBarrier;
 }
 const priestApplied={groupBarrier,holyWeapon,gratiaPreview,priestEnchantment,
  source:'Remaked floor steps guarded by current OS TARGET coefficients',
  verified:false};
 const priestEffects=priestActive?{
  gratia:attributeBuffs?.priestGratia===true&&Number.isFinite(gratiaPreview)?
   gratiaPreview:0,
  lapisMedio:priestCanCast(320008001)&&
   attributeBuffs?.priestLapisMedio===true&&
   Number.isFinite(priestCast.lapisMedio)?
   priestCast.lapisMedio:0,
  minstrel:priestCanCast(340001001)&&
   chosenPriestSong.has(340001001)&&
   Number.isFinite(priestCast.minstrel)?priestCast.minstrel:0,
  enchantElementRate:priestEnchantment?.magicRate??0,
  sageElementDamage:priestCanCast(340004001)&&
   chosenPriestSong.has(340004001)&&
   Number.isFinite(priestCast.sage)?priestCast.sage:0,
  sageCooldownDelta:priestCanCast(340004001)&&
   chosenPriestSong.has(340004001)&&
   Number.isFinite(priestCast.sageCooldownDelta)?priestCast.sageCooldownDelta:0
 }:{};
 // Gem-type selection determines which weapon enhancement table is active.
 // A saved older build without a chosen gem preserves the legacy physical
 // fallback; a typed magical gem must not also receive physical weaponPlus.
 const weaponGem=gemSelections.find(row=>row?.slot==='weapon'&&
  row.itemId===combatContext.weapon?.id&&row.grade===combatContext.weaponGrade);
 const weaponEnhancementType=weaponGem?.gem?.type||
  combatContext.weaponEnhancementType||'physical';
 const combat=combatPreview({stats,level,bonuses:effects.bonuses,records:combinedRecords,itemForth,
  priestEffects,
  guildArouse:attributeBuffs?.guildArouse??0,
  combatBuffs:attributeBuffs,
  honorTitle:extra.honor.id,racialPassiveId:potionContext?.racialPassiveId,
  ...combatContext,branchCaps:classData.branchCaps,weaponEnhancementType});
 // An unavailable weapon/armor preview must NEVER erase otherwise valid HP/MP.
 if(!resistances||!regeneration)return null;
 // Independent add-ons are applied after the initial resistance and recovery
 // previews. Validate their FINAL aggregates too; a large but finite saved
 // equipment effect must not produce an imprecise displayed statistic.
 if([...Object.values(resistances.elements),...Object.values(resistances.status),
  ...Object.values(resistances.states),
  ...Object.values(resistances.mitigation).filter(x=>typeof x==='number'),
  regeneration.hp.total,regeneration.mp.total].some(x=>!boundedMetric(x)))
  return null;
 return {hp:hpBase+hpBonus.total,mp:mpBase+mpBonus.total,
  hpBase,mpBase,vitalsBonus:{hp:hpBonus,mp:mpBonus},
  vitalFormulas:{hp:hpFormula,mp:mpFormula},resistanceSkills,
  hpRaw:rawHp.base+level*rawHp.lv+stats.vit*rawHp.vit,
  mpRaw:rawMp.base+level*rawMp.lv+stats.spi*rawMp.spi,
  stats,basic,effects,honor:extra.honor,potion,resistances,targetResistance,procPreview,experienceBonus,battleMapCloaks,specialEquipment,regeneration,legacyBuffs,priestApplied,priestCast,priestAvailability,songSkills,otherEquipment,
  recoveryAmount,healingSkill,healingSpells,periodicRecovery,allyNaturalRecovery,allyHealing,consumableRecovery,consumableSkills,statusCures,harmfulConsumables,combat,gemstones,auraDamage,attackRange,skillAttackRange,racialEffects,elementalMagic,elementalRefinement,mountedRelease,unison,coverage,
  attributeBuffs:{flat:extra.flat,trace:extra.trace},supplementalFlat,supplementalSource,
  rounding:'floor-class-cents',source:'current game server / Modern current-vitals class formula',
  verified:false,excluded:['unstructured refinement bonuses','unpublished set effects',
    'unverified passive and conditional skills','other group/temporary buffs']};
}
// Pinned execution-link identities from the current catalog. These prove
// only which action calls which record, not proc rate, target selection,
// tick count, final damage, or how the engine applies downstream effects.
// Keep cross-branch, class-assigned and learnable-child exceptions intact;
// do not substitute a different existing skill when an EP points elsewhere.
// 91 known parents, 99 positive ordinary edges; two disconnected zero
// placeholders are intentionally not treated as executable child skills.
const ordinarySkillExecLinks=Object.freeze({
 100059001:[[100059004,0]],
 100059004:[[100059003,0]],
 121703501:[[121703512,0]],
 121707001:[[121707003,0]],
 168005001:[[168005050,0]],
 213603002:[[213603003,0]],
 213603501:[[213603521,0]],
 213608001:[[213608002,0]],
 213700501:[[213700550,0]],
 233006002:[[100052001,0]],
 240001001:[[240001050,0]],
 240002001:[[240002050,0]],
 240002002:[[240002051,0]],
 240003001:[[240003002,0]],
 240004001:[[240004050,0]],
 240005001:[[240005002,0]],
 240005002:[[240005003,0]],
 240008001:[[240008002,0]],
 240010001:[[240010002,0]],
 240010002:[[240010003,0]],
 300004003:[[300004004,0]],
 310014001:[[310014002,0]],
 310023001:[[310023002,0]],
 330061001:[[330061002,0]],
 330081001:[[330081002,0]],
 340001002:[[340001003,0]],
 340001005:[[340001006,0]],
 340003002:[[340003003,0]],
 340004002:[[340004003,0]],
 410000201:[[410000202,0]],
 410002001:[[500000005,9]],
 410005002:[[410005003,0]],
 410014001:[[410014002,0]],
 410014003:[[410014004,0]],
 410022001:[[410022050,0]],
 410026001:[[410026002,0]],
 410026002:[[410026004,0]],
 420001002:[[420001003,0]],
 420007001:[[420007002,0]],
 420007101:[[420007102,0]],
 430001003:[[430001004,0]],
 430052002:[[430052003,0]],
 430053001:[[430053002,0]],
 430053003:[[430053004,0]],
 430053004:[[430053005,0]],
 430056001:[[430056002,0]],
 430058001:[[430058002,0]],
 430058002:[[430058003,0]],
 430058003:[[500000004,9],[500000003,9]],
 430059001:[[230001002,0]],
 440002002:[[440002003,0]],
 440003001:[[440003002,0],[440003003,0]],
 440004002:[[440004003,0]],
 440004003:[[440004004,0]],
 440009001:[[440009002,0]],
 440011001:[[440011002,0]],
 500000016:[[320005001,0],[320004001,0],[330004001,0],[100055001,0],[320001001,0],[260006001,0]],
 500000020:[[500000021,0]],
 500000027:[[500000022,0],[500000028,0]],
 600000201:[[610000201,0]],
 600000202:[[610000202,0]],
 600000203:[[610000203,0]],
 600000204:[[610000204,0]],
 600000205:[[610000205,0]],
 600000211:[[610000211,0]],
 600000212:[[610000212,0]],
 600000213:[[610000213,0]],
 600000214:[[610000214,0]],
 600000215:[[610000215,0]],
 600000221:[[610000221,0]],
 600000222:[[610000222,0]],
 600000223:[[610000223,0]],
 600000224:[[610000224,0]],
 600000225:[[610000225,0]],
 600000231:[[610000231,0]],
 600000232:[[610000232,0]],
 600000233:[[610000233,0]],
 600000234:[[610000234,0]],
 600000235:[[610000235,0]],
 620002011:[[620002012,0]],
 620002012:[[620002013,0]],
 620002031:[[620002032,0]],
 620002032:[[620002033,0]],
 620002041:[[620002042,0]],
 620002042:[[620002043,0]],
 620002051:[[620002052,0]],
 620002071:[[620002072,0]],
 700000011:[[700000012,0]],
 700000021:[[700000022,0]],
 700000023:[[700000024,0]],
 700000025:[[700000026,0]]
});
// Keep the internal contracts immutable: an unrelated feature must not be
// able to mutate a verified edge through a public calculator reference.
for(const rows of Object.values(ordinarySkillExecLinks)){
 for(const entry of rows)Object.freeze(entry);
 Object.freeze(rows);
}
function ordinarySkillExecMatches(parentId,calls){
 const expected=ordinarySkillExecLinks[parentId];
 return Array.isArray(expected)&&Array.isArray(calls)&&
  calls.length===expected.length&&calls.every((f,i)=>{
   const [target,mode]=expected[i];
   return f?.ep==='EP_SKILL_EXEC'&&f.dir==='TARGET'&&
    Object.keys(f).sort().join(',')==='dir,ep,fv1,fv2'&&
    Array.isArray(f.fv1)&&f.fv1.length===4&&
    f.fv1[0]===0&&f.fv1[1]===0&&f.fv1[2]===0&&
    f.fv1[3]===target&&
    Array.isArray(f.fv2)&&f.fv2.length===4&&
    f.fv2[0]===0&&f.fv2[1]===0&&f.fv2[2]===mode&&
    f.fv2[3]===mode;
  });
}
// Skill-execution graph: linked actions are not automatic combat bonuses.
function skillExecutionChains({skillCatalog=null,jobKey=null,level=1,onHit=false,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={},
 weaponKind='BARE_HAND'}={}){
 const out={rows:[],rejected:[],verified:false,
  source:onHit?'OS on-hit links; chance not proven':'OS execution links; timing and damage not verified'};
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return out;
 const rootEP=onHit?'EP_ONHIT_SKILL_EXEC':'EP_SKILL_EXEC';
 // The four current OS on-hit sources are distinct identity bindings.
 // Merely pointing to another existing ID is NOT evidence for that skill.
 const onHitSources=Object.freeze({
  100103001:{child:100103050,dir:'CASTER',fv2:[0,0,0,100]},
  142502001:{child:142502050,dir:'CASTER',fv2:[0,0,0,100]},
  213607001:{child:213607002,dir:'CASTER',fv2:[0,0,15,15]},
  430057001:{child:430057002,dir:'TARGET',fv2:[0,0,50,30]}
 });
 const get=id=>{
  const r=skillCatalog[String(id)];
  return Number.isSafeInteger(id)&&id>0&&r?.id===id&&Array.isArray(r.funcs)?r:null;
 };
 const trace=(id,visited)=>{
  if(visited.has(id)||visited.size>=12)return null;
  const s=get(id);if(!s)return null;
  const seen=new Set(visited);seen.add(id);
  // Conditional on-hit root, then any ordinary OS internal child links.
  const calls=s.funcs.filter(f=>f?.ep===(onHit&&visited.size===0?rootEP:'EP_SKILL_EXEC'));
  if(!calls.length)return [[id]];
  // Every ordinary parent (including nested internal children) must
  // preserve its exact current outgoing links and control FV2 fields.
  // On-hit roots retain the separate four-skill on-hit contract below.
  if((!onHit||visited.size>0)&&
   !ordinarySkillExecMatches(id,calls))return null;
  // Sandstorm must execute its own source-confirmed inner action, not
  // merely another existing (but unrelated) skill ID. The exact child
  // effect vectors are catalog parameters, NOT a final damage formula.
  if(!onHit&&visited.size===0&&id===420007101){
   const child=get(420007102);
   const expectedChild=[
    ['EP_ELEMENT_DAMAGE','TARGET',[120,0,160,50],[0,0,0,0]],
    ['EP_CAUSE_SLEEP','TARGET',[0,0,0,20],[40,0,40,0]],
    ['EP_DESTINED_KNOCKBACK','TARGET',[0,0,0,300],[0,0,0,0]]
   ];
   if(s.skillType!=='POINT'||s.learnable!==true||
    JSON.stringify(s.reqs)!=='[{"branch":"embody","amount":61}]'||
    calls.length!==1||calls[0].dir!=='TARGET'||
    JSON.stringify(calls[0].fv1)!=='[0,0,0,420007102]'||
    JSON.stringify(calls[0].fv2)!=='[0,0,0,0]'||
    child?.skillType!=='SPHBOLT'||child.learnable!==false||
    child.branch!==s.branch||child.branchRaw!==s.branchRaw||
    child.charLevel!==0||child.prereq!==null||
    !Array.isArray(child.reqs)||child.reqs.length!==0||
    JSON.stringify(child.aoe)!=='[500,0]'||
    JSON.stringify(child.funcs?.map(f=>[f.ep,f.dir,f.fv1,f.fv2]))!==
     JSON.stringify(expectedChild))return null;
  }
  if(onHit&&visited.size===0&&calls.length!==1)return null;
  const paths=[];
  for(const f of calls){
   const a=f?.fv1,b=f?.fv2;
   const hit=onHit&&visited.size===0;
   // Current OS on-hit descriptors: these are raw source bytes, NOT
   // a guaranteed percentage chance, duration or number of strikes.
   const expected=hit?onHitSources[id]:null;
   const child=hit?get(a?.[3]):null;
   // An existing but unrelated internal skill is not the expected trigger.
   const onHitIdentity=!hit||(expected&&a?.[3]===expected.child&&
    child?.learnable===false&&child.branch===s.branch&&
    child.branchRaw===s.branchRaw&&child.skillType==='ENEMY'&&
    child.charLevel===0&&child.prereq===null&&
    Array.isArray(child.reqs)&&child.reqs.length===0);
   const directionOK=hit?f.dir===expected?.dir:f.dir==='TARGET';
   const fv2OK=hit?
    Array.isArray(b)&&b.length===4&&expected?.fv2.every((n,i)=>n===b[i]):
    Array.isArray(b)&&b.length===4&&
     (b.every(x=>x===0)||(b[0]===0&&b[1]===0&&b[2]===9&&b[3]===9));
   if(!onHitIdentity||!directionOK||!Array.isArray(a)||a.length!==4||
    a.slice(0,3).some(x=>x!==0)||!Number.isSafeInteger(a[3])||a[3]<=0||
    !fv2OK)return null;
   const children=trace(a[3],seen);
   if(!children)return null;
   for(const path of children){
    paths.push([id,...path]);
    if(paths.length>32)return null;
   }
  }
  return paths;
 };
 for(const idString of Object.keys(skillCatalog).sort((a,b)=>Number(a)-Number(b))){
  const id=Number(idString),s=get(id);
  if(!s||idString!==String(id)||s.learnable!==true||s.classes?.[jobKey]!==1||
   (!Number.isSafeInteger(s.charLevel)||s.charLevel<0||
    s.charLevel>plannerMaxLevel()||!s.funcs.some(f=>f?.ep===rootEP)))continue;
  if(!Array.isArray(s.reqs)||!s.reqs.every(r=>typeof r?.branch==='string'&&
   Number.isSafeInteger(r.amount)&&r.amount>=0))continue;
  if(s.reqs.some(r=>!Number.isSafeInteger(branchCaps?.[r.branch])||
   branchCaps[r.branch]<r.amount))continue;
  if(Number.isSafeInteger(s.prereq)&&s.prereq>0){
   const parent=get(s.prereq);
   if(!parent||parent.learnable!==true||parent.classes?.[jobKey]!==1)continue;
  }
  const paths=trace(id,new Set());
  if(!paths){out.rejected.push(id);continue;}
  const ru=[],en=[];
  if(level<s.charLevel){
   ru.push('Нужен уровень '+s.charLevel);
   en.push('Requires level '+s.charLevel);
  }
  for(const r of s.reqs){
   const points=branchMasteries?.[r.branch]??0;
   if(Number.isSafeInteger(points)&&points>=r.amount&&
    points<=branchCaps[r.branch])continue;
   ru.push('Нужно мастерство «'+(branchLabels?.[r.branch]||r.branch)+'»: '+r.amount);
   en.push('Requires '+(englishBranches?.[r.branch]||r.branch)+' mastery: '+r.amount);
  }
  if(Array.isArray(s.weaponUse)&&s.weaponUse.length&&!s.weaponUse.includes(weaponKind)){
   ru.push('Не подходит оружие');en.push('Incompatible weapon');
  }
  const edges=new Set();
  for(const path of paths)for(let i=1;i<path.length;i++)edges.add(path[i-1]+':'+path[i]);
  out.rows.push({id,name:s.name,paths,linkCount:edges.size,
   trigger:onHit?'on-hit':'cast',
   requirementsMet:ru.length===0,reasonRu:ru.join(' · '),reasonEn:en.join(' · '),
   sourceOnly:true});
 }
 return out;
}
// Exact OS crafting ingredients and output counts, not server cast success.
const craftRecipes=Object.freeze([
 {id:220002001,branch:'alchemy',rank:8,uses:[[50022,'CASTER',1],[65011,'CASTER',1]],out:[50056,'TARGET',1]},
 {id:220003001,branch:'alchemy',rank:26,uses:[[50021,'CASTER',1],[65011,'CASTER',1]],out:[50057,'TARGET',1]},
 {id:220004001,branch:'alchemy',rank:41,uses:[[50025,'TARGET',1],[50024,'TARGET',1],[65011,'TARGET',1]],out:[50061,'TARGET',1]},
 {id:320010001,branch:'blessing',rank:41,uses:[[65011,'CASTER',1]],out:[50059,'TARGET',1]}
]);
function craftingSkillPreview({skillCatalog=null,jobKey=null,level=1,
 branchCaps={},branchMasteries={},branchLabels={},englishBranches={}}={}){
 const out={rows:[],rejected:[],verified:false,
  source:'current OS skill recipe IDs; quantities exact, inventory unverified'};
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return out;
 for(const recipe of craftRecipes){
  const skill=skillCatalog[String(recipe.id)];
  if(skill?.id!==recipe.id||skill.learnable!==true||
   skill.skillType!=='MYSELF'||skill.prereq!==null||skill.charLevel!==0||
   skill.branch!==recipe.branch||skill.classes?.[jobKey]!==1||
   !Array.isArray(skill.reqs)||skill.reqs.length!==1||
   skill.reqs[0]?.branch!==recipe.branch||
   skill.reqs[0]?.amount!==recipe.rank||
   !Array.isArray(skill.funcs))continue;
  const cap=branchCaps?.[recipe.branch];
  if(!Number.isSafeInteger(cap)||cap<recipe.rank)continue;
  const rows=[...recipe.uses.map(([id,dir,qty])=>({
   ep:'EP_CONSUME_ITEM',id,dir,qty})),{
   ep:'EP_ADDITION_ITEM',id:recipe.out[0],dir:recipe.out[1],qty:recipe.out[2]}];
  const equal=(f,x)=>f?.ep===x.ep&&f.dir===x.dir&&
   Object.keys(f).sort().join('|')==='dir|ep|fv1|fv2'&&
   Array.isArray(f.fv1)&&f.fv1.length===4&&
   f.fv1.every((n,i)=>n===(i===3?x.id:0))&&
   Array.isArray(f.fv2)&&f.fv2.length===4&&
   f.fv2.every((n,i)=>i===3?
    Number.isSafeInteger(n)&&n>0:n===0);
  // Only the signed quantity FV2[3] is data-driven. EP, direction,
  // ingredient/product ID, remaining FV lanes, skill requirements and
  // effect order stay strict. A new effect or unknown field is NOT a
  // known recipe; no server crafting-success probability is inferred.
  if(skill.funcs.length!==rows.length||!rows.every((x,i)=>equal(skill.funcs[i],x))){
   out.rejected.push(recipe.id);continue;
  }
  const rank=branchMasteries?.[recipe.branch];
  const legal=Number.isSafeInteger(rank)&&rank>=0&&rank<=cap;
  const ready=legal&&rank>=recipe.rank;
  out.rows.push({id:skill.id,name:skill.name,
   uses:recipe.uses.map(([id],i)=>({
    id,quantity:skill.funcs[i].fv2[3]})),
   produces:{id:recipe.out[0],quantity:skill.funcs[rows.length-1].fv2[3]},
   requirementsMet:ready,ingredientsChecked:false,
   reasonRu:ready?'':legal?'Нужно мастерство «'+
    (branchLabels?.[recipe.branch]||recipe.branch)+'»: '+recipe.rank:
    'Мастерство выходит за пределы профессии',
   reasonEn:ready?'':legal?'Requires '+
    (englishBranches?.[recipe.branch]||recipe.branch)+' mastery: '+recipe.rank:
    'Mastery exceeds the class limit',sourceOnly:true});
 }
 return out;
}
// Exact OS trap item costs; never infer trigger probability or damage.
const trapSkillCostSources=Object.freeze([
 [240001001,16,1,240001050,true],
 [240002001,26,1,240002050,true],
 [240005001,41,2,240005002,false],
 [240008001,71,1,240008002,true],
 [240010001,61,1,240010002,true]
]);
// Current OS triggered trap actions, matched as complete source vectors.
// These are descriptions of source effects, NOT proven activation odds,
// final damage, duration or a server resistance roll.
const trapOutcomeProofs=Object.freeze({
 "240001001": {
  "ru": "Ограничение движения цели",
  "en": "Restricts target movement",
  "resistanceKey": null,
  "nodes": [
   {
    "id": 240001050,
    "branch": "trap",
    "skillType": "CIRCLE",
    "funcs": [
     {
      "ep": "EP_DONT_MOVE",
      "dir": "TARGET",
      "fv1": [
       20,
       0,
       0,
       10
      ],
      "fv2": [
       0,
       0,
       0,
       0
      ]
     },
     {
      "ep": "EP_LOST_MAPCHANGE",
      "dir": "CASTER",
      "fv1": [
       0,
       0,
       0,
       0
      ],
      "fv2": [
       0,
       0,
       0,
       0
      ]
     }
    ]
   }
  ]
 },
 "240002001": {
  "ru": "Стихийный урон и отталкивание",
  "en": "Elemental damage and knockback",
  "resistanceKey": "knockback",
  "nodes": [
   {
    "id": 240002050,
    "branch": "trap",
    "skillType": "CIRCLE",
    "funcs": [
     {
      "ep": "EP_ELEMENT_DAMAGE",
      "dir": "TARGET",
      "fv1": [
       350,
       100,
       70,
       50
      ],
      "fv2": [
       0,
       0,
       0,
       0
      ]
     },
     {
      "ep": "EP_CAUSE_KNOCKBACK",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       0,
       200
      ],
      "fv2": [
       0,
       0,
       0,
       1
      ]
     }
    ]
   }
  ]
 },
 "240005001": {
  "ru": "Стихийный урон",
  "en": "Elemental damage",
  "resistanceKey": null,
  "nodes": [
   {
    "id": 240005002,
    "branch": "trap",
    "skillType": "BOLT",
    "funcs": [
     {
      "ep": "EP_SKILL_EXEC",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       0,
       240005003
      ],
      "fv2": [
       0,
       0,
       0,
       0
      ]
     }
    ]
   },
   {
    "id": 240005003,
    "branch": "trap",
    "skillType": "SPHERE",
    "funcs": [
     {
      "ep": "EP_ELEMENT_DAMAGE",
      "dir": "TARGET",
      "fv1": [
       680,
       0,
       350,
       155
      ],
      "fv2": [
       0,
       0,
       0,
       0
      ]
     }
    ]
   }
  ]
 },
 "240008001": {
  "ru": "Уменьшение ОМ цели",
  "en": "Reduces target MP",
  "resistanceKey": null,
  "nodes": [
   {
    "id": 240008002,
    "branch": "trap",
    "skillType": "CIRCLE",
    "funcs": [
     {
      "ep": "EP_LOSSMANA_MAXMANA",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       80,
       30
      ],
      "fv2": [
       0,
       0,
       0,
       0
      ]
     }
    ]
   }
  ]
 },
 "240010001": {
  "ru": "Ограничение движения и создание препятствия",
  "en": "Restricts movement and creates an obstacle",
  "resistanceKey": null,
  "nodes": [
   {
    "id": 240010002,
    "branch": "trap",
    "skillType": "CIRCLE",
    "funcs": [
     {
      "ep": "EP_SKILL_EXEC",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       0,
       240010003
      ],
      "fv2": [
       0,
       0,
       0,
       0
      ]
     },
     {
      "ep": "EP_DONT_MOVE",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       0,
       1
      ],
      "fv2": [
       0,
       0,
       0,
       0
      ]
     }
    ]
   },
   {
    "id": 240010003,
    "branch": "embody",
    "skillType": "POINT",
    "funcs": [
     {
      "ep": "EP_POP_MAPOBJ_ROUND",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       0,
       1001
      ],
      "fv2": [
       3000,
       0,
       3000,
       2000
      ]
     },
     {
      "ep": "EP_POP_MAPOBJ_ROUND",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       0,
       1001
      ],
      "fv2": [
       3000,
       0,
       3000,
       2000
      ]
     },
     {
      "ep": "EP_POP_MAPOBJ_ROUND",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       0,
       1001
      ],
      "fv2": [
       3000,
       0,
       3000,
       2000
      ]
     },
     {
      "ep": "EP_POP_MAPOBJ_ROUND",
      "dir": "TARGET",
      "fv1": [
       0,
       0,
       0,
       1001
      ],
      "fv2": [
       3000,
       0,
       3000,
       2000
      ]
     }
    ]
   }
  ]
 }
});
function trapOutcomeMatches(catalog,root,proof){
 if(!proof||!Array.isArray(proof.nodes))return false;
 return proof.nodes.every(p=>{
  const s=catalog[String(p.id)];
  const signedBranchRaw=p.branch==='trap'?'TECHNIQUE_TRAP':
   p.branch==='embody'?'SORCERY_ENBODY':null;
  return s?.id===p.id&&root.branchRaw==='TECHNIQUE_TRAP'&&
   signedBranchRaw!==null&&s.branchRaw===signedBranchRaw&&
   s.learnable===false&&
   s.prereq===null&&s.charLevel===0&&s.branch===p.branch&&
   s.skillType===p.skillType&&Array.isArray(s.reqs)&&s.reqs.length===0&&
   Array.isArray(s.funcs)&&s.funcs.length===p.funcs.length&&
   p.funcs.every((expected,i)=>{
    const got=s.funcs[i];
    return got?.ep===expected.ep&&got.dir===expected.dir&&
     Array.isArray(got.fv1)&&got.fv1.length===4&&
     got.fv1.every((v,j)=>v===expected.fv1[j])&&
     Array.isArray(got.fv2)&&got.fv2.length===4&&
     got.fv2.every((v,j)=>v===expected.fv2[j]);
   });
 });
}

// The game source can change how many trap consumables a known action uses.
// Only EP_CONSUME_ITEM's last FV2 lane is a material count: preserve the ID,
// zero lanes, direction and exact effect shape, never infer triggered damage.
function trapMaterialSourceCount(effect,itemId=65007){
 if(!effect||Object.keys(effect).sort().join(',')!=='dir,ep,fv1,fv2'||
  effect.ep!=='EP_CONSUME_ITEM'||effect.dir!=='CASTER'||
  !Array.isArray(effect.fv1)||effect.fv1.length!==4||
  effect.fv1.some((n,i)=>n!==(i===3?itemId:0))||
  !Array.isArray(effect.fv2)||effect.fv2.length!==4||
  effect.fv2.slice(0,3).some(x=>x!==0)||
  !Number.isSafeInteger(effect.fv2[3])||effect.fv2[3]<=0)return null;
 return effect.fv2[3];
}
/* A distinct nonlearnable level-50 source record, not a verified
   automatic replacement for the regular Plant Mine. */
function trapLevel50Source({catalog,root,jobKey,level,rank,cap,same,make}){
 if(root?.id!==240002001||jobKey!=='DISTURBANCE')return null;
 const variant=catalog['240002002'],child=catalog['240002051'];
 const materialCount=trapMaterialSourceCount(variant?.funcs?.[0]);
 if(materialCount===null)return null;
 const expected=[
  make('EP_CONSUME_ITEM','CASTER',65007,materialCount),
  make('EP_SKILL_EXEC','TARGET',240002051,0),
  make('EP_CANCEL_TRAP','CASTER',240002050,0)
 ];
 const effects=[
  {ep:'EP_ELEMENT_DAMAGE',dir:'TARGET',fv1:[450,100,300,50],fv2:[0,0,0,0]},
  {ep:'EP_CAUSE_KNOCKBACK',dir:'TARGET',fv1:[0,0,0,200],fv2:[0,0,0,1]}
 ];
 if(variant?.id!==240002002||variant.branchRaw!==root.branchRaw||
  variant.skillType!=='POINT'||variant.learnable!==false||
  variant.prereq!==root.id||variant.charLevel!==50||
  variant.branch!=='trap'||variant.reqLevel!==26||
  variant.classes?.DISTURBANCE!==1||
  Object.keys(variant.classes||{}).length!==1||
  !Array.isArray(variant.reqs)||variant.reqs.length!==1||
  variant.reqs[0]?.branch!=='trap'||variant.reqs[0]?.amount!==26||
  variant.mana!==root.mana||variant.cast!==root.cast||
  variant.cooldown!==root.cooldown||variant.motion!==root.motion||
  variant.range!==root.range||variant.rangeFromWeapon!==root.rangeFromWeapon||
  !Array.isArray(variant.aoe)||!Array.isArray(root.aoe)||
  variant.aoe.length!==root.aoe.length||
  variant.aoe.some((v,i)=>v!==root.aoe[i])||
  !Array.isArray(variant.funcs)||variant.funcs.length!==expected.length||
  !expected.every((row,i)=>same(variant.funcs[i],row))||
  child?.id!==240002051||child.branchRaw!==root.branchRaw||
  child.skillType!=='CIRCLE'||child.learnable!==false||
  child.branch!=='trap'||child.charLevel!==0||child.prereq!==null||
  !Array.isArray(child.reqs)||child.reqs.length!==0||
  !Array.isArray(child.aoe)||child.aoe.length!==2||
  child.aoe[0]!==200||child.aoe[1]!==500||
  child.damage?.kernel!=='element'||child.damage?.slotIndex!==0||
  !Array.isArray(child.funcs)||child.funcs.length!==effects.length||
  !effects.every((row,i)=>same(child.funcs[i],row)))return null;
 return {requiredLevel:50,levelMet:level>=50,masteryMet:
  Number.isSafeInteger(rank)&&Number.isSafeInteger(cap)&&rank>=26&&rank<=cap,
  itemCount:materialCount,linkedEffectId:240002051,
  sourceEffectRu:'Более сильный стихийный удар; отталкивание остаётся',
  sourceEffectEn:'Stronger elemental attack; knockback remains',
  activationVerified:false,damageVerified:false,sourceOnly:true};
}
function trapSkillCostPreview({skillCatalog=null,jobKey=null,level=1,
 branchCaps={},branchMasteries={},branchLabels={},englishBranches={}}={}){
 const result={rows:[],rejected:[],verified:false,
  source:'Current OS trap material costs; damage, inventory and activation unverified'};
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return result;
 const make=(ep,dir,id,n)=>({ep,dir,fv1:[0,0,0,id],fv2:[0,0,0,n]});
 const same=(f,x)=>f?.ep===x.ep&&f.dir===x.dir&&
  Array.isArray(f.fv1)&&f.fv1.length===4&&f.fv1.every((v,i)=>v===x.fv1[i])&&
  Array.isArray(f.fv2)&&f.fv2.length===4&&f.fv2.every((v,i)=>v===x.fv2[i]);
 // The linked effect must itself pass the strict full-source graph audit.
 const chains=skillExecutionChains({skillCatalog,jobKey,level,branchCaps,
  branchMasteries,branchLabels,englishBranches});
 for(const [id,required,count,childId,cancel] of trapSkillCostSources){
  const record=skillCatalog[String(id)],cap=branchCaps?.trap;
  if(record?.id!==id||record.learnable!==true||record.skillType!=='POINT'||
   record.branch!=='trap'||record.prereq!==null||record.charLevel!==0||
   record.classes?.[jobKey]!==1||!Array.isArray(record.reqs)||
   record.reqs.length!==1||record.reqs[0]?.branch!=='trap'||
   record.reqs[0]?.amount!==required||
   !Number.isSafeInteger(cap)||cap<required)continue;
  const materialCount=trapMaterialSourceCount(record?.funcs?.[0]);
  if(materialCount===null){result.rejected.push(id);continue;}
  const expected=[
   make('EP_CONSUME_ITEM','CASTER',65007,materialCount),
   make('EP_SKILL_EXEC','TARGET',childId,0),
   ...(cancel?[make('EP_CANCEL_TRAP','CASTER',childId,0)]:[])
  ];
  const child=skillCatalog[String(childId)];
  const path=chains.rows.find(x=>x.id===id);
  if(!Array.isArray(record.funcs)||record.funcs.length!==expected.length||
   !expected.every((x,i)=>same(record.funcs[i],x))||
   child?.id!==childId||child.branchRaw!==record.branchRaw||
   !path||!path.paths.some(p=>p[1]===childId)||
   !trapOutcomeMatches(skillCatalog,record,trapOutcomeProofs[id])){
   result.rejected.push(id);continue;
  }
  const rank=branchMasteries?.trap;
  const legal=Number.isSafeInteger(rank)&&rank>=0&&rank<=cap;
  const ready=legal&&rank>=required;
  const level50Variant=trapLevel50Source({
   catalog:skillCatalog,root:record,jobKey,level,rank,cap,same,make});
  result.rows.push({id,name:record.name,itemId:65007,count:materialCount,
   linkedEffectId:childId,requirementsMet:ready,
   ...(level50Variant?{level50Variant}:{}),
   sourceEffectRu:trapOutcomeProofs[id].ru,
   sourceEffectEn:trapOutcomeProofs[id].en,
   statusResistanceKey:trapOutcomeProofs[id].resistanceKey,
   inventoryChecked:false,sourceOnly:true,
   reasonRu:ready?'':legal?'Нужно мастерство «'+
    (branchLabels?.trap||'Ловушки')+'»: '+required:
    'Мастерство выходит за пределы профессии',
   reasonEn:ready?'':legal?'Requires '+
    (englishBranches?.trap||'Trap')+' mastery: '+required:
    'Mastery exceeds the class limit'});
 }
 return result;
}
// Four source-verified target effects. They do NOT modify hero's own
// attack, defense, accuracy or MP and are not final target-side formulas.
const enemyDebuffJobs=Object.freeze(["WARRIOR","GLADIATOR","KNIGHT","JUGGERNAUT","DRAGOON","GENERAL","PALADIN","SCOUT","ARCHER","AGENT","SNIPER","PREDATOR","ASSASSIN","DISTURBANCE","ACOLYTE","PRIEST","ASCETIC","CLERIC","ENCHANTER","MONK","EXORCIST","MAGE","WIZARD","DARKROAR","WARLOCK","CONJURER","JESTER","CALAMITY"]);
const enemyDebuffProofs=Object.freeze([{"id":440001001,"branch":"charm","rank":8,"element":"CHARM","stat":"SPI","ru":"Уменьшает силу атаки противника","en":"Reduces the enemy's attack strength","noteRu":"Величина ослабления зависит от Чар и СД. Точный итог на цели пока неизвестен.","noteEn":"The weakening depends on Confusion mastery and Spirit. Final target effect is not known yet.","effects":[["EP_DAMAGERATE_SCALE","TARGET",[-10,0,-10,-30],[0,0,0,0]],["EP_DAMAGERATE_CONST","TARGET",[-10,0,-10,-30],[0,0,0,0]]]},{"id":440007001,"branch":"charm","rank":26,"element":"CHARM","stat":"SPI","ru":"Уменьшает защиту противника","en":"Reduces the enemy's defense","noteRu":"На защиту влияют два разных эффекта умения. Точное итоговое снижение неизвестно.","noteEn":"Two distinct skill effects affect defense. The exact final reduction is unknown.","effects":[["EP_ARMORCLASS_CONST","TARGET",[0,0,0,-25],[0,0,0,0]],["EP_ARMORCLASS_SCALE","TARGET",[0,0,-25,-25],[0,0,0,0]]]},{"id":260004001,"branch":"warding","rank":21,"element":"NONE","stat":"AGI","ru":"Уменьшает точность противника","en":"Reduces the enemy's accuracy","noteRu":"Сила ослабления зависит от мастерства «Уклонение». Точное значение на цели неизвестно.","noteEn":"The effect depends on Evasion mastery. The exact change on the target is unknown.","effects":[["EP_TOHIT_CONST","TARGET",[0,0,-50,-30],[0,0,0,0]]]},{"id":440005001,"branch":"charm","rank":21,"element":"CHARM","stat":"SPI","ru":"Уменьшает ОМ противника","en":"Reduces the enemy's MP","noteRu":"Умение воздействует на ОМ цели. Точное количество потерянных ОМ пока неизвестно.","noteEn":"The skill affects the target's MP. The exact amount of MP lost is not known yet.","effects":[["EP_MINDDAMAGE","TARGET",[70,10,40,15],[0,0,0,0]]]}]);
function enemyDebuffPreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={}}={}){
 const out={rows:[],rejected:[],verified:false,targetSideOnly:true};
 if(!skillCatalog||!enemyDebuffJobs.includes(jobKey)||
  !Number.isSafeInteger(level)||level<1||level>plannerMaxLevel())return out;
 for(const proof of enemyDebuffProofs){
  const cap=branchCaps?.[proof.branch];
  if(!Number.isSafeInteger(cap)||cap<proof.rank)continue;
  const skill=skillCatalog[String(proof.id)];
  const classes=skill?.classes||{};
  const valid=skill?.id===proof.id&&skill.learnable===true&&
   skill.prereq===null&&skill.skillType==='ENEMY'&&
   skill.branch===proof.branch&&skill.element===proof.element&&
   skill.powerStat===proof.stat&&skill.charLevel===0&&
   skill.isLevelBased===false&&skill.reqLevel===proof.rank&&
   skill.rangeFromWeapon===false&&skill.weaponUse===null&&
   skill.damage===null&&classes[jobKey]===1&&
   Object.keys(classes).length===enemyDebuffJobs.length&&
   enemyDebuffJobs.every(job=>classes[job]===1)&&
   Array.isArray(skill.reqs)&&skill.reqs.length===1&&
   skill.reqs[0]?.branch===proof.branch&&
   skill.reqs[0]?.amount===proof.rank&&
   Array.isArray(skill.funcs)&&skill.funcs.length===proof.effects.length&&
   proof.effects.every(([ep,dir,fv1,fv2],i)=>{
    const f=skill.funcs[i];
    return f?.ep===ep&&f.dir===dir&&Array.isArray(f.fv1)&&
     f.fv1.length===4&&f.fv1.every((n,j)=>n===fv1[j])&&
     Array.isArray(f.fv2)&&f.fv2.length===4&&
     f.fv2.every((n,j)=>n===fv2[j]);
   });
  if(!valid){out.rejected.push(proof.id);continue}
  const mastery=branchMasteries?.[proof.branch];
  const legal=Number.isSafeInteger(mastery)&&mastery>=0&&mastery<=cap;
  const ready=legal&&mastery>=proof.rank;
  const labelRu=branchLabels?.[proof.branch]||'Мастерство';
  const labelEn=englishBranches?.[proof.branch]||labelRu;
  out.rows.push({id:proof.id,name:skill.name,description:skill.desc||'',
   summaryRu:proof.ru,summaryEn:proof.en,
   noteRu:proof.noteRu,noteEn:proof.noteEn,
   requirementsMet:ready,
   reasonRu:ready?'':legal?'Нужно мастерство «'+labelRu+'»: '+proof.rank:
    'Мастерство выходит за пределы профессии',
   reasonEn:ready?'':legal?'Requires '+labelEn+' mastery: '+proof.rank:
    'Mastery exceeds the class limit',
   sourceOnly:true,targetSideOnly:true,
   finalAmount:null,appliedToHero:false});
 }
 return out;
}
// Six pinned learnable OS roots with state effects: descriptions only,
// never guaranteed status chance, duration, target mitigation or damage.
const statusApplicationProofs=Object.freeze([{"id":142501101,"type":"RADIATION","branch":"blow","level":0,"reqs":[["blow",41],["exorcism",21]],"status":["Оглушение","Stun","stun"],"blocking":false,"funcs":[["EP_CAUSE_STUN","TARGET",[0,0,0,4],[30,0,50,30]]]},{"id":168005001,"type":"ENEMY","branch":"defense","level":0,"reqs":[["defense",31]],"status":["Падение","Knockdown","tumble"],"blocking":true,"funcs":[["EP_CANCEL_BLOCKING","CASTER",[0,0,0,0],[0,0,0,0]],["EP_CAUSE_TUMBLE","TARGET",[0,0,0,3],[0,0,0,75]],["EP_SKILL_EXEC","TARGET",[0,0,0,168005050],[0,0,0,0]],["EP_SKILL_MARCH","CASTER",[0,0,0,500],[0,0,0,0]]]},{"id":410013001,"type":"ENEMY","branch":"charm","level":0,"reqs":[["charm",41]],"status":["Заморозка","Freeze","numb"],"blocking":false,"funcs":[["EP_CAUSE_NUMB","TARGET",[0,0,0,15],[40,0,40,50]]]},{"id":410021001,"type":"ENEMY","branch":"element","level":12,"reqs":[],"status":["Падение","Knockdown","tumble"],"blocking":false,"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[40,30,70,22],[0,0,0,0]],["EP_CAUSE_TUMBLE","TARGET",[0,0,0,2],[0,0,0,100]]]},{"id":420003001,"type":"ENEMY","branch":"charm","level":0,"reqs":[["charm",12]],"status":["Сон","Sleep","sleep"],"blocking":false,"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[40,30,70,27],[0,0,0,0]],["EP_CAUSE_SLEEP","TARGET",[0,0,0,20],[40,0,40,40]]]},{"id":430052001,"type":"ENEMY","branch":"darkness","level":0,"reqs":[["darkness",8]],"status":["Яд","Poison",null],"blocking":false,"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[5,0,5,15],[0,0,0,0]],["EP_CAUSE_POISON","TARGET",[180,0,180,40],[0,0,30,70]]]}]);
function statusApplicationPreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={}}={}){
 const out={rows:[],rejected:[],verified:false};
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||level<1||level>plannerMaxLevel())return out;
 for(const proof of statusApplicationProofs){
  const s=skillCatalog[String(proof.id)];
  if(s?.id!==proof.id||s.learnable!==true||s.prereq!==null||
   s.skillType!==proof.type||s.branch!==proof.branch||s.charLevel!==proof.level||
   s.classes?.[jobKey]!==1||!Array.isArray(s.reqs)||s.reqs.length!==proof.reqs.length||
   !proof.reqs.every(([branch,amount],i)=>s.reqs[i]?.branch===branch&&s.reqs[i]?.amount===amount)||
   proof.reqs.some(([branch,amount])=>!Number.isSafeInteger(branchCaps?.[branch])||branchCaps[branch]<amount))continue;
  const valid=Array.isArray(s.funcs)&&s.funcs.length===proof.funcs.length&&
   proof.funcs.every((fv,i)=>{
    const f=s.funcs[i];
    return f?.ep===fv[0]&&f.dir===fv[1]&&
     Array.isArray(f.fv1)&&f.fv1.length===4&&f.fv1.every((x,j)=>x===fv[2][j])&&
     Array.isArray(f.fv2)&&f.fv2.length===4&&f.fv2.every((x,j)=>x===fv[3][j]);
   });
  if(!valid){out.rejected.push(proof.id);continue;}
  const reasonRu=[],reasonEn=[];
  if(level<proof.level){reasonRu.push('Требуется уровень '+proof.level);reasonEn.push('Requires level '+proof.level);}
  for(const [branch,amount] of proof.reqs){
   const rank=branchMasteries?.[branch],cap=branchCaps?.[branch];
   if(Number.isSafeInteger(rank)&&rank>=amount&&rank<=cap)continue;
   reasonRu.push('Нужно мастерство «'+(branchLabels?.[branch]||branch)+'»: '+amount);
   reasonEn.push('Requires '+(englishBranches?.[branch]||branch)+' mastery: '+amount);
  }
  out.rows.push({id:proof.id,name:s.name,description:s.desc||'',
   linkedStatus:{ru:proof.status[0],en:proof.status[1],key:proof.status[2]},
   requiresBlocking:proof.blocking,requirementsMet:reasonRu.length===0,
   reasonRu:reasonRu.join(' · '),reasonEn:reasonEn.join(' · '),
   sourceOnly:true,targetSideOnly:true});
 }
 return out;
}
// Complex element attacks and status cures without invented damage or odds.
// Full source signature is intentionally pinned to current OS records:
// different FV1[1] and state effects cannot use the simple spell kernel.
const complexSkillSources=Object.freeze([
 {id:330001001,kind:'elemental',type:'BOLT',branch:'exorcism',level:0,
  reqs:[['exorcism',8]],effects:[['EP_ELEMENT_DAMAGE','TARGET',[120,50,30,15],[0,0,0,0]]]},
 {id:410011001,kind:'elemental',type:'BOLT',branch:'element',level:0,
  reqs:[['element',8]],effects:[
   ['EP_ELEMENT_DAMAGE','TARGET',[60,30,30,14],[0,0,0,0]],
   ['EP_CAUSE_NUMB','TARGET',[0,0,0,4],[0,0,0,100]]]},
 {id:410012001,kind:'elemental',type:'BOLT',branch:'element',level:0,
  reqs:[['element',21]],effects:[
   ['EP_ELEMENT_DAMAGE','TARGET',[250,30,30,55],[0,0,0,0]],
   ['EP_CAUSE_NUMB','TARGET',[0,0,0,7],[0,0,0,200]]]},
 {id:410023001,kind:'elemental',type:'ENEMY',branch:'element',level:20,
  reqs:[],effects:[['EP_ELEMENT_DAMAGE','TARGET',[250,10,250,20],[0,0,0,0]]]},
 {id:300004001,kind:'dispel',type:'ALLY',branch:'benevolence',level:0,
  reqs:[['benevolence',35]],effects:[['EP_REMOVE_BAD_EFFECT','TARGET',[0,0,0,0],[0,0,0,0]]]},
 {id:330003001,kind:'dispel',type:'ALLY',branch:'exorcism',level:0,
  reqs:[['exorcism',41]],effects:[['EP_REMOVE_BAD_EFFECT','TARGET',[0,0,100,0],[0,0,0,15]]]}
]);
function complexSkillSourcePreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={},branchLabels={},englishBranches={}}={}){
 const out={rows:[],rejected:[],verified:false,
  source:'current OS skill effects; not proven final server spell damage'};
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return out;
 const fits=(actual,ref)=>actual?.ep===ref[0]&&actual.dir===ref[1]&&
  Array.isArray(actual.fv1)&&actual.fv1.length===4&&
  actual.fv1.every((v,i)=>v===ref[2][i])&&
  Array.isArray(actual.fv2)&&actual.fv2.length===4&&
  actual.fv2.every((v,i)=>v===ref[3][i]);
 for(const ref of complexSkillSources){
  const r=skillCatalog[String(ref.id)];
  if(r?.id!==ref.id||r.learnable!==true||r.skillType!==ref.type||
   r.branch!==ref.branch||r.prereq!==null||r.charLevel!==ref.level||
   r.classes?.[jobKey]!==1||!Array.isArray(r.reqs)||
   r.reqs.length!==ref.reqs.length||
   !ref.reqs.every(([branch,amount],i)=>r.reqs[i]?.branch===branch&&
    r.reqs[i]?.amount===amount))continue;
  if(ref.reqs.some(([branch,amount])=>
   !Number.isSafeInteger(branchCaps?.[branch])||
   branchCaps[branch]<amount))continue;
  if(!Array.isArray(r.funcs)||r.funcs.length!==ref.effects.length||
   !ref.effects.every((effect,i)=>fits(r.funcs[i],effect))){
   out.rejected.push(ref.id);continue;
  }
  const ru=[],en=[];
  if(level<ref.level){ru.push('Нужен уровень '+ref.level);en.push('Requires level '+ref.level);}
  for(const [branch,amount] of ref.reqs){
   const rank=branchMasteries?.[branch],cap=branchCaps?.[branch];
   if(Number.isSafeInteger(rank)&&rank>=amount&&rank<=cap)continue;
   ru.push('Нужно мастерство «'+(branchLabels?.[branch]||branch)+'»: '+amount);
   en.push('Requires '+(englishBranches?.[branch]||branch)+' mastery: '+amount);
  }
  out.rows.push({id:ref.id,name:r.name,description:r.desc||'',
   kind:ref.kind,hasSecondaryEffect:ref.effects.length>1,
   sourceEffects:ref.effects.map(x=>x[0]),sourceOnly:true,
   linkedStatus:ref.effects.some(x=>x[0]==='EP_CAUSE_NUMB')?
    {key:'numb',ru:'Заморозка',en:'Freeze'}:null,
   requirementsMet:ru.length===0,
   reasonRu:ru.join(' · '),reasonEn:en.join(' · ')});
 }
 return out;
}

 // Six source-pinned tactical abilities: these are not final server outcomes.
 function sourceVerifiedSkillSignature(s){
  return {
   skillType:s?.skillType??null,element:s?.element??null,learnable:s?.learnable===true,
   mana:s?.mana??null,cast:s?.cast??null,cooldown:s?.cooldown??null,motion:s?.motion??null,
   range:s?.range??null,rangeFromWeapon:s?.rangeFromWeapon===true,aoe:s?.aoe??null,
   branch:s?.branch??null,reqLevel:s?.reqLevel??null,charLevel:s?.charLevel??null,
   isLevelBased:s?.isLevelBased===true,prereq:s?.prereq??null,powerStat:s?.powerStat??null,
   classes:Object.entries(s?.classes||{}).filter(([,v])=>v===1).map(([k])=>k).sort(),
   reqs:Array.isArray(s?.reqs)?s.reqs.map(x=>[x.branch,x.amount]):null,
   funcs:Array.isArray(s?.funcs)?s.funcs.map(f=>[f.ep,f.dir,f.fv1,f.fv2]):null,
   damage:s?.damage??null,weaponUse:s?.weaponUse??null
  };
 }
 const tacticalSkillProofs=Object.freeze([{"id":100000501,"signature":{"skillType":"ENEMY","element":null,"learnable":true,"mana":10,"cast":0,"cooldown":15,"motion":0,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"martial","reqLevel":0,"charLevel":5,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["DRAGOON","GENERAL","GLADIATOR","JUGGERNAUT","KNIGHT","PALADIN","WARRIOR"],"reqs":[],"funcs":[["EP_SKILL_TARGET_ATTENTION","TARGET",[0,0,0,1],[0,0,0,100]]],"damage":null,"weaponUse":null}},{"id":100001001,"signature":{"skillType":"ENEMY","element":null,"learnable":true,"mana":12,"cast":0,"cooldown":10,"motion":0,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"martial","reqLevel":0,"charLevel":20,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["GENERAL","KNIGHT","PALADIN"],"reqs":[],"funcs":[["EP_SKILL_TARGET_ATTENTION","TARGET",[0,0,0,10],[0,0,0,100]]],"damage":null,"weaponUse":null}},{"id":100002001,"signature":{"skillType":"PARTY_SINGLE","element":null,"learnable":true,"mana":16,"cast":4,"cooldown":10,"motion":0,"range":2000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"defense","reqLevel":54,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["defense",54]],"funcs":[["EP_SKILL_SUBSTITUTE","TARGET",[0,0,0,2000],[0,0,0,0]],["EP_LOST_DIST","TARGET",[0,0,0,2000],[0,0,0,0]],["EP_LOST_DIST_CASTER","CASTER",[0,0,0,2000],[0,0,0,0]],["EP_LOST_MAPCHANGE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_EFFECT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_CANCEL_IDENTITY","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null}},{"id":100002002,"signature":{"skillType":"PARTY_SINGLE","element":null,"learnable":true,"mana":16,"cast":4,"cooldown":0.5,"motion":0,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"defense","reqLevel":54,"charLevel":50,"isLevelBased":false,"prereq":100002001,"powerStat":"STR","classes":["GENERAL"],"reqs":[["defense",54]],"funcs":[["EP_SKILL_SUBSTITUTE","TARGET",[0,0,0,2500],[0,0,0,0]],["EP_LOST_DIST","TARGET",[0,0,0,2500],[0,0,0,0]],["EP_LOST_DIST_CASTER","CASTER",[0,0,0,2500],[0,0,0,0]],["EP_LOST_MAPCHANGE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_EFFECT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_CANCEL_IDENTITY","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null}},{"id":420006001,"signature":{"skillType":"POINT","element":null,"learnable":true,"mana":79,"cast":5,"cooldown":120,"motion":1.5,"range":300,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":50,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["embody",50]],"funcs":[["EP_POP_MAPOBJ","TARGET",[0,0,0,1000],[3000,0,3000,2000]]],"damage":null,"weaponUse":null}},{"id":420006002,"signature":{"skillType":"POINT","element":null,"learnable":true,"mana":79,"cast":5,"cooldown":20,"motion":1.5,"range":300,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":50,"charLevel":50,"isLevelBased":false,"prereq":420006001,"powerStat":"INT","classes":["CONJURER"],"reqs":[["embody",50]],"funcs":[["EP_POP_MAPOBJ","TARGET",[0,0,0,1000],[3000,0,3000,2000]]],"damage":null,"weaponUse":null}}]);
 function tacticalSkillPreview({skillCatalog=null,jobKey=null,level=1,
  branchMasteries={},branchCaps={},branchLabels={},englishBranches={}}={}){
  const out={rows:[],rejected:[],verified:false,sourceOnly:true};
  if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
   level<1||level>plannerMaxLevel())return out;
  for(const proof of tacticalSkillProofs){
   if(!proof.signature.classes.includes(jobKey))continue;
   const skill=skillCatalog[String(proof.id)];
   const parent=proof.signature.prereq&&tacticalSkillProofs.find(
    x=>x.id===proof.signature.prereq);
   if(!skill||skill.id!==proof.id||
    !qualitativeSkillMetadataMatches(skill,proof.signature)||
    (parent&&!qualitativeSkillMetadataMatches(skillCatalog[String(parent.id)],parent.signature))){
    out.rejected.push(proof.id);continue;
   }
   if(proof.signature.reqs.some(([branch,amount])=>
    !Number.isSafeInteger(branchCaps?.[branch])||branchCaps[branch]<amount))continue;
   const ru=[],en=[];
   if(level<skill.charLevel){
    ru.push('Нужен уровень '+skill.charLevel);
    en.push('Requires level '+skill.charLevel);
   }
   for(const [branch,amount] of proof.signature.reqs){
    const rank=branchMasteries?.[branch],cap=branchCaps?.[branch];
    if(Number.isSafeInteger(rank)&&rank>=amount&&rank<=cap)continue;
    ru.push('Нужно мастерство «'+(branchLabels?.[branch]||branch)+'»: '+amount);
    en.push('Requires '+(englishBranches?.[branch]||branch)+' mastery: '+amount);
   }
   out.rows.push({id:proof.id,name:skill.name,description:skill.desc||'',
    mana:skill.mana,cooldown:skill.cooldown,prerequisiteId:skill.prereq,
    requirementsMet:ru.length===0,reasonRu:ru.join(' · '),reasonEn:en.join(' · '),
    sourceOnly:true,finalAmount:null,appliedToHero:false});
  }
  return out;
 }

 // Bow-only OS ammunition sources. Count is a catalog parameter, not an
 // inventory deduction or a final target-hit calculation.
 const rangedAmmoProofs=Object.freeze([{"id":213603002,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":32,"cast":2,"cooldown":10,"motion":1,"range":5000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"archery","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":213603001,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["archery",61]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,213603003],[0,0,0,0]],["EP_CONSUME_AMMO","CASTER",[0,0,0,0],[0,0,0,1]]],"damage":null,"weaponUse":["BOW"]},"childId":213603003,"child":{"skillType":"SPHERE","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":5000,"rangeFromWeapon":false,"aoe":[600,0],"branch":"archery","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[],"funcs":[["EP_ONDAMAGE_FIN_DAMAGE_SCALE","TARGET",[0,0,30,-20],[0,0,0,0]],["EP_PLAYER_ATTACK2","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["BOW"]},"parentId":213603001,"parent":{"skillType":"SPHERE","element":"NONE","learnable":true,"mana":15,"cast":1,"cooldown":5,"motion":1,"range":5000,"rangeFromWeapon":false,"aoe":[600,1],"branch":"archery","reqLevel":26,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["archery",26]],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,10,-20],[0,0,0,0]],["EP_PLAYER_ATTACK2","TARGET",[0,0,0,1],[0,0,0,0]],["EP_CONSUME_AMMO","CASTER",[0,0,0,0],[0,0,0,1]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["BOW"]},"noteRu":"Связанное действие поражает цель несколько раз. Точные число попаданий и урон не установлены.","noteEn":"The linked action can hit repeatedly. Final damage and number of hits are not confirmed."},{"id":213608001,"root":{"skillType":"POINT","element":"FIRE","learnable":true,"mana":41,"cast":1,"cooldown":15,"motion":1,"range":4000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"archery","reqLevel":0,"charLevel":50,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["SNIPER"],"reqs":[],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,213608002],[0,0,0,0]],["EP_CONSUME_AMMO","CASTER",[0,0,0,0],[0,0,0,1]]],"damage":null,"weaponUse":["BOW"]},"childId":213608002,"child":{"skillType":"SPHERE","element":"FIRE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[400,1],"branch":"archery","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_CAUSE_BURN","TARGET",[0,0,0,5],[0,0,0,100]],["EP_ELEMENT_DAMAGE","TARGET",[0,0,80,60],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":1},"weaponUse":["BOW"]},"parentId":null,"parent":null,"noteRu":"Связанное действие предусматривает огненное поражение и поджог. Итоговый урон и вероятность не установлены.","noteEn":"The linked action has fire damage and burning. Final damage and chance are not confirmed."},{"id":213700501,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":18,"cast":0,"cooldown":30,"motion":0.8,"range":4000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"archery","reqLevel":50,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["archery",50],["assassin",21]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,213700550],[0,0,0,0]],["EP_CONSUME_AMMO","CASTER",[0,0,0,0],[0,0,0,1]]],"damage":null,"weaponUse":["BOW"]},"childId":213700550,"child":{"skillType":"BOLT","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":4000,"rangeFromWeapon":false,"aoe":[12000,4800],"branch":"archery","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_ONHIT_KNOCKBACK","CASTER",[0,0,0,300],[0,0,0,100]],["EP_ONHIT_FIN_DAMAGE_SCALE","CASTER",[0,0,70,50],[0,0,0,0]],["EP_PLAYER_ATTACK2","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":2},"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Связанное действие предусматривает отталкивание при попадании. Итоговый урон и вероятность не установлены.","noteEn":"The linked action includes knockback on hit. Final damage and chance are not confirmed."}]);
 // Fully pinned current OS source records for standard and crossbow-only shots.
// Exact ammunition counts are catalog inputs, not guaranteed number of hits.
// Linked silence effects are validated as independent internal actions.
const expandedRangedAmmoProofs=Object.freeze([{"id":213602001,"root":{"skillType":"BOLT","element":"NONE","learnable":true,"mana":12,"cast":0,"cooldown":15,"motion":0.4,"range":4000,"rangeFromWeapon":false,"aoe":[10000,4800],"branch":"archery","reqLevel":12,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["archery",12]],"funcs":[["EP_ONHIT_POISON","CASTER",[0,200,400,40],[0,0,0,50]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]],["EP_CONSUME_AMMO","CASTER",[0,0,0,0],[0,0,0,1]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["BOW","CROSSBOW"]},"linked":[],"noteRu":"Выстрел с возможным отравлением. Итоговый урон, вероятность и длительность яда не рассчитаны.","noteEn":"A shot that can inflict poison. Final damage, poison chance and duration are not calculated."},{"id":213603501,"root":{"skillType":"BOLT","element":"NONE","learnable":true,"mana":33,"cast":0,"cooldown":10,"motion":0.3,"range":4000,"rangeFromWeapon":false,"aoe":[10000,4800],"branch":"archery","reqLevel":54,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["archery",54]],"funcs":[["EP_SKILL_EXEC_CHANGE","TARGET",[0,0,0,213603511],[0,0,0,18]],["EP_SKILL_EXEC","TARGET",[0,0,0,213603521],[0,0,0,0]],["EP_CONSUME_AMMO","CASTER",[0,0,0,0],[0,0,0,1]]],"damage":null,"weaponUse":["BOW","CROSSBOW"]},"linked":[{"id":213603511,"signature":{"skillType":"ENEMY","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":4000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"archery","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"DEX","classes":[],"reqs":[],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,30,30],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]],["EP_CAUSE_SILENCE","TARGET",[0,0,0,20],[0,0,40,60]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["BOW","CROSSBOW"]}},{"id":213603521,"signature":{"skillType":"ENEMY","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":4000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"archery","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"DEX","classes":[],"reqs":[],"funcs":[["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]],["EP_CAUSE_SILENCE","TARGET",[0,0,0,3],[0,0,20,35]]],"damage":{"kernel":"physical","slotIndex":0},"weaponUse":["BOW","CROSSBOW"]}}],"noteRu":"Выстрел с возможной немотой. В игре предусмотрены два связанных действия; вероятность и длительность не рассчитаны.","noteEn":"A shot that can inflict silence. Two linked actions are recorded; chance and duration are not calculated."},{"id":213701001,"root":{"skillType":"ENEMY","element":null,"learnable":true,"mana":20,"cast":0,"cooldown":15,"motion":1,"range":1250,"rangeFromWeapon":false,"aoe":[0,0],"branch":"archery","reqLevel":41,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["archery",41],["trap",21]],"funcs":[["EP_DAMAGERATE_SCALE","CASTER",[0,0,0,-20],[0,0,0,0]],["EP_MULTI_MISSILE","CASTER",[0,0,0,2],[0,0,0,2]],["EP_CONSUME_AMMO","CASTER",[0,0,0,0],[0,0,0,5]]],"damage":null,"weaponUse":["CROSSBOW"]},"linked":[],"noteRu":"По игровой записи расходуются пять боеприпасов; это не означает пять гарантированных попаданий.","noteEn":"The game record consumes five rounds; this does not guarantee five hits."}]);
// Ammunition is a signed source quantity, not a number of hits or damage.
// Compare the immutable proof, allowing only the positive integer FV2[3] of
// its ONE EP_CONSUME_AMMO action to differ. Linked actions remain exact.
function sourceVerifiedEffectQuantityMatches(record,proof,ep,dir){
 const current=sourceVerifiedSkillSignature(record);
 const rows=proof?.funcs,actual=current?.funcs,raw=record?.funcs;
 if(!Array.isArray(rows)||!Array.isArray(actual)||!Array.isArray(raw)||
  rows.length!==actual.length||raw.length!==rows.length)return false;
 const positions=rows.map((row,i)=>row?.[0]===ep?i:-1)
  .filter(i=>i>=0);
 if(positions.length!==1)return false;
 const index=positions[0],effect=raw[index],vector=effect?.fv2;
 if(effect?.ep!==ep||effect.dir!==dir||
  Object.keys(effect).sort().join(',')!=='dir,ep,fv1,fv2'||
  !Array.isArray(vector)||vector.length!==4||
  !Number.isSafeInteger(vector[3])||vector[3]<1||
  !Array.isArray(actual[index])||!Array.isArray(actual[index][3])||
  actual[index][3].length!==4)return false;
 // Only descriptive cost/cooldown metadata and the explicit resource-count
 // slot may diverge from a pinned source-only inspector signature. Neither
 // change proves actual hit count, damage, resources in inventory or EP logic.
 if(!Number.isFinite(current.mana)||current.mana<0||current.mana>10000||
  !Number.isFinite(current.cooldown)||current.cooldown<0||
  current.cooldown>3600)return false;
 const normalized={...current,mana:proof.mana,cooldown:proof.cooldown,
  funcs:actual.map((row,i)=>i===index?
   [row[0],row[1],row[2],[...row[3].slice(0,3),rows[index][3][3]]]:row)};
 return JSON.stringify(normalized)===JSON.stringify(proof);
}
function sourceVerifiedAmmoQuantityMatches(record,proof){
 return sourceVerifiedEffectQuantityMatches(record,proof,'EP_CONSUME_AMMO','CASTER');
}
function rangedAmmoPreview({skillCatalog=null,jobKey=null,level=1,
  branchMasteries={},branchCaps={},weaponKind='BARE_HAND',
  branchLabels={},englishBranches={}}={}){
  const out={rows:[],rejected:[],verified:false,sourceOnly:true};
  if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
   level<1||level>plannerMaxLevel())return out;
  for(const proof of [...rangedAmmoProofs,...expandedRangedAmmoProofs]){
   if(!proof.root.classes.includes(jobKey))continue;
   const source=skillCatalog[String(proof.id)];
   const child=proof.childId?skillCatalog[String(proof.childId)]:null;
   const parent=proof.parentId?skillCatalog[String(proof.parentId)]:null;
   const childrenExact=proof.linked?
    proof.linked.every(entry=>{
     const linked=skillCatalog[String(entry.id)];
     return linked?.id===entry.id&&
      qualitativeSkillMetadataMatches(linked,entry.signature);
    }):
    child?.id===proof.childId&&
     qualitativeSkillMetadataMatches(child,proof.child);
   const exact=source?.id===proof.id&&
    sourceVerifiedAmmoQuantityMatches(source,proof.root)&&
    childrenExact&&
    (!proof.parentId||(parent?.id===proof.parentId&&
     qualitativeSkillMetadataMatches(parent,proof.parent)));
   if(!exact){out.rejected.push(proof.id);continue;}
   if(proof.root.reqs.some(([branch,amount])=>
    !Number.isSafeInteger(branchCaps?.[branch])||branchCaps[branch]<amount))continue;
   const ammo=source.funcs.filter(f=>f.ep==='EP_CONSUME_AMMO'&&f.dir==='CASTER');
   if(ammo.length!==1||!Number.isSafeInteger(ammo[0].fv2[3])||ammo[0].fv2[3]<1){
    out.rejected.push(proof.id);continue;
   }
   const ru=[],en=[];
   if(level<source.charLevel){
    ru.push('Нужен уровень '+source.charLevel);en.push('Requires level '+source.charLevel);
   }
   for(const [branch,amount] of proof.root.reqs){
    const rank=branchMasteries?.[branch],cap=branchCaps?.[branch];
    if(Number.isSafeInteger(rank)&&rank>=amount&&rank<=cap)continue;
    ru.push('Нужно мастерство «'+(branchLabels?.[branch]||branch)+'»: '+amount);
    en.push('Requires '+(englishBranches?.[branch]||branch)+' mastery: '+amount);
   }
   if(!proof.root.weaponUse?.includes(weaponKind)){
    const bowOnly=proof.root.weaponUse?.length===1&&proof.root.weaponUse[0]==='BOW';
    const crossbowOnly=proof.root.weaponUse?.length===1&&proof.root.weaponUse[0]==='CROSSBOW';
    ru.push(bowOnly?'Требуется лук':crossbowOnly?'Требуется арбалет':'Требуется лук или арбалет');
    en.push(bowOnly?'Requires a bow':crossbowOnly?'Requires a crossbow':'Requires a bow or crossbow');
   }
   out.rows.push({id:proof.id,name:source.name,description:source.desc||'',
    ammoCount:ammo[0].fv2[3],mana:source.mana,cooldown:source.cooldown,
    prerequisiteId:proof.parentId??null,linkedEffectId:proof.childId??null,
    linkedEffectIds:proof.linked?proof.linked.map(entry=>entry.id):[proof.childId],
    noteRu:proof.id===213701001?
      'Расход боеприпасов указан отдельно; он не гарантирует столько же попаданий.':proof.noteRu,
     noteEn:proof.id===213701001?
      'Ammunition consumption is listed separately; it does not guarantee as many hits.':proof.noteEn,
     requirementsMet:ru.length===0,
    reasonRu:ru.join(' · '),reasonEn:en.join(' · '),
    sourceOnly:true,finalDamage:null,inventoryChecked:false,appliedToHero:false});
  }
  return out;
 }

// Group MELEE is a trained sum, not an independently allocatable branch.
const meleeGroupSourceBranches=Object.freeze(['slash','thrust','brush','blow','defense']);
const meleeSourceGroupValue=(values,caps)=>{
 let total=0;
 for(const branch of meleeGroupSourceBranches){
  const cap=caps?.[branch],rank=values?.[branch]??0;
  if(!Number.isSafeInteger(cap)||cap<0||
   !Number.isSafeInteger(rank)||rank<0||rank>cap)return null;
  total+=rank;
 }
 return total;
};
// Read-only combat skill descriptions; cost, cooldown and gates are from OS.
// Live success rates, mitigation, final damage and durations are not inferred.
const combatTechniqueProofs=Object.freeze([{"id":161201001,"root":{"skillType":"MYSELF","element":"NONE","learnable":true,"mana":9,"cast":0,"cooldown":10,"motion":2,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"slash","reqLevel":21,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["slash",21]],"funcs":[["EP_SKILL_PARRY","TARGET",[0,0,0,0],[0,0,0,0]],["EP_SKILL_PARRY_BENCH","TARGET",[0,0,0,5],[0,0,0,0]]],"damage":null,"weaponUse":["2H_SWORD","POLE_ARM","2H_AXE","2H_BLUNT_WEAPON","2H_TRUMP_WEAPON"]},"childId":null,"child":null,"parentId":null,"parent":null,"noteRu":"Попытка парировать удар. Итоговый шанс не установлен.","noteEn":"Attempts to parry an attack. Final success chance is unknown."},{"id":161202001,"root":{"skillType":"MYSELF","element":"NONE","learnable":true,"mana":12,"cast":0,"cooldown":10,"motion":2,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"brush","reqLevel":12,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["brush",12]],"funcs":[["EP_SKILL_PARRY","TARGET",[0,0,0,161202050],[0,0,0,0]],["EP_LOST_ATK_END","TARGET",[0,0,0,0],[0,0,0,0]],["EP_SKILL_PARRY_COUNTER","TARGET",[0,0,0,161202050],[0,0,0,0]]],"damage":null,"weaponUse":["2H_SWORD","POLE_ARM","2H_AXE","2H_BLUNT_WEAPON","2H_TRUMP_WEAPON"]},"childId":161202050,"child":{"skillType":"ENEMY","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"slash","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_CRITICAL_ALWAYS","CASTER",[0,0,0,0],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["1H_SWORD","2H_SWORD","LANCE","POLE_ARM","1H_AXE","2H_AXE","1H_BLUNT_WEAPON","2H_BLUNT_WEAPON","1H_TRUMP_WEAPON","2H_TRUMP_WEAPON","BOW","CROSSBOW","WAND","STAFF"]},"parentId":null,"parent":null,"noteRu":"Парирование с ответным ударом. Итоговый урон не рассчитывается.","noteEn":"Parry with a possible counterattack. Final damage is not calculated."},{"id":168001001,"root":{"skillType":"TOGGLE_RADIATION","element":"NONE","learnable":true,"mana":5,"cast":0,"cooldown":2,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1,300],"branch":"defense","reqLevel":8,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["defense",8]],"funcs":[["EP_SKILL_BLOCKING","CASTER",[0,0,0,50],[0,0,0,0]],["EP_SKILL_BLOCKING_TARGET","TARGET",[0,0,0,50],[0,0,0,0]],["EP_DESTINE_ONHIT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION_BLOCKING","CASTER",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","CASTER",[0,0,0,2],[0,0,0,2]]],"damage":null,"weaponUse":null},"childId":null,"child":null,"parentId":null,"parent":null,"noteRu":"Блокирование физической атаки. Точный итог защиты неизвестен.","noteEn":"Blocks physical attacks. Final protection is unknown."},{"id":168001003,"root":{"skillType":"TOGGLE_RADIATION","element":"NONE","learnable":true,"mana":5,"cast":0,"cooldown":2,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1,300],"branch":"defense","reqLevel":8,"charLevel":45,"isLevelBased":false,"prereq":168001001,"powerStat":"STR","classes":["GENERAL"],"reqs":[["defense",8]],"funcs":[["EP_SKILL_BLOCKING","CASTER",[0,0,0,50],[0,0,0,0]],["EP_SKILL_BLOCKING_TARGET","TARGET",[0,0,0,50],[0,0,0,0]],["EP_DESTINE_ONHIT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION_BLOCKING","CASTER",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","CASTER",[0,0,0,2],[0,0,0,2]],["EP_SKILL_COUNTER_CHARGE","CASTER",[0,0,0,100],[0,0,0,100]]],"damage":null,"weaponUse":null},"childId":null,"child":null,"parentId":168001001,"parent":{"skillType":"TOGGLE_RADIATION","element":"NONE","learnable":true,"mana":5,"cast":0,"cooldown":2,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1,300],"branch":"defense","reqLevel":8,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["defense",8]],"funcs":[["EP_SKILL_BLOCKING","CASTER",[0,0,0,50],[0,0,0,0]],["EP_SKILL_BLOCKING_TARGET","TARGET",[0,0,0,50],[0,0,0,0]],["EP_DESTINE_ONHIT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION_BLOCKING","CASTER",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","CASTER",[0,0,0,2],[0,0,0,2]]],"damage":null,"weaponUse":null},"noteRu":"Улучшенное блокирование с дополнительным ответным действием. Его итог не рассчитан.","noteEn":"Enhanced blocking with an additional counter action. Final result is not calculated."},{"id":100051001,"root":{"skillType":"MYSELF","element":"NONE","learnable":true,"mana":25,"cast":0,"cooldown":30,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"martial","reqLevel":0,"charLevel":18,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["DRAGOON","GENERAL","GLADIATOR","JUGGERNAUT","KNIGHT","PALADIN","WARRIOR"],"reqs":[],"funcs":[["EP_ATTACKINTERVAL_SCALE","TARGET",[0,0,0,15],[0,0,0,0]],["EP_LOST_CHANGE_WEAPON","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":["BARE_HAND","1H_SWORD","2H_SWORD","LANCE","POLE_ARM","1H_AXE","2H_AXE","1H_BLUNT_WEAPON","2H_BLUNT_WEAPON","1H_TRUMP_WEAPON","2H_TRUMP_WEAPON","WAND","STAFF"]},"childId":null,"child":null,"parentId":null,"parent":null,"noteRu":"Влияет на скорость атаки. Итоговая скорость не рассчитана.","noteEn":"Affects attack speed. Final attack rate is not calculated."},{"id":100054001,"root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":18,"cast":0,"cooldown":20,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"slash","reqLevel":26,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["slash",26]],"funcs":[["EP_TOHIT_CONST","TARGET",[0,0,0,100],[0,0,0,0]],["EP_LOST_ATK_END","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"childId":null,"child":null,"parentId":null,"parent":null,"noteRu":"Повышает точность следующей атаки. Итоговый шанс попадания неизвестен.","noteEn":"Improves accuracy for the next attack. Final hit chance is unknown."},{"id":121705001,"root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":28,"cast":0,"cooldown":90,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"thrust","reqLevel":35,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["thrust",35]],"funcs":[["EP_ONHIT_UNSEAT","TARGET",[10,0,5,5],[0,0,0,0]]],"damage":null,"weaponUse":null},"childId":null,"child":null,"parentId":null,"parent":null,"noteRu":"При атаке может сбить противника с коня. Точная вероятность неизвестна.","noteEn":"An attack may dismount the target. Actual chance is unknown."},{"id":142503001,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":22,"cast":0,"cooldown":10,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"blow","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["blow",61]],"funcs":[["EP_ATTACK_BLOCK_BREAK","CASTER",[0,0,0,142503002],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["1H_AXE","2H_AXE","1H_BLUNT_WEAPON","2H_BLUNT_WEAPON","WAND","STAFF"]},"childId":142503002,"child":{"skillType":"ENEMY","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"blow","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_LEAVE_SHIELD","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Удар против блокирующего противника с эффектом на щит. Точный итог не рассчитан.","noteEn":"A strike against a blocking target with a shield effect. Final result is unknown."},{"id":121703001,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":22,"cast":0,"cooldown":30,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":26,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["thrust",26]],"funcs":[["EP_ONHIT_DAMAGE_SCALE","TARGET",[0,0,0,-25],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,3],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["LANCE","POLE_ARM"]},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"В игровом источнике указан параметр трёх ударов. Он не гарантирует три попадания; итоговый урон не рассчитан.","noteEn":"The game source specifies three attack strikes. This does not guarantee three hits; final damage is not calculated."},{"id":121703501,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":43,"cast":0,"cooldown":16,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":54,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["thrust",54]],"funcs":[["EP_SKILL_EXEC_COMBO","TARGET",[0,0,0,121703511],[0,0,0,121703001]],["EP_SKILL_EXEC","TARGET",[0,0,0,121703512],[0,0,0,0]]],"damage":null,"weaponUse":["LANCE","POLE_ARM"]},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":121703001,"signature":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":22,"cast":0,"cooldown":30,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":26,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["thrust",26]],"funcs":[["EP_ONHIT_DAMAGE_SCALE","TARGET",[0,0,0,-25],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,3],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["LANCE","POLE_ARM"]}},{"id":121703511,"signature":{"skillType":"ENEMY","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,75,-80],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,4],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["LANCE","POLE_ARM"]}},{"id":121703512,"signature":{"skillType":"ENEMY","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,10,-80],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,4],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["LANCE","POLE_ARM"]}}],"noteRu":"Две связанные ветки атаки. У одной условие — «Тройной укол»; число четыре не гарантирует четыре попадания, а урон не рассчитан.","noteEn":"Two linked attack branches. One depends on Triple Stab; four does not guarantee four hits and damage is uncalculated."},{"id":100103001,"root":{"skillType":"ENEMY","element":null,"learnable":true,"mana":21,"cast":0,"cooldown":10,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"martial","reqLevel":0,"charLevel":20,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["DRAGOON","GLADIATOR","JUGGERNAUT"],"reqs":[],"funcs":[["EP_ONHIT_SKILL_EXEC","CASTER",[0,0,0,100103050],[0,0,0,100]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["1H_SWORD","2H_SWORD","LANCE","POLE_ARM","1H_AXE","2H_AXE","1H_BLUNT_WEAPON","2H_BLUNT_WEAPON","1H_TRUMP_WEAPON","2H_TRUMP_WEAPON","WAND","STAFF"]},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":100103050,"signature":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"martial","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_MOVESPEED_SCALE","TARGET",[0,0,0,-40],[0,0,0,0]]],"damage":null,"weaponUse":["1H_SWORD","2H_SWORD","LANCE","POLE_ARM","1H_AXE","2H_AXE","1H_BLUNT_WEAPON","2H_BLUNT_WEAPON","1H_TRUMP_WEAPON","2H_TRUMP_WEAPON","BOW","CROSSBOW","WAND","STAFF"]}}],"noteRu":"После попадания запускается связанное замедление. Точный шанс и длительность замедления не подтверждены.","noteEn":"A linked slowing effect is activated on hit. Exact chance and duration are unverified."},{"id":121707001,"root":{"skillType":"ENEMY","element":null,"learnable":true,"mana":13,"cast":0,"cooldown":7,"motion":0.5,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["thrust",71]],"funcs":[["EP_SKILL_EXEC_GETON","TARGET",[0,0,0,121707002],[0,0,0,0]],["EP_SKILL_EXEC","TARGET",[0,0,0,121707003],[0,0,0,0]]],"damage":null,"weaponUse":["LANCE","POLE_ARM"]},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":121707002,"signature":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0.5,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,50,50],[0,0,0,0]],["EP_ONHIT_MOMENT_DAMAGE","CASTER",[0,0,2,1],[0,0,0,0]],["EP_ONHIT_UNSEAT","CASTER",[0,0,40,30],[0,0,0,0]],["EP_TOHIT_CONST","CASTER",[0,0,0,35],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":4},"weaponUse":["LANCE","POLE_ARM"]}},{"id":121707003,"signature":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0.5,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,0,-50],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["LANCE","POLE_ARM"]}}],"noteRu":"Разные ветки атаки против всадника и пешего врага. Сброс с коня, вероятность попадания и урон не рассчитаны.","noteEn":"Separate attacks against mounted and unmounted enemies. Dismount, hit probability and damage are not calculated."},{"id":121704001,"root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":41,"cast":0,"cooldown":20,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"thrust","reqLevel":0,"charLevel":50,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["DRAGOON"],"reqs":[],"funcs":[["EP_SKILL_EXEC_CASTPOS","TARGET",[0,0,0,121704002],[0,0,0,0]],["EP_CONSUME_MOMENT","CASTER",[0,0,0,2],[0,0,0,0]],["EP_SKILL_MARCH2","CASTER",[0,0,0,1500],[0,0,0,0]]],"damage":null,"weaponUse":["LANCE","POLE_ARM"]},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":121704002,"signature":{"skillType":"BREATH","element":null,"learnable":false,"mana":41,"cast":0,"cooldown":20,"motion":0,"range":1500,"rangeFromWeapon":false,"aoe":[1500,200],"branch":"thrust","reqLevel":0,"charLevel":50,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,200,20],[0,0,0,0]],["EP_PLAYER_ATTACK2","TARGET",[0,0,0,1],[0,0,0,0]],["EP_ONHIT_TUMBLE","CASTER",[0,0,0,85],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["LANCE","POLE_ARM"]}}],"noteRu":"Верховой рывок с параметром расхода 2 и связанным ударом. Это не число попаданий; дальность перемещения и урон не рассчитаны.","noteEn":"Mounted charge with a source cost parameter of 2 and linked strike. This is not a hit count; travel distance and damage are uncalculated."},{"id":142005001,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":36,"cast":0,"cooldown":15,"motion":0.5,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"brush","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["brush",71]],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[50,0,80,40],[0,0,0,0]],["EP_ONHIT_STUN","CASTER",[0,0,0,5],[0,0,0,100]],["EP_ATTACK_PENALTY","CASTER",[0,0,0,200],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":3},"weaponUse":["2H_SWORD","1H_AXE","2H_AXE","1H_BLUNT_WEAPON","2H_BLUNT_WEAPON","WAND","STAFF"]},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Оглушающий удар с возможным ответным ущербом при блоке или парировании. Итоговый урон и вероятность оглушения неизвестны.","noteEn":"Stunning strike that may penalize the attacker on a block or parry. Final damage and stun chance are unverified."},{"id":142504001,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":69,"cast":0.5,"cooldown":25,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"blow","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["blow",71]],"funcs":[["EP_ONHIT_DAMAGE_CONST_AC","CASTER",[0,0,0,75],[0,0,0,60]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":["BARE_HAND","1H_BLUNT_WEAPON","2H_BLUNT_WEAPON"]},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Атака использует параметр защиты цели. Точный перевод защиты противника в урон не рассчитан.","noteEn":"An attack based on the target's defense parameter. The conversion of defense into damage is not calculated."},{"id":233001001,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":15,"cast":0,"cooldown":5,"motion":0.5,"range":200,"rangeFromWeapon":false,"aoe":[0,0],"branch":"assassin","reqLevel":41,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["assassin",41]],"funcs":[["EP_CANCEL_CLOAKING","CASTER",[0,0,0,0],[0,0,0,0]],["EP_ONHIT_SKULK","CASTER",[0,0,0,0],[0,0,0,0]],["EP_ONHIT_TUMBLE","CASTER",[0,0,0,200],[0,0,0,0]],["EP_ONDAMAGE_ACZERO","TARGET",[0,0,0,0],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":4},"weaponUse":["1H_TRUMP_WEAPON","2H_TRUMP_WEAPON"]},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Требует невидимости по описанию игры; после атаки невидимость сохраняется. Сбивание с ног и точный урон не гарантированы.","noteEn":"Requires invisibility according to the game description; stealth persists after the attack. Knockdown and final damage are not guaranteed."},{"id":233002001,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":15,"cast":0,"cooldown":10,"motion":0.5,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"assassin","reqLevel":54,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["assassin",54]],"funcs":[["EP_ONDAMAGE_ACZERO","TARGET",[0,0,0,0],[0,0,0,0]],["EP_ATTACK_TUMBLE_RATE","CASTER",[0,0,100,100],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":2},"weaponUse":["1H_TRUMP_WEAPON","2H_TRUMP_WEAPON"]},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Направлен на уязвимость в защите, особенно против упавшей цели. Фактическое пробитие и урон неизвестны.","noteEn":"Targets an armor weakness, particularly on a knocked-down opponent. Actual penetration and damage are unknown."},{"id":233151001,"root":{"skillType":"MYSELF","element":"NONE","learnable":true,"mana":30,"cast":0,"cooldown":60,"motion":1,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"assassin","reqLevel":26,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["assassin",26]],"funcs":[["EP_SKILL_DOUBLE_HIT","TARGET",[0,0,0,1],[0,0,0,100]],["EP_ONDAMAGE_ACZERO","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_CHANGE_WEAPON","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":["1H_TRUMP_WEAPON","2H_TRUMP_WEAPON"]},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"В игровом источнике есть действие двойного удара; это не гарантия двух попаданий. Урон не рассчитан.","noteEn":"The game source includes a double-strike action; two hits are not guaranteed. Damage is not calculated."},{"id":350001001,"root":{"skillType":"ENEMY","element":null,"learnable":true,"mana":47,"cast":0,"cooldown":30,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"blow","reqLevel":0,"charLevel":50,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["MONK"],"reqs":[],"funcs":[["EP_ONHIT_EXEC_BACK_ATK","CASTER",[0,0,0,350001002],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":1},"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":350001002,"signature":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"blow","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_UNABLE_MOVE","CASTER",[0,0,0,0],[0,0,0,0]],["EP_UNABLE_MOVE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_EFFECT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_MAPCHANGE","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"После удара в спину связанный эффект сковывает обе стороны по описанию игры. Успех срабатывания и длительность не подтверждены.","noteEn":"After a back attack, the linked effect immobilizes both parties per game description. Trigger success and duration are unverified."},{"id":260001001,"root":{"skillType":"MYSELF","element":"NONE","learnable":true,"mana":5,"cast":0,"cooldown":3,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"warding","reqLevel":3,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"AGI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["warding",3]],"funcs":[["EP_CANCEL_NOMOVE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_SKILL_BACK_STEP","TARGET",[0,0,0,4],[0,0,0,0]],["EP_AVOIDANCE_CONST","TARGET",[0,0,0,100],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Быстрый шаг назад и защитный параметр уклонения. Дистанция, точная длительность и итоговое уклонение неизвестны.","noteEn":"A quick backward step with an evasion source parameter. Distance, exact duration and resulting evasion are unverified."},{"id":100056001,"root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":10,"cast":0,"cooldown":60,"motion":0.5,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"martial","reqLevel":70,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["martial",70]],"funcs":[["EP_AVERT_TARGET","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"groupRequirement":"MELEE","noteRu":"Снимает внимание противника с персонажа. Фактическое действие в PvP и результат применения на текущем сервере не измерены.","noteEn":"Diverts enemy attention. Live PvP behavior and outcome on the current server are unverified."},{"id":100057001,"root":{"skillType":"TOGGLE","element":null,"learnable":true,"mana":24,"cast":0,"cooldown":30,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"martial","reqLevel":100,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["martial",100]],"funcs":[["EP_PROTECTION_NUMB","TARGET",[0,0,0,100],[0,0,0,0]],["EP_PROTECTION_TUMBLE","TARGET",[0,0,0,100],[0,0,0,0]],["EP_DAMAGERATE_SCALE","TARGET",[0,0,0,-50],[0,0,0,0]],["EP_PROTECTION_MOVEBAN","TARGET",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"groupRequirement":"MELEE","noteRu":"Режим защиты от отдельных состояний со снижением атаки. Реальная длительность и порядок расчётов не подтверждены.","noteEn":"A defensive stance against specified statuses with an attack reduction. Live duration and calculation order are unverified."},{"id":100101001,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":10,"cast":0,"cooldown":10,"motion":0.5,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"martial","reqLevel":3,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["martial",3]],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,0,25],[0,0,0,0]],["EP_TOHIT_CONST","CASTER",[0,0,100,50],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":2},"weaponUse":["1H_SWORD","2H_SWORD","LANCE","POLE_ARM","1H_AXE","2H_AXE","1H_BLUNT_WEAPON","2H_BLUNT_WEAPON","1H_TRUMP_WEAPON","2H_TRUMP_WEAPON","WAND","STAFF"]},"parentId":null,"parent":null,"childId":null,"child":null,"groupRequirement":"MELEE","noteRu":"Быстрый удар с параметрами точности и урона при попадании. Гарантированное попадание и итоговый урон не подтверждены.","noteEn":"A quick strike with accuracy and on-hit coefficients. Guaranteed hits and final damage are unverified."},{"id":111201001,"root":{"skillType":"ENEMY","element":"NONE","learnable":true,"mana":18,"cast":0,"cooldown":10,"motion":0.5,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"martial","reqLevel":35,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["martial",35]],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,20,30],[0,0,0,0]],["EP_ONHIT_KNOCKBACK","CASTER",[0,0,0,300],[0,0,0,100]],["EP_ONHIT_STUN","CASTER",[0,0,0,4],[0,0,0,30]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":3},"weaponUse":["2H_SWORD","POLE_ARM","1H_AXE","2H_AXE","2H_BLUNT_WEAPON"]},"parentId":null,"parent":null,"childId":null,"child":null,"groupRequirement":"MELEE","noteRu":"Удар с эффектами отбрасывания и оглушения. Вероятности, длительность и итоговый урон ещё не подтверждены.","noteEn":"A strike with knockback and stun. Chances, duration and final damage remain unverified."}]);

// Source-only qualitative combat techniques show mana/cooldown taken directly
// from current game data. Freeze the entire gameplay signature EXCEPT these
// two displayed metadata values; effects, prerequisites and linked action
// contracts remain exact. Do not use for numeric damage projection.
function qualitativeSkillMetadataMatches(record,pinned){
 if(!record||!pinned)return false;
 const signed=sourceVerifiedSkillSignature(record);
 for(const field of ['mana','cooldown']){
  if(!Number.isFinite(signed[field])||signed[field]<0||
   signed[field]>(field==='mana'?10000:3600))return false;
 }
 return JSON.stringify({...signed,mana:pinned.mana,cooldown:pinned.cooldown})===
  JSON.stringify(pinned);
}
function combatTechniquePreview({skillCatalog=null,jobKey=null,level=1,
 branchMasteries={},branchCaps={},weaponKind='BARE_HAND',
 branchLabels={},englishBranches={}}={}){
 const out={rows:[],rejected:[],verified:false,sourceOnly:true};
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return out;
 for(const proof of combatTechniqueProofs){
  if(!proof.root.classes.includes(jobKey))continue;
  const skill=skillCatalog[String(proof.id)];
  const child=proof.childId?skillCatalog[String(proof.childId)]:null;
  const parent=proof.parentId?skillCatalog[String(proof.parentId)]:null;
  const linkedExact=!proof.linked||proof.linked.every(entry=>{
   const linked=skillCatalog[String(entry.id)];
   return linked?.id===entry.id&&
    qualitativeSkillMetadataMatches(linked,entry.signature);
  });
  const valid=skill?.id===proof.id&&linkedExact&&
   (!proof.groupRequirement||(proof.groupRequirement==='MELEE'&&
    skill.branchRaw==='MELEE'&&skill.branch==='martial'))&&
   qualitativeSkillMetadataMatches(skill,proof.root)&&
   (!proof.childId||(child?.id===proof.childId&&
    qualitativeSkillMetadataMatches(child,proof.child)))&&
   (!proof.parentId||(parent?.id===proof.parentId&&
    qualitativeSkillMetadataMatches(parent,proof.parent)));
  if(!valid){out.rejected.push(proof.id);continue;}
  const groupCap=meleeSourceGroupValue(branchCaps,branchCaps);
  const groupTrained=meleeSourceGroupValue(branchMasteries,branchCaps);
  const capFor=branch=>proof.groupRequirement==='MELEE'&&branch==='martial'?
   groupCap:branchCaps?.[branch];
  const rankFor=branch=>proof.groupRequirement==='MELEE'&&branch==='martial'?
   groupTrained:branchMasteries?.[branch];
  if(proof.root.reqs.some(([branch,amount])=>
   !Number.isSafeInteger(capFor(branch))||capFor(branch)<amount))continue;
  const ru=[],en=[];
  if(level<skill.charLevel){
   ru.push('Нужен уровень '+skill.charLevel);
   en.push('Requires level '+skill.charLevel);
  }
  for(const [branch,amount] of proof.root.reqs){
   const rank=rankFor(branch),cap=capFor(branch);
   if(Number.isSafeInteger(rank)&&rank>=amount&&rank<=cap)continue;
   const label=proof.groupRequirement==='MELEE'&&branch==='martial'?
    (branchLabels?.melee||'Ближний бой'):(branchLabels?.[branch]||'Мастерство');
   const labelEn=proof.groupRequirement==='MELEE'&&branch==='martial'?
    (englishBranches?.melee||'Melee'):(englishBranches?.[branch]||'mastery');
   ru.push('Нужно мастерство «'+label+'»: '+amount);
   en.push('Requires '+labelEn+' mastery: '+amount);
  }
  if(proof.root.weaponUse?.length&&!proof.root.weaponUse.includes(weaponKind)){
   ru.push('Требуется подходящее оружие');
   en.push('Requires a compatible weapon');
  }
  // This child was validated by the complete root/child signature above.
  // Show its identity in Wiki, never a guaranteed parry or block-break roll.
  const linkedPath=proof.childId&&skill.funcs.some(effect=>
   ['EP_SKILL_PARRY_COUNTER','EP_ATTACK_BLOCK_BREAK'].includes(effect.ep)&&
   effect.fv1?.[3]===proof.childId);
  out.rows.push({id:proof.id,name:skill.name,description:skill.desc||'',
   mana:skill.mana,cooldown:skill.cooldown,prerequisiteId:proof.parentId,
   noteRu:proof.noteRu,noteEn:proof.noteEn,requirementsMet:ru.length===0,
   reasonRu:ru.join(' · '),reasonEn:en.join(' · '),
   paths:linkedPath?[[proof.id,proof.childId]]:[],
   sourceOnly:true,finalAmount:null,appliedToHero:false});
 }
 return out;
}

// Additional blocking variants and magical utility spells. These source
// descriptions never modify stored hero stats or claim final combat rolls.
const specializedSkillProofs=Object.freeze([{"id":168001004,"group":"defense","root":{"skillType":"TOGGLE_RADIATION","element":"NONE","learnable":true,"mana":5,"cast":0,"cooldown":2,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1,300],"branch":"defense","reqLevel":8,"charLevel":45,"isLevelBased":false,"prereq":168001001,"powerStat":"STR","classes":["PALADIN"],"reqs":[["defense",8]],"funcs":[["EP_SKILL_BLOCKING","CASTER",[0,0,0,50],[0,0,15,20]],["EP_BLOCK_MAGIC_TARGET","TARGET",[0,0,0,50],[0,0,0,0]],["EP_DESTINE_ONHIT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION_BLOCKING","CASTER",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","CASTER",[0,0,0,2],[0,0,0,2]]],"damage":null,"weaponUse":null},"parentId":168001001,"parent":{"skillType":"TOGGLE_RADIATION","element":"NONE","learnable":true,"mana":5,"cast":0,"cooldown":2,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1,300],"branch":"defense","reqLevel":8,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["defense",8]],"funcs":[["EP_SKILL_BLOCKING","CASTER",[0,0,0,50],[0,0,0,0]],["EP_SKILL_BLOCKING_TARGET","TARGET",[0,0,0,50],[0,0,0,0]],["EP_DESTINE_ONHIT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION_BLOCKING","CASTER",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","CASTER",[0,0,0,2],[0,0,0,2]]],"damage":null,"weaponUse":null},"childId":null,"child":null,"noteRu":"Особое блокирование для паладина с дополнительным защитным действием. Точный результат не установлен.","noteEn":"Paladin's special blocking includes another defensive action. Final outcome is unknown."},{"id":168002002,"group":"defense","root":{"skillType":"TOGGLE_RADIATION","element":null,"learnable":true,"mana":10,"cast":0,"cooldown":5,"motion":1,"range":0,"rangeFromWeapon":false,"aoe":[1,300],"branch":"defense","reqLevel":41,"charLevel":45,"isLevelBased":false,"prereq":168002001,"powerStat":"STR","classes":["GENERAL"],"reqs":[["defense",41]],"funcs":[["EP_SKILL_BLOCKING","CASTER",[0,0,0,30],[0,0,0,0]],["EP_SKILL_BLOCKING_TARGET","TARGET",[0,0,0,50],[0,0,0,0]],["EP_SKILL_COUNTER_CHARGE","CASTER",[0,0,0,100],[0,0,0,100]],["EP_LOST_ACTION_DEFENSIVE_MARCH","CASTER",[0,0,0,0],[0,0,0,0]],["EP_DESTINE_ONHIT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","CASTER",[0,0,0,2],[0,0,0,2]]],"damage":null,"weaponUse":null},"parentId":168002001,"parent":{"skillType":"TOGGLE_RADIATION","element":null,"learnable":true,"mana":10,"cast":0,"cooldown":5,"motion":1,"range":0,"rangeFromWeapon":false,"aoe":[1,300],"branch":"defense","reqLevel":41,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["defense",41]],"funcs":[["EP_SKILL_BLOCKING","CASTER",[0,0,0,30],[0,0,0,0]],["EP_SKILL_BLOCKING_TARGET","TARGET",[0,0,0,50],[0,0,0,0]],["EP_MOVESPEED_SCALE","CASTER",[0,0,0,-20],[0,0,0,0]],["EP_LOST_ACTION_DEFENSIVE_MARCH","CASTER",[0,0,0,0],[0,0,0,0]],["EP_DESTINE_ONHIT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","CASTER",[0,0,0,2],[0,0,0,2]]],"damage":null,"weaponUse":null},"childId":null,"child":null,"noteRu":"Улучшенная защита во время движения с ответным действием. Итог защиты неизвестен.","noteEn":"Improved defensive movement with a counter action. Final protection is unknown."},{"id":168003001,"group":"defense","root":{"skillType":"MYSELF","element":"NONE","learnable":true,"mana":14,"cast":0,"cooldown":10,"motion":1,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"defense","reqLevel":12,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["defense",12]],"funcs":[["EP_SKILL_BLOCKING_BASH","TARGET",[0,0,0,100],[0,0,0,0]],["EP_CANCEL_BLOCKING","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"При блокировании может сбить врага с ног. Шанс срабатывания неизвестен.","noteEn":"While blocking, may knock down the opponent. Success chance is unknown."},{"id":168051001,"group":"defense","root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":20,"cast":0,"cooldown":30,"motion":0.5,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"defense","reqLevel":26,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["defense",26]],"funcs":[["EP_SKILL_BLOCKING_AUTO","TARGET",[0,0,0,20],[0,0,30,10]],["EP_DESTINE_ONHIT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_CHANGE_EQUIP","TARGET",[0,0,0,2],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Может автоматически заблокировать удар. Точная вероятность неизвестна.","noteEn":"May block an incoming hit automatically. Actual chance is unknown."},{"id":420001001,"group":"magic","root":{"skillType":"RADIATION","element":null,"learnable":true,"mana":14,"cast":1,"cooldown":7,"motion":1.5,"range":0,"rangeFromWeapon":false,"aoe":[2000,0],"branch":"embody","reqLevel":8,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["embody",8]],"funcs":[["EP_DELETE_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Помогает обнаружить невидимого противника. Точные условия обнаружения не рассчитаны.","noteEn":"Reveals hidden enemies. Exact detection conditions are not calculated."},{"id":420001002,"group":"magic","root":{"skillType":"RADIATION","element":null,"learnable":true,"mana":14,"cast":1,"cooldown":4,"motion":1.5,"range":0,"rangeFromWeapon":false,"aoe":[2000,0],"branch":"embody","reqLevel":8,"charLevel":50,"isLevelBased":false,"prereq":420001001,"powerStat":"INT","classes":["CONJURER"],"reqs":[["embody",8]],"funcs":[["EP_DELETE_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_SKILL_EXEC","TARGET",[0,0,0,420001003],[0,0,0,0]],["EP_CANCEL_SKILL_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":420001001,"parent":{"skillType":"RADIATION","element":null,"learnable":true,"mana":14,"cast":1,"cooldown":7,"motion":1.5,"range":0,"rangeFromWeapon":false,"aoe":[2000,0],"branch":"embody","reqLevel":8,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["embody",8]],"funcs":[["EP_DELETE_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"childId":420001003,"child":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_SEAL_SKILL","TARGET",[0,0,0,230001001],[0,0,0,0]],["EP_SEAL_SKILL","TARGET",[0,0,0,230001002],[0,0,0,0]],["EP_SEAL_SKILL","TARGET",[0,0,0,230002001],[0,0,0,0]],["EP_SEAL_SKILL","TARGET",[0,0,0,230002004],[0,0,0,0]],["EP_SEAL_SKILL","TARGET",[0,0,0,230002005],[0,0,0,0]]],"damage":null,"weaponUse":null},"noteRu":"Улучшенное обнаружение невидимых врагов с дополнительным воздействием на маскировку. Итог неизвестен.","noteEn":"Improved detection with additional effects on concealment. Final result is unknown."},{"id":420005001,"group":"magic","root":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":39,"cast":3.5,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":41,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["embody",41]],"funcs":[["EP_SKILL_EXEC_DIFFUSION","TARGET",[0,0,0,420005004],[0,0,0,10003]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":420005004,"child":{"skillType":"BOLT","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":2500,"rangeFromWeapon":false,"aoe":[500,4000],"branch":"embody","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":["CONJURER"],"reqs":[],"funcs":[["EP_MAGIC_DAMAGE","TARGET",[125,0,145,55],[0,0,0,0]]],"damage":{"kernel":"material","slotIndex":0},"weaponUse":null},"noteRu":"Магический удар, сила которого зависит от защиты цели. Итоговый урон неизвестен.","noteEn":"Magic attack that depends on the target's defense. Final damage is unknown."},{"id":420005002,"group":"magic","root":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":39,"cast":3.5,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":41,"charLevel":50,"isLevelBased":false,"prereq":420005001,"powerStat":"INT","classes":["CONJURER"],"reqs":[["embody",41]],"funcs":[["EP_SKILL_EXEC_DIFFUSION","TARGET",[0,0,0,420005003],[0,0,0,10003]]],"damage":null,"weaponUse":null},"parentId":420005001,"parent":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":39,"cast":3.5,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":41,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["embody",41]],"funcs":[["EP_SKILL_EXEC_DIFFUSION","TARGET",[0,0,0,420005004],[0,0,0,10003]]],"damage":null,"weaponUse":null},"childId":420005003,"child":{"skillType":"BOLT","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":2500,"rangeFromWeapon":false,"aoe":[500,4000],"branch":"embody","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":["CONJURER"],"reqs":[],"funcs":[["EP_MAGIC_DAMAGE","TARGET",[200,0,220,55],[0,0,0,0]]],"damage":{"kernel":"material","slotIndex":0},"weaponUse":null},"noteRu":"Улучшенный магический удар с изменёнными исходными параметрами. Итоговый урон неизвестен.","noteEn":"Enhanced magic strike with different source parameters. Final damage is unknown."},{"id":168053001,"group":"defense","root":{"skillType":"TOGGLE_RADIATION","element":null,"learnable":true,"mana":74,"cast":0,"cooldown":20,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,900],"branch":"defense","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"VIT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["defense",61]],"funcs":[["EP_UNABLE_CAST","TARGET",[0,0,0,0],[0,0,0,0]],["EP_UNABLE_MOVE","CASTER",[0,0,0,0],[0,0,0,0]],["EP_UNABLE_CAST","CASTER",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Запрещает применять умения игрокам поблизости. Пользователь песнопения также не может двигаться и применять умения; длительность не рассчитана.","noteEn":"Prevents nearby players from casting. The singer also cannot move or cast; duration is not calculated."},{"id":330091001,"group":"magic","root":{"skillType":"POINT","element":null,"learnable":true,"mana":93,"cast":5,"cooldown":12,"motion":0,"range":1000,"rangeFromWeapon":false,"aoe":[1,0],"branch":"exorcism","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["exorcism",71]],"funcs":[["EP_MAP_PROTECT","TARGET",[0,0,0,450],[0,0,0,330091002]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":330091002,"signature":{"skillType":"POINT","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1,0],"branch":"exorcism","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[],"funcs":[["EP_CELL_PROTECT","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"По описанию игры создаёт область отмены умений и ограничения записи позиции на карте. Итоговое действие и длительность не проверены.","noteEn":"Creates an area that cancels skills and restricts saved positions, per game text. Exact outcome and duration are unverified."},{"id":320013001,"group":"magic","root":{"skillType":"TOGGLE","element":null,"learnable":true,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"benevolence","reqLevel":0,"charLevel":50,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["ENCHANTER"],"reqs":[],"funcs":[["EP_GROUP1_SPHERE","TARGET",[0,0,0,400],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Распространяет положительный эффект героя на союзников поблизости. Какие эффекты передаются и как долго действуют, здесь не рассчитывается.","noteEn":"Shares one of the hero's active positive effects with nearby allies. Which effects transfer and their duration are not calculated."},{"id":440004001,"group":"magic","root":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":23,"cast":0.5,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":41,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["darkness",41]],"funcs":[["EP_LOST_DAMAGE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_ONDAMAGE_FIN_DAMAGE_SCALE","TARGET",[80,0,0,20],[0,0,0,0]],["EP_ONDAMAGE_ELEM_SCALE","TARGET",[80,0,0,20],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"По описанию игры усиливает следующую атаку по цели. Точный урон и порядок применения усилений не подтверждены.","noteEn":"Increases the next attack against the target, per game data. Final damage and application order are unverified."},{"id":440004002,"group":"magic","root":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":23,"cast":0.5,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":41,"charLevel":45,"isLevelBased":false,"prereq":440004001,"powerStat":"INT","classes":["CALAMITY"],"reqs":[["darkness",41]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,440004003],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":440004001,"parent":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":23,"cast":0.5,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":41,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["darkness",41]],"funcs":[["EP_LOST_DAMAGE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_ONDAMAGE_FIN_DAMAGE_SCALE","TARGET",[80,0,0,20],[0,0,0,0]],["EP_ONDAMAGE_ELEM_SCALE","TARGET",[80,0,0,20],[0,0,0,0]]],"damage":null,"weaponUse":null},"childId":null,"child":null,"linked":[{"id":440004003,"signature":{"skillType":"SPHERE","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[250,0],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,440004004],[0,0,0,0]]],"damage":null,"weaponUse":null}},{"id":440004004,"signature":{"skillType":"ENEMY","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_LOST_DAMAGE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_ONDAMAGE_FIN_DAMAGE_SCALE","TARGET",[80,0,0,20],[0,0,0,0]],["EP_ONDAMAGE_ELEM_SCALE","TARGET",[80,0,0,20],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"Улучшенный вариант умения с двумя связанными действиями. Итоговый урон и срабатывание состояния здесь не рассчитываются.","noteEn":"An upgraded variant with two chained actions. Final damage and conditional results are not calculated."},{"id":410005001,"group":"magic","root":{"skillType":"POINT","element":"FIRE","learnable":true,"mana":312,"cast":21,"cooldown":20,"motion":1.5,"range":4000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"element","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["element",61],["embody",40]],"funcs":[["EP_SKILL_EXEC_RANDPOS","TARGET",[0,0,0,410005002],[0,0,0,500]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":410005002,"signature":{"skillType":"BOLT","element":"FIRE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[550,2000],"branch":"element","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,410005003],[0,0,0,0]]],"damage":null,"weaponUse":null}},{"id":410005003,"signature":{"skillType":"SPHERE","element":"FIRE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[500,0],"branch":"element","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[200,0,250,150],[0,0,0,0]],["EP_CAUSE_STUN","TARGET",[0,0,0,4],[0,0,0,25]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}}],"noteRu":"Метеорит с двумя связанными этапами; по описанию оглушает врагов в области. Реальный урон, шанс оглушения и число поражённых целей не рассчитаны.","noteEn":"A two-stage meteor spell that stuns enemies in an area per the game description. Damage, stun chance and affected-target count are unverified."},{"id":410014001,"group":"magic","root":{"skillType":"POINT","element":"COLD","learnable":true,"mana":112,"cast":7.5,"cooldown":20,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"element","reqLevel":54,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["element",54]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,410014002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":410014002,"signature":{"skillType":"SPHERE","element":"COLD","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[500,0],"branch":"element","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[150,0,48,13],[0,0,0,0]],["EP_DESTINED_KNOCKBACK","TARGET",[0,0,0,200],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}}],"noteRu":"Ледяная область с отбрасыванием противников. Точный урон, дальность отбрасывания и площадь на сервере не подтверждены.","noteEn":"An icy area with knockback. Exact damage, knockback distance and server area are not verified."},{"id":410014003,"group":"magic","root":{"skillType":"POINT","element":"COLD","learnable":true,"mana":287,"cast":7.5,"cooldown":20,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"element","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":410014001,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["element",71]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,410014004],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":410014004,"signature":{"skillType":"SPHERE","element":"COLD","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[800,0],"branch":"element","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[200,0,110,13],[0,0,0,0]],["EP_DESTINED_KNOCKBACK","TARGET",[0,0,0,200],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}}],"noteRu":"Ледяная буря с отбрасыванием. Итоговый урон, попадание и дистанция отбрасывания не рассчитаны.","noteEn":"An ice tempest with knockback. Final damage, hit result and knockback distance are not calculated."},{"id":410022001,"group":"magic","root":{"skillType":"BOLT","element":"LIGHTNING","learnable":true,"mana":50,"cast":2,"cooldown":5,"motion":1.5,"range":3500,"rangeFromWeapon":false,"aoe":[7000,4000],"branch":"element","reqLevel":12,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["element",12]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,410022050],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":410022050,"signature":{"skillType":"SPHERE","element":"LIGHTNING","learnable":false,"mana":50,"cast":2,"cooldown":5,"motion":1.5,"range":3500,"rangeFromWeapon":false,"aoe":[600,0],"branch":"element","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[100,0,150,25],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}}],"noteRu":"Шаровая молния с атакой по области. Итоговый урон, число целей и успешность попадания неизвестны.","noteEn":"A thunder ball with an area attack. Final damage, affected targets and hit success are unknown."},{"id":410026001,"group":"magic","root":{"skillType":"POINT","element":"LIGHTNING","learnable":true,"mana":227,"cast":21,"cooldown":20,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"element","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["element",61],["exorcism",40]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,410026002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":410026002,"signature":{"skillType":"SPHERE","element":"LIGHTNING","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1000,1],"branch":"element","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[200,0,50,5],[0,0,0,0]],["EP_SKILL_EXEC_GETON","TARGET",[0,0,0,410026003],[0,0,0,0]],["EP_SKILL_EXEC","TARGET",[0,0,0,410026004],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}},{"id":410026003,"signature":{"skillType":"ENEMY","element":"LIGHTNING","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"element","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_UNABLE_MOVE","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null}},{"id":410026004,"signature":{"skillType":"ENEMY","element":"LIGHTNING","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"element","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_MOVESPEED_SCALE","TARGET",[0,0,0,-20],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"Гроза с двумя разными связанными состояниями: обездвиживание всадника и замедление других целей. Длительность и успешность не подтверждены.","noteEn":"Thunderstorm with separate mounted-target immobilization and other-target slowing effects. Duration and success are unverified."},{"id":420007001,"group":"magic","root":{"skillType":"POINT","element":"NONE","learnable":true,"mana":58,"cast":7,"cooldown":45,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["embody",61]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,420007002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":420007002,"signature":{"skillType":"SPHBOLT","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[500,0],"branch":"embody","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[60,0,80,27],[0,0,0,0]],["EP_CAUSE_SLEEP","TARGET",[0,0,0,20],[40,0,40,0]],["EP_DESTINED_KNOCKBACK","TARGET",[0,0,0,300],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}}],"noteRu":"Песчаная буря со связанными эффектами сна и отбрасывания. Точный урон, длительность сна и вероятность эффектов не рассчитаны.","noteEn":"Sandstorm with linked sleep and knockback effects. Exact damage, sleep duration and trigger chances are not calculated."},{"id":430001003,"group":"magic","root":{"skillType":"ENEMY","element":"DARK","learnable":true,"mana":50,"cast":1,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":21,"charLevel":45,"isLevelBased":false,"prereq":430001001,"powerStat":"INT","classes":["CALAMITY"],"reqs":[["darkness",21]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,430001004],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":430001004,"signature":{"skillType":"SPHERE","element":"DARK","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[250,0],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_LIFE_ABSORB","CASTER",[0,0,0,50],[0,0,0,0]],["EP_ELEMENT_DAMAGE","TARGET",[180,0,80,40],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":1},"weaponUse":null}}],"noteRu":"Атакует цель и передаёт часть её ОЗ игроку. Точный урон и размер восстановления неизвестны.","noteEn":"Attacks the target and transfers part of its HP to the caster. Final damage and restored HP are not calculated."},{"id":430052002,"group":"magic","root":{"skillType":"ENEMY","element":"DARK","learnable":true,"mana":12,"cast":2,"cooldown":5,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":8,"charLevel":45,"isLevelBased":false,"prereq":430052001,"powerStat":"SPI","classes":["CALAMITY"],"reqs":[["darkness",8]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,430052003],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":430052003,"signature":{"skillType":"SPHERE","element":"DARK","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[250,0],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[5,0,5,15],[0,0,0,0]],["EP_CAUSE_POISON","TARGET",[180,0,180,40],[0,0,30,70]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}}],"noteRu":"Атака со связанным отравлением. Шанс, длительность яда и итоговый урон не подтверждены.","noteEn":"An attack with linked poison. Success chance, poison duration and final damage are unverified."},{"id":430053003,"group":"magic","root":{"skillType":"ENEMY","element":"DARK","learnable":true,"mana":33,"cast":2.5,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":26,"charLevel":45,"isLevelBased":false,"prereq":430053001,"powerStat":"SPI","classes":["CALAMITY"],"reqs":[["darkness",26]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,430053004],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":430053004,"signature":{"skillType":"SPHERE","element":"DARK","learnable":false,"mana":0,"cast":0,"cooldown":10,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[250,0],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[40,0,40,26],[0,0,0,0]],["EP_SKILL_EXEC","TARGET",[0,0,0,430053005],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}},{"id":430053005,"signature":{"skillType":"ENEMY","element":"DARK","learnable":false,"mana":0,"cast":0,"cooldown":10,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_HEAL_LIFE_REGENERATOR","TARGET",[-4,0,-10,-4],[0,0,0,2]],["EP_STOP_NATURAL_HEAL","TARGET",[0,0,0,1],[0,0,0,1]]],"damage":null,"weaponUse":null}}],"noteRu":"Гниение повреждает цель и мешает восстановлению. Проверяются обе внутренние стадии; итоговые ОЗ/ОМ и длительность неизвестны.","noteEn":"Corruption damages the target and interferes with recovery. Both internal stages are verified; final HP/MP and duration are unknown."},{"id":430056001,"group":"magic","root":{"skillType":"POINT","element":"POISON","learnable":true,"mana":62,"cast":2,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":54,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["darkness",54]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,430056002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":430056002,"signature":{"skillType":"SPHERE","element":"POISON","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":1500,"rangeFromWeapon":false,"aoe":[200,0],"branch":"darkness","reqLevel":35,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":[],"reqs":[["darkness",35]],"funcs":[["EP_ELEMENT_DAMAGE","TARGET",[120,0,120,15],[0,0,0,0]],["EP_CAUSE_CURSE","TARGET",[0,0,0,15],[0,0,0,20]]],"damage":{"kernel":"element","slotIndex":0},"weaponUse":null}}],"noteRu":"Тёмная аура с ядовитым уроном и возможным ослаблением. Шансы и итоговый урон неизвестны.","noteEn":"A dark aura with poison damage and possible weakening. Success odds and final damage are unknown."},{"id":430058001,"group":"magic","root":{"skillType":"MYSELF","element":"DARK","learnable":true,"mana":122,"cast":3,"cooldown":10,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["darkness",71]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,430058002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":430058002,"signature":{"skillType":"RADIATION","element":"DARK","learnable":false,"mana":0,"cast":0,"cooldown":10,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[400,2],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,430058003],[0,0,0,0]]],"damage":null,"weaponUse":null}},{"id":430058003,"signature":{"skillType":"ENEMY","element":"DARK","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_AURADARK_CONSTANT","CASTER",[15,0,15,10],[0,0,0,0]],["EP_DESTINE_HIT","CASTER",[0,0,0,0],[0,0,0,0]],["EP_PLAYER_ATTACK2","TARGET",[0,0,0,1],[0,0,0,0]],["EP_SKILL_EXEC","TARGET",[0,0,0,500000004],[0,0,9,9]],["EP_SKILL_EXEC","TARGET",[0,0,0,500000003],[0,0,9,9]]],"damage":{"kernel":"physical","slotIndex":2},"weaponUse":null}},{"id":500000004,"signature":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":2000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"race","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_CAUSE_POISON","TARGET",[0,0,0,150],[0,0,0,100]]],"damage":null,"weaponUse":null}},{"id":500000003,"signature":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":2000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"race","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_CAUSE_CURSE","TARGET",[0,0,0,15],[0,0,0,100]]],"damage":null,"weaponUse":null}}],"noteRu":"Тёмная аура оружия со связанными ядом и проклятием. Проверены обе внутренние стадии и два дочерних эффекта; итоговый урон неизвестен.","noteEn":"A dark weapon aura with linked poison and curse. Both internal stages and two additional effects are verified; final damage is unknown."},{"id":440003001,"group":"magic","root":{"skillType":"POINT","element":"CHARM","learnable":true,"mana":44,"cast":2,"cooldown":30,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"charm","reqLevel":54,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["charm",54]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,440003002],[0,0,0,0]],["EP_SKILL_EXEC","TARGET",[0,0,0,440003003],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":440003002,"signature":{"skillType":"SPHERE","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[500,0],"branch":"charm","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_MOVESPEED_SCALE","TARGET",[-10,0,0,-40],[0,0,0,0]],["EP_AGILITY_CONST","TARGET",[0,0,-25,-30],[0,0,0,0]]],"damage":null,"weaponUse":null}},{"id":440003003,"signature":{"skillType":"SPHERE","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[500,0],"branch":"charm","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_DESTINED_POISON","TARGET",[360,0,100,60],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"Область замедления и отравления с двумя отдельными связанными действиями. Точный урон и длительность не рассчитаны.","noteEn":"An area that slows and poisons through two separate linked actions. Damage and duration are not calculated."},{"id":440009001,"group":"magic","root":{"skillType":"POINT","element":"NONE","learnable":true,"mana":99,"cast":4.5,"cooldown":15,"motion":0,"range":2000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"charm","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["charm",61]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,440009002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":440009002,"signature":{"skillType":"SPHERE","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[550,0],"branch":"charm","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_LOSSMANA_NOWMANA","TARGET",[13,0,13,4],[0,0,0,0]],["EP_CAUSE_SILENCE","TARGET",[0,0,0,8],[0,0,20,35]]],"damage":null,"weaponUse":null}}],"noteRu":"Уменьшает ОМ цели и может вызвать немоту. Итоговые ОМ, вероятность и длительность немоты неизвестны.","noteEn":"Reduces target MP and may cause silence. Final MP loss, silence chance and duration are unknown."},{"id":440011001,"group":"magic","root":{"skillType":"BOLT","element":null,"learnable":true,"mana":69,"cast":2,"cooldown":20,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[4500,2700],"branch":"charm","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["charm",71]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,440011002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":440011002,"signature":{"skillType":"SPHERE","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[350,0],"branch":"charm","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_CAUSE_EVIL","TARGET",[0,0,0,30],[32,0,33,15]],["EP_CAUSE_DISEASE","TARGET",[0,0,0,21],[32,0,33,15]]],"damage":null,"weaponUse":null}}],"noteRu":"В игровом источнике связаны проклятие и болезнь. Точные шансы, длительность и урон не рассчитаны.","noteEn":"The game source links curse and disease. Exact chances, duration and damage are not calculated."},{"id":330061001,"group":"magic","root":{"skillType":"POINT","element":"HOLY","learnable":true,"mana":132,"cast":6,"cooldown":60,"motion":1.5,"range":1250,"rangeFromWeapon":false,"aoe":[0,0],"branch":"exorcism","reqLevel":54,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["exorcism",54]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,330061002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":330061002,"signature":{"skillType":"SPHERE","element":"HOLY","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[750,2],"branch":"exorcism","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_MAGIC_RESISTANCE_SCALE","TARGET",[0,0,0,-50],[0,0,0,0]],["EP_ELEMENT_DAMAGE","TARGET",[50,0,50,5],[0,0,0,0]],["EP_ELEMENT_DAMAGE","TARGET",[50,0,50,5],[0,0,0,0]],["EP_ELEMENT_DAMAGE","TARGET",[50,0,50,5],[0,0,0,0]]],"damage":{"kernel":"element","slotIndex":1},"weaponUse":null}}],"noteRu":"Несколько световых атак поражают противников рядом с героем. Достоверный урон и количество поражённых целей пока неизвестны.","noteEn":"Several rays strike nearby enemies. Final damage and affected-target count are unverified."},{"id":330081001,"group":"magic","root":{"skillType":"POINT","element":null,"learnable":true,"mana":41,"cast":5,"cooldown":10,"motion":1.5,"range":1000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"exorcism","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["exorcism",61]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,330081002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"linked":[{"id":330081002,"signature":{"skillType":"SPHERE","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[400,0],"branch":"exorcism","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_REMOVE_MAPOBJ","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"Удаляет призванные объекты в области действия по записи игры. Точная успешность и доступные типы объектов неизвестны.","noteEn":"Removes summoned map objects in an area, according to game data. Actual success and affected object types are unverified."}]);
function specializedSkillPreview({skillCatalog=null,jobKey=null,level=1,
 branchCaps={},branchMasteries={},branchLabels={},englishBranches={}}={}){
 const out={defense:[],magic:[],rejected:[],verified:false,sourceOnly:true};
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return out;
 for(const proof of specializedSkillProofs){
  if(!proof.root.classes.includes(jobKey))continue;
  const source=skillCatalog[String(proof.id)];
  const parent=proof.parentId?skillCatalog[String(proof.parentId)]:null;
  const child=proof.childId?skillCatalog[String(proof.childId)]:null;
  const linkedExact=!proof.linked||proof.linked.every(entry=>{
   const linked=skillCatalog[String(entry.id)];
   if(linked?.id!==entry.id)return false;
   const signed=sourceVerifiedSkillSignature(linked);
   const historical=qualitativeSkillMetadataMatches(linked,entry.signature);
   // Only the current D1 Silent Storm child changes mana-drain FV1
   // and adds a knockback effect. Every linked field is still gated.
   const latest=entry.id===440009002&&
    qualitativeSkillMetadataMatches(linked,{...entry.signature,funcs:[
     ['EP_LOSSMANA_NOWMANA','TARGET',[8,0,8,2],[0,0,0,0]],
     ['EP_CAUSE_SILENCE','TARGET',[0,0,0,8],[0,0,20,35]],
     ['EP_DESTINED_KNOCKBACK','TARGET',[0,0,0,-100],[0,0,0,0]]
    ]});
   return historical||latest;
  });
  const currentSilence=proof.id===440009001&&
   sourceVerifiedSkillSignature(skillCatalog['440009002'])?.funcs?.length===3&&
   linkedExact;
  const signature=sourceVerifiedSkillSignature(source);
  const oldProof=qualitativeSkillMetadataMatches(source,proof.root);
  // Current D1 Plague only changes BOLT→ENEMY and root AoE.
  // Keep its exact linked curse/disease child independent.
  const newPlague=proof.id===440011001&&
   qualitativeSkillMetadataMatches(source,
    {...proof.root,skillType:'ENEMY',aoe:[0,0]});
  // Only Psychic Blade's verified 50-level variant changes its action
  // timer in D1: cast 3.5 -> 2, cooldown 10 -> 12. Preserve all
  // other fields and linked child/parent signatures as exact gates.
  const newBlade=proof.id===420005002&&
   qualitativeSkillMetadataMatches(source,
    {...proof.root,cast:2,cooldown:12});
  const valid=source?.id===proof.id&&linkedExact&&(oldProof||newBlade||newPlague)&&
   (!proof.parentId||(parent?.id===proof.parentId&&
    qualitativeSkillMetadataMatches(parent,proof.parent)))&&
   (!proof.childId||(child?.id===proof.childId&&
    qualitativeSkillMetadataMatches(child,proof.child)));
  if(!valid){out.rejected.push(proof.id);continue;}
  if(proof.root.reqs.some(([branch,amount])=>
   !Number.isSafeInteger(branchCaps?.[branch])||branchCaps[branch]<amount))continue;
  const ru=[],en=[];
  if(level<source.charLevel){
   ru.push('Нужен уровень '+source.charLevel);
   en.push('Requires level '+source.charLevel);
  }
  for(const [branch,amount] of proof.root.reqs){
   const rank=branchMasteries?.[branch],cap=branchCaps?.[branch];
   if(Number.isSafeInteger(rank)&&rank>=amount&&rank<=cap)continue;
   ru.push('Нужно мастерство «'+(branchLabels?.[branch]||'Мастерство')+'»: '+amount);
   en.push('Requires '+(englishBranches?.[branch]||'mastery')+': '+amount);
  }
  // Full identity, root/child actions and class gates were checked above.
  // Diffusion is a link, NOT a source-confirmed hit, count or damage total.
  const linkedPath=proof.childId&&source.funcs.some(effect=>
   ['EP_SKILL_EXEC_DIFFUSION','EP_SKILL_EXEC'].includes(effect.ep)&&
   effect.fv1?.[3]===proof.childId);
  out[proof.group].push({id:proof.id,name:source.name,description:source.desc||'',
   mana:source.mana,cooldown:source.cooldown,prerequisiteId:proof.parentId,
   noteRu:currentSilence?
    proof.noteRu+' Также указан эффект отталкивания; итог не рассчитан.':proof.noteRu,
   noteEn:currentSilence?
    proof.noteEn+' A knockback effect is also listed; the final result is unknown.':proof.noteEn,
   requirementsMet:ru.length===0,
   reasonRu:ru.join(' · '),reasonEn:en.join(' · '),
   paths:linkedPath?[[proof.id,proof.childId]]:[],
   sourceOnly:true,finalAmount:null,appliedToHero:false});
 }
 return out;
}

// Source-only support, target exchange, cleansing and dispel rules.
// Inventory counts are source facts; live status rolls remain unknown.
const supportSkillProofs=Object.freeze([{"id":310003001,"group":"help","root":{"skillType":"ALLY","element":null,"learnable":true,"mana":65,"cast":5,"cooldown":30,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"benevolence","reqLevel":0,"charLevel":35,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":["CLERIC","ENCHANTER","PRIEST"],"reqs":[],"funcs":[["EP_RAISE_DEAD","TARGET",[5,5,5,5],[0,0,0,0]],["EP_CONSUME_ITEM","CASTER",[0,0,0,50059],[0,0,0,3]],["EP_CANCEL_UNDEAD","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Возвращает павшего союзника в бой. Количество восстановленных ОЗ не рассчитывается.","noteEn":"Revives a fallen ally. The amount of restored HP is not calculated."},{"id":310011001,"group":"help","root":{"skillType":"ALLY","element":null,"learnable":true,"mana":15,"cast":1,"cooldown":3,"motion":1.5,"range":3500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"benevolence","reqLevel":12,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["benevolence",12]],"funcs":[["EP_RECOVERY_POISON","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Предназначено для снятия отравления с союзника. Итоговое действие на сервере не проверено.","noteEn":"Removes poison from an ally. Exact server outcome is not verified."},{"id":310012001,"group":"help","root":{"skillType":"ALLY","element":null,"learnable":true,"mana":18,"cast":1,"cooldown":3,"motion":1.5,"range":3500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"benevolence","reqLevel":26,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["benevolence",26]],"funcs":[["EP_RECOVERY_SLEEP","TARGET",[0,0,0,0],[0,0,0,0]],["EP_RECOVERY_STUN","TARGET",[0,0,0,0],[0,0,0,0]],["EP_RECOVERY_NUMB","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Предназначено для снятия сна, оглушения и заморозки с союзника.","noteEn":"Removes sleep, stun and freeze from an ally."},{"id":330101001,"group":"help","root":{"skillType":"PARTY_SINGLE","element":null,"learnable":true,"mana":50,"cast":3,"cooldown":0.5,"motion":0,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"exorcism","reqLevel":61,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"SPI","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["exorcism",61],["blessing",20]],"funcs":[["EP_SKILL_SUBSTITUTE_MANA","TARGET",[0,0,0,2500],[0,0,0,0]],["EP_LOST_DIST","TARGET",[0,0,0,2500],[0,0,0,0]],["EP_LOST_DIST_HEAL_CASTER","CASTER",[0,0,0,2500],[0,0,0,0]],["EP_LOST_MAPCHANGE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_EFFECT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_CANCEL_IDENTITY","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Позволяет союзнику использовать ваши ОМ. Точные правила расхода и длительность не рассчитаны.","noteEn":"Lets an ally use your MP. Exact spending rules and duration are not calculated."},{"id":330071001,"group":"magic","root":{"skillType":"ENEMY","element":null,"learnable":true,"mana":16,"cast":2,"cooldown":10,"motion":1.5,"range":1250,"rangeFromWeapon":false,"aoe":[0,0],"branch":"exorcism","reqLevel":0,"charLevel":45,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":["EXORCIST"],"reqs":[],"funcs":[["EP_CANCEL_IDENTITY","TARGET",[0,0,0,0],[0,0,0,0]],["EP_MANA_CHANGE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_CANCEL_NOTPT","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Обмен ОМ с целью. Точные суммы после обмена не рассчитаны.","noteEn":"Swaps MP with the target. Resulting values are not calculated."},{"id":330072001,"group":"magic","root":{"skillType":"ENEMY","element":null,"learnable":true,"mana":21,"cast":1,"cooldown":10,"motion":0,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"exorcism","reqLevel":0,"charLevel":50,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["EXORCIST"],"reqs":[],"funcs":[["EP_SWAP_EFFECT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_CANCEL_IDENTITY","TARGET",[0,0,0,0],[0,0,0,0]],["EP_CANCEL_NOTPT","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Обмен магическими эффектами с целью. Итоговый набор эффектов неизвестен.","noteEn":"Swaps magical effects with the target. Final effects are not calculated."},{"id":440002001,"group":"magic","root":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":26,"cast":1,"cooldown":15,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":33,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["darkness",33]],"funcs":[["EP_REMOVE_FINE_EFFECT","TARGET",[0,0,100,0],[0,0,0,15]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"childId":null,"child":null,"noteRu":"Снимает положительные магические эффекты цели. Условия успеха не рассчитаны.","noteEn":"Removes positive magic effects from the target. Success conditions are unknown."},{"id":440002002,"group":"magic","root":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":26,"cast":1,"cooldown":15,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":33,"charLevel":45,"isLevelBased":false,"prereq":440002001,"powerStat":"INT","classes":["CALAMITY"],"reqs":[["darkness",33]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,440002003],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":440002001,"parent":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":26,"cast":1,"cooldown":15,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":33,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["darkness",33]],"funcs":[["EP_REMOVE_FINE_EFFECT","TARGET",[0,0,100,0],[0,0,0,15]]],"damage":null,"weaponUse":null},"childId":440002003,"child":{"skillType":"SPHERE","element":"CHARM","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[250,0],"branch":"darkness","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_REMOVE_FINE_EFFECT","TARGET",[0,0,100,0],[0,0,0,15]]],"damage":null,"weaponUse":null},"noteRu":"Улучшенное рассеивание через связанное игровое действие. Точные условия успеха неизвестны.","noteEn":"Enhanced dispel through a linked action. Exact success conditions are unknown."}]);
function supportEffectPreview({skillCatalog=null,jobKey=null,level=1,
 branchCaps={},branchMasteries={},branchLabels={},englishBranches={}}={}){
 const out={help:[],magic:[],rejected:[],verified:false,sourceOnly:true};
 if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
  level<1||level>plannerMaxLevel())return out;
 for(const proof of supportSkillProofs){
  if(!proof.root.classes.includes(jobKey))continue;
  const source=skillCatalog[String(proof.id)],
   parent=proof.parentId?skillCatalog[String(proof.parentId)]:null,
   child=proof.childId?skillCatalog[String(proof.childId)]:null;
  const exact=source?.id===proof.id&&
   (proof.id===310003001?
    sourceVerifiedEffectQuantityMatches(source,proof.root,'EP_CONSUME_ITEM','CASTER'):
    qualitativeSkillMetadataMatches(source,proof.root))&&
   (!proof.parentId||(parent?.id===proof.parentId&&
    qualitativeSkillMetadataMatches(parent,proof.parent)))&&
   (!proof.childId||(child?.id===proof.childId&&
    qualitativeSkillMetadataMatches(child,proof.child)));
  if(!exact){out.rejected.push(proof.id);continue;}
  if(proof.root.reqs.some(([branch,amount])=>
   !Number.isSafeInteger(branchCaps?.[branch])||branchCaps[branch]<amount))continue;
  const ru=[],en=[];
  if(level<source.charLevel){
   ru.push('Нужен уровень '+source.charLevel);
   en.push('Requires level '+source.charLevel);
  }
  for(const [branch,amount] of proof.root.reqs){
   const rank=branchMasteries?.[branch],cap=branchCaps?.[branch];
   if(Number.isSafeInteger(rank)&&rank>=amount&&rank<=cap)continue;
   ru.push('Нужно мастерство «'+(branchLabels?.[branch]||'Мастерство')+'»: '+amount);
   en.push('Requires '+(englishBranches?.[branch]||'mastery')+': '+amount);
  }
  const consume=source.funcs.filter(f=>f.ep==='EP_CONSUME_ITEM'&&f.dir==='CASTER');
  const sourceItem=proof.id===310003001&&consume.length===1?consume[0]:null;
  if(proof.id===310003001&&(
   !Number.isSafeInteger(sourceItem?.fv1?.[3])||
   !Number.isSafeInteger(sourceItem?.fv2?.[3])||sourceItem.fv2[3]<=0)){
   out.rejected.push(proof.id);continue;
  }
  out[proof.group].push({id:proof.id,name:source.name,
   mana:source.mana,cooldown:source.cooldown,prerequisiteId:proof.parentId,
   requiredItemId:sourceItem?.fv1?.[3]??null,
   requiredItemCount:sourceItem?.fv2?.[3]??null,
   noteRu:proof.noteRu,noteEn:proof.noteEn,requirementsMet:ru.length===0,
   reasonRu:ru.join(' · '),reasonEn:en.join(' · '),
   sourceOnly:true,finalAmount:null,appliedToHero:false,inventoryChecked:false});
 }
 return out;
}

 // Canonical contextual actions: detect, conceal and summon a mount.
 // They never modify permanent hero stats or prove final server outcomes.
 const situationalSkillProofs=Object.freeze([{"id":213606001,"group":"stealth","root":{"skillType":"TOGGLE","element":null,"learnable":true,"mana":44,"cast":0.5,"cooldown":20,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"archery","reqLevel":0,"charLevel":45,"isLevelBased":true,"prereq":null,"powerStat":"DEX","classes":["PREDATOR"],"reqs":[],"funcs":[["EP_SEE_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_ONHIT_INVISIBLE_KILLER","TARGET",[0,0,0,100],[0,0,0,0]],["EP_UNABLE_MOVE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_TOGGLE","TARGET",[0,0,0,3],[0,0,-2,3]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Помогает замечать скрытых противников. Во время действия движение ограничено; итоговый урон неизвестен.","noteEn":"Helps spot hidden enemies. Movement is restricted while active; final damage is unknown."},{"id":220007001,"group":"stealth","root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":44,"cast":0.5,"cooldown":20,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"alchemy","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["alchemy",71]],"funcs":[["EP_FIND_TRAP","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Помогает обнаруживать вражеские ловушки. Дальность обнаружения и результат не рассчитаны.","noteEn":"Helps reveal enemy traps. Detection range and outcome are not calculated."},{"id":230001001,"group":"stealth","root":{"skillType":"TOGGLE","element":"NONE","learnable":true,"mana":24,"cast":0,"cooldown":3,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1,0],"branch":"assassin","reqLevel":0,"charLevel":18,"isLevelBased":true,"prereq":null,"powerStat":"AGI","classes":["AGENT","ARCHER","ASSASSIN","DISTURBANCE","PREDATOR","SCOUT","SNIPER"],"reqs":[],"funcs":[["EP_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION","TARGET",[0,0,0,233001001],[0,0,0,0]],["EP_LOST_ATK_END","TARGET",[0,0,0,0],[0,0,0,0]],["EP_STOP_NATURAL_HEAL","TARGET",[0,0,0,1],[0,0,0,0]],["EP_TOGGLE","TARGET",[0,0,0,2],[0,0,0,2]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Позволяет скрыться, оставаясь на месте. Продолжительность и условия обнаружения не рассчитаны.","noteEn":"Lets you hide while staying still. Duration and detection conditions are not calculated."},{"id":230002004,"group":"stealth","root":{"skillType":"TOGGLE","element":null,"learnable":true,"mana":45,"cast":2,"cooldown":30,"motion":0.5,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"assassin","reqLevel":0,"charLevel":45,"isLevelBased":true,"prereq":230002001,"powerStat":"AGI","classes":["ASSASSIN"],"reqs":[],"funcs":[["EP_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION_NOTMOVE2","TARGET",[0,0,0,233001001],[0,0,0,0]],["EP_LOST_ATK_END","TARGET",[0,0,0,0],[0,0,0,0]],["EP_HEAL_TIME_SCALE","TARGET",[0,0,0,-80],[0,0,0,0]],["EP_TOGGLE","TARGET",[0,0,0,3],[0,0,0,2]]],"damage":null,"weaponUse":null},"parentId":230002001,"parent":{"skillType":"TOGGLE","element":null,"learnable":true,"mana":45,"cast":2,"cooldown":30,"motion":0.5,"range":0,"rangeFromWeapon":false,"aoe":[1,0],"branch":"assassin","reqLevel":0,"charLevel":20,"isLevelBased":true,"prereq":null,"powerStat":"AGI","classes":["AGENT","ASSASSIN","DISTURBANCE"],"reqs":[],"funcs":[["EP_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION_NOTMOVE","TARGET",[0,0,0,233001001],[0,0,0,0]],["EP_MOVESPEED_SCALE","TARGET",[0,0,0,-20],[0,0,0,0]],["EP_LOST_ATK_END","TARGET",[0,0,0,0],[0,0,0,0]],["EP_STOP_NATURAL_HEAL","TARGET",[0,0,0,1],[0,0,0,0]],["EP_TOGGLE","TARGET",[0,0,0,3],[0,0,0,2]]],"damage":null,"weaponUse":null},"noteRu":"Позволяет передвигаться скрытно. Итоговое восстановление и условия обнаружения не рассчитаны.","noteEn":"Allows movement while hidden. Final recovery and detection conditions are not calculated."},{"id":520000001,"group":"other","root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":22,"cast":3,"cooldown":180,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"riding","reqLevel":20,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["riding",20]],"funcs":[["EP_CANCEL_NEAR_OBB","TARGET",[0,0,0,200],[0,0,0,0]],["EP_HORSE_CALL","TARGET",[0,0,0,0],[0,0,0,0]],["EP_CANCEL_NEAR_OBB","TARGET",[0,0,0,200],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Позволяет вызвать коня там, где доступна верховая езда. Возможность вызова зависит от места.","noteEn":"Summons a mount where riding is allowed. Whether it can be summoned depends on the area."},{"id":100059001,"group":"other","root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":19,"cast":0,"cooldown":9,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"thrust","reqLevel":0,"charLevel":45,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["DRAGOON"],"reqs":[],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,100059004],[0,0,0,0]],["EP_CONSUME_MOMENT","CASTER",[0,0,0,2],[0,0,0,0]]],"damage":null,"weaponUse":["LANCE","POLE_ARM"]},"parentId":null,"parent":null,"linked":[{"id":100059004,"signature":{"skillType":"BREATH","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[1000,200],"branch":"thrust","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":[],"reqs":[],"funcs":[["EP_SKILL_EXEC_GETON","TARGET",[0,0,0,100059002],[0,0,0,0]],["EP_SKILL_EXEC","TARGET",[0,0,0,100059003],[0,0,0,0]]],"damage":null,"weaponUse":["LANCE","POLE_ARM"]}},{"id":100059002,"signature":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,300,50],[0,0,0,0]],["EP_ONHIT_KNOCKBACK","CASTER",[0,0,0,200],[0,0,0,100]],["EP_ONHIT_TUMBLE","CASTER",[0,0,0,100],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":3},"weaponUse":["LANCE","POLE_ARM"]}},{"id":100059003,"signature":{"skillType":"ENEMY","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":true,"aoe":[0,0],"branch":"thrust","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":[],"reqs":[],"funcs":[["EP_ONHIT_DAMAGE_SCALE","CASTER",[0,0,300,50],[0,0,0,0]],["EP_ONHIT_UNSEAT","CASTER",[0,0,40,30],[0,0,0,0]],["EP_PLAYER_ATTACK","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":{"kernel":"physical","slotIndex":2},"weaponUse":["LANCE","POLE_ARM"]}}],"noteRu":"Особая атака всадника с несколькими связанными действиями. Итоговый урон и точный смысл отдельного ресурса не установлены.","noteEn":"A mounted attack with several linked actions. Final damage and exact resource behavior are not established."},{"id":220006001,"group":"other","root":{"skillType":"MYSELF","element":"NONE","learnable":true,"mana":31,"cast":0,"cooldown":30,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"alchemy","reqLevel":50,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["alchemy",50]],"funcs":[["EP_CONSUME_ITEM","TARGET",[0,0,0,50056],[0,0,0,1]],["EP_ONHIT_CASTING_TARGET","TARGET",[0,0,0,220006002],[0,0,0,100]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"linked":[{"id":220006002,"signature":{"skillType":"ALLY","element":"NONE","learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"alchemy","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":0,"powerStat":"DEX","classes":[],"reqs":[],"funcs":[["EP_SKILL_DELAY_FIN","TARGET",[0,0,0,-100],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"Согласно игровым данным, для действия нужен расходный предмет. Итоговый результат воздействия на противника не установлен.","noteEn":"The game records a required item for the linked attack action. Actual effects on the enemy are not calculated."},{"id":520004001,"group":"other","root":{"skillType":"TOGGLE","element":null,"learnable":true,"mana":5,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"riding","reqLevel":31,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["riding",31]],"funcs":[["EP_HORSE_PROTECT","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_CHANGE_EQUIP","TARGET",[0,0,0,2],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"linked":[],"noteRu":"Защитное действие для коня. Итоговая защита и точные условия действия не рассчитаны.","noteEn":"A protective mount action. Final damage reduction and activation conditions are not calculated."},{"id":410000301,"group":"other","root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":10,"cast":1,"cooldown":5,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[500,0],"branch":"embody","reqLevel":0,"charLevel":45,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":["CONJURER"],"reqs":[],"funcs":[["EP_CANCEL_MEMORIZE_IN_MAP","TARGET",[0,0,0,0],[0,0,0,0]],["EP_WARP_MEMORY","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Дополнительный портал на той же территории, что и первый. Место назначения и ограничения перехода пока не рассчитаны.","noteEn":"An additional saved portal in the same territory as the first. Destination and travel restrictions are not calculated."},{"id":410000201,"group":"other","root":{"skillType":"MYSELF","element":null,"learnable":true,"mana":24,"cast":2,"cooldown":300,"motion":1.5,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":0,"charLevel":45,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":["CONJURER"],"reqs":[],"funcs":[["EP_CANCEL_MEMORIZE_IN_MAP","TARGET",[0,0,0,0],[0,0,0,0]],["EP_SKILL_EXEC","TARGET",[0,0,0,410000202],[0,0,0,0]],["EP_CANCEL_RESTRICT_MAP","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"linked":[{"id":410000202,"signature":{"skillType":"POINT","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_WARP_POTAL","TARGET",[0,0,0,410000203],[0,0,0,0]]],"damage":null,"weaponUse":null}},{"id":410000203,"signature":{"skillType":"POINT","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"INT","classes":[],"reqs":[],"funcs":[["EP_WARP_POTAL_EXIT","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"Создаёт портал между сохранённой точкой и местом героя. Успешность перехода, выбор точки и ограничения карты здесь не проверяются.","noteEn":"Creates a portal between a saved location and the hero's position. Destination selection, travel success and map restrictions are not verified."},{"id":240003001,"group":"stealth","root":{"skillType":"POINT","element":null,"learnable":true,"mana":10,"cast":1,"cooldown":10,"motion":1,"range":700,"rangeFromWeapon":false,"aoe":[300,0],"branch":"trap","reqLevel":8,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"DEX","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["trap",8]],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,240003002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"linked":[{"id":240003002,"signature":{"skillType":"SPHERE","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[325,0],"branch":"trap","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"DEX","classes":[],"reqs":[],"funcs":[["EP_REMOVE_TRAP","TARGET",[0,0,0,0],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"Обезвреживает ловушки в области действия, включая союзные — по описанию игры. Успех применения и фактический радиус на сервере не подтверждены.","noteEn":"Disarms traps in an area, including allied traps, according to the game description. Actual success and server radius are unverified."},{"id":420009001,"group":"other","root":{"skillType":"POINT","element":null,"learnable":true,"mana":192,"cast":2,"cooldown":60,"motion":1.5,"range":300,"rangeFromWeapon":false,"aoe":[0,0],"branch":"embody","reqLevel":71,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"STR","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["embody",71]],"funcs":[["EP_POP_EVILPLANT","TARGET",[0,0,0,99101],[0,0,0,99101]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Вызывает растение, атакующее противников. Урон, время существования и условия появления не рассчитаны.","noteEn":"Summons a plant that attacks enemies. Damage, lifetime and spawn conditions are not calculated."},{"id":440010001,"group":"other","root":{"skillType":"ENEMY","element":"CHARM","learnable":true,"mana":58,"cast":1,"cooldown":10,"motion":1.5,"range":2500,"rangeFromWeapon":false,"aoe":[0,0],"branch":"charm","reqLevel":0,"charLevel":50,"isLevelBased":true,"prereq":null,"powerStat":"SPI","classes":["JESTER"],"reqs":[],"funcs":[["EP_HORSE_LEG_CONST","TARGET",[0,0,0,-4],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Замедляет коня противника. В игровых данных указан отрицательный параметр −4; перевод в скорость движения не подтверждён.","noteEn":"Slows the enemy's mount. The game source records a −4 parameter; the conversion to movement speed is unverified."},{"id":240006001,"group":"other","root":{"skillType":"POINT","element":null,"learnable":true,"mana":46,"cast":1.5,"cooldown":8,"motion":0,"range":200,"rangeFromWeapon":false,"aoe":[1,0],"branch":"trap","reqLevel":50,"charLevel":0,"isLevelBased":false,"prereq":null,"powerStat":"INT","classes":["ACOLYTE","AGENT","ARCHER","ASCETIC","ASSASSIN","CALAMITY","CLERIC","CONJURER","DARKROAR","DISTURBANCE","DRAGOON","ENCHANTER","EXORCIST","GENERAL","GLADIATOR","JESTER","JUGGERNAUT","KNIGHT","MAGE","MONK","PALADIN","PREDATOR","PRIEST","SCOUT","SNIPER","WARLOCK","WARRIOR","WIZARD"],"reqs":[["trap",50]],"funcs":[["EP_GROUP0_INVINCIBILITY","TARGET",[0,0,0,160],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"noteRu":"Создаёт область, прерывающую действия игроков, согласно описанию игры. Точная область, защита и время действия не рассчитаны.","noteEn":"Creates an area that interrupts player actions, per the game description. Exact area, protection and duration are not calculated."},{"id":430059001,"group":"stealth","root":{"skillType":"PARTY_ALL","element":null,"learnable":true,"mana":240,"cast":3,"cooldown":120,"motion":0,"range":1000,"rangeFromWeapon":false,"aoe":[0,0],"branch":"darkness","reqLevel":0,"charLevel":50,"isLevelBased":true,"prereq":null,"powerStat":"STR","classes":["CALAMITY"],"reqs":[],"funcs":[["EP_SKILL_EXEC","TARGET",[0,0,0,230001002],[0,0,0,0]]],"damage":null,"weaponUse":null},"parentId":null,"parent":null,"linked":[{"id":230001002,"signature":{"skillType":"MYSELF","element":null,"learnable":false,"mana":0,"cast":0,"cooldown":0,"motion":0,"range":0,"rangeFromWeapon":false,"aoe":[0,0],"branch":"assassin","reqLevel":0,"charLevel":0,"isLevelBased":true,"prereq":null,"powerStat":"AGI","classes":[],"reqs":[],"funcs":[["EP_INVISIBLE","TARGET",[0,0,0,0],[0,0,0,0]],["EP_LOST_ACTION","TARGET",[0,0,0,233001001],[0,0,0,0]],["EP_LOST_ATK_END","TARGET",[0,0,0,0],[0,0,0,0]],["EP_STOP_NATURAL_HEAL","TARGET",[0,0,0,1],[0,0,0,0]]],"damage":null,"weaponUse":null}}],"noteRu":"Накладывает скрытность на игроков группы поблизости. Условия обнаружения и точная длительность не рассчитаны.","noteEn":"Applies invisibility to nearby party members. Detection rules and exact duration are not calculated."}]);
 function situationalSkillPreview({skillCatalog=null,jobKey=null,level=1,
  branchCaps={},branchMasteries={},branchLabels={},englishBranches={},
  weaponKind='BARE_HAND'}={}){
  const out={stealth:[],other:[],rejected:[],verified:false,sourceOnly:true};
  if(!skillCatalog||typeof jobKey!=='string'||!Number.isSafeInteger(level)||
   level<1||level>plannerMaxLevel())return out;
  for(const proof of situationalSkillProofs){
   if(!proof.root.classes.includes(jobKey))continue;
   const source=skillCatalog[String(proof.id)],
    parent=proof.parentId?skillCatalog[String(proof.parentId)]:null;
   const linkedExact=!proof.linked||proof.linked.every(entry=>{
    const linked=skillCatalog[String(entry.id)];
    return linked?.id===entry.id&&
     qualitativeSkillMetadataMatches(linked,entry.signature);
   });
   const exact=source?.id===proof.id&&
    qualitativeSkillMetadataMatches(source,proof.root)&&
    linkedExact&&
    (!proof.parentId||(parent?.id===proof.parentId&&
     qualitativeSkillMetadataMatches(parent,proof.parent)));
   if(!exact){out.rejected.push(proof.id);continue;}
   if(proof.root.reqs.some(([branch,amount])=>
    !Number.isSafeInteger(branchCaps?.[branch])||branchCaps[branch]<amount))continue;
   const ru=[],en=[];
   if(level<source.charLevel){
    ru.push('Нужен уровень '+source.charLevel);
    en.push('Requires level '+source.charLevel);
   }
   for(const [branch,amount] of proof.root.reqs){
    const rank=branchMasteries?.[branch],cap=branchCaps?.[branch];
    if(Number.isSafeInteger(rank)&&rank>=amount&&rank<=cap)continue;
    ru.push('Нужно мастерство «'+(branchLabels?.[branch]||'Мастерство')+'»: '+amount);
    en.push('Requires '+(englishBranches?.[branch]||'mastery')+': '+amount);
   }
   if(proof.root.weaponUse?.length&&!proof.root.weaponUse.includes(weaponKind)){
    ru.push('Требуется подходящее оружие');
    en.push('Requires a compatible weapon');
   }
   const item=proof.id===220006001?
    source.funcs.find(f=>f.ep==='EP_CONSUME_ITEM'&&f.fv1?.[3]===50056):null;
   const sourceResource=proof.id===100059001?
    source.funcs.find(f=>f.ep==='EP_CONSUME_MOMENT'):null;
   out[proof.group].push({id:proof.id,name:source.name,
    mana:source.mana,cooldown:source.cooldown,prerequisiteId:proof.parentId,
    requiredItemId:item?.fv1?.[3]??null,
    requiredItemCount:item?.fv2?.[3]??null,
    specialResourceValue:sourceResource?.fv1?.[3]??null,
    inventoryChecked:false,
    noteRu:proof.noteRu,noteEn:proof.noteEn,requirementsMet:ru.length===0,
    reasonRu:ru.join(' · '),reasonEn:en.join(' · '),
    sourceOnly:true,finalAmount:null,appliedToHero:false});
  }
  return out;
 }
root.PandoraOSCalculator=Object.freeze({selfBuffSource,nextMagicConcentrationPreview,ordinarySkillExecLinks,ordinarySkillExecMatches,racialCombatSourcePreview,alliedFreeWindPreview,alliedHpPulsePreview,alliedRecipientPreviews,alliedBuffSource,alliedNaturalRecoveryPreview,alliedInspirationPreview,alliedPeaceSongPreview,skillExecutionChains,craftingSkillPreview,trapSkillCostPreview,tacticalSkillPreview,rangedAmmoPreview,combatTechniquePreview,specializedSkillPreview,supportEffectPreview,situationalSkillPreview,statusApplicationPreview,enemyDebuffPreview,complexSkillSourcePreview,priestCastPreviews,priestSourceAvailability,movementSkillSourcePreview,utilitySkillSourcePreview,scalingSkillPreview,directStrikeCoefficientPreview,elementalSpellCoefficientPreview,defensiveSkillPreview,resistanceSkillChoices,resistanceSkillSelection,resistanceSkillPreview,encouragementBonus,guildPassiveAtLevel,racialStatusSourcePreview,
 characterAttackBranch,solveWeaponPen,
 base,statAllocationValue,characterSheetPhysicalAttackRange,classBase,classBaseComponents,bonusFor,halfToEven,effectiveAbility,gatherEffects,refinementEffects,attributeBuffBonus,guildRates,honorTitles,selectedHonor,potionRecovery,potionPreview,resistancePreview,regenerationPreview,combatPreview,racialWeaponPreview,incredibleStrengthPreview,weaponAttackPreview,defensePreview,equippedCombatModifiers,magicAttackPreview,sourceEffects,activeCombatSkills,combatSkillIds,combatSkillSource,supportSkillIds,supportSkillSource,supportSkillAvailability,
 recoveryAmountPreview,healingSkillPreview,healingSpellsPreview,healingActionPreview,periodicRecoveryPreview,consumableRecoveryPreview,consumableSkillPreview,statusCurePreview,harmfulConsumablePreview,gemstonePreview,legacyBuffPreview,songSkillPreview,secondaryEffectsPreview,auraDamagePreview,attackRangePreview,skillAttackRangePreview,racialUtilityPreview,elementalMagicPreview,elementalRefinementPreview,mountedReleasePreview,unisonPreview,effectCoverage,targetResistancePreview,conditionalProcPreview,experienceBonusPreview,battleMapCloakPreview,specialEquipmentPreview,deduplicateProcDescriptions,wardingStatusPassive,dynamicSkillContracts,dynamicSkillSourceMatches
});
})(typeof window==='undefined'?globalThis:window);
