import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=name=>readFileSync(new URL('../pandora-studio-'+name+'.js',import.meta.url),'utf8');
const sources={book:source('hero-book'),locale:source('ui-locale'),guide:source('honor-guide')};
function fixture(order=['locale']){
 const root={},document={documentElement:{lang:'ru'}};
 const load=name=>Function('window','document',sources[name])(root,document);
 for(const name of order)load(name);
 return {root,document,load,locale:root.PandoraUILocale};
}
const caption='Выбранные усиления';
const captionKey='book-configured-enhancements-5a885897';
const captionField='ui.label.'+captionKey;
const captionRecord='guideedit.book.'+captionField;

test('1093 late Hero Book registers the complete eager RU/EN copy catalog exactly once',()=>{
 const eager=fixture(['book','locale']),late=fixture();
 const initialKeys=late.locale.keys();
 assert.equal(initialKeys.some(key=>key.startsWith('book-')),false);
 assert.equal(late.root.PandoraStageAttributes,undefined);
 assert.equal(late.locale.bookFieldKey(caption),null);
 assert.equal(late.locale.fieldKey(captionKey),null);
 assert.equal(late.locale.baseText(captionKey),captionKey);
 assert.equal(late.locale.text(captionKey),captionKey);
 assert.equal(late.locale.text('wiki','en'),eager.locale.text('wiki','en'));

 late.load('book');
 const book=late.root.PandoraStageAttributes;
 const pairs=Object.entries(book.bookEditorialDefaults);
 assert.equal(pairs.length,215,'All current Hero Book authored defaults are covered');
 for(const [ru,en] of pairs){
  const key=book.bookEditorialKey(ru);
  for(const locale of [eager.locale,late.locale]){
   assert.equal(locale.bookFieldKey(ru),key);
   assert.equal(locale.bookFieldKey(en),eager.locale.bookFieldKey(en));
   assert.equal(locale.fieldKey(key),eager.locale.fieldKey(key));
   assert.equal(locale.baseText(key,'ru'),ru);
   assert.equal(locale.baseText(key,'en'),en);
   assert.equal(locale.text(key,'ru'),ru);
   assert.equal(locale.text(key,'en'),en);
   assert.equal(locale.copyLimit(key),eager.locale.copyLimit(key));
  }
 }
 const expected=eager.locale.keys();
 assert.deepEqual(late.locale.keys(),expected);
 assert.equal(expected.length,initialKeys.length+pairs.length);
 for(let i=0;i<5;i++){
  late.locale.bookFieldKey(caption);
  late.locale.text(captionKey,'en');
  assert.deepEqual(late.locale.keys(),expected);
  assert.equal(new Set(late.locale.keys()).size,expected.length);
 }
 late.locale.keys().push('caller-owned-array');
 assert.deepEqual(late.locale.keys(),expected,'Callers cannot change the registry');
});

test('1093 each synchronous locale lookup can be the first call after Book download',()=>{
 const eager=fixture(['book','locale']);
 const longCaption=Object.entries(eager.root.PandoraStageAttributes.bookEditorialDefaults)
  .find(([ru])=>ru.length>90)[0];
 const longKey=eager.root.PandoraStageAttributes.bookEditorialKey(longCaption);
 const lookups=[
  locale=>locale.bookFieldKey(caption),
  locale=>locale.fieldKey(captionKey),
  locale=>locale.baseText(captionKey,'en'),
  locale=>locale.text(captionKey,'ru'),
  locale=>locale.copyLimit(longKey),
  locale=>locale.keys()
 ];
 for(const lookup of lookups){
  const late=fixture();
  late.load('book');
  assert.deepEqual(lookup(late.locale),lookup(eager.locale));
 }
});

