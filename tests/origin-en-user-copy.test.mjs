import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../pandora-studio-app.js',import.meta.url),'utf8');
const origin=code.slice(code.indexOf('const ORIGIN_STAT_LABELS=['),
 code.indexOf('let activeSkillPreview=null'));

test('Origin and advanced editor share canonical RU/EN stat labels',()=>{
 assert.match(origin,/name:'Проворность',nameEn:'Agility',code:'agi'/);
 assert.match(origin,/name:'Ловкость',nameEn:'Dexterity',code:'dex'/);
 assert.match(origin,/name:'Сила духа',nameEn:'Spirit',code:'spi'/);
 assert.match(code,/ORIGIN_STAT_LABELS\[i\]\.nameEn:ORIGIN_STAT_LABELS\[i\]\.name/);
 assert.match(origin,/statCaption\('remainingPrefix','Свободно:','Available:'\)/);
 assert.match(origin,/visibleCaption\('totalCaption','Итог','Total'\)/);
 assert.match(origin,/visibleCaption\('bonusSuffix','бонус','bonus'\)/);
 assert.match(origin,/visibleCaption\('chooseRaceClass','Выберите расу и профессию'/);
 assert.match(origin,/visibleCaption\('levelBudgetPrefix','Бюджет уровня:'/);
 assert.match(origin,/statsUiCopyRows\.filter\(row=>statsUiAriaKeys\.includes\(row\[0\]\)\)/);
 assert.doesNotMatch(origin,/row\.caption\.textContent=delta/);
});

test('Origin and shared skill previews translate UI controls while preserving game records',()=>{
 assert.match(code,/\['passiveSelectedCaption','✓ Выбрано','✓ Selected'\]/);
 assert.match(code,/\['passiveSelectedAria','— выбрано','— selected'\]/);
 assert.match(origin,/originPassiveCaption\(/);
 assert.match(origin,/bindOwnerInterfaceText\(/);
 assert.match(code,/lang==='en'\?'Level ':'Уровень '/);
 assert.match(code,/lang==='en'\?'Skill':'Умение'/);
 assert.match(code,/\['passiveLoadingHelp','Расовые способности появятся после загрузки каталога\.','Racial passives will appear when the game catalog loads\.'\]/);
 assert.match(code,/const STATS=/);
});

test('profession branch screen-reader labels follow the same RU/EN owner-copy contract',()=>{
 const start=code.indexOf('function renderJobs(');
 const end=code.indexOf('let workbenchReturnFocus=',start);
 assert.ok(start>=0&&end>start);
 const ui=code.slice(start,end);
 const source=code.match(/const originClassWizardAriaRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(source,'Six auditable original aria phrase identities are required');
 const rows=Function('return '+source[1])();
 const expected=[
  ['classStageNavAria','Этап выбора профессии','Class selection stages'],
  ['classBreadcrumbNavAria','Вернуться на предыдущий уровень','Return to a previous class selection stage'],
  ['classSelectedSpecializationAria','выбранная специализация','selected specialization'],
  ['classChosenAria','выбрано','selected'],
  ['classViewSpecializationsAria','перейти к специализациям','view specializations'],
  ['classSelectClassAria','выбрать профессию','select class']
 ];
 assert.deepEqual(rows,expected);
 const treeSource=code.match(/const originClassTreeAriaRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(treeSource,'Current branch has separate bilingual navigation and preview wording');
 assert.deepEqual(Function('return '+treeSource[1])(),[
  ['classRootGroupAria','Направление профессии','Profession direction'],
  ['classTreeGroupAria','Вся ветка профессий','Full profession branch'],
  ['classOpenBranchAria','открыть направление','open direction'],
  ['classPreviewAria','просмотреть профессию','preview profession'],
  ['classPreviewSelectedAria','просмотреть выбранную профессию','preview selected profession']
 ]);
 assert.match(ui,/return bindOwnerInterfaceText\(node,'origin',row\[0\],row\[1\],row\[2\]/);
 assert.match(ui,/'classRootGroupAria'/);assert.match(ui,/'classTreeGroupAria'/);
 assert.match(ui,/isCurrent\?'classPreviewSelectedAria':'classPreviewAria',row\.name\+' — '/);
 assert.match(ui,/'origin','classSelectClassAria','выбрать профессию','select class'/);
 assert.doesNotMatch(ui,/originCopyLabel\([^\n]*row\.name/,'Source class names remain outside authorial records');
});

