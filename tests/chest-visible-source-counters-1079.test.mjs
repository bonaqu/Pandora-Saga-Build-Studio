import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-studio-chest-presentation.js'))(env);
const M=env.PandoraStudioChestPresentation;
const catalog=JSON.parse(read('data/os/chests.json'));
const boxes=[...catalog.boxes,...catalog.npc];
const get=id=>boxes.find(c=>c.i===id);
const groups=M.rewardSocketGroups(get(51036).rolls);
const positions=group=>group.entries.map(e=>e.position);
test('140 source reward rows form exactly 35 independent collapsible groups',()=>{
 const rows=get(51036).rolls.flat();
 assert.equal(rows.length,140);assert.equal(groups.length,35);
 assert.equal(groups.reduce((sum,g)=>sum+g.entries.length-1,0),58);
 assert.equal(140-58,82);
});
test('all 35 groups have stable disjoint positions for expanding without source mutations',()=>{
 const values=groups.flatMap(positions);
 assert.equal(new Set(values).size,values.length);
 const original=JSON.stringify(catalog);
 for(const position of values){
  const [roll,index]=position.split(':').map(Number);
  const x=get(51036).rolls[roll-1][index];
  assert.ok(Number.isSafeInteger(x.i)&&x.i>0);
  assert.ok(Number.isFinite(x.p)&&x.p>=0&&x.p<=100);
 }
 assert.equal(JSON.stringify(catalog),original);
});
test('per-group selected state never reorders or renormalizes source chances',()=>{
 const box=get(51036),before=JSON.stringify(box);
 for(const group of groups){
  for(const entry of group.entries){
   const [roll,index]=entry.position.split(':').map(Number);
   assert.equal(entry.percent,box.rolls[roll-1][index].p);
   assert.equal(entry.slots,box.rolls[roll-1][index].soul);
  }
 }
 assert.equal(JSON.stringify(box),before);
});
test('source count remains independent of compact visible card count',()=>{
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes("!card.classList.contains('is-socket-collapsed')"));
 assert.ok(app.includes("chestBind(count,'showing','text',shown+' / '+facets.total+cardsSuffix)"));
 assert.doesNotMatch(app,/bulkSocketToggle|renderedCards|expandedSockets/);
});
test('compact UI does not create per-item or bulk expansion buttons',()=>{
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes("class:'wiki-chest-socket-summary'"));
 assert.ok(app.includes('...ordered.map(row=>h('));
 assert.ok(!app.includes('wiki-chest-socket-toggle'));
 assert.ok(!app.includes('wiki-chest-socket-bulk'));
});
test('full source retains all chests and rewards and 35 compact groups',()=>{
 assert.equal(boxes.length,chestTotals.all);
 assert.equal(boxes.reduce((sum,c)=>sum+c.rolls.reduce((n,g)=>n+g.length,0),0),chestTotals.rewards);
 assert.equal(get(51036).rolls.flat().length,140);
 assert.equal(140-groups.reduce((n,g)=>n+g.entries.length-1,0),82);
});
test('real browser checks compact count and RU/EN exact source links',()=>{
 const smoke=read('tests/browser-chest-reward.mjs');
 for(const part of ['Карточек: 82','Cards: 82',".wiki-chest-board .wiki-chest-reward:visible').count(),82",
  "position:'1:13'","position:'1:14'","position:'1:15'"])
  assert.ok(smoke.includes(part),part);
});
test('collapsed cards are presentation-only, not a change to live catalog or hero',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-wiki-polish.css');
 assert.ok(app.includes("card.classList.remove('is-socket-collapsed')"));
 assert.ok(css.includes('.wiki-chest-reward.is-socket-collapsed'));
 assert.ok(!css.includes('.wiki-chest-socket-bulk'));
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-socket-toggle'));
});
test('all source variants remain distinguishable for acquisition links',()=>{
 assert.deepEqual(get(51036).rolls.flat().filter(x=>x.i===21001).map(x=>[x.soul,x.p]),[
  [1,0.45],[2,0.46],[3,0.35]
 ]);
});
