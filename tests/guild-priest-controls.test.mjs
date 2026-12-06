import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const host={};
Function('window',source('pandora-os-character-calculator.js'))(host);
const calc=host.PandoraOSCalculator;

test('real priest numeric commits reject empty or foreign values without writes and preserve explicit zero',()=>{
 const app=source('pandora-studio-app.js'),from=app.indexOf('function setAttributeBuff(key,value){'),
  to=app.indexOf('\nfunction budgetSummary(){',from);
 assert.ok(from>=0&&to>from);
 Function('window',source('pandora-studio-remaked-buffs.js'))(host);
 const original={skills:JSON.parse(source('data/os/skills.json')),
  classes:JSON.parse(source('data/os/classes.json'))};
 const fields=['priestSpi','priestBlessing','priestHymn'];
 const create=invalidCaster=>{
  const catalog=structuredClone(original);
  if(invalidCaster)catalog.classes.ENCHANTER.id='CLERIC';
  const state={attributeBuffs:{priestEnabled:true,priestClass:'ENCHANTER',
   priestSpi:134,priestBlessing:500,priestHymn:66,priestEncouragement:true,
   priestGratia:true,priestLapisMedio:true,
   remakedSkillIds:[320003001,320011001,330051001,340001001,340004001],
   allyNaturalLevel:56,allyPeaceSpi:'134',allyPeaceHymn:46}};
  const calls={persist:0,preview:0};
  const setter=Function('state','window','catalog','persist','previewBaseStats',
   'renderOriginStats','renderOriginVitals',app.slice(from,to)+';return setAttributeBuff;')(
    state,host,catalog,()=>calls.persist++,()=>{calls.preview++;return{}},()=>{},()=>{});
  return {state,calls,setter};
 };
 for(const invalidCaster of [false,true])for(const field of fields){
  for(const value of [null,false,true,'',' \t',[],[0],[90],{},NaN,Infinity,-Infinity,-1,501,0.5]){
   const {state,calls,setter}=create(invalidCaster),before=structuredClone(state);
   setter(field,value);
   assert.deepEqual(state,before,field+' rejects '+String(value)+' with invalid caster '+invalidCaster);
   assert.deepEqual(calls,{persist:0,preview:0});
  }
  for(const value of [0,'0',42,'42',500,'500',' 45 ']){
   const {state,calls,setter}=create(invalidCaster),before=structuredClone(state.attributeBuffs);
   setter(field,value);
   const minimum=invalidCaster?0:field==='priestBlessing'?71:field==='priestHymn'?30:0,
    maximum=invalidCaster?500:field==='priestBlessing'?90:field==='priestHymn'?65:500;
   assert.equal(state.attributeBuffs[field],Math.max(minimum,Math.min(Number(value),maximum)));
   for(const other of [...fields,'allyNaturalLevel','allyPeaceSpi','allyPeaceHymn'].filter(key=>key!==field))
    assert.equal(state.attributeBuffs[other],before[other]);
   assert.deepEqual(calls,{persist:1,preview:1});
  }
 }
});

test('guild-level automatic passives match Remaked level unlock tables',()=>{
 for(const [level,hp,regen,reduce,exp] of [
  [0,0,0,0,0],[1,0,0,0,2],[2,1,0,0,2],
  [4,2,1,0,3],[6,3,1,3,4],[8,4,2,3,5],
  [10,5,2,6,6],[12,5,2,6,6]
 ]){
  const row=calc.guildPassiveAtLevel(level);
  assert.equal(row.guildHp,hp,'HP rank at guild level '+level);
  assert.equal(row.guildMp,hp,'MP rank at guild level '+level);
  assert.equal(row.guildLifeRecovery,regen);
  assert.equal(row.guildManaRecovery,regen);
  assert.equal(row.physicalReduction,reduce);
  assert.equal(row.magicReduction,reduce);
  assert.equal(row.experience,exp);
 }
 assert.equal(calc.guildPassiveAtLevel(13),null);
 assert.equal(calc.guildPassiveAtLevel(-1),null);
 assert.equal(calc.guildPassiveAtLevel(2.5),null);
});

test('external priest SD 134, blessing 90, hymn 30 use verified original numeric preview',()=>{
 const buffs=calc.legacyBuffPreview({spi:134,blessing:90,hymn:30});
 assert.ok(buffs.gratia.value>0);
 assert.ok(buffs.lapisMedio.value>5);
 assert.ok(buffs.minstrelSong.value>5);
 assert.equal(buffs.gratia.value,5+Math.floor(Math.floor(134/(100/6))*1.9));
 assert.equal(buffs.lapisMedio.value,5+Math.floor(134/(100/3))+Math.floor(90/(100/4)));
});

