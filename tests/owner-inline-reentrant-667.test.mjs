import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
const method=app.slice(app.indexOf('function editWikiValue('),app.indexOf('// Repeated blur saves',app.indexOf('function editWikiValue(')));

test('all owner fields have an explicit non-reentrant contenteditable guard',()=>{
 assert.match(method,/node\.querySelector\('input,select,textarea,\[data-owner-text-field\]'\)/);
 assert.match(method,/if\(!adminEditing\|\|!adminToken/);
 assert.match(method,/node\.replaceChildren\(control\);control\.focus\(\)/);
 assert.doesNotMatch(method,/node\.querySelector\('input,select,textarea'\)/);
});

test('async D1 save locks the real contenteditable field and reports busy state',()=>{
 assert.match(method,/control\.matches\('\[data-owner-text-field\]'\)/);
 assert.match(method,/control\.setAttribute\('contenteditable','false'\)/);
 assert.match(method,/control\.setAttribute\('aria-disabled','true'\)/);
 assert.match(method,/node\.setAttribute\('aria-busy','true'\)/);
 assert.match(method,/if\(saving\)\{e\.preventDefault\(\);e\.stopPropagation\(\);return\}/);
 assert.match(method,/control\.disabled=true/,'number or select controls retain native disabled semantics');
});

test('CAS rejection restores the same draft and editability with a local accessible error',()=>{
 assert.match(method,/control\.setAttribute\('contenteditable','plaintext-only'\)/);
 assert.match(method,/control\.removeAttribute\('aria-disabled'\)/);
 assert.match(method,/node\.removeAttribute\('aria-busy'\)/);
 assert.match(method,/class:'ui-content-inline-error',role:'alert'/);
 assert.match(method,/ownerSay\('Не сохранено: ','Not saved: '\)/);
 assert.match(method,/inlineError\(message\)/);
 assert.match(method,/ownerSay\('Некорректная длина текста'/);
 assert.match(method,/ownerSay\('Выбери значение','Choose a value'\)/);
 assert.match(method,/node\.replaceChildren\(\.\.\.visibleNodes\)/);
 assert.doesNotMatch(method,/else showStudioToast\('Не сохранено:/,
  'Transient global toast must not replace the active inline editor');
});

test('failure message is readable in all owner screens, not only inside a toast',()=>{
 const css=read('pandora-studio-owner-inline-ui.css');
 assert.match(css,/\.ui-content-inline-error\{[\s\S]*?white-space:pre-wrap/);
 assert.match(css,/#studioToast \.ui-content-inline-error/);
 const browser=read('tests/browser-ui-content-inline.mjs');
 assert.match(browser,/bookHint\.dblclick\(\)/);
 assert.match(browser,/slowWrites\.add\('guideedit\.book\.summary\.0'\)/);
 assert.match(browser,/nextConflicts\.add\('guideedit\.book\.summary\.0'\)/);
 assert.match(browser,/failedBook\.getAttribute\('contenteditable'\)/);
});


// Exercise the actual editor, including removal of its active DOM field,
// rather than accepting a source regex as proof of focus restoration.
function escapeFixture(code,{temporary=false,blocked='',moveFocus=false}={}){
 const body={},documentElement={},document={body,documentElement,activeElement:body};
 const counts={writes:0,finish:0,focus:0,scroll:0};
 const other={name:'next native control'};
 const control={value:'',matches:()=>true,focus(){document.activeElement=this},
  setAttribute(){},removeAttribute(){},setCustomValidity(){},reportValidity(){}};
 const target={isConnected:true,tabIndex:0,
  hasAttribute:()=>true,closest:()=>blocked==='inert'?{}:null,
  matches:()=>blocked==='disabled',getClientRects:()=>blocked==='hidden'?[]:[{}],
  focus(){counts.focus++;document.activeElement=this},
  scrollIntoView(options){counts.scroll++;assert.equal(options.block,'nearest')}};
 const node=Object.assign(temporary?{isConnected:true,tabIndex:-1}:target,{
  childNodes:[{textContent:'Original'}],querySelector:()=>null,
  classList:{add(){},remove(){}},setAttribute(){},removeAttribute(){},
  replaceChildren(...children){
   if(document.activeElement===control)document.activeElement=body;
   this.childNodes=children;
  }});
 if(blocked==='detached')target.isConnected=false;
 const editor=Function('adminEditing','adminToken','lang','ownerPlainTextField',
  'h','guardOwnerInput','window','document',code+';return editWikiValue')(
  true,'owner','en',()=>control,()=>control,()=>{},
  {getSelection:()=>({selectAllChildren(){}})},document);
 editor(node,'Original',{returnFocus:target,
  onCommit:async()=>{counts.writes++},
  onFinished:()=>{
   counts.finish++;
   if(temporary)node.isConnected=false;
   if(moveFocus)document.activeElement=other;
  }});
 const escape=()=>{
  control.value='Unsent draft';
  let prevented=false,stopped=false;
  control.onkeydown({key:'Escape',preventDefault(){prevented=true},
   stopPropagation(){stopped=true}});
  assert.equal(prevented&&stopped,true);
 };
 return {counts,target,node,control,document,other,escape};
}

test('explicit Escape restores the original editable caption and removes the draft without CAS',()=>{
 const f=escapeFixture(method);
 f.escape();
 assert.equal(f.document.activeElement,f.target);
 assert.equal(f.node.childNodes[0].textContent,'Original');
 assert.deepEqual(f.counts,{writes:0,finish:1,focus:1,scroll:1});
});
test('Escape from a temporary sibling editor restores its original control, not the removed host',()=>{
 const f=escapeFixture(method,{temporary:true});
 f.escape();
 assert.equal(f.node.isConnected,false);
 assert.equal(f.document.activeElement,f.target);
 assert.deepEqual(f.counts,{writes:0,finish:1,focus:1,scroll:1});
});
test('Escape does not steal focus or focus a hidden, inert, disabled or detached opener',()=>{
 for(const blocked of ['inert','disabled','hidden','detached']){
  const f=escapeFixture(method,{blocked,temporary:true});
  f.escape();
  assert.equal(f.document.activeElement,f.document.body,blocked);
  assert.deepEqual(f.counts,{writes:0,finish:1,focus:0,scroll:0},blocked);
 }
 const f=escapeFixture(method,{temporary:true,moveFocus:true});
 f.escape();
 assert.equal(f.document.activeElement,f.other);
 assert.deepEqual(f.counts,{writes:0,finish:1,focus:0,scroll:0});
});
test('native blur or Tab still commits without redirecting the next focused control',async()=>{
 const f=escapeFixture(method);
 f.control.value='New caption';f.document.activeElement=f.other;
 f.control.onblur();
 await Promise.resolve();
 await Promise.resolve();
 assert.equal(f.document.activeElement,f.other);
 assert.deepEqual(f.counts,{writes:1,finish:1,focus:0,scroll:0});
});
