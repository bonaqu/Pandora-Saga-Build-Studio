import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const host={};
for(const name of ['pandora-studio-astir-locations.js','pandora-studio-wiki-owner-data.js',
 'pandora-studio-encyclopedia-data.js'])runInNewContext(read(name),{window:host});
const model=host.PandoraWikiData,clean=value=>JSON.parse(JSON.stringify(value));
const data=Object.fromEntries(['items','skills','souls','maps','monsters','drops',
 'instances','trades','chests','tables'].map(name=>[name,JSON.parse(read('data/os/'+name+'.json'))]));
const index=model.build(data);
const matches=(type,id,filter)=>model.matchesCatalogFacet(type,index.catalogFacet(type,id),filter);

test('catalog summaries use real equipment fields, residents and listed monster levels',()=>{
 assert.deepEqual(clean(index.catalogFacet('item','1')),
  {level:40,mainStat:{key:'attack',value:48},soulSlots:1});
 assert.deepEqual(clean(index.catalogFacet('map','2001001')),
  {monsterCount:31,npcCount:1,minLevel:1,maxLevel:38,kind:null});
 assert.equal(matches('monster','51103',{location:'map:2001001',loot:'yes'}),true);
 assert.deepEqual(clean(index.catalogFacet('map','1001004')),
  {monsterCount:0,npcCount:10,minLevel:null,maxLevel:null,kind:'astir-district'});
 assert.deepEqual(clean(index.catalogFacet('instance','20030040')),
  {monsterCount:1,npcCount:0,minLevel:12,maxLevel:12,kind:'quest'});
});

test('monster filters combine source level, exact map or scenario and actual loot',()=>{
 assert.equal(matches('monster','11101',{minLevel:'10',maxLevel:'10',location:'map:2001001',loot:'yes'}),true);
 assert.equal(matches('monster','11101',{minLevel:'11'}),false);
 assert.equal(matches('monster','11101',{location:'instance:20030040'}),false);
 assert.equal(matches('monster','97007',{location:'instance:20030040'}),true);
 assert.equal(matches('monster','600',{loot:'yes'}),false);
 assert.equal(matches('monster','600',{}),true,'Missing drop/spawn data remains in the broad list');
});

test('NPC purposes and map choices follow confirmed service or trade relations',()=>{
 const claris=index.catalogFacet('npc','astir-npc-kingdom-claris');
 assert.deepEqual(clean(claris),{locations:[{type:'map',id:'astir-kingdom'}],purposes:['chest']});
 assert.equal(matches('npc','astir-npc-kingdom-claris',{location:'map:astir-kingdom',purpose:'chest'}),true);
 assert.equal(matches('npc','astir-npc-kingdom-claris',{location:'map:1003001'}),false,
  'Kingdom nation must never stand in for the Astir Kingdom district');
 assert.equal(index.catalogFacet('npc','522'),null,'Do not synthesize the absent source chest-master NPC');
 const alice=Object.keys(data.trades.npcs).find(id=>data.trades.npcs[id].name==='Мастер арены Алиса');
 assert.equal(matches('npc',alice,{purpose:'trade',location:'map:1001004'}),true);
});

test('chest filters reuse verified reward families, not misleading TOY class placeholders',()=>{
 assert.equal(data.items['51020'].classes.WARRIOR,1,'Retain the unmodified source vector');
 assert.deepEqual(clean(index.catalogFacet('chest','51020')),
  {classes:['ACOLYTE'],rewardLevel:10,sources:['level','chest']});
 assert.equal(matches('chest','51020',{class:'ACOLYTE',level:'10',source:'level'}),true);
 assert.equal(matches('chest','51020',{class:'WARRIOR'}),false);
 assert.equal(matches('chest','52001',{}),true);
 assert.equal(matches('chest','52001',{class:'WARRIOR'}),false);
 assert.equal(matches('chest','52001',{source:'npc'}),false,
  'An NPC opening method must not imply the chest is obtained in NPC exchange');
});

test('skill class, branch and activation filters preserve exact source versions and unknowns',()=>{
 assert.equal(matches('skill','100000501',{class:'WARRIOR',branch:'martial',kind:'active'}),true);
 assert.equal(matches('skill','100000501',{class:'MAGE'}),false);
 assert.equal(matches('skill','100000501',{kind:'passive'}),false);
 const custom=model.build({skills:{1:{id:1,name:'Unknown'},2:{id:2,name:'Passive',skillType:'PASSIVE'},
  3:{id:3,name:'Future type',skillType:'NEW_TYPE'}}});
 for(const id of ['1','3']){
  const facet=custom.catalogFacet('skill',id);
  assert.equal(model.matchesCatalogFacet('skill',facet,{}),true);
  assert.equal(model.matchesCatalogFacet('skill',facet,{kind:'active'}),false);
 }
 assert.equal(model.matchesCatalogFacet('skill',custom.catalogFacet('skill','2'),{kind:'passive'}),true);
});

