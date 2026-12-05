import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html'),app=read('pandora-studio-app.js');
const source=read('pandora-studio-hero-book-loader.js');
const release=JSON.parse(read('site-version.json')).release;

function fixture(src='https://studio.test/planner/pandora-studio-hero-book-loader.js?v='+release){
 const scripts=[],timers=new Map(),root={};
 let timerId=0;
 const document={
  currentScript:{src},baseURI:'https://studio.test/planner/',
  createElement:()=>({dataset:{},remove(){this.removed=true}}),
  head:{append:node=>scripts.push(node)}
 };
 runInNewContext(source,{window:root,document,URL,
  location:{origin:'https://studio.test'},
  setTimeout:(callback,ms)=>{const id=++timerId;timers.set(id,{callback,ms});return id},
  clearTimeout:id=>timers.delete(id)});
 const initialize=()=>{
  const book={render(){},summaryRows(){return[]},bookPages:[['summary','Results']]};
  root.PandoraStageAttributes=book;return book;
 };
 return {scripts,timers,root,initialize,loader:root.PandoraHeroBookLoader};
}

test('1093 guest HTML requests one release-pinned controller instead of the large Book module',()=>{
 const paths=[...html.matchAll(/<script\b[^>]*src="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(paths.filter(src=>src.startsWith('pandora-studio-hero-book-loader.js?')).length,1);
 assert.equal(paths.filter(src=>src.startsWith('pandora-studio-hero-book.js?')).length,0);
 assert.ok(paths.includes('pandora-studio-hero-book-loader.js?v='+release));
 assert.ok(Buffer.byteLength(source)<Buffer.byteLength(read('pandora-studio-hero-book.js'))/20,
  'Deferred code must substantially exceed its loader in UTF-8 bytes');
 assert.match(read('tests/browser-smoke.mjs'),/hero-book-lazy-1093/);
});

test('1093 loader makes no eager request and shares one exact release request across callers',async()=>{
 const f=fixture();
 assert.equal(f.loader.ready(),false);
 assert.equal(f.scripts.length,0);
 const first=f.loader.ensure(),second=f.loader.ensure();
 assert.equal(first,second);
 assert.equal(f.scripts.length,1);
 assert.equal(f.scripts[0].src,'https://studio.test/planner/pandora-studio-hero-book.js?v='+release);
 const book=f.initialize();f.scripts[0].onload();
 assert.equal(await first,book);assert.equal(await second,book);
 assert.equal(f.loader.ready(),true);
 assert.equal(await f.loader.ensure(),book);
 assert.equal(f.scripts.length,1,'Successful module must be reused');
 assert.equal(f.timers.size,0);
});

test('1093 network failure removes the failed script and permits a fresh shared retry',async()=>{
 const f=fixture(),first=f.loader.ensure();
 const failure=assert.rejects(first,/Hero Book module is unavailable/);
 f.scripts[0].onerror();await failure;
 assert.equal(f.scripts[0].removed,true);assert.equal(f.timers.size,0);
 assert.equal(f.loader.ready(),false);
 const retry=f.loader.ensure();
 assert.equal(f.loader.ensure(),retry);assert.equal(f.scripts.length,2);
 const retryUrl=new URL(f.scripts[1].src);
 assert.equal(retryUrl.origin,'https://studio.test');
 assert.equal(retryUrl.pathname,'/planner/pandora-studio-hero-book.js');
 assert.equal(retryUrl.searchParams.get('v'),release);
 assert.equal(retryUrl.searchParams.get('bookRetry'),'1');
 assert.notEqual(f.scripts[0].src,f.scripts[1].src);
 assert.equal(f.scripts[1].async,true,'Retry may not wait behind an obsolete ordered script');
 const book=f.initialize();f.scripts[1].onload();
 assert.equal(await retry,book);assert.equal(f.timers.size,0);
});

test('1093 timeout rejects once, detaches obsolete events and accepts a later retry',async()=>{
 const f=fixture(),first=f.loader.ensure();
 const failure=assert.rejects(first,/Hero Book module timed out/);
 const oldLoad=f.scripts[0].onload;
 const timer=[...f.timers.values()][0];assert.equal(timer.ms,20000);
 timer.callback();await failure;
 assert.equal(f.scripts[0].removed,true);
 assert.equal(f.scripts[0].onload,null);assert.equal(f.scripts[0].onerror,null);
 assert.equal(f.timers.size,0);
 const retry=f.loader.ensure(),book=f.initialize();
 oldLoad();
 assert.equal(f.timers.size,1,'An obsolete completion cannot settle the retry');
 f.scripts[1].onload();assert.equal(await retry,book);
 assert.equal(f.timers.size,0);
});

test('1093 a successful HTTP load without the complete Book API remains retryable',async()=>{
 const f=fixture(),first=f.loader.ensure();
 const failure=assert.rejects(first,/Hero Book module did not initialize/);
 f.root.PandoraStageAttributes={render(){},bookPages:[]};
 f.scripts[0].onload();await failure;
 assert.equal(f.loader.ready(),false);assert.equal(f.scripts[0].removed,true);
 const retry=f.loader.ensure(),book=f.initialize();f.scripts[1].onload();
 assert.equal(await retry,book);
});

test('1093 a controller from another origin cannot request a Book module',()=>{
 assert.throws(()=>fixture('https://other.test/pandora-studio-hero-book-loader.js?v='+release),
  /Hero Book loader must be same-origin/);
 assert.throws(()=>fixture(''),/Missing Hero Book loader URL/);
});

test('1093 an obsolete detached lazy script cannot replace the current Book API',()=>{
 const bookSource=read('pandora-studio-hero-book.js');
 const current={render(){},summaryRows(){return[]},bookPages:[['summary','Results']]};
 const root={PandoraStageAttributes:current};
 const script={dataset:{heroBookLazy:''},isConnected:false};
 Function('window','document',bookSource)(root,{currentScript:script});
 assert.equal(root.PandoraStageAttributes,current);
 script.isConnected=true;
 Function('window','document',bookSource)(root,{currentScript:script});
 assert.notEqual(root.PandoraStageAttributes,current);
 assert.equal(typeof root.PandoraStageAttributes.summaryRows,'function');
});

test('1093 actual Book keyboard handler tolerates a pending module and keeps loaded navigation',()=>{
 const begin=app.indexOf("$('stageAttributes')?.addEventListener('keydown',event=>{");
 const end=app.indexOf("$('hero').addEventListener('click',openHeroBook);",begin);
 assert.ok(begin>=0&&end>begin);
 let listener,renders=0,saves=0,prevented=0;
 const scope={window:{},stageAttributesPage:'summary',stageSlotPickerOpen:false,
  $:()=>({addEventListener:(_type,handler)=>{listener=handler}}),
  renderStageAttributes:()=>renders++,saveView:()=>saves++};
 runInNewContext(app.slice(begin,end),scope);
 const event=key=>({key,target:{closest:()=>false},preventDefault:()=>prevented++});
 assert.doesNotThrow(()=>listener(event('ArrowRight')));
 assert.equal(scope.stageAttributesPage,'summary');
 assert.equal(renders,0);assert.equal(saves,0);assert.equal(prevented,0);
 scope.window.PandoraStageAttributes={bookPages:[['summary','Results'],['attack','Attack']]};
 listener(event('ArrowRight'));
 assert.equal(scope.stageAttributesPage,'attack');
 listener(event('ArrowLeft'));
 assert.equal(scope.stageAttributesPage,'summary');
 assert.equal(renders,2);assert.equal(saves,2);assert.equal(prevented,2);
});