test('1093 preloaded D1 overrides, same-object saves and reset survive late Book registration',()=>{
 const {root,document,load,locale}=fixture();
 const overrides={[captionRecord]:JSON.stringify({ru:'Настроенные бафы QA',en:'Configured buffs QA'})};
 locale.setOverrides(overrides);
 assert.equal(locale.text(captionKey,'ru'),captionKey);
 load('book');
 const book=root.PandoraStageAttributes;
 assert.equal(locale.fieldKey(captionKey),captionField);
 assert.equal(book.bookText(caption),'Настроенные бафы QA');
 document.documentElement.lang='en';
 assert.equal(book.bookText(caption),'Configured buffs QA');

 overrides[captionRecord]=JSON.stringify({ru:'Новая подпись QA',en:'Updated caption QA'});
 locale.setOverrides(overrides);
 assert.equal(book.bookText(caption),'Updated caption QA');
 document.documentElement.lang='ru';
 assert.equal(book.bookText(caption),'Новая подпись QA');
 assert.equal(locale.bookFieldKey('Новая подпись QA'),null);
 overrides[captionRecord]='{broken';
 locale.setOverrides(overrides);
 assert.equal(book.bookText(caption),caption);
 delete overrides[captionRecord];
 locale.setOverrides(overrides);
 document.documentElement.lang='en';
 assert.equal(book.bookText(caption),'Configured enhancements');
 for(const value of ['Hero PvP 255','Sword +9','ОЗ: 1900','320007001'])
  assert.equal(locale.bookFieldKey(value),null,'Runtime values stay outside the author copy registry');
});

test('1093 delayed Book preserves verified staged defaults and long-caption override limits',()=>{
 const {root,load,locale}=fixture();
 root.PandoraEditorialDefaults={value:(key,field)=>key===captionRecord?
  {ru:'Подпись staging',en:'Staged caption'}[field]:null};
 locale.setOverrides({[captionRecord]:JSON.stringify({ru:'Подпись владельца'})});
 load('book');
 assert.equal(locale.text(captionKey,'ru'),'Подпись владельца');
 assert.equal(locale.text(captionKey,'en'),'Staged caption');
 locale.setOverrides({});
 assert.equal(locale.text(captionKey,'ru'),'Подпись staging');
 const longCaption=Object.keys(root.PandoraStageAttributes.bookEditorialDefaults)
  .find(ru=>ru.length>90);
 const longKey=root.PandoraStageAttributes.bookEditorialKey(longCaption);
 const longRecord='guideedit.book.'+locale.fieldKey(longKey);
 assert.equal(locale.copyLimit(longKey),350);
 locale.setOverrides({[longRecord]:JSON.stringify({ru:'Я'.repeat(120),en:'A'.repeat(120)})});
 assert.equal(locale.text(longKey,'ru'),'Я'.repeat(120));
 assert.equal(locale.text(longKey,'en'),'A'.repeat(120));
});

test('1093 lazy Book reuses editable action aliases when refreshing live ARIA labels',()=>{
 const {root,document,load,locale}=fixture(['guide','locale']);
 load('book');
 const book=root.PandoraStageAttributes;
 const actions=Object.fromEntries(book.bookAccessibleAliasRows.map(([id])=>[id,{
  attrs:{},setAttribute(key,value){this.attrs[key]=value}
 }]));
 const sourceAction={dataset:{bookSourceAria:'itemOpenPrefix',bookSourceName:'SOURCE ITEM 13041'},
  attrs:{},setAttribute(key,value){this.attrs[key]=value}};
 const target={attrs:{},setAttribute(key,value){this.attrs[key]=value},
  querySelector(selector){
   return actions[selector.match(/^\[data-book-aria-action="([^"]+)"\]$/)?.[1]]||null;
  },
  querySelectorAll(selector){return selector==='[data-book-source-aria]'?[sourceAction]:[]}
 };
 const patch={};
 for(const [id,ru,en] of book.bookAccessibleAliasRows){
  const field=locale.fieldKey(locale.bookFieldKey(ru));
  assert.match(field,/^ui\.label\.book-/);
  assert.equal(locale.baseText(locale.bookFieldKey(ru),'en'),en);
  patch['guideedit.book.'+field]=JSON.stringify({ru:'Действие '+id,en:'Action '+id});
 }
 patch['guideedit.book.book-aria.item-open-prefix']=JSON.stringify({ru:'Открыть предмет QA:',en:'Open item QA:'});
 for(const lang of ['ru','en']){
  document.documentElement.lang=lang;
  book.refreshAccessibility(target,patch,'recovery');
  for(const [id] of book.bookAccessibleAliasRows)
   assert.equal(actions[id].attrs['aria-label'],(lang==='en'?'Action ':'Действие ')+id);
  assert.equal(sourceAction.attrs['aria-label'],
   (lang==='en'?'Open item QA:':'Открыть предмет QA:')+' SOURCE ITEM 13041');
  assert.match(target.attrs['aria-label'],/6/,'Calculated page position remains outside edited copy');
 }
 assert.equal(locale.fieldKey(locale.bookFieldKey('Подробнее')),
  'ui.label.'+book.bookEditorialKey('Подробнее'),'Nested skill details keep their original editor key');
});
