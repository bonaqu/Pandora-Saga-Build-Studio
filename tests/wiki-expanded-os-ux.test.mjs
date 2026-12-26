import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const items=JSON.parse(read('data/os/items.json'));
const chests=JSON.parse(read('data/os/chests.json'));
const souls=JSON.parse(read('data/os/souls.json'));

test('level reward chest cards show singular base class labels in RU/EN',()=>{
 const app=read('pandora-studio-app.js');
 const start=app.indexOf(" const rewardLabels=lang==='en'?");
 const end=app.indexOf('\n const appendAcquisitionEditor=',start);
 assert.ok(start>=0&&end>start,'Reward card renderer exists');
 const build=Function('lang','wikiIndex','detail','h','wt',
  app.slice(start,end)+'\nreturn appendRewardChestInfo');
 const names={
  warrior:['Воин','Warrior'],scout:['Следопыт','Scout'],
  acolyte:['Адепт','Acolyte'],mage:['Маг','Mage']
 };
 for(const [family,translations] of Object.entries(names)){
  for(const [index,lang] of ['ru','en'].entries()){
   const children=[];
   const h=(tag,props,inner=[])=>({tag,...props,children:inner});
   const appendRewardChestInfo=build(lang,
    {rewardChest:()=>({level:40,family})},
    {append:node=>children.push(node)},h,
    (ru,en)=>lang==='en'?en:ru);
   assert.equal(appendRewardChestInfo('id'),true);
   const details=children[0].children[1].children;
   assert.deepEqual(details.map(node=>node.text),[
    lang==='en'?'Reward for reaching level':'Награда за достижение уровня',
    lang==='en'?'Level 40':'Уровень 40',
    (lang==='en'?'Class: ':'Класс: ')+translations[index]
   ]);
  }
 }
 const nodes=[];
 const h=(tag,props,children=[])=>({tag,...props,children});
 build('ru',{rewardChest:()=>({level:40,family:'unverified'})},
  {append:node=>nodes.push(node)},h,(ru)=>ru)('id');
 assert.equal(nodes[0].children[1].children.length,2,
  'Unexpected source identifiers must not appear as class names');
});

test('every available OS chest has a canonical item image identity',()=>{
 assert.equal(chests.boxes.length,chestTotals.boxes);
 for(const chest of chests.boxes)
  assert.ok(items[chest.i]?.icon,'Missing real OS item icon for chest '+chest.i);
});

test('every live OS soul shares a source-backed item sprite identity',()=>{
 assert.equal(Object.keys(souls).length,115);
 for(const [id,soul] of Object.entries(souls))
  assert.ok(items[id]?.icon||soul.icon,'Missing icon identity for soul '+id);
});

test('wiki resolves chests by item ID and soul portraits through item icon catalog',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/type==='chest'\?wikiData\.items\?\.\[id\]/);
 assert.match(app,/itemIcon\(wikiData\.items\?\.\[id\]\|\|row,'items'\)/);
 assert.match(app,/type==='item'\|\|type==='chest'\|\|type==='soul'/);
 assert.match(app,/const wikiImage=/);
});

test('soul icon resolution uses local canonical sprites and rejects remote owner overrides',()=>{
 const app=read('pandora-studio-app.js');
 const localStart=app.indexOf('function localArtwork(value){');
 const localEnd=app.indexOf('function skillIcon(',localStart);
 assert.ok(localStart>=0&&localEnd>localStart);
 const localArtwork=Function(app.slice(localStart,localEnd)+'\nreturn localArtwork;')();
 const start=app.indexOf('function itemIcon('),end=app.indexOf('\nfunction branchCap',start);
 assert.ok(start>=0&&end>start);
 const factory=Function('override','iconManifest','unavailableIconIds',
  'localArtwork',app.slice(start,end)+'\nreturn itemIcon');
 const icons={icons:{souls:{I_101000_00:'assets/souls/icons/I_101000_00.webp'}}};
 const item={id:101000,kind:'SOUL',icon:'I_101000_00'};
 const normal=factory({},icons,new Set(),localArtwork);
 assert.equal(normal(item,'souls'),'assets/souls/icons/I_101000_00.webp');
 const custom='assets/items/icons/I_101000_00.webp';
 assert.equal(factory({'visual.soul.101000':custom},icons,new Set(),
  localArtwork)(item,'souls'),custom);
 const remote='https://pandorasaga-os.com/icons/items/I_101000_00.webp';
 assert.equal(factory({'visual.soul.101000':remote},icons,new Set(),
  localArtwork)(item,'souls'),'assets/souls/icons/I_101000_00.webp',
  'old external D1 overrides must be ignored even if a local original exists');
});

