import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const host={};
Function('window',read('pandora-studio-encyclopedia-data.js'))(host);
Function('window',read('pandora-studio-wiki-skill-insights.js'))(host);
const successor=(id,catalog=skills)=>host.PandoraWikiData.skillSuccessors(id,catalog);
const compare=(id,catalog=skills,successorIds=successor(id,catalog))=>
 host.PandoraWikiSkillInsights.successorParameterComparisons({
  skillCatalog:catalog,id,successorIds});
const expected=[100002002,213603002,310001002,410014003,420001002,
 420004002,420005002,420006002,420007101,430001003];
test('all ten changed source pairs have reciprocal source-only successor comparisons',()=>{
 const rows=expected.map(id=>{
  const root=skills[id].prereq;
  assert.ok(successor(root).includes(id),'No exact class-matched successor '+id);
  const pair=compare(root).find(x=>x.skillId===id);
  assert.ok(pair,'Lost source comparison for '+id);
  assert.equal(pair.previousId,root);
  assert.equal(pair.sourceOnly,true);
  assert.equal(pair.finalDamage,null);
  assert.equal(pair.certainty,'catalog-parameters-only');
  assert.deepEqual(pair.changes,
   host.PandoraWikiSkillInsights.prerequisiteParameterComparison({
    skillCatalog:skills,id}).changes);
  return id;
 });
 assert.deepEqual(rows,expected);
});
test('all 571 source IDs keep exactly ten cost/time-changing successors',()=>{
 const initial=JSON.stringify(skills);
 const seen=new Set();
 for(const s of Object.values(skills)){
  const linked=successor(s.id);
  assert.ok(linked.every(next=>skills[next].prereq===s.id));
  for(const row of compare(s.id).filter(row=>
   row.changes.some(change=>['mana','cast','cooldown'].includes(change.key)))){
   assert.equal(row.previousId,s.id);
   assert.ok(linked.includes(row.skillId));
   assert.ok(!seen.has(row.skillId));
   seen.add(row.skillId);
  }
 }
 assert.deepEqual([...seen].sort((a,b)=>a-b),expected);
 assert.equal(JSON.stringify(skills),initial);
});
test('same-object prerequisite reassignment immediately invalidates Wiki navigation',()=>{
 const catalog=structuredClone(skills);
 assert.deepEqual(successor(420004001,catalog),[420004002]);
 assert.ok(successor(420006001,catalog).includes(420006002));
 catalog[420004002].prereq=420006001;
 assert.deepEqual(successor(420004001,catalog),[]);
 assert.deepEqual(successor(420006001,catalog),[420004002,420006002]);
 assert.deepEqual(compare(420004001,catalog),[]);
 catalog[420004002].prereq=420004001;
 assert.deepEqual(successor(420004001,catalog),[420004002]);
 assert.ok(compare(420004001,catalog).some(x=>x.skillId===420004002));
});
test('same-object class flags, learnability, and parent identity invalidate cached links',()=>{
 const catalog=structuredClone(skills);
 const parent=420005001,child=420005002;
 assert.ok(successor(parent,catalog).includes(child));
 catalog[child].classes.CONJURER=0;
 assert.ok(!successor(parent,catalog).includes(child));
 catalog[child].classes.CONJURER=1;
 assert.ok(successor(parent,catalog).includes(child));
 catalog[child].learnable=false;
 assert.ok(!successor(parent,catalog).includes(child));
 catalog[child].learnable=true;
 assert.ok(successor(parent,catalog).includes(child));
 catalog[parent].id=parent+1;
 assert.ok(!successor(parent,catalog).includes(child));
 catalog[parent].id=parent;
 assert.ok(successor(parent,catalog).includes(child));
 catalog[child].id=child+1;
 assert.ok(!successor(parent,catalog).includes(child));
 catalog[child].id=child;
 assert.ok(successor(parent,catalog).includes(child));
});
test('comparison fails closed for manipulated successor IDs, missing skill and no shared class',()=>{
 assert.deepEqual(compare(420004001,skills,[420005002]),[]);
 assert.deepEqual(compare(420004001,skills,[420004002,420004002]).map(x=>x.skillId),[420004002]);
 assert.deepEqual(compare(420004001,skills,[420004003]),[]);
 assert.deepEqual(compare(420004001,skills,[]),[]);
 assert.deepEqual(compare(213701001),[]);
 assert.deepEqual(compare(-1),[]);
 assert.deepEqual(compare(420004001,skills,null),[]);
 const catalog={...skills,[420004002]:structuredClone(skills[420004002])};
 catalog[420004002].classes={};
 assert.deepEqual(compare(420004001,catalog,[420004002]),[]);
 catalog[420004002].classes={CONJURER:1};
 catalog[420004002].mana='59';
 assert.deepEqual(compare(420004001,catalog,[420004002]),[]);
});
test('mutating source costs in place is immediately visible in both directions',()=>{
 const catalog=structuredClone(skills);
 const root=420006001,child=420006002;
 assert.deepEqual(compare(root,catalog).find(x=>x.skillId===child).changes.filter(x=>x.key==='cooldown'),
  [{key:'cooldown',before:120,after:20}]);
 catalog[child].cooldown=60;
 assert.deepEqual(compare(root,catalog).find(x=>x.skillId===child).changes.filter(x=>x.key==='cooldown'),
  [{key:'cooldown',before:120,after:60}]);
 catalog[child].cooldown=120;
 assert.deepEqual(compare(root,catalog).find(x=>x.skillId===child).changes,
  [{key:'charLevel',before:0,after:50}]);
 assert.ok(successor(root,catalog).includes(child));
});
test('successor navigator keeps defensive copies and is stable across non-lineage edits',()=>{
 const catalog=structuredClone(skills),root=420005001;
 const first=successor(root,catalog);
 first.push(999999998);
 assert.ok(!successor(root,catalog).includes(999999998));
 catalog[420005002].desc='editorial change unrelated to lineage';
 assert.ok(successor(root,catalog).includes(420005002));
 assert.deepEqual(compare(root,catalog).map(x=>x.skillId),[420005002]);
});
test('RU/EN successor source values stay in Wiki, not Book or Cloudflare',()=>{
 const app=read('pandora-studio-app.js');
 const wiki=read('pandora-studio-wiki-skill-insights.js');
 const idx=read('pandora-studio-encyclopedia-data.js');
 const book=read('pandora-studio-hero-book.js');
 assert.match(app,/Параметры следующих умений/);
 assert.match(app,/Next skill parameters/);
 assert.match(app,/Доступность улучшений и итоговый боевой результат не проверены/);
 assert.match(app,/Upgrade availability and final combat results are unverified/);
 assert.match(app,/successorParameterComparisons/);
 assert.match(wiki,/catalog-parameters-only/);
 assert.match(idx,/skillLineageRevision/);
 assert.doesNotMatch(book,/successorParameterComparisons/);
});
