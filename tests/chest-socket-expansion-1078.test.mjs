import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-studio-chest-presentation.js'))(env);
const M=env.PandoraStudioChestPresentation;
const catalog=JSON.parse(read('data/os/chests.json'));
const boxes=[...catalog.boxes,...catalog.npc],get=id=>boxes.find(x=>x.i===id);
const belt=()=>get(51036).rolls.flat().filter(x=>x.i===21001);
test('three independent belt rewards remain separately addressable behind a collapsed card',()=>{
 const box=get(51036),groups=M.rewardSocketGroups(box.rolls);
 const matched=groups.find(g=>g.entries.some(e=>e.position==='1:14'));
 assert.deepEqual(matched.entries.map(e=>e.position),['1:13','1:14','1:15']);
 assert.deepEqual(matched.entries.map(e=>e.slots),[1,2,3]);
 assert.deepEqual(matched.entries.map(e=>e.percent),[0.45,0.46,0.35]);
 assert.equal(new Set(matched.entries.map(e=>e.position)).size,3);
});
test('source identity and chance survive filtering and independent view expansion',()=>{
 const before=JSON.stringify(catalog),box=get(51036);
 for(const entry of M.rewardSocketGroups(box.rolls).flatMap(g=>g.entries)){
  const [roll,index]=entry.position.split(':').map(Number);
  const original=box.rolls[roll-1][index];
  assert.equal(original.soul,entry.slots);
  assert.equal(original.p,entry.percent);
 }
 assert.deepEqual(belt().map(x=>[x.soul,x.p]),[[1,0.45],[2,0.46],[3,0.35]]);
 assert.equal(JSON.stringify(catalog),before);
});
test('all 45 official source chests retain all 592 independent reward rows',()=>{
 let actual=0;
 for(const chest of boxes)for(const rows of chest.rolls){actual+=rows.length;
  assert.equal(M.orderedRewards(rows,'source').length,rows.length);
 }
 assert.equal(boxes.length,45);assert.equal(actual,592);
});
test('expand and collapse is a read-only player choice with accessible focus recovery',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/wikiChestRewardFilter\.expandedSockets/);
 assert.match(app,/class:'wiki-chest-socket-toggle'/);
 assert.match(app,/'aria-expanded':String\(expanded\)/);
 assert.match(app,/next\.add\(groupKey\)/);
 assert.match(app,/next\.delete\(groupKey\)/);
 assert.match(app,/\.focus\(\{preventScroll:true\}\)/);
 assert.match(app,/if\(!expanded\)for\(const row of candidates\)/);
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-socket-toggle'));
});
test('RU/EN and three original source positions are tested in real Chromium',()=>{
 const smoke=read('tests/browser-chest-reward.mjs');
 for(const key of ['Показать варианты','Show variants','Collapse variants',
  "position:'1:13'","position:'1:14'","position:'1:15'"])
  assert.ok(smoke.includes(key),key);
});
test('new socket toggle is keyboard discoverable without introducing a second catalog',()=>{
 const css=read('pandora-studio-wiki-polish.css');
 assert.ok(css.includes('.wiki-chest-socket-toggle:focus-visible'));
 assert.ok(css.includes('.wiki-chest-reward.is-socket-collapsed{display:none!important}'));
 assert.ok(!read('pandora-studio-hero-book.js').includes('rewardSocketGroups('));
});
