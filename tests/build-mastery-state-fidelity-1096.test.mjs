import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
const extract=(from,to)=>{
 const start=app.indexOf(from),end=app.indexOf(to,start+from.length);
 assert.ok(start>=0&&end>start,'Use the actual app function: '+from);
 return app.slice(start,end);
};
const window={};
for(const path of ['pandora-studio-navigation.js','pandora-studio-skill-progression.js',
 'pandora-studio-level-progression.js','pandora-os-character-calculator.js',
 'pandora-studio-equipment-plan.js','pandora-studio-enchantment.js',
 'pandora-studio-remaked-buffs.js','pandora-studio-build-scope.js'])
 Function('window',read(path))(window);
const model=window.PandoraSkillProgression;
const gameTables=JSON.parse(read('data/os/tables.json'));
const catalog={classes:JSON.parse(read('data/os/classes.json')),
 skills:JSON.parse(read('data/os/skills.json')),equipment:{},souls:{}};
const branches=window.PandoraGameNavigation.groups.flatMap(group=>
 group.branches.map(id=>({id})));
const STATS=Function('return '+app.match(/const STATS=(\[[^\n]+\]);/)[1])();
const jobKeys=Function('return '+app.match(/const jobKeys=(\[[^\n]+\]);/)[1])();
const races=Array(6),slots=Array(14);
const fresh=Function('branches','STATS',extract('function fresh(){','\nlet state=')+
 '\nreturn fresh;')(branches,STATS);
const prepare=Function('window','fresh',
 extract('function prepareSavedBuildSnapshot(raw){','\nfunction switchActiveDraft(snapshot,id){')+
 '\nreturn prepareSavedBuildSnapshot;')(window,fresh);
const sanitize=Function('races','jobKeys','slots','branches','STATS','fresh','window','catalog',
 extract('function sanitizeSharedState(original){','\nasync function createShared(')+
 '\nreturn sanitizeSharedState;')(races,jobKeys,slots,branches,STATS,fresh,window,catalog);
const initialCode=extract("try{\n const saved=localStorage.getItem('ps-build-studio.v1');",
 "try{\n builds=safeStoredBuildRows(");
