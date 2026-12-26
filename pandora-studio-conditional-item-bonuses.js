(function(root){
'use strict';
// Presentation only. The character calculator gates its own numeric Forth
// rows, so nothing derived here is added back into equipment or stats.
const description=item=>String(item?.sourceDesc??item?.desc??'');
const iceOrigin=/в вечных льдах, где застыла душа|forged in the eternal ice that imprisoned a soul/i;
const iceHeader=/(?:Закалка самоцветом льда,\s*начиная с \+7 и за каждый уровень:|Закалка самоцветом льда\s+За каждый уровень с \+7|Ice Gem enhancement\s+Bonuses per level from \+7)\s+/i;
const iceEffects=[
 [/^(?:Точность|Accuracy) \+(\d+)$/i,'Точность','Accuracy'],
 [/^(?:ИНТ|INT) \+(\d+)$/i,'ИНТ','INT'],
 [/^(?:Расход ОМ|MP cost) (-\d+)%$/i,'Расход ОМ','MP cost','%'],
 [/^\+(\d+)% (?:шанс наложить Заморозку|chance to inflict Freeze)$/i,'Шанс заморозки','Chance to inflict Freeze','%'],
 [/^(?:Сопротивляемость магии льда|Ice magic resistance) \+(\d+)$/i,'Сопротивляемость магии льда','Ice magic resistance']
];
const iceRule=desc=>{
 const text=desc.replace(/<br\s*\/?>/gi,'\n').replace(/\r/g,'');
 const header=text.match(iceHeader);
 if(!header||!iceOrigin.test(text))return null;
 const lines=text.slice(header.index+header[0].length).split('\n').map(s=>s.trim()).filter(Boolean);
 const rows=[];
 let iceBlast=null;
 // On the dagger, the on-spell trigger and the subsequent freeze roll
 // are distinct. Neither is the ordinary +2% weapon freeze chance.
 while(lines.length){
  const line=lines.shift();
  const effect=iceEffects.find(([pattern])=>pattern.test(line));
  if(effect){
   const [pattern,name,nameEn,unit='ед.']=effect,value=Number(line.match(pattern)[1]);
   if(!Number.isSafeInteger(value)||rows.some(row=>row.name===name)||
    unit==='%'&&Math.abs(value)*4>100)return null;
   rows.push({name,nameEn,value,unit});
   continue;
  }
  const spell=line.match(/^\+(\d+)% (?:к шансу Ледяного взрыва при попадании заклинанием|chance to trigger Ice Blast on a magic hit)$/i);
  const trigger=spell||line.match(/^\+(\d+)% (?:шанс призвать Ледяной взрыв|chance to summon Ice Blast)$/i);
  if(!trigger||lines.length!==(spell?3:2))return null;
  const detail=lines.shift(),growth=lines.shift();
  const base=spell?
   detail.match(/^(?:На \+7 взрыв наносит|At \+7, Ice Blast deals) (\d+) (?:урона|damage) \+ (\d+)% (?:от ЛВК и с шансом |of DEX and has an )(\d+)%(?: замораживает цель\. Перезарядка | chance to freeze the target\. Cooldown )(\d+)(?: сек|s)\.$/i):
   detail.match(/^(?:Ледяной взрыв:|Ice Blast:|Ice Blast deals) (\d+) (?:урона|damage) \+ (\d+)% (?:от ЛВК, не чаще 1 раза в |of DEX\. Cooldown |of DEX, at most 1 activation every )(\d+)(?: секунд| seconds|s)\.$/i);
  const next=growth.match(/^(?:Каждое следующее улучшение \+|Каждый следующий уровень добавляет |Each further enhancement adds \+?)(\d+)(?: и | урона \+ | damage (?:and |\+ ))(\d+)% (?:от ЛВК и сокращает (?:откат|перезарядку) на |of DEX and reduces the cooldown by )(\d+) (?:секунду|сек|second)\.$/i);
  if(!base||!next)return null;
  const chance=Number(trigger[1]),cooldown=Number(base.at(-1));
  if(chance*4>100||cooldown-3*Number(next[3])<0||
   ![...base.slice(1),...next.slice(1)].every(x=>Number.isSafeInteger(Number(x))))return null;
  iceBlast={spellHit:Boolean(spell),chance,damage:Number(base[1]),scale:Number(base[2]),stat:'ЛВК',cooldown,
   growth:{damage:Number(next[1]),scale:Number(next[2]),stat:'ЛВК',cooldown:Number(next[3])}};
  if(spell){
   const rates=lines.shift().match(/^(?:Шанс заморозки при взрыве на|Freeze chance per blast at) \+7\/\+8\/\+9\/\+10 (?:—|is) (\d+)%\/(\d+)%\/(\d+)%\/(\d+)%\.$/i);
   if(!rates||rates[1]!==base[3])return null;
   iceBlast.freeze=rates.slice(1).map(Number);
   if(iceBlast.freeze.some(value=>value>100))return null;
  }
 }
 if(!rows.length&&!iceBlast)return null;
 return {element:'ice',minGrade:7,condition:'Закалка самоцветом льда от +7, за каждый уровень улучшения',
  conditionEn:'Ice-gem enhancement from +7, per enhancement level',rows,phoenix:null,iceBlast};
};
const parse=(item)=>{
 if(!item||item.slot!=='weapon')return null;
 // English presentation must never erase source-backed conditional rules.
 // applyGameLocale preserves the current RU catalog description as sourceDesc.
 const desc=description(item);
 if(!desc)return null;
 if(iceOrigin.test(desc))return iceRule(desc);
 // Older complete D1 snapshots used the same ID for a different wand.
 // Only that exact description grants a flat, non-scaling freeze chance.
 if(item.id===2651){
  const match=desc.match(/с помощью самоцвета льда больше, чем на \+6, есть (\d+(?:[.,]\d+)?)% шанс при ударе заморозить противника/i)||
   desc.match(/enhanced beyond \+6 with an Ice Gem, there is a (\d+(?:[.,]\d+)?)% chance to freeze the enemy on hit/i);
  const chance=match?Number(match[1].replace(',','.')):NaN;
  if(!Number.isFinite(chance)||chance<0||chance>100)return null;
  return {element:'ice',minGrade:7,condition:'Закалка самоцветом льда от +7',
   conditionEn:'Ice-gem enhancement from +7',rows:[{name:'Шанс заморозки при ударе',
    nameEn:'Chance to freeze on hit',value:chance,unit:'%',absolute:true}],phoenix:null};
 }
 if(!/Закалка самоцветом огня[\s\S]{0,70}\+7/i.test(desc))return null;
 const enchant=desc.match(/Закалка самоцветом огня[^:]*\+7[^:]*:/i);
 if(!enchant)return null;
 const tail=desc.slice(enchant.index+enchant[0].length);
 const strip=tail.split(/Пламя феникса\s*:/i)[0];
 const phoenixChance=strip.match(/\+(\d+(?:[.,]\d+)?)%\s*шанс призвать\s*Пламя феникса/i);
 const burnChance=strip.match(/\+(\d+(?:[.,]\d+)?)%\s*шанс наложить\s*Ожог/i);
 const fireMagic=strip.match(/Магическая атака огнем\s*\+(\d+(?:[.,]\d+)?)%/i);
 const addStats=[...strip.matchAll(/(СД|СИЛ|ВЫН|ПРВ|ЛВК|ИНТ|ОЗ|ОМ)\s*\+(\d+(?:[.,]\d+)?)/gi)].map(m=>({
  name:m[1].toUpperCase(),value:Number(m[2].replace(',','.')),unit:'ед.'
 }));
 const fireResist=strip.match(/Сопротивляемость магии огня\s*\+(\d+(?:[.,]\d+)?)/i);
 const phoenixDetail=desc.match(/Пламя феникса\s*:\s*(\d+)\s*урона\s*\+\s*(\d+)%\s*от\s*(СИЛ|ИНТ)[^\d]{0,40}1\s*раза\s*в\s*(\d+)\s*секунд\./i);
 const phoenixGrowth=desc.match(/Каждое следующее улучшение\s*\+(\d+)\s*и\s*(\d+)%\s*от\s*(СИЛ|ИНТ)\s*и сокращает откат на\s*(\d+)\s*секунд/i);
 const phoenix=phoenixChance&&phoenixDetail?{
  chance:Number(phoenixChance[1].replace(',','.')),
  damage:Number(phoenixDetail[1]),scale:Number(phoenixDetail[2]),
  stat:phoenixDetail[3],cooldown:Number(phoenixDetail[4]),
  growth:phoenixGrowth?{damage:Number(phoenixGrowth[1]),
   scale:Number(phoenixGrowth[2]),stat:phoenixGrowth[3],
   cooldown:Number(phoenixGrowth[4])}:null
 }:null;
 const rows=[];
 if(burnChance)rows.push({name:'Шанс наложить ожог',nameEn:'Chance to inflict Burn',value:Number(burnChance[1].replace(',','.')),unit:'%'});
 if(fireMagic)rows.push({name:'Магическая атака огнём',nameEn:'Fire magic attack',value:Number(fireMagic[1].replace(',','.')),unit:'%'});
 if(fireResist)rows.push({name:'Сопротивляемость магии огня',nameEn:'Fire magic resistance',value:Number(fireResist[1].replace(',','.')),unit:'ед.'});
 const statEn={СД:'SPR',СИЛ:'STR',ВЫН:'STA',ПРВ:'AGI',ЛВК:'DEX',ИНТ:'INT',ОЗ:'HP',ОМ:'MP'};
 for(const stat of addStats)rows.push({...stat,nameEn:statEn[stat.name]});
 // The original description may contain effects beyond this conservative list;
 // they remain intact and visible below. Never hallucinate unsupported procs.
 return{element:'fire',minGrade:7,condition:'Закалка самоцветом огня от +7, за каждый уровень улучшения',
  conditionEn:'Fire-gem enhancement from +7, per enhancement level',rows,phoenix};
};
const phoenixExplanation=(p,english=false)=>{
 if(!p)return'';
 if(english){
  const stat=p.stat==='СИЛ'?'STR':'INT';
  return 'Phoenix Flame deals '+p.damage+' damage + '+p.scale+'% of '+stat+'. Cooldown '+p.cooldown+' s.'+
   (p.growth?' Each further enhancement adds '+p.growth.damage+' damage + '+p.growth.scale+
    '% of '+stat+' and reduces the cooldown by '+p.growth.cooldown+' s.':'');
 }
 const start=`Пламя феникса: ${p.damage} урона + ${p.scale}% от ${p.stat}; не чаще одного раза в ${p.cooldown} секунд.`;
 return start+(p.growth?
  ` Каждое следующее улучшение добавляет ${p.growth.damage} урона и ${p.growth.scale}% от ${p.growth.stat}, сокращая откат на ${p.growth.cooldown} секунду.`:'');
};
const iceBlastExplanation=(p,english=false)=>{
 if(!p)return'';
 const g=p.growth,freeze=p.freeze?p.freeze.join('% / ')+'%':'';
 if(english)return 'Ice Blast deals '+p.damage+' damage + '+p.scale+'% of DEX at +7. Cooldown '+p.cooldown+
  ' s. Each further enhancement adds '+g.damage+' damage + '+g.scale+'% of DEX and reduces the cooldown by '+
  g.cooldown+' s.'+(p.spellHit?' Triggers on a magic hit. Freeze chance per blast at +7 to +10 is '+freeze+'.':'');
 return 'На +7 Ледяной взрыв наносит '+p.damage+' урона + '+p.scale+'% от ЛВК. Откат '+p.cooldown+
  ' с. Каждое следующее улучшение добавляет '+g.damage+' урона и '+g.scale+'% от ЛВК и сокращает откат на '+
  g.cooldown+' с.'+(p.spellHit?' Срабатывает при попадании заклинанием. Шанс заморозки при взрыве от +7 до +10 — '+freeze+'.':'');
};
 // Require the series origin and a matching enhancement rule. Ordinary
 // weapons, the old Frost Wand and the Snowball never qualify by name.
 const elementalKinds=Object.freeze(['fire','ice','lightning','poison','light','dark']);
 const elementOf=item=>{
  if(!item||item.slot!=='weapon')return null;
  if(elementalKinds.includes(item.elementalWeapon)&&
   item.elementalOriginVerified===true)return item.elementalWeapon;
  const desc=description(item);
  if(iceOrigin.test(desc)&&iceRule(desc))return 'ice';
  if(/рожд[её]нн?[а-я]* в очистительном пламени/i.test(desc)&&
   /Закалка самоцветом огня[\s\S]{0,70}\+7/i.test(desc))return 'fire';
  return null;
 };
 // Catalog Phoenix numbers are BASE values at +7. Subsequent upgrades add
 // explicitly described flat damage/stat scaling and shorten the cooldown.
 // No target resistance or undocumented damage rounding is assumed.
 const procDamage=(p,refinement,stats={})=>{
  if(!p||!Number.isInteger(Number(refinement))||refinement<7||refinement>10)return null;
  const key=p.stat==='СИЛ'?'str':p.stat==='ИНТ'?'int':p.stat==='ЛВК'?'dex':null;
  const attribute=key==null||stats?.[key]==null?NaN:Number(stats[key]);
  if(!Number.isFinite(attribute)||attribute<0)return null;
  const upgrades=Math.max(0,Number(refinement)-7),growth=p.growth||null;
  const flat=p.damage+upgrades*(growth?.damage||0);
  const scale=p.scale+upgrades*(growth?.scale||0);
  const cooldown=Math.max(0,p.cooldown-upgrades*(growth?.cooldown||0));
  const chance=p.chance*(upgrades+1);
  return {flat,scale,attribute,stat:p.stat,damage:flat+attribute*scale/100,
   ...(p.freeze?{freeze:p.freeze[upgrades]}:{}),
   chance,cooldown,refinement:Number(refinement)};
 };
 // The actual equipped weapon must be eligible and match the explicitly
 // stated gemstone. Catalog rows remain per-grade; active rows show totals.
 const activeFor=({record,refinement=0,gem=null,issue=[]}={})=>{
  if(!record||record.slot!=='weapon'||Array.isArray(issue)&&issue.length||
   !Number.isInteger(refinement)||refinement<1||refinement>10||
   !gem||gem.type!==undefined&&!['physical','magical'].includes(gem.type))return null;
  const rule=parse(record);
  if(!rule||refinement<rule.minGrade||gem.element!==rule.element)return null;
  return {...rule,rows:rule.rows.map(row=>({...row,value:row.absolute?row.value:
   row.value*(refinement-rule.minGrade+1)}))};
 };
 root.PandoraConditionalItemBonuses=Object.freeze({
  parse,phoenixExplanation,iceBlastExplanation,elementOf,activeFor,
  phoenixDamage:procDamage,iceBlastDamage:procDamage
 });
})(typeof window==='undefined'?globalThis:window);
