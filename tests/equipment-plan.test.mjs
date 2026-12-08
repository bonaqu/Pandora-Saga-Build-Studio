import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx={window:{}};
vm.runInNewContext(readFileSync(new URL('../pandora-studio-equipment-plan.js',import.meta.url),'utf8'),ctx);
const p=ctx.window.PandoraEquipmentPlan;
test('old one-soul build remains readable',()=>assert.equal(p.asSocketArray({id:101}).length,1));
test('actual 0,1,2,3 socket counts are respected',()=>{for(const n of [0,1,2,3])assert.equal(p.socketCapacity({soulslot:n}),n)});
test('changing to fewer sockets preserves but flags extra soul',()=>assert.equal(p.socketReport([{id:1},{id:2}],1).excess,1));
test('soul placement checks published compatible types',()=>{assert.equal(p.validSoul({slots:['weapon']},'weapon'),true);assert.equal(p.validSoul({slots:['weapon']},'head'),false)});
test('upgrade plans are bound to item ID, not slot alone',()=>{const plans={'0:22':6,'0:23':2};assert.equal(p.refinementValue(plans,0,{id:22}),6);assert.equal(p.refinementValue(plans,0,{id:23}),2)});

test('souls are available in belts but not other jewelry or cloaks',()=>{
 for(const slot of ['cloak','ring','neck','ear'])assert.equal(p.validSoul({slots:[slot]},slot),false);
 assert.equal(p.validSoul({slots:['belt']},'belt'),true);
 assert.equal(p.canSocket('cloak',{slot:'cloak',soulslot:3}),false);
 assert.equal(p.canSocket('belt',{slot:'belt',soulslot:2}),true);
});

test('replacing a weapon clears its Souls instead of carrying them to the new weapon',()=>{
 const state={equipment:{0:{id:22},11:{id:32}},souls:{0:[{id:1001}],11:[{id:2002}]}};
 const before={...state.equipment};
 state.equipment[0]={id:23};
 assert.deepEqual(Array.from(p.clearChangedEquipmentSouls(state,before)),['0']);
 assert.equal(state.souls[0],undefined);
 assert.equal(state.souls[11][0].id,2002,'Other gear retains its own Soul');
});
test('equipping the same item again preserves its Souls',()=>{
 const state={equipment:{0:{id:22}},souls:{0:[{id:1001}]}};
 const before={...state.equipment};
 state.equipment[0]={id:'22'};
 assert.deepEqual(Array.from(p.clearChangedEquipmentSouls(state,before)),[]);
 assert.equal(state.souls[0][0].id,1001);
});
test('removing an item clears its Souls, including a two-slot outfit displacement',()=>{
 const state={equipment:{3:{id:12616},5:{id:24}},souls:{3:[{id:1001}],5:[{id:2002}]}};
 const before={...state.equipment};
 state.displacedLegwear=state.equipment[5];
 delete state.equipment[5];
 p.clearChangedEquipmentSouls(state,before);
 assert.equal(state.souls[5],undefined);
 assert.equal(state.souls[3][0].id,1001);
 const next={...state.equipment};
 delete state.equipment[3];
 state.equipment[5]=state.displacedLegwear;
 p.clearChangedEquipmentSouls(state,next);
 assert.equal(state.souls[3],undefined);
 assert.equal(state.souls[5],undefined,'Restored pants must not inherit stale Souls');
});

test('reconcile removes stale Souls from unwearable or unsocketed item types',()=>{
 const current={
  equipment:{0:{id:100},3:{id:200},8:{id:300},11:{id:400}},
  souls:{0:[{id:1}],3:[{id:2},{id:3},{id:4}],
   8:[{id:2}],11:[{id:5}]},soulOwners:{}
 };
 const items={100:{slot:'weapon',soulslot:1},200:{slot:'body',soulslot:0},
  300:{slot:'ring',soulslot:3},400:{slot:'belt'}};
 const souls={1:{slots:['weapon']},2:{slots:['body']},3:{slots:['body']},
  4:{slots:['body']},5:{slots:['belt']}};
 assert.equal(p.reconcileSoulOwnership(current,items,souls),true);
 assert.equal(current.souls[3],undefined);
 assert.equal(current.souls[8],undefined);
 assert.equal(current.souls[11],undefined);
 assert.equal(current.souls[0][0].id,1);
 assert.equal(current.soulOwners[0],'100');
});
test('old saved Soul ownership mismatch never migrates to a newly equipped item',()=>{
 const current={equipment:{0:{id:201}},souls:{0:[{id:1}]},
  soulOwners:{0:'200'}};
 const items={201:{slot:'weapon',soulslot:2}};
 const souls={1:{slots:['weapon']}};
 assert.equal(p.reconcileSoulOwnership(current,items,souls),true);
 assert.equal(current.souls[0],undefined);
 assert.equal(current.soulOwners[0],undefined);
});
test('legacy excessive Souls are not truncated onto a smaller new item',()=>{
 const current={equipment:{3:{id:201}},souls:{3:[{id:1},{id:2},{id:3}]},
  soulOwners:{}};
 const items={201:{slot:'body',soulslot:1}};
 const souls={1:{slots:['body']},2:{slots:['body']},3:{slots:['body']}};
 p.reconcileSoulOwnership(current,items,souls);
 assert.equal(current.souls[3],undefined);
});

