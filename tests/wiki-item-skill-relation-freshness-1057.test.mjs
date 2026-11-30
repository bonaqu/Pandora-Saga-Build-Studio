import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json'));
const host={};
Function('window',read('pandora-studio-encyclopedia-data.js'))(host);
const relation=(id,catalog=skills)=>host.PandoraWikiData.itemSkillRelations(id,catalog);
const copy=()=>structuredClone(skills);

test('current OS item skill links match all 35 roots, 43 item effects and 14 unique items',()=>{
 let skillCount=0,effectCount=0;
 const items=new Set();
 for(const skill of Object.values(skills)){
  const effects=skill.funcs.filter(f=>['EP_CONSUME_ITEM','EP_ADDITION_ITEM'].includes(f.ep));
  if(effects.length)skillCount++;
  effectCount+=effects.length;
  for(const f of effects)if(Number.isSafeInteger(f.fv1[3])&&f.fv1[3]>0)
   items.add(f.fv1[3]);
 }
 assert.deepEqual([skillCount,effectCount,items.size],[35,43,14]);
 const links=new Set();
 for(const id of items)for(const row of relation(id)){
  assert.equal(skills[row.id].id,Number(row.id));
  assert.ok(row.consumes.includes(id)||row.produces.includes(id));
  assert.ok(!links.has(id+':'+row.id));links.add(id+':'+row.id);
 }
 assert.equal(links.size,43);
});
test('the two source item families produce exact consumed and crafted quantities',()=>{
 const source=skills[220002001];
 const links=[50022,65011,50056].map(id=>relation(id)
  .find(x=>x.id==='220002001'));
 assert.ok(links.every(Boolean));
 assert.equal(links[0].consumedQuantities[50022],1);
 assert.equal(links[1].consumedQuantities[65011],1);
 assert.equal(links[2].producedQuantities[50056],1);
 assert.deepEqual(links[0].consumes,[50022,65011]);
 assert.deepEqual(links[0].produces,[50056]);
 assert.equal(source.id,220002001);
});
test('same-object source item ID reassignment removes old and adds new links',()=>{
 const catalog=copy(),skill=220001001;
 assert.ok(relation(50056,catalog).some(row=>row.id===String(skill)));
 const fx=catalog[skill].funcs.find(x=>x.ep==='EP_CONSUME_ITEM');
 fx.fv1[3]=50057;
 assert.ok(!relation(50056,catalog).some(row=>row.id===String(skill)));
 assert.ok(relation(50057,catalog).some(row=>row.id===String(skill)));
 fx.fv1[3]=50056;
 assert.ok(relation(50056,catalog).some(row=>row.id===String(skill)));
});
test('same-object numeric quantity changes show the actual new count, including no count',()=>{
 const catalog=copy(),skill=220001001;
 const fx=catalog[skill].funcs.find(x=>x.ep==='EP_CONSUME_ITEM');
 const count=()=>relation(50056,catalog)
  .find(row=>row.id===String(skill)).consumedQuantities[50056];
 assert.equal(count(),1);
 fx.fv2[3]=4;assert.equal(count(),4);
 fx.fv2[3]=-1;assert.equal(relation(50056,catalog)
  .find(row=>row.id===String(skill)),undefined,
  'Invalid amount must not leave a phantom material link');
 fx.fv2[3]=1;assert.equal(count(),1);
});
test('same-object skill name, deletion and restoration invalidate relation cache',()=>{
 const catalog=copy(),id=220001001,name=catalog[id].name;
 const find=()=>relation(50056,catalog).find(x=>x.id===String(id));
 assert.equal(find().name,name);
 catalog[id].name='Новое название навыка';
 assert.equal(find().name,'Новое название навыка');
 const before=catalog[id].funcs;
 catalog[id].funcs=before.filter(x=>x.ep!=='EP_CONSUME_ITEM');
 assert.equal(find(),undefined);
 catalog[id].funcs=before;catalog[id].name=name;
 assert.equal(find().name,name);
});
test('adding a source output link to the same catalog builds the reverse recipe',()=>{
 const catalog=copy(),id=220001001,item=50021;
 assert.ok(!relation(item,catalog).some(x=>x.id===String(id)));
 catalog[id].funcs.push({ep:'EP_ADDITION_ITEM',dir:'TARGET',
  fv1:[0,0,0,item],fv2:[0,0,0,2]});
 const row=relation(item,catalog).find(x=>x.id===String(id));
 assert.ok(row);
 assert.deepEqual(row.producedQuantities,{[item]:2});
 catalog[id].funcs.pop();
 assert.ok(!relation(item,catalog).some(x=>x.id===String(id)));
});
test('mismatched skill-map IDs and invalid material IDs fail closed',()=>{
 const catalog=copy(),id=220001001;
 const find=()=>relation(50056,catalog).find(x=>x.id===String(id));
 assert.ok(find());
 catalog[id].id=id+1;assert.equal(find(),undefined);
 catalog[id].id=id;assert.ok(find());
 const fx=catalog[id].funcs.find(x=>x.ep==='EP_CONSUME_ITEM');
 fx.fv1[3]='50056';assert.equal(find(),undefined);
 fx.fv1[3]=50056;assert.ok(find());
 const corrupted={...catalog,['not-an-id']:{id:5,name:'forged',
  funcs:[{ep:'EP_CONSUME_ITEM',dir:'CASTER',
   fv1:[0,0,0,50056],fv2:[0,0,0,1]}]}};
 assert.ok(!relation(50056,corrupted).some(x=>x.id==='not-an-id'));
});
test('each returned relation is a defensive copy, with no source mutation',()=>{
 const before=JSON.stringify(skills),first=relation(50056);
 assert.ok(first.length>0);
 const old=JSON.stringify(relation(50056));
 first[0].consumes.push(123456);
 first[0].produces.push(123456);
 first[0].consumedQuantities[50056]=9000;
 first[0].producedQuantities[50056]=9000;
 first.splice(0,first.length);
 assert.equal(JSON.stringify(relation(50056)),old);
 assert.equal(JSON.stringify(skills),before);
});
test('the two user-visible Wiki relation call sites remain source-only and Book-independent',()=>{
 const app=read('pandora-studio-app.js');
 const index=read('pandora-studio-encyclopedia-data.js');
 const book=read('pandora-studio-hero-book.js');
 assert.equal((app.match(/itemSkillRelations/g)||[]).length,2);
 assert.match(index,/itemSkillRelationRevision/);
 assert.match(index,/EP_CONSUME_ITEM/);
 assert.match(index,/EP_ADDITION_ITEM/);
 assert.doesNotMatch(book,/itemSkillRelationRevision/);
 assert.ok(relation(999999998).length===0);
 assert.deepEqual(relation(50056,null),[]);
});
