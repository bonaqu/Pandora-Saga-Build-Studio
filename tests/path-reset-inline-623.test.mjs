import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
const css=read('pandora-studio-theme.css');
const equipment=read('pandora-studio-equipment-ui.js');

test('Path reset is a localized inline two-step choice, not native confirm',()=>{
 const begin=app.indexOf(" $('pathResetPoints').onclick=()=>{");
 const end=app.indexOf(" $('pathAutoMastery').onchange=",begin);
 assert.ok(begin>=0&&end>begin);
 const section=app.slice(begin,end);
 assert.doesNotMatch(section,/\bconfirm\(/);
 assert.match(section,/if\(!budgetSummary\(\)\.spent\|\|\$\('pathResetConfirm'\)\)return/);
 assert.match(section,/const note=h\('p',\{class:'path-reset-confirm-note'/);
 assert.match(section,/ownerCopy\('path','resetConfirmHelp',ru,en\)/);
 assert.match(section,/ownerCopyLabel\(note,'path','resetConfirmHelp',ru,en\)/);
 assert.match(section,/role:'group','aria-label':lang==='en'\?/);
 assert.match(section,/onclick:\(\)=>closePathResetConfirm\(true\)/);
 assert.match(section,/event\.key==='Escape'/);
 assert.match(section,/for\(const b of branches\)state\.points\[b\.id\]=0/);
 assert.match(section,/state\.mastery=\{\}/);
 assert.match(css,/\.path-reset-confirm\{display:grid/);
 assert.match(css,/\.path-reset-confirm-actions>button\{/);
 assert.match(app,/function renderBranches\(\)\{[\s\S]*?closePathResetConfirm\(\)/);
});
test('Origin portrait notices and item-loading fallback are bilingual without changing game data',()=>{
 // The retired hidden gender notes are replaced by two visible preview
 // controls only for Human/Elf. Source race identity remains separate.
 const begin=app.indexOf('function renderRaces('),end=app.indexOf('const CLASS_PARENT_FALLBACK',begin);
 const picker=app.slice(begin,end);
 assert.match(picker,/if\(i===0\|\|i===1\)\{/);
 assert.match(picker,/'data-race-gender':String\(value\)/);
 assert.match(picker,/racePreviewIndex=selectedPortraitIndex\(i,value\)/);
 assert.match(app,/\['raceFemaleLabel','Жен\.','Female'\]/);
 assert.match(app,/\['raceMaleLabel','Муж\.','Male'\]/);
 assert.match(app,/function originRaceSexSuffix\(index,gender\)\{[\s\S]*?lang==='en'\?' · male':' · мужчина'[\s\S]*?lang==='en'\?' · female':' · женщина'/);
 assert.doesNotMatch(app,/const genderNotes=/);
 assert.doesNotMatch(read('index.html'),/class="gender-controls" hidden/);
 assert.match(equipment,/Item information is not loaded yet/);
 assert.match(equipment,/Данные о предмете пока не загружены/);
});