test('one Soul in a high-index slot is invalid after reducing socket capacity',()=>{
 const state={
  equipment:{0:{id:502}},souls:{0:[null,null,{id:7}]},soulOwners:{}
 };
 const equipment={502:{slot:'weapon',soulslot:1}};
 const souls={7:{slots:['weapon']}};
 assert.equal(p.socketReport(state.souls[0],1).excess,1);
 assert.equal(p.reconcileSoulOwnership(state,equipment,souls),true);
 assert.equal(state.souls[0],undefined);
 assert.equal(state.soulOwners[0],undefined);
});
test('a sparse Soul array within actual socket limits retains slot placement',()=>{
 const state={
  equipment:{0:{id:502}},souls:{0:[null,{id:7}]},soulOwners:{}
 };
 const equipment={502:{slot:'weapon',soulslot:2}};
 const souls={7:{slots:['weapon']}};
 assert.equal(p.reconcileSoulOwnership(state,equipment,souls),true);
 assert.equal(state.souls[0][1].id,7);
 assert.equal(state.soulOwners[0],'502');
});

test('unequipping and re-equipping an identical catalog item starts with a fresh copy',()=>{
 const old={id:22,name:'Test sword'};
 const state={equipment:{0:old,5:{id:33}},souls:{0:[{id:1001}]},
  soulOwners:{0:'22'},refinements:{'0:22':3,'5:33':7},
  gems:{'0:22':{element:'fire'},'5:33':{element:'ice'}},
  socketCapacities:{'0:22':2,'5:33':1}};
 const before={...state.equipment};
 delete state.equipment[0];
 assert.deepEqual(Array.from(p.clearChangedEquipmentSouls(state,before)),['0']);
 assert.equal(state.refinements['0:22'],undefined);
 assert.equal(state.gems['0:22'],undefined);
 assert.equal(state.socketCapacities['0:22'],undefined);
 assert.equal(state.souls[0],undefined);
 assert.equal(state.soulOwners[0],undefined);
 assert.equal(state.refinements['5:33'],7);
 assert.equal(state.gems['5:33'].element,'ice');
 assert.equal(state.socketCapacities['5:33'],1);
 const empty={...state.equipment};
 state.equipment[0]={id:22,name:'Test sword'};
 p.clearChangedEquipmentSouls(state,empty);
 assert.equal(p.refinementValue(state.refinements,0,{id:22}),0);
 assert.equal(state.gems['0:22'],undefined);
 assert.equal(state.socketCapacities['0:22'],undefined);
});
test('swapping model also resets old copy without touching the newly selected slot',()=>{
 const state={equipment:{0:{id:10},1:{id:20}},refinements:{'0:10':9,'1:20':6},
  gems:{'0:10':{element:'fire'},'1:20':{element:'ice'}},
  socketCapacities:{'0:10':3,'1:20':1}};
 const before={...state.equipment};
 state.equipment[0]={id:11};
 p.clearChangedEquipmentSouls(state,before);
 assert.equal(state.refinements['0:10'],undefined);
 assert.equal(state.gems['0:10'],undefined);
 assert.equal(state.socketCapacities['0:10'],undefined);
 assert.equal(state.refinements['1:20'],6);
});

test('current OS Soul sockets reject legacy 4..32 without deleting saved Souls',()=>{
 for(const bad of [4,5,10,32,33,1.5,-1,'3',NaN,Infinity])
  assert.equal(p.socketCapacity({slot:'body',soulslot:bad}),null,String(bad));
 const stored=[{id:1},{id:2},{id:3},{id:4}];
 for(const invalid of [4,32]){
  const result=p.socketReport(stored,invalid);
  assert.equal(result.unknown,true);
  assert.equal(result.capacity,null);
  assert.equal(result.excess,4);
  assert.equal(stored.length,4,'Old saved Souls stay intact');
 }
 for(const n of [0,1,2,3])
  assert.equal(p.socketCapacity({slot:'body',soulslot:n}),n);
 assert.equal(p.socketCapacity({slot:'belt',soulslot:1},32),1);
 assert.equal(p.socketCapacity({slot:'belt',soulslot:1},3),3);
});

