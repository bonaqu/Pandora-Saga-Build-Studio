import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('saving an opened build reuses ID instead of duplicating it',()=>{
 const source=read('pandora-studio-app.js');
 assert.match(source,/const existingIndex=overwriteId\?builds\.findIndex\(b=>b\.id===overwriteId\):-1/);
 assert.match(source,/const id=existing\?existing\.id:newId\(\)/);
 assert.match(source,/if\(existing\)builds\.splice\(existingIndex,1,entry\)/);
 assert.match(source,/else builds\.push\(entry\)/);
 assert.match(source,/if\(!switchActiveDraft\(next,latest\.id\)\)return false/);
 assert.match(source,/if\(!switchActiveDraft\(fresh\(\),null\)\)return false/);
 assert.match(source,/text:libraryText\('librarySaveCopy'\)/);
 assert.match(source,/text:libraryText\('libraryRefresh'\)/);
});
test('opening imported public build does not overwrite an unrelated saved original',()=>{
 const source=read('pandora-studio-app.js');
 assert.match(source,/if\(!verifyViewer\(\)\|\|!requireBuildAccount\(\{shared:true\}\)\|\|\s*!switchActiveDraft\(incoming,null\)\)return false/);
 assert.match(source,/if\(activeBuildId===b\.id\)selectActiveBuild\(null\)/);
 assert.match(source,/if\(reconciled\.activeId!==activeBuildId\)selectActiveBuild\(reconciled\.activeId\)/);
 assert.match(read('pandora-studio-build-library-merge.js'),/if\(selected&&!merged\.some\(x=>x\.id===selected\)\)selected=null/);
});

test('saved build identity survives closing and reopening the browser',()=>{
 const src=read('pandora-studio-app.js');
 assert.match(src,/id=localStorage\.getItem\(ACTIVE_BUILD_KEY\)/);
 assert.match(src,/PandoraBuildScope\.setOwned\(localStorage,libraryScopeId\(\),ACTIVE_BUILD_KEY,id\)/);
 assert.match(src,/PandoraBuildScope\.setOwned\(localStorage,libraryScopeId\(\),ACTIVE_BUILD_KEY,id\)/);
 assert.match(src,/builds\.some\(b=>b\.id===id\)\?id:null/);
 assert.match(src,/function newBlankBuild\(\)\{\s*if\(!switchActiveDraft\(fresh\(\),null\)\)return false/);
 assert.match(src,/if\(!verifyViewer\(\)\|\|!requireBuildAccount\(\{shared:true\}\)\|\|\s*!switchActiveDraft\(incoming,null\)\)return false/);
});

test('new-build confirmation survives a background library rerender and retains draft input',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/newBuildPromptOpen=false,newBuildDraftName=null/);
 assert.match(app,/class:'new-build-choice',hidden:!newBuildPromptOpen/);
 assert.match(app,/newBuildDraftName=draft.value/);
 assert.match(app,/newBuildPromptOpen=!newBuildPromptOpen/);
 assert.match(app,/newBuildPromptOpen=false;newBuildDraftName=null;choice.hidden=true/);
 assert.match(app,/if\(previous==='builds'&&tab!=='builds'\)/);
});

