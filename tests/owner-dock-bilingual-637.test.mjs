import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('owner language guard retains drafts, queued writes and blocking dialogs without side effects',()=>{
 const app=get('pandora-studio-app.js');
 const source=app.slice(app.indexOf('function ownerLanguageBlocked('),
  app.indexOf('function syncOwnerLanguageScope('));
 const check=({editing=true,token='owner',boot=false,modal=false,inert=false,
  draft=null,saving=false,saveState='idle',notify=true}={})=>{
  const messages=[];
  const blocked=Function('document','$','startupOverlay','showStudioToast',
   'adminEditing','adminToken','ownerSaveInFlight','ownerSaveState',
   'const lang="ru";'+source+';return ownerLanguageBlocked;')(
    {querySelector:()=>draft},id=>id==='modalRoot'?{hidden:!modal}:
     id==='ownerDock'?{closest:()=>inert?{}:null}:null,
    {hidden:!boot},message=>messages.push(message),editing,token,()=>saving,saveState)(notify);
  return {blocked,messages};
 };
 assert.deepEqual(check(),{blocked:false,messages:[]});
 for(const state of [{editing:false},{token:''},{boot:true},{modal:true},{inert:true}])
  assert.deepEqual(check(state),{blocked:true,messages:[]},
   'A language utility cannot bypass an unverified session or modal');
 const draft={textContent:'Unsent RU draft',isConnected:true};
 assert.match(check({draft}).messages[0],/сохрани или отмени открытую правку/);
 assert.deepEqual(draft,{textContent:'Unsent RU draft',isConnected:true});
 assert.deepEqual(check({draft,notify:false}),{blocked:true,messages:[]},
  'Pointerdown can guard focus before the click announces the next step');
 assert.match(check({saving:true}).messages[0],/Дождись сохранения/);
 assert.match(check({saveState:'error'}).messages[0],/исправь ошибку сохранения/);
});

