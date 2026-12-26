import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-studio-chest-presentation.js'))(env);
const M=env.PandoraStudioChestPresentation;
const catalog=JSON.parse(read('data/os/chests.json'));
const boxes=[...catalog.boxes,...catalog.npc],get=id=>boxes.find(x=>x.i===id);
const plain=x=>JSON.parse(JSON.stringify(x));
test('both chance directions remain source-bounded and independent',()=>{
 const rows=get(51036).rolls.flat();
 const f=M.rewardChanceFacets(get(51036).rolls);
 assert.ok(f.maxChoices.length>0&&f.choices.length>0);
 for(const {maximum,count} of f.maxChoices)
  assert.equal(rows.filter(row=>M.rewardChanceMatches(M.rewardChanceKey(row),'max:'+maximum)).length,count);
 for(const {minimum,count} of f.choices)
  assert.equal(rows.filter(row=>M.rewardChanceMatches(M.rewardChanceKey(row),minimum)).length,count);
 assert.equal(M.rewardChanceMatches('0.46','max:0.5'),true);
 assert.equal(M.rewardChanceMatches('0.46','max:0.1'),false);
 assert.equal(M.rewardChanceMatches('0.46','0.5'),false);
 assert.equal(M.rewardChanceMatches('0.46','0.1'),true);
});
test('invalid odds never masquerade as maximum chance thresholds',()=>{
 for(const bad of ['unspecified','invalid',null,'','-1','101','Infinity','NaN'])
  assert.equal(M.rewardChanceMatches(bad,'max:0.5'),false,String(bad));
 for(const bad of ['max:0','max:100','max:x','max:0.5x','max:2'])
  assert.equal(M.rewardChanceMatches('0.45',bad),false,bad);
});
test('belt ID21001 groups three source rows only for presentation',()=>{
 const box=get(51036),before=JSON.stringify(box);
 const group=M.rewardSocketGroups(box.rolls).find(row=>
  row.entries.some(entry=>entry.position==='1:14'));
 assert.ok(group);
 assert.deepEqual(plain(group.entries),[
  {position:'1:13',slots:1,percent:0.45},
  {position:'1:14',slots:2,percent:0.46},
  {position:'1:15',slots:3,percent:0.35}
 ]);
 assert.equal(box.rolls.flat().filter(row=>row.i===21001).length,3);
 assert.equal(JSON.stringify(box),before);
});
test('different quantity, enhancement, roll and extra fields cannot be grouped',()=>{
 const source=[[{i:21001,n:1,soul:1,p:0.5},
  {i:21001,n:1,soul:2,p:0.4,plus:3},
  {i:21001,n:2,soul:3,p:0.3},
  {i:21001,n:1,soul:3,p:0.2,secret:'unknown'}],
  [{i:21001,n:1,soul:2,p:0.3}]];
 assert.deepEqual(plain(M.rewardSocketGroups(source)),[]);
 assert.deepEqual(plain(M.rewardSocketGroups([[{i:21001,soul:1,p:0.4},
  {i:21001,soul:1,p:0.5}]])),[]);
});
test('all chests keep every original source row and chance after grouping',()=>{
 const before=JSON.stringify(catalog);
 assert.equal(boxes.length,chestTotals.all);
 let original=0;
 for(const box of boxes){
  const groups=M.rewardSocketGroups(box.rolls);
  original+=box.rolls.flat().length;
  for(const group of groups){
   assert.ok(group.entries.length>=2);
   assert.equal(new Set(group.entries.map(x=>x.slots)).size,group.entries.length);
   for(const entry of group.entries){
    const [roll,index]=entry.position.split(':').map(Number);
    const row=box.rolls[roll-1][index];
    assert.equal(row.soul,entry.slots);
    assert.equal(row.p,entry.percent);
   }
  }
 }
 assert.equal(original,chestTotals.rewards);
 assert.equal(JSON.stringify(catalog),before);
});
test('labels name Soul slots and no Soul count facet remains in player UI',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-wiki-polish.css');
 assert.ok(app.includes('["soulsPrefix","Душ: ","Souls: "]'));
 assert.ok(app.includes('["soulSlotsPrefix","Слотов душ: ","Soul slots: "]'));
 assert.ok(app.includes("'soulSlotsPrefix','text',String(row.soul)"));
 assert.ok(!app.includes("variantSelector('soul','filterRewardSoul')"));
 assert.ok(app.includes('chestPresentation.rewardSocketGroups(groups)'));
 assert.ok(app.includes('const socketGroups=!adminEditing?'));
 assert.ok(!app.includes('const socketGroups=!adminEditing&&!adminToken?'));

 assert.ok(app.includes('wiki-chest-socket-summary'));
 assert.ok(app.includes("chestBind(h('strong'),'soulSlotsPrefix','text',slotRange)"),
  'Collapsed socket group must use the same D1/CAS label as source reward rows');
 assert.ok(!app.includes("h('strong',{text:wt('Слотов душ: ','Soul slots: ')+slotRange})"));
 assert.ok(css.includes('.wiki-chest-reward.is-socket-collapsed'));
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-socket-summary'));
});
