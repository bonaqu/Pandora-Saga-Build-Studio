import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const host={};
Function('window',readFileSync(new URL('../pandora-studio-encyclopedia-catalog.js',
 import.meta.url),'utf8'))(host);
const wiki=host.PandoraWikiCatalog;
const original=Object.fromEntries(wiki.keys.map(key=>[
 key,JSON.parse(readFileSync(new URL('../data/os/'+key+'.json',import.meta.url),'utf8'))
]));
const fixture=()=>structuredClone(original);

test('all OS monster-drop refine intervals and trade recipe groups are source-valid',()=>{
 const rows=Object.values(original.drops).flatMap(group=>
  [...(group.d||[]),...(group.s||[])]);
 assert.equal(rows.length,1325);
 assert.ok(rows.every(row=>row.lo<=row.hi));
 assert.equal(original.trades.trades.length,original.meta.counts.trades);
 assert.ok(original.trades.trades.every(recipe=>
  new Set((recipe.mats||[]).map(row=>String(row.i))).size===(recipe.mats||[]).length&&
  new Set((recipe.npc||[]).map(String)).size===(recipe.npc||[]).length));
 assert.doesNotThrow(()=>wiki.validate(fixture()));
});

test('exchange 347 links a Rice Cake Knife to 25 Snowflakes and all twelve bilingual NPCs',()=>{
 const en=JSON.parse(readFileSync(new URL('../data/os/strings.en.json',import.meta.url),'utf8'));
 const offers=original.trades.trades.filter(row=>row.id===347);
 assert.equal(offers.length,1);
 const [trade]=offers;
 assert.equal(trade.i,298);
 assert.equal(trade.honor,0);
 assert.equal(trade.gold,0);
 assert.deepEqual(trade.mats,[{i:300006,n:25}]);
 assert.deepEqual([...trade.npc].sort((a,b)=>a-b),[2,3,32,33,34,35,475,702,715,736,740,972]);
 for(const id of trade.npc){
  assert.ok(original.trades.npcs[id]?.name);
  assert.ok(en.tradeNpcs[id]?.n);
 }
 assert.equal(original.trades.npcs[715].name,'Риллт');
 assert.equal(en.tradeNpcs[715].n,'Rillt');
 assert.equal(original.items[trade.i].name,'Нож для рисовых пирожных');
 assert.equal(en.items[trade.i].n,'Rice Cake Knife');
 assert.equal(original.items[trade.mats[0].i].name,'Снежинка');
 assert.equal(en.items[trade.mats[0].i].n,'Snowflake');
});

test('an inverted monster refinement range is not accepted as live source',()=>{
 const data=fixture();
 const drop=Object.values(data.drops).find(group=>group.d?.length).d[0];
 drop.lo=6;drop.hi=3;
 assert.throws(()=>wiki.validate(data),/диапазон улучшения добычи монстра/);
});

test('duplicate trade ingredients cannot double-charge an apparently valid item',()=>{
 const data=fixture();
 const recipe=data.trades.trades.find(row=>row.mats?.length);
 recipe.mats.push({...recipe.mats[0]});
 assert.throws(()=>wiki.validate(data),/повторный материал обмена NPC/);
});

test('repeated NPC in one trade recipe does not create duplicate offer links',()=>{
 const data=fixture();
 const recipe=data.trades.trades.find(row=>row.npc?.length);
 recipe.npc.push(recipe.npc[0]);
 assert.throws(()=>wiki.validate(data),/повторный NPC обмена/);
});

test('different NPCs and different recipes may still offer same item',()=>{
 const data=fixture();
 const recipe=data.trades.trades.find(row=>row.npc?.length);
 // This adds a legitimate distinct NPC already present in the source.
 const alternative=Object.keys(data.trades.npcs).find(id=>
  !recipe.npc.includes(Number(id)));
 assert.ok(alternative);
 recipe.npc.push(Number(alternative));
 assert.doesNotThrow(()=>wiki.validate(data));
});
