import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const hero=read('pandora-studio-hero-path.js'),app=read('pandora-studio-app.js');
const css=read('pandora-studio-owner-inline-ui.css');
const scope={};scope.window=scope;
runInNewContext(read('pandora-studio-honor-guide.js'),scope);

test('Path help is directly editable with stable D1 keys and no caption pencils',()=>{
 assert.match(hero,/const authored=\(api,key,ru,en,tag='p',cls='muted'\)=>/);
 assert.match(hero,/api\.editLabel\(node,key,ru,en\)/);
 assert.match(app,/editLabel:\(node,key,ru,en,callbacks\)=>ownerCopyLabel\(node,'path',key,ru,en,\{/);
 assert.match(app,/applyOwnerInterfaceEditedValue\('path',key,visible\)/);
 assert.match(app,/callbacks\?\.onCommitted\?\.\(visible\)/);
 assert.match(app,/node\.addEventListener\('dblclick',edit\)/);
 assert.doesNotMatch(hero,/class:'path-owner-pencil'/);
 assert.doesNotMatch(hero,/class:'path-group-pencil'/);
 assert.doesNotMatch(hero,/class:'path-racial-pencil'/);
});


test('D1 editing never replaces source-backed skill values or invalid requirement details',()=>{
 for(const k of ['skillDescriptionUnavailable','skillReady']){
  const dashed=k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
  assert.ok(hero.includes("'"+k+"'"));
  assert.equal(scope.PandoraHonorGuide.validOverride('book.path.'+dashed,
   JSON.stringify({ru:'Текст',en:'Text'})),true);
 }
 assert.match(hero,/skill\.desc\?make\('p',\{text:skill\.desc\}\):/);
 assert.match(hero,/gate\.learned\?\s*authored\(api,'skillReady'/);
 // The formerly monolithic locked status is now structured, so editing its
 // authorial reason never sends class/skill names or game points to D1.
 assert.match(hero,/class:'path-skill-no'/);
 assert.match(hero,/class:'path-skill-lock-symbol',text:'🔒 '/);
 assert.match(hero,/for\(const \[i,parts\] of gate\.problemParts\.entries\(\)\)/);
 assert.match(hero,/class:'path-skill-reason-separator',text:' · '/);
 assert.match(hero,/authored\(api,part\.key,part\.ru,part\.en,'span','path-skill-reason-copy'\)/);
 assert.match(hero,/class:'path-skill-reason-source',text:part\.text/);
 assert.match(hero,/const runtime=value=>\(\{text:String\(value\)\}\)/);
 assert.match(hero,/const problems=\[\],problemParts=\[\],state=api\.state,job=api\.job/);
 assert.doesNotMatch(hero,/make\('p',\{class:'path-skill-no',text:'🔒 '\+gate\.problems\.join/);
 assert.match(hero,/const dd=make\('dd',\{text:String\(value\)\}\)/);
 assert.match(hero,/if\(valueCopy\)bindPathCopy\(api,dd,\.\.\.valueCopy\)/);
 assert.match(hero,/stats\.append\(label,dd\)/);
});

function livePathHelpFixture(){
 const popup={hidden:true,style:{},setAttribute(){},
  getBoundingClientRect:()=>({width:230,height:90})};
 const label=(portal,key='branchPointHelp')=>{
  const attributes=new Map([['data-help','Original help']]),events={};
  const binding={section:'path',key,ru:'Original help',en:'Original help'};
  return {isConnected:true,events,textContent:'Вложено',
   dataset:{ownerInterfaceBindings:JSON.stringify({
    'data-help':binding,'aria-label':{...binding,prefix:'Вложено. '}
   })},
   classList:{contains:name=>portal&&name==='path-help-portal',add(){},remove(){}},
   querySelector:()=>null,closest:()=>null,matches:()=>true,
   getAttribute:key=>attributes.get(key)??null,
   setAttribute:(key,value)=>attributes.set(key,String(value)),
   removeAttribute:key=>attributes.delete(key),
   addEventListener:(name,fn)=>{events[name]=fn},
   getBoundingClientRect:()=>({left:50,top:100,bottom:120})};
 };
 const point=label(true),ordinary=label(false),other=label(true,'greenMasteryHelp');
 const nodes=[point,ordinary,other];
 const document={body:{append(){}},createElement:()=>popup,addEventListener(){},
  querySelectorAll:selector=>selector==='[data-owner-interface-bindings]'?nodes:[]};
 const window={innerWidth:1920,innerHeight:900,addEventListener(){}};
 const context={window,document,override:{},lang:'ru',setTimeout,clearTimeout};
 runInNewContext(read('pandora-studio-honor-guide.js'),context);
 runInNewContext(read('pandora-studio-guide-tooltips.js'),context);
 const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
 const runtime=runInNewContext([
  section('function ownerCopyKey(','// One delegated, owner-only touch gesture'),
  section('function ownerDockPatchText(','// Refresh the public update notice'),
  section('function applyOwnerInterfaceEditedValue(','// Compact non-modal owner-only copy editor'),
  section('function refreshVisibleOwnerCopy(','function refreshVisibleProfileCopy('),
  '({applyOwnerInterfaceEditedValue,refreshVisibleOwnerCopy})'
 ].join('\n'),context);
 window.PandoraGuideTooltip.attach(point,'Original help');
 point.events.pointerenter({pointerType:'mouse'});
 assert.equal(popup.hidden,false);
 return {popup,point,ordinary,other,context,...runtime};
}

for(const operation of ['commit','undo'])test(
 `Path ${operation} refreshes its already open guide tooltip without reopening or changing other help`,()=>{
 const fixture=livePathHelpFixture();
 const {point,ordinary,other,popup}=fixture;
 const changed=operation==='commit'?'Saved owner help':'Restored owner help';
 if(operation==='commit')fixture.applyOwnerInterfaceEditedValue('path','branchPointHelp',changed);
 else{
  fixture.context.override['guideedit.book.path.branch-point-help']=JSON.stringify({ru:changed});
  fixture.refreshVisibleOwnerCopy('guideedit.book.path.branch-point-help');
 }
 assert.equal(point.getAttribute('data-help'),changed);
 assert.equal(point.getAttribute('aria-label'),'Вложено. '+changed);
 assert.equal(point.dataset.guideHint,changed);
 assert.equal(popup.textContent,changed,'The open popup must refresh without another focus or hover');
 assert.equal(popup.hidden,false);
 assert.equal(point.getAttribute('aria-describedby'),'stage-guide-tooltip');
 assert.equal(point.textContent,'Вложено','Updating help must retain the visible field label');
 assert.equal(ordinary.getAttribute('data-help'),changed);
 assert.equal(ordinary.dataset.guideHint,undefined,'Ordinary data-help must not attach a new portal');
 assert.deepEqual(ordinary.events,{});
 assert.equal(other.getAttribute('data-help'),'Original help','Another D1 key must remain untouched');
 assert.equal(other.dataset.guideHint,undefined);
 });
