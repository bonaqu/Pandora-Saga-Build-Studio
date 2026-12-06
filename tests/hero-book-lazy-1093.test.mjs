import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html'),app=read('pandora-studio-app.js');
const source=read('pandora-studio-hero-book-loader.js');
const release=JSON.parse(read('site-version.json')).release;

// Exercise the registered app listener and the real owner field factory. The
// small DOM boundary models ancestry and editability; rendering/storage are
// observed at their entry points, not reimplemented as a fake browser blur.
function keyboardElement(tag='div',attributes={},parentElement=null){
 const attrs=Object.fromEntries(Object.entries(attributes).map(([key,value])=>[key,String(value)]));
 const node={nodeType:1,tagName:tag.toUpperCase(),parentElement,style:{},dataset:{},
  textContent:'',listeners:new Map(),
  setAttribute(key,value){attrs[key]=String(value)},
  getAttribute(key){return attrs[key]??null},
  hasAttribute(key){return Object.hasOwn(attrs,key)},
  removeAttribute(key){delete attrs[key]},
  addEventListener(type,listener){this.listeners.set(type,listener)},
  matches(selector){
   return selector.split(',').some(part=>{
    let rule=part.trim();
    const not=rule.match(/:not\(([^)]+)\)$/);
    if(not){if(this.matches(not[1]))return false;rule=rule.slice(0,not.index)}
    const attribute=rule.match(/^\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]$/);
    if(attribute)return Object.hasOwn(attrs,attribute[1])&&
     (attribute[2]===undefined||attrs[attribute[1]]===attribute[2]);
    if(/^[a-z][\w-]*$/i.test(rule))return this.tagName===rule.toUpperCase();
    throw Error('Unsupported DOM selector in keyboard fixture: '+rule);
   });
  },
  closest(selector){
   for(let current=this;current;current=current.parentElement)
    if(current.matches(selector))return current;
   return null;
  },
  get isContentEditable(){
   const value=this.getAttribute('contenteditable');
   if(value==='false')return false;
   if(value===''||value==='true'||value==='plaintext-only')return true;
   return Boolean(this.parentElement?.isContentEditable);
  }
 };
 return node;
}

function keyboardFixture(){
 const begin=app.indexOf("$('stageAttributes')?.addEventListener('keydown',event=>{");
 const end=app.indexOf("$('hero').addEventListener('click',openHeroBook);",begin);
 const fieldBegin=app.indexOf('function ownerPlainTextField(attrs={}){');
 const fieldEnd=app.indexOf('function guardOwnerInput(',fieldBegin);
 assert.ok(begin>=0&&end>begin&&fieldBegin>=0&&fieldEnd>fieldBegin,
  'Load the actual app listener and owner field factory');
 const panel=keyboardElement(),renders=[],saves=[];
 const state={name:'Keyboard hero',level:45,job:9,race:1,
  equipment:{0:{id:2401,plus:3}},points:{archery:35,warding:41},
  remakedBuffs:{self:['213702001']}};
 const before=structuredClone(state);
 const scope={window:{PandoraStageAttributes:{bookPages:[
   ['summary','Results'],['attack','Attack'],['defense','Defense']
  ]}},state,stageAttributesPage:'summary',stageSlotPickerOpen:false,
  $:id=>{assert.equal(id,'stageAttributes');return panel},
  h:(tag,attrs)=>keyboardElement(tag,attrs),
  renderStageAttributes:()=>renders.push(scope.stageAttributesPage),
  saveView:()=>saves.push(scope.stageAttributesPage)};
 runInNewContext(app.slice(fieldBegin,fieldEnd)+'\n'+app.slice(begin,end),scope);
 const press=(key,extra={})=>{
  const event={key,target:panel,currentTarget:panel,defaultPrevented:false,
   isComposing:false,altKey:false,ctrlKey:false,metaKey:false,shiftKey:false,
   preventCalls:0,preventDefault(){this.preventCalls++;this.defaultPrevented=true},...extra};
  panel.listeners.get('keydown')(event);
  return event;
 };
 const unchanged=()=>assert.deepEqual(state,before,'Chapter keys cannot alter the hero');
 return {scope,panel,renders,saves,press,unchanged,
  ownerField:attrs=>scope.ownerPlainTextField(attrs)};
}

function expectNoChapterChange(f,event,page='summary'){
 assert.equal(f.scope.stageAttributesPage,page,'Caret/action key must keep the chapter');
 assert.deepEqual(f.renders,[],'No chapter render may detach the active draft');
 assert.deepEqual(f.saves,[],'No chapter view may be persisted');
 assert.equal(event.preventCalls,0,'The Book must not consume the native key action');
 f.unchanged();
}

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
 const f=keyboardFixture();
 delete f.scope.window.PandoraStageAttributes;
 expectNoChapterChange(f,f.press('ArrowRight'));
 f.scope.window.PandoraStageAttributes={bookPages:[['summary','Results'],['attack','Attack']]};
 assert.equal(f.press('ArrowRight').preventCalls,1);
 assert.equal(f.scope.stageAttributesPage,'attack');
 assert.equal(f.press('ArrowLeft').preventCalls,1);
 assert.equal(f.scope.stageAttributesPage,'summary');
 assert.deepEqual(f.renders,['attack','summary']);
 assert.deepEqual(f.saves,['attack','summary']);
 f.unchanged();
});

