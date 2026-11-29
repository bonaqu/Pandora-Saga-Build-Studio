import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const source=JSON.parse(read('data/os/unison.json'));
const items=JSON.parse(read('data/os/items.json'));
const rootId=980001,childId=980002;
const effect=(p,c,func='EP_ARMORCLASS_CONST')=>({
 func,minC:1,maxC:1,minL:0,maxL:10,
 a:{f:0,p,c},b:{f:0,p:0,c:0}
});
const preview=(rows,grade=2)=>C.unisonPreview({
 records:[['item:'+rootId,{id:rootId,name:'Regression root'},grade],
  ['item:'+childId,{id:childId,name:'Regression member'},0]],
 catalog:{[rootId]:{id:rootId,members:[childId],rows}}
});

test('current checked-in unison coefficients are finite integer source magnitudes',()=>{
 const rows=Object.values(source).flatMap(set=>set.rows);
 assert.ok(Object.keys(source).length>=3&&rows.length>=9);
 for(const row of rows)
  for(const vector of [row.a,row.b])
   for(const key of ['p','c'])
    assert.ok(Number.isSafeInteger(vector[key]),row.func+' '+key);
});

test('verified current four-companion set preserves its level-five magnitudes',()=>{
 const set=source['12081'];
 assert.ok(set&&set.members.length===4);
 const records=[['item:12081',items['12081'],5],
  ...set.members.map(id=>['item:'+id,items[String(id)],0])];
 const result=C.unisonPreview({records,catalog:source});
 const row=result.active.find(x=>x.id===12081);
 assert.ok(row);
 assert.equal(row.companionCount,4);
 assert.deepEqual(row.effects.filter(x=>x.func==='EP_MAXMANA_CONST').map(x=>x.a),[200,40]);
 assert.ok(row.effects.some(x=>x.func==='EP_ARMORCLASS_CONST'&&x.a===4));
 assert.equal(result.pending.filter(x=>x.id==='12081').length,0);
});

test('unison grade-slope overflow is not repaired by an opposite flat value',()=>{
 const maximum=Number.MAX_SAFE_INTEGER;
 const result=preview([effect(maximum,-maximum),effect(4,-4)],2);
 assert.equal(result.pending.length,1);
 assert.equal(result.pending[0].func,'EP_ARMORCLASS_CONST');
 assert.deepEqual(result.active[0].effects.map(x=>x.a),[4]);
 assert.equal(result.supplemental[0][1].effects.length,1);
});

test('unrepresentable coefficient is not silently accepted because grade is zero',()=>{
 const maximum=Number.MAX_SAFE_INTEGER;
 const result=preview([effect(maximum+1,7),effect(0,3)],0);
 assert.equal(result.pending.length,1);
 assert.deepEqual(result.active[0].effects.map(x=>x.a),[3]);
});

test('valid signed and fractional source coefficient remains a qualitative preview',()=>{
 const r=preview([effect(0.5,-4),effect(-2,9)],2);
 assert.deepEqual(r.active[0].effects.map(x=>x.a),[-3,5]);
 assert.equal(r.pending.length,0);
 assert.equal(r.active[0].companionCount,1);
});

test('source integrity check does not mutate imported source rows or sibling bonuses',()=>{
 const rows=[effect(Number.MAX_SAFE_INTEGER,-Number.MAX_SAFE_INTEGER),
  effect(3,2,'EP_MAXMANA_CONST')];
 const snapshot=structuredClone(rows);
 const result=preview(rows,2);
 assert.deepEqual(rows,snapshot);
 assert.equal(result.pending.length,1);
 assert.equal(result.active[0].effects[0].func,'EP_MAXMANA_CONST');
 assert.equal(result.active[0].effects[0].a,8);
});