test('NPC recipes, monster details and locations are searchable game data',()=>{
 const app=read('pandora-studio-app.js'),styles=read('pandora-studio-theme.css');
 assert.match(app,/const filterRecipes=/);
 assert.match(app,/wiki-trade-cost/);
 assert.match(app,/wiki-map-monsters/);
 assert.match(app,/const monsterStats=/);
 assert.match(styles,/\.wiki-trade-card/);
});

test('wiki item and skill details expose source fields, class names, and progressive source lists',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/rec\.PEN/);
 assert.match(app,/rec\.atkspeed/);
 assert.match(app,/rec\.twoHanded===true/);
 assert.match(app,/const classLabel=id=>/);
 assert.match(app,/rec\.cast/);
 assert.match(app,/rec\.cooldown/);
 assert.match(app,/rec\.range/);
 assert.match(app,/wikiSourceShown\+=80;/);
 assert.match(app,/wikiUsageShown\+=80;/);
 assert.match(app,/wikiIndex\.records\('map'\)/);
 assert.match(app,/const records=wikiIndex\.records\(type\)/);
 assert.match(app,/matchesWords\(card\.searchText,recipeSearch\.value\)/);
 assert.match(app,/moreSources\(found\)/);
 assert.match(app,/moreSources\(usedIn,'usage'\)/);
 assert.match(app,/\(trade\.mats\|\|\[\]\)\.map/);
});
test('wiki imagery uses canonical item/skill icons and neutral glyphs for image-less locations',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css'),book=read('pandora-studio-equipment-ui.js');
 assert.match(app,/const wikiGlyphs=/);
 assert.match(app,/class:'wiki-list-glyph'/);
 assert.match(app,/class:cls.includes\('wiki-list-icon'\)/);
 assert.match(app,/PandoraItemPresentation.slotLabel\(slot,lang\)/);
 assert.match(app,/class:'wiki-category-symbol'/);
 assert.match(css,/\.wiki-list-glyph/);
 assert.match(book,/presenter\?\.description\(record\.desc,descriptionContext\)/);
 assert.match(book,/presenter\?\.description\(soul\.desc\)/);
 assert.match(app,/PandoraItemPresentation\.descriptionSegments\(\s*text,lookup,lang,description\._itemDescriptionContext\)/);
});
test('wiki shows localized game class names and consistent source labels',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/PandoraItemPresentation\.kind\(rec,lang\)/);
 assert.match(app,/for\(const key of keys\)/);
 assert.match(app,/const name=classLabel\(key\)/);
 assert.match(app,/const monsterStats=/);
 assert.match(app,/Monster resistances|Resistances/);
 assert.match(app,/const currencies=\[\['gold',trade\.gold,'gold'\]/);
 assert.match(app,/chip\.append\(npcTradeBind\(h\('span'\),name,'text',': '\)\)/);
 assert.match(app,/ownerInterfaceEditor\(\s*'wiki\.npc\.trade',wikiNpcTradeRows/);
 assert.doesNotMatch(app,/id\.replaceAll\('_',' '\)/);
 // D1-snapshot fail-closed behavior belongs to the startup and loader tests,
 // not to the independent Encyclopedia label/UX assertions.
});
test('encyclopedia CSS has one canonical image size, descriptions and monster grid',()=>{
 const css=read('pandora-studio-theme.css');
 for(const selector of [/^\.wiki-list-icon\s*\{/gm,/^\.wiki-monster-stats\s*\{/gm,
  /^\.wiki-description\s*\{/gm]){
  assert.equal([...css.matchAll(selector)].length,1,'Duplicate encyclopedia CSS selector');
 }
 assert.match(css,/\.wiki-list-icon\{width:34px/);
 assert.match(css,/\.wiki-description\{white-space:pre-wrap;overflow-wrap:anywhere/);
});
test('EN encyclopedia uses authoritative NPC/chest/settlement names, and chest descriptions from item source',()=>{
 const app=read('pandora-studio-app.js'),wiki=read('pandora-studio-encyclopedia-data.js'),en=JSON.parse(read('data/os/strings.en.json'));
 assert.ok(en.tradeNpcs?.['53']?.n);
 assert.ok(en.tradeMaps?.['1001004']?.n);
 assert.ok(en.items?.['51003']?.d);
 assert.match(app,/officialEnglish\?\.tradeMaps\?\.\[id\]/);
 assert.match(app,/type==='chest'\?wikiData\.items\?\.\[id\]/);
 assert.match(app,/type==='item'\|\|type==='chest'\?'items'/);
 assert.match(app,/const described=type==='chest'\?wikiData\.items\?\.\[id\]:rec/);
 assert.match(wiki,/const entries=\{\},terms=\{\},aliases=\{\},variants=\{\}/);
});
test('encyclopedia equipment owns catalog filters and coherent grid/list views',()=>{
 const html=read('index.html'),app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
 assert.doesNotMatch(html,/<nav id="nav">[^<]*<button data-tab="equipment"/);
 assert.doesNotMatch(html,/<nav id="dockTabs"[^>]*>\s*<button[^>]*data-tab="character"/);
 assert.match(html,/data-tab="wiki" data-i18n="wiki">📜 Энциклопедия/);
 assert.match(app,/kind==='equipment'\?slotKeys\.includes\(item\.slot\)/);
 assert.match(app,/class:'wiki-equipment-type'/);
 assert.match(app,/wiki-gear-grid/);
 assert.match(css,/\.wiki-list\.wiki-gear-grid/);
 assert.doesNotMatch(app,/function renderEquipment\(/);
});
test('every encyclopedia chapter supports the same list/grid switch and clean chest source links',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
 const fragment=app.slice(app.indexOf('function renderWiki(root)'),app.indexOf('function renderProfile(root)'));
 const view=fragment.indexOf("const view=h('div',{class:'wiki-equipment-view'");
 const itemOnly=fragment.indexOf("if(wikiSelection.type==='item')");
 assert.ok(view>itemOnly);
 assert.match(fragment,/controls\.append\(categories,browserToolbar\)/);
 assert.match(fragment,/browserToolbar\.append\(view\)/);
 assert.match(fragment,/browse\.classList\.toggle\('wiki-gear-grid',wikiItemLayout==='grid'\)/);
 assert.match(fragment,/link\(dataName\('chest',row\.id\),'chest'/);
 assert.doesNotMatch(fragment,/wt\(' · группа '/);
 assert.match(css,/\.wiki-list\.wiki-gear-grid/);
});
test('removed equipment catalog has no duplicate CSS components or unused tabs',()=>{
 const css=read('pandora-studio-theme.css'),html=read('index.html');
 for(const old of ['.equipment-catalog-head{','.gear-list.inventory-grid{',
  '.item-inspector-pin{','.gear-list.soul-catalog{']){
  assert.ok(!css.includes(old),'obsolete stylesheet rule: '+old);
 }
 assert.ok(!html.includes('data-tab="equipment"'));
 assert.match(css,/\.wiki-equipment-toolbar\{/);
 assert.match(css,/\.wiki-gear-grid\{/);
});
test('game encyclopedia explains race/sex restrictions without exposing technical IDs',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css'),hover=read('pandora-studio-equipment-ui.js');
 assert.match(app,/PandoraUIPlanner\.outfitWearers\(rec,lang\)/);
 assert.match(app,/class:'wiki-item-wearers'/);
 assert.match(css,/\.wiki-item-wearers\{/);
 assert.match(hover,/PandoraUIPlanner\?\.outfitWearers\?\.\(record,locale\)/);
});
test('equipment chapter filters current class, race, sex and level without redundant future filter',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/wikiItemEligibility='all'/);
 assert.match(app,/class:'wiki-eligibility-filter'/);
 assert.doesNotMatch(app,/Подходит до 55 уровня|Compatible by level 55/);
 assert.match(app,/Можно надеть сейчас/);
 assert.match(app,/const heroCompatible=\(rec,level\)=>/);
 assert.match(app,/PandoraUIPlanner\.raceCompatible\(rec,state\.race,state\.gender\)/);
 assert.match(app,/nameCache\.set\(key,value\)/);
});
test('item and soul sources use one translated renderer and independent pagination counters',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/const sourceEntry=\(row,itemId\)=>/);
 assert.equal((app.match(/appendSourceFlow\(found,id\)/g)||[]).length,2);
 assert.match(app,/class:'wiki-source-flow'/);
 assert.match(app,/class:'wiki-source-token'/);
 assert.match(app,/const shown=group==='usage'\?wikiUsageShown:wikiSourceShown/);
 assert.match(app,/if\(group==='usage'\)wikiUsageShown\+=80/);
 assert.match(app,/for\(const trade of usedIn\.slice\(0,wikiUsageShown\)\)/);
 assert.match(app,/dataName\('map',loc\.id\)/);
 assert.match(app,/No acquisition sources listed/);
});
test('English encyclopedia indexes official names only and never reveals raw class codes',()=>{
 const app=read('pandora-studio-app.js'),english=JSON.parse(read('data/os/strings.en.json'));
 assert.ok(english.classes?.WARRIOR?.n);
 assert.equal(typeof english.branches?.slash,'string');
 assert.match(app,/const searchTerms=\(type,id\)=>/);
 assert.match(app,/translated\?\.n/);
 assert.doesNotMatch(app,/Search by name or description|Поиск по названию или описанию/);
 assert.match(app,/wikiIndex\.search\(type,wikiSearch,searchResolver,/);
 assert.match(app,/searchResolver=id=>searchTerms\(wikiSelection\.type,id\)/);
 assert.match(app,/const classLabel=id=>/);
 assert.match(app,/const branchLabel=id=>/);
 assert.doesNotMatch(app,/names\.join\(', '\)/);
});
test('nested trade and map searches use the same order-independent token matching',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/const searchWords=\(text,query\)=>/);
 assert.match(app,/const matchesWords=searchWords;/);
 assert.match(app,/matchesWords\(card\.searchText,recipeSearch\.value\)/);
 assert.match(app,/matchesWords\(row\.name,search\.value\)/);
 assert.doesNotMatch(app,/card\.searchText\.includes\(query\)/);
});
test('all-class gear stays compact while restricted classes are readable on demand',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
 assert.match(app,/const renderClassEligibility=\(keys,isItem=false,target=detail\)=>/);
 assert.match(app,/jobKeys\.every\(id=>keys\.includes\(id\)\)/);
 assert.match(app,/class:'wiki-class-all'/);
 assert.match(app,/class:'wiki-allowed-classes'/);
 assert.doesNotMatch(app,/h\('details',\{class:'wiki-allowed-classes'\}/);
 assert.match(app,/target\.append\(h\('div',\{class:'wiki-allowed-classes'\}/);
 assert.match(app,/renderClassEligibility\(Object\.keys\(rec\.classes\|\|\{\}\)/);
 assert.match(app,/renderClassEligibility\(Object\.keys\(rec\.classes\|\|\{\}\)/);
 assert.match(css,/\.wiki-class-all\{/);
 assert.match(css,/\.wiki-class-tags/);
 assert.match(app,/class:'wiki-class-tag'/);
});
test('skill requirements and chest reward groups use interactive game-style UI',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
 assert.match(app,/class:'wiki-requirement-chip'/);
 assert.doesNotMatch(app,/class:'wiki-requirement-track'/);
 assert.match(app,/Суммарное освоенное мастерство/);
 assert.match(app,/class:'wiki-prerequisite'/);
 assert.match(app,/class:'wiki-chest-group'/);
 assert.match(app,/class:'wiki-chest-options'/);
 assert.match(app,/class:'wiki-level-reward'/);
 assert.match(app,/wikiIndex\.rewardChest\(id\)/);
 assert.match(css,/\.wiki-requirement-chip/);
 assert.match(css,/\.wiki-chest-group-summary/);
 assert.match(css,/\.wiki-source-flow/);
 assert.doesNotMatch(app,/p==null\?'':' · '\+row\.p\+'% внутри группы'/);
});
test('monster loot and item-to-NPC relationships use compact accessible cards',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
 assert.match(app,/class:'wiki-loot-flow'/);
 assert.match(app,/class:'wiki-loot-chip'/);
 assert.match(app,/class:'wiki-recipe-uses'/);
 assert.match(app,/class:'wiki-recipe-use'/);
 assert.match(app,/const hasChest=Boolean\(wikiIndex\?\.records\('chest'\)\?\.\[id\]\)/);
 assert.match(app,/const dest=hasChest\?'chest':hasSoul\?'soul':'item'/);
 assert.match(css,/\.wiki-loot-flow/);
 assert.match(css,/\.wiki-recipe-uses/);
});
test('encyclopedia reuses shared equipment hover previews, exposes resistance chips and RU instance descriptions',()=>{
 const app=read('pandora-studio-app.js'),ui=read('pandora-studio-equipment-ui.js'),css=read('pandora-studio-theme.css');
 const instances=JSON.parse(read('data/os/instances.json'));
 assert.equal(instances.length,6);
 assert.ok(instances.every(x=>x.blurbRu&&x.blurbRu!==x.blurb));
 assert.match(app,/PandoraStageItemUI\?\.attachPreview\(anchor,resolved/);
 assert.match(app,/PandoraStageItemUI\?\.dismissPreview\(\)/);
 assert.match(ui,/document\.addEventListener\?\.\('pointerdown'/);
 assert.match(app,/class:'wiki-monster-resist'/);
 assert.doesNotMatch(app,/h\('details',\{class:'wiki-monster-resists'/);
 assert.match(app,/rec\.blurbRu\|\|null/);
 assert.match(css,/\.wiki-resist-glyph/);
});
test('absent OS rune has no player-facing setting or live calculation contribution',()=>{
 const calc=read('pandora-os-character-calculator.js'),app=read('pandora-studio-app.js');
 const stage=read('pandora-studio-hero-book.js'),html=read('index.html');
 assert.doesNotMatch(html,/originRuneJoEun|Руна «Чо Ын»/);
 assert.doesNotMatch(stage,/runeJoEun|Чо Ын/);
 assert.doesNotMatch(app,/originRuneJoEun/);
 assert.match(app,/rawAttributes\.runeJoEun===true/); // historical save compatibility
 assert.match(calc,/level,itemForth,\.\.\.potionContext,runeJoEun:false/);
});

test('skills expose hover preview, and book uses branded checkboxes and source-backed potions',()=>{
 const path=read('pandora-studio-hero-path.js'),book=read('pandora-studio-hero-book.js'),css=read('pandora-studio-theme.css');
 assert.match(path,/path-milestone-tooltip/);
 assert.match(path,/path-milestone-preview/);
 assert.match(path,/tabindex:'0'/);
 assert.match(book,/PandoraOSCalculator\?\.potionPreview/);
 assert.doesNotMatch(book,/stage-combat-quick/);
 assert.match(book,/function attackChapterGroups\(calc\)/);
 assert.match(css,/\.stage-book-check input\[type=checkbox\]/);
});

test('Wiki filter labels share one semantic D1 layer without modifying filter IDs or exposing editor controls to players',()=>{
 const source=read('pandora-studio-app.js');
 const start=source.indexOf(' const wikiFilterCopyRows=[];');
 const end=source.indexOf(' const catalogCopyRows=[',start);
 assert.ok(start>=0&&end>start,'The shared Wiki filter renderer must exist');
 const captured=new Map();
 const h=(tag,props)=>({tag,...props,options:[],append(node){this.options.push(node)}});
 const bindOwnerInterfaceText=(node,section,key,ru,en,attribute='text')=>{
  assert.equal(section,'wiki-ui');
  const override=key==='filterEquipmentTypeWeapon'?'Тестовое оружие':null;
  captured.set(key,{section,attribute,ru,en});
  if(attribute==='text')node.textContent=override||ru;
  else node[attribute]=override||ru;
 };
 const boot=Function('adminEditing','adminToken','h','bindOwnerInterfaceText',
  source.slice(start,end)+
  '\nreturn {addFilterOptions,addFilterName,wikiFilterCopyRows,filterCopyKey};');
 const owner=boot(true,'mock-owner',h,bindOwnerInterfaceText);
 const picker=h('select',{});
 owner.addFilterOptions(picker,'EquipmentType',[
  ['equipment','Экипировка','Equipment'],
  ['weapon','Оружие','Weapons'],
  ['shield','Щиты','Shields']
 ],'weapon');
 owner.addFilterName(picker,'filterEquipmentTypeAria','Вид предметов','Item type');
 assert.deepEqual(picker.options.map(x=>x.value),['equipment','weapon','shield']);
 assert.deepEqual(picker.options.map(x=>x.selected),[false,true,false]);
 assert.equal(picker.options[1].textContent,'Тестовое оружие');
 assert.equal(owner.filterCopyKey('WeaponElement','lightning'),'filterWeaponElementLightning');
 assert.equal(owner.wikiFilterCopyRows.length,4);
 assert.ok(owner.wikiFilterCopyRows.every(row=>row.length===5));
 assert.equal(captured.get('filterEquipmentTypeWeapon').en,'Weapons');
 const guest=boot(false,'',h,bindOwnerInterfaceText);
 guest.addFilterOptions(h('select',{}),'EquipmentType',[['weapon','Оружие','Weapons']],'weapon');
 assert.equal(guest.wikiFilterCopyRows.length,0,
  'Guests see translated options but never get an editorial control');
 assert.match(read('pandora-studio-owner-inline-ui.css'),
  /\.wiki-filter-labels-editor \.studio-owner-interface-fields/);
});
