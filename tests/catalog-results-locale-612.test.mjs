import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('pandora-os-catalog-workbench.js');
const root={};root.window=root;
runInNewContext(read('pandora-studio-honor-guide.js'),root);

test('author-editable catalog explanations cannot lose their pencil on refresh',()=>{
 for(const name of ['russianInfo','formattingInfo','metaStatus'])
  assert.equal(source.includes(name+'.textContent='),false,
   name+' must keep its editable DOM subtree');
 assert.match(source,/const metaStatusDetail=h\('p',\{class:'muted os-sync-meta-detail',hidden:true\}\)/);
 assert.match(source,/metaStatus,metaStatusDetail,/);
 assert.match(source,/metaStatusDetail\.hidden=false/);
 assert.match(source,/metaStatusDetail\.textContent=!next\.meta\?\.sha/);
 assert.match(source,/:fingerprintCount\s+\?tr\(/);
 assert.match(source,/russianCountLabel\.textContent=' · '\+verifiedRussian\.length/);
 assert.match(source,/formattingCountLabel\.textContent=formattingCount/);
 assert.doesNotMatch(source,/russianLabel\.textContent=copy\('russianDescriptionsLabel'/);
 assert.doesNotMatch(source,/formattingLabel\.textContent=copy\('formattingLabel'/);
});

test('comparison statuses use semantic RU/EN author keys, not raw item values',()=>{
 for(const key of [
  'sourceLiveNotice','sourceArchiveNotice','comparisonFound',
  'comparisonFormattingAndRussian','comparisonFormatting',
  'comparisonRussian','comparisonNoChanges','compareSessionExpired',
  'compareNotCompleted'
 ]){
  assert.ok(source.includes("'"+key+"'"),key);
  const dashed=key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase());
  assert.equal(root.PandoraHonorGuide.validOverride('book.catalog-sync.'+dashed,
   JSON.stringify({ru:'Проверка',en:'Verified'})),true,key);
 }
 assert.match(source,/metaStatusDetail\.textContent\+=tr\(/);
 assert.match(source,/if\(from==='server'\)editorialState\(sourceBanner/);
 assert.match(source,/status\.textContent=issue\+tr\(/);
});

test('catalog filters and linked item review keep English defaults while game values stay untouched',()=>{
 for(const name of ['All','New','Changed','Removed','Selected','Needs review',
  'Game links','Same visible text','Explained'])
  assert.ok(source.includes("'"+name+"'"),name);
 assert.match(source,/for\(const \[id,ru,en\]of filterChoices\)/);
 assert.match(source,/const caption=h\('span',\{class:'os-sync-filter-caption'/);
 assert.match(source,/const total=h\('span',\{class:'os-sync-filter-count'/);
 assert.match(source,/text:copy\(key,ru,en\)/);
 assert.match(source,/if\(canEdit&&typeof editLabel==='function'\)editLabel\(caption,key,ru,en,\{onStarted:cancelPending\}\)/);
 assert.match(source,/const value=' · '\+byKind\[id\]/);
 assert.match(source,/if\(count.textContent!==value\)count.textContent=value/);
 assert.doesNotMatch(source,/button\.textContent=tr\(ru,en\)\+' · '\+byKind\[id\]/);
 assert.match(source,/\['foundChanges','Найдено изменений:','Changes found:'\]/);
 assert.match(source,/setCountPart\(summaryParts\.found,changes\.length,hasChanges\)/);
 assert.match(source,/statusCaption\(key\)/);
 assert.doesNotMatch(source,/summary\.textContent\s*=/);
 assert.match(source,/tr\('Связь с предметом изменилась · проверить вручную'/);
 // This is now authored RU/EN copy, not a hardcoded code path. The
 // "published?" decision and original game item reference remain read-only.
 assert.match(source,/\['unpublishedReference','Предмет пока не опубликован в энциклопедии\.'/);
 assert.match(source,/reviewCaption\('small',\{\},'unpublishedReference'\)/);
 assert.match(source,/reviewCaption\('small',\{\},'linkedReferenceContext'\)/);
 assert.match(source,/results\.append\(reviewCaption\('p',\{class:'os-sync-empty'\},'emptyReviewFilter'\)\)/);
 assert.match(source,/const record=upstream\?\.items\?\.\[segment\.id\]\|\|baseline\?\.items\?\.\[segment\.id\]/);
 assert.match(source,/input\.addEventListener\('change',\(\)=>\{/);
 assert.match(source,/setChoice\(change,input\.checked\)/);
 assert.match(source,/row\.classList\.toggle\('os-sync-record-selected',input\.checked\)/);
});
