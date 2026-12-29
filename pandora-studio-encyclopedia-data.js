(function(root){
"use strict";
// Source-based classification for used-on-demand effect items. Classify by the
// actual OS effect codes rather than names, IDs or a presumed heal amount.
const RECOVERY_EFFECTS=new Set([
 'EP_HEAL_LIFE','EP_HEAL_LIFE_RATE','EP_HEAL_MANA','EP_HEAL_MANA_RATE'
]);
const OTHER_USE_EFFECTS=new Set([
 'EP_RESTART','EP_ABILITY_RESET','EP_EXPERTISE_RESET'
]);
function executedSkill(effect,skills){
 if(!effect||effect.dir!=='TARGET'||
  !/^EP_SKILL_EXEC(?:_|$)/.test(effect.func||'')||
  !Number.isSafeInteger(effect.a))return null;
 const skill=skills?.[String(effect.a)];
 return skill&&Array.isArray(skill.funcs)?skill:null;
}
function removesNegativeStatus(skill){
 return skill?.funcs?.some(row=>row.ep==='EP_REMOVE_BAD_EFFECT'&&row.dir==='TARGET')===true;
}
function cosmeticTransformation(skill){
 return skill?.funcs?.some(row=>row.ep==='EP_CNG_RACE_VIEW'&&row.dir==='TARGET')===true;
}
// A source skill effect must actually express an improvement. Never label an
// unresolved skill or a future poison skill as a positive buff just because
// its item uses EP_SKILL_EXEC.
const POSITIVE_SKILL_EFFECTS=new Set([
 'EP_HEAL_LIFE_REGENERATOR','EP_HEAL_MANA_REGENERATOR',
 'EP_VOLUME_PVPGAME_POINT','EP_SKILL_DELAY_FIN',
 'EP_DAMAGERATE_CONST','EP_DAMAGERATE_SCALE',
 'EP_AVOIDANCE_CONST','EP_AVOIDANCE_SCALE','EP_MOVESPEED_SCALE',
 'EP_TOHIT_CONST','EP_TOHIT_SCALE','EP_MAXLIFE_CONST',
 'EP_MAXLIFE_SCALE','EP_MAGIC_RESISTANCE_CONST',
 'EP_DEATHPENALTY_RECOVERY','EP_VOLUME_EXPERT'
]);
const POISONING_EFFECTS=new Set([
 'EP_CAUSE_POISON','EP_DESTINED_POISON','EP_ONHIT_POISON'
]);
function causesPoison(skill){
 return skill?.funcs?.some(row=>POISONING_EFFECTS.has(row.ep))===true;
}
function grantsPositiveEffect(skill){
 return skill?.funcs?.some(row=>row?.dir==='TARGET'&&
  POSITIVE_SKILL_EFFECTS.has(row.ep)&&(
   ['EP_HEAL_LIFE_REGENERATOR','EP_HEAL_MANA_REGENERATOR'].includes(row.ep)||
   Array.isArray(row.fv1)&&
    row.fv1.some(v=>typeof v==='number'&&Number.isFinite(v)&&v>0)))===true;
}
// One item can heal and cure simultaneously. Unknown effect/skill codes stay
// discoverable for review, rather than being silently dropped or guessed.
function utilityCategories(item,skills=null){
 // UTENSIL effects include fortress/tower repairs and resurrection-crystal
 // actions. Their TARGET is not necessarily a hero: EP_HEAL_LIFE on an
 // UTENSIL must never be shown as player HP/MP medicine in the wiki.
 if(item?.kind==='UTENSIL'||item?.slot!=null||
  !Array.isArray(item?.effects))return [];
 const categories=[],effects=item.effects;
 const target=effects.filter(e=>e?.dir==='TARGET');
 const triggered=target.filter(e=>/^EP_SKILL_EXEC(?:_|$)/.test(e.func||''));
 const heal=target.some(e=>RECOVERY_EFFECTS.has(e.func));
 const directCure=target.some(e=>typeof e.func==='string'&&
  e.func.startsWith('EP_RECOVERY_'));
 const indirectCure=triggered.some(e=>removesNegativeStatus(executedSkill(e,skills)));
 const harmful=target.some(e=>e.func==='EP_DESTINED_POISON'||
  e.func==='EP_CAUSE_POISON')||
  triggered.some(e=>causesPoison(executedSkill(e,skills)));
 const positive=triggered.some(e=>grantsPositiveEffect(executedSkill(e,skills)));
 const other=effects.some(e=>OTHER_USE_EFFECTS.has(e?.func)&&
  ['CASTER','TARGET'].includes(e.dir))||
  triggered.some(e=>cosmeticTransformation(executedSkill(e,skills)));
 const unexplained=effects.some(e=>{
  if(!e||typeof e.func!=='string')return true;
  if(/^EP_ONHIT_|^EP_ONDAMAGE_/.test(e.func)||e.func==='EP_RANDOM_BOX')
   return false; // Equipment procs or loot containers, not on-use statuses
  if(OTHER_USE_EFFECTS.has(e.func)&&['CASTER','TARGET'].includes(e.dir))
   return false;
  if(e.dir!=='TARGET')return false;
  if(RECOVERY_EFFECTS.has(e.func)||e.func.startsWith('EP_RECOVERY_')||
   e.func==='EP_DESTINED_POISON'||e.func==='EP_CAUSE_POISON')return false;
  if(/^EP_SKILL_EXEC(?:_|$)/.test(e.func)){
   const skill=executedSkill(e,skills);
   return !skill||!(removesNegativeStatus(skill)||cosmeticTransformation(skill)||
    causesPoison(skill)||grantsPositiveEffect(skill));
  }
  return true;
 });
 if(directCure||indirectCure)categories.push('cure');
 if(heal||positive)categories.push('buff');
 if(heal)categories.push('recovery');
 if(harmful)categories.push('harmful');
 if(other)categories.push('other');
 if(unexplained)categories.push('review');
 return categories;
}
// Ingredient and output links come only from the actual item IDs/quantities
// in EP_CONSUME_ITEM and EP_ADDITION_ITEM. Missing quantity is not assumed 1.
const skillRelationIndexes=new WeakMap();
// Only exact current source vectors may create a material/recipe link.
// Corrupted in-place owner edits must not leave phantom item associations.
function canonicalSkillItemEffect(effect,type){
 if(!effect||typeof effect!=='object'||Array.isArray(effect)||
  Object.keys(effect).sort().join(',')!=='dir,ep,fv1,fv2'||
  effect.ep!==type||
  (type==='EP_ADDITION_ITEM'?effect.dir!=='TARGET':
   !['CASTER','TARGET'].includes(effect.dir))||
  !Array.isArray(effect.fv1)||effect.fv1.length!==4||
  !Array.isArray(effect.fv2)||effect.fv2.length!==4||
  !effect.fv1.slice(0,3).every(n=>n===0)||
  !effect.fv2.slice(0,3).every(n=>n===0)||
  !Number.isSafeInteger(effect.fv1[3])||effect.fv1[3]<1||
  !Number.isSafeInteger(effect.fv2[3])||effect.fv2[3]<1)return null;
 return {itemId:effect.fv1[3],count:effect.fv2[3]};
}
// Fingerprint the ENTIRE relevant effect: direction, all FV slots and keys.
// Fingerprinting only FV[3] kept stale links after an invalid owner edit.
function itemSkillRelationRevision(skills){
 const rows=[];
 for(const [id,skill] of Object.entries(skills)){
  const effects=(Array.isArray(skill?.funcs)?skill.funcs:[])
   .filter(effect=>effect?.ep==='EP_CONSUME_ITEM'||
    effect?.ep==='EP_ADDITION_ITEM')
   .map(effect=>[effect.ep,effect.dir,effect.fv1,effect.fv2,
    Object.keys(effect).sort()]);
  if(effects.length)rows.push([id,skill?.id??null,skill?.name??null,effects]);
 }
 return JSON.stringify(rows);
}
function buildSkillRelationIndex(skills){
 const byItem=new Map();
 for(const [skillId,skill]of Object.entries(skills)){
  if(!skill||!Array.isArray(skill.funcs)||!Number.isSafeInteger(Number(skillId))||
  skill.id!==Number(skillId)||String(skill.id)!==skillId)continue;
  const take=type=>{
   const ids=[],quantity={};
   for(const effect of skill.funcs){
    if(effect?.ep!==type)continue;
    const source=canonicalSkillItemEffect(effect,type);
    if(!source)continue;
    const {itemId,count}=source;
    const sum=(quantity[itemId]||0)+count;
    if(!Number.isSafeInteger(sum))continue;
    if(!ids.includes(itemId))ids.push(itemId);
    quantity[itemId]=sum;
   }
   return {ids,quantity};
  };
  const consume=take('EP_CONSUME_ITEM'),produce=take('EP_ADDITION_ITEM');
  if(!consume.ids.length&&!produce.ids.length)continue;
  const row={id:skillId,name:skill.name||skillId,
   consumes:consume.ids,produces:produce.ids,
   consumedQuantities:consume.quantity,producedQuantities:produce.quantity};
  for(const itemId of new Set([...consume.ids,...produce.ids])){
   const entries=byItem.get(itemId)||[];
   entries.push(row);byItem.set(itemId,entries);
  }
 }
 for(const entries of byItem.values())entries.sort((a,b)=>Number(a.id)-Number(b.id));
 return byItem;
}
function itemSkillRelations(id,skills=null){
 const key=Number(id);
 if(!Number.isSafeInteger(key)||key<1||!skills||
  typeof skills!=='object'||Array.isArray(skills))return [];
 const revision=itemSkillRelationRevision(skills);
 let cached=skillRelationIndexes.get(skills);
 if(!cached||cached.revision!==revision){
  cached={revision,byItem:buildSkillRelationIndex(skills)};
  skillRelationIndexes.set(skills,cached);
 }
 // Returned rows must not corrupt this shared read-only relationship index.
 return (cached.byItem.get(key)||[]).map(row=>({
  ...row,consumes:[...row.consumes],produces:[...row.produces],
  consumedQuantities:{...row.consumedQuantities},
  producedQuantities:{...row.producedQuantities}
 }));
}
// Source prereq lineage for Wiki navigation, cached by the live skill snapshot.
const skillNextIndexes=new WeakMap();
// The live owner editor can modify this catalog without changing identity.
// Rebuild navigation only when skill IDs, prereqs or class flags change.
function skillLineageRevision(skills){
 return JSON.stringify(Object.entries(skills).map(([key,skill])=>[
  key,skill?.id??null,skill?.prereq??null,skill?.learnable??null,
  Object.entries(skill?.classes||{}).filter(([,flag])=>flag===1)
   .map(([job])=>job).sort()
 ]));
}
function skillSuccessors(id,skills=null){
 const key=Number(id);
 if(!Number.isSafeInteger(key)||key<1||!skills||
  typeof skills!=='object'||Array.isArray(skills))return [];
 const revision=skillLineageRevision(skills);
 let cached=skillNextIndexes.get(skills);
 if(!cached||cached.revision!==revision){
  const index=new Map();
  for(const [sourceKey,entry] of Object.entries(skills)){
   if(entry?.learnable!==true||!Number.isSafeInteger(entry.id)||
    String(entry.id)!==sourceKey||
    !Number.isSafeInteger(entry.prereq)||entry.prereq<1)continue;
   const parent=skills[String(entry.prereq)];
   if(parent?.id!==entry.prereq||parent.learnable!==true)continue;
   const shared=Object.keys(entry.classes||{}).some(job=>
    entry.classes[job]===1&&parent.classes?.[job]===1);
   if(!shared)continue;
   const rows=index.get(entry.prereq)||[];
   rows.push(entry.id);index.set(entry.prereq,rows);
  }
  for(const rows of index.values())rows.sort((a,b)=>a-b);
  cached={revision,index};skillNextIndexes.set(skills,cached);
 }
 return (cached.index.get(key)||[]).slice();
}
// Catalog controls are view state only. Keep the shape small, serializable and
// independent of translated captions so one History API entry can restore it.
const catalogFilterDefaults=Object.freeze({
 monster:{minLevel:'',maxLevel:'',location:'all',loot:'all'},
 npc:{location:'all',purpose:'all'},
 chest:{class:'all',level:'all',source:'all'},
 skill:{class:'all',branch:'all',kind:'all'},
 soul:{slot:'all',effect:'all'}
});
function normalizeCatalogFilters(input){
 const result={};
 for(const [chapter,fields] of Object.entries(catalogFilterDefaults)){
  result[chapter]={...fields};
  const source=input&&typeof input==='object'&&!Array.isArray(input)?input[chapter]:null;
  for(const [key,fallback] of Object.entries(fields)){
   const value=source?.[key];
   if(typeof value!=='string')continue;
   if(key==='minLevel'||key==='maxLevel'){
    result[chapter][key]=/^\d{1,9}$/.test(value)?String(Number(value)):fallback;
   }else if(/^[a-zA-Z0-9:_-]{1,100}$/.test(value))result[chapter][key]=value;
  }
 }
 return result;
}
// Only explicit source codes establish active/passive or effect categories.
// Missing or new codes remain in the broad catalog; they are not guessed.
const activeSkillTypes=new Set(['ENEMY','PARTY_SINGLE','MYSELF','TOGGLE',
 'PARTY_ALL','BREATH','BOLT','RADIATION','TOGGLE_RADIATION','SPHERE','POINT',
 'ALLY','CIRCLE','SPHBOLT','CLAN','GBOLT']);
const soulEffectGroups=Object.freeze({
 attack:new Set(['EP_TOHIT_CONST','EP_CRITICALRATE_CONST','EP_ALL_CRITICAL',
  'EP_SKILL_EQUIP_DAMAGERATE','EP_DAMAGERATE_SCALE','EP_DAMAGERATE_CONST',
  'EP_ATTACKINTERVAL_SCALE','EP_ELEMENT_DAMAGE_SCALE']),
 defense:new Set(['EP_ARMORCLASS_CONST','EP_ARMORCLASS_SCALE','EP_AVOIDANCE_CONST',
  'EP_AVOIDANCE_SCALE','EP_ONDAMAGE_FIN_DAMAGE_CONST','EP_ONDAMAGE_FIN_DAMAGE_SCALE',
  'EP_ONDAMAGE_ELEM_SCALE']),
 attributes:new Set(['EP_STRENGTH_CONST','EP_VITARITY_CONST','EP_AGILITY_CONST',
  'EP_DEXTERITY_CONST','EP_SPIRITUAL_CONST','EP_INTELIGENCE_CONST',
  'EP_MAXLIFE_CONST','EP_MAXLIFE_SCALE','EP_MAXMANA_CONST','EP_MAXMANA_SCALE'])
});
function soulEffectCategories(record){
 const result=new Set();
 for(const effect of record?.effects||[]){
  if(!effect||typeof effect.func!=='string')continue;
  for(const [category,codes] of Object.entries(soulEffectGroups))
   if(codes.has(effect.func))result.add(category);
  if(/^EP_(?:FIRE|COLD|LIGHTNING|POISON|CHARM|MAGIC|HOLY|DARK)_RESISTANCE_(?:CONST|SCALE)$/.test(effect.func)||
   /^EP_IMMUNE_(?:SLEEP|NUMB|STUN|TUMBLE|VIT_TYPE|SPI_TYPE|BURN|SILENCE|CURSE|KNOCKBACK)$/.test(effect.func))
   result.add('resistance');
 }
 return [...result];
}
function matchesCatalogFacet(type,facet,filter={}){
 if(!facet)return false;
 const chosen=(key,values)=>!filter[key]||filter[key]==='all'||values.includes(filter[key]);
 if(type==='monster')return chosen('location',facet.locations.map(row=>row.type+':'+row.id))&&
  (filter.loot!=='yes'||facet.lootCount>0)&&
  (!filter.minLevel||Number.isFinite(facet.level)&&facet.level>=Number(filter.minLevel))&&
  (!filter.maxLevel||Number.isFinite(facet.level)&&facet.level<=Number(filter.maxLevel));
 if(type==='npc')return chosen('location',facet.locations.map(row=>'map:'+row.id))&&
  chosen('purpose',facet.purposes);
 if(type==='chest')return chosen('class',facet.classes)&&
  chosen('level',facet.rewardLevel==null?[]:[String(facet.rewardLevel)])&&
  chosen('source',facet.sources);
 if(type==='skill')return chosen('class',facet.classes)&&chosen('branch',facet.branch?[facet.branch]:[])&&
  chosen('kind',facet.kind?[facet.kind]:[]);
 if(type==='soul')return chosen('slot',facet.slots)&&chosen('effect',facet.effects);
 return true;
}
function build(data){
 const sources=new Map(),drops=new Map(),npcTrades=new Map();
 const materialTrades=new Map(),npcLocations=new Map(),zoneLocations=new Map();
 const append=(map,id,row)=>{const k=String(id),list=map.get(k)||[];list.push(row);map.set(k,list)};
 const normalizeSearch=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('ru')
  .replace(/ё/g,'е').replace(/\s+/g,' ').trim();
 const add=(id,entry)=>{const key=String(id);if(!sources.has(key))sources.set(key,[]);sources.get(key).push(entry)};
 for(const [mobId,group] of Object.entries(data.drops||{})){
  const list=[];
  for(const [kind,rows] of [['normal',group.d],['conditional',group.s]])for(const r of rows||[]){
   if(r.i==null)continue;
   const row={type:'monster',id:String(mobId),itemId:String(r.i),kind,percent:typeof r.p==='number'?r.p:null,condition:r.t||null,quantity:r.n??1,slotAdd:r.slotAdd??0};
   list.push(row);add(r.i,row);
  }
  drops.set(String(mobId),list);
 }
 for(const recipe of data.trades?.trades||[])for(const npcId of recipe.npc||[]){
  const id=String(npcId);
  if(!npcTrades.has(id))npcTrades.set(id,[]);
  npcTrades.get(id).push(recipe);
  add(recipe.i,{type:'npc',id,recipe});
 }
 for(const recipe of data.trades?.trades||[])
  for(const id of new Set((recipe.mats||[]).filter(x=>x.i!=null).map(x=>String(x.i))))
   append(materialTrades,id,recipe);
 // City NPCs have separate identities and optional administrator D1 overlays.
 // Never change server trade NPC keys or publish synthetic IDs to OS datasets.
 const astirNpcs={...(root.PandoraAstirLocations?.npcRecords?.()||{}),
  ...(data.townNpcs||{})};
 for(const [id,npc] of Object.entries({...data.trades?.npcs,...astirNpcs}))
  for(const mapId of new Set((npc.maps||[]).map(String)))
   append(npcLocations,mapId,[id,npc]);
 // Explicit, administrator-curated NPC references are indexed like ordinary
 // residents but never modify the NPC's original OS spawn/placement record.
 for(const [mapId,map] of Object.entries(data.maps||{})){
  // Owner-curated loot links remain independent of the game's random drop tables.
  for(const itemId of map.loot||[])
   if(Object.hasOwn(data.items||{},String(itemId)))
    add(itemId,{type:'owner-map',id:mapId,curated:true});
  for(const npcId of map.npcs||[]){
   const npc=(data.trades?.npcs||{})[String(npcId)]||
    astirNpcs[String(npcId)];
   if(!npc)continue;
   const listed=npcLocations.get(String(mapId))||[];
   if(!listed.some(([id])=>String(id)===String(npcId)))
    append(npcLocations,mapId,[String(npcId),npc]);
  }
 }
 for(const zone of data.tables?.zoneDrops||[])append(zoneLocations,zone.map,zone);
 // Both player-opened boxes and map chests exchanged at a chest master
 // are authoritative reward sources; preserve each roll and chance.
 for(const chest of [...(data.chests?.boxes||[]),...(data.chests?.npc||[])])
  for(const [i,group] of (chest.rolls||[]).entries())
   for(const [rewardIndex,row] of group.entries()){
    if(row.i!=null)add(row.i,{type:'chest',id:String(chest.i),
     itemId:String(row.i),roll:i+1,rewardIndex,
     percent:typeof row.p==='number'?row.p:null,
     // A source quantity is numeric evidence, never a parsed display string.
     // Only absence defaults to one; malformed explicit values stay unknown.
     quantity:row.n===undefined?1:
      Number.isSafeInteger(row.n)&&row.n>=1&&row.n<=999999?row.n:null,
     chestKind:chest.key!=null?'npc':'box',
     plus:Number.isSafeInteger(row.plus)&&row.plus>=0&&row.plus<=10?row.plus:null,
     soul:Number.isSafeInteger(row.soul)&&row.soul>=0&&row.soul<=3?row.soul:null});
   }
 for(const zone of data.tables?.zoneDrops||[])for(const group of zone.rows||[])for(const row of group.items||[]){
  if(row.i!=null)add(row.i,{type:'zone',id:String(zone.map),mobId:group.mob?String(group.mob):null,groupChance:group.base??null,perMember:group.perMember??null,groupSize:group.items.length});
 }
 // Owner-created monster loot is a curated source relation, not an OS
 // probability table; never infer or display a drop chance for these items.
 for(const [monsterId,monster] of Object.entries(data.monsters||{})){
  if(!monster.ownerCreated||!Array.isArray(monster.loot))continue;
  for(const itemId of monster.loot){
   if(!Object.hasOwn(data.items||{},String(itemId)))continue;
   const entry={type:'owner-monster',id:monsterId,itemId:String(itemId),
    kind:'curated',curated:true,quantity:1,percent:null};
   append(drops,monsterId,entry);add(itemId,entry);
  }
 }
 const ownerNpcItems=new Map(),manualMonsterSources=new Map();
 // Administrator sources extend the encyclopedia graph without altering OS drop tables.
 for(const [itemId,entries] of Object.entries(data.ownerAcquisitions||{})){
  if(!Object.hasOwn(data.items||{},itemId)||!Array.isArray(entries))continue;
  const seen=new Set();
  for(const row of entries.slice(0,24)){
   if(!row||typeof row!=='object'||!['monster','npc'].includes(row.type)||
    typeof row.id!=='string'||!/^[1-9][0-9]{0,14}$/.test(row.id))continue;
   const fingerprint=row.type+':'+row.id;
   if(seen.has(fingerprint))continue;
   seen.add(fingerprint);
   if(row.type==='monster'&&Object.hasOwn(data.monsters||{},row.id)){
    const entry={type:'monster',id:row.id,itemId,kind:'manual',manual:true,
     percent:typeof row.p==='number'?row.p:null,condition:null,quantity:1,slotAdd:0};
    append(drops,row.id,entry);add(itemId,entry);
    append(manualMonsterSources,row.id,itemId);
   }else if(row.type==='npc'&&Object.hasOwn(data.trades?.npcs||{},row.id)){
    const entry={type:'npc',id:row.id,itemId,manual:true};
    add(itemId,entry);append(ownerNpcItems,row.id,{itemId});
   }
  }
 }
 const mobLocations=new Map();
 const addLocation=(mob,entry)=>{
  const id=String(mob),rows=mobLocations.get(id)||[];
  if(!rows.some(row=>row.id===entry.id&&row.type===entry.type))rows.push(entry);
  mobLocations.set(id,rows);
 };
 for(const [id,map] of Object.entries(data.maps||{})){
  const location={type:'map',id,name:map.name};
  for(const mob of map.mobs||[])addLocation(mob,location);
 }
 for(const row of data.instances||[]){
  const location={type:'instance',id:String(row.id),name:row.name};
  for(const mob of row.mobs||[])addLocation(mob,location);
 }
 const maps=root.PandoraAstirLocations?.mapsFrom?.(data.trades?.mapNames,data.maps)||
  {...(data.trades?.mapNames||{}),...(data.maps||{})};
 for(const [id,patch] of Object.entries(data.townMaps||{}))
  maps[id]={...(maps[id]||{}),...patch};
 // Metadata-only OS places and Astir districts share the same curated map
 // relation graph. Never mutate imported monster spawn or loot tables.
 for(const [mapId,map]of Object.entries(maps)){
  if(Object.hasOwn(data.maps||{},String(mapId)))continue;
  const place={type:'map',id:String(mapId),name:map.name};
  for(const mob of map.mobs||[])if(Object.hasOwn(data.monsters||{},String(mob)))
   addLocation(mob,place);
  for(const npcId of map.npcs||[]){
   const npc=(data.trades?.npcs||{})[String(npcId)]||
    astirNpcs[String(npcId)];
   if(!npc)continue;
   const listed=npcLocations.get(String(mapId))||[];
   if(!listed.some(([id])=>String(id)===String(npcId)))
    append(npcLocations,mapId,[String(npcId),npc]);
  }
  for(const itemId of map.loot||[])
   if(Object.hasOwn(data.items||{},String(itemId)))
    add(itemId,{type:'owner-map',id:mapId,curated:true});
 }
 // The actual item level and class-family name identify leveling reward boxes.
 // Source chest rolls exist only for the earlier boxes; later ones remain
 // browsable without synthesizing contents or changing the OS snapshot.
 const rewardChests=new Map();
 const rewardFamilies={
  'воинов':'warrior','следопытов':'scout','адептов':'acolyte','магов':'mage'
 };
 for(const [id,item] of Object.entries(data.items||{})){
  if(item?.kind!=='TOY'||!Number.isSafeInteger(item.level))continue;
  const match=String(item.name||'').match(/^Шкатулка .+ для (воинов|следопытов|адептов|магов)$/i);
  if(!match)continue;
  rewardChests.set(id,{level:item.level,family:rewardFamilies[match[1].toLowerCase()]});
 }
 const chestRecords=Object.fromEntries(
  [...(data.chests?.boxes||[]),...(data.chests?.npc||[])].map(box=>[String(box.i),box]));
 // All actual item-catalog containers belong to the encyclopedia, even if
 // this OS snapshot has no opening probabilities for them. Storage upgrades
 // ("Большой сундук (7 дней)", etc.) are not loot containers.
 for(const [id,item] of Object.entries(data.items||{})){
  const label=String(item?.name||'');
  if(!/^(?:Сундук(?:\s|$)|Шкатулка(?:\s|$)|Красный сундук$|Зеленый сундук$|Синий сундук$)/i.test(label))continue;
  if(!Object.hasOwn(chestRecords,id))
   chestRecords[id]={i:Number(id),rolls:[],unlistedContents:true};
 }
 for(const id of rewardChests.keys())if(!Object.hasOwn(chestRecords,id))
  chestRecords[id]={i:Number(id),rolls:[],unlistedContents:true};
 // Only explicit source names are linked to named map entries: this is not a
 // claim about drop locations, NPC service availability or opening odds.
 const locationChestNames={
  52001:'Восточная дорога Ветров',52002:'Северная дорога Ветров',
  52003:'Западная дорога Ветров',52004:'Долина Нельштадт',
  52005:'Долина Монтори',52006:'Подножье Горды',
  52007:'Лейбгольдские теснины',52008:'Пустыня Химурарту',
  52009:'Север великой Тамбринской пустыни',
  52011:'Покинутые земли Мальдии'
 };
 const chestLocation=new Map();
 for(const [id,name] of Object.entries(locationChestNames)){
  const found=Object.entries(data.maps||{}).filter(([,map])=>
   normalizeSearch(map.name).includes(normalizeSearch(name))||
   normalizeSearch(name).includes(normalizeSearch(map.name)));
  if(found.length)chestLocation.set(id,found.map(([key])=>key));
 }
 const chapters={
  item:data.items||{},monster:data.monsters||{},map:maps,
  npc:{...(data.trades?.npcs||{}),...astirNpcs},
  chest:chestRecords,
  instance:Object.fromEntries((data.instances||[]).map(x=>[String(x.id),x])),
  skill:data.skills||{},soul:data.souls||{}
 };

 // Preserve all original records for game formulas, links and source relations.
 // Suppress only exact display copies and script-only variants of active skills.
 const entries={},terms={},aliases={},variants={},byName={};
 const zoneMonsterIds=new Set();
 for(const zone of data.tables?.zoneDrops||[])for(const group of zone.rows||[])
  if(group.mob!=null)zoneMonsterIds.add(String(group.mob));
 for(const [type,records] of Object.entries(chapters)){
  const all=Object.entries(records),hidden=new Map(),signatures=new Map();
  const nameGroups=new Map(),monsterTwins=type==='monster'?new Map():null;
  const label=([id,rec])=>type==='chest'?(data.items?.[id]?.name||rec.name):rec.name;
  // Normalize a label once. Only records in the same name group can
  // be display duplicates. Avoid sorting and serializing every unique record.
  const text=new Map();
  for(const pair of all){
   const [id]=pair,name=normalizeSearch(label(pair));
   text.set(id,type==='soul'&&data.items?.[id]?.name?
    normalizeSearch([label(pair),data.items[id].name].filter(Boolean).join(' ')):name);
   if(!name)continue;
   const group=nameGroups.get(name)||[];
   group.push(pair);nameGroups.set(name,group);
  }
  for(const [name,group] of nameGroups)if(group.length>1)for(const pair of group){
   const content=Object.fromEntries(Object.entries(pair[1])
    .filter(([key])=>key!=='id'&&key!=='iconId')
    .sort(([a],[b])=>a.localeCompare(b)));
   const signature=name+'|'+JSON.stringify(content);
   if(monsterTwins){
    const twins=monsterTwins.get(signature)||[];
    twins.push(pair[0]);monsterTwins.set(signature,twins);
   }else if(signatures.has(signature))hidden.set(pair[0],signatures.get(signature));
   else signatures.set(signature,pair[0]);
  }
  if(monsterTwins){
   // A monster's numeric ID is not its encyclopedia identity. Group records
   // only when every stat and name matches, and their recorded drop tables match.
   // Different loot tables must remain separate; location links are unioned.
   const evidence=id=>(drops.get(id)?.length||0)+(mobLocations.get(id)?.length||0)+
    Number(zoneMonsterIds.has(id));
   const richest=ids=>ids.slice().sort((a,b)=>
    evidence(b)-evidence(a)||Number(a)-Number(b))[0];
   for(const ids of monsterTwins.values()){
    if(ids.length<2)continue;
    const withLoot=ids.filter(id=>(drops.get(id)?.length||0)>0);
    if(!withLoot.length){
     const primary=richest(ids);
     for(const id of ids)if(id!==primary)hidden.set(id,primary);
     continue;
    }
    const byLoot=new Map();
    for(const id of withLoot){
     // Manually added acquisitions are sources too: a distinct owner-edit
     // must not disappear when the underlying game drop table happens to match.
     const signature=JSON.stringify([data.drops?.[id]||null,
      manualMonsterSources.get(id)||[]]);
     const matches=byLoot.get(signature)||[];
     matches.push(id);byLoot.set(signature,matches);
    }
    const active=[...byLoot.values()].map(group=>{
     const primary=richest(group);
     for(const id of group)if(id!==primary)hidden.set(id,primary);
     return primary;
    });
    const primary=richest(active);
    for(const id of ids){
     if((drops.get(id)?.length||0)>0)continue;
     // A separate map-only or zone-only creature with no loot is ambiguous
     // when other exact-stat variants DO have loot: preserve that identity.
     if(evidence(id)>0)continue;
     hidden.set(id,primary);
    }
   }
  }
  if(type==='skill')for(const group of nameGroups.values()){
   const branches=new Map();
   for(const pair of group){
    const key=String(pair[1].branch||'');
    const rows=branches.get(key)||[];
    rows.push(pair);branches.set(key,rows);
   }
   for(const rows of branches.values()){
    const primary=rows.find(([,skill])=>skill.learnable===true)?.[0];
    // Without an authoritative playable variant, do not guess which version
    // is current. Keep ambiguous non-learnable records separately.
    if(primary)for(const [id,skill] of rows)
     if(skill.learnable===false&&id!==primary)hidden.set(id,primary);
   }
  }
  const canonical=id=>{
   let key=String(id),hop=0;
   while(hidden.has(key)&&hop++<all.length)key=hidden.get(key);
   return key;
  };
  const keys=aliases[type]=new Map(),groups=variants[type]=new Map();
  const visible=entries[type]=[];
  for(const pair of all){
   const id=pair[0],key=canonical(id),group=groups.get(key)||[];
   keys.set(id,key);group.push(id);groups.set(key,group);
   if(key===id)visible.push(pair);
  }
  const names=byName[type]=new Map();
  for(const [name,group] of nameGroups)
   if(group.length>1)names.set(name,group.filter(([id])=>keys.get(id)===id));
  terms[type]=text;
 }
 const canonical=(type,id)=>aliases[type]?.get(String(id))||String(id);
 const related=(type,id)=>variants[type]?.get(canonical(type,id))||[String(id)];
 const sameName=(type,id)=>{
  const records=chapters[type]||{},entry=records[String(id)];
  const name=normalizeSearch(type==='chest'?data.items?.[id]?.name:entry?.name);
  if(!name)return [];
  return (byName[type]?.get(name)||[]).filter(([key])=>
   key!==canonical(type,id));
 };
 const uniqueRows=(rows,key)=>[...new Map(rows.map(row=>[key(row),row])).values()];
 const allLocations=id=>uniqueRows(related('monster',id).flatMap(key=>mobLocations.get(key)||[]),
  row=>row.type+':'+row.id);
 const allDrops=id=>uniqueRows(related('monster',id).flatMap(key=>drops.get(key)||[]),
  row=>[row.itemId,row.kind,row.percent,row.condition,row.quantity,row.slotAdd].join(':'));
 // This projection belongs to the EFFECTIVE index built after owner patches.
 // It has no WeakMap keyed by the static dataset: each refreshed index reads
 // its own current relations, records and source metadata.
 const catalogFacet=(type,id)=>{
  const key=String(id),record=chapters[type]?.[key];
  if(!record)return null;
  if(type==='monster')return {level:Number.isFinite(record.level)?record.level:null,
   locations:allLocations(key),lootCount:allDrops(key).length};
  if(type==='map'||type==='instance'){
   const reports=Array.isArray(record.roster||record.reportedSpawns)?
    record.roster||record.reportedSpawns:[];
   const listed=new Set(reports.map(row=>row.monsterId).filter(id=>id!=null).map(String));
   const roster=[...reports.map(row=>({level:row.level??chapters.monster[String(row.monsterId)]?.level})),
    ...[...new Set((record.mobs||[]).map(String))].filter(id=>!listed.has(id))
     .map(id=>chapters.monster[id]).filter(Boolean)];
   const levels=roster.map(row=>row.level).filter(Number.isFinite);
   return {monsterCount:roster.length,npcCount:type==='map'?
    new Set((npcLocations.get(key)||[]).map(([id])=>String(id))).size:0,
    minLevel:levels.length?Math.min(...levels):null,
    maxLevel:levels.length?Math.max(...levels):null,
    kind:type==='instance'?record.kind||null:record.placeType||null};
  }
  if(type==='npc'){
   const locations=Object.entries(maps).filter(([mapId])=>
    (npcLocations.get(mapId)||[]).some(([npcId])=>String(npcId)===key))
    .map(([id])=>({type:'map',id}));
   const purposes=[];
   if((npcTrades.get(key)||[]).length)purposes.push('trade');
   const service=String(record.service||'').trim();
   if(key===String(data.chests?.npcId)||service==='Открытие сундуков'||
    record.serviceEn==='Chest opening')purposes.push('chest');
   else if(service||record.serviceEn)purposes.push('service');
   return {locations,purposes};
  }
  if(type==='chest'){
   const reward=rewardChests.get(key),categories=new Set();
   if(reward)categories.add('level');
   for(const source of related('item',key).flatMap(id=>sources.get(id)||[])){
    if(source.type==='monster'||source.type==='owner-monster')categories.add('monster');
    else if(source.type==='npc')categories.add('npc');
    else if(source.type==='chest')categories.add('chest');
    else if(source.type==='zone'||source.type==='owner-map')categories.add('map');
   }
   // Raw TOY.classes contains historical WARRIOR placeholders even for
   // Acolyte boxes. Reuse the same confirmed family as the chest article.
   return {classes:reward?[reward.family.toUpperCase()]:[],
    rewardLevel:reward?.level??null,sources:[...categories]};
  }
  if(type==='skill')return {classes:Object.keys(record.classes||{}).filter(key=>
   record.classes[key]===1||record.classes[key]===true),branch:record.branch||null,
   kind:record.skillType==='PASSIVE'?'passive':activeSkillTypes.has(record.skillType)?'active':null};
  if(type==='soul')return {slots:[...new Set(record.slots||[])],effects:soulEffectCategories(record)};
  if(type==='item')return {level:Number.isFinite(record.level)?record.level:null,
   mainStat:Number.isFinite(record.W)?{key:'attack',value:record.W}:
    Number.isFinite(record.AC)?{key:'defense',value:record.AC}:null,
   soulSlots:Number.isSafeInteger(record.soulslot)&&record.soulslot>=0?record.soulslot:null};
  return {};
 };
 // Normalize bilingual aliases once per chapter and live render, not on every keypress.
 // Weak callback keys let old view closures be collected after navigation.
 const translatedSearchTerms=new WeakMap();
 const search=(type,query,displayName,options={})=>{
  const expanded=type==='skill'&&options.includeVariants===true;
  const all=expanded?Object.entries(chapters[type]||{}):entries[type]||[];
  const q=normalizeSearch(query).split(' ').filter(Boolean);
  if(!q.length)return all;
  let localized=null;
  if(typeof displayName==='function'){
   let chapters=translatedSearchTerms.get(displayName);
   if(!chapters){chapters=new Map();translatedSearchTerms.set(displayName,chapters)}
   const cacheKey=type+(expanded?':all':':primary');
   localized=chapters.get(cacheKey);
   if(!localized){
    localized=new Map(all.map(([id,rec])=>[id,normalizeSearch(displayName(id,rec))]));
    chapters.set(cacheKey,localized);
   }
  }
  return all.filter(([id])=>{
   const indexed=terms[type]?.get(id)||'';
   const translated=localized?.get(id)||'';
   return q.every(word=>indexed.includes(word)||translated.includes(word));
  });
 };
 return Object.freeze({
  sources:id=>uniqueRows(related('item',id).flatMap(key=>sources.get(key)||[]),
   row=>JSON.stringify(row)),
   drops:allDrops,
  trades:id=>(npcTrades.get(String(id))||[]).slice(),
   ownerNpcItems:id=>(ownerNpcItems.get(String(id))||[]).slice(),
   locations:allLocations,canonical,related,sameName,
  materialUses:id=>uniqueRows(related('item',id).flatMap(key=>materialTrades.get(key)||[]),
   row=>JSON.stringify(row)),
  residents:id=>(npcLocations.get(String(id))||[]).slice(),
  zones:id=>(zoneLocations.get(String(id))||[]).slice(),
  records:type=>chapters[type]||{},rewardChest:id=>rewardChests.get(String(id))||null,
  chestPlaces:id=>(chestLocation.get(String(id))||[]).slice(),
  search,catalogFacet,normalize:normalizeSearch,sourceCount:sources.size
 });
}
root.PandoraWikiData=Object.freeze({build,utilityCategories,itemSkillRelations,skillSuccessors,
 normalizeCatalogFilters,matchesCatalogFacet,soulEffectCategories});
})(typeof window==='undefined'?globalThis:window);
