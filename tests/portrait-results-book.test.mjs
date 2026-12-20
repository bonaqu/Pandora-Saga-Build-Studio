import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('index.html'),app=read('pandora-studio-app.js'),stage=read('pandora-studio-hero-book.js'),css=read('pandora-studio-theme.css');
test('original portrait and rails stay intact with dedicated book controls',()=>{
 assert.match(html,/id="hero"[^>]*role="button"[^>]*tabindex="0"/);
 for(const id of ['stageAttributes','railLeft','railRight'])
  assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/id="hero"[^>]+aria-controls="stageAttributes"[^>]*>\s*<button id="portraitBookOpen"[^>]*aria-controls="stageAttributes"/);
 for(const id of ['jumpEquipment','stageBuffToggle','stageAttributeToggle'])
  assert.doesNotMatch(html,new RegExp('id="'+id+'"'));
 assert.match(css,/img#hero:not\(\.admin-edit\)\{cursor:default!important\}/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
test('click, Enter, Space, Escape and back action switch the existing overlay',()=>{
 assert.match(app,/\$\('hero'\)\.addEventListener\('click',openHeroBook\)/);
 assert.match(app,/event\.key==='Enter'\|\|event\.key===' '/);
 assert.match(app,/stageAttributesPage='summary'/);
 assert.match(app,/if\(stageAttributesPage\)\{/);
 assert.doesNotMatch(app,/if\(stageSlotPickerOpen\|\|adminEditing\)return/);
 assert.match(app,/if\(stageSlotPickerOpen\)return/);
 assert.match(app,/removeAttribute\('data-edit-key'\)/);

 assert.match(app,/attributes:stageAttributesPage/);
});
test('six accessible chapters and guarded toggle setters share one build model',()=>{
 for(const label of ['Итоги','Атака','Защита','Восстановление','Эффекты','Усиления'])
  assert.ok(stage.includes("'"+label+"'"),label);
 assert.match(app,/window\.PandoraStageAttributes\.bookPages\.some/);
 assert.match(app,/onBuff:\(key,value\)=>setAttributeBuff\(key,value\)/);
 assert.match(app,/onVital:\(key,value\)=>setVitalsEnhancement\(key,value\)/);
 assert.match(app,/availability\[setting\]=availableSkills\[name\]===true/);
 assert.match(app,/equippedShield\?\.slot==='shield'/);
});
test('changing a buff does not force the chapter back to the top',()=>{
 assert.match(app,/priorScroll=root\.querySelector/);
 assert.match(app,/scroll\.scrollTop=priorScroll/);
});
