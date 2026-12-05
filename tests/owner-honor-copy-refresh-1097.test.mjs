import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
// Execute production declarations without starting the application or any
// network/owner operation. Their results, not their source spelling, are tested.
function declaration(name){
 const start=app.indexOf('function '+name+'(');
 const end=app.indexOf('\n}',start);
 assert.ok(start>=0&&end>start,'Missing production helper '+name);
 return app.slice(start,end+2);
}
const helpers=['ownerDockPatchText','honorOverviewPlainChange',
 'refreshVisibleHonorOverview','refreshVisibleWikiLabels'].map(declaration).join('\n');
const json=JSON.stringify;

// These DOM fixtures count actual textContent assignments and model their
// destructive removal of children, including a currently mounted editor.
function node({text='',dataset={},classes=[],attributes={},children=[]}={}){
 let ownText=text,writes=0;
 const attrs=new Map(Object.entries(attributes));
 for(const [key,value]of Object.entries(dataset))
  attrs.set('data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),value);
 const element={dataset,children:[...children],
  get textContent(){return this.children.length?
   this.children.map(child=>child.textContent).join(''):ownText;},
  set textContent(value){writes++;ownText=String(value);this.children=[];},
  get writes(){return writes;},
  matches(selector){
   if(selector.startsWith('.'))return classes.includes(selector.slice(1));
   const names=[...selector.matchAll(/\[([^\]=]+)\]/g)].map(match=>match[1]);
   return names.length>0&&names.every(name=>attrs.has(name));
  },
  querySelector(selector){
   for(const child of this.children){
    if(selector.split(',').some(part=>child.matches(part)))return child;
    const found=child.querySelector(selector);if(found)return found;
   }
   return null;
  }
 };
 return element;
}
function mounted({nodes=[],overrides={},language='ru'}={}){
 const context={override:overrides,lang:language,
  document:{querySelectorAll(selector){
   // This document contains the Honor article only, with no ordinary
   // category controls or skill-filter list belonging to another chapter.
   return selector.startsWith('[')?nodes.filter(item=>item.matches(selector)):[];
  }}
 };
 context.window=context;
 for(const file of ['pandora-studio-honor-guide.js','pandora-studio-wiki-labels.js'])
  vm.runInNewContext(read(file),context);
 vm.runInNewContext(helpers,context);
 return context;
}
const overviewNode=(field,text,children=[])=>node({text,children,
 dataset:{honorOverviewField:field}});
const labelNode=(group,id,text,children=[])=>node({text,children,
 dataset:{honorLabelGroup:group,honorLabelId:id}});
const draft=()=>node({text:'Несохранённый черновик',
 dataset:{ownerTextField:'true'},attributes:{contenteditable:'plaintext-only'}});
const pending=()=>node({text:'Draft awaiting CAS',classes:['wiki-inline-input'],
 attributes:{contenteditable:'false','aria-disabled':'true'}});

test('1097: adding, removing or changing either cloak field requires structured rendering',()=>{
 const context=mounted(),plain=context.honorOverviewPlainChange;
 const defaults=context.PandoraHonorGuide.intro;
 for(const field of ['cloaksRu','cloaksEn']){
  const before={pvpIntroRu:'Первый текст',[field]:defaults[field]};
  const changed={...before,pvpIntroRu:'Новый текст',[field]:defaults[field]+' QA'};
  assert.equal(plain(json(before),json(changed)),false,'changed '+field);
  assert.equal(plain(json({pvpIntroRu:'Первый текст'}),json(before)),false,'added '+field);
  assert.equal(plain(json(before),json({pvpIntroRu:'Новый текст'})),false,'removed '+field);
  assert.equal(plain(json(before),null),false,'reset structured '+field);
 }
});

test('1097: unchanged cloak sources permit plain overview edits and plain reset',()=>{
 const context=mounted(),plain=context.honorOverviewPlainChange;
 const {cloaksRu,cloaksEn}=context.PandoraHonorGuide.intro;
 const before={cloaksRu,cloaksEn,pvpIntroRu:'Прежний текст'};
 const after={...before,pvpIntroRu:'Новый текст',pvpIntroEn:'New text'};
 assert.equal(plain(json(before),json(after)),true);
 assert.equal(plain(json(before),json(before)),true);
 assert.equal(plain(null,json({pvpIntroRu:'Добавленный текст'})),true);
 assert.equal(plain(json({pvpIntroRu:'Удаляемая правка'}),null),true);
});

test('1097: malformed or non-object overview JSON never authorizes plain refresh',()=>{
 const {honorOverviewPlainChange:plain}=mounted();
 for(const malformed of ['{','[','null','[]','"text"','7','false']){
  assert.equal(plain(malformed,'{}'),false,'invalid before '+malformed);
  assert.equal(plain('{}',malformed),false,'invalid after '+malformed);
 }
});

