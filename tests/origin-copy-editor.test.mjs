import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
const worker=read('worker/index.js'),html=read('index.html');
const host={};Function('window',read('pandora-studio-honor-guide.js'))(host);
const guide=host.PandoraHonorGuide;

test('Origin copy uses existing bilingual D1 override contract with no new migration',()=>{
 const key='book.origin.race-choose';
 assert.equal(guide.validOverride(key,JSON.stringify({ru:'Выбрать расу'})),true);
 assert.equal(guide.validOverride(key,JSON.stringify({ru:'Выбрать расу',en:'Choose a race'})),true);
 assert.equal(guide.validOverride(key,JSON.stringify({ru:' ',en:' '})),false);
 assert.equal(guide.validOverride(key,JSON.stringify({ru:'a'.repeat(361)})),false);
 const variants={['guideedit.'+key]:JSON.stringify({ru:'Выбрать расу',en:'Choose a race'})};
 assert.equal(guide.field(variants,'origin.race-choose','Выбрать эту расу','Choose this race').ru,'Выбрать расу');
 assert.equal(guide.field(variants,'origin.race-choose','Выбрать эту расу','Choose this race').en,'Choose a race');
 const single={['guideedit.'+key]:JSON.stringify({ru:'Выбрать расу'})};
 assert.equal(guide.field(single,'origin.race-choose','Выбрать эту расу','Choose this race').en,'Choose this race',
  'RU does not overwrite English defaults');
 assert.ok(worker.includes("key.startsWith('guideedit.')"),'Worker accepts existing guide edit overrides');
 assert.match(app,/saveGuidePatch\('book\.origin\.'\+originGuideKey\(key\),\{\[editLang\]:next\}\)/);
 assert.match(app,/onFinished:/);
});

