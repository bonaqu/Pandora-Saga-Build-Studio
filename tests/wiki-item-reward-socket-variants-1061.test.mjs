import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const parts=['items','chests','drops','souls','trades','monsters','maps','skills','classes','tables'];
const data=Object.fromEntries(parts.map(k=>[k,JSON.parse(read('data/os/'+k+'.json'))]));
const host={};
Function('window',read('pandora-studio-encyclopedia-data.js'))(host);
Function('window',read('pandora-studio-equipment-plan.js'))(host);
const build=source=>host.PandoraWikiData.build(source);
const index=build(data),rows=(id,idx=index)=>idx.sources(id);
const chestsFor=(id,chest)=>rows(id).filter(x=>x.type==='chest'&&x.id===String(chest));

test('source index preserves +3 / Soul 2 leggings reward, distinct from item base',()=>{
 assert.equal(data.items[13041].soulslot,1);
 const loot=chestsFor(13041,51016);
 assert.equal(loot.length,1);
 assert.deepEqual({plus:loot[0].plus,soul:loot[0].soul,percent:loot[0].percent,roll:loot[0].roll},
  {plus:3,soul:2,percent:100,roll:1});
});
test('belt source variants in 51004 and 51012 retain their own Soul=1',()=>{
 assert.equal(data.items[21001].soulslot,0);
 for(const id of [51004,51012]){
  const found=chestsFor(21001,id);
  assert.equal(found.length,1);
  assert.equal(found[0].soul,1);assert.equal(found[0].percent,100);
  assert.equal(found[0].roll,2);
 }
});
test('all three belt Soul variants in chest 51036 remain independent with original odds',()=>{
 const found=chestsFor(21001,51036);
 assert.equal(found.length,3);
 assert.deepEqual(found.map(r=>[r.soul,r.percent,r.roll]).sort((a,b)=>a[0]-b[0]),[
  [1,0.45,1],[2,0.46,1],[3,0.35,1]
 ]);
});
test('every published chest retains own grade, Soul count and chance',()=>{
 const all=[...data.chests.boxes,...data.chests.npc];
 assert.equal(all.length,chestTotals.all);
 let verified=0;
 for(const chest of all)for(const [i,group] of chest.rolls.entries())
  for(const reward of group){
   if(reward.i==null)continue;
   const source=rows(reward.i).filter(s=>s.type==='chest'&&
    s.id===String(chest.i)&&s.roll===i+1&&
    s.percent===(typeof reward.p==='number'?reward.p:null)&&
    s.plus===(Number.isSafeInteger(reward.plus)&&reward.plus>=0&&reward.plus<=20?reward.plus:null)&&
    s.soul===(Number.isSafeInteger(reward.soul)&&reward.soul>=0&&reward.soul<=3?reward.soul:null));
   assert.ok(source.length>0, 'Lost reward '+reward.i+' from '+chest.i);
   verified++;
  }
 assert.ok(verified>=100);
});
test('monster source carries exact slotAdd independent of item base or chest Souls',()=>{
 const legs=rows(13041).find(x=>x.type==='monster'&&x.id==='95050');
 const belt=rows(21001).find(x=>x.type==='monster'&&x.id==='97008');
 assert.equal(legs.slotAdd,3);assert.equal(belt.slotAdd,1);
 assert.equal(legs.percent,1.4);assert.equal(belt.percent,0.9);
 assert.equal(data.items[13041].soulslot,1);assert.equal(data.items[21001].soulslot,0);
});
test('monster source does not merge slotAdd variants at identical chance',()=>{
 const edited=structuredClone(data),mob=edited.drops['97008'];
 const root=mob.d.find(x=>x.i===21001&&x.slotAdd===1);
 assert.ok(root);mob.d.push({...root,slotAdd:2});
 const rebuilt=build(edited);
 assert.deepEqual(rebuilt.sources(21001).filter(x=>x.type==='monster'&&x.id==='97008')
  .map(r=>r.slotAdd).sort(),[1,2]);
 assert.deepEqual(rebuilt.drops('97008').filter(r=>r.itemId==='21001')
  .map(r=>r.slotAdd).sort(),[1,2]);
});
test('corrupt Soul or enhancement values cannot be shown as validated metadata',()=>{
 const edited=structuredClone(data),rec=edited.chests.boxes
  .find(x=>x.i===51016).rolls[0][0];
 rec.soul='2';rec.plus='3';
 const altered=build(edited).sources(13041).find(x=>x.type==='chest'&&x.id==='51016');
 assert.equal(altered.soul,null);assert.equal(altered.plus,null);
 rec.soul=4;rec.plus=-1;
 const invalid=build(edited).sources(13041).find(x=>x.type==='chest'&&x.id==='51016');
 assert.equal(invalid.soul,null);assert.equal(invalid.plus,null);
 assert.equal(chestsFor(13041,51016)[0].soul,2);
});
test('item-reward evidence never alters saved instance socket capacity or game JSON',()=>{
 const before=JSON.stringify(data),hero={socketCapacities:{'5:13041':2,'11:21001':1}};
 const gear=host.PandoraEquipmentPlan;
 assert.equal(gear.equippedSocketCapacity(hero,5,{id:13041},data.items[13041]),2);
 assert.equal(gear.equippedSocketCapacity(hero,11,{id:21001},data.items[21001]),1);
 assert.equal(gear.socketCapacity(data.items[13041]),1);
 assert.equal(gear.socketCapacity(data.items[21001]),0);
 build(data);rows(13041);rows(21001);
 assert.equal(JSON.stringify(data),before);
});
test('item acquisition uses existing RU/EN source labels and preserves variants',()=>{
 const app=read('pandora-studio-app.js'),at=app.indexOf('const sourceEntry=(row,itemId)=>{');
 const end=app.indexOf('const linkFlow=',at),body=app.slice(at,end);
 assert.ok(at>0&&end>at);
 assert.match(body,/row\.soul/);assert.match(body,/row\.plus/);
 assert.match(body,/row\.slotAdd/);assert.match(body,/chanceWithinPrefix/);
 assert.match(body,/row\.plus,row\.soul,row\.slotAdd,row\.quantity/);
 assert.doesNotMatch(read('pandora-studio-hero-book.js'),/chanceWithinPrefix/);
});
