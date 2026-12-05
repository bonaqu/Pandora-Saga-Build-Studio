import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const host={};
Function('window',readFileSync(new URL('../pandora-os-character-calculator.js',import.meta.url),'utf8'))(host);
const C=host.PandoraOSCalculator;
// Numerical fixtures for the independent shared aura channels. These are
// not invented catalogue items or a model of a hit against a target.
const modifiers=(flat,rate)=>[['fixture:aura-percent',{effects:[
 {func:'EP_AURADAMAGE_CONST',a:flat},
 {func:'EP_AURADAMAGE_SCALE',a:rate}
]},0]];
const preview=(base,flat,rate)=>C.auraDamagePreview({
 gemstones:{auras:{fire:base}},records:modifiers(flat,rate)});

test('current published aura percentage truncates positive fractions before adding the independent flat',()=>{
 // Literal expectations from the pinned source expression, not from a copy
 // of the production helper. Source audit: OS_AURA_PERCENT_ROUNDING_AUDIT_2026-12-06.md.
 for(const [base,flat,rate,percent,known] of [
  [9,22,54,4,35],
  [10,20,54,5,35],
  [10,22,54,5,37],
  [22,22,54,11,55],
  [46,22,54,24,92],
  [12,22,58,6,40],
  [11,2,20,2,15]
 ]){
  const result=preview(base,flat,rate);
  assert.equal(result.elements.fire.percent,percent,JSON.stringify({base,flat,rate}));
  assert.equal(result.elements.fire.known,known);
  assert.equal(result.verified,false,'one confirmed stage does not verify the whole aura model');
 }
});

test('zero, integral and signed aura percentages preserve their independent additive meaning',()=>{
 for(const [base,flat,rate,percent,known] of [
  [9,2,0,0,11],
  [10,2,20,2,14],
  [22,20,50,11,53],
  [11,-2,-25,-2,7],
  [10,-2,-25,-2,6],
  [11,2,-2,0,13],
  [10,-20,0,0,-10]
 ]){
  const row=preview(base,flat,rate).elements.fire;
  assert.equal(row.percent===0?0:row.percent,percent,JSON.stringify({base,flat,rate}));
  assert.equal(row.known,known,'no target minimum-damage clamp belongs in this stage');
 }
 assert.deepEqual(preview(0,22,54).elements,{},'flat and rate cannot invent an absent aura');
});

test('rounding update preserves unsafe intermediate rejection and unaffected neighboring auras',()=>{
 for(const [base,flat,rate] of [
  [2**52,0,2],
  [Number.MAX_SAFE_INTEGER,1,-1],
  [Number.MAX_SAFE_INTEGER,-100,1]
 ]){
  const records=modifiers(flat,rate),before=JSON.stringify(records);
  const result=C.auraDamagePreview({gemstones:{auras:{fire:base,ice:10}},records});
  assert.equal(result.elements.fire,undefined,JSON.stringify({base,flat,rate}));
  assert.ok(Number.isSafeInteger(result.elements.ice.known));
  assert.equal(JSON.stringify(records),before);
 }
});

test('a late flat cancellation cannot hide an unsafe primary base-plus-percent intermediate',()=>{
 // Synthetic numeric boundary, not a value from the live game catalogue.
 // The numerator and base+flat fit, but the primary base+percent order does
 // not. Its rounded binary value must not be made trustworthy by a later flat.
 const records=modifiers(-9007199254740990,1);
 const result=C.auraDamagePreview({
  gemstones:{auras:{fire:9007199254740990,ice:10}},records});
 assert.equal(result.elements.fire,undefined);
 assert.equal(result.elements.ice.known,-9007199254740980,
  'an independently safe neighboring element remains available');
});
