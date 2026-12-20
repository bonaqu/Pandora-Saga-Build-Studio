import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const path=read('pandora-studio-hero-path.js'),app=read('pandora-studio-app.js'),
 equipment=read('pandora-studio-equipment-ui.js'),css=read('pandora-studio-theme.css'),
 html=read('index.html'),release=JSON.parse(read('site-version.json')).release;

test('group summary keeps trained, learned and invested metrics independent of owner text',()=>{
 for(const [key,calculation] of [
  ['pathGroupTrained','M.branchMastery(state,key,innate,caps)'],
  ['pathGroupLearned','M.branchPotential(state,key,innate,caps)'],
  ['pathGroupInvested','M.potential(state,key)']
 ]){
  assert.ok(path.includes("'"+key+"'"),'Editable D1 caption '+key);
  assert.ok(path.includes(calculation),'Authorial caption must not replace game calculation');
 }
 assert.match(path,/const refreshGroupSummary=\(\)=>/);
 assert.match(path,/groupCount\.append\(make\('span',\{text:groupValues\.length\?' · ':''\}\),/);
 assert.match(path,/authored\(api,copyKey,ru,en,'span','path-group-summary-copy'\)/);
 assert.doesNotMatch(path,/groupCount\.textContent=groupSummary\(\)/,
  'Changing points must never delete a live owner-copy binding');
});
test('milestone labels consistently distinguish initial, invested, class cap and absolute threshold',()=>{
 for(const fragment of [
  "'Начально (оч.): '","' · Вложено (оч.): '",
  "' оч. ветки'","'Лимит (оч.):'"
 ])assert.ok(path.includes(fragment),fragment);
 assert.match(path,/authored\(api,'pathUnlockPoints','оч\.','pts',/);
 assert.ok(!path.includes("'Старт: '"),'Outdated start legend must not remain');
 assert.ok(!path.includes("'Предел: '"),'Outdated potential legend must not remain');
 assert.ok(!path.includes("' очков ветки'"),'Wrong long-form threshold must not remain');
 assert.match(path,/const neededInvestment=Math\.max\(0,threshold-base\)/);
 assert.match(path,/Очки умений, распределяемые при развитии персонажа/);
 assert.match(path,/Растёт при использовании умений этой ветки, а также соответствующих типов атак или оружия/);
});
test('outfit mirrored pants has a lock but stays an interactive, nonduplicated slot',()=>{
 assert.match(app,/class:'equipment-slot'\+\(item\?' equipped'/);
 assert.match(app,/class:'stage-shared-mark',text:'🔒'/);
 assert.match(app,/stageSlotView=view==='auto'\?/);
 assert.match(app,/shared\|\|!state\.equipment\?\.\[index\]\?'choose':'details'/);
 assert.match(app,/if\(selectedSlot===5&&oldDress\)/);
 assert.match(css,/\.equipment-slot\.shared-outfit\{/);
 assert.match(css,/\.shared-outfit .equipped-icon/);
 assert.doesNotMatch(app,/disabled:shared/);
});
test('only compatible equipment rows show source-backed Soul slot counts',()=>{
 assert.match(app,/const socketCount=window\.PandoraEquipmentPlan\.supportsSoulSlot\(key,rec\)\?/);
 assert.match(app,/if\(window\.PandoraEquipmentPlan\.supportsSoulSlot\(key,rec\)\)metadata\.push\(/);
 assert.match(app,/h\('span',\{text:' '\+\(socketCount===null\?'—':String\(socketCount\)\)\}\)/);
 assert.match(app,/h\('small',\{\},metadata\)/);
 assert.match(app,/h\('span',\{text:' · '\}\)/,
  'The item-metadata separator is not owner editable');
 assert.match(app,/'Слоты:','Slots:'/,
  'The Soul socket heading uses independently translated D1 copy');
 assert.match(app,/text:' '\+\(socketCount===null\?'—':String\(socketCount\)\)/,
  'The socket capacity is always numeric/source-backed, not D1 authored');
 assert.match(app,/class:'stage-picker-item-label'/);
});
test('approved joined forge bar and variant 5 element grid retain canonical choices',()=>{
 const forgeCss=read('pandora-studio-forge-controls.css');
 assert.ok(html.includes('pandora-studio-forge-controls.css?v='+release));
 assert.ok(html.includes('pandora-studio-owner-inline-ui.css?v='+release));
 const host={};Function('window',read('pandora-studio-enchantment.js'))(host);
 assert.deepEqual(host.PandoraEnchantModel.elements.map(e=>e.id),
 ['fire','ice','lightning','poison','light','dark','rainbow']);
 assert.match(equipment,/for\(let n=0;n<=10;n\+\+\)/);
 assert.match(forgeCss,/\.stage-rich-body \.stage-grade\{\s*display:grid;grid-template-columns:repeat\(11,minmax\(0,1fr\)\)/);
 assert.match(forgeCss,/\.stage-rich-body \.stage-enchant-options\.is-element-options\{\s*display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(forgeCss,/\.stage-rich-body \.stage-enchant-options\.is-element-options button:nth-child\(7\)\{\s*grid-column:span 2/);
 assert.match(forgeCss,/\.stage-rich-body \.stage-enchant-options\.is-type-options\{\s*display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(equipment,/elementIcons=\{fire:'🔥',ice:'❄️',lightning:'⚡',poison:'☠️'/);
 assert.match(equipment,/light:'☀️',dark:'🌑',rainbow:'🌈'/);
 assert.match(equipment,/api\.assignGem\(\{type:key==='type'/);
 assert.match(equipment,/aria-pressed/);
});
test('site shell has clean title/footer, D1-grounded counters and no retired archive UI',()=>{
 assert.match(html,/BUILD STUDIO<small>CHARACTER PLANNER<\/small>/);
 assert.ok(!html.includes('VINTAGE · CHARACTER PLANNER'));
 assert.match(html,/<span id="iconStatus" hidden aria-hidden="true"><\/span>/);
 assert.match(app,/function renderCatalogStatus\(\)/);
 assert.match(app,/\['lead','В энциклопедии:','Encyclopedia:'\]/);
 assert.match(app,/data-catalog-status-value/);
 assert.match(app,/counts=catalogSource\?\.meta\?\.counts/);
 assert.match(app,/data-catalog-status-value/);
 assert.match(app,/String\(counts\[key\]\)/);
 assert.ok(!app.includes("'Cloudflare D1 · актуальный опубликованный каталог'"));
 assert.doesNotMatch(app,/function renderArchiveNotice/);
 assert.doesNotMatch(html,/id="siteNotice"/);
 assert.match(app,/if\(archive&&typeof location!=='undefined'/);
 assert.ok(html.includes(release));
});

test('every stylesheet link is a complete standalone HTML tag',()=>{
 const head=html.slice(0,html.indexOf('</head>'));
 const all=(head.match(/<link\b/g)||[]).length;
 const tags=[...head.matchAll(/<link\b[^<>]*>/g)].map(m=>m[0]);
 assert.equal(tags.length,all,'A nested or unclosed <link> tag swallows the following stylesheet');
 assert.ok(tags.every(x=>/href="[^"]+"/.test(x)));
 assert.ok(head.includes('<link rel="stylesheet" href="pandora-studio-forge-controls.css?v='+release+'"><link rel="stylesheet" href="pandora-studio-owner-inline-ui.css?v='+release+'">'));
});
test('Soul capacity 0–3 stays in one compact row without altering enchantment controls',()=>{
 const forgeCss=read('pandora-studio-forge-controls.css');
 assert.match(equipment,/for\(let n=0;n<=3;n\+\+\)/);
 assert.match(equipment,/class:'stage-enchant-fieldset stage-soul-capacity-fieldset'/);
 assert.match(forgeCss,/\.stage-soul-capacity-fieldset \.stage-enchant-options\.is-element-options\{\s*display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(forgeCss,/\.stage-soul-capacity-fieldset \.stage-enchant-options\.is-element-options button\{\s*height:26px;min-height:26px;padding:0 3px/);
 assert.match(forgeCss,/\.stage-rich-body \.stage-enchant-options\.is-element-options button:nth-child\(7\)/);
});