test('priest and guild controls persist and combat applies only manually selected supported buffs',()=>{
 const app=source('pandora-studio-app.js'),book=source('pandora-studio-hero-book.js'),engine=source('pandora-os-character-calculator.js');
 for(const key of ['priestSpi','priestBlessing','priestHymn','guildLevel','priestEnabled',
  'priestGratia','priestLapisMedio']){
  assert.ok(app.includes(key),'Missing stored setting '+key);
  assert.ok(book.includes(key),'Missing UI setting '+key);
 }
 assert.match(app,/guildPassiveAtLevel\(guildLevel\)/);
 assert.match(app,/effectiveGuildBuffs\.vitals/);
 assert.match(app,/effectiveGuildBuffs\.attributes/);
 assert.match(engine,/const priestEffects=priestActive/);
 assert.match(engine,/priestBonus:priestSpeed/);
 assert.match(engine,/priestBonus:priestDefense/);
 assert.match(book,/class:'stage-guild-passive-row'/);
 assert.match(book,/Ручной выбор усилений/);
});

test('current live OS drop slot variants are preserved as source-specific annotations',()=>{
 const drops=JSON.parse(source('data/catalog-history/pre-2026-11-15/drops.json'));
 for(const id of ['43106','43650','43730','43731','43732']){
  assert.equal(drops[id].d.find(x=>x.i===11095)?.slotAdd,1);
 }
 assert.match(source('pandora-studio-encyclopedia-data.js'),/slotAdd:r\.slotAdd\?\?0/);
 assert.match(source('pandora-studio-app.js'),/Слоты \+/);
});

