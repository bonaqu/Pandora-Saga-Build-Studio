import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogIconRows} from '../scripts/icon-catalog-identities.mjs';
import {isWebP} from '../scripts/icon-utils.mjs';

const root=new URL('../',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('assets/os-icon-manifest.json',root),'utf8'));
const read=name=>JSON.parse(readFileSync(new URL('data/os/'+name+'.json',root),'utf8'));
const expectedSources=catalogIconRows({items:read('items'),skills:read('skills'),
 souls:read('souls')});

test('archived OS icons have complete, consistent source coverage metadata',()=>{
 const {count,icons,missing}=manifest;
 assert.equal(count.expected,expectedSources.length,
  'Every source icon identity must have a present or missing record');
 const paths=Object.values(icons).flatMap(v=>Object.values(v));
 assert.equal(paths.length,count.present);
 assert.equal(count.expected-count.present,count.missing);
 assert.ok(count.present>=1100,'original icon archive unexpectedly lost');
 assert.equal(new Set(paths).size,paths.length,'every asset path is unique');
 assert.equal(missing.length,count.missing,'every unavailable source has an explicit record');
 assert.equal(count.known404,missing.filter(x=>x.error==='HTTP 404').length,
  'Only observed original HTTP 404 evidence');
 assert.equal(count.unverified,missing.filter(x=>x.error==='Not attempted').length,
  'Unprobed source originals must remain distinguishable');
 assert.ok(count.present>=1189,'Previously verified originals cannot disappear');
 assert.equal(icons.items.I_018017_00,'assets/items/icons/I_018017_00.webp');
 assert.equal(icons.items.I_051036_00,'assets/items/icons/I_051036_00.webp');
 const failures=new Set();
 for(const row of missing){
  const key=row.kind+'/'+row.stem;
  assert.equal(failures.has(key),false,'duplicate missing '+key);
  failures.add(key);
  assert.ok(['HTTP 404','Not attempted'].includes(row.error),
   'Unprobed originals must never be attributed fabricated HTTP 404 results');
 }
});

test('every manifest entry points to actual verified WebP with its own skill, item or Soul filename',()=>{
 for(const [kind,entries] of Object.entries(manifest.icons)){
  assert.ok(['skills','items','souls'].includes(kind));
  for(const [stem,path] of Object.entries(entries)){
   assert.equal(path,'assets/'+kind+'/icons/'+stem+'.webp');
   assert.match(stem,/^[a-zA-Z0-9_-]{1,120}$/);
   assert.ok(isWebP(readFileSync(new URL(path,root))),path);
  }
 }
 assert.ok(Object.keys(manifest.icons.souls).length>0,
  'original Souls must use shared OS item source and self-hosted Soul filenames');
});

test('all 14 ice weapons use their exact local OS artwork, independent of fire weapons',()=>{
 const items=read('items');
 const images=new Set();
 for(const id of [251,451,651,851,1051,1251,1492,1651,1861,2041,2261,2441,2651,2851]){
  const stem=items[id].icon;
  assert.equal(stem,'I_'+String(id).padStart(6,'0')+'_00');
  const path=manifest.icons.items[stem];
  assert.equal(path,'assets/items/icons/'+stem+'.webp');
  const image=readFileSync(new URL(path,root));
  assert.ok(isWebP(image),path);
  const firePath=manifest.icons.items[items[id+1].icon];
  assert.ok(!image.equals(readFileSync(new URL(firePath,root))),'Fire artwork on ice weapon '+id);
  images.add(image.toString('base64'));
 }
 assert.equal(images.size,14);
});