test('actual saveBuild preserves known dates and leaves legacy creation dates unknown',()=>{
 const app=read('pandora-studio-app.js'),from=app.indexOf('function saveBuild('),
  to=app.indexOf('\nfunction sanitizeSharedState(',from);
 assert.ok(from>=0&&to>from);
 const host={PandoraBuildScope:{setOwned(){}}};
 Function('window',read('pandora-studio-build-library-merge.js'))(host);
 Function('window',read('pandora-studio-level-progression.js'))(host);
 const run=Function('window','initial','createNew',`
  let builds=structuredClone(initial),state={race:1,job:0,level:45,name:'Editor'},
   activeBuildId=builds[0]?.id||null,libraryChangeId=0;
  const activeTab='',localStorage={},requireBuildAccount=()=>true,
   races=Array(6),jobKeys=Array(28),
   libraryScopeId=()=> 'account:test',newId=()=> 'f'.repeat(32),
   selectActiveBuild=id=>{activeBuildId=id},persist=()=>{},
   showStudioToast=()=>{},renderDetails=()=>{};
  const writes=[],putCloudBuild=entry=>writes.push(structuredClone(entry));
  ${app.slice(from,to)}
  saveBuild('Saved',createNew?null:activeBuildId);
  return {builds,writes};
 `);
 const first={id:'a'.repeat(32),name:'Legacy',at:100,data:{race:1,job:0,level:45}};
 for(const prior of [{...first,createdAt:Number.MAX_SAFE_INTEGER},
  {...first,at:Number.MAX_SAFE_INTEGER}]){
  const result=run(host,[prior],true),created=result.builds[1];
  assert.equal(result.builds.length,2);assert.deepEqual(result.builds[0],prior);
  assert.equal(created.id,'f'.repeat(32));
  assert.equal(created.createdAt,Number.MAX_SAFE_INTEGER,
   'When no larger safe timestamp exists, keep a safe tie instead of overflowing');
  assert.equal(Number.isSafeInteger(created.createdAt),true);
  assert.deepEqual(result.writes,[created]);
 }
 for(const optional of [{},{createdAt:null},{createdAt:'20'},{createdAt:-1}]){
  const source={...first,...optional},before=JSON.stringify(source);
  const result=run(host,[source]);
  assert.equal(Object.hasOwn(result.builds[0],'createdAt'),false,
   'Overwriting legacy records must not promote the old revision to a known creation date');
  assert.equal(Object.hasOwn(result.writes[0],'createdAt'),false);
  assert.ok(result.builds[0].at>100);assert.equal(result.builds[0].id,first.id);
  assert.equal(JSON.stringify(source),before);
 }
 for(const createdAt of [0,20,500]){
  const result=run(host,[{...first,createdAt}]);
  assert.equal(result.builds[0].createdAt,createdAt);
  assert.equal(result.writes[0].createdAt,createdAt);
 }
 const before=Date.now(),fresh=run(host,[]),after=Date.now();
 assert.equal(fresh.builds[0].id,'f'.repeat(32));
 assert.ok(fresh.builds[0].createdAt>=before&&fresh.builds[0].createdAt<=after);
 assert.deepEqual(fresh.writes,fresh.builds);
});

function saveFixture({hero={race:0,job:0,level:1,name:'Draft'},rows=[],active=null,
 storageError=false}={}){
 const app=read('pandora-studio-app.js'),from=app.indexOf('function saveBuild('),
  to=app.indexOf('\nfunction sanitizeSharedState(',from);
 const writes=[],cloud=[],toasts=[],selected=[];
 const host={PandoraBuildScope:{setOwned(...args){
  if(storageError)throw Error('Storage unavailable');writes.push(args);
 }}};
 Function('window',read('pandora-studio-build-library-merge.js'))(host);
 Function('window',read('pandora-studio-level-progression.js'))(host);
 const api=Function('window','initial','rows','active','writes','cloud','toasts','selected',`
  let state=structuredClone(initial),builds=structuredClone(rows),activeBuildId=active,
   libraryChangeId=0,ids=0,persists=0;
  const activeTab='',localStorage={},requireBuildAccount=()=>true,
   races=Array(6),jobKeys=Array(28),libraryScopeId=()=> 'account:test',
   newId=()=>{ids++;return 'f'.repeat(32)},
   selectActiveBuild=id=>{activeBuildId=id;selected.push(id)},persist=()=>{persists++},
   showStudioToast=(...args)=>toasts.push(args),renderDetails=()=>{},
   putCloudBuild=entry=>cloud.push(structuredClone(entry));
  ${app.slice(from,to)}
  return {saveBuild,snapshot:()=>structuredClone({state,builds,activeBuildId,
   libraryChangeId,ids,persists})};
 `)(host,hero,rows,active,writes,cloud,toasts,selected);
 return {...api,writes,cloud,toasts,selected};
}
const rowAt=index=>({id:index.toString(16).padStart(32,'0'),name:'Saved '+index,
 createdAt:index,at:1000+index,data:{race:1,job:16,level:45}});

