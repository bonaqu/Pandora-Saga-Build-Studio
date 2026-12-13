import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');

test('active build is highlighted independently from compare checkboxes',()=>{
 const app=read('pandora-studio-app.js');
 const css=read('pandora-studio-build-library.css');
 assert.match(app,/const isCurrent=b\.id===activeBuildId/);
 assert.match(app,/if\(isCurrent\)box\.setAttribute\('aria-current','true'\)/);
 assert.match(app,/Текущий билд/);
 assert.match(css,/\.build-grid>\.build-card\.is-current/);
 assert.match(css,/\.build-card-current-label/);
 assert.match(app,/compareIds\.includes\(b\.id\)/);
});

test('profession branch navigation keeps preview distinct and restores native control focus',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-theme.css');
 assert.match(app,/jobPathKey=row\.key;renderJobs\('\[data-class-root=/);
 assert.match(app,/jobPathKey=node\.key;/);
 assert.match(app,/renderJobs\('\[data-class-preview=/);
 assert.match(app,/if\(adminEditing&&adminToken\)ownerCaptionActionGuard\(apply,applyCaption\)/);
 assert.doesNotMatch(app,/if\(adminEditing&&adminToken&&event\.target\?\.closest\?\.\('\[data-origin-copy-key\]'\)\)return/);
 assert.match(app,/grid\.querySelector\(focusSelector\)\|\|grid\.querySelector\('#originClassApply'\)/);
 for(const name of ['root','node','apply'])assert.match(css,new RegExp('\\.origin-class-'+name+':focus-visible'));
 assert.doesNotMatch(app,/Специализация выбрана\. Можно вернуться/);
});

test('obvious origin and hero path tabs do not show duplicate hover guides',()=>{
 const app=read('pandora-studio-app.js'),locale=read('pandora-studio-ui-locale.js');
 for(const selector of ['[data-origin-tab="race"]','[data-origin-tab="class"]','[data-origin-tab="stats"]','#pathGrowthTab','#pathSkillsTab']){
  assert.ok(app.includes("'"+selector+"'"));
 }
 assert.match(app,/for\(const selector of SELF_EXPLANATORY_TABS\)/);
 assert.match(app,/if\(node\.dataset\.guideHint\|\|node\.dataset\.workbenchGuideBound\)/);
 assert.match(app,/PandoraGuideTooltip\?\.attach\?\.\(node,''\)/);
 assert.match(app,/node\.removeAttribute\('aria-description'\)/);
 assert.match(locale,/Развитие — вложить очки\. Умения — посмотреть доступные умения\./);
});

test('item selection offers a forward arrow to properties without another tooltip',()=>{
 const app=read('pandora-studio-app.js'),gear=read('pandora-studio-equipment-ui.js');
 const css=read('pandora-studio-workbench-guidance.css');
 assert.match(gear,/returningToDetails=mode==='choose'&&key==='details'/);
 assert.match(gear,/button\.setAttribute\('aria-label',tr\('Перейти к свойствам'/);
 assert.match(gear,/actionIcon\(key,\{forward:returningToDetails\}\)/);
 assert.match(css,/\.stage-action-svg\{/);
 assert.match(app,/PandoraStageItemUI\.actionIcon\('details',\{forward:true\}\)/);
 assert.match(css,/stage-picker-mode-link>\.stage-action-svg/);
  assert.doesNotMatch(css,/stage-picker-mode-link::before/);
 assert.match(css,/stroke:currentColor/);
 assert.doesNotMatch(app,/PandoraGuideTooltip\?\.attach\(detailsLink/);
});

test('save current and open overwrites the active saved build instead of adding a copy',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/if\(saveBuild\(state\.name\|\|'Новый герой',activeBuildId\)\)openSavedBuild\(b\)/);
 assert.doesNotMatch(app,/if\(saveBuild\(\)\)openSavedBuild\(b\)/);
});
