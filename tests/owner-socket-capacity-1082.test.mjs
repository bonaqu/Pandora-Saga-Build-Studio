import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('checked-in OS items have only 0–3 source sockets',()=>{
 const source=JSON.parse(read('data/os/items.json'));
 const counts=[0,0,0,0];
 for(const rec of Object.values(source)){
  assert.ok(Number.isSafeInteger(rec.soulslot)&&rec.soulslot>=0&&rec.soulslot<=3,
   'Unexpected item '+rec.id+' capacity');
  counts[rec.soulslot]++;
 }
 assert.deepEqual(counts,[792,280,67,21]);
 assert.equal(source['13041'].soulslot,1);
 assert.equal(source['21001'].soulslot,0);
});
test('owner item-slot edit reads source default and enforces 0–3 before D1',()=>{
 const app=read('pandora-studio-app.js'),worker=read('worker/index.js');
 assert.match(app,/typeof val==='string'&&\/\^\[0-3\]\$\/\.test\(val\)/);
 assert.match(app,/strictInteger:Boolean\(slotMatch\)/);
 assert.match(app,/String\(itemWithOverrides\(defaultItem\)\.soulslot\?\?''\)/);
 assert.match(app,/slotEdit\?h\('input',\{type:'number',min:'0',max:'3'/);
 assert.match(app,/if\(next===baseline\)/);
 assert.match(worker,/Invalid socket count \(0-3\)/);
 assert.doesNotMatch(worker,/Invalid socket count \(0-32\)/);
});
