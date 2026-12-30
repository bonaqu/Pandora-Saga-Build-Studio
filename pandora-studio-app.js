// Pandora Saga Build Studio — client-side character planner.
// No invented combat formulas. Historical catalog is labelled explicitly.
'use strict';
const $=id=>document.getElementById(id);
// One matching rule for the equipment picker and owner encyclopedia pickers.
// Terms may be reordered or separated by extra whitespace; ё/е match, too.
const searchWords=(text,query)=>window.PandoraSearchField.matches(text,query);
const startupOverlay=$('startupOverlay');
// Native inert keeps background controls out of pointer, keyboard and
// accessibility navigation while the D1 gate is visible. Capture-phase
// event guards below remain necessary to protect owner blur/autosave.
// The inline HTML watchdog has already made early body children inert. Adopt
// its exact original values instead of recording those temporary locks as
// permanent, or a successful startup would leave the UI inaccessible.
const prebootInert=window.__psPrebootInert;
prebootInert?.disconnect?.();
const startupInertBefore=prebootInert?.before instanceof Map?
 prebootInert.before:new Map();
delete window.__psPrebootInert;
let startupPreviousFocus=null,startupInertWatching=false;
const startupInertObserver=typeof MutationObserver==='function'?
 new MutationObserver(()=>{
  if(!startupOverlay.hidden)syncStartupBackgroundInert();
 }):null;
function syncStartupBackgroundInert(){
 if(!startupOverlay.hidden){
  if(startupInertBefore.size===0){
   const focused=document.activeElement;
   if(focused&&focused!==document.body&&focused!==startupOverlay&&
    !startupOverlay.contains(focused))startupPreviousFocus=focused;
  }
  for(const child of document.body.children){
   if(child===startupOverlay||child.tagName==='SCRIPT')continue;
   if(!startupInertBefore.has(child))startupInertBefore.set(child,child.inert);
   child.inert=true;
  }
  if(startupInertObserver&&!startupInertWatching){
   startupInertObserver.observe(document.body,{childList:true});
   startupInertWatching=true;
  }
  return;
 }
 startupInertObserver?.disconnect();
 startupInertWatching=false;
 for(const [child,wasInert] of startupInertBefore)
  if(child.isConnected)child.inert=wasInert;
 startupInertBefore.clear();
 const focused=startupPreviousFocus;
 startupPreviousFocus=null;
 if(focused?.isConnected&&!focused.closest?.('[inert]'))
  focused.focus?.({preventScroll:true});
}
function focusStartupRetry(){
 syncStartupBackgroundInert();
 $('startupRetry')?.focus({preventScroll:true});
}
let startupFinishId=0;
function setBootCopy(id,ru,en){
 const node=$(id);
 if(!node)return;
 const russian=node.querySelector('[data-boot-ru]'),english=node.querySelector('[data-boot-en]');
 if(russian)russian.textContent=ru;
 if(english)english.textContent=en;
}
function defaultBootCopy(){
 setBootCopy('startupTitle','Загружаем мир Пандоры','Entering the world of Pandora');
 setBootCopy('startupMicro','Игровые данные проверяются перед показом',
  'Validating live catalog before display');
 setBootCopy('startupRetry','Повторить подключение','Reconnect');
}
function startupMessage(ru,en,locale=lang){
 defaultBootCopy();
 startupOverlay.hidden=false;
 startupOverlay.classList.remove('is-finished');
 startupOverlay.dataset.state='loading';
 startupOverlay.dataset.language=locale;
 startupOverlay.setAttribute('aria-label',locale==='en'?'Loading game data':'Загрузка игровых данных');
 $('startupStatus').textContent=locale==='en'?en:ru;
 syncStartupBackgroundInert();
 startupOverlay.focus({preventScroll:true});
}
function startupDone(){
 // The early HTML watchdog is for FIRST boot only. Later language loads or
 // update dialogs must never be treated as an unstarted application.
 startupOverlay.dataset.bootCompleted='1';
 const token=++startupFinishId;
 startupOverlay.classList.add('is-finished');
 setTimeout(()=>{
  if(token===startupFinishId&&startupOverlay.classList.contains('is-finished')){
   startupOverlay.hidden=true;
   syncStartupBackgroundInert();
   window.requestIdleCallback?.(deadline=>{
    if(deadline.timeRemaining()>12&&!stageAttributesPage)bookMetricFormat().format(0);
   });
  }
 },420);
}
function startupError(error){
 console.warn('Build Studio startup failed',error);
 startupOverlay.hidden=false;startupOverlay.classList.remove('is-finished');
 startupOverlay.dataset.state='error';startupOverlay.dataset.language=lang;
 startupOverlay.setAttribute('aria-label',lang==='en'?'Game data unavailable':'Игровые данные недоступны');
 setBootCopy('startupTitle','Не удалось загрузить игровые данные','Game data could not be loaded');
 setBootCopy('startupMicro','Для запуска необходим проверенный каталог игры.',
  'A verified game catalog is required to start.');
 const timedOut=error?.name==='TimeoutError'||error?.name==='AbortError';
 $('startupStatus').textContent=lang==='en'?
  timedOut?'Game data loading took too long. Retry the connection; your saved builds are preserved.':
   'Could not retrieve or verify current game data. Retry the connection; your saved builds are preserved.':
  timedOut?'Загрузка игровых данных затянулась. Повтори подключение — сохранённые билды не удаляются.':
   'Не удалось получить или проверить актуальные игровые данные. Повтори попытку — сохранённые билды не удаляются.';
 focusStartupRetry();
 scheduleOnlineRetry();
}
const VIEW_KEY='ps-studio-navigation.v2';
function readView(){try{return JSON.parse(sessionStorage.getItem(VIEW_KEY)||'{}')||{}}catch{return{}}}
const bootView=readView();
let expandedClassKeys=new Set(Array.isArray(bootView.expandedClasses)?bootView.expandedClasses:[]);
let classTreeTouched=Boolean(bootView.classTreeTouched);
let originActive=window.PandoraOriginModel.tab(bootView.origin);
let jobPathKey=typeof bootView.jobPathKey==='string'?bootView.jobPathKey:null;
function renderOriginTabs(){
 document.querySelectorAll('[data-origin-section]').forEach(section=>{
  section.hidden=section.dataset.originSection!==originActive;
 });
 document.querySelectorAll('[data-origin-tab]').forEach(button=>{
  const selected=button.dataset.originTab===originActive;
  button.classList.toggle('active',selected);
  ownerDockPatchAttr(button,'aria-selected',String(selected));
  button.tabIndex=selected?0:-1;
 });
}
function saveView(event){
 if(wikiHistoryRestoring)return;
 try{sessionStorage.setItem(VIEW_KEY,JSON.stringify({
 tab:activeTab,open:!!document.getElementById('detailPanel')?.classList.contains('is-open'),
 page:Math.round(window.scrollY),inner:document.getElementById('detailContent')?.scrollTop||0,
 slot:selectedSlot,slotView:stageSlotView,slotOpen:stageSlotPickerOpen,attributes:stageAttributesPage,
  slotQuery:stageSlotQuery,slotShown:stageSlotShown,slotOnlyAvailable:stagePickerOnlyAvailable,
 expandedClasses:[...expandedClassKeys],classTreeTouched,origin:originActive,jobPathKey,pathPage:heroPathPage,
 soulQuery:stageSoulQuery,soulShown:stageSoulShown,wikiCatalogWidth,wikiSkillFilter,
 wikiHomeOpen,wikiCatalogFilters,wikiPosition:wikiPosition(),
 skillGroup:selectedSkillGroup,expandedBranch:inlineBranchId,groupTouched:pathGroupTouched,
 pathScroll:document.getElementById('skillBranches')?.scrollTop||0
 }))}catch{}
 if(event?.type==='scroll'){
  if(wikiHistoryScrollTimer===null)wikiHistoryScrollTimer=setTimeout(()=>{
   wikiHistoryScrollTimer=null;saveWikiHistory();
  },400);
 }else{
  if(wikiHistoryScrollTimer!==null)clearTimeout(wikiHistoryScrollTimer);
  wikiHistoryScrollTimer=null;saveWikiHistory();
 }
}

const API='https://ps-build-studio-cloud.bonaqu.workers.dev';
// #390: exact release/digest only. The Worker endpoint is disabled unless the
// operator enables its protected read-only preview AFTER a verified D1 seed.
// A missing/invalid/slow snapshot never replaces authorial source or CAS edits.
const EDITORIAL_DEFAULTS_PIN='0.948.0-5637e5c111eb4528';
const STATS=['Выносливость','Сила','Ловкость','Сноровка','Дух','Интеллект'];
const portraitOptions=[{"race":0,"gender":1},{"race":0,"gender":0},{"race":1,"gender":1},{"race":1,"gender":0},{"race":2,"gender":0},{"race":3,"gender":0},{"race":4,"gender":0},{"race":5,"gender":0}];
function selectedPortraitIndex(race,gender){
 const index=portraitOptions.findIndex(v=>v.race===race&&v.gender===((race===0||race===1)?gender:0));
 return Math.max(0,index);
}
const races=[['Человек','Human','human_f','human_m'],['Эльф','Elf','elf_f','elf_m'],['Цверг','Dwarf','dwarf','dwarf'],['Мирина','Myrine','myrine','myrine'],['Энкиду','Enkidu','enkidu','enkidu'],['Кролль','Lapin','lapin','lapin']];
let jobs=['Warrior','Gradiator','Juggernaut','Dragoon','Knight','General','Paladin','Scout','Archer','Sniper','Hunter','Provocateur','Assassin','Saboteur','Acolyte','Priest','Cleric','Enchanter','Ascetic','Monk','Exorcist','Mage','Wizard','Warlock','Conjurer','Sorcerer','Corrupter','Shadowblade'];
let branches=window.PandoraGameNavigation.groups.flatMap(group=>group.branches.map(id=>({id,name:id})));
let selectedSkillGroup=bootView.groupTouched&&bootView.skillGroup===null?null:
 window.PandoraGameNavigation.groups.some(group=>group.id===bootView.skillGroup)?bootView.skillGroup:'melee';
let heroPathPage=bootView.pathPage==='skills'?'skills':'growth',pathSkillQuery='',pathSkillFilter='all',
 pathSkillShown=24,pathGroupTouched=Boolean(bootView.groupTouched);
const jobKeys=['WARRIOR','GLADIATOR','JUGGERNAUT','DRAGOON','KNIGHT','GENERAL','PALADIN','SCOUT','ARCHER','SNIPER','PREDATOR','AGENT','ASSASSIN','DISTURBANCE','ACOLYTE','PRIEST','CLERIC','ENCHANTER','ASCETIC','MONK','EXORCIST','MAGE','WIZARD','WARLOCK','CONJURER','DARKROAR','JESTER','CALAMITY'];
const slotKeys=['weapon','shield','head','body','gloves','legs','feet','cloak','ring','ring','neck','belt','ear','ear'];
const slots=[['Оружие','⚔'],['Щит','◈'],['Шлем','♜'],['Броня','♟'],['Перчатки','♧'],['Штаны','♙'],['Обувь','♧'],['Плащ','❧'],['Кольцо I','◉'],['Кольцо II','◉'],['Амулет','✥'],['Пояс','♢'],['Серьга I','✧'],['Серьга II','✧']];
const englishGearSlots=['Weapon','Shield','Helmet','Armor','Gloves','Pants','Boots','Cloak',
 'Ring I','Ring II','Amulet','Belt','Earring I','Earring II'];
const gearSlotName=index=>lang==='en'?englishGearSlots[index]:slots[index][0];
// Game rule codes remain unchanged; localize their public explanation only.
function gearIssueLabel(message){
 if(lang!=='en')return message;
 const en={
  'Выберите расу и профессию':'Choose a race and class',
  'Предмет отсутствует в каталоге':'Item is missing from the catalog',
  'Предмет не подходит этому слоту':'Item cannot be equipped in this slot',
  'Броня занимает также слот штанов':'Armor also occupies the pants slot',
  'Не подходит происхождению героя':'Race requirement is not met',
  'Это декоративный предмет':'Cosmetic equipment',
  'Двуручное оружие занимает обе руки':'Two-handed weapon occupies both hands',
  'Нет данных':'Item data unavailable','Другой слот':'Different equipment slot',
  'Не подходит классу':'Class requirement is not met'
 };
 const value=String(message||'');
 return en[value]||value.replace(/^Требуется уровень (\d+)$/,'Requires level $1');
}
function fresh(){return{race:null,gender:0,job:null,level:1,branch:3,points:Object.fromEntries(branches.map(b=>[b.id,0])),mastery:{},masteryFormat:2,masteryAuto:true,stats:Object.fromEntries(STATS.map(s=>[s,0])),equipment:{},souls:{},soulOwners:{},socketCapacities:{},refinements:{},gems:{},vitalsBuffs:{guildHp:0,guildMp:0,lifeSign:false},attributeBuffs:{guildAll:0,honorCuriosity:false,mounted:false,proelium:false,proeliumPotency:0,potionEffectsEnabled:false,guildLifeRecovery:0,guildManaRecovery:0,guildHealing:0,guildLevel:0,priestClass:'ENCHANTER',priestEnabled:true,priestSpi:134,priestBlessing:90,priestHymn:30,priestBenevolence:0,priestExorcism:26,allyPeaceSpi:134,allyPeaceHymn:30,allyNaturalLevel:45,allyHealingLevel:45,
 allyHealingSpi:134,allyHealingMastery:41,allyRegeneration:false,
 allyRestoration:false,combatFreeWind:false,nextMagicConcentration:false,priestGratia:false,priestLapisMedio:false,priestEncouragement:false,resistanceSkillIds:[],remakedSkillIds:[]},name:'Новый герой',profile:{guild:'',nation:'',rank:'',about:''},racialPassiveId:null}};
let state=fresh(),activeTab=bootView.tab==='equipment'?'wiki':(['character','builds','wiki'].includes(bootView.tab)?bootView.tab:'character'),catalog={skills:null,equipment:null,souls:null,classes:null,meta:null,racialPassives:null,live:false},selectedSkill=null,selectedSlot=0,gearMode='equipment',builds=[],override={},adminToken='',adminEditing=false,lang=localStorage.getItem('ps-build-lang')==='en'?'en':'ru',catalogSource=null,officialEnglish=null,approvedSkillIdNames=null,compareIds=[],skillSearch='',skillOnlyAvailable=false,wikiShown=100,selectedSocket=0,characterPanelTab='character',iconManifest=null,wikiData=null,wikiIndex=null,wikiPending=null,wikiSelection={type:'item',id:null,highlight:null},wikiChestRewardFilter={id:null,type:'all',slot:'all',soul:'all',plus:'all',quantity:'all',item:'all',chance:'all',sort:'chance-desc'},wikiSearch='',wikiItemType='equipment',wikiElementFilter='all',wikiEffectFilter='all',wikiSkillFilter=['player','racial','guild','special','variants','other','unknown','all'].includes(bootView.wikiSkillFilter)?bootView.wikiSkillFilter:'player',wikiItemLayout='list',wikiItemEligibility='all';
let wikiCatalogWidth='split',wikiCatalogExplicit=false,wikiHomeOpen=true,
 wikiCatalogOrigin=location.hash.startsWith('#wiki/')?
  validWikiCatalogOrigin(history.state?.psWikiCatalog):null;
let wikiCatalogFilters=bootView.wikiCatalogFilters||{};
let wikiHistoryRestoring=false,wikiHistoryRestoreEpoch=0,wikiHistoryScrollTimer=null;
// A damaged browser draft must not prevent the independent saved-build library
// from loading. Keep the original storage untouched for manual recovery.
function safeStoredBuildRows(value){
 return Array.isArray(value)?window.PandoraBuildLibraryMerge.orderByCreation(
  value.filter(row=>row&&typeof row==='object'&&!Array.isArray(row)&&
   typeof row.id==='string'&&row.id.length>0&&
   row.data&&typeof row.data==='object'&&!Array.isArray(row.data))):[];
}
try{
 const saved=localStorage.getItem('ps-build-studio.v1');
 if(saved){
  const parsed=JSON.parse(saved);
  if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)){
   const base=fresh(),record=value=>value&&typeof value==='object'&&
    !Array.isArray(value)?value:{};
   state={...base,...parsed,
    points:{...base.points,...record(parsed.points)},
    mastery:{...base.mastery,...record(parsed.mastery)},
    masteryFormat:window.PandoraSkillProgression.savedMasteryFormat(parsed.masteryFormat),
    // Preserve malformed allocations until the user explicitly repairs them.
    stats:parsed.stats!=null&&(typeof parsed.stats!=='object'||Array.isArray(parsed.stats))?
     parsed.stats:{...base.stats,...record(parsed.stats)},
    equipment:{...base.equipment,...record(parsed.equipment)},
    souls:{...base.souls,...record(parsed.souls)},
    soulOwners:{...base.soulOwners,...record(parsed.soulOwners)},
    socketCapacities:{...base.socketCapacities,...record(parsed.socketCapacities)},
    refinements:{...base.refinements,...record(parsed.refinements)},
    gems:{...base.gems,...record(parsed.gems)},
    vitalsBuffs:{...base.vitalsBuffs,...record(parsed.vitalsBuffs)},
    attributeBuffs:{...base.attributeBuffs,...record(parsed.attributeBuffs)},
    profile:{...base.profile,...record(parsed.profile)}};
  }
 }
}catch(error){console.warn('Character draft could not be restored',error)}
try{
 builds=safeStoredBuildRows(JSON.parse(localStorage.getItem('ps-build-library.v1')||'[]'));
}catch(error){builds=[];console.warn('Saved build list could not be parsed',error)}
const ACTIVE_BUILD_KEY='ps-active-build-id.v1';
function restoreActiveBuildId(){
 let id=null;
 try{id=sessionStorage.getItem(ACTIVE_BUILD_KEY)}catch{}
 if(!/^[a-f0-9]{32}$/.test(id||'')){
  try{id=localStorage.getItem(ACTIVE_BUILD_KEY)}catch{}
 }
 return /^[a-f0-9]{32}$/.test(id||'')&&builds.some(b=>b.id===id)?id:null;
}
let activeBuildId=restoreActiveBuildId();
function selectActiveBuild(id){
 activeBuildId=id;
 try{if(id)sessionStorage.setItem(ACTIVE_BUILD_KEY,id);else sessionStorage.removeItem(ACTIVE_BUILD_KEY)}catch{}
 try{window.PandoraBuildScope.setOwned(localStorage,libraryScopeId(),ACTIVE_BUILD_KEY,id)}catch{}
}
let racePreviewIndex=selectedPortraitIndex(state.race,state.gender),stageSlotPickerOpen=false,
 stageSlotQuery=typeof bootView.slotQuery==='string'?bootView.slotQuery.slice(0,120):'',
 stageSlotShown=Number.isInteger(bootView.slotShown)&&bootView.slotShown>=48&&
  bootView.slotShown<=10000?bootView.slotShown:48,
 stagePickerOnlyAvailable=bootView.slotOnlyAvailable===true,
 stageItemSort='default',stageSoulSort='default',
inlineBranchId=bootView.groupTouched&&bootView.expandedBranch===''?'':(
 typeof bootView.expandedBranch==='string'&&window.PandoraGameNavigation.all.has(bootView.expandedBranch)?
 bootView.expandedBranch:null),
pathScrollRestored=false,
stageSlotView=['choose','details','souls','gems'].includes(bootView.slotView)?bootView.slotView:'choose',
stageSoulQuery=typeof bootView.soulQuery==='string'?bootView.soulQuery.slice(0,120):'',
stageSoulShown=Number.isInteger(bootView.soulShown)&&bootView.soulShown>=80&&
 bootView.soulShown<=10000?bootView.soulShown:80,
stageSoulScrollTop=0,stageGemQuery='',gameTables=null,gameItemForth=null,
stageAttributesPage=['summary','attack','defense','buffs','effects','recovery'].includes(bootView.attributes)?bootView.attributes:null;
if(Number.isInteger(bootView.slot)&&bootView.slot>=0&&bootView.slot<slots.length)selectedSlot=bootView.slot;
// A failed draft write must be visible, even when the user is not in My Builds.
// Show just one persistent status, not a toast for every slider movement.
function draftStorageStatus(failed){
 const id='draftStorageWarning';
 let element=document.getElementById(id);
 if(!failed){element?.remove();return}
 if(!element){
  element=document.createElement('div');
  element.id=id;
  element.className='draft-storage-warning';
  element.setAttribute('role','alert');
  element.append(document.createElement('strong'),document.createElement('span'));
  document.body.append(element);
 }
 if(element.dataset.lang===lang)return;
 element.dataset.lang=lang;
 element.querySelector('strong').textContent=lang==='en'?
  'Character changes not saved':'Изменения героя не сохранены';
 element.querySelector('span').textContent=lang==='en'?
  'They may be lost after reloading. Free up browser storage or allow this site to save data.':
  'После перезагрузки изменения могут пропасть. Освободи место в браузере или разреши сайту сохранять данные.';
}
// Current character changes remain a local draft until explicit user save.
function persist(){
 try{
  const committed=window.PandoraBuildScope.setOwned(localStorage,libraryScopeId(),
   'ps-build-studio.v1',JSON.stringify(state));
  draftStorageStatus(committed!==true);
  return committed;
 }catch(error){
  console.warn('Draft could not be stored locally',error);
  draftStorageStatus(true);return false;
 }
}
function persistBuilds(){
 try{
  const normalized=JSON.stringify(builds);
  let serialized=normalized;
  // Sorting is a UI preference. A readiness checkpoint or a no-op draft
  // save must not silently rewrite the original build library's order.
  // Only an actual library change may replace the persisted row sequence.
  const stored=window.PandoraBuildScope.getOwned(localStorage,libraryScopeId(),
   'ps-build-library.v1');
  try{
   const rows=JSON.parse(stored);
   if(Array.isArray(rows)&&rows.length===builds.length&&
    JSON.stringify(safeStoredBuildRows(rows))===normalized)
    serialized=stored;
  }catch{ /* A damaged library is never treated as an equivalent copy. */ }
  return window.PandoraBuildScope.setOwned(localStorage,libraryScopeId(),
   'ps-build-library.v1',serialized);
 }catch(error){console.warn('Build library could not be stored locally',error);return false}
}
const CLOUD_TOKEN_KEY='ps-build-library-secret.v1';
const CLOUD_DELETES_KEY='ps-build-library-pending-deletes.v1';
let libraryChangeId=0,cloudLoadRequestId=0;
function queuedDeletes(){
 try{return JSON.parse(window.PandoraBuildScope.getOwned(localStorage,libraryScopeId(),
  CLOUD_DELETES_KEY)).filter(v=>/^[a-f0-9]{32}$/.test(v))}
 catch{return []}
}
function queueDelete(id){const ids=new Set(queuedDeletes());ids.add(id);
 window.PandoraBuildScope.setOwned(localStorage,libraryScopeId(),
  CLOUD_DELETES_KEY,JSON.stringify([...ids]))}
function acknowledgeDelete(id){window.PandoraBuildScope.setOwned(localStorage,libraryScopeId(),
 CLOUD_DELETES_KEY,JSON.stringify(queuedDeletes().filter(v=>v!==id)))}
let cloudLibraryStatus='Подключаем облачную библиотеку…';
function cloudToken(){
 let token=localStorage.getItem(CLOUD_TOKEN_KEY);
 if(!/^[a-f0-9]{64}$/.test(token||'')){
  token=newId()+newId();localStorage.setItem(CLOUD_TOKEN_KEY,token);
 }
 return token;
}
// This tab owns its guest secret for its lifetime. Another browser tab may
// connect a different guest library using the same origin-localStorage.
let tabGuestSecret=cloudToken(),tabOwnerScope=null;
function libraryScopeId(){
 return window.PandoraBuildScope.owner(window.PandoraAccountUI?.username(),tabGuestSecret);
}
function restoreScopedDraft({initial=false}={}){
 // Another tab can switch the shared primary keys between transition()
 // and restoration. Read the requested owner's independent recovery cache
 // whenever those keys currently belong to a different account.
 const readOwned=key=>window.PandoraBuildScope.getOwned(
  localStorage,libraryScopeId(),key);
 try{
  const raw=JSON.parse(readOwned('ps-build-studio.v1')||'null');
  const base=fresh(),record=value=>value&&typeof value==='object'&&
   !Array.isArray(value)?value:{};
  state=raw&&typeof raw==='object'&&!Array.isArray(raw)?
   {...base,...raw,points:{...base.points,...record(raw.points)},
    mastery:{...base.mastery,...record(raw.mastery)},
    masteryFormat:window.PandoraSkillProgression.savedMasteryFormat(raw.masteryFormat),
    stats:raw.stats!=null&&(typeof raw.stats!=='object'||Array.isArray(raw.stats))?
     raw.stats:{...base.stats,...record(raw.stats)},
    equipment:{...base.equipment,...record(raw.equipment)},
    souls:{...base.souls,...record(raw.souls)},
    soulOwners:{...base.soulOwners,...record(raw.soulOwners)},
    socketCapacities:{...base.socketCapacities,...record(raw.socketCapacities)},
    refinements:{...base.refinements,...record(raw.refinements)},
    gems:{...base.gems,...record(raw.gems)},
    vitalsBuffs:{...base.vitalsBuffs,...record(raw.vitalsBuffs)},
    attributeBuffs:{...base.attributeBuffs,...record(raw.attributeBuffs)},
    profile:{...base.profile,...record(raw.profile)}}:base;
 }catch{state=fresh()}
 try{
  const rows=JSON.parse(readOwned('ps-build-library.v1')||'[]');
  builds=safeStoredBuildRows(rows);
 }catch{builds=[]}
 const ownedActive=readOwned(ACTIVE_BUILD_KEY);
 activeBuildId=/^[a-f0-9]{32}$/.test(ownedActive||'')&&
  builds.some(row=>row.id===ownedActive)?ownedActive:null;
 compareIds=[];
 if(!initial)buildSearchQuery='';
}
function activateLibraryScope({carry=false,carryFrom=null,initial=false}={}){
 const next=libraryScopeId();
 let legacyOwner=null;
 try{
  const old=JSON.parse(localStorage.getItem('ps-account-session.v1')||'null')?.username;
  if(typeof old==='string')legacyOwner='account:'+old.toLowerCase();
 }catch{}
 const changedInStorage=window.PandoraBuildScope.transition(localStorage,next,{
  carry,carryFrom:carryFrom||window.PandoraBuildScope.owner(null,tabGuestSecret),
  legacyOwner
 }).changed;
 const changed=changedInStorage||(tabOwnerScope!==null&&tabOwnerScope!==next);
 tabOwnerScope=next;
 if(changed){
  libraryChangeId++;
  restoreScopedDraft({initial});
  if(!initial){restoreLoadedBuildUI();render()}
 }
 return changed;
}
// Preserve pre-0.197 guest backups when upgrading a browser already signed in.
window.PandoraBuildScope.migrateLegacyGuest(localStorage,tabGuestSecret);
// Claim existing pre-upgrade local records for their former owner without losing them.
activateLibraryScope({initial:true});
async function cloudLibraryRequest(payload){
 if(!window.PandoraAccountUI?.isLoggedIn()){
  const error=new Error('Войдите в аккаунт, чтобы работать с билдами');
  error.reason='sign_in_required';throw error;
 }
 // A switching owner or revoked session must never redirect a request into
 // another account or to an obsolete guest-key library.
 const expectedOwner=tabOwnerScope;
 const credential=window.PandoraAccountUI?.token()||null;
 if(!expectedOwner||!expectedOwner.startsWith('account:')||
  tabOwnerScope!==expectedOwner||libraryScopeId()!==expectedOwner||!credential){
  const error=new Error('Владелец библиотеки изменился: облачный запрос не отправлен');
  error.reason='owner_changed';throw error;
 }
 const bearer=credential;
 // An unreachable Worker must not leave "Checking cloud" spinning forever.
 const signal=typeof AbortSignal!=='undefined'&&
  typeof AbortSignal.timeout==='function'?AbortSignal.timeout(payload?25000:20000):null;
 // One deadline for response headers AND JSON. A timed-out cloud write may
 // already have reached D1; never resubmit it implicitly from this transport.
 const untilAbort=window.PandoraStudioOnlineGate.untilAbort;
 const response=await untilAbort(()=>fetch(API+'/api/library',{method:payload?'POST':'GET',
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+bearer},
  ...(signal?{signal}:{}),
  ...(payload?{body:JSON.stringify(payload)}:{})}),signal);
 let data;
 try{data=await untilAbort(()=>response.json(),signal)}
 catch{throw Error('Нет ответа облачного сервера')}
 if(!response.ok){
  const error=new Error(data?.error||'Облачный сервер недоступен');
  error.httpStatus=response.status;error.reason=data?.reason||null;throw error;
 }
 // A successful HTTP status without the Worker contract must never erase
 // local differences or mark a build saved. GET must contain the actual list;
 // account-only mutations require an explicit positive acknowledgment.
 const verified=payload?data?.ok===true:Array.isArray(data?.records);
 if(!verified){
  const error=new Error('Облако не подтвердило результат. Изменения остались в браузере.');
  error.reason='unconfirmed';throw error;
 }
 return data;
}
function cloudStatusSource(message){
 // Do not imply that a guest has an authenticated account library.
 return !window.PandoraAccountUI?.isLoggedIn()&&
  message==='Облачная библиотека подключена'?
  'Гостевая облачная библиотека подключена':message;
}
function cloudStatusCopyKey(message){
 // Whitelist source-authored lifecycle copy only. Generated counts, arbitrary
 // server errors and player-entered content can never become D1 copy keys.
 const key=window.PandoraUILocale?.literalKey?.(cloudStatusSource(message));
 return key==='statusLibrarySignIn'||key?.startsWith('statusCloud')?key:null;
}
function cloudStatusText(message){
 // Keep batch outcomes as data so a locale change can translate every
 // retained reason without exposing generated counts as editable copy.
 if(message?.kind==='build-batch'){
  const count=lang==='en'?'Saved to cloud: '+message.confirmed+' of '+message.total+'.':
   'Сохранено в облаке: '+message.confirmed+' из '+message.total+'.';
  return [count,...new Set(message.failures),...message.notices]
   .map(cloudStatusText).join(' ');
 }
 if(message?.kind==='cloud-count')
  return cloudStatusText(message.label)+' ('+message.count+')';
 const label=cloudStatusSource(message);
 return window.PandoraUILocale?.ui(label,lang)||label;
}
function syncCloudStatusNode(node,message){
 if(!node)return;
 const key=cloudStatusCopyKey(message);
 if(adminEditing&&adminToken&&key)ownerDockPatchData(node,'ownerCopyKey',key);
 else node.removeAttribute('data-owner-copy-key');
 // A late cloud status update must not destroy a draft in the inline editor.
 // Repeated identical polling statuses should also avoid needless DOM writes.
 if(!node.nextElementSibling?.classList?.contains('ui-content-edit-host'))
  ownerDockPatchText(node,cloudStatusText(message));
 if(adminEditing&&adminToken&&key&&node.parentElement)
  bindAccountCopyEditors(node.parentElement);
}
function reportCloudStatus(message){
 cloudLibraryStatus=message;
 syncCloudStatusNode(document.querySelector('.cloud-library-status'),message);
}
function cloudOperationsAllowed(){
 // The code may be called from callbacks initiated BEFORE an outage. Every
 // network continuation must re-check the verified D1 gate before touching
 // the account's live library or dispatching a new write.
 return localCatalogHost||studioLiveReady&&!liveGateReason;
}
async function putCloudBuild(entry,notify){
 if(!cloudOperationsAllowed()||!window.PandoraAccountUI?.isLoggedIn())return false;
 // This guard also protects accidental call sites added in future changes.
 if(entry?.localOnly===true)return false;
 notify??=reportCloudStatus;
 const owner=libraryScopeId(),generation=libraryChangeId;
 try{
  await cloudLibraryRequest({action:'put',entry});
  if(cloudOperationsAllowed()&&libraryScopeId()===owner&&libraryChangeId===generation)
   notify('Сохранено в облаке');
  return true;
 }catch(error){
  console.warn('Build cloud save failed',error);
  // Pages may reach a compatible older Worker before its deployment completes.
  // Only recognize its exact permanent errors with the matching HTTP status.
  const reason=error.reason||(
   error.httpStatus===400&&error.message==='Invalid character'?'invalid_character':
   error.httpStatus===413&&error.message==='Library limit reached'?'library_limit':
   error.httpStatus===413&&['Build too large','Library entry too large'].includes(error.message)?'build_too_large':null);
  if(cloudOperationsAllowed()&&libraryScopeId()===owner&&libraryChangeId===generation)notify(
   error.httpStatus===400&&reason==='invalid_character'?
    'Сохранено в браузере · проверь параметры героя и сохрани билд снова.':
   error.httpStatus===413&&reason==='library_limit'?
    'Сохранено в браузере · облачная библиотека заполнена. Удали ненужный билд и обнови библиотеку.':
   error.httpStatus===413&&reason==='build_too_large'?
    'Сохранено в браузере · этот билд слишком большой для облака.':
   error.reason==='stale'||error.reason==='conflict'?
    'В облаке другая редакция · обновите библиотеку для сохранения обеих версий':
    error.reason==='unavailable'?
     'Сохранено в браузере · исходная облачная запись недоступна':
    error.reason==='deleted'?
     'Сохранено в браузере · исходный билд в облаке уже удалён':
    error.reason==='owner_changed'?
     'Аккаунт изменился · синхронизация остановлена':
     'Сохранено только в этом браузере · облако недоступно. Обнови библиотеку после восстановления соединения.');
  return false;
 }
}
// A batch must report the result of ALL records. Collect the same authored
// PUT feedback without letting an individual success replace another failure.
// The caller owns its account/generation and, for refresh, its GET request.
async function collectCloudBuildBatch(entries,isCurrent,eligible=()=>true){
 const result={kind:'build-batch',confirmed:0,total:0,failures:[],notices:[]};
 const current=()=>cloudOperationsAllowed()&&isCurrent();
 for(const entry of entries){
  if(!current())return null;
  if(!eligible(entry))continue;
  result.total++;
  let notice=null;
  const saved=await putCloudBuild(entry,message=>{notice=message});
  if(!current())return null;
  if(saved)result.confirmed++;
  else result.failures.push(notice||'Облако подключено · локальные копии ещё не сохранены');
 }
 return current()?result:null;
}
async function uploadSharedBuildBatch(entries,owner,generation){
 const result=await collectCloudBuildBatch(entries,()=>
  libraryScopeId()===owner&&libraryChangeId===generation);
 if(!result||!cloudOperationsAllowed()||libraryScopeId()!==owner||libraryChangeId!==generation)return;
 reportCloudStatus(result.failures.length?result:
  (lang==='en'?'All imported builds saved to cloud':'Все добавленные билды сохранены в облаке'));
}
async function deleteCloudBuild(id){
 if(!cloudOperationsAllowed()||!window.PandoraAccountUI?.isLoggedIn())return false;
 const owner=libraryScopeId();
 let queued=false;
 try{queueDelete(id);queued=true}
 catch(error){console.warn('Cannot persist pending deletion',error)}
 libraryChangeId++;
 const generation=libraryChangeId;
 try{
  await cloudLibraryRequest({action:'delete',id});
  // Only the owner who initiated deletion can clear its local pending tombstone.
  if(libraryScopeId()!==owner)return;
  if(queued)acknowledgeDelete(id);
  // Always clear the old tombstone, but only the latest user action owns
  // the visible cloud status and notification.
  if(libraryChangeId!==generation)return;
  reportCloudStatus('Билд удалён · все его ссылки отозваны');
  showStudioToast('Билд удалён. Все его ссылки больше не работают.','success');
 }catch(error){
  console.warn('Build cloud delete pending',error);
  if(libraryScopeId()!==owner||libraryChangeId!==generation)return;
  reportCloudStatus(queued?'Удалено в браузере · синхронизируем позже':
   'Не удалось записать удаление для повторной отправки');
  showStudioToast(queued?
   'Билд удалён локально. Ссылки перестанут работать после синхронизации с облаком.':
   'Облако недоступно. Повторное удаление не удалось поставить в очередь — пока ссылка может работать.','warning');
 }
}
async function loadCloudBuilds(){
 if(!cloudOperationsAllowed()||!window.PandoraAccountUI?.isLoggedIn())return;
 const generation=libraryChangeId,requestId=++cloudLoadRequestId;
 const owner=libraryScopeId();
 const latest=()=>requestId===cloudLoadRequestId&&libraryScopeId()===owner;
 let pendingDeleteFailures=0;
 try{
  for(const id of queuedDeletes()){
   if(!cloudOperationsAllowed()||libraryChangeId!==generation||!latest())return;
   try{
    await cloudLibraryRequest({action:'delete',id});
    if(!cloudOperationsAllowed()||libraryChangeId!==generation||!latest())return;
    acknowledgeDelete(id);
   }catch(error){
    if(libraryChangeId!==generation||!latest())return;
    // A failed revocation must remain queued, but must not hide every
    // other healthy cloud build. The pending ID is filtered by reconcile().
    pendingDeleteFailures++;
    console.warn('Pending cloud deletion will be retried',error);
   }
  }
  if(!cloudOperationsAllowed())return;
  const response=await cloudLibraryRequest();
  if(!cloudOperationsAllowed())return;
  // A manual refresh can overtake an older request for the same owner:
  // only the newest GET is allowed to reconcile the visible library.
  if(!latest())return;
  if(!Array.isArray(response.records))throw Error('Некорректная библиотека');
  // A click while GET was in flight must not bring back a deleted or old character.
  if(libraryChangeId!==generation){void loadCloudBuilds();return}
  const reconciled=window.PandoraBuildLibraryMerge.reconcile({
   local:builds,remote:response.records,pendingDeletes:queuedDeletes(),
   activeId:activeBuildId,newId,lang
  });
  const {outgoing,copies,unavailable}=reconciled;
  const beforeMerge=builds;
  builds=reconciled.merged;
  if(!persistBuilds()){
   // Never announce recovered copies as durable or upload local revisions
   // if the browser cannot commit the full reconciliation.
   builds=beforeMerge;
   reportCloudStatus('Не удалось сохранить облачные билды в браузере');
   showStudioToast('Недостаточно места для сохранения библиотеки. Освободи место в браузере.','error');
   return;
  }
  if(reconciled.activeId!==activeBuildId)selectActiveBuild(reconciled.activeId);
  refreshBuildsAfterCloudLoad();
  reportCloudStatus(outgoing.length?'Синхронизируем локальные изменения…':
   builds.some(entry=>entry.localOnly===true)?
    'Облако подключено · локальные копии ещё не сохранены':
    'Облачная библиотека подключена');
  const batch=await collectCloudBuildBatch(outgoing,()=>
   libraryChangeId===generation&&latest(),entry=>{
   const current=builds.find(x=>x.id===entry.id);
   return current&&current.at===entry.at&&!queuedDeletes().includes(entry.id);
  });
  if(!batch||!cloudOperationsAllowed()||libraryChangeId!==generation||!latest())return;
  if(copies&&libraryChangeId===generation&&latest()){
   batch.notices.push('Облачная версия основная · локальные отличия сохранены отдельной копией');
   showStudioToast('Обнаружены разные версии билда. Обе сохранены отдельно в библиотеке.','warning');
  }
  if(unavailable&&libraryChangeId===generation&&latest())
   batch.notices.push({kind:'cloud-count',
    label:'Некоторые облачные билды недоступны · исходные записи сохранены',count:unavailable});
  if(pendingDeleteFailures&&libraryChangeId===generation&&latest())
   batch.notices.push('Библиотека загружена · удаление некоторых ссылок ещё не подтверждено');
  if(batch.failures.length)reportCloudStatus(batch);
  else{
   if(batch.total)reportCloudStatus('Сохранено в облаке');
   for(const notice of batch.notices)reportCloudStatus(notice);
  }
 }catch(error){
  console.warn('Cloud library unavailable',error);
  if(cloudOperationsAllowed()&&libraryChangeId===generation&&latest())
   reportCloudStatus('Не удалось загрузить облачные билды. Локальные копии не удалены. Проверь соединение и нажми «Обновить библиотеку».');
 }
}

const controlGlyphIcon=Object.freeze({'✎':'edit','×':'close','✕':'close'});
function h(tag,attrs={},children=[]){const el=document.createElement(tag);
 if(tag==='input'||tag==='textarea'){
  const hint=String(attrs.autocomplete||'').toLowerCase();
  // A search for a user/login is still SEARCH, not an authentication form.
  // Password managers must only detect credential inputs explicitly marked
  // as such; arbitrary Russian/English placeholder text is never proof.
  const isLogin=String(attrs.type||'').toLowerCase()==='password'||
   ['username','current-password','new-password'].includes(hint)||
   attrs['data-auth-field']==='true';
  if(!isLogin){
   // Yandex's own webmaster guidance recommends the invalid token "none"
   // for ordinary site fields. "off" may still trigger stored logins.
   // This is best-effort; never relabel genuine account credentials.
   attrs={...attrs,autocomplete:'none','data-lpignore':'true','data-1p-ignore':'true',
    'data-bwignore':'true','data-form-type':'other',
    autocapitalize:'off',spellcheck:'false'};
   if(['text','search','email','url','tel'].includes(String(attrs.type||'text').toLowerCase()))
    attrs['aria-autocomplete']='none';
  }
 }
for(const[k,v]of Object.entries(attrs)){if(k==='class')el.className=v;else if(k==='text')el.textContent=v;else if(k==='html')throw Error('HTML injection prohibited');else if(k.startsWith('on'))el.addEventListener(k.slice(2),v);else if(['disabled','checked','selected','hidden','required','readOnly','multiple'].includes(k))el[k]=Boolean(v);else if(v!==undefined&&v!==null)el.setAttribute(k,String(v))}for(const c of [].concat(children))if(c!==null&&c!==undefined)el.append(typeof c==='string'?document.createTextNode(c):c);
 // Icon-only actions share SVGs and retain their existing ARIA names.
 if(tag==='button'&&children.length===0&&Object.hasOwn(controlGlyphIcon,attrs.text)){
  const icon=window.PandoraStudioIcons?.create(controlGlyphIcon[attrs.text]);
  if(icon)el.replaceChildren(icon);
 }
 if(tag==='span'&&attrs.class==='wiki-chest-chevron'){
  const icon=window.PandoraStudioIcons?.create('chevron-down');
  if(icon)el.replaceChildren(icon);
 }
 if(tag==='input'){
  if(String(attrs.type||'').toLowerCase()==='number')window.PandoraNumericField?.prepare(el);
  if(String(attrs.type||'').toLowerCase()==='search')window.PandoraSearchField?.prepare(el);
 }
 return el}
function imageUrl(name){return `assets/${name}.webp`}
const BRANCH_ICON_PATHS={"slash":"assets/skills/legacy/01-00.png","thrust":"assets/skills/legacy/02-00.png","brush":"assets/skills/legacy/03-00.png","blow":"assets/skills/legacy/04-00.png","defense":"assets/skills/legacy/05-00.png","archery":"assets/skills/legacy/07-00.png","alchemy":"assets/skills/legacy/08-00.png","assassin":"assets/skills/legacy/09-00.png","trap":"assets/skills/legacy/10-00.png","warding":"assets/skills/legacy/11-00.png","benevolence":"assets/skills/legacy/13-00.png","blessing":"assets/skills/legacy/14-00.png","exorcism":"assets/skills/legacy/15-00.png","hymn":"assets/skills/legacy/16-00.png","element":"assets/skills/legacy/18-00.png","embody":"assets/skills/legacy/19-00.png","darkness":"assets/skills/legacy/20-00.png","charm":"assets/skills/legacy/21-00.png","riding":"assets/skills/legacy/24-00.png"};
let unavailableIconIds=new Set();
function branchIcon(id){return typeof id==='string'&&Object.hasOwn(BRANCH_ICON_PATHS,id)?BRANCH_ICON_PATHS[id]:null}
// Verified via user-provided client locale manifests and four PNGs:
 // the two original race-skill drawings are intentionally swapped in RU/EN.
 // Both drawings already exist locally, so no new game art is distributed.
function localizedRaceSkillStem(stem,language){
 if(language!=='ru')return stem;
 if(stem==='skill_900050003')return 'skill_900060003';
 if(stem==='skill_900060003')return 'skill_900050003';
 return stem;
}
// Player artwork is always a local, bounded asset path.
function localArtwork(value){
 return typeof value==='string'&&value.length<=255&&
  /^assets\/(?:[A-Za-z0-9_-]+\/){0,3}[A-Za-z0-9_.-]+\.(?:png|webp|jpe?g)$/.test(value);
}
function skillIcon(cat,idx,record=null){
 const custom=override['visual.skill.'+(record?.id??(cat+'.'+idx))];
 if(localArtwork(custom))return custom;
 if(record?.iconId){
  const stem='skill_'+record.iconId,originals=iconManifest?.icons?.skills||{};
  // The client uses the opposite existing sprite for these two race
  // passives in Russian. Owner-assigned visual.skill.* still wins above.
  const localeStem=localizedRaceSkillStem(stem,lang);
  if(localeStem!==stem&&originals[stem]&&originals[localeStem])
   return originals[localeStem];
  // Exact original always beats a display-only reuse.
  if(originals[stem])return originals[stem];
  const source=iconManifest?.displayAliases?.skills?.[stem];
  if(source&&originals[source])return originals[source];
  // For newer D1-only skill records absent from the checked-in snapshot,
  // reuse art only when the displayed names match exactly. Memoize by source
  // references so large encyclopedia lists do not rescan on every card.
  const previous=skillIcon.nameIndex;
  if(!previous||previous.catalog!==catalog.skills||
     previous.wiki!==wikiData?.skills||previous.manifest!==iconManifest){
   const byName=new Map();
   for(const sourceSkills of [catalog.skills,wikiData?.skills]){
    for(const candidate of Object.values(sourceSkills||{})){
     const path=originals['skill_'+candidate?.iconId];
     const key=String(candidate?.name||'').normalize('NFKC')
      .trim().toLocaleLowerCase('ru').replace(/\s+/g,' ');
     if(path&&key&&!byName.has(key))byName.set(key,path);
    }
   }
   skillIcon.nameIndex={catalog:catalog.skills,wiki:wikiData?.skills,
    manifest:iconManifest,byName};
  }
  const key=String(record.name||'').normalize('NFKC')
   .trim().toLocaleLowerCase('ru').replace(/\s+/g,' ');
  const match=skillIcon.nameIndex.byName.get(key);
  if(match)return match;
  const catalogued=Boolean(catalog.skills?.[String(record.id)]||
   wikiData?.skills?.[String(record.id)]);
  if(catalogued){
   const original=unmirroredArtwork('skills',stem);
   if(original)return original;
  }
 }
 // An iconless skill uses the transparent, original-client question mark.
 // This is a presentation fallback, NOT an original for its missing OS ID.
 if(record)return 'assets/skills/icons/skill_unknown.webp';
 return branchIcon(cat);
}
// Client image URLs are always local. The verified original-only mirror
// recovers later catalog images after release; never hotlink a source host.
function unmirroredArtwork(kind,stem){
 if(!iconManifest||!['skills','items','souls'].includes(kind)||
  !/^[A-Za-z0-9_-]{1,120}$/.test(String(stem)))return null;
 const named=iconManifest?.icons?.[kind]?.[stem];
 if(named)return named;
 const missing=iconManifest?.missing?.find?.(row=>
  row?.kind===kind&&row.stem===stem);
 if(missing?.error==='HTTP 404')return null;
 return null; // Unmirrored source image: keep local placeholder.
}
function itemIcon(rec,kind='items'){
 const soul=kind==='souls'||rec?.kind==='SOUL';
 const custom=override[(soul?'visual.soul.':'visual.item.')+rec?.id];
 if(localArtwork(custom))return custom;
 if(!rec?.icon)return null;
 const pathKind=soul?'items':kind;
 const selfHostedSoul=soul?iconManifest?.icons?.souls?.[rec.icon]:null;
 const archived=selfHostedSoul||iconManifest?.icons?.[pathKind]?.[rec.icon];
 if(archived)return archived;
 const catalogued=Boolean(wikiData?.items?.[String(rec.id)]||
  wikiData?.souls?.[String(rec.id)]||
  catalog?.equipment?.[String(rec.id)]||
  catalog?.souls?.[String(rec.id)]||
  (typeof catalogSource!=='undefined'&&
   (catalogSource?.items?.[String(rec.id)]||
    catalogSource?.souls?.[String(rec.id)])));
 return catalogued?unmirroredArtwork(soul?'souls':pathKind,rec.icon):null;
}
function branchCap(branch){
 // No invented cap: when a game class is still loading, disable spending until real caps exist.
 return window.PandoraStudioRules.branchCap(catalog.classes,jobKeys[state.job],branch)??0;
}
function equipmentIssue(item,slot,snap=state){
 if(!Number.isInteger(snap.race)||!Number.isInteger(snap.job))
  return ['Выберите расу и профессию'];
 if(!item)return ['Предмет отсутствует в каталоге'];
 if(!window.PandoraEquipmentPlan.matchesEquipmentSlot(slot,item,slotKeys))
  return ['Предмет не подходит этому слоту'];
 const rules=window.PandoraStudioRules.equipment(item,{
  slot:slotKeys[slot],job:jobKeys[snap.job],level:snap.level
 });
 const missing=[...rules.missing];
 // One-piece armor must never award a second pair of trouser stats,
 // including if an old saved build has conflicting physical slots.
 if(slot===5&&snap.equipment?.[3]){
  const body=catalog.equipment?.[String(snap.equipment[3].id)];
  if(window.PandoraUIPlanner.occupiesBodyAndLegs(body))
   missing.push('Броня занимает также слот штанов');
 }
 if(!window.PandoraUIPlanner.raceCompatible(item,snap.race,snap.gender))
  missing.push('Не подходит происхождению героя');
 if(item.isCostumeOverlay===true||String(item.kind||'').startsWith('DECO_'))
  missing.push('Это декоративный предмет');
 if(slot===1&&item.slot==='shield'){
  const source=snap.equipment?.[0];
  const weapon=source&&catalog.equipment?.[String(source.id)];
  const usable=weapon&&window.PandoraStudioRules.equipment(weapon,{
   slot:'weapon',job:jobKeys[snap.job],level:snap.level
  }).allowed&&window.PandoraUIPlanner.raceCompatible(weapon,snap.race,snap.gender)&&
   weapon.isCostumeOverlay!==true&&!String(weapon.kind||'').startsWith('DECO_');
  if(window.PandoraEquipmentPlan.occupiesOffhand(weapon,Boolean(usable)))
   missing.push('Двуручное оружие занимает обе руки');
 }
 return missing;
}
function branchCapacities(snap=state){
 const klass=catalog.classes?.[jobKeys[snap.job]];
 return klass?.branchCaps||{};
}
function trainedBranchMasteries(innate={},snap=state){
 const caps=branchCapacities(snap);
 return Object.fromEntries(branches.map(({id})=>[
  id,window.PandoraSkillProgression.branchMastery(snap,id,innate,caps)
 ]));
}
function previewBaseStats(snap=state){
 // A new build has no game identity until both choices are explicit.
 if(!Number.isInteger(snap.race)||!Number.isInteger(snap.job)||
  snap.race<0||snap.race>=races.length||snap.job<0||snap.job>=jobKeys.length)return null;
 if(snap.stats!=null&&(typeof snap.stats!=='object'||Array.isArray(snap.stats)))return null;
 const clazz=catalog.classes?.[jobKeys[snap.job]],raceKey=window.PandoraGameNavigation.raceKeys[snap.race];
 const baseClass=clazz?.baseClass||jobKeys[snap.job];
 // Let the calculator validate raw persisted points before any coercion.
 const allocation=Object.fromEntries(['vit','str','agi','dex','spi','int'].map((key,i)=>[key,snap.stats?.[STATS[i]]]));
 const records=[],gemSelections=[];
 for(const [slot,selection] of Object.entries(snap.equipment||{})){
  const item=selection&&catalog.equipment?.[String(selection.id)];
  if(!item||equipmentIssue(item,Number(slot),snap).length)continue;
  const grade=window.PandoraEquipmentPlan.refinementValue(snap.refinements,Number(slot),selection);
  records.push(['item:'+item.id,item,grade]);
  const gem=window.PandoraEnchantModel.normalizeForSlot(item.slot,
   snap.gems?.[window.PandoraEquipmentPlan.refinementKey(Number(slot),selection)]);
  if(gem)gemSelections.push({slot:item.slot,itemId:item.id,grade,gem});
  const souls=window.PandoraEquipmentPlan.asSocketArray(snap.souls?.[slot]);
  const capacity=window.PandoraEquipmentPlan.equippedSocketCapacity(snap,Number(slot),selection,item);
  for(let i=0;i<(window.PandoraEquipmentPlan.supportsSoulSlot(slotKeys[Number(slot)])?(capacity??0):0);i++){
   const soul=souls[i]&&catalog.souls?.[String(souls[i].id)];
   if(soul&&window.PandoraEquipmentPlan.validSoul(soul,slotKeys[Number(slot)]))
    records.push(['soul:'+soul.id,soul,grade]);
  }
 }
 const initialBranches=innateBranches(snap);
 const weaponSelection=snap.equipment?.[0];
 const selectedWeapon=weaponSelection&&catalog.equipment?.[String(weaponSelection.id)]||null;
 const weapon=selectedWeapon&&!equipmentIssue(selectedWeapon,0,snap).length?selectedWeapon:null;
 const weaponGrade=weaponSelection&&weapon?
  window.PandoraEquipmentPlan.refinementValue(snap.refinements,0,weaponSelection):0;
 const caps=branchCapacities(snap);
 const prayerSpirit=window.PandoraSkillProgression.legacyPrayerSpirit(
  jobKeys[snap.job],snap,initialBranches,caps);
 // A branch's initial allocated points are not trained green.
 // Only actual green mastery, manual or the optional auto preview, can
 // contribute to passive modifiers and learned-skill requirements.
 const masteries=window.PandoraSkillProgression.combatMasteries(snap,initialBranches,caps);
 // Pass every trained branch to the OS skill gates; future catalog skills
 // may require more than the original Slash mastery.
 const branchMasteries=trainedBranchMasteries(initialBranches,snap);
 const ridingMastery=window.PandoraSkillProgression.groupAdeptness(snap,['riding'],initialBranches,caps);
 const wardingMastery=window.PandoraSkillProgression.groupAdeptness(snap,['warding'],initialBranches,caps);
 const meleeMastery=masteries.melee;
 const benevolenceMastery=window.PandoraSkillProgression.groupAdeptness(
  snap,['benevolence'],initialBranches,caps);
 const legacyBuffMasteries=Object.fromEntries(['blessing','hymn','alchemy']
  .map(branch=>[branch,window.PandoraSkillProgression.groupAdeptness(
   snap,[branch],initialBranches,caps)]));
 const guildLevel=Number(snap.attributeBuffs?.guildLevel)||0;
 const unlocked=window.PandoraOSCalculator.guildPassiveAtLevel(guildLevel);
 const effectiveGuildBuffs={
  vitals:guildLevel>0&&unlocked?
   {...snap.vitalsBuffs,guildHp:unlocked.guildHp,guildMp:unlocked.guildMp}:
   snap.vitalsBuffs||{},
  attributes:guildLevel>0&&unlocked?
   {...snap.attributeBuffs,guildLifeRecovery:unlocked.guildLifeRecovery,
    guildManaRecovery:unlocked.guildManaRecovery}:snap.attributeBuffs||{}
 };
 return window.PandoraOSCalculator.base({
  classData:clazz,raceData:gameTables?.raceInit?.[raceKey],jobData:gameTables?.jobInit?.[baseClass],
  allocation,level:snap.level,records,itemForth:gameItemForth,gemSelections,
  unisonCatalog:catalogSource?.unison||null,
  consumableItems:catalogSource?.items||null,
  supplementalFlat:prayerSpirit?{spi:prayerSpirit}:{},
  supplementalSource:prayerSpirit?'Remaked Legacy: Inspiration / prayer Adeptness':null,
  enhancements:effectiveGuildBuffs.vitals,attributeBuffs:effectiveGuildBuffs.attributes,
  // A restored/shared build must never apply a passive from another race.
  // Normalize numeric-string legacy IDs through the same canonical owner list
  // used by the racial selection UI before *any* calculation runs.
  potionContext:{racialPassiveId:window.PandoraGameNavigation.canonicalRacialPassiveId(
   catalog.racialPassives,snap.race,snap.racialPassiveId),
   jobKey:jobKeys[snap.job],meleeMastery},
  combatContext:{weapon,weaponGrade,weaponPlus:gameTables?.weaponPlus,
   magicPlus:gameTables?.magicPlus,
   jobKey:jobKeys[snap.job],benevolenceMastery,legacyBuffMasteries,ridingMastery,wardingMastery,
   skillCatalog:catalog.skills||{},allyClasses:catalog.classes||{},branchMasteries,
   externalPriest:{enabled:snap.attributeBuffs?.priestEnabled===true,
    jobKey:'ENCHANTER',
    classCaps:catalog.classes?.ENCHANTER?.branchCaps||null,
    spi:snap.attributeBuffs?.priestSpi===undefined?0:snap.attributeBuffs.priestSpi,
    blessing:snap.attributeBuffs?.priestBlessing===undefined?0:snap.attributeBuffs.priestBlessing,
    hymn:snap.attributeBuffs?.priestHymn===undefined?0:snap.attributeBuffs.priestHymn,
    benevolence:0,
    exorcism:26},...masteries}
 });
}
// Compose screen-reader text from the ORIGINAL visible HP/MP labels and
// computed numbers. No character stat, level or derived value is owner text.
function refreshOriginVitalsAccessible(){
 const holder=$('originVitals');
 if(!holder)return;
 const hp=$('originHp')?.textContent||'',mp=$('originMp')?.textContent||'';
 const hpLabel=holder.querySelector('[data-i18n="hpShort"]')?.textContent?.trim()||
  (lang==='en'?'HP':'ОЗ');
 const mpLabel=holder.querySelector('[data-i18n="mpShort"]')?.textContent?.trim()||
  (lang==='en'?'MP':'ОМ');
 const ready=hp!==''&&mp!==''&&hp!=='—'&&mp!=='—'&&
  Number.isFinite(Number(hp))&&Number.isFinite(Number(mp));
 ownerDockPatchAttr(holder,'aria-label',ready?
  hpLabel+' '+hp+', '+mpLabel+' '+mp:invalidAttributeAllocations().length?
   statsUiText('invalidAllocationHelp'):statsUiText('vitalsLoadingAria'));
 holder.title=''; // No duplicate browser tooltip over the game UI.
}
function renderOriginVitals(calculated=undefined,liveRefresh=false){
 // The supported calculator returns rounded numeric totals. Parity with all server
 // buffs, sets and conditional effects is still unverified; don't imply otherwise.
 if(calculated===undefined)calculated=previewBaseStats();
 const hp=$('originHp'),mp=$('originMp');
 const hpReady=calculated&&Number.isFinite(calculated.hp);
 const mpReady=calculated&&Number.isFinite(calculated.mp);
 if(hp)hp.textContent=hpReady?String(calculated.hp):'—';
 if(mp)mp.textContent=mpReady?String(calculated.mp):'—';
 
 refreshOriginVitalsAccessible();
 // The Book shares this exact derived snapshot with the vitals panel.
 // Recalculating here would add a full combat pass to every input change.
 refreshOpenHeroBook(calculated,liveRefresh);
}

function setVitalsEnhancement(key,value){
 if(!['guildHp','guildMp','lifeSign'].includes(key))return;
 if(key!=='lifeSign'&&Number(state.attributeBuffs?.guildLevel)>0)return;
 const current={guildHp:0,guildMp:0,lifeSign:false,...state.vitalsBuffs};
 if(key==='lifeSign')current[key]=value===true;
 else{
  const n=Number(value);
  if(!Number.isInteger(n)||n<0||n>6)return;
  current[key]=n;
 }
 state.vitalsBuffs=current;persist();
 const calculated=previewBaseStats();
 renderOriginVitals(calculated);
 
}
function setAttributeBuff(key,value){
 const removingResistance=key.startsWith('resistSkill:')&&value!==true;
 const current=removingResistance?{...(state.attributeBuffs||{})}:
  {guildAll:0,honorCuriosity:false,honorTitle:null,proelium:false,proeliumPotency:0,potionEffectsEnabled:false,guildLifeRecovery:0,guildManaRecovery:0,guildHealing:0,
  ...(state.attributeBuffs||{})};
 // New personal selections use the same current hero requirements as the
 // Book. A saved choice can always be removed after those requirements change.
 const selfEligible=definition=>{
  const jobKey=jobKeys[state.job],branchCaps=catalog.classes?.[jobKey]?.branchCaps||{},
   branchMasteries=trainedBranchMasteries(innateBranches());
  const equipped=slot=>{
   const selection=state.equipment?.[slot],item=selection&&catalog.equipment?.[String(selection.id)];
   return item&&!equipmentIssue(item,slot).length?item:null;
  };
  const weapon=equipped(0),shield=equipped(1),level=state.level;
  if(definition)return window.PandoraRemakedBuffs.enabled(definition,{
   skills:catalog.skills||{},classCatalog:catalog.classes||{},jobKey,level,
   weapon,branchMasteries,branchCaps}).allowed===true;
  const kind={combatLunge:'lunge',combatRage:'raging',combatDefender:'defender',
   combatConcentration:'concentration'}[key];
  if(kind)return window.PandoraOSCalculator.activeCombatSkills({
   selected:{[key]:true},jobKey,level,weapon,branchMasteries,
   hasShield:shield?.slot==='shield',skillCatalog:catalog.skills||{},
   classCatalog:catalog.classes||{}})[kind]===true;
  return Boolean(window.PandoraOSCalculator.nextMagicConcentrationPreview({
   skillCatalog:catalog.skills||{},classes:catalog.classes||{},jobKey,level,
   masteries:branchMasteries,branchCaps}));
 };
 // Current OS class caps belong to the ALLIED caster, never the receiving hero.
 // Removing a retained resistance choice changes only that saved selection.
 if(!removingResistance)current.priestClass='ENCHANTER'; // The specifically named Жрец, not Клирик.
 const priestIds=new Set([320007001,320008001,320012001,320003001,
  320011001,330051001,340001001,340004001]);
 const masteryKeys={blessing:'priestBlessing',hymn:'priestHymn'};
 const priestSource=window.PandoraOSCalculator?.priestSourceAvailability?.({
  skillCatalog:catalog.skills,classCatalog:catalog.classes||{}});
 const casterCaps=()=>priestSource?.classCaps||{};
 const priestEligible=id=>priestSource?.skills?.[id]===true;
 const selectedPriestIds=()=>[
  ...window.PandoraRemakedBuffs.selectedIds(current.remakedSkillIds)
   .filter(id=>priestIds.has(id)),
  ...(current.priestGratia?[320007001]:[]),
  ...(current.priestLapisMedio?[320008001]:[]),
  ...(current.priestEncouragement?[320012001]:[])
 ];
 const minimumFor=branch=>selectedPriestIds().reduce((n,id)=>
  Math.max(n,...(priestEligible(id)?priestSource.requirements[id]||[]:[])
   .filter(req=>req.branch===branch).map(req=>req.amount)),0);
 const clampMastery=()=>{
  for(const [branch,field] of Object.entries(masteryKeys)){
   const cap=Number(casterCaps()[branch]||0),min=minimumFor(branch);
   current[field]=Math.min(cap,Math.max(Math.min(min,cap),
    Number(current[field])||0));
  }
 };
 if(key.startsWith('legacySkill:')){
  const id=Number(key.slice('legacySkill:'.length));
  const definition=window.PandoraRemakedBuffs?.definitions
   .find(item=>item.id===id&&!item.existing);
  if(!definition||!Number.isSafeInteger(id))return;
  const selected=new Set(window.PandoraRemakedBuffs.selectedIds(current.remakedSkillIds));
  const sharedAlly=[320006001,330005001,340003001,100055001,330004001,320002001].includes(id),
   allySource=value===true&&sharedAlly?window.PandoraOSCalculator
    ?.alliedBuffSource?.({id,skillCatalog:catalog.skills,
     classCatalog:catalog.classes||{}}):null;
  if(value===true){
   if(definition.scope==='self'&&!selfEligible(definition))return;
   if(priestIds.has(id)&&!priestEligible(id))return;
   // New external selections need the same verified caster source as the
   // Book and calculator. A restored selection can always be removed.
   if(sharedAlly&&!allySource)return;
   selected.add(id);
  }else selected.delete(id);
  current.remakedSkillIds=[...selected].sort((a,b)=>a-b);
  // Removing a restored choice must not normalize its saved profile or
  // activate neighbouring effects. New choices keep the existing bounds.
  if(priestIds.has(id)&&value===true)clampMastery();
  // A separate CLERIC casts Peace Song: Healing 61 is a fixed requirement,
  // not an input that increases the effect. Hymn scales its value.
  if(id===340003001&&value===true){
   current.allyPeaceSpi=Number.isSafeInteger(current.allyPeaceSpi)?
    Math.max(0,Math.min(500,current.allyPeaceSpi)):134;
   current.allyPeaceHymn=Math.max(allySource.minimumHymn,
    Math.min(allySource.maximumHymn,
     Number(current.allyPeaceHymn)||allySource.minimumHymn));
  }
  // Old saves may keep Divine Blessing in elemental resistance selections.
  // Its Ally Buff switch now owns this effect; clear the old alias on change.
  if(id===330004001&&Array.isArray(current.resistanceSkillIds))
   current.resistanceSkillIds=current.resistanceSkillIds.filter(x=>x!==330004001);
 }else if(key.startsWith('resistSkill:')){
  const id=Number(key.slice('resistSkill:'.length));
  if(!Number.isSafeInteger(id)||id===330004001)return;
  if(value===true){
   if(!window.PandoraOSCalculator.resistanceSkillChoices(catalog.skills||{})
    .some(row=>row.id===id))return;
   // New elemental choices remain exclusive. Divine Blessing is an
   // independent old alias owned by the separate Ally Buff switch.
   const oldDivine=Array.isArray(current.resistanceSkillIds)&&
    current.resistanceSkillIds.includes(330004001);
   current.resistanceSkillIds=[...(oldDivine?[330004001]:[]),id];
  }else{
   const allowed=window.PandoraOSCalculator.resistanceSkillSelection({
    skillCatalog:catalog.skills||{},selected:[id]}).ids.includes(id);
   if(!allowed||!Array.isArray(current.resistanceSkillIds)||
    !current.resistanceSkillIds.includes(id))return;
   // A temporarily unsupported source cannot trap a saved checkbox. Keep
   // every other raw choice and profile, including old multiple selections.
   current.resistanceSkillIds=current.resistanceSkillIds.filter(value=>value!==id);
  }
 }else if(key==='honorTitle'){
  const id=Number(value);
  if(!Number.isInteger(id)||id<0||id>=window.PandoraOSCalculator.honorTitles.length)return;
  current.honorTitle=id;
  current.honorCuriosity=id===1;
 }else if(key==='honorCuriosity'){
  current.honorCuriosity=value===true;
  current.honorTitle=current.honorCuriosity?1:0;
 }else if(['proelium','potionEffectsEnabled','combatLunge','combatWarCry',
  'combatRage','combatDefender','combatWindAssist','combatWindBlessing',
  'combatFreeWind',
  'combatConcentration','nextMagicConcentration','priestEnabled','priestGratia','priestLapisMedio','priestEncouragement',
  'mounted'].includes(key)){
  if(value===true&&['combatLunge','combatRage','combatDefender',
   'combatConcentration','nextMagicConcentration'].includes(key)&&!selfEligible())return;
  if(value===true&&key.startsWith('priest')){
   const id={priestGratia:320007001,priestLapisMedio:320008001,
    priestEncouragement:320012001}[key];
   if(id&&!priestEligible(id))return;
  }
  const alliedSourceId={combatWarCry:320001001,combatWindAssist:260006001,
   combatWindBlessing:320004001}[key];
  if(value===true&&alliedSourceId&&!window.PandoraOSCalculator?.alliedBuffSource?.({
   id:alliedSourceId,skillCatalog:catalog.skills,classCatalog:catalog.classes||{}}))return;
  if(key==='combatFreeWind'&&value===true&&
   !window.PandoraOSCalculator?.alliedFreeWindPreview?.({
    skillCatalog:catalog.skills,classCatalog:catalog.classes||{}}))return;
  current[key]=value===true;
  if(value===true&&['priestGratia','priestLapisMedio','priestEncouragement'].includes(key))
   clampMastery();
  if(current.combatRage&&key==='combatRage')current.combatDefender=false;
  if(current.combatDefender&&key==='combatDefender')current.combatRage=false;
 }else if(key==='guildLevel'){
  const n=Number(value);if(!Number.isInteger(n)||n<0||n>12)return;
  current.guildLevel=n;
 }else if(['priestSpi','priestBlessing','priestHymn'].includes(key)){
  const n=typeof value==='number'?value:
   typeof value==='string'&&value.trim()?Number(value):NaN;
  if(!Number.isSafeInteger(n)||n<0||n>500)return;
  const branch=Object.keys(masteryKeys).find(name=>masteryKeys[name]===key);
  const maximum=branch&&priestSource?.valid?Number(casterCaps()[branch]):500;
  const minimum=branch?minimumFor(branch):0;
  current[key]=Math.max(Math.min(minimum,maximum),Math.min(n,maximum));
 }else if(key==='allyNaturalLevel'){
  const n=typeof value==='number'?value:
   typeof value==='string'&&value.trim()?Number(value):NaN;
  if(!Number.isSafeInteger(n))return;
  current.allyNaturalLevel=Math.min(55,Math.max(20,n));
 }else if(['allyHealingLevel','allyHealingSpi','allyHealingMastery'].includes(key)){
  const n=Number(value);if(!Number.isSafeInteger(n)||n<0||n>500)return;
  const cap=Number(catalog.classes?.CLERIC?.branchCaps?.benevolence||0);
  const min=current.allyRestoration?41:current.allyRegeneration?21:0;
  current[key]=key==='allyHealingLevel'?Math.min(55,Math.max(1,n)):
   key==='allyHealingMastery'?Math.min(cap,Math.max(min,n)):n;
 }else if(['allyPeaceSpi','allyPeaceHymn'].includes(key)){
  const n=typeof value==='number'?value:
   typeof value==='string'&&value.trim()?Number(value):NaN;
  if(!Number.isSafeInteger(n)||n<0||n>500)return;
  const active=window.PandoraRemakedBuffs.selectedIds(
   current.remakedSkillIds).includes(340003001);
  const source=window.PandoraOSCalculator?.alliedBuffSource?.({
   id:340003001,skillCatalog:catalog.skills,classCatalog:catalog.classes||{}});
  // An unavailable source must not rewrite a raw profile using unverified
  // class caps. Keep integer editing usable; only a verified source supplies
  // the existing Hymn learning/cap bounds and can authorize the preview.
  const cap=source?.maximumHymn??500,minimum=active&&source?source.minimumHymn:0;
  current[key]=key==='allyPeaceSpi'?n:Math.min(cap,Math.max(minimum,n));
 }else if(key==='guildArouse'){
  const n=Number(value);if(!Number.isInteger(n)||n<0||n>5)return;
  current.guildArouse=n;
 }else if(key==='guildAll'){
  const n=Number(value);if(!Number.isInteger(n)||n<0||n>5)return;
  current.guildAll=n;
 }else if(key==='proeliumPotency'){
  const n=Number(value);if(!Number.isInteger(n)||n<0||n>100)return;
  current.proeliumPotency=n;
 }else if(['guildLifeRecovery','guildManaRecovery','guildHealing',
  'guildPhysicalReduction','guildMagicReduction','guildExperience'].includes(key)){
  if(key!=='guildHealing'&&Number(current.guildLevel)>0)return;
  const n=Number(value),limit=key==='guildHealing'?5:
   key==='guildExperience'?8:
   ['guildPhysicalReduction','guildMagicReduction'].includes(key)?3:4;
  if(!Number.isInteger(n)||n<0||n>limit)return;
  current[key]=n;
 }else return;
 state.attributeBuffs=current;
 persist();
 const calculated=previewBaseStats();
 renderOriginStats(calculated);renderOriginVitals(calculated);

}
function budgetSummary(){
 return window.PandoraSkillProgression.spending(gameTables?.abilityPoint,state.level,state.points);
}
function innateBranches(snap=state){
 const jobKey=jobKeys[snap.job],baseClass=catalog.classes?.[jobKey]?.baseClass||jobKey;
 // The starting branch allocation belongs to the chosen root class and
 // exists before any level-up spending; it does NOT imply trained green.
 return baseClass&&gameTables?.jobInit?.[baseClass]?.branches||{};
}
function allowedBranch(branch){
 const b=budgetSummary(),cap=branchCap(branch),model=window.PandoraSkillProgression;
 const current=model.potential(state,branch),base=model.branchBase(innateBranches(),branch);
 // Every branch has an absolute class limit in 0..90. Starting branch
 // points are already allocated, so free points can fill only cap-base.
 if(b.total===null||!catalog.classes?.[jobKeys[state.job]]||cap===0)return current;
 return Math.max(current,Math.min(Math.max(0,cap-base),Math.max(0,b.total-b.spent+current)));
}

function editableValue(key,defaultValue){
 if(!Object.hasOwn(override,key))return defaultValue;
 // A legacy owner race override can equal the original Russian name
 // exactly. That is not a request to replace its English translation.
 if(lang==='en'&&/^race\.[0-5]$/.test(key)){
  const id=Number(key.slice(5));
  if(override[key]===races[id]?.[0])return defaultValue;
 }
 return override[key];
}
// Reuse the existing authenticated, bilingual D1 guide store. The established
// book.origin.* namespace is Worker-compatible; no separate write API needed.
function originGuideKey(key){return key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase())}
function originCopy(key,ru,en){
 const entry=window.PandoraHonorGuide?.field(override,'origin.'+originGuideKey(key),ru,en);
 return lang==='en'?(entry?.en||en):(entry?.ru||ru);
}

// Editable, bilingual equipment captions share the existing D1 guide namespace.
// These are display labels only; edit actions never touch item stats or saved builds.
function ownerCopyKey(section,key){
 return section+'.'+String(key).replace(/[A-Z]/g,char=>'-'+char.toLowerCase());
}
function ownerCopy(section,key,ru,en){
 const entry=window.PandoraHonorGuide?.field(override,ownerCopyKey(section,key),ru,en);
 return lang==='en'?(entry?.en||en):(entry?.ru||ru);
}
// One delegated, owner-only touch gesture for plain, non-action captions.
// Long press opens the same inline editor as double click or F2; a short tap
// keeps its original behavior. WeakMap avoids listeners on every stat row and
// does not hold detached Book/Wiki nodes after rerender.
const ownerTouchCaptionEditors=new WeakMap();
let ownerTouchGesture=null,ownerTouchSwallow=null,ownerTouchInstalled=false;
function cancelOwnerTouchGesture(){
 if(ownerTouchGesture?.timer!=null)clearTimeout(ownerTouchGesture.timer);
 ownerTouchGesture=null;
}
function bindOwnerTouchCaption(node,edit,{interactive=false}={}){
 if(!node||typeof edit!=='function'||!node.closest||
  node.matches('input,textarea,select,[contenteditable]')||
  // Do not replace a label that contains actual form controls.
  (node.matches('label')&&node.querySelector('input,textarea,select,button')))return;
 // Renderers register captions BEFORE inserting them in a button, tab or
 // summary. Cache only their editor and policy, resolve action ancestry on
 // the real pointer event after DOM mount; never cache a detached null parent.
 ownerTouchCaptionEditors.set(node,{edit,interactive});
 if(ownerTouchInstalled)return;
 ownerTouchInstalled=true;
 const open=()=>{
  const gesture=ownerTouchGesture;
  cancelOwnerTouchGesture();
  const bound=gesture&&ownerTouchCaptionEditors.get(gesture.node);
  if(!gesture||!adminEditing||!adminToken||!gesture.node.isConnected||
   gesture.node.hidden||!bound||bound.edit!==gesture.edit||
   (gesture.action&&!gesture.action.contains(gesture.node))||
   gesture.node.querySelector('[contenteditable],.wiki-inline-input,.ui-content-edit-host'))return;
  // A touch release can synthesize a click on the enclosing action even
  // after a hidden caption has been replaced by an editing host. Block it.
  const marked={node:gesture.node,action:gesture.action||gesture.node,
   until:Date.now()+1000};
  ownerTouchSwallow=marked;
  // WeakMap keys are weak, but a lingering gesture marker is not: release
  // its strong DOM reference even if no synthetic click is delivered.
  setTimeout(()=>{if(ownerTouchSwallow===marked)ownerTouchSwallow=null},1050);
  gesture.edit({preventDefault(){},stopPropagation(){}});
 };
 document.addEventListener('pointerdown',event=>{
  if(event.pointerType!=='touch')return;
  // A second finger starts a pinch/pan gesture, never a caption edit.
  // Also cancel when a new touch begins on a native input or action.
  cancelOwnerTouchGesture();
  if(!adminEditing||!adminToken||event.isPrimary===false||event.button!==0||
   event.target?.closest?.('input,textarea,select,[contenteditable]'))return;
  const targetAction=event.target?.closest?.('button,a,summary,label,[role="button"]')||null;
  for(let node=event.target;node&&node!==document;node=node.parentElement){
   const bound=ownerTouchCaptionEditors.get(node);
   if(!bound)continue;
   const action=node.closest('button,a,summary,label,[role="button"]');
   // A nested real action cannot inherit the parent's editor; only explicitly
   // opted-in authorial captions inside actions may start on touch.
   if((action&&!bound.interactive)||action!==targetAction)return;
   ownerTouchGesture={node,edit:bound.edit,action,
    x:event.clientX,y:event.clientY,pointerId:event.pointerId,
    timer:setTimeout(open,460)};
   return;
  }
 },true);
 document.addEventListener('pointermove',event=>{
  const g=ownerTouchGesture;
  // An unrelated mouse moving on a hybrid touch laptop cannot cancel an
  // already held finger. Pointer identity still protects multi-touch.
  if(g&&event.pointerType==='touch'&&(event.pointerId!==g.pointerId||
   Math.abs(event.clientX-g.x)>12||Math.abs(event.clientY-g.y)>12))
   cancelOwnerTouchGesture();
 },true);
 // Touch panning triggers pointercancel in Chromium and other Pointer Events
 // browsers. A global scroll listener is intentionally NOT used here: layout
 // shifts, popover opening and input focus may scroll an unrelated ancestor
 // after pointerdown, incorrectly cancelling legitimate label editing.
 for(const name of ['pointerup','pointercancel'])
  document.addEventListener(name,event=>{
   const held=ownerTouchGesture;
   // A mouse release on a hybrid tablet cannot cancel a different finger.
   if(held&&event.pointerType==='touch'&&event.pointerId===held.pointerId)
    cancelOwnerTouchGesture();
  },true);
 document.addEventListener('contextmenu',event=>{
  const g=ownerTouchGesture,marked=ownerTouchSwallow;
  if((g?.action||g?.node)?.contains(event.target)){
   event.preventDefault();
   open();
  }else if(marked&&Date.now()<=marked.until&&marked.action.contains(event.target)){
   event.preventDefault(); // OS menu can arrive on the enclosing action.
  }
 },true);
 document.addEventListener('click',event=>{
  const marked=ownerTouchSwallow;
  if(!marked)return;
  if(Date.now()>marked.until){ownerTouchSwallow=null;return}
  // Another click can fire before the browser's delayed synthetic touch
  // click. Ignore unrelated targets without dropping the short-lived guard.
  if(!marked.action.contains(event.target))return;
  ownerTouchSwallow=null;
  event.preventDefault();event.stopImmediatePropagation();
 },true);
}
window.PandoraOwnerTouchEdit=bindOwnerTouchCaption;

function ownerCopyLabel(node,section,key,ru,en,{onCommitted,onFinished,onStarted}={}){
 if(!node||!adminEditing||!adminToken)return;
 node.dataset.ownerCopySection=section;
 node.dataset.ownerCopyId=key;
 node.dataset.ownerCopyRu=ru;
 node.dataset.ownerCopyEn=en;
 node.classList.add('origin-copy-editable');
 // Captions inside buttons are edited in place; keyboard focus is retained
 // without adding a separate icon to the owner interface.
 if(!node.matches?.('button,[role="button"]')&&
    !node.closest?.('button,[role="button"]')){
  node.tabIndex=0;
  node.setAttribute?.('aria-keyshortcuts','F2 Enter');
 }
 const edit=event=>{
  if(!adminEditing||!adminToken||node.querySelector?.('.wiki-inline-input'))return;
  event.preventDefault();event.stopPropagation();
  // A host can refuse a late touch timer while its content is refreshing.
  if(onStarted?.()===false)return;
  const editLang=lang; // Never write an open RU editor to the EN D1 field.
  editWikiValue(node,ownerCopy(section,key,ru,en),{
   type:'text',
   onCommit:next=>saveGuidePatch('book.'+ownerCopyKey(section,key),{[editLang]:next}),
   onCommitted:next=>{
    const visible=lang===editLang?next:ownerCopy(section,key,ru,en);
    node.textContent=visible;
    onCommitted?.(visible);
   },
   onFinished
  });
 };
 node.addEventListener('dblclick',edit);
 bindOwnerTouchCaption(node,edit,{interactive:true});
 node.addEventListener('keydown',event=>{
  if(event.target===node&&(event.key==='F2'||event.key==='Enter'))edit(event);
 });
}
// A deliberately small set of detached, plain-text, non-action DOM nodes.
// These source-authored fragments should be edited where they are *visible*
// rather than only in an owner inventory. Live result counts, item levels,
// equipment names and navigation/action buttons must never become editors.
// Expand only after auditing both the mounting context and numeric siblings.
const ownerDirectPlainCopy=Object.freeze({
 'wiki-ui':new Set(['resultsShown','resultsOf','resultsUnits',
  'noMatches','selectPrompt','placeCity','placeNation','placeOther']),
 equipment:new Set(['pickerMatchSuffix','pickerShownSuffix',
  'pickerLoading','pickerOriginFirst','pickerNoMatches','pickerOutfitNote'])
});
// Shared, explicit copy binding for labels, buttons and search attributes.
// Each field has a static RU/EN source and a stable D1 key. Variable game
// data (item names, active slot, levels, search queries) are never edited.
function bindOwnerInterfaceText(node,section,key,ru,en,attribute='text',suffix='',prefix=''){
 if(!node)return node;
 // A search field has independently editable placeholder AND aria-label.
 // Store one descriptor per attribute: binding the second must not erase
 // the first. Never serialize its live value or user-entered search query.
 let bindings={};
 try{bindings=JSON.parse(node.dataset.ownerInterfaceBindings||'{}')}catch{}
 bindings[attribute]={section,key,ru,en,suffix,prefix};
 node.dataset.ownerInterfaceBindings=JSON.stringify(bindings);
 node.dataset.ownerInterfaceSection=section;
 node.dataset.ownerInterfaceKey=key;
 node.dataset.ownerInterfaceRu=ru;
 node.dataset.ownerInterfaceEn=en;
 node.dataset.ownerInterfaceAttribute=attribute;
 node.dataset.ownerInterfaceSuffix=suffix;
 const value=prefix+ownerCopy(section,key,ru,en)+suffix;
 if(attribute==='text')node.textContent=value;
 // Five audited Wiki families expose actual static, visible H4 headings.
 // Edit that exact heading on double-click/F2 rather than requiring the
 // separate owner inventory. Guard out numbers, item names, interactive
 // descendants and all dynamic suffix/prefix combinations.
 if(attribute==='text'&&!prefix&&!suffix&&node.tagName==='H4'&&
  /^(?:wiki\.map\.text|wiki\.monster\.text|wiki\.npc\.trade|wiki\.chest\.text|wiki\.item\.text)$/.test(section)&&
  !node.childElementCount&&!node.dataset.wikiDirectCaption){
  node.dataset.wikiDirectCaption='1';
  ownerCopyLabel(node,section,key,ru,en,{
   onCommitted:visible=>applyOwnerInterfaceEditedValue(section,key,visible)
  });
 }
 else if(adminEditing&&adminToken&&!prefix&&!suffix&&
  ownerDirectPlainCopy[section]?.has(key)&&
  ['SPAN','P','SMALL','H4'].includes(node.tagName)&&
  !node.childElementCount&&!node.dataset.ownerInterfaceDirectCaption){
  // The reviewed nodes have no interactive descendants or action ancestors
  // at mount, and no live count in their own text node. Use the SAME D1 key
  // and callback as the owner inventory: no duplicate editor or pencil.
  node.dataset.ownerInterfaceDirectCaption='1';
  ownerCopyLabel(node,section,key,ru,en,{
   onCommitted:visible=>applyOwnerInterfaceEditedValue(section,key,visible)
  });
 }
 else if(attribute!=='text'){
  node.setAttribute(attribute,value);
  // ownerPlainTextField uses a contenteditable span, not an input. Its
  // visible placeholder depends on data-placeholder; do not clear its text.
  if(attribute==='placeholder'&&node.getAttribute?.('contenteditable'))
   node.dataset.placeholder=value;
 }
 return node;
}
// Commit-time update uses the exact successful inline edit value; this
// cannot accidentally revive an older default before the owner copy cache
// refreshes. Undo independently derives the restored value from D1.
function applyOwnerInterfaceEditedValue(section,key,visible){
 for(const node of document.querySelectorAll('[data-owner-interface-bindings]')){
  // Keep a nested caption input alive, while still updating independent
  // ARIA/placeholder/title attributes on the containing button.
  const editingText=Boolean(node.querySelector?.(
   '.wiki-inline-input,.ui-content-edit-host,[data-owner-text-field]'));
  let bindings={};
  try{bindings=JSON.parse(node.dataset.ownerInterfaceBindings||'{}')}catch{}
  for(const [attr,field] of Object.entries(bindings)){
   if(field.section!==section||field.key!==key)continue;
   const value=(field.prefix||'')+visible+(field.suffix||'');
   if(attr==='text'){
    if(!editingText)node.textContent=value;
   }else if(['placeholder','aria-label','aria-valuetext','title','aria-description','data-help'].includes(attr)){
    node.setAttribute(attr,value);
    if(attr==='data-help'&&node.classList.contains('path-help-portal'))
     window.PandoraGuideTooltip?.attach(node,value);
    if(attr==='placeholder'&&node.getAttribute?.('contenteditable'))
     node.dataset.placeholder=value;
    if(attr==='aria-description'&&node.dataset.guideHint!==undefined)
     node.dataset.guideHint=value;
   }
  }
 }
 if(section==='equipment'&&['pickerFutureLevel','pickerPlanAction','pickerEquipAction'].includes(key))
  refreshEquipmentPickerItemAria();
}
// Compact non-modal owner-only copy editor reused by Equipment, Wiki, Skills.
// It is absent for players and never wraps a real interactive action button.
function ownerInterfaceEditor(section,rows,headingRu='Подписи интерфейса',headingEn='Interface labels'){
 if(!adminEditing||!adminToken)return null;
 const box=h('details',{class:'studio-owner-interface-editor'});
 box.append(h('summary',{text:lang==='en'?headingEn:headingRu}));
 const items=h('div',{class:'studio-owner-interface-fields'});
 for(const [key,ru,en,shortRu,shortEn] of rows){
  const label=h('span',{class:'studio-owner-interface-value',
   text:ownerCopy(section,key,ru,en)});
  ownerCopyLabel(label,section,key,ru,en,{
   // A saved RU/EN value must refresh every existing visible binding
   // (aria-label, title, placeholder and text) without remounting controls.
   onCommitted:visible=>applyOwnerInterfaceEditedValue(section,key,visible)
  });
  items.append(h('div',{class:'studio-owner-interface-row'},[
   h('span',{class:'studio-owner-interface-name',
    text:lang==='en'?(shortEn||en):(shortRu||ru)}),label]));
 }
 box.append(items);
 return box;
}

 // Chest captions share the existing D1 CAS/Undo owner editor without ever
 // editing source chances, IDs, reward records or dynamic numeric counts.
 // NPC trade captions are safe authorial RU/EN copy, not recipe or character data.
// Source-independent bilingual monster captions. Game stat values,
// resistance keys, drop chances and item IDs are not authorial copy.
// Safe authorial map/dungeon captions, separate from source game records.
const wikiMapRows=Object.freeze([
 ["tags","Теги локации","Location tags"],
 ["addTag","+ Тег","+ Tag"],
 ["removeTag","Удалить тег","Remove tag"],
 ["confirmTag","Подтвердить удаление тега","Confirm tag removal"],
 ["notes","Заметки о локации","Location notes"],
 ["noteHint","Двойной клик — добавить заметку","Double-click to add a note"],
 ["sections","Разделы локации","Location sections"],
 ["jumpNavigation","Перейти к разделу локации","Jump to location section"],
 ["features","Особенности","Features"],
 ["monsters","Монстры","Monsters"],
 ["monstersLocation","Монстры в локации","Monsters in location"],
 ["monstersDungeon","Монстры в подземелье","Monsters in dungeon"],
 ["searchMonsters","Поиск монстра…","Search monsters…"],
 ["searchMonstersAria","Поиск монстра в локации","Search monsters in location"],
 ["npcs","NPC в локации","NPCs in this location"],
 ["loot","Добыча в локации","Location loot"],
 ["chance","Шанс группы добычи:","Loot group chance:"],
 ["chanceUnknown","Шанс отдельной вещи не указан.","Individual item chance not listed."],
 ["quest","Сценарий задания","Quest scenario"],
 ["descriptionHint","Двойной клик — добавить описание","Double-click to add a description"],
 ["removeSection","Удалить раздел","Remove section"],
 ["confirmSection","Подтвердить удаление раздела","Confirm section removal"],
 ["tagRu","Тег · RU","Tag · RU"],
 ["tagEn","Тег · EN","Tag · EN"],
 ["tagAdd","Добавить","Add"],
 ["tagCancel","Отмена","Cancel"],
 ["tagLimit","Достигнут предел: 16 тегов.","Limit reached: 16 tags."],
 ["tagDuplicate","Такой тег уже добавлен.","This tag already exists."],
 ["tagRequired","Укажи RU и EN (до 70 символов).","Enter both names (up to 70 characters)."],
 ["sectionEmpty","Двойной клик — добавить текст","Double-click to add text"],
 ["sectionAdd","+ Добавить раздел","+ Add section"],
 ["sectionCancel","Отмена","Cancel"],
 ["sectionLimit","Максимум 12 разделов.","Maximum 12 sections."],
 ["sectionRequired","Укажи названия RU и EN (до 100 символов).","Enter both titles (up to 100 characters)."],
 ["sectionTitleRu","Название раздела · RU","Section title · RU"],
 ["sectionTitleEn","Название раздела · EN","Section title · EN"],
 ["createNpc","+ Создать NPC в локации","+ Create NPC in location"],
 ["npcNameRu","Название NPC · RU","NPC name · RU"],
 ["npcNameEn","Название NPC · EN","NPC name · EN"],
 ["npcNameRuAria","Название нового NPC RU","New NPC name RU"],
 ["npcNameEnAria","Название нового NPC EN","New NPC name EN"],
 ["npcService","Назначение (необязательно)","Service (optional)"],
 ["npcServiceAria","Назначение нового NPC","New NPC service"],
 ["npcSave","Сохранить NPC","Save NPC"],
 ["npcCancel","Отмена","Cancel"],
 ["npcRequired","Укажи оба названия (RU/EN) до 240 символов","Provide both RU and EN names up to 240 characters"],
 ["npcCreateFailure","Не удалось создать NPC. Повтори попытку.","Could not create NPC. Try again."],
 ["createMap","+ Создать локацию","+ Create location"],
 ["createMapNameRuPlaceholder","Название · RU","Name · RU"],
 ["createMapNameEnPlaceholder","Название · EN","Name · EN"],
 ["createMapNameRuAria","Название локации на русском","Location name in Russian"],
 ["createMapNameEnAria","Название локации на английском","Location name in English"],
 ["createMapSave","Создать","Create"],
 ["createMapCancel","Отмена","Cancel"],
 ["createMapRequired","Укажи названия RU и EN","Enter both RU and EN names"],
 ["createMapFailure","Не удалось создать локацию. Повтори попытку.","Could not create location. Try again."],
 ["deleteRecordButton","Удалить созданную локацию","Delete created location"],
 ["deleteRecordLinked","Сначала убери связанные монстров, NPC, добычу, разделы и ссылки на эту запись. Удаление с зависимостями заблокировано.","Remove linked monsters, NPCs, loot, sections and references before deleting this record."],
 ["deleteRecordConfirm","Удалить созданную вручную локацию из D1? Это нельзя отменить после завершения сеанса.","Delete this owner-created location from D1? This cannot be undone after the session."],
 ["deleteRecordFailure","Удаление не выполнено:","Deletion failed:"],
]);
const wikiMapByKey=new Map(wikiMapRows.map(row=>[row[0],row]));
function mapCopy(key){
 const row=wikiMapByKey.get(key);
 if(!row)throw Error('Unknown map caption: '+key);
 return ownerCopy('wiki.map.text',key,row[1],row[2]);
}
function mapBind(node,key,attribute='text',suffix='',prefix=''){
 const row=wikiMapByKey.get(key);
 if(!row)throw Error('Unknown map binding: '+key);
 return bindOwnerInterfaceText(node,'wiki.map.text',key,
  row[1],row[2],attribute,suffix,prefix);
}
// A failed CAS, Escape or blur disarms an inline delete button.
function confirmWikiOwnerRemoval(button,{label,confirm,action}){
 const original=button.textContent;
 button.setAttribute('aria-label',label);
 const reset=()=>{
  if(button.dataset.confirm!=='1')return;
  delete button.dataset.confirm;
  button.textContent=original;
  button.setAttribute('aria-label',label);
 };
 button.addEventListener('blur',reset);
 button.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&button.dataset.confirm==='1'){
   event.preventDefault();event.stopPropagation();reset();
  }
 });
 button.onclick=()=>{
  if(button.disabled)return;
  if(button.dataset.confirm!=='1'){
   button.dataset.confirm='1';
   button.textContent=confirm;
   button.setAttribute('aria-label',confirm);
   return;
  }
  button.disabled=true;
  void Promise.resolve().then(action).catch(error=>{
   showStudioToast(error?.message||String(error),'warning');
  }).finally(()=>{button.disabled=false;reset()});
 };
 return button;
}
const wikiMonsterRows=Object.freeze([
 ["statLevel","Уровень","Level"],
 ["statHp","ОЗ","HP"],
 ["statDefense","Защита","Defense"],
 ["statMagicDefense","Маг. защита","Magic defense"],
 ["statWarding","Защитный показатель","Warding"],
 ["statStrength","Сила","Strength"],
 ["statVitality","Выносливость","Stamina"],
 ["statAgility","Проворность","Agility"],
 ["statDexterity","Ловкость","Dexterity"],
 ["statSpirit","Сила духа","Spirit"],
 ["statIntelligence","Интеллект","Intellect"],
 ["addStat","+ Характеристика","+ Add stat"],
 ["addStatAria","Добавить характеристику монстра","Add monster stat"],
 ["chooseStat","Выбери характеристику","Choose a stat"],
 ["resists","Сопротивления","Resistances"],
 ["resistPhysical","Физическое","Physical"],
 ["resistFire","Огонь","Fire"],
 ["resistCold","Лёд","Ice"],
 ["resistLightning","Молния","Lightning"],
 ["resistPoison","Яд","Poison"],
 ["resistCharm","Чары","Charm"],
 ["resistMagic","Магия","Magic"],
 ["resistHoly","Свет","Holy"],
 ["resistDark","Тьма","Dark"],
 ["addResistance","+ Сопротивление","+ Resistance"],
 ["addResistanceAria","Добавить сопротивление","Add resistance"],
 ["chooseResistance","Выбери тип","Choose type"],
 ["spawns","Места появления","Spawn locations"],
 ["spawnMaps","Локации","Locations"],
 ["spawnDungeons","Подземелья","Dungeons"],
 ["loot","Выпадающие предметы","Dropped items"],
 ["quantityHint","Двойной клик — изменить количество","Double-click to edit quantity"],
 ["chanceMissing","Шанс не указан","Chance not listed"],
 ["chanceHint","Двойной клик — указать шанс выпадения","Double-click to enter drop chance"],
 ["removeLoot","Удалить добычу","Remove dropped item"],
 ["confirmRemove","Подтвердить удаление","Confirm removal"],
 ["conditional","Особый","Conditional"],
 ["slotsPrefix","Слоты +","Slots +"],
 ["addNormal","+ Обычная добыча","+ Normal loot"],
 ["addSpecial","+ Особая добыча","+ Conditional loot"],
 ["limitReached","Превышен лимит записей добычи","Loot record limit reached"],
 ["createLinkFailure","Монстр создан, но связь с локацией не сохранилась. Открой локацию и выбери существующую карточку монстра.","Monster card created, but its location link was not saved. Open the location and select the existing monster card."],
 ["createMonster","+ Создать монстра","+ Create monster"],
 ["createMonsterNameRuAria","Название монстра RU","Monster name RU"],
 ["createMonsterNameEnAria","Название монстра EN","Monster name EN"],
 ["createMonsterNameRuPlaceholder","Название · RU","Name · RU"],
 ["createMonsterNameEnPlaceholder","Название · EN","Name · EN"],
 ["createMonsterLevelAria","Уровень монстра","Monster level"],
 ["createMonsterSave","Сохранить монстра","Save monster"],
 ["createMonsterCancel","Отмена","Cancel"],
 ["createMonsterRequired","Нужны названия RU/EN и уровень 1–255","Both names and a level 1–255 are required"],
 ["createMonsterFailure","Не удалось создать монстра. Повтори попытку.","Could not create monster. Try again."],
 ["deleteRecordButton","Удалить созданного монстра","Delete created monster"],
 ["deleteRecordLinked","Сначала убери связанные монстров, NPC, добычу, разделы и ссылки на эту запись. Удаление с зависимостями заблокировано.","Remove linked monsters, NPCs, loot, sections and references before deleting this record."],
 ["deleteRecordConfirm","Удалить созданную вручную карточку монстра из D1?","Delete this owner-created monster card from D1?"],
 ["deleteRecordFailure","Удаление не выполнено:","Deletion failed:"],
]);
const wikiMonsterByKey=new Map(wikiMonsterRows.map(row=>[row[0],row]));
function monsterCopy(key){
 const row=wikiMonsterByKey.get(key);
 if(!row)throw Error('Unknown monster caption: '+key);
 return ownerCopy('wiki.monster.text',key,row[1],row[2]);
}
function monsterBind(node,key,attribute='text',suffix='',prefix=''){
 const row=wikiMonsterByKey.get(key);
 if(!row)throw Error('Unknown monster binding: '+key);
 return bindOwnerInterfaceText(node,'wiki.monster.text',key,
  row[1],row[2],attribute,suffix,prefix);
}
const wikiNpcTradeRows=Object.freeze([
 ["service","Назначение","Service"],
 ["coordinates","Координаты","Coordinates"],
 ["fieldEmpty","Двойной клик — добавить","Double-click to add"],
 ["locationChange","Изменить местонахождение","Change location"],
 ["where","Где находится","Where to find"],
 ["stock","Можно получить","Items available"],
 ["trades","Обмен","Trades"],
 ["searchPlaceholder","Найти предмет или материал…","Find an item or material…"],
 ["searchAria","Поиск среди обменов NPC","Search NPC trades"],
 ["counterOf","из","of"],
 ["receive","Получить","Receive"],
 ["changeReward","Изменить предмет обмена","Change trade reward"],
 ["tradeLimit","Лимит обмена","Trade limit"],
 ["periodAria","Изменить период ограничения обмена","Change trade limit period"],
 ["countAria","Максимум обменов за период","Maximum trades per period"],
 ["materials","Необходимые материалы","Required materials"],
 ["moreMaterials","Ещё материалы","More materials"],
 ["materialQuantityHint","Двойной клик — изменить количество","Double-click to edit quantity"],
 ["removeMaterial","Убрать материал","Remove material"],
 ["addMaterial","+ Материал","+ Material"],
 ["gold","Золото","Gold"],
 ["honor","Честь","Honor"],
 ["experience","Опыт","Experience"],
 ["costHint","Двойной клик — изменить стоимость","Double-click to edit cost"],
 ["sellers","NPC обмена","Trade NPCs"],
 ["removeSeller","Убрать NPC","Remove NPC"],
 ["addSeller","+ NPC","+ NPC"],
 ["sellerSearchPlaceholder","Найти NPC по имени…","Find NPC by name…"],
 ["sellerSearchAria","Поиск NPC для обмена","Search NPC for trade"],
 ["sellerSelectAria","Добавить NPC","Add NPC"],
 ["sellerChoose","Выбери NPC","Choose NPC"],
 ["sellerMissing","NPC не найден","No NPC found"],
 ["deleteTrade","Удалить обмен","Delete trade"],
 ["deleteAria","Удалить обмен NPC","Delete NPC trade"],
 ["deleteConfirm","Подтвердить удаление","Confirm deletion"],
 ["newTrade","+ Добавить обмен","+ Add trade"],
 ["newTradeTitle","Создать новый обмен у этого NPC","Create a new trade with this NPC"],
 ["deleteRecordButton","Удалить созданного NPC","Delete created NPC"],
 ["deleteRecordLinked","Сначала убери ссылки на NPC из локаций и разделов.","Remove NPC references from maps and custom sections before deletion."],
 ["deleteRecordConfirm","Удалить созданного вручную NPC из Cloudflare D1?","Delete this owner-created NPC from Cloudflare D1?"],
 ["deleteRecordFailure","Удаление не выполнено:","Deletion failed:"],
]);
const wikiNpcTradeByKey=new Map(wikiNpcTradeRows.map(row=>[row[0],row]));
function npcTradeCopy(key){
 const row=wikiNpcTradeByKey.get(key);
 if(!row)throw Error('Unknown NPC trade caption');
 return ownerCopy('wiki.npc.trade',key,row[1],row[2]);
}
function npcTradeBind(node,key,attribute='text',suffix='',prefix=''){
 const row=wikiNpcTradeByKey.get(key);
 if(!row)throw Error('Unknown NPC trade binding');
 return bindOwnerInterfaceText(node,'wiki.npc.trade',key,
  row[1],row[2],attribute,suffix,prefix);
}
const wikiChestDisplayRows=Object.freeze([
 ["openHeading","Как открыть сундук","How to open this chest"],
 ["requiredKey","Необходимый ключ","Required key"],
 ["keyUnlisted","Не указан","Not listed"],
 ["chestMaster","Мастер сундуков","Chest master"],
 ["contentsHeading","Содержимое сундука","Chest contents"],
 ["categoryPrefix","Категория наград: ","Reward category: "],
 ["contentsMissing","Сведения о содержимом отсутствуют.","Contents are not listed."],
 ["contentsUnlisted","Содержимое сундука не указано.","Chest contents are not listed."],
 ["certainHeading","Награды с шансом 100%","Rewards listed at 100%"],
 ["rewardsPrefix","Наград: ","Rewards: "],
 ["groupOptionsPrefix","Варианты · группа ","Options · group "],
 ["groupRollPrefix","Розыгрыш ","Roll "],
 ["groupOptions","Возможные награды","Possible rewards"],
 ["groupReward","Награда","Reward"],
 ["oneGold","1 награда","1 reward"],
 ["oneItem","1 предмет","1 item"],
 ["variantsPrefix","Вариантов: ","Options: "],
 ["nested","↳ Следующая шкатулка","↳ Next chest"],
 ["chainHeading","Цепочка шкатулок","Chest progression"],
 ["chainPrevious","Предыдущая","Previous"],
 ["chainCurrent","Текущая","Current"],
 ["chainNext","Следующая","Next"],
 ["chainLevel","Ур. ","Lv. "],
 ["goldMissing","Золото · сумма не указана","Gold · amount not listed"],
 ["goldAmountPrefix","Золото:","Gold:"],
 ["rewardMissing","Награда не указана","Reward not listed"],
 ["quantityAria","Количество. Двойной клик — изменить","Quantity. Double-click to edit"],
 ["quantityHint","Двойной клик — изменить количество","Double-click to edit quantity"],
 ["chanceAria","Шанс внутри группы. Двойной клик — изменить","Chance within this roll. Double-click to edit"],
 ["chanceHint","Двойной клик — изменить шанс внутри группы","Double-click to edit the chance within this group"],
 ["chanceWithinPrefix","Шанс внутри группы: ","Chance within group: "],
 // Historical 0.948.0 D1 default: preserve its exact SHA and owner edits.
 ["soulsPrefix","Душ: ","Souls: "],
 // New runtime CAS key; the immutable 2734-row editorial snapshot excludes it.
 ["soulSlotsPrefix","Слотов душ: ","Soul slots: "],
 ["removeReward","Удалить награду из сундука","Remove chest reward"],
 ["addItem","+ Предмет","+ Item"],
 ["deleteGroup","Удалить группу","Delete group"],
 ["filterCategory","Тип награды в сундуке","Chest reward category"],
 ["filterEquipment","Типы экипировки","Equipment types"],
 ["filterQuantity","Количество в награде","Reward quantity"],
 ["filterEmpty","В выбранной категории наград нет.","No rewards in this category."],
 ["filterToolbar","Фильтры наград сундука","Chest reward filters"],
 ["groupShowing","Показано: ","Showing: "],
 ["showing","Показано ","Showing "],
 ]);
 const wikiChestDisplayByKey=new Map(wikiChestDisplayRows.map(row=>[row[0],row]));
 function chestCopy(key){
  const row=wikiChestDisplayByKey.get(key);
  if(!row)throw Error('Unknown chest display key');
  return ownerCopy('wiki.chest.text',key,row[1],row[2]);
 }
 function chestBind(node,key,attribute='text',suffix='',prefix=''){
  const row=wikiChestDisplayByKey.get(key);
  if(!row)throw Error('Unknown chest binding');
  return bindOwnerInterfaceText(node,'wiki.chest.text',key,
   row[1],row[2],attribute,suffix,prefix);
 }
// D1-editable RU/EN labels only. IDs, values, source odds and item effects
// remain source data outside this owner-copy map.
const wikiItemDisplayRows=Object.freeze([
 ["onUse","При использовании:","On use:"],
 ["relatedSkill","Похожее умение:","Related skill:"],
 ["poisonRemedy","Средство против яда:","Poison remedy:"],
 ["extraActions","Дополнительные действия","Additional actions"],
 ["craftedWith","Создаётся умением:","Crafted with:"],
 ["consumedBy","Расходуется умением:","Consumed by skill:"],
 ["ingredients","Материалы:","Ingredients:"],
 ["produces","Результат:","Produces:"],
 ["otherIngredients","Другие материалы:","Other ingredients:"],
 ["sourceNoteHeading","Комментарий об источнике","Source note"],
 ["sourceNoteEmpty","Двойной клик — добавить комментарий","Double-click to add a note"],
 ["grip","Хват","Grip"],
 ["twoHanded","Двуручное","Two-handed"],
 ["wearableBy","Для персонажей","Wearable by"],
 ["obtainHeading","Где получить","How to obtain"],
 ["levelRewardAbove","Награда за достижение уровня указана выше.","The level reward is shown above."],
 ["sourcesMissing","Источники получения не указаны.","No acquisition sources listed."],
 ["sourceMonsters","Добыча монстров","Monster drops"],
 ["sourceConditional","Особая добыча","Conditional drops"],
 ["sourceChests","Сундуки","Chests"],
 ["sourceOther","Другие источники","Other sources"],
 ["usedInNpcTrades","Используется в обмене NPC · ","Used in NPC trades · "],
 ["showMore","Показать ещё ","Show more "],
 ["itemEffects","Действие предмета","Item effects"],
 ["itemBonuses","Бонусы предмета","Item bonuses"],
 ["effectSearch","Найти игровой эффект…","Search game effects…"],
 ["effectSearchAria","Поиск эффекта","Search effects"],
 ["effectChoose","Выбери эффект","Choose an effect"],
 ["effectMissing","Эффекты не найдены","No effects found"],
 ["effectAdd","+ Добавить эффект","+ Add effect"],
 ["effectDirection","Применение","Applied to"],
 ["effectCaster","К применяющему","Caster"],
 ["effectTarget","К цели","Target"],
]);
const wikiItemDisplayByKey=new Map(wikiItemDisplayRows.map(row=>[row[0],row]));
function itemCopy(key){
 const row=wikiItemDisplayByKey.get(key);
 if(!row)throw Error('Unknown item label');
 return ownerCopy('wiki.item.text',key,row[1],row[2]);
}
function itemBind(node,key,attribute='text',suffix='',prefix=''){
 const row=wikiItemDisplayByKey.get(key);
 if(!row)throw Error('Unknown item binding');
 return bindOwnerInterfaceText(node,'wiki.item.text',key,
  row[1],row[2],attribute,suffix,prefix);
}
const equipmentCopy=(key,ru,en)=>ownerCopy('equipment',key,ru,en);
const equipmentCopyLabel=(node,key,ru,en,options)=>
 ownerCopyLabel(node,'equipment',key,ru,en,options);
// One registry for player-facing equipment actions / item-card metadata.
// Reuse it inside both already-existing compact owner editor sections,
// instead of introducing a third modal or two drifting dictionaries.
// Patch only item accessible names: preserve level, game ID, item name,
// mounted search/filter state and every existing result button on D1 Save/Undo.
function refreshEquipmentPickerItemAria(one=null){
 const buttons=one?[one]:[...document.querySelectorAll(
  '#stagePicker .stage-picker-item[data-stage-choice]')];
 for(const button of buttons){
  const sourceName=button.querySelector('.stage-picker-item-label>b')?.textContent;
  if(!sourceName)continue;
  const level=button.dataset.pickerFutureLevel;
  const value=level?
   equipmentCopy('pickerFutureLevel','Будет доступен с','Available from level')+
    ' '+level+(lang==='en'?'':' ')+
    equipmentCopy('pickerPlanAction','уровня. Запланировать:','. Plan:')+' '+sourceName:
   equipmentCopy('pickerEquipAction','Экипировать','Equip')+' '+sourceName;
  ownerDockPatchAttr(button,'aria-label',value);
  if(level)ownerDockPatchAttr(button,'title',value);
 }
}
// Existing owner-facing RU/EN labels shared by mounted Wiki, Skills, Stats
// and the offline immutable defaults plan. Never include user-entered queries,
// game totals or the currently selected filter/skill identity.
const statsUiCopyRows=Object.freeze([
 ['remainingPrefix','Свободно:','Available:','Свободные очки','Available points'],
 ['spentPrefix','Потрачено:','Spent:','Вложенные очки','Spent points'],
 ['chooseRaceClass','Выберите расу и профессию','Choose a race and class','Выбор героя','Choose hero'],
 ['invalidAllocationHelp','Некоторые сохранённые значения характеристик некорректны. Расчёт приостановлен.',
  'Some saved attribute values are invalid. Calculations are paused.','Некорректные характеристики','Invalid attributes'],
 ['repairAllocation','Исправить значения','Repair values','Восстановление характеристик','Attribute recovery'],
 ['repairAllocationTitle','Восстановить характеристики?','Restore attributes?','Заголовок восстановления','Recovery title'],
 ['repairAllocationHelp','Только перечисленные некорректные вложения будут сброшены до нуля. Остальные настройки и сохранённые билды сохранятся.',
  'Only the invalid allocations listed below will be reset to zero. Other settings and saved builds will be kept.',
  'Условия восстановления','Recovery details'],
 ['repairAllocationConfirm','Сбросить некорректные значения','Reset invalid values','Подтверждение восстановления','Confirm recovery'],
 ['repairAllocationSaveError','Не удалось сохранить исправление. Освободите место в браузере и повторите.',
  'Could not save the repair. Free up browser storage and retry.','Ошибка восстановления','Recovery error'],
 ['repairAllocationChanged','Герой изменился. Откройте восстановление ещё раз.',
  'The character changed. Open recovery again.','Изменение героя при восстановлении','Changed recovery context'],
 ['levelBudgetPrefix','Бюджет уровня:','Level budget:','Бюджет уровня','Level budget'],
 ['attributeCaption','Характеристика','Attribute','Колонка характеристики','Attribute column'],
 ['baseCaption','База','Base','Колонка без бонусов','Base column'],
 ['totalCaption','Итог','Total','Итог характеристики','Stat total'],
 ['bonusSuffix','бонус','bonus','Бонус характеристики','Stat bonus'],
 ['nextCostPrefix','+1 за','+1 costs','Цена следующего шага','Next point price'],
 ['pointsSuffix','оч.','pts','Единица стоимости','Point cost unit'],
 ['allocationFootnote','База — без бонусов. Итог — с применимыми бонусами.',
  'Base excludes bonuses. Total includes applicable bonuses.','Пояснение колонок','Column explanation'],
 ['vitalsLoadingAria','ОЗ и ОМ появятся после загрузки игровых данных.',
  'HP and MP will appear when game data have loaded.','ОЗ/ОМ: загрузка','HP/MP loading'],
 ['holdStepAria','Нажмите для изменения на один; удерживайте для повторения.',
  'Press once to adjust by one; hold to repeat.','Удержание ±','Hold to repeat'],
 ['decreaseAria','Уменьшить','Decrease','Уменьшение характеристики','Decrease stat'],
 ['increaseAria','Увеличить','Increase','Увеличение характеристики','Increase stat'],
 ['excludeBonusesAria','— без бонусов снаряжения и умений',
  '— excluding equipment and skill bonuses','Ввод без бонусов','Input without bonuses'],
 ['baseAria','База','Base','Расчёт · базовое значение','Base explanation'],
 ['pointsAria','+ очки','+ allocated points','Расчёт · вложенные очки','Invested points'],
 ['knownBonusesAria','+ известные бонусы','+ known bonuses',
  'Расчёт · известные бонусы','Known bonuses'],
 ['costAria','Стоимость:','Cost:','Стоимость следующего очка','Next point cost'],
 ['maximumAria','максимум','maximum','Достигнут максимум','Maximum reached']
]);
// A single owner-only panel for non-visible controls. Visible authorial words
// are edited directly; numeric budgets and original stat names never enter D1.
const statsUiAriaKeys=Object.freeze([
 'vitalsLoadingAria','holdStepAria','decreaseAria','increaseAria',
 'excludeBonusesAria','baseAria','pointsAria','knownBonusesAria',
 'costAria','maximumAria','repairAllocationSaveError','repairAllocationChanged'
]);
function statsUiText(key){
 const row=statsUiCopyRows.find(item=>item[0]===key);
 if(!row)throw Error('Unreviewed Origin stats copy identity');
 return ownerCopy('stats-ui',key,row[1],row[2]);
}
const skillUiCopyRows=Object.freeze([
['searchPlaceholder','Найти умение','Find skill','Поле поиска','Search placeholder'],
  ['filterAria','Фильтр навыков','Skill filter','Фильтр умений','Skill filter']
]);
const wikiCoreCopyRows=Object.freeze([
  ['folioTitle','Энциклопедия','Encyclopedia','Титульный лист','Title page'],
['searchPlaceholder','Поиск по названию','Search by name','Подсказка поиска','Search placeholder'],
  ['searchAria','Поиск по энциклопедии','Search encyclopedia','Название поиска','Search accessible name'],
  ['backTop','↑ В начало списка','↑ Back to top','В начало','Back to top'],
  ['backTopAria','Прокрутить список энциклопедии к началу',
   'Scroll the encyclopedia list to the beginning','Описание перехода','Top-button description'],
  ['viewAria','Вид Энциклопедии','Encyclopedia view','Переключатель вида','View selector'],
  ['viewList','☰ Список','☰ List','Режим списка','List mode'],
  ['viewGrid','▦ Сетка','▦ Grid','Режим сетки','Grid mode'],
  ['widthAria','Ширина каталога','Catalog width','Ширина каталога','Catalog width'],
  ['widthSplit','Рядом с карточкой','Beside the entry','Каталог рядом','Catalog beside entry'],
  ['widthFull','На всю панель','Full panel','Каталог на всю панель','Full panel catalog'],
  ['catalogReturn','Весь каталог','Full catalog','Вернуться к каталогу','Return to catalog'],
  ['chaptersReturn','Разделы','Chapters','Стартовый экран','Encyclopedia home'],
  ['homeTitle','Выбери раздел','Choose a chapter','Заголовок старта','Home heading'],
  ['homeIntro','Открой каталог, найди нужную запись и переходи по связанным предметам, умениям и местам.',
   'Open a catalog, find an entry and follow links to related items, skills and places.',
   'Введение','Home introduction'],
  ['homeItem','Оружие, броня и аксессуары','Weapons, armor and accessories','Старт · экипировка','Home · equipment'],
  ['homeUtility','Расходуемые предметы и их действие','Consumable items and their effects','Старт · эффекты','Home · effect items'],
  ['homeMonster','Уровни, места появления и добыча','Levels, locations and loot','Старт · монстры','Home · monsters'],
  ['homeMap','Мир, его обитатели и переходы','The world, its inhabitants and routes','Старт · локации','Home · locations'],
  ['homeHonor','Войны, ранги и награды','Wars, ranks and rewards','Старт · честь','Home · honor'],
  ['homeNpc','Персонажи, услуги и обмены','Characters, services and trades','Старт · NPC','Home · NPCs'],
  ['homeChest','Содержимое и классовые шкатулки','Contents and class reward chests','Старт · сундуки','Home · chests'],
  ['homeInstance','Испытания, сценарии и награды','Challenges, scenarios and rewards','Старт · подземелья','Home · dungeons'],
  ['homeSkill','Умения, требования и ветки развития','Skills, requirements and branches','Старт · умения','Home · skills'],
  ['homeSoul','Эффекты и совместимая экипировка','Effects and compatible equipment','Старт · души','Home · Souls'],
  ['backLabel','← Назад','← Back','Возврат','Back'],
  ['resultsShown','Показано','Showing','Результаты · до числа','Results · before count'],
  ['resultsOf','из','of','Результаты · между числами','Results · between counts'],
  ['resultsUnits','записей','entries','Результаты · после числа','Results · after count'],
  ['morePrefix','Показать ещё','Show more','Загрузить ещё','Show more'],
  ['noMatches','Ничего не найдено.','No matching entries.','Пустой поиск','No matches'],
  ['selectPrompt','Выбери запись для просмотра характеристик и связанных источников.',
   'Select an entry to view its details and sources.','При выборе','Selection prompt'],
  ['placeCity','Город Астир · районы','Astir city · districts','Районы города','City districts'],
  ['placeNation','Государства','Nations','Государства','Nations'],
  ['placeOther','Другие локации','Other locations','Прочие локации','Other locations']
]);
const equipmentPickerMetaCopyRows=Object.freeze([
 ['gearMenuEquippedAria','Действия с надетой вещью','Equipped item actions','Меню с вещью','Equipped menu'],
 ['gearMenuEmptyAria','Действия с пустым слотом','Empty equipment slot actions','Меню пустого слота','Empty slot menu'],
 ['gearMenuEmptyTitle','Пустой слот','Empty slot','Пустой слот','Empty heading'],
 ['gearMenuNoSoulSlots','Этот тип вещи не поддерживает слоты душ.','This item type has no Soul sockets.','Недоступные души','Unavailable Souls'],
 ['gearMenuMissingItem','Сведения о предмете недоступны.','Item data unavailable.','Неизвестный предмет','Unknown item'],
 ['pickerNavGroup','Переход между слотами','Switch equipment slots','Переход по слотам','Slot navigation'],
 ['pickerPreviousSlot','Предыдущий слот:','Previous slot:','Предыдущий слот','Previous slot'],
 ['pickerNextSlot','Следующий слот:','Next slot:','Следующий слот','Next slot'],
 ['pickerEquipAction','Экипировать','Equip','Выбрать предмет','Equip item'],
 ['pickerPlanAction','уровня. Запланировать:','. Plan:','Запланировать предмет','Plan item'],
 ['pickerFutureLevel','Будет доступен с','Available from level','Требуется уровень','Required level'],
 ['pickerItemLevel','Уровень','Level','Уровень предмета','Item level'],
 ['pickerItemSlots','Слоты:','Slots:','Слоты предмета','Item slots'],
 ['pickerFutureBadgePrefix','С','From','Метка уровня: начало','Level badge prefix'],
 ['pickerFutureBadgeSuffix','ур.','Lv.','Метка уровня: окончание','Level badge suffix']
]);
// This audited owner-editor registry is also the source of versioned D1
// authorial defaults. It contains labels, never item/player results.
const equipmentPickerSelectionCopyRows=Object.freeze([
 ['pickerChoosePrefix','Выбор:','Choose:','Заголовок слота','Slot heading'],
   ['pickerDetails','Свойства','Properties','Переход к свойствам','Open properties'],
   ['pickerClose','Закрыть выбор','Close item picker','Закрытие','Close picker'],
   ['pickerSearchPlaceholder','Поиск по названию','Search by name','Поле поиска','Search placeholder'],
   ['pickerSearchAria','Поиск предмета для','Search equipment for','Название поиска','Search accessible name'],
   ['pickerUnequip','Снять предмет','Unequip item','Снять предмет','Unequip action'],
   ['pickerAvailableLabel','Доступные на моём уровне','Available at my level',
    'Фильтр по уровню','Level filter'],
   ['pickerAvailableAria','Только доступные на моём уровне','Only items available at my level',
    'Доступное имя фильтра','Level filter accessible name'],
   ['pickerMatchSuffix','подходящих','matching','Найдено предметов','Matching items'],
   ['pickerShownSuffix','показано','shown','Отображено предметов','Shown items'],
   ['pickerMorePrefix','Показать ещё','Show more','Загрузить ещё','Show more'],
   ['pickerOutfitNote','Платье занимает броню и штаны. Выбор штанов снимет его.',
    'Armor and pants are occupied by one outfit. Choosing pants removes it.',
    'Подсказка костюма','Outfit note'],
   ['pickerLoading','Каталог ещё не загружен.','The catalog is still loading.','Загрузка','Loading'],
   ['pickerOriginFirst','Сначала выберите расу и профессию.',
    'Choose a race and class first.','Выбор расы','Choose race first'],
   ['pickerNoMatches','Нет совместимых предметов. Измени поиск или слот.',
    'No compatible items. Try another search or slot.','Нет предметов','No matching items']
]);
// Source confidence stays visible, implementation details do not.
function wikiSourceCopy(key,ru,en){
 const label=h('small',{class:'wiki-source-meta',
  text:ownerCopy('wiki-ui',key,ru,en)});
 ownerCopyLabel(label,'wiki-ui',key,ru,en);
 return label;
}

const originFixedLabels=[
 ['.workspace>.left>.panel-heading h2','heading','Происхождение','Origin'],
 ['#originTabs [data-origin-tab="race"]','tabRace','Раса','Race'],
 ['#originTabs [data-origin-tab="class"]','tabProfession','Профессия','Class'],
 ['#originTabs [data-origin-tab="stats"]','tabStats','Характеристики','Stats'],
 ['#originPanelRace [data-origin-copy-static="race"]','raceHeading','Раса','Race'],
 ['#originPanelClass [data-origin-copy-static="profession"]','professionHeading','Профессия','Profession'],
 ['#originPanelRace [data-i18n="raceSelect"]','racePrompt','Выбери расу','Choose a race'],
 ['#originPanelRace [data-i18n="racePassive"]','passiveHeading','Расовая пассивка','Racial passive'],
 ['#originPanelClass #classCount','classCount','28 классов','28 classes'],
 ['#originPanelStats [data-i18n="heroProgress"]','progressHeading','Развитие героя','Hero progression'],
 ['#originPanelStats [data-i18n="levelParameters"]','levelParameters','Уровень и параметры','Level and attributes'],
 ['#originPanelStats [data-i18n="heroLevel"]','levelHeading','Уровень героя','Hero level'],
 ['#originPanelStats [data-i18n="baseStats"]','baseHeading','Базовые характеристики','Base attributes'],
 ['#originPanelStats [data-i18n="distributePoints"]','distributeHeading','Распредели очки','Distribute points']
];
// Actual source-authored class-wizard captions: stable keys, no job names,
 // chosen profession IDs or dynamic stage numbers in editorial D1.
const originClassWizardCopyRows=Object.freeze([
 ['stepDirection','Направление','Direction'],
 ['stepProfession','Профессия','Profession'],
 ['stepSpecialization','Специализация','Specialization'],
 ['classPrompt','Выберите направление','Choose a direction'],
 ['classSelectedPrefix','✓ Выбрано:','✓ Selected:'],
 ['classChosen','✓ Выбрано','✓ Selected'],
 ['classSpecializations','Специализации ›','Specializations ›'],
 ['classChoose','Выбрать','Select'],
 ['classBack','← Назад','← Back'],
 ['classAllDirections','Все направления','All directions'],
 ['classCurrentChosen','выбрано','selected'],
 ['classCurrentChoose','Выбрать','Choose'],
 ['classSelectionHint','Выберите специализацию или вернитесь назад.','Choose the specialization or go back.']
]);
// Screen-reader copy belongs in the same reviewed, versioned bilingual CAS
// namespace. Unlike a class name, these phrases are authorial UI guidance.
const originClassWizardAriaRows=Object.freeze([
 ['classStageNavAria','Этап выбора профессии','Class selection stages'],
 ['classBreadcrumbNavAria','Вернуться на предыдущий уровень','Return to a previous class selection stage'],
 ['classSelectedSpecializationAria','выбранная специализация','selected specialization'],
 ['classChosenAria','выбрано','selected'],
 ['classViewSpecializationsAria','перейти к специализациям','view specializations'],
 ['classSelectClassAria','выбрать профессию','select class']
]);
// Whole-branch profession chooser: reviewed UI copy, separate from game data.
// Historical wizard keys above remain valid for existing owner overrides.
const originClassTreeCopyRows=Object.freeze([
 ['classTreeLegendPreview','Рамка — просмотр','Outline — preview'],
 ['classTreeLegendChosen','✓ — выбрано','✓ — selected'],
 ['classPreviewLabel','Просмотр','Preview'],
 ['classPreviewUnapplied','Не применено','Not applied'],
 ['classDescriptionFallback','Выбери профессию для своего героя.','Choose a profession for your hero.'],
 ['classCatalogLoading','Профессии появятся после загрузки каталога.','Professions will appear when the catalog loads.']
]);
const originClassTreeAriaRows=Object.freeze([
 ['classRootGroupAria','Направление профессии','Profession direction'],
 ['classTreeGroupAria','Вся ветка профессий','Full profession branch'],
 ['classOpenBranchAria','открыть направление','open direction'],
 ['classPreviewAria','просмотреть профессию','preview profession'],
 ['classPreviewSelectedAria','просмотреть выбранную профессию','preview selected profession']
]);
// Authorial summaries, keyed by stable class identity; numeric mechanics and
// source class names stay in the catalog. Owner edits use the same RU/EN CAS.
const originClassDescriptionRows=Object.freeze([
 ["classDescriptionWarrior","Ближний бой, владение оружием и боевой натиск.","Melee weapons and aggressive close combat."],
 ["classDescriptionGladiator","Сильные удары оружием и напор в ближнем бою.","Powerful weapon strikes and relentless melee pressure."],
 ["classDescriptionJuggernaut","Мечи и топоры, сокрушительный натиск.","Sword and axe mastery with overwhelming melee attacks."],
 ["classDescriptionDragoon","Копья, рывки и бой верхом.","Spears, charges and mounted combat."],
 ["classDescriptionKnight","Щит, стойкая оборона и защита союзников.","Shield defense and protection for allies."],
 ["classDescriptionGeneral","Щит, физическая защита и прикрытие союзников.","Shields, physical defense and protection for allies."],
 ["classDescriptionPaladin","Щит, защита от магии и поддержка союзников.","Shields, protection from magic and support for allies."],
 ["classDescriptionScout","Стрельба, скрытность и подвижный бой.","Ranged attacks, stealth and mobile combat."],
 ["classDescriptionArcher","Дальний бой с луком и арбалетом.","Ranged combat with bows and crossbows."],
 ["classDescriptionSniper","Точные выстрелы из лука и дальний бой.","Precise bow shots and long-range attacks."],
 ["classDescriptionPredator","Арбалетная стрельба, яды и ремесло.","Crossbow combat, poisons and alchemy."],
 ["classDescriptionAgent","Скрытность, внезапные атаки и ловушки.","Stealth, surprise attacks and traps."],
 ["classDescriptionAssassin","Скрытность и смертоносные атаки из засады.","Stealth and deadly attacks from ambush."],
 ["classDescriptionDisturbance","Ловушки, засады и срыв действий противника.","Traps, ambushes and disruption of enemy actions."],
 ["classDescriptionAcolyte","Исцеление, благословения и святая магия.","Healing, blessings and holy magic."],
 ["classDescriptionPriest","Исцеление и благословения для поддержки группы.","Healing and blessings to support the party."],
 ["classDescriptionCleric","Исцеление, воскрешение и помощь союзникам.","Healing, resurrection and support for allies."],
 ["classDescriptionEnchanter","Благословения и песнопения для усиления союзников.","Blessings and hymns that strengthen allies."],
 ["classDescriptionAscetic","Дробящее оружие, экзорцизм и защитная магия.","Blunt weapons, exorcism and protective magic."],
 ["classDescriptionMonk","Контроль в ближнем бою и атаки по бронированным целям.","Melee control and attacks against heavily defended foes."],
 ["classDescriptionExorcist","Экзорцизм, защита от стихий и обмен маной.","Exorcism, elemental protection and mana exchange."],
 ["classDescriptionMage","Стихийные заклинания и ослабление врагов.","Elemental spells and weakening enemies."],
 ["classDescriptionWizard","Стихийные заклинания и магия воплощения.","Elemental spellcasting and invocation magic."],
 ["classDescriptionDarkroar","Тёмная магия, яды и ослабление врагов.","Dark magic, poisons and weakening enemies."],
 ["classDescriptionWarlock","Стихийная магия и мощные атакующие заклинания.","Elemental magic and powerful offensive spells."],
 ["classDescriptionConjurer","Порталы, магические преграды и воплощение.","Portals, magical barriers and invocation."],
 ["classDescriptionJester","Проклятия, ослабление и срыв действий врагов.","Curses, weakening and disruption of enemies."],
 ["classDescriptionCalamity","Тёмная магия, похищение жизни и истощение врагов.","Dark magic, life draining and wearing enemies down."]
]);
// Source-only gallery accessibility text: race, gender, and artwork are not
// owner-editable D1 content.
const originRacePortraitAriaRows=Object.freeze([
 ['racePortraitPreviewAria','Посмотреть','Preview'],
 ['raceGenderGroupAria','Образ героя','Character portrait'],
 ['raceArtworkEditAria','Изменить изображение','Edit artwork'],
 ['racePortraitChooseAria','Выбрать','Choose']
]);
// Origin selection captions are authored UI words. Source race/class names,
// portrait identities and the current level never become editorial defaults.
const originSelectionCopyRows=Object.freeze([
 ['racePreviewPrefix','Просмотр:','Preview:'],
 ['raceFemaleLabel','Жен.','Female'],
 ['raceMaleLabel','Муж.','Male'],
 ['summaryLevelSuffix','ур.','lvl']
]);
function originSelectionCaption(key,tag='span'){
 const row=originSelectionCopyRows.find(item=>item[0]===key);
 if(!row)throw Error('Unknown Origin selection copy');
 return originCopyLabel(h(tag),row[0],row[1],row[2]);
}
// Original RU/EN guidance, not selected skill identity or game data.
const originPassiveDynamicRows=Object.freeze([
 ['passiveChooseRaceHelp','Выберите расу, чтобы увидеть её пассивные способности.','Choose a race to see its passives.'],
 ['passiveLoadingHelp','Расовые способности появятся после загрузки каталога.','Racial passives will appear when the game catalog loads.'],
 ['passiveSelectCaption','Выбрать','Select'],
 ['passiveSelectedCaption','✓ Выбрано','✓ Selected'],
 ['passiveSelectAria','— выбрать','— select'],
 ['passiveSelectedAria','— выбрано','— selected']
]);
function originPassiveRow(key){
 const row=originPassiveDynamicRows.find(item=>item[0]===key);
 if(!row)throw Error('Unknown racial passive copy');
 return row;
}
function originPassiveCaption(key,tag='span'){
 const [id,ru,en]=originPassiveRow(key);
 const node=h(tag,{text:ownerCopy('origin',id,ru,en)});
 ownerCopyLabel(node,'origin',id,ru,en);
 return node;
}
function renderOriginPassiveAriaPanel(root){
 const previous=$('ownerOriginPassiveAria');
 if(!adminEditing||!adminToken){previous?.remove();return}
 if(previous?.querySelector('.wiki-inline-input,[data-owner-text-field]'))return;
 if(previous?.dataset.originAriaLang===lang)return;
 const wasOpen=Boolean(previous?.open);
 previous?.remove();
 const panel=ownerInterfaceEditor('origin',
  originPassiveDynamicRows.filter(row=>row[0].endsWith('Aria')),
  'Доступность расовых пассивок','Racial passive accessibility');
 if(panel){
  panel.id='ownerOriginPassiveAria';panel.dataset.originAriaLang=lang;
  panel.open=wasOpen;root.after(panel);
 }
}
function originCopyLabel(node,key,ru,en){
 if(!node)return node;
 if(!node.querySelector?.('.wiki-inline-input,[data-owner-editor]'))
  node.textContent=originCopy(key,ru,en);
 if(!node.dataset)node.dataset={}; // lightweight browser-free test elements
 node.dataset.originCopyKey=key;
 node.dataset.originCopyRu=ru;node.dataset.originCopyEn=en;
 const editing=Boolean(adminEditing&&adminToken);
 node.classList?.toggle?.('origin-copy-editable',editing);
 // Never announce editing-only keyboard shortcuts to guests, or remove an
 // existing tabindex that belongs to an actual native action.
 if(editing){
  if(!node.hasAttribute?.('aria-keyshortcuts')){
   node.setAttribute?.('aria-keyshortcuts','F2');
   node.dataset.originCopyShortcutAdded='1';
  }
  if(!node.matches?.('button,[role="button"]')&&!node.hasAttribute?.('tabindex')){
   node.tabIndex=0;node.dataset.originCopyTabAdded='1';
  }
 }else{
  if(node.dataset.originCopyShortcutAdded==='1'){
   node.removeAttribute?.('aria-keyshortcuts');delete node.dataset.originCopyShortcutAdded;
  }
  if(node.dataset.originCopyTabAdded==='1'){
   node.removeAttribute?.('tabindex');delete node.dataset.originCopyTabAdded;
  }
 }
 if(!node.dataset.originCopyBound){
  node.dataset.originCopyBound='1';
  node.addEventListener?.('dblclick',event=>{
   if(!adminEditing||!adminToken)return;
   event.preventDefault();event.stopImmediatePropagation();
   editOriginCopyLabel(node,key,ru,en);
  },true);
  node.addEventListener?.('keydown',event=>{
   if(event.key==='F2'&&adminEditing&&adminToken){
    event.preventDefault();event.stopPropagation();
    editOriginCopyLabel(node,key,ru,en);
   }
  });
  if(node.matches?.('button,[role="button"]'))ownerCaptionActionGuard(node,node);
 }
 // Direct editing happens on the visible caption; no adjacent pencil.
 return node;
}
function editOriginCopyLabel(node,key,ru,en){
 if(!adminEditing||!adminToken||node.dataset.originEditing==='1')return;
 const value=originCopy(key,ru,en),isButton=node.tagName==='BUTTON';
 const mount=isButton?h('span',{class:'origin-copy-input-slot'}):node;
 if(isButton){node.after(mount);node.hidden=true}
 node.dataset.originEditing='1';
 const editLang=lang; // Capture locale before the user can switch language.
 editWikiValue(mount,value,{type:'text',returnFocus:node,
  onCommit:next=>saveGuidePatch('book.origin.'+originGuideKey(key),{[editLang]:next}),
  onCommitted:next=>{
   const visible=lang===editLang?next:originCopy(key,ru,en);
   node.textContent=visible;

  },
  onFinished:()=>{
   node.dataset.originEditing='0';
   if(isButton){node.hidden=false;mount.remove()}
   flushOriginPresentation();
  }});
}
function renderOriginCopyLabels(){
 for(const [selector,key,ru,en] of originFixedLabels){
  // Class count is derived game data, never authorial text or owner CAS.
  if(key==='classCount')continue;
  const node=document.querySelector(selector);
  originCopyLabel(node,key,ru,en);
 }
 const classNode=$('classCount');
 if(classNode){
  const n=jobKeys.length,rem=n%10,lastTwo=n%100;
  const plural=rem===1&&lastTwo!==11?'класс':
   rem>=2&&rem<=4&&(lastTwo<12||lastTwo>14)?'класса':'классов';
  const text=lang==='en'?n+' classes':n+' '+plural;
  if(classNode.textContent!==text)classNode.textContent=text;
 }
 // Gallery accessibility lives in the visible Race tab, not the hidden
 // legacy gender controls. Do not remount its active inline CAS editor.
 const raceGrid=$('raceGrid'),raceExisting=$('ownerOriginRaceAria');
 if(raceGrid){
  if(!adminEditing||!adminToken)raceExisting?.remove();
  else if(!raceExisting?.querySelector('.wiki-inline-input,[data-owner-text-field]')&&
   raceExisting?.dataset.originAriaLang!==lang){
   const wasOpen=Boolean(raceExisting?.open);
   raceExisting?.remove();
   const panel=ownerInterfaceEditor('origin',originRacePortraitAriaRows,
    'Доступность выбора расы','Race selection accessibility');
   if(panel){
    panel.id='ownerOriginRaceAria';panel.dataset.originAriaLang=lang;
    panel.open=wasOpen;raceGrid.after(panel);
   }
  }
 }
 const grid=$('classGrid'),existing=$('ownerOriginClassAria');
 if(!grid)return;
 if(!adminEditing||!adminToken){existing?.remove();return}
 // Class choice rerenders must not destroy an unfinished accessible-copy
 // edit; the panel lives beside the grid, not inside its replaceChildren().
 if(existing?.querySelector('.wiki-inline-input,[data-owner-text-field]'))return;
 if(existing?.dataset.originAriaLang===lang)return;
 const wasOpen=Boolean(existing?.open);
 existing?.remove();
 const panel=ownerInterfaceEditor('origin',[...originClassTreeAriaRows,
  ...originClassWizardAriaRows.filter(row=>row[0]==='classSelectClassAria')],
  'Доступность выбора профессии','Class selection accessibility');
 if(panel){
  panel.id='ownerOriginClassAria';
  panel.dataset.originAriaLang=lang;
  panel.open=wasOpen;
  grid.after(panel);
 }
}
function editAttr(el,key){el.dataset.editKey=key;if(adminEditing&&adminToken)el.classList.add('admin-edit');return el}
function raceSource(i,gender){
if(!Number.isInteger(i)||i<0||i>=races.length)return 'assets/pandora-logo.png';
return override["visual.race."+i+"."+(gender?"m":"f")]||imageUrl(races[i][gender?3:2]);
}
function originRaceSexSuffix(index,gender){
 return (index===0||index===1)?
  (gender?(lang==='en'?' · male':' · мужчина'):
   (lang==='en'?' · female':' · женщина')):'';
}
function flushOriginPresentation(){
 if(!renderOriginSummary.pending&&!renderRaces.pending&&!renderJobs.pending)return;
 // Let the existing editor complete its committed caption and Escape focus
 // restoration first. Reconcile only the views that skipped a real update.
 queueMicrotask(()=>{
  if(renderOriginSummary.pending)renderOriginSummary();
  if(renderRaces.pending)renderRaces();
  if(renderJobs.pending)renderJobs();
 });
}
function renderOriginSummary(){
 const root=$('originSummary');if(!root)return;
 // Keep an unfinished owner caption in place during unrelated game renders.
 if(root.querySelector('.wiki-inline-input,[data-owner-text-field],[contenteditable="true"]')){
  renderOriginSummary.pending=true;return;
 }
 renderOriginSummary.pending=false;
 const active=root.contains(document.activeElement)?document.activeElement:null;
 const focusSelector=active?.dataset.originCopyKey?
  '[data-origin-copy-key="'+active.dataset.originCopyKey+'"]':
  active?.dataset.i18n==='originGuide'?'[data-i18n="originGuide"]':null;
 const hasRace=Number.isInteger(state.race)&&state.race>=0&&state.race<races.length;
 const hasJob=Number.isInteger(state.job)&&state.job>=0&&state.job<jobKeys.length;
 const raceName=hasRace?editableValue('race.'+state.race,races[state.race][lang==='en'?1:0]):'';
 const className=hasJob?editableValue('job.'+state.job,jobs[state.job]):'';
 const guide=window.PandoraUILocale.text('originGuide',lang);
 const signature=JSON.stringify([state.race,state.gender,state.job,state.level,lang,
  Boolean(adminEditing&&adminToken),raceName,className,guide,raceSource(state.race,state.gender),
  originCopy('summaryLevelSuffix','ур.','lvl')]);
 if(root.dataset.originSummarySignature===signature)return;
 const copy=h('div',{class:'origin-summary-copy'});
 const prompt=()=>h('span',{id:'originGuide','data-i18n':'originGuide',text:guide});
 if(hasRace||hasJob){
  copy.append(h('strong',{class:'origin-summary-title',text:className||
   raceName+originRaceSexSuffix(state.race,state.gender)}));
  const meta=h('small',{class:'origin-summary-meta'});
  if(hasRace&&hasJob)meta.textContent=raceName+originRaceSexSuffix(state.race,state.gender);
  else meta.append(prompt());
  copy.append(meta);
 }else copy.append(h('span',{class:'origin-summary-meta'},[prompt()]));
 const level=h('span',{class:'origin-summary-level'},[
  h('strong',{text:String(state.level)}),originSelectionCaption('summaryLevelSuffix','small')
 ]);
 root.replaceChildren();
 if(hasRace)root.append(h('img',{class:'origin-summary-portrait',
  src:raceSource(state.race,state.gender),alt:'',loading:'eager'}));
 root.append(copy,level);
 root.classList.toggle('is-incomplete',!hasRace||!hasJob);
 for(const [key,value] of Object.entries({race:hasRace?String(state.race):'',
  gender:hasRace?String(state.gender):'',job:hasJob?String(state.job):'',level:String(state.level),
  originSummarySignature:signature}))ownerDockPatchData(root,key,value);
 bindStaticUICopyEditors(root);
 if(focusSelector)(root.querySelector(focusSelector)||
  document.querySelector('#originTabs [aria-selected="true"]'))?.focus({preventScroll:true});
}
function renderRaces(focusSelector=null){
 const grid=$('raceGrid');if(!grid)return;
 if(grid.querySelector('.wiki-inline-input,[data-owner-text-field],[contenteditable="true"]')){
  renderRaces.pending=true;return;
 }
 renderRaces.pending=false;
 const active=grid.contains(document.activeElement)?document.activeElement:null;
 if(!focusSelector&&active){
  if(active.hasAttribute('data-race-preview'))focusSelector='[data-race-preview="'+active.dataset.racePreview+'"]';
  else if(active.hasAttribute('data-race-gender'))focusSelector='[data-race-gender="'+active.dataset.raceGender+'"]';
  else if(active.id==='originRaceConfirm')focusSelector='#originRaceConfirm';
  else if(active.classList.contains('origin-race-artwork-edit'))focusSelector='.origin-race-artwork-edit';
  else if(active.dataset.originCopyKey)focusSelector='[data-origin-copy-key="'+active.dataset.originCopyKey+'"]';
 }
 const option=portraitOptions[racePreviewIndex]||portraitOptions[0],i=option.race,gender=option.gender;
 const chosen=state.race===i&&window.PandoraUIPlanner.normalizeGender(races,i,state.gender)===gender;
 const raceName=races[i][lang==='en'?1:0],sexSuffix=originRaceSexSuffix(i,gender);
 const cards=h('div',{class:'origin-race-grid'});
 races.forEach((race,index)=>{
  const preview=index===i,current=state.race===index;
  const portraitGender=preview?gender:current?
   window.PandoraUIPlanner.normalizeGender(races,index,state.gender):0;
  const name=race[lang==='en'?1:0],suffix=originRaceSexSuffix(index,portraitGender);
  const img=editAttr(h('img',{src:raceSource(index,portraitGender),alt:name+suffix,loading:'eager'}),
   'visual.race.'+index+'.'+(portraitGender?'m':'f'));
  img.onerror=()=>{img.onerror=null;img.alt=lang==='en'?
   'Portrait of '+race[1]+' is currently unavailable':
   'Изображение '+race[0]+' временно недоступно'};
  const button=bindOwnerInterfaceText(h('button',{type:'button',
   class:'origin-race-card'+(current?' selected':'')+(preview?' preview':''),
   'data-race-preview':String(index),'data-race-current':String(current),
   'aria-pressed':String(preview),
   onclick:()=>{
    racePreviewIndex=selectedPortraitIndex(index,preview?gender:current?state.gender:0);
    renderRaces('[data-race-preview="'+index+'"]');
   }
  },[img,h('strong',{text:name})]),'origin','racePortraitPreviewAria',
   'Посмотреть','Preview','aria-label',' '+name+suffix);
  if(current)button.append(h('span',{class:'origin-race-check','aria-hidden':'true',text:'✓'}));
  // The original visual.race.* records still own each image. F2 on its
  // card opens that same artwork editor without selecting a race.
  if(adminEditing&&adminToken){
   button.setAttribute('aria-keyshortcuts','F2');
   button.addEventListener('keydown',event=>{
    if(event.key!=='F2'||!adminEditing||!adminToken)return;
    event.preventDefault();event.stopPropagation();editor(img);
   });
  }
  cards.append(button);
 });
 cards.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const button=event.target.closest?.('[data-race-preview]');if(!button)return;
  const index=Number(button.dataset.racePreview);
  const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3}[event.key];
  const next=event.key==='Home'?0:event.key==='End'?races.length-1:
   delta===undefined?null:(index+delta+races.length)%races.length;
  if(next===null)return;
  event.preventDefault();cards.querySelector('[data-race-preview="'+next+'"]')?.click();
 });
 const preview=h('div',{class:'origin-race-preview'});
 const metadata=h('span',{class:'origin-race-preview-label'},[
  originSelectionCaption('racePreviewPrefix'),h('span',{text:' '}),h('strong',{text:raceName})
 ]);
 preview.append(metadata);
 if(i===0||i===1){
  const controls=bindOwnerInterfaceText(h('div',{class:'origin-race-sex-controls',role:'group'}),
   'origin','raceGenderGroupAria','Образ героя','Character portrait','aria-label');
  for(const [value,key] of [[0,'raceFemaleLabel'],[1,'raceMaleLabel']]){
   const button=h('button',{id:value?'genderM':'genderF',type:'button',
    class:gender===value?'chosen':'','data-race-gender':String(value),
    'aria-pressed':String(gender===value),onclick:()=>{
     racePreviewIndex=selectedPortraitIndex(i,value);
     renderRaces('[data-race-gender="'+value+'"]');
    }});
   const row=originSelectionCopyRows.find(item=>item[0]===key);
   originCopyLabel(button,row[0],row[1],row[2]);controls.append(button);
  }
  preview.append(controls);
 }
 if(adminEditing&&adminToken){
  const artwork=h('button',{type:'button',class:'origin-race-artwork-edit',text:'✎',
   onclick:()=>editor(cards.querySelector('[data-race-preview="'+i+'"] img'))});
  bindOwnerInterfaceText(artwork,'origin','raceArtworkEditAria',
   'Изменить изображение','Edit artwork','aria-label',' '+raceName+sexSuffix);
  bindOwnerInterfaceText(artwork,'origin','raceArtworkEditAria',
   'Изменить изображение','Edit artwork','title',' '+raceName+sexSuffix);
  preview.append(artwork);
 }
 const chooseRace=()=>{
  if(chosen)return;
  state=window.PandoraOriginModel.selectRace(state,i,gender);
  selectedSkill=null;stageSlotPickerOpen=false;stageAttributesPage=null;
  persist();render();saveView();
  $('originRaceConfirm')?.focus({preventScroll:true});
 };
 const select=bindOwnerInterfaceText(h('button',{id:'originRaceConfirm',type:'button',
  class:'origin-race-commit'+(chosen?' selected':''),'aria-pressed':String(chosen),onclick:chooseRace}),
  'origin','racePortraitChooseAria','Выбрать','Choose','aria-label',' '+raceName+sexSuffix);
 originCopyLabel(select,chosen?'raceChosen':'raceChoose',
  chosen?'✓ Выбрано':'Выбрать эту расу',chosen?'✓ Selected':'Choose this race');
 grid.replaceChildren(cards,preview,select);
 ownerDockPatchData(grid,'previewRace',String(i));
 ownerDockPatchData(grid,'previewGender',String(gender));
 if(focusSelector)(grid.querySelector(focusSelector)||
  grid.querySelector('#originRaceConfirm'))?.focus({preventScroll:true});
}
const CLASS_PARENT_FALLBACK={"WARRIOR":null,"GLADIATOR":"WARRIOR","KNIGHT":"WARRIOR","SCOUT":null,"ARCHER":"SCOUT","AGENT":"SCOUT","ACOLYTE":null,"PRIEST":"ACOLYTE","ASCETIC":"ACOLYTE","MAGE":null,"WIZARD":"MAGE","DARKROAR":"MAGE","JUGGERNAUT":"GLADIATOR","DRAGOON":"GLADIATOR","GENERAL":"KNIGHT","PALADIN":"KNIGHT","SNIPER":"ARCHER","PREDATOR":"ARCHER","ASSASSIN":"AGENT","DISTURBANCE":"AGENT","CLERIC":"PRIEST","ENCHANTER":"PRIEST","MONK":"ASCETIC","EXORCIST":"ASCETIC","WARLOCK":"WIZARD","CONJURER":"WIZARD","JESTER":"DARKROAR","CALAMITY":"DARKROAR"};
// Reorient the navigation when class restrictions change; never discard a saved build.
function selectJob(index){
 if(!Number.isInteger(index)||index<0||index>=jobKeys.length)return;
 if(state.job!==index){
  state.job=index;selectedSkillGroup=null;inlineBranchId=null;
  pathGroupTouched=false;selectedSkill=null;
 }
 persist();render();saveView();
}
function renderJobs(focusSelector=null){
 const grid=$('classGrid');if(!grid)return;
 // A class description is ordinary owner copy. Preserve the active editor
 // through unrelated renders; its existing CAS/Escape completion flushes us.
 if(grid.querySelector('.wiki-inline-input,[data-owner-text-field],[contenteditable="true"]')){
  renderJobs.pending=true;return;
 }
 renderJobs.pending=false;
 const active=grid.contains(document.activeElement)?document.activeElement:null;
 if(!focusSelector&&active){
  if(active.hasAttribute('data-class-root'))focusSelector='[data-class-root="'+active.dataset.classRoot+'"]';
  else if(active.hasAttribute('data-class-preview'))focusSelector='[data-class-preview="'+active.dataset.classPreview+'"]';
  else if(active.id==='originClassApply')focusSelector='#originClassApply';
  else if(active.dataset.originCopyKey)focusSelector='[data-origin-copy-key="'+active.dataset.originCopyKey+'"]';
 }
 const records=jobKeys.map((key,i)=>({key,i,name:editableValue('job.'+i,jobs[i]||key),
  parent:catalog.classes?.[key]?.parent??CLASS_PARENT_FALLBACK[key]??null}));
 const byKey=new Map(records.map(row=>[row.key,row]));
 const pathOf=key=>{
  const path=[],seen=new Set();
  for(let next=key;next&&byKey.has(next)&&!seen.has(next);next=byKey.get(next).parent){
   seen.add(next);path.unshift(byKey.get(next));
  }
  return path;
 };
 const caption=(key,tag='span')=>{
  const row=originClassTreeCopyRows.find(item=>item[0]===key);
  return originCopyLabel(h(tag),row[0],row[1],row[2]);
 };
 const aria=(node,key,prefix='',suffix='')=>{
  const row=originClassTreeAriaRows.find(item=>item[0]===key);
  return bindOwnerInterfaceText(node,'origin',row[0],row[1],row[2],
   'aria-label',suffix,prefix);
 };
 // jobPathKey already stores view navigation, never the committed profession.
 // Invalid/old navigation recovers to the selected route or first root.
 if(jobPathKey&&!byKey.has(jobPathKey))jobPathKey=null;
 const selected=byKey.get(jobKeys[state.job])||null;
 const preview=byKey.get(jobPathKey)||selected||records.find(row=>!row.parent)||records[0];
 const content=h('div',{class:'origin-class-browser'});
 if(!preview){
  content.append(caption('classCatalogLoading','p'));
  grid.replaceChildren(content);return;
 }
 const previewPath=pathOf(preview.key),root=previewPath[0]||preview;
 const selectedPath=new Set(pathOf(selected?.key).map(row=>row.key));
 const view=node=>{
  jobPathKey=node.key;
  renderJobs('[data-class-preview="'+node.key+'"]');saveView();
 };
 const roots=aria(h('div',{class:'origin-class-roots',role:'group'}),'classRootGroupAria');
 for(const row of records.filter(item=>!item.parent)){
  const button=aria(h('button',{type:'button',
   class:'origin-class-root'+(row.key===root.key?' is-open':'')+
    (selectedPath.has(row.key)?' on-route':''),
   'data-class-root':row.key,'aria-pressed':String(row.key===root.key),
   onclick:()=>{
    jobPathKey=row.key;renderJobs('[data-class-root="'+row.key+'"]');saveView();
   },text:row.name}), 'classOpenBranchAria',row.name+' — ');
  roots.append(button);
 }
 const legend=h('div',{class:'origin-class-legend'},[
  caption('classTreeLegendPreview','small'),caption('classTreeLegendChosen','small')
 ]);
 const tree=aria(h('div',{class:'origin-class-tree',role:'group'}),'classTreeGroupAria');
 const visited=new Set();
 const renderNode=(row,depth)=>{
  const isCurrent=row.key===selected?.key,isPreview=row.key===preview.key;
  const button=aria(h('button',{type:'button',
   class:'origin-class-node'+(isPreview?' is-preview':'')+
    (isCurrent?' is-current':'')+(selectedPath.has(row.key)?' on-route':''),
   'data-class-preview':row.key,'aria-pressed':String(isPreview),
   onclick:()=>view(row)},[
   h('span',{class:'origin-class-name',text:row.name}),
   h('small',{class:isCurrent?'origin-class-check':'origin-class-tier',
    'aria-hidden':'true',text:isCurrent?'✓':String(depth+1)})
  ]),isCurrent?'classPreviewSelectedAria':'classPreviewAria',row.name+' — ');
  return button;
 };
 const renderChildren=(parent,depth)=>{
  const box=h('div',{class:'origin-class-children'});
  for(const row of records.filter(item=>item.parent===parent.key)){
   if(visited.has(row.key))continue;visited.add(row.key);
   const branch=h('div',{class:'origin-class-branch'},[renderNode(row,depth)]);
   const children=renderChildren(row,depth+1);
   if(children.childElementCount)branch.append(children);
   box.append(branch);
  }
  return box;
 };
 visited.add(root.key);tree.append(renderNode(root,0));
 const descendants=renderChildren(root,1);if(descendants.childElementCount)tree.append(descendants);
 const same=preview.key===selected?.key;
 const previewLabel=caption('classPreviewLabel');previewLabel.classList.add('origin-class-preview-caption');
 const status=same?originCopyLabel(h('small'),'classChosen','✓ Выбрано','✓ Selected'):
  caption('classPreviewUnapplied','small');
 status.classList.add('origin-class-preview-state');if(same)status.classList.add('is-current');
 const descriptionKey='classDescription'+preview.key[0]+preview.key.slice(1).toLowerCase();
 const descriptionRow=originClassDescriptionRows.find(row=>row[0]===descriptionKey)||
  originClassTreeCopyRows.find(row=>row[0]==='classDescriptionFallback');
 const description=originCopyLabel(h('p',{class:'origin-class-description'}),
  descriptionRow[0],descriptionRow[1],descriptionRow[2]);
 const details=h('div',{class:'origin-class-preview','data-class-detail':preview.key},[
  h('div',{class:'origin-class-preview-head'},[previewLabel,status]),
  h('h3',{class:'origin-class-preview-name',text:preview.name}),
  h('p',{class:'origin-class-route',text:previewPath.map(row=>row.name).join(' › ')}),
  description
 ]);
 const apply=bindOwnerInterfaceText(h('button',{id:'originClassApply',type:'button',
  class:'origin-class-apply'+(same?' is-current':''),
  'aria-pressed':String(same),onclick:()=>selectJob(preview.i)}),
  'origin','classSelectClassAria','выбрать профессию','select class','aria-label','',preview.name+' — ');
 const applyCaption=originCopyLabel(h('span'),'classCurrent'+(same?'Chosen':'Choose'),
  same?'выбрано':'Выбрать',same?'selected':'Choose');
 if(same)apply.append(h('span',{class:'origin-class-source-name',text:'✓ '+preview.name+' · '}),applyCaption);
 else apply.append(applyCaption,document.createTextNode(' '),
  h('span',{class:'origin-class-source-name',text:preview.name}));
 if(adminEditing&&adminToken)ownerCaptionActionGuard(apply,applyCaption);
 details.append(apply);content.append(roots,legend,tree,details);
 grid.replaceChildren(content);
 if(focusSelector)(grid.querySelector(focusSelector)||grid.querySelector('#originClassApply'))?.focus({preventScroll:true});
}

let workbenchReturnFocus=null;
function showWorkbench(){
 const panel=$('detailPanel'),backdrop=$('studioBackdrop');
 if(!panel||!backdrop)return;
 const wasOpen=panel.classList.contains('is-open');
 if(!wasOpen)workbenchReturnFocus=document.activeElement;
 if(stageSlotPickerOpen)closeStagePicker(false);
 panel.inert=false;
 panel.classList.add('is-open');panel.setAttribute('aria-modal','true');
 syncOwnerLanguageScope();
 backdrop.hidden=false;document.body.classList.add('studio-workbench-open');
 // A floating owner drawer keeps the explicit user's open/collapsed state
 // when switching between the hero, saved builds and encyclopedia.
 if(!wasOpen)$('dockClose')?.focus({preventScroll:true});
}
function closeWorkbench(){
 const panel=$('detailPanel'),backdrop=$('studioBackdrop');
 if(!panel||!panel.classList.contains('is-open'))return;
 // Cancel outstanding Wiki CSS callbacks before the dock is dismissed.
 // Keeping only a DOM-connected guard is insufficient: closed content stays
 // connected but must never reappear after user navigation.
 if(activeTab==='wiki')wikiStyleViewGeneration++;
 if(activeTab==='wiki'){
  panel.inert=true;wikiOutsideCleanup?.();wikiOutsideCleanup=null;
  window.PandoraHonorView?.stopObserving?.();
 }
 panel.classList.remove('is-open');panel.removeAttribute('aria-modal');
 syncOwnerLanguageScope();
 if(backdrop)backdrop.hidden=true;
 document.body.classList.remove('studio-workbench-open');

 const old=workbenchReturnFocus;workbenchReturnFocus=null;
 newBuildPromptOpen=false;newBuildDraftName=null;
 if(old?.isConnected&&typeof old.focus==='function')old.focus({preventScroll:true});
 // The main character editor has no navigation tab; closing a dock leaves none selected.
 $('nav')?.querySelectorAll('[data-tab]').forEach(button=>button.classList.remove('active'));
 // Closing the encyclopedia must clear its deep link as well, not resurrect the dock on reload.
 cancelWikiPositionRestore();
 if(activeTab==='wiki')
  history.replaceState({...history.state,psWikiHome:false,psWikiList:null,
   psWikiPosition:null,psWikiCatalog:null,psWikiEntry:false,psWikiReturn:null},'',
   location.hash.startsWith('#wiki/')?location.pathname+location.search:location.href);
 saveView();
}
function changeTab(tab){
 cancelWikiPositionRestore();
 if(tab==='stats'){
  originActive='stats';renderOriginTabs();closeWorkbench();
  $('originPanelStats')?.scrollIntoView({block:'nearest',behavior:'smooth'});saveView();return;
 }
 if(tab==='skills'){
  closeWorkbench();
  const group=window.PandoraGameNavigation.groups.find(g=>g.id===selectedSkillGroup);
  inlineBranchId=group?.branches.find(id=>id!=='race')||'slash';
  state.branch=inlineBranchId;renderBranches();
  $('skillBranches')?.scrollIntoView({block:'nearest',behavior:'smooth'});saveView();return;
 }
 if(tab==='equipment')tab='wiki';
 if(!['character','builds','wiki'].includes(tab))return;
 if(tab==='character'){
  activeTab='character';closeWorkbench();
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab==='character'));
  $('workspace')?.scrollIntoView({block:'start',behavior:'smooth'});saveView();return;
 }
 // A previous #wiki/... bookmark must never override the user's current tab on F5.
 if(tab!=='wiki'&&location.hash.startsWith('#wiki/'))
  history.replaceState(history.state,'',location.pathname+location.search);
 const previous=activeTab;
 // Grid is an explicit choice for this visit, never a global opening default.
 // Re-rendering a locale or restoring browser history does not pass here.
 if(tab==='wiki'&&(previous!=='wiki'||!$('detailPanel')?.classList.contains('is-open'))){
  resetWikiHome();
  history.replaceState({...history.state,psWikiHome:true,psWikiList:null,
   psWikiEntry:false,psWikiPosition:null,psWikiCatalog:null},'',location.pathname+location.search);
 }
 if(previous==='builds'&&tab!=='builds'){
  newBuildPromptOpen=false;newBuildDraftName=null;
 }
 activeTab=tab;
 document.querySelectorAll('[data-tab]').forEach(btn=>{
  const active=btn.dataset.tab===tab;
  btn.classList.toggle('active',active);
  if(btn.getAttribute('role')==='tab')btn.setAttribute('aria-selected',String(active));
 });
 renderDetails();
 if(previous!==tab)$('detailContent').scrollTop=0;
 showWorkbench();saveView();
}
function itemWithOverrides(rec){
 if(!rec)return null;
 const val=override['itemslots.'+rec.id];
 // Invalid old D1 values remain stored but cannot change a playable item.
 const slots=typeof val==='string'&&/^[0-3]$/.test(val)?Number(val):rec.soulslot;
 return {...rec,name:editableValue('item.'+rec.id,rec.name),
  desc:editableValue('itemdesc.'+rec.id,rec.desc),soulslot:slots};
}
function itemDescriptionContext(record,locale=lang){
 const id=record?.id,patch=window.PandoraStudioItemOwnerEditor.ownPatch(override,id);
 const field=locale==='en'?'descEn':'desc',legacy=override['itemdesc.'+id];
 const authored=Object.hasOwn(patch,field)||
  (locale==='en'?Object.hasOwn(record||{},'descEn'):
   typeof legacy==='string'&&Boolean(legacy.trim()));
 return {itemId:id,slot:record?.slot,kind:record?.kind,authored};
}
function equippedRecord(slot){
const value=state.equipment[slot];
if(!value)return null;
const rec=catalog.live?catalog.equipment?.[String(value.id)]||null:null;return itemWithOverrides(rec);
}
function slotVisual(slot,item=state.equipment?.[slot],sourceSlot=slot){
const r=item&&equippedRecord(sourceSlot),icon=r?itemIcon(r):null; // Unknown/stale equipment ID: avoid unverified remote icon
if(!icon)return h("span",{text:slots[slot][1],class:"slot-glyph"});
const img=h("img",{class:"equipped-icon",src:icon,alt:""});
img.onerror=()=>{img.onerror=null;img.replaceWith(h("span",{text:slots[slot][1],class:"slot-glyph"}))};
return img;
}
// Warning details live outside the clipped equipment button and can be read
// beside either equipment rail without intersecting the character portrait.
let stageRailWarningPopover=null;
function hideStageRailWarning(){
 stageRailWarningPopover?.remove();
 stageRailWarningPopover=null;
}
function showStageRailWarning(badge,message){
 hideStageRailWarning();
 if(!badge?.isConnected||!message)return;
 const node=h('div',{class:'stage-rail-warning-popover',role:'tooltip',text:message});
 document.body.append(node);
 const marker=badge.getBoundingClientRect(),w=node.getBoundingClientRect().width;
 const rightSide=Boolean(badge.closest('#railRight'));
 const desiredLeft=rightSide?marker.left-w-8:marker.right+8;
 const left=Math.max(8,Math.min(desiredLeft,window.innerWidth-w-8));
 const top=Math.max(8,Math.min(marker.top,window.innerHeight-node.getBoundingClientRect().height-8));
 node.style.left=left+'px';node.style.top=top+'px';
 stageRailWarningPopover=node;
}
// One context menu for all 14 rail slots, mounted outside clipped portrait
// artwork. A right click never mutates equipment until an action is chosen.
let stageGearMenu=null,stageGearMenuAnchor=null,stageGearMenuPosition=null;
function closeStageGearMenu(restoreFocus=false){
 const anchor=stageGearMenuAnchor;
 stageGearMenu?.remove();stageGearMenu=null;stageGearMenuAnchor=null;
 stageGearMenuPosition=null;
 if(restoreFocus&&anchor?.isConnected)anchor.focus({preventScroll:true});
}
function openStageEquipmentSlot(index,view='auto',keyboard=false){
 closeStageGearMenu();
 // A slot picker is a NEW portrait-screen flow, never a child of the Book.
 // Closing the picker must return to the hero portrait, not reopen the Book.
 if(stageAttributesPage){
  stageAttributesPage=null;
  window.PandoraStageAttributes?.resetDisclosureState?.();
 }
 const visual=window.PandoraUIPlanner.visualEquipment(state.equipment,index,catalog.equipment);
 const shared=Boolean(visual.shared);
 selectedSlot=shared&&(view==='properties'||view==='souls')?visual.sourceSlot:index;
 selectedSocket=0;gearMode='equipment';
 stageSlotQuery='';stageSoulQuery='';stageSoulShown=80;
 stageSoulScrollTop=0;stageSlotShown=48;
 stageSlotView=view==='auto'?
  (shared||!state.equipment?.[index]?'choose':'details'):view;
 stageSlotPickerOpen=true;renderSlotRails();renderStagePicker(view==='choose');saveView();
 if(keyboard)focusStagePickerControl();
}
function unequipStageEquipmentSlot(index){
 const equipped=state.equipment?.[index],removed=equippedRecord(index);
 if(!equipped)return;
 const ui=window.PandoraUIPlanner,previousEquipment={...state.equipment};
 if(index===5&&ui.occupiesBodyAndLegs(equippedRecord(3))){
  delete state.equipment[3];delete state.equipment[5];
  if(state.displacedLegwear)state.equipment[5]=state.displacedLegwear;
  state.displacedLegwear=null;
 }else{
  delete state.equipment[index];
  if(index===3&&ui.occupiesBodyAndLegs(removed)){
   if(state.displacedLegwear)state.equipment[5]=state.displacedLegwear;
   state.displacedLegwear=null;
  }
 }
 window.PandoraEquipmentPlan.clearChangedEquipmentSouls(state,previousEquipment);
 stageSlotView='choose';persist();render();saveView();
}
function openStageGearMenu(index,sourceSlot,event,anchor){
 // Empty slots have one safe action: Choose item. No hidden equip mutation.
 const hasItem=Boolean(state.equipment?.[sourceSlot]);
 closeStageGearMenu();hideStageRailWarning();
 window.PandoraStageItemUI.dismissPreview();
 const equipped=state.equipment[sourceSlot],record=equippedRecord(sourceSlot);
 // Zero socket capacity has a useful explanation in the Soul tab.
 const canOpenSoulTab=Boolean(record&&window.PandoraEquipmentPlan.supportsSoulSlot(
  slotKeys[sourceSlot],record));
 const tr=(ru,en)=>lang==='en'?en:ru;
 const menu=h('div',{class:'stage-gear-context-menu',role:'menu',
  'data-gear-context-slot':String(index)});
 const menuKey=hasItem?'gearMenuEquippedAria':'gearMenuEmptyAria';
 bindOwnerInterfaceText(menu,'equipment',menuKey,
  hasItem?'Действия с надетой вещью':'Действия с пустым слотом',
  hasItem?'Equipped item actions':'Empty equipment slot actions','aria-label');
 const emptyCaption=h('strong',{text:hasItem?itemName(equipped):''});
 if(!hasItem)bindOwnerInterfaceText(emptyCaption,'equipment','gearMenuEmptyTitle',
  'Пустой слот','Empty slot');
 const title=h('div',{class:'stage-gear-context-heading'},[
  h('small',{text:gearSlotName(index)}),emptyCaption
 ]);
 menu.append(title);
 // Context order follows the primary workflow. Icons reuse the item-tab SVG factory.
 const actions=hasItem?['replace','properties','souls','remove']:['choose'];
 for(const id of actions){
  const [ru,en]=window.PandoraStageItemUI.actionLabels[id];
  const disabled=id==='souls'&&!canOpenSoulTab;
  const glyph=window.PandoraStageItemUI.actionIcon(id);
  const label=h('span',{class:'stage-gear-context-caption',
   text:equipmentCopy('context.'+id,ru,en)});
  const button=h('button',{type:'button',role:'menuitem',
   class:'stage-gear-context-action'+(id==='remove'?' is-remove':''),
   'data-gear-context-action':id,'tabindex':'-1',
   disabled,
   onclick:e=>{
    if(e.target.closest?.('[data-owner-text-field]'))return;
    closeStageGearMenu();
    if(id==='remove'){
     selectedSlot=sourceSlot;stageSlotPickerOpen=false;
     unequipStageEquipmentSlot(sourceSlot);
     focusSelectedSlot();return;
    }
    openStageEquipmentSlot(id==='replace'||id==='choose'?index:sourceSlot,
     id==='replace'||id==='choose'?'choose':id==='souls'?'souls':'details',e.detail===0);
   }
  },[h('span',{class:'stage-gear-context-icon','aria-hidden':'true'},[glyph]),label]);
  if(disabled){
   const textKey=record?'gearMenuNoSoulSlots':'gearMenuMissingItem';
   bindOwnerInterfaceText(button,'equipment',textKey,
    record?'Этот тип вещи не поддерживает слоты душ.':'Сведения о предмете недоступны.',
    record?'This item type has no Soul sockets.':'Item data unavailable.','title');
  }
  const wrap=h('div',{class:'stage-gear-context-row'},[button]);
  if(adminEditing&&adminToken)equipmentCopyLabel(label,'context.'+id,ru,en);
  menu.append(wrap);
 }
 document.body.append(menu);stageGearMenu=menu;stageGearMenuAnchor=anchor;
 const rect=menu.getBoundingClientRect(),box=anchor.getBoundingClientRect();
  // Ignore scroll in unrelated panels if the anchored slot did not move.
  stageGearMenuPosition={left:box.left,top:box.top,right:box.right,bottom:box.bottom};
 const x=Number.isFinite(event?.clientX)&&event.clientX>0?event.clientX:box.right;
 const y=Number.isFinite(event?.clientY)&&event.clientY>0?event.clientY:box.bottom;
 menu.style.left=Math.max(8,Math.min(x,window.innerWidth-rect.width-8))+'px';
 menu.style.top=Math.max(8,Math.min(y,window.innerHeight-rect.height-8))+'px';
 menu.querySelector('[role="menuitem"]:not(:disabled)')?.focus({preventScroll:true});
}
document.addEventListener('pointerdown',event=>{
 if(stageGearMenu&&!stageGearMenu.contains(event.target))closeStageGearMenu();
},true);
document.addEventListener('contextmenu',event=>{
 if(stageGearMenu&&!event.target.closest?.('.equipment-slot.equipped')&&
  !stageGearMenu.contains(event.target))closeStageGearMenu();
},true);
document.addEventListener('scroll',()=>{
  if(!stageGearMenu)return;
  const anchor=stageGearMenuAnchor,initial=stageGearMenuPosition;
  if(!anchor?.isConnected||!initial){closeStageGearMenu();return}
  const current=anchor.getBoundingClientRect();
  // The capture phase also receives scroll from unrelated lists and panels.
  // Do not dismiss a menu without an actual positional change of its owner.
  if(['left','top','right','bottom'].some(key=>
   Math.abs(current[key]-initial[key])>1))closeStageGearMenu();
 },true);
window.addEventListener('resize',()=>closeStageGearMenu());
window.addEventListener('blur',()=>closeStageGearMenu());
document.addEventListener('keydown',event=>{
 if(!stageGearMenu||!stageGearMenu.contains(event.target))return;
 if(event.target.closest?.('[data-owner-text-field]'))return;
 if(event.key==='Escape'){
  event.preventDefault();event.stopImmediatePropagation();
  closeStageGearMenu(true);return;
 }
 if(event.key==='Tab'){closeStageGearMenu();return}
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
 const choices=[...stageGearMenu.querySelectorAll('[role="menuitem"]:not(:disabled)')];
 if(!choices.length)return;
 event.preventDefault();event.stopPropagation();
 const at=choices.indexOf(document.activeElement);
 const next=event.key==='Home'?0:event.key==='End'?choices.length-1:
  (at+(event.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
 choices[next].focus({preventScroll:true});
},true);
function renderSlotRails(){
 closeStageGearMenu();hideStageRailWarning();
 window.PandoraStageItemUI.dismissPreview();
 const plan=window.PandoraEquipmentPlan,ui=window.PandoraUIPlanner;
 for(const[id,indexes]of[['railLeft',[0,2,3,4,5,6]],['railRight',[1,7,8,9,10,11,12,13]]]){
  const container=$(id);container.replaceChildren();
  for(const i of indexes){
   const visual=ui.visualEquipment(state.equipment,i,catalog.equipment),
    item=visual.item,source=item&&equippedRecord(visual.sourceSlot),shared=visual.shared;
   const sourceSlot=visual.sourceSlot,key=slotKeys[sourceSlot],
    cap=shared?0:plan.equippedSocketCapacity(state,sourceSlot,item,source);
   const report=shared?{count:0,excess:0}:plan.socketReport(state.souls?.[i],cap);
   const level=plan.canRefine(key)?plan.refinementValue(state.refinements,sourceSlot,item):0;
   const issue=source?equipmentIssue(source,sourceSlot):[];
   const tooltip=gearSlotName(i)+' · '+
    (item?itemName(item):(lang==='en'?'Empty':'Пусто'))+
    (shared?(lang==='en'?' · Occupied by armor (one piece uses two slots)':
     ' · Занято бронёй (одна вещь на два слота)'):'')+
    (!shared&&item&&plan.canSocket(slotKeys[i],source,cap)?
     (lang==='en'?' · Souls ':' · души ')+Math.min(report.count,cap)+'/'+cap:'')+
    (!shared&&level?(lang==='en'?' · planned refinement +':' · план заточки +')+level:'')+
    (issue.length?(lang==='en'?' · Inactive: ':' · Не действует: ')+
     issue.map(gearIssueLabel).join(', '):'');
   const button=h('button',{class:'equipment-slot'+(item?' equipped':'')+(shared?' shared-outfit':'')+
    (selectedSlot===i?' selected':'')+(report.excess?' socket-conflict':'')+(issue.length?' unavailable':''),
    'data-slot-index':String(i),'aria-expanded':String(stageSlotPickerOpen&&selectedSlot===i),'aria-controls':'stagePicker',
    'aria-label':tooltip,
    'aria-haspopup':'menu','aria-keyshortcuts':'Shift+F10',
    onclick:event=>openStageEquipmentSlot(i,'auto',event?.detail===0),
    oncontextmenu:event=>{
     event.preventDefault();
     openStageGearMenu(i,sourceSlot,event,button);
    },
    onkeydown:event=>{
     if(!(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'))return;
     event.preventDefault();event.stopPropagation();
     openStageGearMenu(i,sourceSlot,event,button);
    }});
   button.append(slotVisual(i,item,sourceSlot),h('small',{text:item?itemName(item):gearSlotName(i)}));
   if(shared)button.append(h('span',{class:'stage-shared-mark',text:'🔒',
    'aria-hidden':'true',title:'',
    'data-shared-slots':'armor+pants'}));
   if(!shared&&item&&plan.canSocket(slotKeys[i],source,cap))
    button.append(h('span',{class:'stage-sockets',text:Math.min(report.count,cap)+'/'+cap}));
   if(!shared&&item&&level>0)button.append(h('span',{class:'stage-enhance',text:'+'+level}));
   if(source){
    const equippedGem=window.PandoraEnchantModel.normalizeForSlot(key,
     state.gems?.[plan.refinementKey(sourceSlot,item)]);
    const socketed=plan.asSocketArray(state.souls?.[sourceSlot]).slice(0,cap??0)
     .filter(Boolean).map(s=>catalog.souls?.[String(s.id)]||(s.name?s:null)).filter(Boolean);
    window.PandoraStageItemUI.attachPreview(button,source,
     (rec,kind)=>itemIcon(rec,kind==='soul'?'souls':'items'),
     'item',{slot:key,refinement:level,gem:equippedGem,souls:socketed,
      capacity:cap,tables:gameTables,equipped:true,issue});
    // Conditional fire effects remain in Properties; the rail badge was
    // redundant and looked like an unexplained enhancement/socket control.
   }
   if(!shared&&(report.excess>0||issue.length)){
    const reasons=[];
    if(issue.length)reasons.push((lang==='en'?'Item inactive: ':'Предмет не действует: ')+
     issue.map(gearIssueLabel).join('; ')+'.');
    if(report.excess>0)reasons.push(lang==='en'?
     'Not enough Soul slots: '+report.count+' saved, '+
      (cap===null?'unknown':cap)+' available. Extra Souls are kept but inactive.':
     'Слотов душ недостаточно: сохранено '+report.count+
      ', доступно '+(cap===null?'неизвестно':cap)+
      '. Лишние души сохранены, но не действуют.');
    const message=reasons.join(' ');
    const badge=h('span',{class:'stage-conflict',text:'!','aria-label':message,
     'data-issue-tooltip':message,role:'img',
     onpointerenter:event=>{event?.stopPropagation?.();
      window.PandoraStageItemUI.dismissPreview();showStageRailWarning(badge,message)},
     onpointerleave:hideStageRailWarning});
    button.append(badge);
   }
   container.append(button);
  }
 }
}
let heroBookLoadGeneration=0;
let heroBookOpenerId='hero';
function focusHeroBookOpener(){
 const opener=$(heroBookOpenerId);
 (opener&&!opener.hidden?opener:$('hero'))?.focus({preventScroll:true});
}
// Transparent tooling only. The live portrait and its caption remain the two
// accessible controls. Reuse this same border for the turning cover.
function mountBookCover(hero){
 const frame=hero?.closest('.portrait-frame');
 if(!frame||frame.querySelector('.chronicle-cover'))return;
 const cover=document.createElement('canvas'),c=cover.getContext('2d');
 if(!c||!window.Path2D)return;
 cover.className='chronicle-cover';cover.setAttribute('aria-hidden','true');
 const w=574,h=573;
 cover.width=2*w;cover.height=2*h;c.scale(2,2);
 function ramp(x,y,u,v,colors){
  const g=c.createLinearGradient(x,y,u,v);
  colors.forEach((value,i)=>g.addColorStop(i/(colors.length-1),value));
  return g;
 }
 function fill(x,y,width,height,paint){
  c.fillStyle=paint;c.fillRect(x,y,width,height);
 }
 function mark(d,color,width,paint){
  const path=new Path2D(d);
  if(paint){c.fillStyle=paint;c.fill(path)}
  c.strokeStyle=color;c.lineWidth=width;c.stroke(path);
 }
 fill(0,0,w,h,ramp(0,0,w,h,['#553820','#392619','#21180f','#392619']));
 c.clearRect(22,22,w-44,h-44);
 fill(0,0,20,h,ramp(0,0,20,0,['#21180f','#553820','#392619','#281b12','#110e0b','#62452e']));
 fill(w-6,1,6,h-2,ramp(w-6,0,w,0,['#21180f','#a47d4b','#4e3723','#90704b','#2d1f13','#a78050']));
 for(const y of [60,225,349,510]){
  fill(0,y,20,5,ramp(0,y,0,y+5,['#21180f','#a47d4b','#553820','#392619','#21180f']));
  fill(1,y+1,18,.5,'#c69755aa');
 }
 const foil=ramp(0,0,w,h,['#a47d4b','#bf965d','#a47d4b','#684a2c','#c89f65','#7c592f']);
 for(const [d,color] of [[2,'#69503277'],[16,'#b5875266'],[18,'#976e3e7d'],[20,foil],[22,'#130d07']]){
  c.setLineDash(d===16?[2,3]:[]);
  c.strokeStyle=color;c.lineWidth=d===22?2:.9;c.strokeRect(d,d,w-2*d,h-2*d);
 }
 for(const [x,y,a,b] of [[0,0,1,1],[w,0,-1,1],[0,h,1,-1],[w,h,-1,-1]]){
  c.save();c.translate(x,y);c.scale(1.22*a,1.22*b);
  const plate=ramp(3,3,32,31,['#3b291c','#815e37','#39291c','#1b140e','#553b23']);
  const line=ramp(3,0,44,52,['#dab579','#966c3c','#e4bc77','#7c562d']);
  mark('M3 64V3H64L52 9H34Q30 11 30 17Q17 18 17 30Q11 30 9 34V52Z','#100b07',1.2,plate);
  mark('M4 59V4H59 M7 51V33Q8 29 15 28Q15 16 28 15Q29 9 33 7H51M11 23Q12 11 23 11',line,1);
  mark('M9 19Q20 4 25 10Q15 10 13 16Q11 22 17 22Q19 19 15 18M10 12L9 8 13 9Z','#d4aa6d',.85,'#5e3b1a');
  c.restore();
 }
 c.translate(w,286);c.scale(1.55,1.55);
 mark('M0-10H-16L-25 0-16 10H0Z','#bd965e',.95,ramp(0,-10,0,10,['#7b5736','#382416','#2a1a0f','#664526']));
 mark('M-16 0l4-4 4 4-4 4Z','#d1ac76',1,'#21180f');
 frame.append(cover);
}

function drawBookFront(fc,{frame,caption,title,hero,closedWidth,H,imageH,grad}){
 const cover=frame.querySelector('.chronicle-cover'),inner=cover?1-44/574:1;
 const scale=Math.min(closedWidth/hero.naturalWidth,imageH/hero.naturalHeight)*inner;
 const width=hero.naturalWidth*scale,height=hero.naturalHeight*scale;
 fc.fillStyle='#1e170f';fc.fillRect(0,0,closedWidth,H);
 fc.drawImage(hero,(closedWidth-width)/2,(imageH-height)/2,width,height);
 if(cover)fc.drawImage(cover,0,0,closedWidth,imageH);
 const style=window.getComputedStyle(caption);
 fc.fillStyle=grad(fc,0,imageH,0,H,[[0,'#3d2c1e'],[1,'#251b13']]);
 fc.fillRect(0,imageH,closedWidth,H-imageH);
 fc.fillStyle=style.borderTopColor;fc.fillRect(0,imageH,closedWidth,1);
 fc.fillStyle=style.color;fc.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
 fc.textAlign='center';fc.fillText(title,closedWidth/2,H-6,closedWidth-20);
}
// While the first lazy module parses and lays out the summary, the browser
// can move the cover without waiting for JS. At 35% the curved sheet starts:
// hand back to the same projection at exactly the same angle and inset.
function startBookCover({frame,rails,lid,glint,pose,W,unit,duration}){
 if(!frame.animate||!window.CSS?.supports('translate','1px'))return;
 const animations=[],edge=document.createElement('i'),rim=document.createElement('i'),spine=document.createElement('i');
 edge.className='stage-book-edge';edge.setAttribute('aria-hidden','true');edge.append(rim);
 spine.className='stage-book-spine';spine.setAttribute('aria-hidden','true');
 spine.style.left=-18*unit+'px';spine.style.width=53*unit+'px';
 edge.style.width=W*.25+'px';
 rim.style.width=13*unit+'px';
 function stop(){
  for(const a of animations)a.cancel();
  edge.remove();spine.remove();
 }
 try{
  frame.insertBefore(edge,lid);frame.insertBefore(spine,lid);
  const frames=Array.from({length:25},(_,i)=>pose(.35*i/24));
  const run=(node,make)=>{
   const animation=node.animate(frames.map(make),{duration:.35*duration,fill:'both'});
   animations.push(animation);
   return animation;
  };
  const rotation=run(lid,f=>({transform:f.transform}));
  run(glint,f=>({opacity:f.light}));
  run(rim,f=>({opacity:f.light}));
  run(spine,f=>({opacity:f.spine}));
  run(frame,f=>({clipPath:'inset(0px '+f.inset+'px)'}));
  for(const rail of rails)run(rail,f=>({translate:(rail.id==='railLeft'?f.inset:-f.inset)+'px'}));
  run(edge,f=>({transform:'translateX('+(f.inset+f.end)+'px) scaleX('+f.depth+')'}));
  return {stop,progress:()=>rotation.playState==='running'?
   Math.min(.35,rotation.currentTime/duration):.35};
 }catch{stop()}
}
// Preparing ICU can take a full frame on a cold browser. Reuse just the
// formatter, never the character's numbers or owner-authored text.
const bookFormats=new Map();
function bookMetricFormat(){
 const locale=document.documentElement.lang==='en'?'en-US':'ru-RU';
 if(!bookFormats.has(locale))bookFormats.set(locale,new Intl.NumberFormat(locale,{maximumFractionDigits:2}));
 return bookFormats.get(locale);
}
function bookIdentity(){
 const job=state.job==null?'':$('jobTitle')?.textContent;
 const race=state.race==null?'':$('raceTitle')?.textContent;
 const level=lang==='en'?'Level '+state.level:state.level+'-й уровень';
 return {job,race,level};
}
function turnHeroBook(closing=false,progress){
 const {job,race,level}=bookIdentity();
 try{
  window.PandoraHeroBookLoader?.playBinding?.($('hero'),$('portraitBookOpen'),
   [job,race,level].filter(Boolean).join('  ·  '),closing,progress);
 }catch{window.PandoraHeroBookLoader?.stopBinding?.()}
}
function closeHeroBook(){
 const progress=window.PandoraHeroBookLoader?.stopBinding?.();
 const loaded=Boolean($('stageAttributes')?.querySelector('.stage-book-page'));
 stageAttributesPage=null;
 window.PandoraStageAttributes?.resetDisclosureState?.();
 renderStageAttributes();saveView();
 if(loaded)turnHeroBook(true,progress);
 focusHeroBookOpener();
}
// The profile follows the same live image, class, locale and level as the
// workspace. Never rebuild navigation, setting controls or inline editors here.
function renderBookProfile(target){
 const head=target.querySelector('.stage-attribute-head');
 if(!head)return;
 let profile=head.querySelector('.chronicle-profile');
 if(!profile){
  const flourish=()=>h('span',{class:'chronicle-flourish','aria-hidden':'true'},[
   window.PandoraStudioIcons?.create('book',{
    paths:['M4.5 3h15v18h-15a1.5 1.5 0 0 1 0-3h15M4.5 3a1.5 1.5 0 0 0-1.5 1.5v15',
     'M12 3v8l2-2 2 2V3M7 8h2M7 13h8']})
  ]);
  profile=h('div',{class:'chronicle-profile'},[
   h('div',{class:'chronicle-medallion'},[flourish(),
    h('span',{class:'chronicle-oval'},[h('img',{alt:''})]),flourish()]),
   h('div',{class:'chronicle-job'}),h('div',{class:'chronicle-origin'}),
   h('div',{class:'chronicle-contents'})
  ]);
  head.append(profile);
 }
 const {job,race,level}=bookIdentity(),img=profile.querySelector('img');
 const src=$('hero').getAttribute('src');
 if(src&&img.getAttribute('src')!==src)img.src=src;
 profile.classList.toggle('no-race',!race);
 const update=(selector,value)=>{
  const el=profile.querySelector(selector);
  if(el.textContent!==value)el.textContent=value;
 };
 update('.chronicle-job',job||race||$('raceTitle').textContent);
 update('.chronicle-origin',[job&&race,level].filter(Boolean).join(' · '));
 update('.chronicle-contents',lang==='en'?'Contents':'Оглавление');
}
// Build the skill cards only for chapters that display them. The summary
// still computes the complete, live character modifiers on every refresh.
function bookSkillOptions(cls,skillMap,branchMasteries,equippedWeapon,equippedShield){
 const keys={combatLunge:'lunge',combatWarCry:'warCry',
  combatRage:'raging',combatDefender:'defender',
  combatConcentration:'concentration'};
 const combatSkillCatalog=window.PandoraOSCalculator;
 const selectedCombat=Object.fromEntries(Object.keys(keys).map(k=>[k,true]));
 const remakedBuffRows=window.PandoraRemakedBuffs?.choices({
  skills:skillMap,englishSkills:officialEnglish?.skills||{},
  classCatalog:catalog.classes||{},
  jobKey:cls,level:state.level,weapon:equippedWeapon,branchMasteries,
  branchCaps:catalog.classes?.[cls]?.branchCaps||{},
  branchLabels:catalog.meta?.branchLabels||{},
  englishBranches:officialEnglish?.branches||{},
  selected:state.attributeBuffs?.remakedSkillIds||[]})||[];
 const bookEn=lang==='en';
 // Exact literal-only source match; class/skill/number reasons stay unedited.
 const buffReasonCopyKey=reason=>window.PandoraStageAttributes?.buffStatusCopyRows
  ?.find(row=>row[bookEn?2:1]===reason)?.[0]||null;
 const levelReason=n=>bookEn?'Available at level '+n:'Откроется на '+n+' уровне';
 const missingCombatMasteryParts=ability=>{
  const req=ability?.reqs?.find(req=>(branchMasteries[req.branch]??0)<req.amount);
  if(!req)return null;
  const branchName=(bookEn?officialEnglish?.branches?.[req.branch]:
   catalog.meta?.branchLabels?.[req.branch])||
   catalog.meta?.branchLabels?.[req.branch]||req.branch;
  return {kind:'mastery',amount:req.amount,branchName};
 };
 const missingCombatMastery=ability=>{
  const req=missingCombatMasteryParts(ability);
  return req?(bookEn?'Requires '+req.amount+' '+req.branchName+' mastery':
   'Требуется мастерство «'+req.branchName+'»: '+req.amount):null;
 };
 // The original game requirement is the classifier. D1 receives only
 // bilingual words, never class names, branch names or numeric thresholds.
 const buffRequirementParts=(ability,reason)=>{
  if(!ability||!reason||!ability.classes?.[cls])return null;
  if(state.level<Number(ability.charLevel||0))
   return reason===levelReason(ability.charLevel)?
    {kind:'level',amount:ability.charLevel}:null;
  const parts=missingCombatMasteryParts(ability);
  return parts&&reason===missingCombatMastery(ability)?parts:null;
 };
 const unavailableReason=(ability,hasMastery=true)=>{
  if(!ability)return bookEn?'Skill missing from catalog':'Умение отсутствует в каталоге';
  if(!ability.classes?.[cls])return bookEn?'Unavailable to this class':'Недоступно для этой профессии';
  if(state.level<Number(ability.charLevel||0))return levelReason(ability.charLevel);
  return hasMastery?missingCombatMastery(ability):null;
 };
 const availableSkills=combatSkillCatalog.activeCombatSkills({
  selected:selectedCombat,jobKey:cls,level:state.level,weapon:equippedWeapon,branchMasteries,
  hasShield:equippedShield?.slot==='shield',skillCatalog:skillMap,classCatalog:catalog.classes||{}
 });
 const availability={},combatSkillCards={};
 const signedBuffNumber=n=>n>0?'+'+n:String(n);
 for(const [setting,name] of Object.entries(keys)){
  const id=combatSkillCatalog.combatSkillIds[name];
  const ability=skillMap[String(id)];
  availability[setting]=availableSkills[name]===true;
  const source=combatSkillCatalog.combatSkillSource(skillMap,name,catalog.classes||{});
  const eff=source?.effects||{};
  const summary=name==='concentration'?signedBuffNumber(eff.EP_TOHIT_CONST??0)+
    (bookEn?' accuracy':' к точности'):
   name==='lunge'?signedBuffNumber(eff.EP_ATTACKINTERVAL_SCALE??0)+
    (bookEn?' attack speed':' к скорости атаки'):
   name==='warCry'?signedBuffNumber(eff.EP_DAMAGERATE_CONST??0)+
    (bookEn?' attack · ':' атаки · ')+
    signedBuffNumber(eff.EP_DAMAGERATE_SCALE??0)+'% '+(bookEn?'attack':'атаки'):
   signedBuffNumber(eff.EP_DAMAGERATE_SCALE??0)+'% '+(bookEn?'attack':'атаки')+' · '+
    signedBuffNumber(eff.EP_ARMORCLASS_SCALE??0)+'% '+(bookEn?'defense':'защиты');
  // The receiving hero does not need to learn the external War Cry.
  const reason=name==='warCry'?(availability[setting]?null:
   (bookEn?'This skill is unavailable':'Умение недоступно')):unavailableReason(ability)||
   (name==='defender'&&equippedShield?.slot!=='shield'?
    (bookEn?'Equip a shield':'Необходимо экипировать щит'):
   name==='lunge'&&Array.isArray(ability?.weaponUse)&&ability.weaponUse.length&&
    !ability.weaponUse.includes(equippedWeapon?.kind??'BARE_HAND')?
    (bookEn?'Unavailable with current weapon':'Недоступно с выбранным оружием'):null);
  combatSkillCards[setting]=ability||name==='warCry'?{
   id,name:ability?.name||'#'+id,
   nameEn:officialEnglish?.skills?.[String(id)]?.n||ability?.name||'#'+id,
   desc:ability?.desc,
   descEn:officialEnglish?.skills?.[String(id)]?.d||ability?.desc,
   level:ability?.charLevel,summary:name==='warCry'&&!source?null:summary,reason,
   reasonCopyKey:buffReasonCopyKey(reason),
   reasonParts:name==='warCry'?null:buffRequirementParts(ability,reason),
   icon:ability?skillIcon(ability.branch,0,ability):null
  }:null;
 }
 const supportKeys={combatWindAssist:'windAssist',combatWindBlessing:'windBlessing'};
 const supportAvailable=combatSkillCatalog.supportSkillAvailability({
  selected:Object.fromEntries(Object.keys(supportKeys).map(k=>[k,true])),
  skillCatalog:skillMap,classCatalog:catalog.classes||{},jobKey:cls,level:state.level,branchMasteries
 });
 for(const [setting,kind] of Object.entries(supportKeys)){
  const id=combatSkillCatalog.supportSkillIds[kind],ability=skillMap[String(id)];
  const source=combatSkillCatalog.supportSkillSource(skillMap,kind,catalog.classes||{});
  const effects=source?.values||{};
  availability[setting]=supportAvailable[kind]===true;
  const summary=!source?null:kind==='windAssist'?
   signedBuffNumber(effects.EP_AVOIDANCE_CONST??0)+(bookEn?' evasion and ':' уклонения и ')+
    signedBuffNumber(effects.EP_AVOIDANCE_SCALE??0)+'% '+(bookEn?'of base evasion':'от базы'):
   signedBuffNumber(effects.EP_MOVESPEED_SCALE??0)+
    (bookEn?' movement speed':' к скорости передвижения');
  // Party buffs are externally cast; never show the caster's class or
  // level requirements as a restriction on this receiving hero.
  const reason=availability[setting]?null:
   (bookEn?'This skill is unavailable':'Умение недоступно');
  combatSkillCards[setting]={
   id,name:ability?.name||'#'+id,
   nameEn:officialEnglish?.skills?.[String(id)]?.n||ability?.name||'#'+id,
   desc:ability?.desc,
   descEn:officialEnglish?.skills?.[String(id)]?.d||ability?.desc,
   level:ability?.charLevel,summary,reason,
   reasonCopyKey:buffReasonCopyKey(reason),
   icon:ability?skillIcon(ability.branch,0,ability):null
  };
 }
 const nextMagicConcentrationPreview=
  window.PandoraOSCalculator?.nextMagicConcentrationPreview({
   skillCatalog:skillMap,classes:catalog.classes||{},jobKey:cls,
   level:state.level,masteries:branchMasteries,
   branchCaps:catalog.classes?.[cls]?.branchCaps||{}
  })||null;
 return {availability,combatSkillCards,remakedBuffRows,nextMagicConcentrationPreview,
  resistanceSkillChoices:window.PandoraOSCalculator.resistanceSkillChoices(skillMap)
   .map(row=>({...row,nameEn:officialEnglish?.skills?.[String(row.id)]?.n||row.name})),
 };
}
function renderStageAttributes(calculated=undefined,liveRefresh=false){
 const root=$('stageAttributes');if(!root)return;
 const focusBefore=document.activeElement;
 const bookHadFocus=root.contains(focusBefore)||focusBefore===$('hero')||
  focusBefore===$('portraitBookOpen');
 const show=Boolean(stageAttributesPage)&&!stageSlotPickerOpen;
 const priorPage=root.querySelector('.stage-book-page')?.dataset.bookVisible||null;
 const priorScroll=root.querySelector('.stage-book-page')?.scrollTop||0;
 const activeControl=root.contains(document.activeElement)?
  document.activeElement?.getAttribute?.('data-book-setting'):null;
 root.hidden=!show;root.closest('.portrait-frame').classList.toggle('attributes',show);
 $('stageAttributeToggle')?.setAttribute('aria-pressed',String(Boolean(stageAttributesPage)));
 $('stageAttributeToggle')?.setAttribute('aria-expanded',String(show));
 if($('stageAttributeToggle'))$('stageAttributeToggle').textContent=stageAttributesPage?'↩ Образ героя':'📖 Результаты';
 $('stageBuffToggle')?.setAttribute('aria-pressed',String(stageAttributesPage==='buffs'));
 $('stageBuffToggle')?.setAttribute('aria-expanded',String(stageAttributesPage==='buffs'&&show));
 $('hero')?.setAttribute('aria-expanded',String(show));
 const opener=$('portraitBookOpen');
 if(opener){
  const editingCaption=opener.nextElementSibling?.classList.contains('ui-content-edit-host');
  opener.hidden=show||stageSlotPickerOpen||Boolean(editingCaption);
  opener.setAttribute('aria-expanded',String(show));
 }
 if(!show||stageAttributesPage!=='summary')window.PandoraHeroBookLoader?.stopBinding?.();
 if(!show){heroBookLoadGeneration++;return;}
 if(!window.PandoraHeroBookLoader?.ready?.()){
  const generation=++heroBookLoadGeneration;
  const isCurrent=()=>generation===heroBookLoadGeneration&&
   Boolean(stageAttributesPage)&&!stageSlotPickerOpen&&root.isConnected;
  const status=h('p',{class:'muted',role:'status','aria-live':'polite',
   text:lang==='en'?'Loading Hero Book…':'Загружаем Книгу героя…'});
  const close=h('button',{type:'button',class:'button-action',
   text:lang==='en'?'Return to portrait':'Вернуть портрет',
   onclick:()=>{
    stageAttributesPage=null;renderStageAttributes();saveView();
    focusHeroBookOpener();
   }});
  const request=(restoreFocus=bookHadFocus)=>{
   root.replaceChildren(status,close);
   if(restoreFocus)close.focus({preventScroll:true});
   void Promise.resolve().then(()=>{
    const loader=window.PandoraHeroBookLoader;
    if(!loader?.ensure)throw Error('Hero Book loader unavailable');
    return loader.ensure();
   }).then(()=>{
    if(!isCurrent())return;
    // The current character/state wins over values captured before loading.
    renderStageAttributes();
   },error=>{
    if(!isCurrent())return;
    console.warn('Hero Book module unavailable',error);
    const message=h('p',{class:'item-incompatible',role:'alert',
     text:lang==='en'?'Could not load Hero Book. Try again.':
      'Не удалось загрузить Книгу героя. Попробуйте ещё раз.'});
    const retry=h('button',{type:'button',class:'button-action',
     text:lang==='en'?'Retry Hero Book':'Повторить загрузку Книги героя'});
    retry.onclick=()=>{if(isCurrent()){retry.disabled=true;request(true)}};
    const restoreFocus=root.contains(document.activeElement);
    const keepCloseFocus=document.activeElement===close;
    root.replaceChildren(message,retry,close);
    if(restoreFocus)(keepCloseFocus?close:retry).focus({preventScroll:true});
   });
  };
  request();return;
 }
 const plan=window.PandoraEquipmentPlan;
 const items=stageAttributesPage!=='attack'?[]:Object.entries(state.equipment||{}).filter(([slot,entry])=>
  entry&&window.PandoraEquipmentPlan.matchesEquipmentSlot(Number(slot),
   catalog.equipment?.[String(entry.id)],slotKeys)).map(([slot,entry])=>{
  const rec=itemWithOverrides(catalog.equipment?.[String(entry.id)]);
  return {record:rec,issue:equipmentIssue(rec,Number(slot)),
   refinement:plan.refinementValue(state.refinements,Number(slot),entry),
    gem:window.PandoraEnchantModel.normalizeForSlot(rec.slot,
     state.gems?.[plan.refinementKey(Number(slot),entry)]),
    souls:plan.asSocketArray(state.souls?.[slot])
     .slice(0,plan.equippedSocketCapacity(state,Number(slot),entry,rec)??0)
     .map(s=>s&&catalog.souls?.[String(s.id)])
     .filter(s=>s&&plan.validSoul(s,slotKeys[Number(slot)]))};
 });
 const cls=jobKeys[state.job],skillMap=catalog.skills||{};
 const jobBase=catalog.classes?.[cls]?.baseClass||cls;
 const innate=gameTables?.jobInit?.[jobBase]?.branches||{};
 const shieldCandidate=state.equipment?.[1]&&
  catalog.equipment?.[String(state.equipment[1].id)];
 const equippedShield=shieldCandidate&&!equipmentIssue(shieldCandidate,1).length?
  shieldCandidate:null;
 const weaponCandidate=state.equipment?.[0]&&
  catalog.equipment?.[String(state.equipment[0].id)];
 const equippedWeapon=weaponCandidate&&!equipmentIssue(weaponCandidate,0).length?
  weaponCandidate:null;
 const branchMasteries=trainedBranchMasteries(innate);
 // The Hero Book only shows current-character skill effects.
 // Monster targeting belongs outside the Book and is not fetched here.
 const bookModifiers=calculated===undefined?previewBaseStats():calculated;
 window.PandoraStageAttributes.render(root,{
  page:stageAttributesPage,items,liveRefresh,
  summaryFormat:stageAttributesPage==='summary'?bookMetricFormat():null,
  skillIconForId:id=>{
   const record=skillMap[String(id)];
   return record?skillIcon(record.branch,id,record):null;
  },
  modifiers:bookModifiers,
  icon:rec=>itemIcon(rec),
  buffs:state.attributeBuffs||{},vitalsBuffs:state.vitalsBuffs||{},
  ...((stageAttributesPage==='buffs'||stageAttributesPage==='effects')?
   bookSkillOptions(cls,skillMap,branchMasteries,equippedWeapon,equippedShield):{}),
  heroJobKey:cls,heroLevel:state.level,heroMasteries:branchMasteries,
  heroBranchCaps:catalog.classes?.[cls]?.branchCaps||{},
  heroWeaponKind:equippedWeapon?.kind||'BARE_HAND',
  heroHasShield:Boolean(equippedShield),
  honorTitles:window.PandoraOSCalculator.honorTitles,
  gameTerms:{skills:skillMap,englishSkills:officialEnglish?.skills||{},
   items:catalogSource?.items||{},englishItems:officialEnglish?.items||{},
   souls:catalogSource?.souls||{},englishSouls:officialEnglish?.souls||{},
   branchLabels:catalog.meta?.branchLabels||{},
   englishBranches:officialEnglish?.branches||{},
   classes:catalog.classes||{},englishClasses:officialEnglish?.classes||{}},
  itemById:id=>catalogSource?.items?.[String(id)]||null,
  onItem:id=>openWiki('item',String(id)),
  onSkill:id=>openWiki('skill',String(id)),
  copy:override,canEdit:Boolean(adminEditing&&adminToken),
  onTextEdit:(node,key,field,initial)=>editWikiValue(node,initial,{
   type:field==='hintRu'||field==='hintEn'?'textarea':'text',
   onCommit:value=>saveGuidePatch('book.'+key,{[field]:value}),
   // Refresh only after the editor restores its label, including cancellation
   // and unchanged text. Apply any deferred status without replacing controls
   // or interrupting a pending draft or save request.
   onFinished:()=>{if(stageAttributesPage&&!stageSlotPickerOpen)renderStageAttributes(undefined,true)}
  }),
  onHonor:()=>openWiki('honor','overview'),
  onBuff:(key,value)=>setAttributeBuff(key,value),
  onVital:(key,value)=>setVitalsEnhancement(key,value),
  onClose:closeHeroBook,
  onPage:name=>{
   // An owner caption click may finish after the reader focuses another
   // label. Re-selecting this same chapter must not replace that focus target.
   if(stageAttributesPage===name||
    !window.PandoraStageAttributes.bookPages.some(([id])=>id===name))return;
   stageAttributesPage=name;renderStageAttributes();saveView();
  }
 });
 renderBookProfile(root);
 // The Hero Book has the same single inline D1 editor as other authored
 // UI copy. Bind after rendering, without remounting a character or book tab.
 if(adminEditing&&adminToken)bindAccountCopyEditors(root);
 if(priorPage===stageAttributesPage){
  const scroll=root.querySelector('.stage-book-page');
  if(scroll)scroll.scrollTop=priorScroll;
  if(activeControl)root.querySelector('[data-book-setting="'+activeControl+'"]')
   ?.focus({preventScroll:true});
 }else if(bookHadFocus){
  root.querySelector('[role="tab"][aria-selected="true"]')?.focus({preventScroll:true});
 }
}
// The Hero Book is a live calculation, not a snapshot captured on open.
// Live refresh also retains native targets while an external number commits.
// Page, language and owner copy transitions use the ordinary render path.
function refreshOpenHeroBook(calculated=undefined,liveRefresh=false){
 if(stageAttributesPage&&!stageSlotPickerOpen)renderStageAttributes(calculated,liveRefresh);
}
function focusSelectedSlot(){
 document.querySelector('.equipment-rail .equipment-slot[data-slot-index="'+selectedSlot+'"]')?.focus({preventScroll:true});
}
// Keyboard activation replaces the rail or mode button. Focus its actual
// replacement, not a detached control; ordinary touch auto-open stays inert
// with respect to the search input (no unexpected soft keyboard).
function focusStagePickerControl(){
 const root=$('stagePicker');
 if(!root||root.hidden||root.closest('[inert]'))return;
 const control=stageSlotView==='choose'?
  root.querySelector('.stage-picker-search-row input[type="search"]'):
  root.querySelector('[data-stage-tab="'+stageSlotView+'"]:not(:disabled)');
 const target=control||root.querySelector('.stage-picker-head>button:last-child:not(:disabled)');
 if(!target||target.disabled||!target.isConnected)return;
 target.focus({preventScroll:true});
 if(document.activeElement===target)
  target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
}
function closeStagePicker(focusSlot=true){
 if(!stageSlotPickerOpen)return;
 stageSlotPickerOpen=false;renderSlotRails();renderStagePicker();saveView();
 if(focusSlot)focusSelectedSlot();
}
// A compact, shared way to fill neighbouring slots. It never equips anything:
 // selecting a slot only opens its verified, slot-compatible catalog.
function appendStageSlotNavigation(root){
 const head=root.querySelector('.stage-picker-head');
 if(!head)return;
 const nav=h('div',{class:'stage-picker-slot-navigation',role:'group'});
 bindOwnerInterfaceText(nav,'equipment','pickerNavGroup',
  'Переход между слотами','Switch equipment slots','aria-label');
 for(const [direction,glyph] of [[-1,'‹'],[1,'›']]){
  const next=(selectedSlot+direction+slots.length)%slots.length;
  const key=direction<0?'pickerPreviousSlot':'pickerNextSlot';
  const ru=direction<0?'Предыдущий слот:':'Следующий слот:';
  const en=direction<0?'Previous slot:':'Next slot:';
  const button=h('button',{type:'button',class:'stage-picker-slot-nav',
   text:glyph,'data-stage-slot-nav':direction<0?'previous':'next',
   onclick:()=>openStageEquipmentSlot(next,'choose')});
  bindOwnerInterfaceText(button,'equipment',key,ru,en,'aria-label',' '+gearSlotName(next));
  bindOwnerInterfaceText(button,'equipment',key,ru,en,'title',' '+gearSlotName(next));
  nav.append(button);
 }
 head.insertBefore(nav,head.lastElementChild);
}
function renderStagePicker(focusSearch=false){
 const root=$('stagePicker');if(!root)return;
 const previousMode=root.dataset.view||'';
 const oldBodyScroll=root.querySelector('.stage-rich-body')?.scrollTop||0;
 const previousSoulList=root.querySelector('.stage-rich-list');
 if(previousMode==='souls'&&previousSoulList)stageSoulScrollTop=previousSoulList.scrollTop;
 const preserveScroll=stageSlotPickerOpen&&previousMode===stageSlotView;
 root.dataset.view=stageSlotView;
 const ui=window.PandoraStageItemUI;
 const animateRails=root.hidden===stageSlotPickerOpen?ui.transitionPicker(root,stageSlotPickerOpen):null;
 const frame=root.closest('.portrait-frame');frame.classList.toggle('picking',stageSlotPickerOpen);
 root.hidden=!stageSlotPickerOpen;root.replaceChildren();renderStageAttributes();
 animateRails?.();
 if(!stageSlotPickerOpen)return;
 const key=slotKeys[selectedSlot],equipped=state.equipment?.[selectedSlot];
 const record=equipped&&equippedRecord(selectedSlot);
 const capacity=window.PandoraEquipmentPlan.equippedSocketCapacity(
  state,selectedSlot,equipped,record);
 if(stageSlotView==='gems'||(stageSlotView==='souls'&&
  (!record||!window.PandoraEquipmentPlan.supportsSoulSlot(key,record))))stageSlotView='details';
 // A changed source/default can reduce capacity without the manual capacity
 // setter. Keep a valid selection; never clear saved Souls or browse scroll.
 if(stageSlotView==='souls'&&Number.isInteger(capacity)&&capacity>0)
  selectedSocket=Math.max(0,Math.min(Number.isInteger(selectedSocket)?selectedSocket:0,capacity-1));
 if(stageSlotView!=='choose'){
  const plan=window.PandoraEquipmentPlan;
  window.PandoraStageItemUI.render(root,{
   copyLabel:equipmentCopy,editLabel:equipmentCopyLabel,
   bindInterfaceText:(node,key,ru,en,attribute='text',suffix='')=>
    bindOwnerInterfaceText(node,'equipment',key,ru,en,attribute,suffix),
   canEdit:Boolean(adminEditing&&adminToken),
   guardAction:ownerCaptionActionGuard,
   onEditSoulName:(node,rec)=>{
    pendingOwnerCaptionAction?.cancel();
    wikiOwnerText(node,'soul',String(rec.id),node.dataset.ownerField);
   },
   onEditSourceSocketDefault:node=>inlineWikiText(node),
   record,item:equipped,slot:key,capacity,
   issue:record?equipmentIssue(record,selectedSlot):[],
   slotLabel:(lang==='en'?'Slot: ':'Слот: ')+gearSlotName(selectedSlot),
   slotName:gearSlotName(selectedSlot),
   slotIndex:selectedSlot,selectedSocket,mode:stageSlotView,
   icons:(entry,kind)=>itemIcon(entry,kind==='soul'?'souls':'items'),
   refinement:plan.refinementValue(state.refinements,selectedSlot,equipped),
   souls:plan.asSocketArray(state.souls?.[selectedSlot]),
   unequip:event=>{
    unequipStageEquipmentSlot(selectedSlot);
    if(event.detail===0)focusStagePickerControl();
   },
   soulQuery:stageSoulQuery,soulShown:stageSoulShown,soulSort:stageSoulSort,
   onSoulSort:value=>{stageSoulSort=value;stageSoulScrollTop=0},
   onSoulQuery:value=>{stageSoulQuery=value;stageSoulShown=80;stageSoulScrollTop=0;saveView()},
   onSoulShown:count=>{stageSoulShown=count;saveView()},
   gems:window.PandoraEnchantModel.normalizeForSlot(key,state.gems?.[plan.refinementKey(selectedSlot,equipped)]),
   catalog,gameTables,close:()=>closeStagePicker(),
   changeMode:(mode,keyboard=false)=>{
    if(mode==='gems')mode='details';
    if(mode==='souls'&&(!record||!plan.supportsSoulSlot(key,record)))mode='details';
    stageSlotView=mode;saveView();renderStagePicker(mode==='choose');
    if(keyboard)focusStagePickerControl();
   },
   updateGrade:n=>{if(!plan.canRefine(key)||!Number.isInteger(n)||n<0||n>10)return;
    state.refinements??={};state.refinements[plan.refinementKey(selectedSlot,equipped)]=n;
    persist();renderSlotRails();renderStagePicker();renderOriginStats();renderOriginVitals();
    root.querySelector('[data-grade="'+n+'"]')?.focus({preventScroll:true});
   },
   updateSocketCapacity:n=>{
    if(!record||!equipped||!plan.supportsSoulSlot(key,record)||
     !Number.isInteger(n)||n<0||n>3)return;
    // A manual selection cannot go below the catalog default. Never rewrite
    // an existing copy when an owner edits the catalog or loads a saved build.
    if(n<(plan.socketCapacity(record)??0))return;
    // Never silently destroy already inserted Souls when reducing sockets.
    const positions=plan.asSocketArray(state.souls?.[selectedSlot]);
    if(positions.slice(n).some(Boolean))return;
    const id=plan.refinementKey(selectedSlot,equipped);
    state.socketCapacities??={};
    if(n===plan.socketCapacity(record))delete state.socketCapacities[id];
    else state.socketCapacities[id]=n;
    selectedSocket=Math.min(selectedSocket,Math.max(0,n-1));
    // Keep the Souls tab open if its sockets change to zero: the slot-specific
     // explanation is available there, and no Soul can be inserted.
    persist();renderSlotRails();renderStagePicker();renderOriginStats();renderOriginVitals();
    root.querySelector('[data-socket-capacity="'+n+'"]')?.focus({preventScroll:true});
   },
   openSocket:i=>{selectedSocket=i;stageSlotView='souls';saveView();renderStagePicker();
    root.querySelector('[data-socket-index="'+i+'"]')?.focus({preventScroll:true});
   },
   assignSoul:entry=>{
    const count=plan.equippedSocketCapacity(state,selectedSlot,equipped,record);
    if(!plan.canSocket(key,record,count)||count===null||
     selectedSocket<0||selectedSocket>=count)return;
    if(entry&&!plan.validSoul(entry,key))return;
    const next=plan.asSocketArray(state.souls?.[selectedSlot]);
    next[selectedSocket]=entry?{id:entry.id,name:entry.name,icon:entry.icon}:null;
    state.souls[selectedSlot]=next;
    state.soulOwners??={};
    if(next.some(Boolean))state.soulOwners[selectedSlot]=String(equipped.id);
    else {delete state.souls[selectedSlot];delete state.soulOwners[selectedSlot]}
    stageSlotView='souls';persist();renderStagePicker();renderSlotRails();renderOriginStats();renderOriginVitals();
    const restoreFocus=stageSoulQuery?'[data-soul-query]':'[data-socket-index="'+selectedSocket+'"]';
    root.querySelector(restoreFocus)?.focus({preventScroll:true});
   },
   assignGem:entry=>{if(!plan.canRefine(key))return;
    const focusKey=document.activeElement?.getAttribute?.('data-enchant-key');
    const focusValue=document.activeElement?.getAttribute?.('data-enchant-value');
    state.gems??={};
    const id=plan.refinementKey(selectedSlot,equipped);
    const choice=window.PandoraEnchantModel.normalizeForSlot(key,entry);
    if(choice)state.gems[id]=choice;else delete state.gems[id];
    stageSlotView='details';persist();renderStagePicker();
    renderOriginVitals();
    if(focusKey&&focusValue)root.querySelector('[data-enchant-key="'+focusKey+
      '"][data-enchant-value="'+focusValue+'"]')?.focus({preventScroll:true});
   }
  });
  appendStageSlotNavigation(root);
  if(adminEditing&&adminToken){
   const panel=ownerInterfaceEditor('equipment',[
    ...equipmentPickerMetaCopyRows,
    ['pickerItemClose','Закрыть настройку','Close item settings','Закрытие настроек','Close settings'],
    ['pickerItemSettings','Настройка предмета','Item settings','Название вкладок','Tabs accessible name'],
    ['pickerPropertiesGroup','Свойства предмета','Item properties','Группа свойств','Properties group'],
    ['pickerSoulSearchAria','Поиск души','Find Soul','Поиск душ','Soul search'],
    ['pickerSoulSlotAria','Слот души','Soul slot','Название слота','Soul slot name'],
    ['pickerSoulSlotCaption','Слот','Slot','Подпись слота','Slot caption'],
    ['pickerEmptySoul','пусто','empty','Пустой слот','Empty slot'],
    ['hint.choose','Выбрать или сменить предмет в этом слоте.','Choose or replace gear in this slot.','Подсказка выбора','Choose help'],
    ['hint.details','Посмотреть свойства, заточку и слоты душ.','View properties, refinement and Soul sockets.','Подсказка свойств','Properties help'],
    ['hint.souls','Вставить, заменить или снять душу.','Insert, replace or remove a Soul.','Подсказка душ','Soul help']
   ],'Подписи свойств и душ','Item and Soul labels');
   if(panel)root.insertBefore(panel,root.querySelector('.stage-rich-body')||null);
  }
  if(preserveScroll){
   const body=root.querySelector('.stage-rich-body');
   if(body)body.scrollTop=oldBodyScroll;
  }
  if(stageSlotView==='souls'){
   const soulList=root.querySelector('.stage-rich-list');
   if(soulList){
    soulList.scrollTop=stageSoulScrollTop;
    soulList.addEventListener('scroll',()=>{stageSoulScrollTop=soulList.scrollTop},{passive:true});
   }
  }
  return;
 }
 const detailsLink=h('button',{type:'button',
   class:'stage-picker-mode-link',disabled:!record,
   'aria-label':lang==='en'?'Go to properties':'Перейти к свойствам',
   onclick:event=>{
    stageSlotView='details';renderStagePicker();saveView();
    if(event?.detail===0)focusStagePickerControl();
   }},[
   window.PandoraStageItemUI.actionIcon('details',{forward:true}),
   // Updating the D1 caption never erases or replaces the shared SVG icon.
   bindOwnerInterfaceText(h('span',{class:'stage-picker-mode-caption'}),
    'equipment','pickerDetails','Свойства','Properties')
  ]);
  // Forward navigation is self-explanatory; no extra tooltip.
 const top=h('div',{class:'stage-picker-head'},[
  bindOwnerInterfaceText(h('strong',{}),'equipment','pickerChoosePrefix',
   'Выбор:','Choose:','text',' '+gearSlotName(selectedSlot)),
  bindOwnerInterfaceText(h('button',{type:'button',text:'✕',
   onclick:()=>closeStagePicker()}),'equipment','pickerClose',
   'Закрыть выбор','Close item picker','aria-label')
 ]);
 const tabs=h('div',{class:'showcase-tabs'},[
  h('span',{class:'showcase-current'},[ui.actionIcon('choose'),
   lang==='en'?(record?'Replace':'Choose item'):(record?'Заменить':'Выбор вещи')]),detailsLink
 ]);
 if(record&&window.PandoraEquipmentPlan.supportsSoulSlot(key,record)){
  tabs.append(h('button',{type:'button',class:'stage-picker-mode-link-souls',
   onclick:event=>{
    stageSlotView='souls';renderStagePicker();saveView();
    if(event.detail===0)focusStagePickerControl();
   }},[ui.actionIcon('souls'),equipmentCopy('tab.souls','Управление душами','Manage Souls')]));
 }
 const search=h('input',{type:'search',value:stageSlotQuery});
 const clearPickerSearch=h('button',{type:'button',class:'stage-picker-search-clear',
  hidden:!stageSlotQuery,
  'aria-label':lang==='en'?'Clear equipment search':'Очистить поиск предметов',
  title:lang==='en'?'Clear equipment search':'Очистить поиск предметов',
  text:'×'});
 const searchRow=h('div',{class:'stage-picker-search-row'},[search,clearPickerSearch]);
 bindOwnerInterfaceText(search,'equipment','pickerSearchPlaceholder',
  'Поиск по названию','Search by name','placeholder');
 bindOwnerInterfaceText(search,'equipment','pickerSearchAria',
  'Поиск предмета для','Search equipment for','aria-label',' '+gearSlotName(selectedSlot));
 // Source text is editable; the current filter and numeric counts are not.
 const matchedCount=h('span',{class:'stage-picker-count-matched'});
 const shownCount=h('span',{class:'stage-picker-count-shown'});
 const count=h('small',{class:'stage-picker-count'},[
  matchedCount,h('span',{text:' '}),
  bindOwnerInterfaceText(h('span',{}),'equipment','pickerMatchSuffix',
   'подходящих','matching'),
  h('span',{text:' · '}),shownCount,h('span',{text:' '}),
  bindOwnerInterfaceText(h('span',{}),'equipment','pickerShownSuffix',
   'показано','shown')
 ]);
 const onlyAvailable=h('label',{class:'stage-picker-only-available'},[
  bindOwnerInterfaceText(h('input',{type:'checkbox',checked:stagePickerOnlyAvailable}),
   'equipment','pickerAvailableAria',
   'Только доступные на моём уровне','Only items available at my level','aria-label'),
  bindOwnerInterfaceText(h('span',{}),'equipment','pickerAvailableLabel',
   'Доступные на моём уровне','Available at my level')
 ]);
 const list=h('div',{class:'stage-picker-list',role:'list'});
 const moreCount=h('span',{class:'stage-picker-more-count'});
 const more=h('button',{type:'button',class:'stage-picker-more'},[
  bindOwnerInterfaceText(h('span',{}),'equipment','pickerMorePrefix',
   'Показать ещё','Show more'),h('span',{text:' ('}),moreCount,
  h('span',{text:')'})
 ]);
 const removeLabel=bindOwnerInterfaceText(h('span',{class:'stage-picker-unequip-label'}),
  'equipment','pickerUnequip','Снять предмет','Unequip item');
 const remove=h('button',{type:'button',class:'stage-picker-unequip',
  disabled:!equipped&&!(selectedSlot===5&&window.PandoraUIPlanner.occupiesBodyAndLegs(equippedRecord(3))),
  onclick:event=>{
   // Use the exact same removal semantics as the rail context menu.
   if(!equipped&&selectedSlot===5&&window.PandoraUIPlanner.occupiesBodyAndLegs(equippedRecord(3)))
    unequipStageEquipmentSlot(3);
   else unequipStageEquipmentSlot(selectedSlot);
   if(event?.detail===0)focusStagePickerControl();
  }},[h('span',{class:'stage-picker-unequip-symbol','aria-hidden':'true'},[
   window.PandoraStageItemUI.actionIcon('remove')]),removeLabel]);
 const approval=ui.showcaseApproval({label:lang==='en'?'Equip':'Надеть',
  apply:({record},event)=>equip(record,event)});
 const bottom=h('div',{class:'stage-picker-foot'},[remove,approval.preview,more,approval.confirm]);
 const kind=window.PandoraEquipmentPlan.supportsSoulSlot(key)?'socketed':'item';
 const sort=ui.showcaseSort(kind,stageItemSort,order=>{
  stageItemSort=order;stageSlotShown=48;draw();saveView();
 });
 const isSharedPants=selectedSlot===5&&window.PandoraUIPlanner.occupiesBodyAndLegs(equippedRecord(3));
 const outfitNote=isSharedPants?bindOwnerInterfaceText(h('small',{class:'stage-outfit-note'}),
  'equipment','pickerOutfitNote',
  'Платье занимает броню и штаны. Выбор штанов снимет его.',
  'Armor and pants are occupied by one outfit. Choosing pants removes it.'):null;
 const records=catalog.live&&Number.isInteger(state.race)&&Number.isInteger(state.job)?window.PandoraUIPlanner.planningEquippable(
  Object.values(catalog.equipment||{}),key,jobKeys[state.job],state.level,
  window.PandoraStudioRules.equipment)
 .filter(rec=>window.PandoraUIPlanner.raceCompatible(rec,state.race,state.gender))
 .sort((a,b)=>{
  const futureA=Number(a.level||1)>state.level?1:0;
  const futureB=Number(b.level||1)>state.level?1:0;
  return futureA-futureB||Number(a.level||1)-Number(b.level||1)||
   itemName(a).localeCompare(itemName(b),lang==='en'?'en':'ru');
 }):[];
 onlyAvailable.hidden=!records.some(rec=>Number(rec.level||1)>state.level);
 // Names and verified translations are stable for this picker instance.
 // Cache one bilingual search string per record, not per input keystroke.
 const searchText=new Map(records.map(rec=>[rec,[itemName(rec),
  catalogSource?.items?.[String(rec.id)]?.name,
  officialEnglish?.items?.[String(rec.id)]?.n].filter(Boolean).join(' ')]));
 function equip(rec,event){
  if(!stageSlotPickerOpen||stageSlotView!=='choose'||!matches.includes(rec))return;
  ui.dismissPreview();
  const planner=window.PandoraUIPlanner,oldDress=planner.occupiesBodyAndLegs(equippedRecord(3));
  const previousEquipment={...state.equipment};
  if(selectedSlot===5&&oldDress){
   // Selecting new pants replaces the whole one-piece armor.
   delete state.equipment[3];state.displacedLegwear=null;
  }else if(selectedSlot===3&&oldDress&&!planner.occupiesBodyAndLegs(rec)){
   if(state.displacedLegwear)state.equipment[5]=state.displacedLegwear;
   state.displacedLegwear=null;
  }
  if(selectedSlot===3&&planner.occupiesBodyAndLegs(rec)){
   // Swapping dresses retains the old stored trousers for later removal.
   if(!oldDress)state.displacedLegwear=state.equipment[5]||null;
   delete state.equipment[5];
  }
  state.equipment[selectedSlot]={id:rec.id,name:itemName(rec),level:rec.level??null,icon:rec.icon??null};
  window.PandoraEquipmentPlan.clearChangedEquipmentSouls(state,previousEquipment);
  // render() already rebuilds both rails and the current picker.
  stageSlotView='details';persist();render();saveView();
  if(event?.detail===0)focusStagePickerControl();
  // The second click of a mouse double-click must not hit a grade or
  // socket button that has just appeared under the same pointer.
  if(event.detail===1){
   const guard=next=>{
    if(next.detail>1&&Math.abs(next.clientX-event.clientX)<=6&&Math.abs(next.clientY-event.clientY)<=6){
     next.stopImmediatePropagation();next.preventDefault();
    }
   };
   root.addEventListener('click',guard,true);
   setTimeout(()=>root.removeEventListener('click',guard,true),550);
  }
 }
 let matches=[],shown=0;
 // Search/filter changes reset the results. More only APPENDS new buttons:
 // old icons, hover previews and keyboard focus stay mounted.
 const appendRows=(from,to)=>{
  let firstNew=null;
  for(const rec of matches.slice(from,to)){
   const selected=!isSharedPants&&String(equipped?.id)===String(rec.id);
   const future=Number(rec.level)>state.level;
   const btn=h('button',{type:'button','data-stage-choice':String(rec.id),
    class:'stage-picker-item'+(selected?' selected':'')+(future?' future':''),
    onclick:event=>{
     equip(rec,event);
    }});
   // Both edited portions keep the historical full accessibility sentence:
   // "Available from level 53. Plan: [exact original game item name]".
   // Level and item name are runtime facts, never submitted to D1.
   if(future)btn.dataset.pickerFutureLevel=String(rec.level);
   const src=itemIcon(rec);
   if(src){const img=h('img',{src,alt:'',loading:'lazy'});img.onerror=()=>img.replaceWith(h('span',{class:'item-glyph',text:'⚔'}));btn.append(img)}
   else btn.append(h('span',{class:'item-glyph',text:'⚔'}));
   const itemLevel=Number(rec.level);
   const socketCount=window.PandoraEquipmentPlan.supportsSoulSlot(key,rec)?
    window.PandoraEquipmentPlan.socketCapacity(rec):null;
   const metadata=[
    bindOwnerInterfaceText(h('span',{}),'equipment','pickerItemLevel',
     'Уровень','Level'),
    h('span',{text:' '+(Number.isFinite(itemLevel)&&itemLevel>=1?String(itemLevel):'—')})
   ];
   if(window.PandoraEquipmentPlan.supportsSoulSlot(key,rec))metadata.push(
    h('span',{text:' · '}),
    bindOwnerInterfaceText(h('span',{}),'equipment','pickerItemSlots',
     'Слоты:','Slots:'),
    h('span',{text:' '+(socketCount===null?'—':String(socketCount))}));
   btn.append(h('span',{class:'stage-picker-item-label'},[h('b',{text:itemName(rec)}),
    h('small',{},metadata)]));
   // The game name is now in the card; update aria with the exact current
   // source-backed name, not any editable owner caption.
   refreshEquipmentPickerItemAria(btn);
   if(future)btn.append(h('span',{class:'stage-picker-future'},[
    bindOwnerInterfaceText(h('span',{}),'equipment','pickerFutureBadgePrefix',
     'С','From'),
    h('span',{text:' '+String(rec.level)+' '}),
    bindOwnerInterfaceText(h('span',{}),'equipment','pickerFutureBadgeSuffix',
     'ур.','Lv.')
   ]));
   if(selected)btn.append(h('span',{class:'stage-picker-check',text:'✓'}));
   const type=window.PandoraItemPresentation.kind(rec,lang);
   const note=ui.showcaseNote(rec,'item',lang);
   const stat=rec.W?(lang==='en'?'ATK ':'АТК ')+rec.W:
    rec.AC?(lang==='en'?'DEF ':'Защита ')+rec.AC:'';
   btn.append(h('span',{class:'showcase-note',text:[stat,note||type].filter(Boolean).join(' · ')}));
   approval.track(btn,{record:rec,name:itemName(rec),subtitle:type,same:selected});
   list.append(btn);
   window.PandoraStageItemUI.attachPreview(btn,rec,
    (item,kind)=>itemIcon(item,kind==='soul'?'souls':'items'),
    'item',{slot:key,refinement:selected?window.PandoraEquipmentPlan.refinementValue(
     state.refinements,selectedSlot,equipped):0,tables:gameTables});
   if(!firstNew)firstNew=btn;
  }
  return firstNew;
 };
 const updateCounts=()=>{
  clearPickerSearch.hidden=!stageSlotQuery;
  matchedCount.textContent=String(matches.length);
  shownCount.textContent=String(shown);
  more.hidden=shown>=matches.length;
  moreCount.textContent=String(Math.max(0,matches.length-shown));
 };
 const draw=()=>{
  list.replaceChildren();
  list.scrollTop=0;approval.clear();
  matches=records.filter(rec=>!stagePickerOnlyAvailable||
   Number(rec.level||1)<=state.level).filter(rec=>searchWords(
    searchText.get(rec),stageSlotQuery));
  if(sort.value==='name')matches.sort((a,b)=>itemName(a).localeCompare(itemName(b),lang));
  if(sort.value==='level')matches.sort((a,b)=>(b.level||0)-(a.level||0));
  if(sort.value==='capacity')matches.sort((a,b)=>
   (window.PandoraEquipmentPlan.socketCapacity(b)??-1)-(window.PandoraEquipmentPlan.socketCapacity(a)??-1));
  shown=Math.min(matches.length,stageSlotShown);
  if(!catalog.live)list.append(bindOwnerInterfaceText(h('p',{class:'muted'}),
   'equipment','pickerLoading','Каталог ещё не загружен.','The catalog is still loading.'));
  else if(!Number.isInteger(state.race)||!Number.isInteger(state.job))
   list.append(bindOwnerInterfaceText(h('p',{class:'muted'}),
    'equipment','pickerOriginFirst','Сначала выберите расу и профессию.',
    'Choose a race and class first.'));
  else if(!matches.length)list.append(bindOwnerInterfaceText(h('p',{class:'muted'}),
   'equipment','pickerNoMatches','Нет совместимых предметов. Измени поиск или слот.',
   'No compatible items. Try another search or slot.'));
  appendRows(0,shown);
  updateCounts();
 };
 onlyAvailable.querySelector('input').addEventListener('change',event=>{
  stagePickerOnlyAvailable=event.target.checked;stageSlotShown=48;draw();saveView();
 });
 search.addEventListener('input',()=>{
  stageSlotQuery=search.value.slice(0,120);stageSlotShown=48;draw();saveView();
 });
 const clearPickerQuery=()=>{
  stageSlotQuery='';search.value='';stageSlotShown=48;draw();saveView();
  search.focus({preventScroll:true});
 };
 clearPickerSearch.addEventListener('click',clearPickerQuery);
 // Escape clears an active filter without closing the equipment picker.
 search.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!stageSlotQuery)return;
  event.preventDefault();event.stopPropagation();clearPickerQuery();
 });
 more.addEventListener('click',()=>{
  if(shown>=matches.length)return;
  const focused=document.activeElement===more,previous=shown;
  shown=Math.min(matches.length,shown+48);
  stageSlotShown=shown;
  const firstNew=appendRows(previous,shown);
  updateCounts();saveView();
  // Hidden More must hand focus to the new results, not to the page body.
  if(focused&&more.hidden){
   firstNew?.focus({preventScroll:true});
   firstNew?.scrollIntoView({block:'nearest'});
  }
 });
 root.append(top);
 appendStageSlotNavigation(root);
 if(outfitNote)root.append(outfitNote);
 root.append(tabs,h('div',{class:'showcase-filters'},[searchRow,sort]),
  h('div',{class:'showcase-counts'},[count,onlyAvailable]));
 if(adminEditing&&adminToken)root.append(ownerInterfaceEditor('equipment',[
  ...equipmentPickerMetaCopyRows,
  ...equipmentPickerSelectionCopyRows
 ],'Подписи выбора экипировки','Equipment picker labels'));
 root.append(list,bottom);draw();
 if(focusSearch)search.focus({preventScroll:true});
}
function invalidAttributeAllocations(snap=state){
 const values=snap?.stats;
 if(values!=null&&(typeof values!=='object'||Array.isArray(values)))
  return STATS.map((_key,index)=>index);
 return STATS.flatMap((key,index)=>
  window.PandoraOSCalculator.statAllocationValue(values?.[key])===null?[index]:[]);
}
function openAttributeAllocationRecovery(){
 if(!cloudOperationsAllowed())return;
 const affected=invalidAttributeAllocations(),target=state,scope=libraryScopeId();
 if(!affected.length)return;
 const previous=state.stats,signature=JSON.stringify(previous);
 const caption=(key,tag='p')=>{
  const row=statsUiCopyRows.find(item=>item[0]===key),node=h(tag,{text:statsUiText(key)});
  ownerCopyLabel(node,'stats-ui',key,row[1],row[2]);return node;
 };
 const view=h('div',{class:'stat-allocation-recovery'}),
  error=caption('repairAllocationSaveError');
 error.hidden=true;error.setAttribute('role','alert');
 const list=h('ul',{},affected.map(index=>h('li',{
  text:lang==='en'?ORIGIN_STAT_LABELS[index].nameEn:ORIGIN_STAT_LABELS[index].name
 })));
 const confirmCaption=caption('repairAllocationConfirm','span');
 const confirm=h('button',{type:'button',class:'button-action primary'},confirmCaption);
 ownerCaptionActionGuard(confirm,confirmCaption);
 const cancel=h('button',{type:'button',class:'button-action',text:sharedText('Отмена','Cancel')});
 let box;
 const close=()=>box?.querySelector('button.close')?.click();
 confirm.onclick=()=>{
  if(!view.isConnected||!cloudOperationsAllowed())return;
  // Another tab/account or an intervening edit must not authorize resetting
  // a different character with the stale confirmation's list of fields.
  if(state!==target||libraryScopeId()!==scope||JSON.stringify(state.stats)!==signature){
   close();showStudioToast(statsUiText('repairAllocationChanged'),'warning');return;
  }
  const repaired=previous&&typeof previous==='object'&&!Array.isArray(previous)?{...previous}:{};
  for(const index of affected)repaired[STATS[index]]=0;
  state.stats=repaired;
  if(persist()!==true){state.stats=previous;error.hidden=false;return;}
  close();render();
  document.querySelector('#originStats [data-origin-stat-index="'+affected[0]+'"] input')
   ?.focus({preventScroll:true});
 };
 cancel.onclick=close;
 view.append(caption('repairAllocationHelp'),list,error,
  h('div',{class:'build-signin-actions'},[confirm,cancel]));
 box=modal(statsUiText('repairAllocationTitle'),view);
 const titleRow=statsUiCopyRows.find(item=>item[0]==='repairAllocationTitle');
 ownerCopyLabel(box.querySelector('h2'),'stats-ui',titleRow[0],titleRow[1],titleRow[2],{
  onCommitted:value=>ownerDockPatchAttr(box,'aria-label',value)
 });
}
function attributeSnapshot(){
 if(!Number.isInteger(state.race)||!Number.isInteger(state.job))return null;
 if(invalidAttributeAllocations().length)return null;
 const klass=catalog.classes?.[jobKeys[state.job]],root=klass?.baseClass||jobKeys[state.job];
 return window.PandoraAttributeProgression.snapshot({
  tables:gameTables,race:window.PandoraGameNavigation.raceKeys[state.race],klass:root,level:state.level,
  added:STATS.map(key=>window.PandoraOSCalculator.statAllocationValue(state.stats?.[key])),caps:klass?.statCaps
 });
}
// Shared input contract for both stat editors: one increment per tap/click,
// then repeated increments only while the primary pointer is held.
// No global listeners: removed panels cannot leave orphaned timers behind.
function bindHoldStep(button,step){
 let delay=null,interval=null,pressed=false,skipClick=false;
 const stop=()=>{
  pressed=false;
  if(delay!==null){clearTimeout(delay);delay=null}
  if(interval!==null){clearInterval(interval);interval=null}
  button.classList.remove('is-repeating');
 };
 const run=()=>{
  if(button.disabled||!button.isConnected){stop();return}
  step();
  if(button.disabled)stop();
 };
 button.addEventListener('pointerdown',event=>{
  if(event.button!==0||event.isPrimary===false)return;
  window.PandoraNumericField?.commitPending(document.activeElement);
  if(button.disabled||!button.isConnected)return;
  stop();pressed=true;skipClick=true;run();
  if(!pressed)return;
  delay=setTimeout(()=>{
   delay=null;
   if(!pressed||!button.isConnected||button.disabled){stop();return}
   button.classList.add('is-repeating');
   interval=setInterval(run,85);
  },340);
 });
 button.addEventListener('click',event=>{
  // Keyboard/assistive clicks have detail=0; never consume them merely because
  // a previous pointer gesture was cancelled or its click was suppressed.
  if(event?.detail===0){
   window.PandoraNumericField?.commitPending(document.activeElement);
   skipClick=false;run();return;
  }
  if(skipClick){skipClick=false;return}
  run();
 });
 button.addEventListener('pointerup',stop);
 button.addEventListener('pointerleave',()=>{stop();skipClick=false});
 button.addEventListener('pointercancel',()=>{stop();skipClick=false});
 button.addEventListener('lostpointercapture',stop);
 button.addEventListener('blur',stop);
 button.addEventListener('keydown',event=>{if(event.key==='Escape')stop()});
 const hintRu='Нажмите для изменения на один; удерживайте для повторения.';
 const hintEn='Press once to adjust by one; hold to repeat.';
 button.setAttribute('aria-description',typeof ownerCopy==='function'?
  ownerCopy('stats-ui','holdStepAria',hintRu,hintEn):
  lang==='en'?hintEn:hintRu);
}
function setAttributePoints(index,added){
 const current=attributeSnapshot();
 if(!window.PandoraAttributeProgression.allowed(current,index,added))return false;
 // A step commits pending text before native blur. That subsequent blur must
 // not persist the same accepted allocation a second time.
 if(current.added[index]===added)return true;
 state.stats[STATS[index]]=added;persist();renderOriginVitals(undefined,true);return true;
}
const ORIGIN_STAT_LABELS=[
 {short:'ВЫН',shortEn:'STA',name:'Выносливость',nameEn:'Stamina',code:'vit'},
 {short:'СИЛ',shortEn:'STR',name:'Сила',nameEn:'Strength',code:'str'},
 {short:'ПРВ',shortEn:'AGI',name:'Проворность',nameEn:'Agility',code:'agi'},
 {short:'ЛВК',shortEn:'DEX',name:'Ловкость',nameEn:'Dexterity',code:'dex'},
 {short:'СД',shortEn:'SPR',name:'Сила духа',nameEn:'Spirit',code:'spi'},
 {short:'ИНТ',shortEn:'INT',name:'Интеллект',nameEn:'Intellect',code:'int'}
];
// Legacy save keys remain unchanged: AGI was stored under «Ловкость», DEX under «Сноровка».
// Recompose only *accessible copy*, not the stat allocations or rendered rows,
// when an owner RU/EN CAS edit or Undo changes these source-only words.
function refreshOriginStatAccessibility(){
 for(const wrap of document.querySelectorAll('#originStats [data-origin-stat-index]')){
  const i=Number(wrap.dataset.originStatIndex),info=ORIGIN_STAT_LABELS[i];
  if(!info)continue;
  const name=lang==='en'?info.nameEn:info.name;
  const base=wrap.dataset.originStatBase||'—',
   spent=wrap.dataset.originStatSpent||'0',
   delta=wrap.dataset.originStatDelta||'0',
   cost=wrap.dataset.originStatCost;
  const total=wrap.querySelector('.origin-stat-result strong')?.textContent||'—';
  ownerDockPatchAttr(wrap.querySelector('.stat-step-decrement'),'aria-label',
   statsUiText('decreaseAria')+' '+name);
  ownerDockPatchAttr(wrap.querySelector('.origin-stat-input'),'aria-label',
   name+' '+statsUiText('excludeBonusesAria'));
  ownerDockPatchAttr(wrap.querySelector('.stat-step-increment'),'aria-label',
   statsUiText('increaseAria')+' '+name+'. '+statsUiText('costAria')+' '+
    (cost||statsUiText('maximumAria')));
  ownerDockPatchAttr(wrap.querySelector('.origin-stat-result strong'),'aria-label',
   statsUiText('baseAria')+' '+base+' '+statsUiText('pointsAria')+' '+spent+
   ' '+statsUiText('knownBonusesAria')+' '+delta+' = '+total);
 }
 for(const button of document.querySelectorAll(
  '#originStats .stat-step-decrement,#originStats .stat-step-increment'))
  ownerDockPatchAttr(button,'aria-description',statsUiText('holdStepAria'));
}
function renderOriginStats(calculated=undefined){
 const root=$('originStats'),summary=$('originStatSummary');
 if(!root||!summary)return;
 root.replaceChildren();
 const list=h('div',{class:'origin-stat-list'}),entries=[];
 const editingOwner=()=>typeof adminEditing!=='undefined'&&Boolean(adminEditing&&adminToken);
 const identity={race:state.race,job:state.job,level:state.level,lang,owner:editingOwner()};
 let summaryMode=null,remainingValue=null,spentValue=null,levelValue=null;
 const tr=(ru,en)=>lang==='en'?en:ru;
 const copy=(key,ru,en)=>typeof ownerCopy==='function'?
  ownerCopy('stats-ui',key,ru,en):tr(ru,en);
 // The browser binds the EXACT visible word to CAS. Lightweight formula
 // fixtures can still execute this renderer without the workbench/editor.
 const visibleCaption=(key,ru,en)=>{
  const node=h('span',{text:copy(key,ru,en)});
  if(typeof ownerCopyLabel==='function')ownerCopyLabel(node,'stats-ui',key,ru,en);
  return node;
 };
 const statCaption=(key,ru,en)=>h('span',{},[
  visibleCaption(key,ru,en),h('span',{text:' '})
 ]);
 // Saved stats remain invested-only. The input is the absolute race/class baseline + investment.
 function refresh(known=undefined,preserveDraft=false){
  // Interactive handlers call refresh() without a snapshot so edits always
  // recompute; only a caller-owned, same-state initial render may reuse one.
  const snap=attributeSnapshot(),estimate=known===undefined?previewBaseStats():known;
  const mode=snap?'ready':invalidAttributeAllocations().length?'invalid':'missing';
  if(mode!==summaryMode){
   summaryMode=mode;
   if(snap){
    remainingValue=h('span');spentValue=h('span');
    summary.replaceChildren(
     statCaption('remainingPrefix','Свободно:','Available:'),remainingValue,
     h('span',{text:' · '}),statCaption('spentPrefix','Потрачено:','Spent:'),spentValue);
   }else if(mode==='invalid'){
    const repairCaption=visibleCaption('repairAllocation','Исправить значения','Repair values');
    const repair=h('button',{type:'button',class:'button-action',
     'data-stat-allocation-repair':'',onclick:openAttributeAllocationRecovery},repairCaption);
    ownerCaptionActionGuard(repair,repairCaption);
    summary.replaceChildren(visibleCaption('invalidAllocationHelp',
     'Некоторые сохранённые значения характеристик некорректны. Расчёт приостановлен.',
     'Some saved attribute values are invalid. Calculations are paused.'),h('span',{text:' '}),repair);
   }else{
    levelValue=h('span');
    summary.replaceChildren(
     visibleCaption('chooseRaceClass','Выберите расу и профессию','Choose a race and class'),
     h('span',{text:' · '}),visibleCaption('levelBudgetPrefix','Бюджет уровня:','Level budget:'),levelValue);
   }
  }
  if(snap){
   ownerDockPatchText(remainingValue,String(snap.remaining)+' / '+String(snap.total));
   ownerDockPatchText(spentValue,String(snap.spent));
  }else if(mode==='missing')
   ownerDockPatchText(levelValue,' '+(window.PandoraAttributeProgression.budget(state.level)??'—'));
  // The thin decorative budget bar derives from the same authoritative
  // snapshot as the visible values; it adds no second live announcement.
  const spentPercent=snap&&snap.total>0?
   Math.max(0,Math.min(100,snap.spent/snap.total*100))+'%':'0%';
  if(summary.style?.getPropertyValue?.('--origin-stat-spent')!==spentPercent)
   summary.style?.setProperty?.('--origin-stat-spent',spentPercent);
  summary.classList.toggle('over-budget',!!snap?.overBudget||invalidAttributeAllocations().length>0);
  for(const row of entries){
   const base=snap?.base[row.i],spent=window.PandoraOSCalculator.statAllocationValue(state.stats?.[STATS[row.i]]);
   const allocated=base===undefined?null:base+spent;
   if(!preserveDraft||document.activeElement!==row.input){
    const value=allocated===null?'':String(allocated);
    if(row.input.value!==value)row.input.value=value;
    globalThis.PandoraNonCredentialGuard?.sync(row.input);
   }
   row.input.min=String(base??0);
   row.input.max=String(snap?.max[row.i]??99);
   row.input.disabled=!snap;
   const key=ORIGIN_STAT_LABELS[row.i].code,effective=estimate?.stats?.[key];
   const shown=Number.isFinite(effective)?effective:allocated;
   ownerDockPatchText(row.result,shown===null?'—':String(shown));
   const delta=shown===null||allocated===null?0:shown-allocated;
   ownerDockPatchText(row.bonusNumber,delta?(delta>0?'+':'')+delta:'');
   row.bonusNumber.hidden=!delta;row.bonusSpace.hidden=!delta;
   for(const [caption,hidden] of [[row.bonusLabel,!delta],[row.totalLabel,!!delta]])
    if(!caption.isContentEditable&&!caption.querySelector?.('.wiki-inline-input,[contenteditable="true"],[data-owner-text-field]'))
     caption.hidden=hidden;
   const nextCost=window.PandoraAttributeProgression.nextCost(snap,row.i);
   const hasNextCost=!!snap&&nextCost!==null&&nextCost!==undefined;
   ownerDockPatchText(row.costNumber,hasNextCost?String(nextCost):snap?'':'—');
   for(const [caption,hidden] of [[row.costPrefix,!hasNextCost],[row.costUnit,!hasNextCost],
    [row.costMaximum,!snap||hasNextCost]])
    if(!caption.isContentEditable&&!caption.querySelector?.('.wiki-inline-input,[contenteditable="true"],[data-owner-text-field]'))
     caption.hidden=hidden;
   ownerDockPatchAttr(row.result,'aria-label',
    copy('baseAria','База','Base')+' '+(base??'—')+' '+
    copy('pointsAria','+ очки','+ allocated points')+' '+(spent??'—')+' '+
    copy('knownBonusesAria','+ известные бонусы','+ known bonuses')+
    ' '+delta+' = '+row.result.textContent);
   row.minus.disabled=!snap||spent<=0;
   row.plus.disabled=!window.PandoraAttributeProgression.allowed(snap,row.i,spent+1);
   ownerDockPatchAttr(row.plus,'aria-label',
    copy('increaseAria','Увеличить','Increase')+' '+row.name+'. '+
    copy('costAria','Стоимость:','Cost:')+' '+
    (nextCost??copy('maximumAria','максимум','maximum')));
   if(row.wrap.dataset)for(const [key,value] of Object.entries({
    originStatBase:String(base??'—'),originStatSpent:String(spent??'—'),
    originStatDelta:String(delta),
    originStatCost:nextCost===null||nextCost===undefined?'':String(nextCost),
    nextCost:nextCost===null||nextCost===undefined?'':String(nextCost)
   }))ownerDockPatchData(row.wrap,key,value);
  }
 }
 list.append(h('div',{class:'origin-stat-column-head'},[
  visibleCaption('attributeCaption','Характеристика','Attribute'),
  visibleCaption('baseCaption','База','Base'),visibleCaption('totalCaption','Итог','Total')
 ]));
 ORIGIN_STAT_LABELS.forEach((info,i)=>{
  const name=tr(info.name,info.nameEn),short=tr(info.short,info.shortEn);
  const wrap=h('div',{class:'origin-stat-row','data-origin-stat-index':String(i)});
  const title=h('div',{class:'origin-stat-title'},[
   h('b',{text:short}),h('span',{text:name})]);
  const minus=h('button',{type:'button',class:'stat-step-decrement',text:'−',
   'aria-label':copy('decreaseAria','Уменьшить','Decrease')+' '+name});
  const input=h('input',{type:'number',min:'0',max:'99',step:'1',class:'origin-stat-input',
   'aria-label':name+' '+copy('excludeBonusesAria',
    '— без бонусов снаряжения и умений',
    '— excluding equipment and skill bonuses')});
  const plus=h('button',{type:'button',class:'stat-step-increment',text:'+',
   'aria-label':copy('increaseAria','Увеличить','Increase')+' '+name});
  const box=h('div',{class:'origin-stat-result'}),result=h('strong',{text:'—'}),
   caption=h('small');
  const bonusNumber=h('span',{text:''}),bonusSpace=h('span',{text:' '});
  const bonusLabel=visibleCaption('bonusSuffix','бонус','bonus');
  const totalLabel=visibleCaption('totalCaption','Итог','Total');
  caption.append(bonusNumber,bonusSpace,bonusLabel,totalLabel);
  box.append(result,caption);
  const costPrefix=visibleCaption('nextCostPrefix','+1 за','+1 costs');
  const costNumber=h('span',{class:'origin-stat-cost-value',text:'—'});
  const costUnit=visibleCaption('pointsSuffix','оч.','pts');
  const costMaximum=visibleCaption('maximumAria','максимум','maximum');
  const cost=h('small',{class:'origin-stat-cost'},[
   costPrefix,h('span',{text:' '}),costNumber,h('span',{text:' '}),costUnit,costMaximum
  ]);
  const stepper=h('div',{class:'origin-stat-stepper'},[minus,input,plus]);
  const baseCell=h('div',{class:'origin-stat-base-cell'},[stepper,cost]);
  const commit=absolute=>{
   const snap=attributeSnapshot();
   const normalized=window.PandoraAttributeProgression.resolveAbsolute(snap,i,absolute);
   if(normalized===null||!setAttributePoints(i,normalized-snap.base[i])){refresh();return}
   refresh();
   if($('detailPanel').classList.contains('is-open')&&activeTab==='stats'){
    const scroll=$('detailContent').scrollTop;renderDetails();$('detailContent').scrollTop=scroll;
   }
  };
  bindHoldStep(minus,()=>commit((attributeSnapshot()?.values[i]??0)-1));
  bindHoldStep(plus,()=>commit((attributeSnapshot()?.values[i]??0)+1));
  const commitInput=()=>commit(input.value);
  input.addEventListener('change',commitInput);
  window.PandoraNumericField?.registerCommit(input,commitInput);
  wrap.append(title,baseCell,box);
  list.append(wrap);entries.push({i,wrap,input,result,caption,minus,plus,name,
   bonusNumber,bonusSpace,bonusLabel,totalLabel,costNumber,costPrefix,costUnit,costMaximum});
 });
 const footnote=h('p',{class:'origin-stat-footnote'},[
  visibleCaption('allocationFootnote','База — без бонусов. Итог — с применимыми бонусами.',
   'Base excludes bonuses. Total includes applicable bonuses.')
 ]);
 list.append(footnote);
 root.append(list);
 // Keep the owner-only ARIA editor OUTSIDE the frequently rerendered stat
 // list. Changes to game values must not destroy an in-flight CAS draft.
 if(typeof adminEditing!=='undefined'){
  const existing=$('ownerOriginStatsCopy');
  if(!adminEditing||!adminToken)existing?.remove();
  else if(!existing?.querySelector?.('[data-owner-text-field]')&&
   existing?.dataset?.statsCopyLocale!==lang){
   const opened=Boolean(existing?.open);
   existing?.remove();
   const editor=ownerInterfaceEditor('stats-ui',
    statsUiCopyRows.filter(row=>statsUiAriaKeys.includes(row[0])),
    'Доступность характеристик','Attribute accessibility');
   if(editor){
    editor.id='ownerOriginStatsCopy';editor.dataset.statsCopyLocale=lang;
    editor.open=opened;root.after(editor);
   }
  }
 }
 refresh(calculated);
 // External Path commits must update effective bonuses without removing the
 // Origin target of the same native pointer/focus action. Only this mounted
 // view may be reused; real schema, locale or identity changes render afresh.
 renderOriginStats.refresh=()=>{
  if(!root.isConnected||$('originStats')!==root||$('originStatSummary')!==summary||
   root.children[0]!==list||identity.race!==state.race||identity.job!==state.job||
   identity.level!==state.level||identity.lang!==lang||identity.owner!==editingOwner())return false;
  const mode=attributeSnapshot()?'ready':invalidAttributeAllocations().length?'invalid':'missing';
  if(mode!==summaryMode)return false;
  refresh(undefined,true);return true;
 };
}
function renderOriginPassives(){
 const root=$('originPassives');if(!root)return;
 dismissSkillPreview();
 renderOriginPassiveAriaPanel(root);
 root.replaceChildren();
 const raceName=$('originRaceName');
 if(!Number.isInteger(state.race)||state.race<0||state.race>=races.length){
  // The missing-race label is authorial UI copy, unlike the selected
  // game's race name. Reuse the original Profile D1 key; detach the editor
  // entirely when a real race is selected below.
  if(raceName)raceName.replaceChildren(profileCopyLabel(
   'portrait-race-missing','Раса не выбрана','Race not selected'));
  root.append(h('p',{class:'muted'},[originPassiveCaption('passiveChooseRaceHelp')]));
  return;
 }
 const ids=window.PandoraGameNavigation.racePassiveIds(catalog.racialPassives,state.race);
 // A restored local build must not keep a racial passive from a different race.
 const raceKey=window.PandoraGameNavigation.raceKeys[state.race];
 if(catalog.racialPassives?.[raceKey]&&state.racialPassiveId!=null&&
    !window.PandoraGameNavigation.selectionValid(catalog.racialPassives,state.race,state.racialPassiveId)){
  state.racialPassiveId=null;persist();
 }
 if(raceName)raceName.textContent=races[state.race][lang==='en'?1:0];
 if(!ids.length){
  root.append(h('p',{class:'muted'},[originPassiveCaption('passiveLoadingHelp')]));
  return;
 }
 for(const id of ids){
  const skill=catalog.skills?.[String(id)];if(!skill)continue;
  const selected=String(state.racialPassiveId)===String(id);
  const ariaKey=selected?'passiveSelectedAria':'passiveSelectAria',
   ariaRow=originPassiveRow(ariaKey);
  const btn=bindOwnerInterfaceText(
   h('button',{type:'button',class:'origin-passive'+(selected?' selected':''),
    'aria-pressed':String(selected),
    onclick:()=>{state.racialPassiveId=selected?null:id;persist();renderOriginPassives();
     renderOriginVitals();renderOriginStats();
     if(activeTab==='character'&&characterPanelTab==='character')renderDetails()}}),
   'origin',ariaKey,ariaRow[1],ariaRow[2],'aria-label','',skill.name+' ');
  const src=skillIcon('race',id,skill);
  if(src){const img=h('img',{src,alt:'',loading:'lazy'});img.onerror=()=>img.replaceWith(h('span',{text:'✦'}));btn.append(img)}
  else btn.append(h('span',{text:'✦'}));
  const label=h('b',{text:skill.name,
    ...(adminEditing&&lang==='ru'?{'data-edit-key':'skill.race.'+id}:{})});
  const badge=originPassiveCaption(
   selected?'passiveSelectedCaption':'passiveSelectCaption','small');
  btn.append(h('span',{},[label,badge]));
  if(adminEditing&&adminToken){
   // Direct dblclick/long-press edits the badge, no standalone pencil.
   // F2 retains its original verified RU skill-name edit; Shift+F2 edits
   // only the separate authorial status from the parent button.
   ownerCaptionActionGuard(btn,badge);
   if(lang==='ru')ownerCaptionActionGuard(btn,label);
   btn.addEventListener('keydown',event=>{
    if(event.key!=='F2')return;
    if(event.shiftKey){
     event.preventDefault();event.stopPropagation();
     badge.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
    }else if(lang==='ru'){
     event.preventDefault();event.stopPropagation();inlineWikiText(label);
    }
   });
   btn.setAttribute('aria-keyshortcuts',lang==='ru'?'F2 Shift+F2':'Shift+F2');
  }
  root.append(btn);
  skillHover(btn,skill);
 }
}
// One controller for all rich skill previews (Origin and Hero Path).
// The item preview has its own game-item renderer; reuse its 650ms policy.
const SKILL_PREVIEW_HOVER_DELAY_MS=650;
let activeSkillPreview=null,activeSkillPreviewOwner=null,pendingSkillPreview=null,
 activeSkillRemovalObserver=null;
function cancelPendingSkillPreview(){
 if(pendingSkillPreview){clearTimeout(pendingSkillPreview.timer);pendingSkillPreview=null}
}
function dismissSkillPreview(){
 cancelPendingSkillPreview();
 activeSkillRemovalObserver?.disconnect();
 activeSkillRemovalObserver=null;
 activeSkillPreview?.remove();
 window.PandoraGuideTooltip.unlinkDescription(activeSkillPreviewOwner,activeSkillPreview?.id);
 activeSkillPreview=null;activeSkillPreviewOwner=null;
}
function positionSkillPreview(button,tip){
 if(!button?.isConnected||!tip?.isConnected)return;
 const box=button.getBoundingClientRect(),panel=button.closest('.right')?.getBoundingClientRect();
 const vw=document.documentElement.clientWidth,vh=innerHeight;
 const desired=Math.min(300,vw-16,panel?.width?panel.width-18:300);
 tip.style.width=Math.max(160,desired)+'px';
 tip.style.maxHeight=Math.max(100,Math.min(270,vh-16))+'px';
 const width=tip.getBoundingClientRect().width,height=tip.getBoundingClientRect().height;
 const minLeft=Math.max(8,(panel?.left??0)+8);
 const maxLeft=Math.min(vw-width-8,(panel?.right??vw)-width-8);
 tip.style.left=(maxLeft>=minLeft?Math.max(minLeft,Math.min(maxLeft,
  box.left+box.width/2-width/2)):Math.max(8,vw-width-8))+'px';
 tip.style.top=Math.max(8,Math.min(vh-height-8,
  box.top-height-8>=8?box.top-height-8:box.bottom+8))+'px';
}
function queueSkillPreview(button,show){
 dismissSkillPreview();
 const timer=setTimeout(()=>{
  if(pendingSkillPreview?.button!==button)return;
  pendingSkillPreview=null;
  if(button.isConnected&&button.matches(':hover'))show();
 },SKILL_PREVIEW_HOVER_DELAY_MS);
 pendingSkillPreview={button,timer,show};
}
function skillHover(button,skill){
 button.removeAttribute('title');
 const skills=Array.isArray(skill)?skill:[skill];
 const show=()=>{
  if(!button.isConnected)return;
  if(activeSkillPreviewOwner===button&&activeSkillPreview?.isConnected)return;
  dismissSkillPreview();
  const tip=h('aside',{id:'path-skill-hover-tooltip',
   class:'stage-hover-preview path-skill-preview',role:'tooltip'});
  for(const entry of skills.slice(0,3)){
   const row=h('div',{class:'path-skill-preview-item'}),src=skillIcon(entry.branch,entry.id,entry);
   if(src){const img=h('img',{src,alt:''});img.onerror=()=>img.replaceWith(h('span',{text:'✦'}));row.append(img)}
   const copy=h('div');copy.append(h('strong',{text:entry.name||(lang==='en'?'Skill':'Умение')}));
   if(entry.charLevel)copy.append(h('small',{text:(lang==='en'?'Level ':'Уровень ')+entry.charLevel}));
   if(Array.isArray(entry.reqs))for(const req of entry.reqs){
    if(!req||typeof req.branch!=='string'||!Number.isSafeInteger(req.amount)||req.amount<=0)continue;
    const branch=lang==='en'?
     (officialEnglish?.branches?.[req.branch]||catalog.meta?.branchLabels?.[req.branch]||req.branch):
     (catalog.meta?.branchLabels?.[req.branch]||req.branch);
    copy.append(h('small',{text:(lang==='en'?'Requires ':'Требуется мастерство «')+
     branch+(lang==='en'?' mastery: ':'»: ')+req.amount}));
   }
   if(entry.desc)copy.append(h('p',{text:entry.desc}));
   row.append(copy);tip.append(row);
  }
  if(skills.length>3)tip.append(h('small',{class:'path-preview-more',text:lang==='en'?
   (skills.length-3)+' more skills — select the marker to view them':
   'Ещё '+(skills.length-3)+' навыков — нажмите на отметку'}));
  document.body.append(tip);
  activeSkillPreview=tip;activeSkillPreviewOwner=button;
  window.PandoraGuideTooltip.linkDescription(button,tip.id);
  positionSkillPreview(button,tip);
  if(typeof MutationObserver==='function'&&document.body){
   activeSkillRemovalObserver=new MutationObserver(()=>{
    if(activeSkillPreviewOwner===button&&!button.isConnected)dismissSkillPreview();
   });
   activeSkillRemovalObserver.observe(document.body,{childList:true,subtree:true});
  }
 };
 const clear=()=>{
  if(pendingSkillPreview?.button===button||activeSkillPreviewOwner===button)
   dismissSkillPreview();
 };
 button.addEventListener('pointerenter',event=>{
  if(event.pointerType==='touch')return;
  queueSkillPreview(button,show);
 });
 // A Hero Book section can be rebuilt underneath a stationary pointer.
 // Pointer movement recovers the preview even when the native enter event
 // was lost during that redraw; never reset an existing hover timer.
 button.addEventListener('pointermove',event=>{
  if(event.pointerType==='touch'||activeSkillPreviewOwner===button||
   pendingSkillPreview?.button===button)return;
  queueSkillPreview(button,show);
 });
 button.addEventListener('pointerleave',clear);
 button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))show()});
 button.addEventListener('blur',clear);
 button.addEventListener('pointerdown',clear);
 button.addEventListener('click',clear);
 button.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||pendingSkillPreview?.button!==button&&activeSkillPreviewOwner!==button)return;
  event.preventDefault();event.stopPropagation();clear();
 });
}
// Share the exact rich Path/Origin tooltip with skill references throughout
// the site. One controller owns lifecycle, hover delay, sprite and requirements.
window.PandoraSkillPreview=Object.freeze({
 attach(node,id){
  const key=String(id??''),skill=catalog.skills?.[key];
  if(!node||!Number.isSafeInteger(Number(key))||Number(key)<=0||
   skill?.id!==Number(key))return false;
  if(node.dataset.pandoraRichSkillPreview==='1')return true;
  const translation=officialEnglish?.skills?.[key];
  const localized=lang==='en'?{
   ...skill,name:translation?.n||skill.name,
   desc:translation?.d||skill.desc
  }:skill;
  if(!node.matches('button,a,input,[tabindex]'))node.setAttribute('tabindex','0');
  node.dataset.pandoraRichSkillPreview='1';
  node.dataset.sourceSkillId=key;
  skillHover(node,localized);
  return true;
 },
 dismiss:dismissSkillPreview
});
// One global listener, not one scroll listener for every skill button.
document.addEventListener('scroll',()=>{
 if(pendingSkillPreview){
  const {button,show}=pendingSkillPreview;
  cancelPendingSkillPreview();
  if(button.isConnected&&button.matches(':hover'))queueSkillPreview(button,show);
 }
 if(activeSkillPreviewOwner?.isConnected){
  if(!activeSkillPreviewOwner.matches(':hover')&&
   !activeSkillPreviewOwner.matches(':focus-visible'))dismissSkillPreview();
  else positionSkillPreview(activeSkillPreviewOwner,activeSkillPreview);
 }else if(activeSkillPreviewOwner)dismissSkillPreview();
},{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)dismissSkillPreview();
});
for(const event of ['blur','popstate','hashchange'])
 window.addEventListener(event,dismissSkillPreview);
// Stable Hero Path budget captions: owner text is never the character budget.
// Retain the mounted DOM through recalculations so an inline draft survives.
const pathBudgetCopyRows=Object.freeze([
 ['budgetLoading','Загружаются очки умений…','Loading skill points…'],
 ['budgetAvailable','Свободно','Available'],
 ['budgetSpent','Вложено','Spent'],
 ['budgetTotal','Всего','Total'],
 ['budgetExcess','Сохранённый билд превышает бюджет. Прежние вложения не удалены.',
  'Saved build exceeds the point budget. Existing points were preserved.']
]);
function refreshBudgetLabel(){
 const data=budgetSummary(),root=$('budgetState');if(!root)return;
 const makeCaption=key=>{
  const [,ru,en]=pathBudgetCopyRows.find(row=>row[0]===key);
  const node=h('span',{class:'path-budget-copy','data-path-budget-copy':key,
   text:ownerCopy('path',key,ru,en)});
  if(adminEditing&&adminToken)ownerCopyLabel(node,'path',key,ru,en);
  return node;
 };
 let stats=root.querySelector('.path-budget-values');
 if(!stats){
  // The current profession remains canonical game data.
  for(const child of [...root.children])
   if(!child.classList.contains('path-overview-head'))child.remove();
  stats=h('div',{class:'path-budget-values'});
  stats.append(h('p',{class:'path-budget-loading'},[makeCaption('budgetLoading')]));
  for(const [key,css] of [
   ['budgetAvailable','path-free'],['budgetSpent',''],['budgetTotal','']
  ])stats.append(h('div',{'data-path-budget-row':key},[
   h('strong',{class:css,text:'—'}),makeCaption(key)
  ]));
  root.append(stats,h('small',{class:'budget-excess'},[makeCaption('budgetExcess')]));
 }
 for(const [key,ru,en] of pathBudgetCopyRows){
  const caption=root.querySelector('[data-path-budget-copy="'+key+'"]');
  if(!caption)continue;
  const owner=Boolean(adminEditing&&adminToken);
  if(owner&&!caption.dataset.ownerCopySection)
   ownerCopyLabel(caption,'path',key,ru,en);
  if(!caption.querySelector('.wiki-inline-input'))
   caption.textContent=ownerCopy('path',key,ru,en);
  caption.classList.toggle('origin-copy-editable',owner);
  if(owner&&caption.dataset.ownerCopySection){
   caption.tabIndex=0;caption.setAttribute('aria-keyshortcuts','F2 Enter');
  }else{
   caption.removeAttribute('tabindex');caption.removeAttribute('aria-keyshortcuts');
  }
 }
 const ready=data.total!==null;
 stats.querySelector('.path-budget-loading').hidden=ready;
 for(const [key,value] of [
  ['budgetAvailable',data.remaining],['budgetSpent',data.spent],
  ['budgetTotal',data.total]
 ]){
  const row=stats.querySelector('[data-path-budget-row="'+key+'"]');
  row.hidden=!ready;
  if(ready)row.querySelector('strong').textContent=String(value);
 }
 root.querySelector('.budget-excess').hidden=!ready||data.remaining>=0;
}
// Reusing a stable source snapshot avoids rematerializing 569 skill records
// for each growth redraw or skill gallery query. Locale changes replace the
// catalog object, so the WeakMap automatically selects a new translated list.
const heroSkillRowsCache=new WeakMap();
function heroSkillRows(source){
 if(!source||typeof source!=='object')return [];
 const cached=heroSkillRowsCache.get(source);
 if(cached)return cached;
 const rows=Object.values(source);
 heroSkillRowsCache.set(source,rows);
 return rows;
}
function finishPathEdit(preserveGrowth=false){
 const activeControl=preserveGrowth?null:
  document.activeElement?.getAttribute?.('data-branch-control');
 if(preserveGrowth){
  closePathResetConfirm();activeSkillPreview?.remove();activeSkillPreview=null;
 }else renderBranches();
 if(!renderOriginStats.refresh?.())renderOriginStats();
 renderOriginVitals(undefined,true);
 if(activeControl)document.querySelector('[data-branch-control="'+activeControl+'"]')
  ?.focus({preventScroll:true});
 if(heroPathPage==='skills')renderPathSkills();
 saveView();
}
function heroPathApi(){
 const groups=window.PandoraGameNavigation.groups,klass=jobKeys[state.job];
 return {
  state,groups,job:klass,lang,selectedGroup:selectedSkillGroup,expandedBranch:inlineBranchId,
  innate:innateBranches(),branchCaps:branchCapacities(),
  skillCatalog:heroSkillRows(catalog.skills),catalogReady:!!catalog.skills,
  maxLevel:55,
  maxSkillPoints:window.PandoraSkillProgression.spending(
   gameTables?.abilityPoint,55,{}).total,
  // Search both the displayed locale and source-backed alternate language.
  // These aliases never affect class gates, skill IDs or calculated effects.
  skillSearchText:skill=>[skill.name,catalogSource?.skills?.[String(skill.id)]?.name,
   officialEnglish?.skills?.[String(skill.id)]?.n,String(skill.id)]
   .filter(Boolean).join(' '),
  allocationReady:Boolean(gameTables?.abilityPoint&&catalog.classes?.[klass]),
  budget:budgetSummary(),selectedSkill,filter:pathSkillFilter,query:pathSkillQuery,
  // Only established in-game attribute labels, never raw STR/AGI/etc codes.
  attributeLabel:raw=>{
   const source=ORIGIN_STAT_LABELS.find(row=>row.code===String(raw).toLowerCase());
   return source?(lang==='en'?source.nameEn:source.name):
    (lang==='en'?'Unknown attribute':'Неизвестная характеристика');
  },
  shown:pathSkillShown,onMoreSkills:()=>{pathSkillShown+=24;renderPathSkills()},
  cap:branchCap,
  canEdit:Boolean(adminEditing&&adminToken),
  copyLabel:(key,ru,en)=>ownerCopy('path',key,ru,en),
  guardAction:(button,caption)=>ownerCaptionActionGuard(button,caption),
  editLabel:(node,key,ru,en,callbacks)=>ownerCopyLabel(node,'path',key,ru,en,{
   ...callbacks,
   onStarted:()=>{
    pendingOwnerCaptionAction?.cancel();
    callbacks?.onStarted?.();
   },
   onCommitted:visible=>{
    // Inline edits must immediately refresh any companion aria/placeholder
    // using the same D1 key, without rerendering the character or skills.
    applyOwnerInterfaceEditedValue('path',key,visible);
    callbacks?.onCommitted?.(visible);
   }
  }),
  bindCopy:(node,key,ru,en,attribute='text',suffix='',prefix='')=>
   bindOwnerInterfaceText(node,'path',key,ru,en,attribute,suffix,prefix),
  branchName:key=>editableValue('branch.'+key,catalog.meta?.branchLabels?.[key]||key),
  icon:(key,skill)=>skillIcon(key,skill?.id,skill),
  hover:(node,skill)=>skillHover(node,skill),
  skillWiki:skill=>wikiLink(lang==='en'?'📜 Full encyclopedia entry':'📜 Полная статья в энциклопедии','skill',String(skill.id)),
  milestones:(skills,key,cap)=>{
   const {milestones,above}=window.PandoraSkillMilestones.forBranch(skills,key,cap);
   // Keep the first occurrence, as in the old Array.find adapter.
   const byId=new Map();
   for(const skill of skills){
    const id=String(skill.id);
    if(!byId.has(id))byId.set(id,skill);
   }
   const locked=new Map();
   for(const row of above){
    const skill=byId.get(String(row.id));
    if(!skill)continue;
    const bucket=locked.get(row.threshold)||[];
    if(!bucket.some(x=>String(x.id)===String(skill.id)))bucket.push(skill);
    locked.set(row.threshold,bucket);
   }
   return [...milestones.map(m=>({...m,locked:false})),
    ...[...locked].map(([threshold,items])=>({threshold,skills:items,locked:true}))]
    .sort((a,b)=>a.threshold-b.threshold);
  },
  onGroup:key=>{
   const collapse=selectedSkillGroup===key;
   selectedSkillGroup=collapse?null:key;
   pathGroupTouched=true;
   // Reopening a category never reopens the previous child branch.
   inlineBranchId='';
   renderBranches();
   document.querySelector('[data-path-group="'+key+'"]')?.focus({preventScroll:true});
   saveView();
  },
  onExpand:(key,open)=>{
   inlineBranchId=open?'':key;state.branch=key;persist();renderBranches();
   document.querySelector('[data-path-branch="'+key+'"]')?.focus({preventScroll:true});
   saveView();
  },
  onAllocate:(key,requested,final,preserveGrowth=false)=>{
   const model=window.PandoraSkillProgression,current=model.potential(state,key);
   if(!Number.isInteger(requested)||requested<0)return current;
   const target=requested<=current?Math.max(0,requested):Math.min(Math.max(0,requested),allowedBranch(key));
   const available=branchCap(key)>0;
   const allocationCap=available?Number.MAX_SAFE_INTEGER:0;
   if(!model.canAllocate(gameTables?.abilityPoint,state.level,state.points,key,allocationCap,target))
    return current;
   const allocationChanged=target!==current,branchChanged=state.branch!==key;
   if(allocationChanged&&!model.setPotential(state,key,target,innateBranches(),branchCapacities()))
    return current;
   state.branch=key;
   // A capped slider may emit many input events that cannot change the build.
   // Do not rewrite the draft or rebuild the budget for those no-op inputs.
   if(allocationChanged||branchChanged){persist();refreshBudgetLabel()}
   // Show automatic-mastery impact during a drag without remounting its slider.
   if(allocationChanged&&!final)refreshOpenHeroBook(undefined,true);
   // Refunding the last legacy point of a now-forbidden branch changes the
   // structure to its disabled explanation; ordinary commits keep the controls.
   if(final)finishPathEdit(preserveGrowth&&(available||target>0));
   return target;
  },
  onMastery:(key,requested,final=true,preserveGrowth=false)=>{
   if(state.masteryAuto!==false||!Number.isInteger(requested)||requested<0)return false;
   const model=window.PandoraSkillProgression,
    current=model.branchMastery(state,key,innateBranches(),branchCapacities());
   if(requested!==current){
    if(!model.setTrained(state,key,requested,innateBranches(),branchCapacities()))return false;
    persist();
   }
   // Hold-to-repeat updates the existing rail without removing the pressed
   // button. The final pointerup/keyboard commit refreshes all derived stats.
   if(!final)refreshOpenHeroBook(undefined,true);
   if(final)finishPathEdit(preserveGrowth);
   return true;
  },
  onSkill:skill=>{
   selectedSkill=skill;pathSkillFilter='all';pathSkillQuery='';pathSkillShown=24;
   $('pathSkillStatus').value='all';$('pathSkillSearch').value='';
   heroPathPage='skills';renderPathPages();saveView();
   $('pathSkillsTab')?.focus({preventScroll:true});
  },
  onInspect:(skill,context={})=>{
   selectedSkill=skill;renderPathSkills();
   // Keep focus inside the new results pager; card inspection still focuses its card.
   const details=$('pathSkillDetails'),direction=context?.pagerDirection;
   const findStep=dir=>details?.querySelector('[data-skill-list-direction="'+dir+'"]');
   const same=direction==='next'||direction==='previous'?findStep(direction):null;
   const reverse=direction==='next'?findStep('previous'):
    direction==='previous'?findStep('next'):null;
   const focus=(same&&!same.disabled?same:reverse&&!reverse.disabled?reverse:null)||
    document.querySelector('[data-skill-id="'+String(skill.id)+'"]');
   focus?.focus({preventScroll:true});
   details?.scrollIntoView({block:'nearest',behavior:'smooth'});
  },
  onNavigateSkill:skill=>{
   // A previous/advanced skill may be hidden by the current search or
   // availability filter. Reset only the gallery controls, not the build.
   const id=String(skill?.id??''),source=catalog.skills?.[id];
   if(!source)return;
   selectedSkill=source;pathSkillFilter='all';pathSkillQuery='';
   pathSkillShown=24;
   $('pathSkillStatus').value='all';$('pathSkillSearch').value='';
   renderPathSkills();saveView();
   document.querySelector('[data-skill-id="'+id+'"]')
    ?.focus({preventScroll:true});
   $('pathSkillDetails')?.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
 };
}
function renderBranches(){
 // Any change to a build invalidates a previously displayed reset question.
 closePathResetConfirm();
 activeSkillPreview?.remove();activeSkillPreview=null;
 const groups=window.PandoraGameNavigation.groups;
 if(!pathGroupTouched&&catalog.classes?.[jobKeys[state.job]]){
  // Choose the profession's strongest skill group, not the FIRST nonzero one.
  // CLERIC should start at Prayer (230 cap sum), MAGE at Magic, WARRIOR at Melee.
  const ranked=groups.map(group=>({
   id:group.id,
   total:group.branches.filter(key=>key!=='race')
    .reduce((sum,key)=>sum+branchCap(key),0)
  })).sort((a,b)=>b.total-a.total);
  if(ranked[0]?.total>0)selectedSkillGroup=ranked[0].id;
 }
 const selected=groups.find(g=>g.id===selectedSkillGroup)||null;
 if(selected&&(inlineBranchId===null||(inlineBranchId&&!selected.branches.includes(inlineBranchId)))){
  inlineBranchId=selected.branches.find(id=>id!=='race'&&branchCap(id)>0)||
   selected.branches.find(id=>id!=='race')||'';
 }
 if($('pathAutoMastery'))$('pathAutoMastery').checked=state.masteryAuto!==false;
 const target=$('skillBranches'),previous=target.scrollTop;
 window.PandoraHeroPath.viewGrowth(target,heroPathApi());
 const restored=pathScrollRestored?previous:Math.max(0,Number(bootView.pathScroll)||0);
 target.scrollTop=restored;
 if(catalog.live)pathScrollRestored=true;
}
function renderPathSkills(){
 window.PandoraHeroPath.viewSkills($('pathSkillGallery'),$('pathSkillDetails'),heroPathApi());
}
function renderPathCopyControls(){
 const editing=Boolean(adminEditing&&adminToken);
 const copy=(key,ru,en)=>ownerCopy('path',key,ru,en);
 const labels=[
  ['#pathGrowthPage .path-mastery-toggle span','autoMastery','Автоматически заполнять зелёное мастерство','Automatically fill green mastery'],
  ['#pathGrowthPage .path-legend .potential','available','Свободно','Available'],
  ['#pathGrowthPage .path-legend .invested','invested','Вложено','Invested'],
  ['#pathGrowthPage .path-legend .trained','trained','Освоено','Trained']
 ];
 for(const [selector,key,ru,en] of labels){
  const node=document.querySelector(selector);if(!node)continue;
  node.dataset.ownerCopySection='path';node.dataset.ownerCopyId=key;
  node.dataset.ownerCopyRu=ru;node.dataset.ownerCopyEn=en;
  if(!node.querySelector('.wiki-inline-input'))node.textContent=copy(key,ru,en);
  node.classList.toggle('origin-copy-editable',editing);
  const edit=event=>{
   if(!adminEditing||!adminToken)return;
   event.preventDefault();event.stopPropagation();
   if(node.querySelector('.wiki-inline-input'))return;
   const editLang=lang;
   editWikiValue(node,copy(key,ru,en),{type:'text',
    onCommit:next=>saveGuidePatch('book.'+ownerCopyKey('path',key),{[editLang]:next}),
    onCommitted:next=>{
     node.textContent=lang===editLang?next:copy(key,ru,en);
    }});
  };
  // Origin/path labels should be discoverable on touch and keyboard, without
  // replacing user-facing labels or the mastery checkbox's click behavior.
  if(!node.dataset.pathCopyBound){
   node.dataset.pathCopyBound='1';
   node.addEventListener('dblclick',edit);
  }
 }
 for(const [id,key,ru,en,symbol] of [
  ['pathGrowthTab','tabGrowth','Развитие','Growth','◈'],
  ['pathSkillsTab','tabSkills','Умения','Skills','✦']
 ]){
  const button=$(id);if(!button)continue;
  const label=copy(key,ru,en);
  let wrapper=button.parentElement?.classList.contains('path-tab-owner-wrap')?
   button.parentElement:null;
  if(!editing){
   if(wrapper){wrapper.before(button);wrapper.remove()}
   button.textContent=symbol+' '+label;continue;
  }
  // An in-progress editor must not be remounted by an unrelated path render.
  if(button.querySelector('.wiki-inline-input'))continue;
  const caption=h('span',{class:'path-tab-copy',text:label});
  caption.dataset.ownerCopySection='path';caption.dataset.ownerCopyId=key;
  caption.dataset.ownerCopyRu=ru;caption.dataset.ownerCopyEn=en;
  const edit=event=>{
   if(!adminEditing||!adminToken)return;
   event.preventDefault();event.stopPropagation();
   if(caption.querySelector('.wiki-inline-input'))return;
   const editLang=lang;
   editWikiValue(caption,copy(key,ru,en),{type:'text',
    onCommit:next=>saveGuidePatch('book.'+ownerCopyKey('path',key),{[editLang]:next}),
    onCommitted:next=>{
     const visible=lang===editLang?next:copy(key,ru,en);
     caption.textContent=visible;
    }});
  };
  caption.addEventListener('dblclick',edit);
  caption.tabIndex=0;caption.setAttribute('aria-keyshortcuts','F2');
  caption.addEventListener('keydown',event=>{if(event.key==='F2')edit(event)});
  button.replaceChildren(h('span',{text:symbol}),caption);
  if(!wrapper){
   wrapper=h('span',{class:'path-tab-owner-wrap',role:'presentation'});
   button.before(wrapper);wrapper.append(button);
  }
 }
 // These are the real user-visible Hero Path skills controls. The legacy
 // workbench "skills" tab is not present in the site's navigation.
 const search=$('pathSkillSearch'),filter=$('pathSkillStatus');
 if(search)bindOwnerInterfaceText(search,'skill-ui','searchPlaceholder',
  'Найти умение','Find skill','placeholder');
 if(filter)bindOwnerInterfaceText(filter,'skill-ui','filterAria',
  'Фильтр навыков','Skill filter','aria-label');

 // A persistent copy panel must not discard an in-progress owner edit when
 // Path re-renders for a language, group, search or active-tab change.
 // The Skills panel remains mounted in its hidden page during Growth: its
 // draft resumes when the owner comes back rather than silently vanishing.
 const reconcilePanel=(id,section,rows,headingRu,headingEn,place,shouldCreate)=>{
  let panel=$(id);
  let wasOpen=panel?.open||false;
  if(panel&&(!editing||(panel.dataset.pathHelpLocale!==lang&&
     !panel.querySelector('.wiki-inline-input')))){
   panel.remove();panel=null;
  }
  if(!editing||panel||!shouldCreate)return;
  panel=ownerInterfaceEditor(section,rows,headingRu,headingEn);
  if(!panel)return;
  panel.id=id;panel.dataset.pathHelpLocale=lang;panel.open=wasOpen;
  place(panel);
 };
 reconcilePanel('ownerSkillSearchCopy','skill-ui',skillUiCopyRows,'Подписи умений','Skill labels',
  panel=>document.querySelector('#pathSkillsPage .path-skills-filter')?.after(panel),
  !$('pathSkillsPage')?.hidden);
 reconcilePanel('ownerPathHelpCopy','path',[
   ['branchPointHelp','Очки умений, распределяемые при развитии персонажа.','Skill points allocated as the character develops.','Вложенные очки','Invested points help'],
   ['greenMasteryHelp','Растёт при использовании умений этой ветки, а также соответствующих типов атак или оружия.','Increases when using this branch’s skills or its corresponding attack or weapon types.','Зелёное мастерство','Green mastery help'],
   ['racialUnavailableAria','Расовые навыки: не прокачиваются очками веток','Racial skills: no branch point allocation','Расовая ветка','Racial branch'],
   ['branchTrackAria','Единая полоса вложенных очков и освоенного мастерства','Shared spent-points and trained-mastery bar:','Полоса прокачки','Mastery track'],
   ['innateBaselineAria','Начальная прокачка класса:','Starting branch points:','Очки при создании','Innate points'],
   ['skillBrowseAria','Навигация по найденным умениям','Browse matching skills','Список умений','Skill navigation'],
   ['skillListPreviousAria','Предыдущее в списке:','Previous in list:','Предыдущий результат','Previous result'],
   ['skillListNextAria','Следующее в списке:','Next in list:','Следующий результат','Next result'],
   ['pathHoldRepeatAria','Нажмите, чтобы изменить на 1; удерживайте для повторения.','Click to change by 1; hold to repeat.','Удержание кнопки','Hold to repeat'],
   ['pathDecreaseAria','Уменьшить ','Decrease ','Уменьшение очков','Decrease points'],
   ['pathIncreaseAria','Увеличить ','Increase ','Увеличение очков','Increase points'],
   ['skillWeaponRange','Зависит от оружия','Depends on weapon','Зависимость дальности','Weapon range'],
   ['skillPreviousAria','Предыдущее умение:','Previous skill:','Предыдущее умение','Previous skill'],
   ['skillLineageAria','Продолжение умения','Skill upgrades','Развитие умения','Skill lineage'],
   ['skillNextAria','Следующее умение:','Next skill:','Следующее умение','Next skill'],
   ['skillNextLink','Следующее →','Next →','Ссылка к следующему','Next skill link']

 ],'Подсказки Пути героя','Hero Path hints',
  panel=>document.querySelector('.path-sections')?.after(panel),true);
 // Source-backed values remain separate from their translated descriptions.
 // One collapsed owner-only panel edits these shared fragments across all
 // branches, requirements and milestone cards; no repeated pencils per skill.
 reconcilePanel('ownerPathMetricsCopy','path',[
  ['pathGroupTrained','освоено','trained','Освоенное мастерство','Trained group total'],
  ['pathGroupLearned','изучено','learned','Изучено в группе','Learned group total'],
  ['pathGroupInvested','вложено','invested','Вложено в группе','Invested group total'],
  ['pathReqThreshold','порог','threshold','Требование: порог','Required threshold'],
  ['pathReqClassCap','предел','class cap','Требование: предел','Class limit'],
  ['pathReqAllocated','изучено','allocated','Требование: изучено','Allocated points'],
  ['pathReqTrained','освоено','trained','Требование: освоено','Trained mastery'],
  ['pathReqInnate','старт','innate','Требование: старт','Innate points'],
  ['pathReqPotential','доступно','potential','Требование: доступно','Available points'],
  ['pathClassLimitAria','Предел профессии:','Class limit:','Предел профессии на шкале','Class limit on track'],
  ['pathBranchStatsAria','Старт / вложено / мастерство:','Innate / invested / mastery:',
   'Доступные показатели ветки','Accessible branch stats'],
  ['skillCardAvailableAria','доступно','available','Карточка доступного умения','Available skill card'],
  ['skillCardUnavailableAria','недоступно','unavailable','Карточка недоступного умения','Unavailable skill card'],
  ['pathRangeAria','Прокачка ветки','Allocated branch level:','Ползунок ветки','Branch slider'],
  ['pathRangeValueAria','Очки ветки / мастерство / вложено сверх старта / предел:',
   'Branch points / mastery / extra invested / limit:',
   'Доступные числовые показатели ползунка','Accessible slider values'],
  ['pathExactAria','Точное количество вложенных очков','Exact branch points:','Вложенные очки','Exact points'],
  ['pathMasteryAria','Мастерство','Mastery:','Поле мастерства','Mastery input'],
  ['pathLimitPoints','Лимит (оч.):','Limit (pts):','Предел ветки','Branch limit'],
  ['pathMilestoneNoDesc','Описание отсутствует.','No description available.','Нет описания','Missing description'],
  ['pathMilestoneMana','Затрат ОМ:','MP cost:','Затраты ОМ','Mana cost'],
  ['pathUnlockPoints','оч.','pts','Очки на шкале','Milestone points'],
  ['pathUnlockOverCap','выше лимита','above limit','Выше лимита','Above class limit'],
  ['pathUnlockReady','доступно','available','Умение доступно','Skill available']
 ],'Показатели и требования','Values and requirements',
  panel=>document.querySelector('#ownerPathHelpCopy')?.after(panel),true);

}
function renderPathPages(){
 const grow=heroPathPage==='growth';
 if(!grow)closePathResetConfirm();
 $('pathGrowthPage').hidden=!grow;$('pathSkillsPage').hidden=grow;
 for(const [id,on]of[['pathGrowthTab',grow],['pathSkillsTab',!grow]]){
  $(id).classList.toggle('chosen',on);
  $(id).setAttribute('aria-selected',String(on));
 }
 renderPathCopyControls();
 if(!grow)renderPathSkills();
}
function render(){state.gender=window.PandoraUIPlanner.normalizeGender(races,state.race,state.gender);const hasRace=Number.isInteger(state.race)&&state.race>=0&&state.race<races.length;
 const hasJob=Number.isInteger(state.job)&&state.job>=0&&state.job<jobKeys.length;
 const logo=document.querySelector('.brand img');if(logo)logo.src=override['visual.logo']||'assets/pandora-logo.png';renderRaces();renderJobs();renderOriginTabs();
 const genderAllowed=window.PandoraUIPlanner.raceHasGender(races,state.race);
 $('swapGender').disabled=!genderAllowed;
 $('hero').src=raceSource(state.race,state.gender);
// The central hero portrait is the Book entry, never an image-edit target.
// Race portrait artwork remains editable in Origin > Race cards.
$('hero').removeAttribute('data-edit-key');$('hero').classList.remove('admin-edit');
$('hero').alt=hasRace?races[state.race][lang==='en'?1:0]:(lang==='en'?'Race not selected':'Раса не выбрана');
$('raceTitle').textContent=hasRace?editableValue('race.'+state.race,races[state.race][lang==='en'?1:0]):(lang==='en'?'Choose a race':'Выберите расу');
$('jobTitle').textContent=hasJob?editableValue('job.'+state.job,jobs[state.job]):(lang==='en'?'Choose a class':'Выберите профессию');$('activeJob').textContent=$('jobTitle').textContent;$('level').value=state.level;
 const levelNumber=$('originLevelNumber');
 if(levelNumber&&document.activeElement!==levelNumber){
  levelNumber.value=String(state.level);globalThis.PandoraNonCredentialGuard?.sync(levelNumber);
 }
 renderOriginSummary();renderSlotRails();renderStagePicker();renderOriginPassives();
 const calculated=previewBaseStats();
 renderOriginStats(calculated);renderBranches();refreshBudgetLabel();
 renderPathPages();renderDetails();renderOriginVitals(calculated);
 renderOriginCopyLabels();renderWorkbenchHintEditors();
 refreshWorkbenchHints();renderCatalogStatus();updateAdminHint()}
// Cloud reconciliation replaces saved-build cards, but it must not erase a
// title being typed or move the reader away from the filtered results.
function refreshBuildsAfterCloudLoad(){
 if(activeTab!=='builds')return;
 const content=$('detailContent'),name=content?.querySelector('.build-name-input');
 const search=content?.querySelector('.build-library-search');
 const draft=content?.querySelector('.new-build-choice input');
 const active=document.activeElement;
 const focusKey=active===name?'name':active===search?'search':active===draft?'draft':null;
 const selection=focusKey&&typeof active.selectionStart==='number'?
  [active.selectionStart,active.selectionEnd]:null;
 const typedName=name?.value,scrollTop=content?.scrollTop??0;
 renderDetails();
 const updated=$('detailContent');
 if(typedName!==undefined){
  const replacement=updated.querySelector('.build-name-input');
  if(replacement)replacement.value=typedName;
 }
 const target=focusKey==='name'?updated.querySelector('.build-name-input'):
  focusKey==='search'?updated.querySelector('.build-library-search'):
  focusKey==='draft'?updated.querySelector('.new-build-choice input'):null;
 if(target){
  target.focus({preventScroll:true});
  if(selection&&typeof target.setSelectionRange==='function')
   target.setSelectionRange(...selection);
 }
 updated.scrollTop=scrollTop;
}
let wikiOutsideCleanup=null;
let wikiStyleViewGeneration=0;
let wikiRenderPending=Promise.resolve();
let honorPrepared=false;
// Start optional article assets together only after the actual Encyclopedia
// has its common stylesheet. Neither the title page nor the D1 index waits.
// The loaders share outstanding requests with an immediate chapter change.
function prepareHonor(styles){
 if(honorPrepared)return;
 const connection=navigator.connection;
 if(connection?.saveData||['2g','slow-2g'].includes(connection?.effectiveType))return;
 honorPrepared=true;
 // A speculative failure is private to the loader. Choosing Honor later
 // makes a fresh attempt and still exposes the usual explicit Retry.
 void styles.ensure({honor:true}).catch(()=>{});
 void window.PandoraStudioHonorViewLoader?.ensure?.().catch(()=>{});
}
const folioPaths=Object.freeze([
 "M5 19 2 22m1-8 7 7M7 15 18 2l4-1-1 5L10 17m1-5 7-7M2 19l3 3",
 "M9 2h6v3H9zM10 5v4a7 7 0 1 0 4 0V5M5 14q3-2 7 0t7 0M9 17l1 1",
 "M3 2q2 6 6 5l3-3 3 3q4 1 6-5l-1 9-2 6-4 5h-4l-4-5-2-6zM7 11l3 2m4 0 3-2M9 17l3 2 3-2m-3 2v3",
 "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17M5 12l1-2m12 3 1-3",
 "M3 17 2 6l6 5 4-9 4 9 6-5-1 11zM4 20h16M12 12v2",
 "M12 2v19M6 22h12M2 6h20M5 7l-4 9h8zm14 0-4 9h8zM1 16q4 6 8 0m6 0q4 6 8 0",
 "M2 11V8q0-5 5-5h10q5 0 5 5v12H2zM2 10h8m4 0h8M6 4v16M18 4v16M10 9h4v5h-4z",
 "M3 21V10a9 9 0 0 1 18 0v11M7 21V10a5 5 0 0 1 10 0v11M1 21h22M3 12h4m10 0h4M10 2l1 4m3-4-1 4M4 6l3 2m13-2-3 2",
 "m12 1 3 8 8 3-8 3-3 8-3-8-8-3 8-3zM4 4l3 3m10 10 3 3m0-16-3 3M7 17l-3 3",
 "M12 1Q22 10 20 16a8.3 8.3 0 0 1-16 0Q2 10 12 1zm0 8q-8 10 0 11 8-1 0-11z"
]);
function renderDetails(){
 const wikiStyleGeneration=++wikiStyleViewGeneration;
 wikiOutsideCleanup?.();wikiOutsideCleanup=null;
 // Keep the current H2, its aria-labelledby identity and any live CAS input.
 const titleKey={
  character:'workbenchTitleCharacter',skills:'workbenchTitleSkills',
  stats:'workbenchTitleStats',builds:'workbenchTitleBuilds',
  wiki:'workbenchTitleWiki'
 }[activeTab];
 const heading=$('detailTitle');
 heading.dataset.ownerCopyKey=titleKey;
 if(!heading.nextElementSibling?.classList?.contains('ui-content-edit-host'))
  heading.textContent=window.PandoraUILocale.text(titleKey,lang);
 bindAccountCopyEditors(heading.parentElement);
 const content=$('detailContent');
 // A new chapter invalidates the old article renderer immediately. The dock
 // itself stays connected while sources and the optional Honor CSS load.
 wikiRenderSelected=null;wikiRenderedRoot=null;
 const styles=window.PandoraWikiStylesLoader;
 const requiresHonor=!wikiHomeOpen&&wikiSelection.type==='honor';
 const warm=activeTab==='wiki'&&wikiIndex&&styles?.ready?.({honor:requiresHonor});
 const pendingNav=activeTab==='wiki'&&!wikiHomeOpen&&!warm&&
  content.querySelector('.wiki-controls > .wiki-categories,.wiki-home-chapters');
 content.replaceChildren();
 const contents={character:renderCharacter,skills:renderSkills,stats:renderStats,
  builds:renderBuilds,wiki:renderWiki};
 if(activeTab!=='wiki'){contents[activeTab](content);return;}
 // The player's portrait, editor and saved builds do not need the
 // article/Honor-specific CSS. Load only when this real Wiki dock opens.
 // Keep Wiki's D1 data and skill insights in flight independently, so CSS
 // does not add a serial network hop to the verified read-only catalog.
 // Deep-link bootstrap may build a hidden dock just BEFORE showWorkbench().
 // A CSS cache hit must not discard that render because is-open is still false.
 // Closing an actually open drawer explicitly invalidates its generation.
 const isCurrent=()=>wikiStyleGeneration===wikiStyleViewGeneration&&
  activeTab==='wiki'&&content.isConnected;
 const loading=()=>h('p',{class:'muted',role:'status',
  text:styles?.ready?.({honor:requiresHonor})?
   (lang==='en'?'Loading entries…':'Загружаю записи…'):
   (lang==='en'?'Loading Encyclopedia styles…':'Загружаем оформление Энциклопедии…')});
 if(warm){
  // The next view uses the same verified snapshot and styles. Coalesce
  // same-turn changes and avoid inserting a transient loading message.
  wikiRenderPending=Promise.resolve().then(()=>{
   if(isCurrent())return renderWiki(content);
  }).then(()=>{if(isCurrent())saveView()});
  return;
 }
 const tryStyles=()=>{
  // Direct links, immediate taps and constrained connections can arrive
  // before warmup. Do not serialize the renderer behind one or two CSS GETs.
  // Keep the original result, even if it rejects before CSS resolves.
  const honorRequest=requiresHonor?window.PandoraStudioHonorViewLoader?.ensure?.():null;
  honorRequest?.catch(()=>{});
  if(pendingNav){
   // Keep the entire chapter strip clickable even if a reader selects
   // another chapter before the first index or Honor stylesheet arrives.
   if(pendingNav.classList.contains('wiki-home-chapters')){
    pendingNav.classList.remove('wiki-home-chapters');
    pendingNav.hidden=false;
    for(const node of pendingNav.querySelectorAll('.folio-number,.folio-emblem,.wiki-home-description'))
     node.remove();
    pendingNav.prepend(wikiHomeButton());
   }
   for(const node of pendingNav.querySelectorAll('[data-wiki-chapter]')){
    const selected=node.dataset.wikiChapter===(wikiSelection.type==='item'&&
     wikiItemType==='utility'?'utility':wikiSelection.type);
    node.classList.toggle('chosen',selected);
    node.setAttribute('aria-pressed',String(selected));
   }
   content.replaceChildren(h('div',{class:'wiki-controls'},[pendingNav]),
    h('div',{class:'wiki-layout','aria-busy':'true'},[loading()]));
  }else content.replaceChildren(loading());
  // Start verified Wiki data and optional CSS together, but retain the FIRST
  // source failure. A silent prefetch catch used to trigger an automatic
  // second request, concealing the existing explicit data-retry UI.
  const sourcePending=(wikiHomeOpen||wikiSelection.type!=='honor')&&!wikiIndex?
   loadWiki().then(index=>({ok:true,index}),error=>({ok:false,error})):
   Promise.resolve({ok:true});
  wikiRenderPending=Promise.resolve().then(()=>{
   if(!isCurrent())return;
   if(!styles?.ensure)throw Error('Encyclopedia styles loader missing');
   return styles.ensure({honor:!wikiHomeOpen&&wikiSelection.type==='honor'});
  }).then(async()=>{
   if(!isCurrent())return;
   if(!requiresHonor)prepareHonor(styles);
   // The contents page needs local titles only. Show it as soon as its
   // stylesheet is ready. Verified results wait for the full D1 index.
   let resumeHome;
   if(wikiHomeOpen&&!wikiIndex&&!history.state?.psHomeQuery){
    content.replaceChildren();
    resumeHome=renderWikiWithSource(content);
   }
   const source=await sourcePending;
   if(!isCurrent())return;
   if(resumeHome&&source.ok&&wikiIndex===source.index&&wikiIndex){
    resumeHome();return;
   }
   content.replaceChildren();
   return renderWikiWithSource(content,source.ok?null:source.error,honorRequest);
  },error=>{
   if(!isCurrent())return;
   const note=h('p',{class:'item-incompatible',role:'alert',
    text:(lang==='en'?'Encyclopedia styles unavailable: ':
     'Не удалось загрузить оформление Энциклопедии: ')+String(error?.message||error)});
   const retry=h('button',{type:'button',class:'button-action',
    text:lang==='en'?'Retry styles':'Повторить загрузку оформления'});
   retry.onclick=()=>{if(isCurrent()){retry.disabled=true;tryStyles()}};
   if(pendingNav)content.replaceChildren(h('div',{class:'wiki-controls'},[pendingNav]),note,retry);
   else content.replaceChildren(note,retry);
  }).then(()=>{if(isCurrent())saveView()});
 };
 tryStyles();
}

let catalogArchived=false;
let wikiRenderSelected=null,wikiRenderedRoot=null,wikiBaseData=null;
let wikiOwnerToolsExpanded=false;
let wikiLoadGeneration=0,wikiLoadController=null;
// Each effective Wiki index has its own short-lived chapter projections.
// Rebuilding for an owner edit or a snapshot change drops all of them.
const wikiBrowseFacets=new WeakMap(),wikiHonorItems=new WeakMap();
function invalidateWikiCatalog({dropSnapshot=false}={}){
 wikiLoadGeneration++;
 // Superseded D1 downloads are no longer useful after new owner/canonical data.
 wikiLoadController?.abort(Error('Устаревшая загрузка Энциклопедии'));
 wikiLoadController=null;
 wikiIndex=null;wikiData=null;wikiPending=null;
 if(dropSnapshot)wikiBaseData=null;
}
function handleWikiSnapshotConflict(error){
 // A newly published Wiki snapshot is incompatible with active Hero data.
 // Lock on discovery rather than waiting for a later periodic D1 checkpoint.
 if(catalogArchived||!studioLiveReady||liveGateReason==='changed')return;
 if(error?.message==='В ходе загрузки версия опубликованного каталога изменилась')
  showLiveGate('changed');
}
async function loadWiki(){
 if(wikiIndex)return wikiIndex;
 if(wikiPending)return wikiPending;
 const generation=wikiLoadGeneration,controller=new AbortController();
 wikiLoadController=controller;
 // Skill explanations are public but not required on the home screen.
 // Start their pinned same-origin JS fetch alongside the six remaining
 // D1 Wiki datasets, not after indexing them. The fulfilled envelope
 // prevents an unhandled rejection while the catalog is in flight.
 const insightsLoader=window.PandoraWikiInsightsLoader;
 if(!insightsLoader?.ensure)throw Error('Модуль пояснений навыков недоступен');
 const insightsPending=insightsLoader.ensure()
  .then(()=>({ok:true}),error=>({ok:false,error}));
 const pending=(async()=>{
  // Owner edits rebuild from the already validated snapshot: no redundant
  // round-trip of all 11 D1 datasets for each double-click edit.
  if(!wikiBaseData){
   let loaded;
   // Never show an archive as a current Wiki snapshot. Archive mode is
  // available only after an explicit user choice on the startup screen.
   try{loaded=await window.PandoraWikiCatalog.load({
    api:API,fetcher:catalogArchived?fetch:window.PandoraStudioLiveRead.get,
    timeout:30000,strict:!catalogArchived,preferLocal:catalogArchived,
    signal:controller.signal,
    // The active Hero catalog has already passed D1 provenance and integrity
    // gates for six Wiki datasets. The Wiki validates the other six against
    // this exact published snapshot; no archive or cross-version mix is allowed.
    verified:!catalogArchived&&activeCatalogSnapshot&&catalogSource&&
     !liveGateReason?{snapshot:activeCatalogSnapshot,data:catalogSource}:null})}
   catch(error){
    if(generation!==wikiLoadGeneration)return loadWiki();
    handleWikiSnapshotConflict(error);
    throw error;
   }
   if(generation!==wikiLoadGeneration)return loadWiki();
   wikiBaseData=loaded.data;
  }
  // An incomplete skill-insights bundle would silently omit real source
  // evidence. Fail this Wiki load and offer its existing Retry action instead.
  const insightsOutcome=await insightsPending;
  // A stale load cannot announce an optional-script failure after a newer
  // Wiki generation has already recovered. Keep the same D1 cancellation
  // and current-loader retry behavior used for snapshot races.
  if(generation!==wikiLoadGeneration)return loadWiki();
  if(!insightsOutcome.ok)throw insightsOutcome.error;
  const loaded={data:wikiBaseData};
  const skills={...loaded.data.skills};
  for(const [key,value] of Object.entries(override)){
   const parsed=/^(skill|skilldesc)\.([a-zA-Z0-9_-]{1,32})\.([0-9]{1,12})$/.exec(key);
   if(parsed&&skills[parsed[3]]&&typeof value==='string'&&value.trim())
    skills[parsed[3]]={...skills[parsed[3]], [parsed[1]==='skill'?'name':'desc']:value};
  }
  const ownerAcquisitions={};
  for(const [key,value] of Object.entries(override)){
   const match=/^acquireedit\.([0-9]{1,15})$/.exec(key);
   if(!match||!loaded.data.items?.[match[1]]||typeof value!=='string')continue;
   try{
    const rows=JSON.parse(value);
    if(Array.isArray(rows))ownerAcquisitions[match[1]]=rows.filter(row=>
     row&&['npc','monster'].includes(row.type)&&
      typeof row.id==='string'&&/^[1-9][0-9]{0,14}$/.test(row.id)&&
      (row.p==null||row.type==='monster'&&Number.isFinite(row.p)&&row.p>=0&&row.p<=100)).slice(0,24);
   }catch{/* Damaged overrides must not break the original encyclopedia. */}
  }
  const source={...loaded.data,skills,ownerAcquisitions,
   maps:{...loaded.data.maps,...(window.PandoraHistoricalMaps?.records()||{})},
   trades:window.PandoraStudioTradeOwnerData.apply(
    loaded.data.trades,loaded.data.items,override),
   items:window.PandoraStudioItemOwnerEditor.applyItems(loaded.data.items,override)};
  const resolved=window.PandoraWikiOwnerData.apply(source,override);
  const index=window.PandoraWikiData.build(resolved);
  if(generation!==wikiLoadGeneration)return loadWiki();
  wikiData=resolved;
  wikiIndex=index;
  // Skills offer an explicit "All / Variants" source-record view: retain
  // the exact requested ID, including after F5 and direct wiki hyperlinks.
  // Other encyclopedia chapters still use their canonical entries.
  if(wikiSelection.id!=null&&!['honor','skill'].includes(wikiSelection.type))
   wikiSelection.id=index.canonical(wikiSelection.type,wikiSelection.id);
  return index;
 })();
 wikiPending=pending;
 try{return await pending}
 finally{
  if(wikiPending===pending)wikiPending=null;
  if(wikiLoadController===controller)wikiLoadController=null;
 }
}
// Every navigation entry owns its own source position. Honor, linked items,
// maps, NPCs and PvP wars all restore through the SAME history mechanism.
function syncWikiListTop(browse,button,top=browse.scrollTop){
 const far=top>Math.max(360,browse.clientHeight*.85);
 button.hidden=!far||browse.scrollHeight<=browse.clientHeight+40;
}
function wikiPosition(){
 if(activeTab!=='wiki'||wikiHomeOpen||!$('detailPanel')?.classList.contains('is-open'))return null;
 return{
  chapter:wikiSelection.type,id:wikiSelection.id,
  inner:$('detailContent')?.scrollTop||0,
  browse:$('detailContent')?.querySelector('.wiki-list')?.scrollTop||0,
  article:$('detailContent')?.querySelector('.wiki-page')?.scrollTop||0,
  search:wikiSearch,shown:wikiShown,itemType:wikiItemType,skillFilter:wikiSkillFilter,
  itemLayout:wikiItemLayout,catalogWidth:wikiCatalogWidth,catalogExplicit:wikiCatalogExplicit,
  elementFilter:wikiElementFilter,effectFilter:wikiEffectFilter,
  eligibility:wikiItemEligibility,
  catalogFilters:window.PandoraWikiData.normalizeCatalogFilters?.(wikiCatalogFilters)||{},
  articleState:typeof captureWikiArticleState==='function'?captureWikiArticleState():null
 };
}
function saveWikiHistory(){
 if(wikiHistoryRestoring||activeTab!=='wiki'||!$('detailPanel')?.classList.contains('is-open'))return;
 const root=$('detailContent');
 if(wikiHomeOpen?!root?.querySelector('.wiki-home'):!root?.querySelector('.wiki-layout'))return;
 const previous=history.state&&typeof history.state==='object'?history.state:{},position=wikiPosition();
 const next={...previous,psWikiHome:wikiHomeOpen,psWikiPosition:position,
  psWikiList:position?.id==null&&position?{...position,type:position.chapter}:null,
  psWikiCatalog:validWikiCatalogOrigin(wikiCatalogOrigin)};
 // Refresh the existing history entry. Filters and layouts do not create
 // extra Back steps; passive scrolling is coalesced by saveView.
 if(JSON.stringify(next)!==JSON.stringify(previous))
  try{history.replaceState(next,'',location.href)}catch{/* A browser history quota must not break reading. */}
}
function cancelWikiPositionRestore(){
 wikiHistoryRestoreEpoch++;wikiHistoryRestoring=false;
 if(wikiHistoryScrollTimer!==null)clearTimeout(wikiHistoryScrollTimer);
 wikiHistoryScrollTimer=null;
}
function restoreWikiFilters(state,type,id){
 const position=state?.psWikiPosition;
 if(!position||position.chapter!==type||String(position.id??'')!==String(id??''))return false;
 const fingerprint=()=>JSON.stringify([wikiSearch,wikiShown,wikiItemType,wikiSkillFilter,
  wikiItemLayout,wikiCatalogWidth,wikiCatalogExplicit,wikiElementFilter,wikiEffectFilter,
  wikiItemEligibility,wikiCatalogFilters]);
 const before=fingerprint();
 if(typeof position.search==='string')wikiSearch=position.search;
 if(Number.isInteger(position.shown)&&position.shown>=100)wikiShown=position.shown;
 if(type==='item'&&typeof position.itemType==='string')
  wikiItemType=position.itemType;
 if(type==='skill'&&Object.hasOwn(window.PandoraWikiSkillFilters.names,
  position.skillFilter||''))wikiSkillFilter=position.skillFilter;
 if(['list','grid'].includes(position.itemLayout))wikiItemLayout=position.itemLayout;
 wikiCatalogExplicit=position.catalogExplicit===true&&position.catalogWidth==='full';
 wikiCatalogWidth=wikiCatalogExplicit?'full':'split';
 if(typeof position.elementFilter==='string')wikiElementFilter=position.elementFilter;
 if(typeof position.effectFilter==='string')wikiEffectFilter=position.effectFilter;
 if(typeof position.eligibility==='string')wikiItemEligibility=position.eligibility;
 if(position.catalogFilters&&window.PandoraWikiData.normalizeCatalogFilters)
  wikiCatalogFilters=window.PandoraWikiData.normalizeCatalogFilters(position.catalogFilters);
 const articleChanged=typeof restoreWikiArticleState==='function'&&
  restoreWikiArticleState(position,type,id);
 return before!==fingerprint()||articleChanged;
}
function restoreWikiPosition(state){
 const position=state?.psWikiPosition;
 const {type,id}=wikiSelection,home=wikiHomeOpen,epoch=++wikiHistoryRestoreEpoch;
 wikiHistoryRestoring=true;
 if(wikiHistoryScrollTimer!==null)clearTimeout(wikiHistoryScrollTimer);
 wikiHistoryScrollTimer=null;
 const waitForContent=async()=>{
  let pending;
  do{pending=wikiRenderPending;await pending}
  while(epoch===wikiHistoryRestoreEpoch&&pending!==wikiRenderPending);
 };
 // React to completed DOM reconstruction, never restore the outgoing article.
 void waitForContent().then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(epoch!==wikiHistoryRestoreEpoch)return;
  if(activeTab!=='wiki'||wikiHomeOpen!==home||wikiSelection.type!==type||wikiSelection.id!==id){
   wikiHistoryRestoring=false;return;
  }
  if(!position||position.chapter!==type||String(position.id??'')!==String(id??'')){
   wikiHistoryRestoring=false;saveView();return;
  }
  const scroller=$('detailContent');
  if(scroller&&Number.isFinite(position.inner))
   scroller.scrollTo({top:Math.max(0,position.inner),behavior:'instant'});
  const browse=scroller?.querySelector('.wiki-list');
  if(browse&&Number.isFinite(position.browse)){
   const top=Math.max(0,position.browse),button=browse.parentElement?.querySelector('.wiki-list-top');
   // Reserve the footer before assigning scrollTop. Otherwise the browser
   // clamps a near-bottom position against the taller, footer-less viewport.
   if(button)syncWikiListTop(browse,button,top);
   browse.scrollTop=top;
  }
  const article=scroller?.querySelector('.wiki-page');
  if(article&&Number.isFinite(position.article))
   article.scrollTop=Math.max(0,position.article);
  if(position.focusId!=null){
   const row=[...(browse?.querySelectorAll('[data-wiki-record]')||[])].find(
    node=>node.dataset.wikiRecord===String(position.focusId));
   row?.focus({preventScroll:true});
  }
  wikiHistoryRestoring=false;saveView();
 })),()=>{if(epoch===wikiHistoryRestoreEpoch)wikiHistoryRestoring=false});
}
function openWiki(type,id,highlight=null){
 cancelWikiPositionRestore();
 const ongoing=activeTab==='wiki'&&!wikiHomeOpen&&$('detailPanel')?.classList.contains('is-open');
 const fromPosition=wikiPosition();
 const fromCatalog=fromPosition&&fromPosition.id==null?
  (wikiCatalogExplicit&&wikiCatalogWidth==='full'?
   {...fromPosition,catalogWidth:'full',catalogExplicit:true,focusId:String(id)}:null):
  ongoing?validWikiCatalogOrigin(wikiCatalogOrigin):null;
 const fromView={tab:activeTab,
  open:Boolean($('detailPanel')?.classList.contains('is-open')),
  selection:activeTab==='wiki'?{...wikiSelection}:null,
  search:activeTab==='wiki'?wikiSearch:'',
  shown:activeTab==='wiki'?wikiShown:100,
  skillFilter:wikiSkillFilter,home:wikiHomeOpen};
 const sameCategory=ongoing&&wikiSelection.type===type&&
  typeof wikiRenderSelected==='function'&&wikiRenderedRoot?.isConnected&&wikiIndex;
 if(activeTab!=='wiki'||wikiSelection.type!==type){wikiSearch='';wikiShown=100;wikiItemLayout='list'}
 if(!ongoing){wikiCatalogExplicit=false;wikiCatalogWidth='split'}
 wikiCatalogOrigin=activeTab==='wiki'?fromCatalog:null;
 wikiHomeOpen=false;
 wikiSelection={type,id:String(id),highlight:highlight==null?null:String(highlight)};
 activeTab='wiki';
 for(const btn of document.querySelectorAll('[data-tab]'))btn.classList.toggle('active',btn.dataset.tab==='wiki');
 // Capture the view before the first deep-link navigation. Browser Back
 // must return to the actual list or previous chapter, not a stale wiki page.
 const destination='#wiki/'+encodeURIComponent(type)+'/'+encodeURIComponent(id)+
  (highlight!=null?'/'+encodeURIComponent(highlight):'');
 const fromBrowse=Boolean(fromPosition&&fromPosition.id==null);
 if(location.hash!==destination||fromBrowse){
  const oldState=history.state&&typeof history.state==='object'?history.state:{};
  history.replaceState({...oldState,psWikiPosition:fromPosition,
   ...(!ongoing?{psWikiHome:false,psWikiList:null,psWikiCatalog:null,psWikiEntry:false}:{}),
   ...(fromBrowse?{psWikiList:{...fromPosition,type:fromPosition.chapter},
    psWikiHome:false,psWikiEntry:false,psWikiCatalog:null}:{}),
   ...(!ongoing||!location.hash.startsWith('#wiki/')?{psWikiReturn:fromView}:{})},'',
   fromBrowse?location.pathname+location.search:location.href);
  // A new article owns a fresh local query; only Back/Forward/F5 restores
  // that earlier entry's NPC/map search and expanded exchange rows.
  if(typeof restoreWikiArticleState==='function')
   restoreWikiArticleState({chapter:type,id:String(id),articleState:null},type,String(id));
  // pushState doesn't emit popstate/hashchange. The destination gets its
  // own empty position, filled only when the reader navigates elsewhere.
  history.pushState({...history.state,psWikiHome:false,psWikiList:null,psWikiEntry:true,psWikiPosition:null,
   psWikiCatalog:wikiCatalogOrigin},
   '',destination);
 }else history.replaceState({...history.state,psWikiHome:false,psWikiCatalog:wikiCatalogOrigin},'',location.href);
 if(sameCategory)wikiRenderSelected({revealSelection:true});
 else renderDetails();
 $('detailContent').scrollTo({top:0,behavior:'instant'});
 if(!$('detailPanel')?.classList.contains('is-open'))showWorkbench();
 // On narrow screens the article is stacked BELOW a long entry list.
 // Selecting a record should reveal the requested article without making
 // readers manually scroll past the list. Desktop and history restoration
 // stay unchanged. Keep the navigation guard if another record is selected.
 if(window.matchMedia?.('(max-width: 780px)')?.matches){
  const wanted=String(id);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(activeTab!=='wiki'||wikiSelection.type!==type||
      wikiSelection.id!==wanted||!$('detailPanel')?.classList.contains('is-open'))return;
   $('detailContent')?.querySelector('.wiki-layout .wiki-page')?.scrollIntoView({
    block:'start',inline:'nearest',behavior:'instant'});
  }));
 }
 saveView();
}
function openWikiChapterList({chapter=wikiSelection.type,itemType=null,fresh=false,position=null}={}){
 cancelWikiPositionRestore();
 if(!['item','monster','map','npc','chest','skill','soul','instance','honor'].includes(chapter))return;
 const previous=history.state&&typeof history.state==='object'?history.state:{};
 // Capture the article position *before* pushing a chapter-list entry.
 // Without this, browser Back returns to the article but loses its scroll.
 history.replaceState({...previous,psWikiPosition:wikiPosition()},'',location.href);
 if(fresh){wikiSearch='';wikiShown=100;wikiItemLayout='list'}
 if(itemType!==null)wikiItemType=itemType;
 if(position)restoreWikiFilters({psWikiPosition:position},chapter,null);
 const listView={type:chapter,itemType:wikiItemType,search:wikiSearch,
  skillFilter:wikiSkillFilter,shown:wikiShown,itemLayout:wikiItemLayout,
  catalogWidth:wikiCatalogWidth,catalogExplicit:wikiCatalogExplicit,elementFilter:wikiElementFilter,
  effectFilter:wikiEffectFilter,eligibility:wikiItemEligibility,
  catalogFilters:window.PandoraWikiData.normalizeCatalogFilters?.(wikiCatalogFilters)||{}};
 wikiCatalogOrigin=null;wikiHomeOpen=false;
 // Do not carry the article position onto the newly opened chapter list.
 history.pushState({...previous,psWikiHome:false,psWikiPosition:position,psWikiEntry:false,
  psWikiList:listView,psWikiCatalog:null},'',
  location.pathname+location.search);
 wikiSelection={type:chapter,id:null,highlight:null};
 activeTab='wiki';
 for(const btn of document.querySelectorAll('[data-tab]'))
  btn.classList.toggle('active',btn.dataset.tab==='wiki');
 renderDetails();
 if(!$('detailPanel')?.classList.contains('is-open'))showWorkbench();
 if(position)restoreWikiPosition(history.state);
 saveView();
}
function returnWikiCatalog(){
 const origin=validWikiCatalogOrigin(wikiCatalogOrigin);
 if(!origin)return;
 openWikiChapterList({chapter:origin.chapter,
  position:{...origin,id:null,catalogWidth:'full',catalogExplicit:true,article:0,
   inner:origin.inner,focusId:origin.focusId??origin.id}});
}
function validWikiCatalogOrigin(value){
 return value&&typeof value==='object'&&value.catalogExplicit===true&&
  value.catalogWidth==='full'&&value.id==null&&
  ['item','monster','map','npc','chest','skill','soul','instance','honor'].includes(value.chapter)?value:null;
}
function resetWikiHome(){
 wikiHomeOpen=true;wikiRenderSelected=null;
 wikiCatalogWidth='split';wikiCatalogExplicit=false;wikiCatalogOrigin=null;
 wikiItemLayout='list';wikiSelection={type:'item',id:null,highlight:null};
}
function openWikiHome(){
 cancelWikiPositionRestore();
 history.replaceState({...history.state,psWikiPosition:wikiPosition()},'',location.href);
 history.pushState({...history.state,psWikiHome:true,psHomeQuery:null,psWikiList:null,
  psWikiEntry:false,psWikiPosition:null,psWikiCatalog:null},'',location.pathname+location.search);
 resetWikiHome();activeTab='wiki';renderDetails();
 if(!$('detailPanel')?.classList.contains('is-open'))showWorkbench();
 $('detailContent').scrollTop=0;saveView();
}
function wikiHomeButton(){
 return h('button',{type:'button',class:'wiki-home-return',onclick:openWikiHome},[
  window.PandoraStudioIcons?.create('book'),
  bindOwnerInterfaceText(h('span'),'wiki-ui','chaptersReturn','Разделы','Chapters')]);
}
function wikiCatalogButton(className){
 return h('button',{type:'button',class:className,onclick:returnWikiCatalog},[
  window.PandoraStudioIcons?.create('arrow-left'),
  bindOwnerInterfaceText(h('span'),'wiki-ui','catalogReturn','Весь каталог','Full catalog')]);
}
// One Back action and one neutral label everywhere. The destination depends
// on the actual history entry, never on the currently displayed record type.
function wikiBackButton(){
 const label=lang==='en'?'← Back':'← Назад';
 const button=h('button',{type:'button',class:'wiki-return-button',
  text:label,'aria-label':label,onclick:()=>{
   if(location.hash.startsWith('#wiki/')&&history.state?.psWikiEntry===true)
    {saveWikiHistory();history.back()}
   else openWikiChapterList();
  }});
 bindOwnerInterfaceText(button,'wiki-ui','backLabel','← Назад','← Back');
 bindOwnerInterfaceText(button,'wiki-ui','backLabel','← Назад','← Back','aria-label');
 return button;
}
function wikiLink(text,type,id,highlight=null,beforeOpen=null){
 // A skill ID identifies a specific version with potentially different
 // MP costs and effects. Preserve it in Wiki links, even if the canonical
 // primary skill has the same name. Other chapters keep deduplication.
 const displayId=type==='skill'?String(id):
  wikiIndex?.canonical?.(type,id)||String(id);
 const href='#wiki/'+encodeURIComponent(type)+'/'+encodeURIComponent(displayId)+(highlight==null?'':'/'+encodeURIComponent(highlight));
 const link=h('a',{class:'wiki-link',href,text,onclick:event=>{
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  // Only an ordinary unmodified navigation focuses the source variant.
  // Middle-click/new tab/modified clicks retain their normal canonical link.
  if(typeof beforeOpen==='function')beforeOpen(displayId);
  openWiki(type,displayId,highlight);
 }});
 // References inside item, Soul, NPC, monster and recipe articles use the
 // same rich skill preview as Hero Path, rather than plain text or titles.
 if(type==='skill'&&typeof window!=='undefined')
  window.PandoraSkillPreview?.attach(link,displayId);
 return link;
}
// The shared search policy protects this field and all other native searches.
function guardEncyclopediaSearch(input){
 return window.PandoraSearchField?.prepare(input)||input;
}
// Transient controls belong to the current History API article entry. This is
// one live render state, not another navigation stack or persistent game data.
let wikiArticleLocalState=null;
function normalizedWikiArticleState(value,type,id){
 if(!['npc','map'].includes(type)||id==null)return null;
 const match=value&&value.type===type&&String(value.id)===String(id);
 return {type,id:String(id),
  npcQuery:match&&type==='npc'?String(value.npcQuery||'').slice(0,120):'',
  mapQuery:match&&type==='map'?String(value.mapQuery||'').slice(0,120):'',
  expandedTrades:match&&type==='npc'&&Array.isArray(value.expandedTrades)?
   [...new Set(value.expandedTrades.filter(key=>typeof key==='string'&&
    /^[0-9]{1,15}$/.test(key)))].slice(0,200):[]};
}
function captureWikiArticleState(){
 if(activeTab!=='wiki'||wikiSelection.id==null)return null;
 return normalizedWikiArticleState(wikiArticleLocalState,
  wikiSelection.type,wikiSelection.id);
}
function restoreWikiArticleState(position,type,id){
 if(!position||position.chapter!==type||String(position.id??'')!==String(id??''))return false;
 const next=normalizedWikiArticleState(position.articleState,type,id);
 const changed=JSON.stringify(next)!==JSON.stringify(wikiArticleLocalState);
 wikiArticleLocalState=next;
 return changed;
}
function wikiArticleStateFor(type,id){
 if(wikiArticleLocalState?.type!==type||wikiArticleLocalState?.id!==String(id)){
  const saved=history.state?.psWikiPosition;
  wikiArticleLocalState=normalizedWikiArticleState(
   saved?.chapter===type&&String(saved.id)===String(id)?saved.articleState:null,type,id);
 }
 return wikiArticleLocalState;
}
// The title page is shared by every build and language. Never use a race
// portrait (or a remote URL) as its default or as its failure fallback.
const wikiCoverKey='visual.wikiCover';
const wikiSeal=()=>h('img',{class:'folio-seal',src:'assets/wiki/folio/seal.svg',alt:''});
const coverRatios=Object.freeze({oval:.86,arch:.94,panel:1.58});
function readWikiCover(raw){
 if(!raw||typeof raw!=='string'||raw.length>96000)return null;
 try{
  const c=JSON.parse(raw);
  if(!c||!Object.hasOwn(coverRatios,c.shape)||!['contain','cover'].includes(c.mode)||
   ![c.x,c.y,c.zoom].every(Number.isInteger)||Math.abs(c.x)>1000||Math.abs(c.y)>1000||
   c.zoom<100||c.zoom>450||typeof c.src!=='string'||
   !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(c.src))return null;
  return c;
 }catch{return null}
}
// Identical relative offsets in the editor and the book at every viewport.
// Use intrinsic dimensions only. Moving the crop never forces a layout read.
function renderWikiCrop(frame,c){
 frame.classList.add('folio-crop');
 const aspect=coverRatios[c.shape];
 frame.dataset.shape=c.shape;
 frame.style.setProperty('--cover-ar',aspect);
 let img=frame.querySelector('img');
 if(!img||img.getAttribute('src')!==c.src){
  img=h('img',{alt:'',decoding:'async',draggable:'false'});
  frame.replaceChildren(img);
 }
 const position=()=>{
  if(!img.naturalWidth||!img.naturalHeight)return;
  const ratio=img.naturalWidth/img.naturalHeight/aspect;
  const height=(c.mode==='cover'?Math.max(1,1/ratio):Math.min(1,1/ratio))*c.zoom/100;
  const width=ratio*height;
  const offset=(size,pan)=>((1-size)+Math.abs(1-size)*pan/1000)*50+'%';
  Object.assign(img.style,{width:width*100+'%',height:height*100+'%',
   left:offset(width,c.x),top:offset(height,c.y),visibility:'visible'});
 };
 img.onload=position;
 if(!img.hasAttribute('src')){
  img.style.visibility='hidden';
  img.onerror=()=>{if(frame.parentElement?.classList.contains('folio-art'))frame.replaceWith(wikiSeal())};
  img.src=c.src;
 }
 if(img.complete)position();
}
function renderWikiArtwork(holder){
 if(!holder)return;
 const c=readWikiCover(activeOverride(wikiCoverKey));
 if(!c){holder.replaceChildren(wikiSeal());return}
 const frame=h('div');
 holder.replaceChildren(frame);
 renderWikiCrop(frame,c);
}
function refreshWikiArtwork(){
 renderWikiArtwork($('detailContent')?.querySelector('.wiki-home .folio-art'));
}
async function editWikiArtwork(button){
 if(!adminToken||!adminEditing||button.disabled||ownerSaveInFlight())return;
 const token=adminToken;
 const current=()=>adminEditing&&adminToken===token;
 button.disabled=true;
 let editor;
 try{editor=await window.PandoraStudioOwnerToolsLoader.ensureWikiCover()}
 catch{
  if(current())showStudioToast(lang==='en'?'Could not open the cover editor. Try again.':
   'Не удалось открыть редактор обложки. Попробуй ещё раз.','warning');
  return;
 }finally{button.disabled=false}
 if(!current()||!button.isConnected||!$('detailPanel').classList.contains('is-open')||
  !$('modalRoot').hidden||ownerSaveInFlight())return;
 const key=wikiCoverKey,before=activeOverride(key);
 button.focus({preventScroll:true});
 editor.open({h,modal,lang,previous:before,seal:wikiSeal,renderCrop:renderWikiCrop,
  save:async after=>{
   if(!current())throw Error(lang==='en'?'Sign in again to edit the cover.':'Войди снова, чтобы изменить обложку.');
   if(ownerSaveInFlight()||activeOverride(key)!==before)
    throw Error(lang==='en'?'Reopen the cover editor after the current changes are saved.':
     'Дождись сохранения изменений и открой редактор обложки заново.');
   if(after===before)return;
   if(after!==null&&!readWikiCover(after))throw Error(lang==='en'?'Check the selected picture.':'Проверь выбранную картинку.');
   editIsSaving=true;
   try{
    await apiRequest(after===null?'/api/admin/reset':'/api/admin/override',
     after===null?{key}:{key,value:after},token,{verifyUncertain:true});
    if(after===null)delete override[key];else override[key]=after;
    if(current())ownerEdits.push({key,before,after});
    refreshWikiArtwork();
   }finally{editIsSaving=false;refreshOwnerUI()}
  }
 });
}
function wikiFrontispiece(categories){
 const art=h('div',{class:'folio-art','aria-hidden':'true'});
 renderWikiArtwork(art);
 const glyph=h('span',{class:'folio-chapter-icon'});
 const number=h('small'),name=h('b',{class:'folio-chapter-name'});
 const mark=h('div',{class:'folio-chapter-mark','aria-hidden':'true'},[
  h('img',{src:'assets/wiki/folio/chapter.svg',alt:''}),glyph,
  h('div',{class:'folio-chapter-caption'},[number,name])]);
 const holder=h('div',{class:'folio-portrait'},[art,mark]);
 // Reuse chapter text and glyphs, including owner overrides. The static
 // artwork stays mounted during hover. No delayed callbacks or extra reads.
 let hovered=null,focused=null,shown=null;
 function sync(){
  const target=hovered||focused;
  if(target===shown)return;
  shown=target;
  holder.classList.toggle('is-chapter',Boolean(target));
  if(!target)return;
  const icon=target.querySelector('.folio-emblem svg');
  glyph.replaceChildren(...(icon?[icon.cloneNode(true)]:[]));
  number.textContent=(lang==='en'?'Chapter ':'Глава ')+target.querySelector('.folio-number').textContent;
  name.textContent=target.querySelector('.wiki-category-text')?.textContent||'';
 }
 const chapter=node=>node?.closest?.('.wiki-home-chapters [data-wiki-chapter]')||null;
 // Touch browsers can synthesize mouse-over at the old pointer position
 // when the modal disappears. Only actual hover movement previews a chapter.
 categories.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||!window.matchMedia('(any-hover: hover)').matches)return;
  hovered=chapter(e.target);sync();
 });
 categories.addEventListener('pointerleave',()=>{hovered=null;sync()});
 categories.addEventListener('pointercancel',()=>{hovered=null;sync()});
 categories.addEventListener('focusin',e=>{
  focused=e.target.matches(':focus-visible')?chapter(e.target):null;
  if(focused)hovered=null;
  sync();
 });
 categories.addEventListener('focusout',()=>{focused=null;sync()});
 if(adminEditing&&adminToken){
  const button=h('button',{class:'folio-cover-edit',type:'button',
   'aria-label':lang==='en'?'Change encyclopedia cover':'Изменить обложку энциклопедии',
   'aria-keyshortcuts':'F2'},[window.PandoraStudioIcons?.create('edit'),
    h('span',{text:lang==='en'?'Change':'Изменить'})]);
  button.onclick=()=>editWikiArtwork(button);
  button.onkeydown=e=>{
   if(e.key==='F2'){e.preventDefault();e.stopPropagation();editWikiArtwork(button)}
  };
  holder.ondblclick=e=>{if(!button.contains(e.target))editWikiArtwork(button)};
  holder.append(button);
 }
 return holder;
}


function renderWiki(root){
 // Keep the original public renderer entrypoint for all existing navigation,
 // owner refresh, and test contracts; the parallel CSS/data path can supply
 // its first failed source read through a dedicated internal implementation.
 return renderWikiWithSource(root);
}
function renderWikiWithSource(root,initialSourceError=null,initialHonor=null){
 // Unsubscribe previous Honor scroll tracking when a chapter is replaced.
 // Owner inline re-renders separately restart their own listener.
 window.PandoraHonorView?.stopObserving?.();
 const generation=wikiStyleViewGeneration;
 const currentView=()=>generation===wikiStyleViewGeneration&&root.isConnected&&activeTab==='wiki';
 wikiRenderedRoot=root;
 const browse=h('div',{class:'wiki-list'}),detail=h('article',{class:'wiki-page'});
 // Catalog width is independent of List/Grid. Keep the mounted list beside
 // an article; a separate catalog action restores the reader's browse context.
 const listPanel=h('div',{class:'wiki-list-panel'});
 const listTop=h('button',{type:'button',class:'wiki-list-top',
  text:lang==='en'?'↑ Back to top':'↑ В начало списка',hidden:true,
  'aria-label':lang==='en'?'Scroll the encyclopedia list to the beginning':
   'Прокрутить список энциклопедии к началу'});
 const updateListTop=()=>syncWikiListTop(browse,listTop);
 listTop.addEventListener('click',()=>{
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  browse.scrollTo({top:0,behavior:reduced?'instant':'smooth'});
  if(reduced)updateListTop();
 });
 browse.addEventListener('scroll',updateListTop,{passive:true});
 browse.addEventListener('scroll',saveView,{passive:true});
 detail.addEventListener('scroll',saveView,{passive:true});
 detail.addEventListener('input',()=>saveView());
 detail.addEventListener('change',()=>saveView());
 detail.addEventListener('toggle',()=>queueMicrotask(saveView),true);
 bindOwnerInterfaceText(listTop,'wiki-ui','backTop',
  '↑ В начало списка','↑ Back to top');
 bindOwnerInterfaceText(listTop,'wiki-ui','backTopAria',
  'Прокрутить список энциклопедии к началу',
  'Scroll the encyclopedia list to the beginning','aria-label');
 listPanel.append(browse,listTop);
 const controls=h('div',{class:'wiki-controls'}),
  categories=h('div',{class:'wiki-categories',role:'group',
   'aria-label':wikiHomeOpen?(lang==='en'?'Encyclopedia chapters':'Разделы Энциклопедии'):
    lang==='en'?'Encyclopedia chapters; scroll horizontally on mobile':
     'Разделы Энциклопедии; на телефоне прокручиваются горизонтально'});
 const wt=(ru,en)=>lang==='en'?en:ru;
 controls.addEventListener('change',()=>saveView());
 controls.addEventListener('input',()=>saveView());
 const browserToolbar=h('div',{class:'wiki-browser-toolbar'});
 const ownerTools=adminEditing&&adminToken?h('details',{class:'wiki-owner-tools'}):null;
 const ownerToolsBody=ownerTools?h('div',{class:'wiki-owner-tools-body'}):null;
 if(ownerTools){
  ownerTools.open=wikiOwnerToolsExpanded;
  ownerTools.append(h('summary',{text:wt('Инструменты раздела','Chapter tools')}),ownerToolsBody);
  ownerTools.addEventListener('toggle',()=>{
   if(ownerTools.isConnected)wikiOwnerToolsExpanded=ownerTools.open;
  });
 }
 const wikiTitle=(group,key,ru,en)=>
  window.PandoraWikiLabels?.value(override,group,key,lang)||wt(ru,en);
 // Render native option values and editorial captions from one set of defaults.
 // The immutable filter ID drives search; author edits change only visible RU/EN copy.
 const wikiFilterCopyRows=[];
 const filterFamilyNames=Object.freeze({
  EquipmentType:['Вид предмета','Item type'],
  HeroEligibility:['Совместимость','Compatibility'],
  WeaponElement:['Стихия','Element'],
  UtilityEffect:['Тип эффекта','Effect category']
 });
 const filterCopyKey=(family,id)=>'filter'+family+id[0].toUpperCase()+id.slice(1);
 const addFilterOptions=(picker,family,rows,selected)=>{
  for(const [id,ru,en] of rows){
   const key=filterCopyKey(family,id);
   const option=h('option',{value:id});
   option.selected=id===selected;
   bindOwnerInterfaceText(option,'wiki-ui',key,ru,en);
   picker.append(option);
   if(adminEditing&&adminToken){
    const familyNames=filterFamilyNames[family];
    wikiFilterCopyRows.push([key,ru,en,
     familyNames[0]+' · '+ru,familyNames[1]+' · '+en]);
   }
  }
 };
 const addFilterName=(picker,key,ru,en)=>{
  bindOwnerInterfaceText(picker,'wiki-ui',key,ru,en,'aria-label');
  if(adminEditing&&adminToken)wikiFilterCopyRows.push([key,ru,en,ru,en]);
 };
 const catalogCopyRows=[
  ['catalogFilterLevel','Уровень','Level'],
  ['catalogFilterMinLevel','Уровень монстра от','Minimum monster level'],
  ['catalogFilterMaxLevel','Уровень монстра до','Maximum monster level'],
  ['catalogFilterFrom','от','from'],['catalogFilterTo','до','to'],
  ['catalogFilterLocation','Локация','Location'],
  ['catalogFilterAllLocations','Все локации','All locations'],
  ['catalogFilterLoot','С добычей','Has loot'],
  ['catalogFilterPurpose','Назначение NPC','NPC purpose'],
  ['catalogFilterAllPurposes','Любое назначение','All purposes'],
  ['catalogFilterTradePurpose','Обмен предметов','Item exchange'],
  ['catalogFilterChestPurpose','Открытие сундуков','Chest opening'],
  ['catalogFilterServicePurpose','Другие услуги','Other services'],
  ['catalogFilterClass','Класс','Class'],
  ['catalogFilterAllClasses','Все классы','All classes'],
  ['catalogFilterRewardLevel','Награда за уровень','Level reward'],
  ['catalogFilterAllRewardLevels','Награда: любой уровень','Reward: any level'],
  ['catalogFilterSource','Способ получения','Acquisition source'],
  ['catalogFilterAllSources','Все источники','All sources'],
  ['catalogFilterLevelSource','За достижение уровня','Level reward'],
  ['catalogFilterMonsterSource','Добыча монстра','Monster loot'],
  ['catalogFilterNpcSource','У NPC','From NPC'],
  ['catalogFilterChestSource','Из другого сундука','From another chest'],
  ['catalogFilterMapSource','В локации','In a location'],
  ['catalogFilterBranch','Ветка умений','Skill branch'],
  ['catalogFilterAllBranches','Все ветки','All branches'],
  ['catalogFilterSkillKind','Действие умения','Skill activation'],
  ['catalogFilterAllSkillKinds','Любой тип действия','Any activation type'],
  ['catalogFilterActive','Активные','Active'],
  ['catalogFilterPassive','Пассивные','Passive'],
  ['catalogFilterSoulSlot','Куда вставляется','Compatible equipment'],
  ['catalogFilterAllSoulSlots','Любая экипировка','All equipment'],
  ['catalogFilterSoulEffect','Эффект души','Soul effect'],
  ['catalogFilterAllSoulEffects','Все эффекты','All effects'],
  ['catalogFilterAttack','Атака','Attack'],['catalogFilterDefense','Защита','Defense'],
  ['catalogFilterAttributes','Характеристики','Attributes'],
  ['catalogFilterResistance','Сопротивления','Resistances'],
  ['catalogFilterReset','Сбросить фильтры','Reset filters'],
  ['catalogLevel','Ур.','Lv.'],['catalogAttack','Атака','Attack'],
  ['catalogDefense','Защита','Defense'],['catalogSoulSlots','Души','Souls'],
  ['catalogNpcCount','NPC','NPC'],['catalogMonsterCount','Монстры','Monsters'],
  ['catalogQuest','Сценарий задания','Quest scenario'],
  ['catalogCity','Город Астир','Astir city'],['catalogNation','Государство','Nation']
 ];
 for(const slot of new Set([...slotKeys,'accessory']))catalogCopyRows.push([
  'catalogSlot'+slot[0].toUpperCase()+slot.slice(1),
  window.PandoraItemPresentation.slotLabel(slot,'ru'),
  window.PandoraItemPresentation.slotLabel(slot,'en')]);
 const catalogCopyById=new Map(catalogCopyRows.map(row=>[row[0],row]));
 const catalogBind=(node,key,attribute='text')=>{
  const [,ru,en]=catalogCopyById.get(key);
  return bindOwnerInterfaceText(node,'wiki-ui',key,ru,en,attribute);
 };
 const catalogCopy=key=>{
  const [,ru,en]=catalogCopyById.get(key);return ownerCopy('wiki-ui',key,ru,en);
 };
 const catalogFilterControls=new Map();
 let catalogFilterReset=null;
 const setCatalogFilter=(key,value)=>{
  wikiCatalogFilters=window.PandoraWikiData.normalizeCatalogFilters(wikiCatalogFilters);
  wikiCatalogFilters[wikiSelection.type][key]=value;
  wikiSelection={...wikiSelection,id:null,highlight:null};wikiShown=100;
  wikiResultsCache=null;draw();browse.scrollTop=0;saveView();
 };
 const addCatalogPicker=(field,caption,allCaption)=>{
  const select=catalogBind(h('select',{class:'wiki-catalog-filter wiki-effect-type',
   'data-catalog-filter':field,onchange:event=>setCatalogFilter(field,event.target.value)}),caption,'aria-label');
  select.append(catalogBind(h('option',{value:'all'}),allCaption));
  catalogFilterControls.set(field,{node:select,allCaption});browserToolbar.append(select);
  return select;
 };
 const outsidePickers=new Set();
 const cleanupOutsidePickers=()=>{
  for(const onOutside of outsidePickers)
   document.removeEventListener('pointerdown',onOutside,true);
  outsidePickers.clear();
 };
 const registerOutsidePicker=(panel,trigger=null)=>{
  const onOutside=event=>{
   if(!panel.isConnected||(!panel.contains(event.target)&&event.target!==trigger)){
    document.removeEventListener('pointerdown',onOutside,true);
    outsidePickers.delete(onOutside);
    panel.remove();
   }
  };
  outsidePickers.add(onOutside);
  document.addEventListener('pointerdown',onOutside,true);
 };
 let wikiSearchTimer=null;
 wikiOutsideCleanup=()=>{
  cleanupOutsidePickers();
  if(wikiSearchTimer!==null)clearTimeout(wikiSearchTimer);
  wikiSearchTimer=null;
 };
 let wikiResultsCache=null,wikiSkillModelCache=null;
 const skillModel=()=>{
  if(!wikiIndex)return null;
  if(wikiSkillModelCache?.index!==wikiIndex||
   wikiSkillModelCache?.manifest!==iconManifest||
   wikiSkillModelCache?.overrides!==override||
   wikiSkillModelCache?.racialPassives!==wikiData?.racialPassives){
   wikiSkillModelCache={index:wikiIndex,manifest:iconManifest,overrides:override,
    racialPassives:wikiData?.racialPassives,
    value:window.PandoraWikiSkillFilters.build(
     wikiIndex.records('skill'),wikiIndex,iconManifest,override,
     wikiData?.racialPassives)};
  }
  return wikiSkillModelCache.value;
 };
 // A racial skill's owner comes from the same published catalog registry as
 // the Origin tab, never from the broad technical branch or its name.
 const wikiRaceOwner=id=>{
  const target=String(id);
  for(const [index,key] of window.PandoraGameNavigation.raceKeys.entries()){
   const known=wikiData?.racialPassives?.[key]?.skills||[];
   if(known.some(skill=>String(skill)===target))
    return {index,name:races[index]?.[lang==='en'?1:0]||key};
  }
  return null;
 };
 const nameCache=new Map();
 // The Wiki search index caches translated terms by resolver identity.
 // Keep one resolver while the data/locale is unchanged, but replace it
 // whenever any of these sources change so stale EN/RU results cannot survive.
 let lastWikiIndex=null,lastWikiEnglish=null,lastWikiLanguage=null;
 let searchResolver=null;
 const dataName=(type,id)=>{
  if(type==='map'){
   const geo=window.PandoraAstirLocations;
   const place=geo?.district(id)||geo?.country(id);
   if(place){
    const edited=wikiIndex.records('map')?.[id];
    const localized=lang==='en'?(edited?.nameEn||place.en):
     (edited?.name||place.ru);
    return localized+(geo.district(id)?
     (lang==='en'?' · Astir':' · Астир'):'');
   }
  }
  const key=type+':'+String(id);
  if(nameCache.has(key))return nameCache.get(key);
  const obj=type==='item'?(wikiData.items?.[id]||wikiData.souls?.[id]):
   type==='chest'?wikiData.items?.[id]:wikiIndex.records(type)?.[id];
  const en=(obj?.nameEn&&['item','chest','map','npc','monster','skill','soul','instance'].includes(type)?obj.nameEn:null)||
   (type==='npc'&&obj?.virtual?obj.en:null)||
   (type==='map'?(officialEnglish?.maps?.[id]?.n||
   officialEnglish?.tradeMaps?.[id]?.n):officialEnglish?.[
   type==='item'||type==='chest'?'items':type==='npc'?'tradeNpcs':
   type==='monster'?'monsters':type==='instance'?'instances':
   type==='skill'?'skills':type==='soul'?'souls':'']?.[id]?.n);
  const fallback=lang==='en'?
    {item:'Unnamed item',monster:'Unnamed monster',map:'Location',npc:'NPC',
     chest:'Chest',skill:'Unnamed skill',soul:'Unnamed soul',instance:'Dungeon'}:
    {item:'Предмет без названия',monster:'Монстр без названия',
     map:'Локация',npc:'Персонаж',chest:'Сундук',skill:'Умение без названия',
     soul:'Душа без названия',instance:'Подземелье'};
   const value=lang==='en'&&en?en:obj?.name||fallback[type]||'Без названия';
   nameCache.set(key,value);
   return value;
 };
 // Search authoritative RU and official EN names only.
 const searchCache=new Map();
 const searchTerms=(type,id)=>{
  const key=type+':'+String(id);
  if(searchCache.has(key))return searchCache.get(key);
  const chapter=type==='item'||type==='chest'?'items':
   type==='npc'?'tradeNpcs':type==='map'?'maps':
   type==='monster'?'monsters':type==='instance'?'instances':
   type==='skill'?'skills':type==='soul'?'souls':null;
  const translated=chapter?officialEnglish?.[chapter]?.[id]:null;
  // The displayed record is localized in EN mode. Keep the original
  // source-owned Russian name searchable, not just the translated name.
  const original=type==='item'||type==='chest'?catalogSource?.items?.[id]:
   type==='monster'?catalogSource?.monsters?.[id]:
   type==='map'?catalogSource?.maps?.[id]:
   type==='npc'?catalogSource?.trades?.npcs?.[id]:
   type==='skill'?catalogSource?.skills?.[id]:
   type==='soul'?catalogSource?.souls?.[id]:
   type==='instance'?catalogSource?.instances?.find(row=>String(row.id)===String(id)):null;
  const originalName=typeof original?.name==='string'?original.name:null;
  const territoryAlias=type==='map'?
   window.PandoraAstirLocations?.searchAliases(id):null;
  const npc=type==='npc'?wikiIndex.records('npc')?.[id]:null;
  const verifiedNpcAlias=npc?[npc.en,npc.nameEn,npc.name].filter(Boolean).join(' '):null;
  const value=[dataName(type,id),originalName,translated?.n,verifiedNpcAlias,territoryAlias,
   type==='monster'?wikiIndex.records('monster')?.[id]?.nameEn:null,
   type==='map'?officialEnglish?.tradeMaps?.[id]?.n:null]
   .filter(Boolean).join(' ');
  searchCache.set(key,value);
  return value;
 };
 const chapterTitles=new Map();
 function recordChapter(type,rec){
  if(type!=='item'||slotKeys.includes(rec.slot))return chapterTitles.get(type);
  return window.PandoraWikiData.utilityCategories(rec,wikiData.skills).length?
   chapterTitles.get('utility'):wt('Предметы','Items');
 }
 const folioIcon=(key,path)=>window.PandoraStudioIcons?.create(key,{paths:[path]});
 let wikiSourceShown=80,wikiUsageShown=80,wikiSourceRecord='';
 for(const [key,ru,en]of[['item','Экипировка','Equipment'],
  ['utility','Предметы эффектов','Effect items'],
  ['monster','Монстры','Monsters'],['map','Локации','Locations'],
  ['honor','Честь','Honor'],['npc','NPC-обмен','NPC trades'],
  ['chest','Сундуки','Chests'],['instance','Подземелья','Dungeons'],
  ['skill','Умения','Skills'],['soul','Души','Souls']]){
  const current=wikiTitle('chapter',key,ru,en);
  chapterTitles.set(key,current);
  const chapter=h('button',{
   class:!wikiHomeOpen&&(key==='utility'?wikiSelection.type==='item'&&wikiItemType==='utility':
    key==='item'?wikiSelection.type==='item'&&wikiItemType!=='utility':
    wikiSelection.type===key)?'chosen':'',
   'data-wiki-chapter':key,
   'aria-pressed':String(!wikiHomeOpen&&(key==='utility'?wikiSelection.type==='item'&&wikiItemType==='utility':
    key==='item'?wikiSelection.type==='item'&&wikiItemType!=='utility':
    wikiSelection.type===key)),
   onclick:()=>{
    openWikiChapterList({chapter:key==='utility'?'item':key,
     itemType:key==='utility'?'utility':key==='item'?'equipment':null,fresh:true});
   }},[h('span',{class:'wiki-category-text',text:current})]);
  if(wikiHomeOpen){
   const copyKey='home'+key[0].toUpperCase()+key.slice(1);
   const copy=wikiCoreCopyRows.find(row=>row[0]===copyKey);
   const order=chapterTitles.size-1;
   chapter.prepend(h('span',{class:'folio-emblem','aria-hidden':'true'},[
    folioIcon('chapter-'+key,folioPaths[order])]));
   chapter.append(bindOwnerInterfaceText(h('span',{class:'wiki-home-description'}),
    'wiki-ui',copyKey,copy[1],copy[2]),h('span',{class:'folio-number','aria-hidden':'true',
     text:['I','II','III','IV','V','VI','VII','VIII','IX','X'][order]}));
  }
  const line=h('div',{class:'wiki-category-line'},[chapter]);
  if(wikiHomeOpen)line.style.setProperty("--chapter-order",String(chapterTitles.size-1));
  if(adminEditing&&adminToken){
   const label=chapter.querySelector('.wiki-category-text');
   const startEdit=event=>{
    if(!adminEditing||!adminToken)return;
    event.preventDefault();event.stopPropagation();
    if(line.querySelector('[data-owner-text-field]'))return;
    const field=window.PandoraWikiLabels.key('chapter',key,lang);
    const host=h('span',{class:'wiki-category-edit-host',text:label.textContent});
    chapter.hidden=true;line.append(host);
    editWikiValue(host,label.textContent,{type:'text',returnFocus:label,
     onCommit:value=>saveGuidePatch('wiki.labels',{[field]:value}),
     onCommitted:value=>{if(label.isConnected)label.textContent=value},
     onFinished:()=>{chapter.hidden=false;host.remove()}});
   };
   label.classList.add('wiki-label-editable');label.tabIndex=0;
   label.setAttribute('aria-keyshortcuts','F2');
   label.addEventListener('dblclick',startEdit);
   label.addEventListener('keydown',event=>{if(event.key==='F2')startEdit(event)});
   // The chapter title is inside a real navigation button. Suppress its
   // first mouse click until a possible second click can open the inline
   // editor; otherwise a Wiki re-render destroys the dblclick target.
   // Ordinary one-click navigation and keyboard activation stay functional.
   ownerCaptionActionGuard(chapter,label);
  }
  categories.append(line);
 }
 if(wikiHomeOpen){
  wikiRenderSelected=null;
  categories.classList.add('wiki-home-chapters');
  const heading=bindOwnerInterfaceText(h('h3'),'wiki-ui','homeTitle',
   'Выбери раздел','Choose a chapter');
  const intro=wikiCoreCopyRows.find(row=>row[0]==='homeIntro');
  const front=h('header',{class:'wiki-home-heading'},[
   wikiFrontispiece(categories),
   h('div',{class:'folio-rule','aria-hidden':'true',text:'✧'}),
   h('span',{class:'folio-series',text:'Pandora Saga'}),
   bindOwnerInterfaceText(h('strong',{class:'folio-title'}),'wiki-ui','folioTitle',
    'Энциклопедия','Encyclopedia'),
   bindOwnerInterfaceText(h('p'),'wiki-ui','homeIntro',intro[1],intro[2])]);
  const index=h('div',{class:'folio-index'},[heading,categories]);
  const home=h('section',{class:'wiki-home','aria-labelledby':'wikiHomeTitle'},[front,index]);
  heading.id='wikiHomeTitle';
  let resumeHome;
  if(!initialSourceError){
   const input=guardEncyclopediaSearch(h('input',{type:'search',maxLength:120,
    name:'pandora-studio-encyclopedia-home',spellcheck:'false'}));
   bindOwnerInterfaceText(input,'wiki-ui','searchAria','Поиск по энциклопедии',
    'Search encyclopedia','aria-label');
   bindOwnerInterfaceText(input,'wiki-ui','searchAria','Поиск по энциклопедии',
    'Search encyclopedia','placeholder');
   const clear=h('button',{type:'button',hidden:true,text:'×',
    'aria-label':wt('Очистить поиск по энциклопедии','Clear encyclopedia search')});
   const results=h('div',{class:'wiki-home-results',hidden:true});
   const empty=bindOwnerInterfaceText(h('p',{role:'status'}),'wiki-ui','noMatches',
    'Ничего не найдено.','No matching entries.');
   const more=h('button',{type:'button',class:'wiki-more'},[
    bindOwnerInterfaceText(h('span'),'wiki-ui','morePrefix','Показать ещё','Show more')]);
   const makeLookups=()=>['item','skill','soul','monster','map','instance','npc','chest']
    .map(type=>[type,id=>searchTerms(type,id)]);
   let lookups=makeLookups();
   let hits=[],shown=0;
   function appendMatches(){
    const end=Math.min(hits.length,shown+15);
    const keyboard=document.activeElement===more;
    let first=null;
    for(;shown<end;shown++){
     const {type,id,title,chapter}=hits[shown];
     const row=h('button',{type:'button','data-home-result':type+':'+id,onclick:()=>{
      // The article owns a separate chapter filter. Back restores this query.
      history.replaceState({...history.state,psHomeQuery:input.value,
       psHomeResults:{shown,top:results.scrollTop,inner:root.scrollTop}},'',location.href);
      wikiSearch='';wikiShown=100;wikiItemLayout='list';
      openWiki(type,id);
     }},[h('span',{text:title}),h('small',{text:chapter})]);
     first??=row;results.insertBefore(row,more);
    }
    more.hidden=shown>=hits.length;
    if(keyboard)first?.focus();
   }
   function findEntries(){
    const query=input.value.trim();
    clear.hidden=!input.value;
    results.hidden=!query;categories.hidden=Boolean(query);
    heading.hidden=Boolean(query);results.scrollTop=0;
    results.replaceChildren();hits=[];shown=0;
    if(!query)return;
    if(!wikiIndex){
     results.append(h('p',{class:'muted',role:'status',text:wt('Загружаю записи…','Loading entries…')}));
     return;
    }
    const normalized=query.toLocaleLowerCase();
    for(const [type,resolve] of lookups){
     const rows=wikiIndex.search(type,query,resolve);
     for(const [id,rec] of rows){
      // A chest already has its own article. Only list it once.
      if(type==='item'&&(wikiIndex.records('chest')[id]||wikiIndex.records('soul')[id]))continue;
      const title=dataName(type,id),name=title.toLocaleLowerCase();
      const chapter=recordChapter(type,rec);
      hits.push({type,id,title,chapter,priority:name===normalized?0:name.startsWith(normalized)?1:2});
     }
    }
    hits.sort((a,b)=>a.priority-b.priority);
    if(!hits.length){results.append(empty);return}
    results.append(more);appendMatches();
   }
   if(!wikiIndex){
    results.setAttribute('aria-busy','true');
    resumeHome=()=>{
     if(!currentView()||!input.isConnected)return;
     results.removeAttribute('aria-busy');
     if(input.value)findEntries();
    };
   }
   input.addEventListener('input',findEntries);
   more.addEventListener('click',appendMatches);
   clear.onclick=()=>{
    input.value='';window.PandoraNonCredentialGuard?.sync(input);
    findEntries();input.focus({preventScroll:true});
   };
   const finder=h('div',{class:'wiki-home-finder'},[
    h('div',{class:'wiki-search-row'},[window.PandoraStudioIcons?.create('search'),input,clear])]);
   finder.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    if(event.key==='Escape'&&input.value){
     event.stopPropagation();event.preventDefault();clear.click();
    }else if(event.target===input&&event.key==='Enter'&&hits.length){
     event.preventDefault();results.querySelector('[data-home-result]')?.click();
    }
   });
   front.append(finder);
   // The results take the place of the chapter list on the right page.
   index.append(results);
   results.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();clear.click()}
   });
   // RU can open before the verified English name table arrives. Invalidate
   // both the alias cache and the index's per-resolver cache in that case.
   if(!officialEnglish)void ensureEnglishCatalog({persistReconciled:false}).then(english=>{
    if(!english||!input.isConnected||!wikiHomeOpen||!wikiIndex)return;
    searchCache.clear();lookups=makeLookups();
    if(input.value)findEntries();
   }).catch(error=>console.info('Encyclopedia EN search deferred',error.message));
   if(typeof history.state?.psHomeQuery==='string'&&!location.hash){
    input.value=history.state.psHomeQuery.slice(0,120);
    window.PandoraNonCredentialGuard?.sync(input);findEntries();
    const {psHomeQuery,psHomeResults,...rest}=history.state;
    if(psHomeResults&&Number.isInteger(psHomeResults.shown)&&hits.length){
     while(shown<Math.min(hits.length,psHomeResults.shown))appendMatches();
     requestAnimationFrame(()=>{
      if(!results.isConnected||input.value!==psHomeQuery)return;
      if(Number.isFinite(psHomeResults.top))results.scrollTop=psHomeResults.top;
      if(Number.isFinite(psHomeResults.inner))root.scrollTop=psHomeResults.inner;
     });
    }
    history.replaceState(rest,'',location.href);
   }
  }
  if(initialSourceError){
   const retry=h('button',{type:'button',class:'button-action',
    text:wt('Повторить загрузку','Retry loading')});
   const note=h('div',{class:'wiki-home-source-error',role:'alert'},[
    h('p',{class:'item-incompatible',text:wt('Данные вики недоступны: ',
     'Encyclopedia unavailable: ')+String(initialSourceError?.message||initialSourceError)}),retry]);
   categories.before(note);
   for(const button of categories.querySelectorAll('[data-wiki-chapter]'))button.disabled=true;
   retry.onclick=()=>{
    retry.disabled=true;
    void loadWiki().then(()=>{
     if(currentView()&&wikiHomeOpen&&home.isConnected)renderDetails();
    }).catch(error=>{
     if(currentView()&&wikiHomeOpen&&home.isConnected){
      root.replaceChildren();renderWikiWithSource(root,error);
     }
    });
   };
  }
  root.append(home);
  if(ownerToolsBody){
   ownerToolsBody.append(ownerInterfaceEditor('wiki-ui',wikiCoreCopyRows,
    'Подписи энциклопедии','Encyclopedia labels'));
   root.append(ownerTools);
  }
  return resumeHome;
 }
 categories.prepend(wikiHomeButton());
 const search=h('input',{type:'search',value:wikiSearch,placeholder:lang==='en'?'Search by name':'Поиск по названию','aria-label':lang==='en'?'Search encyclopedia':'Поиск по энциклопедии',name:'pandora-studio-encyclopedia-filter',autocomplete:'off','data-lpignore':'true','data-1p-ignore':'true','data-bwignore':'true',spellcheck:'false'});
 guardEncyclopediaSearch(search);
 bindOwnerInterfaceText(search,'wiki-ui','searchPlaceholder',
  'Поиск по названию','Search by name','placeholder');
 bindOwnerInterfaceText(search,'wiki-ui','searchAria',
  'Поиск по энциклопедии','Search encyclopedia','aria-label');
 // One-tap contextual clear, matching Builds and Equipment. No D1 writes.
 const wikiSearchClear=h('button',{type:'button',class:'wiki-search-clear',
  hidden:!wikiSearch,
  'aria-label':lang==='en'?'Clear encyclopedia search':'Очистить поиск по энциклопедии',
  title:lang==='en'?'Clear encyclopedia search':'Очистить поиск по энциклопедии',
  text:'×'});
 const wikiSearchRow=h('div',{class:'wiki-search-row'},[search,wikiSearchClear]);
 const clearWikiQuery=()=>{
  if(!search.value&&!wikiSearch)return;
  search.value='';wikiSearch='';wikiShown=100;
  globalThis.PandoraNonCredentialGuard?.sync(search);
  wikiSearchClear.hidden=true;
  // Route through existing Honor/general search listeners and browser history.
  search.dispatchEvent(new Event('input',{bubbles:true}));
  search.focus({preventScroll:true});
 };
 wikiSearchClear.addEventListener('click',clearWikiQuery);
 search.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!search.value)return;
  event.preventDefault();event.stopPropagation();clearWikiQuery();
 });
 search.addEventListener('input',()=>{wikiSearchClear.hidden=!search.value});
 browserToolbar.append(wikiSearchRow);
 controls.append(categories,browserToolbar);
 // Add owner-authored monster cards without asserting a nonexistent OS numeric ID.
 // Future-map reports can be linked to existing OR newly created encyclopedia cards.
 // Keep one candidate per active form; retrying uncertain D1 writes must
 // never invent new monster, map or NPC identities.
 const reserveWikiOwnerId=type=>{
  const prefix={monster:'owner-monster-',map:'custom-',npc:'owner-npc-'}[type];
  if(!prefix)return null;
  for(let attempt=0;attempt<8;attempt++){
   const id=prefix+[...crypto.getRandomValues(new Uint8Array(8))]
    .map(x=>x.toString(16).padStart(2,'0')).join('');
   if(!wikiIndex?.records(type)?.[id]&&
    !Object.hasOwn(override,'wikiedit.'+type+'.'+id))return id;
  }
  return null;
 };
 const mapRoster=rec=>rec.roster||rec.reportedSpawns||[];
 const persistRosterLink=async(mapId,entryId,monsterId)=>{
  const snap=wikiIndex.records('map')?.[String(mapId)];
  if(!snap)throw Error(wt('Локация не найдена','Location not found'));
  const expected=mapRoster(snap).find(row=>row.id===entryId);
  if(!expected)throw Error(wt('Строка монстра не найдена','Monster entry not found'));
  await saveWikiRecordPatch('map',mapId,()=>{
   const rec=wikiIndex.records('map')?.[String(mapId)];
   const previous=rec?mapRoster(rec):[];
   const row=previous.find(x=>x.id===entryId);
   if(!row)throw Error(wt('Строка монстра больше не найдена','Monster entry no longer found'));
   if(String(row.monsterId??'')!==String(expected.monsterId??''))
    throw Error(wt('Связь уже изменена. Обнови карточку.',
     'This link has changed. Refresh the record.'));
   if(monsterId!=null&&!wikiIndex.records('monster')?.[String(monsterId)])
    throw Error(wt('Карточка монстра отсутствует','Monster card not found'));
   const next=previous.map(x=>x.id===entryId?{...x,monsterId}:x);
   const linked=new Set(previous.map(x=>String(x.monsterId)).filter(x=>x!=='null'));
   const extra=(rec.mobs||[]).filter(x=>!linked.has(String(x)));
   const mobs=[...new Map([...extra,...next.map(x=>x.monsterId).filter(x=>x!=null)]
    .map(x=>[String(x),x])).values()];
   return {roster:next,mobs};
  },{verifyUncertain:true});
 };
 const createOwnerMonster=(button,{mapId=null,spawnId=null,name='',level=1}={})=>{
  if(!adminEditing||!adminToken)return;
  const parent=button.parentElement;
  if(parent?.querySelector('.wiki-owner-monster-form'))return;
  const form=h('div',{class:'wiki-owner-source-picker wiki-owner-monster-form'});
  const ru=ownerPlainTextField({class:'wiki-inline-input',value:name});
  monsterBind(ru,'createMonsterNameRuAria','aria-label');
  monsterBind(ru,'createMonsterNameRuPlaceholder','placeholder');
  const en=ownerPlainTextField({class:'wiki-inline-input'});
  monsterBind(en,'createMonsterNameEnAria','aria-label');
  monsterBind(en,'createMonsterNameEnPlaceholder','placeholder');
  const lvl=monsterBind(h('input',{type:'number',min:'1',max:'255',step:'1',
   value:String(level),class:'wiki-inline-input wiki-owner-monster-level'}),
   'createMonsterLevelAria','aria-label');
  const error=h('small',{class:'inline-owner-error',role:'status'});
  let reservedId=null,created=false;
  const submit=monsterBind(h('button',{type:'button',class:'wiki-owner-plus',
   onclick:async()=>{
    if(submit.disabled)return;
    const label=ru.value.trim(),english=en.value.trim(),num=Number(lvl.value);
    if(!label||!english||label.length>240||english.length>240||
      !Number.isInteger(num)||num<1||num>255){
     error.textContent=monsterCopy('createMonsterRequired');return;
    }
    const monsterId=reservedId||(reservedId=reserveWikiOwnerId('monster'));
    if(!monsterId){error.textContent=monsterCopy('createMonsterFailure');return}
    submit.disabled=true;error.textContent='';
    try{
     if(!created){
      await saveWikiRecordPatch('monster',monsterId,{
       name:label,nameEn:english,desc:'',descEn:'',level:num},
       {verifyUncertain:true});
      created=true;
     }
     if(mapId&&spawnId)await persistRosterLink(mapId,spawnId,monsterId);
     openWiki(mapId?'map':'monster',mapId||monsterId);
    }catch(e){
     if(created){
      // Creating the card succeeded, linking the map did not. Do not post
      // another card. Reveal this saved card and offer recovery via the map.
      openWiki('monster',monsterId);
      showStudioToast(monsterCopy('createLinkFailure'),'warning');
      return;
     }
     error.textContent=String(e.message||e);submit.disabled=false
    }
   }}),'createMonsterSave');
  const cancel=monsterBind(h('button',{type:'button',class:'wiki-owner-remove',
   onclick:()=>form.remove()}),'createMonsterCancel');
  form.append(ru,en,lvl,submit,cancel,error);
  const copyPanel=ownerInterfaceEditor('wiki.monster.text',
   wikiMonsterRows.filter(row=>row[0].startsWith('createMonster')),
   'Подписи создания монстра','Create monster captions');
  if(copyPanel)form.append(copyPanel);
  button.after(form);ru.focus();
 };
 if(adminEditing&&adminToken&&wikiSelection.type==='monster'){
  const newMonster=monsterBind(h('button',{type:'button',
   class:'wiki-owner-plus wiki-monster-create'}),'createMonster');
  newMonster.onclick=()=>createOwnerMonster(newMonster);
  browserToolbar.append(newMonster);
 }
 if(adminEditing&&adminToken&&wikiSelection.type==='map'){
  const create=mapBind(h('button',{type:'button',
   class:'wiki-owner-plus wiki-map-create'}),'createMap');
  create.onclick=()=>{
   if(controls.querySelector('.wiki-map-create-form'))return;
   const form=h('div',{class:'wiki-map-create-form wiki-owner-source-picker'});
   let reservedId=null;
   const ru=ownerPlainTextField({class:'wiki-inline-input'});
   mapBind(ru,'createMapNameRuAria','aria-label');
   mapBind(ru,'createMapNameRuPlaceholder','placeholder');
   const en=ownerPlainTextField({class:'wiki-inline-input'});
   mapBind(en,'createMapNameEnAria','aria-label');
   mapBind(en,'createMapNameEnPlaceholder','placeholder');
   const error=h('small',{class:'inline-owner-error',role:'status'});
   const submit=mapBind(h('button',{type:'button',class:'wiki-owner-plus',
    onclick:async()=>{
     if(submit.disabled)return;
     const name=ru.value.trim(),nameEn=en.value.trim();
     if(!name||!nameEn||name.length>240||nameEn.length>240){
      error.textContent=mapCopy('createMapRequired');return;
     }
     const id=reservedId||(reservedId=reserveWikiOwnerId('map'));
     if(!id){error.textContent=mapCopy('createMapFailure');return}
     submit.disabled=true;error.textContent='';
     try{
      await saveWikiRecordPatch('map',id,{name,nameEn,desc:'',descEn:'',
       mobs:[],npcs:[],loot:[],tags:[],
       sections:['monsters','npcs','loot','tags','custom'],extraSections:[]},
       {verifyUncertain:true});
      openWiki('map',id);
     }catch(err){error.textContent=String(err.message||err);submit.disabled=false}
    }}),'createMapSave');
   const cancel=mapBind(h('button',{type:'button',class:'wiki-owner-remove',
    onclick:()=>form.remove()}),'createMapCancel');
   form.append(ru,en,submit,cancel,error);
   const copyPanel=ownerInterfaceEditor('wiki.map.text',
    wikiMapRows.filter(row=>row[0].startsWith('createMap')),
    'Подписи создания локации','Create location captions');
   if(copyPanel)form.append(copyPanel);
   create.after(form);ru.focus();
  };
  browserToolbar.append(create);
 }
 if(wikiSelection.type==='item'&&!['utility','all'].includes(wikiItemType)){
  const equipmentTypes=[['equipment','Экипировка','Equipment'],
    ['elemental','Стихийное оружие','Elemental weapons'],
    ['weapon','Оружие','Weapons'],['shield','Щиты','Shields'],
    ['head','Шлемы','Helmets'],['body','Броня','Armor'],
    ['gloves','Перчатки','Gloves'],['legs','Поножи','Leg armor'],
    ['feet','Обувь','Boots'],['cloak','Плащи','Cloaks'],
    ['ring','Кольца','Rings'],['neck','Амулеты','Amulets'],
    ['belt','Пояса','Belts'],['ear','Серьги','Earrings']];
  const typeSelect=h('select',{class:'wiki-equipment-type',
   'aria-label':wt('Вид предметов','Item type'),onchange:event=>{
    const wasElemental=wikiItemType==='elemental';
    wikiItemType=event.target.value;wikiShown=100;wikiSelection={...wikiSelection,id:null,highlight:null};
    if(wasElemental||wikiItemType==='elemental'||wikiItemType==='utility')renderDetails();
    else if(wikiIndex){for(const button of categories.querySelectorAll('[data-wiki-chapter]'))
     button.classList.toggle('chosen',button.dataset.wikiChapter==='item');draw()}
   }});
  addFilterOptions(typeSelect,'EquipmentType',equipmentTypes,wikiItemType);
  addFilterName(typeSelect,'filterEquipmentTypeAria','Вид предметов','Item type');
  const compatibility=h('select',{class:'wiki-eligibility-filter',
   'aria-label':wt('Совместимость с героем','Hero compatibility'),
   onchange:event=>{
    wikiItemEligibility=event.target.value;wikiSelection={...wikiSelection,id:null,highlight:null};
    wikiShown=100;if(wikiIndex)draw()
   }});
  addFilterOptions(compatibility,'HeroEligibility',[
   ['all','Все вещи','All gear'],
   ['now','Можно надеть сейчас','Equippable now']
  ],wikiItemEligibility);
  addFilterName(compatibility,'filterHeroEligibilityAria',
   'Совместимость с героем','Hero compatibility');
  const toolbar=h('div',{class:'wiki-equipment-toolbar'},[typeSelect,compatibility]);
  if(wikiItemType==='elemental'){
   const picker=h('select',{class:'wiki-elemental-type',
    'aria-label':wt('Стихия оружия','Weapon element'),
    onchange:event=>{wikiElementFilter=event.target.value;wikiShown=100;
     wikiSelection={...wikiSelection,id:null,highlight:null};draw()}});
   addFilterOptions(picker,'WeaponElement',[
    ['all','Все стихии','All elements'],['fire','Огонь','Fire'],
    ['ice','Лёд','Ice'],['dark','Тьма','Darkness'],
    ['light','Свет','Light'],['lightning','Молния','Lightning'],
    ['poison','Яд','Poison']
   ],wikiElementFilter);
   addFilterName(picker,'filterWeaponElementAria',
    'Стихия оружия','Weapon element');
   toolbar.append(picker);
  }
  browserToolbar.append(toolbar);
 }
 if(wikiSelection.type==='skill'){
  const model=skillModel(),filterNames=window.PandoraWikiSkillFilters.names;
  const localizedFilterLabel=(id,labels)=>wikiTitle('skillFilter',id,labels.ru,labels.en);
  let skillLabelList=null,skillLabelToggle=null;
  const filter=h('select',{class:'wiki-effect-type wiki-skill-type',
   'aria-label':wt('Категория навыков','Skill category'),
   onchange:event=>{
    wikiSkillFilter=event.target.value;wikiShown=100;
    wikiSelection={...wikiSelection,id:null,highlight:null};
    if(skillLabelList){skillLabelList.hidden=true;
     skillLabelToggle?.setAttribute('aria-expanded','false')}
    wikiResultsCache=null;draw();saveView();
   }});
  addFilterName(filter,'filterSkillCategoryAria','Категория навыков','Skill category');
  for(const [id,labels] of Object.entries(filterNames)){
   const count=model?.counts?.[id];
   const name=localizedFilterLabel(id,labels);
   const option=h('option',{value:id,text:name+(count==null?'':' · '+count),
    'data-label-count':count==null?'':String(count)});
   if(wikiSkillFilter===id)option.selected=true;
   filter.append(option);
  }
  // Reuse the native Encyclopedia filter and its established chapter-label
  // editor pattern. The edit rows expand IN the page (not a new floating menu).
  const toolbar=h('div',{class:'wiki-effect-toolbar wiki-skill-toolbar'},[filter]);
  if(adminEditing&&adminToken){
   const list=h('div',{class:'wiki-categories wiki-skill-edit-list',
    id:'wikiSkillLabelList',hidden:true,
    'aria-label':wt('Названия категорий навыков','Skill category labels')});
   const toggle=h('button',{type:'button',
    class:'wiki-category-edit wiki-skill-edit-toggle',text:wt('Названия','Labels'),
    'aria-controls':'wikiSkillLabelList','aria-expanded':'false',
    'aria-label':wt('Редактировать названия категорий',
     'Edit category names')});
   skillLabelList=list;skillLabelToggle=toggle;
   toggle.onclick=()=>{
    list.hidden=!list.hidden;
    toggle.setAttribute('aria-expanded',String(!list.hidden));
   };
   for(const [id,labels] of Object.entries(filterNames)){
    const row=h('div',{class:'wiki-category-line wiki-skill-edit-row',
     'data-skill-filter-label':id});
    const caption=h('span',{class:'wiki-category-text wiki-skill-label-caption',
     text:localizedFilterLabel(id,labels)});
    const startEdit=()=>{
     if(row.querySelector('[data-owner-text-field]')||!adminEditing||!adminToken)return;
     // A language switch while an inline field is open must not route a RU
     // draft into the EN D1 key (or vice versa).
     const editLang=lang;
     const name=window.PandoraWikiLabels.value(override,'skillFilter',id,editLang);
     const host=h('span',{
      class:'wiki-category-edit-host wiki-skill-edit-host',text:name});
     caption.hidden=true;row.append(host);
     editWikiValue(host,name,{type:'text',returnFocus:caption,
      onCommit:value=>saveGuidePatch('wiki.labels',{
       [window.PandoraWikiLabels.key('skillFilter',id,editLang)]:value
      }),
      // Resolve the current language from the source registry AFTER the
      // editor detaches, including Escape, CAS conflicts and D1 Undo. Never
      // overwrite a new locale's caption with an old-language draft.
      onFinished:()=>{
       caption.hidden=false;host.remove();refreshVisibleWikiLabels();
      }
     });
    };
    caption.tabIndex=0;caption.setAttribute('aria-keyshortcuts','F2 Enter');
    caption.addEventListener('dblclick',event=>{
     event.preventDefault();event.stopPropagation();startEdit();
    });
    caption.addEventListener('keydown',event=>{
     if(event.key==='F2'||event.key==='Enter'){
      event.preventDefault();event.stopPropagation();startEdit();
     }
    });
    // The eight authorial labels are visible plain spans, not native options
    // or actions. Reuse the owner-only long press instead of adding pencils.
    bindOwnerTouchCaption(caption,startEdit);
    row.append(caption);list.append(row);
   }
   toolbar.append(toggle);
   browserToolbar.append(toolbar);controls.append(list);
  }else browserToolbar.append(toolbar);
 }
 if(wikiSelection.type==='item'&&wikiItemType==='utility'){
  const hasReviewItems=Object.values(wikiIndex?.records('item')||{}).some(item=>
   window.PandoraWikiData.utilityCategories(item,wikiData?.skills).includes('review'));
  if(wikiEffectFilter==='review'&&!hasReviewItems)wikiEffectFilter='all';
  const filter=h('select',{class:'wiki-effect-type',
   'aria-label':wt('Тип предметов эффектов','Effect item category'),
   onchange:event=>{wikiEffectFilter=event.target.value;
    wikiSelection={...wikiSelection,id:null,highlight:null};wikiShown=100;draw()}});
  addFilterOptions(filter,'UtilityEffect',[
   ['all','Все предметы эффектов','All effect items'],
   ['buff','Дают положительные эффекты','Apply positive effects'],
   ['recovery','Восстанавливают ОЗ/ОМ','Restore HP/MP'],
   ['cure','Снимают негативные эффекты','Remove negative effects'],
   ['harmful','Дают отрицательные эффекты','Apply negative effects'],
   ['other','Прочие активируемые предметы','Other usable items'],
   ...(hasReviewItems?[['review','Прочие эффекты','Other effects']]:[])
  ],wikiEffectFilter);
  addFilterName(filter,'filterUtilityEffectAria',
   'Тип предметов эффектов','Effect item category');
  browserToolbar.append(h('div',{class:'wiki-effect-toolbar'},[filter]));
 }
 if(wikiSelection.type==='monster'){
  const range=h('div',{class:'wiki-catalog-level-range'});
  range.append(catalogBind(h('span'),'catalogFilterLevel'));
  for(const [field,caption,placeholder] of [['minLevel','catalogFilterMinLevel','catalogFilterFrom'],
   ['maxLevel','catalogFilterMaxLevel','catalogFilterTo']]){
   const input=catalogBind(h('input',{type:'number',min:'0',step:'1',inputmode:'numeric',
    'data-catalog-filter':field,oninput:event=>setCatalogFilter(field,event.target.value)}),caption,'aria-label');
   catalogBind(input,placeholder,'placeholder');range.append(input);
   catalogFilterControls.set(field,{node:input});
  }
  browserToolbar.append(range);
  addCatalogPicker('location','catalogFilterLocation','catalogFilterAllLocations');
  const loot=catalogBind(h('button',{type:'button',class:'wiki-catalog-toggle',
   'data-catalog-filter':'loot','aria-pressed':'false',onclick:()=>setCatalogFilter('loot',
    wikiCatalogFilters.monster?.loot==='yes'?'all':'yes')}),'catalogFilterLoot');
  catalogFilterControls.set('loot',{node:loot});browserToolbar.append(loot);
 }else if(wikiSelection.type==='npc'){
  addCatalogPicker('location','catalogFilterLocation','catalogFilterAllLocations');
  addCatalogPicker('purpose','catalogFilterPurpose','catalogFilterAllPurposes');
 }else if(wikiSelection.type==='chest'){
  addCatalogPicker('class','catalogFilterClass','catalogFilterAllClasses');
  addCatalogPicker('level','catalogFilterRewardLevel','catalogFilterAllRewardLevels');
  addCatalogPicker('source','catalogFilterSource','catalogFilterAllSources');
 }else if(wikiSelection.type==='skill'){
  addCatalogPicker('class','catalogFilterClass','catalogFilterAllClasses');
  addCatalogPicker('branch','catalogFilterBranch','catalogFilterAllBranches');
  addCatalogPicker('kind','catalogFilterSkillKind','catalogFilterAllSkillKinds');
 }else if(wikiSelection.type==='soul'){
  addCatalogPicker('slot','catalogFilterSoulSlot','catalogFilterAllSoulSlots');
  addCatalogPicker('effect','catalogFilterSoulEffect','catalogFilterAllSoulEffects');
 }
 if(catalogFilterControls.size){
  catalogFilterReset=catalogBind(h('button',{type:'button',class:'wiki-catalog-filter-reset',
   hidden:true,onclick:()=>{
    wikiCatalogFilters[wikiSelection.type]=window.PandoraWikiData.normalizeCatalogFilters()[wikiSelection.type];
    wikiSelection={...wikiSelection,id:null,highlight:null};wikiShown=100;
    wikiResultsCache=null;draw();browse.scrollTop=0;search.focus({preventScroll:true});saveView();
   }}),'catalogFilterReset');
  browserToolbar.append(catalogFilterReset);
 }
 const view=h('div',{class:'wiki-equipment-view',role:'group',
  'aria-label':wt('Вид Энциклопедии','Encyclopedia view')});
 bindOwnerInterfaceText(view,'wiki-ui','viewAria',
  'Вид Энциклопедии','Encyclopedia view','aria-label');
 for(const [id,ru,en]of[['list','☰ Список','☰ List'],['grid','▦ Сетка','▦ Grid']]){
  const button=h('button',{type:'button',text:wt(ru,en),
   'data-layout':id,'aria-pressed':String(wikiItemLayout===id),
   class:wikiItemLayout===id?'chosen':'',
   onclick:()=>{
    wikiItemLayout=id;
    for(const button of view.querySelectorAll('[data-layout]')){
     const selected=button.getAttribute('data-layout')===id;
     button.classList.toggle('chosen',selected);
     button.setAttribute('aria-pressed',String(selected));
    }
    browse.classList.toggle('wiki-gear-grid',id==='grid');
    saveView();
   }});
  bindOwnerInterfaceText(button,'wiki-ui',id==='list'?'viewList':'viewGrid',ru,en);
  view.append(button);
 }
 browserToolbar.append(view);
 const widthView=h('div',{class:'wiki-width-view',role:'group'});
 bindOwnerInterfaceText(widthView,'wiki-ui','widthAria',
  'Ширина каталога','Catalog width','aria-label');
 for(const [id,key,ru,en]of[['split','widthSplit','Рядом с карточкой','Beside the entry'],
  ['full','widthFull','На всю панель','Full panel']]){
  const button=h('button',{type:'button','data-wiki-width':id,onclick:()=>{
   const listBounds=browse.getBoundingClientRect();
   const anchor=[...browse.querySelectorAll('[data-wiki-record]')].find(
    row=>row.getBoundingClientRect().bottom>listBounds.top+10);
   const offset=anchor?anchor.getBoundingClientRect().top-listBounds.top:0;
   wikiCatalogWidth=id;wikiCatalogExplicit=id==='full';wikiCatalogOrigin=null;
   setWikiView('browse');
   if(anchor)browse.scrollTop+=anchor.getBoundingClientRect().top-
    browse.getBoundingClientRect().top-offset;
   saveView();
  }});
  bindOwnerInterfaceText(button,'wiki-ui',key,ru,en);widthView.append(button);
 }
 const catalogReturn=wikiCatalogButton('wiki-catalog-return');catalogReturn.hidden=true;
 browserToolbar.append(widthView);
 if(ownerToolsBody)ownerToolsBody.append(ownerInterfaceEditor('wiki-ui',wikiCoreCopyRows,'Подписи энциклопедии','Encyclopedia labels'));
 if(ownerToolsBody)ownerToolsBody.append(ownerInterfaceEditor('wiki-ui',catalogCopyRows,
  'Подписи каталога','Catalog captions'));
 if(wikiFilterCopyRows.length){
  const filterEditor=ownerInterfaceEditor('wiki-ui',wikiFilterCopyRows,
   'Подписи фильтров','Filter labels');
  filterEditor.classList.add('wiki-filter-labels-editor');
  ownerToolsBody.append(filterEditor);
 }
 if(ownerTools)browserToolbar.append(ownerTools);
 const layout=h('div',{class:'wiki-layout'});
 const setWikiView=state=>{
  if(layout.dataset.wikiView!==state)layout.dataset.wikiView=state;
  layout.dataset.wikiWidth=wikiCatalogWidth;
  const hideArticle=state==='loading'||state==='browse'&&wikiCatalogWidth==='full',
   hideList=state==='error';
  if(detail.hidden!==hideArticle)detail.hidden=hideArticle;
  if(listPanel.hidden!==hideList)listPanel.hidden=hideList;
  detail.classList.toggle('wiki-selection-prompt',state==='browse');
  widthView.hidden=state!=='browse';
  catalogReturn.hidden=state!=='article'||!validWikiCatalogOrigin(wikiCatalogOrigin);
  for(const button of widthView.querySelectorAll('[data-wiki-width]')){
   const selected=button.dataset.wikiWidth===wikiCatalogWidth;
   button.classList.toggle('chosen',selected);button.setAttribute('aria-pressed',String(selected));
  }
  for(const button of view.querySelectorAll('[data-layout]')){
   const selected=button.dataset.layout===wikiItemLayout;
   button.classList.toggle('chosen',selected);button.setAttribute('aria-pressed',String(selected));
  }
 };
 setWikiView(wikiSelection.type==='honor'?'honor':!wikiIndex?'loading':
  wikiSelection.id==null?'browse':'article');
 layout.append(listPanel,detail);root.append(controls,layout);
 // Keep the selected chapter discoverable on narrow screens without
 // scrolling the document or changing the chosen encyclopedia record.
 if(window.matchMedia?.('(max-width:700px)').matches)
  requestAnimationFrame(()=>{
   if(!categories.isConnected)return;
   const selected=categories.querySelector('[data-wiki-chapter].chosen');
   if(!selected)return;
   const menu=categories.getBoundingClientRect();
   const item=selected.getBoundingClientRect();
   categories.scrollLeft=Math.max(0,categories.scrollLeft+item.left-menu.left-
    Math.max(0,(menu.width-item.width)/2));
  });
 if(wikiSelection.type==='honor'){
  // Honor navigation sticks inside the encyclopedia's actual scroll viewport.
  layout.classList.add('wiki-layout-honor');
  view.hidden=true;
  // A prepared view draws synchronously. A cold selection reuses its
  // in-flight renderer, even across a slower stylesheet or catalog response.
  let honorLoading=false,honorFailed=false,honorPending=null;
  const renderHonor=()=>{
   if(!currentView()||!layout.isConnected||wikiSelection.type!=='honor')return;
   if(!window.PandoraStudioHonorViewLoader?.ready?.()){
    const showLoadError=()=>{
     detail.replaceChildren(h('p',{
      class:'muted',role:'alert',
      text:lang==='en'?'Honor could not load. Retry the chapter.':
       'Не удалось загрузить раздел «Честь». Повтори попытку.'
     }),h('button',{
      type:'button',class:'button-action',
      text:lang==='en'?'Retry Honor':'Повторить загрузку «Чести»',
      onclick:()=>{honorFailed=false;renderHonor()}
     }));
    };
    if(honorFailed){showLoadError();return}
    detail.replaceChildren(h('p',{
     class:'muted',role:'status',
     text:lang==='en'?'Loading Honor…':'Загружаем раздел «Честь»…'
    }));
    if(honorLoading)return honorPending;
    honorLoading=true;
    const loader=window.PandoraStudioHonorViewLoader;
    if(!loader?.ensure){
     honorLoading=false;honorFailed=true;showLoadError();return;
    }
    const request=initialHonor||loader.ensure();
    initialHonor=null;
    honorPending=request.then(()=>{
     honorLoading=false;
     if(root.isConnected&&activeTab==='wiki'&&wikiSelection.type==='honor')
      return renderHonor();
    },error=>{
     honorLoading=false;honorFailed=true;
     console.warn('Honor view module unavailable',error);
     if(currentView()&&layout.isConnected&&wikiSelection.type==='honor')
      showLoadError();
    });
    return honorPending;
   }
   // Resolve all nine rewards against a single pass through the current
   // catalog. Keep the original first-match order even across RU/EN aliases.
   let cloakNames=wikiHonorItems.get(wikiIndex);
   window.PandoraHonorView.render({
    browse,detail,make:h,lang,article:window.PandoraHonorGuide?.article(override),
    searchQuery:wikiSearch,
    editable:adminEditing&&Boolean(adminToken),
    label:(group,id,ru,en)=>wikiTitle(group,id,ru,en),
    copy:(key,ru,en)=>ownerCopy('honor-view',key,ru,en),
    editCopy:(node,key,ru,en,callbacks)=>ownerCopyLabel(node,'honor-view',key,ru,en,callbacks),
    // Global action guard cancels a deferred owner click on an unrelated
    // pointerdown and preserves native keyboard activation.
    guardAction:(button,caption)=>ownerCaptionActionGuard(button,caption),
    editLabel:(node,group,id,initial)=>{
     const editLang=lang;
     editWikiValue(node,window.PandoraWikiLabels.value(override,group,id,editLang),{
      type:'text',onCommit:value=>saveGuidePatch('wiki.labels',{
       [window.PandoraWikiLabels.key(group,id,editLang)]:value
      }),onCommitted:()=>refreshVisibleWikiLabels()});
    },
    editText:(node,initial,multiline,onCommit)=>{
     // Plain overview copy can refresh in place. Structured cloak entries
     // retain their raw source text and link-preserving full renderer.
     const plain=Boolean(node.dataset.honorOverviewField);
     editWikiValue(node,plain?node.textContent:initial,{
      type:multiline?'textarea':'text',onCommit,
      onCommitted:value=>{if(plain&&node.isConnected)ownerDockPatchText(node,value)}
     });
    },
    saveText:saveGuidePatch,saveList:saveGuideList,
    warId:/^war-[a-z][a-z0-9-]{0,35}$/.test(wikiSelection.id||'')?
     wikiSelection.id.slice(4):null,
    warLink:(warId,name)=>{
     const anchor=wikiLink(name,'honor','war-'+warId);
     anchor.addEventListener('click',event=>{
      if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)
       $('detailContent').scrollTop=0;
     });
     return anchor;
    },
    backButton:wikiBackButton,
    mapOptions:Object.entries(wikiIndex?.records('map')||{})
     .map(([id,rec])=>{
      const approved=window.PandoraHonorGuide?.maps?.find(row=>String(row.mapId)===id);
      return{id,nameRu:rec.name||approved?.nameRu||String(id),
       nameEn:rec.nameEn||officialEnglish?.maps?.[id]?.n||
        approved?.nameEn||rec.name||String(id)};
     })
     .sort((a,b)=>(lang==='en'?a.nameEn:a.nameRu)
      .localeCompare(lang==='en'?b.nameEn:b.nameRu,lang==='en'?'en':'ru')),
    link:(mapId,name)=>wikiIndex?.records('map')?.[String(mapId)]?
     wikiLink(name,'map',mapId):null,
    cloakLink:(name,russianName)=>{
     // Existing catalog records are the single source of truth for reward links.
     const normalize=value=>wikiIndex?.normalize(String(value||''))||'';
     if(!wikiIndex)return null;
     if(!cloakNames){
      cloakNames=new Map();
      let order=0;
      for(const [id,row] of Object.entries(wikiIndex.records('item'))){
       const source=wikiData?.items?.[id]||row,found={id,source,order:order++};
       for(const alias of new Set([row.name,row.nameEn,source.name,source.nameEn,
        officialEnglish?.items?.[id]?.n])){
        const key=alias&&normalize(alias);
        if(key&&!cloakNames.has(key))cloakNames.set(key,found);
       }
      }
      wikiHonorItems.set(wikiIndex,cloakNames);
     }
     const found=[name,russianName].map(value=>cloakNames.get(normalize(value)))
      .filter(Boolean).sort((a,b)=>a.order-b.order)[0];
     if(!found)return null;
     const {id,source}=found;
     const translated=lang==='en'?{...source,
      name:source.nameEn||officialEnglish?.items?.[id]?.n||source.name,
      desc:source.descEn??officialEnglish?.items?.[id]?.d??source.desc}:source;
     const anchor=wikiLink(name,'item',id);
     anchor.classList.add('wiki-honor-cloak-link');
     window.PandoraStageItemUI?.attachPreview(anchor,translated,item=>itemIcon(item),'item');
     return anchor;
    },
    onOpenLocations:()=>openWikiChapterList({chapter:'map',fresh:true})
   });
   if(wikiSelection.id!=null&&validWikiCatalogOrigin(wikiCatalogOrigin)){
    catalogReturn.hidden=false;
    detail.querySelector('.wiki-return-button')?.after(catalogReturn);
   }
  };
  wikiRenderSelected=renderHonor;
  // Honor does not use the OS record index. Its search must be connected
  // before the early return which bypasses the usual Wiki draw() listener.
  search.addEventListener('input',()=>{
   wikiSearch=search.value;wikiShown=100;
   if(wikiSearchTimer!==null)clearTimeout(wikiSearchTimer);
   wikiSearchTimer=setTimeout(()=>{
    wikiSearchTimer=null;
    if(!currentView()||!layout.isConnected||wikiSelection.type!=='honor')return;
    renderHonor();
    browse.scrollTop=0;detail.scrollTop=0;
   },100);
  });
  const honorRendered=renderHonor();
  // Honor's reward cloaks and PvP map links use the same indexed catalog as
  // the rest of Wiki. Opening Honor before its first async load used to leave
  // those names permanently unlinked until the whole chapter was reopened.
  if(!wikiIndex){
   void loadWiki().then(()=>{
    if(root.isConnected&&activeTab==='wiki'&&wikiSelection.type==='honor')
     renderHonor();
   }).catch(()=>{
    // Keep the readable Honor article visible if the catalog is unavailable.
   });
  }
  return honorRendered;
 }

 const classLabel=id=>(lang==='en'?officialEnglish?.classes?.[id]?.n:null)||
  catalog.classes?.[id]?.name||null;
 const branchLabel=id=>(lang==='en'?officialEnglish?.branches?.[id]:null)||
  wikiData.meta?.branchLabels?.[id]||wt('Ветка умений','Skill branch');
 const wikiIcon=(type,id,record=null)=>{
  const row=type==='chest'?wikiData.items?.[id]:record||
   (type==='item'?wikiData.items?.[id]:
   type==='soul'?wikiData.souls?.[id]:type==='skill'?wikiData.skills?.[id]:null);
  if(!row)return null;
  if(type==='item'||type==='chest')return itemIcon(row);
  if(type==='soul')return itemIcon(wikiData.items?.[id]||row,'items');
  if(type==='skill')return skillIcon(row.branch,id,row);
  // No imaginary sprites for monsters/locations/NPCs whose OS catalog has none.
  return null;
 };
 const wikiImage=(src,cls,type='item')=>{
  if(!src)return null;
  const img=h('img',{src,alt:'',loading:'lazy',class:cls});
  const fallback=src.includes('/icons/items/')?src.replace('/icons/items/','/icons/souls/'):
   src.includes('/icons/souls/')?src.replace('/icons/souls/','/icons/items/'):null;
  img.onerror=()=>{if(fallback&&!img.dataset.fallbackTried){
   img.dataset.fallbackTried='1';img.src=fallback;
  }else img.replaceWith(h('span',{class:cls.includes('wiki-list-icon')?
   'wiki-list-glyph':'wiki-record-glyph','aria-hidden':'true',text:wikiGlyphs[type]||'✦'}))};
  return img;
 };
 const wikiGlyphs={item:'✦',monster:'♞',map:'◈',npc:'♙',chest:'▣',
  instance:'⌂',skill:'✶',soul:'✧'};
 const withIcon=(link,src,type='item')=>{
  const img=wikiImage(src,'wiki-list-icon',type);
  if(img)link.prepend(img);
  else link.prepend(h('span',{class:'wiki-list-glyph','aria-hidden':'true',
   text:wikiGlyphs[type]||'✦'}));
  return link;
 };
 const catalogSlotKey=slot=>'catalogSlot'+slot[0].toUpperCase()+slot.slice(1);
 const syncCatalogControls=(type,facets)=>{
  wikiCatalogFilters=window.PandoraWikiData.normalizeCatalogFilters(wikiCatalogFilters);
  const filter=wikiCatalogFilters[type];
  if(!filter)return;
  const choices=new Map(),collect=(field,value,label,key=null)=>{
   if(!value||!label)return;
   const group=choices.get(field)||new Map();
   group.set(String(value),{value:String(value),label,key});choices.set(field,group);
  };
  const named=(field,value,key)=>{
   if(!choices.get(field)?.has(String(value)))collect(field,value,catalogCopy(key),key);
  };
  for(const facet of facets.values()){
   if(type==='monster'||type==='npc')for(const place of facet.locations)
    collect('location',place.type+':'+place.id,dataName(place.type,place.id));
   if(type==='npc')for(const purpose of facet.purposes)named('purpose',purpose,
    {trade:'catalogFilterTradePurpose',chest:'catalogFilterChestPurpose',service:'catalogFilterServicePurpose'}[purpose]);
   if(type==='chest'||type==='skill')for(const id of facet.classes)
    collect('class',id,classLabel(id));
   if(type==='chest'){
    if(facet.rewardLevel!=null)collect('level',String(facet.rewardLevel),String(facet.rewardLevel));
    for(const source of facet.sources)named('source',source,{
     level:'catalogFilterLevelSource',monster:'catalogFilterMonsterSource',npc:'catalogFilterNpcSource',
     chest:'catalogFilterChestSource',map:'catalogFilterMapSource'}[source]);
   }
   if(type==='skill'){
    if(facet.branch)collect('branch',facet.branch,branchLabel(facet.branch));
    if(facet.kind)named('kind',facet.kind,facet.kind==='active'?'catalogFilterActive':'catalogFilterPassive');
   }
   if(type==='soul'){
    for(const slot of facet.slots)if(catalogCopyById.has(catalogSlotKey(slot)))
     named('slot',slot,catalogSlotKey(slot));
    for(const effect of facet.effects)named('effect',effect,{
     attack:'catalogFilterAttack',defense:'catalogFilterDefense',attributes:'catalogFilterAttributes',
     resistance:'catalogFilterResistance'}[effect]);
   }
  }
  for(const [field,{node,allCaption}] of catalogFilterControls){
   if(node.tagName==='SELECT'){
    const options=[...(choices.get(field)?.values()||[])].sort((a,b)=>field==='level'?
     Number(a.value)-Number(b.value):a.label.localeCompare(b.label,lang));
    const signature=JSON.stringify(options);
    if(node.dataset.catalogOptions!==signature){
     node.replaceChildren(catalogBind(h('option',{value:'all'}),allCaption));
     for(const row of options){
      const option=h('option',{value:row.value});
      if(row.key)catalogBind(option,row.key);else option.textContent=row.label;
      node.append(option);
     }
     node.dataset.catalogOptions=signature;
    }
    if(![...node.options].some(option=>option.value===filter[field]))filter[field]='all';
    if(node.value!==filter[field])node.value=filter[field];
   }else if(node.tagName==='INPUT'){
    // Typing a level changes only the results; keep the focused control alive.
    if(document.activeElement!==node&&node.value!==filter[field])node.value=filter[field];
   }else{
    const pressed=filter[field]==='yes';
    if(node.getAttribute('aria-pressed')!==String(pressed))node.setAttribute('aria-pressed',String(pressed));
    node.classList.toggle('chosen',pressed);
   }
  }
  if(catalogFilterReset)catalogFilterReset.hidden=!Object.values(filter).some(value=>value!==''&&value!=='all');
 };
 // One template per repeated static label for this single list draw.
 // Cloning preserves all D1 binding metadata. Owner edits keep live nodes.
 const summaryLabels=new Map();
 const summaryLabel=key=>{
  if(adminEditing&&adminToken)return catalogBind(h('span'),key);
  if(!summaryLabels.has(key))summaryLabels.set(key,catalogBind(h('span'),key));
  return summaryLabels.get(key).cloneNode(true);
 };
 const catalogSummary=(type,id,record,facet)=>{
  const meta=h('span',{class:'wiki-catalog-meta'});
  const text=(value,secondary=false)=>{
   if(value==null||value==='')return;
   meta.append(h('span',{class:'wiki-catalog-fact'+(secondary?' wiki-catalog-secondary':''),text:String(value)}));
  };
  const metric=(key,value,secondary=false)=>{
   if(value==null)return;
   const part=h('span',{class:'wiki-catalog-fact'+(secondary?' wiki-catalog-secondary':'')});
   part.append(summaryLabel(key),' ',String(value));meta.append(part);
  };
  const places=rows=>{
   if(!rows.length)return;
   const names=rows.map(place=>dataName(place.type,place.id));
   const part=h('span',{class:'wiki-catalog-fact wiki-catalog-place',
    text:names[0]+(names.length>1?' +'+(names.length-1):''),title:names.join(' · ')});
   meta.append(part);
  };
  const effectDescription=()=>{
   const source=lang==='en'?record.descEn??officialEnglish?.[type==='soul'?'souls':'items']?.[id]?.d??record.desc:record.desc;
   if(!source)return;
   const copy=window.PandoraItemPresentation.descriptionSegments(source,
    itemId=>wikiData.items?.[itemId]?dataName('item',itemId):null,lang)
    .map(segment=>segment.text).join('').replace(/\s*\n+\s*/g,' · ').trim();
   // Preserve the entire source statement, including penalties and conditions.
   // No line clamp, first-sentence extraction or recalculated net bonus.
   if(copy)meta.append(h('span',{class:'wiki-catalog-effect',text:copy}));
  };
  if(type==='item'){
   if(window.PandoraWikiData.utilityCategories(record,wikiData.skills).length)effectDescription();
   else if(slotKeys.includes(record.slot)){
    text(window.PandoraItemPresentation.kind(record,lang),true);
    metric('catalogLevel',facet.level);
    if(facet.mainStat)metric(facet.mainStat.key==='attack'?'catalogAttack':'catalogDefense',facet.mainStat.value);
    if(window.PandoraEquipmentPlan.supportsSoulSlot(record.slot,record))
     metric('catalogSoulSlots',facet.soulSlots,facet.level!=null&&Boolean(facet.mainStat));
   }
  }else if(type==='monster'){
   metric('catalogLevel',facet.level);places(facet.locations);
  }else if(type==='npc')places(facet.locations);
  else if(type==='map'||type==='instance'){
   if(type==='instance'&&facet.kind==='quest')meta.append(catalogBind(h('span',{class:'wiki-catalog-fact'}),'catalogQuest'));
   else if(type==='map'&&['astir-district','nation'].includes(facet.kind))meta.append(
    catalogBind(h('span',{class:'wiki-catalog-fact wiki-catalog-secondary'}),facet.kind==='nation'?'catalogNation':'catalogCity'));
   if(type==='map')metric('catalogNpcCount',facet.npcCount);
   metric('catalogMonsterCount',facet.monsterCount);
   if(facet.minLevel!=null)metric('catalogLevel',String(facet.minLevel)+
    (facet.maxLevel!==facet.minLevel?'–'+facet.maxLevel:''));
  }else if(type==='soul'){
   effectDescription();
   const slots=h('span',{class:'wiki-catalog-compatibility'});
   for(const slot of facet.slots){
    if(slots.childNodes.length)slots.append(', ');
    const key=catalogSlotKey(slot);
    if(catalogCopyById.has(key))slots.append(summaryLabel(key));
   }
   if(slots.childNodes.length)meta.append(slots);
  }
  return meta.childNodes.length?meta:null;
 };
 const itemLink=(id,label,highlight=null)=>{
  const hasChest=Boolean(wikiIndex?.records('chest')?.[id]);
  const hasSoul=Boolean(wikiData.souls?.[id]);
  const dest=hasChest?'chest':hasSoul?'soul':'item';
  const record=hasSoul?wikiData.souls?.[id]:wikiData.items?.[id];
  const anchor=withIcon(wikiLink(label,dest,id,highlight),
   wikiIcon(dest,id,record),dest);
  if(record){
   const en=officialEnglish?.[hasSoul?'souls':'items']?.[id];
   const resolved=lang==='en'?{...record,name:record.nameEn||en?.n||record.name,
    desc:record.descEn??en?.d??record.desc}:record;
   window.PandoraStageItemUI?.attachPreview(anchor,resolved,
    row=>wikiIcon(dest,id,row),hasSoul?'soul':'item');
  }
  return anchor;
 };
 const matchesWords=searchWords;

 const wikiItemChoice=(container,selectItem)=>{
  const previous=container.querySelector('.wiki-owner-item-choice');
  if(previous){previous.remove();return}
  const form=h('div',{class:'wiki-owner-source-picker wiki-owner-item-choice'});
  const search=ownerPlainTextField({class:'wiki-inline-input wiki-owner-search',
   placeholder:wt('Название предмета…','Item name…'),autocomplete:'off','aria-label':wt('Найти предмет','Find item')});
  const target=h('select',{class:'wiki-inline-select','aria-label':wt('Выбери предмет','Choose item')});
  const feedback=h('small',{class:'inline-owner-error',role:'status'});
  form.append(search,target,feedback);container.append(form);
  const items=Object.entries(wikiData.items||{});
  const fill=()=>{
   const q=wikiIndex.normalize(search.value);
   const matches=items.filter(([id])=>!q||searchWords(searchTerms('item',id),q)).slice(0,80);
   target.replaceChildren(h('option',{value:'',
    text:matches.length?wt('Выбери предмет','Choose item'):wt('Предметы не найдены','No items found')}));
   for(const [id]of matches)target.append(h('option',{value:id,text:dataName('item',id)}));
   target.disabled=!matches.length;
  };
  search.oninput=fill;
  target.onchange=async()=>{
   if(!target.value)return;
   target.disabled=true;
   try{await selectItem(Number(target.value))}
   catch(error){feedback.textContent=error.message;target.disabled=false}
  };
  registerOutsidePicker(form);
  fill();search.focus();
 };
 function wikiOwnerEntityList({label,existing,kind,onChange,limit=1000,replaceable=true,replaceCandidate=null}){
 const container=h('div',{class:'wiki-owner-relations'});
 if(label)container.append(h('h4',{text:label}));
 const ids=[...new Set((existing||[]).map(String))];
 const candidates=kind==='monster'?wikiData.monsters:
  kind==='npc'?wikiIndex.records('npc'):
  kind==='map'?wikiIndex.records('map'):
  kind==='item'?wikiData.items:wikiIndex.records('instance');
 const idValue=value=>/^[1-9][0-9]{0,14}$/.test(String(value))?Number(value):String(value);
 const wt=(ru,en)=>lang==='en'?en:ru;
 const holder=h('div',{class:'wiki-entity-flow'});
 const openPicker=(button,replaceId=null)=>{
  const previous=container.querySelector('.wiki-owner-relation-picker');
  if(previous){previous.remove();if(previous.dataset.ownerSource===replaceId)return}
  const panel=h('div',{class:'wiki-owner-source-picker wiki-owner-relation-picker'});
  panel.dataset.ownerSource=replaceId||'';
  const search=ownerPlainTextField({class:'wiki-inline-input wiki-owner-search',
   placeholder:wt('Поиск по названию…','Search by name…'),
   'aria-label':wt('Поиск связи','Search relations'),autocomplete:'off'});
  const select=h('select',{class:'wiki-inline-select',
   'aria-label':replaceId?wt('Заменить на','Replace with'):
    wt('Выбери запись','Choose entry')});
  const feedback=h('small',{class:'inline-owner-error',role:'status'});
  const fill=()=>{
   const q=wikiIndex.normalize(search.value);
   const choices=Object.entries(candidates||{}).filter(([key])=>
    !ids.includes(key)&&(!replaceId||!replaceCandidate||replaceCandidate(key))&&
    (!q||searchWords(searchTerms(kind,key),q))
   ).slice(0,90);
   select.replaceChildren(h('option',{value:'',text:choices.length?
    wt('Выбери запись','Choose entry'):wt('Ничего не найдено','No matches')}));
   for(const [key] of choices)select.append(h('option',{
    value:key,text:dataName(kind,key)}));
   select.disabled=!choices.length;
  };
  select.onchange=async()=>{
   const chosen=String(select.value||'');
   if(!chosen||!Object.hasOwn(candidates||{},chosen)||ids.includes(chosen))return;
   const next=replaceId?ids.map(id=>id===replaceId?chosen:id):[...ids,chosen];
   if(new Set(next).size!==next.length)return;
   select.disabled=true;feedback.textContent='';
   try{await Promise.resolve(onChange(next.map(idValue)))}
   catch(error){feedback.textContent=error?.message||String(error);select.disabled=false}
  };
  panel.append(search,select,feedback,h('button',{type:'button',
   class:'wiki-owner-remove',text:wt('Отмена','Cancel'),
   onclick:()=>panel.remove()}));
  button.after(panel);
  search.oninput=fill;registerOutsidePicker(panel,button);
  fill();search.focus();
 };
 for(const key of ids){
  const chip=h('span',{class:'wiki-owner-mat'});
  chip.append(kind==='item'?itemLink(key,dataName(kind,key)):
   wikiLink(dataName(kind,key),kind,key));
  if(adminEditing&&adminToken){
   if(replaceable)chip.append(h('button',{type:'button',
    class:'wiki-owner-replace',text:'↻',
    'aria-label':wt('Заменить связь: ','Replace relation: ')+dataName(kind,key),
    title:wt('Заменить на другую запись из каталога','Replace with an existing record'),
    onclick:event=>{event.stopPropagation();openPicker(chip,key)}}));
   chip.append(h('button',{type:'button',class:'wiki-owner-remove',text:'×',
    'aria-label':wt('Удалить связь: ','Remove relation: ')+dataName(kind,key),
    onclick:()=>void Promise.resolve(onChange(ids.filter(id=>id!==key).map(idValue)))
     .catch(err=>showStudioToast(err.message,'warning'))}));
  }
  holder.append(chip);
 }
 if(adminEditing&&adminToken&&ids.length<limit){
  const add=h('button',{type:'button',class:'wiki-owner-plus wiki-add-source',
   text:wt('+ Добавить','+ Add'),
   title:wt('Выбрать запись по имени','Choose an existing record by name'),
   onclick:()=>openPicker(add)});
  holder.append(add);
 }
 container.append(holder);
 return container;
}

 const sourceEntry=(row,itemId)=>{
  const line=h('div',{class:'wiki-source-token'+(row.type==='monster'?' wiki-source-monster':'')+
   (wikiSelection.highlight===String(row.id)?' highlighted':'')});
  const glyph={monster:'♞',npc:'♙',chest:'▣',zone:'◈'};
  const link=(name,type,id,cls='',beforeOpen=null)=>{
   const anchor=wikiLink(name,type,id,itemId,beforeOpen);
   if(cls)anchor.classList.add(cls);
   return anchor;
  };
  if(row.type==='monster'){
   line.append(link((glyph.monster+' '+dataName('monster',row.id)),'monster',row.id,'wiki-source-primary'));
   if(row.percent!=null&&!(row.manual&&adminEditing&&adminToken))line.append(h('small',{class:'wiki-source-chance',
    text:row.percent+'%'}));
   if(row.kind==='conditional')line.append(h('small',{class:'wiki-source-meta',
    text:wt('Особый дроп','Conditional')}));
   if(Number.isSafeInteger(row.slotAdd)&&row.slotAdd>0&&row.slotAdd<=3)
    line.append(monsterBind(h('small',{class:'wiki-source-meta'}),
     'slotsPrefix','text',String(row.slotAdd)));
   const locations=wikiIndex.locations(row.id).filter(loc=>loc.type==='map');
   if(locations.length){
    const area=h('span',{class:'wiki-source-locations'});
    for(const loc of locations)area.append(link('◈ '+dataName('map',loc.id),'map',loc.id,'wiki-source-location'));
    line.append(area);
   }
  }else if(row.type==='npc'){
   line.append(link('♙ '+dataName('npc',row.id),'npc',row.id,'wiki-source-primary'));
  }else if(row.type==='chest'){
   const chestSource=wikiIndex.records('chest')[String(row.id)];
   const chest=link(dataName('chest',row.id),'chest',row.id,
    'wiki-source-primary',displayId=>{
     const source=window.PandoraStudioChestPresentation.rewardVariantSelection(row);
     // A source link points to THIS item/reward variant, not the item's
     // base socket capacity. Do not copy the selection into shareable URLs.
     wikiChestRewardFilter={id:String(displayId),type:'all',slot:'all',
      quantity:'all',chance:'all',sort:'chance-desc',
      // The Encyclopedia can show a canonical same-name item ID that
      // differs from the concrete item ID inside this chest reward.
      // Always focus the source's actual reward item identity.
      ...source,item:row.itemId,position:
       window.PandoraStudioChestPresentation.rewardSourcePosition(
        row,chestSource?.rolls)};
    });
   line.append(withIcon(chest,wikiIcon('chest',row.id),'chest'));
   // A chest can have several independent roll groups. Show the real
   // group number only for multi-roll chests, never combine their chances.
   if(Array.isArray(chestSource?.rolls)&&chestSource.rolls.length>1&&
    Number.isSafeInteger(row.roll)&&row.roll>=1&&
    row.roll<=chestSource.rolls.length)
    line.append(chestBind(h('small',{class:'wiki-source-meta wiki-source-roll'}),
     'groupRollPrefix','text',String(row.roll)));
   // 80106 has four differently sized rewards for the same item. Never
   // hide their exact quantities behind a shared item name or chance.
   if(Number.isSafeInteger(row.quantity)&&row.quantity>1&&
    row.quantity<=999999)
    line.append(h('small',{class:'wiki-source-meta wiki-source-quantity',
     text:'×'+row.quantity}));
   // Only this reward variant has this source grade / Soul count.
   if(Number.isSafeInteger(row.plus)&&row.plus>=0&&row.plus<=10)
    line.append(h('small',{class:'wiki-source-meta',text:'+'+row.plus}));
   if(Number.isSafeInteger(row.soul)&&row.soul>=0&&row.soul<=3)
    line.append(chestBind(h('small',{class:'wiki-source-meta'}),
     'soulSlotsPrefix','text',String(row.soul)));
   if(typeof row.percent==='number'&&Number.isFinite(row.percent)&&
    row.percent>=0&&row.percent<=100)
    line.append(chestBind(h('small',{class:'wiki-source-chance'}),
     'chanceWithinPrefix','text',
     window.PandoraStudioChestPresentation.chance(row.percent,lang)));
  }else if(row.type==='zone'){
   line.append(link('◈ '+dataName('map',row.id),'map',row.id,'wiki-source-primary'));
  }else if(row.type==='owner-monster'){
   line.append(link('♞ '+dataName('monster',row.id),'monster',row.id,'wiki-source-primary'));
   line.append(wikiSourceCopy('additionalSourceChance',
    'Дополнительные сведения · шанс выпадения неизвестен',
    'Additional information · drop chance unknown'));
  }else if(row.type==='owner-map'){
   line.append(link('◈ '+dataName('map',row.id),'map',row.id,'wiki-source-primary'));
   line.append(wikiSourceCopy('additionalLocation',
    'Дополнительное место получения · сведения уточняются',
    'Additional acquisition location · details unconfirmed'));
  }
  if(row.manual&&adminEditing&&adminToken){
   if(row.type==='monster'){
    const chance=h('small',{class:'wiki-source-chance wiki-edit-value',
     text:row.percent==null?monsterCopy('chanceMissing'):row.percent+'%'});
    // The missing-chance explanation is D1 authorial text; the percent and
    // the double-click numeric editor are game/source values, never copy.
    if(row.percent==null)monsterBind(chance,'chanceMissing');
    monsterBind(chance,'chanceHint','title');
    chance.ondblclick=e=>{
     e.preventDefault();e.stopPropagation();
     editWikiValue(chance,row.percent??0,{type:'number',min:0,max:100,
      onCommit:p=>saveWikiAcquisitions(itemId,
       (wikiData.ownerAcquisitions?.[itemId]||[]).map(source=>
        source.type===row.type&&String(source.id)===String(row.id)?
         {...source,p}:source))});
    };
    line.append(chance);
   }
   const remove=h('button',{type:'button',class:'wiki-owner-remove',
    text:'×','aria-label':wt('Удалить источник ','Remove source ')+
     dataName(row.type,row.id),
    title:wt('Убрать источник получения','Remove acquisition source')});
   remove.onclick=()=>void saveWikiAcquisitions(itemId,
    (wikiData.ownerAcquisitions?.[itemId]||[]).filter(x=>
     !(x.type===row.type&&String(x.id)===String(row.id))))
    .catch(error=>showStudioToast(error.message,'warning'));
   line.append(remove);
  }
  return line;
 };
 const appendSourceFlow=(found,itemId)=>{
  const flow=h('div',{class:'wiki-source-flow'});
  // The source index is kept complete; exact repeats need not occupy the UI.
  const seen=new Set();
  const ordered=adminEditing&&adminToken?[...found].sort((a,b)=>Number(Boolean(b.manual))-Number(Boolean(a.manual))):found;
  const groups=new Map();
  for(const row of ordered.slice(0,wikiSourceShown)){
   const key=[row.type,row.id,row.kind,row.percent,row.condition,row.roll,
    row.plus,row.soul,row.slotAdd,row.quantity].join(':');
   if(seen.has(key))continue;
   seen.add(key);
   const group=row.type==='monster'?(row.kind==='conditional'?'sourceConditional':'sourceMonsters'):
    row.type==='chest'?'sourceChests':'sourceOther';
   if(!groups.has(group))groups.set(group,[]);
   groups.get(group).push(sourceEntry(row,itemId));
  }
  for(const key of ['sourceMonsters','sourceConditional','sourceChests','sourceOther']){
   const entries=groups.get(key);
   if(!entries?.length)continue;
   const group=h('section',{class:'wiki-source-group','data-source-group':key});
   const label=itemBind(h('h5',{class:'wiki-source-group-heading'}),key);
   if(adminEditing&&adminToken){
    const [,ru,en]=wikiItemDisplayByKey.get(key);
    ownerCopyLabel(label,'wiki.item.text',key,ru,en,{
     onCommitted:value=>applyOwnerInterfaceEditedValue('wiki.item.text',key,value)});
   }
   group.append(label,h('div',{class:'wiki-source-rows'},entries));
   flow.append(group);
  }
  detail.append(flow);
 };
 const linkFlow=(links)=>{
  const flow=h('div',{class:'wiki-entity-flow'});
  for(const link of links)flow.append(link);
  return flow;
 };
 const rewardLabels=lang==='en'?
  {warrior:'Warrior',scout:'Scout',acolyte:'Acolyte',mage:'Mage'}:
  {warrior:'Воин',scout:'Следопыт',acolyte:'Адепт',mage:'Маг'};
 const appendRewardChestInfo=(itemId)=>{
  const reward=wikiIndex.rewardChest(itemId);
  if(!reward)return false;
  const className=rewardLabels[reward.family];
  detail.append(h('div',{class:'wiki-level-reward'},[
   h('span',{class:'wiki-level-reward-mark','aria-hidden':'true',text:'✦'}),
   h('div',{class:'wiki-level-reward-details'},[
    h('small',{text:wt('Награда за достижение уровня','Reward for reaching level')}),
    h('strong',{text:wt('Уровень ','Level ')+reward.level}),
    ...(className?[h('span',{class:'wiki-level-reward-class',text:wt('Класс: ','Class: ')+className})]:[])
   ])
  ]));
  return true;
 };
 const appendRewardChestChain=(itemId,heading)=>{
  if(!wikiIndex.rewardChest(itemId))return null;
  const records=wikiIndex.records('chest'),current=records[String(itemId)];
  if(!current)return null;
  const previous=Object.entries(records).filter(([chestId,chest])=>
   chestId!==String(itemId)&&wikiIndex.rewardChest(chestId)&&
   (chest.rolls||[]).some(group=>group.some(row=>String(row.i)===String(itemId))));
  const next=[];
  for(const [groupIndex,group]of (current.rolls||[]).entries())
   for(const [rowIndex,row]of group.entries())
    if(String(row.i)!==String(itemId)&&wikiIndex.rewardChest(row.i))
     next.push({id:String(row.i),position:String(groupIndex+1)+':'+rowIndex});
  if(!previous.length&&!next.length)return null;
  const chain=chestBind(h('nav',{class:'wiki-chest-progression'}),'chainHeading','aria-label');
  const steps=h('div',{class:'wiki-chest-steps'}),targets=new Map();
  const step=(chestId,key)=>{
   const current=key==='chainCurrent';
   const node=h('div',{class:'wiki-chest-step '+(current?'is-current':key==='chainNext'?'is-next':'is-previous'),
    ...(current?{'aria-current':'step'}:{})});
   node.append(chestBind(h('small',{class:'wiki-chest-step-label'}),key));
   if(key!=='chainNext')node.append(current?h('strong',{text:dataName('chest',chestId)}):
    wikiLink(dataName('chest',chestId),'chest',chestId));
   const reward=wikiIndex.rewardChest(chestId);
   if(reward)node.append(chestBind(h('small',{class:'wiki-chest-step-level'}),
    'chainLevel','text',String(reward.level)));
   steps.append(node);return node;
  };
  for(const [chestId]of previous)step(chestId,'chainPrevious');
  step(String(itemId),'chainCurrent');
  for(const row of next)targets.set(row.position,step(row.id,'chainNext'));
  chain.append(steps);heading.after(chain);
  return {chain,targets};
 };

 const appendAcquisitionEditor=(id)=>{
  if(!adminEditing||!adminToken)return;
  const add=h('button',{type:'button',class:'wiki-owner-plus wiki-add-source',
   text:wt('+ Добавить источник','+ Add source'),
   title:wt('Связать предмет с игровым источником','Link an item to a source')});
  add.onclick=()=>{
   const previous=detail.querySelector('.wiki-owner-acquisition-picker');
   if(previous){previous.remove();return}
   const panel=h('div',{class:'wiki-owner-source-picker wiki-owner-acquisition-picker'});
   const kind=h('select',{class:'wiki-inline-select',
    'aria-label':wt('Тип получения','Source type')},[
    h('option',{value:'',text:wt('Выбери тип получения','Select source type')}),
    h('option',{value:'drop',text:wt('Добыча монстра','Monster loot')}),
    h('option',{value:'monster',text:wt('Справочная связь с монстром','Monster reference')}),
    h('option',{value:'npc',text:wt('Справочная связь с NPC','NPC reference')})
   ]);
   const search=ownerPlainTextField({class:'wiki-inline-input wiki-owner-search',
    'aria-label':wt('Найти монстра или NPC','Find a monster or NPC'),
    placeholder:wt('Поиск по названию…','Search by name…'),autocomplete:'off'});
   const target=h('select',{class:'wiki-inline-select',
    'aria-label':wt('У кого получить','Source to obtain from'),disabled:true});
   const feedback=h('small',{class:'inline-owner-error',role:'status'});
   const hint=h('small',{class:'wiki-source-meta',text:''});
   const label=(text,control)=>h('label',{class:'wiki-owner-source-field'},[
    h('span',{text}),control]);
   panel.append(label(wt('Тип получения','Source type'),kind),
    label(wt('Найди по имени','Search by name'),search),
    label(wt('Выбери источник','Choose source'),target),hint,feedback,
    h('button',{type:'button',class:'wiki-owner-cancel',
     text:wt('Отмена','Cancel'),onclick:()=>panel.remove()}));
   add.after(panel);
   const refresh=()=>{
    const isMonster=kind.value==='drop'||kind.value==='monster';
    const entries=isMonster?Object.entries(wikiData.monsters||{}):
     kind.value==='npc'?Object.entries(wikiData.trades?.npcs||{}):[];
    const q=wikiIndex.normalize(search.value);
    const filtered=entries.filter(([key])=>
     (kind.value!=='drop'||/^[1-9][0-9]{0,14}$/.test(String(key)))&&
     (!q||searchWords(searchTerms(isMonster?'monster':'npc',key),q))
    ).slice(0,90);
    target.replaceChildren(h('option',{value:'',
     text:filtered.length?wt('Выбери запись','Choose entry'):
      wt('Ничего не найдено','No matches')}));
    for(const [key,obj] of filtered){
     const suffix=isMonster&&Number.isFinite(obj.level)?
      wt(' · ур. ',' · lvl ')+obj.level:'';
     target.append(h('option',{value:key,
      text:dataName(isMonster?'monster':'npc',key)+suffix}));
    }
    target.disabled=!kind.value||!filtered.length;
    hint.textContent=kind.value==='drop'?
     wt('Добавит предмет в обычную добычу монстра. Шанс останется не указан.',
      'Adds the item to normal monster loot. Drop chance remains unspecified.'):
     kind.value?
     wt('Справочная связь не изменяет таблицы добычи и обменов.',
      'Reference only; does not modify loot or trade tables.'):'';
   };
   kind.onchange=()=>{search.value='';
    globalThis.PandoraNonCredentialGuard?.sync(search);
    feedback.textContent='';refresh();search.focus()};
   search.oninput=refresh;
   target.onchange=async()=>{
    if(!target.value||!kind.value)return;
    feedback.textContent='';
    const targetId=String(target.value);
    if(kind.value==='drop'){
     if(!/^[1-9][0-9]{0,14}$/.test(targetId)||
      !wikiData.monsters?.[targetId]||!wikiData.items?.[id]){
      feedback.textContent=wt('Монстр или предмет не найден','Monster or item not found');
      return;
     }
     const current=wikiData.drops?.[targetId]||{d:[],s:[]};
     const d=(current.d||[]).map(row=>({...row}));
     const special=(current.s||[]).map(row=>({...row}));
     if([...d,...special].some(row=>String(row.i)===String(id))){
      feedback.textContent=wt('Предмет уже есть в добыче этого монстра.',
       'This item is already in this monster’s loot.');return;
     }
     if(d.length>=200){
      feedback.textContent=wt('Список обычной добычи заполнен.',
       'The normal loot list is full.');return;
     }
     target.disabled=true;
     try{
      await saveWikiRelationRows('drop',targetId,{
       d:[...d,{i:Number(id),n:1,p:null}],s:special});
     }catch(error){target.disabled=false;feedback.textContent=error.message}
     return;
    }
    const selected={type:kind.value,id:targetId};
    if(wikiIndex.sources(id).some(row=>row.type===selected.type&&
     String(row.id)===selected.id)){
     feedback.textContent=wt('Этот источник уже указан.','Source already listed.');return;
    }
    const earlier=wikiData.ownerAcquisitions?.[id]||[];
    if(earlier.length>=24){
     feedback.textContent=wt('Достигнут предел: 24 связи.',
      'Limit reached: 24 references.');return;
    }
    target.disabled=true;
    try{await saveWikiAcquisitions(id,[...earlier,selected])}
    catch(error){target.disabled=false;feedback.textContent=error.message}
   };
   registerOutsidePicker(panel,add);
   refresh();kind.focus();
  };
  detail.append(add);
 };
 const draw=(detailOnly=false,revealSelected=false)=>{
   // A concurrent catalog refresh may invalidate the index while an older
   // Wiki view or icon-manifest fallback is still mounted. Never use null
   // as an index, and never render stale records from a different snapshot.
   if(!wikiIndex){
    if(root.isConnected){
     setWikiView('loading');
     browse.replaceChildren(h('p',{class:'muted',
      text:wt('Загружаю записи…','Loading entries…')}));
     detail.replaceChildren();
    }
    return;
   }
   if(lastWikiIndex!==wikiIndex||lastWikiEnglish!==officialEnglish||
    lastWikiLanguage!==lang){
    // Owner writes rebuild the effective index while the selected link can
    // remain mounted. Refresh its facts and the filtered membership too.
    detailOnly=false;
    nameCache.clear();searchCache.clear();wikiResultsCache=null;
    lastWikiIndex=wikiIndex;lastWikiEnglish=officialEnglish;
    lastWikiLanguage=lang;
    // A new callback on EVERY keystroke defeats WikiData's WeakMap cache.
    // This identity now persists until the catalog or language changes.
    searchResolver=id=>searchTerms(wikiSelection.type,id);
   }
   const mounted=browse.hasChildNodes();
   const previousScroll=mounted?browse.scrollTop:0,previousDetailScroll=detailOnly?detail.scrollTop:0;
  window.PandoraStageItemUI?.dismissPreview();
  const sourceKey=wikiSelection.type+':'+String(wikiSelection.id??'');
  if(wikiSourceRecord!==sourceKey){
   wikiSourceShown=80;wikiUsageShown=80;wikiSourceRecord=sourceKey;
  }
  if(!detailOnly)browse.replaceChildren();
  cleanupOutsidePickers();
  detail.replaceChildren();
  const type=wikiSelection.type;
  const knownMaps=wikiIndex.records('map');
  const records=wikiIndex.records(type);
  const heroCompatible=(rec,level)=>Boolean(catalog.equipment?.[String(rec.id)])&&
   slotKeys.includes(rec.slot)&&rec.isCostumeOverlay!==true&&
   !String(rec.kind||'').startsWith('DECO_')&&
   window.PandoraStudioRules.equipment(rec,{
    job:jobKeys[state.job],slot:rec.slot,level
   }).allowed&&window.PandoraUIPlanner.raceCompatible(rec,state.race,state.gender);
  const utilityCategories=item=>window.PandoraWikiData.utilityCategories(item,wikiData?.skills);
  const isUtilityItem=item=>utilityCategories(item).length>0;
  const matchesWeaponElement=item=>{
   const element=window.PandoraConditionalItemBonuses?.elementOf?.(item);
   return Boolean(element)&&(wikiElementFilter==='all'||element===wikiElementFilter);
  };
  const isVisibleItem=(item,kind)=>kind==='all'?true:
   kind==='equipment'?slotKeys.includes(item.slot):
   kind==='elemental'?matchesWeaponElement(item):
   kind==='utility'?isUtilityItem(item)&&
    (wikiEffectFilter==='all'||utilityCategories(item).includes(wikiEffectFilter)):
    item.slot===kind;
  // Links from monsters, trades and chests must reveal non-equipment rewards too.
  if(type==='item'&&wikiSelection.id!=null&&records?.[wikiSelection.id]){
   const selected=records[wikiSelection.id];
   const permitted=isVisibleItem(selected,wikiItemType)&&
    !(wikiItemType==='all'&&slotKeys.includes(selected.slot));
   if(!permitted){
    const was=wikiItemType;
    wikiItemType=isUtilityItem(selected)?'utility':
     slotKeys.includes(selected.slot)?'equipment':'all';
    if(wikiItemType==='utility')wikiEffectFilter='all';
    if(was!==wikiItemType){renderDetails();return}
    const picker=controls.querySelector('.wiki-equipment-type');
    if(picker)picker.value=wikiItemType;
   }
   if(wikiItemEligibility!=='all'&&
    !heroCompatible(selected,state.level)){
    wikiItemEligibility='all';
    const picker=controls.querySelector('.wiki-eligibility-filter');
    if(picker)picker.value='all';
   }
  }
  const filterModel=type==='skill'?skillModel():null;
  let chapters=wikiBrowseFacets.get(wikiIndex);
  if(!chapters){chapters=new Map();wikiBrowseFacets.set(wikiIndex,chapters)}
  let catalogFacets=chapters.get(type);
  if(!catalogFacets){
   catalogFacets=new Map();
   // Only chapters with filter pickers need the complete set of values.
   if(catalogFilterControls.size)for(const id of Object.keys(records))
    catalogFacets.set(id,wikiIndex.catalogFacet(type,id));
   chapters.set(type,catalogFacets);
  }
  wikiCatalogFilters=window.PandoraWikiData.normalizeCatalogFilters(wikiCatalogFilters);
  if(catalogFilterControls.size)syncCatalogControls(type,catalogFacets);
  // Native filter options can mount before the game-source index is ready.
  // Reconcile counts when the real skill model arrives, without rebuilding
  // the select or losing the player's current choice or D1 RU/EN captions.
  if(type==='skill'&&filterModel){
   const skillPicker=controls.querySelector('.wiki-skill-type');
   for(const option of skillPicker?.options||[]){
    const id=option.value,count=filterModel.counts?.[id];
    if(!Number.isSafeInteger(count)||count<0)continue;
    if(!Object.hasOwn(window.PandoraWikiSkillFilters.names,id))continue;
    const label=window.PandoraWikiLabels.value(override,'skillFilter',id,lang);
    const value=String(count),caption=label+' · '+value;
    if(option.dataset.labelCount!==value)option.dataset.labelCount=value;
    if(option.textContent!==caption)option.textContent=caption;
   }
  }
  if(type==='skill'&&wikiSelection.id!=null&&records?.[wikiSelection.id]&&
   !filterModel.matches(wikiSelection.id,wikiSkillFilter)){
   wikiSkillFilter=filterModel.group(wikiSelection.id);
   const picker=controls.querySelector('.wiki-skill-type');
   if(picker)picker.value=wikiSkillFilter;
  }
  const resultKey=JSON.stringify([type,wikiSearch,wikiItemType,wikiEffectFilter,
   wikiSkillFilter,wikiElementFilter,wikiItemEligibility,state.level,state.job,state.race,
   state.gender,lang,wikiCatalogFilters[type]]);
  let results=wikiResultsCache?.index===wikiIndex&&
   wikiResultsCache.equipment===catalog.equipment&&
   wikiResultsCache.english===officialEnglish&&
   (type!=='skill'||wikiResultsCache.filterModel===filterModel)&&
   wikiResultsCache.key===resultKey?wikiResultsCache.rows:null;
  if(!results){
   results=wikiIndex.search(type,wikiSearch,searchResolver,
    {includeVariants:type==='skill'})
    .filter(([id,rec])=>{
     if(catalogFilterControls.size&&
      !window.PandoraWikiData.matchesCatalogFacet(type,catalogFacets.get(id),wikiCatalogFilters[type]))return false;
     if(type==='skill')return filterModel.matches(id,wikiSkillFilter);
     if(type!=='item')return true;
     if(!isVisibleItem(rec,wikiItemType))return false;
     return ['all','utility'].includes(wikiItemType)||wikiItemEligibility==='all'||
      heroCompatible(rec,state.level);
    });
   if(type==='skill'&&wikiSkillFilter==='racial'&&!wikiSearch)
    results.sort((a,b)=>(wikiRaceOwner(a[0])?.index??99)-
     (wikiRaceOwner(b[0])?.index??99));
   if(type==='map'&&!wikiSearch){
    const geo=window.PandoraAstirLocations;
    const rank=new Map([...(geo?.districtIds||[]),...(geo?.countryIds||[])]
     .map((id,index)=>[id,index]));
    results.sort((a,b)=>(rank.get(String(a[0]))??100)-
     (rank.get(String(b[0]))??100));
   }
   wikiResultsCache={index:wikiIndex,equipment:catalog.equipment,
    english:officialEnglish,filterModel,key:resultKey,rows:results};
  }
  // A source link outside the current search must clear that search, otherwise
  // the linked record opens in details but never appears in the browse list.
  if(wikiSearch&&wikiSelection.id!=null&&records?.[wikiSelection.id]&&
   !results.some(([id])=>id===wikiSelection.id)){
   wikiSearch='';search.value='';globalThis.PandoraNonCredentialGuard?.sync(search);
   draw(false,revealSelected);return;
  }
  browse.classList.toggle('wiki-gear-grid',wikiItemLayout==='grid');
  const selectedIndex=wikiSelection.id==null?-1:results.findIndex(([id])=>id===wikiSelection.id);
  const visible=selectedIndex>=wikiShown?
   [results[selectedIndex],...results.slice(0,wikiShown)]:results.slice(0,wikiShown);
  if(!detailOnly){
   const batch=document.createDocumentFragment();
   summaryLabels.clear();
   const summary=h('p',{class:'muted'});
   summary.append(
    bindOwnerInterfaceText(h('span'),'wiki-ui','resultsShown','Показано','Showing'),
    ' ',String(visible.length),' ',
    bindOwnerInterfaceText(h('span'),'wiki-ui','resultsOf','из','of'),
    ' ',String(results.length),' ',
    bindOwnerInterfaceText(h('span'),'wiki-ui','resultsUnits','записей','entries'));
   batch.append(summary);
   if(!results.length)batch.append(bindOwnerInterfaceText(
    h('p',{class:'muted wiki-empty-result',role:'status'}),'wiki-ui','noMatches',
    'Ничего не найдено.','No matching entries.'));
   let lastPlaceGroup=null,lastRacialGroup=null;
   for(const [id,rec]of visible){
    if(type==='skill'&&wikiSkillFilter==='racial'&&!wikiSearch){
     const owner=wikiRaceOwner(id);
     if(owner&&owner.name!==lastRacialGroup){
      batch.append(h('h4',{class:'wiki-location-list-heading',text:owner.name}));
      lastRacialGroup=owner.name;
     }
    }
    if(type==='map'&&!wikiSearch){
     const geo=window.PandoraAstirLocations;
     const group=geo?.district(id)?'city':geo?.country(id)?'nation':'other';
     if(group!==lastPlaceGroup){
      const label={
       city:['placeCity','Город Астир · районы','Astir city · districts'],
       nation:['placeNation','Государства','Nations'],
       other:['placeOther','Другие локации','Other locations']
      }[group];
      batch.append(bindOwnerInterfaceText(
       h('h4',{class:'wiki-location-list-heading'}),'wiki-ui',...label));
      lastPlaceGroup=group;
     }
    }
    const row=withIcon(wikiLink('',type,id),wikiIcon(type,id,rec),type);
    const copy=h('span',{class:'wiki-catalog-row-copy'},[
     h('span',{class:'wiki-catalog-row-name',text:dataName(type,id)})]);
    if(!catalogFacets.has(id))catalogFacets.set(id,wikiIndex.catalogFacet(type,id));
    const metadata=catalogSummary(type,id,rec,catalogFacets.get(id));
    if(metadata)copy.append(metadata);
    row.append(copy);
    row.setAttribute('data-wiki-record',String(id));
    if(wikiSelection.id===id){
     row.classList.add('selected');
     row.setAttribute('aria-current','page');
    }
    batch.append(row);
   }
   if(results.length>wikiShown){
    const more=h('button',{type:'button',class:'wiki-more',
     onclick:()=>{wikiShown+=100;draw()}});
    more.append(bindOwnerInterfaceText(h('span'),'wiki-ui','morePrefix',
     'Показать ещё','Show more'),' ',
     String(Math.min(100,results.length-wikiShown)),' / ',
     String(results.length-wikiShown));
    batch.append(more);
   }
   browse.append(batch);
   // A new list starts at zero with its return button hidden. Avoid
   // a forced layout of every row before the page itself has been built.
   if(mounted){
    browse.scrollTop=selectedIndex>=wikiShown?0:previousScroll;
    updateListTop();
   }
  }else{
   browse.querySelectorAll('[data-wiki-record]').forEach(row=>{
    const selected=row.getAttribute('data-wiki-record')===wikiSelection.id;
    row.classList.toggle('selected',selected);
    if(selected)row.setAttribute('aria-current','page');
    else row.removeAttribute('aria-current');
   });
  }
  const id=wikiSelection.id,rec=id==null?null:records?.[id];
  let chestProgression=null;
  const revealSelection=Boolean(rec&&revealSelected&&layout.dataset.wikiView==='browse');
  setWikiView(rec?'article':'browse');
  detail.toggleAttribute("data-folio-motion",Boolean(revealSelected));
  if(!rec){
   const mark=window.PandoraStudioIcons?.create('book');if(mark)detail.append(mark);
   detail.append(bindOwnerInterfaceText(h('p'),'wiki-ui','selectPrompt',
    'Выбери запись для просмотра характеристик и связанных источников.',
    'Select an entry to view its details and sources.'));
   return;
  }
  // A wide grid becomes a narrow list beside the article. Its old scroll
  // offset no longer identifies the same row. Reveal only a freshly opened
  // record; history and locale restoration retain their own saved positions.
  // Read the new layout now: a deferred reveal could override a subsequent
  // user scroll and hide the list's Back to top control before it is clicked.
  if(revealSelection){
   const selected=browse.querySelector('[data-wiki-record][aria-current="page"]');
   if(selected){
    const rowBounds=selected.getBoundingClientRect(),listBounds=browse.getBoundingClientRect();
    if(rowBounds.top<listBounds.top||rowBounds.bottom>listBounds.bottom)
     browse.scrollTop+=rowBounds.top-listBounds.top-8;
   }
  }
  // The destination is the real origin, which may belong to another chapter.
  // A neutral label avoids falsely promising a category-specific destination.
  detail.append(wikiBackButton());
   if(validWikiCatalogOrigin(wikiCatalogOrigin))detail.append(catalogReturn);
   if(['monster','map','npc','instance'].includes(type))detail.append(h('span',{class:'wiki-category-symbol','aria-hidden':'true',text:wikiGlyphs[type]}));
   const nameKey=type==='skill'?'skill.'+(rec.branch||'race')+'.'+id:
    ['item','chest'].includes(type)?'item.'+id:null;
   const heading=h('h3',{text:dataName(type,id),
    ...(adminEditing&&lang==='ru'&&nameKey?{'data-edit-key':nameKey}:{}),
    ...(adminEditing&&lang==='en'&&['item','chest'].includes(type)?
     {'data-owner-record':'item:'+id,'data-owner-field':'nameEn'}:{}),
    ...(adminEditing&&(lang==='ru'||['npc','map','monster','soul','instance'].includes(type))&&
     ['monster','map','npc','instance','soul'].includes(type)||
     adminEditing&&lang==='en'&&type==='skill'?
      {'data-owner-record':type+':'+id,
       'data-owner-field':lang==='en'?'nameEn':'name'}:{})});
   detail.append(heading);
   if(adminEditing&&adminToken){
    detail.append(h('p',{class:'wiki-owner-instruction',
     text:wt('✎ Двойной клик или F2 — изменить. При выходе из поля сохранится автоматически.',
      '✎ Double-click or press F2 to edit. Changes save automatically when you leave the field.')}));
    if(['item','chest','map','monster','npc','skill','soul','instance'].includes(type))
     heading.tabIndex=0;
    if(['map','monster'].includes(type)&&
     (type==='map'&&window.PandoraWikiOwnerData.customMapId(id)||
      type==='monster'&&window.PandoraWikiOwnerData.ownerMonsterId(id))){
     const owned=Boolean(rec.ownerCreated);
     if(owned){
      const copy=type==='map'?mapCopy:monsterCopy;
      const bind=type==='map'?mapBind:monsterBind;
      const button=bind(h('button',{type:'button',
       class:'wiki-owner-remove wiki-owner-delete-record'}),'deleteRecordButton');
      const remove=async()=>{
       const maps=wikiIndex.records('map')||{};
       const instances=wikiIndex.records('instance')||{};
       const usedInCustom=Object.values(maps).some(loc=>
        (loc.extraSections||[]).some(group=>
         group.kind===type&&group.entries?.some(x=>String(x)===String(id))));
       const linked=type==='map'?
        (rec.mobs||[]).length||(rec.npcs||[]).length||
         (rec.loot||[]).length||wikiIndex.residents(id).length||
         (window.PandoraHonorGuide?.article?.(override)?.zones||[])
          .some(row=>String(row.mapId)===String(id)):
        wikiIndex.locations(id).length||
         Object.values(instances).some(d=>(d.mobs||[]).some(x=>String(x)===String(id)));
       if(linked||usedInCustom){
        showStudioToast(copy('deleteRecordLinked'),'warning');return;
       }
       if(!confirm(copy('deleteRecordConfirm')))return;
       const key='wikiedit.'+type+'.'+id,before=activeOverride(key);
       if(before===null)return;
       button.disabled=true;
       try{
        await apiRequest('/api/admin/reset',{key},adminToken,{verifyUncertain:true});
        delete override[key];ownerEdits.push({key,before,after:null});
        wikiSelection={type,id:null,highlight:null};wikiSearch='';
        await refreshOwnerCatalog();refreshOwnerUI();
       }catch(error){button.disabled=false;showStudioToast(
        copy('deleteRecordFailure')+' '+error.message,'warning')}
      };
      button.onclick=()=>void remove();
      detail.append(button);
     }
    }
   }
   if(type==='npc'&&rec.ownerCreated&&window.PandoraWikiOwnerData.curatedNpcId(id)&&
     adminEditing&&adminToken){
    const button=npcTradeBind(h('button',{type:'button',
     class:'wiki-owner-remove wiki-owner-delete-record'}),'deleteRecordButton');
    button.onclick=async()=>{
     const linked=Object.values(wikiIndex.records('map')||{}).some(loc=>
      (loc.npcs||[]).some(x=>String(x)===String(id))||
      (loc.extraSections||[]).some(group=>
       group.kind==='npc'&&(group.entries||[]).some(x=>String(x)===String(id))));
     if(linked){
      showStudioToast(npcTradeCopy('deleteRecordLinked'),'warning');
      return;
     }
     if(!confirm(npcTradeCopy('deleteRecordConfirm')))return;
     const key='wikiedit.npc.'+id,before=activeOverride(key);
     if(before===null)return;
     button.disabled=true;
     try{
      await apiRequest('/api/admin/reset',{key},adminToken,{verifyUncertain:true});
      delete override[key];ownerEdits.push({key,before,after:null});
      wikiSelection={type:'npc',id:null,highlight:null};wikiSearch='';
      await refreshOwnerCatalog();refreshOwnerUI();
     }catch(error){button.disabled=false;showStudioToast(
      npcTradeCopy('deleteRecordFailure')+' '+error.message,'warning')}
    };
    detail.append(button);
   }
   const namesakes=wikiIndex.sameName(type,id);
   if(namesakes.length)detail.append(h('small',{class:'wiki-variant-note',
    text:wt('Есть другие варианты с таким названием','Other entries share this name')}));

  if(type==='item'||type==='chest'||type==='soul'){
    const img=wikiImage(wikiIcon(type,id,rec),'wiki-record-icon wiki-item-portrait',type);
    if(img){
     const back=detail.querySelector('.wiki-return-button');
     if(back)back.after(img);else detail.prepend(img);
    }
  }
  const described=type==='chest'?wikiData.items?.[id]:rec;
  const englishDescription=lang==='en'?(described?.descEn||rec?.descEn||officialEnglish?.[
   type==='item'||type==='chest'?'items':type==='soul'?'souls':
   type==='monster'?'monsters':type==='skill'?'skills':'maps']?.[id]?.d):null;
  const rawDescription=englishDescription||described?.desc||'';
  const missingDescription=!rawDescription.trim()||
   /^Недоступно\s*\(не загружено\)$/i.test(rawDescription.trim());
  if(!missingDescription||
   (adminEditing&&adminToken&&(lang==='ru'||['item','chest','npc','map','monster','soul','skill'].includes(type))&&type!=='instance')){
   const text=rawDescription;
   const missing=missingDescription;
   const descKey=type==='skill'?'skilldesc.'+(rec.branch||'race')+'.'+id:
    ['item','chest'].includes(type)?'itemdesc.'+id:null;
   const description=h('p',{class:'wiki-description'+(missing?' wiki-description-placeholder':''),text:
    missing?wt('Двойной клик — добавить описание','Double-click to add description'):'',
    ...(adminEditing&&lang==='ru'&&descKey?{'data-edit-key':descKey}:{}),
    ...(adminEditing&&lang==='en'&&['item','chest'].includes(type)?
     {'data-owner-record':'item:'+id,'data-owner-field':'descEn',
      ...(missing?{'data-owner-empty':'true'}:{})}:{}),
    ...(adminEditing&&(lang==='ru'||['npc','map','monster','soul','instance'].includes(type))&&
     ['monster','map','npc','instance','soul'].includes(type)||
     adminEditing&&lang==='en'&&type==='skill'?
      {'data-owner-record':type+':'+id,
       'data-owner-field':lang==='en'?'descEn':type==='instance'?'blurbRu':'desc',
       ...(missing?{'data-owner-empty':'true'}:{})}:{})});
   if(!missing){
    // Treat the game description as plain text plus verified item references.
    // Never inject game-provided markup into innerHTML.
    description._sourceDescription=text;
    description._itemDescriptionContext=type==='item'?
     window.PandoraItemPresentation.itemDescriptionContext(described,lang):null;
    const lookup=key=>wikiData.items?.[key]?dataName('item',key):null;
    for(const segment of window.PandoraItemPresentation.descriptionSegments(
     text,lookup,lang,description._itemDescriptionContext)){
     if(segment.type==='item'&&segment.exists)
      description.append(wikiLink(segment.text,'item',segment.id));
     else description.append(document.createTextNode(segment.text));
    }
   }
   detail.append(description);
  }
  if(type==='item'){
   if(adminEditing&&adminToken)detail.append(ownerInterfaceEditor(
    'wiki.item.text',wikiItemDisplayRows,
    'Подписи карточки предмета','Item card captions'));
   const kinds=utilityCategories(rec),effects=Array.isArray(rec.effects)?rec.effects:[];
   const activated=[...new Set(effects.filter(effect=>
    effect?.dir==='TARGET'&&/^EP_SKILL_EXEC(?:_|$)/.test(effect.func||'')&&
    wikiData.skills?.[String(effect.a)]).map(effect=>String(effect.a)))];
   if(activated.length){
    const used=h('div',{class:'wiki-effect-usage'});
    used.append(itemBind(h('small'),'onUse'));
    for(const skillId of activated)used.append(wikiLink(
     dataName('skill',skillId),'skill',skillId));
    detail.append(used);
   }
   if(kinds.includes('cure')&&activated.some(skillId=>
    wikiData.skills?.[skillId]?.funcs?.some(effect=>
     effect.ep==='EP_REMOVE_BAD_EFFECT'&&effect.dir==='TARGET')))
    detail.append(h('p',{class:'wiki-description wiki-effect-cure-note',
     text:wt('Снимает один отрицательный эффект с цели.',
      'Removes one negative effect from the target.')}));
   if(kinds.includes('harmful')){
    const eatenPoison=effects.some(effect=>effect.func==='EP_DESTINED_POISON'&&
     effect.dir==='TARGET');
    detail.append(h('p',{class:'wiki-description wiki-harmful-consumable-note',
     text:eatenPoison?
      wt('При употреблении вызывает отравление («Яд»).',
       'Consuming this item causes Poison.'):
      wt('Вызывает отравление («Яд»).','Causes Poison.')}));
    const poisonHit=wikiData.skills?.['430052001'];
    if(poisonHit?.learnable&&
     poisonHit.funcs?.some(effect=>effect.ep==='EP_CAUSE_POISON')){
     const related=h('div',{class:'wiki-effect-usage'});
     related.append(itemBind(h('small'),'relatedSkill'),
      wikiLink(dataName('skill','430052001'),'skill','430052001'));
     detail.append(related);
    }
    const antidotes=Object.entries(wikiData.items||{}).filter(([,item])=>
     item?.effects?.some(effect=>effect.func==='EP_RECOVERY_POISON'&&
      effect.dir==='TARGET')).slice(0,8);
    if(antidotes.length){
     const clean=h('div',{class:'wiki-effect-usage'});
     clean.append(itemBind(h('small'),'poisonRemedy'));
     for(const [cureId]of antidotes)
      clean.append(wikiLink(dataName('item',cureId),'item',cureId));
     detail.append(clean);
    }
   }
   if(kinds.includes('review')){
    detail.append(h('p',{class:'wiki-description wiki-effect-review-note',
     text:wt('Действие предмета пока не описано.',
      'The effect of this item is not yet described.')}));
   }
   const relations=window.PandoraWikiData.itemSkillRelations(id,wikiData.skills);
   const regular=relations.filter(row=>wikiData.skills?.[row.id]?.learnable===true);
   const special=relations.filter(row=>wikiData.skills?.[row.id]?.learnable!==true);
   for(const [group,folded] of [[regular,false],[special,true]]){
    if(!group.length)continue;
    const usage=h(folded?'details':'div',{
     class:'wiki-effect-usage'+(folded?' wiki-special-skill-uses':'')
    });
    if(folded)usage.append(itemBind(h('summary'),'extraActions','text',' ('+group.length+')'));
    for(const relation of group){
     const created=relation.produces.includes(Number(id));
     const line=h('div',{class:'wiki-effect-usage-row'});
     line.append(itemBind(h('small'),created?'craftedWith':'consumedBy'),
      wikiLink(dataName('skill',relation.id),'skill',relation.id));
     if(created&&relation.consumes.length){
      line.append(itemBind(h('small'),'ingredients'));
      for(const itemId of relation.consumes)
       if(wikiData.items?.[String(itemId)]){
        line.append(wikiLink(dataName('item',String(itemId)),'item',String(itemId)));
        const qty=relation.consumedQuantities?.[itemId];
        if(Number.isSafeInteger(qty)&&qty>0)line.append(h('small',{
         class:'wiki-effect-quantity',text:'×'+qty}));
       }
     }
     if(!created&&relation.produces.length){
      line.append(itemBind(h('small'),'produces'));
      for(const itemId of relation.produces)
       if(wikiData.items?.[String(itemId)]){
        line.append(wikiLink(dataName('item',String(itemId)),'item',String(itemId)));
        const qty=relation.producedQuantities?.[itemId];
        if(Number.isSafeInteger(qty)&&qty>0)line.append(h('small',{
         class:'wiki-effect-quantity',text:'×'+qty}));
       }
     }
     if(!created&&relation.consumes.length>1){
      line.append(itemBind(h('small'),'otherIngredients'));
      for(const itemId of relation.consumes)
       if(itemId!==Number(id)&&wikiData.items?.[String(itemId)]){
        line.append(wikiLink(dataName('item',String(itemId)),'item',String(itemId)));
        const qty=relation.consumedQuantities?.[itemId];
        if(Number.isSafeInteger(qty)&&qty>0)line.append(h('small',{
         class:'wiki-effect-quantity',text:'×'+qty}));
       }
     }
     usage.append(line);
    }
    detail.append(usage);
   }
  }
  if(type==='map'){
   const geo=window.PandoraAstirLocations;
   const district=geo?.district(id),nation=geo?.country(id);
   if(district){
    const city=h('div',{class:'wiki-astir-neighborhoods'});
    city.append(h('small',{text:wt('Районы города Астир','Astir city districts')}));
    for(const placeId of geo.districtIds)
     city.append(wikiLink(dataName('map',placeId),'map',placeId));
    detail.append(city);
   }else if(nation)detail.append(h('span',{class:'wiki-map-kind',
    text:wt('Государство','Nation')}));
  }
  if(type==='item'||type==='chest'){
   appendRewardChestInfo(id);
   if(type==='chest')chestProgression=appendRewardChestChain(id,heading);
  }
  const renderClassEligibility=(keys,isItem=false,target=detail)=>{
   const manage=adminEditing&&adminToken&&(isItem||type==='skill');
   const saveClasses=next=>isItem?saveWikiItemField(id,'classes',next):
    saveWikiRecordField('skill',id,'classes',next);
   if(!keys.length&&!manage)return;
   const all=jobKeys.every(id=>keys.includes(id));
   if(all&&!manage){
    target.append(h('p',{class:'wiki-class-all',text:'✦ '+wt('Все классы','All classes')}));
    return;
   }
   const tags=h('div',{class:'wiki-class-tags',role:'list'});
   for(const key of keys){
    const name=classLabel(key);
    if(!name)continue;
    const chip=h('span',{class:'wiki-class-tag'+(key===jobKeys[state.job]?' is-hero-class':''),
     role:'listitem',title:name},[
      h('span',{class:'wiki-class-sigil','aria-hidden':'true',text:'✦'}),
      h('span',{text:name})
    ]);
    if(manage)chip.append(h('button',{type:'button',class:'wiki-owner-remove',
     text:'×','aria-label':wt('Убрать класс ','Remove class ')+name,
     onclick:()=>void saveClasses(Object.fromEntries(keys.filter(x=>x!==key).map(x=>[x,1])))
     .catch(error=>showStudioToast(error.message,'warning'))}));
    tags.append(chip);
   }
   if(manage&&keys.length<jobKeys.length){
    const plus=h('button',{type:'button',class:'wiki-owner-plus',text:'+',
     'aria-label':wt('Добавить доступный класс','Add eligible class')});
    plus.onclick=()=>{
     const select=h('select',{class:'wiki-inline-select','aria-label':wt('Выбери класс','Choose class')});
     select.append(h('option',{value:'',text:wt('Выбери класс','Choose class')}));
     for(const key of jobKeys.filter(x=>!keys.includes(x)))
      select.append(h('option',{value:key,text:classLabel(key)||key}));
     plus.replaceWith(select);
     select.onchange=()=>{if(select.value)void saveClasses(
      Object.fromEntries([...keys,select.value].map(x=>[x,1])))
      .catch(error=>showStudioToast(error.message,'warning'))};
     select.onblur=()=>{if(select.isConnected)select.replaceWith(plus)};
     select.focus();
    };
    tags.append(plus);
   }
   target.append(h('div',{class:'wiki-allowed-classes'},[
    h('h4',{text:wt('Доступные классы','Eligible classes')}),tags
   ]));
  };
  const moreSources=(rows,group='sources')=>{
   const shown=group==='usage'?wikiUsageShown:wikiSourceShown;
   if(rows.length<=shown)return;
   const more=h('button',{type:'button',class:'wiki-more',
    onclick:()=>{
     if(group==='usage')wikiUsageShown+=80;
     else wikiSourceShown+=80;
     draw(true);
    }});
   const counters=Math.min(80,rows.length-shown)+' / '+(rows.length-shown);
   if(type==='item')itemBind(more,'showMore','text',counters);
   else more.textContent=wt('Показать ещё ','Show more ')+counters;
   detail.append(more);
  };
  if(type==='item'){
    if(adminEditing&&adminToken&&lang==='ru'){
     const sourceNote=String(rec.sourceNote||'');
     const note=h('p',{class:sourceNote?'':'wiki-description-placeholder',
      text:sourceNote||itemCopy('sourceNoteEmpty'),
      ...(adminEditing&&adminToken&&lang==='ru'?{
       'data-owner-record':'item:'+id,'data-owner-field':'sourceNote',
       ...(!sourceNote?{'data-owner-empty':'true'}:{})}:{})});
     if(!sourceNote)itemBind(note,'sourceNoteEmpty');
     detail.append(h('section',{class:'wiki-owner-note'},[
      itemBind(h('strong'),'sourceNoteHeading'),note]));
    }
    const dl=h('dl',{class:'item-fields'});
    const itemFields=[
     [wt('Тип','Type'),window.PandoraItemPresentation.kind(rec,lang),'kind'],
     [wt('Уровень','Level'),rec.level,'level'],
     [wt('Атака','Attack'),rec.W,'W'],
     [wt('Пробитие','Penetration'),rec.PEN,'PEN'],
     [wt('Защита','Defense'),rec.AC,'AC'],
     [wt('Скорость атаки','Attack speed'),rec.atkspeed,'atkspeed'],
     [wt('Дальность','Range'),rec.range,'range'],
     // Cloaks, earrings, rings and amulets do not possess Soul sockets.
     // Reuse the exact same eligibility rule as equipment selection/tooltips.
     ...(window.PandoraEquipmentPlan.supportsSoulSlot(rec.slot,rec)?
      [[wt('Слоты душ','Soul slots'),rec.soulslot,'soulslot']]:[])
    ];
    for(const [label,value,key]of itemFields)if(value!=null){
     const presentation=window.PandoraItemPresentation;
     let fieldName=presentation.fieldLabel(key,lang,override)||label;
     let hint=presentation.fieldHint(key,lang,override)||fieldName;
     const caption=h('span',{text:fieldName,title:hint,class:'wiki-help-word'});
     const dt=h('dt',{class:'wiki-help-label','data-item-field':key},[caption]);
     if(adminEditing&&adminToken&&presentation.fieldHintKey(key)){
      const recordKey='book.'+presentation.fieldHintKey(key);
      const editLabel=event=>{
       event.preventDefault();event.stopPropagation();
       if(dl.querySelector('.wiki-item-field-inline-editor'))return;
       // Put the input in its own row across both dl columns. The numeric
       // value stays aligned with the label while the owner types.
       const editorHost=h('div',{class:'wiki-item-field-inline-editor wiki-label-inline-edit',
        'data-editor-field':key,text:fieldName});
       const buttons=[...dt.querySelectorAll('.wiki-hint-pencil')];
       dd.after(editorHost);for(const button of buttons)button.hidden=true;
       editWikiValue(editorHost,fieldName,{
        type:'text',returnFocus:event.currentTarget||caption,
        onCommit:async next=>{
         if(next.length>90)throw Error(wt('Название слишком длинное','Label is too long'));
         await saveGuidePatch(recordKey,{[lang==='en'?'en':'ru']:next});
        },
        onCommitted:next=>{fieldName=next;caption.textContent=next},
        onFinished:()=>{editorHost.remove();for(const button of buttons)button.hidden=false}
       });
      };
      const editHint=event=>{
       event.preventDefault();event.stopPropagation();
       if(dl.querySelector('.wiki-item-field-inline-editor'))return;
       const editorHost=h('div',{class:'wiki-item-field-inline-editor wiki-hint-inline-edit',
        'data-editor-field':key,text:hint});
       const buttons=[...dt.querySelectorAll('.wiki-hint-pencil')];
       dd.after(editorHost);for(const button of buttons)button.hidden=true;
       editWikiValue(editorHost,hint,{
        type:'text',returnFocus:event.currentTarget||caption,
        onCommit:async next=>{
         if(next.length>220)throw Error(wt('Подсказка слишком длинная','Hint is too long'));
         const field=lang==='en'?'hintEn':'hintRu';
         await saveGuidePatch(recordKey,{[field]:next});
        },
        onCommitted:next=>{hint=next;caption.title=next},
        onFinished:()=>{editorHost.remove();for(const button of buttons)button.hidden=false}
       });
      };
      caption.classList.add('wiki-label-editable');
      caption.tabIndex=0;
      caption.setAttribute('aria-keyshortcuts','F2');
      caption.addEventListener('dblclick',editLabel);
      caption.addEventListener('keydown',event=>{
       if(event.key==='F2'){editLabel(event)}
      });
      if(hint&&hint.trim()&&hint!==fieldName)
       dt.append(h('button',{type:'button',class:'wiki-hint-pencil',
        text:'✎',title:wt('Изменить подсказку','Edit hint'),
        'aria-label':wt('Изменить подсказку: ','Edit hint: ')+fieldName,
        onclick:editHint}));
     }
     const dd=h('dd',{text:String(value),class:adminEditing&&adminToken?'wiki-edit-value':''});
     if(adminEditing&&adminToken){
      dd.title=wt('Двойной клик для изменения','Double-click to edit');
      dd.ondblclick=e=>{
       e.preventDefault();e.stopPropagation();
       if(key==='kind'){
        const options=window.PandoraItemPresentation.kindOptions(lang);
        const present=new Set(Object.values(wikiData.items||{}).filter(x=>x?.slot===rec.slot).map(x=>x.kind));
        if(rec.slot==='weapon')
         for(const value of ['1H_SWORD','2H_SWORD','1H_AXE','2H_AXE','1H_BLUNT_WEAPON','2H_BLUNT_WEAPON','POLE_ARM','LANCE','BOW','CROSSBOW','WAND','STAFF'])present.add(value);
        present.add(rec.kind);
        editWikiValue(dd,rec.kind,{type:'select',options:options.filter(x=>present.has(x.value)),
         onCommit:next=>saveWikiItemField(id,'kind',next)});
       }else editWikiValue(dd,value,{type:'number',max:key==='soulslot'?3:100000,
        integer:key==='soulslot'||key==='PEN',strictInteger:key==='PEN',
        numericLabel:key==='PEN'?fieldName:null,onCommit:next=>saveWikiItemField(id,key,next)});
      };
     }
     dl.append(dt,dd);
    }
    if(rec.twoHanded===true)dl.append(itemBind(h('dt'),'grip'),
     itemBind(h('dd'),'twoHanded'));
    detail.append(dl);
    if(adminEditing&&adminToken){
     const missing=itemFields.filter(([,value,key])=>value==null&&key!=='kind');
     if(missing.length){
      const add=h('button',{type:'button',class:'wiki-owner-plus wiki-item-add-field',
       text:wt('+ Параметр предмета','+ Item field')});
      add.onclick=()=>{
       const select=h('select',{class:'wiki-inline-select',
        'aria-label':wt('Добавить параметр предмета','Add item field')});
       select.append(h('option',{value:'',text:wt('Выбери параметр','Select field')}));
       for(const [label,,key] of missing)
        select.append(h('option',{value:key,text:label}));
       add.replaceWith(select);
       select.onchange=()=>{
        if(!select.value)return;
        if(select.value!=='PEN'){
         void saveWikiItemField(id,select.value,0).catch(e=>showStudioToast(e.message,'warning'));
         return;
        }
        // Unknown PEN and a confirmed zero have different attack ranges.
        const label=window.PandoraItemPresentation.fieldLabel('PEN',lang,override);
        const dt=h('dt',{'data-item-field':'PEN',text:label}),dd=h('dd');
        select.onblur=null;select.remove();dl.append(dt,dd);
        editWikiValue(dd,'',{type:'number',integer:true,strictInteger:true,
         numericLabel:label,returnFocus:add,onCommit:next=>saveWikiItemField(id,'PEN',next),
         onFinished:()=>{dt.remove();dd.remove();if(dl.isConnected)dl.after(add)}});
       };
       select.onblur=()=>{if(select.isConnected)select.replaceWith(add)};
       select.focus();
      };
      detail.append(add);
     }
    }
    // Enhancement text is available even when the source omits base effects.
    const conditionalRules=window.PandoraConditionalItemBonuses;
    const conditional=conditionalRules?.parse?.(rec);
    const proc=conditional?.iceBlast||conditional?.phoenix;
    const showEnhancements=conditional?.rows?.length||proc;
    if(rec.effects?.length||(adminEditing&&adminToken)||showEnhancements){
     const effectRows=rec.effects||[];
     const itemEditor=window.PandoraStudioItemOwnerEditor;
     const effectOptions=adminEditing&&adminToken?
      itemEditor.effectOptions(wikiData.items,rec,lang):[];
     // Four fortress-repair minerals use the same raw EP_HEAL_LIFE opcode
     // as character potions, but their recipient is a structure. Contextual
     // Wiki wording must never turn tower restoration into hero HP recovery.
     const structureRepair=rec.kind==='UTENSIL'&&
      [66004,66005,66006,66010].includes(rec.id)&&
      effectRows.length===1&&
      effectRows[0]?.func==='EP_HEAL_LIFE'&&
      effectRows[0]?.dir==='TARGET';
     const labelFor=code=>structureRepair&&code==='EP_HEAL_LIFE'?
      wt('Восстановление прочности сооружения','Restore structure durability'):
      itemEditor.effectDisplayLabel(code,lang);
     const update=(index,patch)=>saveWikiItemField(id,'effects',
      effectRows.map((effect,i)=>i===index?{...effect,...patch}:effect));
     const list=h('div',{class:'wiki-owner-effects'});
     if(effectRows.length||(adminEditing&&adminToken))
      list.append(itemBind(h('h4'),rec.slot==null?'itemEffects':'itemBonuses'));
     if(structureRepair)list.append(h('p',{
      class:'wiki-structure-repair-note',
      text:wt('Показатель ремонта сооружения — не восстановление ОЗ персонажа.',
       'Structure repair parameter, not character HP recovery.')
     }));
     for(const [index,effect] of effectRows.entries()){
      const row=h('div',{class:'wiki-owner-effect'});
      const effectName=h('span',{class:'wiki-owner-effect-name',text:labelFor(effect.func),
       title:adminEditing&&adminToken?'Двойной клик — выбрать другой эффект':''});
      if(adminEditing&&adminToken){
       effectName.classList.add('wiki-edit-value');
       effectName.ondblclick=e=>{
        e.preventDefault();e.stopPropagation();
        editWikiValue(effectName,effect.func,{
         type:'select',options:effectOptions.some(row=>row.value===effect.func)?
           effectOptions:[...effectOptions,{value:effect.func,label:labelFor(effect.func)}],
         onCommit:next=>update(index,{func:next})});
       };
      }
      row.append(effectName);
      for(const [key,label] of [['a','Бонус'],['b','Доп. параметр']]){
        if(key==='a'&&!(adminEditing&&adminToken)&&
         !itemEditor.effectHasDisplayAmount(effect.func))continue;
        const initial=effect[key];
        if(key==='b'&&!adminEditing)continue;
        if(initial==null&&!adminEditing)continue;
        const value=h('span',{class:'wiki-owner-effect-value'});
        if(adminEditing&&adminToken&&(key==='b'||
         (key==='a'&&effect.func==='EP_DESTINED_POISON')))
         value.append(h('small',{text:key==='a'?
          wt('Неизвестный параметр','Unknown effect parameter'):label}));
        const signed=/^EP_(?:MAXLIFE|MAXMANA|STRENGTH|VITARITY|AGILITY|DEXTERITY|SPIRITUAL|INTELIGENCE|ARMORCLASS|TOHIT|CRITICALRATE|DAMAGERATE|FIRE_RESISTANCE|COLD_RESISTANCE|MAGIC_RESISTANCE|ATTACKINTERVAL|DARK_RESISTANCE|HOLY_RESISTANCE|POISON_RESISTANCE|MOVESPEED|AVOIDANCE|DESTINE_WARDING|ELEMENT_DAMAGE|VOLUME_EXP|IMMUNE_BURN|IMMUNE_NUMB|IMMUNE_VIT_TYPE|SKILL_BENCH)/.test(effect.func);
        const percentage=key==='a'&&(/_SCALE$/.test(effect.func)||
         ['EP_IMMUNE_BURN','EP_IMMUNE_VIT_TYPE','EP_SKILL_BENCH','EP_SKILL_DELAY','EP_IMMUNE_NUMB'].includes(effect.func));
        const formatted=initial==null?'—':
         (signed&&Number(initial)>0?'+'+initial:String(initial))+(percentage?'%':'');
        const number=h('strong',{text:formatted});
       if(adminEditing&&adminToken){
        number.classList.add('wiki-edit-value');
        number.title='Двойной клик — изменить число';
        number.ondblclick=e=>{
         e.preventDefault();e.stopPropagation();
         editWikiValue(number,initial??0,{type:'number',min:-100000,max:100000,
          onCommit:n=>update(index,{[key]:n})});
        };
       }
       value.append(number);row.append(value);
      }
      if(!(adminEditing&&adminToken)&&rec.slot!=null&&
       itemEditor.effectUsesSkillId(effect.func)&&
       wikiData.skills?.[String(effect.a)]){
       const procSkillId=String(effect.a);
       row.append(h('span',{class:'wiki-owner-effect-value wiki-effect-linked-skill'},[
        wikiLink(dataName('skill',procSkillId),'skill',procSkillId)]));
      }
      if(adminEditing&&adminToken){
       const dir=h('span',{class:'wiki-owner-effect-value'});
       dir.append(itemBind(h('small'),'effectDirection'));
       const indicator=itemBind(h('strong',{class:'wiki-edit-value',
        title:wt('Двойной клик — выбрать применение',
         'Double-click to choose recipient')}),
        effect.dir==='CASTER'?'effectCaster':'effectTarget');
       indicator.ondblclick=e=>{
        e.preventDefault();e.stopPropagation();
        editWikiValue(indicator,effect.dir,{type:'select',options:[
         {value:'TARGET',label:itemCopy('effectTarget')},
         {value:'CASTER',label:itemCopy('effectCaster')}],
         onCommit:next=>update(index,{dir:next})});
       };
       dir.append(indicator);row.append(dir);
       row.append(h('button',{type:'button',class:'wiki-owner-remove',
        text:'×','aria-label':'Удалить эффект '+labelFor(effect.func),
        onclick:()=>void saveWikiItemField(id,'effects',
         effectRows.filter((_,i)=>i!==index)).catch(e=>showStudioToast(e.message,'warning'))}));
      }
      list.append(row);
     }
     if(adminEditing&&adminToken){
      const plus=itemBind(h('button',{type:'button',class:'wiki-owner-plus'}),'effectAdd');
      plus.onclick=()=>{
       if(list.querySelector('.wiki-owner-effect-picker'))return;
       const panel=h('div',{class:'wiki-owner-source-picker wiki-owner-effect-picker'});
       const search=ownerPlainTextField({class:'wiki-inline-input wiki-owner-search'});
       itemBind(search,'effectSearch','placeholder');
       itemBind(search,'effectSearchAria','aria-label');
       
       const chooser=itemBind(h('select',{class:'wiki-inline-select'}),
        'effectChoose','aria-label');
       const error=h('small',{class:'inline-owner-error',role:'status'});
       const fill=()=>{
        const q=wikiIndex.normalize(search.value);
        const matches=effectOptions.filter(row=>!q||
         searchWords(row.label+' '+row.value,q));
        chooser.replaceChildren(itemBind(h('option',{value:''}),
         matches.length?'effectChoose':'effectMissing'));
        for(const row of matches)chooser.append(h('option',{value:row.value,text:row.label}));
       };
       search.oninput=fill;
       chooser.onchange=async()=>{
        if(!chooser.value)return;
        if(effectRows.length>=32){error.textContent=wt(
         'Можно добавить не более 32 эффектов','You can add at most 32 effects');return}
        chooser.disabled=true;
        try{await saveWikiItemField(id,'effects',[
         ...effectRows,{func:chooser.value,dir:'TARGET',exclusive:null,a:0,b:null}])}
        catch(e){error.textContent=e.message;chooser.disabled=false}
       };
       panel.append(search,chooser,error);plus.after(panel);
       registerOutsidePicker(panel,plus);
       fill();search.focus();
      };
      list.append(plus);
     }
     if(showEnhancements){
      const section=h('section',{class:'wiki-conditional-bonuses'});
      section.append(h('h4',{text:wt('Бонусы заточки','Enhancement bonuses')}),
       h('p',{class:'wiki-conditional-condition',text:
        wt(conditional.condition,conditional.conditionEn)}));
      for(const bonus of conditional.rows){
       const line=h('div',{class:'wiki-owner-effect wiki-conditional-row'});
       line.append(h('span',{class:'wiki-owner-effect-name',text:wt(bonus.name,bonus.nameEn||bonus.name)}),
        h('span',{class:'wiki-owner-effect-value'},[
         h('strong',{text:(bonus.absolute||bonus.value<=0?'':'+')+bonus.value+(bonus.unit==='%'?'%':'')})
        ]));
       section.append(line);
      }
      if(proc){
       const ice=Boolean(conditional.iceBlast);
       const name=ice?wt('Ледяной взрыв','Ice Blast'):wt('Пламя феникса','Phoenix Flame');
       const explanation=ice?conditionalRules.iceBlastExplanation(proc,lang==='en'):
        conditionalRules.phoenixExplanation(proc,lang==='en');
       const line=h('div',{class:'wiki-owner-effect wiki-conditional-row'});
       const title=h('span',{class:'wiki-owner-effect-name'});
       const term=h('span',{class:'wiki-conditional-term',tabindex:'0',
        'aria-label':explanation,text:name});
       title.append(h('span',{text:wt('Шанс призвать ','Chance to summon ')}),term);
       if(proc.spellHit)title.append(wt(' при попадании заклинанием',' on a magic hit'));
       line.append(title,h('span',{class:'wiki-owner-effect-value'},[
        h('strong',{text:'+'+proc.chance+'%'})]));
       const tip=h('div',{class:ice?'wiki-ice-explanation':'wiki-phoenix-explanation',role:'note',
        text:explanation});section.append(line,tip);
      }
      list.append(section);
     }
     detail.append(list);
    }
    if(!wikiIndex.rewardChest(id))renderClassEligibility(Object.keys(rec.classes||{}).filter(key=>rec.classes[key]),true);
    const wearers=window.PandoraUIPlanner.outfitWearers(rec,lang);
    if(wearers?.length)detail.append(h('div',{class:'wiki-item-wearers'},[
     itemBind(h('small'),'wearableBy'),
     h('div',{class:'wiki-wearer-tags'},wearers.map(name=>
      h('span',{class:'wiki-wearer-tag',text:'✧ '+name})))
    ]));
    detail.append(itemBind(h('h4'),'obtainHeading'));
    const found=wikiIndex.sources(id);
    if(!found.length)detail.append(itemBind(h('p',{class:'muted'}),
     wikiIndex.rewardChest(id)?'levelRewardAbove':'sourcesMissing'));
    if(found.length)appendSourceFlow(found,id);
    moreSources(found);
    appendAcquisitionEditor(id);
    const usedIn=wikiIndex.materialUses(id);
    if(usedIn.length){
     detail.append(itemBind(h('h4'),'usedInNpcTrades','text',String(usedIn.length)));
     const recipes=h('div',{class:'wiki-recipe-uses'});
     for(const trade of usedIn.slice(0,wikiUsageShown)){
      const entry=h('div',{class:'wiki-recipe-use'+
       (wikiSelection.highlight===String(trade.i)?' highlighted':'')});
      const product=itemLink(trade.i,dataName('item',trade.i),id);
      product.classList.add('wiki-recipe-result');
      entry.append(product);
      if(adminEditing&&adminToken){
       const materialIndex=(trade.mats||[]).findIndex(row=>String(row.i)===String(id));
       if(materialIndex>=0){
        const current=trade.mats[materialIndex];
        const quantity=h('span',{class:'wiki-edit-value',text:' ×'+(current.n??1)});
        // The edited number remains a trade value. Reuse the same existing
        // RU/EN D1-authored quantity hint as the NPC exchange editor.
        npcTradeBind(quantity,'materialQuantityHint','title');
        quantity.ondblclick=e=>{e.preventDefault();editWikiValue(quantity,current.n??1,
         {type:'number',min:1,max:999999,integer:true,onCommit:n=>
          saveWikiTradeRecipe({...trade,mats:trade.mats.map((x,i)=>
           i===materialIndex?{...x,n}:x)})})};
        entry.append(quantity,h('button',{type:'button',class:'wiki-owner-remove',
         text:'×','aria-label':wt('Исключить материал из обмена NPC',
          'Remove material from NPC trade'),
         onclick:()=>void saveWikiTradeRecipe({...trade,
          mats:trade.mats.filter((_,i)=>i!==materialIndex)})
          .catch(err=>showStudioToast(err.message,'warning'))}));
       }
      }
      const npcs=[...new Set((trade.npc||[]).map(String))].slice(0,5);
      if(npcs.length){
       const places=h('div',{class:'wiki-recipe-npcs'});
       for(const npcId of npcs)places.append(wikiLink('♙ '+dataName('npc',npcId),'npc',npcId,trade.i));
       entry.append(places);
      }
      recipes.append(entry);
     }
     detail.append(recipes);
     moreSources(usedIn,'usage');
    }
    if(adminEditing&&adminToken){
     const plus=h('button',{type:'button',class:'wiki-owner-plus wiki-add-source',
      text:wt('+ Обмен NPC с этим материалом','+ NPC trade using this item')});
     plus.onclick=()=>{
      if(detail.querySelector('.wiki-owner-trade-npc'))return;
      const panel=h('div',{class:'wiki-owner-source-picker wiki-owner-trade-npc'});
      const pick=h('select',{class:'wiki-inline-select',
       'aria-label':wt('Выбери NPC для обмена','Choose an NPC for a trade')});
      pick.append(h('option',{value:'',text:wt('Выбери NPC','Choose NPC')}));
      for(const [npcId] of Object.entries(wikiData.trades.npcs||{}))
       pick.append(h('option',{value:npcId,text:dataName('npc',npcId)}));
      panel.append(pick,h('button',{type:'button',class:'wiki-owner-cancel',
        text:wt('Отмена','Cancel'),onclick:()=>panel.remove()}));plus.after(panel);
      pick.onchange=()=>{
       if(!pick.value)return;
       const npcId=Number(pick.value);
       wikiItemChoice(panel,async rewardId=>{
        let unique=null;
        for(let n=0;n<30;n++){
         const candidate=900000000+crypto.getRandomValues(new Uint32Array(1))[0];
         if(!(wikiData.trades.trades||[]).some(x=>x.id===candidate)&&
          !Object.hasOwn(override,'tradeedit.'+candidate)){unique=candidate;break}
        }
        if(unique===null)throw Error(wt('Не удалось назначить уникальный номер',
         'Could not reserve a unique trade ID'));
        await saveWikiTradeRecipe({id:unique,i:rewardId,npc:[npcId],
         mats:[{i:Number(id),n:1}],gold:0,honor:0,exp:0});
       });
      };
      pick.focus();
     };
     detail.append(plus);
     // Reciprocal workflow: create a real NPC recipe from the reward item,
     // rather than a reference-only acquisition link.
     const rewardTrade=h('button',{type:'button',
      class:'wiki-owner-plus wiki-add-source wiki-owner-reward-trade-button',
      text:wt('+ Получить через обмен NPC','+ Obtain via NPC trade')});
     rewardTrade.onclick=()=>{
      if(detail.querySelector('.wiki-owner-reward-trade'))return;
      const panel=h('div',{class:'wiki-owner-source-picker wiki-owner-reward-trade'});
      const search=ownerPlainTextField({class:'wiki-inline-input wiki-owner-search',
       placeholder:wt('Найти NPC…','Find an NPC…'),autocomplete:'off',
       'aria-label':wt('Поиск NPC для обмена','Find NPC for trade')});
      const npc=h('select',{class:'wiki-inline-select',
       'aria-label':wt('Выбери NPC','Choose NPC')});
      const feedback=h('small',{class:'inline-owner-error',role:'status'});
      const filter=()=>{
       const q=wikiIndex.normalize(search.value);
       const matches=Object.entries(wikiData.trades?.npcs||{})
        .filter(([npcId])=>!q||searchWords(searchTerms('npc',npcId),q))
        .slice(0,90);
       npc.replaceChildren(h('option',{value:'',text:matches.length?
        wt('Выбери NPC','Choose NPC'):wt('NPC не найден','NPC not found')}));
       for(const [npcId] of matches)npc.append(h('option',{value:npcId,
        text:dataName('npc',npcId)}));
       npc.disabled=!matches.length;
      };
      panel.append(h('small',{text:wt(
       'Выбери NPC, затем предмет, необходимый для обмена.',
       'Choose an NPC, then an item required for the trade.')}),
       search,npc,feedback,
       h('button',{type:'button',class:'wiki-owner-cancel',
        text:wt('Отмена','Cancel'),onclick:()=>panel.remove()}));
      rewardTrade.after(panel);search.oninput=filter;
      npc.onchange=()=>{
       if(!npc.value)return;
       const npcId=Number(npc.value);
       wikiItemChoice(panel,async materialId=>{
        if(!wikiData.items?.[materialId]||!wikiData.trades?.npcs?.[npcId])
         throw Error(wt('Предмет или NPC не найден','Item or NPC not found'));
        // Never create the same free one-material recipe twice.
        const duplicate=(wikiData.trades.trades||[]).some(trade=>
         String(trade.i)===String(id)&&
         (trade.npc||[]).some(n=>String(n)===String(npcId))&&
         (trade.mats||[]).length===1&&
         String(trade.mats[0].i)===String(materialId)&&
         Number(trade.mats[0].n)===1&&
         Number(trade.gold||0)===0&&Number(trade.honor||0)===0&&
         Number(trade.exp||0)===0);
        if(duplicate)throw Error(wt(
         'Такой обмен уже указан.','This trade is already listed.'));
        let unique=null;
        for(let n=0;n<30;n++){
         const candidate=900000000+crypto.getRandomValues(new Uint32Array(1))[0];
         if(!(wikiData.trades.trades||[]).some(row=>row.id===candidate)&&
          !Object.hasOwn(override,'tradeedit.'+candidate)){
          unique=candidate;break;
         }
        }
        if(unique===null)throw Error(wt('Не удалось создать обмен','Could not create trade'));
        await saveWikiTradeRecipe({id:unique,i:Number(id),npc:[npcId],
         mats:[{i:materialId,n:1}],gold:0,honor:0,exp:0});
       });
      };
      registerOutsidePicker(panel,rewardTrade);
      filter();search.focus();
     };
     detail.append(rewardTrade);
    }
  }else if(type==='skill'){
    const skillCaption=(tag,key,ru,en)=>{
     const node=bindOwnerInterfaceText(h(tag),'wiki-ui',key,ru,en);
     if(adminEditing&&adminToken)ownerCopyLabel(node,'wiki-ui',key,ru,en,{
      onCommitted:value=>applyOwnerInterfaceEditedValue('wiki-ui',key,value)});
     return node;
    };
    const skillFields=[
     [wt('Уровень героя','Hero level'),rec.charLevel,'charLevel'],
     [wt('Затраты ОМ','MP cost'),rec.mana,'mana'],
     [wt('Подготовка, с','Cast, sec'),rec.cast,'cast'],
     [wt('Перезарядка, с','Cooldown, sec'),rec.cooldown,'cooldown'],
     [wt('Дальность','Range'),rec.range,'range']
    ];
    const dl=h('dl',{class:'wiki-skill-metrics'});
    const learning=h('section',{class:'wiki-skill-learning'});
    learning.append(skillCaption('h4','skillRequirementsHeading','Требования','Requirements'));
    const learningFields=h('dl',{class:'item-fields wiki-skill-learning-fields'});
    const racialOwner=wikiRaceOwner(id);
    if(racialOwner)learningFields.append(h('dt',{text:wt('Раса','Race')}),
     h('dd',{text:racialOwner.name}));
    const metricLabels={
     charLevel:['skillCompareHeroLevelLabel','Уровень героя','Hero level'],
     mana:['skillCompareManaLabel','Затраты ОМ','MP cost'],
     cast:['skillCompareCastLabel','Подготовка, с','Cast, sec'],
     cooldown:['skillCompareCooldownLabel','Перезарядка, с','Cooldown, sec'],
     range:['skillMetricRangeLabel','Дальность','Range']
    };
    for(const [,value,key] of skillFields)if(value!=null){
     const title=skillCaption('dt',...metricLabels[key]);
     const figure=wikiOwnerNumeric(h('dd',{text:String(value)}),value,
      'skill',id,key,{integer:key==='charLevel'});
     if(key==='charLevel')learningFields.append(title,figure);
     else dl.append(h('div',{class:'wiki-skill-metric','data-skill-metric':key},[title,figure]));
    }
    if(dl.childElementCount)detail.append(dl);
    if(learningFields.childElementCount)learning.append(learningFields);
    renderClassEligibility(Object.keys(rec.classes||{}).filter(key=>rec.classes[key]),false,learning);
    detail.append(learning);
    if(adminEditing&&adminToken){
     const missing=skillFields.filter(([,value])=>value==null);
     if(missing.length){
      const add=h('button',{type:'button',class:'wiki-owner-plus wiki-skill-add-field',
       text:wt('+ Параметр навыка','+ Skill field')});
      add.onclick=()=>{
       const select=h('select',{class:'wiki-inline-select',
        'aria-label':wt('Добавить параметр навыка','Add skill field')});
       select.append(h('option',{value:'',text:wt('Выбери параметр','Select field')}));
       for(const [label,,key] of missing)
        select.append(h('option',{value:key,text:label}));
       add.replaceWith(select);
       select.onchange=()=>{if(select.value)void saveWikiRecordField('skill',id,
        select.value,0).catch(e=>showStudioToast(e.message,'warning'))};
       select.onblur=()=>{if(select.isConnected)select.replaceWith(add)};
       select.focus();
      };
      detail.append(add);
     }
    }
    if(!rec.reqs?.length&&rec.prereq==null)learning.append(skillCaption('p',
     'skillBranchRequirementsUnlisted','Требования веток не указаны.','No branch requirements listed.'));
    const reqs=h('div',{class:'wiki-requirements',role:'list'});
    for(const [index,req] of (rec.reqs||[]).entries()){
     if(!req||!Number.isFinite(Number(req.amount)))continue;
     // The encyclopedia explains the game's requirement, never the
     // investments of whatever hero happens to be open in the editor.
     const parentMelee=req.branch==='martial'&&rec.branchRaw==='MELEE';
     const label=parentMelee?wt('Ближний бой','Melee'):branchLabel(req.branch);
     const required=Math.max(0,Number(req.amount));
     const chip=h('div',{class:'wiki-requirement-chip',role:'listitem',
      'aria-label':label+': '+required});
     const target=h('small',{text:parentMelee?
      wt('Суммарное освоенное мастерство: ','Total trained mastery: ')+required:
      wt('Порог ветки: ','Branch requirement: ')+required});
     chip.append(h('span',{class:'wiki-requirement-symbol','aria-hidden':'true',text:'◇'}),
      h('div',{class:'wiki-requirement-copy'},[
       h('strong',{text:label}),target
      ]));
     if(adminEditing&&adminToken){
      target.classList.add('wiki-edit-value');
      target.title=wt('Двойной клик — изменить требование ветки',
       'Double-click to edit branch requirement');
      target.ondblclick=e=>{
       e.preventDefault();e.stopPropagation();
       editWikiValue(target,required,{type:'number',min:0,max:1000,integer:true,
        onCommit:amount=>saveWikiRecordList('skill',id,'reqs',
         rec.reqs||[],rec.reqs.map((x,i)=>i===index?{...x,amount}:x))});
      };
      chip.append(h('button',{type:'button',class:'wiki-owner-remove',text:'×',
       'aria-label':wt('Удалить требование ','Remove requirement ')+branchLabel(req.branch),
       onclick:()=>void saveWikiRecordList('skill',id,'reqs',
        rec.reqs||[],rec.reqs.filter((_,i)=>i!==index)).catch(e=>showStudioToast(e.message,'warning'))}));
     }
     reqs.append(chip);
    }
    if(adminEditing&&adminToken&&(rec.reqs||[]).length<20){
     const add=h('button',{type:'button',class:'wiki-owner-plus wiki-add-source',
      text:wt('+ Требование ветки','+ Branch requirement'),onclick:()=>{
       if(reqs.querySelector('.wiki-inline-select'))return;
       const select=h('select',{class:'wiki-inline-select','aria-label':wt('Выбери ветку','Choose branch')});
       select.append(h('option',{value:'',text:wt('Выбери ветку','Choose branch')}));
       for(const branch of branches.filter(x=>!(rec.reqs||[]).some(req=>req.branch===x.id)))
        select.append(h('option',{value:branch.id,text:branchLabel(branch.id)}));
       add.replaceWith(select);
       select.onchange=()=>{if(select.value)void saveWikiRecordList('skill',id,'reqs',
       rec.reqs||[],[...(rec.reqs||[]),{branch:select.value,amount:1}])
        .catch(e=>showStudioToast(e.message,'warning'))};
       select.onblur=()=>{if(select.isConnected)select.replaceWith(add)};
       select.focus();
      }});
     reqs.append(add);
    }
    if(reqs.childElementCount)learning.append(reqs);
    const prereqPane=h('div',{class:'wiki-prerequisite'});
    prereqPane.append(h('small',{text:wt('Предыдущее умение','Prerequisite skill')}));
    if(rec.prereq!=null&&wikiData.skills?.[rec.prereq]){
     const prereq=String(rec.prereq);
     const link=wikiLink(dataName('skill',prereq),'skill',prereq);
     prereqPane.append(withIcon(link,wikiIcon('skill',prereq,wikiData.skills[prereq]),'skill'));
    }
    if(adminEditing&&adminToken){
     const add=h('button',{type:'button',class:'wiki-owner-plus',
      text:rec.prereq==null?wt('+ Выбрать умение','+ Choose skill'):wt('✎ Изменить','✎ Edit'),
      onclick:()=>{
       const prior=prereqPane.querySelector('.wiki-owner-source-picker');
       if(prior){prior.remove();return}
       const panel=h('div',{class:'wiki-owner-source-picker'});
       const search=ownerPlainTextField({class:'wiki-inline-input wiki-owner-search',
        placeholder:wt('Поиск предыдущего умения…','Search prerequisite skill…'),'aria-label':wt('Найти умение','Find skill')});
       
       const select=h('select',{class:'wiki-inline-select','aria-label':wt('Выбери предыдущее умение','Choose prerequisite skill')});
       const fill=()=>{
        const q=wikiIndex.normalize(search.value);
        const matches=Object.entries(wikiData.skills||{}).filter(([skillId])=>
         String(skillId)!==String(id)&&(!q||
          searchWords(searchTerms('skill',skillId),q))).slice(0,90);
        select.replaceChildren(h('option',{value:'',text:wt('Выбери умение','Choose skill')}));
        for(const [skillId] of matches)
         select.append(h('option',{value:skillId,text:dataName('skill',skillId)}));
       };
       search.oninput=fill;
       select.onchange=()=>{if(select.value)void saveWikiRecordField('skill',id,'prereq',
        Number(select.value)).catch(error=>showStudioToast(error.message,'warning'))};
       panel.append(search,select,
        h('button',{type:'button',class:'wiki-owner-cancel',
         text:wt('Отмена','Cancel'),onclick:()=>panel.remove()}));
       add.after(panel);fill();search.focus();
      }});
     prereqPane.append(add);
     if(rec.prereq!=null)prereqPane.append(h('button',{type:'button',class:'wiki-owner-remove',
      text:'×','aria-label':wt('Убрать предыдущее умение','Remove prerequisite skill'),
      onclick:()=>void saveWikiRecordField('skill',id,'prereq',null)
       .catch(error=>showStudioToast(error.message,'warning'))}));
    }
    const nextSkills=window.PandoraWikiData.skillSuccessors(id,wikiData.skills);
    if(nextSkills.length){
     prereqPane.append(h('small',{text:wt('Следующее умение','Next skill')}));
     for(const nextId of nextSkills.slice(0,8))
      prereqPane.append(withIcon(
       wikiLink(dataName('skill',String(nextId)),'skill',String(nextId)),
       wikiIcon('skill',String(nextId),wikiData.skills[String(nextId)]),'skill'));
    }
    if(prereqPane.childElementCount>1)learning.append(prereqPane);

    // Only fixed RU/EN labels are owner-editable. Names, links, source cost,
    // preparation/cooldown and unknown combat effects must stay read-only.
    const comparisonCopy=(tag,key,ru,en)=>{
     const node=h(tag,{text:ownerCopy('wiki-ui',key,ru,en)});
     if(adminEditing&&adminToken)ownerCopyLabel(node,'wiki-ui',key,ru,en);
     return node;
    };
    const comparisonLabels={
     charLevel:['skillCompareHeroLevelLabel','Уровень героя','Hero level'],
     reqLevel:['skillCompareMasteryLabel','Порог мастерства','Mastery requirement'],
     mana:['skillCompareManaLabel','Затраты ОМ','MP cost'],
     cast:['skillCompareCastLabel','Подготовка, с','Cast, sec'],
     cooldown:['skillCompareCooldownLabel','Перезарядка, с','Cooldown, sec'],
     range:['skillCompareRangeLabel','Дальность (каталог)','Range (catalog)']
    };

    // Exact catalog cost/timing differences between an explicit prerequisite
    // pair. Never extrapolate damage, trigger chance or skill replacement.
    const previousParameters=window.PandoraWikiSkillInsights
     ?.prerequisiteParameterComparison?.({skillCatalog:wikiData.skills,id});
    if(previousParameters){
     const section=h('section',{class:'wiki-skill-source-insight wiki-prereq-parameters'});
     section.append(comparisonCopy('h4','skillComparePrerequisiteHeading',
      'Сравнение с предыдущим умением','Comparison with prerequisite skill'));
     const oldLabel=dataName('skill',String(previousParameters.previousId));
     const note=h('p',{class:'muted'});
     note.append(comparisonCopy('span','skillCompareSourceLead',
      'Параметры каталога:','Catalog parameters:'),
      document.createTextNode(' '+oldLabel+' → '+dataName('skill',String(id))+'. '),
      comparisonCopy('span','skillCompareCombatCaveat',
       'Это не расчёт итогового боевого эффекта.',
       'This is not a final combat-effect calculation.'));
     section.append(note);
     const rows=h('dl',{class:'item-fields'});
     for(const change of previousParameters.changes){
      const field=comparisonLabels[change.key];
      if(!field)continue;
      rows.append(comparisonCopy('dt',...field),
       h('dd',{text:String(change.before)+' → '+String(change.after)}));
     }
     section.append(rows);detail.append(section);
    }

    // Show exact next-variant source deltas from the same class-scoped Wiki
    // successor list, without inferring character availability or upgrades.
    const successorParameters=window.PandoraWikiSkillInsights
     ?.successorParameterComparisons?.({
      skillCatalog:wikiData.skills,id,successorIds:nextSkills
     })||[];
    if(successorParameters.length){
     const section=h('section',{class:'wiki-skill-source-insight wiki-successor-parameters'});
     section.append(comparisonCopy('h4','skillCompareSuccessorHeading',
      'Параметры следующих умений','Next skill parameters'),
      h('p',{class:'muted'},[
       comparisonCopy('span','skillCompareSuccessorCaveat',
        'Изменения относительно этого умения по данным каталога. Доступность улучшений и итоговый боевой результат не проверены.',
        'Changes relative to this skill from the catalog. Upgrade availability and final combat results are unverified.')
      ]));
     for(const successor of successorParameters){
      const block=h('div',{class:'wiki-skill-source-chain'});
      block.append(wikiLink(dataName('skill',String(successor.skillId)),
       'skill',String(successor.skillId)));
      const fields=h('dl',{class:'item-fields'});
      for(const change of successor.changes){
       const field=comparisonLabels[change.key];
       if(!field)continue;
       fields.append(comparisonCopy('dt',...field),
        h('dd',{text:String(change.before)+' → '+String(change.after)}));
      }
      block.append(fields);section.append(block);
     }
     detail.append(section);
    }
    // Detailed source mechanics live in the Encyclopedia, not in the Book.
    // Notes are provided only by the existing verified OS model inspectors.
    const evidence=window.PandoraWikiSkillInsights?.inspect?.({
     skillCatalog:wikiData.skills,classes:catalog.classes,
     id,calculator:window.PandoraOSCalculator
    });
    if(evidence){
     // Fixed Wiki headings are authorial copy, separate from live source IDs
     // and calculator results. Reuse direct editing, not separate pencils.
     const sourceCopy=(tag,key,ru,en)=>{
      const node=h(tag,{text:ownerCopy('wiki-ui',key,ru,en)});
      if(adminEditing&&adminToken)ownerCopyLabel(node,'wiki-ui',key,ru,en);
      return node;
     };
     // Keep editable source wording apart from immutable counts, links and IDs.
     const sourcePrefix=(key,ru,en)=>{
      const wrapper=h('span',{class:'wiki-skill-source-prefix'});
      wrapper.append(sourceCopy('span',key,ru,en),document.createTextNode(' '));
      return wrapper;
     };
     const section=h('section',{class:'wiki-skill-source-insight'});
     section.append(sourceCopy('h4','sourceSkillEffectsHeading',
      'Действие умения','Skill effects'));
     if(evidence.accessNotice){
      const access=evidence.accessNotice;
      const note=h('div',{class:'wiki-skill-access-notice'},[
       sourceCopy('strong','sourceLearningRestrictionsHeading',
        'Особенности изучения','Learning restrictions'),
       h('p',{text:lang==='en'?access.en:access.ru})
      ]);
      if(access.relatedSkillId&&wikiData.skills?.[String(access.relatedSkillId)]){
       note.append(wikiLink(
        wt('Основная версия: ','Main version: ')+
         dataName('skill',String(access.relatedSkillId)),
        'skill',String(access.relatedSkillId)));
      }
      section.append(note);
     }
     // Only source-proven fixed explanations get owner copy keys.
     // Calculated results, game IDs and dynamic source values remain outside D1.
     for(const note of evidence.notes){
      const ru=note.ru||note.en||'',en=note.en||note.ru||'';
      if(!ru&&!en)continue;
      const ownerKey=/^(?:osPatch|osSource(?:Poison|Hymn|Trap|Composite|Linked))[0-9]+$/.test(note.editorialKey||'')?
       note.editorialKey:null;
      const visible=ownerKey?ownerCopy('wiki-ui',ownerKey,ru,en):
       (lang==='en'?en:ru);
      const label=h('span',{text:visible});
      const description=h('p',{class:'wiki-description'},[label]);
      if(ownerKey&&adminEditing&&adminToken)
       ownerCopyLabel(label,'wiki-ui',ownerKey,ru,en);
      section.append(description);
     }
     if(evidence.paths.length){
      section.append(sourceCopy('h5','sourceLinkedActionsHeading',
       'Связанные действия','Linked actions'));
      for(const path of evidence.paths){
       const chain=h('div',{class:'wiki-skill-source-chain'});
       path.forEach((linkId,index)=>{
        if(index)chain.append(h('span',{text:' → ','aria-hidden':'true'}));
        // Hymn roots, areas and recipient effects share the same source
        // name. Explain the roles without changing their exact Wiki IDs.
        const linked=wikiData.skills[String(linkId)];
        // The full trap chain is proved by source item and action effects.
        // Present the linked gameplay steps in readable language rather
        // than pretending an unknown damage packet is calculable.
        const roles={
         projectile:['sourceProjectileRole','Снаряд:','Projectile:'],
         area:['sourceAreaRole','Область:','Area:'],
         fireBlast:['sourceFireBlastRole','Огненный взрыв:','Fire blast:'],
         effect:['sourceEffectRole','Эффект:','Effect:'],
         hit:['sourceHitRole','Попадание:','Hit:']
        };
        const trapRole=evidence.pathKind==='trap'&&index>0?
         linked?.skillType==='BOLT'?roles.projectile:
         linked?.skillType==='CIRCLE'?roles.area:
         linked?.skillType==='SPHERE'&&linked?.element==='FIRE'&&
         linked?.funcs?.some(f=>f.ep==='EP_ELEMENT_DAMAGE')?
          roles.fireBlast:roles.effect:null;
        const damageRole=evidence.pathKind==='damage'&&index>0?
         linked?.funcs?.some(f=>f.ep==='EP_ELEMENT_DAMAGE')?
          roles.hit:roles.effect:null;
        const role=evidence.pathKind==='hymn'&&index>0?
         (index===1?roles.area:roles.effect):(damageRole||trapRole);
        if(role)chain.append(sourcePrefix(...role));
        // Keep exact source-linked skill IDs in the Wiki anchor, not in D1.
        chain.append(wikiLink(dataName('skill',String(linkId)),
         'skill',String(linkId)));
       });
       section.append(chain);
      }
     }
     const itemName=itemId=>{
      const source=wikiData.items?.[String(itemId)];
      const name=dataName('item',String(itemId));
      return source?name:null;
     };
     // Verified source item IDs and quantities are real Wiki links.
     // They lead to item provenance/loot/trades, never mutate inventory.
     const ingredientLink=itemId=>wikiLink(
      itemName(itemId),'item',String(itemId));
     const materialLine=(key,ru,en,count,itemId)=>{
      const line=h('p',{class:'wiki-skill-source-material'});
      line.append(sourcePrefix(key,ru,en),h('span',{text:count+' × '}),
       ingredientLink(itemId));
      return line;
     };
     for(const extra of evidence.extra){
      if(extra.type==='recipe'&&Array.isArray(extra.uses)&&
       extra.uses.every(x=>itemName(x.id)&&Number.isSafeInteger(x.quantity)&&
        x.quantity>0)&&itemName(extra.produces?.id)&&
       Number.isSafeInteger(extra.produces.quantity)&&
       extra.produces.quantity>0){
       const recipe=h('p',{class:'wiki-skill-source-recipe'});
       recipe.append(sourcePrefix('sourceRecipeLabel','Рецепт:','Recipe:'));
       extra.uses.forEach((ingredient,index)=>{
        if(index)recipe.append(h('span',{text:' + '}));
        recipe.append(h('span',{text:ingredient.quantity+' × '}));
        recipe.append(ingredientLink(ingredient.id));
       });
       recipe.append(h('span',{text:' → '+
        extra.produces.quantity+' × '}),ingredientLink(extra.produces.id));
       section.append(recipe);
      // A crafted item may be the reagent for another learnable action.
      // Reuse the existing exact item->skill index instead of naming
      // unrelated skills or scanning the entire catalog per Wiki render.
      const outputId=Number(extra.produces.id);
      const followUps=window.PandoraWikiData
       .itemSkillRelations(outputId,wikiData.skills)
       .filter(row=>row.consumes.includes(outputId)&&
        wikiData.skills?.[String(row.id)]?.learnable===true)
       .slice(0,8);
      if(followUps.length){
       const used=h('p',{class:'wiki-skill-recipe-followups'});
       used.append(sourcePrefix('sourceUsedResultLabel','Используют результат:',
        'Uses the result:'));
       followUps.forEach((row,i)=>{
        if(i)used.append(h('span',{text:' · '}));
        used.append(wikiLink(dataName('skill',String(row.id)),
         'skill',String(row.id)));
       });
       section.append(used);
      }
      }
      if(extra.type==='trap'&&itemName(extra.itemId)&&
       Number.isSafeInteger(extra.count)&&extra.count>0)
       section.append(materialLine('sourceTrapCostLabel','Расход:','Cost:',
        extra.count,extra.itemId));
      if(extra.type==='requiredItem'&&itemName(extra.itemId)&&
       Number.isSafeInteger(extra.count)&&extra.count>0)
       section.append(materialLine('sourceRequiredItemLabel','Для применения нужно:',
        'Requires:',extra.count,extra.itemId));
      // These are source-only numbers, not verified inventory or damage.
      if(extra.type==='sourceMaterial'&&itemName(extra.itemId)&&
       Number.isSafeInteger(extra.count)&&extra.count>0)
       section.append(materialLine('sourceMaterialLabel','Материал в игровых данных:',
        'Material in game data:',extra.count,extra.itemId));
      if(extra.type==='sourceAmmo'&&Number.isSafeInteger(extra.count)&&extra.count>0)
       section.append(h('p',{class:'wiki-skill-source-material'},[
        sourcePrefix('sourceAmmunitionLabel','Боеприпасы в игровых данных:',
         'Ammunition in game data:'),
        h('span',{text:String(extra.count)})]));
      if(extra.type==='resource')
       section.append(h('p',{},[
        sourcePrefix('sourceSpecialCostLabel','Особый расход:','Special cost:'),
        h('span',{text:String(extra.value)})]));
     }
     detail.append(section);
    }
    const icon=skillIcon(rec.branch,id,rec);
    if(icon){
     const image=wikiImage(icon,'wiki-record-icon',type);
     const back=detail.querySelector('.wiki-return-button');
     if(back)back.after(image);else detail.prepend(image);
    }
  }else if(type==='soul'){
    const slotLabel=slot=>window.PandoraItemPresentation.slotLabel(slot,lang);
    const traits=h('section',{class:'wiki-soul-properties','aria-label':wt('Свойства души','Soul properties')});
    const slotPane=h('div',{class:'wiki-soul-properties-half'});
    const compatibleRu='Куда вставляется',compatibleEn='Compatible equipment';
    const compatibleHeading=h('h4',{text:ownerCopy('wiki-ui','soulCompatibleHeading',
     compatibleRu,compatibleEn)});
    if(adminEditing&&adminToken)ownerCopyLabel(compatibleHeading,'wiki-ui',
     'soulCompatibleHeading',compatibleRu,compatibleEn);
    slotPane.append(compatibleHeading);
    const slots=h('div',{class:'wiki-soul-slot-list'});
    for(const slot of rec.slots||[]){
     const chip=h('span',{class:'wiki-owner-mat',text:slotLabel(slot)});
     if(adminEditing&&adminToken)chip.append(h('button',{type:'button',
      class:'wiki-owner-remove',text:'×','aria-label':wt('Убрать слот ','Remove slot ')+slotLabel(slot),
      onclick:()=>void saveWikiRecordList('soul',id,'slots',
       rec.slots||[],rec.slots.filter(x=>x!==slot))
       .catch(error=>showStudioToast(error.message,'warning'))}));
     slots.append(chip);
    }
    if(adminEditing&&adminToken){
     const add=h('button',{type:'button',class:'wiki-owner-plus',text:wt('+ Слот','+ Slot')});
     add.onclick=()=>{
      const choices=['weapon','shield','head','body','gloves','legs','feet',
       'cloak','ring','neck','belt','ear','accessory'].filter(x=>!(rec.slots||[]).includes(x));
      const select=h('select',{class:'wiki-inline-select','aria-label':wt('Выбери слот','Choose slot')});
      select.append(h('option',{value:'',text:wt('Выбери слот','Choose slot')}));
      for(const slot of choices)select.append(h('option',{value:slot,text:slotLabel(slot)}));
      add.replaceWith(select);
      select.onchange=()=>{if(select.value)void saveWikiRecordList('soul',id,'slots',
       rec.slots||[],[...(rec.slots||[]),select.value]).catch(error=>showStudioToast(error.message,'warning'))};
      select.onblur=()=>{if(select.isConnected)select.replaceWith(add)};
      select.focus();
     };
     slots.append(add);
    }
    if(!slots.childElementCount)slots.append(h('span',{class:'muted',text:'—'}));
    slotPane.append(slots);traits.append(slotPane);
    const pricePane=h('div',{class:'wiki-soul-properties-half wiki-soul-price-pane'});
    const help=wt(
     'Фиксированное значение из игрового справочника. Это не рыночная цена между игроками. По имеющимся данным нельзя подтвердить, что именно столько даст торговец при продаже души в лавку.',
     'Fixed value from the game catalog, not the market price between players. The currently available data does not verify the amount a shopkeeper pays for selling this Soul.');
    const heading=h('h4',{class:'wiki-soul-price-heading'});
    heading.append(h('span',{text:wt('Стоимость','Price'),
     class:'wiki-soul-price-label',title:help,tabindex:'0','aria-label':help}));
    heading.append(h('span',{class:'wiki-soul-price-help',text:'ⓘ',
     title:help,tabindex:'0','aria-label':help}));
    pricePane.append(heading);
    if(rec.price!=null)pricePane.append(wikiOwnerNumeric(
     h('strong',{class:'wiki-soul-price-value',
      text:Number(rec.price).toLocaleString('ru-RU')}),
     rec.price,'soul',id,'price',{integer:true}));
    else if(adminEditing&&adminToken){
     const missing=h('span',{class:'wiki-edit-value',
      text:wt('Добавить стоимость','Add price'),
      title:wt('Двойной клик — добавить стоимость души',
       'Double-click to add Soul price')});
     missing.addEventListener('dblclick',e=>{e.preventDefault();
      editWikiValue(missing,0,{type:'number',integer:true,min:0,max:1000000000,
       onCommit:value=>saveWikiRecordField('soul',id,'price',value)})});
     pricePane.append(missing);
    }else pricePane.append(h('span',{class:'muted',text:wt('Не указана','Not provided')}));
    traits.append(pricePane);
    detail.append(traits);
    detail.append(h('h4',{text:wt('Где получить душу','How to obtain this Soul')}));
    const found=wikiIndex.sources(id);
    if(!found.length)detail.append(h('p',{class:'muted',text:
     wt('Где получить эту душу, пока неизвестно.','Where to obtain this Soul is not yet known.')}));
    if(found.length)appendSourceFlow(found,id);
    moreSources(found);
    appendAcquisitionEditor(id);
  }else if(type==='monster'){
     if(adminEditing&&adminToken)detail.append(ownerInterfaceEditor(
      'wiki.monster.text',wikiMonsterRows,
      'Подписи монстров и добычи','Monster and loot captions'));
     const monsterStats=[['statLevel',rec.level,'level'],['statHp',rec.life,'life'],
     ['statDefense',rec.ac,'ac'],['statMagicDefense',rec.magicProtection,'magicProtection'],
     ['statWarding',rec.warding,'warding'],['statStrength',rec.str,'str'],
     ['statVitality',rec.vit,'vit'],['statAgility',rec.agi,'agi'],
     ['statDexterity',rec.dex,'dex'],['statSpirit',rec.spi,'spi'],
     ['statIntelligence',rec.int,'int']];
    detail.append(h('div',{class:'wiki-monster-stats'},
     monsterStats.filter(([,value])=>Number.isFinite(value)).map(([label,value,key])=>
      h('div',{class:'wiki-monster-stat'},[
       monsterBind(h('small'),label),wikiOwnerNumeric(
        h('strong',{text:Number(value).toLocaleString(lang==='en'?'en-US':'ru-RU')}),
        value,'monster',id,key,{integer:true})]))));
    if(adminEditing&&adminToken){
     const absent=monsterStats.filter(([,value])=>!Number.isFinite(value));
     if(absent.length){
      const add=monsterBind(h('button',{type:'button',class:'wiki-owner-plus'}),'addStat');
      add.onclick=()=>{
       const select=monsterBind(h('select',{class:'wiki-inline-select'}),'addStatAria','aria-label');
       select.append(monsterBind(h('option',{value:''}),'chooseStat'));
       for(const [label,,key]of absent)select.append(monsterBind(h('option',{value:key}),label));
       add.replaceWith(select);
       select.onchange=()=>{if(select.value)void saveWikiRecordField('monster',id,select.value,0)
        .catch(error=>showStudioToast(error.message,'warning'))};
       select.onblur=()=>{if(select.isConnected)select.replaceWith(add)};
       select.focus();
      };
      detail.append(add);
     }
    }
    if(rec.resists&&Object.keys(rec.resists).length){
     const symbols={physical:'⚔',fire:'♨',cold:'❄',lightning:'ϟ',poison:'☣',
      charm:'✧',magic:'✦',holy:'☼',dark:'☾'};
     const entries=Object.entries(rec.resists).filter(([,value])=>
      Number.isFinite(Number(value)));
     if(entries.length){
      detail.append(monsterBind(h('h4'),'resists'));
      const grid=h('div',{class:'wiki-monster-resists',role:'list'});
      for(const [key,value]of entries){
       const numeric=Number(value);
       grid.append(h('div',{class:'wiki-monster-resist'+(numeric<0?' negative':''),
        role:'listitem'},[
        h('span',{class:'wiki-resist-glyph','aria-hidden':'true',text:symbols[key]||'✧'}),
        wikiMonsterByKey.has('resist'+key[0].toUpperCase()+key.slice(1))?
          monsterBind(h('span',{class:'wiki-resist-name'}),
           'resist'+key[0].toUpperCase()+key.slice(1)):
          h('span',{class:'wiki-resist-name',text:key}),
        wikiOwnerNumeric(h('strong',{text:String(numeric)}),numeric,
         'monster',id,'resists.'+key,{min:-100,max:100})
       ]));
      }
      detail.append(grid);
     }
    }
    if(adminEditing&&adminToken){
     const resistKeys=[
      ['physical','resistPhysical'],['fire','resistFire'],
      ['cold','resistCold'],['lightning','resistLightning'],
      ['poison','resistPoison'],['charm','resistCharm'],
      ['magic','resistMagic'],['holy','resistHoly'],
      ['dark','resistDark']];
     const missing=resistKeys.filter(([key])=>!Object.hasOwn(rec.resists||{},key));
     if(missing.length){
      const add=monsterBind(h('button',{type:'button',
        class:'wiki-owner-plus wiki-add-resistance'}),'addResistance');
      add.onclick=()=>{
       const select=monsterBind(h('select',{class:'wiki-inline-select'}),'addResistanceAria','aria-label');
       select.append(monsterBind(h('option',{value:''}),'chooseResistance'));
       for(const [key,label] of missing)select.append(monsterBind(h('option',{value:key}),label));
       add.replaceWith(select);
       select.onchange=()=>{if(select.value)void saveWikiRecordField('monster',id,
        'resists.'+select.value,0).catch(e=>showStudioToast(e.message,'warning'))};
       select.onblur=()=>{if(select.isConnected)select.replaceWith(add)};
       select.focus();
      };
      detail.append(add);
     }
    }
    detail.append(monsterBind(h('h4'),'spawns'));
    const places=wikiIndex.locations(id);
    if(adminEditing&&adminToken){
     for(const kind of ['map','instance']){
      const chosen=places.filter(x=>x.type===kind).map(x=>String(x.id));
      const list=wikiOwnerEntityList({label:kind==='map'?
        monsterCopy('spawnMaps'):monsterCopy('spawnDungeons'),
        kind,existing:chosen,
       // Source monsters on canonical game maps can replace one relation with
       // a single spawnedit write. Virtual/custom maps still use add/remove.
       replaceable:!rec.ownerCreated&&chosen.every(placeId=>
        kind==='map'?Object.hasOwn(wikiData.maps||{},placeId):
        (wikiData.instances||[]).some(x=>String(x.id)===placeId)),
       replaceCandidate:placeId=>kind!=='map'||
        Object.hasOwn(wikiData.maps||{},placeId),
       onChange:async next=>{
        const updated=next.map(String);
        const added=updated.find(x=>!chosen.includes(x));
        const removed=chosen.find(x=>!updated.includes(x));
        const locationId=added||removed;
        if(!locationId)return;
        const loc=wikiIndex.records(kind)?.[locationId];
        if(!loc)throw Error(wt('Локация не найдена','Location not found'));
        const ownerLocation=kind==='map'&&(
         !Object.hasOwn(wikiData.maps||{},locationId)||loc.virtual);
        if(added&&removed){
         if(rec.ownerCreated||ownerLocation)
          throw Error(wt('Эту связь можно изменить по одной',
           'Change this link one at a time'));
         await saveWikiSpawns(id,kind,added,true,removed);
         return;
        }
        if(rec.ownerCreated||ownerLocation){
         const existing=loc.mobs||[],current=existing.map(String);
         const desired=added?[...new Set([...current,String(id)])]:
          current.filter(x=>x!==String(id));
         const nextMobs=desired.map(x=>/^[1-9][0-9]{0,14}$/.test(x)?Number(x):x);
         if(kind==='map')await saveWikiMapMonsterList(locationId,existing,nextMobs);
         else await saveWikiRecordList(kind,locationId,'mobs',existing,nextMobs);
        }else if(added)await saveWikiSpawns(id,kind,added,true);
         else await saveWikiSpawns(id,kind,removed,false);
        }});
       monsterBind(list.querySelector('h4'),kind==='map'?'spawnMaps':'spawnDungeons');
       detail.append(list);
     }
    }else if(places.length)detail.append(linkFlow(places.map(loc=>
     wikiLink('◈ '+dataName(loc.type,loc.id),loc.type,loc.id,id))));
    else detail.append(h('p',{class:'wiki-empty-value',text:'—'}));
    if(rec.ownerCreated){
     const entries=(rec.loot||[]).filter(x=>wikiData.items?.[String(x)]);
     detail.append(monsterBind(h('h4'),'loot','text',
       entries.length?' · '+entries.length:''));
     if(adminEditing&&adminToken)
      detail.append(wikiOwnerEntityList({kind:'item',existing:entries,limit:120,
       onChange:next=>saveWikiRecordList('monster',id,'loot',
        rec.loot||[],next.map(Number))}));
     else if(entries.length)detail.append(linkFlow(entries.map(itemId=>
      itemLink(itemId,dataName('item',itemId),id))));
     else detail.append(h('p',{class:'wiki-empty-value',text:'—'}));
     detail.append(wikiSourceCopy('additionalMonsterLoot',
      'Дополнительные сведения о добыче · шанс выпадения неизвестен.',
      'Additional loot information · drop chance unknown.'));
    }else{
    const ownDrop=wikiData.drops?.[id]||{d:[],s:[]};
    const dropRows=()=>({
     d:(ownDrop.d||[]).map(x=>({...x})),
     s:(ownDrop.s||[]).map(x=>({...x}))
    });
    const loot=adminEditing&&adminToken?[
     ...dropRows().d.map((x,ix)=>({
      itemId:String(x.i),quantity:x.n??1,percent:x.p??null,kind:'normal',
      slotAdd:x.slotAdd||0,group:'d',sourceIndex:ix})),
     ...dropRows().s.map((x,ix)=>({
      itemId:String(x.i),quantity:x.n??1,percent:x.p??null,kind:'conditional',
      slotAdd:x.slotAdd||0,group:'s',sourceIndex:ix}))
    ]:wikiIndex.drops(id);
    detail.append(monsterBind(h('h4'),'loot','text',
       loot.length?' · '+loot.length:''));
    if(loot.length){
     const flow=h('div',{class:'wiki-loot-flow'});
     for(const row of loot){
      const update=(field,value)=>{
       const all=dropRows(),current=all[row.group]?.[row.sourceIndex];
       if(!current)throw Error('Запись добычи не найдена');
       all[row.group][row.sourceIndex]={...current,[field]:value};
       return saveWikiRelationRows('drop',id,all);
      };
      const entry=h('div',{class:'wiki-loot-chip'+
       (wikiSelection.highlight===row.itemId?' highlighted':'')});
      entry.append(itemLink(row.itemId,dataName('item',row.itemId),id));
      if(adminEditing&&adminToken){
       const quantity=h('small',{class:'wiki-loot-quantity wiki-edit-value',
        text:'×'+row.quantity});
       monsterBind(quantity,'quantityHint','title');
        quantity.ondblclick=e=>{e.preventDefault();editWikiValue(quantity,row.quantity,
        {type:'number',integer:true,min:1,max:999999,
         onCommit:n=>update('n',n)})};
       entry.append(quantity);
      }else if(row.quantity>1)entry.append(h('small',{class:'wiki-loot-quantity',text:'×'+row.quantity}));
      if(adminEditing&&adminToken){
       const chance=h('small',{class:'wiki-loot-chance wiki-edit-value',
        text:row.percent==null?monsterCopy('chanceMissing'):row.percent+'%'});
       if(row.percent==null)monsterBind(chance,'chanceMissing');
        monsterBind(chance,'chanceHint','title');
        chance.ondblclick=e=>{e.preventDefault();editWikiValue(chance,row.percent??0,
        {type:'number',min:0,max:100,
         onCommit:n=>update('p',n)})};
       entry.append(chance);
       const remove=h('button',{type:'button',class:'wiki-owner-remove wiki-loot-delete',
          text:'×'});
        const resetRemove=()=>{
         if(remove.dataset.confirm!=='1')return;
         delete remove.dataset.confirm;
         remove.textContent='×';
         monsterBind(remove,'removeLoot','aria-label',' '+dataName('item',row.itemId));
        };
        monsterBind(remove,'removeLoot','aria-label',' '+dataName('item',row.itemId));
        remove.addEventListener('blur',resetRemove);
        remove.addEventListener('keydown',e=>{
         if(e.key==='Escape'){e.preventDefault();e.stopPropagation();resetRemove()}
        });
        remove.onclick=()=>{
         if(remove.disabled)return;
         if(remove.dataset.confirm!=='1'){
          remove.dataset.confirm='1';
          remove.textContent=monsterCopy('confirmRemove');
          monsterBind(remove,'confirmRemove','aria-label');
          return;
         }
         remove.disabled=true;
         const all=dropRows();
         void saveWikiRelationRows('drop',id,{
          ...all,[row.group]:all[row.group].filter((_,ix)=>ix!==row.sourceIndex)})
          .catch(e=>{remove.disabled=false;resetRemove();
           showStudioToast(e.message,'warning')});
        };
        entry.append(remove);
      }else if(row.percent!=null)entry.append(h('small',{class:'wiki-loot-chance',text:row.percent+'%'}));
      if(row.kind==='conditional')entry.append(monsterBind(h('small',{class:'wiki-loot-conditional'}),'conditional'));
      if(row.slotAdd>0)entry.append(monsterBind(h('small',{class:'wiki-loot-sockets'}),'slotsPrefix','text',String(row.slotAdd)));
      flow.append(entry);
     }
     detail.append(flow);
    }else detail.append(h('p',{class:'wiki-empty-value',text:'—'}));
    if(adminEditing&&adminToken){
      const actions=h('div',{class:'wiki-owner-drop-actions'});
      for(const [group,label] of [['d','addNormal'],['s','addSpecial']]){
       actions.append(monsterBind(h('button',{type:'button',class:'wiki-owner-plus wiki-add-source',
         onclick:()=>wikiItemChoice(actions,i=>{
         const next=dropRows();
         if(next[group].length>=200)throw Error(monsterCopy('limitReached'));
         next[group].push({i,n:1,p:null});
         return saveWikiRelationRows('drop',id,next);
         })}),label));
      }
      detail.append(actions);
     }
    }
   }else if(type==='npc'){
    const articleState=wikiArticleStateFor(type,id);
    if(adminEditing&&adminToken)detail.append(ownerInterfaceEditor(
     'wiki.npc.trade',wikiNpcTradeRows,
     'Подписи NPC и обменов','NPC & trade labels'));
    const locations=rec.maps||[];
    {
     const fields=h('dl',{class:'item-fields'});
     const makeField=(label,field,value)=>{
      if(!value&&!(adminEditing&&adminToken))return;
      const dd=h('dd',{text:value||npcTradeCopy('fieldEmpty'),
       ...(adminEditing&&adminToken?{'data-owner-record':'npc:'+id,
        'data-owner-field':field,
        ...(!value?{'data-owner-empty':'true'}:{})}:{})});
      if(!value)npcTradeBind(dd,'fieldEmpty');
      fields.append(npcTradeBind(h('dt'),label),dd);
     };
     makeField('service',lang==='en'?'serviceEn':'service',
      (lang==='en'?rec.serviceEn||rec.service:rec.service)||'');
     if(rec.grid||adminEditing&&adminToken)
      makeField('coordinates','grid',rec.grid||'');
     if(fields.childElementCount)detail.append(fields);
     if(rec.virtual&&adminEditing&&adminToken){
      const geo=window.PandoraAstirLocations;
      const selector=h('select',{class:'wiki-inline-select wiki-town-npc-location',
       'aria-label':wt('Расположение NPC','NPC location')});
      const locationsList=rec.ownerCreated?
       Object.keys(wikiIndex.records('map')||{}).filter(x=>
        window.PandoraWikiOwnerData.virtualMapId(x)):
       geo.districtIds;
      for(const mapId of locationsList){
       const option=h('option',{value:mapId,text:dataName('map',mapId)});
       option.selected=locations.includes(mapId);selector.append(option);
      }
      selector.onchange=()=>void saveWikiRecordList('npc',id,'maps',
       rec.maps||[],[selector.value]).catch(error=>showStudioToast(error.message,'warning'));
      detail.append(h('div',{class:'wiki-owner-town-location'},[
       npcTradeBind(h('small'),'locationChange'),selector]));
     }
    }
    if(adminEditing&&adminToken&&!rec.virtual){
      const list=wikiOwnerEntityList({kind:'map',existing:locations,
       onChange:next=>saveWikiRecordList('npc',id,'maps',rec.maps||[],next)});
      list.prepend(npcTradeBind(h('h4'),'where'));
      detail.append(list);
     }
    else detail.append(linkFlow(locations.filter(mapId=>knownMaps[mapId]).map(mapId=>
     wikiLink('◈ '+dataName('map',mapId),'map',mapId,rec.virtual?null:id))));
    if(!rec.virtual){
    const ownerStock=wikiIndex.ownerNpcItems(id);
    if(ownerStock.length){
     detail.append(npcTradeBind(h('h4'),'stock'));
     detail.append(linkFlow(ownerStock.map(row=>
      itemLink(row.itemId,dataName('item',row.itemId),id))));
    }
    const recipes=wikiIndex.trades(id);
    detail.append(npcTradeBind(h('h4'),'trades','text',' · '+recipes.length));
    const recipeSearch=ownerPlainTextField({class:'wiki-inline-search wiki-owner-search',
     value:articleState.npcQuery,maxlength:'120','data-wiki-npc-query':String(id)});
     npcTradeBind(recipeSearch,'searchPlaceholder','placeholder');
     npcTradeBind(recipeSearch,'searchAria','aria-label');
    const counter=h('small',{class:'wiki-result-counter'});
    const recipesBox=h('div',{class:'wiki-trade-list'}),cards=[];
    for(const trade of recipes){
     const entry=h('section',{class:'wiki-trade-card'+
      (wikiSelection.highlight===String(trade.i)?' highlighted':''),
      'data-trade-id':String(trade.id)});
     const editing=adminEditing&&Boolean(adminToken);
     entry.classList.toggle('is-owner',editing);
     const amend=patch=>saveWikiTradeRecipe({...trade,...patch});
     const output=h('div',{class:'wiki-trade-output'});
      output.append(npcTradeBind(h('small'),'receive'));
      const product=h('span',{class:'wiki-trade-product-inline'});
      product.append(itemLink(trade.i,dataName('item',trade.i),id));
      if(editing){
        const editReward=h('button',{type:'button',class:'wiki-owner-plus',
         text:'↻',onclick:()=>wikiItemChoice(output,i=>amend({i}))});
        npcTradeBind(editReward,'changeReward','aria-label');
        product.append(editReward);
       }
      output.append(product);
     entry.append(output);
     // Limit belongs to the individual recipe, never to every offer of
     // the merchant. Preserve D1's explicit daily/weekly/lifetime rules.
     const limitData=trade.limit;
     const limitRow=h('div',{class:'wiki-trade-limit'+(limitData?' is-limited':'')});
     limitRow.append(npcTradeBind(h('small'),'tradeLimit'),
      h('span',{class:'wiki-trade-limit-value',text:
       window.PandoraStudioTradeOwnerData.limitLabel(limitData,lang)}));
     if(editing){
      const period=h('select',{class:'wiki-inline-select wiki-trade-limit-select',
       });
       npcTradeBind(period,'periodAria','aria-label');
      for(const [value,ru,en] of [
       ['none','Без ограничений','No limit'],
       ['daily','В день','Daily'],
       ['weekly','В неделю','Weekly'],
       ['lifetime','За всё время','Lifetime']
      ])period.append(h('option',{value,text:wt(ru,en)}));
      period.value=['daily','weekly','lifetime'].includes(limitData?.period)?
       limitData.period:'none';
      period.onchange=()=>{
       const nextLimit=period.value==='none'?undefined:
        {n:limitData?.n||1,period:period.value};
       void amend({limit:nextLimit}).catch(e=>showStudioToast(e.message,'warning'));
      };
      limitRow.append(period);
      if(limitData?.period){
       const count=h('input',{type:'number',min:1,max:9999,step:1,
        class:'wiki-inline-input wiki-trade-limit-count',
        value:String(limitData.n),
        });
        npcTradeBind(count,'countAria','aria-label');
       count.onchange=()=>{
        const n=Number(count.value);
        if(!Number.isSafeInteger(n)||n<1||n>9999){
         count.value=String(limitData.n);
         globalThis.PandoraNonCredentialGuard?.sync(count);
         showStudioToast(wt('Введите число от 1 до 9999',
          'Enter a number from 1 to 9999'),'warning');return;
        }
        void amend({limit:{n,period:limitData.period}})
         .catch(e=>showStudioToast(e.message,'warning'));
       };
       limitRow.append(count);
      }
     }
     entry.append(limitRow);
     const costsBody=h('div',{class:'wiki-trade-costs'});
     if(trade.mats?.length||editing){
      const mats=h('div',{class:'wiki-recipe-mats'});
      mats.append(npcTradeBind(h('small'),'materials'));
      const folded=(trade.mats||[]).length>3?h('details',{
       class:'wiki-trade-material-details'}):null;
      if(folded){
       folded.open=articleState.expandedTrades.includes(String(trade.id));
       const summary=h('summary');
       summary.append(npcTradeBind(h('span'),'moreMaterials','text',' · '+(trade.mats.length-2)),
        window.PandoraStudioIcons?.create('chevron-down'));
       folded.append(summary);
       folded.addEventListener('toggle',()=>{
        const key=String(trade.id),shown=new Set(articleState.expandedTrades);
        if(folded.open)shown.add(key);else shown.delete(key);
        articleState.expandedTrades=[...shown];
       });
      }
      for(const [index,material] of (trade.mats||[]).entries()){
       const row=h('span',{class:'wiki-owner-mat'});
       row.append(itemLink(material.i,dataName('item',material.i),trade.i));
       const quantity=h('span',{class:editing?'wiki-edit-value':'',
        text:' ×'+(material.n??1)});
       if(editing)npcTradeBind(quantity,'materialQuantityHint','title');
       if(editing)quantity.ondblclick=e=>{
        e.preventDefault();
        editWikiValue(quantity,material.n,{type:'number',max:999999,integer:true,
         onCommit:n=>{
          if(n<1)throw Error('Количество должно быть больше нуля');
          return amend({mats:trade.mats.map((m,j)=>j===index?{...m,n}:m)});
         }});
       };
       row.append(quantity);
       if(editing)row.append(npcTradeBind(h('button',{type:'button',
        class:'wiki-owner-remove',text:'×',
        onclick:()=>void amend({mats:trade.mats.filter((_,j)=>j!==index)})
         .catch(e=>showStudioToast(e.message,'warning'))}),
        'removeMaterial','aria-label',' '+dataName('item',material.i)));
       (folded&&index>=2?folded:mats).append(row);
      }
      if(folded)mats.append(folded);
      if(editing)mats.append(npcTradeBind(h('button',{type:'button',
        class:'wiki-owner-plus',onclick:()=>wikiItemChoice(mats,i=>{
        if((trade.mats||[]).length>=20)
         throw Error(wt('Можно добавить не более 20 материалов','Maximum 20 materials'));
        if((trade.mats||[]).some(row=>String(row.i)===String(i)))
         throw Error(wt('Этот материал уже есть в обмене','Material already listed'));
        return amend({mats:[...(trade.mats||[]),{i,n:1}]});
        })}),'addMaterial'));
      costsBody.append(mats);
     }
     const currencies=[['gold',trade.gold,'gold'],
       ['honor',trade.honor,'honor'],['experience',trade.exp,'exp']]
      .filter(([,value])=>editing||Number(value)>0);
     if(currencies.length){
      const costs=h('div',{class:'wiki-trade-cost'});
      for(const [name,value,key] of currencies){
       const chip=h('span',{class:'wiki-trade-currency'});
       chip.append(npcTradeBind(h('span'),name,'text',': '));
       const figure=h('strong',{text:Number(value||0).toLocaleString('ru-RU'),
        class:editing?'wiki-edit-value':''});
       if(editing){
        npcTradeBind(figure,'costHint','title');
        figure.ondblclick=e=>{
         e.preventDefault();
         editWikiValue(figure,Number(value||0),{type:'number',integer:true,max:999999999,
          onCommit:n=>amend({[key]:n})});
        };
       }
       chip.append(figure);costs.append(chip);
      }
      costsBody.append(costs);
     }
     entry.append(costsBody);
     if(editing){
      const owner=h('div',{class:'wiki-trade-sellers'});
      owner.append(npcTradeBind(h('small'),'sellers'));
      for(const npcId of trade.npc||[]){
       const chip=h('span',{class:'wiki-owner-mat'},[
        wikiLink(dataName('npc',npcId),'npc',npcId,trade.i)]);
       if(trade.npc.length>1)chip.append(npcTradeBind(h('button',{type:'button',
        class:'wiki-owner-remove',text:'×',
        onclick:()=>void amend({npc:trade.npc.filter(n=>n!==npcId)})
         .catch(e=>showStudioToast(e.message,'warning'))}),
         'removeSeller','aria-label',' '+dataName('npc',npcId)));
       owner.append(chip);
      }
      const plus=npcTradeBind(h('button',{type:'button',class:'wiki-owner-plus'}),'addSeller');
      plus.onclick=()=>{
       const previous=owner.querySelector('.wiki-owner-trade-npc-picker');
       if(previous){previous.remove();return}
       const panel=h('div',{class:'wiki-owner-source-picker wiki-owner-trade-npc-picker'});
       const search=ownerPlainTextField({class:'wiki-inline-input wiki-owner-search',autocomplete:'off'});
        npcTradeBind(search,'sellerSearchPlaceholder','placeholder');
        npcTradeBind(search,'sellerSearchAria','aria-label');
       const pick=npcTradeBind(h('select',{class:'wiki-inline-select'}),'sellerSelectAria','aria-label');
       const feedback=h('small',{class:'inline-owner-error',role:'status'});
       const fill=()=>{
        const q=wikiIndex.normalize(search.value);
        const candidates=Object.entries(wikiData.trades?.npcs||{})
         .filter(([key])=>!(trade.npc||[]).map(String).includes(key)&&
          (!q||searchWords(searchTerms('npc',key),q))).slice(0,80);
        pick.replaceChildren(npcTradeBind(h('option',{value:''}),
           candidates.length?'sellerChoose':'sellerMissing'));
        for(const [key] of candidates)pick.append(h('option',
         {value:key,text:dataName('npc',key)}));
        pick.disabled=!candidates.length;
       };
       pick.onchange=async()=>{
        if(!pick.value)return;
        if((trade.npc||[]).some(id=>String(id)===pick.value)||
         !wikiData.trades?.npcs?.[pick.value]){
         feedback.textContent=wt('NPC уже указан или отсутствует','NPC already present or missing');
         return;
        }
        pick.disabled=true;
        try{await amend({npc:[...trade.npc,Number(pick.value)]})}
        catch(e){feedback.textContent=e.message;pick.disabled=false}
       };
       panel.append(search,pick,feedback,h('button',{type:'button',
        class:'wiki-owner-cancel',text:wt('Отмена','Cancel'),
        onclick:()=>panel.remove()}));
       plus.after(panel);search.oninput=fill;registerOutsidePicker(panel,plus);
       fill();search.focus();
      };
      if(trade.npc.length<24)owner.append(plus);
      const remove=npcTradeBind(h('button',{type:'button',class:'wiki-trade-delete'}),'deleteTrade');
       npcTradeBind(remove,'deleteAria','aria-label');
       const resetDelete=()=>{
        if(remove.dataset.confirm!=='1')return;
        delete remove.dataset.confirm;
        npcTradeBind(remove,'deleteTrade');
        npcTradeBind(remove,'deleteAria','aria-label');
       };
       remove.addEventListener('blur',resetDelete);
       remove.addEventListener('keydown',event=>{
        if(event.key==='Escape'){
         event.preventDefault();event.stopPropagation();resetDelete();
        }
       });
       remove.onclick=()=>{
        if(remove.disabled)return;
        if(remove.dataset.confirm!=='1'){
         remove.dataset.confirm='1';
         npcTradeBind(remove,'deleteConfirm');
         npcTradeBind(remove,'deleteConfirm','aria-label');
         return;
        }
        remove.disabled=true;
        void saveWikiTradeRecipe(trade,{deleted:true})
         .catch(e=>{resetDelete();remove.disabled=false;
          showStudioToast(e.message,'warning')});
       };
      owner.append(remove);entry.append(owner);
     }
     const searchText=wikiIndex.normalize([dataName('item',trade.i),
      ...(trade.mats||[]).map(m=>dataName('item',m.i))].join(' '));
     recipesBox.append(entry);cards.push({entry,searchText});
    }
    const filterRecipes=()=>{
     articleState.npcQuery=recipeSearch.value.slice(0,120);
     let visible=0;
     for(const card of cards){
      card.entry.hidden=!matchesWords(card.searchText,recipeSearch.value);
      if(!card.entry.hidden)visible++;
     }
     npcTradeBind(counter,'counterOf','text',' '+cards.length,visible+' ');
    };
    guardEncyclopediaSearch(recipeSearch);
    recipeSearch.addEventListener('input',filterRecipes);
    const columnHead=h('div',{class:'wiki-trade-columns','aria-hidden':'true'},[
     npcTradeBind(h('span'),'receive'),npcTradeBind(h('span'),'materials'),
     npcTradeBind(h('span'),'tradeLimit')]);
    detail.append(recipeSearch,counter,columnHead,recipesBox);filterRecipes();
    if(adminEditing&&adminToken){
     const newTrade=npcTradeBind(h('button',{type:'button',
       class:'wiki-owner-plus wiki-add-source'}),'newTrade');
      npcTradeBind(newTrade,'newTradeTitle','title');
     newTrade.onclick=()=>wikiItemChoice(detail,i=>{
      let next=null;
      for(let attempt=0;attempt<30;attempt++){
       const number=900000000+crypto.getRandomValues(new Uint32Array(1))[0];
       if(!(wikiData.trades.trades||[]).some(x=>x.id===number)&&
        !Object.hasOwn(override,'tradeedit.'+number)){next=number;break}
      }
      if(next===null)throw Error('Не удалось создать уникальный номер обмена');
      return saveWikiTradeRecipe({id:next,i,npc:[Number(id)],mats:[],
       gold:0,honor:0,exp:0});
     });
     detail.append(newTrade);
    }
    } // Non-server NPCs do not have trade recipes or editable server IDs.
  }else if(type==='map'||type==='instance'){
    const articleState=type==='map'?wikiArticleStateFor(type,id):null;
    const mapJumpTargets=[];
    const mapJumpTarget=(key,count,target)=>{
     if(type==='map'&&!mapJumpTargets.some(row=>row.key===key)){
      target.id='wiki-map-'+String(id)+'-'+key;
      target.classList.add('wiki-map-anchor-target');
      mapJumpTargets.push({key,count,target});
     }
     return target;
    };
    if(adminEditing&&adminToken)detail.append(ownerInterfaceEditor(
     'wiki.map.text',wikiMapRows,'Подписи локаций и подземелий',
     'Location and dungeon captions'));
    const mapSections=type==='map'&&Array.isArray(rec.sections)?rec.sections:null;
    const showMapSection=key=>type!=='map'||!mapSections||mapSections.includes(key);
    const ownerMap=type==='map'&&adminEditing&&Boolean(adminToken)&&
     Boolean(wikiIndex.records('map')?.[String(id)]);
    if(type==='map'){
     const tags=Array.isArray(rec.tags)?rec.tags:[];
     if(showMapSection('tags')&&(tags.length||ownerMap)){
      const tagSection=h('section',{class:'wiki-map-section wiki-map-tag-section'});
      tagSection.append(mapBind(h('h4'),'tags'));
      const chips=h('div',{class:'wiki-map-tags'});
      for(const [i,tag]of tags.entries()){
       const chip=h('span',{class:'wiki-map-kind wiki-map-tag'});
       const label=h('span',{class:'wiki-map-tag-label',text:lang==='en'?tag.en:tag.ru});
       if(ownerMap){
        label.classList.add('wiki-honor-editable');label.tabIndex=0;
        const field=lang==='en'?'en':'ru';
        const start=()=>editWikiValue(label,tag[field],{type:'text',onCommit:value=>
         saveWikiMapList(id,'tags',tags,tags.map((x,n)=>n===i?{...x,[field]:value}:x))});
        label.addEventListener('dblclick',start);
        label.addEventListener('keydown',e=>{if(e.key==='F2'){e.preventDefault();start()}});
       }
       chip.append(label);
       if(ownerMap)chip.append(confirmWikiOwnerRemoval(
        h('button',{type:'button',class:'wiki-owner-remove',text:'×'}),{
         label:mapCopy('removeTag')+' '+(lang==='en'?tag.en:tag.ru),
         confirm:mapCopy('confirmTag'),
         action:()=>saveWikiMapList(id,'tags',tags,tags.filter((_,n)=>n!==i))
        }));
       chips.append(chip);
      }
      tagSection.append(chips);
      if(ownerMap&&tags.length<16){
       const add=mapBind(h('button',{type:'button',class:'wiki-owner-plus'}),'addTag');
       add.onclick=()=>{
        if(tagSection.querySelector('.wiki-map-tag-form'))return;
        const form=h('div',{class:'wiki-map-tag-form wiki-owner-source-picker'});
        const ru=ownerPlainTextField({class:'wiki-inline-input'});
       const en=ownerPlainTextField({class:'wiki-inline-input'});
       mapBind(ru,'tagRu','placeholder');mapBind(ru,'tagRu','aria-label');
       mapBind(en,'tagEn','placeholder');mapBind(en,'tagEn','aria-label');
       const message=h('small',{class:'inline-owner-error',role:'alert'});
       const submit=mapBind(h('button',{type:'button',class:'wiki-owner-plus'}),'tagAdd');
       submit.onclick=async()=>{
        if(submit.disabled)return;
        const tag={ru:ru.value.trim(),en:en.value.trim()};
        if(!tag.ru||!tag.en||tag.ru.length>70||tag.en.length>70){
         message.textContent=mapCopy('tagRequired');return;
        }
        const duplicate=row=>wikiIndex.normalize(row.ru)===wikiIndex.normalize(tag.ru)&&
         wikiIndex.normalize(row.en)===wikiIndex.normalize(tag.en);
        if(tags.some(duplicate)){message.textContent=mapCopy('tagDuplicate');return}
        submit.disabled=true;message.textContent='';
        try{await saveWikiMapList(id,'tags',tags,[...tags,tag])}
        catch(e){message.textContent=String(e.message||e);submit.disabled=false}
       };
       const cancel=mapBind(h('button',{type:'button',class:'wiki-owner-remove'}),'tagCancel');
       cancel.onclick=()=>form.remove();
       form.append(ru,en,submit,cancel,message);add.after(form);ru.focus();
      };
      tagSection.append(add);
     }else if(ownerMap)tagSection.append(mapBind(
      h('small',{class:'wiki-map-limit',role:'status'}),'tagLimit'));
      if(tags.length)mapJumpTarget('features',null,tagSection);
      detail.append(tagSection);
     }
     if(ownerMap){
      const sectionDefs=[
       ['monsters',wt('Монстры','Monsters')],['npcs','NPC'],
       ['loot',wt('Добыча','Loot')],['tags',wt('Теги','Tags')],
       ['notes',wt('Заметки','Notes')],['custom',wt('Свои разделы','Custom sections')]];
      const enabled=Array.isArray(rec.sections)?rec.sections:sectionDefs.map(x=>x[0]);
      const manage=h('div',{class:'wiki-map-section-controls'});
      manage.append(mapBind(h('small'),'sections'));
      const buttons=h('div',{class:'wiki-map-section-switches'});
      for(const [key,label]of sectionDefs){
       const on=enabled.includes(key);
       buttons.append(h('button',{type:'button',class:on?'chosen':'',
        'aria-pressed':String(on),text:(on?'✓ ':'+ ')+label,
        onclick:()=>void saveWikiMapList(id,'sections',
         Array.isArray(rec.sections)?rec.sections:[],
         on?enabled.filter(x=>x!==key):[...enabled,key])
         .catch(e=>showStudioToast(e.message,'warning'))}));
      }
      manage.append(buttons);detail.append(manage);
     }
    }
    if(type==='map'&&showMapSection('notes')){
     const key=lang==='en'?'notesEn':'notesRu';
     const copy=String(rec[key]||'');
     if(copy||ownerMap){
      const section=h('section',{class:'wiki-map-section wiki-map-notes'});
      section.append(mapBind(h('h4'),'notes'));
      const text=h('p',{class:'wiki-description'+(!copy?' wiki-description-placeholder':''),
       text:copy||mapCopy('noteHint')});
      if(ownerMap){
       text.classList.add('wiki-honor-editable');text.tabIndex=0;
       const open=()=>editWikiValue(text,copy,{type:'textarea',
        onCommit:value=>saveWikiRecordField('map',id,key,value)});
       text.addEventListener('dblclick',open);
       text.addEventListener('keydown',event=>{
        if(event.key==='F2'){event.preventDefault();open()}
       });
      }
      if(!copy)mapBind(text,'noteHint');
       section.append(text);
       if(copy)mapJumpTarget('features',null,section);
       detail.append(section);
     }
    }
    if(type==='instance'&&rec.kind==='quest')detail.append(
     mapBind(h('span',{class:'wiki-instance-kind'}),'quest'));
    const description=type==='instance'&&lang!=='en'?
     (rec.blurbRu||null):rec.blurb;
    if(description||(type==='instance'&&adminEditing&&adminToken)){
     const editable=type==='instance'&&adminEditing&&adminToken;
     const paragraph=h('p',{
      class:'wiki-description'+(!description?' wiki-description-placeholder':''),
      text:description||mapCopy('descriptionHint'),
      ...(editable?{'data-owner-record':'instance:'+id,
       'data-owner-field':lang==='en'?'blurb':'blurbRu',
       ...(!description?{'data-owner-empty':'true'}:{})}:{})
     });
     if(!description)mapBind(paragraph,'descriptionHint');
     detail.append(paragraph);
    }
    const mobs=rec.mobs||[];
     if(type==='map'&&adminEditing&&adminToken&&!rec.virtual&&
      !Object.hasOwn(wikiData.maps||{},id))
      detail.append(h('p',{class:'wiki-owner-map-note',text:
       wt('Здесь пока нельзя добавить монстров.','Monster editing is not available for this location.')}));
     if(showMapSection('monsters')&&adminEditing&&adminToken&&(type==='instance'||ownerMap)){
      const monsterRelations=wikiOwnerEntityList({label:mapCopy(type==='instance'?'monstersDungeon':'monstersLocation'),
      kind:'monster',existing:mobs,replaceable:false,onChange:async next=>{
       const before=mobs.map(String),after=next.map(String);
       // Dispatch by the changed identity, not by whether the list contains
       // any owner-created monster. A numeric OS monster owns a spawnedit row;
       // an owner-created monster lives in the location/dungeon record.
       const added=after.find(x=>!before.includes(x));
       const removed=before.find(x=>!after.includes(x));
       const ownerChange=[added,removed].some(x=>x!=null&&
        window.PandoraWikiOwnerData.ownerMonsterId(x));
       if(added&&removed)throw Error(wt(
        'Измени одну связь за раз. Обнови карточку и повтори.',
        'Change one link at a time. Refresh the entry and retry.'));
       if(type==='map'&&(rec.virtual||
        !Object.hasOwn(wikiBaseData?.maps||{},String(id))||ownerChange)){
        await saveWikiMapMonsterList(id,mobs,
         next.map(x=>/^[1-9][0-9]{0,14}$/.test(String(x))?Number(x):x));
        return;
       }
       if(type==='instance'&&ownerChange){
        await saveWikiRecordList('instance',id,'mobs',mobs,
         next.map(x=>/^[1-9][0-9]{0,14}$/.test(String(x))?Number(x):x));
        return;
       }
       if(added)await saveWikiSpawns(added,type,id,true);
       else if(removed)await saveWikiSpawns(removed,type,id,false);
      }});
      mapBind(monsterRelations.querySelector('h4'),
       type==='instance'?'monstersDungeon':'monstersLocation');
      detail.append(monsterRelations);
    }
    // Planned maps share the identical searchable monster grid. Owner reports
    // preserve names/levels even when no server-catalog cross-reference exists.
    if(showMapSection('monsters')){
     const reports=type==='map'&&Array.isArray(rec.roster||rec.reportedSpawns)?mapRoster(rec):null;
     const roster=reports?[
      ...reports.map(x=>({id:x.monsterId,
       mon:x.monsterId==null?null:wikiData.monsters?.[String(x.monsterId)],reported:x})),
      ...mobs.filter(mob=>!reports.some(x=>String(x.monsterId)===String(mob)))
       .map(mob=>({id:mob,mon:wikiData.monsters?.[String(mob)]}))
     ]:mobs.map(mob=>({id:mob,mon:wikiData.monsters?.[mob]}));
     if(roster.length){
      const levels=roster.map(row=>row.reported?.level??row.mon?.level).filter(Number.isFinite);
      const levelRange=levels.length?' · '+wt('ур. ','Lv. ')+Math.min(...levels)+
       (Math.max(...levels)!==Math.min(...levels)?'–'+Math.max(...levels):''):'';
      detail.append(mapJumpTarget('monsters',roster.length,
       mapBind(h('h4'),'monsters','text',' · '+roster.length+levelRange)));
       const search=ownerPlainTextField({class:'wiki-inline-search wiki-owner-search',
       value:articleState?.mapQuery||'',maxlength:'120',
       placeholder:mapCopy('searchMonsters'),
        'aria-label':mapCopy('searchMonstersAria'),
       name:'monster-roster-filter',autocomplete:'off','data-lpignore':'true',
       'data-1p-ignore':'true'});
      mapBind(search,'searchMonsters','placeholder');
       mapBind(search,'searchMonstersAria','aria-label');
       guardEncyclopediaSearch(search);
       const list=h('div',{class:'wiki-map-monsters'}),rows=[];
      for(const {id:mob,mon,reported} of roster.sort((a,b)=>
       (a.reported?.level??a.mon?.level??999)-(b.reported?.level??b.mon?.level??999))){
       const name=lang==='en'&&reported?.nameEn?reported.nameEn:
        reported?.name||(mob!=null?dataName('monster',mob):'');
       const entry=h('div',{class:'wiki-entry wiki-mob-row'+
        (wikiSelection.highlight===String(mob)?' highlighted':'')});
       const label=mob!=null&&mon?wikiLink(name,'monster',mob):
        h('span',{class:'wiki-map-monster-name',text:name});
       entry.append(label);
       if(reported&&adminEditing&&adminToken){
        const updateRow=(field,value)=>saveWikiRecordList('map',id,'roster',
         reports,reports.map(row=>row.id===reported.id?{...row,[field]:value}:row));
        const editableName=h('span',{class:'wiki-map-reported-name wiki-edit-value',
         text:wt('✎ Название','✎ Name'),title:wt('Двойной клик — исправить название монстра',
          'Double-click to correct monster name')});
        editableName.ondblclick=event=>{event.preventDefault();event.stopPropagation();
         const field=lang==='en'?'nameEn':'name';
         editWikiValue(editableName,reported[field]||reported.name,
          {type:'text',onCommit:value=>updateRow(field,value)})};
        entry.append(editableName);
       }
       const extra=[];
       if(reported?.level!=null||mon?.level!=null)
        extra.push(wt('Ур. ','Lv. ')+(reported?.level??mon.level));
       if(Number.isFinite(mon?.life))extra.push(wt('ОЗ ','HP ')+
        Number(mon.life).toLocaleString(lang==='en'?'en-US':'ru-RU'));
       if(mob!=null&&mon){
        const drops=wikiIndex.drops(mob);
        if(drops.length)extra.push(wt('Добыча: ','Loot: ')+drops.length);
       }
       if(extra.length){
        const meta=h('small',{class:'wiki-map-mob-meta',text:extra.join(' · ')});
        if(reported&&adminEditing&&adminToken){
         meta.classList.add('wiki-edit-value');
         meta.title=wt('Двойной клик — изменить уровень','Double-click to edit level');
         meta.ondblclick=event=>{event.preventDefault();event.stopPropagation();
          editWikiValue(meta,reported.level,{type:'number',integer:true,min:1,max:255,
           onCommit:value=>saveWikiRecordList('map',id,'roster',
            reports,reports.map(row=>row.id===reported.id?{...row,level:value}:row))})};
        }
        entry.append(meta);
       }
       if(reported?.spawn==='anywhere')entry.append(h('small',{
        text:wt('Может появиться в любой точке','May spawn anywhere')}));
       else if(reported?.spawn==='boss-guard')entry.append(h('small',{
        text:wt('Страж вожака · при особых условиях','Boss guard · conditional spawn')}));
       if(reported&&adminEditing&&adminToken){
        const actions=h('div',{class:'wiki-map-roster-actions'});
        const choose=h('button',{type:'button',class:'wiki-owner-plus',
         text:mob==null?wt('Связать с карточкой','Link monster card'):
          wt('Изменить карточку','Change linked card')});
        choose.onclick=()=>{
         if(actions.querySelector('.wiki-owner-relation-picker'))return;
         const picker=h('div',{class:'wiki-owner-source-picker wiki-owner-relation-picker'});
         const input=ownerPlainTextField({class:'wiki-inline-input',
          placeholder:wt('Поиск монстра…','Search monsters…'),
          'aria-label':wt('Поиск карточки монстра','Find monster card')});
         const selector=h('select',{class:'wiki-inline-select',
          'aria-label':wt('Выбрать монстра','Choose monster')});
         const message=h('small',{class:'inline-owner-error',role:'status'});
         const fill=()=>{
          const query=wikiIndex.normalize(input.value);
          const choices=Object.entries(wikiIndex.records('monster')||{})
           .filter(([key,record])=>(!query||
            wikiIndex.normalize([record.name,record.nameEn].filter(Boolean).join(' '))
             .includes(query))).slice(0,100);
          selector.replaceChildren(h('option',{value:'',
           text:wt('Выбери монстра','Select monster')}));
          for(const [key]of choices)
           selector.append(h('option',{value:key,text:dataName('monster',key)}));
         };
         input.oninput=fill;
         selector.onchange=async()=>{
          if(!selector.value)return;
          selector.disabled=true;
          try{await persistRosterLink(id,reported.id,
           /^[1-9][0-9]{0,14}$/.test(selector.value)?Number(selector.value):selector.value)}
          catch(error){message.textContent=error.message;selector.disabled=false}
         };
         picker.append(input,selector,message,h('button',{type:'button',
          class:'wiki-owner-remove',text:wt('Отмена','Cancel'),
          onclick:()=>picker.remove()}));
         choose.after(picker);fill();input.focus();
        };
        actions.append(choose);
        if(mob!=null)actions.append(h('button',{type:'button',
         class:'wiki-owner-remove',text:wt('Отвязать','Unlink'),
         onclick:()=>void persistRosterLink(id,reported.id,null)
          .catch(error=>showStudioToast(error.message,'warning'))}));
        const create=h('button',{type:'button',class:'wiki-owner-plus',
         text:wt('+ Создать карточку','+ Create card')});
        create.onclick=()=>createOwnerMonster(create,{mapId:id,spawnId:reported.id,
         name:reported.name,level:reported.level});
        actions.append(create);entry.append(actions);
       }
       list.append(entry);rows.push({entry,name:wikiIndex.normalize(name)});
      }
      const filterMonsters=()=>{
       if(articleState)articleState.mapQuery=search.value.slice(0,120);
       for(const row of rows)row.entry.hidden=!matchesWords(row.name,search.value);
      };
      search.addEventListener('input',filterMonsters);
      detail.append(search,list);filterMonsters();
     }
    }
    if(type==='map'&&showMapSection('npcs')){
      const residents=wikiIndex.residents(id);
      if(ownerMap&&rec.virtual&&rec.placeType!=='astir-district'){
       const npcRelations=wikiOwnerEntityList({label:mapCopy('npcs'),
        kind:'npc',existing:rec.npcs||[],limit:120,
        onChange:next=>saveWikiMapList(id,'npcs',rec.npcs||[],
         next.map(x=>/^\d+$/.test(String(x))?Number(x):String(x)))});
       mapJumpTarget('npcs',residents.length,mapBind(npcRelations.querySelector('h4'),'npcs'));
       detail.append(npcRelations);
      }else if(adminEditing&&adminToken&&!rec.virtual){
       const npcRelations=wikiOwnerEntityList({label:mapCopy('npcs'),
        kind:'npc',existing:residents.map(([npcId])=>String(npcId)),replaceable:false,onChange:async next=>{
         const before=residents.map(([npcId])=>String(npcId)),after=next.map(String);
         const added=after.find(n=>!before.includes(n));
         const removed=before.find(n=>!after.includes(n));
         const npcId=added||removed;
         if(!npcId)return;
         const current=wikiData.trades?.npcs?.[npcId];
         if(!current)throw Error(wt('NPC не найден в каталоге','NPC not found in catalog'));
         const maps=current.maps||[],beforeMaps=maps.map(String);
         const updated=added?[...new Set([...beforeMaps,String(id)])]:
          beforeMaps.filter(x=>x!==String(id));
         await saveWikiRecordList('npc',npcId,'maps',maps,
          updated.map(x=>/^[1-9][0-9]{0,14}$/.test(x)?Number(x):x));
        }});
       mapJumpTarget('npcs',residents.length,mapBind(npcRelations.querySelector('h4'),'npcs'));
       detail.append(npcRelations);
      }else if(residents.length){
       detail.append(mapJumpTarget('npcs',residents.length,
        mapBind(h('h4'),'npcs','text',' · '+residents.length)));
       const list=h('div',{class:'wiki-map-npcs'});
       for(const [npcId,npc] of residents){
        const entry=h('div',{class:'wiki-map-npc'});
        entry.append(wikiLink('♙ '+dataName('npc',npcId),'npc',npcId));
        const meta=[npc.grid,npc.service].filter(Boolean);
        if(meta.length)entry.append(h('small',{text:meta.join(' · ')}));
        list.append(entry);
       }
       detail.append(list);
      }
      // Existing curated and newly created NPCs are visible without inventing
      // trade-NPC identities or forcing them into the source game data.
      if(ownerMap&&rec.virtual&&rec.placeType!=='astir-district'){
       const unmanaged=residents.filter(([npcId])=>
        !(rec.npcs||[]).map(String).includes(String(npcId)));
       if(unmanaged.length){
        const linked=h('section',{class:'wiki-owner-location-residents'});
        linked.append(h('small',{text:wt('NPC, привязанные через их карточки',
         'NPCs linked from their own cards')}));
        linked.append(linkFlow(unmanaged.map(([npcId])=>
         wikiLink('♙ '+dataName('npc',npcId),'npc',npcId))));
        detail.append(linked);
       }
      }
      // User-curated places, including Astir districts, share one bilingual
      // owner NPC workflow. Historic astir-npc-* records remain readable;
      // newly created identities always use the canonical owner-npc-* form.
      if(ownerMap&&rec.virtual){
       const create=mapBind(h('button',{type:'button',
        class:'wiki-owner-plus wiki-map-create-npc'}),'createNpc');
       create.onclick=()=>{
        if(detail.querySelector('.wiki-map-create-npc-form'))return;
        const form=h('div',{class:'wiki-owner-source-picker wiki-map-create-npc-form'});
        const ru=ownerPlainTextField({class:'wiki-inline-input'});
        const en=ownerPlainTextField({class:'wiki-inline-input'});
        const role=ownerPlainTextField({class:'wiki-inline-input'});
        for(const [field,placeholder,aria]of [
         [ru,'npcNameRu','npcNameRuAria'],
         [en,'npcNameEn','npcNameEnAria'],
         [role,'npcService','npcServiceAria']
        ]){
         // Keep the stable field key as the primary UI identity while
         // both attributes remain independently D1-editable.
         mapBind(field,aria,'aria-label');
         mapBind(field,placeholder,'placeholder');
        }
        const err=h('small',{class:'inline-owner-error',role:'alert'});
        let reservedId=null;
        const submit=mapBind(h('button',{type:'button',class:'wiki-owner-plus'}),'npcSave');
        submit.onclick=async()=>{
         if(submit.disabled)return;
         const name=ru.value.trim(),nameEn=en.value.trim(),service=role.value.trim();
         if(!name||!nameEn||name.length>240||nameEn.length>240||service.length>240){
          err.textContent=mapCopy('npcRequired');return;
         }
         if(!wikiIndex.records('map')?.[String(id)]){
          err.textContent=mapCopy('npcCreateFailure');return;
         }
         const npcId=reservedId||(reservedId=reserveWikiOwnerId('npc'));
         if(!npcId){err.textContent=mapCopy('npcCreateFailure');return}
         submit.disabled=true;err.textContent='';
         try{
          await saveWikiRecordPatch('npc',npcId,{name,nameEn,service,maps:[String(id)]},
           {verifyUncertain:true});
          openWiki('map',id);
         }catch(error){err.textContent=String(error?.message||error);submit.disabled=false}
        };
        const cancel=mapBind(h('button',{type:'button',class:'wiki-owner-remove'}),'npcCancel');
        cancel.onclick=()=>form.remove();
        form.append(ru,en,role,submit,cancel,err);create.after(form);ru.focus();
       };
       detail.append(create);
      }
    }
    if(type==='map'&&showMapSection('loot')){
     const loot=Array.isArray(rec.loot)?rec.loot:[];
     if(ownerMap){
      const lootRelations=wikiOwnerEntityList({label:mapCopy('loot'),
       kind:'item',existing:loot,limit:120,
       onChange:next=>saveWikiMapList(id,'loot',loot,next.map(Number))});
      mapBind(lootRelations.querySelector('h4'),'loot');
      detail.append(lootRelations);
     }else if(loot.length){
      detail.append(mapBind(h('h4'),'loot'));
      detail.append(linkFlow(loot.filter(x=>wikiData.items?.[String(x)]).map(x=>
       itemLink(x,dataName('item',x),id))));
     }
     const dropZones=wikiIndex.zones(id);
     if(dropZones.length){
      if(!ownerMap&&!loot.length)
       detail.append(mapBind(h('h4'),'loot'));
      for(const zone of dropZones)for(const group of zone.rows||[]){
       const block=h('section',{class:'wiki-zone-group'});
       if(group.mob!=null&&wikiData.monsters?.[group.mob])
        block.append(wikiLink(dataName('monster',group.mob),'monster',group.mob));
       if(group.base!=null)block.append(h('small',{},[
        mapBind(h('span'),'chance'),' '+group.base+'%. ',
        mapBind(h('span'),'chanceUnknown')
       ]));
       for(const reward of group.items||[])
        if(reward.i!=null)block.append(itemLink(reward.i,
         dataName('item',reward.i)+(reward.n&&reward.n!==1?' ×'+reward.n:''),id));
       detail.append(block);
      }
     }
    }
    if(type==='map'&&showMapSection('custom')){
     const custom=Array.isArray(rec.extraSections)?rec.extraSections:[];
     for(const [index,group] of custom.entries()){
      const panel=h('section',{class:'wiki-map-section wiki-map-extra-section'});
      const head=h('h4',{text:lang==='en'?group.titleEn:group.titleRu});
      if(ownerMap){
       head.classList.add('wiki-honor-editable');head.tabIndex=0;
       const key=lang==='en'?'titleEn':'titleRu';
       const start=()=>editWikiValue(head,group[key],{type:'text',onCommit:value=>
        saveWikiMapList(id,'extraSections',custom,custom.map((entry,i)=>
         i===index?{...entry,[key]:value}:entry))});
       head.addEventListener('dblclick',start);
       head.addEventListener('keydown',e=>{if(e.key==='F2'){e.preventDefault();start()}});
      }
      panel.append(head);
      if(ownerMap)panel.append(confirmWikiOwnerRemoval(
        h('button',{type:'button',class:'wiki-owner-remove wiki-map-section-delete',
         text:mapCopy('removeSection')}),{
         label:mapCopy('removeSection')+': '+(lang==='en'?group.titleEn:group.titleRu),
         confirm:mapCopy('confirmSection'),
         action:()=>saveWikiMapList(id,'extraSections',custom,
          custom.filter((_,i)=>i!==index))
        }));
      if(group.kind==='text'){
       const key=lang==='en'?'textEn':'textRu';
       const note=group[key]||'';
       if(note||ownerMap){
       const text=h('p',{class:'wiki-description'+(!note?' wiki-description-placeholder':''),
        text:note||mapCopy('sectionEmpty')});
       if(ownerMap){
        text.classList.add('wiki-honor-editable');text.tabIndex=0;
        const start=()=>editWikiValue(text,note,{type:'textarea',onCommit:value=>
         saveWikiMapList(id,'extraSections',custom,custom.map((entry,i)=>
          i===index?{...entry,[key]:value}:entry))});
        text.addEventListener('dblclick',start);
        text.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();start()}});
       }
       if(!note)mapBind(text,'sectionEmpty');
       panel.append(text);
       }
      }else{
       const kind=group.kind==='item'?'item':group.kind;
       if(ownerMap)panel.append(wikiOwnerEntityList({
        label:'',kind,existing:group.entries||[],limit:60,
        onChange:next=>saveWikiMapList(id,'extraSections',custom,
         custom.map((entry,i)=>i===index?{...entry,entries:next.map(x=>
          /^\d+$/.test(String(x))?Number(x):String(x))}:entry))
       }));
       else panel.append(linkFlow((group.entries||[])
        .filter(item=>kind==='item'?wikiData.items?.[String(item)]:
         kind==='monster'?wikiData.monsters?.[String(item)]:wikiData.trades?.npcs?.[String(item)])
        .map(item=>kind==='item'?itemLink(item,dataName('item',item),id):
         wikiLink(dataName(kind,item),kind,item))));
      }
      if((group.kind==='text'&&(group.textRu||group.textEn))||group.entries?.length)
       mapJumpTarget('features',null,panel);
      detail.append(panel);
     }
     if(ownerMap&&custom.length<12){
      const add=mapBind(h('button',{type:'button',class:'wiki-owner-plus wiki-map-add-section'}),'sectionAdd');
      add.onclick=()=>{
       if(detail.querySelector('.wiki-map-custom-form'))return;
       const form=h('div',{class:'wiki-map-custom-form wiki-owner-source-picker'});
       const ru=ownerPlainTextField({class:'wiki-inline-input'});
       const en=ownerPlainTextField({class:'wiki-inline-input'});
       mapBind(ru,'sectionTitleRu','placeholder');mapBind(ru,'sectionTitleRu','aria-label');
       mapBind(en,'sectionTitleEn','placeholder');mapBind(en,'sectionTitleEn','aria-label');
       const kind=h('select',{class:'wiki-inline-select','aria-label':wt('Содержимое раздела','Section content')});
       for(const [value,label]of [
        ['text',wt('Описание','Text')],
        ['monster',wt('Монстры','Monsters')],
        ['npc','NPC'],['item',wt('Предметы / добыча','Items / loot')]
       ])kind.append(h('option',{value,text:label}));
       const error=h('small',{class:'inline-owner-error',role:'status'});
       const submit=h('button',{type:'button',class:'wiki-owner-plus',
        text:wt('Добавить','Add'),onclick:async()=>{
         const titleRu=ru.value.trim(),titleEn=en.value.trim();
         if(!titleRu||!titleEn||titleRu.length>100||titleEn.length>100){
          error.textContent=mapCopy('sectionRequired');return}
         const nextId='section-'+[...crypto.getRandomValues(new Uint8Array(6))]
          .map(x=>x.toString(16).padStart(2,'0')).join('');
         const row={id:nextId,titleRu,titleEn,kind:kind.value,entries:[]};
         submit.disabled=true;
         try{await saveWikiMapList(id,'extraSections',custom,[...custom,row])}
         catch(e){error.textContent=e.message;submit.disabled=false}
        }});
       const cancel=mapBind(h('button',{type:'button',class:'wiki-owner-remove'}),'sectionCancel');
       cancel.onclick=()=>form.remove();
       form.append(ru,en,kind,submit,cancel,error);add.after(form);ru.focus();
      };
      detail.append(add);
     }else if(ownerMap)detail.append(mapBind(
      h('small',{class:'wiki-map-limit',role:'status'}),'sectionLimit'));
    }
    if(type==='map'&&mapJumpTargets.reduce((sum,row)=>sum+(row.count||0),0)>=8){
     const navigation=mapBind(h('nav',{class:'wiki-map-jumps'}),'jumpNavigation','aria-label');
     for(const {key,count,target}of mapJumpTargets.filter(row=>row.count!==0)){
      const jump=h('button',{type:'button',class:'wiki-map-jump','data-map-section':key,
       'aria-controls':target.id,onclick:()=>target.scrollIntoView({
        block:'start',inline:'nearest',behavior:'instant'})});
      const caption=mapBind(h('span'),key);
      if(adminEditing&&adminToken){
       const [,ru,en]=wikiMapByKey.get(key);
       ownerCopyLabel(caption,'wiki.map.text',key,ru,en,{
        onCommitted:value=>applyOwnerInterfaceEditedValue('wiki.map.text',key,value)});
       ownerCaptionActionGuard(jump,caption);
      }
      jump.append(caption,...(count==null?[]:[h('small',{text:' · '+count})]));
      navigation.append(jump);
     }
     heading.after(navigation);
    }
  }else{
    const namedPlaces=wikiIndex.chestPlaces(id);
    if(namedPlaces.length)detail.append(h('div',{class:'wiki-chest-location'},[
     h('small',{text:wt('Связанная местность по названию сундука','Place named in the chest title')}),
     linkFlow(namedPlaces.map(mapId=>wikiLink('◈ '+dataName('map',mapId),'map',mapId,id)))
    ]));
    const groups=rec.rolls||[];
    // A new chest resets its filter; the same chest keeps its selection when
    // the page redraws, including an RU/EN language switch.
    if(wikiChestRewardFilter.id!==String(id))
     wikiChestRewardFilter={id:String(id),type:'all',slot:'all',soul:'all',plus:'all',quantity:'all',item:'all',chance:'all',sort:'chance-desc'};
    const mapChest=rec.key!=null;
    if(mapChest){
     const notice=h('section',{class:'wiki-chest-opening',role:'note'});
     notice.append(chestBind(h('strong'),'openHeading'));
     const info=h('div',{class:'wiki-chest-opening-fields'});
     const required=h('div',{class:'wiki-chest-opening-field'},[
      chestBind(h('small'),'requiredKey')
     ]);
     if(wikiData.items?.[rec.key])required.append(itemLink(rec.key,dataName('item',rec.key),id));
     else required.append(chestBind(h('span'),'keyUnlisted'));
     const master=h('div',{class:'wiki-chest-opening-field'},[
      chestBind(h('small'),'chestMaster')
     ]);
     const masterNpcId='astir-npc-kingdom-claris';
     const line=h('div',{class:'wiki-chest-master-row'});
     line.append(wikiLink(dataName('npc',masterNpcId),'npc',masterNpcId),
      wikiLink(dataName('map','astir-kingdom'),'map','astir-kingdom'));
     master.append(line);
     info.append(required,master);notice.append(info);
     detail.append(notice);
    }
    const changeChest=next=>saveWikiRelationRows('chest',id,next);
    detail.append(chestBind(h('h4'),'contentsHeading'));
    if(adminEditing&&adminToken)detail.append(ownerInterfaceEditor(
     'wiki.chest.text',wikiChestDisplayRows,
     'Подписи содержимого сундука','Chest contents captions'));
    if(!groups.length){
     const colored={
      '51038':wt('Оружие и доспехи','Weapons and armor'),
      '51040':wt('Аксессуары','Accessories'),
      '51042':wt('Души','Souls')
     };
     const category=colored[String(id)];
     if(category)detail.append(h('div',{class:'wiki-chest-unverified'},[
      chestBind(h('strong'),'categoryPrefix','text',category),
      chestBind(h('p'),'contentsMissing')
     ]));
     else detail.append(chestBind(h('p',{class:'muted'}),'contentsUnlisted'));
    }
    const chestIds=new Set(Object.keys(wikiIndex.records('chest')||{}));
    const chestView=window.PandoraStudioChestPresentation.analyze(groups,chestIds);
    const gallery=h('div',{class:'wiki-chest-groups wiki-chest-board'});
    const sortingGroups=[];
    const certainBoard=h('section',{class:'wiki-chest-collection wiki-chest-listed-100'});
    certainBoard.append(h('div',{class:'wiki-chest-collection-head'},[
     chestBind(h('strong'),'certainHeading'),
     chestBind(h('small'),'rewardsPrefix','text',String(chestView.listed100.length))
    ]));
    const certainItems=h('div',{class:'wiki-chest-assured-grid'});
    certainBoard.append(certainItems);
    for(const {index:i,entries:group} of window.PandoraStudioChestPresentation.orderedGroups(groups)){
     const listedSingle=group.length===1&&group[0]?.p===100;
     const heading=h('summary',{class:'wiki-chest-group-summary'},[
      ...(adminEditing&&adminToken?[h('span',{class:'wiki-chest-group-mark',
       'aria-hidden':'true',text:String(i+1)})]:[]),
      h('span',{class:'wiki-chest-group-name'}),
      h('small',{text:listedSingle?'100%':''}),
      h('span',{class:'wiki-chest-chevron','aria-hidden':'true',text:'⌄'})
     ]);
     // Show the exact source roll number to players as well as editors:
     // generic "Reward" labels cannot be matched to the roll shown on
     // the item's acquisition card, especially for independent groups.
     const groupNameKey=group.length>1?'groupOptionsPrefix':'groupRollPrefix';
     chestBind(heading.querySelector('.wiki-chest-group-name'),groupNameKey,
      'text',String(i+1));
     const groupCount=heading.querySelector('small');
     if(groupCount){
      groupCount.classList.add('wiki-chest-group-count');
      const unfilteredKey=group.length>1?'variantsPrefix':
       listedSingle?'':group[0]?.gold?'oneGold':'oneItem';
      groupCount.dataset.chestCountKey=unfilteredKey;
      groupCount.dataset.chestCountSuffix=group.length>1?String(group.length):'';
      if(unfilteredKey)chestBind(groupCount,unfilteredKey,'text',
       groupCount.dataset.chestCountSuffix);
     }
     const options=h('div',{class:'wiki-chest-options'});
     const progressionTargets=[];
     for(const {index:rowIndex,row} of window.PandoraStudioChestPresentation.orderedRewards(group,
      adminEditing&&adminToken?'chance-desc':wikiChestRewardFilter.sort||'chance-desc')){
      const nextChest=chestIds.has(String(row.i))&&String(row.i)!==String(id);
      const facet=window.PandoraStudioChestPresentation.rewardCategory(
       row,wikiData.items,wikiData.souls,chestIds);
      const variant=window.PandoraStudioChestPresentation.rewardVariantKeys(row);
      // Ordinary chests can filter by exact source position. Level-up
      // chests deliberately keep their compact list; still highlight ONLY
      // the original reward row, even when its ID is a same-name alias.
      const sourcePosition=String(i+1)+':'+rowIndex;
      const positionalFocus=wikiChestRewardFilter.id===String(id)&&
       wikiChestRewardFilter.position!=null;
      const focused=positionalFocus?
       wikiChestRewardFilter.position===sourcePosition&&
        wikiChestRewardFilter.item===String(row.i):
       wikiSelection.highlight===String(row.i);
      const option=h('div',{class:'wiki-chest-reward'+
       (nextChest?' wiki-chest-reward-nested':'')+
       (focused?' highlighted':''),
       'data-roll-group':String(i+1),'data-reward-type':facet.type,
       'data-reward-slot':facet.slot||'',
       'data-reward-soul':variant.soul,'data-reward-plus':variant.plus,
       'data-reward-quantity':window.PandoraStudioChestPresentation.rewardQuantityKey(row),
       'data-reward-chance':window.PandoraStudioChestPresentation.rewardChanceKey(row),
       'data-reward-item':row.i==null?'':String(row.i),
       // Search original RU + approved EN names and the *actual* source
       // reward ID. Do not lose same-name aliases during navigation.
       'data-reward-search':row.i==null?'gold золото':
        String(row.i)+' '+searchTerms('item',String(row.i)),
       'data-source-position':sourcePosition});
      const goldReward=Array.isArray(row.gold);
      const goldAmount=goldReward?
       window.PandoraStudioChestPresentation.goldAmount(row,lang):null;
      let goldNode=null;
      if(goldAmount!==null){
       // The source range is numeric/game data, not part of a D1 caption.
       const goldPrefix=chestBind(h('span',{class:'wiki-chest-gold-prefix'}),
        'goldAmountPrefix');
       if(adminEditing&&adminToken)ownerCopyLabel(goldPrefix,'wiki.chest.text',
        'goldAmountPrefix','Золото:','Gold:');
       goldNode=h('span',{class:'wiki-chest-gold-reward'},[
        goldPrefix,h('span',{class:'wiki-chest-gold-amount',text:' '+goldAmount})
       ]);
      }
      const rewardMain=h('div',{class:'wiki-chest-reward-main'},[
       row.i!=null?itemLink(row.i,dataName('item',row.i),id):
        goldNode||chestBind(h('span',{class:goldReward?
         'wiki-chest-gold-reward':'wiki-chest-unlisted-reward'}),
         goldReward?'goldMissing':'rewardMissing')
      ]);
      const progressionTarget=chestProgression?.targets.get(sourcePosition);
      if(nextChest&&!progressionTarget)
       rewardMain.append(chestBind(h('small',{class:'wiki-chest-nested-note'}),'nested'));
      option.append(rewardMain);
      const rewardMeta=h('div',{class:'wiki-chest-reward-meta'});
      if(adminEditing&&adminToken&&row.i!=null){
       const quantity=h('span',{class:'wiki-reward-quantity wiki-edit-value',
        text:'×'+(row.n??1)});
       chestBind(quantity,'quantityAria','aria-label');
       chestBind(quantity,'quantityHint','aria-description');
       window.PandoraGuideTooltip?.attach(quantity,chestCopy('quantityHint'),
        {hoverDelay:1000});
       quantity.ondblclick=e=>{e.preventDefault();
        editWikiValue(quantity,row.n??1,{type:'number',min:1,max:999999,integer:true,
         onCommit:n=>changeChest(groups.map((g,gi)=>gi!==i?g:
          g.map((r,ri)=>ri===rowIndex?{...r,n}:r)))});
       };
       rewardMeta.append(quantity);
      }else if(row.n!=null&&row.n!==1)rewardMeta.append(h('span',{class:'wiki-reward-quantity',
       text:'×'+row.n}));
      if(Number.isSafeInteger(row.plus)&&row.plus>=0&&row.plus<=10)rewardMeta.append(h('small',{class:'wiki-reward-enhance',
       text:'+'+row.plus}));
      if(Number.isSafeInteger(row.soul)&&row.soul>=0&&row.soul<=3)rewardMeta.append(chestBind(
       h('small',{class:'wiki-reward-enhance wiki-reward-socket-count'}),'soulSlotsPrefix','text',String(row.soul)));
      if(adminEditing&&adminToken){
       const chance=h('small',{class:'wiki-reward-percent wiki-edit-value',
        text:window.PandoraStudioChestPresentation.chance(row.p,lang)});
       chestBind(chance,'chanceAria','aria-label');
       chestBind(chance,'chanceHint','aria-description');
       window.PandoraGuideTooltip?.attach(chance,chestCopy('chanceHint'),
        {hoverDelay:1000});
       chance.ondblclick=e=>{e.preventDefault();
        editWikiValue(chance,row.p,{type:'number',min:0,max:100,
         onCommit:n=>changeChest(groups.map((g,gi)=>gi!==i?g:
          g.map((r,ri)=>ri===rowIndex?{...r,p:n}:r)))});
       };
       rewardMeta.append(chance);
       rewardMeta.append(chestBind(h('button',{type:'button',class:'wiki-owner-remove',
        text:'×',
        onclick:()=>void changeChest(groups.map((g,gi)=>gi!==i?g:
         g.filter((_,ri)=>ri!==rowIndex)))
         .catch(e=>showStudioToast(e.message,'warning'))}),'removeReward','aria-label'));
      }else{
       const percent=h('small',{class:'wiki-reward-percent'+
        (row.p===100?' certain':'')+(row.p==null?' unknown':''),
        text:window.PandoraStudioChestPresentation.chance(row.p,lang)});
       chestBind(percent,'chanceWithinPrefix','aria-label',
        window.PandoraStudioChestPresentation.chance(row.p,lang));
       rewardMeta.append(percent);
      }
      option.append(rewardMeta);
      if(progressionTarget){
       if(groups.length>1)option.prepend(chestBind(
        h('small',{class:'wiki-chest-guaranteed-roll'}),'groupRollPrefix','text',String(i+1)));
       progressionTarget.append(option);progressionTargets.push(progressionTarget);
      }else options.append(option);
     }
     if(adminEditing&&adminToken){
      options.append(chestBind(h('button',{type:'button',class:'wiki-owner-plus',
       onclick:()=>wikiItemChoice(options,itemId=>
        changeChest(groups.map((g,gi)=>gi!==i?g:[...g,{i:itemId,n:1,p:null}])))}),'addItem'));
      options.append(chestBind(h('button',{type:'button',class:'wiki-trade-delete',
       onclick:()=>void changeChest(groups.filter((_,gi)=>gi!==i))
        .catch(e=>showStudioToast(e.message,'warning'))}),'deleteGroup'));
     }
     if(progressionTargets.length&&!options.querySelector('.wiki-chest-reward')){
      if(options.childElementCount)progressionTargets[0].append(options);
      continue;
     }
     const section=h('details',{class:'wiki-chest-group'+
      (group.length>1?' wiki-chest-alternatives':'')},[heading,options]);
     section.open=true;
     if(group.length>1)sortingGroups.push({index:i,entries:group,options});
     if(!adminEditing&&!adminToken&&listedSingle){
      const guaranteed=options.firstElementChild;
      // The collection flattens 100%-listed rolls into separate cards.
      // Preserve their original independent roll identity in the card.
      if(groups.length>1)guaranteed.prepend(chestBind(
       h('small',{class:'wiki-chest-guaranteed-roll'}),
       'groupRollPrefix','text',String(i+1)));
      certainItems.append(guaranteed);
     }else gallery.append(section);
    }
    if(!adminEditing&&!adminToken&&certainItems.childElementCount){
     chestBind(certainBoard.querySelector('.wiki-chest-collection-head small'),
      'rewardsPrefix','text',String(certainItems.childElementCount));
     gallery.prepend(certainBoard);
    }
    detail.append(gallery);
    // Level-up reward boxes retain their original layout; only ordinary
    // chests use the catalogue-derived category/slot filters.
    if(!wikiIndex.rewardChest(id)&&groups.length){
     const chestPresentation=window.PandoraStudioChestPresentation;
     const facets=chestPresentation.rewardFilters(
      groups,wikiData.items,wikiData.souls,chestIds);
     if(facets.total){
      const categories=[
       ['all','Все награды','All rewards'],
       ['equipment','Экипировка','Equipment'],
       ['potions','Зелья','Potions'],
       ['boosts','Бальзамы и усиления','Balms and boosts'],
       ['gems','Самоцветы','Gems'],
       ['souls','Души','Souls'],
       ['utility','Полезные предметы','Utility items'],
       ['festival','Праздничные предметы','Festive items'],
       ['materials','Материалы и рецепты','Materials and recipes'],
       ['containers','Другие сундуки','Other chests'],
       ['gold','Золото','Gold'],
       ['other','Прочее','Other']
      ];
      const slotLabels=[
       ['weapon','Оружие','Weapons'],['shield','Щиты','Shields'],
       ['head','Шлемы','Helmets'],['body','Броня','Armor'],
       ['gloves','Перчатки','Gloves'],['legs','Штаны','Pants'],
       ['feet','Обувь','Boots'],['cloak','Плащи','Cloaks'],
       ['ring','Кольца','Rings'],['neck','Амулеты','Amulets'],
       ['belt','Пояса','Belts'],['ear','Серьги','Earrings']
      ];
      const typeFilter=chestBind(h('select',{class:'wiki-chest-filter-type'}),
       'filterCategory','aria-label');
      for(const [key,ru,en] of categories){
       const count=key==='all'?facets.total:facets.types[key];
       if(!count)continue;
       // Never save dynamic reward counts or option values in D1.
       const option=h('option',{value:key});
       bindOwnerInterfaceText(option,'wiki.chest.category',
        key,ru,en,'text',' · '+count);
       typeFilter.append(option);
      }
      if(![...typeFilter.options].some(option=>option.value===wikiChestRewardFilter.type))
       wikiChestRewardFilter.type='all';
      typeFilter.value=wikiChestRewardFilter.type;
      // Source-only reward variants, never base equipment sockets.
      // Keep choices across RU/EN and owner-editor rerenders.
      const sourceVariants=chestPresentation.rewardVariantFacets(groups);
      const variantSelector=(field,labelKey)=>{
       const counts=sourceVariants[field];
       const values=Object.keys(counts).filter(v=>/^(0|[1-9][0-9]*)$/.test(v))
        .sort((a,b)=>Number(a)-Number(b));
       if(!values.length){wikiChestRewardFilter[field]='all';return null}
       const label=labelKey==='filterRewardSoul'?
        wt('Душ в варианте награды','Souls in reward variant'):
        wt('Заточка варианта награды','Reward variant enhancement');
       const select=h('select',{
        class:'wiki-chest-variant-select wiki-chest-variant-'+field,
        'aria-label':label
       });
       select.append(h('option',{value:'all',
        text:wt('Все варианты','All variants')+' · '+sourceVariants.total}));
       for(const value of values)select.append(h('option',{
        value,text:(field==='plus'?'+':'')+value+' · '+counts[value]
       }));
       if(counts.unspecified)select.append(h('option',{
        value:'unspecified',
        text:wt('Не указано','Not listed')+' · '+counts.unspecified
       }));
       if(![...select.options].some(option=>
        option.value===wikiChestRewardFilter[field]))
        wikiChestRewardFilter[field]='all';
       select.value=wikiChestRewardFilter[field];
       select.onchange=()=>{
        wikiChestRewardFilter.position=null;
        wikiChestRewardFilter.soul='all';
        wikiChestRewardFilter[field]=select.value;applyRewardFilter();
       };
       const wrapper=h('label',{class:'wiki-chest-variant-filter'});
       wrapper.append(h('small',{text:label}),select);
       return wrapper;
      };
      // Socket counts remain in the item data, not in a public filter.
      // An acquisition source still pins its exact original reward index.
      const variantSelectors=[variantSelector('plus','filterRewardPlus')].filter(Boolean);
      // A single item may be listed at ×3 / ×5 / ×10 / ×20 in one chest.
      // Keep one normalized choice per explicit source quantity; do not
      // clutter uniform-quantity chests with an unnecessary dropdown.
      const sourceQuantities=chestPresentation.rewardQuantityFacets(groups);
      const quantityCounts=sourceQuantities.counts;
      const quantityValues=Object.keys(quantityCounts).filter(
       v=>/^[1-9][0-9]*$/.test(v)).sort((a,b)=>Number(a)-Number(b));
      const quantitySelector=(()=>{
       if(quantityValues.length<2&&
          !(quantityValues.length&&quantityCounts.unspecified)){
        wikiChestRewardFilter.quantity='all';
        return null;
       }
       const select=h('select',{
        class:'wiki-chest-variant-select wiki-chest-quantity-select',
        'aria-label':chestCopy('filterQuantity')
       });
       select.append(h('option',{value:'all',
        text:wt('Все варианты','All variants')+' · '+sourceQuantities.total}));
       for(const value of quantityValues)select.append(h('option',{
        value,text:'×'+value+' · '+quantityCounts[value]}));
       if(quantityCounts.unspecified)select.append(h('option',{
        value:'unspecified',
        text:wt('Не указано','Not listed')+' · '+quantityCounts.unspecified}));
       if(![...select.options].some(option=>
         option.value===wikiChestRewardFilter.quantity))
        wikiChestRewardFilter.quantity='all';
       select.value=wikiChestRewardFilter.quantity;
       select.onchange=()=>{
        wikiChestRewardFilter.position=null;
        wikiChestRewardFilter.soul='all';
        wikiChestRewardFilter.quantity=select.value;
        applyRewardFilter();
       };
       const wrapper=h('label',{
        class:'wiki-chest-variant-filter wiki-chest-quantity-filter'});
       wrapper.append(chestBind(h('small'),'filterQuantity'),select);
       return wrapper;
      })();
      // Thresholds apply to source-listed p of this exact reward row.
      // No normalization or combined chance across independent roll groups.
      const sourceChances=chestPresentation.rewardChanceFacets(groups);
      const chanceSelector=(()=>{
       if(groups.length!==1||facets.total<15||
        !sourceChances.choices.length&&!sourceChances.maxChoices.length){
        wikiChestRewardFilter.chance='all';return null;
       }
       const select=h('select',{
        class:'wiki-chest-variant-select wiki-chest-chance-select',
        'aria-label':wt('Шанс в строке','Listed reward chance')
       });
       select.append(h('option',{value:'all',
        text:wt('Все шансы','All listed chances')+' · '+sourceChances.total}));
       // <= is the primary way to locate low-chance rewards.
       for(const entry of sourceChances.maxChoices){
        const label=new Intl.NumberFormat(lang==='en'?'en-US':'ru-RU').format(
         Number(entry.maximum));
        select.append(h('option',{value:'max:'+entry.maximum,
         text:'≤ '+label+'% · '+entry.count}));
       }
       for(const entry of sourceChances.choices){
        const label=new Intl.NumberFormat(lang==='en'?'en-US':'ru-RU').format(
         Number(entry.minimum));
        select.append(h('option',{value:entry.minimum,
         text:'≥ '+label+'% · '+entry.count}));
       }
       if(sourceChances.unspecified&&sourceChances.sourceListed)
        select.append(h('option',{value:'unspecified',
         text:wt('Шанс не указан','Chance not listed')+' · '+sourceChances.unspecified}));
       if(![...select.options].some(option=>
         option.value===wikiChestRewardFilter.chance))
        wikiChestRewardFilter.chance='all';
       select.value=wikiChestRewardFilter.chance;
       select.onchange=()=>{
        wikiChestRewardFilter.position=null;
        wikiChestRewardFilter.soul='all';
        wikiChestRewardFilter.chance=select.value;applyRewardFilter();
       };
       const wrapper=h('label',{
        class:'wiki-chest-variant-filter wiki-chest-chance-filter'});
       wrapper.append(h('small',{
        text:wt('Шанс в строке','Listed reward chance')}),select);
       return wrapper;
      })();
      // Reorder mounted cards without recreating Wiki links, changing source
      // roll indices, or blurring an active search / owner editor field.
      const sortSelector=facets.total>=15&&groups.length===1&&
       !adminEditing&&!adminToken?(()=>{
       const select=h('select',{
        class:'wiki-chest-variant-select wiki-chest-sort-select',
        'aria-label':wt('Порядок наград','Reward order')
       });
       for(const [mode,ru,en] of [
        ['chance-desc','Сначала частые','Highest listed chance first'],
        ['chance-asc','Сначала редкие','Lowest listed chance first'],
        ['source','Исходный порядок каталога','Original catalog order']
       ])select.append(h('option',{value:mode,text:wt(ru,en)}));
       if(!chestPresentation.rewardSortModes.includes(wikiChestRewardFilter.sort))
        wikiChestRewardFilter.sort='chance-desc';
       select.value=wikiChestRewardFilter.sort;
       select.onchange=()=>{
        wikiChestRewardFilter.sort=select.value;
        for(const {index,entries,options} of sortingGroups){
         const original=new Map([...options.querySelectorAll('.wiki-chest-reward')]
          .map(card=>[card.dataset.sourcePosition,card]));
         for(const reward of chestPresentation.orderedRewards(entries,select.value)){
          const card=original.get(String(index+1)+':'+reward.index);
          if(card)options.append(card);
         }
        }
        applyRewardFilter(); // Re-select the visible representative.
       };
       const wrapper=h('label',{
        class:'wiki-chest-variant-filter wiki-chest-sort-filter'});
       wrapper.append(h('small',{text:wt('Порядок наград','Reward order')}),select);
       return wrapper;
      })():null;
      const filterSelectors=[...variantSelectors,quantitySelector].filter(Boolean);
      if(chanceSelector)filterSelectors.push(chanceSelector);
      // A 140-row chest is hard to navigate by slot and socket filters alone.
      // Reuse the already D1-editable Wiki search labels and shared
      // non-credential search guard; no new editorial-defaults keys.
      const rewardSearch=facets.total>=15?h('input',{
       type:'search',class:'wiki-chest-reward-search',
       value:wikiChestRewardFilter.query||'',maxlength:'120',
       placeholder:wt('Поиск по названию','Search by name'),
       'aria-label':wt('Поиск по энциклопедии','Search encyclopedia')
      }):null;
      if(rewardSearch){
       bindOwnerInterfaceText(rewardSearch,'wiki-ui','searchPlaceholder',
        'Поиск по названию','Search by name','placeholder');
       bindOwnerInterfaceText(rewardSearch,'wiki-ui','searchAria',
        'Поиск по энциклопедии','Search encyclopedia','aria-label');
       rewardSearch.oninput=()=>{
        // A new manual query should not silently remain pinned to the
        // exact source-item link selected earlier. Other manual facets
        // keep filtering unless they came from that source focus.
        const fromItem=wikiChestRewardFilter.item!=='all';
        wikiChestRewardFilter.position=null;
        wikiChestRewardFilter.item='all';
        if(fromItem){
         wikiChestRewardFilter.type='all';
         wikiChestRewardFilter.slot='all';
         wikiChestRewardFilter.soul='all';
         wikiChestRewardFilter.plus='all';
         wikiChestRewardFilter.quantity='all';
         wikiChestRewardFilter.chance='all';
         typeFilter.value='all';
         for(const row of filterSelectors)
          row.querySelector('select').value='all';
         // The source-item search also releases the visible equipment facet.
         // Do not display "Weapons" while actually searching all rewards.
         if(slotFilter)slotFilter.querySelector('select').value='all';
        }
        wikiChestRewardFilter.query=rewardSearch.value.slice(0,120);
        applyRewardFilter();
       };
      }else wikiChestRewardFilter.query='';

      // Gear facets are always discoverable from "All rewards".
      // Clicking a slot automatically activates Equipment; no hidden
      // second dropdown or prior category-selection step is required.
      const slotFilter=facets.types.equipment?(()=>{
        const wrapper=h('label',{class:'wiki-chest-variant-filter wiki-chest-slot-filter'});
        const slotHeading=h('small',{text:ownerCopy(
         'wiki.chest','slotHeading','Тип экипировки','Equipment type')});
        ownerCopyLabel(slotHeading,'wiki.chest','slotHeading',
         'Тип экипировки','Equipment type');
        const select=chestBind(h('select',{
         class:'wiki-chest-variant-select wiki-chest-slot-select'
        }),'filterEquipment','aria-label');
        for(const [key,ru,en] of [
         ['all','Вся экипировка','All equipment'],...slotLabels
        ]){
         const amount=key==='all'?facets.types.equipment:facets.slots[key];
         if(!amount)continue;
         const option=h('option',{value:key});
         bindOwnerInterfaceText(option,'wiki.chest.slot',key,ru,en,
          'text',' · '+amount);
         select.append(option);
        }
        if(![...select.options].some(option=>option.value===wikiChestRewardFilter.slot))
         wikiChestRewardFilter.slot='all';
        select.value=wikiChestRewardFilter.slot;
        select.onchange=()=>{
         wikiChestRewardFilter.position=null;
         wikiChestRewardFilter.soul='all';
         wikiChestRewardFilter.type='equipment';
         wikiChestRewardFilter.slot=select.value;
         typeFilter.value='equipment';
         applyRewardFilter();
        };
        wrapper.append(slotHeading,select);
        return wrapper;
       })():null;
       const count=h('small',{class:'wiki-chest-filter-count',role:'status',
       'aria-live':'polite'});
      const empty=chestBind(h('p',{class:'wiki-chest-filter-empty muted',hidden:true}),
       'filterEmpty');
      // When arriving via an item's acquisition source, disclose which
      // item is focused and make it possible to see the entire chest again.
      const sourceFocus=h('small',{class:'wiki-chest-source-focus',hidden:true});
      const resetFilters=h('button',{
       type:'button',class:'wiki-chest-filter-reset',hidden:true,
       text:wt('Сбросить фильтры','Reset filters'),onclick:()=>{
        wikiChestRewardFilter={id:String(id),type:'all',slot:'all',
         soul:'all',plus:'all',quantity:'all',item:'all',chance:'all',
         sort:wikiChestRewardFilter.sort||'chance-desc'};
        typeFilter.value='all';
        for(const row of filterSelectors)
         row.querySelector('select').value='all';
        if(slotFilter)slotFilter.querySelector('select').value='all';
        if(rewardSearch)rewardSearch.value='';
        applyRewardFilter();
        // The Reset button hides itself; keep keyboard focus inside filters.
        (rewardSearch||typeFilter).focus({preventScroll:true});
       }});
      const toolbar=chestBind(h('div',{class:'wiki-chest-reward-filters',
       role:'group'},[typeFilter,...(rewardSearch?[rewardSearch]:[]),
        ...(slotFilter?[slotFilter]:[]),...filterSelectors,
        ...(sortSelector?[sortSelector]:[]),count,sourceFocus,resetFilters]),
       'filterToolbar','aria-label');
      gallery.before(toolbar);gallery.after(empty);
      // Native <option> captions cannot contain an inline pencil. The
      // existing compact editor is owner-only and collapsed by default.
      // Its stable RU/EN keys change labels only, never filtering IDs,
      // source odds, live reward counts or players' item descriptions.
      if(adminEditing&&adminToken){
       const categoryCopy=ownerInterfaceEditor('wiki.chest.category',
        categories,'Названия категорий наград','Reward category labels');
       const slotCopy=facets.types.equipment?ownerInterfaceEditor(
        'wiki.chest.slot',
        [['all','Вся экипировка','All equipment'],...slotLabels],
        'Названия типов экипировки','Equipment slot labels'):null;
       toolbar.after(...[categoryCopy,slotCopy].filter(Boolean));
      }
      const socketGroups=!adminEditing?
       chestPresentation.rewardSocketGroups(groups):[];
      // Source socket variants stay separately addressable by exact row.
      // Their compact read-only summary needs no extra expansion controls.
      const applyRewardFilter=()=>{
       const type=wikiChestRewardFilter.type,slot=wikiChestRewardFilter.slot;
       const soul=wikiChestRewardFilter.soul,plus=wikiChestRewardFilter.plus;
       const quantity=wikiChestRewardFilter.quantity||'all';
       const chance=wikiChestRewardFilter.chance||'all';
       const item=wikiChestRewardFilter.item||'all';
       const position=wikiChestRewardFilter.position??null;
       const searchQuery=String(wikiChestRewardFilter.query||'').trim();
       // Compiled once per user interaction, not once per reward card.
       const exactItemId=/^[1-9][0-9]*$/.test(searchQuery)?searchQuery:null;
       const nameMatches=exactItemId===null?
        window.PandoraSearchField.compile(searchQuery):null;
       const unfiltered=type==='all'&&slot==='all'&&soul==='all'&&
        plus==='all'&&quantity==='all'&&item==='all'&&
        chance==='all'&&position===null&&searchQuery==='';
       gallery.dataset.filtered=unfiltered?'false':'true';
       resetFilters.hidden=unfiltered;
       sourceFocus.hidden=item==='all';
       if(item!=='all')sourceFocus.textContent=
        wt('Из карточки предмета: ','From item card: ')+dataName('item',item);
       // One predicate drives actual visibility and prospective choice
       // counts. A candidate choice replaces only ITS OWN selected facet.
       const matching=(card,overrideField=null,overrideValue=null)=>{
        const selected=(field,current)=>overrideField===field?overrideValue:current;
        return chestPresentation.rewardMatches({
         type:card.dataset.rewardType,slot:card.dataset.rewardSlot||null
        },selected('type',type),selected('slot',slot))&&
         chestPresentation.rewardVariantMatches({
          soul:card.dataset.rewardSoul,plus:card.dataset.rewardPlus
         },selected('soul',soul),selected('plus',plus))&&
         chestPresentation.rewardQuantityMatches(
          card.dataset.rewardQuantity,selected('quantity',quantity))&&
         chestPresentation.rewardChanceMatches(
          card.dataset.rewardChance,selected('chance',chance))&&
         (item==='all'||card.dataset.rewardItem===item)&&
         // A manual facet selection removes source-row focus. Counts
         // predict that action, retaining only the focused item ID.
         (position===null||overrideField!==null||
          card.dataset.sourcePosition===position)&&
         (exactItemId===null?nameMatches(card.dataset.rewardSearch||''):
          card.dataset.rewardItem===exactItemId);
       };
       const rewardCards=[...gallery.querySelectorAll('.wiki-chest-reward')];
       let shown=0;
       // The original rows are untouched: sorting, exact acquisition links
       // and per-source filtering all remain independent of visual grouping.
       for(const card of rewardCards){
        card.classList.remove('is-socket-collapsed');
        card.querySelector('.wiki-chest-socket-summary')?.remove();
        const slots=card.querySelector('.wiki-reward-socket-count');
        if(slots)slots.hidden=false;
        const percent=card.querySelector('.wiki-reward-percent');
        if(percent)percent.hidden=false;
        const visible=matching(card);
        card.hidden=!visible;if(visible)shown++;
       }
       // An exact source row is not a grouped summary; show the original.
       
       if(position===null&&socketGroups.length){
        const byPosition=new Map(rewardCards.map(card=>
         [card.dataset.sourcePosition,card]));
        const visualOrder=new Map(rewardCards.map((card,index)=>[card,index]));
        for(const group of socketGroups){
         // A collapsed slot summary must not make its individual source
         // variants unreachable. Source positions survive locale and sort.
         const candidates=group.entries.map(entry=>
          ({entry,card:byPosition.get(entry.position)}))
          .filter(row=>row.card&&!row.card.hidden);
         if(candidates.length<2)continue;
         
         const primary=[...candidates].sort((a,b)=>
          visualOrder.get(a.card)-visualOrder.get(b.card))[0].card;
         const ordered=[...candidates].sort((a,b)=>a.entry.slots-b.entry.slots);
         const numbers=ordered.map(row=>row.entry.slots);
         const consecutive=numbers.every((n,i)=>i===0||n===numbers[i-1]+1);
         const slotRange=consecutive?numbers[0]+'–'+numbers.at(-1):
          numbers.join(', ');
         for(const row of candidates)
          if(row.card!==primary)row.card.classList.add('is-socket-collapsed');
         const individualChance=entry=>{
          const count=entry.slots;
          const slotName=lang==='en'?(count===1?'slot':'slots'):
           count===1?'слот':count<=4?'слота':'слотов';
          return count+' '+slotName+' — '+
           chestPresentation.chance(entry.percent,lang);
         };
         const summary=h('div',{class:'wiki-chest-socket-summary',role:'note'},[
          chestBind(h('strong'),'soulSlotsPrefix','text',slotRange),
          ...ordered.map(row=>h('small',{text:individualChance(row.entry)}))
         ]);
         const primarySlots=primary.querySelector('.wiki-reward-socket-count');
         if(primarySlots)primarySlots.hidden=true;
         const primaryPercent=primary.querySelector('.wiki-reward-percent');
         if(primaryPercent)primaryPercent.hidden=true;
         primary.querySelector('.wiki-chest-reward-main')?.append(summary);
        }
       }
       // Source variants remain individually indexed; group them visually without extra controls.
       const shownCards=rewardCards.filter(card=>!card.hidden&&
        !card.classList.contains('is-socket-collapsed')).length;
       // Only source-generated numeric options are updated. The owner
       // D1-editable category and slot labels remain untouched. Disabled
       // or removed zero-count options would conceal valid exploration.
       for(const [field,selector] of [
        ['soul','.wiki-chest-variant-soul'],
        ['plus','.wiki-chest-variant-plus'],
        ['quantity','.wiki-chest-quantity-select'],
        ['chance','.wiki-chest-chance-select']
       ]){
        const select=toolbar.querySelector(selector);
        if(!select)continue;
        for(const option of select.options){
         const caption=option.dataset.baseLabel||
          option.textContent.replace(/ · [0-9]+$/,'');
         option.dataset.baseLabel=caption;
         let prospective=0;
         for(const card of rewardCards)
          if(matching(card,field,option.value))prospective++;
         option.textContent=caption+' · '+prospective;
        }
       }
       for(const section of gallery.querySelectorAll('.wiki-chest-group')){
        const groupCards=[...section.querySelectorAll('.wiki-chest-reward')];
        const visible=groupCards.filter(card=>!card.hidden).length;
        section.hidden=visible===0;
        const groupCount=section.querySelector('.wiki-chest-group-count');
        if(groupCount){
         if(unfiltered){
          const key=groupCount.dataset.chestCountKey;
          if(key)chestBind(groupCount,key,'text',
           groupCount.dataset.chestCountSuffix||'');
          else{
           // Guaranteed 100% is game data, not an editable caption. A prior
           // filtered groupShowing binding must not overwrite it on D1 save.
           groupCount.removeAttribute('data-owner-interface-bindings');
           groupCount.textContent='100%';
          }
         }else chestBind(groupCount,'groupShowing','text',
          visible+' / '+groupCards.length);
        }
       }
       const visibleCertain=[...certainItems.querySelectorAll('.wiki-chest-reward')]
        .filter(card=>!card.hidden).length;
       certainBoard.hidden=visibleCertain===0;
       const certainBadge=certainBoard.querySelector('.wiki-chest-collection-head small');
       if(certainBadge)chestBind(certainBadge,'rewardsPrefix','text',
        String(visibleCertain));
       const cardsSuffix=shownCards===shown?'':wt(
        ' · Карточек: ',' · Cards: ')+shownCards;
       chestBind(count,'showing','text',shown+' / '+facets.total+cardsSuffix);
       empty.hidden=shown!==0;
      };
      typeFilter.onchange=()=>{
       wikiChestRewardFilter.position=null;
       wikiChestRewardFilter.soul='all';
       wikiChestRewardFilter.type=typeFilter.value;
       wikiChestRewardFilter.slot='all';
       if(slotFilter)slotFilter.querySelector('select').value='all';
       applyRewardFilter();
      };
      applyRewardFilter();
      // RU startup may show the chest before the strictly snapshot-verified
      // English catalog finishes its nonblocking prefetch. Once it arrives,
      // upgrade the SAME existing reward cards' search terms in place. Do
      // not recreate the search input, lose a typed query or fire owner blur.
      if(rewardSearch&&!officialEnglish){
       void ensureEnglishCatalog({persistReconciled:false}).then(english=>{
        if(!english||!rewardSearch.isConnected)return;
        searchCache.clear();
        for(const rewardCard of gallery.querySelectorAll('.wiki-chest-reward')){
         const rewardId=rewardCard.dataset.rewardItem;
         if(rewardId)rewardCard.dataset.rewardSearch=
          rewardId+' '+searchTerms('item',rewardId);
        }
        applyRewardFilter();
       }).catch(error=>console.info('Chest reward EN search deferred',error.message));
      }
     }
    }
    if(adminEditing&&adminToken)detail.append(chestBind(h('button',{type:'button',
     class:'wiki-owner-plus wiki-add-source',
     onclick:()=>wikiItemChoice(detail,itemId=>{
      const row={i:itemId,n:1,p:null};
       if(!groups.length)return changeChest([[row]]);
       if(groups[0].length>=100)throw Error('Первый розыгрыш заполнен');
       return changeChest(groups.map((group,index)=>index===0?[...group,row]:group));
     })}),'addItem'));
  }
  if(detailOnly)detail.scrollTop=previousDetailScroll;
 };
 wikiRenderSelected=({revealSelection=false}={})=>{
  if(!currentView()||!layout.isConnected||!wikiIndex)return;
  if(wikiSearchTimer!==null){
   clearTimeout(wikiSearchTimer);wikiSearchTimer=null;
   draw(false,revealSelection);return;
  }
  const present=[...browse.querySelectorAll('[data-wiki-record]')].some(
   row=>row.getAttribute('data-wiki-record')===wikiSelection.id);
  draw(present,revealSelection);
 };
 // Optional real UI timings in the administrator's OWN browser:
 // no local checkout, Node.js, saved-build changes or D1 writes required.
 if(adminEditing&&adminToken&&['item','monster','soul'].includes(wikiSelection.type)){
  const speed=h('button',{type:'button',class:'wiki-speed-check',
   text:wt('Проверить скорость этого списка','Measure list speed on this device')});
  const measured=h('output',{class:'wiki-speed-result',role:'status'});
  speed.onclick=async()=>{
   if(!root.isConnected||!wikiIndex||!browse.isConnected)return;
   if(wikiSearch.trim()||wikiSelection.id!==null){
    measured.textContent=wt('Сначала открой список без поиска и выбранной карточки.',
      'Open the list without searching or a selected record first.');
    return;
   }
   const oldShown=wikiShown,oldScroll=browse.scrollTop,oldValue=search.value;
   const expand=[],queries=[],scroll=[];
   speed.disabled=true;
   measured.textContent=wt('Измеряю на этом устройстве…','Measuring on this device…');
   const median=values=>{
    if(!values.length)return null;
    const sorted=values.slice().sort((a,b)=>a-b);
    return sorted[Math.floor(sorted.length/2)];
   };
   const measureSearch=term=>new Promise((resolve,reject)=>{
    let complete=false;
    const started=performance.now();
    const finish=error=>{
     if(complete)return;complete=true;clearTimeout(timer);observer.disconnect();
     if(error)reject(error);else resolve(performance.now()-started);
    };
    const observer=new MutationObserver(()=>{
     const count=browse.querySelectorAll('[data-wiki-record]').length;
     if(term?count===0:count>0)finish();
    });
    observer.observe(browse,{subtree:true,childList:true});
    const timer=setTimeout(()=>finish(Error('Search did not finish')),3000);
    if(globalThis.PandoraNonCredentialGuard?.emitInput)
     globalThis.PandoraNonCredentialGuard.emitInput(search,term);
    else{search.value=term;search.dispatchEvent(new Event('input',{bubbles:true}))}
   });
   try{
    wikiShown=100;draw();
    let count=browse.querySelectorAll('[data-wiki-record]').length;
    for(let i=0;i<5;i++){
     const more=browse.querySelector('.wiki-more');if(!more)break;
     const start=performance.now();more.click();
     expand.push(performance.now()-start);
     count=Math.max(count,browse.querySelectorAll('[data-wiki-record]').length);
    }
    if(browse.scrollHeight>browse.clientHeight){
     const start=performance.now();
     browse.scrollTop=browse.scrollHeight;
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     scroll.push(performance.now()-start);
    }
    for(let i=0;i<2;i++){
     await measureSearch('unlikely-benchmark-result-'+i);
     queries.push(await measureSearch(''));
    }
    const ms=value=>value===null?'—':value.toFixed(1)+' мс';
    measured.textContent=wt('Проверено ','Measured ')+count+
     wt(' записей · развёртывание ',' records · expansion ')+ms(median(expand))+
     wt(' · поиск ',' · search ')+ms(median(queries))+
     wt(' · прокрутка ',' · scroll ')+ms(median(scroll))+
     wt('. Поиск включает задержку ввода 100 мс; это замер браузера на твоём устройстве.',
       '. Search includes a 100 ms input debounce; timed in your own browser.');
   }catch(error){
    measured.textContent=wt('Замер не завершился: ','Benchmark could not finish: ')+error.message;
   }finally{
    if(wikiSearchTimer!==null)clearTimeout(wikiSearchTimer);
    wikiSearchTimer=null;
    search.value=oldValue;globalThis.PandoraNonCredentialGuard?.sync(search);
    wikiSearch=oldValue;wikiShown=oldShown;
    if(root.isConnected&&wikiIndex)draw();
    browse.scrollTop=oldScroll;
    speed.disabled=false;
   }
  };
  ownerToolsBody.append(h('div',{class:'wiki-speed-tools'},[speed,measured]));
 }
 search.addEventListener('input',()=>{
  wikiSearch=search.value;wikiShown=100;
  wikiSelection={...wikiSelection,id:null,highlight:null};
  browse.scrollTop=0;
  if(wikiSearchTimer!==null)clearTimeout(wikiSearchTimer);
  wikiSearchTimer=setTimeout(()=>{
   wikiSearchTimer=null;
   if(root.isConnected&&activeTab==='wiki'&&wikiIndex)draw();
  },100);
 });
 if(wikiIndex)draw();
 else{
  browse.append(h('p',{class:'muted',text:wt('Загружаю записи…','Loading entries…')}));
  // A stale load can settle after invalidateWikiCatalog() reset wikiIndex.
  // Retry the CURRENT loader before drawing; a successful stale Promise is
  // not proof that this mounted view still has a usable catalog index.
  const drawWhenCurrent=async()=>{
   for(let attempt=0;attempt<3;attempt++){
    const index=await loadWiki();
    if(!currentView()||!layout.isConnected)return;
    if(index&&index===wikiIndex){draw();return;}
   }
   throw Error('WIKI_INDEX_STALE');
  };
  const wikiRetryLoading=()=>h('p',{class:'muted',
   text:wt('Загружаю записи…','Loading entries…')});
  const showWikiLoadError=e=>{
   if(!currentView()||!layout.isConnected)return;
   setWikiView('error');
   browse.replaceChildren();
   const details=e?.message==='WIKI_INDEX_STALE'?
    wt('Не удалось получить актуальный индекс Энциклопедии',
     'Could not load a current Encyclopedia index'):String(e?.message||e);
   const note=h('p',{class:'item-incompatible',
    text:wt('Данные вики недоступны: ','Encyclopedia unavailable: ')+details});
   const retry=h('button',{type:'button',class:'button-action',
    text:wt('Повторить загрузку','Retry loading')});
   retry.onclick=()=>{
    retry.disabled=true;
    setWikiView('loading');
    browse.replaceChildren(wikiRetryLoading());
    detail.replaceChildren();
    // Always use the same verified source loader; no archive or stale
    // snapshot fallback is allowed when a player manually retries.
    void drawWhenCurrent().catch(showWikiLoadError);
   };
   detail.replaceChildren(note,retry);
  };
  // Preserve a failed parallel source read as a visible explicit Retry
  // instead of silently issuing another D1 request while mounting the view.
  if(initialSourceError)showWikiLoadError(initialSourceError);
  else void drawWhenCurrent().catch(showWikiLoadError);
 }
}

// Stable author-copy keys are separate from player-authored profile values.
// Only labels and help text are editable; typed names/bios and saved build
// properties never enter the D1 editorial namespace.
// The static RU/EN text already editable under profile.* owner CAS.
// No hero names, guild/nation/rank values, stats or saved biography are copy.
const profileAuthorialCopy=Object.freeze({
 'field-name':['Имя героя','Hero name'],
 'field-guild':['Гильдия','Guild'],
 'field-nation':['Нация','Nation'],
 'field-rank':['Ранг','Rank'],
 'bio-label':['О себе','About'],
 'bio-placeholder':['Описание героя — сохраняется в билде',
  'Hero bio — saved with the build'],
 'profile-notes':[
  'Поля профиля — пользовательские заметки в билде. Нация, честь и ранг не сверяются с игровым сервером и не участвуют в расчётах.',
  'Profile fields are notes saved with the build. Nation, honor and rank are not verified against the game server and do not affect calculations.'
 ],
 'overview-race':['Раса','Race'],
 'overview-class':['Профессия','Class'],
 'overview-level':['Уровень','Level'],
 'racial-heading':['Расовая пассивка — выбери одну из трёх',
  'Racial passive — choose one'],
 'overview-help':['Развивай умения в «Пути героя», а характеристики — в «Происхождении».',
  'Train skills in Hero Path and allocate attributes in Origin.'],
 'tab-character':['Персонаж','Character'],
 'tab-profile':['Профиль','Profile'],
 'action-hero-path':['⚔ Путь героя · умения','⚔ Hero Path · skills'],
 'action-attributes':['✥ Базовые характеристики','✥ Base attributes'],
 'action-edit-profile':['✎ Изменить профиль','✎ Edit profile'],
 // Source-authored words only: race/class/skill names, numeric level and
 // a player's own biography never enter owner D1 copy.
 'portrait-race-prefix':['Облик расы','Race appearance:'],
 'portrait-race-missing':['Раса не выбрана','Race not selected'],
 'hero-unnamed':['Без имени','Unnamed hero'],
 'class-missing':['Профессия не выбрана','Class not selected'],
 'level-suffix':['ур.','lvl.'],
 'overview-missing':['Не выбрана','Not selected'],
 'passive-loading':['Загружаю расовые способности…','Loading racial abilities…'],
 'passive-choose-race':['Выберите расу','Choose a race'],
 'passive-no-description':['Описание отсутствует','No description'],
 'passive-selected':['✓ Выбрано','✓ Selected'],
 'passive-select':['Выбрать','Select'],
 'panel-accessibility':['Окно персонажа','Character panel']
});
const profileDynamicKeys=Object.freeze([
 'portrait-race-prefix','portrait-race-missing','hero-unnamed',
 'class-missing','level-suffix','overview-missing','passive-loading',
 'passive-choose-race','passive-no-description','passive-selected',
 'passive-select','panel-accessibility'
]);
function profileDynamicText(key){
 if(!profileDynamicKeys.includes(key))throw Error('Unreviewed profile copy identity');
 const [ru,en]=profileAuthorialCopy[key];
 return ownerCopy('profile',key,ru,en);
}
function profileCopyLabel(key,ru,en,{as='span',forId=null,action=false}={}){
 const authored=profileAuthorialCopy[key];
 if(authored)[ru,en]=authored;
 const label=ownerCopy('profile',key,ru,en);
 const node=h(as,{text:label,class:'ps-profile-copy',
  'data-profile-copy-key':key,'data-profile-copy-ru':ru,
  'data-profile-copy-en':en,...(forId?{for:forId}:{})});
 if(!adminEditing||!adminToken)return node;
 node.classList.add('origin-copy-editable');
 const edit=event=>{
  event.preventDefault();event.stopPropagation();
  if(node.querySelector('.wiki-inline-input'))return;
  // Keep the language of the draft, not the language at asynchronous blur.
  // Only authored profile labels live in D1; user-written fields are untouched.
  const editLang=lang;
  editWikiValue(node,ownerCopy('profile',key,ru,en),{
   type:'text',
   onCommit:next=>saveGuidePatch('book.'+ownerCopyKey('profile',key),{[editLang]:next}),
   // The shared refresh handles Esc, newer locale and input aria/placeholder;
   // no label pencil, profile redraw or player-field remount is necessary.
   onFinished:()=>refreshVisibleProfileCopy()
  });
 };
 node.addEventListener('dblclick',edit);
 bindOwnerTouchCaption(node,edit,{interactive:action||as==='label'});
 // A button caption must not be another tab stop inside the real button.
 // F2 on the parent opens editing, while Enter still triggers the action.
 if(!action)node.tabIndex=0;
 const canUseEnter=as!=='label'&&!action;
 if(!action)node.setAttribute('aria-keyshortcuts',canUseEnter?'F2 Enter':'F2');
 node.addEventListener('keydown',event=>{
  if(event.target!==node)return; // Do not reopen from a nested editor.
  if(event.key==='F2'||(canUseEnter&&event.key==='Enter'))edit(event);
 });
 return node;
}
// A pure fallback has an original owner-editable caption; canonical player
// and game text has NO owner-copy identity and must never get a CAS editor.
function profileTextOrCopy(key,source,as='span'){
 return source?h(as,{text:source}):
  profileCopyLabel(key,...profileAuthorialCopy[key],{as});
}
function profileCopyNote(key,ru,en){
 const note=h('p',{class:'muted'});
 note.append(profileCopyLabel(key,ru,en));return note;
}
function renderProfile(root){
 const tr=(ru,en)=>lang==='en'?en:ru;
 const raceName=races[state.race]?.[lang==='en'?1:0]||races[state.race]?.[0]||'';
 const profile=state.profile&&typeof state.profile==="object"?state.profile:{};
 const view=h("div",{class:"ps-profile-grid"});
 const left=h("section",{class:"ps-profile-art"});
 // Source race, profession, player name and level are separate DOM nodes.
 // Only the authored level suffix or a genuine missing-value fallback
 // becomes a direct inline owner caption; no string of game data is editable.
 const summary=h('small',{'data-profile-live':'hero-summary'},[
  profileTextOrCopy('portrait-race-missing',raceName),
  h('span',{text:' · '}),
  profileTextOrCopy('class-missing',jobs[state.job]||''),
  h('span',{text:' · '}),
  h('span',{'data-profile-live':'hero-level-number',text:String(state.level)}),
  h('span',{text:' '}),
  profileCopyLabel('level-suffix',...profileAuthorialCopy['level-suffix'])
 ]);
 left.append(
  h("img",{src:raceSource(state.race,state.gender),
   alt:profileDynamicText('portrait-race-prefix')+' '+
    (raceName||profileDynamicText('portrait-race-missing')),
   'data-profile-live':'portrait-art'}),
  profileTextOrCopy('hero-unnamed',state.name,'strong'),
  summary
 );
 const right=h("section",{class:"ps-profile-info"});
 const fields=[
 ["name",...profileAuthorialCopy['field-name'],state.name||"",64],
 ["guild",...profileAuthorialCopy['field-guild'],profile.guild||"",80],
 ["nation",...profileAuthorialCopy['field-nation'],profile.nation||"",80],
 ["rank",...profileAuthorialCopy['field-rank'],profile.rank||"",80]
];
 for(const [key,ru,en,value,max]of fields){
   const label=ownerCopy('profile','field-'+key,ru,en);
   const inputId='ps-profile-field-'+key;
   const row=h('div',{class:'ps-profile-row'});
   const input=h("input",{id:inputId,type:"text",maxLength:String(max),value,
    "aria-label":label,placeholder:label});
   input.addEventListener("input",()=>{
    if(key==="name"){state.name=input.value}
    else{state.profile??={};state.profile[key]=input.value}
    persist();
   });
   row.append(profileCopyLabel('field-'+key,ru,en,{as:'label',forId:inputId}),input);
   right.append(row);
 }
 const bio=h("div",{class:"ps-profile-row ps-profile-bio"});
 const descriptionId='ps-profile-description';
 const description=h("textarea",{id:descriptionId,rows:"5",maxLength:"500",
  placeholder:ownerCopy('profile','bio-placeholder',
   ...profileAuthorialCopy['bio-placeholder']),
  "aria-label":ownerCopy('profile','bio-label',...profileAuthorialCopy['bio-label'])});
 description.value=typeof profile.about==="string"?profile.about:"";
 description.addEventListener("input",()=>{state.profile??={};state.profile.about=description.value;persist()});
 bio.append(profileCopyLabel('bio-label',...profileAuthorialCopy['bio-label'],
  {as:'label',forId:descriptionId}),description);right.append(bio);
 // The placeholder is an accessible input attribute, never a text node.
 if(adminEditing&&adminToken){
  const placeholder=profileCopyLabel('bio-placeholder',...profileAuthorialCopy['bio-placeholder']);
  const help=h('div',{class:'ps-profile-placeholder-editor'},[placeholder]);
  right.append(help);
 }
 right.append(profileCopyNote('profile-notes',...profileAuthorialCopy['profile-notes']));
 view.append(left,right);root.append(view);
}
function renderCharacter(root){
 const tr=(ru,en)=>lang==='en'?en:ru;
 if(characterPanelTab!=='profile')characterPanelTab='character';
 const tabs=h("div",{class:"ps-character-tabs",role:"tablist",
  "aria-label":profileDynamicText('panel-accessibility')});
 const selection=[['character','tab-character'],['profile','tab-profile']];
 const authoredAction=(key,activate,{tab=false,selected=false}={})=>{
  const caption=profileCopyLabel(key,...profileAuthorialCopy[key],{action:true});
  const button=h('button',{
   ...(tab?{role:'tab','aria-selected':String(selected)}:{}),
   class:tab?(selected?'chosen':''):'button-action',
   onclick:activate
  },[caption]);
  if(adminEditing&&adminToken){
   ownerCaptionActionGuard(button,caption);
   button.setAttribute('aria-keyshortcuts','F2');
   button.addEventListener('keydown',event=>{
    if(event.key!=='F2'||event.target!==button)return;
    event.preventDefault();event.stopPropagation();
    caption.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
   });
  }
  return button;
 };
 for(const [key,copyKey] of selection)
  tabs.append(authoredAction(copyKey,()=>{characterPanelTab=key;renderDetails()},
   {tab:true,selected:characterPanelTab===key}));
 root.append(tabs);
 const body=h("section",{class:"ps-character-body"});
 if(characterPanelTab==="profile")renderProfile(body);
 else{
  const cards=h("div",{class:"ps-overview-grid"});
  cards.append(
   h('div',{class:'ps-overview-card'},[
    profileCopyLabel('overview-race',...profileAuthorialCopy['overview-race']),
    profileTextOrCopy('overview-missing',races[state.race]?.[lang==='en'?1:0],'strong')]),
   h('div',{class:'ps-overview-card'},[
    profileCopyLabel('overview-class',...profileAuthorialCopy['overview-class']),
    profileTextOrCopy('overview-missing',jobs[state.job]||'','strong')]),
   h('div',{class:'ps-overview-card'},[
    profileCopyLabel('overview-level',...profileAuthorialCopy['overview-level']),
    h('strong',{text:String(state.level)})]));
  body.append(cards);
  const racialTitle=h('div',{class:'subhead'});
  racialTitle.append(h('span',{text:'✦'}),profileCopyLabel('racial-heading',...profileAuthorialCopy['racial-heading']));
  const passivePicker=h('div',{class:'race-passive-picker'});
  const passives=window.PandoraGameNavigation.racePassiveIds(catalog.racialPassives,state.race);
  if(!passives.length){
   const key=Number.isInteger(state.race)?'passive-loading':'passive-choose-race';
   passivePicker.append(h('p',{class:'muted'},[
    profileCopyLabel(key,...profileAuthorialCopy[key])
   ]));
  }
  for(const id of passives){
    const skill=catalog.skills?.[id],selected=String(state.racialPassiveId)===String(id);
    if(!skill)continue;
    const button=h('button',{class:'race-passive-choice'+(selected?' selected':''),'aria-pressed':String(selected),
      onclick:()=>{state.racialPassiveId=id;persist();renderOriginPassives();
       renderOriginVitals();renderDetails()}});
    const src=skillIcon('race',id,skill);
    const image=src?h('img',{src,alt:'',loading:'lazy'}):
     h('span',{text:'✦',class:'skill-fallback'});
    if(src)image.onerror=()=>image.replaceWith(h('span',{text:'✦',class:'skill-fallback'}));
    button.append(image,h('strong',{text:skill.name}),
     h('span',{...(!skill.desc?{'data-profile-live':'passive-no-description'}:{}),
      text:skill.desc||profileDynamicText('passive-no-description')}),
     h('small',{'data-profile-live':'passive-choice',
      'data-profile-selected':String(selected),
      text:profileDynamicText(selected?'passive-selected':'passive-select')}));

    passivePicker.append(button);
  }
  body.append(racialTitle,passivePicker);
  body.append(profileCopyNote('overview-help',...profileAuthorialCopy['overview-help']));
  const jump=h("div",{class:"ps-overview-actions"});
  jump.append(authoredAction('action-hero-path',()=>{
   closeWorkbench();heroPathPage='skills';renderPathPages();saveView();
   $('pathSkillsTab')?.focus({preventScroll:true});
  }));
  jump.append(authoredAction('action-attributes',()=>{
   closeWorkbench();originActive='stats';renderOriginTabs();saveView();
  }));
  jump.append(authoredAction('action-edit-profile',()=>{
   characterPanelTab='profile';renderDetails();
  }));
  body.append(jump);
 }
 root.append(body);
 // One compact owner-only list for non-visible and rare status strings.
 // Ordinary visible captions keep their original direct text editing.
 if(adminEditing&&adminToken){
  const editor=ownerInterfaceEditor('profile',
   profileDynamicKeys.filter(key=>key!=='level-suffix')
    .map(key=>[key,...profileAuthorialCopy[key]]),
   'Динамические подписи персонажа','Character state and accessibility copy');
  if(editor){editor.id='ownerProfileDynamicCopy';root.append(editor)}
 }
}
// Legacy duplicate skill editor retired; all changes happen in the live Hero Path.
function renderSkills(root){
 root.append(h('p',{class:'muted',text:lang==='en'?
  'View skills and their requirements in Hero Path.':
  'Просматривайте умения и требования в «Пути героя».'}));
 root.append(h('button',{class:'button-action',
  text:lang==='en'?'Open skills':'Открыть умения',onclick:()=>{
   closeWorkbench();heroPathPage='skills';renderPathPages();saveView();
 }}));
}
function itemName(r){return window.PandoraItemPresentation.displayName(
 r,lang==='en'?'Unnamed item':'Предмет без названия',lang)}
function renderStats(root){
 const tr=(ru,en)=>lang==='en'?en:ru;
 const statName=i=>lang==='en'?ORIGIN_STAT_LABELS[i].nameEn:ORIGIN_STAT_LABELS[i].name;
 const icons=['♥','⚔','➶','✥','✦','❂'];
 const overview=h('div',{class:'stat-editor-overview'}),
  header=h('h3',{text:tr('Характеристики','Attributes')});
 const points=h('div',{class:'stat-total'},[
  h('strong',{text:'—'}),h('span',{text:tr('Свободные очки','Available points')})
 ]);
 overview.append(header,points);root.append(overview);
 const grid=h('div',{class:'stat-grid'}),controls=[];
 function refresh(){
  const s=attributeSnapshot();
  points.querySelector('strong').textContent=s?String(s.remaining):'—';
  points.querySelector('span').textContent=s?tr('Свободно из ','Available out of ')+s.total:
   tr('Свободные очки','Available points');
  overview.classList.toggle('over-budget',!!s?.overBudget);
  const estimate=previewBaseStats();
  for(const v of controls){
   const invested=window.PandoraOSCalculator.statAllocationValue(state.stats?.[STATS[v.i]]),base=s?.base[v.i];
   v.note.textContent=base===undefined?'':tr('База ','Base ')+base+' + '+invested;
   const code=ORIGIN_STAT_LABELS[v.i].code;
   v.total.textContent=base===undefined?'—':String(estimate?.stats?.[code]??(base+invested));
   v.range.value=String(base===undefined?0:base+invested);v.exact.value=base===undefined?'':String(base+invested);
   globalThis.PandoraNonCredentialGuard?.sync(v.exact);
   v.range.min=String(base??0);v.exact.min=String(base??0);
   v.range.max=String(s?.max[v.i]??99);v.exact.max=String(s?.max[v.i]??99);
   v.fill.style.width=s&&s.max[v.i]>0?Math.min(100,(base+invested)/s.max[v.i]*100)+'%':'0%';
   v.minus.disabled=!s||invested===0;
   v.plus.disabled=!window.PandoraAttributeProgression.allowed(s,v.i,invested+1);
   v.range.disabled=!s;v.exact.disabled=!s;
   v.plus.setAttribute('aria-label',tr('Увеличить ','Increase ')+statName(v.i)+tr('. Стоимость: ','. Cost: ')+(window.PandoraAttributeProgression.nextCost(s,v.i)??tr('максимум','maximum')));
  }
 }
 ORIGIN_STAT_LABELS.forEach((info,i)=>{
  const s=attributeSnapshot(),card=h('section',{class:'stat-card stat-visual-editor'});
  const head=h('div',{class:'stat-visual-head'},[
   h('span',{class:'stat-emblem',text:icons[i]}),
   h('h3',{text:statName(i)}),h('span',{class:'stat-visual-cap',text:s?tr('Макс. ','Max ')+s.max[i]:''})
  ]);
  const note=h('span',{class:'stat-base-note',text:''}),total=h('strong',{class:'stat-visual-value',text:'—'});
  const bar=h('div',{class:'stat-visual-progress'}),fill=h('div',{class:'stat-visual-fill'});
  bar.append(fill);
  const range=h('input',{type:'range',min:'0',max:'99',step:'1',value:'0',
   'aria-label':statName(i)+tr(' — вложено',' — invested')});
  const exact=h('input',{type:'number',min:'0',max:'99',step:'1',value:'0',
   'aria-label':tr('Точное значение ','Exact value ')+statName(i)});
  const change=value=>{
   const snap=attributeSnapshot(),absolute=window.PandoraAttributeProgression.resolveAbsolute(snap,i,value);
   if(absolute===null||!setAttributePoints(i,absolute-snap.base[i])){refresh();return}
   refresh();renderOriginStats();
  };
  const minus=h('button',{type:'button',class:'stat-step-decrement',text:'−'});
  const plus=h('button',{type:'button',class:'stat-step-increment',text:'+'});
  bindHoldStep(minus,()=>change((attributeSnapshot()?.values[i]??0)-1));
  bindHoldStep(plus,()=>change((attributeSnapshot()?.values[i]??0)+1));
  range.addEventListener('input',()=>change(range.value));
  const commitExact=()=>change(exact.value);
  exact.addEventListener('change',commitExact);
  window.PandoraNumericField?.registerCommit(exact,commitExact);
  card.append(head,note,total,bar,h('div',{class:'stat-visual-controls'},[minus,range,plus,exact]));
  controls.push({i,note,total,range,exact,fill,minus,plus});grid.append(card);
 });
 root.append(grid);refresh();
}
let comparisonOpen=false;
function renderBuildComparison(host,onSelection=()=>{}){
 host.replaceChildren();
 host.className='build-compare-panel';
 host.setAttribute('data-build-compare','');
 const copy=key=>window.PandoraUILocale.text(key,lang);
 // Only the authored label changes; editor state, IDs and derived numbers
 // never become author-editable. Keep a pending inline CAS draft in the DOM.
 const syncCompareCopy=(node,key)=>{
  if(node.nextElementSibling?.classList?.contains('ui-content-edit-host'))
   return false;
  if(node.dataset.ownerCopyKey!==key)node.dataset.ownerCopyKey=key;
  ownerDockPatchText(node,copy(key));
  return true;
 };
 const header=h('div',{class:'build-compare-header'});
 const title=h('h3',{class:'build-compare-title',
  'data-owner-copy-key':'compareTitle',text:copy('compareTitle')});
 const titleGroup=h('div',{class:'build-compare-title-group'},[title]);
 const content=h('div',{class:'build-compare-content',hidden:!comparisonOpen});
 const collapse=h('button',{type:'button',class:'build-compare-expand',
  'data-owner-copy-key':comparisonOpen?'compareCollapse':'compareExpand',
  'aria-expanded':String(comparisonOpen),
  text:copy(comparisonOpen?'compareCollapse':'compareExpand'),
  onclick:()=>setComparisonExpanded(!comparisonOpen)});
 // The header action and checkbox auto-expand must use the same semantic
 // D1 caption, owner key and ARIA state, including authored RU/EN overrides.
 function setComparisonExpanded(open){
  comparisonOpen=Boolean(open);
  content.hidden=!comparisonOpen;
  collapse.setAttribute('aria-expanded',String(comparisonOpen));
  syncCompareCopy(collapse,comparisonOpen?'compareCollapse':'compareExpand');
  if(adminEditing&&adminToken)bindAccountCopyEditors(header);
 }
 const actionGroup=h('div',{class:'build-compare-action-group'},[collapse]);
 header.append(titleGroup,actionGroup);
 const controls=h('div',{class:'build-compare-controls'});
 const pick=(letter,index)=>{
  const select=h('select',{class:'build-compare-select',
   'aria-label':copy('compareBuildCaption')+' '+letter,
   'data-compare-select':letter});
  // Visible authored text is separate from the immutable A/B identifier.
  const field=h('label',{class:'build-compare-select-label'},[
   // The source-authored word and fixed A/B suffix are independent fields,
   // but form ONE grid row above the chooser rather than two stacked rows.
   h('span',{class:'build-compare-label-text'},[
    h('span',{'data-owner-copy-key':'compareBuildCaption',
     text:copy('compareBuildCaption')}),
    h('span',{'data-compare-letter':letter,text:' '+letter})]),
   select]);
  // Chromium can forward both caption clicks to the label's select. Its
  // open picker then consumes Tab instead of blurring the inline editor.
  // Keep the select, fixed letter and ordinary guest label native.
  field.addEventListener('click',event=>{
   if(adminEditing&&adminToken&&event.target.closest?.(
    '[data-owner-copy-key="compareBuildCaption"],.account-copy-edit-host'))
    event.preventDefault();
  });
  const options=()=>{
   select.replaceChildren(h('option',{value:'',
    text:copy('compareChooseSavedBuild')}));
   for(const build of builds)
    select.append(h('option',{value:build.id,text:build.name}));
   select.value=compareIds[index]||'';
  };
  select.onchange=()=>{
   const other=index===0?1:0,id=select.value;
   const next=[compareIds[0]||'',compareIds[1]||''];
   // A and B must represent two distinct saved builds.
   if(id&&next[other]===id)next[other]=next[index];
   next[index]=id;
   if(next[0]&&next[0]===next[1])next[other]='';
   compareIds=next;
   onSelection();update();
  };
  return {field,options};
 };
 const A=pick('A',0),B=pick('B',1);
 const swap=h('button',{type:'button',class:'build-compare-swap',
  text:'⇄','aria-label':copy('compareSwapAction'),
  'data-i18n-title':'compareSwapAction',
  'data-i18n-aria-label':'compareSwapAction',
  title:copy('compareSwapAction'),
  onclick:()=>{compareIds=[compareIds[1]||'',compareIds[0]||''];
   onSelection();update()}});
 controls.append(A.field,swap,B.field);
 const summaryText=h('span',{'data-owner-copy-key':'compareNeedTwo',
  text:copy('compareNeedTwo')});
 const summaryCount=h('span',{'data-compare-count':'',text:''});
 const summary=h('p',{class:'build-compare-summary',role:'status','aria-live':'polite'},
  [summaryText,summaryCount]);
 const setSummary=(key,count=null)=>{
  if(!syncCompareCopy(summaryText,key))return; // Wait for owner CAS/Undo.
  ownerDockPatchText(summaryCount,count===null?'':' '+String(count));
  if(adminEditing&&adminToken)bindAccountCopyEditors(summary);
 };
 const wrap=h('div',{class:'build-compare-table-wrap'});
 const table=h('table',{class:'build-compare-table',
  'aria-label':copy('compareTableAria')});
 const head=h('thead');
 // Two stat/A/B groups use the available drawer width without a delta column.
 head.append(h('tr',{},[
  h('th',{scope:'col','data-owner-copy-key':'compareStatColumn',
   text:copy('compareStatColumn')}),
  h('th',{scope:'col',text:'A'}),
  h('th',{scope:'col',text:'B'}),
  h('th',{scope:'col','data-owner-copy-key':'compareStatColumn',
   text:copy('compareStatColumn')}),
  h('th',{scope:'col',text:'A'}),
  h('th',{scope:'col',text:'B'})
 ]));
 const tbody=h('tbody');table.append(head,tbody);wrap.append(table);
 let deferredMetricUpdate=false;
 content.append(controls,summary,wrap);
 host.append(header,content);
 host.addEventListener('pandora:comparison-copy-finished',()=>{
  syncCompareCopy(collapse,comparisonOpen?'compareCollapse':'compareExpand');
  update();
 });
 if(adminEditing&&adminToken){
  bindAccountCopyEditors(host);
  // Dynamically mounted icon: F2 edits authorial ARIA/title, never the action.
  bindStaticUICopyEditors(host);
 }
 function update(){
  // Do not detach a saving, conflicting or unsaved owner caption draft.
  if(tbody.querySelector('[data-owner-text-field]')){
   deferredMetricUpdate=true;return;
  }
  A.options();B.options();tbody.replaceChildren();
  const [a,b]=compareIds.map(id=>builds.find(x=>x.id===id));
  if(!a||!b||a.id===b.id){
   setSummary(builds.length<2?'compareNeedTwo':'compareChooseTwo');
   wrap.hidden=true;
   return;
  }
  // Loading the validated D1 snapshot is not a broken saved build.
  if(!catalog.live||!gameTables){
   setSummary('compareAwaitData');
   wrap.hidden=true;
   return;
  }
  if(!window.PandoraBuildComparison?.calculatePair){
   // A/B is an optional account-only module. Card actions and the saved
   // library remain usable while this separate comparison model loads.
   setSummary('compareAwaitData');
   wrap.hidden=true;
   return;
  }
  if(!window.PandoraStageAttributes?.summaryRows){
   setSummary('compareAwaitData');
   wrap.hidden=true;return;
  }
  const [calcA,calcB]=window.PandoraBuildComparison.calculatePair(
   a.data,b.data,snap=>previewBaseStats(prepareSavedBuildSnapshot(snap)));
  if(!calcA||!calcB){
   setSummary('compareCalculationFailed');
   wrap.hidden=true;
   return;
  }
  // Same calculated Hero Book values as Remaked, not a second simulation.
  const rows=window.PandoraBuildComparison.compactResults(
   window.PandoraStageAttributes.summaryRows(calcA),
   window.PandoraStageAttributes.summaryRows(calcB),{lang});
  setSummary(rows.length?'compareDifferencePrefix':'compareNoDifferences',
   rows.length?rows.length:null);
  wrap.hidden=!rows.length;
  // Every metric has exactly one A/B pair, even when an odd number of
  // differences leaves the last cell group empty. Only favorable values
  // get emphasis; the two input builds and their saves stay untouched.
  const metricCells=item=>{
   if(!item)return [h('th',{scope:'row',text:''}),h('td',{}),h('td',{})];
   const id=item.key.slice('stat.'.length);
   const caption=h('th',{scope:'row','data-compare-row':item.key,
    text:ownerCopy('compare-metric',id,item.labelRu,item.labelEn)});
   if(adminEditing&&adminToken)
    ownerCopyLabel(caption,'compare-metric',id,item.labelRu,item.labelEn,{
     onFinished:()=>{
      if(deferredMetricUpdate){deferredMetricUpdate=false;update()}
     }
    });
   return [
    caption,
    h('td',{'data-compare-a':item.key,text:item.a,
     ...(item.advantage==='a'?{'data-compare-advantage':''}:{})}),
    h('td',{'data-compare-b':item.key,text:item.b,
     ...(item.advantage==='b'?{'data-compare-advantage':''}:{})})
   ];
  };
  const half=Math.ceil(rows.length/2);
  for(let i=0;i<half;i++){
   tbody.append(h('tr',{},[
    ...metricCells(rows[i]),...metricCells(rows[i+half])
   ]));
  }
 }
 update();
 return {update,expand:()=>setComparisonExpanded(true)};
}

function restoreLoadedBuildUI(){
 state.gender=window.PandoraUIPlanner.normalizeGender(races,state.race,state.gender);
 racePreviewIndex=selectedPortraitIndex(state.race,state.gender);
 selectedSkillGroup=window.PandoraGameNavigation.branchGroup(state.branch)?.id||'melee';
 selectedSkill=null;inlineBranchId=null;selectedSlot=0;selectedSocket=0;
 stageSlotPickerOpen=false;stageSlotQuery='';stageSlotShown=48;
}
// One read-only materialization contract for BOTH opening a legacy save and
// previewing it in A/B. Missing nested objects inherit the same defaults.
// Neither operation mutates the persisted record; opening still saves only
// after the player explicitly chooses a build to open.
function prepareSavedBuildSnapshot(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))
  throw TypeError('Invalid saved build');
 const draft=structuredClone(raw),base=fresh();
 const record=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 const prepared={...base,...draft,
  points:{...base.points,...record(draft.points)},
  mastery:{...base.mastery,...record(draft.mastery)},
  masteryFormat:window.PandoraSkillProgression.savedMasteryFormat(draft.masteryFormat),
  stats:draft.stats!=null&&(typeof draft.stats!=='object'||Array.isArray(draft.stats))?
   draft.stats:{...base.stats,...record(draft.stats)},
  equipment:{...base.equipment,...record(draft.equipment)},
  souls:{...base.souls,...record(draft.souls)},
  soulOwners:{...base.soulOwners,...record(draft.soulOwners)},
  socketCapacities:{...base.socketCapacities,...record(draft.socketCapacities)},
  refinements:{...base.refinements,...record(draft.refinements)},
  gems:{...base.gems,...record(draft.gems)},
  vitalsBuffs:{...base.vitalsBuffs,...record(draft.vitalsBuffs)},
  attributeBuffs:{...base.attributeBuffs,...record(draft.attributeBuffs)},
  profile:{...base.profile,...record(draft.profile)}
 };
 if(typeof catalog!=='undefined'&&catalog?.live===true&&
  catalog.equipment&&catalog.souls)
  window.PandoraEquipmentPlan.reconcileSoulOwnership(
   prepared,catalog.equipment,catalog.souls);
 return prepared;
}
// A storage-quota failure must never replace a usable local draft or
// change its active saved-build identity. Commit the draft before UI changes.
function switchActiveDraft(snapshot,id){
 const previous=state;
 state=snapshot;
 // Preserve the same gender normalization as opening a save, without
 // altering the cached historical record.
 state.gender=window.PandoraUIPlanner.normalizeGender(races,state.race,state.gender);
 if(!persist()){
  state=previous;
  showStudioToast(lang==='en'?
   'Could not open the build: this browser could not save the new draft. Free up storage and try again.':
   'Не удалось открыть билд: браузер не сохранил новый черновик. Освободи место и повтори.','error');
  return false;
 }
 selectActiveBuild(id);
 restoreLoadedBuildUI();
 return true;
}
function openSavedBuild(b){
 if(!requireBuildAccount())return false;
 // Resolve the latest snapshot, but never change the active character until
 // that saved record has been cloned and structurally prepared successfully.
 if(!b||typeof b!=='object')return false;
 const latest=builds.find(record=>record.id===b.id)||b;
 if(!latest.data||typeof latest.data!=='object'||Array.isArray(latest.data)){
  showStudioToast(lang==='en'?'This saved build cannot be opened. Its data is incomplete.':
   'Не удалось открыть билд: его сохранённые данные повреждены.','warning');
  return false;
 }
 let next;
 try{
  next=prepareSavedBuildSnapshot(latest.data);
 }catch(error){
  showStudioToast(lang==='en'?'This saved build could not be restored.':
   'Не удалось восстановить сохранённый билд.','warning');
  return false;
 }
 if(!switchActiveDraft(next,latest.id))return false;
 render();changeTab('character');
 return true;
}
function unsavedBuild(){
 const s=JSON.stringify(state);
 return s!==JSON.stringify(fresh())&&!builds.some(b=>JSON.stringify(b.data)===s);
}
function newBlankBuild(){
 if(!switchActiveDraft(fresh(),null))return false;
 originActive='race';jobPathKey=null;classTreeTouched=false;
 newBuildPromptOpen=false;newBuildDraftName=null;
 expandedClassKeys=new Set();render();renderOriginTabs();
 changeTab('character');saveView();
 return true;
}
let buildSearchQuery='',buildSortMode='saved',newBuildPromptOpen=false,newBuildDraftName=null;
let buildHintEditorExpanded=false;
// Retired legacy-import UI: old guest builds stay in their original local
// backup and cannot be migrated into an account through the player interface.
// Only the character being actively edited can continue as an unsaved draft.
// One account entry point for saved builds and incoming build links.
let returnToBuildsAfterAuth=false,pendingGuestDraft=null;
function buildSignInCard({shared=false,inDialog=false}={}){
 const locale=window.PandoraUILocale;
 const caption=key=>locale.text(key,lang);
 const leadKey=shared?'librarySharedGateLead':'libraryGuestLead';
 const titleKey=shared?'librarySharedGateTitle':'libraryGuestTitle';
 const card=h('section',{
  class:inDialog?'build-signin-gate build-signin-gate-dialog':'build-signin-gate',
  role:'note','aria-label':caption('libraryGateAria')
 });
 card.append(h('span',{class:'build-signin-emblem','aria-hidden':'true',text:'◈'}),
  h('div',{class:'build-signin-copy'},[
   ...(inDialog?[]:[h('h3',{'data-owner-copy-key':titleKey,
    text:caption(titleKey)})]),
   h('p',{'data-owner-copy-key':leadKey,text:caption(leadKey)}),
   h('p',{class:'build-guest-storage-note',
    'data-owner-copy-key':'libraryGuestStorageWarning',
    text:caption('libraryGuestStorageWarning')})
  ]),h('div',{class:'build-signin-actions'},[
   h('button',{type:'button',class:'button-action primary',
    'data-owner-copy-key':'accountSignIn',
    text:caption('accountSignIn'),onclick:()=>openBuildAccount('login')}),
   h('button',{type:'button',class:'button-action',
    'data-owner-copy-key':'accountRegister',
    text:caption('accountRegister'),onclick:()=>openBuildAccount('register')})
  ]));
 // Guest player data and account actions are never stored in editorial D1 keys.
 if(adminEditing&&adminToken)bindAccountCopyEditors(card);
 return card;
}
function openBuildAccount(mode){
 returnToBuildsAfterAuth=true;
 // Existing-account sign-in must not erase an unfinished guest draft.
 if(!window.PandoraAccountUI?.isLoggedIn()&&unsavedBuild())
  pendingGuestDraft={snapshot:structuredClone(state),owner:libraryScopeId()};
 const dialog=$('modalRoot');
 if(dialog&&!dialog.hidden){dialog.hidden=true;dialog.replaceChildren()}
 closeWorkbench();
 if(!window.PandoraAccountUI?.open?.(mode))$('profileTrigger')?.click();
}
function requireBuildAccount({shared=false}={}){
 if(window.PandoraAccountUI?.isLoggedIn())return true;
 const titleKey=shared?'librarySharedDialogTitle':'libraryGuestDialogTitle';
 const title=window.PandoraUILocale?.text(titleKey,lang)||
  (shared?(lang==='en'?'Sign in to open this build':'Вход для открытия билда'):
   (lang==='en'?'Sign in to save builds':'Вход для сохранения билдов'));
 const dialog=modal(title,buildSignInCard({shared,inDialog:true}));
 const heading=dialog.querySelector('h2');
 if(heading){
  heading.dataset.ownerCopyKey=titleKey;
  // Reuse the same CAS/Undo inline editor as the existing guest explanation.
  // The dialog's accessible name is kept in sync with this authored heading.
  if(adminEditing&&adminToken)bindAccountCopyEditors(dialog);
 }
 return false;
}
function notifyGuestDraftUnsaved(){
 showStudioToast(lang==='en'?
  'Guest hero is ready, but is not saved to your account yet. Open My Builds and select “Save new build”.':
  'Гостевой герой открыт, но ещё не сохранён в аккаунте. Открой «Мои билды» и нажми «Сохранить новый билд».','warning');
}
function finishBuildAccountEntry(){
 if(!window.PandoraAccountUI?.isLoggedIn()||
  window.PandoraAccountUI?.hasRecoveryPending?.())return;
 const shared=/^#b\/[A-Za-z0-9_-]{11}$/.test(location.hash);
 if(!returnToBuildsAfterAuth&&!shared&&!pendingGuestDraft)return;
 const returnToBuilds=returnToBuildsAfterAuth;
 returnToBuildsAfterAuth=false;
 const guest=pendingGuestDraft;
 pendingGuestDraft=null;
 const openIncoming=()=>{
  window.PandoraAccountUI?.dismiss?.();
  void restoreSharedHash();
 };
 if(guest&&guest.owner.startsWith('guest:')&&
  JSON.stringify(guest.snapshot)!==JSON.stringify(state)){
  // Resume the guest's current UNSAVED hero before opening the friend's link.
  // A separate nonempty account draft must NEVER be replaced silently.
  if(JSON.stringify(state)===JSON.stringify(fresh())){
   if(!switchActiveDraft(structuredClone(guest.snapshot),null))return;
   render();
   if(!builds.length)notifyGuestDraftUnsaved();
   if(shared)openIncoming();
   else{
    changeTab(returnToBuilds?'builds':'character');
    if(returnToBuilds)window.PandoraAccountUI?.dismiss?.();
   }
   return;
  }
  window.PandoraAccountUI?.dismiss?.();
  const tr=(ru,en)=>lang==='en'?en:ru;
  const copy=key=>window.PandoraUILocale.text(key,lang);
  const accountWasSaved=!unsavedBuild();
  const content=h('div',{class:'build-draft-conflict'});
  content.append(h('p',{'data-owner-copy-key':'libraryConflictLead',
   text:copy('libraryConflictLead')}));
  const guestName=String(guest.snapshot.name||tr('Гостевой герой','Guest character')).slice(0,70);
  const accountName=String(state.name||tr('Герой аккаунта','Account character')).slice(0,70);
  content.append(h('div',{class:'build-draft-choices'},[
   h('div',{class:'build-draft-choice'},[
    h('span',{'data-owner-copy-key':'libraryConflictGuestBadge',
     text:copy('libraryConflictGuestBadge')}),
    h('strong',{text:guestName})]),
   h('div',{class:'build-draft-choice'},[
    h('span',{'data-owner-copy-key':'libraryConflictAccountBadge',
     text:copy('libraryConflictAccountBadge')}),
    h('strong',{text:accountName})])
  ]));
  const conflictNote=accountWasSaved?'libraryConflictSavedNote':'libraryConflictSaveFirstNote';
  content.append(h('p',{class:'muted','data-owner-copy-key':conflictNote,
   text:copy(conflictNote)}));
  const close=()=>{$('modalRoot').hidden=true;$('modalRoot').replaceChildren()};
  const continueGuest=()=>{
   // Explicit choice is an explicit library save; never replace the
   // unsaved account draft before its browser copy has been committed.
   if(!accountWasSaved&&!saveBuild(state.name||tr('Новый герой','New hero')))return;
   if(!switchActiveDraft(structuredClone(guest.snapshot),null))return;
   // Account already had a different hero: don't prompt a second save.
   close();render();
   if(shared)openIncoming();else changeTab('character');
  };
  content.append(h('div',{class:'build-signin-actions'},[
   h('button',{type:'button',class:'button-action primary',
    'data-owner-copy-key':accountWasSaved?'libraryConflictContinueGuest':'libraryConflictSaveContinue',
    text:copy(accountWasSaved?'libraryConflictContinueGuest':'libraryConflictSaveContinue'),
    onclick:continueGuest}),
   h('button',{type:'button',class:'button-action',
    'data-owner-copy-key':'libraryConflictKeepAccount',
    text:copy('libraryConflictKeepAccount'),
    onclick:()=>{close();if(shared)openIncoming();else if(returnToBuilds)changeTab('builds')}})
  ]));
  const dialog=modal(copy('libraryConflictTitle'),content);
  const heading=dialog.querySelector('h2');
  if(heading)heading.dataset.ownerCopyKey='libraryConflictTitle';
  if(adminEditing&&adminToken)bindAccountCopyEditors(dialog);
 }else if(shared)openIncoming();
 else if(returnToBuilds){
  window.PandoraAccountUI?.dismiss?.();
  changeTab('builds');
 }
}

let buildComparisonMountGeneration=0;
let buildComparisonControllerRecovery=null;
function ensureBuildComparisonController(){
 if(window.PandoraBuildComparisonLoader?.ensure)
  return Promise.resolve(window.PandoraBuildComparisonLoader);
 if(buildComparisonControllerRecovery)return buildComparisonControllerRecovery;
 // The tiny optional bootstrap controller may itself have returned 404.
 // Retry its exact verified same-origin release-keyed URL without reloading
 // the page, dropping a guest draft or changing the logged-in account.
 const original=[...document.querySelectorAll('script[src]')].find(node=>{
  try{
   const url=new URL(node.src,document.baseURI);
   return url.origin===location.origin&&
    url.pathname.endsWith('/pandora-studio-build-comparison-loader.js');
  }catch{return false}
 });
 if(!original)return Promise.reject(Error('Build comparison controller unavailable'));
 buildComparisonControllerRecovery=new Promise((resolve,reject)=>{
  const node=document.createElement('script');
  node.async=false;node.src=original.src;
  node.dataset.buildComparisonControllerRetry='';
  let done=false;
  const finish=error=>{
   if(done)return;
   done=true;clearTimeout(timeout);
   node.onload=null;node.onerror=null;
   if(error){node.remove();reject(error)}
   else if(!window.PandoraBuildComparisonLoader?.ensure){
    node.remove();reject(Error('Build comparison controller did not initialize'));
   }else resolve(window.PandoraBuildComparisonLoader);
  };
  node.onload=()=>finish();
  node.onerror=()=>finish(Error('Build comparison controller unavailable'));
  const timeout=setTimeout(()=>finish(Error('Build comparison controller timed out')),20000);
  document.head.append(node);
 }).then(value=>{buildComparisonControllerRecovery=null;return value},error=>{
  buildComparisonControllerRecovery=null;throw error;
 });
 return buildComparisonControllerRecovery;
}
function renderBuilds(root){
 const mountId=++buildComparisonMountGeneration;
 if(!window.PandoraAccountUI?.isLoggedIn()){
  root.append(buildSignInCard());return;
 }
 const compareScope=libraryScopeId();
 // This renderer is independent from the Origin and Hero Path local helpers.
 const tr=(ru,en)=>lang==='en'?en:ru;
 const libraryText=key=>window.PandoraUILocale.text(key,lang);
 const toolbar=h('div',{class:'build-toolbar'});
 const name=h('input',{type:'text',class:'build-name-input',maxLength:'70',value:state.name||'Новый герой','aria-label':libraryText('libraryBuildNameAria')});
 // Same operation as the visible "Save new" action, without an extra mouse
 // movement. Never steal Enter during IME or while a new-hero prompt is open.
 name.addEventListener('keydown',event=>{
  if(event.key!=='Enter'||event.isComposing||event.repeat)return;
  event.preventDefault();
  if(!newBuildPromptOpen)saveBuild(name.value);
 });
 const choice=h('div',{class:'new-build-choice',hidden:!newBuildPromptOpen});
 const draft=h('input',{type:'text',maxLength:'70',value:newBuildDraftName??(state.name||'Новый герой'),
  'aria-label':libraryText('libraryDraftNameAria')});
 draft.addEventListener('input',()=>{newBuildDraftName=draft.value});
 choice.append(h('span',{'data-owner-copy-key':'libraryDraftUnsaved',text:libraryText('libraryDraftUnsaved')}),
  h('div',{class:'new-build-choice-actions'},[
   draft,
   h('button',{type:'button',class:'button-action primary','data-library-action-copy':'librarySaveAndCreate',text:libraryText('librarySaveAndCreate'),onclick:()=>{if(saveBuild(draft.value))newBlankBuild()}}),
   h('button',{type:'button',class:'button-action','data-library-action-copy':'libraryCreateWithoutSave',text:libraryText('libraryCreateWithoutSave'),onclick:newBlankBuild}),
   h('button',{type:'button',class:'button-action','data-library-action-copy':'libraryCancel',text:libraryText('libraryCancel'),onclick:()=>{
     newBuildPromptOpen=false;newBuildDraftName=null;choice.hidden=true;
    }})
  ]));
 toolbar.append(name,
  h('button',{type:'button',class:'button-action primary',
   'data-owner-copy-key':'librarySaveNew','data-library-action-copy':'librarySaveNew',text:libraryText('librarySaveNew'),
   onclick:()=>saveBuild(name.value)}),
  ...(activeBuildId&&builds.some(b=>b.id===activeBuildId)?[
   h('button',{type:'button',class:'button-action','data-library-action-copy':'librarySaveCopy',text:libraryText('librarySaveCopy'),onclick:()=>saveBuild(name.value)})
  ]:[]),
  h('button',{type:'button',id:'newBuildButton',class:'button-action','data-library-action-copy':'libraryNewBuild',text:libraryText('libraryNewBuild'),onclick:()=>{
   if(!unsavedBuild()){newBuildPromptOpen=false;newBlankBuild();return}
   newBuildPromptOpen=!newBuildPromptOpen;
   choice.hidden=!newBuildPromptOpen;
   if(newBuildPromptOpen){
    newBuildDraftName=name.value||state.name||'Новый герой';
    draft.value=newBuildDraftName;draft.focus();
   }
  }}),
  h('button',{type:'button',class:'button-action','data-library-action-copy':'libraryRefresh',text:libraryText('libraryRefresh'),
   onclick:()=>{reportCloudStatus('Проверяем облако…');void loadCloudBuilds()}}));
 const cloudStatusRow=h('div',{class:'cloud-library-status-row'});
 const cloudStatus=h('p',{class:'cloud-library-status',role:'status'});
 cloudStatusRow.append(cloudStatus);
 root.append(toolbar,choice,cloudStatusRow);
 syncCloudStatusNode(cloudStatus,cloudLibraryStatus);
 // Owner-only inline editing of these five authored explanations. Keep the
 // four player action buttons intact; do not nest pencils in real actions.
 if(adminEditing&&adminToken){
  const editor=h('details',{class:'build-hint-owner-panel'});
  editor.open=buildHintEditorExpanded;
  editor.addEventListener('toggle',()=>{
   if(editor.isConnected)buildHintEditorExpanded=editor.open;
  });
  editor.append(h('summary',{text:tr('Кнопки и подсказки','Buttons and hints')}));
  const rows=h('div',{class:'build-hint-owner-list'});
  rows.append(h('h4',{class:'build-hint-owner-section',
   text:tr('Надписи действий','Action labels')}));
  for(const [key,ru,en] of [
   ['libraryCardOpen','Открыть','Open'],
   ['libraryCardOverwrite','Перезаписать','Overwrite'],
   ['libraryCardShare','Поделиться','Share'],
   ['libraryCardDelete','Удалить','Delete']
  ]){
   rows.append(h('div',{class:'build-hint-owner-row'},[
    h('span',{class:'build-hint-owner-action',text:tr(ru,en)}),
    h('span',{class:'build-hint-owner-value',
     'data-owner-copy-key':key,text:libraryText(key)})
   ]));
  }
  rows.append(h('h4',{class:'build-hint-owner-section',
   text:tr('Подсказки при наведении','Hover descriptions')}));
  for(const [key,ru,en] of [
   ['libraryHintOpen','Открыть','Open'],
   ['libraryHintOverwrite','Перезаписать','Overwrite'],
   ['libraryHintShare','Поделиться','Share'],
   ['libraryHintDelete','Удалить','Delete'],
   ['libraryHintDeleteLocal','Локальная копия','Local copy']
  ]){
   rows.append(h('div',{class:'build-hint-owner-row'},[
    h('span',{class:'build-hint-owner-action',text:tr(ru,en)}),
    h('span',{class:'build-hint-owner-value',
     'data-owner-copy-key':key,text:libraryText(key)})
   ]));
  }
  rows.append(h('h4',{class:'build-hint-owner-section',
   text:tr('Поиск и сообщения','Search and messages')}));
  for(const [key,ru,en] of [
   ['librarySearchInputLabel','Имя поля','Search field label'],
   ['librarySearchPlaceholder','Подсказка поиска','Search placeholder'],
   ['librarySearchEmpty','Ничего не найдено','No matches'],
   ['libraryEmpty','Нет сохранений','No saved builds']
  ]){
   rows.append(h('div',{class:'build-hint-owner-row'},[
    h('span',{class:'build-hint-owner-action',text:tr(ru,en)}),
    h('span',{class:'build-hint-owner-value',
     'data-owner-copy-key':key,text:libraryText(key)})
   ]));
  }
  // Only inaccessible option/ARIA/checkbox copy belongs in this panel.
  // Visible toolbar actions and the active badge have their own inline pencil;
  // duplicating them here breaks focus and creates a second editing target.
  rows.append(h('h4',{class:'build-hint-owner-section',
   text:tr('Сортировка и поля','Sorting and fields')}));
  for(const [key,ru,en] of [
   ['libraryCompare','Сравнить','Compare'],
   ['librarySortAria','Поле сортировки','Sort field label'],
   ['librarySortSaved','Порядок сохранения','Saved order'],
   ['librarySortName','По названию','By name'],
   ['librarySortLevel','По уровню','By level'],
   ['librarySortClass','По профессии','By class'],
   ['libraryBuildNameAria','Имя билда','Build name field'],
   ['libraryDraftNameAria','Имя черновика','Draft name field']
  ]){
   rows.append(h('div',{class:'build-hint-owner-row'},[
    h('span',{class:'build-hint-owner-action',text:tr(ru,en)}),
    h('span',{class:'build-hint-owner-value',
     'data-owner-copy-key':key,text:libraryText(key)})
   ]));
  }
  editor.append(rows);root.append(editor);
 }
 const comparisonSlot=h('section',{'data-build-compare-slot':''});
 root.append(comparisonSlot);
 let comparison=null;
 const grid=h('div',{class:'build-grid'}),searchable=[];
 // Four fixed-size slots per row. Only visible cards consume scroll width.
 const setGridColumns=count=>grid.style.setProperty('--build-visible-columns',
  String(Math.max(1,Math.min(4,count))));
 const syncCompareCheckboxes=()=>{
  for(const row of searchable)row.check.checked=compareIds.includes(row.build.id);
 };
 const search=(builds.length>5||Boolean(buildSearchQuery.trim()))?h('input',{
  type:'search',class:'build-library-search','data-build-library-search':'',
  'aria-label':libraryText('librarySearchInputLabel'),
  placeholder:libraryText('librarySearchPlaceholder'),value:buildSearchQuery}):null;
 const sort=builds.length>1?h('div',{class:'build-library-sort'},[
  h('div',{class:'build-library-sort-head'},[
   h('label',{for:'buildLibrarySort','data-owner-copy-key':'librarySortCaption',
    text:libraryText('librarySortCaption')})
  ]),
  h('select',{id:'buildLibrarySort',class:'build-library-sort-select',
   'aria-label':libraryText('librarySortAria')},[
    h('option',{value:'saved',text:libraryText('librarySortSaved')}),
    h('option',{value:'name',text:libraryText('librarySortName')}),
    h('option',{value:'level',text:libraryText('librarySortLevel')}),
    h('option',{value:'class',text:libraryText('librarySortClass')})
   ])
 ]):null;
 if(sort)sort.querySelector('select').value=buildSortMode;
 // Visible touch/mouse affordance complements Escape without rebuilding
 // the library, losing the focused field or changing saved build data.
 const clearSearch=search?h('button',{type:'button',class:'build-library-clear',
  hidden:!buildSearchQuery.trim(),'aria-label':tr('Очистить поиск','Clear search'),
  title:tr('Очистить поиск','Clear search'),text:'×'}):null;
 if(search||sort)root.append(h('div',{class:'build-library-controls'},[
  ...(search?[h('div',{class:'build-library-search-wrap'},[search,clearSearch])]:[]),
  ...(sort?[sort]:[])
 ]));
 // One game-style hint popup is shared across all buttons and the Hero Book.
 // Only authored RU/EN copy is passed to the read-only tooltip; never a
 // saved build name, link/token, account or live server response.
 const cardAction=(icon,labelKey,hintKey,onclick,kind='')=>{
  const button=h('button',{
   type:'button',class:'button-action'+kind,'data-build-action-hint':hintKey,
   onclick
  },[
   h('span',{class:'build-card-action-icon','aria-hidden':'true',text:icon}),
   h('span',{class:'build-card-action-label','data-build-action-label':labelKey,
    text:libraryText(labelKey)})
  ]);
  window.PandoraGuideTooltip?.attach(button,libraryText(hintKey),{hoverDelay:350});
  return button;
 };
 for(const b of builds){
  const isCurrent=b.id===activeBuildId;
  const box=h('div',{class:'build-card'+(isCurrent?' is-current':'')});
  if(isCurrent)box.setAttribute('aria-current','true');
  const shareSlot=h('div',{class:'build-share-slot',role:'status'});
  // Rendering 200 cards must not allocate 600 hidden confirmation forms.
  // Mount each form only when opened, and discard it on close. Save/Undo
  // patches only the open controls and never touches the player name.
  const openChoice=h('div',{class:'build-open-choice',hidden:true});
  const overwriteChoice=h('div',{class:'build-overwrite-choice',hidden:true});
  const deleteChoice=h('div',{class:'build-delete-choice',hidden:true});
  const check=h('input',{type:'checkbox','aria-label':libraryText('libraryCompare')+' '+b.name});
  const confirmButton=(key,action,kind='')=>h('button',{
   type:'button',class:'button-action'+kind,
   'data-owner-copy-key':key,text:libraryText(key),onclick:action
  });
  const fillCardChoice=target=>{
   if(target.childElementCount)return;
   if(target===openChoice){
    target.append(
     h('p',{'data-owner-copy-key':'libraryUnsavedOpen',
      text:libraryText('libraryUnsavedOpen')}),
     confirmButton('librarySaveCurrentOpen',()=>{
      if(saveBuild(state.name||'Новый герой',activeBuildId))openSavedBuild(b);
     },' primary'),
     confirmButton('libraryOpenWithoutSave',()=>openSavedBuild(b)),
     confirmButton('libraryCancel',()=>{target.hidden=true;target.replaceChildren()})
    );
   }else if(target===overwriteChoice){
    target.append(
     // The build name is a distinct data node; it never enters the D1 copy.
     h('p',{class:'build-overwrite-copy'},[
      h('span',{'data-owner-copy-key':'libraryOverwriteBefore',
       text:libraryText('libraryOverwriteBefore')}),
      h('strong',{class:'build-confirm-dynamic-name',text:b.name}),
      h('span',{'data-owner-copy-key':'libraryOverwriteAfter',
       text:libraryText('libraryOverwriteAfter')})
     ]),
     confirmButton('libraryConfirmOverwrite',()=>{
      if(saveBuild(activeBuildId===b.id?state.name:b.name,b.id))
       showStudioToast(tr('Сохранено в браузере. Проверяем запись в облаке…',
        'Saved in browser. Checking cloud storage…'),'warning');
     },' primary'),
     confirmButton('libraryCancel',()=>{target.hidden=true;target.replaceChildren()})
    );
   }else if(target===deleteChoice){
    target.append(
     h('p',{'data-owner-copy-key':b.localOnly===true?
      'libraryDeleteLocalAsk':'libraryDeleteAsk',
      text:libraryText(b.localOnly===true?'libraryDeleteLocalAsk':'libraryDeleteAsk')}),
     confirmButton('libraryDeleteBuild',()=>{
      const beforeDelete=builds;
      builds=builds.filter(v=>v.id!==b.id);
      if(!persistBuilds()){
       builds=beforeDelete;
       showStudioToast(tr('Не удалось удалить билд: браузер не сохранил изменения.',
        'Could not delete the build: the browser failed to save the change.'),'error');
       return;
      }
      compareIds=compareIds.filter(id=>id!==b.id);
      if(activeBuildId===b.id)selectActiveBuild(null);
      if(b.localOnly===true){
       libraryChangeId++;
       reportCloudStatus('Локальная копия удалена');
      }else void deleteCloudBuild(b.id);
      renderDetails();
     },' danger'),
     confirmButton('libraryCancel',()=>{target.hidden=true;target.replaceChildren()})
    );
   }
  };
  check.checked=compareIds.includes(b.id);
  check.onchange=()=>{
   const chosen=compareIds.filter(Boolean);
   compareIds=check.checked?[...chosen.filter(id=>id!==b.id),b.id].slice(-2):
    chosen.filter(id=>id!==b.id);
   comparisonOpen=true;
   if(comparison){comparison.expand();comparison.update()}
   syncCompareCheckboxes();
  };
  // Keep the compare selector separate from the four one-row actions.
  // Build names remain user-owned; only static labels use D1 editorial copy.
  const cardHead=h('div',{class:'build-card-head'},[
   h('div',{class:'build-card-title-wrap'},[
    h('h3',{class:'build-card-title',text:b.name}),
    ...(isCurrent?[h('span',{class:'build-card-current-label',
     'data-owner-copy-key':'libraryCurrentBadge',text:libraryText('libraryCurrentBadge')})]:[])
   ]),
   h('label',{class:'build-card-compare'},[
    check,h('span',{'data-library-compare-copy':'libraryCompare',
     text:libraryText('libraryCompare')})
   ])
  ]);
  // Only one card confirmation stays active across the whole library.
  // Release old DOM/editor controls when switching cards or cancelling.
  const toggleCardChoice=target=>{
   const opening=target.hidden;
   for(const choice of root.querySelectorAll(
    '.build-open-choice,.build-overwrite-choice,.build-delete-choice')){
    choice.hidden=true;
    choice.replaceChildren();
   }
   if(!opening)return;
   fillCardChoice(target);
   target.hidden=false;
   if(adminEditing&&adminToken)bindAccountCopyEditors(target);
   target.querySelector('button')?.focus({preventScroll:true});
  };
  const cardActions=h('div',{class:'build-card-actions'},[
   cardAction('📂','libraryCardOpen','libraryHintOpen',()=>{
    if(!unsavedBuild()){openSavedBuild(b);return}
    toggleCardChoice(openChoice);
   },' primary'),
   cardAction('↻','libraryCardOverwrite','libraryHintOverwrite',()=>toggleCardChoice(overwriteChoice)),
   cardAction('🔗','libraryCardShare','libraryHintShare',()=>createShared(b,shareSlot)),
   cardAction('🗑','libraryCardDelete',b.localOnly===true?
    'libraryHintDeleteLocal':'libraryHintDelete',()=>toggleCardChoice(deleteChoice),' build-card-delete')
  ]);
  box.append(cardHead,
   ...(b.localOnly===true?[h('p',{class:'build-local-only-note',
    'data-owner-copy-key':'libraryLocalCopyNote',text:libraryText('libraryLocalCopyNote')})]:[]),
   h('p',{class:'build-card-meta',
    text:(races[b.data?.race]?.[lang==='en'?1:0]||'?')+' · '+
     (jobs[b.data?.job]||'?')+' · '+(lang==='en'?'Lv. ':'ур. ')+(b.data?.level||'?')}),
   cardActions);
  box.append(openChoice);
  box.append(deleteChoice);
  box.append(overwriteChoice);
  box.append(shareSlot);
  grid.append(box);
  searchable.push({box,build:b,check,order:searchable.length,searchText:[b.name,races[b.data?.race]?.[0],races[b.data?.race]?.[1],jobs[b.data?.job],
   (lang==='en'?'Lv. ':'ур. ')+(b.data?.level??'')].filter(Boolean).join(' ').toLocaleLowerCase()});
 }
 setGridColumns(searchable.length);
 root.append(grid);
 // Reorder DOM cards rather than saved builds: original order and selections
 // remain untouched, including the rule that newly saved builds go last.
 const applySort=()=>{
  const collate=(a,b)=>String(a||'').localeCompare(String(b||''),lang==='en'?'en':'ru',
   {sensitivity:'base'});
  const sorted=[...searchable].sort((a,b)=>{
   let result=0;
   if(buildSortMode==='name')result=collate(a.build.name,b.build.name);
   else if(buildSortMode==='level')
    result=(Number(b.build.data?.level)||0)-(Number(a.build.data?.level)||0);
   else if(buildSortMode==='class')
    result=collate(jobs[a.build.data?.job],jobs[b.build.data?.job]);
   // Cache initial card position once instead of scanning all entries
   // within each comparison when large libraries have equal sort values.
   return result||a.order-b.order;
  });
  for(const row of sorted)grid.append(row.box);
 };
 if(sort)sort.querySelector('select').addEventListener('change',event=>{
  buildSortMode=event.target.value;applySort();
 });
 applySort();
 comparison=renderBuildComparison(comparisonSlot,syncCompareCheckboxes);
 // The comparison is optional, not a precondition for My Builds. Keep every
 // saved card, search, overwrite/delete and guest draft fully functional even
 // when the network or the A/B code is unavailable.
 if(!window.PandoraBuildComparisonLoader?.ready?.()||
    !window.PandoraHeroBookLoader?.ready?.()){
  const info=h('p',{class:'muted',role:'status',
   text:tr('Загружаем сравнение сохранённых билдов…',
    'Loading saved build comparison…')});
  const retry=h('button',{type:'button',class:'button-action',hidden:true,
   text:tr('Повторить загрузку','Retry loading')});
  const active=()=>mountId===buildComparisonMountGeneration&&
   root.isConnected&&activeTab==='builds'&&
   $('detailPanel')?.classList.contains('is-open')&&
   window.PandoraAccountUI?.isLoggedIn()&&libraryScopeId()===compareScope;
  let loading=false;
  const load=()=>{
   if(loading)return;
   loading=true;retry.hidden=true;retry.disabled=true;
   info.textContent=tr('Загружаем сравнение сохранённых билдов…',
    'Loading saved build comparison…');
   void Promise.all([
    ensureBuildComparisonController().then(loader=>loader.ensure()),
    Promise.resolve().then(()=>{
     const heroBook=window.PandoraHeroBookLoader;
     if(!heroBook?.ensure)throw Error('Hero Book loader unavailable');
     return heroBook.ensure();
    })
   ]).then(()=>{
    loading=false;
    if(!active())return;
    info.remove();retry.remove();
    comparison?.update();
    if(comparisonOpen)comparison?.expand();
   },error=>{
    loading=false;
    if(!active())return;
    console.warn('Build comparison lazy resources unavailable',error);
    info.textContent=tr('Не удалось загрузить сравнение билдов.',
     'Could not load build comparison.');
    retry.hidden=false;retry.disabled=false;
   });
  };
  retry.onclick=load;
  comparisonSlot.append(info,retry);
  load();
 }
 if(search){
  const none=h('p',{class:'muted','data-build-library-state-copy':'librarySearchEmpty',
   text:libraryText('librarySearchEmpty'),hidden:true});
  root.append(none);
  const apply=()=>{
   let visible=0;
   // Use the SAME RU/EN, ё/е, Unicode and unordered-word search behavior
   // as equipment and encyclopedia pickers, including player build names.
   const query=buildSearchQuery.trim();
   clearSearch.hidden=!query;
   for(const row of searchable){
    row.box.hidden=!searchWords(row.searchText,query);
    if(!row.box.hidden)visible++;
   }
   setGridColumns(visible);
   none.hidden=!query||visible>0;
  };
  search.addEventListener('input',()=>{buildSearchQuery=search.value;apply()});
  clearSearch.addEventListener('click',()=>{
   search.value='';buildSearchQuery='';apply();search.focus({preventScroll:true});
  });
  // Escape clears only an active search, keeping the library and focus open.
  search.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||(!search.value&&!buildSearchQuery))return;
   event.preventDefault();event.stopPropagation();
   search.value='';buildSearchQuery='';apply();
  });
  apply();
 }
 if(!builds.length)root.append(h('p',{class:'muted',
  'data-build-library-state-copy':'libraryEmpty',text:libraryText('libraryEmpty')}));
 window.PandoraUILocale.localize(root,lang);
 // Saved-build controls are mounted dynamically; bind the same D1 editor
 // used for authored account copy after every library render.
 bindAccountCopyEditors(root);
}
function newId(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')}
function saveBuild(name=state.name||'Новый герой',overwriteId=null){
 if(!requireBuildAccount())return false;
 if(typeof name!=='string'||!name.trim())return false;
 // Match the stored-hero schema, not the current editable progression limit:
 // a valid historical hero may be above today's configured UI maximum.
 if(!Number.isInteger(state.race)||state.race<0||state.race>=races.length||
  !Number.isInteger(state.job)||state.job<0||state.job>=jobKeys.length||
  !Number.isInteger(state.level)||state.level<1||state.level>window.PandoraLevelProgression.CEILING){
  showStudioToast('Билд не сохранён. Проверь расу, профессию и уровень героя.','warning');
  return false;
 }
 const cleanName=name.trim().slice(0,70),previousName=state.name;
 const previousBuilds=builds.slice(),previousActive=activeBuildId;
 const existingIndex=overwriteId?builds.findIndex(b=>b.id===overwriteId):-1;
 const existing=existingIndex>=0?builds[existingIndex]:null;
 if(!existing&&builds.length>=200){
  showStudioToast('В библиотеке может быть до 200 билдов. Удали ненужные и повтори.','warning');
  return false;
 }
 const id=existing?existing.id:newId();
 // Keep unknown legacy dates unknown; only a newly created copy gets a date.
 const createdAt=existing?window.PandoraBuildLibraryMerge.knownCreationStamp(existing):
  window.PandoraBuildLibraryMerge.nextCreationStamp(builds);
 state.name=cleanName;
 const entry={id,name:cleanName,data:structuredClone(state),
  ...(createdAt===null?{}:{createdAt}),
  at:Math.max(Date.now(),(existing?Number(existing.at)||0:0)+1)};
 // A new save goes last; overwriting keeps the existing card in its place.
 if(existing)builds.splice(existingIndex,1,entry);
 else builds.push(entry);
 try{window.PandoraBuildScope.setOwned(localStorage,libraryScopeId(),
  'ps-build-library.v1',JSON.stringify(builds))}
 catch(error){
  builds=previousBuilds;state.name=previousName;selectActiveBuild(previousActive);
  showStudioToast('Билд не сохранён: браузер не смог записать его. Текущий герой остался открытым. Освободи место в браузере и повтори.','error');
  return false;
 }
 libraryChangeId++;selectActiveBuild(id);persist();
 void putCloudBuild(entry);
 if(activeTab==='builds')renderDetails();
 return true;
}
function sanitizeSharedState(original){
 if(!original||typeof original!=='object'||Array.isArray(original)||
   !Number.isInteger(original.race)||original.race<0||original.race>=races.length||
   !Number.isInteger(original.job)||original.job<0||original.job>=jobKeys.length||
   !Number.isInteger(original.level)||original.level<1||original.level>(window.PandoraLevelProgression?.CEILING??55))
  throw Error('Ссылка содержит некорректные параметры персонажа');
 const safe=fresh();
 safe.race=original.race;safe.gender=original.gender===1?1:0;
 safe.job=original.job;safe.level=original.level;
 if(typeof original.name==='string')safe.name=original.name.slice(0,70);
 if(typeof original.branch==='string'&&branches.some(b=>b.id===original.branch))safe.branch=original.branch;
 for(const field of ['points','stats']){
  if(original[field]&&typeof original[field]==='object'&&!Array.isArray(original[field])){
   const allow=new Set(field==='points'?branches.map(b=>b.id):STATS);
   for(const [key,value] of Object.entries(original[field])){
    const number=field==='stats'?
     window.PandoraOSCalculator.statAllocationValue(value):
     window.PandoraSkillProgression.savedValue(value);
    if(allow.has(key)&&Number.isInteger(number)&&number>=0&&number<=1000)
     safe[field][key]=number;
   }
  }
 }
 // Green skill mastery is independent of invested level-up points.
 safe.masteryAuto=original.masteryAuto!==false;
 safe.masteryFormat=window.PandoraSkillProgression.savedMasteryFormat(original.masteryFormat);
 if(original.mastery&&typeof original.mastery==='object'&&!Array.isArray(original.mastery)){
  const valid=new Set(branches.map(b=>String(b.id)));
  for(const [key,value] of Object.entries(original.mastery)){
   const level=window.PandoraSkillProgression.savedValue(value);
   if(valid.has(key)&&Number.isInteger(level)&&level>=0&&level<=1000)
    safe.mastery[key]=Math.min(level,90);
  }
 }
 const item=v=>{
  if(!v||typeof v!=='object'||!['string','number'].includes(typeof v.id)||String(v.id).length>24)return null;
  const safeItem={id:v.id,name:typeof v.name==='string'?v.name.slice(0,120):String(v.id),
   icon:typeof v.icon==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v.icon)?v.icon:null};
  if(Number.isInteger(v.level)&&v.level>=0&&v.level<=1000)safeItem.level=v.level;
  return safeItem;
 };
 const previousLegwear=item(original.displacedLegwear);
 if(previousLegwear)safe.displacedLegwear=previousLegwear;
 const owners=original.soulOwners&&typeof original.soulOwners==='object'&&
  !Array.isArray(original.soulOwners)?original.soulOwners:null;
 for(let slot=0;slot<slots.length;slot++){
  const eq=item(original.equipment?.[slot]);if(eq)safe.equipment[slot]=eq;
  if(original.souls?.[slot]){
   const souls=window.PandoraEquipmentPlan.asSocketArray(original.souls[slot]);
   const copy=souls.slice(0,32).map(item);
   if(copy.some(Boolean)){
    const owner=owners?.[slot];
    if(owner!=null){
     const ownerId=typeof owner==='string'&&/^(?:0|[1-9][0-9]{0,19})$/.test(owner)?owner:
      Number.isSafeInteger(owner)&&owner>=0?String(owner):null;
     // Keep an explicitly identified physical copy, including inactive
     // sockets. A foreign/malformed owner must not become an ownerless old
     // save that legacy migration would attach to the newly equipped item.
     if(ownerId===null||!eq||ownerId!==String(eq.id))continue;
     safe.soulOwners[slot]=ownerId;
    }else if(original.soulOwners!=null&&!owners)continue;
    safe.souls[slot]=copy;
   }
  }
 }
 for(const [key,value] of Object.entries(original.socketCapacities||{}).slice(0,100))
  if(/^(?:[0-9]|1[0-3]):[0-9]{1,20}$/.test(key)&&
   Number.isInteger(value)&&value>=0&&value<=3)
   safe.socketCapacities[key]=value;
 for(const [key,value] of Object.entries(original.refinements||{}))
  if(/^(?:[0-9]|1[0-3]):[0-9]{1,20}$/.test(key)&&Number.isInteger(value)&&value>=0&&value<=10)
   safe.refinements[key]=value;
 for(const [key,value] of Object.entries(original.gems||{}))
  if(/^(?:[0-9]|1[0-3]):[0-9]{1,20}$/.test(key)){
   const gem=window.PandoraEnchantModel.normalize(value);if(gem)safe.gems[key]=gem;
  }
 for(const key of ['guild','nation','rank','about']){
  const v=original.profile?.[key];
  if(typeof v==='string')safe.profile[key]=v.slice(0,key==='about'?500:80);
 }
 // Preserve optional, explicit HP/MP buffs on shared links without trusting arbitrary values.
 const sharedBuffs=original.vitalsBuffs;
 if(sharedBuffs&&typeof sharedBuffs==='object'&&!Array.isArray(sharedBuffs)){
  for(const key of ['guildHp','guildMp']){
   const level=sharedBuffs[key];
   if(Number.isInteger(level)&&level>=0&&level<=6)safe.vitalsBuffs[key]=level;
  }
  safe.vitalsBuffs.lifeSign=sharedBuffs.lifeSign===true;
 }
 const rawAttributes=original.attributeBuffs;
 if(rawAttributes&&typeof rawAttributes==='object'&&!Array.isArray(rawAttributes)){
  const guild=rawAttributes.guildAll,potency=rawAttributes.proeliumPotency;
  if(Number.isInteger(guild)&&guild>=0&&guild<=5)safe.attributeBuffs.guildAll=guild;
  if(Number.isInteger(potency)&&potency>=0&&potency<=100)safe.attributeBuffs.proeliumPotency=potency;
  if(['ENCHANTER','CLERIC'].includes(rawAttributes.priestClass))
   safe.attributeBuffs.priestClass=rawAttributes.priestClass;
  // Missing legacy profiles keep their genuine defaults. An explicitly bad
  // caster profile must not become valid merely by opening a link.
  // Preserve numeric input for correction; never carry foreign containers.
  for(const key of ['allyNaturalLevel','allyPeaceSpi','allyPeaceHymn',
   'priestSpi','priestBlessing','priestHymn']){
   if(!Object.hasOwn(rawAttributes,key)||rawAttributes[key]===undefined)continue;
   safe.attributeBuffs[key]=Number.isFinite(rawAttributes[key])?rawAttributes[key]:null;
  }
  for(const [key,limit] of [['guildLevel',12],['priestBenevolence',500],['priestExorcism',500],
   ['allyHealingLevel',55],['allyHealingSpi',500],['allyHealingMastery',90],
   ['guildLifeRecovery',4],['guildManaRecovery',4],['guildHealing',5],['guildArouse',5],
   ['guildPhysicalReduction',3],['guildMagicReduction',3],['guildExperience',8]]){
   const level=rawAttributes[key];
   if(Number.isInteger(level)&&level>=0&&level<=limit&&
    (key!=='allyHealingLevel'||level>=1))safe.attributeBuffs[key]=level;
  }
  if(Number.isInteger(rawAttributes.honorTitle)&&rawAttributes.honorTitle>=0&&
    rawAttributes.honorTitle<window.PandoraOSCalculator.honorTitles.length){
   safe.attributeBuffs.honorTitle=rawAttributes.honorTitle;
   safe.attributeBuffs.honorCuriosity=rawAttributes.honorTitle===1;
  }else{
   // Pre-0.86 shared builds had only a boolean Honor switch.
   safe.attributeBuffs.honorCuriosity=rawAttributes.honorCuriosity===true;
  }
  if(typeof rawAttributes.priestEnabled==='boolean')safe.attributeBuffs.priestEnabled=rawAttributes.priestEnabled;
  for(const key of ['allyRegeneration','allyRestoration','combatFreeWind',
   'mounted','priestEncouragement'])
   if(rawAttributes[key]===true)safe.attributeBuffs[key]=true;
  if(rawAttributes.priestGratia===true)safe.attributeBuffs.priestGratia=true;
  if(rawAttributes.priestLapisMedio===true)safe.attributeBuffs.priestLapisMedio=true;
  safe.attributeBuffs.proelium=rawAttributes.proelium===true;
  safe.attributeBuffs.potionEffectsEnabled=rawAttributes.potionEffectsEnabled===true;
  // Preserve the historical Jo-Eun rune boolean for old snapshot compatibility.
  // The current OS calculator does not activate this unverified legacy effect.
  safe.attributeBuffs.runeJoEun=rawAttributes.runeJoEun===true;
  safe.attributeBuffs.remakedSkillIds=window.PandoraRemakedBuffs?.selectedIds(
   rawAttributes.remakedSkillIds)||[];
  if(Array.isArray(rawAttributes.resistanceSkillIds)){
   // Keep canonical saved identities even while their source is unavailable.
   // The unchanged reader still decides whether any effect can be applied.
   safe.attributeBuffs.resistanceSkillIds=window.PandoraOSCalculator.resistanceSkillSelection({
    skillCatalog:catalog.skills||{},selected:rawAttributes.resistanceSkillIds}).ids;
  }
  for(const key of ['combatWarCry','combatRage','combatDefender','combatLunge',
   'combatWindAssist','combatWindBlessing','combatConcentration','nextMagicConcentration'])
   if(rawAttributes[key]===true)safe.attributeBuffs[key]=true;
  if(safe.attributeBuffs.combatRage===true)safe.attributeBuffs.combatDefender=false;
 }
 // Match the current hero's race-owned selection, including exact decimal
 // IDs in older saves. Containers must never acquire identity via String().
 if(['number','string'].includes(typeof original.racialPassiveId))
  safe.racialPassiveId=window.PandoraGameNavigation.canonicalRacialPassiveId(
   catalog.racialPassives,safe.race,original.racialPassiveId);
 if(typeof catalog!=='undefined'&&catalog?.live===true&&
  catalog.equipment&&catalog.souls)
  window.PandoraEquipmentPlan.reconcileSoulOwnership(
   safe,catalog.equipment,catalog.souls);
 return safe;
}
// Shared-link dialogs sit outside the saved-build panel's locale walker.
// Translate fixed UI copy, never the user's custom build name.
const sharedText=(ru,en)=>lang==='en'?en:ru;
function isVerifiedSharedBuild(share,expectedData){
 if(!share||share.schema!==1||share.type!=='build'||
  !share.data||typeof share.data!=='object'||Array.isArray(share.data))return false;
 try{return window.PandoraBuildLibraryMerge.same(
  {name:'',data:share.data},{name:'',data:expectedData})}
 catch{return false}
}
// A repeated Share click must never start duplicate writes, consume another
// daily short-link slot, or let a late response overwrite the current card.
// Build identity persists across UI rerenders. A new card must not bypass the
// rate-limit-protecting single-flight guard of a pending share request.
const pendingShareRequests=new Map();
async function createShared(build,host){
 if(!build||!host||!host.isConnected)return;
 if(!requireBuildAccount())return;
 const viewerToken=window.PandoraAccountUI?.token(),viewerOwner=libraryScopeId();
 if(!viewerToken)return;
 const buildId=build.id,requestKey=viewerOwner+'|'+buildId;
 const previous=pendingShareRequests.get(requestKey);
 if(previous?.token===viewerToken&&previous.revision===build.at){
  if(previous.host!==host){
   // The same saved revision was rendered in another DOM card. Transfer the
   // pending result rather than starting a new POST or stranding the user.
   previous.host=host;
   previous.reconnect?.();
  }
  return;
 }
 // Same ID with a newer revision (or a different login token) is a new share.
 // Retired operations cannot paint the current card or unlock its request.
 const operation={token:viewerToken,revision:build.at,host,reconnect:null};
 pendingShareRequests.set(requestKey,operation);
 const currentHost=()=>operation.host?.isConnected?operation.host:null;
 const sameViewer=()=>Boolean(currentHost()&&
  window.PandoraAccountUI?.token()===viewerToken&&
  libraryScopeId()===viewerOwner);
 const currentRequest=()=>sameViewer()&&pendingShareRequests.get(requestKey)===operation;
 // Render detached authored text before insertion. The generic library
 // translator annotates only standalone literal copy, never a link or name.
 const showShareCopy=(literal,kind='muted')=>{
  if(!currentRequest())return;
  const row=h('div',{class:'share-editorial-row'},
   h('p',{class:kind,text:literal}));
  window.PandoraUILocale?.localize(row,lang);
  const target=currentHost();
  if(target){
   target.replaceChildren(row);
   if(adminEditing&&adminToken)bindAccountCopyEditors(row);
  }
 };
 operation.reconnect=()=>showShareCopy('Создаём ссылку из последней сохранённой облачной версии…');
 try{
  if(build.localOnly===true){
   showShareCopy('Сначала откройте эту локальную копию и явно сохраните её через «Перезаписать».',
    'build-share-error');
   return;
  }
  // The local copy must be immutable for the entire publication handshake.
  // It is a JSON library record; invalid/cyclic data fail without network IO.
  const expectedData=JSON.parse(JSON.stringify(build.data));
  sanitizeSharedState(expectedData);
  showShareCopy('Создаём ссылку из последней сохранённой облачной версии…');
  const response=await apiRequest('/api/shared',{schema:1,type:'build',buildId},
   viewerToken);
  if(!currentRequest())return;
  if(!/^[A-Za-z0-9_-]{11}$/.test(response.id||''))throw Error('Некорректная ссылка');
  // Read back using the same account, not a new token from an unrelated login.
  const check=await apiRequest('/api/shared/'+response.id,null,viewerToken);
  if(!currentRequest())return;
  if(!isVerifiedSharedBuild(check?.share,expectedData))
   throw Error('Ссылка не подтвердила выбранный билд. Попробуйте ещё раз.');
  const url=location.origin+location.pathname+'#b/'+response.id;
  const message=h('div',{class:'share-result'});
  const field=h('input',{type:'text',readOnly:true,value:url,'aria-label':'Ссылка на билд'});
  const copy=h('button',{type:'button',class:'button-action primary',text:'Скопировать ссылку',
   onclick:async()=>{
    // After a verified GET, the request leaves pendingShareRequests. Copying
    // is a separate user action: validate the LIVE button and its owner,
    // not the already completed network request's single-flight lock.
    const visibleOwner=()=>copy.isConnected&&
     window.PandoraAccountUI?.token()===viewerToken&&
     libraryScopeId()===viewerOwner;
    if(!visibleOwner())return;
    try{await navigator.clipboard.writeText(url);
     if(visibleOwner())copy.textContent=window.PandoraUILocale?.ui('✓ Скопировано',lang)||'✓ Скопировано';
    }catch{
     if(!visibleOwner())return;
     field.focus();field.select();
     copy.textContent=window.PandoraUILocale?.ui(
      'Ссылка выделена — скопируй через меню или Ctrl+C',lang)||
      'Ссылка выделена — скопируй через меню или Ctrl+C';
    }
   }});
  // Author-owned copy stays separate from account data and action controls.
  const titleCopy=h('div',{class:'share-result-copy-row'},
   h('p',{text:response.reused?'Ссылка на билд уже создана.':'Ссылка на билд создана.'}));
  const explanation=h('div',{class:'share-result-copy-row'},
   h('p',{class:'muted',text:'Ссылка хранит снимок на момент публикации. После удаления оригинального билда она перестанет работать.'}));
  message.append(titleCopy,field,copy,explanation);
  window.PandoraUILocale.localize(message,lang);
  if(!currentRequest())return;
  const target=currentHost();
  if(target){
   target.replaceChildren(message);
   if(adminEditing&&adminToken)bindAccountCopyEditors(message);
  }
 }catch(error){
  // Old owner responses are silently discarded even when the Worker rejects.
  if(!currentRequest())return;
  // Server details are runtime data, not D1-editable authored copy.
  const prefix=h('span',{class:'share-error-intro',text:'Не удалось создать ссылку:'});
  window.PandoraUILocale?.localize(prefix,lang);
  const detail=h('span',{class:'share-runtime-detail',
   text:' '+(window.PandoraUILocale?.ui(error.message,lang)||error.message)});
  const row=h('div',{class:'share-editorial-row build-share-error'},[prefix,detail]);
  const target=currentHost();
  if(target){
   target.replaceChildren(row);
   if(adminEditing&&adminToken)bindAccountCopyEditors(row);
  }
 }finally{
  // An old response must never release a replacement request for a new save.
  if(pendingShareRequests.get(requestKey)===operation)
   pendingShareRequests.delete(requestKey);
 }
}
function openSharedSnapshot(share){
 if(!requireBuildAccount({shared:true}))return;
 if(!share||share.schema!==1||!['build','library'].includes(share.type))throw Error('Неподдерживаемая ссылка');
 const clear=()=>{if(location.hash.startsWith('#b/'))history.replaceState(history.state,'',location.pathname+location.search)};
 // Bind the confirmation to the original signed-in owner.
 const viewerToken=window.PandoraAccountUI.token(),viewerOwner=libraryScopeId();
 const sameViewer=()=>window.PandoraAccountUI?.token()===viewerToken&&
  libraryScopeId()===viewerOwner;
 const verifyViewer=()=>{
  if(sameViewer())return true;
  showStudioToast(sharedText(
   'Аккаунт изменился. Открой ссылку снова, чтобы выбрать нужный аккаунт.',
   'Your account changed. Open the link again to select the correct account.'),'warning');
  return false;
 };
 if(share.type==='library'){
  if(!Array.isArray(share.data)||!share.data.length||share.data.length>30)throw Error('Неверная библиотека');
  const added=share.data.map(v=>({id:newId(),name:String(v.name||'Билд').slice(0,70),
   data:sanitizeSharedState(v.data)}));
  const view=h('div',{class:'shared-receiver-dialog'});
  const importCountLabel=h('span',{class:'shared-import-count-label',
   text:'Билдов по ссылке:'});
  window.PandoraUILocale?.localize(importCountLabel,lang);
  // The counter stays live and entirely outside owner-editable content.
  const importCount=h('p',{class:'shared-import-count'},[
   importCountLabel,
   h('span',{class:'shared-import-count-value',text:' '+added.length+'.'})
  ]);
  const importNote=h('p',{class:'muted shared-receiver-note',
   text:'Текущий герой и сохранённые билды не изменятся. Новые копии добавятся в «Мои билды».'});
  window.PandoraUILocale?.localize(importNote,lang);
  // The count is always live data and must never be part of editable copy.
  view.append(importCount,h('div',{class:'shared-receiver-copy-row'},importNote),
   h('div',{class:'build-signin-actions'},[
    h('button',{type:'button',class:'button-action primary',
     text:sharedText('Добавить в мои билды','Add to My Builds'),onclick:()=>{
      if(!verifyViewer())return;
      if(builds.length+added.length>200){
       showStudioToast(sharedText(
        'В библиотеке может быть до 200 билдов. Удали ненужные и повтори.',
        'Your library holds up to 200 builds. Delete unused builds and try again.'),'warning');
       return;
      }
      // These are new local IDs, not the sender's historical records. Their
      // dates begin at explicit confirmation, after the account/capacity gates.
      const confirmed=[];
      for(const entry of added)confirmed.push({...entry,at:Date.now(),
       createdAt:window.PandoraBuildLibraryMerge.nextCreationStamp([...builds,...confirmed])});
      const next=[...builds,...confirmed];
      try{
       window.PandoraBuildScope.setOwned(localStorage,libraryScopeId(),
        'ps-build-library.v1',JSON.stringify(next));
      }catch{
       showStudioToast(sharedText(
        'Не удалось добавить билды: браузер не сохранил их. Освободи место и повтори.',
        'Could not add builds: the browser could not save them. Free up space and retry.'),'error');
       return;
      }
      builds=next;libraryChangeId++;
      const batchOwner=libraryScopeId(),batchGeneration=libraryChangeId;
      $('modalRoot').hidden=true;clear();changeTab('builds');
      reportCloudStatus(sharedText(
       'Новые билды сохранены в браузере · проверяем облако…',
       'New builds saved in this browser · checking cloud…'));
      void uploadSharedBuildBatch(confirmed,batchOwner,batchGeneration);
     }}),
    h('button',{type:'button',class:'button-action',
     text:sharedText('Отмена','Cancel'),onclick:()=>{
      $('modalRoot').hidden=true;clear();
     }})
   ]));
  modal(sharedText('Добавить билды по ссылке?','Add builds from link?'),view);
  if(adminEditing&&adminToken)bindAccountCopyEditors(view);
  return;
 }
 const incoming=sanitizeSharedState(share.data);
 const savedCurrent=builds.find(b=>b.id===activeBuildId)||null;
 const currentName=String(state.name||sharedText('Новый герой','New hero')).trim().slice(0,70)||
  sharedText('Новый герой','New hero');
 const incomingName=String(incoming.name||sharedText('Без названия','Unnamed build')).trim().slice(0,70)||
  sharedText('Без названия','Unnamed build');
 const view=h('div',{class:'shared-receiver-dialog shared-open-dialog'});
 const openNote=h('p',{class:'muted shared-receiver-note',
  text:'Сохранённые в «Мои билды» записи при этом не удаляются.'});
 const unsavedWarning=h('p',{class:'muted shared-receiver-note',
  text:'Если открыть без сохранения, последние несохранённые изменения текущего билда будут потеряны.'});
 window.PandoraUILocale?.localize(openNote,lang);
 window.PandoraUILocale?.localize(unsavedWarning,lang);
 // Both build names are runtime data and must never be D1-editable copy.
 view.append(
  h('div',{class:'shared-build-transition'},[
   h('div',{class:'shared-build-identity shared-build-current'},[
    h('small',{text:sharedText('Сейчас открыт','Currently open')}),
    h('strong',{class:'shared-current-name',text:currentName})
   ]),
   h('span',{class:'shared-build-transition-arrow','aria-hidden':'true',text:'→'}),
   h('div',{class:'shared-build-identity shared-build-incoming'},[
    h('small',{text:sharedText('Билд по ссылке','Build from link')}),
    h('strong',{class:'shared-personal-name',text:incomingName})
   ])
  ]),
  h('p',{class:'shared-build-replacement',
   text:sharedText('Открытие билда «','Opening build “')+incomingName+
    sharedText('» заменит текущий билд «','” will replace the current build “')+currentName+
    sharedText('» в редакторе.','” in the editor.')}),
  h('div',{class:'shared-receiver-copy-row shared-unsaved-warning-row'},unsavedWarning),
  h('div',{class:'shared-receiver-copy-row'},openNote)
 );
 const apply=()=>{
  if(!verifyViewer()||!requireBuildAccount({shared:true})||
   !switchActiveDraft(incoming,null))return false;
  $('modalRoot').hidden=true;$('modalRoot').replaceChildren();
  clear();render();changeTab('character');
  return true;
 };
 const saveHint=(savedCurrent?
  sharedText('Перезапишем текущий сохранённый билд «','Overwrite the currently saved build “'):
  sharedText('Текущий билд ещё не сохранён. Создадим запись «','The current build has no saved entry. Create a saved build “'))+
  currentName+sharedText('» в «Мои билды», затем откроем «','” in My Builds, then open “')+
  incomingName+sharedText('». Изменения записываются в браузер и отдельно синхронизируются с облаком.',
   '”. Changes are saved locally first and synchronized with the cloud separately.');
 const discardHint=sharedText('Откроем «','Open “')+incomingName+
  sharedText('» вместо «','” instead of “')+currentName+
  sharedText('» без перезаписи текущего сохранения. Несохранённые изменения пропадут. Сохранённые билды останутся.',
   '” without overwriting your current save. Unsaved changes will be lost. Saved builds stay intact.');
 const cancelHint=sharedText('Оставить открытым «','Keep “')+currentName+
  sharedText('» без изменений.','” open without changing it.');
 const hintButton=(text,hint,action,kind='')=>{
  const button=h('button',{type:'button',class:'button-action'+kind,
   text,'aria-description':hint,onclick:action});
  window.PandoraGuideTooltip?.attach(button,hint,{hoverDelay:280});
  return button;
 };
 view.append(
  h('div',{class:'shared-open-actions'},[
   hintButton(savedCurrent?
     sharedText('Сохранить текущий и открыть','Save current and open'):
     sharedText('Сохранить новый и открыть','Save new and open'),
    saveHint,()=>{if(verifyViewer()){if(saveBuild(state.name||currentName,savedCurrent?.id||null))apply()}},' primary'),
   hintButton(sharedText('Открыть без сохранения','Open without saving'),
    discardHint,apply)
  ]),
  h('div',{class:'shared-open-cancel'},
   hintButton(sharedText('Отмена','Cancel'),cancelHint,()=>{
    $('modalRoot').hidden=true;clear();
   }))
 );
 modal(sharedText('Открыть билд по ссылке?','Open build from link?'),view);
 if(adminEditing&&adminToken)bindAccountCopyEditors(view);
}
let studioToastTimer=null;
// Ignore obsolete replies when the same shared URL is reopened before an older GET resolves.
let sharedHashRequestId=0;
function showStudioToast(message,tone='warning'){
 const statusKey=window.PandoraUILocale?.literalKey?.(message);
 const authoredKey=statusKey?.startsWith('status')?statusKey:null;
 let root=document.getElementById('studioToast');
 if(!root){root=h('div',{id:'studioToast',class:'studio-toast','aria-live':'polite',role:'status'});document.body.append(root)}
 clearTimeout(studioToastTimer);
 root.className='studio-toast '+tone;
 root.replaceChildren(h('div',{class:'studio-toast-content'},[
  h('strong',{text:window.PandoraUILocale?.ui(
   tone==='success'?'Готово':tone==='error'?'Ошибка':'Уведомление',lang)}),
  h('p',{text:window.PandoraUILocale?.ui(message,lang)||message,
   ...(authoredKey?{'data-owner-copy-key':authoredKey}:{})})
 ]));
 const close=()=>{root.hidden=true;root.replaceChildren()};
 root.append(h('button',{type:'button',class:'studio-toast-ok',text:'ОК',onclick:close}));
 root.hidden=false;
 if(authoredKey&&adminEditing&&adminToken){
  // No auto-dismiss while the owner is editing a short authored notice.
  // Runtime/server diagnostics remain non-editable and time out normally.
  bindAccountCopyEditors(root);
 }else studioToastTimer=setTimeout(close,8500);
}
// Only user-facing, whitelisted D1-owned toast copy can be retranslated.
// Raw server errors and values containing build names must remain untouched.
function refreshOpenAuthoredToast(){
 const root=document.getElementById('studioToast');
 if(!root||root.hidden)return;
 const textNode=root.querySelector('.studio-toast-content [data-owner-copy-key]');
 if(!textNode)return;
 const locale=window.PandoraUILocale,key=textNode.dataset.ownerCopyKey;
 if(!locale?.fieldKey?.(key))return;
 // Switching language while typing must not destroy the input or send its
 // original RU text into the EN field. The edit captures its starting locale.
 if(textNode.nextElementSibling?.classList?.contains('ui-content-edit-host'))return;
 textNode.textContent=locale.text(key,lang);
 const heading=root.querySelector('.studio-toast-content>strong');
 if(heading)heading.textContent=locale.ui(root.classList.contains('success')?'Готово':
  root.classList.contains('error')?'Ошибка':'Уведомление',lang);
}
async function restoreSharedHash(){
 const match=location.hash.match(/^#b\/([A-Za-z0-9_-]{11})$/);
 if(!match)return;
 const currentRequest=++sharedHashRequestId;
 if(!window.PandoraAccountUI?.isLoggedIn()){
  requireBuildAccount({shared:true});return;
 }
 const sessionToken=window.PandoraAccountUI.token();
 try{
  const incoming=await apiRequest('/api/shared/'+match[1],null,sessionToken);
  if(currentRequest===sharedHashRequestId&&
   window.PandoraAccountUI?.token()===sessionToken&&location.hash==='#b/'+match[1])
   openSharedSnapshot(incoming.share);
 }catch(error){
  // Neither a departed URL nor an older attempt for the same URL may show an error.
  if(currentRequest!==sharedHashRequestId||
   window.PandoraAccountUI?.token()!==sessionToken||
   location.hash!=='#b/'+match[1])return;
  const removed=error.httpStatus===404||error.httpStatus===410;
  const message=error.httpStatus===410&&error.reason==='deleted'?
   'Владелец удалил этот билд. Ссылка больше не существует.':
   error.httpStatus===410&&error.reason==='legacy'?
   'Ссылка устарела. Попросите владельца поделиться билдом заново.':
   error.httpStatus===410&&error.reason==='invalid'?
   'Ссылка на билд повреждена. Попросите владельца создать новую.':
   error.httpStatus===404?
   'Билд по ссылке не найден. Возможно, адрес неверный.':
   'Не получилось загрузить билд. Проверь соединение и попробуй снова.';
  showStudioToast(message,removed?'warning':'error');
  if(removed&&location.hash==='#b/'+match[1])
   history.replaceState(history.state,'',location.pathname+location.search);
 }
}
function modal(title,content){
 // A shared build or another dialog takes over the workspace immediately.
 // Do not leave an inert page from the previous hero behind that dialog.
 window.PandoraHeroBookLoader?.stopBinding?.();
 const canClose=arguments[2]?.canClose||(()=>true);
 const root=$('modalRoot'),origin=document.activeElement;
 root.replaceChildren();root.hidden=false;
 const box=h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-label':title});
 const close=()=>{
  if(!canClose())return;
  root.hidden=true;root.replaceChildren();
  if(origin?.isConnected&&typeof origin.focus==='function')
   origin.focus({preventScroll:true});
 };
 const heading=h('h2',{text:title,tabindex:'-1'});
 box.append(h('button',{type:'button',class:'button-action close',
  text:sharedText('× Закрыть','× Close'),onclick:close}),heading,content);
 root.append(box);
 root.onclick=e=>{if(e.target===root)close()};
 box.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();close();return;
  }
  if(event.key!=='Tab')return;
  const controls=[...box.querySelectorAll(
   'button:not(:disabled),input:not(:disabled),select:not(:disabled),'+
   'textarea:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])'
  )].filter(node=>!node.hidden&&node.getClientRects().length>0);
  if(!controls.length){event.preventDefault();heading.focus();return}
  const first=controls[0],last=controls[controls.length-1],active=document.activeElement;
  if(event.shiftKey&&(active===first||active===heading)){
   event.preventDefault();last.focus({preventScroll:true});
  }else if(!event.shiftKey&&(active===last||active===heading)){
   event.preventDefault();first.focus({preventScroll:true});
  }
 });
 // Focus a non-action heading, not a destructive confirmation button.
 heading.focus({preventScroll:true});
 return box;
}
async function apiRequest(path,body,token=adminToken,{verifyUncertain=false}={}) {
 const editingWrite=Boolean(body)&&/^\/api\/admin\/(?:override|reset)$/.test(path);
 // The last D1 snapshot read by this editor is the precondition for every
 // owner write, including inline edits, list edits, deletion and Undo.
 // Never derive it from the new patch; remote changes must cause HTTP 409.
 const requestBody=editingWrite&&typeof body.key==='string'?
  {...body,expectedValue:activeOverride(body.key)}:body;
 const finishOwnerWrite=(message='')=>{
  if(!editingWrite)return;
  ownerWritePendingCount=Math.max(0,ownerWritePendingCount-1);
  if(message)ownerSaveError=message;
  // Never let a late successful write hide another failed field.
  ownerSaveState=ownerWritePendingCount>0?'saving':
   ownerSaveError?'error':'saved';
  refreshOwnerUI();
 };
 if(editingWrite){
  if(ownerWritePendingCount===0)ownerSaveError='';
  ownerWritePendingCount++;
  ownerSaveState='saving';refreshOwnerUI();
 }
 // Owner CAS / admin actions must never remain indefinitely "saving" when
 // Worker headers arrive but its JSON body stalls. GETs and POSTs share one
 // request-wide deadline; an uncertain POST is NEVER automatically retried.
 const signal=AbortSignal.timeout(body?30000:22000);
 const untilAbort=window.PandoraStudioOnlineGate.untilAbort;
 let response,parsed=null;
 // Only explicitly opted-in Wiki saves may resolve an ambiguous POST via a
 // fresh read-only D1 observation. Never retry the POST, change its CAS
 // precondition or accept a cached catalog snapshot as proof of success.
 const verifyOwnerReadback=async()=>{
  const isDelete=path==='/api/admin/reset';
  if(!verifyUncertain||
     !['/api/admin/override','/api/admin/reset'].includes(path)||
     typeof requestBody?.key!=='string'||
     (isDelete?typeof requestBody.expectedValue!=='string':
      typeof requestBody.value!=='string'))return null;
  try{
   const checkSignal=AbortSignal.timeout(12000);
   const check=await untilAbort(()=>fetch(API+'/api/overrides',{
    method:'GET',cache:'no-store',
    signal:checkSignal
   }),checkSignal);
   if(!check?.ok)return null;
   const remote=await untilAbort(()=>check.json(),checkSignal);
   if(!remote?.values||Array.isArray(remote.values)||
      typeof remote.values!=='object')return null;
   if(isDelete){
    // Only a fresh public snapshot proving the key is ABSENT can confirm
    // a lost reset acknowledgement. A different value remains a conflict.
    if(Object.hasOwn(remote.values,requestBody.key))return null;
    return {ok:true,conditional:true,key:requestBody.key,
     deleted:true,verifiedReadback:true};
   }
   if(!Object.hasOwn(remote.values,requestBody.key)||
      remote.values[requestBody.key]!==requestBody.value)return null;
   return {ok:true,conditional:true,key:requestBody.key,
    value:requestBody.value.trim(),verifiedReadback:true};
  }catch{return null}
 };
 try {
  const request=body||path!=='/api/overrides'?fetch:window.PandoraStudioLiveRead.get;
  response=await untilAbort(()=>request(API+path,{
   method:body?"POST":"GET",
   headers:{"Content-Type":"application/json",...(token?{"Authorization":"Bearer "+token}:{})},
   ...(requestBody?{body:JSON.stringify(requestBody)}:{}),signal
  }),signal);
  if(!response||typeof response.ok!=='boolean')
   throw Error('Invalid Worker response');
  // A syntactically malformed reply still follows the existing invalid-ack
  // path. Cancellation is different: it cannot be reported as a successful
  // empty acknowledgment or leave ownerWritePendingCount above zero.
  try{parsed=await untilAbort(()=>response.json(),signal)}
  catch(error){if(signal.aborted)throw error}
 } catch {
  if(path.startsWith('/api/admin/')){
   const confirmed=await verifyOwnerReadback();
   if(confirmed){finishOwnerWrite();return confirmed}
   finishOwnerWrite('Cloudflare Worker недоступен');
   throw new Error('Нет соединения с Cloudflare Worker. Проверь сервер.');
  }
  throw new Error(lang==='en'?
   'Cannot connect right now. Check your connection and try again.':
   'Не удалось подключиться. Проверь соединение и повтори попытку.');
 }
 // Catalog sources and other read-only endpoints legitimately return
 // JSON arrays. Do not coerce those into empty objects while validating
 // the *separate* owner-write acknowledgment contract below.
 const data=parsed===null?{}:parsed;
 if(!response.ok){
  // CAS 409 can mean a previous POST committed and only its acknowledgment
  // vanished. A byte-exact fresh readback proves the desired D1 state;
  // any different value stays an explicit conflict with no overwrite.
  const confirmed=(response.status===409||response.status>=500)?
   await verifyOwnerReadback():null;
  if(confirmed){finishOwnerWrite();return confirmed}
  const conflict=response.status===409&&data.code==='OWNER_EDIT_CONFLICT';
  const outdated=response.status===428&&data.code==='OWNER_CLIENT_UPDATE_REQUIRED';
  const rawError=data.error||(lang==='en'?
   'Server error HTTP ':'Ошибка сервера HTTP ')+response.status;
  const publicError=!path.startsWith('/api/admin/')&&
   /\b(?:Cloudflare|D1|CAS|Worker|ADMIN_SETUP_TOKEN|JSON)\b|\/api\//i.test(rawError)?
   (lang==='en'?'Service temporarily unavailable. Try again later.':
    'Сервис временно недоступен. Повтори попытку позже.'):rawError;
  const message=conflict?(lang==='en'?
   'This entry was changed in another window. Refresh the page before trying again.':
   'Эту запись уже изменили в другом окне. Обнови страницу и повтори правку.'):
   outdated?(lang==='en'?'This editor is out of date. Refresh the page before saving.':
    'Редактор устарел. Обнови страницу перед сохранением.'):
   publicError;
  const error=new Error(message);
  error.httpStatus=response.status;error.reason=data.reason||data.code||null;
  error.sourceDataset=data.sourceDataset||null;
  finishOwnerWrite(error.message)
  if(response.status===401&&token&&token===adminToken&&path.startsWith('/api/admin/')){
   // The editor session is invalid. A player account uses a different token
   // and must never be signed out by this administrator-only failure.
   adminToken='';adminEditing=false;ownerEdits.length=0;
   closeInlineEditor();updateAdminHint();
  }
  throw error;
 }
 if(editingWrite){
  // The HTTP status alone does not prove that the conditional D1 write
  // completed. A broken Worker adapter or partial JSON must fail closed:
  // never update local overrides, history or the "Saved" indicator.
  const valid=data.ok===true&&data.conditional===true&&
   data.key===requestBody.key&&(
    path==='/api/admin/reset'?data.deleted===true:
    data.value===String(requestBody.value).trim()
   );
  if(!valid){
   const confirmed=await verifyOwnerReadback();
   if(confirmed){finishOwnerWrite();return confirmed}
   const error=new Error(lang==='en'?
    'The server did not confirm the D1 save. Your edit is still here; try again.':
    'Сервер не подтвердил сохранение в D1. Правка осталась в поле — повтори.');
   error.reason='OWNER_WRITE_UNCONFIRMED';
   finishOwnerWrite(error.message);
   throw error;
  }
 }
 finishOwnerWrite()
 return data;
}
function showAdmin(){const body=h('div');body.append(h('p',{class:'muted',text:adminToken?'Режим редактора подтверждён сервером. Изменения сохраняются в Cloudflare D1.':'Вход администратора защищён сервером Cloudflare Worker. Никаких паролей в GitHub Pages нет.'}));if(adminToken){body.append(h('button',{class:'button-action',text:'Игровой каталог',onclick:showCatalogImport}));body.append(h('button',{class:'button-action',text:'Очки за уровни',onclick:showOwnerLevelProgression}));body.append(h('button',{class:'button-action',text:'Копия правок в GitHub (необязательно)',onclick:showOwnerGitHubExport}));body.append(h('button',{class:'button-action primary',text:adminEditing?'Выключить редактирование':'Включить редактирование',onclick:()=>{if(adminEditing&&!ownerMayLeaveEditing())return;adminEditing=!adminEditing;$('modalRoot').hidden=true;render();updateAdminHint()}}),h('button',{class:'button-action',text:'Выйти',onclick:async()=>{if(!ownerMayLeaveEditing())return;try{await apiRequest('/api/admin/logout',{})}catch{}adminToken='';adminEditing=false;ownerEdits.length=0;closeInlineEditor();$('modalRoot').hidden=true;render();updateAdminHint()}}));modal('Управление сайтом',body);return}
 const user=h('input',{value:'administrator',readOnly:true}),password=h('input',{type:'password',placeholder:'Пароль администратора',autocomplete:'current-password'}),setup=h('input',{type:'password',placeholder:'Одноразовый секрет первичной настройки (если ещё нет пароля)'}),feedback=h('div',{class:'error'}),go=h('button',{class:'button-action primary',text:'Войти'});go.onclick=async()=>{
 if(go.disabled)return;
 go.disabled=true;feedback.textContent='';
 try{
  if(!password.value||password.value.length<12)throw Error('Нужен пароль от 12 символов');
  const data=await apiRequest(setup.value?'/api/admin/setup':'/api/admin/login',
   setup.value?{username:'administrator',password:password.value,setupToken:setup.value}:
    {username:'administrator',password:password.value},'');
  if(typeof data?.token!=='string'||!data.token)throw Error('Не подтверждён токен владельца');
  // Never mount an unstyled owner drawer while owner-only styles are loading
  // or have failed. A failed CSS GET leaves login visible and retryable;
  // the token is not installed into the owner editor until styles are ready.
  const ownerStyles=window.PandoraStudioOwnerStyles;
  const ownerTools=window.PandoraStudioOwnerToolsLoader;
  if(!ownerStyles?.ensure||!ownerTools?.ensureBilingual)
   throw Error('Инструменты владельца недоступны. Повтори вход.');
  // CSS and bilingual owner data do not depend on each other. Load both,
  // then and only then grant editing to this verified Worker token.
  await Promise.all([ownerStyles.ensure(),ownerTools.ensureBilingual()]);
  adminToken=data.token;adminEditing=true;
  $('modalRoot').hidden=true;render();updateAdminHint();
 }catch(e){feedback.textContent=e.message}
 finally{go.disabled=false}
};body.append(h('label',{text:'Логин'}),user,h('label',{text:'Пароль'}),password,h('label',{text:'Первичная настройка (заполняется только один раз)'}),setup,go,feedback,h('p',{class:'muted',text:'Первичная настройка требует секрет ADMIN_SETUP_TOKEN, созданный владельцем в настройках Worker. Это защищает имя administrator от захвата посторонними.'}));const checkApi=h('button',{type:'button',class:'button-action',text:'Проверить Cloudflare API',onclick:async()=>{feedback.textContent='Проверяю сервер…';try{const result=await apiRequest('/api/health',null,'');feedback.textContent=result.status==='ok'?'Worker отвечает, D1 подключена.':'Ответ сервера: '+JSON.stringify(result)}catch(e){feedback.textContent=e.message}}});body.append(checkApi);modal('Служебный вход',body)}
function updateAdminHint(){
 const verifiedOwner=Boolean(adminEditing&&adminToken);
 let indicator=$('authState');
 if(verifiedOwner&&!indicator){
  indicator=h('span',{id:'authState',class:'owner-session-state',role:'status'});
  document.querySelector('.header-actions')?.prepend(indicator);
 }
 if(indicator){
  if(!verifiedOwner)indicator.remove();
  else {indicator.hidden=false;indicator.textContent='✎ Редактор';}
 }
 document.querySelectorAll('[data-edit-key]').forEach(el=>
  el.classList.toggle('admin-edit',verifiedOwner));
 if(typeof bindStaticUICopyEditors==='function')bindStaticUICopyEditors();
 if(typeof bindAccountCopyEditors==='function'){
  bindAccountCopyEditors(document.getElementById('accountPanel'));
  if(activeTab==='builds')bindAccountCopyEditors(document.getElementById('detailContent'));
  bindAccountCopyEditors(document.getElementById('studio-update-banner'));
 }
 refreshOwnerUI();
 globalThis.PandoraStudioUpdateBanner?.refresh?.();
}

// Stable UI labels are edited where they appear, never in an admin dialog.
// Existing specialized origin/path editors retain priority over generic labels.
// Preserve ordinary single-click actions while allowing double-click on the
// caption itself. Only mouse clicks inside owner-editable action labels are
// deferred; keyboard and programmatic clicks stay immediate.
// Only one deferred owner-caption action may exist across the whole page.
// When the user starts interacting elsewhere before that timeout, cancel the
// obsolete navigation/action rather than letting it redraw the next editor
// or silently discard an unsaved Monster/Map/NPC creation form.
let pendingOwnerCaptionAction=null;
document.addEventListener('pointerdown',event=>{
 const pending=pendingOwnerCaptionAction;
 if(pending&&!pending.button.contains(event.target))pending.cancel();
},true);
// Multiple independent D1 captions may share one real button/summary.
// Keep one delegated click guard and register every eligible caption; never
// attach duplicate listeners or let an older child suppress a newer editor.
const ownerCaptionActionTargets=new WeakMap();
function ownerCaptionActionGuard(button,caption){
 if(!button||!caption)return;
 let captions=ownerCaptionActionTargets.get(button);
 if(!captions){
  captions=new Set();
  ownerCaptionActionTargets.set(button,captions);
 }
 captions.add(caption);
 if(button.dataset.ownerCaptionActionGuard==='1')return;
 button.dataset.ownerCaptionActionGuard='1';
 let timer=null,queuedCaption=null;
 const cancel=()=>{
  if(timer!==null){clearTimeout(timer);timer=null}
  queuedCaption=null;
  delete button.dataset.ownerCaptionPending;
  if(pendingOwnerCaptionAction?.button===button)pendingOwnerCaptionAction=null;
 };
 button.addEventListener('click',event=>{
  // Keyboard/programmatic clicks (detail=0) still act immediately.
  if(!event.detail){
   if(pendingOwnerCaptionAction)pendingOwnerCaptionAction.cancel();
   return;
  }
  if(!adminEditing||!adminToken)return;
  const activeCaption=[...captions].find(item=>item.contains(event.target));
  if(!activeCaption){
   // Runtime numbers/markers remain immediate native actions. Cancel the
   // older delayed caption click before it can run a second time.
   if(pendingOwnerCaptionAction)pendingOwnerCaptionAction.cancel();
   return;
  }
  if(event.target.closest?.('[data-owner-text-field],.wiki-inline-input')){
   cancel();event.preventDefault();event.stopImmediatePropagation();return;
  }
  if(event.target.closest?.('input,textarea,select'))return;
  event.preventDefault();event.stopImmediatePropagation();
  if(timer!==null){
   const sameCaption=queuedCaption===activeCaption;
   cancel();
   if(sameCaption)return; // Actual double-click, not an action.
  }
  if(pendingOwnerCaptionAction)pendingOwnerCaptionAction.cancel();
  queuedCaption=activeCaption;
  button.dataset.ownerCaptionPending='1';
  pendingOwnerCaptionAction={button,cancel};
  timer=setTimeout(()=>{
   cancel();
   if(button.closest('#stagePicker')?.querySelector('[data-owner-inline-draft],.wiki-inline-input'))return;
   if(button.isConnected&&!button.disabled&&adminEditing&&adminToken&&
    !activeCaption.hidden)button.click();
  },500);
 },true);
}
function bindStaticUICopyEditors(scope=document){
 const locale=window.PandoraUILocale,canEdit=Boolean(adminEditing&&adminToken);
 for(const node of scope.querySelectorAll('[data-i18n]')){
  const key=node.dataset.i18n,id=locale.fieldKey(key);
  if(!id||node.matches('option')||node.id==='originRaceName'||
   node.id==='pathGrowthTab'||node.id==='pathSkillsTab'||
   node.dataset.originCopyBound==='1'||node.dataset.pathCopyBound==='1')continue;
  // Edit the visible caption, never a duplicate pencil beside it.
  const button=node.closest('button,[role="button"]');
  const interactive=node.closest('button,a,summary,input,select,textarea,[role="button"],[role="link"]');
  const target=button||node;
  if(target.nextElementSibling?.classList?.contains('ui-content-edit-host'))continue;
  const obsolete=target.nextElementSibling;
  if(obsolete?.dataset?.uiContentFor===key)obsolete.remove();
  node.classList.toggle('ui-content-editable',canEdit);
  if(!canEdit){
   // Only revert owner-added keyboard affordances on logout.
   if(node.dataset.uiContentTabAdded==='1'){
    node.removeAttribute('tabindex');delete node.dataset.uiContentTabAdded;
   }
   if(node.dataset.uiContentShortcutAdded==='1'){
    node.removeAttribute('aria-keyshortcuts');
    delete node.dataset.uiContentShortcutAdded;
   }
   continue;
  }
  if(!interactive&&!node.hasAttribute('tabindex')){
   node.tabIndex=0;node.dataset.uiContentTabAdded='1';
  }
  if(!node.hasAttribute('aria-keyshortcuts')){
   node.setAttribute('aria-keyshortcuts',interactive?'F2':'F2 Enter');
   node.dataset.uiContentShortcutAdded='1';
  }
  const edit=event=>{
   if(!adminEditing||!adminToken)return;
   event.preventDefault();event.stopPropagation();
   if(target.nextElementSibling?.classList?.contains('ui-content-edit-host'))return;
   const editLang=lang,current=locale.text(key,editLang);
   const host=h('span',{class:'ui-content-edit-host',text:current});
   target.after(host);target.hidden=true;
   editWikiValue(host,current,{
    type:'text',returnFocus:target,
    onCommit:next=>{
     if(next.length>locale.copyLimit(key))
      throw Error(editLang==='en'?'Label is too long':'Надпись слишком длинная');
     return saveGuidePatch('book.'+id,{[editLang]:next});
    },
    onCommitted:()=>{node.textContent=locale.text(key,lang)},
    onFinished:()=>{
     target.hidden=false;host.remove();
     node.textContent=locale.text(key,lang);
    if(key==='originGuide')flushOriginPresentation();
    }
   });
  };
  if(!node.dataset.uiContentBound){
   node.dataset.uiContentBound='1';
   node.addEventListener('dblclick',edit);
   bindOwnerTouchCaption(node,edit,{interactive:true});
   node.addEventListener('keydown',event=>{
    if(event.target!==node)return;
    if(event.key==='F2'||(!interactive&&event.key==='Enter'))
     edit(event);
   });
   if(button)ownerCaptionActionGuard(button,node);
  }
 }
 // An icon-only control may have no visible text: its title mirrors its
 // accessible name, not an independent authorial hover explanation. Owners
 // can edit that SAME semantic RU/EN string via F2 on the focused control.
 // Never add a pencil or hijack the control's native Enter/Space/click.
 for(const node of scope.querySelectorAll('[data-i18n-title]')){
  const next=node.nextElementSibling;
  if(next?.dataset?.uiContentFor===node.dataset.i18nTitle)next.remove();
  const key=node.dataset.i18nTitle;
  if(!locale.fieldKey(key))continue;
  if(!canEdit){
   if(node.dataset.uiTitleShortcutAdded==='1'){
    node.removeAttribute('aria-keyshortcuts');
    delete node.dataset.uiTitleShortcutAdded;
   }
   continue;
  }
  if(!node.hasAttribute('aria-keyshortcuts')){
   node.setAttribute('aria-keyshortcuts','F2');
   node.dataset.uiTitleShortcutAdded='1';
  }
  if(node.dataset.uiTitleBound==='1')continue;
  node.dataset.uiTitleBound='1';
  node.addEventListener('keydown',event=>{
   if(event.key!=='F2'||event.target!==node||!adminEditing||!adminToken)return;
   event.preventDefault();event.stopPropagation();
   if(node.nextElementSibling?.classList?.contains('ui-content-edit-host'))return;
   // Resolve key at edit time: a reused icon can change its accessible copy.
   const currentKey=node.dataset.i18nTitle,id=locale.fieldKey(currentKey);
   if(!id)return;
   const editLang=lang,current=locale.text(currentKey,editLang);
   const host=h('span',{class:'ui-content-edit-host',text:current});
   node.after(host);node.hidden=true;
   editWikiValue(host,current,{
    type:'text',returnFocus:node,
    onCommit:value=>{
     if(value.length>locale.copyLimit(currentKey))
      throw Error(editLang==='en'?'Label is too long':'Надпись слишком длинная');
     return saveGuidePatch('book.'+id,{[editLang]:value});
    },
    onFinished:()=>{
     node.hidden=false;host.remove();
     // The attribute and its accessible equivalent are the same D1 value.
     // Only patch this mounted control; do not remount an open account form.
     for(const [attribute,dataKey] of [
      ['title','i18nTitle'],['aria-label','i18nAriaLabel'],
      ['placeholder','i18nPlaceholder']])
      if(node.dataset[dataKey])
       node.setAttribute(attribute,locale.text(node.dataset[dataKey],lang));
     // This icon's guest copy is authorial, but a signed-in title includes
     // the live account name. Reconcile it without replacing the account form.
     if(node.id==='profileTrigger')window.PandoraAccountUI?.refresh?.();
    }
   });
  });
 }
}

// Edit only semantically keyed authored labels inside the existing account
// panel or saved-build library. Never edit usernames, saved build names,
// credentials, diagnostic responses or live cloud status.
function bindAccountCopyEditors(panel){
 if(!panel||!window.PandoraUILocale)return;
 const locale=window.PandoraUILocale,enabled=Boolean(adminEditing&&adminToken);
 for(const node of panel.querySelectorAll('[data-owner-copy-key]')){
  const key=node.getAttribute('data-owner-copy-key'),id=locale.fieldKey(key);
  if(!id)continue;
  const isAction=node.matches('button,summary,[role="button"]');
  const isLibrary=panel.id!=='accountPanel';
  node.classList.toggle('ui-content-editable',enabled&&!isAction);
  if(!enabled){
   // Revert only owner-added affordances, never author-provided tabindex.
   if(node.dataset.accountCopyTabAdded==='1'){
    node.removeAttribute('tabindex');delete node.dataset.accountCopyTabAdded;
   }
   if(node.dataset.accountCopyShortcutAdded==='1'){
    node.removeAttribute('aria-keyshortcuts');
    delete node.dataset.accountCopyShortcutAdded;
   }
   continue;
  }
  if(!isAction&&!node.hasAttribute('tabindex')){
   node.tabIndex=0;node.dataset.accountCopyTabAdded='1';
  }
  if(!node.hasAttribute('aria-keyshortcuts')){
   node.setAttribute('aria-keyshortcuts','F2');
   node.dataset.accountCopyShortcutAdded='1';
  }
  if(node.nextElementSibling?.classList?.contains('ui-content-edit-host'))continue;
  const edit=event=>{
   // A cloud status element can change between requests without remounting.
   // Use the current semantic key rather than the key captured at first bind.
   const key=node.dataset.ownerCopyKey,id=locale.fieldKey(key);
   if(!adminEditing||!adminToken||!id)return;
   event.preventDefault();event.stopPropagation();
   if(node.nextElementSibling?.classList?.contains('ui-content-edit-host'))return;
   // Snapshot the language at editor open, not at blur time. A language
   // toggle cannot silently write Russian copy into its English D1 field.
   const editLang=lang,before=locale.text(key,editLang);
   const host=h('span',{class:'ui-content-edit-host account-copy-edit-host',text:before});
   node.after(host);node.hidden=true;
   editWikiValue(host,before,{
    type:'text',returnFocus:node,
    onCommit:next=>{
     if(next.length>locale.copyLimit(key))
      throw Error(lang==='en'?'Text is too long':'Слишком длинный текст');
     return saveGuidePatch('book.'+id,{[editLang]:next});
    },
    onCommitted:next=>{
     ownerDockPatchText(node,node.id==='detailTitle'?
      locale.text(node.dataset.ownerCopyKey,lang):
      editLang===lang?next:locale.text(key,lang));
     if(node.matches('h2'))
      ownerDockPatchAttr(node.closest('.modal[role="dialog"]'),'aria-label',node.textContent);
     if(panel.id==='studioToast')refreshOpenAuthoredToast();
     if(panel.id==='studio-update-banner')
      window.PandoraStudioUpdateBanner?.refresh?.();
    },
    onFinished:()=>{
     node.hidden=false;host.remove();
     if(node.id==='detailTitle')
      ownerDockPatchText(node,locale.text(node.dataset.ownerCopyKey,lang));
     if(node.closest('[data-build-compare]'))
      node.closest('[data-build-compare]').dispatchEvent(
       new Event('pandora:comparison-copy-finished'));
     if(node.classList.contains('cloud-library-status'))
      syncCloudStatusNode(node,cloudLibraryStatus);
     if(panel.id==='studio-update-banner')
      window.PandoraStudioUpdateBanner?.refresh?.();
    }
   });
  };
  if(!node.dataset.ownerCopyBound){
   node.dataset.ownerCopyBound='1';
   node.addEventListener('dblclick',edit);
   bindOwnerTouchCaption(node,edit,{interactive:true});
   node.addEventListener('keydown',event=>{
    if(event.key==='F2'||(!isAction&&(event.key==='Enter'||event.key===' '))){
     event.preventDefault();edit(event);
    }
   });
   // Library/action captions may be spans inside a real button: guard the
   // enclosing action as well, so double-click never saves/opens twice.
   // Native <summary> is also an action. A quick owner double-click on
   // its text must edit that caption instead of toggling the disclosure
   // twice; single clicks and keyboard actions remain functional.
   const action=node.closest('button,summary,[role="button"]');
   if(action)ownerCaptionActionGuard(action,node);
  }

 }
}

// Release notices are mounted asynchronously by the version checker, after
// the original editor pass. This narrow bridge only binds vetted D1 captions;
// it exposes no owner tokens or privileged mutations to the updater.
window.PandoraStudioBindUpdateCopyEditors = () =>
 bindAccountCopyEditors(document.getElementById('studio-update-banner'));

/* Authenticated on-page editing; all write actions are checked again by the Worker. */
const ownerEdits=[];
let ownerSaveState='ready',ownerSaveError='',ownerWritePendingCount=0,
 ownerDockCollapsed=true;
let activeInlineEditor=null;
let editIsSaving=false;
let wikiLabelPendingWrites=0;
// Serialize writes to the same Wiki or item record before constructing its D1 patch.
// Different records remain independent; failed writes never poison the queue.
const wikiRecordWriteQueue=new Map();
function closeInlineEditor(){
  if(activeInlineEditor){activeInlineEditor.remove();activeInlineEditor=null;}
}
function activeOverride(key){return Object.prototype.hasOwnProperty.call(override,key)?override[key]:null}
// Saving, undoing and importing Wiki labels must update the current controls
// without remounting the Encyclopedia and losing its selection or scroll.
function refreshVisibleWikiLabels(){
 const labels=window.PandoraWikiLabels,filters=window.PandoraWikiSkillFilters?.names;
 if(!labels)return;
 for(const node of document.querySelectorAll('.wiki-category-line [data-wiki-chapter]')){
  if(node.querySelector('.wiki-inline-input,.ui-content-edit-host'))continue;
  const id=node.dataset.wikiChapter,caption=node.querySelector('.wiki-category-text');
  ownerDockPatchText(caption,labels.value(override,'chapter',id,lang));
 }
 for(const option of document.querySelectorAll('.wiki-skill-type option')){
  const id=option.value;
  if(!filters||!Object.hasOwn(filters,id))continue;
  const name=labels.value(override,'skillFilter',id,lang);
  const count=option.dataset.labelCount;
  ownerDockPatchText(option,name+(count?' · '+count:''));
 }
 for(const row of document.querySelectorAll('.wiki-skill-edit-list [data-skill-filter-label]')){
  if(row.querySelector('.wiki-skill-edit-host'))continue;
  const id=row.dataset.skillFilterLabel;
  if(!filters||!Object.hasOwn(filters,id))continue;
  const name=labels.value(override,'skillFilter',id,lang);
  const caption=row.querySelector('.wiki-skill-label-caption');
  ownerDockPatchText(caption,name);
 }
 for(const node of document.querySelectorAll('[data-honor-label-group][data-honor-label-id]')){
  if(node.querySelector('.wiki-inline-input,[data-owner-text-field]'))continue;
  ownerDockPatchText(node,labels.value(override,node.dataset.honorLabelGroup,
   node.dataset.honorLabelId,lang));
 }
}
// A late copy-only CAS must not remount a newer locale's Honor editor.
// Cloak groups are structured, linked content and keep their own renderer.
function honorOverviewPlainChange(before,after){
 try{
  const a=JSON.parse(before||'{}'),b=JSON.parse(after||'{}');
  return Boolean(a&&b&&typeof a==='object'&&typeof b==='object'&&
   !Array.isArray(a)&&!Array.isArray(b)&&
   ['cloaksRu','cloaksEn'].every(field=>a[field]===b[field]));
 }catch{return false}
}
function refreshVisibleHonorOverview(){
 const overview=window.PandoraHonorGuide?.article(override)?.overview;
 if(!overview)return;
 for(const node of document.querySelectorAll('[data-honor-overview-field]')){
  const field=node.dataset.honorOverviewField;
  if(!Object.hasOwn(overview,field)||typeof overview[field]!=='string'||
   node.querySelector('.wiki-inline-input,[data-owner-text-field]'))continue;
  ownerDockPatchText(node,overview[field]);
 }
}
// Admin toolbar captions use the same bilingual, CAS-protected guideedit.book
// D1 store as other authored labels. Never store diagnostics or credentials.
// One gate for all cross-window D1 operations; never hide a queued write.
function ownerSaveInFlight(){
 return editIsSaving||ownerWritePendingCount>0||wikiLabelPendingWrites>0||
  ownerGuidePendingWrites>0||wikiRecordWriteQueue.size>0||
  ownerSaveState==='saving';
}
function ownerMayLeaveEditing(){
 if(!ownerCanStartAdminOperation())return false;
 // Closing an open inline editor would silently discard unsent text.
 if(activeInlineEditor){
  showStudioToast(lang==='en'?
   'Save or cancel the open editor before leaving owner mode.':
   'Сначала сохрани или закрой открытый редактор перед выходом из режима владельца.','warning');
  return false;
 }
 return true;
}
function ownerCanStartAdminOperation(){
 if(ownerSaveInFlight()){
  showStudioToast(lang==='en'?'Wait for the current D1 save to finish.':
   'Дождись окончания текущего сохранения в D1.','warning');
  return false;
 }
 if(ownerSaveState==='error'){
  showStudioToast(lang==='en'?'Resolve the failed edit before continuing.':
   'Сначала исправь ошибку сохранения правки.','warning');
  return false;
 }
 return true;
}
function ownerLanguageBlocked(notify=true){
 // The companion language control never bypasses startup, account dialogs
 // or confirmations. Those surfaces retain their existing modal priority.
 if(!adminEditing||!adminToken||!startupOverlay.hidden||!$('modalRoot').hidden||
  $('ownerDock')?.closest('[inert]'))return true;
 const draft=document.querySelector('.wiki-inline-input,.wiki-inline-select,.inline-owner-editor');
 const message=draft?(lang==='en'?
  'Finish or cancel the open edit before changing language.':
  'Сначала сохрани или отмени открытую правку, затем смени язык.'):
  ownerSaveInFlight()?(lang==='en'?'Wait for the current edit to finish saving.':
   'Дождись сохранения текущей правки.'):
  ownerSaveState==='error'?(lang==='en'?'Resolve the failed edit before changing language.':
   'Сначала исправь ошибку сохранения правки, затем смени язык.'):'';
 if(message&&notify)showStudioToast(message,'warning');
 return Boolean(message);
}
function syncOwnerLanguageScope(){
 const panel=$('detailPanel');
 if(!panel)return;
 // aria-owns keeps the small companion inside the workbench's accessible
 // dialog scope without moving the stable owner drawer or its live editors.
 if(adminEditing&&adminToken&&$('ownerDock')&&panel.classList.contains('is-open'))
  panel.setAttribute('aria-owns','ownerLanguage ownerDockToggle');
 else panel.removeAttribute('aria-owns');
}
function ownerLanguageTargets(){
 if(!adminEditing||!adminToken||!startupOverlay.hidden||!$('modalRoot').hidden)return [];
 return [...document.querySelectorAll('#ownerDock [data-owner-locale],#ownerDock [data-owner-collapse]')]
  .filter(node=>!node.disabled&&!node.closest('[hidden],[inert]')&&node.getClientRects().length>0);
}
function ownerRuRecordCount(n){
 return n%10===1&&n%100!==11?'запись':
  n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'записи':'записей';
}
const ownerDockText=Object.freeze({
 title:['✎ Редактор сайта','✎ Site editor'],
 online:['Редактирование включено','Editing enabled'],
 openWiki:['Открыть энциклопедию','Open encyclopedia'],
 undo:['↶ Отменить','↶ Undo'],
 history:['Все правки','All edits'],
 catalog:['Игровой каталог','Game catalog'],
 pen:['Расчёт PEN','Calculate PEN'],
 levels:['Очки за уровни','Level-up points'],
 translations:['EN-переводы','EN translations'],
 testD1:['Проверить сохранение','Test saving'],
 githubExport:['Копия в GitHub','GitHub copy'],
 finish:['Завершить','Finish'],
 extra:['Дополнительно','Additional tools'],
 // Editable fixed group headings and hints; runtime save states stay locked.
 groupEditingTitle:['Редактирование','Editing'],
 groupEditingHint:['Основные действия и история правок','Editing and change history'],
 groupGameTitle:['Игровые данные','Game data'],
 groupGameHint:['Каталог, очки и переводы','Catalog, points and translations'],
 groupToolsTitle:['Дополнительно','More tools'],
 groupToolsHint:['Проверки и резервные копии','Diagnostics and optional backups'],
 guide:['Как редактировать','How to edit'],
 step1:['Открой энциклопедию. Дважды нажми на подсвеченное значение или используй + для добавления.',
  'Open the encyclopedia. Double-click a highlighted value or use + to add an entry.'],
 step2:['Измени значение. Нажми Enter или щёлкни вне поля — правка сохранится автоматически.',
  'Edit a value, press Enter or click outside the field — the change saves automatically.'],
 step3:['Дождись отметки «✓ Сохранено». Отдельной кнопки сохранения нет: «Завершить» только выключает редактор.',
  'Wait for “✓ Saved”. There is no separate Save button: Finish only turns off the editor.'],
 historyHelp:[' — найти правку и вернуть исходное значение.',
  ' — find saved edits and restore original values.'],
 catalogHelp:[' — сравнить свежие игровые данные с опубликованными. Применение только после подтверждения.',
  ' — compare new game data with the published catalog. Applying changes requires confirmation.'],
 levelsHelp:[' — посмотреть и изменить начисления по уровням независимо от игрового каталога.',
  ' — view and edit level-up points independently from the game catalog.'],
 githubHelp:[' — необязательная резервная копия сохранённых правок. Для работы сайта не требуется.',
  ' — optional backup of saved edits. The site works without it.'],
 d1Help:[' — проверить запись и удаление временных данных без изменения каталога и билдов.',
  ' — test D1 writes and cleanup without changing catalog data or builds.'],
 finishHelp:[' — выключить режим редактирования. Сохранённые правки останутся.',
  ' — turn off editing mode. Saved edits remain.'],
 collapse:['◀ Скрыть','◀ Hide'],
 expand:['✎ Редактор','✎ Editor']
});
// Help is action-specific and follows RU/EN without depending on owner-edited
// button captions. These descriptions never trigger any D1 writes.
const ownerDockHints=Object.freeze({
 openWiki:['Открывает энциклопедию. Двойной клик или ✎ позволяет редактировать данные и сохраняет изменения в D1.',
  'Open the encyclopedia. Double-click or ✎ to edit records; edits save to D1.'],
 undo:['Отменяет последнее изменение этого сеанса. Если правок нет, действие недоступно.',
  'Undo the latest edit in this session. Unavailable if there are no edits.'],
 history:['Показывает все сохранённые ручные правки, их прежние и новые значения. Здесь можно вернуть отдельную запись.',
  'Review all saved manual edits with before/after values and restore individual records.'],
 catalog:['Проверяет изменения игровых данных и позволяет выбрать, что применить в D1. Сверка ничего не публикует сама.',
  'Compare game-data changes and choose what to publish to D1. Comparison alone never publishes.'],
 pen:['Найти оружие без пробития и определить PEN по показаниям атаки в игре.',
  'Find weapons with no penetration value and determine PEN from in-game attack readings.'],
 levels:['Открывает начисления очков за каждый уровень и максимум героя. Сохранение — отдельно от обновления игрового каталога.',
  'Edit points earned per level and the hero maximum. Saving is separate from game catalog updates.'],
 translations:['Просматривает готовые переводы ваших русских правок на английский. Запись только после подтверждения.',
  'Review prepared English translations of your Russian edits. Save only after confirmation.'],
 testD1:['Создаёт, читает и удаляет только временные проверочные записи D1. Не сохраняет текущую правку и не меняет игровой каталог.',
  'Create, read and remove temporary D1 test records only. Does not save an active edit or change game data.'],
 githubExport:['Необязательная копия уже сохранённых изменений в GitHub через PR. Для работы сайта и D1 не нужна.',
  'Optional GitHub PR backup of existing D1 edits. Not required for the live site.'],
 finish:['Закрывает редактор сайта. Ранее сохранённые в D1 изменения останутся; при ошибке записи завершение блокируется.',
  'Turn off editing. D1-saved changes stay intact; a failed write prevents finishing.']
});
function ownerDockCopy(key){
 const pair=ownerDockText[key];
 return pair?ownerCopy('owner-dock',key,pair[0],pair[1]):key;
}
function decorateOwnerDockActions(actions){
 const refs=[
  ['.owner-dock-primary','openWiki'],['[data-owner-undo]','undo'],
  ['.owner-dock-history','history'],['.owner-dock-catalog','catalog'],
  ['.owner-dock-pen','pen'],
  ['.owner-dock-levels','levels'],['.owner-en-sync','translations'],
  ['.owner-dock-d1-check','testD1'],['.owner-dock-export','githubExport'],
  ['.owner-dock-finish','finish']
 ];
 for(const [selector,key] of refs){
  const button=actions.querySelector(selector);
  if(!button)continue;
  const slot=h('span',{class:'owner-dock-action-slot','data-owner-dock-key':key});
  const host=h('span',{class:'owner-dock-action-edit-host',hidden:true});
  button.before(slot);slot.append(button,host);
  const edit=event=>{
   if(!adminEditing||!adminToken||!host.hidden)return;
   event.preventDefault();event.stopPropagation();
   if(ownerSaveInFlight()){
    showStudioToast(lang==='en'?'Finish the current save first.':
     'Сначала заверши текущее сохранение.','warning');return;
   }
   const editLang=lang,before=ownerDockCopy(key);
   button.hidden=true;host.hidden=false;
   window.PandoraGuideTooltip?.dismiss();
   editWikiValue(host,before,{
    type:'text',returnFocus:button,
    onCommit:next=>{
     if(next.length>90)throw Error(editLang==='en'?'Label is too long':'Надпись слишком длинная');
     return saveGuidePatch('book.'+ownerCopyKey('owner-dock',key),{[editLang]:next});
    },
    onCommitted:()=>{button.textContent=ownerDockCopy(key)},
    onFinished:()=>{
     host.hidden=true;host.replaceChildren();button.hidden=false;
     button.textContent=key==='translations'?
      ownerDockCopy(key)+' · '+(window.PandoraOwnerBilingual?.pending(override)||[])
       .reduce((sum,item)=>sum+item.fields.length,0):ownerDockCopy(key);
    }
   });
  };
  button.addEventListener('dblclick',edit);
  button.setAttribute('aria-keyshortcuts','F2');
  button.addEventListener('keydown',event=>{if(event.key==='F2')edit(event)});
  ownerCaptionActionGuard(button,button);
 }
}

// Refreshing status in the owner drawer must not repeatedly mutate the same
// text/attributes. Constant DOM writes trigger unnecessary reflow, tooltip
// observers and screen-reader announcements while CAS saves are in progress.
// Keep DOM nodes (including active plaintext editors) mounted.
function ownerDockPatchText(node,value){
 if(node&&node.textContent!==value)node.textContent=value;
}
function ownerDockPatchAttr(node,name,value){
 if(node&&node.getAttribute(name)!==value)node.setAttribute(name,value);
}
function ownerDockPatchData(node,key,value){
 if(node&&node.dataset[key]!==value)node.dataset[key]=value;
}
// Refresh the public update notice only when the actual blocking state changes.
// A D1 write can finish after a failed session, with no owner drawer visible.
let lastOwnerUpdateReason;
function notifyOwnerUpdateTransition(){
 const reason=adminEditing&&adminToken?'editor':ownerSaveInFlight()?'saving':'';
 if(reason===lastOwnerUpdateReason)return;
 lastOwnerUpdateReason=reason;
 window.PandoraStudioUpdateBanner?.refresh?.();
}
function refreshOwnerUI(){
 notifyOwnerUpdateTransition();
 const dock=document.getElementById('ownerDock');
 if(!adminEditing||!adminToken){closeInlineEditor();dock?.remove();syncOwnerLanguageScope();return}
 const count=Object.keys(override).length;
 // One source of truth for active/queued owner writes, drawer state, and
 // action guards. A queued RU/EN patch is not the same as "saved".
 const saving=ownerSaveInFlight();
 const visibleSaveState=saving?'saving':ownerSaveState;
 const saveText=saving?
  (lang==='en'?'Saving…':'Сохраняю…'):
  ownerSaveState==='error'?(lang==='en'?'Not saved: ':'Не сохранено: ')+
   (ownerSaveError||(lang==='en'?'server error':'ошибка сервера')):
  ownerSaveState==='saved'?(lang==='en'?'✓ Saved':'✓ Сохранено'):
  (lang==='en'?'✓ Autosave is on':'✓ Автосохранение включено');
 const update=root=>{
  const counter=root.querySelector('[data-owner-count]');
  ownerDockPatchText(counter,lang==='en'?'Saved edits: '+count:
   'Сохранённых записей: '+count);
  const recent=root.querySelector('[data-owner-recent]');
  ownerDockPatchText(recent,(lang==='en'?'This session: ':'За этот сеанс: ')+ownerEdits.length);
  const translations=root.querySelector('[data-owner-en-sync]');
  if(translations){
   const changes=window.PandoraOwnerBilingual?.pending(override)||[];
   const count=changes.reduce((sum,item)=>sum+item.fields.length,0);
   translations.hidden=count===0;
   translations.disabled=!count||saving;
   ownerDockPatchText(translations,ownerDockCopy('translations')+' · '+count);
  }
  for(const slot of root.querySelectorAll('.owner-dock-action-slot[data-owner-dock-key]')){
   const key=slot.dataset.ownerDockKey,button=slot.querySelector(':scope > button');
   if(button&&key!=='translations')ownerDockPatchText(button,ownerDockCopy(key));
   // Purely visual CSS glyphs must not become part of the spoken button name.
   if(button){
    ownerDockPatchAttr(button,'aria-label',button.textContent);
    if(ownerDockHints[key])
     ownerDockPatchData(button,'guideHint',ownerDockHints[key][lang==='en'?1:0]);
   }
  }
  // Two everyday game-data tools share a row; conditional English fills
  // a whole row rather than leaving an awkward half-empty space.
  const catalogSlot=root.querySelector('.owner-dock-catalog')?.closest('.owner-dock-action-slot');
  if(catalogSlot)catalogSlot.classList.remove('owner-dock-action-wide');
  const englishSlot=translations?.closest('.owner-dock-action-slot');
  if(englishSlot)englishSlot.classList.toggle('owner-dock-action-wide',!translations.hidden);
  const title=root.querySelector('.owner-dock-title');
  if(title&&!title.querySelector('.wiki-inline-input'))
   ownerDockPatchText(title,ownerDockCopy('title'));
  const online=root.querySelector('.owner-dock-online');
  ownerDockPatchText(online,ownerDockCopy('online'));
  const extra=root.querySelector('.owner-dock-secondary-label');
  ownerDockPatchText(extra,ownerDockCopy('extra'));
  for(const node of root.querySelectorAll('[data-owner-group-copy]')){
   // The drawer is refreshed during CAS writes and locale changes. Never
   // destroy an active inline editor or swap its captured RU/EN language.
   if(!node.querySelector('.wiki-inline-input'))
    ownerDockPatchText(node,ownerDockCopy(node.dataset.ownerGroupCopy));
  }
  for(const pencil of root.querySelectorAll('[data-owner-group-edit-for]')){
   const key=pencil.dataset.ownerGroupEditFor;
   ownerDockPatchAttr(pencil,'aria-label',
    (lang==='en'?'Edit caption: ':'Изменить надпись: ')+ownerDockCopy(key));
  }
  const note=root.querySelector('[data-owner-footer-note]');
  ownerDockPatchText(note,saving?
   (lang==='en'?'Wait until saving finishes':'Дождись сохранения изменений'):
   ownerSaveState==='error'?
   (lang==='en'?'Resolve the save error first':'Сначала исправь ошибку сохранения'):
   (lang==='en'?'Saved edits stay on the site':'Сохранённые правки останутся на сайте'));
  for(const node of root.querySelectorAll('[data-owner-dock-static]')){
   if(!node.querySelector('.wiki-inline-input'))
    ownerDockPatchText(node,ownerDockCopy(node.dataset.ownerDockStatic));
  }
  const guide=root.querySelector('.owner-workflow-guide>summary');
  ownerDockPatchText(guide,ownerDockCopy('guide'));
  const state=root.querySelector('[data-owner-save-state]');
  // Do not re-announce unchanged saving status on every UI refresh.
  if(state){
   ownerDockPatchText(state,saveText);
   ownerDockPatchData(state,'state',visibleSaveState);
  }
  root.querySelector('[data-owner-undo]').disabled=!ownerEdits.length||saving;
  ownerDockPatchAttr(root,'aria-label',lang==='en'?
   'Site editor · automatically saved changes':'Редактор сайта · автоматическое сохранение');
  root.classList.toggle('owner-dock-collapsed',ownerDockCollapsed);
  ownerDockPatchData(root,'saveState',visibleSaveState);
  const panel=root.querySelector('.owner-dock-panel');
  if(panel){
   if(panel.inert!==ownerDockCollapsed)panel.inert=ownerDockCollapsed;
   ownerDockPatchAttr(panel,'aria-hidden',String(ownerDockCollapsed));
  }
  const toggle=root.querySelector('[data-owner-collapse]');
  if(toggle){
   // A collapsed editor still needs a visible save-status indicator.
   ownerDockPatchText(toggle,ownerDockCollapsed&&visibleSaveState==='error'?
    (lang==='en'?'✎ Save error':'✎ Ошибка'):
    ownerDockCollapsed&&visibleSaveState==='saving'?
    (lang==='en'?'✎ Saving…':'✎ Сохраняю…'):
    ownerDockCopy(ownerDockCollapsed?'expand':'collapse'));
   ownerDockPatchAttr(toggle,'aria-label',ownerDockCollapsed?
    visibleSaveState==='error'?
     (lang==='en'?'Save failed. Open site editor to review':'Ошибка сохранения. Открой редактор и проверь правку'):
    visibleSaveState==='saving'?
     (lang==='en'?'Saving changes. Open site editor':'Изменения сохраняются. Открыть редактор'):
     (lang==='en'?'Open site editor drawer':'Открыть боковую панель редактора сайта'):
    (lang==='en'?'Hide site editor drawer':'Скрыть боковую панель редактора сайта'));
   ownerDockPatchAttr(toggle,'aria-expanded',String(!ownerDockCollapsed));
   ownerDockPatchData(toggle,'guideHint',lang==='en'?
    'Show or hide the editor. Saved D1 edits are preserved.':
    'Показать или скрыть редактор. Сохранённые правки D1 не пропадут.');
  }
  syncLocaleControls();
  syncOwnerLanguageScope();
 };
 if(dock){update(dock);return}
 const root=h('aside',{id:'ownerDock',class:'owner-dock',role:'region',
  'aria-label':'Редактор сайта · изменения сохраняются автоматически'});
 const head=h('div',{class:'owner-dock-head'},[
  h('strong',{class:'owner-dock-title',text:'✎ Редактор сайта'}),
  h('div',{class:'owner-dock-meta'},[
   h('small',{class:'owner-dock-online',text:'Редактирование включено'}),
   h('div',{id:'ownerLanguage',class:'owner-language',role:'group',
    'aria-label':'Язык сайта','aria-busy':'false'},['ru','en'].map(locale=>
    h('button',{type:'button','data-owner-locale':locale,lang:locale,
     'aria-label':locale==='ru'?'Русский':'English','aria-pressed':String(locale===lang),
     text:locale.toUpperCase(),onclick:()=>changeStudioLocale(locale,{owner:true})})))
  ])
 ]);
 const status=h('div',{class:'owner-dock-save-state','data-owner-save-state':'',
  role:'status','aria-live':'polite'});
 const counters=h('div',{class:'owner-dock-counters'},[
  h('span',{'data-owner-count':'',class:'owner-dock-count'}),
  h('span',{'data-owner-recent':'',class:'owner-dock-count'})
 ]);
 const guide=h('details',{class:'owner-workflow-guide'},[
  h('summary',{text:'Как редактировать и когда нажимать кнопки'}),
  h('ol',{class:'owner-workflow-steps'},[
   h('li',{},[h('span',{'data-owner-dock-static':'step1',text:'В энциклопедии дважды нажми на подсвеченное значение или используй кнопку + для добавления.'})]),
   h('li',{},[h('span',{'data-owner-dock-static':'step2',text:'Измени текст или связь, затем нажми Enter либо щёлкни вне поля. Сохранение автоматическое.'})]),
   h('li',{},[h('span',{'data-owner-dock-static':'step3',text:'Убедись, что показано «✓ Сохранено». «Завершить» закрывает редактор, отдельной кнопки сохранения нет.'})])
  ]),
  h('div',{class:'owner-workflow-glossary'},[
   h('p',{},[h('strong',{'data-owner-dock-static':'history',text:'Все правки'}),h('span',{'data-owner-dock-static':'historyHelp',text:' — посмотреть сохранённые изменения и вернуть исходное.'})]),
   h('p',{},[h('strong',{'data-owner-dock-static':'catalog',text:'Игровой каталог'}),h('span',{'data-owner-dock-static':'catalogHelp',text:' — отдельная сверка новых данных с сервером игры; для ручных правок не нужен.'})]),
   h('p',{},[h('strong',{'data-owner-dock-static':'levels',text:'Очки за уровни'}),h('span',{'data-owner-dock-static':'levelsHelp',text:' — отдельная таблица начислений и максимального уровня.'})]),
   h('p',{},[h('strong',{'data-owner-dock-static':'githubExport',text:'Экспорт в GitHub'}),h('span',{'data-owner-dock-static':'githubHelp',text:' — необязательный экспорт изменений в GitHub для проверки и объединения. Данные в D1 уже сохранены.'})]),
   h('p',{},[h('strong',{'data-owner-dock-static':'testD1',text:'Проверить сохранение'}),h('span',{'data-owner-dock-static':'d1Help',text:' — безопасная запись и удаление случайных временных тестовых записей; пользовательские данные не затрагиваются.'})]),
   h('p',{},[h('strong',{'data-owner-dock-static':'finish',text:'Завершить'}),h('span',{'data-owner-dock-static':'finishHelp',text:' — только скрыть инструменты редактирования, не удалить изменения.'})])
  ])
 ]);
 const actions=h('div',{class:'owner-dock-actions'},[
  h('button',{type:'button',class:'owner-dock-primary',
   text:'Открыть энциклопедию',onclick:()=>changeTab('wiki')}),
  h('button',{type:'button',text:'↶ Отменить','data-owner-undo':'',onclick:undoOwnerEdit,
   title:'Отменить последнее действие в этом сеансе в Cloudflare D1'}),
  h('button',{type:'button',class:'owner-dock-history',text:'Все правки',onclick:showOverrideManager,
   title:'Просмотр всех сохранённых переопределений в D1'}),
  h('button',{type:'button',class:'owner-dock-catalog',text:'Игровой каталог',onclick:showCatalogImport,
   title:'Отдельное обновление снимка игрового каталога'}),
  h('button',{type:'button',class:'owner-dock-pen',text:ownerDockCopy('pen'),onclick:showWeaponPen}),
  h('button',{type:'button',class:'owner-dock-levels',text:'Очки за уровни',onclick:showOwnerLevelProgression,
   title:'Таблица начисления очков за уровни и максимальный уровень героя'}),
  h('button',{type:'button',class:'owner-en-sync','data-owner-en-sync':'',
   text:'EN-переводы',onclick:showOwnerEnglishReview,
   title:'Проверить и записать готовые английские переводы русских правок'}),
  h('span',{class:'owner-dock-secondary-label',text:'Дополнительно'}),
  h('button',{type:'button',class:'owner-dock-d1-check',
   text:'Проверить сохранение',
   title:'Безопасно записать, прочитать и удалить временные тестовые записи в D1',
   onclick:async function(){
    if(!ownerCanStartAdminOperation())return;
    this.disabled=true;
    try{
     const result=await apiRequest('/api/admin/catalog/test-write',{});
     if(!result?.ok||!result.readback||!result.cleaned||
      !result.overrideReadback||!result.overrideCleaned||
      !result.activeCatalogUnchanged)
      throw Error(lang==='en'?'Could not verify D1 readback, cleanup or catalog integrity':
       'Проверка не подтвердила чтение, удаление или сохранность каталога');
     showStudioToast(lang==='en'?
      'D1: test write and read verified; temporary records removed.':
      'D1: временная запись и чтение проверены, тестовые данные удалены.','success');
    }catch(error){
     showStudioToast((lang==='en'?'D1 saving test failed: ':
      'Не удалось проверить запись в D1: ')+error.message,'warning');
    }finally{if(this.isConnected)this.disabled=false}
   }}),
  h('button',{type:'button',class:'owner-dock-export',text:'Экспорт в GitHub',onclick:showOwnerGitHubExport,
   title:'Необязательный экспорт уже сохранённых изменений в GitHub'}),
  h('button',{type:'button',class:'owner-dock-finish',text:'Завершить',
   onclick:()=>{
    if(!ownerMayLeaveEditing())return;
    adminEditing=false;closeInlineEditor();render();updateAdminHint()
   }})
 ]);
 decorateOwnerDockActions(actions);
 // Move existing button+editor pairs without recreating them or changing D1 semantics.
 const actionSlots=new Map([...actions.querySelectorAll('.owner-dock-action-slot')]
  .map(node=>[node.dataset.ownerDockKey,node]));
 const group=(id,titleKey,hintKey,keys)=>{
  const editorial=(key,kind)=>{
   const pair=ownerDockText[key],title=kind==='title';
   const label=h(title?'strong':'small',{
    class:title?'owner-dock-group-title':'owner-dock-group-description',
    [title?'data-owner-group-heading':'data-owner-group-hint']:id,
    'data-owner-group-copy':key,text:ownerDockCopy(key)});
   ownerCopyLabel(label,'owner-dock',key,pair[0],pair[1]);
   return h('span',{class:'owner-dock-group-copy-wrap'},[label]);
  };
  const grid=h('div',{class:'owner-dock-action-grid'});
  for(const key of keys){const slot=actionSlots.get(key);if(slot)grid.append(slot)}
  // Diagnostics and optional exports should not crowd routine editing.
  // Native <details> keeps keyboard navigation, D1-editable copy and the
  // actual button handlers; the expanded state survives status refreshes.
  const advanced=id==='tools';
  return h(advanced?'details':'section',{
   class:'owner-dock-action-group'+(advanced?' owner-dock-advanced':''),
   'data-owner-group':id},[
   h(advanced?'summary':'div',{class:'owner-dock-group-heading'},[
    editorial(titleKey,'title'),editorial(hintKey,'hint')]),grid]);
 };
 const editGroup=group('editing','groupEditingTitle','groupEditingHint',
  ['openWiki','undo','history']);
 const gameGroup=group('game','groupGameTitle','groupGameHint',
  ['catalog','levels','pen','translations']);
 const toolsGroup=group('tools','groupToolsTitle','groupToolsHint',
  ['testD1','githubExport']);
 // The legacy "Дополнительно" spacer was a duplicate of the group title.
 // Keep a single D1-backed label without changing the action grid.
 actions.replaceChildren(editGroup,gameGroup,toolsGroup);
 const footer=h('div',{class:'owner-dock-footer'},[
  h('small',{class:'owner-dock-footer-note','data-owner-footer-note':'',
   text:lang==='en'?'Saved edits stay on the site':'Сохранённые правки останутся на сайте'}),
  actionSlots.get('finish')
 ]);
 // The visible owner workflow help is directly editable on double-click.
 for(const node of guide.querySelectorAll('[data-owner-dock-static]')){
  const key=node.dataset.ownerDockStatic;
  if(!['step1','step2','step3','historyHelp','catalogHelp','githubHelp',
   'd1Help','levelsHelp','finishHelp'].includes(key))continue;
  const pair=ownerDockText[key];
  ownerCopyLabel(node,'owner-dock',key,pair[0],pair[1]);
 }
 const health=h('div',{class:'owner-dock-health'},[status,counters]);
 const body=h('div',{class:'owner-dock-body'},[health,actions,guide]);
 const panel=h('div',{id:'ownerDockPanel',class:'owner-dock-panel'},[head,body,footer]);
 const toggle=h('button',{id:'ownerDockToggle',type:'button',class:'owner-dock-handle','data-owner-collapse':'',
  'aria-controls':'ownerDockPanel','aria-expanded':'false',
  'aria-label':'Открыть боковую панель редактора сайта',
  onclick:()=>{
   const opening=ownerDockCollapsed;
   ownerDockCollapsed=!ownerDockCollapsed;
   window.PandoraGuideTooltip?.dismiss();
   refreshOwnerUI();
   // The handle follows the drawer in DOM order; move keyboard focus in.
   if(opening)panel.querySelector('.owner-dock-primary')?.focus({preventScroll:true});
   else toggle.focus({preventScroll:true});
  }});
 root.append(panel,toggle);
 // An edge drawer must not alter the left character column or page height.
 document.body.append(root);
 const hints=[
  ['.owner-dock-primary','openWiki'],
  ['[data-owner-undo]','undo'],
  ['.owner-dock-history','history'],
  ['.owner-dock-catalog','catalog'],
  ['.owner-dock-levels','levels'],
  ['.owner-dock-d1-check','testD1'],
  ['.owner-dock-export','githubExport'],
  ['[data-owner-en-sync]','translations'],
  ['.owner-dock-finish','finish']
 ];
 for(const [selector,key] of hints){
  const button=panel.querySelector(selector);
  if(!button)continue;
  button.removeAttribute('title');
  window.PandoraGuideTooltip?.attach(button,
   ownerDockHints[key][lang==='en'?1:0],{hoverDelay:350});
 }
 window.PandoraGuideTooltip?.attach(toggle,lang==='en'?
  'Open or hide the site editor. D1 edits remain saved.':
  'Открыть или скрыть редактор. Уже записанные в D1 правки не исчезнут.',
  {hoverDelay:350});
 root.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||ownerDockCollapsed||event.defaultPrevented)return;
  // Escape from an active text editor cancels the edit, not the drawer.
  if(event.target.closest?.('input,textarea,select,[contenteditable]'))return;
  event.preventDefault();
  ownerDockCollapsed=true;
  window.PandoraGuideTooltip?.dismiss();
  refreshOwnerUI();
  toggle.focus({preventScroll:true});
  event.stopPropagation();
 });
 update(root);
}
// Update only author-edited interface copy. Redrawing the whole game
// catalog on Undo would discard active build names and confirmation states.
function refreshVisibleUICopy(recordKey){
 const locale=window.PandoraUILocale;
 locale.setOverrides(override);
 locale.apply(lang);
 if([locale.fieldKey('hpShort'),locale.fieldKey('mpShort')].some(id=>
  id&&recordKey==='guideedit.book.'+id))refreshOriginVitalsAccessible();
 if(recordKey.startsWith('guideedit.book.ui.label.site-update-')){
  window.PandoraStudioUpdateBanner?.refresh?.();
  return; // No renderer or game-state mutation for release-banner copy.
 }
 const isLibrary=recordKey.startsWith('guideedit.book.ui.label.library-')||
  recordKey.startsWith('guideedit.book.ui.label.compare-');
 const isStatus=recordKey.startsWith('guideedit.book.ui.label.status-');
 const isBook=recordKey.startsWith('guideedit.book.ui.label.book-');
 if(isBook)window.PandoraStageAttributes?.refreshAccessibility?.(
  $('stageAttributes'),override,stageAttributesPage||'summary');
 const isAccount=recordKey.startsWith('guideedit.book.ui.label.account-');
 const isWorkbench=recordKey.startsWith('guideedit.book.ui.label.workbench-title-');
 if(!isLibrary&&!isStatus&&!isBook&&!isAccount&&!isWorkbench)return;
 const id=recordKey.slice('guideedit.book.'.length);
 const selector=isLibrary?
  '#detailContent [data-owner-copy-key],#modalRoot [data-owner-copy-key]':
  isWorkbench?'#detailPanel .detail-title [data-owner-copy-key]':
  isBook?'#stageAttributes [data-owner-copy-key]':
  isAccount?'#accountPanel [data-owner-copy-key],#detailContent [data-owner-copy-key],#modalRoot [data-owner-copy-key]':
  '#studioToast [data-owner-copy-key]';
 for(const node of document.querySelectorAll(selector)){
  const key=node.dataset.ownerCopyKey;
  if(locale.fieldKey(key)!==id||node.hidden||
   node.nextElementSibling?.classList?.contains('ui-content-edit-host'))continue;
  const value=locale.text(key,lang);
  ownerDockPatchText(node,value);
  // A modal title is also the dialog's accessible name. Keep both in sync
  // after CAS, Undo and Restore Original without reconstructing the dialog.
  if(node.matches('h2'))
   ownerDockPatchAttr(node.closest('.modal[role="dialog"]'),'aria-label',value);
 }
 // The cloud library has an independent status lifecycle outside the toast.
 // A D1 save/reset/Undo must refresh its mounted copy without re-rendering
 // the library, dropping the current search, or editing an older status key.
 if(isStatus){
  const cloud=document.querySelector('#detailContent .cloud-library-status');
  if(cloud&&locale.fieldKey(cloud.dataset.ownerCopyKey)===id){
   syncCloudStatusNode(cloud,cloudLibraryStatus);
  }
 }
 // The same routine handles save, Undo and owner reset. Do not replace
 // the card: update the live guide dataset from the committed RU/EN value.
 if(isLibrary){
  for(const button of document.querySelectorAll('#detailContent [data-build-action-hint]')){
   if(locale.fieldKey(button.dataset.buildActionHint)===id)
    ownerDockPatchData(button,'guideHint',locale.text(button.dataset.buildActionHint,lang));
  }
  // Editable labels are sibling spans, never an owner pencil nested inside a
  // real button. Preserve each button and the current hero/draft on CAS/Undo.
  for(const caption of document.querySelectorAll('#detailContent [data-build-action-label]')){
   const key=caption.dataset.buildActionLabel;
   if(locale.fieldKey(key)===id)ownerDockPatchText(caption,locale.text(key,lang));
  }
  // Owner copy changes must not replace the live search input: preserve
  // its query, focus, filtering, viewport scroll and the active character.
  const search=document.querySelector('#detailContent [data-build-library-search]');
  if(search){
   if(id===locale.fieldKey('librarySearchInputLabel'))
    ownerDockPatchAttr(search,'aria-label',locale.text('librarySearchInputLabel',lang));
   if(id===locale.fieldKey('librarySearchPlaceholder')){
    const value=locale.text('librarySearchPlaceholder',lang);
    if(search.placeholder!==value)search.placeholder=value;
   }
  }
  // Owner-edited library captions refresh in place: no lost search, sorting,
  // comparison state, cursor position or unsaved hero when D1 CAS completes.
  for(const button of document.querySelectorAll('#detailContent [data-library-action-copy]')){
   const key=button.dataset.libraryActionCopy;
   if(locale.fieldKey(key)===id)ownerDockPatchText(button,locale.text(key,lang));
  }
  const sort=document.querySelector('#detailContent .build-library-sort-select');
  if(sort){
   if(id===locale.fieldKey('librarySortAria'))
    sort.setAttribute('aria-label',locale.text('librarySortAria',lang));
   for(const [key,value] of [
    ['librarySortSaved','saved'],['librarySortName','name'],
    ['librarySortLevel','level'],['librarySortClass','class']
   ]){
    if(id===locale.fieldKey(key)){
     const option=[...sort.options].find(item=>item.getAttribute('value')===value);
     if(option)ownerDockPatchText(option,locale.text(key,lang));
    }
   }
  }
  if(id===locale.fieldKey('libraryBuildNameAria')){
   const name=document.querySelector('#detailContent .build-name-input');
   ownerDockPatchAttr(name,'aria-label',locale.text('libraryBuildNameAria',lang));
  }
  if(id===locale.fieldKey('libraryDraftNameAria')){
   const draft=document.querySelector('#detailContent .new-build-choice input[type="text"]');
   ownerDockPatchAttr(draft,'aria-label',locale.text('libraryDraftNameAria',lang));
  }
  // Refresh compare chrome on CAS Save/Undo without remounting the A/B table.
  if(id===locale.fieldKey('compareBuildCaption')){
   const prefix=locale.text('compareBuildCaption',lang);
   for(const select of document.querySelectorAll(
    '#detailContent [data-build-compare] [data-compare-select]'))
    ownerDockPatchAttr(select,'aria-label',prefix+' '+select.dataset.compareSelect);
  }
  if(id===locale.fieldKey('compareChooseSavedBuild'))
   for(const option of document.querySelectorAll(
    '#detailContent [data-build-compare] [data-compare-select] option[value=""]'))
    ownerDockPatchText(option,locale.text('compareChooseSavedBuild',lang));
  if(id===locale.fieldKey('compareSwapAction'))
   for(const swap of document.querySelectorAll(
    '#detailContent [data-build-compare] .build-compare-swap')){
    const label=locale.text('compareSwapAction',lang);
    ownerDockPatchAttr(swap,'aria-label',label);
    ownerDockPatchAttr(swap,'title',label);
   }
  if(id===locale.fieldKey('compareTableAria'))
   for(const table of document.querySelectorAll(
    '#detailContent [data-build-compare] .build-compare-table'))
    ownerDockPatchAttr(table,'aria-label',locale.text('compareTableAria',lang));
  if(id===locale.fieldKey('libraryCompare')){
   const label=locale.text('libraryCompare',lang);
   for(const row of document.querySelectorAll('#detailContent .build-card-compare')){
    const caption=row.querySelector('[data-library-compare-copy]');
    ownerDockPatchText(caption,label);
    const checkbox=row.querySelector('input[type="checkbox"]');
    const name=row.closest('.build-card')?.querySelector('.build-card-title')?.textContent||'';
    ownerDockPatchAttr(checkbox,'aria-label',label+' '+name);
   }
  }
  for(const state of document.querySelectorAll('#detailContent [data-build-library-state-copy]')){
   const key=state.dataset.buildLibraryStateCopy;
   if(locale.fieldKey(key)===id)ownerDockPatchText(state,locale.text(key,lang));
  }
 }
}
// An Origin copy Undo refreshes visible captions without remounting the build.
function refreshVisibleOriginCopy(recordKey){
 const wanted=String(recordKey).replace(/^guideedit\.book\.origin\./,'');
 if(wanted.startsWith('hint')){refreshVisibleOwnerCopy(recordKey);return}
 for(const node of document.querySelectorAll('[data-origin-copy-key]')){
  const key=node.dataset.originCopyKey;
  if(originGuideKey(key)!==wanted||node.dataset.originEditing==='1'||
   node.querySelector?.('.wiki-inline-input,[data-owner-editor]'))continue;
  ownerDockPatchText(node,originCopy(key,node.dataset.originCopyRu,node.dataset.originCopyEn));
 }
 // Attribute-bound ARIA text shares the same origin.* CAS identity.
 // Patch accessible names in place; never rebuild a live class picker.
 refreshVisibleOwnerCopy(recordKey);
}
// Copy-only Undo/saves must not unmount the Soul search or Path card.
// Five reviewed Wiki editorial families use exact keys, not gameplay data.
// Keep the allowlist local to each isolated Save/Undo handler so partial
// browser-free CAS harnesses exercise the same branch as the full app.
function refreshVisibleOwnerCopy(recordKey){
 const key=String(recordKey).replace(/^guideedit\.book\./,'');
 if(key.startsWith('owner-dock.')){refreshOwnerUI();return}
 if(/^(origin|equipment|path)\.hint/.test(key))refreshWorkbenchHints();
 if(!/^wiki\.(?:map\.text|monster\.text|npc\.trade|chest\.text|item\.text)\.[a-z][a-z0-9-]*$/.test(key)&&
  !/^(origin|equipment|path|catalog-sync|honor-view|owner-history|owner-dialog|wiki-ui|skill-ui|stats-ui|compare-metric)\./.test(key))return;
 for(const node of document.querySelectorAll('[data-owner-copy-section][data-owner-copy-id]')){
  const {ownerCopySection:section,ownerCopyId:id,ownerCopyRu:ru,ownerCopyEn:en}=node.dataset;
  if(ownerCopyKey(section,id)!==key||node.querySelector('.wiki-inline-input'))continue;
  const value=ownerCopy(section,id,ru,en);
  // A catalog group action can display a computed matching-item count.
  // Save/Undo changes only the authored words, never deleting that live node
  // or rewriting its number into the bilingual D1 record.
  const runtimeNumber=section==='catalog-sync'?
   node.querySelector(':scope > .os-sync-action-runtime-number'):null;
  if(runtimeNumber&&node.firstChild?.nodeType===3){
   if(node.firstChild.nodeValue!==value)node.firstChild.nodeValue=value;
  }else ownerDockPatchText(node,value);
  if(section==='owner-history'&&id==='dialogTitle')
   ownerDockPatchAttr(node.closest('.modal[role="dialog"]'),'aria-label',value);
  if(section==='stats-ui'&&id==='repairAllocationTitle')
   ownerDockPatchAttr(node.closest('.modal[role="dialog"]'),'aria-label',value);
  if(section==='owner-dialog'){
   if(node.matches('h2'))
    ownerDockPatchAttr(node.closest('.modal[role="dialog"]'),'aria-label',value);
   const action=node.closest('.owner-dialog-action-editor')?.querySelector('.owner-dialog-action');
   ownerDockPatchText(action,value);
  }
  if(section==='honor-view'){
   const filterCaption=node.parentElement?.querySelector('.wiki-honor-filter-caption');
   ownerDockPatchText(filterCaption,value);
  }
  if(section==='catalog-sync'&&id.startsWith('hint'))
   for(const target of document.querySelectorAll('[data-guide-owner-key]'))
    if(target.dataset.guideOwnerKey===id)ownerDockPatchData(target,'guideHint',value);
 }
 // Attribute/text copy changes patch the existing mounted control only:
 // never replace an active search field, picker, selection or character.
 for(const node of document.querySelectorAll('[data-owner-interface-bindings]')){
  // Keep a nested caption input alive, while still updating independent
  // ARIA/placeholder/title attributes on the containing button.
  const editingText=Boolean(node.querySelector?.(
   '.wiki-inline-input,.ui-content-edit-host,[data-owner-text-field]'));
  let bindings={};
  try{bindings=JSON.parse(node.dataset.ownerInterfaceBindings||'{}')}catch{}
  for(const [attr,field] of Object.entries(bindings)){
   const {section,id,ru,en,suffix,prefix}={
    section:field.section,id:field.key,ru:field.ru,en:field.en,
    suffix:field.suffix,prefix:field.prefix};
   if(ownerCopyKey(section,id)!==key)continue;
   const value=(prefix||'')+ownerCopy(section,id,ru,en)+(suffix||'');
   if(attr==='text'){
    if(!editingText)ownerDockPatchText(node,value);
   }else if(['placeholder','aria-label','aria-valuetext','title','aria-description','data-help'].includes(attr)){
    ownerDockPatchAttr(node,attr,value);
    if(attr==='data-help'&&node.classList.contains('path-help-portal'))
     window.PandoraGuideTooltip?.attach(node,value);
    if(attr==='aria-description'&&node.dataset.guideHint!==undefined)
     ownerDockPatchData(node,'guideHint',value);
   }
  }
 }
 if(key.startsWith('stats-ui.')){
  refreshOriginStatAccessibility();
  refreshOriginVitalsAccessible();
 }
 // Exact equipment item aria sentences contain game level and name, which
 // are recomposed from the untouched source record on Undo/reset.
 if(['equipment.picker-future-level','equipment.picker-plan-action',
     'equipment.picker-equip-action'].includes(key))refreshEquipmentPickerItemAria();
 // Gemstone option names and group headings are independently editable.
 // Refresh the composite accessible name after either D1 save or Undo,
 // without remounting the forge or changing the selected enhancement.
 if(key==='equipment.gem-type-label'||key==='equipment.gem-element-label'||
    /^equipment\.gem\.(?:type|element)\.[a-z0-9-]+$/.test(key)){
  for(const button of document.querySelectorAll(
   '#stagePicker [data-enchant-key][data-enchant-value]')){
   const kind=button.dataset.enchantKey,id=button.dataset.enchantValue;
   if(kind!=='type'&&kind!=='element')continue;
   const option=window.PandoraEnchantModel?.[kind==='type'?'types':'elements']
    ?.find(entry=>entry.id===id);
   if(!option)continue;
   const headingKey=kind==='type'?'gemTypeLabel':'gemElementLabel';
   const titleRu=kind==='type'?'Тип':'Стихия';
   const titleEn=kind==='type'?'Type':'Element';
   const suffix=': '+ownerCopy('equipment','gem.'+kind+'.'+id,option.ru,option.en);
   let bindings={};
   try{bindings=JSON.parse(button.dataset.ownerInterfaceBindings||'{}')}catch{}
   if(bindings['aria-label']?.key!==headingKey||
      bindings['aria-label']?.section!=='equipment')continue;
   bindings['aria-label'].suffix=suffix;
   ownerDockPatchData(button,'ownerInterfaceBindings',JSON.stringify(bindings));
   ownerDockPatchAttr(button,'aria-label',
    ownerCopy('equipment',headingKey,titleRu,titleEn)+suffix);
  }
 }
 // The editable word "empty" is separate from dynamic Soul slot IDs.
 // Reconstruct only that aria suffix after a successful owner CAS or Undo.
 if(key==='equipment.picker-empty-soul'){
  for(const button of document.querySelectorAll('#stagePicker [data-soul-empty-slot]')){
   const number=button.dataset.soulEmptySlot;
   const suffix=' '+number+': '+ownerCopy('equipment','pickerEmptySoul','пусто','empty');
   ownerDockPatchData(button,'ownerInterfaceSuffix',suffix);
   let bindings={};
   try{bindings=JSON.parse(button.dataset.ownerInterfaceBindings||'{}')}catch{}
   if(bindings['aria-label']){
    bindings['aria-label'].suffix=suffix;
    ownerDockPatchData(button,'ownerInterfaceBindings',JSON.stringify(bindings));
   }
   ownerDockPatchAttr(button,'aria-label',
    ownerCopy('equipment','pickerSoulSlotAria','Слот души','Soul slot')+suffix);
  }
 }
 if(key==='equipment.soul-search'){
  // A D1 save or Undo must update the live placeholder, not reset the query.
  const placeholder=ownerCopy('equipment','soulSearch',
   'Поиск совместимой души','Find a compatible Soul');
  for(const input of document.querySelectorAll(
   '#stagePicker [data-equipment-copy-placeholder="soulSearch"]'))
   if(input.placeholder!==placeholder)input.placeholder=placeholder;
 }
 if(key==='equipment.socket-overflow-hint'){
  const hint=ownerCopy('equipment','socketOverflowHint',
   'Сначала извлеките души из лишних слотов',
   'Remove Souls from extra sockets first');
  for(const button of document.querySelectorAll('#stagePicker [data-socket-capacity]'))
   if(button.disabled&&button.title!==hint)button.title=hint;
 }
}
function refreshVisibleProfileCopy(){
 // This source-only missing-race caption is also mounted in Origin,
 // outside detailContent. Save/Undo refresh both locations by the same key.
 for(const node of document.querySelectorAll(
  '#detailContent [data-profile-copy-key], #originRaceName [data-profile-copy-key]')){
  if(node.querySelector('.wiki-inline-input'))continue;
  const key=node.dataset.profileCopyKey;
  const value=ownerCopy('profile',key,node.dataset.profileCopyRu,node.dataset.profileCopyEn);
  ownerDockPatchText(node,value);
  const id=key.startsWith('field-')?'ps-profile-field-'+key.slice(6):
   key==='bio-label'||key==='bio-placeholder'?'ps-profile-description':null;
  const input=id?document.getElementById(id):null;
  if(input){
   if(key==='bio-placeholder')input.placeholder=value;
   else{input.setAttribute('aria-label',value);
    if(key.startsWith('field-'))input.placeholder=value;}
  }
 }
 // Profile text updates MUST NOT remount input elements, portrait or hero.
 const root=document.getElementById('detailContent');
 if(!root)return;
 const race=races[state.race]?.[lang==='en'?1:0]||races[state.race]?.[0]||'';
 const resolvedRace=race||profileDynamicText('portrait-race-missing');
 const setText=(selector,value)=>{
  for(const node of root.querySelectorAll(selector))ownerDockPatchText(node,value);
 };
 const portrait=root.querySelector('[data-profile-live="portrait-art"]');
 if(portrait)ownerDockPatchAttr(portrait,'alt',
  profileDynamicText('portrait-race-prefix')+' '+resolvedRace);
 // The source number is a standalone node, while direct editable caption
 // spans are handled above by their own profile-copy keys. Do not overwrite
 // a parent <small> or a draft under it when another CAS field changes.
 setText('[data-profile-live="hero-level-number"]',String(state.level));
 setText('[data-profile-live="passive-no-description"]',
  profileDynamicText('passive-no-description'));
 for(const node of root.querySelectorAll('[data-profile-live="passive-choice"]'))
  ownerDockPatchText(node,profileDynamicText(
   node.dataset.profileSelected==='true'?'passive-selected':'passive-select'));
 const tabs=root.querySelector('.ps-character-tabs');
 if(tabs)ownerDockPatchAttr(tabs,'aria-label',
  profileDynamicText('panel-accessibility'));
}
async function undoOwnerEdit(){
  if(!adminToken||!ownerEdits.length||ownerSaveInFlight())return;
  const last=ownerEdits[ownerEdits.length-1];
  editIsSaving=true;refreshOwnerUI();
  try{
    if(last.before===null){await apiRequest('/api/admin/reset',{key:last.key});delete override[last.key];}
    else{await apiRequest('/api/admin/override',{key:last.key,value:last.before});override[last.key]=last.before;}
    ownerEdits.pop();closeInlineEditor();
    if(last.key===wikiCoverKey){
     refreshWikiArtwork();
    }else if(last.key==='guideedit.wiki.labels'){
     refreshVisibleWikiLabels();saveView();
    }else if(last.key==='guideedit.honor.overview'&&
      honorOverviewPlainChange(last.after,last.before)){
     refreshVisibleHonorOverview();saveView();
    }else if(last.key.startsWith('guideedit.book.origin.')){
      refreshVisibleOriginCopy(last.key);saveView();
     }else if(last.key.startsWith('guideedit.book.profile.')){
     refreshVisibleProfileCopy();
     saveView();
    }else if(last.key.startsWith('guideedit.book.book-aria.')){
     window.PandoraStageAttributes?.refreshAccessibility?.(
      $('stageAttributes'),override,stageAttributesPage||'summary');
     saveView();
    }else if(last.key.startsWith('guideedit.book.buffs.reason.')){
     // A source-only reason cannot change the current hero/skill legality.
     renderStageAttributes();saveView();
    }else if(last.key.startsWith('guideedit.book.ui.label.')){
     refreshVisibleUICopy(last.key);
     // Account copy is patched in place; rebuilding the form loses unsent values.
     // UI copy does not affect catalogs or builds; preserve active inputs.
     saveView();
    }else if(/^guideedit\.book\.(equipment|path|catalog-sync|honor-view|owner-dock|owner-history|owner-dialog|wiki-ui|skill-ui|stats-ui|compare-metric)\./.test(last.key)||
      /^guideedit\.book\.wiki\.(?:map\.text|monster\.text|npc\.trade|chest\.text|item\.text)\.[a-z][a-z0-9-]*$/.test(last.key)){
     refreshVisibleOwnerCopy(last.key);saveView();
    }else await refreshOwnerCatalog();
  }catch(e){
   // Keep the owner workspace usable; the failed CAS request already marks
   // the save state as an error, and Undo remains available for a safe retry.
   showStudioToast((lang==='en'?'Could not undo the last edit: ':
    'Не удалось отменить последнюю правку: ')+e.message,'warning');
  }
  finally{editIsSaving=false;refreshOwnerUI()}
}
let ownerHistoryOpening=false;
async function showOverrideManager(event){
 // An authenticated owner must explicitly request this optional history.
 // Neither a guest nor a stale owner click may open the editing interface.
 if(ownerHistoryOpening||!adminEditing||!adminToken||
  !ownerCanStartAdminOperation())return;
 ownerHistoryOpening=true;
 const tokenAtClick=adminToken,button=event?.currentTarget;
 button?.setAttribute('aria-busy','true');
 button?.setAttribute('data-owner-history-loading','');
 try{
  const loader=window.PandoraStudioOwnerHistoryLoader;
  if(!loader?.ensure)throw Error('Owner history loader is missing');
  await loader.ensure();
  // Saved Book captions need their authored defaults for review/search and
  // Restore Original. Share the optional Book source only when it is used.
  if(Object.keys(override).some(key=>key.startsWith('guideedit.book.ui.label.book-'))){
   const book=window.PandoraHeroBookLoader;
   if(!book?.ensure)throw Error('Hero Book loader unavailable');
   await book.ensure();
  }
 }catch(error){
  console.warn('Owner history module could not load',error);
  if(adminEditing&&adminToken===tokenAtClick)
   showStudioToast(lang==='en'?'Could not load edit history. Retry the action.':
    'Не удалось загрузить историю правок. Повтори действие.','warning');
  return;
 }finally{
  button?.removeAttribute('aria-busy');
  button?.removeAttribute('data-owner-history-loading');
  ownerHistoryOpening=false;
 }
 // Session may have been signed out, revoked or replaced mid-download.
 if(!adminEditing||!adminToken||adminToken!==tokenAtClick||
  !ownerCanStartAdminOperation())return;
 const tr=(ru,en)=>lang==='en'?en:ru;
 const body=h('div',{class:'owner-manager'});
 // Editorial help belongs to the admin, never to a game record or a player.
 // Reuse the same CAS-backed inline text field as the other site sections.
 const authoredHistory=(key,ru,en)=>{
  const node=h('p',{class:'muted owner-history-caption',
   text:ownerCopy('owner-history',key,ru,en)});
  ownerCopyLabel(node,'owner-history',key,ru,en);
  return node;
 };
 // Only the authorial words in history counters and comparisons are D1
 // captions. Live entry totals, field values and source/game records remain
 // separate DOM nodes, never saved as translated text.
 const ownerHistoryTextRows=Object.freeze([
  ['shownLead','Показано','Showing'],
  ['shownOf','из','of'],
  ['shownSuffix','правок','edits'],
  ['beforeHeading','Было','Before'],
  ['afterHeading','Стало','After']
 ]);
 const ownerHistoryControlCopyRows=Object.freeze([
  ['searchPlaceholder','Найти предмет, NPC или изменённое поле…','Find an item, NPC or edited field…'],
  ['searchAria','Поиск среди ручных изменений','Search manual edits'],
  ['sectionAria','Раздел ручных правок','Manual edit section'],
  ['session','За этот сеанс','This session'],
  ['clear','Очистить','Clear'],
  ['clearAria','Очистить поиск по правкам','Clear edits search'],
  ['allSections','Все разделы','All sections']
 ]);
 const historyControlByKey=new Map(ownerHistoryControlCopyRows.map(row=>[row[0],row]));
 const historyControl=key=>{
  const row=historyControlByKey.get(key);
  if(!row)throw Error('Unknown authorial history control');
  return ownerCopy('owner-history',key,row[1],row[2]);
 };
 const bindHistoryControl=(node,key,attribute)=>{
  const row=historyControlByKey.get(key);
  if(!row)throw Error('Unknown history control binding');
  return bindOwnerInterfaceText(node,'owner-history',key,row[1],row[2],attribute);
 };
 // Audit only fixed authorial row chrome: status copy, an action caption
 // and a count prefix. Never record source field values, entry titles or totals.
 const ownerHistoryRowCopyRows=Object.freeze([
  ['pendingError','Есть ошибка сохранения. Исправь её перед изменением записей.',
   'A save failed. Resolve it before modifying records.'],
  ['pendingSaving','Идёт сохранение. Возврат исходных значений пока недоступен.',
   'Saving is in progress. Restoring original values is temporarily unavailable.'],
  ['fieldsChanged','Изменено полей:','Changed fields:'],
  ['openEncyclopedia','Открыть в энциклопедии','Open in Encyclopedia'],
  ['restoreOriginal','Вернуть оригинал','Restore original']
 ]);

 // These authorial hover texts are independent from their visible captions.
 // Runtime D1 record data, names and errors never enter this copy registry.
 const ownerHistoryAuxCopyRows=Object.freeze([
  ['clearHelp','Очищает только поиск. Сохранённые правки D1 не меняются.',
   'Clear the search only. Saved D1 edits stay unchanged.'],
  ['restoreHelp','После подтверждения удаляет только эту ручную правку из D1 и возвращает исходное значение.',
   'After confirmation removes just this D1 edit and restores the original value.'],
  ['openHelp','Показывает объект в энциклопедии без изменения его данных.',
   'Open the matching encyclopedia record without modifying it.'],
  ['dialogTitle','Все ручные правки','All manual edits'],
  ['confirmRestore','Вернуть исходные данные для','Restore original data for'],
  ['restoreFailure','Не удалось отменить правку:','Could not restore edit:'],
  ['catalogUnavailable','Исходный каталог временно недоступен','Game catalog temporarily unavailable']
 ]);
 const historyAuxByKey=new Map(ownerHistoryAuxCopyRows.map(row=>[row[0],row]));
 const historyAux=key=>{
  const row=historyAuxByKey.get(key);
  if(!row)throw Error('Unknown history authorial message');
  return ownerCopy('owner-history',key,row[1],row[2]);
 };
 const bindHistoryHelp=(node,key)=>{
  const row=historyAuxByKey.get(key);
  if(!row||!key.endsWith('Help'))throw Error('Unknown genuine hover source');
  bindOwnerInterfaceText(node,'owner-history',key,row[1],row[2],'aria-description');
  window.PandoraGuideTooltip?.attach(node,historyAux(key),{hoverDelay:350});
 };
 const historyRowCopyByKey=new Map(ownerHistoryRowCopyRows.map(row=>[row[0],row]));
 const historyRowCaption=(tag,className,key)=>{
  const source=historyRowCopyByKey.get(key);
  if(!source)throw Error('Unknown history row authorial copy');
  const [,ru,en]=source;
  const node=h(tag,{class:className,text:ownerCopy('owner-history',key,ru,en)});
  ownerCopyLabel(node,'owner-history',key,ru,en);
  return node;
 };
 const ownerHistoryTextByKey=new Map(ownerHistoryTextRows.map(row=>[row[0],row]));
 const historyCaption=(tag,className,key)=>{
  const source=ownerHistoryTextByKey.get(key);
  if(!source)throw Error('Unknown authorial history label');
  const [,ru,en]=source;
  const target=h(tag,{class:className,
   text:ownerCopy('owner-history',key,ru,en)});
  ownerCopyLabel(target,'owner-history',key,ru,en);
  return target;
 };
 body.append(authoredHistory('intro',
  'Ручные изменения, сохранённые в Cloudflare D1. Для каждой записи показаны раздел, поле, исходное значение игрового каталога и текущая правка. Неизвестные исходные значения отмечены отдельно.',
  'Manual changes saved in Cloudflare D1. Every entry shows its section, field, original game-catalog value, and your edit. Unknown original values are marked.'));
 const search=ownerPlainTextField({placeholder:historyControl('searchPlaceholder'),
  class:'owner-manager-search wiki-owner-search','aria-label':historyControl('searchAria')});
 bindHistoryControl(search,'searchPlaceholder','placeholder');
 bindHistoryControl(search,'searchAria','aria-label');
 const sectionFilter=h('select',{class:'owner-manager-section',
  'aria-label':historyControl('sectionAria')});
 bindHistoryControl(sectionFilter,'sectionAria','aria-label');
 const sessionOnly=h('input',{type:'checkbox'});
 const sessionCaption=h('span',{class:'owner-history-session-copy',text:historyControl('session')});
 const sessionLabel=h('label',{class:'owner-manager-session'},[sessionOnly,sessionCaption]);
 ownerCopyLabel(sessionCaption,'owner-history','session','За этот сеанс','This session');
 ownerCaptionActionGuard(sessionLabel,sessionCaption);
 const pendingNote=h('p',{class:'owner-manager-pending-note',role:'status',hidden:true});
 // Status nodes survive a live history redraw and retain an open D1 editor.
 const pendingError=historyRowCaption('span','owner-history-pending-error','pendingError');
 const pendingSaving=historyRowCaption('span','owner-history-pending-saving','pendingSaving');
 pendingNote.append(pendingError,pendingSaving);
 const count=h('p',{class:'owner-manager-summary',role:'status'});
 const shownValue=h('span',{class:'owner-history-live-count',text:'0'});
 const totalValue=h('span',{class:'owner-history-live-count',text:'0'});
 count.append(
  historyCaption('span','owner-history-count-copy','shownLead'),
  document.createTextNode(' '),shownValue,
  document.createTextNode(' '),
  historyCaption('span','owner-history-count-copy','shownOf'),
  document.createTextNode(' '),totalValue,
  document.createTextNode(' '),
  historyCaption('span','owner-history-count-copy','shownSuffix')
 );
 const list=h('div',{class:'owner-manager-list'});
 const clearSearch=h('button',{type:'button',class:'button-action owner-manager-search-clear',
  disabled:true,'aria-label':historyControl('clearAria'),
  onclick:()=>{search.value='';globalThis.PandoraNonCredentialGuard?.sync(search);
    draw();search.focus({preventScroll:true})}});
 const clearCaption=h('span',{class:'owner-history-clear-copy',text:historyControl('clear')});
 clearSearch.append(clearCaption);
 ownerCopyLabel(clearCaption,'owner-history','clear','Очистить','Clear');
 ownerCaptionActionGuard(clearSearch,clearCaption);
 bindHistoryControl(clearSearch,'clearAria','aria-label');
 bindHistoryHelp(clearSearch,'clearHelp');
 const draw=()=>{
  list.replaceChildren();
  const q=String(search.value||'').trim().toLocaleLowerCase('ru');
  clearSearch.disabled=!q;
  const allEntries=Object.entries(override).map(([key,value])=>
   window.PandoraOwnerChangeReview.inspect(key,value,{
    base:wikiBaseData,items:wikiBaseData?.items||catalogSource?.items,
    classes:catalog?.classes,lang,englishBranches:officialEnglish?.branches||{}}));
  const sections=[...new Set(allEntries.map(record=>record.section))]
   .sort((a,b)=>a.localeCompare(b,lang));
  const previousSection=sectionFilter.value;
  const allOption=h('option',{value:'',text:historyControl('allSections')});
  bindHistoryControl(allOption,'allSections','text');
  sectionFilter.replaceChildren(allOption);
  for(const section of sections)sectionFilter.append(h('option',{value:section,text:section}));
  sectionFilter.value=sections.includes(previousSection)?previousSection:'';
  const recentKeys=new Set(ownerEdits.map(edit=>edit.key));
  const entries=allEntries
   .filter(record=>!sectionFilter.value||record.section===sectionFilter.value)
   .filter(record=>!sessionOnly.checked||recentKeys.has(record.key))
   .filter(record=>!q||searchWords([record.key,record.title,...record.changes.flatMap(x=>
    [x.field,x.before,x.after])].join(' '),q))
   .sort((a,b)=>a.section.localeCompare(b.section,lang)||a.title.localeCompare(b.title,lang));
  shownValue.textContent=String(entries.length);
  totalValue.textContent=String(allEntries.length);
  pendingNote.hidden=!ownerSaveInFlight()&&ownerSaveState!=='error';
  pendingError.hidden=ownerSaveState!=='error';
  pendingSaving.hidden=ownerSaveState==='error';
  if(!entries.length)list.append(authoredHistory('empty',
   'Не найдено правок по выбранному запросу.','No edits match your search.'));
  for(const record of entries){
   const row=h('details',{class:'owner-manager-row owner-review-row'});
   row.open=Boolean(q)||entries.length<=4;
   const head=h('summary',{class:'owner-review-heading'},[
    h('strong',{text:record.title}),
    h('small',{class:'owner-history-fields-summary'},[
     historyRowCaption('span','owner-history-fields-copy','fieldsChanged'),
     document.createTextNode(' '),
     h('span',{class:'owner-history-field-count',text:String(record.changes.length)})
    ])
   ]);
   // A summary's source caption edits directly; double click never toggles it.
   const countCaption=head.querySelector('.owner-history-fields-copy');
   if(countCaption)ownerCaptionActionGuard(head,countCaption);
   const edits=h('div',{class:'owner-review-changes'});
   for(const entry of record.changes){
    const change=h('div',{class:'owner-review-change'});
    change.append(h('strong',{class:'owner-review-field',text:entry.field}),
     h('div',{class:'owner-review-comparison'},[
      h('div',{class:'owner-review-before'},[
       historyCaption('small','owner-history-comparison-copy','beforeHeading'),
       h('p',{text:entry.before})]),
      h('div',{class:'owner-review-after'},[
       historyCaption('small','owner-history-comparison-copy','afterHeading'),
       h('p',{text:entry.after})])
     ]));
    edits.append(change);
   }
   const actions=h('div',{class:'owner-review-actions'});
   if(record.target&&record.target.id&&wikiDataOrCatalogHasRecord(record.target)){
    const openButton=h('button',{type:'button',onclick:()=>{
     $('modalRoot').hidden=true;$('modalRoot').replaceChildren();
     openWiki(record.target.type,record.target.id);
     showWorkbench();
    }});
    const openCaption=historyRowCaption('span','owner-history-open-copy','openEncyclopedia');
    openButton.append(openCaption);
    ownerCaptionActionGuard(openButton,openCaption);
    actions.append(openButton);
   }
   const resetAction=h('button',{type:'button',class:'owner-review-reset',
    onclick:async event=>{
     if(!ownerCanStartAdminOperation())return;
     if(!confirm(historyAux('confirmRestore')+
      (lang==='en'?' “':' «')+record.title+(lang==='en'?'”?':'»?')))return;
     editIsSaving=true;
     const resetButton=event.currentTarget;
     resetButton.disabled=true;refreshOwnerUI();
     const previous=activeOverride(record.key);
     try{
      await apiRequest('/api/admin/reset',{key:record.key});
      ownerEdits.push({key:record.key,before:previous,after:null});
      delete override[record.key];draw();
       if(record.key===wikiCoverKey){
        refreshWikiArtwork();
       }else if(record.key==='guideedit.wiki.labels'){
        refreshVisibleWikiLabels();saveView();
       }else if(record.key==='guideedit.honor.overview'&&
         honorOverviewPlainChange(previous,null)){
        refreshVisibleHonorOverview();saveView();
       }else if(record.key.startsWith('guideedit.book.origin.')){
        refreshVisibleOriginCopy(record.key);saveView();
       }else if(record.key.startsWith('guideedit.book.profile.')){
        refreshVisibleProfileCopy();saveView();
       }else if(record.key.startsWith('guideedit.book.book-aria.')){
        window.PandoraStageAttributes?.refreshAccessibility?.(
         $('stageAttributes'),override,stageAttributesPage||'summary');
        saveView();
       }else if(record.key.startsWith('guideedit.book.buffs.reason.')){
        renderStageAttributes();saveView();
       }else if(record.key.startsWith('guideedit.book.ui.label.')){
        refreshVisibleUICopy(record.key);
        // A text reset never rebuilds the live login or password form.
        saveView();
       }else if(record.key.startsWith('guideedit.book.owner-dock.')||
        record.key.startsWith('guideedit.book.owner-history.')||
        record.key.startsWith('guideedit.book.owner-dialog.')||
        /^guideedit\.book\.(equipment|path|catalog-sync|honor-view)\./.test(record.key)){
        // Reset author copy only. Preserve the live picker and build draft.
        refreshVisibleOwnerCopy(record.key);saveView();
       }else void refreshOwnerCatalog();
       refreshOwnerUI();
     }catch(error){showStudioToast(historyAux('restoreFailure')+' '+error.message,'warning')}
     finally{
      editIsSaving=false;refreshOwnerUI();
      if(resetButton.isConnected)resetButton.disabled=false;
      if(body.isConnected)draw();
     }
    }});
   const resetCaption=historyRowCaption('span','owner-history-reset-copy','restoreOriginal');
   resetAction.append(resetCaption);
   ownerCaptionActionGuard(resetAction,resetCaption);
   actions.append(resetAction);
   row.append(head,edits,actions);list.append(row);
   const reset=actions.querySelector('.owner-review-reset');
   if(reset)bindHistoryHelp(reset,'restoreHelp');
   const openAction=actions.querySelector('button:not(.owner-review-reset)');
   if(openAction)bindHistoryHelp(openAction,'openHelp');
  }
 };
 function wikiDataOrCatalogHasRecord(target){
  if(target.type==='item'||target.type==='chest')
   return Boolean(wikiBaseData?.items?.[target.id]||catalogSource?.items?.[target.id]);
  if(target.type==='monster')return Boolean(wikiIndex?.records('monster')?.[target.id]||
   wikiBaseData?.monsters?.[target.id]);
  if(target.type==='skill')return Boolean(wikiBaseData?.skills?.[target.id]);
  if(target.type==='npc')return Boolean(wikiBaseData?.trades?.npcs?.[target.id]||
   window.PandoraAstirLocations?.npcRecords?.()[target.id]||
   wikiData?.townNpcs?.[target.id]||wikiIndex?.records('npc')?.[target.id]);
  if(target.type==='soul')return Boolean(wikiBaseData?.souls?.[target.id]);
  if(target.type==='map')return Boolean(wikiIndex?.records('map')?.[target.id]||
   wikiBaseData?.maps?.[target.id]||
   wikiBaseData?.trades?.mapNames?.[target.id]||
   window.PandoraAstirLocations?.district(target.id));
  if(target.type==='instance')return (wikiBaseData?.instances||[]).some(x=>
   String(x.id)===String(target.id));
  return false;
 }
 search.addEventListener('input',draw);
 // Escape clears only the current history filter; it does not close the
 // editor, lose the selected section, or modify any saved D1 records.
 search.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!search.value)return;
  event.preventDefault();event.stopPropagation();
  search.value='';globalThis.PandoraNonCredentialGuard?.sync(search);
  draw();search.focus({preventScroll:true});
 });
 sectionFilter.addEventListener('change',draw);
 sessionOnly.addEventListener('change',draw);
 body.append(
  h('div',{class:'owner-manager-search-row'},[search,clearSearch]),
  h('div',{class:'owner-manager-filters'},[sectionFilter,sessionLabel]),
  pendingNote,count,list);
 // Search placeholder, accessible names and native options are not direct
 // text targets. Their captions live in this single collapsed owner editor.
 const controlEditor=ownerInterfaceEditor('owner-history',
  [...ownerHistoryControlCopyRows,
   ...ownerHistoryAuxCopyRows.filter(row=>row[0]!=='dialogTitle')],
  'Подписи и подсказки истории','History captions and hints');
 if(controlEditor)body.append(controlEditor);
 // Hidden transient status messages are not ordinarily visible to double-click;
 // expose just those two source strings in the existing collapsed owner UI.
 const statusEditor=ownerInterfaceEditor('owner-history',
  ownerHistoryRowCopyRows.filter(row=>row[0].startsWith('pending')),
  'Подписи состояний сохранения','Save status captions');
 if(statusEditor)body.append(statusEditor);
 draw();
 const dialog=modal(historyAux('dialogTitle'),body);
 const title=dialog.querySelector('h2');
 ownerCopyLabel(title,'owner-history','dialogTitle','Все ручные правки',
  'All manual edits',{onCommitted:value=>ownerDockPatchAttr(dialog,'aria-label',value)});
 if(!wikiBaseData)void loadWiki().then(()=>{if(body.isConnected)draw()})
  .catch(()=>{if(body.isConnected)showStudioToast(historyAux('catalogUnavailable'),'warning')});
}

function allowedArtwork(value){return localArtwork(value); }
function editor(el){
  const key=el?.dataset?.editKey;
  if(!adminEditing||!adminToken||!key)return;
  closeInlineEditor();
  const visual=key.startsWith('visual.'),slotEdit=key.startsWith('itemslots.');
  const original=visual?(el.getAttribute('src')||''):(el.textContent||'');
  const previous=activeOverride(key);
  const root=h('div',{class:'inline-owner-editor',role:'dialog','aria-label':'Изменение '+key});
  const bar=h('div',{class:'inline-owner-head'});
  bar.append(h('strong',{text:visual?'Сменить изображение':'Изменить текст'}),
    h('button',{type:'button',text:'✕','aria-label':'Закрыть редактор',onclick:closeInlineEditor}));
  const input=visual?ownerPlainTextField({class:'owner-plain-path',
   'aria-label':'Путь к изображению',value:original,placeholder:'assets/image.webp'}):
   slotEdit?h('input',{type:'number',min:'0',max:'3',step:'1',value:original,'aria-label':'Базовые слоты душ предмета'}):
    ownerPlainTextField({multiline:true,rows:key.startsWith('skilldesc.')?5:3,
   class:'owner-plain-multiline','aria-label':'Редактируемый текст'});
  if(!visual){input.value=original;
   if(slotEdit)globalThis.PandoraNonCredentialGuard?.sync(input);}
  const feedback=h('div',{class:'owner-github-feedback',role:'status','aria-live':'polite'});
  root.append(bar);
  if(visual){
    const preview=h('img',{class:'inline-owner-preview',src:original,alt:'Предпросмотр'});
    input.addEventListener('input',()=>{if(allowedArtwork(input.value.trim()))preview.src=input.value.trim()});
    root.append(preview);
    const gallery=h('div',{class:'inline-owner-gallery'});
    for(const src of [...new Set(['assets/pandora-logo.png',...races.flatMap(r=>[imageUrl(r[2]),imageUrl(r[3])])])]){
      const button=h('button',{type:'button',title:src,'aria-label':'Выбрать '+src,onclick:()=>{input.value=src;preview.src=src}});
      button.append(h('img',{src,alt:''}));gallery.append(button);
    }
    root.append(gallery);
  }
  root.append(input);
  const actions=h('div',{class:'inline-owner-actions'});
  const save=h('button',{type:'button',class:'primary',text:'Сохранить'});
  const reset=h('button',{type:'button',text:'Вернуть оригинал',disabled:previous===null});
  const cancel=h('button',{type:'button',text:'Отмена',onclick:closeInlineEditor});
  save.onclick=async()=>{
    if(editIsSaving)return;
    const value=input.value.trim();
    if(slotEdit?!/^[0-3]$/.test(value):visual?!allowedArtwork(value):(!value||value.length>((key.startsWith('skilldesc.')||key.startsWith('itemdesc.'))?2000:240))){
      feedback.textContent=slotEdit?'Допустимое число слотов душ: 0–3.':
       visual?'Недопустимый путь: разрешены assets/ и иконки актуального игрового сервера.':'Некорректная длина текста.';return;
    }
    if(value===previous){closeInlineEditor();return;}
    editIsSaving=true;save.disabled=true;reset.disabled=true;
    try{
      await apiRequest('/api/admin/override',{key,value});
      ownerEdits.push({key,before:previous,after:value});override[key]=value;
      closeInlineEditor();refreshOwnerCatalog();
    }catch(e){feedback.textContent=e.message}
    finally{editIsSaving=false;save.disabled=false;reset.disabled=false;refreshOwnerUI()}
  };
  reset.onclick=async()=>{
    if(editIsSaving||previous===null)return;
    editIsSaving=true;reset.disabled=true;save.disabled=true;
    try{
      await apiRequest('/api/admin/reset',{key});
      ownerEdits.push({key,before:previous,after:null});delete override[key];
      closeInlineEditor();refreshOwnerCatalog();
    }catch(e){feedback.textContent=e.message}
    finally{editIsSaving=false;reset.disabled=false;save.disabled=false;refreshOwnerUI()}
  };
  actions.append(save,reset,cancel);
  root.append(actions,feedback);
  const width=Math.min(390,window.innerWidth-24);
  const rect=el.getBoundingClientRect();
  root.style.width=width+'px';
  root.style.left=Math.min(Math.max(12,rect.left),Math.max(12,window.innerWidth-width-12))+'px';
  root.style.top=Math.min(Math.max(12,rect.bottom+8),Math.max(12,window.innerHeight-350))+'px';
  document.body.append(root);activeInlineEditor=root;
  input.focus();
}

// Password managers can ignore autocomplete=off on ordinary inputs.
 // Plain-text editor fields intentionally do not resemble username/password
 // controls; use a text node, not a form-associated input.
 function ownerPlainTextField(attrs={}){
  const {multiline=false,rows,value='',...rest}=attrs;
  const el=h(multiline?'div':'span',{
   ...rest,role:'textbox',contenteditable:'plaintext-only',
   'aria-multiline':multiline?'true':'false',
   'data-owner-text-field':'true',spellcheck:'false',
   autocapitalize:'off',tabindex:'0'});
  if(rest.placeholder)el.dataset.placeholder=String(rest.placeholder);
  if(multiline&&rows)el.style.minHeight=Math.max(72,Number(rows)*24)+'px';
  Object.defineProperty(el,'value',{
   configurable:false,get(){return el.textContent||''},
   set(v){el.textContent=String(v??'')}
  });
  el.value=value;
  if(!multiline)el.addEventListener('keydown',e=>{
   if(e.key==='Enter'){e.preventDefault();el.blur()}
  });
  return el;
 }
function guardOwnerInput(input){
 input.setAttribute('autocomplete','off');
 input.setAttribute('autocorrect','off');
 input.setAttribute('autocapitalize','off');
 input.setAttribute('spellcheck','false');
 input.setAttribute('data-lpignore','true');
 input.setAttribute('data-1p-ignore','true');
 input.setAttribute('data-bwignore','true');
 input.setAttribute('data-form-type','other');
 input.setAttribute('data-owner-editor','true');
 input.readOnly=true;
 input.addEventListener('pointerdown',()=>{input.readOnly=false},{once:true});
 input.addEventListener('keydown',()=>{input.readOnly=false},{once:true});
 input.addEventListener('focus',()=>{input.readOnly=false},{once:true});
 return input;
}
function editWikiValue(node,initial,{type='text',options=[],min=0,max=100000,integer=false,strictInteger=false,numericLabel=null,numberError=null,returnFocus=node,onCommit,onCommitted,onFinished}={}){
 if(!adminEditing||!adminToken||
  node.querySelector('input,select,textarea,[data-owner-text-field]'))return;
 const before=String(initial??''),visibleNodes=[...node.childNodes];
 const ownerSay=(ru,en)=>lang==='en'?en:ru;
 let finished=false,saving=false;
 const inlineError=message=>{
  let feedback=node.querySelector('.ui-content-inline-error');
  if(!feedback){
   feedback=h('small',{class:'ui-content-inline-error',role:'alert'});
   node.append(feedback);
  }
  feedback.textContent=message;
 };
 const control=type==='select'?h('select',{class:'wiki-inline-select','aria-label':ownerSay('Выбери значение','Choose a value')}):
  type==='textarea'||type==='text'?ownerPlainTextField({
   multiline:type==='textarea',rows:6,
   class:'wiki-inline-input wiki-owner-plaintext owner-editor-unified',
   'aria-label':type==='textarea'?ownerSay('Изменить описание','Edit description'):
    ownerSay('Изменить значение','Edit value')}):
  h('input',{type:'number',class:'wiki-inline-input',
   'aria-label':numericLabel||ownerSay('Изменить значение','Edit value'),min:String(min),max:String(max),
   step:integer?'1':'any'});
 // Only a live editor carries this marker. Permanent owner search fields
 // and immediate-save selects share styling classes but are not drafts.
 control.setAttribute('data-owner-inline-draft','');
 if(type==='select'){
  for(const option of options){
   const el=h('option',{value:option.value,text:option.label});
   el.selected=option.value===before;control.append(el);
  }
 }else{control.value=before;
  if(type==='number')globalThis.PandoraNonCredentialGuard?.sync(control);
 }
 if(type==='number')guardOwnerInput(control);
 const restore=()=>{if(node.isConnected){node.replaceChildren(...visibleNodes);
  node.classList.remove('wiki-inline-saving');node.removeAttribute('aria-busy')}
  onFinished?.()};
 // Only an explicit keyboard cancellation returns focus. A blur/Tab save
 // must leave the next native target alone, even if D1 resolves later.
 const restoreEscapeFocus=()=>{
  if(typeof document==='undefined')return;
  const active=document.activeElement;
  // onFinished may itself open/focus another control. Never steal it.
  if(active&&active!==document.body&&active!==document.documentElement&&
   active!==control)return;
  // A sibling editor host may have been removed by onFinished. Its caller
  // supplies the original, newly revealed caption or button instead.
  const target=returnFocus?.tabIndex>=0||returnFocus?.hasAttribute?.('tabindex')?
   returnFocus:returnFocus?.closest?.('button,a[href],summary,[tabindex]');
  if(!target?.isConnected||target.closest?.('[hidden],[inert]')||
   target.matches?.(':disabled,[aria-disabled="true"]')||
   !target.getClientRects?.().length)return;
  target.focus({preventScroll:true});
  // Closing a long full-width equipment label can shrink the grid and
  // move the original caption outside the viewport. Reveal only as needed.
  if(document.activeElement===target)
   target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
 };
 const save=async()=>{
  if(finished||saving)return;
  const raw=control.value;
  const value=type==='number'?(raw.trim()===''?null:Number(raw)):raw.trim();
  if(type==='number'&&value===null&&before===''){finished=true;restore();return}
   if(type==='number'&&(value===null||!Number.isFinite(value)||value<min||value>max||
   (integer&&!Number.isInteger(value))||
   (strictInteger&&!/^(?:0|[1-9][0-9]*)$/.test(raw.trim())))){
   control.setCustomValidity(numberError||ownerSay('Введите корректное значение',
    'Enter a valid value'));control.reportValidity();control.focus();return;
  }
  if(type!=='number'&&type!=='select'&&(value.length>2000||(!value&&type==='text'))){
   const message=ownerSay('Некорректная длина текста',
    'Invalid text length');
   if(control.setCustomValidity){control.setCustomValidity(message);control.reportValidity()}
   else inlineError(message);
   control.focus();return;
  }
  if(String(value)===before){finished=true;restore();return}
  // contenteditable spans ignore the disabled property. Freeze the exact
  // submitted draft until D1 confirms it; never discard edits typed mid-save.
  saving=true;node.classList.add('wiki-inline-saving');
  node.setAttribute('aria-busy','true');
  if(control.matches('[data-owner-text-field]')){
   control.setAttribute('contenteditable','false');
   control.setAttribute('aria-disabled','true');
  }else control.disabled=true;
  try{await onCommit(value);finished=true;restore();onCommitted?.(value)}
  catch(error){saving=false;node.classList.remove('wiki-inline-saving');
   node.removeAttribute('aria-busy');
   if(control.matches('[data-owner-text-field]')){
    control.setAttribute('contenteditable','plaintext-only');
    control.removeAttribute('aria-disabled');
   }else control.disabled=false;
   const message=ownerSay('Не сохранено: ','Not saved: ')+
    String(error.message||ownerSay('Ошибка','Error'));
   if(control.setCustomValidity){
    control.setCustomValidity(message);control.reportValidity();
   }else inlineError(message);
   control.focus()}
 };
 control.oninput=()=>{
  if(control.setCustomValidity)control.setCustomValidity('');
  node.querySelector('.ui-content-inline-error')?.remove();
 };
 control.onblur=()=>{if(type==='select'){if(!saving){finished=true;restore()}}else void save()};
 control.onchange=()=>{if(type==='select')void save()};
 control.onkeydown=e=>{
  if(saving){e.preventDefault();e.stopPropagation();return}
  if(e.key==='Escape'){
   // Editing Escape must not also dismiss the equipped-item picker, Book,
   // or any other parent panel listening for document-level shortcuts.
   const wasFocused=typeof document!=='undefined'&&document.activeElement===control;
   e.preventDefault();e.stopPropagation();finished=true;restore();
   if(wasFocused)restoreEscapeFocus();
  }else if(e.key==='Enter'&&(type!=='textarea'||e.ctrlKey)){
   e.preventDefault();e.stopPropagation();void save();
  }
 };
 node.replaceChildren(control);control.focus();
 if(type==='number')control.select();
 else if(type==='text')window.getSelection()?.selectAllChildren(control);
}
// Repeated blur saves of different labels must not race and overwrite each
// other: construct each merged RU/EN/hint D1 patch only after the previous
// write to the SAME semantic key finishes. Other records remain independent.
const ownerGuideWriteQueue=new Map();
let ownerGuidePendingWrites=0;
async function saveGuidePatch(key,fields){
 if(!adminEditing||!adminToken)throw Error('Редактор справочника недоступен');
 ownerGuidePendingWrites++;
 if(key==='wiki.labels')wikiLabelPendingWrites++;
 refreshOwnerUI();
 const previous=ownerGuideWriteQueue.get(key);
 const write=(previous?previous.catch(()=>{}):Promise.resolve())
  .then(()=>saveGuidePatchNow(key,fields));
 ownerGuideWriteQueue.set(key,write);
 try{return await write}
 finally{
  if(ownerGuideWriteQueue.get(key)===write)ownerGuideWriteQueue.delete(key);
  ownerGuidePendingWrites=Math.max(0,ownerGuidePendingWrites-1);
  if(key==='wiki.labels')
   wikiLabelPendingWrites=Math.max(0,wikiLabelPendingWrites-1);
  refreshOwnerUI();
 }
}
async function saveGuidePatchNow(key,fields){
 if(!adminEditing||!adminToken||!window.PandoraHonorGuide)
  throw Error('Редактор справочника недоступен');
 const overrideKey='guideedit.'+key,before=activeOverride(overrideKey);
 let old={};try{old=JSON.parse(before||'{}')}catch{}
 const patch={...(old&&typeof old==='object'&&!Array.isArray(old)?old:{}),...fields};
 const serialized=JSON.stringify(patch);
 if(!window.PandoraHonorGuide.validOverride(key,serialized))
  throw Error('Некорректный текст справочника');
 if(serialized===before)return;
 editIsSaving=true;
 try{
  await apiRequest('/api/admin/override',{key:overrideKey,value:serialized});
  override[overrideKey]=serialized;ownerEdits.push({key:overrideKey,before,after:serialized});
  const plainHonor=key==='honor.overview'&&honorOverviewPlainChange(before,serialized);
  if(plainHonor)refreshVisibleHonorOverview();
  if(key==='wiki.labels')refreshVisibleWikiLabels();
  if(key.startsWith('book.origin.'))refreshVisibleOriginCopy('guideedit.'+key);
  if(key.startsWith('book.profile.'))refreshVisibleProfileCopy();
  if(key.startsWith('book.ui.label.'))
   refreshVisibleUICopy('guideedit.'+key);
  if(key.startsWith('book.book-aria.'))
   window.PandoraStageAttributes?.refreshAccessibility?.(
    $('stageAttributes'),override,stageAttributesPage||'summary');
  if(key.startsWith('book.origin.hint')||key.startsWith('book.equipment.')||key.startsWith('book.path.')||
     key.startsWith('book.catalog-sync.')||key.startsWith('book.honor-view.')||
     key.startsWith('book.owner-dock.')||key.startsWith('book.owner-history.')||
     key.startsWith('book.owner-dialog.')||key.startsWith('book.wiki-ui.')||
     key.startsWith('book.skill-ui.')||key.startsWith('book.stats-ui.')||
     key.startsWith('book.compare-metric.')||
     /^book\.wiki\.(?:map\.text|monster\.text|npc\.trade|chest\.text|item\.text)\.[a-z][a-z0-9-]*$/.test(key))
   refreshVisibleOwnerCopy('guideedit.'+key);
  if(activeTab==='wiki'&&wikiSelection.type==='honor'&&key!=='wiki.labels'&&!plainHonor&&
     !key.startsWith('book.catalog-sync.')&&
     !key.startsWith('book.honor-view.')){
   // Only data/list changes need a full Honor rerender. Source-authored
   // labels update in place; remounting would discard active owner drafts.

   const pane=$('detailContent'),position=pane?.scrollTop||0;
   wikiRenderSelected?.();
   if(pane)pane.scrollTop=position;
   saveView();
  }else if(key==='wiki.labels'||plainHonor)saveView();
  else if(key.startsWith('book.origin.')||
   key.startsWith('book.ui.label.account-')||
   key.startsWith('book.ui.label.library-')||
   key.startsWith('book.ui.label.status-')||
   key.startsWith('book.ui.label.book-')||
   key.startsWith('book.profile.'))saveView(); // leave inline editor mounted
  else if(key.startsWith('book.'))saveView(); // refresh Book only after the input is restored
  else renderStageAttributes();
 }finally{editIsSaving=false;refreshOwnerUI()}
}
async function saveGuideList(key,rows){
 if(!['honor.zones','honor.wars'].includes(key)||!Array.isArray(rows))
  throw Error(wt('Неизвестный список','Unknown list'));
 const overrideKey='guideedit.'+key,before=activeOverride(overrideKey),value=JSON.stringify(rows);
 if(!window.PandoraHonorGuide?.validOverride(key,value))
  throw Error(wt('Проверь названия и связи списка','Check list names and links'));
 if(value===before)return;
 editIsSaving=true;
 try{
  await apiRequest('/api/admin/override',{key:overrideKey,value});
  override[overrideKey]=value;ownerEdits.push({key:overrideKey,before,after:value});
  if(activeTab==='wiki'&&wikiSelection.type==='honor'){
   const pane=$('detailContent'),position=pane?.scrollTop||0;
   wikiRenderSelected?.();
   if(pane)pane.scrollTop=position;
   saveView();
  }
 }finally{editIsSaving=false;refreshOwnerUI()}
}
async function saveWikiRecordPatch(type,id,updates,{verifyUncertain=false}={}){
 if(!adminToken||!adminEditing)throw Error('Недостаточно прав');
 const key='wikiedit.'+type+'.'+id;
 const previous=wikiRecordWriteQueue.get(key);
 // Build the patch only AFTER the previous write and its catalog reindex.
 // Otherwise two quick edits to one record race, and the last one silently
 // overwrites unrelated fields already saved by the first.
 const writing=(previous?previous.catch(()=>{}):Promise.resolve()).then(async()=>{
  let current={};
  try{current=JSON.parse(override[key]||'{}')}catch{}
  const changes=typeof updates==='function'?updates(current):updates;
  const patch={...current,...changes};
  if(!/^[0-9]+$/.test(String(id))){
   if(!window.PandoraWikiOwnerData.validTownPatch(type,id,patch))
    throw Error('Некорректное значение специального справочника');
  }else if(!window.PandoraWikiOwnerData.validPatch(type,patch))
   throw Error('Некорректное значение поля');
  const before=activeOverride(key),after=JSON.stringify(patch);
  if(before===after)return;
  await apiRequest('/api/admin/override',{key,value:after},adminToken,{verifyUncertain});
  ownerEdits.push({key,before,after});override[key]=after;
  await refreshOwnerCatalog();
 });
 wikiRecordWriteQueue.set(key,writing);
 editIsSaving=true;
 try{
  return await writing;
 }finally{
  // Only the latest queued operation may release the record's busy state.
  if(wikiRecordWriteQueue.get(key)===writing)wikiRecordWriteQueue.delete(key);
  if(!wikiRecordWriteQueue.size)editIsSaving=false;
  refreshOwnerUI();
 }
}
// Map list changes must not silently overwrite a later owner edit from
// another control. Queue serialization alone cannot detect stale UI snapshots.
// Keep array order semantic and object key order irrelevant.
function wikiMapListEqual(a,b){
 const stable=value=>Array.isArray(value)?value.map(stable):
  value&&typeof value==='object'?
  Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
 return JSON.stringify(stable(Array.isArray(a)?a:[]))===
  JSON.stringify(stable(Array.isArray(b)?b:[]));
}
// A queued D1 CAS is not enough when a control submits an old whole-list
// snapshot. Resolve the latest record after earlier writes and reject stale
// input instead of silently overwriting a second edit.
function saveWikiRecordList(type,id,field,expected,next){
 const allowed={map:['tags','sections','extraSections','npcs','loot','roster','mobs'],
  skill:['reqs'],soul:['slots'],monster:['loot'],npc:['maps'],instance:['mobs']};
 if(!allowed[type]?.includes(field))throw Error('Unsupported owner list');
 return saveWikiRecordPatch(type,id,()=>{
  const record=wikiIndex.records(type)?.[String(id)];
  if(!record)throw Error(wt('Запись больше не доступна.','The record is no longer available.'));
  const current=type==='map'&&field==='roster'?
   record.roster??record.reportedSpawns??[]:record[field];
  if(!wikiMapListEqual(expected,current))
   throw Error(wt('Список уже изменён. Обнови карточку и повтори действие.',
    'This list has changed. Refresh the record and try again.'));
  return {[field]:next};
 });
}
function saveWikiMapList(id,field,expected,next){
 if(!['tags','sections','extraSections','npcs','loot'].includes(field))
  throw Error('Unsupported map list');
 return saveWikiRecordList('map',id,field,expected,next);
}
// The map's monster IDs and the matching curator roster form one D1 write.
// Removing a linked monster also clears its reported row without stale data.
function saveWikiMapMonsterList(id,expected,next){
 return saveWikiRecordPatch('map',id,()=>{
  const rec=wikiIndex.records('map')?.[String(id)];
  if(!rec)throw Error(wt('Локация больше не доступна.','The location is no longer available.'));
  if(!wikiMapListEqual(expected,rec.mobs))
   throw Error(wt('Список уже изменён. Обнови карточку и повтори действие.',
    'This list has changed. Refresh the record and try again.'));
  const reports=rec.roster??rec.reportedSpawns;
  if(!Array.isArray(reports)||!reports.length)return {mobs:next};
  const present=new Set(next.map(String));
  return {mobs:next,roster:reports.map(row=>row.monsterId!=null&&
   !present.has(String(row.monsterId))?{...row,monsterId:null}:row)};
 });
}
async function saveWikiRecordField(type,id,field,value){
 if(field.startsWith('resists.'))
  return saveWikiRecordPatch(type,id,current=>({
   resists:{...(wikiData?.monsters?.[id]?.resists||{}),
    ...(current.resists||{}),[field.slice(8)]:value}
  }));
 return saveWikiRecordPatch(type,id,{[field]:value});
}
async function saveWikiSpawns(monsterId,type,placeId,include,replacesId=null){
 if(!adminToken||!adminEditing)throw Error('Недостаточно прав');
 const recordKey='spawnedit.'+monsterId;
 const previous=wikiRecordWriteQueue.get(recordKey);
 // One monster owns one authoritative spawn override. Each operation must
 // read the refreshed relation index AFTER the earlier save has finished.
 const writing=(previous?previous.catch(()=>{}):Promise.resolve()).then(async()=>{
  // The legacy spawnedit key is only replayed for original numeric OS monster
  // IDs and original maps/dungeons. Do not acknowledge an owner-only key
  // that the published overlay reader would silently ignore.
  if(!/^[1-9][0-9]{0,14}$/.test(String(monsterId))||
   !Object.hasOwn(wikiBaseData?.monsters||{},String(monsterId)))
   throw Error(wt('Для созданного монстра изменяй список локации или подземелья.',
    'Edit the location or dungeon list for a custom monster.'));
  if(type==='map'&&!Object.hasOwn(wikiBaseData?.maps||{},String(placeId)))
   throw Error('Нельзя разместить монстра: карта отсутствует в игровом каталоге.');
  if(type==='instance'&&!(wikiBaseData?.instances||[]).some(x=>String(x.id)===String(placeId)))
   throw Error('Подземелье отсутствует в игровом каталоге.');
  if(!wikiData?.monsters?.[monsterId])throw Error('Монстр не найден в каталоге.');
  // Curated locations live in their own wikiedit.map records. They must not
  // be smuggled into this numeric-only D1 spawn snapshot: editing an official
  // location must leave all curated links in place.
  const current=wikiIndex.locations(monsterId)
   .filter(x=>x.type==='map'?
    Object.hasOwn(wikiBaseData?.maps||{},String(x.id)):
    x.type==='instance'&&(wikiBaseData?.instances||[])
     .some(entry=>String(entry.id)===String(x.id)))
   .map(x=>({type:x.type,id:String(x.id)}));
  const wanted=new Map(current.map(x=>[x.type+':'+x.id,x]));
  const key=type+':'+placeId;
  if(replacesId!=null){
   const oldKey=type+':'+replacesId;
   if(!include||!wanted.has(oldKey))
    throw Error('Исходное место появления больше не найдено. Обнови список.');
   if(oldKey===key)return;
   // Remove and add in memory, then publish ONE checked D1 override.
   wanted.delete(oldKey);
  }
  if(include)wanted.set(key,{type,id:String(placeId)});else wanted.delete(key);
  const rows=[...wanted.values()];
  if(!window.PandoraWikiOwnerData.validSpawns(rows))
   throw Error('Некорректные места появления');
  const before=activeOverride(recordKey),after=JSON.stringify(rows);
  if(before===after)return;
  await apiRequest('/api/admin/override',{key:recordKey,value:after});
  override[recordKey]=after;ownerEdits.push({key:recordKey,before,after});
  await refreshOwnerCatalog();
 });
 wikiRecordWriteQueue.set(recordKey,writing);
 editIsSaving=true;
 try{
  return await writing;
 }finally{
  if(wikiRecordWriteQueue.get(recordKey)===writing)wikiRecordWriteQueue.delete(recordKey);
  if(!wikiRecordWriteQueue.size)editIsSaving=false;
  refreshOwnerUI();
 }
}
// Whole-list editor payloads are snapshots, not independent field patches.
// Never let a stale edit overwrite a newer result for the same D1 key.
function enqueueWikiOwnerListWrite(key,expectedBefore,apply){
 const earlier=wikiRecordWriteQueue.get(key);
 const writing=(earlier?earlier.catch(()=>{}):Promise.resolve()).then(async()=>{
  if(activeOverride(key)!==expectedBefore)
   throw Error(wt('Список уже изменён. Открой запись заново и повтори правку.',
    'This list has changed. Reopen the entry and try again.'));
  return apply();
 });
 wikiRecordWriteQueue.set(key,writing);
 editIsSaving=true;
 return writing.finally(()=>{
  if(wikiRecordWriteQueue.get(key)===writing)wikiRecordWriteQueue.delete(key);
  if(!wikiRecordWriteQueue.size)editIsSaving=false;
  refreshOwnerUI();
 });
}
async function saveWikiRelationRows(kind,id,rows){
 if(!adminToken||!adminEditing)throw Error('Недостаточно прав');
 if(kind!=='drop'&&kind!=='chest')throw Error('Неизвестный тип связи');
 if(!(kind==='drop'?window.PandoraWikiOwnerData.validDrops(rows):
   window.PandoraWikiOwnerData.validChest(rows)))throw Error('Проверь список и числа');
 const key=kind+'edit.'+id,expectedBefore=activeOverride(key);
 const value=JSON.stringify(rows);
 return enqueueWikiOwnerListWrite(key,expectedBefore,async()=>{
  const saved=JSON.parse(value);
  const valid=kind==='drop'?
   window.PandoraWikiOwnerData.validDrops(saved):
   window.PandoraWikiOwnerData.validChest(saved);
  if(!valid)throw Error('Проверь список и числа');
  // Reject orphaned refs instead of claiming a successful ignored overlay.
  if(kind==='drop'&&(!Object.hasOwn(wikiData?.monsters||{},String(id))||
   !['d','s'].every(group=>saved[group].every(row=>
    Object.hasOwn(wikiData?.items||{},String(row.i))))))
   throw Error('Монстр или один из предметов отсутствует в каталоге');
  if(kind==='chest'&&(!Object.hasOwn(wikiData?.items||{},String(id))||
   !saved.every(group=>group.every(row=>
    !Object.hasOwn(row,'i')||
    Object.hasOwn(wikiData?.items||{},String(row.i))))))
   throw Error('Сундук или одна из наград отсутствует в каталоге');
  const before=activeOverride(key);
  if(before===value)return;
  await apiRequest('/api/admin/override',{key,value});
  ownerEdits.push({key,before,after:value});override[key]=value;
  await refreshOwnerCatalog();
 });
}
function wikiOwnerNumeric(node,value,type,id,field,{integer=false,min=0,max=1000000000}={}){
 if(!adminToken||!adminEditing)return node;
 node.classList.add('wiki-edit-value');
 node.title='Двойной клик или F2 — изменить';
 node.tabIndex=0;
 const start=e=>{
  e.preventDefault();e.stopPropagation();
  editWikiValue(node,Number(value),{type:'number',min,max,integer,
   onCommit:next=>saveWikiRecordField(type,id,field,next)});
 };
 node.ondblclick=start;
 node.onkeydown=e=>{if(e.key==='Enter'||e.key==='F2')start(e)};
 return node;
}
function dataNameForEditor(id){
 const record=wikiData?.items?.[id];
 if(!record)return null;
 const name=lang==='en'?
  (record.nameEn||officialEnglish?.items?.[id]?.n||record.name):record.name;
 return typeof name==='string'&&name.trim()?name.trim():null;
}
function wikiOwnerText(node,type,id,field,{multiline=false}={}){
 if(!adminToken||!adminEditing||(lang!=='ru'&&!['item','chest','npc','map','monster','skill','soul','instance'].includes(type)))return node;
 node.classList.add('wiki-edit-value');
 // The delegated dblclick is the user's actual first gesture. Starting an
 // ondblclick listener here would silently require a SECOND double-click.
 const source=node._sourceDescription;
 const initial=node.dataset.ownerEmpty==='true'?'':String(node.textContent||'');
 editWikiValue(node,initial,{
  type:multiline?'textarea':'text',
  onCommit:next=>{
   const raw=source&&/^(?:desc|descEn|blurbRu)$/.test(field)?
    window.PandoraItemPresentation.restoreReferences(next,source,
     key=>wikiData?.items?.[key]?dataNameForEditor(key):null,lang,node._itemDescriptionContext):next;
   return type==='item'||type==='chest'?
    saveWikiItemField(id,field,raw):saveWikiRecordField(type,id,field,raw);
  }});
 return node;
}
async function saveWikiItemField(id,field,value){
 if(!adminEditing||!adminToken||!catalogSource?.items?.[id])throw Error('Редактирование недоступно');
 const base=catalogSource.items[id],key='itemedit.'+id;
 const baseValue=field==='nameEn'?(base.nameEn||officialEnglish?.items?.[id]?.n||base.name):
  field==='descEn'?(base.descEn??officialEnglish?.items?.[id]?.d??base.desc):base[field];
 const previous=wikiRecordWriteQueue.get(key);
 // Match the Wiki record editor: prepare the next patch after the previous
 // write and catalog refresh so a second fast field edit cannot erase the first.
 const writing=(previous?previous.catch(()=>{}):Promise.resolve()).then(async()=>{
  const before=activeOverride(key);
  const current=window.PandoraStudioItemOwnerEditor.ownPatch(override,id);
  const patch={...current};
  if(value===baseValue||(value===null&&baseValue==null))delete patch[field];
  else patch[field]=value;
  if(field==='kind'&&/^[12]H_/.test(value))patch.twoHanded=value.startsWith('2H_');
  const serialized=JSON.stringify(patch);
  if(serialized===JSON.stringify(current))return;
  if(!Object.keys(patch).length){
   if(before===null)return;
   await apiRequest('/api/admin/reset',{key});delete override[key];
   ownerEdits.push({key,before,after:null});
  }else{
   await apiRequest('/api/admin/override',{key,value:serialized},adminToken,{verifyUncertain:field==='PEN'});
   override[key]=serialized;ownerEdits.push({key,before,after:serialized});
  }
  await refreshOwnerCatalog();
 });
 wikiRecordWriteQueue.set(key,writing);
 editIsSaving=true;
 try{
  return await writing;
 }finally{
  if(wikiRecordWriteQueue.get(key)===writing)wikiRecordWriteQueue.delete(key);
  if(!wikiRecordWriteQueue.size)editIsSaving=false;
  refreshOwnerUI();
 }
}
async function saveWikiTradeRecipe(recipe,changes=null){
 if(!adminToken||!adminEditing||!wikiData?.trades)
  throw Error('Редактор обменов недоступен');
 const normalized={id:Number(recipe.id),i:Number(recipe.i),
  npc:(recipe.npc||[]).map(Number),
  mats:(recipe.mats||[]).map(row=>({i:Number(row.i),n:Number(row.n)})),
  gold:Number(recipe.gold||0),honor:Number(recipe.honor||0),exp:Number(recipe.exp||0),
  ...(recipe.limit!=null?{limit:{n:Number(recipe.limit.n),period:recipe.limit.period}}:{})};
 const key='tradeedit.'+normalized.id,expectedBefore=activeOverride(key);
 const value=JSON.stringify(changes||{recipe:normalized});
 return enqueueWikiOwnerListWrite(key,expectedBefore,async()=>{
  if(changes===null&&!window.PandoraStudioTradeOwnerData.recipeValid(
   normalized,wikiData.items,wikiData.trades.npcs))
   throw Error('Проверь выбранные предметы, NPC и стоимость обмена');
  const before=activeOverride(key);
  if(before===value)return;
  await apiRequest('/api/admin/override',{key,value});
  override[key]=value;ownerEdits.push({key,before,after:value});
  await refreshOwnerCatalog();
 });
}
async function saveWikiAcquisitions(itemId,rows){
 if(!adminToken||!adminEditing||!wikiData?.items?.[itemId])
  throw Error('Редактирование источников недоступно');
 if(!Array.isArray(rows)||rows.length>24||rows.some(row=>
  !row||typeof row!=='object'))throw Error('Некорректная ссылка на NPC или монстра');
 // Preserve the exact requested list while waiting for any earlier same-key save.
 const normalized=[...new Map((rows||[]).map(row=>[row.type+':'+row.id,
  {type:row.type,id:String(row.id),
   ...(row.type==='monster'&&Number.isFinite(row.p)?{p:row.p}:{})}
 ])).values()];
 const key='acquireedit.'+itemId,expectedBefore=activeOverride(key);
 const value=JSON.stringify(normalized);
 return enqueueWikiOwnerListWrite(key,expectedBefore,async()=>{
  if(!Array.isArray(rows)||rows.length>24||rows.some(row=>
   !['npc','monster'].includes(row.type)||!/^[1-9][0-9]{0,14}$/.test(String(row.id))||
   (row.p!=null&&(!Number.isFinite(row.p)||row.p<0||row.p>100||row.type!=='monster'))||
   !(row.type==='npc'?wikiData.trades?.npcs?.[row.id]:wikiData.monsters?.[row.id])))
   throw Error('Некорректная ссылка на NPC или монстра');
  const before=activeOverride(key);
  if(value===JSON.stringify(wikiData.ownerAcquisitions?.[itemId]||[]))return;
  if(!normalized.length){
   if(before===null)return;
   await apiRequest('/api/admin/reset',{key});delete override[key];
   ownerEdits.push({key,before,after:null});
  }else{
   await apiRequest('/api/admin/override',{key,value});
   override[key]=value;ownerEdits.push({key,before,after:value});
  }
  await refreshOwnerCatalog();
 });
}
function inlineWikiText(el){
 const key=el?.dataset?.editKey;
 if(!adminEditing||!adminToken||!key)return;
 const matched=/^(item|itemdesc)\.([0-9]{1,15})$/.exec(key);
 const slotMatch=/^itemslots\.([0-9]{1,15})$/.exec(key);
 const source=matched?wikiData?.items?.[matched[2]]:null;
 // The same verified D1 snapshot also populates equipped catalog entries;
 // retain authoring if the Wiki index has not been opened yet.
 const defaultItem=slotMatch?(catalogSource?.items?.[slotMatch[1]]||
  catalog.equipment?.[slotMatch[1]]):null;
 if(slotMatch&&!defaultItem)return;
 // The wiki-local translator is not visible inside this owner editor.
 const ownerSocketCopy=(ru,en)=>lang==='en'?en:ru;
 const desc=key.startsWith('itemdesc.')||key.startsWith('skilldesc.');
 // "0/2" denotes occupied/available in this equipped copy, not its
 // source default. Keep physical copy and authored catalog independent.
 const raw=slotMatch?String(itemWithOverrides(defaultItem).soulslot??''):
  desc&&typeof el._sourceDescription==='string'?el._sourceDescription:
  source?String(source[desc?'desc':'name']??''):el.textContent;
 const lookup=key=>dataNameForEditor(key);
 const descriptionContext=el._itemDescriptionContext||null;
 const value=desc?window.PandoraItemPresentation.descriptionText(raw,lookup,lang,descriptionContext):raw;
 editWikiValue(el,value,{
  type:slotMatch?'number':desc?'textarea':'text',min:0,max:slotMatch?3:100000,
  integer:Boolean(slotMatch),strictInteger:Boolean(slotMatch),
  numericLabel:slotMatch?ownerSocketCopy('Базовые слоты душ предмета','Item default Soul slots'):null,
  numberError:slotMatch?ownerSocketCopy('Введите целое число слотов от 0 до 3',
   'Enter an integer Soul slot count from 0 to 3'):null,
  onCommit:async next=>{
   if(slotMatch){
    if(!Number.isSafeInteger(next)||next<0||next>3)throw Error(
     ownerSocketCopy('Допустимо 0–3 слота душ','Allowed: 0–3 Soul slots'));
    const previous=activeOverride(key);
    const serialized=String(next),baseline=defaultItem.soulslot;
    if(serialized===previous)return;
    if(next===baseline){
     // Only an explicit owner action may remove an old or redundant
     // override. Retain the usual CAS precondition and Undo history.
     if(previous===null)return;
     await apiRequest('/api/admin/reset',{key});
     delete override[key];ownerEdits.push({key,before:previous,after:null});
    }else{
     await apiRequest('/api/admin/override',{key,value:serialized});
     override[key]=serialized;ownerEdits.push({key,before:previous,after:serialized});
    }
    await refreshOwnerCatalog();return;
   }
   if(matched)return saveWikiItemField(matched[2],desc?'desc':'name',
    desc?window.PandoraItemPresentation.restoreReferences(next,raw,lookup,lang,descriptionContext):next);
   if(!next||next.length>(desc?2000:240))throw Error('Некорректная длина текста');
   const previous=activeOverride(key);
   await apiRequest('/api/admin/override',{key,value:next});
   override[key]=next;ownerEdits.push({key,before:previous,after:next});refreshOwnerCatalog();
  }
 });
}

/* Editorial copy for administrative dialogs uses the same authenticated
   inline D1 CAS path as the Book. No JSON values, counts, tokens or callbacks
   are ever passed to this generic text editor. */

 // Pure source-owned owner-dialog words only. Keep record identifiers, live
 // counters, D1 server error text, URLs and conditional operations outside CAS.
 const ownerDialogStatusCopyRows=Object.freeze([
  ['translationsNoPending','Все подготовленные английские переводы уже сохранены.',
   'All prepared English translations have already been saved.'],
  ['translationsReadyCount','К сохранению:','To save:'],
  ['translationsSuccessLead','Готово:','Done:'],
  ['translationsSuccessSuffix','переводов сохранены в D1.','translations saved in D1.'],
  ['translationsPartialLead','Сохранено','Saved'],
  ['translationsPartialOf','из','of'],
  ['translationsPartialSuffix','записей.','entries.'],
  ['translationsTitle','Английские переводы','English translations'],
  ['translationsSaveHint','Сохранит проверенные EN-переводы в D1. Перед записью проверит, не изменилось ли содержимое облака.',
   'Save reviewed English translations to D1, after checking for concurrent cloud changes.'],
  ['githubMissingToken','GitHub-токен пока недоступен Worker.',
   'The GitHub token is currently unavailable in the Worker.'],
  ['githubCount','Записей для копии:','Records in copy:'],
  ['githubProposed','Копия предложена, но ещё НЕ добавлена в GitHub. Проверки PR не объединяют его автоматически.',
   'The copy has been proposed, but is NOT yet merged into GitHub. PR checks do not merge it automatically.'],
  ['githubLink','Открыть PR и проверить содержимое','Open PR and review the contents'],
  ['githubFollowup','Если копия нужна, после успешных проверок нажми Merge pull request. Для обычной правки энциклопедии это необязательно.',
   'If you want the copy, select Merge pull request after successful checks. This is optional for editing the live encyclopedia.'],
  ['githubUnchanged','Изменений относительно GitHub нет.','No changes compared with GitHub.'],
  ['githubNoLink','PR создан, но адрес не указан.','PR created, but no URL was returned.'],
  ['githubTitle','Необязательная копия энциклопедии в GitHub',
   'Optional GitHub encyclopedia copy'],
  ['githubCreateHint','Создаст необязательный PR с копией уже сохранённых D1-правок. На сайте ничего не изменится.',
   'Create an optional GitHub PR copying already saved D1 edits. This does not change the live site.']
 ]);
 const ownerDialogStatusByKey=new Map(ownerDialogStatusCopyRows.map(row=>[row[0],row]));
 function ownerDialogStatusText(key){
  const row=ownerDialogStatusByKey.get(key);
  if(!row)throw Error('Unknown owner-dialog source text');
  return ownerCopy('owner-dialog',key,row[1],row[2]);
 }
 function ownerDialogStatusCaption(tag,key,className='owner-dialog-status-copy'){
  const row=ownerDialogStatusByKey.get(key);
  if(!row)throw Error('Unknown owner-dialog caption key');
  const node=h(tag,{class:className,text:ownerDialogStatusText(key)});
  ownerCopyLabel(node,'owner-dialog',key,row[1],row[2]);
  return node;
 }
 function ownerDialogStatusPanel(keys,ru,en){
  const rows=keys.map(key=>{
   const row=ownerDialogStatusByKey.get(key);
   if(!row)throw Error('Unknown owner-dialog inventory key');
   return row;
  });
  return ownerInterfaceEditor('owner-dialog',rows,ru,en);
 }
 function ownerDialogSourceModal(key,body){
  const row=ownerDialogStatusByKey.get(key);
  if(!row)throw Error('Unknown owner-dialog modal title');
  const dialog=modal(ownerDialogStatusText(key),body);
  const heading=dialog.querySelector('h2');
  ownerCopyLabel(heading,'owner-dialog',key,row[1],row[2],{
   onCommitted:value=>ownerDockPatchAttr(dialog,'aria-label',value)
  });
  return dialog;
 }
function ownerDialogHelp(key,ru,en){
 const caption=h('p',{class:'muted owner-dialog-help',
  id:'owner-dialog-copy-'+key,text:ownerCopy('owner-dialog',key,ru,en)});
 if(!adminEditing||!adminToken)return caption;
 ownerCopyLabel(caption,'owner-dialog',key,ru,en);
 return caption;
}
function ownerDialogAction(button,key,ru,en){
 button.textContent=ownerCopy('owner-dialog',key,ru,en);
 button.classList.add('owner-dialog-action');
 const hintKey=key==='translationsSaveButton'?'translationsSaveHint':
  key==='githubCreateButton'?'githubCreateHint':null;
 if(hintKey){
  const row=ownerDialogStatusByKey.get(hintKey);
  bindOwnerInterfaceText(button,'owner-dialog',hintKey,row[1],row[2],
   'aria-description');
  window.PandoraGuideTooltip?.attach(button,
   ownerDialogStatusText(hintKey),{hoverDelay:350});
 }
 if(!adminEditing||!adminToken)return button;
 const wrapper=h('span',{class:'owner-dialog-action-editor'});
 const host=h('span',{class:'owner-dialog-action-host',hidden:true});
 const edit=event=>{
  if(!adminEditing||!adminToken||!host.hidden||!button.isConnected)return;
  event.preventDefault();event.stopPropagation();
  button.hidden=true;host.hidden=false;
  host.textContent=ownerCopy('owner-dialog',key,ru,en);
  host.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
 };
 ownerCopyLabel(host,'owner-dialog',key,ru,en,{
  onCommitted:next=>{button.textContent=next},
  onFinished:()=>{button.hidden=false;host.hidden=true}
 });
 button.addEventListener('dblclick',edit);
 button.setAttribute('aria-keyshortcuts','F2');
 button.addEventListener('keydown',event=>{if(event.key==='F2')edit(event)});
 ownerCaptionActionGuard(button,button);
 wrapper.append(button,host);
 return wrapper;
}
function showOwnerEnglishReview(){
 if(!adminEditing||!adminToken)return;
 const tr=(ru,en)=>lang==='en'?en:ru;
 if(!ownerCanStartAdminOperation())return;
 const helper=window.PandoraOwnerBilingual;
 const planned=helper?.pending(override)||[];
 if(!planned.length){
  showStudioToast(ownerDialogStatusText('translationsNoPending'),'success');return;
 }
 const fields=planned.reduce((sum,entry)=>sum+entry.fields.length,0);
 const body=h('div',{class:'owner-manager owner-dialog-translations'});
 body.append(ownerDialogHelp('translationsIntro',
  'Готовые переводы русских правок. Здесь только записи с подтверждённым исходным текстом. Уже сохранённые EN-названия не заменяются.',
  'Suggested English translations of Russian edits. Only verified source texts are included. Existing English names are not replaced.'));
 const list=h('div',{class:'owner-manager-list'});
 for(const row of planned){
  const group=h('div',{class:'owner-manager-row'});
  group.append(h('strong',{text:row.title}));
  for(const field of row.fields)group.append(h('p',{text:field.ru+' → '+field.en}));
  list.append(group);
 }
 const status=h('p',{role:'status',class:'muted'});
 const save=h('button',{type:'button',class:'button-action primary'});
 save.onclick=async()=>{
  if(!ownerCanStartAdminOperation())return;
  save.disabled=true;editIsSaving=true;refreshOwnerUI();
  let saved=0;
  try{
   // Re-read D1 before saving: never clobber edits from another session.
   const remote=(await apiRequest('/api/overrides',null,'')).values||{};
   const current=helper.pending(remote);
   if(current.length!==planned.length||
    current.some((entry,i)=>entry.key!==planned[i].key||
     entry.before!==planned[i].before||entry.value!==planned[i].value))
    throw Error(tr('Содержимое D1 изменилось. Закрой окно и проверь переводы заново.',
     'D1 content changed. Close the dialog and review translations again.'));
   for(const change of current){
    await apiRequest('/api/admin/override',{key:change.key,value:change.value});
    const before=Object.hasOwn(override,change.key)?override[change.key]:null;
    override[change.key]=change.value;
    ownerEdits.push({key:change.key,before,after:change.value});
    saved++;
   }
   refreshVisibleWikiLabels();
   status.replaceChildren(
    ownerDialogStatusCaption('span','translationsSuccessLead'),
    document.createTextNode(' '),
    h('span',{class:'owner-dialog-runtime-number',text:String(fields)}),
    document.createTextNode(' '),
    ownerDialogStatusCaption('span','translationsSuccessSuffix'));
   await refreshOwnerCatalog();
   save.hidden=true;
  }catch(error){
   status.replaceChildren(
    ownerDialogStatusCaption('span','translationsPartialLead'),
    document.createTextNode(' '),
    h('span',{class:'owner-dialog-runtime-number',text:String(saved)}),
    document.createTextNode(' '),
    ownerDialogStatusCaption('span','translationsPartialOf'),
    document.createTextNode(' '),
    h('span',{class:'owner-dialog-runtime-number',text:String(planned.length)}),
    document.createTextNode(' '),
    ownerDialogStatusCaption('span','translationsPartialSuffix'),
    document.createTextNode(' '),
    h('span',{class:'owner-dialog-server-error',text:error.message}));
   if(!saved)save.disabled=false;
  }finally{editIsSaving=false;refreshOwnerUI()}
 };
 const toolbar=h('div',{class:'owner-dialog-save-row'},[
  ownerDialogAction(save,'translationsSaveButton',
   'Сохранить EN-переводы','Save English translations'),
  h('small',{class:'owner-dialog-live-count'},[
   ownerDialogStatusCaption('span','translationsReadyCount'),
   document.createTextNode(' '),
   h('span',{class:'owner-dialog-runtime-number',text:String(fields)})
  ])
 ]);
 body.append(list,toolbar,status);
 const translationOptions=ownerDialogStatusPanel(
  ['translationsSaveHint','translationsNoPending'],
  'Дополнительные подписи переводов','Additional translation captions');
 if(translationOptions)body.append(translationOptions);
 ownerDialogSourceModal('translationsTitle',body);
}
async function showOwnerGitHubExport(){
 if(!adminToken)return;
 const tr=(ru,en)=>lang==='en'?en:ru;
 if(!ownerCanStartAdminOperation())return;
 try{
  const info=await apiRequest('/api/admin/catalog/owner-review');
  if(!info.configured){showStudioToast(ownerDialogStatusText('githubMissingToken'),'warning');return}
  const panel=h('div',{class:'owner-github-review'});
  panel.append(
   ownerDialogHelp('githubPrompt',
    'Необязательная копия правок энциклопедии в GitHub',
    'Optional copy of encyclopedia edits in GitHub'),
   h('p',{class:'owner-dialog-live-count'},[
    ownerDialogStatusCaption('span','githubCount'),
    document.createTextNode(' '),
    h('span',{class:'owner-dialog-runtime-number',text:String(info.count)})
   ]),
   ownerDialogHelp('githubExplanation',
    'Правки энциклопедии уже сохраняются в D1 и работают на сайте. Копия в GitHub НЕ обязательна. Кнопка создаёт публичный PR с текстовой копией, но не объединяет его. Если нужен резервный экземпляр, проверь изменения и отдельно нажми Merge pull request в GitHub.',
    'Encyclopedia edits already save to D1 and work on the site. GitHub export is OPTIONAL. The button creates a public PR with a text copy; it does not merge it. If you want a backup, review changes and separately select Merge pull request in GitHub.'));
  const feedback=h('p',{class:'inline-owner-error',role:'status'});
  const go=h('button',{type:'button',class:'button-action primary',disabled:!info.count});
  go.onclick=async()=>{
   if(!ownerCanStartAdminOperation())return;
   go.disabled=true;
   try{
    const result=await apiRequest('/api/admin/catalog/owner-pr',{
     expectedFingerprint:info.fingerprint});
    if(result.url&&/^https:\/\/github\.com\/bonaqu\/Pandora-Saga-Build-Studio\/pull\/\d+$/.test(result.url)){
     const link=h('a',{href:result.url,target:'_blank',rel:'noopener noreferrer'});
     const linkCaption=ownerDialogStatusCaption('span','githubLink');
     link.append(linkCaption);
     // Double-click edits the link wording; an ordinary single click still
     // opens the exact server-provided PR URL after the action guard delay.
     ownerCaptionActionGuard(link,linkCaption);
     feedback.replaceChildren(
      ownerDialogStatusCaption('span','githubProposed'),
      document.createTextNode(' '),link,document.createTextNode(' '),
      ownerDialogStatusCaption('span','githubFollowup')
     );
    }else feedback.replaceChildren(ownerDialogStatusCaption('span',
     result.unchanged?'githubUnchanged':'githubNoLink'));
   }catch(error){feedback.textContent=error.message;go.disabled=false}
  };
  panel.append(ownerDialogAction(go,'githubCreateButton',
   'Подготовить PR для копии','Prepare copy PR'),feedback);
  const githubOptions=ownerDialogStatusPanel(
   ['githubCreateHint','githubUnchanged','githubNoLink','githubMissingToken'],
   'Дополнительные подписи экспорта','Additional export captions');
  if(githubOptions)panel.append(githubOptions);
  ownerDialogSourceModal('githubTitle',panel);
 }catch(error){showStudioToast('Не удалось подготовить экспорт: '+error.message,'warning')}
}
let ownerProgressionOpening=false;
async function showOwnerLevelProgression(){
 if(ownerProgressionOpening||!adminToken||!adminEditing||
  !ownerCanStartAdminOperation())return;
 ownerProgressionOpening=true;
 const tokenAtOpen=adminToken;
 try{
  let editor;
  try{
   const capability=await apiRequest('/api/runtime-capabilities',null,'');
   if(capability.ownerProgressionD1!==true){
    showStudioToast(lang==='en'?
     'Cloudflare Worker needs the progression editor update before D1 saving is available.':
     'Для сохранения таблицы в D1 сначала обнови Cloudflare Worker.','warning');
    return;
   }
   // The owner could sign out while capability verification is in flight.
   if(!adminEditing||!adminToken||adminToken!==tokenAtOpen||
    !ownerCanStartAdminOperation())return;
   const loader=window.PandoraStudioOwnerToolsLoader;
   if(!loader?.ensureProgression)throw Error('Модуль редактора уровней недоступен');
   editor=await loader.ensureProgression();
  }catch(error){
   if(adminEditing&&adminToken===tokenAtOpen)
    showStudioToast((lang==='en'?'Could not load progression editor. Retry.':
     'Не удалось открыть редактор уровней. Повтори действие.')+
     ' '+error.message,'warning');
   return;
  }
  // Download success is not authorization. A changed/expired token cannot
  // open a stale privileged dialog, even before a D1 CAS call is attempted.
  if(!adminEditing||!adminToken||adminToken!==tokenAtOpen||
   !ownerCanStartAdminOperation())return;
  const key=window.PandoraLevelProgression.KEY;
  if(!editor?.open)throw Error('Редактор очков уровней не подключён');
 editor.open({
  modal,h,lang,canCommit:ownerCanStartAdminOperation,
  readRaw:()=>override[key]??null,
  write:async value=>{await apiRequest('/api/admin/override',{key,value})},
  reset:async()=>{await apiRequest('/api/admin/reset',{key})},
  onApplied:async expected=>{
   // A successful write is not proof until public D1 returns exactly
   // the expected canonical progression. Keep the current edit on failures.
   const fresh=await apiRequest('/api/overrides',null,'');
   const confirmed=fresh.values?.[key]??null;
   if(confirmed!==expected)
    throw Error('D1 не подтвердила таблицу прокачки. Повтори проверку.');
   const previous=override[key]??null;
   if(confirmed===null)delete override[key];else override[key]=confirmed;
   applyPlannerOverride(confirmed);
   ownerEdits.push({key,before:previous,after:confirmed});
   await refreshOwnerCatalog();
  }
 });
 }finally{ownerProgressionOpening=false}
}
async function showWeaponPen(event){
 const button=event.currentTarget,session=adminToken,snapshot=activeCatalogSnapshot;
 const ready=()=>session&&session===adminToken&&adminEditing&&
  snapshot===activeCatalogSnapshot&&(localCatalogHost||studioLiveReady&&!liveGateReason)&&
  !activeInlineEditor&&!document.querySelector('.wiki-inline-input,[data-owner-inline-draft]')&&
  ownerCanStartAdminOperation();
 if(!ready()||button.disabled)return;
 button.disabled=true;button.setAttribute('aria-busy','true');
 const tr=(ru,en)=>lang==='en'?en:ru;
 try{
  const panel=await window.PandoraStudioCatalogAdminLoader.ensurePen();
  if(!button.isConnected||!$('modalRoot').hidden||!ready())return;
  const get=id=>catalog.equipment?.[id];
  const available=id=>get(id)?.slot==='weapon'&&get(id).PEN==null;
  panel.open({h,modal,lang,calculator:window.PandoraOSCalculator,
   equipped:state.equipment?.[0]?.id,
   heroRange:(id,pen)=>{
    const weapon=get(id);
    if(Number(state.equipment?.[0]?.id)!==Number(id)||!weapon||equipmentIssue(weapon,0).length)return null;
    const maximum=previewBaseStats()?.combat?.attack?.known;
    return window.PandoraOSCalculator.characterSheetPhysicalAttackRange({
     maximum,weapon:{...weapon,PEN:pen},branchMasteries:trainedBranchMasteries(innateBranches())});
   },
   weapons:Object.values(catalog.equipment).filter(item=>item.slot==='weapon'),
   image:item=>itemIcon(item),branch:key=>catalog.meta.branchLabels[key]||key,
   alias:id=>[catalogSource.items[id]?.name,officialEnglish?.items?.[id]?.n].join(' '),
   caption:(node,key,ru,en)=>{
    node.textContent=ownerCopy('pen-panel',key,ru,en);
    ownerCopyLabel(node,'pen-panel',key,ru,en);
   },
   save:async(id,readings,expected)=>{
    const check=()=>ready()&&available(id)&&
      window.PandoraOSCalculator.solveWeaponPen(readings).pen===expected;
    const stale=tr('Состояние каталога изменилось. Обнови страницу и повтори сверку.',
     'The catalog has changed. Reload the page and check again.');
    if(!check()||!Number.isSafeInteger(expected))throw Error(stale);
    // A public snapshot switch may occur while the measurements are entered.
    // Check it independently of the per-record CAS used by the item editor.
    if(!snapshot)throw Error(stale);
    const probe=await fetch(API+'/api/catalog/meta.json',{cache:'no-store',
     signal:AbortSignal.timeout(15000),redirect:'error'});
    if(!probe.ok||probe.headers.get('x-ps-catalog')!=='d1'||
     probe.headers.get('x-ps-catalog-snapshot')!==snapshot||!check())throw Error(stale);
    await saveWikiItemField(id,'PEN',expected);
    const values=await apiRequest('/api/overrides',null,'').then(x=>x.values,()=>null);
    if(session!==adminToken||!values||get(id)?.PEN!==expected||
     window.PandoraStudioItemOwnerEditor.ownPatch(values,id).PEN!==expected)
     throw Error(tr('Ответ D1 не подтверждён. Перед новой попыткой обнови страницу и проверь предмет.',
      'D1 readback was not confirmed. Reload and verify the weapon before trying again.'));
   }});
 }catch(error){
  console.warn('Owner PEN tools unavailable',error);
  showStudioToast(tr('Не удалось открыть расчёт PEN. Повтори попытку.',
   'Cannot open the PEN calculator. Try again.'),'warning');
 }finally{
  button.disabled=false;button.removeAttribute('aria-busy');
 }
}
async function showCatalogImport(event){
 if(!adminToken||!ownerCanStartAdminOperation())return;
 // Heavy source-review models are never needed by an ordinary player.
 // Begin fetching only after a real authorized owner opens this panel.
 const trigger=event?.currentTarget;
 const button=trigger instanceof HTMLButtonElement?trigger:null;
 const priorLabel=button?.textContent||'';
 if(button){
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  button.textContent=lang==='en'?'Loading catalog tools…':'Загружаем инструменты каталога…';
 }
 let workbench;
 try{
  workbench=await window.PandoraStudioCatalogAdminLoader?.ensure?.();
 }catch(error){
  console.warn('Owner catalog tools unavailable',error);
  showStudioToast(lang==='en'?'Catalog tools could not load. Retry the action.':
   'Не удалось загрузить инструменты каталога. Повтори действие.','warning');
  return;
 }finally{
  if(button?.isConnected){
   button.disabled=false;
   button.removeAttribute('aria-busy');
   button.textContent=priorLabel;
  }
 }
 // The owner token may expire while six same-origin modules are downloading.
 // Recheck server-confirmed owner state before opening the review panel.
 if(!adminToken||!ownerCanStartAdminOperation())return;
 if(!workbench){
  showStudioToast(lang==='en'?'Catalog verification modules are unavailable.':
   'Модули проверки игрового каталога недоступны.','warning');
  return;
 }
 const canContinue=()=>{
   if(!adminToken||!ownerCanStartAdminOperation())return false;
   if(activeInlineEditor||document.querySelector(
     '[data-owner-inline-draft],.inline-owner-editor,.wiki-owner-source-picker')){
    showStudioToast(lang==='en'?'Save or cancel the open edit before checking or publishing the catalog.':
     'Сначала сохрани или отмени открытую правку, затем проверяй или обновляй каталог.','warning');
    return false;
   }
   return true;
  };
 return workbench.open({
  request:(path,body)=>apiRequest(path,body,adminToken),
  apiBase:API,modal,h,lang,
  canEdit:Boolean(adminEditing&&adminToken),
  // Show the same effective weapon stats as the Hero Book. Editorial patches
  // remain separate from the catalog used to plan a D1 publication.
  displayItems:items=>window.PandoraStudioItemOwnerEditor.applyItems(items,override),
  canCommit:canContinue,
  copyLabel:(key,ru,en)=>ownerCopy('catalog-sync',key,ru,en),
  // One semantic binding updates live ARIA after D1 CAS Save or Undo; the
  // record's item name/URL and current checkbox state stay out of owner copy.
  bindCopy:(node,key,ru,en,attribute='aria-label',suffix='',prefix='')=>
   bindOwnerInterfaceText(node,'catalog-sync',key,ru,en,attribute,suffix,prefix),
  createCopyEditor:(rows,headingRu,headingEn)=>
   ownerInterfaceEditor('catalog-sync',rows,headingRu,headingEn),
  editLabel:(node,key,ru,en,callbacks)=>ownerCopyLabel(
   node,'catalog-sync',key,ru,en,callbacks),
  // Compare the selected update against the character being planned.
  // The review module gets only level, race/class and invested points, not
  // personal account data or private build metadata.
  getHero:()=>Number.isInteger(state.race)&&Number.isInteger(state.job)&&
   !invalidAttributeAllocations().length?{
   race:window.PandoraGameNavigation.raceKeys[state.race],
   klass:jobKeys[state.job],level:state.level,
   stats:Object.fromEntries(window.PandoraAttributeProgression.codes.map((key,i)=>
    [key,window.PandoraOSCalculator.statAllocationValue(state.stats?.[STATS[i]])])),
   points:{...state.points}
  }:null,
  afterCommit:({status,retryReadback})=>{
   // Publishing new game records must not silently switch equipment/skills
   // underneath the hero being edited. Require the same safe draft-preserving
   // refresh as a catalog version detected by the online monitor.
   if(!localCatalogHost&&studioLiveReady){
    showLiveGate('changed');
    // The modal becomes inert with the old catalog. Keep the actual
    // verification message and read-only retry reachable INSIDE the gate;
    // leave the button's owner-caption editor in the blocked modal.
    $('startupStatus').textContent=lang==='en'?
     'The catalog publication was accepted. Its public verification is shown below. Save your progress before reloading.':
     'Публикация каталога принята. Результат проверки на сайте показан ниже. Сохрани прогресс перед перезагрузкой.';
    status.id='startupCatalogPublication';
    $('startupStatus').after(status);
    startupOverlay.querySelector('.ps-boot-error-actions')?.prepend(retryReadback);
   }
  },
  afterPublish:async()=>{
   // The workbench has now verified every published dataset. Production
   // retains its explicit draft-preserving reload gate; isolated fixtures
   // can rebuild the loaded catalog and Wiki against that verified snapshot.
   if(!localCatalogHost)return;
   if(!canContinue())throw Error(lang==='en'?
    'Finish the open edit, then retry catalog verification.':
    'Заверши открытую правку и повтори проверку публикации.');
   invalidateWikiCatalog({dropSnapshot:true});
   await loadCatalog();
  }
 });
}

function syncLocaleControls(){
 for(const button of document.querySelectorAll('#locale [data-locale],#ownerDock [data-owner-locale]')){
  const active=(button.dataset.locale||button.dataset.ownerLocale)===lang;
  button.classList.toggle('chosen',active);
  button.setAttribute('aria-pressed',String(active));
  // Keep the initiating keyboard button focusable. Native disabled would
  // drop focus before the EN overlay can remember where to return it.
  if(button.hasAttribute('data-owner-locale'))button.setAttribute('aria-disabled',String(switchingLocale));
 }
 const owner=$('ownerLanguage');
 if(owner){
  owner.setAttribute('aria-label',lang==='en'?'Site language':'Язык сайта');
  owner.setAttribute('aria-busy',String(switchingLocale));
 }
}
// Only source-authored words of the footer enter D1. The three quantities
// always come from the loaded catalog snapshot, not editable text.
const catalogCountParts=Object.freeze([
 ['lead','В энциклопедии:','Encyclopedia:'],
 ['skills','навыков','skills'],
 ['items','предметов','items'],
 ['souls','душ','souls']
]);
function renderCatalogStatus(){
 const target=$('catalogStatus'),counts=catalogSource?.meta?.counts;
 if(!target||!counts)return;
 const owner=Boolean(adminEditing&&adminToken);
 if(target.querySelectorAll('[data-catalog-status-copy]').length!==4||
   target.dataset.catalogStatusOwner!==String(owner)){
  const nodes=[];
  for(const [key,ru,en] of catalogCountParts){
   if(key!=='lead')nodes.push(h('span',{
    'data-catalog-status-value':key,
    text:' '+(key==='skills'?'':'· ')+String(counts[key])+' '
   }));
   const id='catalogCount'+key[0].toUpperCase()+key.slice(1);
   const label=h('span',{'data-catalog-status-copy':key,
    text:ownerCopy('catalog-sync',id,ru,en)});
   ownerCopyLabel(label,'catalog-sync',id,ru,en);
   nodes.push(label);
  }
  target.replaceChildren(...nodes);
  target.dataset.catalogStatusOwner=String(owner);
 }
 for(const [key,ru,en] of catalogCountParts){
  const label=target.querySelector('[data-catalog-status-copy="'+key+'"]');
  if(label&&!label.querySelector('.wiki-inline-input,[data-owner-text-field]')){
   const id='catalogCount'+key[0].toUpperCase()+key.slice(1);
   const value=ownerCopy('catalog-sync',id,ru,en);
   if(label.textContent!==value)label.textContent=value;
  }
  if(key!=='lead'){
   const count=target.querySelector('[data-catalog-status-value="'+key+'"]');
   const value=' '+(key==='skills'?'':'· ')+String(counts[key])+' ';
   if(count&&count.textContent!==value)count.textContent=value;
  }
 }
}
// Only mounted, meaningful action help belongs to the editable hover
// catalog. The portrait has its own visible Book caption and accessible name.
// Do not bind a tooltip or an editor for its historical D1 key.
// Historical owner CAS overrides remain in D1 and can still be reviewed.
const WORKBENCH_HINTS=[
 ['equipment','hintNewBuild','#newBuildQuick','Открыть создание нового билда.','Open the New Build workflow.'],
 ['equipment','hintSaveBuild','#snapshot','Открыть «Мои билды», чтобы сохранить текущего героя.','Open My Builds to save the current hero.'],
 ['path','hintReset','#pathResetPoints','Сбросить вложенные очки веток для нового распределения.','Reset allocated branch points for redistribution.']
];
// Retired tab explanations must stay absent even if the user switches locale,
// reloads an existing hero, or carries historical unused D1 overrides.
const SELF_EXPLANATORY_TABS=new Set([
 '[data-origin-tab="race"]','[data-origin-tab="class"]','[data-origin-tab="stats"]',
 '#pathGrowthTab','#pathSkillsTab'
]);
function refreshWorkbenchHints(){
 for(const selector of SELF_EXPLANATORY_TABS){
  const node=document.querySelector(selector);if(!node)continue;
  if(node.dataset.guideHint||node.dataset.workbenchGuideBound)
   window.PandoraGuideTooltip?.attach?.(node,'');
  delete node.dataset.guideHint;
  delete node.dataset.workbenchGuideBound;
  node.removeAttribute('aria-description');
 }
 for(const [section,key,selector,ru,en] of WORKBENCH_HINTS){
  const node=document.querySelector(selector);if(!node)continue;
  const hint=ownerCopy(section,key,ru,en);
  // The tooltip module owns a WeakMap of handlers. Rebinding is idempotent
  // and updates an already visible or delayed tooltip after D1 CAS/locale.
  window.PandoraGuideTooltip?.attach?.(node,hint,{hoverDelay:350});
  node.dataset.guideHint=hint;
  node.setAttribute('aria-description',hint);
 }
}
function renderWorkbenchHintEditors(){
 for(const [section,i18n,ru,en] of [
  ['origin','originGuide','Подсказки происхождения','Origin tooltips'],
  ['equipment','appearanceGuide','Подсказки экипировки','Equipment tooltips'],
  ['path','pathGuide','Подсказки пути героя','Hero Path tooltips']]){
  const target=document.querySelector('[data-i18n="'+i18n+'"]');if(!target)continue;
  const old=target.nextElementSibling?.classList?.contains('workbench-hint-editor')?
   target.nextElementSibling:null;
  if(!adminEditing||!adminToken){old?.remove();continue}
  if(old?.querySelector('.wiki-inline-input'))continue;
  old?.remove();
  const rows=WORKBENCH_HINTS.filter(row=>row[0]===section)
   .map(([,key,,hintRu,hintEn])=>
    [key,hintRu,hintEn,key.replace(/^hint/,'')+' · '+hintRu,
     key.replace(/^hint/,'')+' · '+hintEn]);
  if(!rows.length)continue; // The Origin tabs have no hover explanations.
  const panel=ownerInterfaceEditor(section,rows,ru,en);
  if(panel){panel.classList.add('workbench-hint-editor');target.after(panel)}
 }
}
function applyGameLocale({redraw=true,persistReconciled=true}={}){
 window.PandoraUILocale.setOverrides(override);
 window.PandoraUILocale.apply(lang);
 window.PandoraStudioUpdateBanner?.refresh?.();
 refreshOpenAuthoredToast();
 refreshWorkbenchHints();
 renderWorkbenchHintEditors();

 renderCatalogStatus();
 renderOriginCopyLabels();
 bindStaticUICopyEditors();
 window.PandoraAccountUI?.refresh?.();
 syncLocaleControls();
 if(!catalogSource)return;
 const translate=(original,map,keepSourceDesc=false)=>{
  if(lang!=='en'||!map)return original;
  return Object.fromEntries(Object.entries(original).map(([id,item])=>{
    const t=map[id];
    if(!t&&!item.nameEn&&!item.descEn)return [id,item];
    return [id,{...item,name:item.nameEn||t?.n||item.name,
     desc:item.descEn??t?.d??item.desc,
     ...(keepSourceDesc?{sourceDesc:item.desc}:{})}]
  }));
 };
 const en=lang==='en'?officialEnglish:null;
 const itemRecords=window.PandoraStudioItemOwnerEditor.applyItems(catalogSource.items,override);
 const meta={...catalogSource.meta};
 if(en?.branches)meta.branchLabels={...meta.branchLabels,...en.branches};
 // Verified ID-based Remaked names only; never fuzzy-translate at runtime.
 const ownerGameData=window.PandoraWikiOwnerData.apply({skills:catalogSource.skills,souls:catalogSource.souls},override);
 // Keep the source RU Soul name alongside translated display text. This
 // transient search alias does not alter D1, equipment state or saved builds.
 const localizedSouls=translate(ownerGameData.souls,en?.souls);
 for(const [id,soul] of Object.entries(localizedSouls)){
  const raw=ownerGameData.souls[id];
  localizedSouls[id]={...soul,
   sourceNameRu:typeof raw?.name==='string'?raw.name:'',
   sourceNameEn:raw?.nameEn||officialEnglish?.souls?.[id]?.n||''};
 }
 const localizedSkills=translate(ownerGameData.skills,en?.skills);
 if(lang==='ru'){
  for(const [id,name] of Object.entries(approvedSkillIdNames||{})){
   if(localizedSkills[id])localizedSkills[id]={...localizedSkills[id],name};
  }
  for(const [id,name] of Object.entries(window.PandoraGameNavigation.approvedRacialSkillNames)){
   if(localizedSkills[id])localizedSkills[id]={...localizedSkills[id],name};
  }
 }
 for(const [key,value] of Object.entries(override)){
  const match=/^(skill|skilldesc)\.([a-zA-Z0-9_-]{1,32})\.([0-9]{1,12})$/.exec(key);
  if(match&&localizedSkills[match[3]]&&lang==='ru'&&value?.trim())
   localizedSkills[match[3]]={...localizedSkills[match[3]],
    [match[1]==='skill'?'name':'desc']:value};
 }
 catalog={meta,classes:translate(catalogSource.classes,en?.classes),skills:localizedSkills,
   equipment:translate(itemRecords,en?.items,true),souls:localizedSouls,racialPassives:catalogSource.racialPassives,live:true};
 // Remove stale Soul arrays left by older builds that reused equipment slots.
 if(window.PandoraEquipmentPlan.reconcileSoulOwnership(state,catalog.equipment,catalog.souls)&&persistReconciled)persist();
 jobs=jobKeys.map(id=>catalog.classes[id]?.name||id);
 branches=window.PandoraGameNavigation.groups.flatMap(g=>g.branches.map(id=>({id,name:meta.branchLabels[id]||id})));
 if(redraw)render();
}
// The active D1 snapshot is authoritative. Bundled game records are used
// only by isolated localhost/127.0.0.1 browser tests. Public Pages never
// selects, displays, or falls back to an archived game catalog.
let activeCatalogSnapshot=null,catalogLoadVersion=0;
let englishCatalogPending=null,officialEnglishSnapshot=null;
async function ensureEnglishCatalog({persistReconciled=true,signal:parent=null}={}){
 if(parent?.aborted)throw parent.reason||Error('English catalog request cancelled');
 if(!catalogSource)throw Error('Сначала требуется каталог игры');
 if(officialEnglish&&officialEnglishSnapshot===activeCatalogSnapshot)return officialEnglish;
 const snapshot=activeCatalogSnapshot,archive=catalogArchived;
 if(englishCatalogPending?.snapshot===snapshot&&englishCatalogPending.archive===archive&&
  !englishCatalogPending.signal.aborted){
  // Sharing bytes must not discard a joining startup's stricter save policy
  // or its cancellation. An aborted waiter leaves other consumers intact.
  const pending=englishCatalogPending;
  if(!persistReconciled)pending.persistReconciled=false;
  return window.PandoraStudioOnlineGate.untilAbort(()=>pending.promise,parent);
 }
 // A retried boot may already own a newer D1 snapshot while an older EN
 // read is still pending. Never deduplicate across those generations, and
 // never let the obsolete finally clear its replacement's pending pointer.
 englishCatalogPending?.controller.abort(Error('English catalog snapshot superseded'));
 const controller=new AbortController();
 const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(30000),
  ...(parent?[parent]:[])]);
 const pending={snapshot,archive,controller,signal,persistReconciled,promise:null};
 englishCatalogPending=pending;
 const source=archive?'./data/os/strings.en.json':API+'/api/catalog/stringsEn.json';
 const expected=catalogSource.meta?.localeCounts?.en||{};
 pending.promise=(async()=>{
  const validateSource=response=>{
   if(!archive&&response.headers.get('x-ps-catalog')!=='d1')
    throw Error('Английский каталог: источник D1 не подтверждён');
   if(!archive&&response.headers.get('x-ps-catalog-snapshot')!==snapshot)
    throw Error('Версия английского перевода не совпадает с текущей D1');
  };
  const response=await window.PandoraStudioOnlineGate.untilAbort(()=>
   (archive?fetch:window.PandoraStudioLiveRead.get)(source,
    {cache:'no-cache',signal},{validateResponse:validateSource}),signal);
  if(!response.ok)throw Error('Английский каталог: HTTP '+response.status);
  validateSource(response);
  const data=await window.PandoraStudioOnlineGate.untilAbort(()=>response.json(),signal);
  if(data.locale!=='en'||['items','skills','monsters','souls','classes'].some(
     key=>Object.keys(data[key]||{}).length!==Number(expected[key])))
   throw Error('Английский каталог неполон или не совпадает с версией игры');
  if(signal.aborted)throw signal.reason||Error('English catalog request cancelled');
  if(snapshot!==activeCatalogSnapshot||archive!==catalogArchived||englishCatalogPending!==pending)
   throw Error('English catalog snapshot superseded');
  officialEnglish=data;officialEnglishSnapshot=snapshot;
  if(lang==='en')applyGameLocale({persistReconciled:pending.persistReconciled});
  return data;
 })().finally(()=>{if(englishCatalogPending===pending)englishCatalogPending=null});
 return pending.promise;
}
async function loadCatalog({archive=false,commit=true,signal=null}={}){
 // A future caller cannot re-enable the retired public archive path even by
 // passing a truthy flag. Only isolated localhost fixtures may use it.
 if(archive&&typeof location!=='undefined'&&
    !['localhost','127.0.0.1'].includes(location.hostname))
  throw Error('Публичный каталог игры требует Cloudflare D1');
 const version=++catalogLoadVersion;
 const names=['meta','classes','skills','items','souls','racialPassives',
  'unison','tables','itemForth'];
 const base=archive?'./data/os':API+'/api/catalog';
 const snapshots=new Set();
 const entries=await window.PandoraStudioLiveRead.mapLimit(names,3,async (name,_index,batchSignal)=>{
  const read=archive?fetch:window.PandoraStudioLiveRead.get;
  // Check headers before the transport buffers a native response body, but
  // only accept its snapshot after the complete body has arrived. A failed
  // first body must not pin the next attempt to an unaccepted generation.
  const validateSource=response=>{
   if(archive)return null;
   if(response.headers.get('x-ps-catalog')!=='d1')
    throw Error('Игровой каталог '+name+': источник D1 не подтверждён');
   const snapshot=response.headers.get('x-ps-catalog-snapshot');
   if(!snapshot)throw Error('Игровой каталог '+name+': не подтверждена версия D1');
   if(snapshots.size&&!snapshots.has(snapshot))
    throw Error('В ходе загрузки изменилась версия каталога Cloudflare D1');
   return snapshot;
  };
  // One broken/corrupt D1 dataset cancels its sibling downloads. Local
  // fixtures retain their same isolated archive-only handling.
  const requestSignal=AbortSignal.any([batchSignal,AbortSignal.timeout(30000)]);
  // The same cancel/timeout contract covers response headers and the JSON
  // body even if a custom fetch adapter ignores its AbortSignal.
  const response=await window.PandoraStudioOnlineGate.untilAbort(
   ()=>read(base+'/'+name+'.json',{
    cache:archive?'default':'no-cache',signal:requestSignal},
    {validateResponse:validateSource}),requestSignal);
  if(!response.ok)throw Error(name+' HTTP '+response.status);
  if(!archive){
   // Confirm both the published snapshot and its D1 origin for every
   // character-calculation dataset, not just Wiki and admin review.
   const snapshot=validateSource(response);
   snapshots.add(snapshot);
   if(snapshots.size!==1)
    throw Error('В ходе загрузки изменилась версия каталога Cloudflare D1');
  }
  const payload=await window.PandoraStudioOnlineGate.untilAbort(
   ()=>response.json(),requestSignal);
  if(requestSignal.aborted)throw requestSignal.reason||Error('Загрузка каталога отменена');
  return [name,payload];
 },{signal});
 if(signal?.aborted)throw signal.reason||Error('Загрузка каталога отменена');
 if(version!==catalogLoadVersion)return;
 if(!archive&&snapshots.size!==1)
  throw Error('Не подтверждена единая версия каталога Cloudflare D1');
 const data=Object.fromEntries(entries);
 for(const name of names.filter(name=>!['meta','tables','itemForth'].includes(name))){
  const expected=Number(data.meta?.counts?.[name]);
  const actual=Object.keys(data[name]||{}).length;
  if(!Number.isSafeInteger(expected)||expected<1||actual<expected)
   throw Error('Неполный каталог '+name+': '+actual+' / '+expected);
 }
 // Apply the SAME skills, equipment, Soul and race integrity gate as
 // the Encyclopedia before any D1 record can reach the Hero Book or builder.
 window.PandoraWikiCatalog.validateCharacterCatalog(data);
 window.PandoraWikiCatalog.validateCharacterExtras(data);
 window.PandoraWikiCatalog.validateCharacterTables(data.tables);
 if(!data.meta?.counts?.skills||!data.classes?.CLERIC||
    !data.tables?.abilityPoint||!data.tables?.weaponPlus||!data.tables?.forge||
    !data.itemForth||typeof data.itemForth!=='object'||Array.isArray(data.itemForth))
  throw Error('Отсутствуют основные таблицы персонажа и экипировки');
 catalogArchived=archive;activeCatalogSnapshot=archive?null:[...snapshots][0];
 catalogSource=data;gameTables=data.tables;gameItemForth=data.itemForth;
 window.PandoraItemPresentation.setReferenceResolver?.(id=>{
  const item=catalogSource?.items?.[id];
  if(!item)return null;
  const label=lang==='en'?
    (item.nameEn||officialEnglish?.items?.[id]?.n||item.name):item.name;
  return typeof label==='string'&&label.trim()?label.trim():null;
 },()=>lang);
 window.PandoraItemPresentation.setDescriptionContextResolver?.(itemDescriptionContext);
 officialEnglish=null;officialEnglishSnapshot=null;
  const oldToOS={1:'slash',2:'thrust',3:'brush',4:'blow',5:'defense',7:'archery',8:'alchemy',9:'assassin',10:'trap',11:'warding',13:'benevolence',14:'blessing',15:'exorcism',16:'hymn',18:'element',19:'embody',20:'darkness',21:'charm',23:'race',24:'riding'};
  // Legacy builds may contain numeric branch IDs alongside modern default
  // keys (e.g. {1:5,slash:0}). Object.fromEntries would overwrite the
  // invested 5 with the default 0 because the canonical key comes last.
  // Keep a meaningful modern allocation when present; otherwise migrate the
  // invested legacy value without discarding the original character points.
  const migrateLegacyBranches=record=>{
   const converted={...record};
   for(const [legacy,canonical] of Object.entries(oldToOS)){
    if(!Object.hasOwn(converted,legacy))continue;
    const original=converted[legacy],modern=converted[canonical];
    if(!Object.hasOwn(converted,canonical)||
     Number(modern)===0&&Number(original)>0)converted[canonical]=original;
    delete converted[legacy];
   }
   return converted;
  };
  state.points=migrateLegacyBranches(state.points);
  if(state.mastery&&typeof state.mastery==='object'&&!Array.isArray(state.mastery))
   state.mastery=migrateLegacyBranches(state.mastery);
  if(typeof state.branch==='number')state.branch=oldToOS[state.branch]||'brush';
  if(!window.PandoraGameNavigation.all.has(state.branch))state.branch='slash';
  if(!pathGroupTouched)
   selectedSkillGroup=window.PandoraGameNavigation.branchGroup(state.branch)?.id||'melee';
 if(lang==='en')await ensureEnglishCatalog({persistReconciled:commit,signal});
 if(signal?.aborted)throw signal.reason||Error('Загрузка каталога отменена');
 if(version!==catalogLoadVersion)return;

 invalidateWikiCatalog({dropSnapshot:true});
 // The public initial catalog is tentative: owner overrides, approved RU
 // skill labels and the final D1 checkpoint have not been accepted yet.
 // Avoid rendering that intermediate hero/UI before the mandatory override
 // pass renders the verified state. Keep local fixture and committed refresh
 // rendering unchanged; do not unlock the startup modal here.
 applyGameLocale({redraw:commit||archive,persistReconciled:commit});
 if(commit)persist();
 return data;
}
let ownerWikiRefreshId=0;
async function refreshOwnerCatalog({persistReconciled=true}={}){
 applyPlannerOverride(override[window.PandoraLevelProgression.KEY]??null);
 const generation=++ownerWikiRefreshId;
 invalidateWikiCatalog();
 if(catalogSource)applyGameLocale({redraw:false,persistReconciled});
 // Closing the dock keeps its cached Wiki root connected. Refresh the
 // visible character editor in that case, including equipped Properties.
 if(activeTab==='wiki'&&wikiRenderedRoot?.isConnected&&
   $('detailPanel')?.classList.contains('is-open')){
  try{
   await loadWiki();
   if(generation===ownerWikiRefreshId&&activeTab==='wiki'&&wikiRenderedRoot?.isConnected&&
     $('detailPanel')?.classList.contains('is-open'))
    wikiRenderSelected?.();
  }catch(error){
   if(generation===ownerWikiRefreshId)
    showStudioToast('Не удалось обновить запись: '+error.message,'warning');
  }
 }else render();
 updateAdminHint();
}
function applyPlannerOverride(raw){
 const model=window.PandoraLevelProgression,applied=model.configure(raw);
 if(!applied.ok)throw Error('Повреждена таблица прокачки в D1: '+applied.error);
 const slider=$('level');if(slider)slider.max=String(model.maxLevel());
 const number=$('originLevelNumber');if(number)number.max=String(model.maxLevel());
 ownerDockPatchText($('originLevelMax'),String(model.maxLevel()));
 const cap=$('level')?.parentElement?.querySelector('.range-caps span:last-child');
 if(cap)cap.textContent=String(model.maxLevel());
 return applied;
}
// Reading the initial public copy is independent of the game catalog and
// pinned editorial defaults. Do not install it or render before they settle.
// Bound the complete response, including JSON, and propagate startup cancellation.
async function readStartupOverrides(signal){
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(22000)]);
 const until=window.PandoraStudioOnlineGate.untilAbort;
 const response=await until(()=>window.PandoraStudioLiveRead.get(API+'/api/overrides',{
  cache:'no-store',signal:deadline
 }),deadline);
 if(!response?.ok)throw Error('Owner copy HTTP '+response?.status);
 const copy=await until(()=>response.json(),deadline);
 if(!copy?.values||typeof copy.values!=='object'||Array.isArray(copy.values))
  throw Error('Incomplete owner copy');
 if(deadline.aborted)throw deadline.reason;
 return copy.values;
}
function installStartupOverrides(values){
 // The independent read cannot publish UI state. Installation stays in
 // the serialized startup after the catalog and pinned defaults are ready.
 override=values;
 applyPlannerOverride(override[window.PandoraLevelProgression.KEY]??null);
 invalidateWikiCatalog();
 // The final checkpoint compares this exact copy. Only its accepted
 // generation may render/persist the complete hero through applyGameLocale.
}

$('originTabs').onclick=event=>{
 const button=event.target.closest('[data-origin-tab]');
 if(!button)return;
 originActive=button.dataset.originTab;renderOriginTabs();saveView();
};
$('originTabs').addEventListener('keydown',event=>{
 if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
  event.target.closest?.('input,textarea,select,[contenteditable]'))return;
 const button=event.target.closest('[data-origin-tab]');if(!button)return;
 const tabs=[...$('originTabs').querySelectorAll('[data-origin-tab]')],index=tabs.indexOf(button);
 const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:
  event.key==='ArrowRight'?(index+1)%tabs.length:
   event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:null;
 if(next===null)return;
 event.preventDefault();tabs[next].click();tabs[next].focus({preventScroll:true});
});
function setOriginLevel(value){
 state.level=Math.max(1,Math.min(window.PandoraLevelProgression.maxLevel(),Number(value)||1));
 persist();render();
 const number=$('originLevelNumber');
 if(number){number.value=String(state.level);globalThis.PandoraNonCredentialGuard?.sync(number)}
}
$('nav').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)changeTab(b.dataset.tab)};
$('level').oninput=e=>setOriginLevel(e.target.value);
if($('originLevelNumber')){
 const number=$('originLevelNumber'),commit=()=>{
  const parsed=Number(number.value);
  if(number.value.trim()===''||!Number.isInteger(parsed)){
   number.value=String(state.level);globalThis.PandoraNonCredentialGuard?.sync(number);return;
  }
  setOriginLevel(parsed);
 };
 number.addEventListener('change',commit);
 window.PandoraNumericField?.registerCommit(number,commit);
}
$('swapGender').onclick=()=>{if(!window.PandoraUIPlanner.raceHasGender(races,state.race))return;state.gender=1-state.gender;racePreviewIndex=selectedPortraitIndex(state.race,state.gender);persist();render()};
if($('stageAttributeToggle'))$('stageAttributeToggle').onclick=()=>{
 stageAttributesPage=stageAttributesPage?null:'summary';renderStageAttributes();saveView()
};
if($('stageBuffToggle'))$('stageBuffToggle').onclick=()=>{
 stageAttributesPage=stageAttributesPage==='buffs'?null:'buffs';
 renderStageAttributes();saveView();
};
window.PandoraHeroBookLoader?.setCoverArt?.(drawBookFront,startBookCover);
try{mountBookCover($('hero'))}catch{
 // The portrait remains an ordinary Book entry without a canvas.
}
const openHeroBook=event=>{
 if(stageSlotPickerOpen)return;
 if(stageAttributesPage)return;
 heroBookOpenerId=event?.currentTarget?.id==='portraitBookOpen'?'portraitBookOpen':'hero';
 // Start the optional cover in parallel with the first lazy request. A
 // missing canvas or a decoding error must never prevent access to the Book.
 turnHeroBook();
 stageAttributesPage='summary';renderStageAttributes();saveView();
};
if($('portraitBookOpen'))$('portraitBookOpen').onclick=openHeroBook;
$('stageAttributes')?.addEventListener('keydown',event=>{
 // Page shortcuts must leave text editing, selection and consumed keys to
 // their current control. Owner text fields are contenteditable spans/divs.
 if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||
  event.metaKey||event.shiftKey)return;
 if(!stageAttributesPage||stageSlotPickerOpen||
  event.target.closest?.('input,select,textarea,[contenteditable]'))return;
 if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
 const pages=window.PandoraStageAttributes?.bookPages?.map(([id])=>id);
 if(!pages?.length)return;
 const position=pages.indexOf(stageAttributesPage);
 if(position<0)return;
 event.preventDefault();
 stageAttributesPage=pages[(position+(event.key==='ArrowRight'?1:-1)+pages.length)%pages.length];
 renderStageAttributes();saveView();
});
$('hero').addEventListener('click',openHeroBook);
$('hero').addEventListener('keydown',event=>{
 if((event.key==='Enter'||event.key===' ')&&!stageSlotPickerOpen){
  event.preventDefault();openHeroBook();
 }
});$('newBuildQuick').onclick=()=>{changeTab('builds');$('newBuildButton')?.click()};$('snapshot').onclick=()=>{changeTab('builds')};let switchingLocale=false;
async function changeStudioLocale(requested,{owner=false}={}){
 if(!['ru','en'].includes(requested)||requested===lang||switchingLocale)return;
 if(owner&&ownerLanguageBlocked())return;
 switchingLocale=true;
 syncLocaleControls();
 const loadingEnglish=requested==='en'&&!officialEnglish;
 if(loadingEnglish)
  startupMessage('Подготавливаем английские описания…',
   'Loading English names and descriptions…','en');
 try{
  if(loadingEnglish){
   const english=await ensureEnglishCatalog();
   if(!english)throw Error('Английский перевод не загружен');
  }
  // A network outage or changed D1 snapshot may have opened the blocking
  // screen while English was in flight. Do not mutate the active language
  // and never let this handler dismiss the mandatory online gate.
  if(!localCatalogHost&&(!studioLiveReady||liveGateReason))return;
  // Capture the current reader position after the asynchronous EN request.
  // Changing language is not navigation: it adds no history entry and does
  // not reopen/close the Encyclopedia or the stable owner drawer.
  const position=owner&&$('detailPanel').classList.contains('is-open')?wikiPosition():null;
  lang=requested;
  localStorage.setItem('ps-build-lang',lang);
  applyGameLocale();
  if(position){
   const generation=wikiStyleViewGeneration;
   await wikiRenderPending;
   if(generation===wikiStyleViewGeneration&&$('detailPanel').classList.contains('is-open'))
    restoreWikiPosition({psWikiPosition:position});
  }
 }catch(error){
  console.warn('Requested language is unavailable',error);
  if(!localCatalogHost&&studioLiveReady){
   await checkLiveConnection();
   if(liveGateReason)return;
  }
  showStudioToast(lang==='en'?
   'Could not load English descriptions. Please try again.':
   'Не удалось загрузить английские описания. Попробуй ещё раз.','warning');
 }finally{
  switchingLocale=false;
  syncLocaleControls();
  // Other asynchronous operations may already have changed the overlay
  // to a D1 error. Only close the specific English loading state.
  if(loadingEnglish&&startupOverlay.dataset.state==='loading'&&!liveGateReason)
   startupDone();
 }
}
$('locale').onclick=async event=>{
 const button=event.target.closest('[data-locale]');
 if(button)await changeStudioLocale(button.dataset.locale);
};
// Run before a Wiki outside-click handler or native focus change. A click
// on RU/EN must not accidentally blur-save a draft or remove its editor.
document.addEventListener('pointerdown',event=>{
 if(event.target.closest?.('#ownerDock [data-owner-locale]')&&ownerLanguageBlocked(false)){
  event.preventDefault();event.stopImmediatePropagation();
 }
},true);
document.addEventListener('click',event=>{
 if(!adminEditing||!event.target.closest||
  event.target.closest('#ownerDock, .inline-owner-editor, #modalRoot, #hero'))return;
 const editable=event.target.closest('[data-edit-key]');
 if(!editable)return;
 if(/^(?:item|itemdesc|itemslots|skill|skilldesc)\./.test(editable.dataset.editKey))return;
 // Race cards keep one ordinary action for both owner and guest: preview.
 // Their separate pencil and F2 retain the existing visual.race.* editor.
 if(/^visual\.race\./.test(editable.dataset.editKey)&&editable.closest('[data-race-preview]'))return;
 event.preventDefault();event.stopImmediatePropagation();editor(editable);
},true);
document.addEventListener('keydown',event=>{
 if(!adminEditing||!adminToken||!['F2','Enter'].includes(event.key)||
  event.target.closest?.('[data-owner-text-field],input,textarea,select,button,a'))return;
 const owner=event.target.closest?.('[data-owner-record][data-owner-field]');
 if(owner&&owner===event.target){
  const [type,id]=owner.dataset.ownerRecord.split(':');
  event.preventDefault();event.stopPropagation();
  wikiOwnerText(owner,type,id,owner.dataset.ownerField,
   {multiline:!['name','nameEn'].includes(owner.dataset.ownerField)});
  return;
 }
 const editable=event.target.closest?.('[data-edit-key]');
 if(editable&&editable===event.target&&
  /^(?:item|itemdesc|itemslots|skill|skilldesc)\./.test(editable.dataset.editKey)){
  event.preventDefault();event.stopPropagation();
  inlineWikiText(editable);
 }
},true);
document.addEventListener('dblclick',event=>{
 if(!adminEditing||!event.target.closest)return;
 const owner=event.target.closest('[data-owner-record]');
 if(owner&&owner.dataset.ownerField){
  const [type,id]=owner.dataset.ownerRecord.split(':');
  event.preventDefault();event.stopImmediatePropagation();
  wikiOwnerText(owner,type,id,owner.dataset.ownerField,
   {multiline:!['name','nameEn'].includes(owner.dataset.ownerField)});
  return;
 }
 const editable=event.target.closest('[data-edit-key]');
 if(!editable||!/^(?:item|itemdesc|itemslots|skill|skilldesc)\./.test(editable.dataset.editKey))return;
 event.preventDefault();event.stopImmediatePropagation();inlineWikiText(editable);
},true);
$('pathGrowthTab').onclick=event=>{if(event.target?.closest?.('.wiki-inline-input'))return;heroPathPage='growth';renderPathPages();saveView()};
 $('pathSkillsTab').onclick=event=>{if(event.target?.closest?.('.wiki-inline-input'))return;heroPathPage='skills';renderPathPages();saveView()};
 // The one-step browser confirm interrupts the game and is RU-only.
 // Keep this warning in the Path itself, with separate cancel/confirm actions.
 function closePathResetConfirm(restoreFocus=false){
  $('pathResetConfirm')?.remove();
  const trigger=$('pathResetPoints');
  if(trigger)trigger.hidden=false;
  if(restoreFocus&&trigger&&!trigger.closest('[hidden]'))
   trigger.focus({preventScroll:true});
 }
 $('pathResetPoints').onclick=()=>{
  if(!budgetSummary().spent||$('pathResetConfirm'))return;
  const ru='Сбросить вложенные очки навыков и зелёное мастерство? Экипировка и другие настройки героя сохранятся.';
  const en='Reset allocated skill points and trained mastery? Equipment and other character settings will be kept.';
  const note=h('p',{class:'path-reset-confirm-note',
   text:ownerCopy('path','resetConfirmHelp',ru,en)});
  ownerCopyLabel(note,'path','resetConfirmHelp',ru,en);
  const copyRow=h('div',{class:'path-reset-confirm-copy'});
  copyRow.append(note);

  const panel=h('div',{id:'pathResetConfirm',class:'path-reset-confirm',
   role:'group','aria-label':lang==='en'?'Confirm skill reset':'Подтверждение сброса навыков'});
  const controls=h('div',{class:'path-reset-confirm-actions'});
  const reset=h('button',{type:'button',class:'path-reset-accept',
   text:lang==='en'?'Yes, reset skill points':'Да, сбросить очки',
   onclick:()=>{
    // Allocation can change before confirmation; re-check the live budget.
    if(!budgetSummary().spent){closePathResetConfirm(true);return}
    closePathResetConfirm();
    for(const b of branches)state.points[b.id]=0;
    state.mastery={};
    persist();renderBranches();refreshBudgetLabel();renderOriginStats();renderOriginVitals();
    saveView();
   }});
  const cancel=h('button',{type:'button',class:'path-reset-cancel',
   text:lang==='en'?'Cancel':'Отмена',onclick:()=>closePathResetConfirm(true)});
  controls.append(reset,cancel);panel.append(copyRow,controls);
  panel.addEventListener('keydown',event=>{
   if(event.key==='Escape'){
    event.preventDefault();event.stopPropagation();closePathResetConfirm(true);
   }
  });
  $('pathResetPoints').after(panel);
  $('pathResetPoints').hidden=true;
  cancel.focus({preventScroll:true});
 };
 $('pathAutoMastery').onchange=e=>{
  window.PandoraSkillProgression.setAuto(state,e.target.checked,branches.map(b=>b.id),
   innateBranches(),branchCapacities());
  persist();renderBranches();refreshBudgetLabel();renderOriginStats();renderOriginVitals();
 };
 guardEncyclopediaSearch($('pathSkillSearch')); // non-credential search, not account login
$('pathSkillSearch').oninput=e=>{pathSkillQuery=e.target.value;pathSkillShown=24;renderPathSkills()};
 $('pathSkillStatus').onchange=e=>{pathSkillFilter=e.target.value;pathSkillShown=24;renderPathSkills()};
 $('dockClose').onclick=closeWorkbench;
$('studioBackdrop').onclick=closeWorkbench;
$('stageQuickbar')?.addEventListener('click',event=>{
 const target=event.target.closest('[data-stage-tab]');
 if(target)changeTab(target.dataset.stageTab);
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'){
  if(!$('modalRoot').hidden)return;
  if(document.querySelector('.inline-owner-editor')){closeInlineEditor();return}
  if(stageSlotPickerOpen){closeStagePicker();return}
  if(stageAttributesPage){closeHeroBook();return}
  closeWorkbench();
 }else if(event.key==='Tab'&&$('detailPanel').classList.contains('is-open')&&$('modalRoot').hidden){
  if(event.defaultPrevented)return;
  const panel=$('detailPanel');
  const companion=ownerLanguageTargets();
  const focusable=[...panel.querySelectorAll((companion.length?'summary,':'')+
   'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])')]
   .filter(el=>!el.closest('[hidden],[inert]')&&el.getClientRects().length>0);
  if(companion.length){
   // Closed details can retain layout rectangles for unfocusable children.
   // Include native summary controls, but exclude every closed ancestor's
   // body when finding the workbench boundaries (including nested details).
   const stops=focusable.filter(node=>{
    if(node.tabIndex<0||node.matches(':disabled')||getComputedStyle(node).visibility==='hidden')return false;
    for(let ancestor=node.parentElement;ancestor&&ancestor!==panel;ancestor=ancestor.parentElement)
     if(ancestor.tagName==='DETAILS'&&!ancestor.open&&
      !ancestor.querySelector(':scope > summary')?.contains(node))return false;
    return true;
   });
   const first=stops[0]||companion[0],last=stops[stops.length-1]||companion.at(-1),
    active=document.activeElement,index=companion.indexOf(active);
   let target=null;
   if(panel.contains(active)){
    if(event.shiftKey&&active===first)target=companion.at(-1);
    else if(!event.shiftKey&&active===last)target=companion[0];
    // Inside the workbench, native Tab owns the actual focus order and blur
    // save. Do not replace it with a synthetic walk of matching elements.
   }else if(index>=0){
    target=event.shiftKey?(companion[index-1]||last):(companion[index+1]||first);
   }else if($('ownerDock')?.contains(active)){
    target=event.shiftKey?companion.at(-1):companion[0];
   }else target=event.shiftKey?companion.at(-1):first;
   if(target){event.preventDefault();target.focus({preventScroll:true})}
   return;
  }
  if(!focusable.length)return;
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&(document.activeElement===first||!panel.contains(document.activeElement))){event.preventDefault();last.focus()}
  else if(!event.shiftKey&&(document.activeElement===last||!panel.contains(document.activeElement))){event.preventDefault();first.focus()}
 }
});

/* Owner login: five logo clicks within six seconds, or Ctrl+Alt+Shift+P.
   Hidden UI does not replace server-side authorization. */
let ownerClicks=0,ownerClickStart=0;
document.querySelector('.brand')?.addEventListener('click',event=>{
 const now=Date.now();
 if(now-ownerClickStart>6000){ownerClickStart=now;ownerClicks=0;}
 if(++ownerClicks>=5){event.preventDefault();ownerClicks=0;ownerClickStart=0;showAdmin();}
});
document.addEventListener('keydown',event=>{
 if(event.ctrlKey&&event.altKey&&event.shiftKey&&event.code==='KeyP'){
  event.preventDefault();showAdmin();
 }
});

// Retained owner authorization is safe to refresh; editing and pending D1 writes are not.
window.PandoraStudioOwnerUpdateState=()=>({editing:Boolean(adminEditing&&adminToken),saving:ownerSaveInFlight()});
window.PandoraStudioAdminActive=()=>{const state=window.PandoraStudioOwnerUpdateState();return state.editing||state.saving;};
function saveBeforeUpdate(event){
 const draftSaved=persist(),librarySaved=persistBuilds();
 if(draftSaved&&librarySaved)return;
 event.preventDefault();
 showStudioToast(lang==='en'?
  'Update cancelled: could not save your draft or build library. Free some browser storage and try again.':
  'Обновление отменено: не удалось сохранить черновик или библиотеку билдов. Освободите место в браузере и повторите попытку.',
  'error');
}
document.addEventListener('pandora:before-update',saveBeforeUpdate);
// Restore deep links on refresh without requiring credentials or losing the current build.
function restoreWikiHash(){
 // On F5 respect the last *visible* view; on explicit navigation honor an incoming wiki deep link.
 const navigationType=performance.getEntriesByType?.('navigation')?.[0]?.type;
 if(navigationType==='reload'&&
    (bootView.tab&&bootView.tab!=='wiki'||bootView.tab==='wiki'&&bootView.open===false))return;
 // F5 restores the visible view. A query can clear the selected article
 // before a later result changes its URL; an old hash must not resurrect it.
 const position=bootView.wikiPosition;
 const visibleList=position&&position.id==null&&
  ['item','monster','map','npc','chest','skill','soul','instance','honor'].includes(position.chapter);
 if(navigationType==='reload'&&bootView.tab==='wiki'&&bootView.open&&
    (bootView.wikiHomeOpen===true||visibleList)){
  if(bootView.wikiHomeOpen===false&&visibleList){
   wikiHomeOpen=false;wikiSelection={type:position.chapter,id:null,highlight:null};
   restoreWikiFilters({psWikiPosition:position},position.chapter,null);
  }else resetWikiHome();
  const restored={...history.state,psWikiHome:wikiHomeOpen,
   psWikiList:wikiHomeOpen?null:{...position,type:position.chapter},
   psWikiPosition:wikiHomeOpen?null:position,psWikiCatalog:null,psWikiEntry:false};
  history.replaceState(restored,'',location.pathname+location.search);
  activeTab='wiki';renderDetails();showWorkbench();
  for(const btn of document.querySelectorAll('[data-tab]'))
   btn.classList.toggle('active',btn.dataset.tab==='wiki');
  restoreWikiPosition(restored);return;
 }
 const match=location.hash.match(/^#wiki\/(item|monster|map|npc|chest|skill|soul|instance|honor)\/([0-9]{1,15}|astir-(?:union|empire|kingdom)|astir-npc-(?:union|empire|kingdom)-[a-z0-9-]{1,32}|war-[a-z][a-z0-9-]{0,35})(?:\/([0-9]{1,15}))?$/);
 if(!match)return;
 wikiHomeOpen=false;
 const saved=navigationType==='reload'&&bootView.wikiPosition?.chapter===match[1]&&
  String(bootView.wikiPosition.id??'')===match[2]?{psWikiPosition:bootView.wikiPosition}:history.state;
 restoreWikiFilters(saved,match[1],match[2]);
 wikiCatalogOrigin=validWikiCatalogOrigin(history.state?.psWikiCatalog);
 if(wikiCatalogOrigin){wikiCatalogExplicit=true;wikiCatalogWidth='full'}
 wikiSelection={type:match[1],id:match[2],highlight:match[3]||null};
 activeTab='wiki';
 for(const btn of document.querySelectorAll('[data-tab]'))btn.classList.toggle('active',btn.dataset.tab==='wiki');
 renderDetails();showWorkbench();
 restoreWikiPosition(saved);
}
window.addEventListener('hashchange',()=>{
 if(/^#b\/[A-Za-z0-9_-]{11}$/.test(location.hash)){void restoreSharedHash();return}
 if(location.hash.startsWith('#wiki/')){
  const match=location.hash.match(/^#wiki\/(item|monster|map|npc|chest|skill|soul|instance|honor)\/([0-9]{1,15}|astir-(?:union|empire|kingdom)|astir-npc-(?:union|empire|kingdom)-[a-z0-9-]{1,32}|war-[a-z][a-z0-9-]{0,35})(?:\/([0-9]{1,15}))?$/);
  if(match){
   // popstate already restored this record when browser Back/Forward fired.
   if(activeTab==='wiki'&&wikiSelection.type===match[1]&&
      wikiSelection.id===match[2]&&
      (wikiSelection.highlight||null)===(match[3]||null)&&
      $('detailPanel')?.classList.contains('is-open'))return;
   cancelWikiPositionRestore();
   const same=activeTab==='wiki'&&!wikiHomeOpen&&wikiSelection.type===match[1]&&
    typeof wikiRenderSelected==='function'&&wikiRenderedRoot?.isConnected&&wikiIndex;
   wikiHomeOpen=false;wikiCatalogOrigin=validWikiCatalogOrigin(history.state?.psWikiCatalog);
   wikiSelection={type:match[1],id:match[2],highlight:match[3]||null};
   activeTab='wiki';
   if(same)wikiRenderSelected();else renderDetails();
   if(!$('detailPanel')?.classList.contains('is-open'))showWorkbench();
   saveView();
  }
 }
});
fetch('./assets/os-icon-manifest.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
 const label=$('iconStatus');
 if(data?.icons&&data.count&&Number.isInteger(data.count.present)&&Number.isInteger(data.count.expected)&&data.count.present<=data.count.expected){
  if(data.count.present>0){
   // Keep canonical paths in the archive and invalidate only changed images.
   // Owner overrides use their own paths and remain authoritative.
   if(data.revisions)for(const kind of ['items','skills','souls']){
    for(const [stem,path] of Object.entries(data.icons[kind]||{})){
     const rev=data.revisions[path];
     if(path==='assets/'+kind+'/icons/'+stem+'.webp'&&localArtwork(path)&&
       /^[a-f0-9]{16}$/.test(rev))data.icons[kind][stem]=path+'?v='+rev;
    }
   }
   iconManifest=data;
   unavailableIconIds=new Set((Array.isArray(data.missing)?data.missing:[])
    .filter(entry=>entry&&entry.error==='HTTP 404'&&
     ['skills','items','souls'].includes(entry.kind)&&
     /^[a-zA-Z0-9_-]{1,120}$/.test(String(entry.stem||'')))
    .map(entry=>entry.kind+'/'+entry.stem));
   render();
  }
  if(label)label.textContent=data.count.present>0?'Изображения загружены':'Изображения загружаются';
 }else if(label)label.textContent='Используются игровые изображения';
}).catch(()=>{const label=$('iconStatus');if(label)label.textContent='Некоторые изображения недоступны'});

render();
// A failed/stalled static language map must never pin future start attempts.
// The entire response (headers + JSON) shares a deadline, even when an adapter
// ignores AbortSignal. Retry creates a fresh request after a failed attempt.
let skillLabelsReady=null;
function ensureSkillLabelsReady(){
 if(approvedSkillIdNames)return Promise.resolve();
 if(skillLabelsReady)return skillLabelsReady;
 const signal=AbortSignal.timeout(30000);
 const untilAbort=window.PandoraStudioOnlineGate.untilAbort;
 skillLabelsReady=untilAbort(()=>
  window.PandoraStudioLiveRead.get(
   './data/localization/remaked-skill-identity.v1.json',{cache:'default',signal}),signal)
  .then(response=>{
   if(!response.ok)throw Error('Перевод умений: HTTP '+response.status);
   return untilAbort(()=>response.json(),signal);
  }).then(mapping=>{
   if(mapping?.originalEntries!==205||!mapping.skillLabelsById)
    throw Error('Не удалось проверить русский перевод умений');
   approvedSkillIdNames=mapping.skillLabelsById;
  }).catch(error=>{skillLabelsReady=null;throw error});
 return skillLabelsReady;
}
// Published Pages never silently falls back to bundled game files.
// Localhost keeps its fixture catalog solely for development and Chromium CI.
const localCatalogHost=['127.0.0.1','localhost'].includes(location.hostname);
let studioLiveReady=false,liveGateReason=null,liveCheckpointId=0,
 liveCheckpointPromise=null,liveCheckpointController=null,
 liveRetryTimer=null,liveRetryFailures=0,liveLocalSaved=true;
const quotaCooldown=()=>Math.max(0,
 Number(window.PandoraStudioLiveRead?.quotaCooldownMs?.())||0);
function clearOnlineRetry(){
 if(liveRetryTimer!==null){clearTimeout(liveRetryTimer);liveRetryTimer=null;}
 liveRetryFailures=0;
 window.PandoraStudioLiveRead?.resetQuotaCooldown?.();
}
function scheduleOnlineRetry(){
 if(localCatalogHost||liveRetryTimer!==null||liveGateReason==='changed')return;
 const delay=Math.max(Math.min(30000,4000*2**Math.min(liveRetryFailures++,3)),
  quotaCooldown());
 liveRetryTimer=setTimeout(()=>{
  liveRetryTimer=null;
  // Avoid background-tab polling when the tab cannot be used. A visible
  // page resumes automatically; manual reconnect remains available.
  if(document.visibilityState==='hidden')return;
  // Navigator online/offline is merely advisory (VPNs and captive portals
  // may misreport it). Retry the D1 endpoint itself, with bounded backoff.
  if(studioLiveReady){
   if(liveGateReason==='offline')void checkLiveConnection();
  }else if(startupOverlay.dataset.state==='error')void startStudio();
 },delay);
}
function saveLiveDraft(){
 // These are owner-scoped local recovery copies. A failed write must not
 // become a false success message or grant permission to reload.
 const draft=persist(),library=persistBuilds();
 return draft===true&&library===true;
}
let inlineDraftCopyReady=false;
function pendingOwnerInlineText(){
 if(!adminToken||!adminEditing)return '';
 return [...document.querySelectorAll('[contenteditable="true"],[contenteditable="plaintext-only"]')]
  .filter(node=>!startupOverlay.contains(node)&&node.isConnected)
  .map(node=>{
   // Preserve whitespace and deliberate deletion of the entire field. A
   // blank owner edit is still an unsent change, not "no editor open".
   const value=typeof node.innerText==='string'?node.innerText:
    node.textContent||'';
   return value.length?value:(lang==='en'?
    '(Empty unsent text)':'(Пустой несохранённый текст)');
  }).join('\n\n');
}
function refreshOwnerDraftRecovery(){
 let field=$('startupUnsentOwnerText');
 const text=pendingOwnerInlineText();
 if(!text){field?.remove();inlineDraftCopyReady=false;return}
 if(!field){
  field=document.createElement('textarea');
  field.id='startupUnsentOwnerText';
  field.className='ps-boot-owner-draft';
  field.readOnly=true;
  field.rows=4;
  field.setAttribute('aria-label',lang==='en'?
   'Unsubmitted owner text — copy before updating':
   'Несохранённая текстовая правка — скопируй перед обновлением');
  startupOverlay.querySelector('.ps-boot-card')?.append(field);
 }
 field.value=text;
 inlineDraftCopyReady=false;
}
function showLiveGate(kind,{saved=null}={}){
 if(localCatalogHost||!studioLiveReady)return;
 // Once a newer published snapshot is detected, a later offline browser
 // event must not downgrade the required explicit refresh to an old retry.
 if(liveGateReason==='changed'&&kind!=='changed')return;
 if(!liveGateReason){
  // Initial D1 verification already attempted both storage writes. Never
  // replace that failure with a second, misleading startup save attempt.
  if(saved===null)liveLocalSaved=saveLiveDraft();
  else liveLocalSaved=saved;
 }
 liveGateReason=kind;
 startupOverlay.hidden=false;
 startupOverlay.classList.remove('is-finished');
 startupOverlay.dataset.state='error';
 startupOverlay.dataset.language=lang;
 startupOverlay.setAttribute('aria-label',lang==='en'?
  'Game data connection required':'Требуется подключение к игровым данным');
 const changed=kind==='changed',storage=kind==='storage';
 setBootCopy('startupTitle',storage?'Не удалось сохранить изменения':
  changed?'Игровые данные обновились':'Соединение прервано',
  storage?'Could not save your changes':
  changed?'Game data has changed':'Connection interrupted');
 $('startupStatus').textContent=lang==='en'?
  (storage?'This browser could not save the current hero or build library. Free some storage and retry without closing the tab.':
   changed?'A newer published game catalog or site copy is available. Save your progress and reload before continuing.':
   'Current game data is unavailable. Editing is paused until the connection is verified.'):
  (storage?'Браузер не сохранил текущего героя или библиотеку билдов. Освободи место и повтори сохранение, не закрывая вкладку.':
   changed?'Опубликованы новые игровые данные или тексты сайта. Сохрани прогресс и обнови страницу, чтобы продолжить.':
   'Актуальные игровые данные временно недоступны. Работа приостановлена до восстановления соединения.');
 setBootCopy('startupMicro',liveLocalSaved?
  'Текущий герой сохранён в браузере. Облачное сохранение подтвердится отдельно.':
  'Не удалось сохранить черновик или библиотеку билдов в браузере. Не закрывай вкладку.',
  liveLocalSaved?
  'Your current hero is saved in this browser. Cloud saves are confirmed separately.':
  'Could not save the local draft or build library. Keep this tab open.');
 if(changed)refreshOwnerDraftRecovery();
 else $('startupUnsentOwnerText')?.remove();
 const needsCopy=changed&&Boolean($('startupUnsentOwnerText'));
 setBootCopy('startupRetry',storage?'Повторить сохранение':
  needsCopy?'Скопировать текст':'Сохранить и перезагрузить',
  storage?'Retry saving':needsCopy?'Copy text':'Save and reload');
 if(!changed&&!storage)setBootCopy('startupRetry','Повторить подключение','Retry connection');
 document.body.classList.add('studio-live-blocked');
 focusStartupRetry();
 if(!changed&&!storage)scheduleOnlineRetry();
}
function leaveLiveGate(){
 // Re-establish durability before removing the protection. If the browser
 // storage quota is still exhausted, keep the recoverable in-memory hero
 // open and let the user free space rather than silently losing the warning.
 if(!liveLocalSaved){
  liveLocalSaved=saveLiveDraft();
  if(!liveLocalSaved){showLiveGate('storage');return}
 }
 liveGateReason=null;liveLocalSaved=true;
 $('startupUnsentOwnerText')?.remove();inlineDraftCopyReady=false;
 clearOnlineRetry();
 document.body.classList.remove('studio-live-blocked');
 startupDone();
 // Once D1 has been revalidated, retry even if a previous cloud GET failed
 // less than 20 seconds ago. The merge guards keep account identity isolated.
 // This never uploads an unsaved current hero.
 resumeCloudLibrary({force:true});
}
// Stop obsolete read-only checkpoints instead of letting their HTTP backoff
// continue to touch D1 after offline, tab suspension or a replacement check.
function cancelLiveCheckpoint(){
 ++liveCheckpointId;
 liveCheckpointController?.abort(Error('Устаревшая проверка D1'));
 liveCheckpointController=null;
 liveCheckpointPromise=null;
}
async function checkLiveConnection({force=false}={}){
 if(localCatalogHost||!studioLiveReady||liveGateReason==='changed')return;
 // Do not suppress the regular live heartbeat on an ACTIVE editor. If
 // another API request first detects a D1 quota error, the next checkpoint
 // still has to block stale editing. Only a blocked recovery may cool down.
 if(!force&&liveGateReason==='offline'&&quotaCooldown()>0)return;
 if(liveCheckpointPromise)return liveCheckpointPromise;
 if(adminToken&&ownerSaveInFlight())return;
 const revision=++liveCheckpointId,copyAtStart=window.PandoraStudioOnlineGate.digest(override);
 const controller=new AbortController();
 liveCheckpointController=controller;
 const job=(async()=>{
  try{
   const result=await window.PandoraStudioOnlineGate.inspect({
    api:API,fetcher:window.PandoraStudioLiveRead.get,expectedSnapshot:activeCatalogSnapshot,
    expectedOverrides:override,expectedCounts:catalogSource?.meta?.counts,
    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(22000)])
   });
   if(revision!==liveCheckpointId||!studioLiveReady)return;
   // An owner edit in another outstanding request is never treated as a
   // remote conflict until the local D1 CAS write has completed.
   if(adminToken&&(ownerSaveInFlight()||
    window.PandoraStudioOnlineGate.digest(override)!==copyAtStart))return;
   if(result.status==='changed'){showLiveGate('changed');return}
   if(liveGateReason==='offline')leaveLiveGate();
   else window.PandoraStudioLiveRead?.resetQuotaCooldown?.();
  }catch(error){
   if(revision!==liveCheckpointId||!studioLiveReady)return;
   console.warn('Live game data checkpoint failed',error);
   // A timer queued for a generic outage must not bypass a newly
   // confirmed D1 quota cooldown and continue hammering SQL.
   if(quotaCooldown()>0&&liveRetryTimer!==null){
    clearTimeout(liveRetryTimer);liveRetryTimer=null;
   }
   showLiveGate('offline');
  }
 })();
 liveCheckpointPromise=job;
 try{await job}finally{
  if(liveCheckpointPromise===job)liveCheckpointPromise=null;
  if(liveCheckpointController===controller)liveCheckpointController=null;
 }
}
function reloadVerifiedCatalog(){
 if(liveGateReason!=='changed')return;
 // A full browser storage area may become writable again after the user
 // clears space. Re-attempt BOTH local saves rather than permanently
 // disabling the explicit safe-reload action after the first failed write.
 if(!liveLocalSaved){
  liveLocalSaved=saveLiveDraft();
  if(!liveLocalSaved){showLiveGate('changed');return}
  showLiveGate('changed');
 }
 // Never destroy an unacknowledged one-time recovery secret, password form,
 // in-flight owner CAS write, or current library draft.
 const accountBusy=window.PandoraAccountUI?.updateGuard?.();
 if(accountBusy||ownerSaveInFlight()){
  $('startupStatus').textContent=lang==='en'?
   'An account operation or D1 save is unfinished. Keep this tab open.':
   'Действие аккаунта или сохранение D1 ещё не завершено. Не закрывай вкладку.';
  return;
 }
 // An active inline editor can contain text that has NOT reached D1. Keep
 // a selectable, read-only copy in the blocking dialog. Require an explicit
 // second click after copying; never silently discard it on refresh.
 const pendingCopy=$('startupUnsentOwnerText');
 if(pendingCopy&&!inlineDraftCopyReady){
  inlineDraftCopyReady=true;
  pendingCopy.focus({preventScroll:true});
  pendingCopy.select();
  setBootCopy('startupRetry','Я скопировал — перезагрузить',
   'I copied it — reload');
  $('startupStatus').textContent=lang==='en'?
   'Copy the selected unsent text (Ctrl+C), then confirm the reload.':
   'Скопируй выделенный несохранённый текст (Ctrl+C), затем подтверди обновление.';
  return;
 }
 const okay=document.dispatchEvent(new Event('pandora:before-update',{cancelable:true}));
 if(!okay){
  liveLocalSaved=false;
  showLiveGate('changed');
  return;
 }
 saveView();
 const url=new URL(location.href);
 url.searchParams.set('ps-revision',String(Date.now()));
 location.replace(url.toString());
}
// A fixed overlay by itself does not stop keyboard shortcuts, programmatic
// form submission or an already focused edit control behind it. Gate all
// public user-input surfaces until the current D1 snapshot is verified.
function blockUnverifiedInput(event){
 // A verified page loading EN text and the visible 420-ms fade are modal too.
 if(startupOverlay.hidden||startupOverlay.contains(event.target))return;
 if(event.type==='keydown'&&event.key==='Tab')
  $('startupRetry').focus({preventScroll:true});
 event.preventDefault();
 event.stopImmediatePropagation();
}
// Owner text editors often auto-save on blur. A recovery overlay must
// never trigger a hidden blur commit before the owner copies the unsent text.
for(const type of ['keydown','click','input','change','submit','blur','focusout'])
 document.addEventListener(type,blockUnverifiedInput,true);
window.addEventListener('offline',()=>{
 if(localCatalogHost)return;
 cancelLiveCheckpoint();
 if(studioLiveReady)showLiveGate('offline');
});
window.addEventListener('online',()=>{
 if(localCatalogHost||document.visibilityState==='hidden')return;
 // A hidden tab is rechecked by visibilitychange, never by a late online ping.
 if(studioLiveReady){if(liveGateReason!=='changed')void checkLiveConnection({force:true});}
 else if(startupOverlay.dataset.state==='error')void startStudio();
});
setInterval(()=>{
 if(!localCatalogHost&&studioLiveReady&&liveGateReason!=='changed'&&
  document.visibilityState==='visible')void checkLiveConnection();
},45000);
window.addEventListener('focus',()=>{
 if(!localCatalogHost&&studioLiveReady&&liveGateReason!=='changed'&&
  document.visibilityState==='visible')void checkLiveConnection();
});
document.addEventListener('visibilitychange',()=>{
 if(localCatalogHost)return;
 if(document.visibilityState==='hidden'){
  cancelLiveCheckpoint();return;
 }
 if(liveGateReason==='changed')return;
 // A hidden failed initial boot has no live checkpoint yet. Restart it
 // when visible; an explicit daily-quota cooldown delays only automatic work.
 if(!studioLiveReady){
  if(startupOverlay.dataset.state==='error'&&!startupRunning){
   if(quotaCooldown()>0)scheduleOnlineRetry();
   else void startStudio();
  }
  return;
 }
 if(quotaCooldown()>0){
  if(liveGateReason==='offline')scheduleOnlineRetry();
 }else void checkLiveConnection();
});
let startupAttempt=0,startupRunning=false,startupQueuedLive=false;
async function startStudio({archive=false}={}){
 // Browser online events, manual retries and backoff may occur together.
 // Only one attempted startup may own the globally installed catalog, hero
 // draft and authorial overrides. A later click cannot race an in-flight boot.
 if(startupRunning)return;
 startupRunning=true;
 const attempt=++startupAttempt;
 // Protect the entire sequential startup from a hung source, JSON adapter,
 // optional copy load or Wiki bootstrap. The fail-closed error exposes Retry.
 const bootSignal=AbortSignal.timeout(105000);
 const overridesController=new AbortController();
 const overridesSignal=AbortSignal.any([bootSignal,overridesController.signal]);
 const untilStartup=work=>window.PandoraStudioOnlineGate.untilAbort(work,bootSignal);
 const draftOwner=libraryScopeId(),originalDraft=structuredClone(state);
 startupMessage(
  archive?'Открываем сохранённую копию игры…':'Загружаем игровые данные…',
  archive?'Opening saved game data…':'Loading game data…');
 try{
  // Start the optional, read-only editorial fetch alongside the required live
  // catalog request. Never wait for it after the game-data gate has opened.
  // On a disabled/missing/corrupt snapshot, loadPinned resolves false and the
  // existing source text + owner CAS remains unchanged.
  const editorialSignal=AbortSignal.any([bootSignal,AbortSignal.timeout(6000)]);
  const editorialReady=archive||typeof window.PandoraEditorialDefaults?.loadPinned!=='function'?
   Promise.resolve(false):
   window.PandoraStudioOnlineGate.untilAbort(()=>
    window.PandoraEditorialDefaults.loadPinned(EDITORIAL_DEFAULTS_PIN,{
     endpoint:API+'/api/editorial-defaults',signal:editorialSignal
    }),editorialSignal).catch(()=>false);
  // This validated same-origin, read-only identity mapping does not depend
  // on the D1 game-data payload. Fetch it concurrently with the mandatory
  // catalog instead of adding a serial request to the first-paint path.
  // Handle rejection immediately to avoid an unhandled Promise while the
  // catalog is still downloading; it remains a hard startup requirement.
  const skillLabelsPending=untilStartup(()=>ensureSkillLabelsReady())
   .then(()=>({ok:true}),error=>({ok:false,error}));
  // Start the read now but keep its result private to this attempt. Even
  // a fast rejection is handled immediately while the catalog is in flight.
  const overridesPending=archive?null:readStartupOverrides(overridesSignal)
   .then(values=>({ok:true,values}),error=>({ok:false,error}));
  const loaded=await untilStartup(()=>loadCatalog({archive,commit:false,signal:bootSignal}));
  if(attempt!==startupAttempt||!loaded)return;
  startupMessage('Проверяем игровые данные и переводы…','Validating game data and translations…');
  const skillLabelsOutcome=await untilStartup(()=>skillLabelsPending);
  if(!skillLabelsOutcome.ok)throw skillLabelsOutcome.error;
  // Install only a completely SHA-verified, explicitly pinned snapshot BEFORE
  // applying owner overrides or the final locale/render pass.
  await untilStartup(()=>editorialReady);
  if(!archive){
   const outcome=await untilStartup(()=>overridesPending);
   if(!outcome.ok)throw outcome.error;
   installStartupOverrides(outcome.values);
  }
  if(attempt!==startupAttempt)return;
  if(activeTab==='wiki')await untilStartup(()=>loadWiki());
  if(attempt!==startupAttempt)return;
  // A publication can happen between the character catalog and the later
  // override/Wiki requests. Recheck their exact live state before unlocking
  // the public editor, not only during subsequent reconnects.
  if(!archive){
   const confirmed=await untilStartup(()=>window.PandoraStudioOnlineGate.inspect({
    api:API,fetcher:window.PandoraStudioLiveRead.get,expectedSnapshot:activeCatalogSnapshot,
    expectedOverrides:override,expectedCounts:catalogSource?.meta?.counts,
    signal:AbortSignal.any([bootSignal,AbortSignal.timeout(30000)])
   }));
   if(confirmed.status!=='ready')throw Error('Game data changed during startup');
  }
  if(attempt!==startupAttempt)return;
  // Only a fully verified boot may commit catalog migrations to local storage.
  // A healthy D1 response is not enough to unlock an unsaved local character.
  applyGameLocale({persistReconciled:false});
  refreshVisibleWikiLabels();
  const draftSaved=persist(),librarySaved=persistBuilds();
  studioLiveReady=!archive;
  clearOnlineRetry();
  liveGateReason=null;
  document.body.classList.remove('studio-live-blocked');
  if(studioLiveReady&&(!draftSaved||!librarySaved)){
   // Keep the in-memory hero, do not issue a D1 write, and allow an explicit
   // retry of local persistence without reloading the verified catalog.
   showLiveGate('storage',{saved:false});
  }else startupDone();
  // Existing account sessions may have failed the library GET during the
  // initial offline boot. A verified startup must restore them automatically.
  if(studioLiveReady&&!liveGateReason)resumeCloudLibrary({force:true});
  // Locale prefetch is intentionally nonblocking for RU. A future EN switch
  // waits for this exact D1-snapshot translation before exposing EN UI.
  if(lang==='ru'&&!archive){
   const warm=()=>{if(lang==='ru'&&!catalogArchived)
    void ensureEnglishCatalog().catch(e=>console.info('EN prefetch deferred',e.message))};
   if(typeof requestIdleCallback==='function')requestIdleCallback(warm,{timeout:5000});
   else setTimeout(warm,350);
  }
 }catch(error){
  if(attempt===startupAttempt){
   // Invalidate any late source completion before presenting Retry.
   if(bootSignal.aborted){catalogLoadVersion++;wikiLoadController?.abort()}
   // A failed D1 attempt must not leave tentative equipment or skill changes
   // in memory, even when the next retry uses a different catalog snapshot.
   if(libraryScopeId()===draftOwner)state=originalDraft;
   startupError(error);
  }
 }finally{
  // Stop the independent read when this attempt ends, including early
  // catalog/skill-label failure. A queued retry owns a fresh controller.
  overridesController.abort();
  startupRunning=false;
  // A retry requested while local fixture or an earlier live request was
  // loading must not be lost. Run exactly one deferred request, serialized.
  if(startupQueuedLive){
   startupQueuedLive=false;
   void startStudio();
  }
 }
}
$('startupRetry').onclick=()=>{
 // Missing required JavaScript cannot be repaired by retrying D1.
 if(startupOverlay.dataset.bootAssetError==='1'){window.location.reload();return}
 if(liveGateReason==='changed'){reloadVerifiedCatalog();return}
 if(liveGateReason==='storage'){leaveLiveGate();return}
 if(liveGateReason==='offline'){void checkLiveConnection({force:true});return}
 // An explicit Retry always requests D1, including local Chromium fixtures
 // that initially boot from bundled development data. No user-facing path
 // opens the archive on a published hostname. Do not drop a click just
 // because an earlier (possibly local) startup is still finishing.
 if(startupRunning){startupQueuedLive=true;return}
 void startStudio();
};
// Local fixture mode is never exposed as a player-facing fallback.
// A failed prerequisite script leaves the static fail-closed page intact.
if(startupOverlay.dataset.bootAssetError!=='1')
 void startStudio({archive:localCatalogHost});
void window.PandoraAccountUI.init({
 baseUrl:API,
 onCopyReady:bindAccountCopyEditors,
 onLogin:({register})=>{
  // Header login, like the build-gate login, must preserve an unsaved guest
  // hero before the account owner switch replaces the visible draft.
  if(tabOwnerScope?.startsWith('guest:')&&unsavedBuild())
   pendingGuestDraft={snapshot:structuredClone(state),owner:tabOwnerScope};
  // Registration and existing login never import old guest saved builds.
  // Preserve the working character *separately* via pendingGuestDraft.
  activateLibraryScope();
  libraryChangeId++;
  reportCloudStatus('Подключаем облачную библиотеку…');
  // A public account login must not start cloud reconciliation behind an
  // unverified game-data gate. Startup/reconnect already retries it safely.
  if(localCatalogHost||studioLiveReady&&!liveGateReason)void loadCloudBuilds();
  if(activeTab==='builds')renderDetails();
  finishBuildAccountEntry();
 },
 onRecoveryAcknowledged:finishBuildAccountEntry,
 onLogout:()=>{
  sharedHashRequestId++;
  returnToBuildsAfterAuth=false;pendingGuestDraft=null;
  // Restore the previous guest's own saves and draft, not a different account's.
  activateLibraryScope();
  libraryChangeId++;
  reportCloudStatus('Войдите, чтобы открыть библиотеку билдов');
  if(activeTab==='builds')renderDetails();
 },
 onGuest:()=>{reportCloudStatus('Войдите, чтобы открыть библиотеку билдов');
  if(activeTab==='builds')renderDetails()}
}).catch(error=>{console.warn('Account UI unavailable',error)});
// Return to a saved library after network loss; an unsaved draft is never uploaded.
let lastCloudReconnect=0;
function resumeCloudLibrary({force=false}={}){
 // An account's builds may exist exclusively in D1 even when the local cache is empty.
 // Do not reconnect cloud operations before the published D1 checkpoint
 // confirms that this page is safe to use again.
 if(!localCatalogHost&&(!studioLiveReady||liveGateReason))return;
 if(!window.PandoraAccountUI?.isLoggedIn())return;
 if(!force&&Date.now()-lastCloudReconnect<20000)return;
 lastCloudReconnect=Date.now();
 void loadCloudBuilds();
}
// Local development keeps its existing account-library reconnection smoke.
// Published pages reconnect only after the live D1 checkpoint succeeds.
window.addEventListener('online',()=>{
 if(localCatalogHost)resumeCloudLibrary();
});
document.addEventListener('visibilitychange',()=>{
 if(localCatalogHost&&document.visibilityState==='visible'&&navigator.onLine)
  resumeCloudLibrary();
});
// Main attributes, item effects and formula tables come from the SAME
// published D1 snapshot as equipment. No local table can overwrite it later.
restoreWikiHash();
restoreSharedHash();
if(bootView.open&&bootView.tab!=='wiki'&&!String(location.hash).startsWith('#wiki/')){
 showWorkbench();$('detailContent').scrollTop=Math.max(0,Number(bootView.inner)||0)
}
if(bootView.slotOpen&&!bootView.open){stageSlotPickerOpen=true;renderSlotRails();renderStagePicker()}
requestAnimationFrame(()=>window.scrollTo({top:Math.max(0,Number(bootView.page)||0),behavior:'instant'}));
// Same-document shared-build links are handled by the unified hashchange
// listener above, alongside wiki links. Do not add a second fetch listener.
window.addEventListener('pagehide',saveView);
document.addEventListener('pandora:before-update',saveView);
document.addEventListener('scroll',saveView,{passive:true});
$('skillBranches').addEventListener('scroll',saveView,{passive:true});
$('detailContent').addEventListener('scroll',saveView,{passive:true});
window.addEventListener('popstate',event=>{
 cancelWikiPositionRestore();
 if(location.hash.startsWith('#wiki/')){
  const match=location.hash.match(/^#wiki\/(item|monster|map|npc|chest|skill|soul|instance|honor)\/([0-9]{1,15}|astir-(?:union|empire|kingdom)|astir-npc-(?:union|empire|kingdom)-[a-z0-9-]{1,32}|war-[a-z][a-z0-9-]{0,35})(?:\/([0-9]{1,15}))?$/);
  if(!match)return;
  const same=activeTab==='wiki'&&!wikiHomeOpen&&wikiSelection.type===match[1]&&
   typeof wikiRenderSelected==='function'&&wikiRenderedRoot?.isConnected&&wikiIndex;
  const filtersChanged=restoreWikiFilters(event.state,match[1],match[2]);
  wikiHomeOpen=false;wikiCatalogOrigin=validWikiCatalogOrigin(event.state?.psWikiCatalog);
  wikiSelection={type:match[1],id:match[2],highlight:match[3]||null};
  activeTab='wiki';
  for(const btn of document.querySelectorAll('[data-tab]'))
   btn.classList.toggle('active',btn.dataset.tab==='wiki');
  if(same&&!filtersChanged)wikiRenderSelected();else renderDetails();
  if(!$('detailPanel')?.classList.contains('is-open'))showWorkbench();
  restoreWikiPosition(event.state);
  saveView();
 }else if(event.state?.psWikiHome&&!location.hash){
  resetWikiHome();activeTab='wiki';
  for(const btn of document.querySelectorAll('[data-tab]'))
   btn.classList.toggle('active',btn.dataset.tab==='wiki');
  renderDetails();
  if(!$('detailPanel')?.classList.contains('is-open'))showWorkbench();
  saveView();
 }else if(event.state?.psWikiList&&!location.hash){
  const chapter=event.state.psWikiList;
  if(!['item','monster','map','npc','chest','skill','soul','instance','honor'].includes(chapter.type))return;
  activeTab='wiki';wikiSelection={type:chapter.type,id:null,highlight:null};
  wikiCatalogOrigin=null;wikiHomeOpen=false;
  wikiSearch=typeof chapter.search==='string'?chapter.search:'';
  wikiShown=Number.isInteger(chapter.shown)&&chapter.shown>=100?chapter.shown:100;
  if(chapter.type==='item'&&typeof chapter.itemType==='string')
   wikiItemType=chapter.itemType;
  if(chapter.type==='skill'&&Object.hasOwn(window.PandoraWikiSkillFilters.names,
   chapter.skillFilter||''))wikiSkillFilter=chapter.skillFilter;
  restoreWikiFilters({psWikiPosition:{...chapter,chapter:chapter.type,id:null}},chapter.type,null);
  restoreWikiFilters(event.state,chapter.type,null);
  for(const btn of document.querySelectorAll('[data-tab]'))
   btn.classList.toggle('active',btn.dataset.tab==='wiki');
  renderDetails();
  if(!$('detailPanel')?.classList.contains('is-open'))showWorkbench();
  restoreWikiPosition(event.state);
  saveView();
 }else if(activeTab==='wiki'&&!location.hash.startsWith('#b/')){
  // The previous history entry has no wiki hash. Restore its original view.
  const previous=event.state?.psWikiReturn;
  if(previous?.open&&['wiki','builds','character'].includes(previous.tab)){
   activeTab=previous.tab;
   if(previous.tab==='wiki'){
    wikiHomeOpen=previous.home===true;
    wikiCatalogOrigin=validWikiCatalogOrigin(event.state?.psWikiCatalog);
    if(previous.selection)wikiSelection={...previous.selection};
    wikiSearch=typeof previous.search==='string'?previous.search:'';
    wikiShown=Number.isInteger(previous.shown)&&previous.shown>=100?previous.shown:100;
    if(previous.selection?.type==='item'&&
     typeof event.state?.psWikiPosition?.itemType==='string')
     wikiItemType=event.state.psWikiPosition.itemType;
    if(previous.selection?.type==='skill'&&
     Object.hasOwn(window.PandoraWikiSkillFilters.names,
      previous.skillFilter||''))wikiSkillFilter=previous.skillFilter;
    restoreWikiFilters(event.state,wikiSelection.type,wikiSelection.id);
   }
   for(const btn of document.querySelectorAll('[data-tab]'))
    btn.classList.toggle('active',btn.dataset.tab===activeTab);
   renderDetails();
   if(!$('detailPanel')?.classList.contains('is-open'))showWorkbench();
   restoreWikiPosition(event.state);
   saveView();
  }else closeWorkbench();
 }
});
