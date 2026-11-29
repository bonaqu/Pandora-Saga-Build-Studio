import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isWebP} from '../scripts/icon-utils.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const catalog=JSON.parse(read('data/os/items.json'));
const manifest=JSON.parse(read('assets/os-icon-manifest.json'));
const resource=[66001,66002,66003,66004,66005,66006,66007,66008,66009,66010];
const cosmetic=[15911307,15912305,15913305,15914305,15915305,
 15918109,15918110,15918111,15918112,15918113];
const missing=new Set((manifest.missing||[]).filter(row=>
 row.kind==='items'&&row.error==='HTTP 404').map(row=>row.stem));
test('twenty recently added items each have a canonical original icon identity',()=>{
 assert.equal(new Set([...resource,...cosmetic]).size,20);
 for(const id of [...resource,...cosmetic]){
  const item=catalog[id];
  assert.ok(item,'Missing current item '+id);
  assert.match(item.icon,/^I_[0-9]{6}_00$/);
  const local=manifest.icons.items[item.icon];
  const explicitlyMissing=missing.has(item.icon);
  assert.notEqual(Boolean(local),explicitlyMissing,
   'Every current icon is either verified artwork or an explicit source 404: '+id);
  if(local){
   assert.equal(local,'assets/items/icons/'+item.icon+'.webp');
   assert.ok(isWebP(read(local)),'Actual RIFF/WEBP bytes must exist: '+id);
  }
 }
});
test('all ten new fortress resources currently have real local original artwork',()=>{
 for(const id of resource){
  const item=catalog[id];
  assert.equal(item.kind,'UTENSIL');
  assert.equal(manifest.icons.items[item.icon],
   'assets/items/icons/'+item.icon+'.webp');
 }
});
test('all ten new decorative records remain eligible for automatic source recheck',()=>{
 for(const id of cosmetic){
  const item=catalog[id];
  assert.ok(item.kind.startsWith('DECO_'));
  const genuine=manifest.icons.items[item.icon];
  const notYetExported=missing.has(item.icon);
  assert.ok(genuine||notYetExported,
   'Do not pretend missing catalog artwork is downloaded: '+id);
  // A later official WebP is valid only after the manifest points to local
  // RIFF bytes. A prior 404 alone must never block a future bounded probe.
 }
});
