import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const host={};
Function('window',file('pandora-studio-build-library-merge.js'))(host);
const {reconcile,orderByCreation,creationStamp}=host.PandoraBuildLibraryMerge;
const id=n=>n.toString(16).repeat(32);
const build=(n,createdAt,at=createdAt)=>({
 id:id(n),name:'Build '+n,at,createdAt,
 data:{race:1,job:8,level:10}
});

test('cloud reconnection places newer saves after older cards, independently of transport order',()=>{
 const oldest=build(1,100,990),middle=build(2,200,300),newest=build(3,300,200);
 const r=reconcile({local:[newest,oldest],remote:[{id:middle.id,entry:middle}],
  newId:()=>id(4)});
 assert.deepEqual(r.merged.map(x=>x.id),[oldest.id,middle.id,newest.id]);
 assert.equal(r.merged.find(x=>x.id===oldest.id).at,990,
  'An overwritten build stays at its creation position even with a newer revision');
});

test('legacy saves without creation timestamp use at; real createdAt is never overwritten by a revision',()=>{
 const old={...build(1,100),createdAt:undefined};
 const revised={...build(2,200,990)};
 const newest=build(3,300,301);
 assert.equal(creationStamp(old),100);
 assert.equal(creationStamp(revised),200);
 const rows=[newest,revised,old];
 assert.equal(orderByCreation(rows),rows);
 assert.deepEqual(rows.map(x=>x.id),[old.id,revised.id,newest.id]);
});

test('legacy cloud refresh retains a known local creation date only for the same ID',()=>{
 const first=build(1,100,300),second=build(2,200,200);
 const {createdAt:ignored,...cloudFirst}=first;
 const remote=[{id:first.id,entry:cloudFirst},{id:second.id,entry:second}];
 const local=[first,second],before=JSON.stringify({local,remote});
 const result=reconcile({local,remote,activeId:first.id,newId:()=>id(3)});
 assert.deepEqual(result.merged.map(row=>[row.id,row.createdAt]),[
  [first.id,100],[second.id,200]]);
 assert.equal(result.activeId,first.id);assert.equal(result.copies,0);
 assert.deepEqual(result.outgoing,[]);
 assert.equal(JSON.stringify({local,remote}),before,'Merge must not edit caller snapshots');
 const again=reconcile({local:result.merged,remote,activeId:first.id,newId:()=>id(3)});
 assert.deepEqual(again,result,'Repeated legacy GET must retain the same date and order');
 const fresh=reconcile({local:[second],remote:[remote[0]],newId:()=>id(3)});
 assert.equal(Object.hasOwn(fresh.merged.find(row=>row.id===first.id),'createdAt'),false,
  'Another ID\'s date or the latest revision cannot manufacture a creation date');
});

test('cloud creation dates win and invalid local metadata never becomes history',()=>{
 const first=build(1,100,300),cloud=build(1,50,400),second=build(2,200,200);
 const result=reconcile({local:[first,second],remote:[{id:first.id,entry:cloud}],newId:()=>id(3)});
 assert.equal(result.merged.find(row=>row.id===first.id).createdAt,50);
 assert.deepEqual(result.outgoing,[second]);assert.equal(result.copies,0);
 for(const createdAt of [undefined,null,'100',-1,0.5,Number.MAX_SAFE_INTEGER+1]){
  const {createdAt:ignored,...legacy}=first;
  const merged=reconcile({local:[{...first,createdAt}],
   remote:[{id:first.id,entry:legacy}],newId:()=>id(3)});
  assert.equal(Object.hasOwn(merged.merged[0],'createdAt'),false,String(createdAt));
  assert.equal(creationStamp(merged.merged[0]),300,'Unknown dates keep the existing revision fallback');
 }
 const zero=reconcile({local:[{...first,createdAt:0}],
  remote:[{id:first.id,entry:{id:first.id,name:first.name,at:400,data:first.data}}],newId:()=>id(3)});
 assert.equal(zero.merged[0].createdAt,0,'Zero is a known date, not absence');
 for(const createdAt of [null,'100',-1,0.5,Number.MAX_SAFE_INTEGER+1]){
  const invalid={...cloud,createdAt},before=JSON.stringify(invalid);
  const known=reconcile({local:[first],remote:[{id:first.id,entry:invalid}],newId:()=>id(3)});
  assert.deepEqual(known.merged[0],{...cloud,createdAt:100});
  assert.equal(known.copies,0);assert.deepEqual(known.outgoing,[]);
  for(const local of [[],[{...first,createdAt:null}]]){
   const unknown=reconcile({local,remote:[{id:first.id,entry:invalid}],newId:()=>id(3)});
   const {createdAt:ignored,...without}=cloud;
   assert.deepEqual(unknown.merged[0],without,
    'Invalid cloud metadata is omitted without changing name, data or revision');
  }
  assert.equal(JSON.stringify(invalid),before);
 }
});

test('saved-build UI appends new cards, preserves overwritten positions and keeps the row capped at four',()=>{
 const app=file('pandora-studio-app.js');
 const css=file('pandora-studio-build-library.css');
 const save=app.slice(app.indexOf('function saveBuild('),app.indexOf('function sanitizeSharedState('));
 const library=app.slice(app.indexOf('function renderBuilds('),app.indexOf('function newId()'));
 assert.match(save,/if\(existing\)builds\.splice\(existingIndex,1,entry\)/);
 assert.match(save,/else builds\.push\(entry\)/);
 assert.doesNotMatch(save,/builds\.unshift\(/);
 assert.match(library,/const setGridColumns=count/);
 assert.match(library,/Math\.max\(1,Math\.min\(4,count\)\)/);
 assert.match(library,/setGridColumns\(searchable\.length\)/);
 assert.match(library,/setGridColumns\(visible\)/);
 assert.match(css,/grid-template-columns:repeat\(var\(--build-visible-columns,4\),390px\)/);
 assert.match(css,/overflow-x:auto/);
 assert.doesNotMatch(css,/\.build-grid\{grid-template-columns:repeat\(auto-fit/);
});