// Prerequisites from current OS skills 320007001 and 320008001.
test('external priest buffs require correct Blessing mastery and valid numbers',()=>{
 const engine=source('pandora-os-character-calculator.js'),book=source('pandora-studio-hero-book.js');
 const skills=JSON.parse(source('data/os/skills.json'));
 assert.equal(skills['320007001'].name,'Знак атаки');
 assert.equal(skills['320008001'].name,'Знак защиты');
 assert.equal(skills['320007001'].reqs.find(x=>x.branch==='blessing').amount,8);
 assert.equal(skills['320008001'].reqs.find(x=>x.branch==='blessing').amount,12);
 assert.match(engine,/priestCanCast\(320007001\)/);
 assert.match(engine,/Number.isSafeInteger\(priestCast.gratia\)/);
 assert.match(engine,/attributeBuffs\?\.priestGratia===true&&Number\.isFinite\(gratiaPreview\)/);
 assert.match(engine,/priestCanCast\(320008001\)&&\s*attributeBuffs\?\.priestLapisMedio/);
 assert.match(engine,/Number\.isFinite\(priestCast\.lapisMedio\)/);
 assert.match(engine,/Number\.isSafeInteger\(n\)&&n>=0&&n<=500/);
 assert.match(book,/\[320007001,'priestGratia',8\]/);
 assert.match(book,/\[320008001,'priestLapisMedio',12\]/);
});
test('Hero Book buff names use Remaked approved RU identities',()=>{
 const book=source('pandora-studio-hero-book.js');
 for(const name of ['Знак атаки','Знак защиты','Божественная защита',
  'Священное оружие','Темная аура','Чары усиления','Песнь поэта','Песнь чар'])
  assert.ok(book.includes(name),'Missing approved Remaked name: '+name);
 assert.match(book,/'Песнь поэта': "Minstrel's Song"/);
 assert.match(book,/'Песнь чар': "Sage's Song"/);
 assert.match(book,/priestSpi','priestBlessing','priestHymn','priestBenevolence','priestExorcism','priestEnabled'/);
});

// One table-driven test covers boundary thresholds without multiplying test processes.
test('external priest speed/defense reflect selected skills and actual Blessing thresholds',()=>{
 const classes=JSON.parse(source('data/os/classes.json'));
 const skills=JSON.parse(source('data/os/skills.json'));
 const z={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
 function preview(blessing,{enabled=true,spi=134,hymn=30,selected=true}={}){
  return calc.base({classData:classes.WARRIOR,
   raceData:{vit:40,str:50,agi:30,dex:20,spi:70,int:15},
   jobData:z,allocation:z,level:45,
   attributeBuffs:{priestGratia:selected,priestLapisMedio:selected},
   combatContext:{jobKey:'WARRIOR',skillCatalog:skills,
    legacyBuffMasteries:{blessing:0,hymn:0,alchemy:0},
    externalPriest:{enabled,spi,blessing,hymn}}});
 }
 for(const mastery of [0,7,8,11,12,90]){
  const result=preview(mastery);
  const magnitudes=calc.legacyBuffPreview({spi:134,blessing:mastery,hymn:30});
  const currentGratia=5+Math.floor(134*10/100)+Math.floor(mastery*5/100);
  assert.equal(result.combat.attackSpeed.priestBonus,
   mastery>=8?currentGratia:0,'Current OS Velox at Blessing '+mastery);
  assert.equal(result.combat.defense.priestBonus,
   mastery>=12?magnitudes.lapisMedio.value:0,'Lapis at Blessing '+mastery);
 }
 for(const scenario of [{enabled:false},{spi:'134'}]){
  const result=preview(90,scenario);
  assert.equal(result.combat.attackSpeed.priestBonus,0);
  assert.equal(result.combat.defense.priestBonus,0);
 }
});
test('alchemy source names remain correct but never appear as external priest casts',()=>{
 const book=source('pandora-studio-hero-book.js'),skills=JSON.parse(source('data/os/skills.json'));
 assert.equal(skills['220001001'].name,'Яд');
 assert.equal(skills['220001002'].name,'Усиление яда');
 const preview=book.slice(book.indexOf('if(modifiers?.priestCast&&buffs.priestEnabled===true)'),
  book.indexOf('// Use the same exact OS icon resolution'));
 assert.doesNotMatch(preview,/\['toxify'|'toxicAura'/);
 assert.match(book,/'priestHymn','Песнопения'/);
});

// Test the actual UI counter expression without a browser harness.
test('selected buff summary retains unavailable priest choices without counting profile inputs',()=>{
 const code=source('pandora-studio-hero-book.js');
 const from=code.indexOf(' const guildSelected=Number(buffs.guildLevel)>0;');
 const to=code.indexOf(' const status=make(',from);
 assert.ok(from>=0&&to>from,'counter is a self-contained expression');
 const count=Function('buffs','vitalsBuffs','remakedBuffRows',
  code.slice(from,to)+'\nreturn configured;');
 const countBefore=count;
 const selectedCount=(buffs,vitalsBuffs)=>countBefore(buffs,vitalsBuffs,[]);
 const priest={priestEnabled:true,priestSpi:134,priestBlessing:7,
  priestHymn:30,priestGratia:true,priestLapisMedio:true};
 assert.equal(selectedCount(priest,{}),2,'saved unavailable choices remain selected and removable');
 assert.equal(selectedCount({...priest,priestBlessing:8},{}),2,'profile thresholds do not rewrite the selection count');
 assert.equal(selectedCount({...priest,priestBlessing:12},{}),2,'valid selected signs are counted once');
 assert.equal(selectedCount({...priest,priestEnabled:false},{}),0,'disabled priest yields zero');
 assert.equal(selectedCount({...priest,priestBlessing:12,guildLevel:10,
  guildLifeRecovery:2,guildManaRecovery:2}, {guildHp:6,guildMp:6}),9,
  'level 10 counts all seven passive effects, plus two active priest signs');
 const allPriest={...priest,priestEncouragement:true,
  remakedSkillIds:[320003001,320011001,330051001,340001001,340004001]};
 assert.equal(selectedCount(allPriest,{}),8,'direct renderer retains missing source rows in the selected count');
 assert.equal(selectedCount({...allPriest,priestEnabled:false},{}),0);
 const rows=allPriest.remakedSkillIds.map(id=>({id,selected:true,available:false,existing:false}));
 assert.equal(count(allPriest,{},rows),8,'unavailable rows are not dropped or counted twice');
});

test('new hero preloads an editable priest and legacy snapshots merge missing values',()=>{
 const app=source('pandora-studio-app.js'),book=source('pandora-studio-hero-book.js');
 assert.match(app,/priestEnabled:true,priestSpi:134,priestBlessing:90,priestHymn:30/);
 assert.match(app,/attributeBuffs:\{\.\.\.base\.attributeBuffs,\.\.\.record\(raw\.attributeBuffs\)\}/);
 assert.match(app,/attributeBuffs:\{\.\.\.base\.attributeBuffs,\.\.\.record\(draft\.attributeBuffs\)\}/);
 assert.match(app,/typeof rawAttributes\.priestEnabled==='boolean'/);
 assert.match(book,/\['priestSpi','СД жреца','Priest SPR',null\]/);
 assert.match(book,/disabled:buffs\.priestEnabled!==true/);
});
