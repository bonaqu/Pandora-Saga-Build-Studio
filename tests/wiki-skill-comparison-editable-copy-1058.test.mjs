import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
const start=app.indexOf("const comparisonCopy=(tag,key,ru,en)=>{");
const stop=app.indexOf("\n    // Exact catalog cost/timing differences",start);
assert.ok(start>0&&stop>start);
const end=app.indexOf('\n    // Detailed source mechanics live in the Encyclopedia',stop);
assert.ok(end>stop);
const section=app.slice(start,end);
const copyCode=app.slice(start,stop);
const keys=[
 ['skillComparePrerequisiteHeading','Сравнение с предыдущим умением','Comparison with prerequisite skill'],
 ['skillCompareSourceLead','Параметры каталога:','Catalog parameters:'],
 ['skillCompareCombatCaveat','Это не расчёт итогового боевого эффекта.','This is not a final combat-effect calculation.'],
 ['skillCompareSuccessorHeading','Параметры следующих умений','Next skill parameters'],
 ['skillCompareSuccessorCaveat','Изменения относительно этого умения по данным каталога. Доступность улучшений и итоговый боевой результат не проверены.','Changes relative to this skill from the catalog. Upgrade availability and final combat results are unverified.'],
 ['skillCompareManaLabel','Затраты ОМ','MP cost'],
 ['skillCompareCastLabel','Подготовка, с','Cast, sec'],
 ['skillCompareCooldownLabel','Перезарядка, с','Cooldown, sec'],
 ['skillCompareHeroLevelLabel','Уровень героя','Hero level'],
 ['skillCompareMasteryLabel','Порог мастерства','Mastery requirement'],
 ['skillCompareRangeLabel','Дальность (каталог)','Range (catalog)']
];
const make=(isAdmin,editCalls=[])=>Function('h','ownerCopy','adminEditing','adminToken','ownerCopyLabel',
 copyCode+'\nreturn {comparisonCopy,comparisonLabels};')(
 (tag,props)=>({tag,...props}),
 (section,key,ru,en)=>isAdmin?en:ru,
 isAdmin,isAdmin?'token':'',
 (...args)=>editCalls.push(args)
);
test('all eleven fixed RU/EN source comparison captions have stable unique keys',()=>{
 assert.equal(keys.length,11);
 assert.equal(new Set(keys.map(x=>x[0])).size,keys.length);
 for(const [key,ru,en] of keys){
  assert.ok(app.includes("'"+key+"'"),'Missing source text key '+key);
  assert.ok(app.includes("'"+ru+"'"),'Missing RU default '+key);
  assert.ok(app.includes("'"+en+"'"),'Missing EN default '+key);
 }
});
test('owner view binds the existing inline D1 caption editor, no separate pencil',()=>{
 const edits=[],{comparisonCopy}=make(true,edits);
 const result=comparisonCopy('h4',...keys[0]);
 assert.deepEqual(result,{tag:'h4',text:keys[0][2]});
 assert.equal(edits.length,1);
 assert.equal(edits[0][0],result);
 assert.deepEqual(edits[0].slice(1),['wiki-ui',...keys[0]]);
 assert.match(app,/ownerCopyLabel\(node,'wiki-ui',key,ru,en\)/);
});
test('guest sees canonical RU text and cannot trigger owner caption writes',()=>{
 const edits=[],{comparisonCopy}=make(false,edits);
 const a=comparisonCopy('h4',...keys[0]);
 const b=comparisonCopy('span',...keys[2]);
 assert.equal(a.text,keys[0][1]);
 assert.equal(b.text,keys[2][1]);
 assert.equal(edits.length,0);
});
test('source labels for costs, level, mastery, and range share six editable keys',()=>{
 const {comparisonLabels}=make(false);
 for(const [name,index] of [['mana',5],['cast',6],['cooldown',7],['charLevel',8],['reqLevel',9],['range',10]])
  assert.deepEqual(comparisonLabels[name],keys[index]);
 assert.equal(Object.keys(comparisonLabels).length,6);
 assert.equal((section.match(/comparisonLabels\[change\.key\]/g)||[]).length,2);
 assert.equal((section.match(/comparisonCopy\('dt',\.\.\.field\)/g)||[]).length,2);
});
test('real skill names and source numeric values never enter editable copy',()=>{
 assert.match(section,/document\.createTextNode\(' '\+oldLabel/);
 assert.equal((section.match(/String\(change\.before\)\+' → '\+String\(change\.after\)/g)||[]).length,2);
 assert.equal((section.match(/comparisonCopy\('h4'/g)||[]).length,2);
 assert.doesNotMatch(section,/saveWikiRecordField|saveWikiRecordList|apiRequest\(/);
});
test('the existing guide-edit pathway accepts all new safe keys without DB migration',()=>{
 const begin=app.indexOf('function ownerCopyKey(section,key){');
 const end=app.indexOf('\nfunction ownerCopy(section,key,ru,en){',begin);
 assert.ok(begin>0&&end>begin);
 const ownerCopyKey=Function(app.slice(begin,end)+'\nreturn ownerCopyKey;')();
 const worker=read('worker/index.js');
 assert.ok(worker.includes('guideedit\\.(?:book'));
 const path=/^guideedit\.book\.[a-z][a-zA-Z0-9._:-]{1,80}$/;
 for(const [key] of keys){
  const route='guideedit.book.'+ownerCopyKey('wiki-ui',key);
  assert.match(route,path);
 }
 assert.match(app,/saveGuidePatch\('book\.'\+ownerCopyKey\(section,key\)/);
});
test('canonical English and Russian text fallback is supported by existing Guide',()=>{
 const host={};
 Function('window',read('pandora-studio-honor-guide.js'))(host);
 for(const [key,ru,en] of keys){
  const path='wiki-ui.'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
  const resolved=host.PandoraHonorGuide.field({},path,ru,en);
  assert.equal(resolved.ru,ru);
  assert.equal(resolved.en,en);
 }
});
test('comparison captions remain encyclopedia-only; book and source values unchanged',()=>{
 const book=read('pandora-studio-hero-book.js');
 const wiki=read('pandora-studio-wiki-skill-insights.js');
 assert.doesNotMatch(book,/skillComparePrerequisiteHeading|skillCompareSuccessorHeading/);
 assert.match(wiki,/prerequisiteParameterComparison/);
 assert.match(wiki,/successorParameterComparisons/);
 assert.match(section,/prerequisiteParameterComparison/);
 assert.match(section,/successorParameterComparisons/);
 assert.doesNotMatch(copyCode,/editWikiValue|saveGuidePatch|saveWikiRecord/);
});
