import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const host={};
// Validation must be independent of any damage engine, even if an old host
// still defines a property with that name. Reading it is itself a failure.
Object.defineProperty(host,'PandoraOSTargetDamage',{get(){
 throw Error('Retired target engine must not be used by catalog validation');
}});
vm.runInNewContext(read('pandora-studio-catalog-safety.js'),{window:host});
const S=host.PandoraCatalogSafety;
const load=name=>JSON.parse(read('data/os/'+name+'.json'));
const current={monsters:load('monsters'),tables:load('tables'),drops:load('drops')};
const mutate=fn=>{
 const next=structuredClone(current);fn(next);return next;
};
const monster=fn=>mutate(next=>fn(next.monsters['22104']));

test('all published monster records validate directly without a target engine',()=>{
 const before=JSON.stringify(current);
 const report=S.checkMonsterSources({...current,monsters:{}},current);
 assert.equal(report.ok,true,JSON.stringify(report));
 assert.equal(report.changedMonsters,Object.keys(current.monsters).length);
 assert.equal(report.inspected,Object.keys(current.monsters).length);
 assert.equal(report.invalid,0);
 assert.equal(report.sourceOnly,true);
 assert.equal(JSON.stringify(current),before);
 assert.equal(S.replayMonsterTargets,undefined,'The retired API has no compatibility alias');
});

test('unchanged catalog is a no-op, not a fabricated damage replay',()=>{
 const result=S.checkMonsterSources(current,current);
 assert.equal(result.ok,true);
 assert.equal(result.changedMonsters,0);
 assert.equal(result.inspected,0);
 assert.equal(result.gapChanged,false);
 assert.equal(result.invalid,0);
 assert.equal(Object.hasOwn(result,'scenarios'),false);
});

test('known monster numbers are source-only and never certify combat calculations',()=>{
 for(const field of ['level','life','vit','str','agi','dex','spi','int',
  'warding','ac','magicProtection','lvMod']){
  const after=monster(row=>{row[field]=(row[field]??0)+1;});
  assert.equal(S.checkMonsterSources(current,after).ok,true,field);
  const report=S.compatibility(current,after);
  assert.equal(report.totals.verified,0,field);
  assert.equal(report.totals.sourceOnly,1,field);
  assert.equal(report.totals.needsReview,0,field);
  assert.equal(report.entries[0].contract,'monster.source-parameters');
 }
 const signed=monster(row=>{row.life*=2;row.resists.fire=-25;});
 assert.equal(S.checkMonsterSources(current,signed).ok,true);
 const contract=S.sourceContractRegistry.find(row=>row.id==='monster.source-parameters');
 assert.equal(contract?.kind,'sourceOnly');
 assert.equal(contract?.dataset,'monsters');
 assert.equal(S.sourceContractRegistry.some(row=>row.id==='monster.target-source-parameters'),false);
});

test('unknown monster fields and resistance channels require explicit review',()=>{
 for(const change of [
  row=>{row.unknownMechanic=3;row.life++;},
  row=>{row.resists.futureResistance=30;row.resists.fire=-5;}
 ]){
  const after=monster(change),report=S.compatibility(current,after);
  assert.equal(report.totals.verified,0);
  assert.equal(report.totals.needsReview,1);
  assert.equal(report.requiresMechanicReview,true);
  assert.equal(report.entries[0].contract,undefined);
  assert.equal(S.checkMonsterSources(current,after).ok,true,
   'An unfamiliar extension is explicitly reviewed; known source values remain valid');
 }
 const textual=S.compatibility(current,monster(row=>{row.name+=' •'}));
 assert.equal(textual.totals.sourceOnly,1);
 assert.equal(textual.totals.verified,0);
});

test('removing an unfamiliar monster field or channel cannot borrow source-only approval',()=>{
 for(const nested of [false,true]){
  const before=monster(row=>{
   if(nested)row.resists.futureResistance=30;
   else row.unknownMechanic=3;
  });
  const after=structuredClone(before);
  if(nested)delete after.monsters['22104'].resists.futureResistance;
  else delete after.monsters['22104'].unknownMechanic;
  after.monsters['22104'].life++;
  const report=S.compatibility(before,after);
  assert.equal(report.totals.needsReview,1);
  assert.equal(report.totals.sourceOnly,0);
  assert.equal(report.totals.verified,0);
  assert.equal(report.entries[0].contract,undefined);
 }
});