test('1097: overview refresh follows bound source fields and avoids identical DOM writes',()=>{
 const ru=overviewNode('pvpIntroRu','Старый RU'),en=overviewNode('pvpIntroEn','Old EN');
 const unknown=overviewNode('unknownField','Keep unknown');
 const inherited=overviewNode('toString','Keep inherited');
 const untouched=node({text:'Unrelated monthly filter'});
 const body=json({pvpIntroRu:'Сохранённый RU',pvpIntroEn:'Saved EN'});
 const context=mounted({nodes:[ru,en,unknown,inherited,untouched],
  overrides:{'guideedit.honor.overview':body}});
 assert.equal(context.PandoraHonorGuide.validOverride('honor.overview',body),true);
 context.refreshVisibleHonorOverview();
 assert.equal(ru.textContent,'Сохранённый RU');assert.equal(en.textContent,'Saved EN');
 assert.equal(ru.writes,1);assert.equal(en.writes,1);
 for(const other of [unknown,inherited,untouched])assert.equal(other.writes,0);
 context.refreshVisibleHonorOverview();
 assert.equal(ru.writes,1);assert.equal(en.writes,1,'An identical refresh is a DOM no-op');
 delete context.override['guideedit.honor.overview'];
 context.refreshVisibleHonorOverview();
 assert.equal(ru.textContent,context.PandoraHonorGuide.intro.pvpIntroRu);
 assert.equal(en.textContent,context.PandoraHonorGuide.intro.pvpIntroEn);
});

test('1097: overview refresh preserves active plaintext and pending disabled editors',()=>{
 const active=draft(),saving=pending();
 const ru=overviewNode('pvpIntroRu','',[active]);
 const en=overviewNode('pvpIntroEn','',[saving]);
 const context=mounted({nodes:[ru,en],overrides:{'guideedit.honor.overview':
  json({pvpIntroRu:'Сохранённый RU',pvpIntroEn:'Saved EN'})}});
 context.refreshVisibleHonorOverview();
 assert.equal(ru.children[0],active);assert.equal(en.children[0],saving);
 assert.equal(ru.textContent,'Несохранённый черновик');
 assert.equal(en.textContent,'Draft awaiting CAS');
 assert.equal(ru.writes,0);assert.equal(en.writes,0);
 // Once the editor finishes, a subsequent refresh may update that same node.
 ru.children=[];en.children=[];
 context.refreshVisibleHonorOverview();
 assert.equal(ru.textContent,'Сохранённый RU');assert.equal(en.textContent,'Saved EN');
});

test('1097: a late EN overview edit leaves the current RU copy and monthly draft intact',()=>{
 const context=mounted();
 const ru=overviewNode('pvpIntroRu',context.PandoraHonorGuide.intro.pvpIntroRu);
 const input=draft(),monthly=node({children:[input]});
 const page=mounted({nodes:[ru,monthly],language:'ru',overrides:{
  'guideedit.honor.overview':json({pvpIntroEn:'Late saved English introduction'})
 }});
 page.refreshVisibleHonorOverview();
 assert.equal(ru.textContent,context.PandoraHonorGuide.intro.pvpIntroRu);
 assert.equal(ru.writes,0);
 assert.equal(monthly.children[0],input);assert.equal(monthly.writes,0);
});

test('1097: Honor label bindings use the current language and stable source identities',()=>{
 const chapter=labelNode('chapter','honor','Old chapter');
 const section=labelNode('honor','victories','Old section');
 const nav=labelNode('honor','victories','Old navigation');
 const body=json({chapter_honor_ru:'Честь героев',chapter_honor_en:'Hero Honor',
  honor_victories_ru:'Победы героев',honor_victories_en:'Hero victories'});
 const context=mounted({nodes:[chapter,section,nav],language:'ru',overrides:{
  'guideedit.wiki.labels':body
 }});
 assert.equal(context.PandoraWikiLabels.validPatch(JSON.parse(body)),true);
 context.refreshVisibleWikiLabels();
 assert.equal(chapter.textContent,'Честь героев');
 assert.equal(section.textContent,'Победы героев');assert.equal(nav.textContent,'Победы героев');
 context.lang='en';context.refreshVisibleWikiLabels();
 assert.equal(chapter.textContent,'Hero Honor');
 assert.equal(section.textContent,'Hero victories');assert.equal(nav.textContent,'Hero victories');
 context.refreshVisibleWikiLabels();
 for(const item of [chapter,section,nav])assert.equal(item.writes,2);
 assert.equal(section.dataset.honorLabelId,'victories');
 assert.equal(chapter.dataset.honorLabelGroup,'chapter');
});

test('1097: Honor label refresh skips active and pending editors while updating other copies',()=>{
 const active=draft(),saving=pending();
 const heading=labelNode('honor','victories','',[active]);
 const nav=labelNode('honor','victories','',[saving]);
 const duplicate=labelNode('honor','victories','Old untouched copy');
 const context=mounted({nodes:[heading,nav,duplicate],language:'en',overrides:{
  'guideedit.wiki.labels':json({honor_victories_en:'Saved English victories'})
 }});
 context.refreshVisibleWikiLabels();
 assert.equal(heading.children[0],active);assert.equal(nav.children[0],saving);
 assert.equal(heading.writes,0);assert.equal(nav.writes,0);
 assert.equal(duplicate.textContent,'Saved English victories');assert.equal(duplicate.writes,1);
 context.lang='ru';context.refreshVisibleWikiLabels();
 assert.equal(heading.children[0],active);assert.equal(nav.children[0],saving);
 assert.equal(heading.writes,0);assert.equal(nav.writes,0);
 assert.equal(duplicate.textContent,'Победы в PvP');
});
