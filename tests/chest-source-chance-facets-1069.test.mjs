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
const rows=id=>get(id).rolls.flat();
const plain=x=>JSON.parse(JSON.stringify(x));
const eligible=(id,min)=>rows(id).filter(row=>
 M.rewardChanceMatches(M.rewardChanceKey(row),min));

test('current Ancient King 51036 source threshold counts are exact',()=>{
 const f=M.rewardChanceFacets(get(51036).rolls);
 assert.deepEqual(plain(f.choices),[
  {minimum:'0.1',count:113},{minimum:'0.5',count:49},
  {minimum:'1',count:18},{minimum:'5',count:2}
 ]);
 for(const entry of f.choices)
  assert.equal(eligible(51036,entry.minimum).length,entry.count);
 assert.equal(rows(51036).length,140);
});
test('independent source odds of chest 51035 remain unchanged',()=>{
 const before=JSON.stringify(get(51035));
 assert.deepEqual(plain(M.rewardChanceFacets(get(51035).rolls).choices),[
  {minimum:'5',count:4},{minimum:'10',count:2},{minimum:'20',count:1}
 ]);
 assert.equal(JSON.stringify(get(51035)),before);
});
test('NPC chest 52011 keeps original percentages without normalization',()=>{
 const f=M.rewardChanceFacets(get(52011).rolls);
 assert.equal(f.total,26);
 assert.deepEqual(plain(f.choices),[
  {minimum:'0.5',count:10},{minimum:'1',count:8},
  {minimum:'10',count:6},{minimum:'20',count:1}
 ]);
});
test('source-only threshold choices are deduplicated and never empty',()=>{
 const rows=[[{p:0.1},{p:1},{p:5},{p:5},{p:30}]];
 const f=M.rewardChanceFacets(rows);
 assert.equal(f.total,5);
 assert.deepEqual(plain(f.choices),[
  {minimum:'0.5',count:4},{minimum:'5',count:3},{minimum:'10',count:1}
 ]);
 assert.equal(M.rewardChanceFacets([[{p:100},{p:100}]]).choices.length,0);
});
test('missing chance is NOT a zero percent chance or a valid threshold',()=>{
 assert.equal(M.rewardChanceKey({}),'unspecified');
 assert.equal(M.rewardChanceKey({p:null}),'unspecified');
 assert.equal(M.rewardChanceKey({p:0}),'0');
 assert.equal(M.rewardChanceKey({p:100}),'100');
 assert.equal(M.rewardChanceMatches('unspecified','unspecified'),true);
 assert.equal(M.rewardChanceMatches('unspecified','0.1'),false);
 assert.equal(M.rewardChanceMatches('0','0.1'),false);
});
test('invalid finite and non-numeric odds cannot become plausible percentages',()=>{
 for(const bad of ['5',-0.1,100.001,Infinity,-Infinity,NaN,true,{},[]]){
  assert.equal(M.rewardChanceKey({p:bad}),'invalid');
  assert.equal(M.rewardChanceMatches('invalid','5'),false);
 }
 assert.equal(M.rewardChanceMatches('5','5'),true);
 assert.equal(M.rewardChanceMatches('4.99','5'),false);
 assert.equal(M.rewardChanceMatches('5.01','5'),true);
 assert.equal(M.rewardChanceMatches('5','99'),false);
 assert.equal(M.rewardChanceMatches('1','1x'),false);
});
test('reported facets exclude invalid source rows, preserve missing counts',()=>{
 const f=M.rewardChanceFacets([[{p:3},{p:10},{p:null},{},{p:NaN},{p:'3'}]]);
 assert.equal(f.total,6);
 assert.equal(f.sourceListed,2);
 assert.equal(f.unspecified,2);
 assert.equal(f.invalid,2);
 assert.deepEqual(plain(f.choices),[
  {minimum:'0.1',count:2},{minimum:'5',count:1}
 ]);
});
test('full source snapshot chests and rewards, no mutations or group aggregation',()=>{
 const before=JSON.stringify(catalog);
 assert.equal(boxes.length,chestTotals.all);
 let total=0;
 for(const chest of boxes){
  const f=M.rewardChanceFacets(chest.rolls);
  const observed=chest.rolls.flat();
  assert.equal(f.total,observed.length);
  total+=f.total;
  for(const entry of f.choices)
   assert.equal(observed.filter(x=>
    M.rewardChanceMatches(M.rewardChanceKey(x),entry.minimum)).length,entry.count);
  assert.equal(f.sourceListed+f.unspecified+f.invalid,f.total);
 }
 assert.equal(total,chestTotals.rewards);
 assert.equal(JSON.stringify(catalog),before);
});
test('multi-roll level chests remain separate source groups',()=>{
 const chest=get(51020);
 assert.equal(chest.rolls.length,5);
 assert.equal(chest.rolls.flat().length,17);
 const report=M.rewardChanceFacets(chest.rolls);
 assert.equal(report.total,17);
 assert.ok(report.choices.length>0);
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes("if(groups.length!==1||facets.total<15||"));
 assert.ok(app.includes("!sourceChances.choices.length&&!sourceChances.maxChoices.length)"));
});
test('source chance filter intersects the previously published facets',()=>{
 const chest=get(51036);
 const target=chest.rolls.flat().filter(x=>x.i===21001&&x.soul===2);
 assert.equal(target.length,1);
 const row=target[0];
 assert.equal(row.p,0.46);
 assert.ok(M.rewardChanceMatches(M.rewardChanceKey(row),'0.1'));
 assert.equal(M.rewardChanceMatches(M.rewardChanceKey(row),'0.5'),false);
 assert.ok(M.rewardVariantMatches(M.rewardVariantKeys(row),'2','all'));
});
test('read-only Wiki wiring retains reset, RU/EN labels and existing filters',()=>{
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes("'data-reward-chance':window.PandoraStudioChestPresentation.rewardChanceKey(row)"));
 assert.ok(app.includes('const sourceChances=chestPresentation.rewardChanceFacets(groups)'));
 assert.ok(app.includes('chanceSelector)filterSelectors.push(chanceSelector)'));
 assert.ok(app.includes("card.dataset.rewardChance,selected('chance',chance)"),
  'Source chance selection must share the same matcher with preview counts');
 assert.ok(app.includes('chance===\'all\'&&position===null'));
 assert.ok(app.includes("wikiChestRewardFilter.chance='all'"));
 assert.ok(app.includes("wt('Шанс в строке','Listed reward chance')"));
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-chance-filter'));
});
test('a source chance is never a server-proven chest-wide drop chance',()=>{
 const source=read('pandora-studio-chest-presentation.js');
 assert.ok(source.includes('NOT a calculated overall'));
 assert.ok(source.includes('probability across rolls'));
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes('No normalization or combined chance across independent roll groups'));
 assert.ok(app.includes("gallery.dataset.filtered=unfiltered?'false':'true'"));
});
test('real Chromium source-chance scenario remains part of mandatory suite',()=>{
 const browser=read('tests/browser-smoke.mjs');
 assert.ok(browser.includes("['chest-source-chance-1069',runChestChance1069Smoke]"));
 assert.ok(browser.includes("import {runChestChance1069Smoke}"));
});