test('invalid known monster fields are blocked before publication',()=>{
 for(const change of [
  row=>{row.life=0;},row=>{row.life='6126';},row=>{row.level=0;},
  row=>{row.id++;},row=>{row.name='';},row=>{row.str=true;},
  row=>{row.warding=-1;},row=>{row.ac=Infinity;},row=>{row.lvMod=1001;},
  row=>{delete row.resists.fire;},row=>{row.resists.magic='17';},
  row=>{row.resists.dark=Number.MAX_SAFE_INTEGER;}
 ]){
  const after=monster(change),report=S.checkMonsterSources(current,after);
  assert.equal(report.ok,false,JSON.stringify(after.monsters['22104']));
  assert.ok(report.entries.some(row=>row.id==='22104'));
  assert.equal(S.compatibility(current,after).totals.needsReview,1);
 }
});

test('new monster data requires a canonical matching ID and complete known fields',()=>{
 for(const [key,change] of [
  ['999991',row=>{row.resists.fire='unknown';}],
  ['0999991',()=>{}],['999991',row=>{delete row.resists;}]
 ]){
  const after=mutate(next=>{
   const row={...structuredClone(next.monsters['22104']),id:999991};
   change(row);next.monsters[key]=row;
  });
  const result=S.checkMonsterSources(current,after);
  assert.equal(result.ok,false);
  assert.ok(result.entries.some(row=>row.id===key));
 }
});

test('every changed monster is inspected, including records beyond displayed samples',()=>{
 const ids=Object.keys(current.monsters).slice(0,12);
 const after=mutate(next=>{
  for(const id of ids)next.monsters[id].life='bad';
 });
 const report=S.checkMonsterSources(current,after);
 assert.equal(report.inspected,12);
 assert.equal(report.invalid,12);
 assert.equal(report.entries.length,12);
 assert.equal(report.samples.length,6);
});

test('level-gap source rows retain all published columns and the existing repeated differences',()=>{
 const after=mutate(next=>{next.tables.lvModify[1].magicDef=1.5;});
 const report=S.checkMonsterSources(current,after);
 assert.equal(report.ok,true);
 assert.equal(report.gapChanged,true);
 assert.equal(report.inspected,0);
 assert.equal(report.levelRows,20);
 assert.equal(S.compatibility(current,after).entries[0].kind,'sourceOnly');
 assert.equal(after.tables.lvModify.filter(row=>row.diff===21).length,2,
  'The source duplicates are retained without invented ordering constraints');
});

test('malformed level-gap sources fail without executing a hero/target formula',()=>{
 for(const change of [
  rows=>{rows[1].magicDef='invalid';},rows=>{rows[1].def=-1;},
  rows=>{delete rows[1].magicProtection;},rows=>{rows[1].unknown=3;},
  rows=>{rows.pop();},rows=>{rows.at(-1).diff=25;}
 ]){
  const after=mutate(next=>change(next.tables.lvModify));
  const report=S.checkMonsterSources(current,after);
  assert.equal(report.ok,false);
  assert.equal(report.gapChanged,true);
  assert.ok(report.entries.some(row=>row.dataset==='tables'&&row.id==='lvModify'));
 }
 const missing=mutate(next=>{delete next.tables.lvModify;});
 assert.equal(S.checkMonsterSources(current,missing).ok,false);
});

test('intentional selected removals remain distinct from malformed retained records',()=>{
 const after=mutate(next=>{delete next.monsters['22104'];});
 const report=S.checkMonsterSources(current,after);
 assert.equal(report.ok,true);
 assert.equal(report.changedMonsters,1);
 assert.equal(report.inspected,0);
 assert.equal(report.invalid,0);
});

test('missing source containers fail closed when source data changes',()=>{
 for(const monsters of [null,[],true]){
  const report=S.checkMonsterSources(current,{...current,monsters});
  assert.equal(report.ok,false);
  assert.ok(report.errors.length>0);
 }
});

