import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const host={};
Function('window',read('pandora-studio-wiki-skill-insights.js'))(host);
const compare=(id,map=skills)=>host.PandoraWikiSkillInsights
 .prerequisiteParameterComparison({skillCatalog:map,id});

const expected=new Map([
 [100002002,[['cooldown',10,0.5]]],
 [213603002,[['mana',15,32],['cast',1,2],['cooldown',5,10]]],
 [310001002,[['cast',1,0]]],
 [410014003,[['mana',112,287]]],
 [420001002,[['cooldown',7,4]]],
 [420004002,[['cast',5,1]]],
 [420005002,[['cast',3.5,2],['cooldown',10,12]]],
 [420006002,[['cooldown',120,20]]],
 [420007101,[['cast',7,4]]],
 [430001003,[['mana',32,50]]]
]);
test('all ten changed source prerequisite pairs show exact signed values, not damage',()=>{
 const found=Object.keys(skills).map(Number).filter(id=>
  compare(id)?.changes.some(row=>['mana','cast','cooldown'].includes(row.key)));
 assert.deepEqual(found,[...expected.keys()].sort((a,b)=>a-b));
 for(const [id,diff] of expected){
  const row=compare(id),source=skills[id],parent=skills[source.prereq];
  assert.equal(row.skillId,id);assert.equal(row.previousId,source.prereq);
  assert.equal(row.sourceOnly,true);
  assert.equal(row.certainty,'catalog-parameters-only');
  assert.equal(row.finalDamage,null);
  assert.deepEqual(row.changes.filter(x=>['mana','cast','cooldown'].includes(x.key))
   .map(x=>[x.key,x.before,x.after]),diff);
  for(const x of row.changes){
   assert.equal(x.before,parent[x.key]);assert.equal(x.after,source[x.key]);
  }
 }
});
test('unchanged, nonlearnable, missing and sentinel-linked skills show no invented comparison',()=>{
 for(const id of [310004003,240002002,213701001,1,0,-1])
  assert.equal(compare(id),null,String(id));
 assert.equal(compare(420004002,{}),null);
 assert.equal(host.PandoraWikiSkillInsights.prerequisiteParameterComparison({}),null);
});
test('every one of the source 571 skills is either precisely sourced or omitted',()=>{
 const before=JSON.stringify(skills);
 const seen=new Set();
 for(const entry of Object.values(skills)){
  const row=compare(entry.id);
  if(!row)continue;
  assert.ok(!seen.has(row.skillId));seen.add(row.skillId);
  assert.equal(entry.prereq,row.previousId);
  assert.equal(entry.learnable,true);
  assert.equal(skills[row.previousId].learnable,true);
  assert.ok(row.changes.length>=1&&row.changes.length<=6);
  assert.ok(row.changes.every(x=>Number.isFinite(x.before)&&Number.isFinite(x.after)&&x.before!==x.after));
 }
 assert.equal(seen.size,25);
 assert.equal(JSON.stringify(skills),before,'inspection must not modify current D1-source fixture');
});
test('modified missing parent and forged or corrupt source parameters fail closed',()=>{
 const id=420005002,root=skills[id],prev=skills[root.prereq];
 const variants=[
  [s=>{s[id].prereq=420005003;}],
  [s=>{s[id].prereq=0;}],
  [s=>{s[id].prereq=null;}],
  [s=>{s[id].prereq=id;}],
  [s=>{s[id].prereq='420005001';}],
  [s=>{s[id].learnable=false;}],
  [s=>{s[id].id=id+1;}],
  [s=>{s[id].charLevel=56;}],
  [s=>{s[id].charLevel=null;}],
  [s=>{s[prev.id].id=prev.id+1;}],
  [s=>{s[prev.id].learnable=false;}],
  [s=>{s[prev.id].mana=-1;}],
  [s=>{s[prev.id].cast='3.5';}],
  [s=>{s[id].cooldown=Infinity;}],
  [s=>{s[id].mana=1000001;}],
  [s=>{s[id].cast=NaN;}],
  [s=>{s[id].mana=prev.mana;s[id].cast=prev.cast;s[id].cooldown=prev.cooldown;
   s[id].charLevel=prev.charLevel;s[id].range=prev.range;}]
 ];
 for(const [mutate] of variants){
  const s={...skills,[id]:structuredClone(root),[prev.id]:structuredClone(prev)};
  mutate(s);
  assert.equal(compare(id,s),null,'Malformed or unchanged predecessor proof passed');
 }
});
test('live source edits update numeric differences without any cached stale value',()=>{
 const id=420006002,old=compare(id);
 const copy={...skills,[id]:structuredClone(skills[id])};
 copy[id].cooldown=80;
 assert.deepEqual(compare(id,copy).changes.filter(change=>change.key==='cooldown'),
  [{key:'cooldown',before:120,after:80}]);
 assert.deepEqual(compare(id).changes,old.changes);
});
test('RU/EN wiki uses source comparisons only; Book and D1 remain unchanged',()=>{
 const app=read('pandora-studio-app.js');
 const wiki=read('pandora-studio-wiki-skill-insights.js');
 const book=read('pandora-studio-hero-book.js');
 assert.match(app,/prerequisiteParameterComparison/);
 assert.match(app,/Сравнение с предыдущим умением/);
 assert.match(app,/Comparison with prerequisite skill/);
 assert.match(app,/Это не расчёт итогового боевого эффекта/);
 assert.match(app,/This is not a final combat-effect calculation/);
 assert.match(wiki,/catalog-parameters-only/);
 assert.doesNotMatch(book,/prerequisiteParameterComparison/);
});
