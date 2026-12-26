import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const data=JSON.parse(read('data/os/chests.json'));
const app=read('pandora-studio-app.js');
const css=read('pandora-studio-wiki-polish.css');
const sources=[...data.boxes,...data.npc];
const byId=id=>sources.find(box=>box.i===id);
const host={};Function('window',read('pandora-studio-chest-presentation.js'))(host);
const view=host.PandoraStudioChestPresentation;
test('source chests retain 28 independently grouped reward definitions',()=>{
 assert.equal(sources.length,chestTotals.all);
 assert.equal(sources.filter(box=>box.rolls.length>1).length,28);
});
test('Scout level-15 chest preserves five independent guaranteed rolls',()=>{
 const box=byId(51013);
 assert.equal(box.rolls.length,5);
 assert.ok(box.rolls.every(group=>group.length===1&&group[0].p===100));
 const result=view.analyze(box.rolls);
 assert.equal(result.listed100.length,5);
 assert.deepEqual(result.listed100.map(x=>x.index),[0,1,2,3,4]);
});
test('regular mixed chest 51004 has an independent third alternative roll',()=>{
 const box=byId(51004);
 assert.equal(box.rolls.length,5);
 assert.equal(box.rolls[2].length,7);
 assert.equal(view.analyze(box.rolls).listed100.length,4);
});
test('single-roll chests do not receive fake parallel guaranteed labels',()=>{
 assert.equal(byId(80106).rolls.length,1);
 assert.equal(byId(52002).rolls.length,1);
});
test('sorted source groups preserve original 1-based indices',()=>{
 const box=byId(51004);
 const rows=view.orderedGroups(box.rolls);
 assert.equal(rows.length,5);
 assert.deepEqual([...rows.map(x=>x.index)].sort((a,b)=>a-b),[0,1,2,3,4]);
});
test('both player and editor group headings use exact existing roll name keys',()=>{
 const start=app.indexOf('for(const {index:i,entries:group} of window.PandoraStudioChestPresentation.orderedGroups(groups))');
 const section=app.slice(start,app.indexOf('const groupCount=heading.querySelector',start));
 assert.ok(start>0);
 assert.match(section,/const groupNameKey=group.length>1\?'groupOptionsPrefix':'groupRollPrefix'/);
 assert.match(section,/\s+'text',String\(i\+1\)/);
 assert.doesNotMatch(section,/group.length>1\?'groupOptions':'groupReward'/);
 assert.ok(app.includes('["groupRollPrefix","Розыгрыш ","Roll "]'));
 assert.ok(app.includes('["groupOptionsPrefix","Варианты · группа ","Options · group "]'));
});
test('100%-listed reward cards preserve their own roll identity when flattened',()=>{
 const body=app.slice(app.indexOf("const guaranteed=options.firstElementChild;"));
 assert.match(body,/if\(groups.length>1\)guaranteed.prepend\(chestBind/);
 assert.match(body,/wiki-chest-guaranteed-roll/);
 assert.match(body,/'groupRollPrefix','text',String\(i\+1\)/);
 assert.match(body,/certainItems.append\(guaranteed\)/);
});
test('compact roll labels have actual responsive readable CSS',()=>{
 assert.match(css,/\.wiki-chest-board \.wiki-chest-guaranteed-roll\{/);
 assert.match(css,/font-size:11px/);
 assert.match(css,/max-width:100%/);
});
test('real Chromium source test checks labels in Russian and English',()=>{
 const source=read('tests/browser-chest-reward.mjs');
 assert.match(source,/\['Розыгрыш 1','Розыгрыш 2'/);
 assert.match(source,/\['Roll 1','Roll 2'/);
 assert.match(source,/Options · group 3/);
});
test('source group display never touches Soul metadata, live D1 or hero calculations',()=>{
 const before=JSON.stringify(data);
 for(const box of sources)view.analyze(box.rolls);
 assert.equal(JSON.stringify(data),before);
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-guaranteed-roll'));
 assert.ok(!app.includes('D1_write_source_roll_values'));
});
