import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const html=read('index.html'),app=read('pandora-studio-app.js');
const locale={};
Function('window',read('pandora-studio-ui-locale.js'))(locale);

test('important static player landmarks and controls are translated on RU/EN changes',()=>{
 const cases=[
  ['editorHeading','Pandora Saga Build Studio — character planner'],
  ['workshopArea','Character planner workspace'],
  ['workshopLabel','Character workshop'],
  ['raceChoices','Race selection'],
  ['racePassivesArea','Selected race passives'],
  ['calculatedVitals','Calculated HP and MP'],
  ['baseStatPoints','Base attribute points'],
  ['heroPathPages','Hero Path pages'],
  ['searchSkills','Search skills'],
  ['skillFilter','Skill filter'],
  ['hpShort','HP'],
  ['mpShort','MP'],
  ['closeWorkbench','Close workbench']
 ];
 for(const [key,en] of cases){
  assert.equal(locale.PandoraUILocale.text(key,'en'),en,key);
  assert.notEqual(locale.PandoraUILocale.text(key,'ru'),en,key);
  assert.match(html,new RegExp('data-i18n(?:-aria-label)?="'+key+'"'),key);
 }
 assert.match(html,/data-i18n-aria-label="heroLevel"/);
});

test('EN race cards, preview and confirmation descriptions follow source race/gender',()=>{
 const begin=app.indexOf('function originRaceSexSuffix(');
 const end=app.indexOf('function renderJobs(){',begin);
 assert.ok(begin>=0&&end>begin);
 const races=app.slice(begin,end);
 assert.match(races,/const raceName=races\[i\]\[lang==='en'\?1:0\]/);
 assert.match(races,/lang==='en'\?' · male':' · мужчина'/);
 assert.match(races,/lang==='en'\?' · female':' · женщина'/);
 // Four authorial action phrases now come from the same bilingual D1/CAS
 // registry, not a static inline lang ternary. Race/gender remain source data.
 const registry=app.match(/const originRacePortraitAriaRows=Object\.freeze\((\[[\s\S]*?\])\);/);
 assert.ok(registry,'Source-backed bilingual race ARIA registry must exist');
 const rows=Function('return '+registry[1])();
 assert.equal(rows.length,4);
 assert.equal(new Set(rows.map(row=>row[0])).size,4);
 assert.deepEqual([...rows].sort((a,b)=>a[0].localeCompare(b[0])),[
  ['racePortraitPreviewAria','Посмотреть','Preview'],
  ['raceGenderGroupAria','Образ героя','Character portrait'],
  ['raceArtworkEditAria','Изменить изображение','Edit artwork'],
  ['racePortraitChooseAria','Выбрать','Choose']
 ].sort((a,b)=>a[0].localeCompare(b[0])));
 for(const [key,ru,en] of rows){
  assert.ok(races.includes("'"+key+"'"),'Live race gallery binds '+key);
  assert.notEqual(ru,en,'Both languages must be explicit: '+key);
 }
 assert.match(races,/const select=bindOwnerInterfaceText\(h\('button',\{id:'originRaceConfirm'[\s\S]*?'origin','racePortraitChooseAria'/);
 assert.match(races,/'aria-label',' '\+raceName\+sexSuffix/);
 assert.match(races,/'visual\.race\.'\+index\+'\.'\+\(portraitGender\?'m':'f'\)/);
 assert.match(app,/window\.PandoraUILocale\.apply\(lang\)/);
});

test('calculated origin vitals use locale-specific HP/MP announcements',()=>{
 const from=app.indexOf('function refreshOriginVitalsAccessible(){');
 const to=app.indexOf('\nfunction setVitalsEnhancement(key,value){',from);
 assert.ok(from>=0&&to>from);
 const code=app.slice(from,to);
 assert.match(code,/hpLabel\+' '\+hp\+', '\+mpLabel\+' '\+mp/);
 assert.match(code,/statsUiText\('vitalsLoadingAria'\)/);
 assert.match(app,/\['vitalsLoadingAria','ОЗ и ОМ появятся после загрузки игровых данных\.'/);
 assert.match(html,/<span data-i18n="hpShort">ОЗ<\/span>/);
 assert.match(html,/<span data-i18n="mpShort">ОМ<\/span>/);
});
