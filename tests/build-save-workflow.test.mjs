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
 const run=Function('window','initial','createNew',`
  let builds=structuredClone(initial),state={race:1,job:0,level:45,name:'Editor'},
   activeBuildId=builds[0]?.id||null,libraryChangeId=0;
  const activeTab='',localStorage={},requireBuildAccount=()=>true,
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