const scopedCode=extract('function restoreScopedDraft(','\nfunction activateLibraryScope(');
function initial(raw){
 const serialized=JSON.stringify(raw),writes=[];
 const state=Function('window','fresh','localStorage','let state=fresh();\n'+
  initialCode+'\nreturn state;')(window,fresh,{
   getItem:key=>{assert.equal(key,'ps-build-studio.v1');return serialized},
   setItem:(...args)=>writes.push(args)
  });
 assert.deepEqual(writes,[],'Restoration cannot overwrite the stored representation');
 return state;
}
function scoped(raw){
 const values=new Map(),storage={getItem:key=>values.get(key)??null,
  setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
 const owner='account:legacy_hero',other='account:another_hero';
 const scope=window.PandoraBuildScope,serialized=JSON.stringify(raw);
 scope.transition(storage,owner);
 scope.setOwned(storage,owner,'ps-build-studio.v1',serialized);
 scope.transition(storage,other);
 const otherDraft=JSON.stringify({...fresh(),race:1,job:0,level:55,name:'Other account'});
 scope.setOwned(storage,other,'ps-build-studio.v1',otherDraft);
 const state=Function('window','localStorage','libraryScopeId','fresh','safeStoredBuildRows',
  'let state=fresh(),builds=[],activeBuildId=null,compareIds=[],buildSearchQuery="";'+
  'const ACTIVE_BUILD_KEY="ps-active-build-id.v1";\n'+scopedCode+
  '\nrestoreScopedDraft();return state;')(
  window,storage,()=>owner,fresh,rows=>Array.isArray(rows)?rows:[]);
 assert.equal(scope.getOwned(storage,owner,'ps-build-studio.v1'),serialized,
  'A read preserves the original owner recovery cache');
 assert.equal(storage.getItem('ps-build-studio.v1'),otherDraft,
  'A read never edits the other account occupying the primary key');
 return state;
}
const innate=snap=>gameTables.jobInit[
 catalog.classes[jobKeys[snap.job]]?.baseClass||jobKeys[snap.job]]?.branches||{};
const caps=snap=>catalog.classes[jobKeys[snap.job]]?.branchCaps||{};
const trained=(base,snap)=>Object.fromEntries(branches.map(({id})=>[
 id,model.branchMastery(snap,id,base,caps(snap))]));
const preview=Function('window','catalog','gameTables','gameItemForth','catalogSource',
 'races','jobKeys','STATS','innateBranches','branchCapacities','trainedBranchMasteries',
 extract('function previewBaseStats(snap=state){','\n// Compose screen-reader text')+
 '\nreturn previewBaseStats;')(window,catalog,gameTables,null,null,races,jobKeys,
 STATS,innate,caps,trained);
const green=snap=>trained(innate(snap),snap).benevolence;
const paths={initial,scoped,openAndCompare:prepare,shared:sanitize};
const cleric=()=>({...fresh(),race:0,job:jobKeys.indexOf('CLERIC'),level:45,
 masteryAuto:false,points:{benevolence:40},mastery:{benevolence:5}});

test('old untagged manual mastery has the same actual result in every restoration path',()=>{
 const original=cleric();delete original.masteryFormat;
 const serialized=JSON.stringify(original),expected=preview(original);
 assert.equal(green(original),10,'Legacy five additional green include the class start of five');
 assert.equal(expected.stats.spi,8);
 assert.equal(expected.mp,825);
 for(const [name,restore] of Object.entries(paths)){
  const ready=restore(original);
  assert.equal(ready.masteryFormat,1,name+' retains the legacy interpretation');
  assert.equal(green(ready),10,name+' retains trained mastery');
  assert.deepEqual(preview(ready),expected,name+' retains every calculated result');
  assert.equal(JSON.stringify(original),serialized,name+' cannot mutate the source');
 }
});

test('current absolute mastery and new-hero defaults do not migrate to additional green',()=>{
 assert.equal(fresh().masteryFormat,2);
 const original=cleric(),serialized=JSON.stringify(original),expected=preview(original);
 assert.equal(green(original),5);
 assert.equal(expected.stats.spi,7);
 assert.equal(expected.mp,815);
 for(const [name,restore] of Object.entries(paths)){
  const ready=restore(original);
  assert.equal(ready.masteryFormat,2,name);
  assert.deepEqual(preview(ready),expected,name);
 }
 assert.equal(JSON.stringify(original),serialized);
});

test('every class preserves the existing format interpretation for historic manual builds',()=>{
 for(const job of jobKeys.keys())for(const format of [undefined,null,1,'2',0]){
  const original={...fresh(),race:0,job,level:45,masteryAuto:false,
   points:Object.fromEntries(branches.map(({id})=>[id,5])),
   mastery:Object.fromEntries(branches.map(({id})=>[id,2]))};
  if(format===undefined)delete original.masteryFormat;
  else original.masteryFormat=format;
  const serialized=JSON.stringify(original),expected=preview(original);
  assert.ok(expected,jobKeys[job]+' expected result');
  for(const [name,restore] of Object.entries(paths)){
   const ready=restore(original);
   assert.equal(ready.masteryFormat,1,name+' follows storedManual for '+String(format));
   assert.deepEqual(preview(ready),expected,jobKeys[job]+' '+name+' '+String(format));
  }
  assert.equal(JSON.stringify(original),serialized);
 }
});

test('supported legacy decimal skill values survive sharing with complete numeric parity',()=>{
 const numeric={...cleric(),points:{benevolence:40},mastery:{benevolence:25}};
 const expected=preview(numeric);
 assert.equal(green(numeric),25);
 assert.equal(expected.stats.spi,9);
 assert.equal(expected.mp,835);
 for(const [points,mastery] of [['40','25'],[' 40 ',' 25 '],['+40','+25'],
  ['40.0','25.0'],['040','025'],['+040.00','+025.00']]){
  const original={...numeric,points:{benevolence:points},mastery:{benevolence:mastery}};
  const serialized=JSON.stringify(original);
  for(const [name,restore] of Object.entries(paths)){
   const ready=restore(original);
   assert.deepEqual(preview(ready),expected,name+' '+points+'/'+mastery);
   assert.equal(green(ready),25,name+' preserves real green');
  }
  const shared=sanitize(original);
  assert.equal(shared.points.benevolence,40);
  assert.equal(shared.mastery.benevolence,25);
  assert.equal(JSON.stringify(original),serialized);
 }
});

test('legacy explicit zero mastery remains distinct from an absent manual field',()=>{
 for(const zero of [0,'0',' 0 ','+0','0.0','00']){
  const original={...cleric(),masteryFormat:1,points:{benevolence:zero},
   mastery:{benevolence:zero,blessing:zero}};
  const expected=preview(original);
  assert.equal(green(original),5,'Explicit legacy zero still includes initial allocation');
  assert.equal(expected.mp,825);
  assert.deepEqual(preview(sanitize(original)),expected,'Shared explicit zero '+String(zero));
 }
 const absent={...cleric(),masteryFormat:1,mastery:{}};
 assert.equal(green(sanitize(absent)),0,'Absent manual mastery never invents initial green');
});

test('auto mastery and oversized old allocations keep their existing limits across sharing',()=>{
 for(const masteryAuto of [false,true]){
  const original={...cleric(),masteryAuto,points:{benevolence:'140'},mastery:{benevolence:'90'}};
  const shared=sanitize(original);
  assert.equal(shared.points.benevolence,140,'Old over-budget points stay available for refunds');
  assert.equal(shared.mastery.benevolence,90);
  assert.deepEqual(preview(shared),preview(original));
 }
});

test('malformed skill values retain the existing non-copying behavior and never coerce to points',()=>{
 for(const bad of [true,false,[],[5],{},-1,1.5,'1e2','0x10','8.5','',
  ' ',NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
  assert.equal(model.savedValue(bad),null,'No safe numeric skill value for '+String(bad));
  assert.equal(model.potential({points:{benevolence:bad}},'benevolence'),0);
  const original={...cleric(),points:{benevolence:bad},mastery:{benevolence:bad}};
  const before=structuredClone(original),shared=sanitize(original);
  assert.equal(shared.points.benevolence,0,'Invalid invested points are not copied');
  assert.equal(Object.hasOwn(shared.mastery,'benevolence'),false,'Invalid manual field is not copied');
  assert.deepEqual(original,before,'Sanitizing never rewrites the saved source');
 }
});

test('shared historic level validation uses schema ceiling, not the current planner slider',()=>{
 assert.equal(window.PandoraLevelProgression.maxLevel(),55);
 for(const level of [1,55,56,120]){
  const original={...fresh(),race:1,job:0,level};
  assert.equal(sanitize(original).level,level);
  assert.equal(original.level,level);
 }
 for(const level of [0,-1,121,120.5])
  assert.throws(()=>sanitize({...fresh(),race:1,job:0,level}),
   /некорректные параметры/,String(level));
 assert.equal(window.PandoraLevelProgression.maxLevel(),55,
  'Receiving a historical level must not raise the current progression limit');
});
