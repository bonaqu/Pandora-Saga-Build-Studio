(function(root){
'use strict';
// Presentation-only interpretation of independent loot groups.
// Never normalize game probabilities, infer missing chances, or mutate the source.

// Descending source-listed chance, then original order for equal or unknown
// entries. Each roll stays in its own independent group; no fake aggregate
// probability, no reordering of the source and no changes to editor indices.
const chanceKey=row=>typeof row?.p==='number'&&Number.isFinite(row.p)&&
 row.p>=0&&row.p<=100?row.p:Number.NEGATIVE_INFINITY;
// Visual order only: never replace editor indices or rewrite source records.
// A missing/invalid chance stays last even in rare-first mode.
const rewardSortModes=Object.freeze(['chance-desc','chance-asc','source']);
function orderedRewards(entries,mode='chance-desc'){
 const source=(Array.isArray(entries)?entries:[]).map((row,index)=>({index,row}));
 if(mode==='source')return source;
 if(mode==='chance-asc')return source.sort((a,b)=>{
  const left=chanceKey(a.row),right=chanceKey(b.row);
  if(left===Number.NEGATIVE_INFINITY)return right===Number.NEGATIVE_INFINITY?
   a.index-b.index:1;
  if(right===Number.NEGATIVE_INFINITY)return -1;
  return left-right||a.index-b.index;
 });
 return source.sort((a,b)=>chanceKey(b.row)-chanceKey(a.row)||a.index-b.index);
}
function orderedGroups(rolls){
 return (Array.isArray(rolls)?rolls:[]).map((entries,index)=>({index,entries}))
  .sort((a,b)=>{
   const high=list=>Math.max(Number.NEGATIVE_INFINITY,
    ...(Array.isArray(list)?list:[]).map(chanceKey));
   return high(b.entries)-high(a.entries)||a.index-b.index;
  });
}
function analyze(rolls,chestIds=[]){
 const boxes=chestIds&&typeof chestIds.has==='function'?chestIds:
  new Set((Array.isArray(chestIds)?chestIds:[]).map(String));
 const records=Array.isArray(rolls)?rolls.map((entries,index)=>({
  index,
  entries:Array.isArray(entries)?entries:[],
  nested:[] 
 })):[];
 for(const record of records){
  record.nested=record.entries.filter(row=>row&&boxes.has(String(row.i)))
   .map(row=>String(row.i));
  record.kind=record.entries.length===1&&record.entries[0]?.p===100?
   'listed-100':record.entries.length>1?'alternatives':'other';
 }
 return {
  listed100:records.filter(record=>record.kind==='listed-100'),
  alternatives:records.filter(record=>record.kind==='alternatives'),
  other:records.filter(record=>record.kind==='other'),
  records,
  nestedCount:records.reduce((sum,record)=>sum+record.nested.length,0)
 };
}
function chance(value,language='ru'){
 if(typeof value!=='number'||!Number.isFinite(value))return language==='en'?
  'Chance not listed':'Шанс не указан';
 return new Intl.NumberFormat(language==='en'?'en-US':'ru-RU',{
  maximumFractionDigits:3
 }).format(value)+'%';
}
// NPC chest rolls also award a source-listed interval of gold instead of
// an item. Show its exact range without inventing an item link or quantity.
function goldAmount(row,language='ru'){
 const values=row?.gold;
 if(!Array.isArray(values)||values.length!==2||
   !values.every(x=>Number.isSafeInteger(x)&&x>=0)||
   values[1]<values[0])return null;
 const fmt=new Intl.NumberFormat(language==='en'?'en-US':'ru-RU');
 return fmt.format(values[0])+(values[1]===values[0]?
  '':'–'+fmt.format(values[1]));
}
// Keep the existing combined display API without making numeric game data
// part of an owner-editable literal in the mounted UI.
function goldLabel(row,language='ru'){
 const amount=goldAmount(row,language);
 return amount===null?null:(language==='en'?'Gold: ':'Золото: ')+amount;
}
// These are UI-only facets of a chest reward, never a game mechanic. Group
// chances, original editor indices and source records must remain untouched.
const equipmentSlots=Object.freeze([
 'weapon','shield','head','body','gloves','legs','feet',
 'cloak','ring','neck','belt','ear'
]);
const knownSlots=new Set(equipmentSlots);
// Current published catalog contains ETC records with confirmed utility
// descriptions. These are presentation labels only, not effect calculations.
// Unrecognized future ETC records still remain in Materials/Recipes instead
// of being guessed from translated names or unrelated item ID ranges.
const knownUtilityETC=new Set([
 '65004','65006', // return wings / PvP-training ticket
 '90001','90004', // premium service tickets
 '90037','90053', // revival doll / quick return wings
 '90045','90046','90049','90050', // extra inventory tabs
 '90057','90060', // extra storage tabs
 '90080' // apprentice repair hammer
]);
const knownPotionETC=new Set(['90038']); // universal status-curing potion
// Nine source-confirmed celebratory TOY rewards from Ritual Utensils (51049).
// TOY alone is NOT proof of a festival item: it also includes unopened
// level-up boxes and other interactive objects. Do not infer from names.
const knownFestivalTOY=new Set([
 '50027','50028','50029','50030','50036','50038','50039','50040','50041'
]);
const categoryOrder=Object.freeze([
 'equipment','potions','boosts','gems','souls','utility','festival',
 'materials','containers','gold','other'
]);
function rewardCategory(row,items={},souls={},chestIds=new Set()){
 if(Array.isArray(row?.gold))return {type:'gold',slot:null};
 const id=row?.i==null?'':String(row.i);
 if(id&&chestIds?.has?.(id))return {type:'containers',slot:null};
 const item=items?.[id]||null;
 const kind=String(item?.kind||'').toUpperCase();
 if(souls?.[id]||kind==='SOUL')return {type:'souls',slot:null};
 const slot=String(item?.slot||'');
 if(knownSlots.has(slot))return {type:'equipment',slot};
 if(kind==='POTION')return {type:'potions',slot:null};
 if(kind==='BALM')return {type:'boosts',slot:null};
 if(kind==='RUNEGEM')return {type:'gems',slot:null};
 if(kind==='ETC'&&knownPotionETC.has(id))return {type:'potions',slot:null};
 if(kind==='ETC'&&knownUtilityETC.has(id))return {type:'utility',slot:null};
 if(kind==='TOY'&&knownFestivalTOY.has(id))return {type:'festival',slot:null};
 if(kind==='ETC'||kind==='RECIPE')return {type:'materials',slot:null};
 return {type:'other',slot:null};
}
function rewardFilters(rolls,items={},souls={},chestIds=new Set()){
 const types=Object.fromEntries(categoryOrder.map(key=>[key,0]));
 const slots=Object.fromEntries(equipmentSlots.map(key=>[key,0]));
 let total=0;
 for(const group of Array.isArray(rolls)?rolls:[]){
  if(!Array.isArray(group))continue;
  for(const row of group){
   const classified=rewardCategory(row,items,souls,chestIds);
   types[classified.type]++;total++;
   if(classified.slot)slots[classified.slot]++;
  }
 }
 return {total,types,slots};
}
function rewardMatches(category,type='all',slot='all'){
 if(!category||typeof category.type!=='string')return false;
 if(type!=='all'&&category.type!==type)return false;
 return type!=='equipment'||slot==='all'||category.slot===slot;
}

function rewardVariantKeys(row){
 const value=(field,limit)=>{
  const raw=row?.[field];
  if(raw==null)return 'unspecified';
  return Number.isSafeInteger(raw)&&raw>=0&&raw<=limit?
   String(raw):'invalid';
 };
 return {soul:value('soul',3),plus:value('plus',10)};
}
// These metadata values belong to the exact reward row, not item defaults
// or an equipped character's Soul-socket capacity.
function rewardVariantFacets(rolls){
 const soul=Object.create(null),plus=Object.create(null);
 let total=0;
 for(const group of Array.isArray(rolls)?rolls:[]){
  if(!Array.isArray(group))continue;
  for(const row of group){
   total++;
   const keys=rewardVariantKeys(row);
   for(const [field,counts] of [['soul',soul],['plus',plus]]){
    const value=keys[field];
    if(value==='invalid')continue;
    counts[value]=(counts[value]||0)+1;
   }
  }
 }
 return {total,soul,plus};
}
function rewardVariantMatches(keys,soul='all',plus='all'){
 return (soul==='all'||soul!=='invalid'&&keys?.soul===soul)&&
  (plus==='all'||plus!=='invalid'&&keys?.plus===plus);
}

function rewardVariantSelection(row){
 const values=rewardVariantKeys(row);
 return {
  soul:['unspecified','invalid'].includes(values.soul)?'all':values.soul,
  plus:['unspecified','invalid'].includes(values.plus)?'all':values.plus
 };
}


// Exact source reward quantity, not an inferred inventory quantity.
// Missing and explicit one are distinct provenance states; never coerce
// invalid source entries to a plausible visible facet.
function rewardQuantityKey(row){
 const value=row?.n;
 if(value==null)return 'unspecified';
 return Number.isSafeInteger(value)&&value>=1&&value<=999999?
  String(value):'invalid';
}
function rewardQuantityFacets(rolls){
 const counts=Object.create(null);
 let total=0;
 for(const group of Array.isArray(rolls)?rolls:[]){
  if(!Array.isArray(group))continue;
  for(const row of group){
   total++;
   const key=rewardQuantityKey(row);
   if(key==='invalid')continue;
   counts[key]=(counts[key]||0)+1;
  }
 }
 return {total,counts};
}
function rewardQuantityMatches(key,chosen='all'){
 return chosen==='all'||(chosen!=='invalid'&&key===chosen);
}

// Displayed per-row p is source data, NOT a calculated overall
// probability across rolls. Null/absent and invalid values stay distinct.
const rewardChanceThresholds=Object.freeze([0.1,0.5,1,5,10,20,50]);
function rewardChanceKey(row){
 const p=row?.p;
 if(p==null)return 'unspecified';
 return typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=100?
  String(p):'invalid';
}
function rewardChanceFacets(rolls){
 let total=0,sourceListed=0,unspecified=0,invalid=0;
 const counts=Object.fromEntries(rewardChanceThresholds.map(p=>[String(p),0]));
 const maximumCounts=Object.fromEntries(rewardChanceThresholds.map(p=>[String(p),0]));
 for(const group of Array.isArray(rolls)?rolls:[]){
  if(!Array.isArray(group))continue;
  for(const row of group){
   total++;
   const key=rewardChanceKey(row);
   if(key==='unspecified'){unspecified++;continue}
   if(key==='invalid'){invalid++;continue}
   sourceListed++;
   for(const minimum of rewardChanceThresholds)
    if(Number(key)>=minimum)counts[String(minimum)]++;
   for(const maximum of rewardChanceThresholds)
    if(Number(key)<=maximum)maximumCounts[String(maximum)]++;
  }
 }
 const choices=[],observed=new Set();
 for(const minimum of rewardChanceThresholds){
  const count=counts[String(minimum)];
  if(count>0&&count<total&&!observed.has(count)){
   choices.push({minimum:String(minimum),count});
   observed.add(count);
  }
 }
 const maxChoices=[],seenMax=new Set();
 for(const maximum of rewardChanceThresholds){
  const count=maximumCounts[String(maximum)];
  if(count>0&&count<total&&!seenMax.has(count)){
   maxChoices.push({maximum:String(maximum),count});
   seenMax.add(count);
  }
 }
 return {total,sourceListed,unspecified,invalid,choices,maxChoices};
}
function rewardChanceMatches(key,chosen='all'){
 if(chosen==='all')return true;
 if(chosen==='unspecified')return key==='unspecified';
 const maximum=typeof chosen==='string'&&chosen.startsWith('max:');
 const threshold=maximum?chosen.slice(4):chosen;
 if(!rewardChanceThresholds.some(p=>String(p)===threshold))return false;
 if(key==='unspecified'||key==='invalid'||key==null)return false;
 const n=Number(key);
 return key!==''&&Number.isFinite(n)&&n>=0&&n<=100&&
  (maximum?n<=Number(threshold):n>=Number(threshold));
}

// Collapse only display-identical item rewards with distinct source Soul
// socket counts, within ONE independent roll. Keep original rows, indices
// and per-variant listed odds; never invent their aggregate probability.
function rewardSocketGroups(rolls){
 const output=[],knownFields=new Set(['i','n','plus','soul','p']);
 for(const [rollIndex,group] of (Array.isArray(rolls)?rolls:[]).entries()){
  if(!Array.isArray(group))continue;
  const buckets=new Map();
  group.forEach((row,index)=>{
   if(!row||typeof row!=='object'||Array.isArray(row)||
    Object.keys(row).some(key=>!knownFields.has(key))||
    !Number.isSafeInteger(row.i)||row.i<1||
    !Number.isSafeInteger(row.soul)||row.soul<1||row.soul>3||
    row.n!=null&&(!Number.isSafeInteger(row.n)||row.n<1||row.n>999999)||
    row.plus!=null&&(!Number.isSafeInteger(row.plus)||row.plus<0||row.plus>10)||
    typeof row.p!=='number'||!Number.isFinite(row.p)||row.p<0||row.p>100)return;
   const key=JSON.stringify([row.i,
    Object.hasOwn(row,'n')?row.n:'not-set',
    Object.hasOwn(row,'plus')?row.plus:'not-set']);
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push({position:(rollIndex+1)+':'+index,
    slots:row.soul,percent:row.p});
  });
  for(const entries of buckets.values()){
   if(entries.length<2||new Set(entries.map(row=>row.slots)).size!==entries.length)continue;
   output.push({roll:rollIndex+1,entries:entries.sort((a,b)=>a.slots-b.slots)});
  }
 }
 return output;
}

function rewardSourcePosition(source,rolls){
 // Only an actual row from the same authoritative source snapshot may
 // identify an exact reward. A matching item name, Soul count or quantity
 // is insufficient when several independent variants share those values.
 const roll=source?.roll,index=source?.rewardIndex;
 if(!Number.isSafeInteger(roll)||roll<1||
  !Number.isSafeInteger(index)||index<0||
  !Array.isArray(rolls?.[roll-1]))return null;
 const raw=rolls[roll-1][index];
 if(!raw||!Number.isSafeInteger(raw.i)||raw.i<1||
  source.itemId!==String(raw.i))return null;
 const quantity=raw.n===undefined?1:
  Number.isSafeInteger(raw.n)&&raw.n>=1&&raw.n<=999999?raw.n:null;
 const chance=raw.p==null?null:
  typeof raw.p==='number'&&Number.isFinite(raw.p)&&
  raw.p>=0&&raw.p<=100?raw.p:null;
 const variant=rewardVariantKeys(raw);
 if(quantity===null||(raw.p!=null&&chance===null)||
  variant.soul==='invalid'||variant.plus==='invalid')return null;
 const soul=variant.soul==='unspecified'?null:Number(variant.soul);
 const plus=variant.plus==='unspecified'?null:Number(variant.plus);
 if(source.quantity!==quantity||source.percent!==chance||
  source.soul!==soul||source.plus!==plus)return null;
 return roll+':'+index;
}

root.PandoraStudioChestPresentation=Object.freeze({analyze,chance,goldAmount,goldLabel,orderedRewards,rewardSortModes,orderedGroups,rewardCategory,rewardFilters,rewardMatches,rewardVariantKeys,rewardVariantFacets,rewardVariantMatches,rewardVariantSelection,rewardQuantityKey,rewardQuantityFacets,rewardQuantityMatches,rewardChanceKey,rewardChanceFacets,rewardChanceMatches,rewardSocketGroups,rewardSourcePosition,equipmentSlots,categoryOrder});
})(typeof window==='undefined'?globalThis:window);
