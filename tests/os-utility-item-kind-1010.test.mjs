import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-studio-item-presentation.js'))(env);
Function('window',read('pandora-studio-item-owner-editor.js'))(env);
const items=JSON.parse(read('data/os/items.json'));
const P=env.PandoraItemPresentation,E=env.PandoraStudioItemOwnerEditor;
const resourceIds=[66001,66002,66003,66004,66005,66006,66007,66008,66009,66010];

test('the 48 source-defined item kinds all have exact RU/EN names',()=>{
 const kinds=new Set(Object.values(items).map(item=>item.kind));
 assert.equal(kinds.size,48);
 for(const lang of ['ru','en']){
  const rows=P.kindOptions(lang);
  assert.equal(new Set(rows.map(x=>x.value)).size,rows.length);
  for(const kind of kinds)assert.ok(rows.some(x=>x.value===kind),
   'Missing '+lang+' type '+kind);
 }
});

test('ten verified construction and crystal items display their own type, not generic Item',()=>{
 for(const id of resourceIds){
  const row=items[id];
  assert.equal(row.kind,'UTENSIL');
  assert.equal(P.kind(row,'ru'),'Специальный ресурс');
  assert.equal(P.kind(row,'en'),'Utility material');
 }
 assert.equal(P.kind(items['12612'],'ru'),'Броня');
 assert.equal(P.kind(items['12612'],'en'),'Armor');
});

test('owner D1 override parser accepts legitimate UTENSIL kind without broadening unknown kinds',()=>{
 for(const id of resourceIds){
  const source={['itemedit.'+id]:JSON.stringify({kind:'UTENSIL'})};
  assert.equal(E.ownPatch(source,id).kind,'UTENSIL');
 }
 for(const bad of ['MEDKIT','ORE_SUPER','UTENSIL_EXTRA',null,7]){
  assert.equal(E.ownPatch({'itemedit.66004':JSON.stringify({kind:bad})},66004).kind,
   undefined,'Unsupported invented kind '+String(bad));
 }
 const preexisting=E.ownPatch({'itemedit.13041':JSON.stringify({kind:'TORSO'})},13041);
 assert.equal(preexisting.kind,'TORSO');
});
