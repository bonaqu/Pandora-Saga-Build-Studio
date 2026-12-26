(function(root){
'use strict';
const names={life:'Очки здоровья (ОЗ)',level:'Уровень',vit:'ВЫН (Выносливость)',str:'СИЛ (Сила)',
agi:'ПРВ (Проворность)',dex:'ЛВК (Ловкость)',spi:'СД (Сила духа)',int:'ИНТ (Интеллект)',warding:'Уклонение',
ac:'Защита',magicProtection:'Магическая защита',name:'Название',desc:'Описание',
nameEn:'Название на английском',descEn:'Описание на английском',
d:'Описание на английском',
classes:'Доступные классы',effects:'Эффекты',slot:'Слот экипировки',W:'Атака',
PEN:'Пробитие',n:'Название на английском',blurbRu:'Описание',blurb:'Английское описание',
quest:'Задание',kind:'Тип',mobs:'Монстры',p:'Значение шанса в таблице',
slotAdd:'Дополнительные слоты',lo:'Нижняя граница',hi:'Верхняя граница'};
const elements={physical:'физическому урону',fire:'огню',cold:'холоду',
lightning:'молнии',poison:'яду',charm:'очарованию',magic:'магии',holy:'свету',dark:'тьме'};
// EN review metadata is keyed to known source fields only. Do not translate
// game item names, arbitrary source paths, player records or unknown fields.
const namesEn={life:'Health points (HP)',level:'Level',vit:'STA (Stamina)',str:'STR (Strength)',
 agi:'AGI (Agility)',dex:'DEX (Dexterity)',spi:'SPR (Spirit)',int:'INT (Intellect)',
 warding:'Evasion',ac:'Defense',magicProtection:'Magic defense',
 name:'Name',desc:'Description',nameEn:'English name',descEn:'English description',
 d:'English description',classes:'Available classes',effects:'Effects',
 slot:'Equipment slot',W:'Attack',PEN:'Penetration',n:'English name',
 blurbRu:'Description',blurb:'English description',quest:'Quest',kind:'Type',
 mobs:'Monsters',p:'Listed chance',slotAdd:'Extra sockets',
 lo:'Lower bound',hi:'Upper bound'};
const elementsEn={physical:'physical damage',fire:'fire',cold:'cold',
 lightning:'lightning',poison:'poison',charm:'charm',magic:'magic',
 holy:'holy',dark:'dark'};
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const plural=(count,one,few,many)=>{
 const n=Math.abs(count)%100,units=n%10;
 return n>=11&&n<=14?many:units===1?one:units>=2&&units<=4?few:many;
};
const canonical=value=>Array.isArray(value)?value.map(canonical):
 plain(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const same=(a,b)=>root.PandoraOSCatalogReview?.equal
 ?root.PandoraOSCatalogReview.equal(a,b):
 JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const cleanText=text=>text.replace(/<br\s*\/?>/gi,'\n')
 .replace(/\r\n?/g,'\n').replace(/<\/?(?!item\b)[a-z][a-z0-9-]*(?:\s+[^<>]*)?>/gi,'');
const value=x=>x===undefined?'отсутствует':x===null?'не указано':
 typeof x==='number'?new Intl.NumberFormat('ru-RU').format(x):
 typeof x==='boolean'?(x?'да':'нет'):
 typeof x==='string'?(cleanText(x).length>160?cleanText(x).slice(0,157)+'…':cleanText(x)):
 Array.isArray(x)?x.length+' записей':'изменён состав';
const itemName=(id,ctx)=>{const item=ctx?.upstream?.items?.[id]||ctx?.baseline?.items?.[id];
 const n=item?.name?.ru||item?.name;return typeof n==='string'?n:'Предмет без подтверждённого названия'};
const monsterName=(id,ctx)=>ctx?.upstream?.monsters?.[id]?.name||
 ctx?.baseline?.monsters?.[id]?.name||'Монстр без подтверждённого названия';
const fieldName=path=>path.startsWith('resists.')?
 (elements[path.slice(8)]?'Сопротивление '+elements[path.slice(8)]:null):
 names[path]||null;
const fieldNameEn=path=>path.startsWith('resists.')?
 (elementsEn[path.slice(8)]?'Resistance to '+elementsEn[path.slice(8)]:null):
 namesEn[path]||null;

const sectionNames={
 weaponPlus:'Усиление оружия',magicPlus:'Усиление магии',
 raceInit:'Начальные характеристики рас',jobInit:'Начальные параметры классов',
 abilityPoint:'Очки характеристик',exp:'Опыт персонажа',
 lvModify:'Поправки уровней',dropModify:'Изменения добычи',
 levelCap:'Предел уровня',expCap:'Предел опыта',
 premium:'Премиум-параметры',forge:'Улучшение предметов',afk:'Параметры отсутствия',
 zoneDrops:'Добыча по локациям',limit:'Пределы мастерства',
 expCurve:'Опыт мастерства',get:'Начисление мастерства',branchNames:'Названия веток'
};
const sectionNamesEn={
 weaponPlus:'Weapon refinement',magicPlus:'Magic refinement',
 raceInit:'Race starting attributes',jobInit:'Class starting attributes',
 abilityPoint:'Attribute points',exp:'Character experience',
 lvModify:'Level adjustments',dropModify:'Loot adjustments',
 levelCap:'Level cap',expCap:'Experience cap',
 premium:'Premium parameters',forge:'Item upgrade settings',afk:'AFK settings',
 zoneDrops:'Loot by location',limit:'Mastery limits',
 expCurve:'Mastery experience',get:'Mastery gains',branchNames:'Branch names'
};


// The public OS calculator (sp/Nl/JR in pandorasaga-os.com assets, 2026-11-13)
// models independent rolls: clamp(base + perMember*(party-1),0,100)/itemCount.
// This is a website probability projection, NOT verified game-server mechanics.
function analyzeZoneLootImpact(oldZones,newZones,ctx){
 const allowed=new Set(['mob','kind','base','perMember','items','t','ws','quest']);
 const allowedItem=new Set(['i','lo','hi','slotN','slotP']);
 const entries=zones=>{
  const result=new Map();
  if(!Array.isArray(zones))return result;
  for(const zone of zones){
   if(!Number.isSafeInteger(zone?.map)||!Array.isArray(zone.rows))continue;
   for(const row of zone.rows){
    if(!plain(row)||!['hook','csv'].includes(row.kind)||!Array.isArray(row.items)||!row.items.length)continue;
    const ids=row.items.map(i=>i?.i);
    const malformed=ids.some(id=>!Number.isSafeInteger(id)||id<=0)||
     new Set(ids).size!==ids.length||Object.keys(row).some(k=>!allowed.has(k))||
     row.items.some(i=>!plain(i)||Object.keys(i).some(k=>!allowedItem.has(k)));
    const conditional=Boolean(row.t||row.ws||row.quest);
    const invalid=malformed||conditional||!Number.isFinite(row.base)||
     !Number.isFinite(row.perMember)||row.base<0||row.perMember<0||
     row.mob!=null&&!Number.isSafeInteger(row.mob);
    for(const id of new Set(ids.filter(id=>Number.isSafeInteger(id)&&id>0))){
     const key=[zone.map,row.mob??'*',row.kind,id].join('|');
     const group=result.get(key)||{mapId:zone.map,mobId:row.mob??null,kind:row.kind,
      itemId:id,rolls:[],sourceRows:[],invalid:false,reason:''};
     group.sourceRows.push(row);
     group.rolls.push({base:row.base,perMember:row.perMember,n:row.items.length});
     if(invalid){group.invalid=true;group.reason=conditional?
      'действует дополнительное условие (время, мир или квест)':
      'неизвестные либо повреждённые параметры источника'}
     result.set(key,group);
    }
   }
  }
  return result;
 };
 const a=entries(oldZones),b=entries(newZones);
 const name=(section,id,fallback)=>{
  const entry=ctx?.upstream?.[section]?.[id]||ctx?.baseline?.[section]?.[id];
  const n=entry?.name?.ru||entry?.name;
  return typeof n==='string'&&n.trim()?n:fallback+' №'+id;
 };
 const chance=(group,party)=>{
  if(group?.invalid)return null;
  let noDrop=1;
  for(const r of group?.rolls||[]){
   const members=Math.max(1,Math.min(8,Math.floor(party)));
   const p=Math.max(0,Math.min(100,r.base+r.perMember*(members-1)));
   noDrop*=1-p/(100*r.n);
  }
  return Math.round((1-noDrop)*100*1e4)/1e4;
 };
 const percent=(n,other,locale='ru-RU')=>{
  const precision=Math.round(n*100)===Math.round(other*100)&&n!==other?4:2;
  return new Intl.NumberFormat(locale,
   {minimumFractionDigits:precision,maximumFractionDigits:precision}).format(n)+'%';
 };
 const impacts=[],skipped=[];
 for(const key of new Set([...a.keys(),...b.keys()])){
  const old=a.get(key),next=b.get(key);
  // An unrelated conditional roll elsewhere in the catalog is not part
  // of this change. Compare all its conditions, not just its base odds.
  if(old&&next&&same(old.sourceRows,next.sourceRows))continue;
  if(same(old?.rolls||[],next?.rolls||[])&&!old?.invalid&&!next?.invalid)continue;
  const group=old||next;
  const mapName=name('maps',group.mapId,'Локация');
  const mobName=group.mobId==null?'любой монстр этой карты':name('monsters',group.mobId,'Монстр');
  const itemName=name('items',group.itemId,'Предмет');
  const title='«'+mapName+'» · '+mobName+' · «'+itemName+'»';
  const enName=(section,id,fallback)=>ctx?.upstream?.['strings.en']?.[section]?.[id]?.n||
   ctx?.baseline?.['strings.en']?.[section]?.[id]?.n||fallback;
  const titleEn='«'+enName('maps',group.mapId,mapName)+'» · '+
   (group.mobId==null?'Any monster':enName('monsters',group.mobId,mobName))+
   ' · «'+enName('items',group.itemId,itemName)+'»';
  const sizes=[1,4,8],before=sizes.map(n=>chance(old,n)),after=sizes.map(n=>chance(next,n));
  if(before.concat(after).some(n=>n===null)){
   skipped.push({title,reason:old?.reason||next?.reason||'дополнительные условия'});continue;
  }
  if(sizes.every((n,i)=>before[i]===after[i]))continue;
  const oldText=before.map((x,i)=>percent(x,after[i])).join(' / ');
  const newText=after.map((x,i)=>percent(x,before[i])).join(' / ');
  const direction=sizes.every((n,i)=>after[i]<=before[i])?'снизился':
   sizes.every((n,i)=>after[i]>=before[i])?'вырос':'изменился';
  const impact={title,mapId:group.mapId,mobId:group.mobId,mapName,mobName,itemName,itemId:String(group.itemId),kind:group.kind,
   direction,oldRolls:old?.rolls?.length||0,newRolls:next?.rolls?.length||0,
   oldText,newText,before,after};
  impact.preview=title+': соло '+percent(before[0],after[0])+' → '+percent(after[0],before[0])+
   '; 4 игрока '+percent(before[1],after[1])+' → '+percent(after[1],before[1])+
   '; 8 игроков '+percent(before[2],after[2])+' → '+percent(after[2],before[2]);
  // Independent-roll estimates are unchanged, only the output locale differs.
  // Original source map, monster and item names remain unchanged.
  impact.previewEn=titleEn+': solo '+percent(before[0],after[0],'en-US')+
   ' → '+percent(after[0],before[0],'en-US')+
   '; 4 players '+percent(before[1],after[1],'en-US')+
   ' → '+percent(after[1],before[1],'en-US')+
   '; 8 players '+percent(before[2],after[2],'en-US')+
   ' → '+percent(after[2],before[2],'en-US');
  impacts.push(impact);
 }
 impacts.sort((x,y)=>x.mapName.localeCompare(y.mapName,'ru')||
  x.mobName.localeCompare(y.mobName,'ru')||x.itemName.localeCompare(y.itemName,'ru'));
 return {impacts,skipped};
}

function describeZoneDrops(previous,current,ctx,add,unknown){
 // Match exact source rules as a MULTISET before trying to infer edited fields.
 // Duplicates are real source rows: 3 identical rules -> 1 means 2 removed,
 // not an ambiguous change to an individual chance.
 const zones=(rows,version)=>{
  const result=new Map();
  if(!Array.isArray(rows)){unknown(version+': неизвестный список локаций');return result}
  for(const row of rows){
   if(!plain(row)||row.map==null){unknown(version+': запись локации без ID');continue}
   const id=String(row.map);
   if(result.has(id)){unknown(version+': повтор локации №'+id);continue}
   result.set(id,row);
  }
  return result;
 };
 const oldZones=zones(previous,'Опубликованная версия');
 const newZones=zones(current,'Данные игрового сайта');
 const sourceName=(group,id,word)=>{
  const data=ctx?.upstream?.[group]?.[id]||ctx?.baseline?.[group]?.[id];
  const name=data?.name?.ru||data?.name;
  if(typeof name==='string'&&name.trim())return name;
  unknown('Не найдено название '+word+' №'+id);
  return word+' №'+id+' (название не найдено)';
 };
 const kind=row=>{
  if(row?.kind==='csv')return 'Правило из таблицы CSV';
  if(row?.kind==='hook')return 'Правило обработчика добычи';
  unknown('Неизвестный тип правила добычи: '+String(row?.kind));
  return 'Правило неизвестного типа «'+String(row?.kind)+'»';
 };
 const monster=row=>row?.mob==null?'без указанного монстра':
  'монстр «'+sourceName('monsters',row.mob,'монстра')+'»';
 const itemNames=row=>{
  if(!Array.isArray(row?.items)){unknown('Список предметов правила не распознан');return 'предметы не указаны'}
  return row.items.map(entry=>sourceName('items',entry?.i,'предмета')).join(', ');
 };
 const identity=row=>String(row?.kind)+'|'+String(row?.mob??'')+'|'+
  (Array.isArray(row?.items)?row.items.map(entry=>String(entry?.i)).sort().join(','):'?');
 const owner=row=>String(row?.kind)+'|'+String(row?.mob??'');
 const fingerprint=row=>JSON.stringify(canonical(row));
 const numeral=n=>value(n);
 const detailed=row=>{
  const verified=['hook','csv'].includes(row?.kind)&&
   Number.isFinite(row.base)&&Number.isFinite(row.perMember);
  const text=verified?
   (row.kind==='hook'?'Зональная попытка':'Отдельная попытка добычи карты')+
    ': при успехе выбирается один случайный предмет из списка. '+
    'Базовый шанс попытки: '+numeral(row.base)+'%; '+
    'за каждого следующего активного участника на карте: +'+
    numeral(row.perMember)+' процентного пункта. '+
    'Учитывается не более 8 участников (расчётная модель).':
   'Параметры не подтверждены: base='+String(row?.base??'—')+
    ', perMember='+String(row?.perMember??'—')+'.';
  return kind(row)+' · '+monster(row)+' · предметы: '+itemNames(row)+'; '+text;
 };
 const display=x=>x===undefined?'не указано':x!==null&&typeof x==='object'?JSON.stringify(x):x;
 const grouped=(rows,used,signature)=>{
  const map=new Map();
  rows.forEach((row,index)=>{
   if(used.has(index))return;
   const id=signature(row),positions=map.get(id)||[];
   positions.push(index);map.set(id,positions);
  });return map;
 };
 let zonesChanged=0,removedTotal=0,addedTotal=0,editedTotal=0;
 const locations=[];
 const mapFacts=[];
 for(const id of new Set([...oldZones.keys(),...newZones.keys()])){
  const prior=oldZones.get(id),fresh=newZones.get(id);
  if(same(prior,fresh))continue;
  zonesChanged++;
  const name=sourceName('maps',id,'локации');
  if(locations.length<3)locations.push('«'+name+'»');
  const prefix='Локация «'+name+'»';
  const before=Array.isArray(prior?.rows)?prior.rows:[];
  const after=Array.isArray(fresh?.rows)?fresh.rows:[];
  if(!prior||!fresh){
   removedTotal+=before.length;addedTotal+=after.length;
   add(prefix+' · Количество правил',before.length,after.length);
   unknown(prefix+': вся локация '+(prior?'удалена':'добавлена')+' в источнике; требуется проверка');
   mapFacts.push(name+': '+before.length+' → '+after.length+' правил');
   continue;
  }
  for(const code of new Set([...Object.keys(prior),...Object.keys(fresh)])){
   if(code==='map'||code==='rows'||same(prior[code],fresh[code]))continue;
   unknown(prefix+': поле локации '+code+' не расшифровано');
   add(prefix+' · Поле '+code+' (назначение не подтверждено)',
    display(prior[code]),display(fresh[code]));
  }
  if(!Array.isArray(prior.rows)||!Array.isArray(fresh.rows)){
   unknown(prefix+': неизвестный формат правил добычи');continue;
  }
  // The high-level delta is visible even before the long detailed list.
  if(before.length!==after.length)
   add(prefix+' · Всего правил добычи',before.length,after.length);
  const usedBefore=new Set(),usedAfter=new Set();
  let editsInZone=0;
  const matchedExact=grouped(after,usedAfter,fingerprint);
  // Pair as many IDENTICAL copies as possible without considering array order.
  for(let i=0;i<before.length;i++){
   const options=matchedExact.get(fingerprint(before[i]))||[];
   if(!options.length)continue;
   const j=options.shift();
   usedBefore.add(i);usedAfter.add(j);
  }
  const edited=(i,j)=>{
   usedBefore.add(i);usedAfter.add(j);
   const x=before[i],y=after[j];
   const title=prefix+' · '+kind(y)+' · '+monster(y)+' · '+itemNames(y);
   editedTotal++;editsInZone++;
   for(const code of new Set([...Object.keys(x),...Object.keys(y)])){
    if(['items','kind','mob'].includes(code)||same(x[code],y[code]))continue;
    const label={base:'Базовое значение (base; единицы не подтверждены)',
     perMember:'Значение на участника (perMember; единицы не подтверждены)'}[code];
    if(!label)unknown(title+': неизвестный параметр '+code);
    add(title+' · '+(label||'Параметр '+code+' (смысл неизвестен)'),display(x[code]),display(y[code]));
   }
   const toMap=(row)=>{
    const result=new Map();
    if(!Array.isArray(row?.items)){unknown(title+': нет понятного списка предметов');return result}
    for(const item of row.items){
     if(!plain(item)||item.i==null){unknown(title+': предмет без идентификатора');continue}
     const key=String(item.i);
     if(result.has(key))unknown(title+': одинаковый предмет №'+key+' встречается повторно');
     result.set(key,item);
    }
    return result;
   };
   const a=toMap(x),b=toMap(y);
   for(const itemId of new Set([...a.keys(),...b.keys()])){
    const previousItem=a.get(itemId),newItem=b.get(itemId);
    if(same(previousItem,newItem))continue;
    const item=sourceName('items',itemId,'предмета');
    const baseTitle=prefix+' · '+monster(y)+' · предмет «'+item+'»';
    const link=row=>{if(row){row.linkedItemId=itemId;row.linkedItemName=item}};
    if(!previousItem||!newItem){
     link(add(baseTitle+' · Наличие в правиле',previousItem?'есть':'нет',newItem?'есть':'нет'));
     const bounds=row=>row?String(row.lo??'—')+' / '+String(row.hi??'—'):'не указано';
     link(add(baseTitle+' · Границы (lo / hi)',bounds(previousItem),bounds(newItem)));
     continue;
    }
    for(const code of new Set([...Object.keys(previousItem),...Object.keys(newItem)])){
     if(code==='i'||same(previousItem[code],newItem[code]))continue;
     const caption={lo:'Нижняя граница (lo)',hi:'Верхняя граница (hi)'}[code];
     if(!caption)unknown(baseTitle+': неизвестный параметр '+code);
     link(add(baseTitle+' · '+(caption||'Параметр '+code+' (смысл неизвестен)'),
      display(previousItem[code]),display(newItem[code])));
    }
   }
  };
  const matchUnique=signature=>{
   const a=grouped(before,usedBefore,signature),b=grouped(after,usedAfter,signature);
   for(const [key,left] of a){
    const right=b.get(key)||[];
    if(left.length===1&&right.length===1)edited(left[0],right[0]);
    else if(left.length&&right.length)
     unknown(prefix+': есть несколько изменившихся правил с одинаковыми признаками; нельзя надёжно сопоставить старое и новое значения');
   }
  };
  matchUnique(identity);
  matchUnique(owner);
  // Group remaining EXACT source rows by full content and count copies;
  // do not collapse 2/3/9 duplicates into "ambiguous" generic text.
  const original=grouped(before,new Set(),fingerprint);
  const latest=grouped(after,new Set(),fingerprint);
  const leftOver=grouped(before,usedBefore,fingerprint);
  const rightOver=grouped(after,usedAfter,fingerprint);
  for(const [key,positions] of leftOver){
   const row=before[positions[0]];
   const oldCount=original.get(key)?.length||0;
   const newCount=latest.get(key)?.length||0;
   removedTotal+=positions.length;
   const title=prefix+' · Уменьшено число попыток добычи · '+kind(row)+' · '+monster(row)+
    ' · '+itemNames(row);
   add(title+' · Число независимых попыток по расчётной модели',oldCount,newCount);
   const source=add(title+' · Содержание удалённых копий',detailed(row),
    'удалено '+positions.length+' из '+oldCount+'; осталось '+newCount+' '+
     plural(newCount,'одинаковое правило','одинаковых правила','одинаковых правил'));
   if(row?.items?.length===1&&source){
    const itemId=String(row.items[0].i);
    source.linkedItemId=itemId;source.linkedItemName=sourceName('items',itemId,'предмета');
   }
  }
  for(const [key,positions] of rightOver){
   const row=after[positions[0]];
   const oldCount=original.get(key)?.length||0;
   const newCount=latest.get(key)?.length||0;
   addedTotal+=positions.length;
   const title=prefix+' · Добавлены попытки добычи · '+kind(row)+' · '+monster(row)+
    ' · '+itemNames(row);
   add(title+' · Число независимых попыток по расчётной модели',oldCount,newCount);
   add(title+' · Содержание добавленных копий','было '+oldCount+' '+plural(oldCount,'одинаковое правило','одинаковых правила','одинаковых правил'),
    'стало '+newCount+': '+detailed(row));
  }
  if(!leftOver.size&&!rightOver.size&&!editsInZone&&!same(before,after)){
   unknown(prefix+': изменился порядок строк; его значение для игры неизвестно');
   add(prefix+' · Порядок правил','прежний порядок','новый порядок');
  }
  const removed=[...leftOver.values()].reduce((n,list)=>n+list.length,0);
  const added=[...rightOver.values()].reduce((n,list)=>n+list.length,0);
  mapFacts.push(name+': '+before.length+' → '+after.length+
   ' правил; убрано '+removed+', добавлено '+added);
 }
 const intro=zonesChanged+' '+plural(zonesChanged,'локация','локации','локаций');
 const names=locations.length?': '+locations.join(', ')+(zonesChanged>3?' и другие':''):'';
 const facts=mapFacts.slice(0,3).join('; ');
 return 'Затронуто '+intro+names+
  '. '+(facts?facts+'. ':'')+
  'Итого удалено '+removedTotal+', добавлено '+addedTotal+
  (editedTotal?', изменено правил '+editedTotal:'')+
  '. Сравнены точные записи; это не подтверждение актуальной игровой механики.';
}

function describeNestedTable(section,a,b,add,unknown){
 const labels={ratio:'Относительный параметр (ratio)',flat:'Постоянная прибавка (flat)',
  ability:'Очки характеристик',skill:'Очки умений',skillLimit:'Ограничение умений',
  expReq:'Опыт до уровня',req:'Требуемое значение',cumulative:'Накопленное значение',
  normal:'Обычный режим',special:'Особый режим',diff:'Разница уровней',
  mod:'Поправка',atk:'Атака',def:'Защита',magicDef:'Магическая защита',
  plus:'Уровень заточки',weapon:'Оружие',armor:'Броня',
  thresholdSec:'Порог времени (секунды)',...names};
 const labelsEn={ratio:'Relative parameter (ratio)',flat:'Flat modifier (flat)',
  ability:'Attribute points',skill:'Skill points',skillLimit:'Skill cap',
  expReq:'Experience to level',req:'Required value',cumulative:'Accumulated value',
  normal:'Normal mode',special:'Special mode',diff:'Level difference',
  mod:'Adjustment',atk:'Attack',def:'Defense',magicDef:'Magic defense',
  plus:'Refinement level',weapon:'Weapon',armor:'Armor',
  thresholdSec:'Time threshold (seconds)',...namesEn};
 const valueOf=x=>x===undefined?'не указано':x!==null&&typeof x==='object'?JSON.stringify(x):x;
 const labelFor=(key,position)=>key.startsWith('diff=')?'Разница уровней '+key.slice(5):
  key.startsWith('plus=')?'Заточка +'+key.slice(5):
  key.startsWith('map=')?'Локация №'+key.slice(4):
  key.startsWith('id=')?'Запись №'+key.slice(3):
  labels[key]||(/^\d+$/.test(key)?
  position===0&&['weaponPlus','magicPlus'].includes(section)?'Заточка +'+key:
  position===0&&['exp','abilityPoint'].includes(section)?'Уровень '+key:
  'Запись '+(Number(key)+1):'Исходный код «'+key+'»');
 const label=path=>[sectionNames[section]||section,...path.map((k,i)=>labelFor(String(k),i))].join(' · ');
 const labelForEn=(key,position)=>key.startsWith('diff=')?'Level difference '+key.slice(5):
  key.startsWith('plus=')?'Refinement +'+key.slice(5):
  key.startsWith('map=')?'Location #'+key.slice(4):
  key.startsWith('id=')?'Record #'+key.slice(3):
  labelsEn[key]||(/^\d+$/.test(key)?
   position===0&&['weaponPlus','magicPlus'].includes(section)?'Refinement +'+key:
   position===0&&['exp','abilityPoint'].includes(section)?'Level '+key:
   'Record '+(Number(key)+1):'Source code «'+key+'»');
 const labelEn=path=>[sectionNamesEn[section]||section,
  ...path.map((k,i)=>labelForEn(String(k),i))].join(' · ');
 const walk=(x,y,path=[],depth=0)=>{
  if(same(x,y))return;
  if(depth>7){unknown(label(path)+': слишком глубокая структура');add(label(path),valueOf(x),valueOf(y),labelEn(path));return}
  if(plain(x)&&plain(y)){
   for(const k of new Set([...Object.keys(x),...Object.keys(y)]))
    walk(x[k],y[k],[...path,k],depth+1);
  }else if(Array.isArray(x)&&Array.isArray(y)){
   const identity=['diff','plus','id','map'].find(k=>
    [x,y].every(rows=>rows.every(row=>plain(row)&&row[k]!=null)&&
     new Set(rows.map(row=>String(row[k]))).size===rows.length));
   if(identity){
    // Source order can change without any value changing. Do not compare
    // unrelated entries by array index when they have stable game identities.
    const before=new Map(x.map(row=>[String(row[identity]),row]));
    const after=new Map(y.map(row=>[String(row[identity]),row]));
    for(const id of new Set([...before.keys(),...after.keys()]))
     walk(before.get(id),after.get(id),[...path,identity+'='+id],depth+1);
    if(![...before.keys()].every((id,i)=>[...after.keys()][i]===id)){
     unknown(label(path)+': порядок записей изменился; значение порядка не подтверждено');
     add(label(path)+' · Порядок записей','прежний порядок','новый порядок',
      labelEn(path)+' · Row order');
    }
   }else if(x.length===y.length&&x.every((entry,i)=>
    (entry===null||typeof entry!=='object')&&
    (y[i]===null||typeof y[i]!=='object'))){
    for(let i=0;i<x.length;i++)walk(x[i],y[i],[...path,String(i)],depth+1);
   }else{
    unknown(label(path)+': невозможно однозначно сопоставить строки массива');
    add(label(path)+' · Состав записей',valueOf(x),valueOf(y),
     labelEn(path)+' · Row composition');
   }
  }else{
   if(Array.isArray(x)||Array.isArray(y)||plain(x)||plain(y))
    unknown(label(path)+': сложное изменение структуры');
   for(const k of path)if(!labels[k]&&!/^\d+$/.test(String(k))&&
    !/^(diff|plus|map|id)=/.test(String(k))&&
    !['WARRIOR','SCOUT','MAGE','ACOLYTE','HUMAN','ELF','DWARF','MYLIN','ENKIDU','LAPIN'].includes(k))
     unknown(label(path)+': значение исходного кода «'+k+'» не подтверждено');
   add(label(path),valueOf(x),valueOf(y),labelEn(path));
  }
 };
 walk(a,b);
}

function describeCompound(kind,before,after,ctx,add,unknown){
 const old=before||{},next=after||{};
 const enumerate=(rows,key)=>{
   const map=new Map();
   for(const [index,record] of (rows||[]).entries()){
    const id=String(record?.[key]??index);
    if(map.has(id))unknown('Несколько записей с одинаковым ID: '+id);
    map.set(id,record);
   }
   return map;
 };
 const fields=(left,right)=>new Set([...Object.keys(left||{}),...Object.keys(right||{})]);
 let touched=0;
 const safeAdd=(title,a,b,titleEn='')=>{const limit=kind==='tables'&&old?.zoneDrops&&next?.zoneDrops?3000:60;
   if(touched>=limit){if(touched===limit)unknown('Слишком много изменений: показаны первые '+limit+' строк');touched++;return}
   const row=add(title,a,b,titleEn);touched++;return row};
 const shortItem=id=>{
  const result=itemName(id,ctx);
  if(result==='Предмет без подтверждённого названия')
   unknown('Предмет отсутствует в каталоге: '+String(id));
  return result;
 };
 if(kind==='trades'){
  const oldTrades=enumerate(old.trades,'id'),newTrades=enumerate(next.trades,'id');
  let changed=0;
  for(const id of new Set([...oldTrades.keys(),...newTrades.keys()])){
   const a=oldTrades.get(id),b=newTrades.get(id);if(same(a,b))continue;changed++;
   const row=a||b;
   const name='Обмен · '+shortItem(row?.i);
   if(!a||!b){safeAdd(name,a?'предусмотрен':'нет',
     b?'предусмотрен':'удалён');continue}
   if(a.i!==b.i)safeAdd('Обмен · Получаемый предмет',
     shortItem(a.i),shortItem(b.i));
   for(const [code,label] of [['gold','Золото'],['honor','Очки чести'],
     ['exp','Опыт']])if(a[code]!==b[code])safeAdd(name+' · '+label,a[code],b[code]);
   const material=items=>(items||[]).map(i=>shortItem(i.i)+' ×'+String(i.n??1)).join(', ');
   if(!same(a.mats,b.mats))safeAdd(name+' · Нужные предметы',
     material(a.mats),material(b.mats));
   const npcLabel=(ids,source)=>Array.isArray(ids)?ids.map(k=>
    source?.npcs?.[k]?.name||'NPC №'+k).join(', '):'не указаны';
   if(!same(a.npc,b.npc))safeAdd(name+' · NPC обмена',
     npcLabel(a.npc,old),npcLabel(b.npc,next));
   if(!same(a.limit,b.limit)){
    const limit=value=>{
      if(value==null)return 'без указанного ограничения';
      const period={daily:'в день',weekly:'в неделю',monthly:'в месяц'}[value.period];
      if(Number.isSafeInteger(value.n)&&value.n>=0&&period)
        return value.n+' '+plural(value.n,'раз','раза','раз')+' '+period;
      unknown('Обмен: неизвестный формат ограничения');
      return 'изменено неизвестное ограничение';
    };
    safeAdd(name+' · Лимит обменов',limit(a.limit),limit(b.limit));
   }
   for(const key of fields(a,b))
    if(!['id','i','gold','honor','exp','mats','npc','limit'].includes(key)&&
      !same(a[key],b[key]))unknown('Обмен №'+id+': '+key);
  }
  for(const section of ['npcs','mapNames','limitMeta'])
   if(!same(old[section],next[section])){
    safeAdd({npcs:'Персонажи обмена',mapNames:'Места обмена',
      limitMeta:'Ограничения обмена'}[section],
      'прежняя версия','обновлённые сведения');
    unknown('Обмены: '+section);
   }
  unknown('Обмены применяются только целым разделом');
  return 'Изменения в '+changed+' '+plural(changed,'рецепте','рецептах','рецептах')+
    ' обмена. Публикация касается всего раздела, а не отдельного рецепта.';
 }
 if(kind==='chests'){
  let changed=0;
  for(const [section,label] of [['boxes','Открываемый сундук'],['npc','Сундук у NPC']]){
   const left=enumerate(old[section],'i'),right=enumerate(next[section],'i');
   for(const id of new Set([...left.keys(),...right.keys()])){
    const a=left.get(id),b=right.get(id);
    if(same(a,b))continue;changed++;
    const title=label+' · '+shortItem(id);
    if(!a||!b){safeAdd(title,a?'есть':'нет',b?'есть':'удалён');continue}
    if(a.key!==b.key)safeAdd(title+' · Ключ',shortItem(a.key),shortItem(b.key));
    const oa=a.rolls||[],ob=b.rolls||[];
    for(let group=0;group<Math.max(oa.length,ob.length);group++){
     if(same(oa[group],ob[group]))continue;
     const slot=title+' · Набор наград '+(group+1);
     // Reward rows can be items or gold ranges. A gold reward has no item ID;
     // never identify it as an invented item or silently drop it.
     const rewards=rows=>{
      const result=new Map();
      for(const [index,row] of (rows||[]).entries()){
       const key=row?.i!=null?'item:'+String(row.i):
        Array.isArray(row?.gold)?'gold:'+index:'unknown:'+index;
       if(result.has(key))unknown('В сундуке несколько наград с одинаковым ID предмета: '+String(row?.i));
       if(key.startsWith('unknown:'))unknown('Награда без известного типа');
       result.set(key,row);
      }
      return result;
     };
     const beforeItems=rewards(oa[group]),afterItems=rewards(ob[group]);
     for(const itemId of new Set([...beforeItems.keys(),...afterItems.keys()])){
      const x=beforeItems.get(itemId),y=afterItems.get(itemId);
      if(same(x,y))continue;
      const goldReward=itemId.startsWith('gold:');
      const item=slot+' · '+(goldReward?'Золото':shortItem((x||y)?.i));
      if(!x||!y){
       safeAdd(item,x?'есть':'нет',y?'есть':'удалено');
       if(goldReward){
        const reward=x||y;
        if(Array.isArray(reward.gold))safeAdd(item+' · Сумма золота',
         x?'прошлая версия':'не было',
         y?reward.gold.map(value).join('–'):'удалено');
       }
       continue;
      }
      const goldValue=range=>Array.isArray(range)&&range.length===2&&
       range.every(n=>typeof n==='number'&&Number.isFinite(n))
       ?range.map(value).join('–'):'не указано';
      if(!same(x.gold,y.gold))safeAdd(item+' · Сумма золота',
       goldValue(x.gold),goldValue(y.gold));
      for(const [field,caption] of [['p','Шанс внутри набора'],
        ['n','Количество'],['plus','Уровень заточки'],
        ['soul','Душа'],['slotAdd','Дополнительный слот']])
       if(!same(x[field],y[field]))safeAdd(item+' · '+caption,x[field],y[field]);
      for(const field of fields(x,y))
       if(!['i','gold','p','n','plus','soul','slotAdd'].includes(field)&&
         !same(x[field],y[field]))unknown('Награда '+itemId+': '+field);
     }
    }
    for(const field of fields(a,b))
     if(!['i','rolls','key'].includes(field)&&!same(a[field],b[field]))
      unknown('Сундук '+id+': '+field);
   }
  }
  for(const section of ['npcId','masterKey'])
   if(!same(old[section],next[section]))unknown('Дополнительный параметр сундуков: '+section);
  unknown('Сундуки публикуются только полным разделом');
  return 'Изменения в '+changed+' '+plural(changed,'сундуке','сундуках','сундуках')+
    '. Значения шансов относятся к отдельным наборам наград. Порядок наборов тоже может иметь значение.';
 }
 if(kind==='tables'||kind==='expertise'){
  const sections=[];
  for(const section of fields(old,next)){
   if(same(old[section],next[section]))continue;
   const title=sectionNames[section]||'Раздел «'+section+'»';
   sections.push(title);
   if(!sectionNames[section])unknown('Неизвестное обозначение раздела '+section);
   if(kind==='tables'&&section==='zoneDrops')
    sections[sections.length-1]=title+': '+describeZoneDrops(old[section],next[section],ctx,safeAdd,unknown);
   else describeNestedTable(section,old[section],next[section],safeAdd,unknown);
  }
  return 'Изменены игровые разделы: '+sections.join('; ').replace(/\.+$/,'')+
   '. Неизвестные обозначения явно помечены. Перед публикацией необходимо проверить правила расчёта.';
 }
 unknown('Неизвестный составной раздел');
 return 'Изменён состав данных, правила расчёта пока не подтверждены.';
}

function describe(change,ctx={}){
 let title=typeof (change.after?.name||change.before?.name)==='string'
  ?(change.after?.name||change.before?.name):change.title;
 let summary='',caution='',uncertain=false,unexplained=false;
 const rows=[],technical=[],impacts=[];
 const readable=(text,label)=>{
  if(typeof text!=='string')return text;
  const en=/английск/i.test(label),language=en?'en':'ru';
  const lookup=id=>{
   const item=ctx.upstream?.items?.[id]||ctx.baseline?.items?.[id];
   if(!item)return null;
   if(en)return ctx.upstream?.['strings.en']?.items?.[id]?.n||
    ctx.baseline?.['strings.en']?.items?.[id]?.n||item.name;
   return item.name?.ru||item.name;
  };
  if(/описани/i.test(label)){
   if(root.PandoraItemPresentation?.descriptionText)
    return root.PandoraItemPresentation.descriptionText(text,lookup,language);
   return cleanText(text).replace(/<item\s+([0-9]{1,12})\s*\/?>/gi,(_,id)=>
    lookup(id)||(en?'Unknown item':'Неизвестный предмет'));
  }
  return cleanText(text).replace(/<item\s+([0-9]{1,12})\s*\/?>/gi,(_,id)=>
   lookup(id)||(en?'Unknown item':'Неизвестный предмет'));
 };
 const shortened=text=>typeof text==='string'&&text.length>160?text.slice(0,157)+'…':text;
 const add=(label,a,b,labelEn='')=>{if(same(a,b))return;
  const beforeText=typeof a==='string'?readable(a,label):null;
  const afterText=typeof b==='string'?readable(b,label):null;
  const numeric=typeof a==='number'&&Number.isFinite(a)&&typeof b==='number'&&Number.isFinite(b);
  const delta=numeric?b-a:null;
  const isSlots=/Доп\. слоты$/.test(label);
  const readableSlots=x=>x==null?'не указаны':Number.isFinite(x)?
   value(x)+' '+plural(x,'дополнительный слот','дополнительных слота','дополнительных слотов'):
   value(x);
  const readableSlotsEn=x=>x==null?'not specified':Number.isFinite(x)?
   new Intl.NumberFormat('en-US').format(x)+' extra socket'+(x===1?'':'s'):
   value(x);
  // Translate known display sentinels by the original value type, not by
  // fuzzy matching against a game description that might contain the same word.
  const valueEn=x=>x===undefined?'missing':x===null?'not specified':
   typeof x==='boolean'?(x?'yes':'no'):
   Array.isArray(x)?x.length+' records':
   plain(x)?'record structure changed':null;
  const sourceLinks=text=>typeof text==='string'?
   [...text.matchAll(/<item\s+([0-9]{1,12})\s*\/?>/gi)].map(match=>match[1]).join(','):'';
  const beforeLinks=sourceLinks(a),afterLinks=sourceLinks(b);
  const sameVisible=beforeText!==null&&afterText!==null&&beforeText===afterText&&a!==b;
  const linkChanged=beforeLinks!==afterLinks;
  const note=linkChanged?
   (afterLinks&&!beforeLinks?'В исходном тексте появилась игровая ссылка на предмет.':
    beforeLinks&&!afterLinks?'Игровая ссылка на предмет удалена.':
    'Изменилась привязка игровой ссылки к предмету.'):
   sameVisible?'Видимый текст совпадает. Различие осталось только в исходной записи.':'';
  const noteEn=linkChanged?
   (afterLinks&&!beforeLinks?'A game item reference was added to the source text.':
    beforeLinks&&!afterLinks?'A game item reference was removed from the source text.':
    'The game item reference now points to a different item.'):
   sameVisible?'Visible text is unchanged, but the source records differ.':'';
  rows.push({label,labelEn,
   before:isSlots?readableSlots(a):beforeText===null?value(a):shortened(beforeText),
   after:isSlots?readableSlots(b):afterText===null?value(b):shortened(afterText),
   beforeEn:isSlots?readableSlotsEn(a):beforeText===null?valueEn(a):null,
   afterEn:isSlots?readableSlotsEn(b):afterText===null?valueEn(b):null,
   numeric,delta,note,noteEn,linkChanged,sameVisible,
   sourceBefore:/описани/i.test(label)&&typeof a==='string'?a:null,
   sourceAfter:/описани/i.test(label)&&typeof b==='string'?b:null,
   beforeFull:beforeText===null?undefined:beforeText,
   afterFull:afterText===null?undefined:afterText,
   difference:delta===null||delta===0?'':(delta>0?'+':'−')+value(Math.abs(delta))});
  return rows.at(-1);
 };
 const unknown=(path)=>{uncertain=true;
  if(!/^(Обмены применяются только целым разделом|Сундуки публикуются только полным разделом)$/.test(path))
   unexplained=true;
  technical.push(path)};
 function walk(a,b,prefix='',depth=0){
  if(same(a,b))return;
  if(plain(a)&&plain(b)&&depth<3){
   for(const key of new Set([...Object.keys(a),...Object.keys(b)]))
    walk(a[key],b[key],prefix?prefix+'.'+key:key,depth+1);
   return;
  }
  const label=fieldName(prefix);
  if(!label){unknown(prefix||'неизвестные данные');return}
  if(plain(a)||plain(b)||Array.isArray(a)||Array.isArray(b))uncertain=true;
  add(label,a,b,fieldNameEn(prefix));
 }
 const kind=change.dataset;
 if(kind==='meta'){
  title='Служебные сведения игрового каталога';
  const old=change.before||{},next=change.after||{};
  const sha=new Set([...Object.keys(old.sha||{}),...Object.keys(next.sha||{})]);
  const changed=[...sha].filter(k=>old.sha?.[k]!==next.sha?.[k]);
  if(changed.length)add('Проверочные сведения файлов',changed.length+' изменились',
   changed.length+' файлов требуют проверки','File checksums');
  // Warning rows describe source diagnostics, NOT changes to hero formulas.
  // Show real added/removed messages to the owner rather than hiding them
  // as an unknown 'warnings' field or suggesting fake combat improvements.
  let warningsSummary='',warningsSummaryEn='';
  if(!same(old.warnings,next.warnings)){
   const before=old.warnings,after=next.warnings;
   if(!Array.isArray(before)||!Array.isArray(after)||
      ![...before,...after].every(x=>typeof x==='string'&&x.length<=2000)){
    unknown('Некорректная структура предупреждений каталога');
   }else{
    const tally=list=>{
     const map=new Map();
     for(const value of list)map.set(value,(map.get(value)||0)+1);
     return map;
    };
    const previous=tally(before),current=tally(after),added=[],removed=[];
    for(const [text,count] of current){
     for(let i=0;i<Math.max(0,count-(previous.get(text)||0));i++)added.push(text);
    }
    for(const [text,count] of previous){
     for(let i=0;i<Math.max(0,count-(current.get(text)||0));i++)removed.push(text);
    }
    const reordered=!added.length&&!removed.length;
    if(before.length!==after.length)
     add('Количество предупреждений',before.length,after.length,'Notice count');
    // Keep details bounded for large source patches. Never suppress the
    // total delta: the summary includes all additions and removals.
    for(const text of added.slice(0,5))
     add('Добавлено предупреждение','отсутствовало',text,'Notice added');
    for(const text of removed.slice(0,5))
     add('Удалено предупреждение',text,'удалено','Notice removed');
    if(added.length>5||removed.length>5)
     add('Дополнительные изменения предупреждений',
      (removed.length>5?removed.length-5:0)+' удалений',
      (added.length>5?added.length-5:0)+' добавлений',
      'Other notice changes');
    if(reordered)
     add('Порядок предупреждений','прежний','изменён','Notice ordering');
    warningsSummary='Предупреждения каталога: +'+added.length+
     ' / −'+removed.length+(reordered?' (изменён порядок).':'.');
    warningsSummaryEn='Catalog notices: +'+added.length+
     ' / -'+removed.length+(reordered?' (order changed).':'.');
   }
  }
  for(const key of new Set([...Object.keys(old),...Object.keys(next)])){
   if(key!=='sha'&&key!=='warnings'&&!same(old[key],next[key]))
    walk(old[key],next[key],key);
  }
  summary=(changed.length?'Изменились контрольные сведения: '+changed.length+' '+
   plural(changed.length,'файл','файла','файлов')+'. Это не изменение характеристик.':
   'Изменились служебные параметры каталога, не являющиеся игровыми характеристиками.')+
   (warningsSummary?' '+warningsSummary:'');
  caution='Служебный раздел: не рекомендуется принимать отдельно от проверенных игровых изменений.';
  uncertain=true;
  technical.push(...changed.map(x=>'Файл '+x+' — изменена контрольная сумма'));
 }else if(kind==='drops'){
  title='Добыча · '+monsterName(change.key,ctx);
  const old=change.before||{},next=change.after||{};
  if(title.includes('без подтверждённого названия'))
   unknown('Монстр отсутствует в каталоге: '+change.key);
  for(const [group,groupName,groupNameEn] of [
   ['d','Обычная добыча','Regular loot'],['s','Дополнительная добыча','Additional loot']
  ]){
   const a=old[group]||[],b=next[group]||[];
   const byItem=list=>{const out=new Map();for(const entry of list){
    const key=String(entry?.i)+' / '+String(entry?.t||'');
    const set=out.get(key)||[];
    if(set.length)unknown('Несколько одинаковых предметов в добыче: '+key);
    set.push(entry);out.set(key,set);
   }return out};
   const before=byItem(a),after=byItem(b);
   for(const key of new Set([...before.keys(),...after.keys()])){
    const aa=before.get(key)||[],bb=after.get(key)||[];
    for(let i=0;i<Math.max(aa.length,bb.length);i++){
     if(same(aa[i],bb[i]))continue;
     const id=(aa[i]||bb[i])?.i,itemTitle=itemName(id,ctx);
     if(itemTitle==='Предмет без подтверждённого названия')
      unknown('Добыча содержит отсутствующий в каталоге предмет: '+String(id));
     const item=groupName+' · '+itemTitle;
     // Keep a verified source identity only inside the review model so the
     // label can offer a safe card preview without showing a raw database ID.
     const attachItem=()=>{
      const row=rows.at(-1);
      if(row&&(row.label===item||row.label.startsWith(item+' · '))){
       row.linkedItemId=String(id);
       row.linkedItemName=itemTitle;
      }
     };
     if(!aa[i]||!bb[i]){
      const row=add(item,aa[i]?'есть':'нет',bb[i]?'есть':'нет',groupNameEn+' · '+itemTitle);
      if(row){row.beforeEn=aa[i]?'present':'absent';row.afterEn=bb[i]?'present':'absent';}
      attachItem();
     }else for(const field of new Set([...Object.keys(aa[i]),...Object.keys(bb[i])])){
      if(field==='i'||field==='t'||same(aa[i][field],bb[i][field]))continue;
      const label={p:'Шанс в таблице',n:'Количество',slotAdd:'Доп. слоты',
       lo:'Нижняя граница',hi:'Верхняя граница'}[field];
      const fieldEn={p:'Listed chance',n:'Quantity',slotAdd:'Extra sockets',
       lo:'Lower bound',hi:'Upper bound'}[field];
      if(label){add(item+' · '+label,aa[i][field],bb[i][field],
       groupNameEn+' · '+itemTitle+' · '+fieldEn);attachItem();}
      else unknown(group+'.'+field);
     }
    }
   }
  }
  summary='Изменилась таблица добычи монстра. Значение шанса в таблице не гарантирует выпадение.';
  if(!rows.length)unknown('Порядок или неизвестный параметр добычи');
 }else if(kind==='instances'){
  title='Список подземелий и заданий';
  const toMap=rows=>new Map((rows||[]).map(row=>[String(row.id),row]));
  const a=toMap(change.before),b=toMap(change.after);
  for(const id of new Set([...a.keys(),...b.keys()])){
   if(same(a.get(id),b.get(id)))continue;
   const old=a.get(id),next=b.get(id);
   const name=next?.name||old?.name||'Задание №'+id;
   if(!old||!next){
    const row=add(name,old?'есть':'нет',next?'есть':'нет',name);
    if(row){row.beforeEn=old?'present':'absent';row.afterEn=next?'present':'absent';}
   }
   else{
    for(const key of ['name','blurbRu','blurb','kind','quest','mobs'])if(!same(old[key],next[key])){
     const render=v=>key==='mobs'?(v||[]).map(x=>monsterName(x,ctx)).join(', '):v;
     add(name+' · '+(names[key]||key),render(old[key]),render(next[key]),
      name+' · '+(namesEn[key]||key));
    }
    for(const key of new Set([...Object.keys(old),...Object.keys(next)]))
     if(!['id','name','blurbRu','blurb','kind','quest','mobs'].includes(key)&&!same(old[key],next[key]))
      unknown(name+'.'+key);
   }
  }
  summary='Изменились данные подземелий или сюжетных заданий.';
 }else if(change.key==='@dataset'){
  title={trades:'Обмены у NPC',tables:'Игровые формулы',expertise:'Мастерство',
   chests:'Содержимое сундуков'}[kind]||title;
  summary=describeCompound(kind,change.before,change.after,ctx,add,unknown);

  if(kind==='tables'&&!same(change.before?.zoneDrops,change.after?.zoneDrops)){
   const results=analyzeZoneLootImpact(change.before?.zoneDrops,change.after?.zoneDrops,ctx);
   impacts.push(...results.impacts);
   for(const effect of impacts){
    const label='Расчётный шанс '+(effect.kind==='hook'?'зональной':'дропа карты')+
     ' добычи · '+effect.title+' · Соло / 4 / 8 игроков';
    const row=add(label,effect.oldText,effect.newText);
    if(row){
     row.linkedItemId=effect.itemId;row.linkedItemName=effect.itemName;
     row.note='Расчётная модель: '+effect.oldRolls+' → '+
      effect.newRolls+' независимых попыток. Для общего списка один бросок выбирает один предмет. '+
      'Учитываются активные участники группы на карте (до восьми). '+
      'Это шанс только этого источника, не всех способов добычи; '+
      'фактическая механика игрового сервера не подтверждена.';
    }
   }
   for(const effect of results.skipped){
    add('Шанс не вычислен · '+effect.title,'не подтверждено','нужна проверка: '+effect.reason);
    unknown(effect.title+': '+effect.reason);
   }
   if(impacts.length){
    const down=impacts.filter(effect=>effect.direction==='снизился').length;
    const up=impacts.filter(effect=>effect.direction==='вырос').length;
    summary+=' По расчётной модели изменились шансы в '+impacts.length+
     ' '+plural(impacts.length,'случае','случаях','случаях')+
     ' (ниже: '+down+', выше: '+up+'). Точные цифры для соло и группы — ниже.';
    caution='Публикация заменит целиком раздел «Игровые формулы» в D1 Build Studio, '+
     'а не изменит саму игру. Шансы рассчитаны по доступной расчётной модели; '+
     'фактическое поведение игрового сервера отдельно не подтверждено.';
   }
  }
  // Atomic datasets cannot be partly published even when many individual differences can be read.
  uncertain=true;
 }else{
  if(kind==='strings.en'){
   const [section,id]=change.key.split('/');
   const record=ctx.upstream?.[section]?.[id]||ctx.baseline?.[section]?.[id];
   const localized=record?.name;
   const instance=(ctx.upstream?.instances||ctx.baseline?.instances||[])
    .find?.(row=>String(row.id)===String(id))?.name;
   const branch=ctx.upstream?.meta?.branchLabels?.[id]||
    ctx.baseline?.meta?.branchLabels?.[id];
   const npc=ctx.upstream?.trades?.npcs?.[id]?.name||
    ctx.baseline?.trades?.npcs?.[id]?.name;
   const npcMap=ctx.upstream?.trades?.mapNames?.[id]?.name||
    ctx.baseline?.trades?.mapNames?.[id]?.name;
   const linked=[localized,instance,branch,npc,npcMap].find(v=>
    typeof v==='string'&&v.trim());
   const captions={items:'Предмет',monsters:'Монстр',skills:'Умение',
    classes:'Класс',maps:'Локация',souls:'Душа',instances:'Подземелье',
    branches:'Ветка мастерства',tradeNpcs:'NPC',tradeMaps:'Место обмена'};
   title=(captions[section]||'Английский перевод')+' · '+
    (linked||'название пока не найдено');
   if(!linked)unknown('Русское название записи не найдено: '+change.key);
   if(typeof change.before==='string'||typeof change.after==='string')
    add('Название на английском',change.before,change.after);
   else walk(change.before||{},change.after||{});
   summary='Изменения английского названия или описания.';
  }else{
   // For a new or removed record, show the known fields instead of a bare ID.
   walk(change.before||{},change.after||{});
   summary={monsters:'Характеристики монстра',items:'Свойства предмета',
    skills:'Параметры умения',classes:'Свойства класса'}[kind]||'Игровые данные';
  }
  if(change.kind==='added')summary='Добавлено: '+title+'. '+summary;
  if(change.kind==='removed')summary='Удалено: '+title+'. '+summary;
 }
 const descriptionRow=rows.some(row=>/описани/i.test(row.label));
 const preview=rows.slice(0,2).map(row=>row.label+': '+
   String(row.before).replace(/\s+/g,' ')+' → '+String(row.after).replace(/\s+/g,' ')).join(' · ');
 if(descriptionRow&&!['meta','instances','trades','chests','tables','expertise'].includes(kind))
  summary='Изменилось описание. Полный текст «было → стало» — в подробностях ниже.';
 else if(preview&&!['drops','meta','instances','trades','chests','tables','expertise'].includes(kind))
  summary=(change.kind==='added'?'Добавлено: '+title+'. ':
    change.kind==='removed'?'Удалено: '+title+'. ':'')+
   preview+(rows.length>2?' · ещё '+(rows.length-2):'');
 if(rows.some(row=>row.linkChanged))
  summary='Изменилось описание: игровая ссылка на предмет. Нажми на подчёркнутое название в подробностях, чтобы увидеть связанную карточку.';
 else if(rows.length&&rows.every(row=>row.sameVisible))
  summary='После отображения текст совпадает, но исходные записи различаются. Смыслового изменения текста здесь не видно; проверь перед выбором.';
 else if(rows.some(row=>row.sameVisible))
  summary+=' Есть строки, которые выглядят одинаково после форматирования.';
 // Visible wording can be unchanged while item links or source markup changes.
 // Those differences must never be swept up by a bulk "readable" selection:
 // a person must explicitly decide whether to publish them.
 const hasReferenceChange=rows.some(row=>row.linkChanged);
 const hasInvisibleChange=rows.some(row=>row.sameVisible);
 if(hasReferenceChange||hasInvisibleChange){
  uncertain=true;
  const earlierCaution=caution;
  caution=hasReferenceChange
   ?'Изменилась игровая связь на предмет. Проверь, куда ведёт ссылка, и выбери изменение вручную.'
   :'Текст на экране совпадает, но исходные данные различаются. Проверь подробности и выбирай вручную.';
  if(earlierCaution)caution+=' '+earlierCaution;
 }
 if(uncertain&&!caution)caution=unexplained?
   'Некоторые обозначения или соответствия строк не подтверждены. Проверь их перед публикацией.':
   'Расшифровка доступна, но изменение целого игрового раздела требует ручной проверки перед публикацией.';
 // Supplement known Russian model-review copy with equivalent English.
 // Do not guess translations for arbitrary game/source fields or change the
 // classification of unknown mechanics. Original RU and source names survive.
 let summaryEn='';
 if(hasReferenceChange)
  summaryEn='An item link in a game description changed. Inspect the linked item in the details.';
 else if(hasInvisibleChange&&rows.length&&rows.every(row=>row.sameVisible))
  summaryEn='Rendered text matches, but original source records differ. Review before selecting.';
 else if(kind==='meta'){
  const old=change.before||{},next=change.after||{};
  const keys=new Set([...Object.keys(old.sha||{}),...Object.keys(next.sha||{})]);
  const count=[...keys].filter(key=>old.sha?.[key]!==next.sha?.[key]).length;
  summaryEn=(count?'Catalog checksums changed: '+count+' file'+(count===1?'':'s')+
   '. This does not change character attributes.':
   'Catalog service metadata changed, not character attributes.')+
   ((Array.isArray(old.warnings)&&Array.isArray(next.warnings)&&
     !same(old.warnings,next.warnings))?
    ' Catalog notices changed; inspect the before/after details.':'');
 }else if(kind==='drops')
  summaryEn='The monster loot table changed. A listed drop chance does not guarantee a reward.';
 else if(kind==='instances')
  summaryEn='Dungeon or story quest records changed.';
 else if(kind==='strings.en')
  summaryEn='English names or descriptions changed.';
 else if(rows.some(row=>/описани/i.test(row.label))&&
  !['trades','chests','tables','expertise'].includes(kind))
  summaryEn='A description changed. The full before-and-after text is available in the details.';
 else if(kind==='tables'&&impacts.length){
  const down=impacts.filter(effect=>effect.direction==='снизился').length;
  const up=impacts.filter(effect=>effect.direction==='вырос').length;
  summaryEn='Game formula tables changed. Estimated drop chances differ in '+
   impacts.length+' modeled sources (decreased: '+down+', increased: '+up+
   '). Inspect all changes in this atomic section.';
 }
 // Fallback for legitimate but source-generated diffs without a dedicated
 // authored English summary. State only the change and review requirement:
 // never invent a mechanic, hide a caution or translate a game record name.
 if(!summaryEn){
  const verified=rows.map(row=>row.labelEn).filter(Boolean);
  const sampled=verified.slice(0,3);
  const kindIntro=change.kind==='added'?'A record was added. ':
   change.kind==='removed'?'A record was removed. ':'';
  summaryEn=kindIntro+(sampled.length?
   'Changed fields: '+sampled.join('; ')+(verified.length>3?'; …':'')+'. ':
   'Source records differ. ')+
   (uncertain?'Manual review is required.':'See the detailed source values below.');
 }
 let cautionEn='';
 if(caution){
  const notes=[];
  if(hasReferenceChange)notes.push('An item reference changed. Verify its destination before approval.');
  else if(hasInvisibleChange)notes.push('Visible text matches but raw source values differ; review manually.');
  if(kind==='meta')notes.push('Service metadata should not be accepted separately from verified gameplay changes.');
  if(kind==='tables')notes.push('Publishing replaces the entire Game formulas dataset in Build Studio D1, not the game. Real game-server mechanics are not verified by this estimate.');
  if(kind==='trades')notes.push('NPC trades are published as one atomic dataset. Inspect all changes.');
  if(kind==='chests')notes.push('Chest rewards are published as one atomic dataset. Inspect all groups.');
  if(kind==='expertise')notes.push('Mastery data is published atomically. Inspect all limits and tables.');
  if(unexplained)notes.push('Some source fields or row correspondences were not verified.');
  if(!notes.length)notes.push('Manual review is required before publishing this section.');
  cautionEn=notes.join(' ');
 }
 // Only translate fixed category chrome; a monster, item, player or quest
 // name is still taken verbatim from the source and never machine-guessed.
 const titleEn=kind==='meta'?'Catalog metadata':
  kind==='drops'?'Loot · '+monsterName(change.key,ctx):
  kind==='instances'?'Dungeons and quests':
  change.key==='@dataset'?({
   trades:'NPC trades',tables:'Game formulas',expertise:'Mastery',
   chests:'Chest contents'
  }[kind]||title):title;
 return {title,titleEn,summary,summaryEn,rows,impacts,technical,uncertain,unexplained,
  caution,cautionEn,service:kind==='meta'};
}
root.PandoraCatalogHumanReview=Object.freeze({describe});
})(typeof window==='undefined'?globalThis:window);