for(const [name,multiline,nested,locked] of [
 ['single-line owner caption',false,false,false],
 ['nested owner caption content',false,true,false],
 ['multiline owner description',true,false,false],
 ['nested multiline owner content',true,true,false],
 ['owner draft awaiting its current save',false,false,true]
])test('1115 caret arrows preserve '+name,()=>{
 for(const key of ['ArrowLeft','ArrowRight']){
  const f=keyboardFixture(),field=f.ownerField({multiline,value:'Unsaved caption text'});
  field.parentElement=f.panel;
  if(locked)field.setAttribute('contenteditable','false');
  const target=nested?keyboardElement('span',{},field):field;
  const event=f.press(key,{target});
  expectNoChapterChange(f,event);
  assert.equal(field.value,'Unsaved caption text','The original owner draft stays intact');
  assert.equal(event.defaultPrevented,false);
 }
});

test('1115 inherited contenteditable caret keys stay inside the editable region',()=>{
 for(const mode of ['','true','plaintext-only'])for(const key of ['ArrowLeft','ArrowRight']){
  const f=keyboardFixture(),editable=keyboardElement('div',{contenteditable:mode},f.panel);
  const target=keyboardElement('strong',{},editable);
  expectNoChapterChange(f,f.press(key,{target}));
 }
});

test('1115 native form controls and their descendants retain both arrow keys',()=>{
 for(const [tag,child] of [['input',null],['select',null],['select','option'],['textarea',null]])
 for(const key of ['ArrowLeft','ArrowRight']){
  const f=keyboardFixture(),control=keyboardElement(tag,{},f.panel);
  control.value='42';
  const target=child?keyboardElement(child,{},control):control;
  const event=f.press(key,{target});
  expectNoChapterChange(f,event);
  assert.equal(control.value,'42');
  assert.equal(event.defaultPrevented,false);
 }
});

test('1115 a previously consumed arrow cannot also turn the Book chapter',()=>{
 for(const key of ['ArrowLeft','ArrowRight']){
  const f=keyboardFixture(),event=f.press(key,{defaultPrevented:true});
  expectNoChapterChange(f,event);
  assert.equal(event.defaultPrevented,true);
 }
});

test('1115 composition arrows cannot turn the Book chapter',()=>{
 for(const key of ['ArrowLeft','ArrowRight']){
  const f=keyboardFixture();
  expectNoChapterChange(f,f.press(key,{isComposing:true}));
 }
});

for(const modifier of ['altKey','ctrlKey','metaKey','shiftKey'])
test('1115 '+modifier+' arrows remain available to their own action',()=>{
 for(const key of ['ArrowLeft','ArrowRight']){
  const f=keyboardFixture();
  expectNoChapterChange(f,f.press(key,{[modifier]:true}));
 }
});

test('1115 plain Book arrows navigate in both directions and wrap without changing the hero',()=>{
 const f=keyboardFixture(),target=keyboardElement('span',{},f.panel);
 for(const key of ['Enter','Escape','ArrowUp','ArrowDown','Home','End'])
  expectNoChapterChange(f,f.press(key,{target}));
 for(const [key,want] of [
  ['ArrowRight','attack'],['ArrowRight','defense'],['ArrowRight','summary'],
  ['ArrowLeft','defense'],['ArrowLeft','attack'],['ArrowLeft','summary']
 ]){
  const event=f.press(key,{target});
  assert.equal(f.scope.stageAttributesPage,want);
  assert.equal(event.preventCalls,1);
  assert.equal(event.defaultPrevented,true);
  f.unchanged();
 }
 assert.deepEqual(f.renders,['attack','defense','summary','defense','attack','summary']);
 assert.deepEqual(f.saves,['attack','defense','summary','defense','attack','summary']);
});

test('1115 closed, obscured or unavailable Book chapters ignore arrow shortcuts',()=>{
 for(const [page,picker,pages] of [
  [null,false,[['summary','Results']]],
  ['summary',true,[['summary','Results'],['attack','Attack']]],
  ['unknown',false,[['summary','Results'],['attack','Attack']]],
  ['summary',false,[]]
 ])for(const key of ['ArrowLeft','ArrowRight']){
  const f=keyboardFixture();
  f.scope.stageAttributesPage=page;f.scope.stageSlotPickerOpen=picker;
  f.scope.window.PandoraStageAttributes.bookPages=pages;
  expectNoChapterChange(f,f.press(key),page);
 }
});
