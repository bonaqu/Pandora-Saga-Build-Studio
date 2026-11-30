import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skills=JSON.parse(read('data/os/skills.json')),host={};
Function('window',read('pandora-studio-encyclopedia-data.js'))(host);
const relation=(item,catalog)=>host.PandoraWikiData.itemSkillRelations(item,catalog);
const copy=()=>structuredClone(skills);
const active=(catalog,item=50056,id=220001001)=>relation(item,catalog)
 .find(row=>row.id===String(id));

test('all 43 real OS source material/output effects are strict canonical vectors',()=>{
 let count=0;
 for(const skill of Object.values(skills))
  for(const f of skill.funcs)
   if(['EP_CONSUME_ITEM','EP_ADDITION_ITEM'].includes(f.ep)){
    count++;
    assert.deepEqual(Object.keys(f).sort(),['dir','ep','fv1','fv2']);
    assert.ok(f.ep==='EP_ADDITION_ITEM'?f.dir==='TARGET':
     ['CASTER','TARGET'].includes(f.dir));
    assert.deepEqual(f.fv1.slice(0,3),[0,0,0]);
    assert.deepEqual(f.fv2.slice(0,3),[0,0,0]);
    assert.ok(Number.isSafeInteger(f.fv1[3])&&f.fv1[3]>0);
    assert.ok(Number.isSafeInteger(f.fv2[3])&&f.fv2[3]>0);
   }
 assert.equal(count,43);
});
test('in-place wrong direction removes links and restores source after correction',()=>{
 const catalog=copy(),fx=catalog[220001001].funcs.find(x=>x.ep==='EP_CONSUME_ITEM');
 assert.equal(active(catalog).consumedQuantities[50056],1);
 fx.dir='UNKNOWN';assert.equal(active(catalog),undefined);
 fx.dir='CASTER';assert.equal(active(catalog).consumedQuantities[50056],1);
 const output=catalog[220002001].funcs.find(x=>x.ep==='EP_ADDITION_ITEM');
 assert.ok(active(catalog,50056,220002001));
 output.dir='CASTER';assert.equal(active(catalog,50056,220002001),undefined);
 output.dir='TARGET';assert.ok(active(catalog,50056,220002001));
});
test('all six reserved FV positions invalidate and revalidate on the same catalog',()=>{
 const catalog=copy(),fx=catalog[220001001].funcs.find(x=>x.ep==='EP_CONSUME_ITEM');
 for(const vector of ['fv1','fv2'])for(let i=0;i<3;i++){
  const initial=fx[vector][i];
  fx[vector][i]=i+1;assert.equal(active(catalog),undefined,vector+'['+i+']');
  fx[vector][i]=initial;assert.ok(active(catalog));
 }
});
test('invalid quantity types and ranges fail closed, not as phantom item links',()=>{
 const catalog=copy(),fx=catalog[220001001].funcs.find(x=>x.ep==='EP_CONSUME_ITEM');
 for(const value of [-1,0,0.5,'1',null,undefined,Number.MAX_SAFE_INTEGER+1]){
  fx.fv2[3]=value;assert.equal(active(catalog),undefined,String(value));
 }
 fx.fv2[3]=3;assert.equal(active(catalog).consumedQuantities[50056],3);
});
test('wrong item IDs and unexpected source keys are rejected and reversible',()=>{
 const catalog=copy(),fx=catalog[220001001].funcs.find(x=>x.ep==='EP_CONSUME_ITEM');
 for(const value of [0,-5,1.5,'50056',null]){
  fx.fv1[3]=value;assert.equal(active(catalog),undefined,String(value));
 }
 fx.fv1[3]=50056;
 fx.forged=true;assert.equal(active(catalog),undefined);
 delete fx.forged;assert.ok(active(catalog));
});
test('invalid item effect is isolated from other valid source materials and outputs',()=>{
 const catalog=copy(),s=catalog[220002001],a=s.funcs.find(f=>f.ep==='EP_CONSUME_ITEM');
 assert.ok(active(catalog,65011,220002001));
 a.fv2[3]=0;
 assert.equal(active(catalog,50022,220002001),undefined);
 assert.ok(active(catalog,65011,220002001));
 assert.ok(active(catalog,50056,220002001));
});
test('safe integer quantity aggregation refuses overflow without breaking valid items',()=>{
 const catalog={'1':{id:1,name:'Synthetic',funcs:[
  {ep:'EP_CONSUME_ITEM',dir:'CASTER',fv1:[0,0,0,9],fv2:[0,0,0,2]},
  {ep:'EP_CONSUME_ITEM',dir:'TARGET',fv1:[0,0,0,9],fv2:[0,0,0,3]}
 ]}};
 assert.deepEqual(active(catalog,9,1).consumedQuantities,{'9':5});
 catalog['1'].funcs[1].fv2[3]=Number.MAX_SAFE_INTEGER;
 assert.deepEqual(active(catalog,9,1).consumedQuantities,{'9':2});
});
test('bad material effects never mutate game JSON, Hero Book, or combat formulas',()=>{
 const original=JSON.stringify(skills),catalog=copy();
 catalog[220001001].funcs.find(f=>f.ep==='EP_CONSUME_ITEM').dir='OTHER';
 assert.equal(active(catalog),undefined);
 assert.equal(JSON.stringify(skills),original);
 const book=read('pandora-studio-hero-book.js');
 assert.doesNotMatch(book,/canonicalSkillItemEffect/);
 assert.match(read('pandora-studio-encyclopedia-data.js'),/canonicalSkillItemEffect/);
});
