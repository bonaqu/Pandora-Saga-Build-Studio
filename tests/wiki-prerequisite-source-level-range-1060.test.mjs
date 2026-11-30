import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json')),host={};
Function('window',read('pandora-studio-wiki-skill-insights.js'))(host);
Function('window',read('pandora-studio-encyclopedia-data.js'))(host);
const comparison=(id,source=skills)=>host.PandoraWikiSkillInsights
 .prerequisiteParameterComparison({skillCatalog:source,id});
const successor=(id,source=skills)=>host.PandoraWikiData.skillSuccessors(id,source);
const compareNext=(id,source=skills)=>host.PandoraWikiSkillInsights
 .successorParameterComparisons({skillCatalog:source,id,successorIds:successor(id,source)});
const clone=()=>structuredClone(skills);

test('571 OS skills: exactly 25 distinct changed pairs, 21 level, 4 mastery, 1 direct range',()=>{
 const found=Object.values(skills).map(row=>comparison(row.id)).filter(Boolean);
 assert.equal(found.length,25);
 const count=key=>found.filter(row=>row.changes.some(c=>c.key===key)).length;
 assert.deepEqual([count('charLevel'),count('reqLevel'),count('range')],[21,4,1]);
 assert.deepEqual(found.filter(row=>row.changes.some(c=>c.key==='range'))
  .map(x=>x.skillId),[100002002]);
 for(const row of found){
  const child=skills[row.skillId],parent=skills[row.previousId];
  assert.ok(Object.keys(child.classes).some(job=>
   child.classes[job]===1&&parent.classes?.[job]===1));
  assert.equal(row.sourceOnly,true);assert.equal(row.finalDamage,null);
  for(const x of row.changes){
   assert.equal(x.before,parent[x.key]);
   assert.equal(x.after,child[x.key]);
  }
 }
});
test('all four mastery changes match exact same branch and published reqs',()=>{
 const ids=[110101002,213603002,220001003,410014003];
 const vectors=[[8,71],[26,61],[12,61],[54,71]];
 for(let i=0;i<ids.length;i++){
  const id=ids[i],row=comparison(id),child=skills[id],parent=skills[child.prereq];
  assert.deepEqual(row.changes.find(x=>x.key==='reqLevel'),
   {key:'reqLevel',before:vectors[i][0],after:vectors[i][1]});
  assert.equal(parent.reqs[0].branch,child.reqs[0].branch);
  assert.equal(parent.reqs[0].amount,parent.reqLevel);
  assert.equal(child.reqs[0].amount,child.reqLevel);
 }
});
test('level-only variants are visible in both directions as source requirements',()=>{
 for(const id of [168001003,168002002,230002004,310004002,420002002,430052002]){
  const row=comparison(id),parent=skills[id].prereq;
  assert.deepEqual(row.changes,
   [{key:'charLevel',before:skills[parent].charLevel,after:skills[id].charLevel}]);
  assert.ok(compareNext(parent).some(x=>x.skillId===id));
 }
});
test('no class overlap rejects direct comparison like the successor navigator',()=>{
 const source=clone(),parent=420005001,child=420005002;
 assert.ok(comparison(child,source));
 source[parent].classes={CONJURER:1};source[child].classes={SCOUT:1};
 assert.equal(comparison(child,source),null);
 assert.deepEqual(successor(parent,source),[]);
 source[child].classes={CONJURER:1};
 assert.ok(comparison(child,source));
 assert.ok(compareNext(parent,source).some(x=>x.skillId===child));
});
test('invalid child or parent hero levels do not create source deltas',()=>{
 const source=clone(),child=420005002,parent=420005001;
 for(const id of [parent,child]){
  const original=source[id].charLevel;
  for(const value of [-1,56,null,'50',1.5]){
   source[id].charLevel=value;
   assert.equal(comparison(child,source),null,String(id)+' '+value);
  }
  source[id].charLevel=original;assert.ok(comparison(child,source));
 }
});
test('nonmatching mastery branches, amounts or reqLevel disable only the mastery row',()=>{
 const source=clone(),id=220001003,child=source[id],parent=source[child.prereq];
 const mastery=()=>comparison(id,source)?.changes.find(x=>x.key==='reqLevel');
 assert.ok(mastery());
 parent.reqs[0].amount=13;assert.equal(mastery(),undefined);
 parent.reqs[0].amount=12;assert.ok(mastery());
 child.reqs[0].branch='unrelated';assert.equal(mastery(),undefined);
 child.reqs[0].branch='alchemy';assert.ok(mastery());
});
test('weapon-dependent and invalid range never yield a final reach claim',()=>{
 const source=clone(),id=100002002,parent=100002001;
 const range=()=>comparison(id,source).changes.find(x=>x.key==='range');
 assert.deepEqual(range(),{key:'range',before:2000,after:2500});
 source[id].rangeFromWeapon=true;assert.equal(range(),undefined);
 source[id].rangeFromWeapon=false;source[parent].range='2000';
 assert.equal(range(),undefined);
 source[parent].range=2000;assert.ok(range());
});
test('in-place owner edits update supported values without changing game JSON/Book',()=>{
 const original=JSON.stringify(skills),source=clone(),id=100002002;
 source[id].range=3000;source[id].charLevel=51;
 let row=comparison(id,source);
 assert.equal(row.changes.find(x=>x.key==='range').after,3000);
 assert.equal(row.changes.find(x=>x.key==='charLevel').after,51);
 assert.equal(JSON.stringify(skills),original);
 const app=read('pandora-studio-app.js');
 for(const key of ['skillCompareHeroLevelLabel','skillCompareMasteryLabel','skillCompareRangeLabel'])
  assert.ok(app.includes(key));
 assert.doesNotMatch(read('pandora-studio-hero-book.js'),/skillCompareMasteryLabel/);
});
