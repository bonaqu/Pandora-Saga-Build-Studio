import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL('data/os/'+name+'.json',root),'utf8'));
const ctx={window:{}};
vm.runInNewContext(readFileSync(new URL('pandora-os-catalog-human-review.js',root),'utf8'),ctx);
const describe=ctx.window.PandoraCatalogHumanReview.describe;
const after={monsters:read('monsters'),items:read('items')};
const context={baseline:{monsters:after.monsters,items:after.items},upstream:after};
const change=(dataset,key,before,current)=>({
 dataset,key,id:dataset+'\\0'+key,kind:'changed',title:String(key),before,after:current
});
test('a caravan resistance difference is readable in Russian and keeps every changed stat',()=>{
 const current=after.monsters['43601'],old=structuredClone(current);
 for(const code of ['fire','cold','lightning','poison','charm','magic','holy','dark'])
  old.resists[code]=code==='magic'?30:25;
 const result=describe(change('monsters','43601',old,current),context);
 assert.equal(result.title,'Караван Союза');
 assert.equal(result.rows.length,8);
 assert.ok(result.rows.some(r=>r.label==='Сопротивление огню'&&r.before==='25'&&r.after==='15'));
 assert.ok(result.rows.some(r=>r.label==='Сопротивление магии'&&r.before==='30'&&r.after==='15'));
 assert.match(result.summary,/Сопротивление огню/);
 assert.doesNotMatch(result.summary,/resists\.|\{|\[/);
 assert.equal(result.uncertain,false);
});
test('health point increases display source values, not raw life keys',()=>{
 const current=after.monsters['43641'],old={...current,life:30000};
 const result=describe(change('monsters','43641',old,current),context);
 assert.ok(result.rows.some(r=>r.label==='Очки здоровья (ОЗ)'&&r.before==='30 000'&&r.after==='60 000'));
 assert.doesNotMatch(result.summary,/life/);
});
test('drop entries use monster and item names and identify changed chances or slots',()=>{
 const id='43730',current=structuredClone(read('drops')[id]),old=structuredClone(current);
 old.d[0].p=100;delete old.d[0].slotAdd;
 const result=describe(change('drops',id,old,current),context);
 assert.match(result.title,/Добыча · Хранитель пепла/);
 assert.ok(result.rows.some(r=>r.label.includes('Шанс в таблице')&&r.before==='100'&&r.after==='20'));
 assert.ok(result.rows.some(r=>r.label.includes('Доп. слоты')));
 assert.doesNotMatch(result.summary,/\[\{|slotAdd|\bd\b/);
 assert.equal(result.uncertain,false);
});
test('source metadata appears as technical-only and is not bulk safe',()=>{
 const old={sha:{'monster/monster.csv':'old'},counts:{items:1116}};
 const current={sha:{'monster/monster.csv':'new'},counts:{items:1116}};
 const result=describe(change('meta','@dataset',old,current),context);
 assert.equal(result.service,true);assert.equal(result.uncertain,true);
 assert.match(result.summary,/контрольные сведения: 1 файл/);
 assert.doesNotMatch(result.summary,/monster\.csv|sha\./);
});
test('atomic instance changes identify the affected quest by its Russian name',()=>{
 const current=read('instances'),old=structuredClone(current);
 old[0].blurbRu='Устаревшее описание';
 const result=describe(change('instances','@dataset',old,current),context);
 assert.equal(result.rows.length,1);
 assert.match(result.rows[0].label,/Беглец · Описание/);
 assert.doesNotMatch(result.summary,/\[\{|@dataset/);
});
test('unknown complex fields are not given a made-up gameplay meaning',()=>{
 const result=describe(change('items','1',{name:'Old',obscure:{x:1}},
  {name:'New',obscure:{x:2}}),context);
 assert.equal(result.uncertain,true);
 assert.ok(result.technical.includes('obscure.x'));
 assert.ok(result.rows.some(x=>x.label==='Название'));
 assert.ok(result.rows.every(x=>!x.label.includes('obscure')));
});


test('numeric change is shown as a signed neutral delta, not an inferred game advantage',()=>{
 const previous={name:'Караван Союза',resists:{fire:25}};
 const next={name:'Караван Союза',resists:{fire:15}};
 const details=describe(change('monsters','43601',previous,next),context);
 const fire=details.rows.find(x=>x.label==='Сопротивление огню');
 assert.equal(fire.difference,'−10');
 assert.equal(fire.delta,-10);
 assert.equal(details.uncertain,false);
});
test('unrecognized resistance is not silently classified as a known game attribute',()=>{
 const result=describe(change('monsters','43601',
  {resists:{mystery:1}},{resists:{mystery:2}}),context);
 assert.equal(result.uncertain,true);
 assert.ok(result.technical.includes('resists.mystery'));
 assert.equal(result.rows.length,0);
});
test('NPC trades identify obtained item, required materials and stated costs',()=>{
 const source=read('trades'),previous=structuredClone(source),current=structuredClone(source);
 const first=current.trades[0];
 first.gold=12;first.mats[0].n+=20;
 const result=describe(change('trades','@dataset',previous,current),context);
 assert.match(result.summary,/1/);
 assert.ok(result.rows.some(x=>x.label.includes('Золото')&&x.after==='12'));
 assert.ok(result.rows.some(x=>x.label.includes('Нужные предметы')));
 assert.doesNotMatch(result.summary,/mats|@dataset/);
 assert.equal(result.uncertain,true,'atomic trades require manual approval even with readable lines');
});
test('chest reward groups show item names and group-scoped chances without false guarantee',()=>{
 const source=read('chests'),previous=structuredClone(source),current=structuredClone(source);
 current.boxes[0].rolls[0][0].p=90;
 const result=describe(change('chests','@dataset',previous,current),context);
 assert.match(result.title,/сундук/i);
 assert.ok(result.rows.some(x=>x.label.includes('Набор наград 1')&&
  x.label.includes('Шанс внутри набора')&&x.before==='100'&&x.after==='90'));
 assert.match(result.summary,/Значения шансов относятся к отдельным наборам наград/);
 assert.equal(result.uncertain,true);
 assert.doesNotMatch(result.summary,/rolls|@dataset/);
});
test('ambiguous repeated reward IDs cannot bypass the manual-review warning',()=>{
 const source=read('chests'),previous=structuredClone(source),current=structuredClone(source);
 current.boxes[0].rolls[0].push({...current.boxes[0].rolls[0][0],p:40});
 const result=describe(change('chests','@dataset',previous,current),context);
 assert.equal(result.uncertain,true);
 assert.ok(result.technical.some(x=>x.includes('одинаковым ID')));
});
test('modified combat tables and expertise categories show sections, never invented math',()=>{
 const tbl=describe(change('tables','@dataset',{weaponPlus:{1:{ratio:2}}},{weaponPlus:{1:{ratio:3}}}),context);
 assert.match(tbl.summary,/Усиление оружия/);
 assert.equal(tbl.uncertain,true);
 assert.ok(tbl.rows.some(x=>x.label.includes('Усиление оружия · Заточка +1')&&x.label.includes('ratio')&&x.before==='2'&&x.after==='3'));
 const master=describe(change('expertise','@dataset',{limit:{WARRIOR:{slash:2}}},
  {limit:{WARRIOR:{slash:3}}}),context);
 assert.match(master.summary,/Пределы мастерства/);
 assert.equal(master.uncertain,true);
});
test('changed English item name is anchored to the Russian game item instead of a raw number',()=>{
 const result=describe(change('strings.en','items/1',{n:'Old'},{n:'Gladius'}),context);
 assert.match(result.title,/Спата/);
 assert.ok(result.rows.some(x=>x.label==='Название на английском'&&x.after==='Gladius'));
 assert.equal(result.uncertain,false);
});


test('additional dungeon description is shown without raw JSON',()=>{
 const old=read('instances'),next=structuredClone(old);
 next[0].blurb='Updated game-side English description';
 const result=describe(change('instances','@dataset',old,next),context);
 assert.ok(result.rows.some(row=>row.label.includes('Беглец · Английское описание')));
 assert.equal(result.uncertain,false);
});
test('repeated monster-drop IDs are marked for manual review instead of silently matched',()=>{
 const before={d:[{i:50001,p:30},{i:50001,p:20}]};
 const next={d:[{i:50001,p:35},{i:50001,p:20}]};
 const result=describe(change('drops','43601',before,next),context);
 assert.equal(result.uncertain,true);
 assert.ok(result.technical.some(x=>x.includes('Несколько одинаковых предметов')));
});
test('Russian count labels agree for singular and plural game records',()=>{
 const before={sha:{'a.csv':'old','b.csv':'old'},counts:{items:1}};
 const next={sha:{'a.csv':'new','b.csv':'new'},counts:{items:1}};
 assert.match(describe(change('meta','@dataset',before,next),context).summary,/2 файла/);
 const chests=read('chests'),updated=structuredClone(chests);
 updated.boxes[0].rolls[0][0].p=90;
 assert.match(describe(change('chests','@dataset',chests,updated),context).summary,/1 сундуке/);
});


test('all six changed attributes retain independent values and canonical RU/EN names',()=>{
 const original={vit:11,str:12,agi:23,dex:14,spi:15,int:16};
 const updated={vit:12,str:14,agi:26,dex:18,spi:20,int:22};
 const result=describe(change('monsters','43601',original,updated),context);
 assert.equal(result.rows.length,6);
 for(const [i,[ru,en]] of [
  ['ВЫН (Выносливость)','STA (Stamina)'],['СИЛ (Сила)','STR (Strength)'],
  ['ПРВ (Проворность)','AGI (Agility)'],['ЛВК (Ловкость)','DEX (Dexterity)'],
  ['СД (Сила духа)','SPR (Spirit)'],['ИНТ (Интеллект)','INT (Intellect)']
 ].entries()){
  const row=result.rows.find(x=>x.label===ru);
  assert.equal(row?.labelEn,en);
  assert.equal(row.difference,'+'+(i+1));
 }
});
test('original English item descriptions are readable, not unknown technical d fields',()=>{
 const before={n:'Gladius',d:'Old translated description'};
 const next={n:'Gladius',d:'A sword resembling a dagger.AGI +1.'};
 const result=describe(change('strings.en','items/1',before,next),context);
 assert.match(result.title,/Спата/);
 assert.ok(result.rows.some(x=>x.label==='Описание на английском'&&
  x.after.includes('AGI +1')));
 assert.equal(result.uncertain,false);
});
test('adding or removing a record explains known fields rather than showing only ID',()=>{
 const previous=change('items','900',{name:'Старый предмет',level:12},undefined);
 previous.kind='removed';
 const removed=describe(previous,context);
 assert.match(removed.summary,/Удалено/);
 assert.ok(removed.rows.some(x=>x.label==='Название'));
 const added=change('monsters','901',undefined,{name:'Новый монстр',level:5,life:100});
 added.kind='added';
 const result=describe(added,context);
 assert.match(result.summary,/Добавлено/);
 assert.ok(result.rows.some(x=>x.label==='Очки здоровья (ОЗ)'));
});
test('object field order does not create false changes in source review',()=>{
 const previous={name:'Караван Союза',resists:{fire:25,cold:15}};
 const next={resists:{cold:15,fire:25},name:'Караван Союза'};
 const result=describe(change('monsters','43601',previous,next),context);
 assert.equal(result.rows.length,0);
 assert.equal(result.uncertain,false);
});
test('NPC recipe trade limit changes are decoded as source daily/weekly constraints',()=>{
 const trades=read('trades'),previous=structuredClone(trades),current=structuredClone(trades);
 const original=current.trades.find(x=>x.limit?.period==='weekly');
 assert.ok(original);
 original.limit.n+=1;
 const result=describe(change('trades','@dataset',previous,current),context);
 assert.ok(result.rows.some(x=>x.label.includes('Лимит обменов')&&
  x.before.includes('в неделю')&&x.after.includes('в неделю')));
 assert.equal(result.uncertain,true);
 assert.ok(result.technical.some(x=>x.includes('целым разделом')));
});
test('a gold-only chest reward displays its payout range instead of a fake item ID',()=>{
 const source=read('chests'),previous=structuredClone(source),next=structuredClone(source);
 const chest=next.npc.find(x=>x.i===52002);
 assert.ok(chest);
 const prize=chest.rolls.flat().find(x=>Array.isArray(x.gold));
 assert.ok(prize);
 prize.gold[0]+=500;
 const result=describe(change('chests','@dataset',previous,next),context);
 const line=result.rows.find(row=>row.label.includes('Золото')&&row.label.includes('Сумма золота'));
 assert.ok(line,'changed gold range should be presented in a normal gameplay row');
 assert.match(line.after,/\d/);
 assert.ok(!line.label.includes('Предмет №'),'gold is not a numbered item');
});
test('chest refinement changes are recognized as their own gameplay parameter',()=>{
 const source=read('chests'),previous=structuredClone(source),next=structuredClone(source);
 const chest=next.boxes.find(x=>x.i===51016);
 assert.ok(chest);
 const prize=chest.rolls.flat().find(x=>typeof x.plus==='number');
 assert.ok(prize);
 prize.plus+=1;
 const result=describe(change('chests','@dataset',previous,next),context);
 assert.ok(result.rows.some(row=>row.label.includes('Уровень заточки')&&
  row.before==='3'&&row.after==='4'));
 assert.equal(result.uncertain,true,'source group remains atomic, even when readable');
});


test('expanded bilingual review never truncates an actual description',()=>{
 const long='Длинное описание '.repeat(35);
 const result=describe(change('strings.en','items/1',{d:'Short'},
  {d:long}),context);
 const field=result.rows.find(row=>row.label==='Описание на английском');
 assert.ok(field);
 assert.ok(field.after.length<field.afterFull.length,'headline preview stays compact');
 assert.equal(field.afterFull,long);
 assert.equal(field.beforeFull,'Short');
});
test('English NPC and map sources resolve their original Russian catalogue names',()=>{
 const source=read('trades');
 const contextual={...context,upstream:{...context.upstream,trades:source}};
 const npcId=Object.keys(source.npcs)[0],mapId=Object.keys(source.mapNames)[0];
 const npc=describe(change('strings.en','tradeNpcs/'+npcId,
  {n:'Old'},{n:'New'}),contextual);
 assert.ok(npc.title.includes(source.npcs[npcId].name));
 const location=describe(change('strings.en','tradeMaps/'+mapId,
  {n:'Old'},{n:'New'}),contextual);
 assert.ok(location.title.includes(source.mapNames[mapId].name));
 assert.equal(location.uncertain,false);
});

test('English human-review summaries preserve source meaning and safety classification',()=>{
 const metadata=describe(change('meta','@dataset',
  {sha:{'monster/monster.csv':'old'}},{sha:{'monster/monster.csv':'new'}}),context);
 assert.match(metadata.summaryEn,/Catalog checksums changed: 1 file/);
 assert.match(metadata.cautionEn,/Service metadata should not be accepted separately/);
 assert.match(metadata.summary,/контрольные сведения: 1 файл/);
 assert.equal(metadata.uncertain,true);
 const current=structuredClone(read('drops')['43730']),old=structuredClone(current);
 old.d[0].p=100;
 const drop=describe(change('drops','43730',old,current),context);
 assert.match(drop.summaryEn,/monster loot table changed/);
 assert.match(drop.summary,/таблица добычи монстра/);
 assert.equal(drop.uncertain,false,'Only source evidence decides whether the record is safe');
 const link=describe(change('items','1',
  {desc:'Old <item 53002>'},{desc:'New <item 53006>'}),context);
 assert.equal(link.uncertain,true);
 assert.match(link.summaryEn,/item link in a game description changed/);
 assert.match(link.cautionEn,/Verify its destination/);
 assert.match(link.caution,/Изменилась игровая связь/);
});

test('English human-review fields translate only verified authorial labels, not game values',()=>{
 const before={name:'Караван Союза',life:30000,resists:{fire:25,magic:30}};
 const afterState={name:'Караван Союза',life:60000,resists:{fire:15,magic:15}};
 const review=describe(change('monsters','43601',before,afterState),context);
 assert.equal(review.rows.find(r=>r.label==='Очки здоровья (ОЗ)').labelEn,'Health points (HP)');
 assert.equal(review.rows.find(r=>r.label==='Сопротивление огню').labelEn,'Resistance to fire');
 assert.equal(review.rows.find(r=>r.label==='Сопротивление магии').labelEn,'Resistance to magic');
 assert.equal(review.rows.find(r=>r.label==='Сопротивление огню').after,'15');
 assert.equal(review.uncertain,false);
 const unknown=describe(change('monsters','43601',{resists:{mystery:1}},
  {resists:{mystery:2}}),context);
 assert.equal(unknown.uncertain,true);
 assert.equal(unknown.rows.length,0,'unverified mechanics must not become localized gameplay facts');
});
test('English detail labels preserve item identities, item links and independent extra socket values',()=>{
 const old={d:[{i:53002,p:30,slotAdd:1}]};
 const next={d:[{i:53002,p:45,slotAdd:2}]};
 const review=describe(change('drops','43601',old,next),context);
 const chance=review.rows.find(r=>r.label.endsWith('Шанс в таблице'));
 const slots=review.rows.find(r=>r.label.endsWith('Доп. слоты'));
 assert.ok(chance.labelEn.startsWith('Regular loot · '));
 assert.ok(chance.labelEn.endsWith(' · Listed chance'));
 assert.equal(chance.linkedItemId,'53002');
 assert.equal(chance.after,'45');
 assert.equal(slots.labelEn.endsWith(' · Extra sockets'),true);
 assert.equal(slots.beforeEn,'1 extra socket');
 assert.equal(slots.afterEn,'2 extra sockets');
 assert.equal(slots.after,'2 дополнительных слота');
 assert.equal(review.uncertain,false);
});
test('English detail captions use safe prefixes for named quest fields and checksum metadata',()=>{
 const prev=[{id:1,name:'Известное задание',blurb:'Old description'}];
 const next=[{id:1,name:'Известное задание',blurb:'New description'}];
 const quest=describe(change('instances','@dataset',prev,next),context);
 assert.equal(quest.rows.length,1);
 assert.equal(quest.rows[0].labelEn,'Известное задание · English description');
 const metadata=describe(change('meta','@dataset',{sha:{'a.csv':'old'}},
  {sha:{'a.csv':'new'}}),context);
 assert.equal(metadata.rows[0].labelEn,'File checksums');
 assert.equal(metadata.service,true);
 assert.equal(metadata.uncertain,true);
});

test('nested formula and mastery captions render known English schema without changing arithmetic',()=>{
 const formula=describe(change('tables','@dataset',
  {weaponPlus:{1:{ratio:2,flat:1}}},{weaponPlus:{1:{ratio:3,flat:2}}}),context);
 assert.equal(formula.rows.length,2);
 assert.ok(formula.rows.some(row=>row.labelEn===
  'Weapon refinement · Refinement +1 · Relative parameter (ratio)'&&row.difference==='+1'));
 assert.ok(formula.rows.some(row=>row.labelEn.endsWith(' · Flat modifier (flat)')));
 assert.equal(formula.uncertain,true,'atomic formula publication remains manually reviewed');
 const mastery=describe(change('expertise','@dataset',
  {limit:{WARRIOR:{slash:2}}},{limit:{WARRIOR:{slash:3}}}),context);
 assert.ok(mastery.rows.some(row=>row.labelEn.startsWith('Mastery limits · ')));
 assert.equal(mastery.uncertain,true,'unknown class/source fields still require review');
});
test('unmapped source labels receive neutral English review summary without fictional mechanics',()=>{
 const result=describe(change('items','555',
  {unknownMechanic:1},{unknownMechanic:2}),context);
 assert.equal(result.uncertain,true);
 assert.equal(result.rows.length,0);
 assert.match(result.summaryEn,/Source records differ/);
 assert.match(result.summaryEn,/Manual review is required/);
 assert.ok(result.technical.some(x=>x.includes('unknownMechanic')));
});

test('English review titles translate only source-owned category chrome',()=>{
 const loot=describe(change('drops','43601',{d:[{i:53002,p:20}]},
  {d:[{i:53002,p:30}]}),context);
 assert.match(loot.title,/^Добыча · /);
 assert.match(loot.titleEn,/^Loot · /);
 assert.equal(loot.titleEn.slice(7),loot.title.slice(9),
  'game monster name is not guessed or rewritten');
 const instances=describe(change('instances','@dataset',[],[{id:1,name:'Задание'}]),context);
 assert.equal(instances.titleEn,'Dungeons and quests');
 const formulas=describe(change('tables','@dataset',{weaponPlus:{1:{ratio:1}}},
  {weaponPlus:{1:{ratio:2}}}),context);
 assert.equal(formulas.titleEn,'Game formulas');
 assert.equal(formulas.uncertain,true);
});
test('English review membership and typed sentinels keep actual source data unchanged',()=>{
 const added=describe(change('drops','43601',{d:[]},{d:[{i:53002,p:30}]}),context);
 const membership=added.rows.find(row=>row.linkedItemId==='53002');
 assert.equal(membership.before,'нет');
 assert.equal(membership.after,'есть');
 assert.equal(membership.beforeEn,'absent');
 assert.equal(membership.afterEn,'present');
 const monster=describe(change('monsters','43601',{life:null},{life:30}),context);
 assert.equal(monster.rows[0].before,'не указано');
 assert.equal(monster.rows[0].beforeEn,'not specified');
 assert.equal(monster.rows[0].after,'30');
 assert.equal(monster.rows[0].afterEn,null);
});

test('owner can review changed source notices by added/removed text, not a hidden warnings key',()=>{
 const original={counts:{skills:571},warnings:[
  'Unobtainable item 10','Old map not served','Repeated','Repeated']};
 const next={counts:{skills:571},warnings:[
  'Repeated','New map loaded','Repeated','New item source']};
 const result=describe(change('meta','@dataset',original,next),context);
 assert.equal(result.service,true);
 assert.equal(result.uncertain,true,'technical source notes are never bulk auto-approved');
 assert.match(result.summary,/Предупреждения каталога: \+2 \/ −2/);
 assert.match(result.summaryEn,/Catalog notices changed/);
 assert.ok(result.rows.some(x=>x.label==='Добавлено предупреждение'&&
  x.after.includes('New map loaded')));
 assert.ok(result.rows.some(x=>x.label==='Удалено предупреждение'&&
  x.before.includes('Old map not served')));
 assert.ok(result.rows.some(x=>x.label==='Удалено предупреждение'&&
  x.before.includes('Unobtainable item')));
 assert.ok(!result.technical.includes('warnings'),'source diagnostics must be readable');
});
test('warning order-only differences remain reviewable and do not invent combat stat changes',()=>{
 const old={warnings:['first notice','second notice']};
 const next={warnings:['second notice','first notice']};
 const out=describe(change('meta','@dataset',old,next),context);
 assert.match(out.summary,/изменён порядок/);
 assert.ok(out.rows.some(x=>x.label==='Порядок предупреждений'));
 assert.equal(out.uncertain,true);
 assert.doesNotMatch(out.summary,/урон|сила атаки|точность/i);
});
test('unrecognized diagnostics are fail-closed and large warning diffs stay bounded',()=>{
 const invalid=describe(change('meta','@dataset',
  {warnings:['okay']},{warnings:['okay',{message:'unexpected'}]}),context);
 assert.equal(invalid.uncertain,true);
 assert.ok(invalid.technical.some(x=>x.includes('Некорректная структура предупреждений')));
 const original={warnings:[]},many={warnings:Array.from({length:18},(_,i)=>'Changed '+i)};
 const out=describe(change('meta','@dataset',original,many),context);
 assert.match(out.summary,/\+18 \/ −0/);
 assert.ok(out.rows.length<=8,'very large diagnostic batches must not flood editor');
});