test('Origin tabs and section titles have stable copy edit targets',()=>{
 for(const id of ['heading','tabRace','tabProfession','tabStats','raceHeading','professionHeading',
  'racePrompt','passiveHeading','classCount','progressHeading','levelParameters',
  'levelHeading','baseHeading','distributeHeading'])
  assert.match(app,new RegExp("'"+id+"'"));
 for(const id of ['race','profession'])
  assert.ok(html.includes('data-origin-copy-static="'+id+'"'));
 assert.match(app,/function renderOriginCopyLabels\(\)/);
 assert.match(app,/function originCopyLabel\(/);
 assert.match(app,/function editOriginCopyLabel\(/);
 assert.match(app,/originCopyLabel\(select,chosen\?'raceChosen':'raceChoose'/);
 assert.doesNotMatch(app,/data-origin-edit-for/);
 assert.match(css,/\.origin-copy-editable:not\(button\)/);
 assert.doesNotMatch(css,/\.origin-copy-editable:not\(button\)::after/,
  'The shared owner-editable class must not paint a pencil after plain text');
 assert.doesNotMatch(css,/\.origin-copy-pencil\{/);
 assert.match(css,/\.origin-copy-input-slot\{/);
});

test('stat hold intent is shared with Hero Book, green + and red minus',()=>{
 const stat=app.slice(app.indexOf('function renderOriginStats(calculated=undefined){'),app.indexOf('function renderOriginPassives(){'));
 const book=app.slice(app.indexOf('function renderStats('),app.indexOf('function compareSnapshots('));
 assert.match(stat,/class:'stat-step-decrement'/);
 assert.match(stat,/class:'stat-step-increment'/);
 assert.match(book,/class:'stat-step-decrement'/);
 assert.match(book,/class:'stat-step-increment'/);
 assert.match(css,/\.origin-stat-row button\.is-repeating,\.stat-visual-controls button\.is-repeating/);
 assert.match(css,/button\.stat-step-decrement\.is-repeating/);
 assert.match(css,/background:#552a29/);
 assert.match(css,/background:#35502b/);
 assert.match(app,/setInterval\(run,85\)/);
 assert.match(app,/,340\)/);
});

test('guest receives approved custom caption but no editor pencil or editing affordance',()=>{
 const beginning=app.indexOf('function originGuideKey(');
 const ending=app.indexOf('function editAttr(',beginning);
 assert.ok(beginning>0&&ending>beginning);
 const source=app.slice(beginning,ending);
 const overrides={'guideedit.book.origin.race-choose':JSON.stringify({ru:'Выбрать расу'})};
 const makeNode=()=>({
  textContent:'',dataset:{},tagName:'BUTTON',
  classList:{state:false,toggle(_key,on){this.state=on}},
  querySelector:()=>null,addEventListener(){}
 });
 const makeHost=()=>({children:[],querySelectorAll(){return this.children},
  append(child){this.children.push(child)}});
 const make=(authenticated)=>Function('window','lang','override','adminEditing','adminToken','h',
  source+'\nreturn originCopyLabel;')(
  {PandoraHonorGuide:guide},'ru',overrides,authenticated,authenticated?'token':'',
  (_tag,attrs)=>({dataset:{originEditFor:attrs['data-origin-edit-for']},
   ...attrs,remove(){}}));
 const guest=makeNode(),guestHost=makeHost();
 make(false)(guest,'raceChoose','Выбрать эту расу','Choose this race',{pencilHost:guestHost});
 assert.equal(guest.textContent,'Выбрать расу');
 assert.equal(guestHost.children.length,0);
 assert.equal(guest.classList.state,false);
 const admin=makeNode(),adminHost=makeHost();
 make(true)(admin,'raceChoose','Выбрать эту расу','Choose this race',{pencilHost:adminHost});
 assert.equal(admin.textContent,'Выбрать расу');
 assert.equal(adminHost.children.length,0);
 assert.equal(admin.classList.state,true);
});

test('#390 visible Origin labels expose editor shortcuts only for the owner',()=>{
 assert.match(app,/node\.dataset\.originCopyShortcutAdded='1'/);
 assert.match(app,/node\.dataset\.originCopyTabAdded='1'/);
 assert.match(app,/if\(node\.dataset\.originCopyShortcutAdded==='1'\)/);
 assert.match(app,/if\(node\.dataset\.originCopyTabAdded==='1'\)/);
 assert.match(app,/originCopyLabel\(node,key,ru,en\)/);
 assert.ok(html.includes('data-origin-copy-static="race"'));
 assert.doesNotMatch(app,/originGenderNoteRows/,'Hidden legacy gender controls are not seeded');
});

test('#390 Workbench H2 is independent of the dynamic tab and supports RU/EN CAS Undo',()=>{
 const scope={};
 Function('window',read('pandora-studio-ui-locale.js'))(scope);
 const locale=scope.PandoraUILocale;
 for(const [key,ru,en] of [
  ['workbenchTitleCharacter','Мастерская героя','Hero Workshop'],
  ['workbenchTitleSkills','Дерево умений','Skill Tree'],
  ['workbenchTitleStats','Характеристики','Attributes'],
  ['workbenchTitleBuilds','Библиотека билдов','Build Library'],
  ['workbenchTitleWiki','Энциклопедия Pandora Saga','Pandora Saga Encyclopedia']
 ]){
  assert.equal(locale.baseText(key,'ru'),ru);
  assert.equal(locale.baseText(key,'en'),en);
  assert.match(locale.fieldKey(key),/^ui\.label\.workbench-title-/);
  const record='guideedit.book.'+locale.fieldKey(key);
  locale.setOverrides({[record]:JSON.stringify({ru:'QA '+ru,en:'QA '+en})});
  assert.equal(locale.text(key,'en'),'QA '+en);
  assert.equal(locale.text(key,'ru'),'QA '+ru);
  locale.setOverrides({});
 }
 assert.match(app,/heading\.dataset\.ownerCopyKey=titleKey/);
 assert.match(app,/bindAccountCopyEditors\(heading\.parentElement\)/);
 assert.match(app,/isWorkbench\?'#detailPanel \.detail-title/);
 assert.match(app,/if\(node\.id==='detailTitle'\)/);
});

test('#390 historical class copy preserves bilingual CAS and immutable versioned defaults',async()=>{
 const registry=app.match(/const originClassWizardCopyRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(registry,'Previously installed owner keys retain their reviewed source registry');
 const rows=Function('return '+registry[1])();
 assert.equal(rows.length,13);
 assert.equal(new Set(rows.map(row=>row[0])).size,13);
 const manifest=(await import('../scripts/plan-editorial-d1-defaults.mjs'))
  .buildEditorialDefaultsManifest();
 assert.equal(manifest.stats.cohorts['origin-class-wizard'],26);
 for(const [key,ru,en] of rows){
  const id='guideedit.book.origin.'+
   key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase());
  assert.equal(manifest.records.find(row=>row.recordKey===id&&row.field==='ru')?.value,ru);
  assert.equal(manifest.records.find(row=>row.recordKey===id&&row.field==='en')?.value,en);
  assert.equal(guide.validOverride('book.origin.'+
   key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),
   JSON.stringify({ru:'Новая подпись',en:'New caption'})),true);
  assert.equal(ru,ru.trim(),'Authorial RU copy must not rely on trailing whitespace: '+key);
  assert.equal(en,en.trim(),'Authorial EN copy must not rely on trailing whitespace: '+key);
  assert.doesNotMatch(ru,/Цверг|Мирина|Энкиду|Кролль|Эльф|Человек/,
   'Never put a source race name inside authorial defaults');
 }
 assert.match(app,/originCopyLabel\(h\('small'\),'classChosen'/);
 assert.match(app,/originCopyLabel\(h\('span'\),'classCurrent'\+\(same\?'Chosen':'Choose'\)/);
 assert.match(app,/ownerCaptionActionGuard\(apply,applyCaption\)/);
 assert.match(app,/class:'origin-class-source-name',text:'✓ '\+preview\.name\+' · '/);
 assert.match(app,/class:'origin-class-source-name',text:preview\.name/);
 assert.doesNotMatch(app,/originCopyLabel\(h\('span'\),'className'/);
});

test('#390 class wizard accessibility has six independent original RU/EN D1 fields',async()=>{
 const source=app.match(/const originClassWizardAriaRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(source,'Source-authored screen-reader registry required');
 const rows=Function('return '+source[1])();
 assert.equal(rows.length,6);
 assert.equal(new Set(rows.map(row=>row[0])).size,6);
 const manifest=(await import('../scripts/plan-editorial-d1-defaults.mjs'))
  .buildEditorialDefaultsManifest();
 assert.equal(manifest.stats.cohorts['origin-class-wizard-aria'],12);
 for(const [key,ru,en] of rows){
  assert.ok(key.endsWith('Aria'),key);
  const id='guideedit.book.origin.'+
   key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase());
  assert.equal(manifest.records.find(r=>r.recordKey===id&&r.field==='ru')?.value,ru);
  assert.equal(manifest.records.find(r=>r.recordKey===id&&r.field==='en')?.value,en);
  assert.equal(guide.validOverride('book.origin.'+
   key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),
   JSON.stringify({ru:'Подсказка доступности',en:'Accessible wording'})),true);
  assert.equal(ru,ru.trim(),'ARIA RU phrase must be safely trimmed: '+key);
  assert.equal(en,en.trim(),'ARIA EN phrase must be safely trimmed: '+key);
 }
 assert.match(app,/bindOwnerInterfaceText\(node,'origin',row\[0\],row\[1\],row\[2\]/);
 assert.match(app,/isCurrent\?'classPreviewSelectedAria':'classPreviewAria',row\.name\+' — '\)/);
 assert.match(app,/ownerInterfaceEditor\('origin',\[\.\.\.originClassTreeAriaRows/);
 assert.match(app,/originClassWizardAriaRows\.filter\(row=>row\[0\]==='classSelectClassAria'\)/);
 assert.match(app,/refreshVisibleOwnerCopy\(recordKey\)/);
 assert.match(app,/key\.startsWith\('book\.origin\.'\)\)refreshVisibleOriginCopy/);
});

test('#390 Apply caption keeps single-click action and double-click owner editing separate',()=>{
 const begin=app.indexOf('function renderJobs(');
 const end=app.indexOf('let workbenchReturnFocus',begin);
 assert.ok(begin>0&&end>begin);
 const picker=app.slice(begin,end);
 assert.doesNotMatch(picker,/if\(adminEditing&&adminToken&&event\.target\?\.closest\?\.\('\[data-origin-copy-key\]'\)\)return/);
 assert.match(picker,/if\(adminEditing&&adminToken\)ownerCaptionActionGuard\(apply,applyCaption\)/);
 assert.match(picker,/onclick:\(\)=>selectJob\(preview\.i\)/);
 assert.match(app,/if\(!event\.detail\)\{/);
});

test('all 28 authorial profession descriptions support independent RU/EN CAS without rewriting the archived seed',async()=>{
 const source=app.match(/const originClassDescriptionRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(source,'Current whole-branch chooser has one reviewed description registry');
 const rows=Function('return '+source[1])();
 const classes=JSON.parse(read('data/os/classes.json'));
 const expected=Object.keys(classes).map(key=>'classDescription'+key[0]+key.slice(1).toLowerCase()).sort();
 assert.deepEqual(rows.map(row=>row[0]).sort(),expected);
 assert.equal(new Set(rows.map(row=>row[0])).size,28);
 const manifest=(await import('../scripts/plan-editorial-d1-defaults.mjs')).buildEditorialDefaultsManifest();
 assert.equal(manifest.stats.cohorts['origin-class-description'],56);
 for(const [key,ru,en] of rows){
  const field='origin.'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
  assert.equal(guide.validOverride('book.'+field,JSON.stringify({ru,en})),true);
  assert.deepEqual(manifest.records.filter(row=>row.recordKey==='guideedit.book.'+field),[],
   'New source fallbacks cannot silently mutate the installed migration: '+key);
  assert.equal(guide.field({},field,ru,en).ru,ru);
  assert.equal(guide.field({},field,ru,en).en,en);
  const partial={['guideedit.book.'+field]:JSON.stringify({ru:'Новая роль героя'})};
  assert.equal(guide.field(partial,field,ru,en).ru,'Новая роль героя');
  assert.equal(guide.field(partial,field,ru,en).en,en,'A partial RU override preserves the English role');
  for(const value of [ru,en]){
   assert.equal(value,value.trim());assert.ok(value.length>12&&value.length<=120);
   assert.doesNotMatch(value,/\d|Пределы мастерства|Mastery limits/);
  }
 }
});

test('#390 race gallery exposes source-authored bilingual ARIA without changing game identity',async()=>{
 const source=app.match(/const originRacePortraitAriaRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(source,'The live gallery needs one closed source registry');
 const rows=Function('return '+source[1])();
 assert.equal(rows.length,4);
 assert.equal(new Set(rows.map(row=>row[0])).size,4);
 assert.deepEqual([...rows].sort((a,b)=>a[0].localeCompare(b[0])),[
  ['racePortraitPreviewAria','Посмотреть','Preview'],
  ['raceGenderGroupAria','Образ героя','Character portrait'],
  ['raceArtworkEditAria','Изменить изображение','Edit artwork'],
  ['racePortraitChooseAria','Выбрать','Choose']
 ].sort((a,b)=>a[0].localeCompare(b[0])));
 const manifest=(await import('../scripts/plan-editorial-d1-defaults.mjs'))
  .buildEditorialDefaultsManifest();
 assert.equal(manifest.stats.cohorts['origin-race-portrait-aria'],8);
 for(const [key,ru,en] of rows){
  const id='guideedit.book.origin.'+
   key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
  // New UI fallbacks do not rewrite the installed immutable 0.948 snapshot.
  const archived=manifest.records.filter(r=>r.recordKey===id);
  if(key==='racePortraitChooseAria'){
   assert.deepEqual(archived.map(r=>r.field).sort(),['en','ru']);
   assert.equal(archived.find(r=>r.field==='ru').value,ru);
   assert.equal(archived.find(r=>r.field==='en').value,en);
  }else assert.deepEqual(archived,[],key+' must remain a new source fallback until its own reviewed migration');
  assert.equal(guide.validOverride('book.origin.'+
   key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),
   JSON.stringify({ru:'Проверка',en:'Accessibility check'})),true);
  assert.equal(ru,ru.trim(),'No invisible spaces in editable RU: '+key);
  assert.equal(en,en.trim(),'No invisible spaces in editable EN: '+key);
 }
 const start=app.indexOf('function renderRaces('),
  end=app.indexOf('const CLASS_PARENT_FALLBACK',start);
 const carousel=app.slice(start,end);
 assert.match(carousel,/const select=bindOwnerInterfaceText\(h\('button',\{id:'originRaceConfirm'[\s\S]*?'origin','racePortraitChooseAria'/);
 assert.match(carousel,/'aria-label',' '\+raceName\+sexSuffix/);
 assert.match(carousel,/'racePortraitPreviewAria'/);
 assert.match(carousel,/'raceGenderGroupAria'/);
 assert.match(app,/ownerInterfaceEditor\('origin',originRacePortraitAriaRows/);
 assert.doesNotMatch(carousel,/img\.setAttribute\('aria-label'/);
 for(const unsafe of ['race-name','race-gender','portrait-index','race-image-url'])
  assert.equal(manifest.records.some(r=>
   r.recordKey==='guideedit.book.origin.'+unsafe),false,
   'Original race identity must not be an owner D1 field: '+unsafe);
});

test('#390 Origin racial-passive dynamic RU/EN captions never become source game data',async()=>{
 const source=app.match(/const originPassiveDynamicRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(source,'One closed bilingual source registry is required');
 const rows=Function('return '+source[1])();
 assert.deepEqual(rows.map(row=>row[0]),[
  'passiveChooseRaceHelp','passiveLoadingHelp','passiveSelectCaption',
  'passiveSelectedCaption','passiveSelectAria','passiveSelectedAria']);
 const manifest=(await import('../scripts/plan-editorial-d1-defaults.mjs'))
  .buildEditorialDefaultsManifest();
 assert.equal(manifest.stats.cohorts['origin-racial-passive-dynamic'],12);
 for(const [key,ru,en] of rows){
  const id='guideedit.book.origin.'+
   key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
  assert.deepEqual(manifest.records.filter(row=>row.recordKey===id)
   .map(row=>row.field).sort(),['en','ru'],key);
  assert.equal(manifest.records.find(row=>row.recordKey===id&&row.field==='ru').value,ru);
  assert.equal(manifest.records.find(row=>row.recordKey===id&&row.field==='en').value,en);
  assert.equal(guide.validOverride('book.origin.'+
   key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),
   JSON.stringify({ru:'Выбрать вариант',en:'Select a trait'})),true);
 }
 const start=app.indexOf('function renderOriginPassives(){'),
  end=app.indexOf('// One controller for all rich skill previews',start);
 const live=app.slice(start,end);
 assert.match(live,/originPassiveCaption\('passiveChooseRaceHelp'\)/);
 assert.match(live,/originPassiveCaption\('passiveLoadingHelp'\)/);
 assert.match(live,/bindOwnerInterfaceText\(/);
 assert.match(live,/,'aria-label','',skill\.name\+' '\)/);
 assert.match(live,/ownerCaptionActionGuard\(btn,badge\)/);
 assert.match(live,/ownerCaptionActionGuard\(btn,label\)/);
 assert.match(live,/event\.shiftKey/);
 assert.doesNotMatch(live,/lang==='en'\?' — selected':' — выбрано'/);
 assert.doesNotMatch(live,/lang==='en'\?'✓ Selected':'✓ Выбрано'/);
 assert.match(app,/ownerInterfaceEditor\('origin',\s*originPassiveDynamicRows\.filter/);
 for(const invalid of ['skill-id','skill-name','racial-passive-id','selected-id']){
  assert.equal(manifest.records.some(row=>
   row.recordKey==='guideedit.book.origin.'+invalid),false,
   'Original source identity cannot be owner copy: '+invalid);
 }
});
