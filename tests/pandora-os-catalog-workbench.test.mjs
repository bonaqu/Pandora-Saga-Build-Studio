import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const source=readFileSync(new URL('scripts/apply-reviewed-pandora-catalog.mjs',root),'utf8');
const worker=readFileSync(new URL('worker/index.js',root),'utf8');
const app=readFileSync(new URL('pandora-studio-app.js',root),'utf8');
const html=readFileSync(new URL('index.html',root),'utf8');
const workbench=readFileSync(new URL('pandora-os-catalog-workbench.js',root),'utf8');
const ownerLoader=readFileSync(new URL('pandora-studio-catalog-admin-loader.js',root),'utf8');

test('new D1 snapshot ID is valid before any catalog batch writes',()=>{
 const expression=workbench.match(/const snapshot=([^;\n]*crypto\.randomUUID\(\)[^;\n]*);/);
 assert.ok(expression,'catalog workbench must generate the snapshot locally');
 const id=vm.runInNewContext(expression[1],{
  crypto:{randomUUID:()=> 'a1234567-89ab-4cde-8123-456789abcdef'}
 });
 assert.match(id,/^ps-[a-f0-9]{32}$/);
 assert.ok(id.length<=64);
});

test('reviewed GitHub export importer defaults to dry run with explicit write opt-in',()=>{
 assert.match(source,/const write=args\.includes\('--write'\)/);
 assert.match(source,/if\(write\)/);
 assert.match(source,/importer\.normalize\(submitted\.datasets,legacy\)/);
 assert.match(source,/pandora-studio-reviewed\.v1/);
 const result=spawnSync(process.execPath,[new URL('scripts/apply-reviewed-pandora-catalog.mjs',root).pathname],
  {encoding:'utf8'});
 assert.notEqual(result.status,0);
 assert.match(result.stderr,/Usage:/);
});
test('catalog admin gate and live snapshot compare remain server authenticated',()=>{
 assert.match(worker,/if\(!await auth\(request,env\)\)return no\('Unauthorized',401\)/);
 assert.match(worker,/Object\.hasOwn\(data,'expectedActive'\)/);
 assert.match(worker,/WHERE id=1 AND snapshot=\?/);
 assert.match(worker,/Published catalog changed during review/);
 assert.match(workbench,/expectedActive:activeSnapshot/);
 assert.match(workbench,/versions\.size!==1/);
 assert.match(workbench,/importer\.normalize\(combined,legacy\)/);
});
test('admin source failures preserve the upstream reason and do not imply game-client file access',()=>{
 assert.match(app,/error[.]reason=data[.]reason\|\|data[.]code\|\|null/);
 assert.match(app,/error[.]sourceDataset=data[.]sourceDataset\|\|null/);
 assert.match(workbench,/error[.]sourceDataset\?\?=name\+'[.]json'/);
 assert.match(workbench,/PandoraGuideTooltip\?\.attach/);
 assert.match(workbench,/не ищет файлы на твоём компьютере/);
 assert.match(workbench,/Сайт игры не разрешил запрос Cloudflare Worker/);
 assert.match(workbench,/Архивная сверка берёт файлы из репозитория/);
});
test('admin workbench is optional for ordinary players and has explicit selection controls',()=>{
 assert.match(app,/async function showCatalogImport\(event\)/);
 assert.match(app,/if\(!adminToken\|\|!ownerCanStartAdminOperation\(\)\)return/);
 assert.match(app,/await window\.PandoraStudioCatalogAdminLoader\?\.ensure\?\.\(\)/);
 assert.match(workbench,/Ни одно изменение не принято автоматически/);
 assert.match(workbench,/Выбрать понятные изменения/);
 assert.match(workbench,/Снять весь выбор/);
 assert.match(workbench,/Выбрать понятные изменения раздела/);
 assert.match(workbench,/Скачать выбранное для GitHub/);
 assert.match(workbench,/new Set\(\)/);
 assert.match(html,/pandora-studio-catalog-admin-loader\.js\?v=/);
 assert.match(ownerLoader,/pandora-os-catalog-review\.js/);
 assert.match(ownerLoader,/pandora-os-catalog-workbench\.js/);
 assert.doesNotMatch(html,/<script[^>]+src="pandora-os-catalog-workbench\.js/);
});

test('all versioned scripts and styles resolve after descriptive module renames',()=>{
 const names=[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))\?v=([^"]+)"/g)]
   .map(match=>match[1]);
 assert.equal(new Set(names).size,names.length,'runtime assets must not be duplicated');
 for(const file of names)assert.equal(existsSync(new URL(file,root)),true,file);
 // HTML must expose the small loader before the app. The six full audit
 // modules must remain on disk and load in their original dependency order
 // only after an authorized owner explicitly opens the review panel.
 assert.ok(names.indexOf('pandora-studio-catalog-admin-loader.js')<
   names.indexOf('pandora-studio-app.js'));
 const lazyNames=[
  'pandora-os-catalog-import.js','pandora-os-catalog-diff.js',
  'pandora-os-catalog-review.js','pandora-os-catalog-human-review.js',
  'pandora-studio-catalog-safety.js','pandora-os-catalog-workbench.js'
 ];
 for(const file of lazyNames){
  assert.equal(existsSync(new URL(file,root)),true,file);
  assert.ok(ownerLoader.includes("'"+file+"'"),'Missing lazy script '+file);
  assert.ok(!names.includes(file),'Guest must not eagerly fetch '+file);
 }
 for(let i=1;i<lazyNames.length;i++)
  assert.ok(ownerLoader.indexOf("'"+lazyNames[i-1]+"'")<
   ownerLoader.indexOf("'"+lazyNames[i]+"'"),'Lazy module dependency order changed');
 assert.ok(!names.includes('catalog-import.js'));
 assert.ok(!names.includes('catalog-diff.js'));
});