test('soul filters use explicit slots and effect families without inventing unknown classifications',()=>{
 assert.equal(matches('soul','101000',{slot:'weapon',effect:'attack'}),true);
 assert.equal(matches('soul','101000',{slot:'head'}),false);
 assert.equal(matches('soul','101014',{effect:'attack'}),true,'A negative attack modifier is still an attack effect');
 assert.deepEqual(clean(model.soulEffectCategories({effects:[{func:'EP_NEW_UNRESOLVED'}]})),[]);
 const facet={slots:[],effects:[]};
 assert.equal(model.matchesCatalogFacet('soul',facet,{}),true);
 assert.equal(model.matchesCatalogFacet('soul',facet,{effect:'attack'}),false);
});

test('effective owner edits and subsequent snapshots refresh facets without changing upstream records',()=>{
 const base={items:{1:{id:1,name:'Item'}},monsters:{10:{id:10,name:'Monster',level:4}},
  maps:{100:{name:'First',mobs:[10]},200:{name:'Second',mobs:[]}},
  trades:{npcs:{7:{name:'NPC',maps:[100]}},trades:[],mapNames:{}},
  souls:{50:{id:50,name:'Soul',slots:['weapon'],effects:[{func:'EP_TOHIT_CONST',a:8}]}},
  skills:{77:{id:77,name:'Skill',classes:{WARRIOR:1},branch:'martial',skillType:'ENEMY'}},
  drops:{10:{d:[],s:[]}},instances:[]};
 const original=JSON.stringify(base),before=model.build(base);
 const effective=host.PandoraWikiOwnerData.apply(base,{
  'wikiedit.monster.10':JSON.stringify({level:35}),
  'spawnedit.10':JSON.stringify([{type:'map',id:'200'}]),
  'wikiedit.npc.7':JSON.stringify({maps:[200],service:'Чистка экипировки'}),
  'wikiedit.soul.50':JSON.stringify({slots:['head']}),
  'wikiedit.skill.77':JSON.stringify({classes:{MAGE:1}}),
  'dropedit.10':JSON.stringify({d:[{i:1,p:10}],s:[]})
 });
 const after=model.build(effective);
 assert.equal(after.catalogFacet('monster','10').level,35);
 assert.equal(after.catalogFacet('monster','10').locations[0].id,'200');
 assert.equal(after.catalogFacet('monster','10').lootCount,1);
 assert.equal(after.catalogFacet('map','100').monsterCount,0);
 assert.equal(after.catalogFacet('map','200').maxLevel,35);
 assert.deepEqual(clean(after.catalogFacet('npc','7').purposes),['service']);
 assert.equal(after.catalogFacet('npc','7').locations[0].id,'200');
 assert.deepEqual(clean(after.catalogFacet('soul','50').slots),['head']);
 assert.deepEqual(clean(after.catalogFacet('skill','77').classes),['MAGE']);
 assert.equal(before.catalogFacet('monster','10').level,4);
 assert.equal(JSON.stringify(base),original);
 // Direct record reads also avoid a static-identity-only facet cache.
 effective.monsters['10'].level=42;
 assert.equal(after.catalogFacet('monster','10').level,42);
 const replacement=model.build({...base,monsters:{10:{id:10,name:'Monster',level:70}}});
 assert.equal(replacement.catalogFacet('map','100').minLevel,70);
});

test('filter history payload is a normalized detached object and cannot introduce extra fields',()=>{
 const input={monster:{minLevel:'010',maxLevel:'-1',location:'map:astir-kingdom',loot:'yes',extra:'bad'},
  soul:{slot:'weapon',effect:'attack'},item:{minLevel:'20'}};
 const state=model.normalizeCatalogFilters(input);
 assert.equal(state.monster.minLevel,'10');assert.equal(state.monster.maxLevel,'');
 assert.equal(state.monster.location,'map:astir-kingdom');
 assert.equal(Object.hasOwn(state.monster,'extra'),false);
 assert.equal(Object.hasOwn(state,'item'),false,'Unapproved equipment-level filters are absent');
 state.monster.minLevel='30';assert.equal(input.monster.minLevel,'010');
 assert.deepEqual(clean(model.normalizeCatalogFilters(null)),clean(model.normalizeCatalogFilters({})));
});
