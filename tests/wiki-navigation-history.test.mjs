import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('only reuse wiki list if old DOM root still exists after tab change',()=>{
 const app=get('pandora-studio-app.js');
 assert.match(app,/let wikiRenderSelected=null,wikiRenderedRoot=null/);
 assert.match(app,/wikiRenderedRoot=root/);
 assert.match(app,/wikiRenderedRoot\?\.isConnected&&wikiIndex/);
 assert.match(app,/if\(sameCategory\)wikiRenderSelected\(\{revealSelection:true\}\)/);
});
test('hashchange and popstate restore a record after leaving wiki category',()=>{
 const app=get('pandora-studio-app.js');
 assert.match(app,/window\.addEventListener\('hashchange'/);
 assert.match(app,/window\.addEventListener\('popstate'/);
 assert.match(app,/activeTab='wiki';\s*if\(same\)wikiRenderSelected\(\);else renderDetails\(\)/);
});
test('selected deep links outside the initial page remain visible without expanding the entire list',()=>{
 const app=get('pandora-studio-app.js');
 assert.match(app,/selectedIndex>=wikiShown/);
 assert.match(app,/\[results\[selectedIndex\],\.\.\.results\.slice\(0,wikiShown\)\]/);
 assert.match(app,/browse\.scrollTop=selectedIndex>=wikiShown\?0:previousScroll/);
 assert.match(app,/aria-current/);
 assert.match(app,/draw\(present,revealSelection\)/);
});
test('cached encyclopedia avoids duplicate draws and cross-category searches are cleared',()=>{
 const app=get('pandora-studio-app.js');
 assert.match(app,/if\(wikiIndex\)draw\(\);\s*else\{/);
 assert.match(app,/const drawWhenCurrent=async\(\)=>/);
 assert.match(app,/const index=await loadWiki\(\)/);
 assert.match(app,/if\(index&&index===wikiIndex\)\{draw\(\);return;\}/);
 assert.match(app,/void drawWhenCurrent\(\)\.catch\(showWikiLoadError\)/);
 assert.match(app,/browse\.replaceChildren\(\);\s*const details=/);
 assert.match(app,/detail\.replaceChildren\(note,retry\)/);
 assert.match(app,/if\(activeTab!=='wiki'\|\|wikiSelection\.type!==type\)\{wikiSearch='';wikiShown=100;wikiItemLayout='list'\}/);
});
test('deep-linked trade materials bypass an equipment-only filter without breaking the category',()=>{
 const app=get('pandora-studio-app.js');
 assert.match(app,/if\(type==='item'&&wikiSelection\.id!=null&&records\?\.\[wikiSelection\.id\]\)/);
 assert.match(app,/wikiItemType=isUtilityItem\(selected\)\?'utility':/);
 assert.match(app,/slotKeys\.includes\(selected\.slot\)\?'equipment':'all'/);
 assert.match(app,/if\(was!==wikiItemType\)\{renderDetails\(\);return\}/);
 assert.match(app,/wikiItemType==='all'&&slotKeys\.includes\(selected\.slot\)/);
 assert.match(app,/if\(picker\)picker\.value=wikiItemType/);
});
test('cross-linked encyclopedia entries clear a stale search instead of disappearing',()=>{
 const app=get('pandora-studio-app.js');
 assert.ok(app.includes('if(wikiSearch&&wikiSelection.id!=null&&records?.[wikiSelection.id]&&'));
 assert.match(app,/wikiSearch='';search\.value='';globalThis\.PandoraNonCredentialGuard\?\.sync\(search\);\s*draw\(false,revealSelected\);return/);
});
test('repeated wiki record click reuses same list and preserves its scroll position',()=>{
 const app=get('pandora-studio-app.js');
 assert.match(app,/const draw=\(detailOnly=false,revealSelected=false\)=>/);
 assert.match(app,/if\(!detailOnly\)browse\.replaceChildren\(\)/);
 assert.match(app,/if\(!detailOnly\)\{/);
 assert.match(app,/browse\.scrollTop=selectedIndex>=wikiShown\?0:previousScroll/);
 assert.match(app,/const revealSelection=Boolean\(rec&&revealSelected&&layout\.dataset\.wikiView==='browse'\)/,
  'Repeated article selection must not override its existing list scroll');
});
test('article-local search belongs to the matching history entry and restores before selection changes',()=>{
 const app=get('pandora-studio-app.js');
 const source=app.slice(app.indexOf('let wikiArticleLocalState=null;'),
  app.indexOf('function renderWiki(root){'));
 const scope={wikiSelection:{type:'npc',id:'131'},activeTab:'wiki',history:{state:{}}};
 vm.runInNewContext(source,scope);
 const state=scope.wikiArticleStateFor('npc','131');
 state.npcQuery='кольцо';state.expandedTrades=['1','2'];
 const saved=JSON.parse(JSON.stringify(scope.captureWikiArticleState()));
 assert.deepEqual(saved,{type:'npc',id:'131',npcQuery:'кольцо',mapQuery:'',expandedTrades:['1','2']});
 assert.equal(scope.restoreWikiArticleState({chapter:'npc',id:'131',articleState:saved},'npc','131'),false);
 scope.wikiSelection={type:'npc',id:'105'};
 assert.equal(scope.wikiArticleStateFor('npc','105').npcQuery,'');
 // The navigation controller restores the target before replacing selection.
 assert.equal(scope.restoreWikiArticleState({chapter:'npc',id:'131',articleState:saved},'npc','131'),true);
 scope.wikiSelection={type:'npc',id:'131'};
 assert.equal(scope.wikiArticleStateFor('npc','131').npcQuery,'кольцо');
 assert.equal(scope.restoreWikiArticleState({chapter:'npc',id:'105',articleState:saved},'npc','131'),false);
 assert.equal(scope.wikiArticleStateFor('npc','131').npcQuery,'кольцо');
 scope.wikiSelection={type:'npc',id:null};
 assert.equal(scope.captureWikiArticleState(),null);
 scope.wikiSelection={type:'item',id:'50001'};
 assert.equal(scope.captureWikiArticleState(),null);
 scope.activeTab='origin';scope.wikiSelection={type:'npc',id:'131'};
 assert.equal(scope.captureWikiArticleState(),null);
});
test('article state sanitizes history input and can initialize directly from an F5 history entry',()=>{
 const app=get('pandora-studio-app.js');
 const source=app.slice(app.indexOf('let wikiArticleLocalState=null;'),
  app.indexOf('function renderWiki(root){'));
 const scope={wikiSelection:{type:'map',id:'5001'},activeTab:'wiki',history:{state:{
  psWikiPosition:{chapter:'map',id:'5001',articleState:{
   type:'map',id:'5001',mapQuery:'койот',npcQuery:'wrong chapter',expandedTrades:['1']}}
 }}};
 vm.runInNewContext(source,scope);
 assert.equal(scope.wikiArticleStateFor('map','5001').mapQuery,'койот');
 assert.equal(scope.wikiArticleStateFor('map','5001').npcQuery,'');
 const state=scope.normalizedWikiArticleState({type:'npc',id:'131',npcQuery:'x'.repeat(200),
  mapQuery:'wrong chapter',expandedTrades:['1','1','2','bad',3,'9000000000000000']},'npc','131');
 assert.equal(state.npcQuery.length,120);
 assert.equal(state.mapQuery,'');
 assert.deepEqual(Array.from(state.expandedTrades),['1','2']);
 assert.equal(scope.normalizedWikiArticleState({},'honor','ranks'),null);
});