test('actual saveBuild rejects incomplete or invalid hero identities before every mutation',()=>{
 const valid={race:0,job:0,level:1,name:'Unchanged draft',equipment:{weapon:18},
  souls:{weapon:[12]},attributeBuffs:{rage:true}};
 const invalid=[{race:null,job:null},...['race','job','level'].flatMap(field=>
  [null,undefined,'1',false,-1,0.5].map(value=>({[field]:value}))),
  {race:6},{job:28},{level:0},{level:121}];
 for(const patch of invalid){
  const prior=rowAt(1),h=saveFixture({hero:{...valid,...patch},rows:[prior],active:prior.id});
  const before=h.snapshot();
  for(const overwriteId of [null,prior.id]){
   assert.equal(h.saveBuild('Renamed',overwriteId),false,JSON.stringify(patch));
   assert.deepEqual(h.snapshot(),before,'Rejecting a save must preserve the draft and library');
  }
  assert.deepEqual(h.writes,[]);assert.deepEqual(h.cloud,[]);assert.deepEqual(h.selected,[]);
  assert.equal(h.toasts.length,2);
  assert.match(h.toasts[0][0],/Проверь расу, профессию и уровень/);
 }
});

test('actual saveBuild uses the schema ceiling so valid historical hero identities remain saveable',()=>{
 for(const hero of [{race:0,job:0,level:1},{race:5,job:27,level:120}]){
  const h=saveFixture({hero:{...hero,name:'Old draft',mastery:{slash:'025'}}});
  assert.equal(h.saveBuild('Saved'),true);
  const after=h.snapshot();
  assert.equal(after.builds.length,1);assert.equal(after.libraryChangeId,1);
  assert.deepEqual(after.builds[0].data,{...hero,name:'Saved',mastery:{slash:'025'}});
  assert.deepEqual(h.cloud,after.builds);assert.equal(h.writes.length,1);
 }
});

test('actual saveBuild admits the 200th build and refuses another save or copy without changing the draft',()=>{
 const rows=Array.from({length:199},(_,i)=>rowAt(i+1)),h=saveFixture({rows,active:rows[0].id});
 assert.equal(h.saveBuild('Last slot'),true);
 assert.equal(h.snapshot().builds.length,200);
 const before=h.snapshot(),writes=h.writes.length,cloud=h.cloud.length,selected=h.selected.length;
 for(const overwriteId of [null,'e'.repeat(32)]){
  assert.equal(h.saveBuild('Overflow copy',overwriteId),false);
  assert.deepEqual(h.snapshot(),before);
 }
 assert.equal(h.writes.length,writes);assert.equal(h.cloud.length,cloud);
 assert.equal(h.selected.length,selected);
 assert.match(h.toasts[0][0],/до 200 билдов/);
});

test('actual saveBuild can overwrite an existing build at capacity and preserves its creation date and position',()=>{
 const rows=Array.from({length:200},(_,i)=>rowAt(i+1)),original=rows[80];
 const h=saveFixture({rows,active:original.id});
 assert.equal(h.saveBuild('Updated',original.id),true);
 const after=h.snapshot();
 assert.equal(after.builds.length,200);assert.equal(after.ids,0);
 assert.deepEqual(after.builds.map(row=>row.id),rows.map(row=>row.id));
 assert.equal(after.builds[80].createdAt,original.createdAt);
 assert.equal(after.builds[80].name,'Updated');assert.ok(after.builds[80].at>original.at);
 assert.deepEqual(h.cloud,[after.builds[80]]);
});

test('actual saveBuild still rolls back storage rejection after validation',()=>{
 const prior=rowAt(1),h=saveFixture({rows:[prior],active:prior.id,storageError:true});
 const before=h.snapshot();
 assert.equal(h.saveBuild('Failed update',prior.id),false);
 assert.deepEqual(h.snapshot(),before);assert.deepEqual(h.cloud,[]);
 assert.match(h.toasts[0][0],/браузер не смог записать/);
});