test('preview and final CAS preflight both require the source validator',()=>{
 const source=read('pandora-os-catalog-workbench.js');
 assert.match(source,/safety\.checkMonsterSources\(baseline,selected\)/);
 assert.match(source,/safety\.checkMonsterSources\(baseline,combined\)/);
 assert.match(source,/if\(!monsterSources\.ok\)throw Error/);
 assert.doesNotMatch(source,/replayMonsterTargets|supportedSkillHits/);
 assert.doesNotMatch(read('pandora-studio-catalog-safety.js'),
  /PandoraOSTargetDamage|supportedSkillHits|target-hit projections|Book's target picker/);
});

// Run the actual local preflight functions with inert UI/normalization
// dependencies. No browser, request or publication function is available.
function preflight(candidate,{sourceCheck=S.checkMonsterSources}={}){
 const source=read('pandora-os-catalog-workbench.js');
 const previewStart=source.indexOf('    function selectedImpact(){');
 const previewEnd=source.indexOf('    // Report every selected source',previewStart);
 const prepareStart=source.indexOf('    function prepare() {');
 const prepareEnd=source.indexOf('    exportButton.onclick=',prepareStart);
 assert.ok(previewStart>=0&&previewEnd>previewStart&&prepareStart>=0&&prepareEnd>prepareStart);
 const calls={source:[],normalize:0,audit:0},snapshots=[candidate];
 const context={
  baseline:current,upstream:candidate,chosen:new Set(['monsters:22104']),
  importer:{files:['monsters','tables'],normalize(value){
   calls.normalize++;return {counts:{legacyLocale:0},entries:{},value};
  }},
  review:{compose(){return snapshots.length>1?snapshots.shift():snapshots[0]},
   auditSelection(){calls.audit++;}},
  safety:{check:()=>({ok:true,issues:[]}),compare:()=>null,
   compatibility:S.compatibility,
   ...(sourceCheck?{checkMonsterSources:(before,after)=>{
    calls.source.push(after);return sourceCheck(before,after);
   }}:{})},
  getHero:()=>null,selectedFingerprint:()=>'',impactCache:null,
  mode:'server',formattingToggle:{checked:false},formattingCount:0,
  russianToggle:{checked:false},verifiedRussian:[],localInstances:null,
  legacy:null,legacyRows:[],tr:(ru,en)=>en
 };
 vm.runInNewContext(source.slice(previewStart,previewEnd)+
  source.slice(prepareStart,prepareEnd),context);
 return {preview:context.selectedImpact,prepare:context.prepare,calls,snapshots};
}

test('real selected and final preflights accept valid source numbers independently',()=>{
 const candidate=monster(row=>{row.life++;}),run=preflight(candidate);
 const preview=run.preview();
 assert.equal(preview.validation.ok,true);
 assert.equal(preview.monsterSources.sourceOnly,true);
 assert.equal(preview.compatibility.totals.verified,0);
 const staged=run.prepare();
 assert.equal(staged.combined,candidate);
 assert.equal(staged.monsterSources.ok,true);
 assert.deepEqual(run.calls.source,[candidate,candidate]);
 assert.equal(run.calls.normalize,1);
 assert.equal(run.calls.audit,1);
});

test('missing source validator blocks both real preflights before normalization',()=>{
 const run=preflight(monster(row=>{row.life++;}),{sourceCheck:null});
 assert.equal(run.preview().validation.ok,false);
 assert.throws(run.prepare,/checkMonsterSources/);
 assert.equal(run.calls.normalize,0);
 assert.equal(run.calls.audit,0);
});

test('malformed retained source blocks both real preflights before normalization',()=>{
 const run=preflight(monster(row=>{row.life='not a number';}));
 const preview=run.preview();
 assert.equal(preview.validation.ok,false);
 assert.equal(preview.monsterSources.invalid,1);
 assert.throws(run.prepare,/Monster source and level-table check/);
 assert.equal(run.calls.normalize,0);
 assert.equal(run.calls.audit,0);
});

test('a valid cached preview cannot authorize a malformed combined snapshot',()=>{
 const valid=monster(row=>{row.life++;});
 const malformed=monster(row=>{delete row.resists.fire;});
 const run=preflight(valid);
 run.snapshots.push(malformed);
 assert.equal(run.preview().validation.ok,true);
 assert.throws(run.prepare,/Monster source and level-table check/);
 assert.deepEqual(run.calls.source,[valid,malformed]);
 assert.equal(run.calls.normalize,0);
 assert.equal(run.calls.audit,0);
});

test('drop-only identities require matching loot, exact fields and no loss of full records',()=>{
 const small={id:43207,name:'Снеговик-бегун',level:1};
 assert.deepEqual(current.monsters[43207],small);
 const check=(old,row,drops=current.drops)=>S.checkMonsterSources(
  {monsters:old},{monsters:{[row.id]:row},drops}).ok;
 assert.equal(check({},small),true);
 assert.equal(check({},small,{}),false);
 assert.equal(check({},{...small,life:100}),false);
 assert.equal(check({},{...small,lvMod:-1}),false);
 assert.equal(check({},{...small,level:0}),false);
 const old=current.monsters[22104];
 assert.equal(check({22104:old},{id:22104,name:old.name,level:old.level},
  {22104:current.drops[43207]}),false);
});
