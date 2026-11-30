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
test('bulk toggle derives its keys from the same exact groups as individual controls',()=>{
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes('const availableGroupKeys=[];'));
 assert.ok(app.includes('availableGroupKeys.push(groupKey)'));
 assert.ok(app.includes('visibleSocketKeys=availableGroupKeys'));
 assert.ok(app.includes('visibleSocketKeys.every(key=>next.has(key))'));
 assert.ok(app.includes('if(allExpanded)next.delete(key);else next.add(key)'));
});
test('bulk control disables itself when a filter leaves fewer than two openable groups',()=>{
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes('bulkSocketToggle.hidden=visibleSocketKeys.length<2'));
 assert.ok(app.includes("if(visibleSocketKeys.length<2)return;"));
 assert.ok(app.includes("'aria-expanded':String(expanded)"));
 assert.ok(app.includes("bulkSocketToggle.setAttribute('aria-expanded',String(allExpanded))"));
});
test('visible cards are not mistaken for original source variants',()=>{
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes("!card.classList.contains('is-socket-collapsed')"));
 assert.ok(app.includes('renderedCards.hidden=shownCards===shown'));
 assert.ok(app.includes("chestBind(count,'showing','text',shown+' / '+facets.total)"));
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-visible-cards'));
});
test('RU/EN Chromium checks the real 82-to-140 presentation change in both directions',()=>{
 const smoke=read('tests/browser-chest-reward.mjs');
 for(const part of ['Карточек на экране: 82','Cards shown: 82',
  "развернуть","Развернуть все группы","Expand all groups",
  "Collapse all groups",":visible').count(),82",":visible').count(),140"])
  assert.ok(smoke.toLowerCase().includes(part.toLowerCase()),part);
});
test('source-only card controls are keyboard-focused and do not add D1 writes',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-wiki-polish.css');
 assert.ok(app.includes('bulkSocketToggle.focus({preventScroll:true})'));
 assert.ok(css.includes('.wiki-chest-socket-bulk:focus-visible'));
 assert.ok(css.includes('.wiki-chest-visible-cards[hidden]'));
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-socket-bulk'));
});
test('full current source still includes 45 chests and all 592 independent reward rows',()=>{
 assert.equal(boxes.length,45);
 assert.equal(boxes.reduce((sum,c)=>sum+c.rolls.reduce((n,g)=>n+g.length,0),0),592);
 assert.deepEqual(get(51036).rolls.flat().filter(x=>x.i===21001).map(x=>[x.soul,x.p]),[
  [1,0.45],[2,0.46],[3,0.35]
 ]);
});