test('admin actions have bilingual D1 guide keys, isolated pencil and no double-click action side effects',()=>{
 const app=get('pandora-studio-app.js');
 const from=app.indexOf('const ownerDockText=Object.freeze({');
 const end=app.indexOf('function refreshOwnerUI(){',from);
 assert.ok(from>0&&end>from);
 const source=app.slice(from,end);
 for(const key of ['openWiki','undo','history','catalog','translations','testD1',
  'githubExport','finish','extra','guide','title','online'])
  assert.match(source,new RegExp('\\b'+key+':\\['));
 assert.match(source,/ownerCopy\('owner-dock',key,pair\[0\],pair\[1\]\)/);
 assert.match(source,/function decorateOwnerDockActions\(actions\)/);
 assert.match(source,/button\.before\(slot\);slot\.append\(button,host\)/);
 assert.match(source,/button\.addEventListener\('dblclick',edit\)/);
 assert.match(source,/event\.preventDefault\(\);event\.stopPropagation\(\)/);
 assert.match(source,/const editLang=lang,before=ownerDockCopy\(key\)/);
 assert.match(source,/editWikiValue\(host,before,\{/);
 assert.match(source,/saveGuidePatch\('book\.'\+ownerCopyKey\('owner-dock',key\),\{\[editLang\]:next\}\)/);
 assert.match(source,/onFinished:\(\)=>\{/);
 assert.match(source,/ownerCaptionActionGuard\(button,button\)/);
});

test('editor pencils stay in the button grid cell while the input expands',()=>{
 const css=get('pandora-studio-owner-dock.css');
 assert.match(css,/\.owner-dock-action-slot\{\s*display:grid;grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/\.owner-dock-action-slot:has\(>\.owner-en-sync\[hidden\]\)/);
 assert.match(css,/\.owner-dock-action-slot\.owner-dock-action-wide\{grid-column:1\/-1\}/);
 assert.match(css,/\.owner-dock-action-edit-host\[hidden\]\{display:none\}/);
 assert.match(css,/\.owner-dock-action-edit-host\[hidden\]\{display:none\}/);
 assert.match(css,/\.owner-dock-action-edit-host \.wiki-inline-input\{/);
});

test('admin copy Undo and reset update the existing drawer, not the game catalog',()=>{
 const app=get('pandora-studio-app.js');
 assert.match(app,/if\(key\.startsWith\('owner-dock\.'\)\)\{refreshOwnerUI\(\);return\}/);
 assert.match(app,/key\.startsWith\('book.owner-dock\.'\)/);
 assert.match(app,/guideedit\\\.book\\\.\(equipment\|path\|catalog-sync\|honor-view\|owner-dock\|owner-history\|owner-dialog\|wiki-ui\|skill-ui\|stats-ui\|compare-metric\)/);
 assert.match(app,/record\.key\.startsWith\('guideedit.book.owner-dock\.'\)/);
 assert.match(app,/Saving…/);
 assert.match(app,/ownerDockCopy\('translations'\)/);
 assert.match(app,/data-owner-dock-static/);
});

test('#390 owner translation and GitHub export modals separate copy from records and actions',()=>{
 const app=get('pandora-studio-app.js');
 const guide={window:{}};guide.window=guide;
 Function('window',get('pandora-studio-honor-guide.js'))(guide);
 const match=app.match(/const ownerDialogStatusCopyRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(match,'The fixed bilingual owner-dialog source inventory must exist');
 const rows=Function('return ('+match[1]+')')();
 assert.deepEqual(rows.map(row=>row[0]).sort(),[
  'translationsNoPending','translationsReadyCount','translationsSuccessLead',
  'translationsSuccessSuffix','translationsPartialLead','translationsPartialOf',
  'translationsPartialSuffix','translationsTitle','translationsSaveHint',
  'githubMissingToken','githubCount','githubProposed','githubLink','githubFollowup',
  'githubUnchanged','githubNoLink','githubTitle','githubCreateHint'
 ].sort());
 for(const [key,ru,en] of rows){
  assert.ok(ru?.trim()&&en?.trim(),'Missing authored locale '+key);
  const id='book.owner-dialog.'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
  assert.equal(guide.PandoraHonorGuide.validOverride(id,
   JSON.stringify({ru,en})),true,'D1 CAS must accept both original locales '+id);
 }
 const from=app.indexOf('function ownerDialogStatusText(');
 const end=app.indexOf('async function showOwnerLevelProgression()',from);
 const owner=app.slice(from,end);
 assert.match(owner,/ownerDialogStatusCaption\('span','translationsReadyCount'\)/);
 assert.match(owner,/ownerDialogStatusCaption\('span','translationsSuccessLead'\)/);
 assert.match(owner,/ownerDialogStatusCaption\('span','translationsPartialOf'\)/);
 assert.match(owner,/ownerDialogStatusCaption\('span','githubCount'\)/);
 assert.match(owner,/ownerDialogStatusCaption\('span','githubLink'\)/);
 assert.match(owner,/class:'owner-dialog-runtime-number',text:String\(info\.count\)/);
 assert.match(owner,/class:'owner-dialog-runtime-number',text:String\(planned\.length\)/);
 assert.match(owner,/class:'owner-dialog-server-error',text:error\.message/);
 assert.match(owner,/ownerCaptionActionGuard\(link,linkCaption\)/);
 assert.match(owner,/href:result\.url,target:'_blank',rel:'noopener noreferrer'/);
 assert.match(owner,/ownerDialogSourceModal\('translationsTitle',body\)/);
 assert.match(owner,/ownerDialogSourceModal\('githubTitle',panel\)/);
 assert.match(owner,/bindOwnerInterfaceText\(button,'owner-dialog',hintKey,row\[1\],row\[2\],/);
 assert.match(owner,/ownerDialogStatusPanel\(/);
 assert.match(app,/if\(node\.matches\('h2'\)\)\s*ownerDockPatchAttr\(node\.closest/);
 // Do not replace tested and mandatory security boundaries with editor copy.
 assert.match(owner,/helper\.pending\(remote\)/);
 assert.match(owner,/expectedFingerprint:info\.fingerprint/);
 assert.match(owner,/\/api\/admin\/override/);
 assert.match(owner,/result\.url&&\/\^https:/);
 assert.doesNotMatch(owner,/ownerDialogStatusCaption\('span','serverError'/);
});
