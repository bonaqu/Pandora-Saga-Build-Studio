import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const gear=(id,effects)=>['item:'+id,{id,effects},0];
const bow={slot:'weapon',kind:'BOW',range:1700};

test('source range rejects a huge finite effect and preserves adjacent valid EP',()=>{
 const rows=[gear(90360011,[
  {func:'EP_BOW_RANGE',a:1e308},
  {func:'EP_RACE_RANGE',a:5}
 ])],before=JSON.stringify(rows);
 const x=C.attackRangePreview({records:rows,weapon:bow});
 assert.equal(x.general,5);
 assert.equal(x.bow,0);
 assert.equal(x.totalRanged,1705);
 assert.equal(x.entries.length,1);
 assert.equal(JSON.stringify(rows),before);
});

test('one valid integer delta that overflows the accumulated source range is skipped',()=>{
 const rows=[gear(90360012,[
  {func:'EP_BOW_RANGE',a:Number.MAX_SAFE_INTEGER},
  {func:'EP_BOW_RANGE',a:1},
  {func:'EP_RACE_RANGE',a:5}
 ])];
 const x=C.attackRangePreview({records:rows,weapon:bow});
 assert.equal(x.bow,Number.MAX_SAFE_INTEGER);
 assert.equal(x.general,5);
 assert.equal(x.entries.length,2,'overflowing neighbor cannot be credited');
 assert.equal(x.baseRanged,1700);
 assert.equal(x.totalRanged,null,'weapon plus source range exceeds the safe magnitude');
 assert.equal(x.equipmentRanged,null);
});

test('signed cancellation cannot conceal unsafe source range accumulation',()=>{
 const x=C.attackRangePreview({records:[gear(90360013,[
  {func:'EP_RACE_RANGE',a:Number.MAX_SAFE_INTEGER},
  {func:'EP_RACE_RANGE',a:1},
  {func:'EP_RACE_RANGE',a:-Number.MAX_SAFE_INTEGER}
 ])],weapon:{slot:'weapon',kind:'1H_SWORD',range:120}});
 assert.equal(x.general,0);
 assert.equal(x.entries.length,2);
 assert.equal(x.totalMelee,120);
});

test('bounded fractional bonuses, Ranged + Carry identity and racial passive still work',()=>{
 const records=[gear(90360014,[
  {func:'EP_RACE_RANGE',a:10.25},
  {func:'EP_BOW_RANGE',a:-2.5}
 ])];
 const x=C.attackRangePreview({records,weapon:{...bow,range:1700.25},
  racialEffects:{id:900020002,range:{general:500,carry:500}}});
 assert.equal(x.general,10.25);
 assert.equal(x.bow,-2.5);
 assert.equal(x.racialRanged,500);
 assert.equal(x.totalRanged,2208);
 assert.equal(x.equipmentRanged,7.75);
 assert.equal(x.verified,false);
});

test('unsafe weapon base cannot yield fabricated permanent range',()=>{
 const x=C.attackRangePreview({records:[gear(90360015,[
  {func:'EP_RACE_RANGE',a:1}
 ])],weapon:{slot:'weapon',kind:'1H_SWORD',range:Number.MAX_SAFE_INTEGER}});
 assert.equal(x.baseMelee,Number.MAX_SAFE_INTEGER);
 assert.equal(x.totalMelee,null);
 assert.equal(x.general,1);
});