test('Pandora OS sync does not silently update currently published D1 Legacy translations',()=>{
 assert.match(workbench,/legacyLocale[.]json/);
 assert.match(workbench,/review[.]retainLegacyRows/);
 assert.match(workbench,/normalized[.]entries[.]legacyLocale=legacyRows/);
});

test('admin sessions are independent from player sessions and expired admin auth is handled',()=>{
 assert.match(app,/response\.status===401&&token&&token===adminToken/);
 assert.match(app,/path\.startsWith\('\/api\/admin\/'\)/);
 assert.match(app,/adminToken='';adminEditing=false/);
 assert.match(workbench,/error\.httpStatus===401/);
});
test('live sync detects changing source revision and cannot misreport published snapshots',()=>{
 assert.match(workbench,/sourceFile\('meta','server'\)/);
 assert.match(workbench,/review\.strictEqual\(next\.meta,finalMeta\)/);
 assert.match(workbench,/await afterPublish\(\)/);
 assert.match(workbench,/D1 приняла публикацию, но полная проверка каталога на сайте не пройдена/);
 assert.match(workbench,/if \(busy\) return/);
});

test('administrator sees neutral game-catalog labels instead of a source host brand',()=>{
 assert.match(workbench,/Проверить изменения в текущей игре/);
 assert.match(workbench,/Применить выбранные изменения/);
 assert.match(app,/text:'Игровой каталог',onclick:showCatalogImport/);
 assert.doesNotMatch(workbench,/Pandora Saga OS|Pandora Saga Open Server/);
});