test('item replacement rejects orphan incoming upgrades in all 14 slot positions; same item and neighbors retain theirs',()=>{
 const fields=['refinements','gems','socketCapacities'];
 const clone=value=>JSON.parse(JSON.stringify(value));
 for(let slot=0;slot<14;slot++)for(const action of ['same','replace','empty','remove']){
  const neighbor=slot===13?12:slot+1,oldId=10001,nextId=10002;
  const oldKey=slot+':'+oldId,nextKey=slot+':'+nextId,neighborKey=neighbor+':'+nextId;
  const state={equipment:{[neighbor]:{id:nextId}},
   souls:{[neighbor]:[{id:123}]},soulOwners:{[neighbor]:String(nextId)},
   refinements:{[neighborKey]:7},gems:{[neighborKey]:{type:'physical',element:'ice'}},
   socketCapacities:{[neighborKey]:2}};
  if(action!=='empty'){
   state.equipment[slot]={id:oldId};state.souls[slot]=[{id:321}];
   state.soulOwners[slot]=String(oldId);state.refinements[oldKey]=6;
   state.gems[oldKey]={type:'physical',element:'fire'};state.socketCapacities[oldKey]=3;
  }
  // Simulate older snapshots with an unrelated/orphaned key on the next copy.
  state.refinements[nextKey]=9;
  state.gems[nextKey]={type:'magical',element:'dark'};
  state.socketCapacities[nextKey]=3;
  const saved=clone(state),before={...state.equipment};
  if(action==='same')state.equipment[slot]={id:String(oldId)};
  else if(action==='remove')delete state.equipment[slot];
  else state.equipment[slot]={id:nextId};
  assert.deepEqual(Array.from(p.clearChangedEquipmentSouls(state,before)),
   action==='same'?[]:[String(slot)],slot+'/'+action);
  assert.deepEqual(state.equipment[neighbor],saved.equipment[neighbor]);
  assert.deepEqual(state.souls[neighbor],saved.souls[neighbor]);
  assert.equal(state.soulOwners[neighbor],saved.soulOwners[neighbor]);
  for(const field of fields){
   assert.deepEqual(state[field][neighborKey],saved[field][neighborKey]);
   if(action==='same')assert.deepEqual(state[field][oldKey],saved[field][oldKey]);
   else assert.equal(state[field][oldKey],undefined,slot+'/'+action+'/'+field);
   if(action==='replace'||action==='empty')assert.equal(state[field][nextKey],undefined,slot+'/'+action+'/incoming '+field);
  }
  if(action==='same'){
   assert.deepEqual(state.souls[slot],saved.souls[slot]);assert.equal(state.soulOwners[slot],saved.soulOwners[slot]);
  }else{
   assert.equal(state.souls[slot],undefined);assert.equal(state.soulOwners[slot],undefined);
  }
 }
});

test('verified same-item ownership removes only incompatible Soul positions, not compatible or missing-source siblings',()=>{
 const make=()=>({equipment:{5:{id:13041},11:{id:21001}},
  souls:{5:[{id:103001},{id:103002},{id:103004}],11:[{id:101014}]},
  soulOwners:{5:'13041',11:'21001'},socketCapacities:{'5:13041':3,'11:21001':1},
  refinements:{'5:13041':6},gems:{'5:13041':{type:'physical',element:'ice'}}});
 const items={13041:{id:13041,slot:'legs',soulslot:1},21001:{id:21001,slot:'belt',soulslot:0}};
 const souls={103001:{id:103001,slots:['legs']},103002:{id:103002,slots:['weapon']},
  101014:{id:101014,slots:['belt']}};
 const state=make(),expected=make();expected.souls[5][1]=null;
 assert.equal(p.reconcileSoulOwnership(state,items,souls),true);
 assert.deepEqual(JSON.parse(JSON.stringify(state)),expected);
 assert.equal(p.reconcileSoulOwnership(state,items,souls),false,'reconciliation is idempotent');
 // No known owner or a different item must still use the strict legacy gate.
 for(const owner of [undefined,'13042']){
  const bad=make();
  if(owner===undefined)delete bad.soulOwners[5];else bad.soulOwners[5]=owner;
  assert.equal(p.reconcileSoulOwnership(bad,items,souls),true);
  assert.equal(bad.souls[5],undefined);assert.equal(bad.soulOwners[5],undefined);
  assert.deepEqual(bad.souls[11],[{id:101014}]);
 }
 const all=make();
 const rejected=Object.fromEntries([103001,103002,103004].map(id=>[id,{id,slots:['weapon']}]));
 assert.equal(p.reconcileSoulOwnership(all,items,{...souls,...rejected}),true);
 assert.equal(all.souls[5],undefined);assert.equal(all.soulOwners[5],undefined);
 assert.deepEqual(all.souls[11],[{id:101014}]);
});