test('local export bridge checks for uncommitted catalog modifications before applying',()=>{
 assert.match(source,/ensureUnchangedCheckout\(\)/);
 assert.match(source,/status','--porcelain'/);
 assert.match(source,/flag:'wx'/);
 assert.match(source,/installed\.reverse\(\)/);
 assert.match(source,/pandora-os-reviewed\.v1/,'older downloads remain accepted');
});

test('owner sync dashboard supports kind and approval filters without auto-acceptance',()=>{
 assert.match(workbench,/\['added','Новые','New'\]/);
 assert.match(workbench,/\['changed','Изменённые','Changed'\]/);
 assert.match(workbench,/\['removed','Удалённые','Removed'\]/);
 assert.match(workbench,/\['accepted','Выбранные','Selected'\]/);
 assert.match(workbench,/\['declined','Не выбраны','Not selected'\]/);
 assert.match(workbench,/\.filter\(matchesFilter\)/);
 assert.match(workbench,/Выбрать найденное/);
 assert.match(workbench,/Ни одно изменение не принято автоматически/);
});


test('sync review shows primary update, archival fallback and hidden maintenance tools',()=>{
 assert.match(workbench,/Проверить изменения в текущей игре/);
 assert.match(workbench,/Сверить с сохранённой копией/);
 assert.match(workbench,/Она не проверяет свежесть игрового сервера/);
 assert.match(workbench,/os-sync-advanced/);
 assert.match(workbench,/os-sync-review-steps/);
 assert.match(workbench,/archiveChoice\.open=true/);
 assert.match(workbench,/progress\.hidden=!value/);
 assert.match(workbench,/Не удалось получить открытые игровые данные через Cloudflare Worker/);
 assert.doesNotMatch(workbench,/Сравнить с архивом проекта/);
});


test('catalog admin review interprets source data and excludes raw data from default presentation',()=>{
 const html=readFileSync(new URL('index.html',root),'utf8');
 assert.match(html,/pandora-studio-catalog-admin-loader\.js\?v=/);
 assert.ok(ownerLoader.indexOf("'pandora-os-catalog-human-review.js'")<
  ownerLoader.indexOf("'pandora-os-catalog-workbench.js'"));
 assert.match(workbench,/PandoraCatalogHumanReview/);
 assert.match(workbench,/os-sync-change-summary/);
 assert.match(workbench,/Технические сведения \(для разработчика\)/);
 assert.match(workbench,/Служебных:/);
 assert.match(workbench,/Не выбрано:/);
 assert.match(workbench,/changes\.filter\(safe\)/);
 assert.match(workbench,/if\(from==='server'\)editorialState\(sourceBanner/);
});


test('source text breaks are offered next to publish instead of hidden behind maintenance tools',()=>{
 assert.match(workbench,/const formattingReview=h\('div',\{class:'os-sync-formatting-review',hidden:true\}/);
 assert.match(workbench,/reviewSteps\.append\(formattingReview\)/);
 assert.match(workbench,/formattingReview\.hidden=!reviewing\|\|mode!=='server'\|\|!formattingCount/);
 assert.match(workbench,/syncFormatting=mode==='server'&&formattingToggle\.checked&&formattingCount>0/);
 assert.match(workbench,/\{syncFormatting,syncRussianInstances,localInstances\}/);
 assert.match(workbench,/Другие поля не меняются\. Понадобятся галочка и подтверждение публикации/);
 assert.doesNotMatch(workbench,/h\('summary',\{text:'Дополнительные инструменты'\}\),\s*formattingOption/);
 const css=readFileSync(new URL('pandora-os-catalog-workbench.css',root),'utf8');
 assert.match(css,/\.os-sync-formatting-review\[hidden\]\{display:none\}/);
});

test('missing reviewed RU dungeon blurbs require an explicit checkbox and CAS publication',()=>{
 assert.match(workbench,/const russianReview=h\('div',\{class:'os-sync-formatting-review',hidden:true\}/);
 assert.match(workbench,/russianReview\.hidden=!reviewing\|\|mode!=='server'\|\|!verifiedRussian\.length/);
 assert.match(workbench,/review\.sourceMatchedRussianInstances\(/);
 assert.match(workbench,/russianToggle\.checked&&verifiedRussian\.length>0/);
 assert.match(workbench,/\{syncFormatting,syncRussianInstances,localInstances\}/);
 assert.match(workbench,/Русские описания — проверенная копия проекта/);
 assert.match(workbench,/expectedActive:activeSnapshot/);
 assert.match(workbench,/russianToggle\.addEventListener\('change',refreshActions\)/);
});


test('admin review rejects any D1 response without verified provenance, including translations',()=>{
 assert.match(workbench,/response\.headers\.get\('x-ps-catalog'\)!=='d1'/);
 assert.match(workbench,/localeResponse\.headers\.get\('x-ps-catalog'\)!=='d1'/);
 assert.match(workbench,/Не подтверждён источник D1/);
 assert.match(workbench,/Публикация остановлена/);
});
