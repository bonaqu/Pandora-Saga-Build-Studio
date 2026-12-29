(function(root){
'use strict';
// A timed-out lazy script can still execute after removal. Its replacement
// owns the live Book API and disclosure state; ignore the obsolete response.
const lazyScript=typeof document==='undefined'?null:document.currentScript;
if(lazyScript?.dataset?.heroBookLazy!==undefined&&lazyScript.isConnected===false)return;
// Partial source-backed combat preview. Do not claim current OS parity for missing buffs or procs.
// Exact, player-interface labels only; source names and item descriptions stay untouched.
const bookEnglish=Object.freeze({
 '«Вольный ветер» и «Благословение ветра»: прибавки показаны отдельно.': 'Free Wind and Wind Blessing: bonuses are shown separately.',
 'У текущего билда нет рассчитанных эффектов умений. Описания и требования смотри в Энциклопедии → Навыки.': 'No calculated skill effects for this build. Skill descriptions and requirements are in Encyclopedia → Skills.',
 'На экипированном оружии нет активных подтверждённых стихийных эффектов.': 'No supported elemental weapon effect is active on the equipped weapon.',
 'Здесь только прямые бонусы вещей и душ. Титулы, пассивные умения, комплекты и другие эффекты тоже могут влиять на итоговые значения выше.': 'Direct item and Soul bonuses only. Titles, passives, sets and other effects may also change the totals above.',
 'Итоги': "Summary",
 'КНИГА ГЕРОЯ': 'HERO BOOK',
 'Атака': "Attack",
 'Защита': "Defense",
 'Зелья и умения': "Potions & skills",
 'Эффекты': "Effects",
 'Усиления': "Buffs",
 'Эффекты умений': 'Skill effects',
 'Эффекты зелий': 'Potion effects',
 'Эти умения направлены на противника. Здесь можно увидеть, как они изменят сопротивления вашего героя, если он окажется целью. Одновременно действует только одно умение, выбор нового заменяет предыдущие.': 'These spells target an enemy. Here you preview their signed effects on your hero as the target. Only one spell can be active at a time. Selecting another replaces the previous one.',
 'Параметры появятся после загрузки игровых данных.': "Stats appear when game data has loaded.",
 'Результаты расчёта': "Calculated results",
 'Выберите раздел, чтобы посмотреть подробности.': "Select a chapter for details.",
 'ОЗ': "HP",
 'Здоровье': "Health",
 'ОМ': "MP",
 'Мана': "Mana",
 'Физическая': "Physical",
 'С заточкой': "With refinement",
 'Маг. атака': "Magic attack",
 'Коэффициент': "Multiplier",
 'Точность': "Accuracy",
 'Попадание': "Hit rate",
 'Уклонение': "Evasion",
 'Крит. шанс': "Crit chance",
 'Вероятность': "Chance",
 'Зелья': "Potions",
 'Эффект': "Effect",
 'Лечение': "Healing",
 'Эффект навыков': "Skill effect",
 'Все настройки применяются к текущему билду сразу. Числа обновляются в остальных главах книги.': "Settings apply to this build immediately. Values update in the other Hero Book chapters.",
 'Недоступно для героя': "Unavailable to this hero",
 'Выключено': "Off",
 'ОЗ и ОМ': "HP & MP",
 'Гильдейское ОЗ': "Guild HP",
 'Гильдейское ОМ': "Guild MP",
 'Знак жизни': "Divine Aid",
 'Гильдия и честь': "Guild & honor",
 'Все характеристики': "All attributes",
 'Пробуждение': "Vivify",
 'Титул чести': "Honor title",
 'Боевые умения': "Combat skills",
 'Рывок': "Lunge",
 'Боевой клич': "War Cry",
 'Яростная атака': "Raging Soul",
 'Бастион (нужен щит)': "Bastion (shield required)",
 'Помощь ветра': "Speedy Gale",
 'Благословение ветра': "Accelerate",
 'Сосредоточенность': "Concentration",
 'Восстановление': "Recovery",
 'Гильдия: скорость ОЗ': "Guild: HP recovery",
 'Гильдия: скорость ОМ': "Guild: MP recovery",
 'Гильдейское лечение': "Guild healing",
 'Показывать действие зелий': "Show potion effects",
 'Мощность поддерживающих навыков': "Support skill potency",
 'Знак атаки': 'Velox',
 'Знак защиты': 'Lapis Medio',
 'Ободрение': 'Battle Prayer',
 'Божественная защита': 'Group Barrier',
 'Священное оружие': 'Bless Weapon',
 'Темная аура': 'Gloom',
 'Чары усиления (магическая атака)': 'Enchant Enhancement (magic attack)',
 'Чары усиления (аура)': 'Enchant Enhancement (aura)',
 'Песнь поэта': "Minstrel's Song",
 'Песнь чар': "Sage's Song",
 'Скорость атаки': "Attack speed",
 'Получаемый физический урон': "Incoming physical damage",
 'Получаемый физ./маг. урон': 'Incoming physical/magic damage',
 'Святая аура оружия': 'Holy weapon aura',
 'Урон тьмой': 'Dark damage',
 'Магическая атака': 'Magic attack',
 'Аура оружия': 'Weapon aura',
 'Стихийный урон': 'Elemental damage',
 'Усиление': "Enhancement",
 'Точность и уклонение': "Accuracy & Evasion",
 'Усиление магии': "Magic Enhancement",
 'Сила эффекта': "Effect power",
 'Мощность при применении навыка. Просмотр не включает усиление на персонаже.': "Potency when casting a skill. This preview does not apply the buff to the hero.",
 'Поиск навыка по названию': "Find skill by name",
 'Найти навык…': "Search skills…",
 'По базовым условиям доступен': "Available by basic requirements",
 'Требования не выполнены': "Requirements not met",
 'Доступен': "Available",
 'Не изучен': "Not learned",
 'Для текущего поиска навыки не найдены.': "No skills match this search.",
 'Предыдущая страница': "Previous chapter",
 'Следующая страница': "Next chapter",
 'Вернуть портрет': "Return to portrait",
 'Разделы книги героя': "Hero Book chapters",
 'Параметры оружия': "Weapon properties",
 'Защита снаряжения': "Equipment defense",
 'Бонусы предметов и душ': "Item & Soul bonuses",
 'Нет записей для этой вкладки': "No entries for this chapter",
 'Предмет без названия': "Unnamed item",
 'Душа без названия': "Unnamed Soul",
 'Описание души не найдено': "Soul description unavailable",
 'Особые эффекты предметов и душ': "Special item and Soul effects",
 'Бонус к получаемому опыту': "Experience bonus",
 'Срабатывания предметов и душ': "Item & Soul triggers",
 'Максимум ОМ': "Max MP",
 'Максимум ОЗ': "Max HP",
 'Сопротивление прерыванию': "Interruption resistance",
 'Перезарядка умений': "Skill cooldown",
 'Выносливость': "Stamina",
 'Атака со спины': "Back attack",
 'Активные комплекты': "Active equipment sets",
 'Эффект комплекта': "Set bonus",
 'Самоцветы': "Gems",
 'Огонь': "Fire",
 'Лёд': "Ice",
 'Молния': "Lightning",
 'Яд': "Poison",
 'Свет': "Light",
 'Тьма': "Dark",
 'Чары': "Arcane",
 'Лечащие навыки': "Healing skills",
 'Расход ОМ': "MP cost",
 'Лечение зельями': "Potion healing",
 'Магия огня': "Fire magic",
 'Магия льда': "Ice magic",
 'Магия молнии': "Lightning magic",
 'Защита от отдельных типов противников': "Defense by enemy type",
 'Сопротивления': "Resistances",
 'Ожоги': "Burn",
 'Оглушение': "Stun",
 'Заморозка': "Freeze",
 'Падение': "Knockdown",
 'Отбрасывание': "Knockback",
 'Сон': "Sleep",
 'Немота': "Silence",
 'Подробнее о точности расчёта': "Calculation details",
 'Критический шанс': "Critical chance",
 'Физическая атака': "Physical attack",
 'Магическая атака': "Magic attack",
 'Входящий крит. урон': "Incoming critical damage",
 'Устойчивость к сбою': "Cast interruption resistance",
 'Боевые параметры': "Combat stats",
 'Магическое усиление оружия': "Weapon magic enhancement",
 'Сопротивление от брони': "Armor resistance",
 'Шанс наложения состояния': "Status effect chance",
 'Эффективность лечащих навыков': "Healing-skill effectiveness",
 'Физическая атака оружия': "Physical weapon attack",
 'Сила атаки': "Attack power",
 'Верховая езда': "Riding",
 'Верхом': 'Mounted',
 'Верхом: предварительная модель расчёта. Защита и скорость обычной атаки верхом не отображаются.': 'Mounted: preliminary model estimate. Defense and normal attack speed are unavailable while riding.',
 'Характеристики верхом': 'Mounted attributes',
 'Бонусы дальности от снаряжения': "Equipment range bonuses",
 'Усиление стихийной магии': "Elemental magic bonus",
 'Аурный урон от снаряжения': "Equipment aura damage",
 'Продолжительность дебаффов': "Debuff duration",
 'Шанс наложения дебаффов': "Debuff chance",
 'Изменение отката от предметов': "Equipment cooldown changes",
 'Дополнительные защитные параметры': "Additional defensive stats",
 'Физические состояния': "Physical conditions",
 'Психические состояния': "Mental conditions",
 'Профессия': "Class",
 'Известные бонусы снаряжения и душ': 'Known equipment and Soul bonuses',
 'Сопротивления состояниям': 'Status resistances',
 // Legacy input aliases remain translatable, but player-facing names use Passive recovery.
 'Скорость естественного восстановления': 'Passive recovery speed',
 'Естественное восстановление (расчётная величина)': 'Estimated passive recovery',
 'Восстановление каждые 2 секунды': 'Recovery every 2 seconds',
 'Лечащие умения': 'Healing skills',
 'Действие зелий': 'Potion effects',
 'Эффективность лечения': 'Healing effectiveness',
 'Пока недоступно': 'Not yet available',
 'Доступно при использовании умения': 'Available when using the skill',
 // Source-authored Book captions with existing RU/EN literals; never formulas or item names.
 'Выбранные усиления': "Configured enhancements",
 'Сохраняются с этим героем': "Saved with this character",
 'Гильдия': "Guild",
 'Уровень гильдии': "Guild level",
 'Ручной выбор усилений': "Manual guild buffs",
 'Бонусы ОЗ и ОМ зависят от уровня гильдии.': "HP and MP passives depend on guild level.",
 'Учитываются бонусы ОЗ, ОМ и восстановления. Остальные значения — справочные.': "HP, MP and recovery bonuses are applied. Other values are shown for reference.",
 'Пассивное умение за честь': "Honor passive skill",
 'Усиления жреца': "Priest buffs",
 'Учитывать усиления другого жреца': "Use external priest",
 'На билд влияют выбранные знаки атаки и защиты, а также Ободрение. Остальное — предварительный просмотр.': "Selected attack and defense signs and Battle Prayer affect the build; other values are previews.",
 'Усиления сопротивлений стихиям': "Elemental resistance skills",
 'Отмечай только эффекты, которые реально действуют на героя, включая наложенные вражеские умения.': "Select only effects currently affecting this hero, including incoming enemy spells.",
 'Песни для выбранного класса': "Songs available to this class",
 'Требования выполнены': "Requirements met",
 'Требуется мастерство': "Requires mastery",
 'Эффекты песен действуют после применения в игре. Бонусы не прибавляются к билду автоматически.': "Song effects apply only when activated in the game. No bonus is added to this build automatically.",
 'Ориентировочное действие навыка, не постоянное восстановление героя.': "Estimated action of the skill, not permanent natural recovery.",
 'Пассивка усиливает урон при попадании оружием ближнего боя, но не показатель АТК.': "Melee weapon hit-damage passive. It does not increase the ATK stat.",
 'Здесь появятся эффекты навыков, для которых доступны игровые данные и расчёт.': "Calculated skill effects appear here when game records and requirements are available.",
 'Условные эффекты стихийного оружия': "Conditional elemental weapons",
 'Пламя феникса · расчётный урон': "Phoenix Flame · estimated damage",
 'Эффекты плащей на военных картах': "Battle-map cloak effects",
 'Расовая стойкость цверга': "Dwarven racial survival",
 'Бонусы к опыту': "Experience gain bonuses",
 // Source-backed numbers and item IDs remain separate from author-copy spans.
 'Сейчас нет активных бонусов к опыту.': 'No experience bonuses are currently active.',
 'Уровень союзника': 'Ally level',
 'СД союзника': 'Ally SPR',
 'Песнопения союзника': 'Ally Hymn',
 'Союзник: Клирик · Исцеление': 'Ally: Cleric · Healing',
 'необходимо (учитывается автоматически)': 'required (automatic)',
 'Упрямое сердце': 'Stronghearted',
 'шанс по данным навыка': 'skill-source chance',
 'Подробнее': 'More details',
 'Показывать восстановление от зелий': "Show potion recovery",
 'Для текущих зелий ещё нет доступных значений.': "No potion values are available yet.",
 'Предметы восстановления ОМ': "MP recovery items",
 'Эффект при использовании. Бонус эффективности зелий к ОМ не применён.': "Effect on use. Potion effectiveness is not applied to MP.",
 'Предметы восстановления ОЗ': "HP recovery items",
 'Снятие состояний': "Remove status effects",
 'Предметы, активирующие умения': "Items that activate skills",
 'Честь': "Honor",
 'пассивное умение': "passive skill",
 'Получаемый физический/магический урон −': "Incoming physical/magical damage −",
 'Опыт с монстров +': "Monster experience +"
});
// Translate only whitelisted composed UI lines, not OS item descriptions or user names.
const bookLineHeads=Object.freeze({
 'Базовая атака ':'Base attack ','Базовая защита ':'Base defense ',
 'Не действует: ':'Inactive: ','Сейчас: ':'Current: ',
 'Навыки героя · ':'Hero skills · ','Найдено ':'Found ',
 'ОМ ':'MP ','ОЗ: ':'HP: ','ОМ: ':'MP: ',
 'Раскрытие характеристик верхом: ':'Mounted attribute release: ',
 'Профессия ':'Class ',
 'Дальность атаки: ':'Attack range: ','Дальность стрельбы: ':'Bow range: ',
 'Физическая атака оружия: ':'Physical weapon attack: ',
 'Точность: ':'Accuracy: ','Уклонение: ':'Evasion: ',
 'Критический шанс: ':'Critical chance: ',
 'Исходящий критический урон: ':'Outgoing critical damage: ',
 'Прямые бонусы атаки от вещей и душ: ':'Flat attack from equipment and Souls: ',
 'Выбранные навыки: ':'Selected skills: ','Рывок: ':'Lunge: ',
 'Процентная точность вещей: ':'Equipment accuracy rate: ',
 'Пассивная меткость лучника: ':'Archer passive accuracy: ',
 'Сосредоточенность: ':'Concentration: ',
 'Пассивное уклонение: ':'Passive evasion: ','Помощь ветра: ':'Speedy Gale: ',
 'Подавление гнева: ':'Rage Suppression: ','Интуиция: ':'Intuition: ',
 'Магическая атака: ':'Magic attack: ',
 'Физический урон оружия, пассивки и титулы: ':'Weapon, passive and title damage: ',
 'АТК сзади: ':'Attack from behind: ',
 'Откат умений (базовый индекс): ':'Skill cooldown (base index): ',
 'Скорость передвижения: ':'Movement speed: ',
 'Скорость в городе: ':'Town movement speed: ',
 'Скорость атаки (индекс): ':'Attack speed (index): ',
 'Скорость заклинаний: ':'Casting speed: ',
 'Подтверждённая основа: ':'Known value: ',
 'Базовая защита снаряжения: ':'Equipment base defense: ',
 'Бонус заточки брони и щита: ':'Armor/shield refinement: ',
 'Прямые бонусы вещей и душ: ':'Flat gear/Soul bonuses: ',
 'Процентные бонусы защиты: ':'Defense percentage: ',
 'Титул чести: ':'Honor title: ',
 'Эффект выбранной стойки: ':'Selected stance effect: ',
 'Сопротивление прерыванию каста: ':'Cast interruption resistance: ',
 'Изменение шанса входящего крита: ':'Incoming critical chance change: ',
 'Множитель входящего критического урона: ':'Incoming critical damage multiplier: ',
 'Физические состояния: ':'Physical conditions: ',
 'Психические состояния: ':'Mental conditions: ',
 'От самоцветов: ':'From gems: ',
 'Получаемый физический урон: ':'Incoming physical damage: ',
 'Получаемый магический урон: ':'Incoming magical damage: ',
 'Отражение ближнего физического урона: ':'Melee physical reflection: ',
 'Изменение длительности дебаффов: ':'Debuff duration change: ',
 'Уклонение от физического урона: ':'Physical damage evasion: ',
 'Эффективность лечения: ':'Healing effectiveness: '
});
const bookLineFragments=Object.freeze({
 ' · Дальность ':' · Range ',' · Скорость ':' · Speed ',
 ' · Блок ':' · Block ',' · Слоты ':' · Soul slots ',
 ' (база ':' (base ', ', бонусы ':', bonuses ',
 ', гильдия +':', guild +', ', снаряжение ':', equipment ',
 ', лечение +':', healing +', ', навыки +':', skills +',
 ', пассивка ':', passive ', ', оружие ':', weapon ',
 ' · мастерство +':' · mastery +',' · титул +':' · title +',
 ' · гильдия: ':' · guild: ',
 ' (поштучное округление вверх)':' (rounded up per item)',
 ' (отдельно от базового позиционного бонуса)':' (separate from base position bonus)',
 ' ОЗ, ':' HP, ',' ОМ. Усиления сохраняются в билде.':' MP. Buffs are saved with the build.'
});
// Immutable translation maps are read for every generated book node.
// Build their ordered key/value pairs once, not on every element/attribute.
const bookLineHeadEntries=Object.entries(bookLineHeads);
const bookLineFragmentEntries=Object.entries(bookLineFragments);
// Stable, human-readable English slug plus a short hash of the original RU
// caption. This does not depend on array positions or future dictionary edits.
function bookEditorialKey(ru){
 if(!Object.hasOwn(bookEnglish,ru))return null;
 // The short exclusive-resistance copy retains its previous D1 editorial
 // identity so existing RU/EN owner edits are neither lost nor orphaned.
 const resistanceNote=ru==='Эти умения направлены на противника. Здесь можно увидеть, как они изменят сопротивления вашего героя, если он окажется целью. Одновременно действует только одно умение, выбор нового заменяет предыдущие.';
 const slugSource=resistanceNote?'Only one resistance spell can be active. Selecting a new one replaces the previous one. These spells may target allies or enemies.':bookEnglish[ru];
 const slug=slugSource.toLowerCase().normalize('NFKD')
  .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,43)||'caption';
 // Preserve the existing D1 owner key across the corrected Cverg label.
 // A canonical game-term fix must never orphan an administrator's edits.
 const stableSource=ru==='Расовая стойкость цверга'?'Расовая стойкость дворфа':ru;
 const hashSource=resistanceNote?'Одновременно действует только одно умение. Выбор нового заменяет предыдущее. Умения можно применять к союзникам и врагам.':stableSource;
 let hash=2166136261;
 for(const letter of hashSource){hash=Math.imul(hash^letter.codePointAt(0),16777619)>>>0}
 return 'book-'+slug+'-'+hash.toString(16).padStart(8,'0');
}
function bookText(value){
 if(typeof value!=='string')return value;
 // Only exact, authored Book defaults are D1-editable: numbers, item names,
 // saved character names and generated combat messages are not templates.
 const key=root.PandoraUILocale?.bookFieldKey?.(value);
 if(key)return root.PandoraUILocale.text(key,document.documentElement?.lang);
 if(document.documentElement?.lang!=='en')return value;
 if(Object.hasOwn(bookEnglish,value))return bookEnglish[value];
 const match=bookLineHeadEntries.find(([ru])=>value.startsWith(ru));
 if(!match)return value;
 let tail=value.slice(match[0].length);
 // Stat captions have numeric values; do not translate a player's or item's
 // name that merely happens to begin with the same ordinary Russian words.
 if(match[0]!=='Не действует: '&&!/^[+\-−]?[\d≈—]/.test(tail))return value;
 for(const [ru,en] of bookLineFragmentEntries)tail=tail.replaceAll(ru,en);
 return match[1]+tail;
}
function make(tag,attrs={},children=[]){
 const n=document.createElement(tag);
 // These plain Book captions can be edited inline. Interactive controls,
 // calculated metric cells and specialized guide fields are excluded below.
 const key=['p','strong','small','span','summary','h3'].includes(tag)&&
  typeof attrs.text==='string'?root.PandoraUILocale?.bookFieldKey?.(attrs.text):null;
 if(key)n.dataset.bookEditorialKey=key;
 for(const [key,value] of Object.entries(attrs)){
  if(key==='text')n.textContent=bookText(value);
  else if(key==='class')n.className=value;
  else if(key.startsWith('on'))n.addEventListener(key.slice(2),value);
  else if(['disabled','checked','selected','hidden','required','readOnly','multiple'].includes(key))
   n[key]=Boolean(value);
  else if(key==='data-book-source-name'&&value!==null&&value!==undefined)
   n.setAttribute(key,String(value)); // Current catalog name stays source data.
  else if(value!==null&&value!==undefined)n.setAttribute(key,bookText(String(value)));

 }
 for(const child of children)n.append(typeof child==='string'?document.createTextNode(bookText(child)):child);
 // Book buttons and disclosure chevrons use the shared SVG source.
 const symbol=tag==='button'?({'‹':'chevron-left','›':'chevron-right','✕':'close','✎':'edit'}[attrs.text]):
  tag==='span'&&attrs.class==='stage-result-chevron'?'chevron-down':null;
 if(symbol&&!children.length){
  const icon=root.PandoraStudioIcons?.create(symbol);
  if(icon)n.replaceChildren(icon);
 }
 if(tag==='input'){
  if(attrs.type==='number')root.PandoraNumericField?.prepare(n);
  if(attrs.type==='search')root.PandoraSearchField?.prepare(n);
 }
 return n;
}
// Source game names are never editorial UI copy; exact matches with authored
// Book words must not translate, acquire D1 keys, or render as HTML.
function sourceText(tag,text,attrs={}){
 const node=make(tag,attrs);
 node.textContent=String(text??'');
 return node;
}

// One visual metadata owner per chapter field. D1 changes affect copy only,
// never IDs, numerical formulas, current equipment, or stored build settings.
// A gameplay explanation deserves a hint; bare headings and editor placeholders do not.
// Existing D1 overrides may still contain old boilerplate; ignore it in the public view.
function meaningfulGuideHint(value){
 if(typeof value!=='string'||!value.trim())return false;
 return !/^(?:Описание параметра\.?|Параметр персонажа\.?|Название раздела Книги героя\.?|Описание раздела «[^»]+»\.?|Stat description\.?|Character statistic\.?|Hero Book chapter title\.?|Description of .+\.?)$/i.test(value.trim());
}
// Some older D1 copies contain a literal backslash+n instead of a newline.
function guideDisplayText(value){
 return typeof value==='string'?value.replace(/\\n/g,'\n'):value;
}
// Native disclosure headers need to distinguish owner double-click from
// normal click. Never steal keyboard or guest disclosure navigation.
// A native summary may contain several independent authored captions, e.g.
// the Honor group name and the smaller "passive skill" phrase. Register all
// of them under ONE capture guard rather than guarding only the first.
const bookSummaryCaptionTargets=new WeakMap();
// One pending owner caption click across the whole Book, not one per summary.
// An F2 editor, a different disclosure, or a native control must cancel an
// obsolete delayed action before it can collapse a mounted inline draft.
let bookSummaryPending=null;
function cancelBookSummaryPending(){
 const old=bookSummaryPending;
 if(old){clearTimeout(old.timer);bookSummaryPending=null}
 return old;
}
function guardBookSummaryCaption(node){
 const summary=node.closest?.('summary');
 if(!summary)return;
 let captions=bookSummaryCaptionTargets.get(summary);
 if(!captions){
  captions=new Set();
  bookSummaryCaptionTargets.set(summary,captions);
 }
 captions.add(node);
 if(summary.dataset.bookCaptionGuard==='1')return;
 summary.dataset.bookCaptionGuard='1';
 // Native <summary> is the actual keyboard focus stop; its authored
 // <strong>/<span> caption normally is not. F2 on the focused disclosure
 // must reach the SAME direct-text editor rather than collapse later.
 summary.addEventListener('keydown',event=>{
  if(event.key!=='F2'||event.target!==summary)return;
  const caption=[...captions].find(item=>
   item.isConnected&&!item.hidden&&summary.contains(item));
  if(!caption)return;
  cancelBookSummaryPending();
  event.preventDefault();event.stopPropagation();
  caption.dispatchEvent(new KeyboardEvent('keydown',{
   key:'F2',bubbles:false,cancelable:true
  }));
 });
 summary.addEventListener('click',event=>{
  // Keep native keyboard activation (detail=0) and noncaption controls
  // immediate, but invalidate any earlier queued pointer caption action.
  if(!event.detail||
   event.target.closest?.('input,textarea,select,[data-owner-text-field]')){
   cancelBookSummaryPending();
   return;
  }
  const caption=[...captions].find(item=>item.contains(event.target));
  if(!caption){
   cancelBookSummaryPending();
   return; // Chevrons and native summary actions still work.
  }
  event.preventDefault();event.stopImmediatePropagation();
  const prior=cancelBookSummaryPending();
  // The second click on this exact caption belongs to a double-click.
  // Another caption is a new action; queue it instead of swallowing it.
  if(prior?.summary===summary&&prior.caption===caption)return;
  const queued={summary,caption,timer:null};
  queued.timer=setTimeout(()=>{
   if(bookSummaryPending!==queued)return;
   bookSummaryPending=null;
   // An editor can begin through F2 or a touch gesture between clicks.
   // Never let an obsolete click collapse the current owner's draft.
   if(summary.isConnected&&!caption.hidden&&summary.closest('details')&&
      !summary.querySelector('[data-owner-text-field],[contenteditable]'))
    summary.click();
  },500);
  bookSummaryPending=queued;
 },true);
}
// Owner skill reasons stay outside the native source-name LABEL so their
// editors remain reachable when the associated checkbox becomes disabled.
function guideLabel(node,key,ru,en,options={},fallbackRu='',fallbackEn=''){
 if(!node)return node;
 const guide=root.PandoraHonorGuide;
 const info=/^summary\.\d+$/.test(key)?
  guide?.summary(options.overrides||{},Number(key.slice(8)),ru,en):
  guide?.field(options.overrides||{},key,ru,en,fallbackRu,fallbackEn);
 const english=document.documentElement?.lang==='en';
 const label=english?(info?.en||en):(info?.ru||ru);
 const originalHint=guideDisplayText(english?info?.hintEn:info?.hintRu);
 // A recovery-speed index is not a number of seconds. Preserve the D1
 // description, adding the missing unit explanation once, in both locales.
 const recoveryIndex=/^(defense)\.(hpRecoverySpeed|mpRecoverySpeed)$/.test(key);
 const indexHelp=english?
  'idx is a recovery-speed index, not seconds. A higher value means faster passive recovery; it depends on attributes and guild bonuses.':
  '«инд.» — индекс скорости восстановления, а не секунды. Чем он выше, тем быстрее пассивное восстановление; на индекс влияют характеристики и усиления гильдии.';
 const hint=recoveryIndex?
  [meaningfulGuideHint(originalHint)?originalHint:'',
   !String(originalHint||'').includes(english?'idx is a recovery-speed index':'«инд.» — индекс скорости')?indexHelp:''
  ].filter(Boolean).join('\n\n'):originalHint;
 node.textContent=label;
 if(meaningfulGuideHint(hint))root.PandoraGuideTooltip?.attach(node,hint,{hoverDelay:650});
 node.setAttribute('data-guide-key',key);
 if(options.editable&&typeof options.onTextEdit==='function'){
  node.classList.add('stage-guide-editable');
  const editName=event=>{
   cancelBookSummaryPending();
   event.stopPropagation();event.preventDefault();
   root.PandoraGuideTooltip?.dismiss();
   options.onTextEdit(node,key,english?'en':'ru',label);
  };
  node.addEventListener('dblclick',editName);
  guardBookSummaryCaption(node);
  root.PandoraOwnerTouchEdit?.(node,editName,{interactive:true});
  node.setAttribute('aria-keyshortcuts','F2');
  node.addEventListener('keydown',event=>{if(event.key==='F2')editName(event)});
  // Only an independently authored hover hint uses a pencil.
  if(meaningfulGuideHint(hint)){
   const hintPencil=make('button',{type:'button',class:'stage-guide-edit-hint',
    text:'✎',title:english?'Edit hover explanation':'Изменить подсказку при наведении',
    'aria-label':english?'Edit hover explanation for '+label:
     'Изменить подсказку при наведении: '+label,
    onclick:event=>{
     event.preventDefault();event.stopPropagation();
     root.PandoraGuideTooltip?.dismiss();
     options.onTextEdit(node,key,english?'hintEn':'hintRu',hint||'');
    }});
   node.after(make('span',{class:'stage-guide-actions'},[hintPencil]));
  }
 }
 return node;
}
// Three authorial fragments, not the current chapter name or page numbers.
const bookRegionCopyRows=Object.freeze([
 ['regionLead','Книга героя.','Hero Book.'],
 ['regionPage','Страница','Chapter'],
 ['regionOf','из','of']
]);
// Existing Book captions and their D1 record keys MUST be reused, not reseeded.
// Accessible actions are source-authored verbs followed by immutable
// game item/skill names. The entire composite is never a CAS override.
// Pure authorial Book buff availability states. Runtime class, mastery,
// equipment and numeric conditions stay in the OS calculator/app, not D1.
// Author-only fragments of level and mastery blockers. The live requirement
// number and original game branch name remain separate, noneditorial nodes.
const buffRequirementCopyRows=Object.freeze([
 ['levelLead','Откроется на','Available'],
 ['levelUnit','уровне','at level'],
 ['masteryLead','Требуется','Requires'],
 ['masteryTerm','мастерство','mastery']
]);
function renderBuffRequirement(info,parts,options){
 if(!parts||!['level','mastery'].includes(parts.kind)||
  !Number.isFinite(Number(parts.amount))||
  (parts.kind==='mastery'&&
   (typeof parts.branchName!=='string'||!parts.branchName.trim())))return false;
 const english=document.documentElement?.lang==='en';
 const term=id=>{
  const [,ru,en]=buffRequirementCopyRows.find(row=>row[0]===id);
  const node=make('span',{class:'stage-buff-reason-copy',text:english?en:ru});
  node.tabIndex=options.editable?0:-1;
  guideLabel(node,'buffs.reason.'+id,ru,en,options);
  return node;
 };
 const value=make('span',{class:'stage-buff-reason-value'});
 value.textContent=String(parts.amount);
 const status=make('small',{class:'stage-buff-reason stage-buff-requirement',
  'data-requirement-kind':parts.kind});
 if(parts.kind==='level'){
  if(english)status.append(term('levelLead'),' ',term('levelUnit'),' ',value);
  else status.append(term('levelLead'),' ',value,' ',term('levelUnit'));
 }else{
  const branch=make('span',{class:'stage-buff-reason-source-branch'});
  branch.textContent=parts.branchName; // Preserve exact catalog identity.
  if(english)status.append(term('masteryLead'),' ',value,' ',branch,' ',
   term('masteryTerm'));
  else status.append(term('masteryLead'),' ',term('masteryTerm'),' «',
   branch,'»: ',value);
 }
 info.append(status);return true;
}
const buffStatusCopyRows=Object.freeze([
 ['unavailableClass','Недоступно для этой профессии','Unavailable to this class'],
 ['shieldRequired','Необходимо экипировать щит','Equip a shield'],
 ['weaponUnavailable','Недоступно с выбранным оружием','Unavailable with current weapon'],
 ['supportUnavailable','Умение недоступно','This skill is unavailable']
]);
const bookSourceActionCopyRows=Object.freeze([
 ['skillEncyclopediaPrefix','Энциклопедия:','Encyclopedia:'],
 ['itemEncyclopediaPrefix','Открыть в энциклопедии:','Open in encyclopedia:'],
 ['itemOpenPrefix','Открыть предмет:','Open item:']
]);
// Source-authored RU/EN Healing explanations are independent of runtime
// character values. The closed staging inventory checks every exact key.
// Phoenix Flame and Ice Blast share the existing RU/EN labels. The actual
// chance and cooldown values always come from the active item description.
const bookPhoenixProcCopyRows=Object.freeze([
 ['triggerChance','Шанс срабатывания','Trigger chance'],
 ['cooldown','Откат','Cooldown']
]);
const bookHealingActionCopyRows=Object.freeze([
 ['inspirationLead','С «Воодушевлением» от союзника:','With Inspiration from an ally:'],
 ['inspirationTail','сек. применения (вдвое быстрее)','s of casting (half the usual time)'],
 ['manaCostLead','Расход ОМ:','MP cost:'],
 ['manaCostTail','от базового','of base'],
 ['cooldownLead','Перезарядка:','Cooldown:'],
 ['cooldownTail','от базовой','of base'],
 ['nextManaLead','Для ещё одного применения нужно','One more cast needs'],
 ['nextManaTail','ОМ к запасу','MP capacity'],
 // Full-MP budget: the actual mana, cast count and remainder are live values.
 ['budgetLead','Полный запас','Full'],
 ['budgetUpTo','ОМ: до','MP: up to'],
 ['budgetCasts','применений по базовой стоимости','casts at the base cost'],
 ['budgetLeft','остаток','left at the regular cost'],
 // Verified next-milestone phrases, never the character's current rank/level.
 ['nextMasteryLead','Следующий прирост от Исцеления:','Next Healing mastery increase at'],
 ['nextRemaining','ещё','+'],
 ['nextLevelLead','Следующий прирост','Next'],
 ['nextLevelPulse','за срабатывание','per pulse'],
 ['nextLevelCast','за применение','per cast'],
 ['nextLevelAt','на уровне','at level'],
 ['nextLevelUnit','ур.','levels'],
 // The source-calculated healed total and the future INT/SPR milestone
 // are not part of these D1 author-owned RU/EN fragments.
 ['totalLead','До','Up to'],
 ['totalPerTarget','ОЗ на одну цель за','HP per target for'],
 ['totalCasts','применений','casts'],
 ['attributeLead','Следующий прирост от','Next'],
 ['attributeAt','при','at'],
 ['attributeOutcome','получится','increase:'],
 // Pure formula narration; the source coefficients, rank and spell amount
 // are separate uneditable numeric DOM nodes, not D1 editorial fields.
 ['mpCalcLead','Как рассчитано восстановление ОМ: уровень героя',
  'How MP recovery was calculated: hero level'],
 ['mpCalcRounding','округление вниз =','rounded down ='],
 ['periodEvery','каждые','every'],
 ['periodSeconds','секунды.','seconds.'],
 ['healingCalcLead','Как рассчитано лечение:','How the healing was calculated:'],
 ['healingCalcBase','Основа','Base'],
 ['healingCalcStat','от','from'],
 ['healingCalcLevel','от уровня','from level'],
 ['healingCalcMastery','от Исцеления','from Healing mastery'],
 ['healingCalcPulse','Каждая прибавка округляется вниз отдельно. Результат:',
  'Each part is rounded down separately. Result:'],
 ['healingCalcPercentLead','К сумме применяется','Apply'],
 ['healingCalcPercentTail',
  'эффективности лечения, затем результат один раз округляется вниз.',
  'healing effectiveness to the sum, then round down once.']
]);
// Source-safe authorial narration for OS skill scaling. The skill names,
// coefficients, requirements and exact mastery boundaries remain immutable.
const bookScalingActionCopyRows=Object.freeze([
 ['effectsLead','Эффекты:','Effects:'],
 ['calculationLead','Расчёт (с округлением вниз):','Calculation (rounded down):'],
 ['calculationMastery','мастерство','mastery'],
 ['nextIntLead','Следующий прирост силы заклинания:','Next spell strength'],
 ['nextIntAt','при','at'],
 ['nextIntRemaining','ещё','+'],
 ['nextMasteryLead','Следующий прирост','Next'],
 ['nextMasteryStrike','силы удара:','strike strength'],
 ['nextMasterySpell','силы заклинания:','spell strength'],
 ['nextMasteryAt','при мастерстве','at'],
 ['nextMasteryRemaining','ещё','+'],
 ['inspiredLead','С «Воодушевлением» от союзника:','With allied Inspiration:'],
 ['inspiredBefore','сек. применения (вместо','s casting (instead of'],
 ['inspiredAfter','сек.)','s)']
]);
// Repeated action wording is source-authorial, never one D1 row per skill.
// This authorial word already has a stable ui.label.book-* CAS identity.
// Inventory the alias; NEVER create a second effects.detail.more D1 key.
const bookSkillDetailCopyRows=Object.freeze([['more','Подробнее','More details']]);
// Separate owner-only panel heading from spoken ARIA chapter/pages and counts.
const bookA11yPanelCopyRows=Object.freeze([
 ['heading','Доступные названия книги','Accessible Book labels']
]);
const bookAccessibleAliasRows=Object.freeze([
 ['previous','Предыдущая страница','Previous chapter'],
 ['next','Следующая страница','Next chapter'],
 ['close','Вернуть портрет','Return to portrait'],
 ['tabs','Разделы книги героя','Hero Book chapters']
]);
function bookAccessibilitySpecs(){
 const locale=root.PandoraUILocale;
 return [
  ...bookRegionCopyRows.map(([id,ru,en])=>({
   id,ru,en,key:'book-aria.'+id.replace(/[A-Z]/g,ch=>'-'+ch.toLowerCase())
  })),
  ...bookSourceActionCopyRows.map(([id,ru,en])=>({
   id,ru,en,key:'book-aria.'+id.replace(/[A-Z]/g,ch=>'-'+ch.toLowerCase())
  })),
  ...bookAccessibleAliasRows.map(([id,ru,en])=>({
   id,ru,en,key:locale?.fieldKey?.(locale?.bookFieldKey?.(ru))
  })).filter(row=>row.key)
 ];
}
function bookAccessibilityText(spec,copy){
 const english=document.documentElement?.lang==='en';
 const info=root.PandoraHonorGuide?.field(copy,spec.key,spec.ru,spec.en);
 return english?(info?.en||spec.en):(info?.ru||spec.ru);
}
function bookChapterTitle(key,ru,copy){
 const en=bookEnglish[ru]||ru;
 const localized=root.PandoraHonorGuide?.field(copy,'chapter.'+key,ru,en);
 return document.documentElement?.lang==='en'?(localized?.en||en):(localized?.ru||ru);
}
// Recompose accessible sentences only; never serialize page numbers, chapter
// identities or user data. This can run on Save/Undo/Reset without remounting.
function refreshBookAccessibility(target,copy={},page='summary'){
 if(!target||!target.querySelector)return;
 const specs=bookAccessibilitySpecs();
 const authored=id=>{
  const spec=specs.find(entry=>entry.id===id);
  return spec?bookAccessibilityText(spec,copy):'';
 };
 const index=Math.max(0,bookPages.findIndex(([key])=>key===page));
 const [chapter,chapterRu]=bookPages[index];
 target.setAttribute('aria-label',authored('regionLead')+' '+
  bookChapterTitle(chapter,chapterRu,copy)+'. '+
  authored('regionPage')+' '+(index+1)+' '+
  authored('regionOf')+' '+bookPages.length);
 for(const id of ['previous','next','close','tabs']){
  const element=target.querySelector('[data-book-aria-action="'+id+'"]');
  if(element)element.setAttribute('aria-label',authored(id));
 }
 for(const action of target.querySelectorAll?.('[data-book-source-aria]')||[]){
  const id=action.dataset.bookSourceAria,name=action.dataset.bookSourceName;
  if(name&&id)action.setAttribute('aria-label',authored(id)+' '+name);
 }
 const owner=target.querySelector('#ownerBookAccessibilityCopy');
 if(!owner)return;
 const heading=owner.querySelector('[data-guide-key="book-aria.owner-panel-heading"]');
 if(heading&&!heading.querySelector('.wiki-inline-input,[data-owner-text-field]')){
  const [,ru,en]=bookA11yPanelCopyRows[0];
  const caption=root.PandoraHonorGuide?.field(copy,'book-aria.owner-panel-heading',ru,en);
  heading.textContent=document.documentElement?.lang==='en'?
   (caption?.en||en):(caption?.ru||ru);
 }
 for(const spec of specs){
  const node=owner.querySelector('[data-book-a11y-owner="'+spec.id+'"]');
  if(node&&!node.querySelector('.wiki-inline-input,[data-owner-text-field]'))
   node.textContent=bookAccessibilityText(spec,copy);
 }
}
const bookPages=Object.freeze([
 ['summary','Результаты расчёта'],['attack','Атака'],['defense','Защита'],
 ['buffs','Усиления'],['effects','Эффекты умений'],['recovery','Эффекты зелий']
]);
// Default visibility is chapter-specific. User changes stay in memory while
// reading this Book, but a fresh Book session starts from these defaults.
const collapsedSummaryGroups=new Set();
const collapsedBookGroups=new Set();
const expandedBookGroups=new Set();
const expandedBookDetails=new Set();
function bookSectionStartsOpen(page,node){
 // Preserve the original Attack chapter behavior for nested native details:
 // only generated section groups start expanded.
 if(page==='attack')return node?.tagName!=='DETAILS'||node.open===true;
 if(page==='defense')return node?.dataset?.chapterGroup==='recovery';
 if(page==='buffs')return node?.dataset?.bookSection==='priest';
 if(page==='effects')return node?.classList?.contains('stage-healing-spells')&&
  !node.classList.contains('stage-attacking-skills')&&
  !node.classList.contains('stage-defensive-skills');
 // Potion Effects, guild, honor, elemental resistances and all others closed.
 return false;
}
function resetDisclosureState(){
 collapsedSummaryGroups.clear();collapsedBookGroups.clear();
 expandedBookGroups.clear();expandedBookDetails.clear();
}
// Keep the source-backed Hero Book results in one ordered matrix.
// A missing calculator branch stays unknown (—), never a fabricated zero.
function summaryRows(calc){
 const c=calc?.combat||{},r=calc?.resistances||{},elements=r.elements||{};
 const num=value=>Number.isFinite(value)?value:null;
 const sum=(left,right)=>Number.isFinite(left)&&Number.isFinite(right)?
  left+right:null;
 const row=(ru,en,value,unit='',display=null,confidence=null)=>({
  ru,en,value:num(value),unit,display,...(confidence?{confidence}:{})
 });
 const clientAttack=c.attack?.minimumVerified===true&&
  Number.isFinite(c.attack?.minimum)&&Number.isFinite(c.attack?.known)&&
  c.attack.minimum<=c.attack.known?
  c.attack.minimum+'–'+c.attack.known:null;
 return [
  {ru:'Жизнь и восстановление',en:'Vitals and recovery',page:'buffs',symbol:'✧',rows:[
   row('ОЗ','HP',calc?.hp),row('ОМ','MP',calc?.mp),
   row('Леч. зельями','Potion healing',calc?.potion?.percent,'%'),
   row('Леч. умениями','Skill healing',calc?.healingSkill?.percent,'%'),
   row('Расход ОМ','MP cost',c.manaCost?.remaining,'%')]},
  {ru:'Атака',en:'Attack',page:'attack',symbol:'⚔',rows:[
   row('АТК','ATK',c.attack?.known,'',clientAttack),
   row('АТК спереди','Front ATK',c.frontAttack,'%'),
   row('АТК сзади','Back ATK',sum(c.backAttack,c.backAttackEquipmentRate),'%'),
   row('МАТК','MATK',c.magicAttack?.known,'%'),
   // The game declares elemental-spell damage boosts, not a universal
   // MATK increase. Keep the two ally effects visible but distinct.
   ...(Number.isFinite(calc?.priestApplied?.priestEnchantment?.magicRate)?[
    row('Чары усиления · стихийный урон','Enhancement · elemental damage',
     calc.priestApplied.priestEnchantment.magicRate,'%')]:[]),
   ...(Number(calc?.combat?.priestSong?.sageElementDamage)>0?[
    row('Песнь чар · стихийный урон','Sage Song · elemental damage',
     calc.combat.priestSong.sageElementDamage,'%')]:[]),
   row('Точность','Accuracy',c.accuracy?.known,'',null,
    c.accuracy?.confidence==='legacy-model'?'legacy-model':null),
   row('Точн. спереди','Front accuracy',c.frontAccuracy?.known),
   row('Шанс крита','Critical chance',c.critical?.known,'%'),
   row('Крит. урон','Critical damage',c.criticalDamage,'%'),
   row('Дальн. АТК ближ. боя','Melee attack range',
    calc?.attackRange?.totalMelee??calc?.attackRange?.baseMelee),
   row('Дальн. АТК дальн. боя','Ranged attack range',
    calc?.attackRange?.totalRanged??calc?.attackRange?.baseRanged),
   row('Скор. атаки','Attack speed',c.attackSpeed?.known,'%'),
   row('Скор. каста','Casting speed',c.castingSpeed?.known,'%'),
   row('Сокрщ. времени каста','Cast time',c.castTime?.known,'%'),
   row('Откат','Cooldown',c.cooldown,'%'),
   row('Скор. движения','Movement speed',c.movementSpeed?.known,'%'),
   row('Скор. в городе','Town movement speed',c.movementSpeed?.town,'%')]},
  {ru:'Защита',en:'Defense',page:'defense',symbol:'◇',rows:[
   row('Защита','Defense',c.defense?.known),
   row('Сопр. АТК спереди','Front ATK resistance',null,'%'),
   row('Сопр. АТК сзади','Back ATK resistance',null,'%'),
   row('Сопр. физ (ед.)','Physical mitigation (flat)',r.mitigation?.physicalFlat),
   row('Сопр. физ (%)','Physical damage change',r.mitigation?.physical,'%'),
   row('Сопр. маг. урону','Magic damage change',r.mitigation?.magic,'%'),
   row('Уклонение','Evasion',c.dodge?.known,'',null,
    c.dodge?.confidence==='legacy-model'?'legacy-model':null),
   row('Сопр. криту','Critical resistance',
    c.criticalIncoming,'%'),
   row('Получ. крит. урон','Incoming critical damage',c.criticalIncomingDamage,'%'),
   row('Укл. ближ. атак','Melee evasion',null,'%'),
   row('Укл. дальн. атак','Ranged evasion',c.rangedEvasion?.known,'%'),
   row('Укл. от магии','Magic evasion',null,'%')]},
  {ru:'Сопротивления',en:'Resistances',page:'defense',symbol:'✦',rows:[
   row('Сопр. огню','Fire',elements.fire,'%'),
   row('Сопр. льду','Ice',elements.ice,'%'),
   row('Сопр. молниям','Lightning',elements.lightning,'%'),
   row('Сопр. яду','Poison',elements.poison,'%'),
   row('Сопр. чарам','Charm',elements.charm,'%'),
   row('Сопр. свету','Light',elements.light,'%'),
   row('Сопр. тьме','Dark',elements.dark,'%'),
   row('Сопр. аном. тел.','Physical conditions',r.states?.physical,'%'),
   row('Сопр. аном. дух.','Mental conditions',r.states?.mental,'%'),
   row('Сопр. магии','Magic',elements.magic,'%')]}
 ];
}

const summaryResultIdentity=new WeakMap();
function resultSymbol(index,fallback){
 const node=make('span',{class:'stage-result-symbol','aria-hidden':'true'});
 const icons=[
  ['M3 10a5.3 5.3 0 0 1 9-5 5.3 5.3 0 0 1 9 5M5 14l7 7 7-7','M1 12h6l2-4 4 8 2-4h8'],
  ['M8 13 18 3l3-1-1 4L11 16M5 11l8 8M9 15l-6 6M2 19l3 3'],
  ['M12 2c3 2 6 3 9 3 0 9-3 14-9 17C6 19 3 14 3 5c3 0 6-1 9-3Z','M12 6v11M8 10h8'],
  ['M12 2l8 9-8 11-8-11ZM12 6l4 5-4 6-4-6Z']
 ];
 const svg=icons[index]&&root.PandoraStudioIcons?.create('result-'+index,{paths:icons[index]});
 if(svg)node.append(svg);else node.textContent=fallback;
 return node;
}
function summaryPage(body,calc,options={}){
 if(!calc){body.append(make('p',{class:'stage-attribute-note',
  text:document.documentElement?.lang==='en'?
   'Stats appear after game data loads.':
   'Параметры появятся после загрузки игровых данных.'}));return}
 const en=document.documentElement?.lang==='en';
 const format=options.summaryFormat??new Intl.NumberFormat(en?'en-US':'ru-RU',{maximumFractionDigits:2});
 let summaryIndex=0,summaryGroupIndex=0;
 for(const group of summaryRows(calc)){
  const groupIndex=summaryGroupIndex++;
  const section=make('details',{class:'stage-result-section',
   'data-result-group':group.page,'data-result-index':groupIndex});
  section.open=!collapsedSummaryGroups.has(groupIndex);
  section.addEventListener('toggle',()=>{
   if(section.open)collapsedSummaryGroups.delete(groupIndex);
   else collapsedSummaryGroups.add(groupIndex);
  });
  // Built-in details/summary provides accessible, keyboard-operable
  // disclosure and keeps every verified combat calculation unchanged.
  const heading=make('summary',{class:'stage-result-section-head'},[
   resultSymbol(groupIndex,group.symbol),
   make('strong',{text:en?group.en:group.ru})
  ]);
  guideLabel(heading.lastChild,'summary.group.'+groupIndex,
   group.ru,group.en,options);
  heading.append(make('span',{class:'stage-result-chevron','aria-hidden':'true',text:'⌄'}));
  // Update immediately on mouse or keyboard disclosure, before a live
  // calculator rerender can replace the native details node.
  heading.addEventListener('click',event=>{
   if(event.defaultPrevented)return;
   if(section.open)collapsedSummaryGroups.add(groupIndex);
   else collapsedSummaryGroups.delete(groupIndex);
  });
  const grid=make('div',{class:'stage-result-grid'});
  for(const result of group.rows){
   const text=result.display??(Number.isFinite(result.value)?
    format.format(result.value)+result.unit:'—');
   const tile=make('div',{class:'stage-result-tile'},[
    make('span',{text:en?result.en:result.ru}),
    make('strong',{text})
   ]);
   summaryResultIdentity.set(tile,JSON.stringify([groupIndex,result.ru,result.en]));
   guideLabel(tile.firstChild,'summary.'+summaryIndex++,result.ru,result.en,options);
   if(result.confidence==='legacy-model'){
    // Preserve editable D1 captions and numeric results; show source status.
    const notice=en?
     'Planning model. Final in-game accuracy and evasion are not independently verified.':
     'Предварительная модель расчёта. Итоговые точность и уклонение в игре отдельно не подтверждены.';
    tile.setAttribute('data-source-confidence','legacy-model');
    tile.setAttribute('title',notice);
    tile.lastChild.setAttribute('aria-label',text+' — '+notice);
   }
   grid.append(tile);
  }
  section.append(heading,grid);
  body.append(section);
 }
}
// Verified game terminology comes from the same OS catalog/Remaked-approved
// names displayed in Path and Wiki. Never derive skill names from translated
// English keywords, branch abbreviations or a guessed profession.
function gameSkillName(id,ru,en,terms={},english=false){
 const source=terms.skills?.[String(id)];
 // For an OS-known skill, an absent EN entry is *not* permission to
 // invent an English name. Keep the official RU identity instead.
 // This matters for the 16 current OS IDs with no EN skill string.
 if(english){
  const official=terms.englishSkills?.[String(id)]?.n;
  if(typeof official==='string'&&official.trim())return official;
  if(typeof source?.name==='string'&&source.name.trim())return source.name;
  return ru||en;
 }
 return source?.name||ru;
}
function gameBranchName(branch,terms={},english=false){
 return (english?terms.englishBranches?.[branch]:terms.branchLabels?.[branch])||
  (english?({benevolence:'Grace',hymn:'Hymn',blessing:'Blessing'})[branch]:
    ({benevolence:'Исцеление',hymn:'Песнопения',blessing:'Благословение'})[branch])||
   branch;
}
function gameClassName(id,ru,en,terms={},english=false){
 return (english?terms.englishClasses?.[id]?.n:terms.classes?.[id]?.name)||
  (english?en:ru);
}
// Number changes fired by native blur run before the next field/click receives
// focus. Keep that small synchronous update on the mounted Buffs controls.
let numericBuffCommit=null;
function bookHasPendingEditor(node){
 const selector='.wiki-inline-input,[data-owner-text-field],[contenteditable],.ui-content-edit-host';
 return Boolean(node&&(node.matches?.(selector)||node.querySelector?.(selector)||
  node.nextElementSibling?.classList?.contains('ui-content-edit-host')));
}
function patchBookText(node,value){
 if(!node||bookHasPendingEditor(node))return;
 if(typeof root.ownerDockPatchText==='function')root.ownerDockPatchText(node,value);
 else if(node.textContent!==value)node.textContent=value;
}
function patchBookAttribute(node,name,value){
 if(node.getAttribute(name)===value)return;
 if(value===null)node.removeAttribute(name);
 else if(typeof root.ownerDockPatchAttr==='function')root.ownerDockPatchAttr(node,name,value);
 else node.setAttribute(name,value);
}
function profileNumber(attrs,onChange){
 const input=make('input',{...attrs,'data-book-profile-number':''});
 const commit=()=>{
  const previous=numericBuffCommit;
  numericBuffCommit=input;
  try{onChange(input.value)}
  finally{
   numericBuffCommit=previous;
   // A rejected value does not invoke render. A successful update refreshes
   // defaultValue below, including class/source bounds applied by the app.
   if(input.isConnected&&input.value!==input.defaultValue){
    input.value=input.defaultValue;
    root.PandoraNonCredentialGuard?.sync(input);
   }
  }
 };
 input.addEventListener('change',commit);
 return {input,commit};
}
// Keep one native numeric field and route both steppers through the same
// change handler as a keyboard edit. Invalid and disabled values stay intact.
function profileField(label,input,commit,english,fieldName){
 const step=direction=>{
  const verb=direction>0?(english?'Increase':'Увеличить'):(english?'Decrease':'Уменьшить');
  // The number input already supports ArrowUp/ArrowDown. Keep Tab and
  // Shift+Tab moving between fields, skipping redundant pointer controls.
  return make('button',{type:'button',class:'chronicle-step',tabindex:-1,
   'aria-label':verb+' · '+fieldName,
   onclick:()=>{
    if(input.disabled||!input.isConnected)return;
    // In Yandex Browser the autofill guard locks idle numeric inputs.
    // Step from the committed value, never from an unsolicited autofill.
    if(input.readOnly)input.value=input.defaultValue;
    if(!input.validity.valid)return;
    const before=input.value;
    input.stepUp(direction);
    if(before!==input.value)commit();
   }},[direction===1?'+':'−']);
 };
 return make('div',{class:'chronicle-field'},[label,step(-1),step(1)]);
}
function refreshBuffProfile(current,fresh,{allControls=false,preserveDraft=false}={}){
 const pairs=attribute=>{
  const selector='['+attribute+']';
  const before=[...current.querySelectorAll(selector)],after=[...fresh.querySelectorAll(selector)];
  if(before.length!==after.length)return null;
  const key=node=>node.getAttribute(attribute==='data-book-profile-number'?
   'data-book-setting':attribute);
  const next=new Map(after.map(node=>[key(node),node]));
  if(next.size!==after.length||new Set(before.map(key)).size!==before.length||
   before.some(node=>!next.has(key(node))))return null;
  return before.map(node=>[node,next.get(key(node))]);
 };
 const fields=pairs('data-book-profile-number'),summaries=pairs('data-book-buff-summary'),
  ranges=pairs('data-book-profile-range'),unapplied=pairs('data-book-priest-unapplied'),
  allyUnapplied=pairs('data-book-ally-unapplied'),selfUnapplied=pairs('data-book-self-unapplied'),
  resistanceUnapplied=pairs('data-book-resistance-unapplied'),
  selfNotIncluded=pairs('data-book-self-not-included');
 const controls=allControls?pairs('data-book-setting'):[],
  reasons=allControls?pairs('data-book-buff-reason'):[];
 const count=current.querySelector('.stage-buff-overview>strong');
 const nextCount=fresh.querySelector('.stage-buff-overview>strong');
 // Validate every affected key before any patch. Ordinary mastery changes
 // alter availability and effects, not the current source-controlled row set.
 if(!fields||!summaries||!ranges||!unapplied||!allyUnapplied||!selfUnapplied||!resistanceUnapplied||!selfNotIncluded||!controls||!reasons||!count||!nextCount)return false;
 if(controls.some(([input,next])=>input.tagName!==next.tagName||input.type!==next.type||
  (input.tagName==='SELECT'&&(input.options.length!==next.options.length||
   [...input.options].some((option,i)=>option.value!==next.options[i].value||
    option.textContent!==next.options[i].textContent)))))return false;
 for(const [input,next] of fields){
  if(!(preserveDraft&&document.activeElement===input)&&input.value!==next.value){
   input.value=next.value;root.PandoraNonCredentialGuard?.sync(input);
  }
  if(input.defaultValue!==next.value)input.defaultValue=next.value;
  for(const name of ['min','max','step','aria-invalid','aria-describedby']){
   const value=next.getAttribute(name);
   patchBookAttribute(input,name,value);
  }
  if(input.disabled!==next.disabled)input.disabled=next.disabled;
 }
 for(const [input,next] of controls){
  if(input.disabled!==next.disabled)input.disabled=next.disabled;
  if(input.type==='checkbox'){
   if(input.checked!==next.checked)input.checked=next.checked;
  }else if(!input.hasAttribute('data-book-profile-number')&&
    !(preserveDraft&&document.activeElement===input)&&input.value!==next.value)
   input.value=next.value;
  patchBookAttribute(input,'aria-label',next.getAttribute('aria-label'));
  const row=input.closest('.stage-book-check'),nextRow=next.closest('.stage-book-check');
  if(row&&nextRow&&!bookHasPendingEditor(row)&&row.hidden!==nextRow.hidden)
   row.hidden=nextRow.hidden;
 }
 for(const [reason,next] of reasons){
  if(bookHasPendingEditor(reason))continue;
  const identity=node=>node.getAttribute('data-requirement-kind')||
   [...node.querySelectorAll('[data-guide-key]')].map(n=>n.getAttribute('data-guide-key')).join('|');
  const key=identity(reason),nextKey=identity(next);
  if(key&&key===nextKey){
   // Keep the authored fragments and their callbacks. Only the source
   // threshold and branch name can change within one requirement kind.
   for(const selector of ['.stage-buff-reason-value','.stage-buff-reason-source-branch']){
    const value=reason.querySelector(selector),nextValue=next.querySelector(selector);
    if(value&&nextValue)patchBookText(value,nextValue.textContent);
   }
  }else if(key!==nextKey||reason.textContent!==next.textContent)
   reason.replaceChildren(...next.childNodes);
  for(const name of ['class','data-requirement-kind'])
   patchBookAttribute(reason,name,next.getAttribute(name));
  if(reason.hidden!==next.hidden)reason.hidden=next.hidden;
 }
 for(const [range,next] of [...ranges,...unapplied,...allyUnapplied,...selfUnapplied,...resistanceUnapplied,...selfNotIncluded]){
  if(bookHasPendingEditor(range))continue;
  if(range.hidden!==next.hidden)range.hidden=next.hidden;
 }
 for(const [summary,next] of [...summaries,[count,nextCount]]){
  if(bookHasPendingEditor(summary))continue;
  patchBookText(summary,next.textContent);
  if(summary.hidden!==next.hidden)summary.hidden=next.hidden;
 }
 return true;
}
function buffsPage(body,options){
 const {buffs={},vitalsBuffs={},onBuff=()=>{},onVital=()=>{},honorTitles=[],
  availability={},combatSkillCards={},resistanceSkillChoices:providedResistanceSkillChoices=[],modifiers,gameTerms={},
  nextMagicConcentrationPreview=null,
  remakedBuffRows=[],skillIconForId=()=>null}=options;
 const english=document.documentElement?.lang==='en';
 const resistanceSelection=gameTerms.skills&&root.PandoraOSCalculator?.resistanceSkillSelection?.({
  skillCatalog:gameTerms.skills,selected:buffs.resistanceSkillIds});
 const resistanceSkillChoices=resistanceSelection?.rows||providedResistanceSkillChoices;
 // Count selected effects, never mastery input numbers or a disabled priest.
 const guildSelected=Number(buffs.guildLevel)>0;
 const retainedAllyIds=new Set([320006001,330005001,320001001,260006001,
  320004001,340003001,260010001,100055001,330004001,320002001]);
 const fixedPartyIds=new Set([100055001,330004001,320002001]);
 const selectedLegacy=id=>Array.isArray(buffs.remakedSkillIds)&&buffs.remakedSkillIds.includes(id)||
  id===330004001&&Array.isArray(buffs.resistanceSkillIds)&&buffs.resistanceSkillIds.includes(id);
 const retainedPriestIds=new Set([320012001,320007001,320008001,320003001,
  320011001,330051001,340001001,340004001]);
 const retainedAllyWithoutRows=[340003001,...fixedPartyIds].filter(id=>
  selectedLegacy(id)&&!remakedBuffRows.some(row=>row.id===id)).length;
 const retainedPriestWithoutRows=buffs.priestEnabled===true&&Array.isArray(buffs.remakedSkillIds)?
  buffs.remakedSkillIds.filter(id=>retainedPriestIds.has(id)&&
   ![320012001,320007001,320008001].includes(id)&&
   !remakedBuffRows.some(row=>row.id===id)).length:0;
 const guildLevelCount=Number(buffs.guildLevel)||0;
 const guildPassiveCount=guildSelected?1+(guildLevelCount>=2?2:0)+
  (guildLevelCount>=4?2:0)+(guildLevelCount>=6?2:0):0;
 const selected=value=>value===true||
  (typeof value==='number'&&value>0)||
  (typeof value==='string'&&value!==''&&value!=='0');
 const selectedResistanceIds=new Set((Array.isArray(buffs.resistanceSkillIds)?
  buffs.resistanceSkillIds:[])
  .filter(id=>id!==330004001&&resistanceSkillChoices.some(row=>row.id===id)));
 // Show every retained checkbox, including old multiple selections. Only
 // the unchanged reader's first available elemental choice has an effect.
 const selectedResistanceSkill=selectedResistanceIds.size?
  resistanceSkillChoices.find(s=>s.id!==330004001&&s.available!==false&&
   selectedResistanceIds.has(s.id))?.id??null:null;
 const selectedResistanceSkills=selectedResistanceIds.size;
 const configured=Object.entries(buffs).filter(([key,value])=>{
  if(key==='proelium'||key==='resistanceSkillIds'||key==='guildLevel')return false;
  // Caster profiles are hypothetical inputs, NEVER selected buffs. Their
  // mere presence in saved builds must not inflate the enhancement counter.
  if(['priestSpi','priestBlessing','priestHymn','priestBenevolence','priestExorcism','priestEnabled',
   'priestClass','allyPeaceSpi','allyPeaceHymn','allyNaturalLevel',
   'allyHealingSpi','allyHealingLevel','allyHealingMastery',
   'allyRegeneration','allyRestoration', // historical inert selections
   'honorCuriosity','proeliumPotency'].includes(key))return false;
  if(key.startsWith('priest')&&buffs.priestEnabled!==true)return false;
  if(guildSelected&&['guildLifeRecovery','guildManaRecovery',
    'guildPhysicalReduction','guildMagicReduction','guildExperience'].includes(key))
   return false;
  return selected(value);
 }).length+guildPassiveCount+Object.entries(vitalsBuffs).filter(([key,value])=>
  !(guildSelected&&['guildHp','guildMp'].includes(key))&&selected(value)).length+
  selectedResistanceSkills+remakedBuffRows.filter(row=>!row.existing&&
   (row.selected||(row.id===330004001&&
    buffs.resistanceSkillIds?.includes(330004001)))&&
   (row.available||row.scope==='self'||retainedAllyIds.has(row.id)||retainedPriestIds.has(row.id))&&
   (!retainedPriestIds.has(row.id)||buffs.priestEnabled===true)).length+
  retainedAllyWithoutRows+retainedPriestWithoutRows;
 const status=make('div',{class:'stage-buff-overview'},[
  make('span',{text:english?'Configured enhancements':'Выбранные усиления'}),
  make('strong',{text:String(configured)}),
  make('small',{text:english?'Saved with this character':'Сохраняются с этим героем'})
 ]);
 body.append(status);
 let sectionIndex=0;
 const section=(ru,en,stableId=null)=>{
  // Honor adds a second, separately editable phrase to the heading. The
  // primary author label must therefore be its own SPAN, not the parent
  // STRONG: editing the parent would swallow the nested term and fire both
  // handlers on a double-click.
  const caption=make('span',{class:'stage-book-buff-heading-copy',
   text:english?en:ru});
  const heading=make('strong',{},[caption]);
  const node=make('section',{class:'stage-book-buff-group'},[heading]);
  guideLabel(caption,stableId==='guild'?'buffs.guild':
   'buffs.section.'+(stableId||sectionIndex++),ru,en,options);
  body.append(node);
  return node;
 };
 const select=(parent,ru,en,key,levels,vital=false,compact=false)=>{
  const name=english?en:ru;
  const guildIcons={guildHp:600000001,guildMp:600000011,
   guildLifeRecovery:600000021,guildManaRecovery:600000031,
   guildPhysicalReduction:600000071,guildMagicReduction:600000081,
   guildExperience:600000061,
   guildHealing:600000211,guildAll:600000221,guildArouse:600000231};
  const guildIcon=guildIcons[key]?skillIconForId(guildIcons[key]):null;
  const field=make(compact?'div':'label',{class:'stage-book-field'+
   (compact?' stage-book-choice-only':'')+
   (guildIcon?' stage-guild-skill-field':'')},
   compact?[]:[make('span',{text:name})]);
  if(!compact)guideLabel(field.firstChild,'buffs.setting.'+key,
   ru,en,options);
  if(guildIcon)field.insertBefore(make('img',{src:guildIcon,alt:'',
   width:30,height:30,loading:'lazy',class:'stage-guild-skill-icon',
   style:'display:block;width:30px;height:30px;min-width:30px;max-width:30px;'+
    'min-height:30px;max-height:30px;object-fit:contain;align-self:center'}),field.firstChild);
  const entry=make('select',{'aria-label':name,'data-book-setting':key,
   onchange:event=>(vital?onVital:onBuff)(key,event.target.value)});
  const selected=(vital?vitalsBuffs:buffs)[key]??0;
  for(const [value,label] of levels)entry.append(make('option',{value,selected:String(selected)===String(value),text:label}));
  entry.value=String(selected);field.append(entry);parent.append(field);
 };
 const toggle=(parent,name,key,vital=false,allowed=true,skill=null)=>{
  const selected=key.startsWith('resistSkill:')?
   selectedResistanceIds.has(Number(key.slice('resistSkill:'.length))):
   key.startsWith('legacySkill:')?
    (Array.isArray(buffs.remakedSkillIds)&&buffs.remakedSkillIds.includes(Number(key.slice(12)))||
     (key==='legacySkill:330004001'&&buffs.resistanceSkillIds?.includes(330004001))):
    (vital?vitalsBuffs:buffs)[key]===true;
  // Availability controls applying or newly selecting an effect. Losing a
  // requirement must never hide or lock the choice saved with this hero.
  // Availability may cross a mastery threshold during native blur. Keep
  // the checkbox's row stable; owner reasons must never become LABEL text.
  const node=make(skill?(options.editable?'div':'label'):(allowed?'label':'div'),{class:'stage-book-check'+
   (skill?' stage-combat-buff':'')});
  const checkbox=make('input',{type:'checkbox','data-book-setting':key,
   ...(skill&&options.editable?{id:'stageBookSetting_'+key}:{}),
   checked:selected,disabled:!allowed&&!selected,
   onchange:event=>(vital?onVital:onBuff)(key,event.target.checked)});
  node.append(checkbox);
  if(skill?.icon){
   const img=make('img',{src:skill.icon,alt:'',loading:'lazy'});
   img.onerror=()=>img.remove();
   node.append(img);
  }
  // A real source-backed skill always wins over a hand-written toggle label.
  const displayName=skill?(english?(skill.nameEn||skill.name||bookText(name)):
    (skill.name||name)):bookText(name);
  // A disabled checkbox in a DIV needs the original source-skill name.
  if(!allowed)checkbox.setAttribute('aria-label',displayName);
  // The name of a source skill is game data. Never pass it through generic
  // UI caption matching, which could turn a future overlapping skill name
  // into an accidental editable Book label or change its translation.
  const info=skill?sourceText('span',options.editable?'':displayName,{class:'stage-combat-buff-copy'}):
   make('span',{class:'stage-combat-buff-copy',text:displayName});
  const sourceName=skill&&options.editable?
   sourceText('label',displayName,{for:checkbox.id}):info;
  if(sourceName!==info)info.append(sourceName);
  const description=english?skill?.descEn||skill?.desc:skill?.desc;
  const rich=skill?.id!=null&&root.PandoraSkillPreview?.attach(sourceName,skill.id);
  if(!rich&&typeof description==='string'&&description.trim())
   root.PandoraGuideTooltip?.attach(sourceName,description,{hoverDelay:650});
  // External-priest eligibility is a caster condition, not a profession
  // restriction of the recipient. Preserve the user's selected checkbox.
  if(skill&&!skill.externalPriest&&!skill.resistanceBuff){
   const reasonHost=make('div');
   if(!allowed){
   const source=buffStatusCopyRows.find(row=>row[0]===skill.reasonCopyKey);
   if(source){
    const [key,ru,en]=source;
    const reason=make('span',{class:'stage-buff-reason-copy',text:english?en:ru});
    reason.tabIndex=options.editable?0:-1;
    guideLabel(reason,'buffs.reason.'+key,ru,en,options);
    const small=make('small',{class:'stage-buff-reason'},[reason]);
    reasonHost.append(small);
   }else if(!renderBuffRequirement(reasonHost,skill.reasonParts,options))
    reasonHost.append(make('small',{text:(english?skill.reasonEn:skill.reason)||
     (english?'Unavailable to this hero':'Недоступно для героя')}));
   }
   const reason=reasonHost.firstChild||make('small');
   reason.setAttribute('data-book-buff-reason',key);reason.hidden=allowed;
   info.append(reason);
  }
  if(skill){
   const priestUnapplied=skill.externalPriest===true&&
    (!allowed||modifiers?.priestAvailability?.skills?.[skill.id]===false);
   const allyUnapplied=selected&&skill.allyProfileValid===false;
   const selfUnapplied=selected&&skill.selfBuff===true&&!allowed;
   const resistanceUnapplied=selected&&skill.resistanceBuff===true&&skill.resistanceApplied!==true;
   const profileUnapplied=priestUnapplied||allyUnapplied||selfUnapplied||resistanceUnapplied;
   info.append(make('small',{'data-book-buff-summary':key,
    text:profileUnapplied?'':skill.summary||'',hidden:profileUnapplied||!skill.summary}));
   if(skill.externalPriest||skill.allyProfileValid!==undefined||skill.selfBuff||skill.resistanceBuff){
    // Keep authorial copy separate from the calculated summary. After a
    // profile correction, numeric values must never inherit owner bindings.
    const reason=make('small',{
     [skill.externalPriest?'data-book-priest-unapplied':skill.selfBuff?
      'data-book-self-unapplied':skill.resistanceBuff?
      'data-book-resistance-unapplied':'data-book-ally-unapplied']:key,
     hidden:!profileUnapplied});
    if(skill.externalPriest)guideLabel(reason,'buffs.reason.priestProfileUnavailable',
     'Не применяется','Not applied',options);
    else if(skill.selfBuff)guideLabel(reason,'buffs.reason.selfUnavailable',
     'Не применяется','Not applied',options);
    else if(skill.resistanceBuff)guideLabel(reason,'buffs.reason.resistanceUnavailable',
     'Не применяется','Not applied',options);
    else guideLabel(reason,'buffs.reason.allyProfileUnavailable',
     'Не применяется','Not applied',options);
    if(options.editable){
     reason.tabIndex=0;
     reason.addEventListener('click',event=>{event.preventDefault();event.stopPropagation()});
    }
    info.append(reason);
   }
   // A selected legacy self skill may have a read-only source preview but
   // no contribution to character totals. Keep this distinction beside its
   // summary; external party effects have their own application contracts.
   // Mount the node for every legacy self row so context changes preserve
   // checkbox identity and any unfinished owner caption.
   if(skill.selfBuff&&typeof skill.pending==='boolean'){
    const status=make('small',{'data-book-self-not-included':key,
     hidden:!selected||!allowed||skill.pending!==true});
    guideLabel(status,'buffs.reason.selfNotIncluded',
     'Не учитывается в характеристиках','Not included in character stats',options);
    if(options.editable){
     status.tabIndex=0;
     status.addEventListener('click',event=>{event.preventDefault();event.stopPropagation()});
    }
    info.append(status);
   }
  }
  node.append(info);
  parent.append(node);
  return node;
 };
 const guildLevel=Number(buffs.guildLevel)||0;
 const guildPreview=root.PandoraOSCalculator?.guildPassiveAtLevel(guildLevel);
 const guildSource=root.PandoraGuildSkillSource||[];
 const sourceSkill=(i,rank)=>{
  const prior=guildSource[i]?.levels?.[Math.max(0,rank-1)];
  if(prior)return prior;
  // Later guild ranks exist in the loaded catalog even when an older
  // presentation list stops early. Display verified gameplay descriptions
  // without inventing their unlock level or a final combat calculation.
  const starts={1:600000001,2:600000011,3:600000021,4:600000031,
   5:600000071,6:600000081,7:600000061,8:610000211,9:610000221,10:610000231};
  const first=starts[i];
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(rank)||rank<1)return {};
  const id=first+rank-1,record=gameTerms.skills?.[String(id)];
  if(record?.id!==id)return {};
  const clean=value=>typeof value==='string'?value.replace(/<[^>]*>/g,' ').trim():'';
  const ru=clean(record.desc),en=clean(gameTerms.englishSkills?.[String(id)]?.d);
  return {ru,en:en||ru};
 };
 const guildRate=[0,2,4,6,9,12,15];
 const guildRatesBySkill={
  guildHp:[0,2,4,6,9,12,15],guildMp:[0,2,4,6,9,12,15],
  guildLifeRecovery:[0,5,8,11,15],guildManaRecovery:[0,5,8,11,15],
  guildPhysicalReduction:[0,3,6,10],guildMagicReduction:[0,3,6,10],
  guildExperience:[0,2,3,4,5,6,7,8,10],
  guildHealing:[0,10,20,30,40,50],guildAll:[0,1,2,3,4,5],
  guildArouse:[0,2,4,6,8,10]
 };
 const guildChoice=(parent,key,sourceIndex,firstSkillId,vital=false)=>{
  const source=guildSource[sourceIndex]||{},rates=guildRatesBySkill[key];
  const roman=['','I','II','III','IV','V','VI','VII','VIII'];
  const levels=rates.map((rate,rank)=>{
   if(!rank)return [0,bookText('Выключено')];
   const item=gameTerms.skills?.[String(firstSkillId+rank-1)];
   const official=english?gameTerms.englishSkills?.[String(item?.id)]?.n:item?.name;
   const title=official||((english?source.sourceNameEn:source.nameRu)||key)+' '+roman[rank];
   const meaning=key==='guildHp'?(english?'maximum HP':'максимум ОЗ'):
    key==='guildMp'?(english?'maximum MP':'максимум ОМ'):
    key==='guildLifeRecovery'||key==='guildManaRecovery'?
     (english?'recovery speed':'скорость восстановления'):
    key==='guildPhysicalReduction'?(english?'physical damage taken':'получаемый физический урон'):
    key==='guildMagicReduction'?(english?'magical damage taken':'получаемый магический урон'):
    key==='guildExperience'?(english?'monster EXP':'опыт за монстров'):
    key==='guildHealing'?(english?'HP/MP recovery speed':'скорость восстановления ОЗ/ОМ'):
    key==='guildAll'?(english?'all attributes':'все характеристики'):
     (english?'physical/magical attack':'физ./маг. атака');
   // The full official title/meaning is in the visible sibling label and
   // hover help; keep the selected option brief enough for a single row.
   return [rank,roman[rank]+' · '+
    (key.includes('Reduction')?'−':'+')+rate+
    (key==='guildAll'?'':'%')];
  });
  select(parent,source.nameRu||key,source.sourceNameEn||key,key,levels,vital);
  const input=parent.querySelector?.('[data-book-setting="'+key+'"]');
  if(!input)return;
  const rank=Number((vital?vitalsBuffs:buffs)[key]||0);
  const hint=sourceSkill(sourceIndex,Math.max(rank,1));
  const caption=parent.querySelector?.('[data-guide-key="buffs.setting.'+key+'"]');
  if(rank>0&&(english?hint.en:hint.ru))
   root.PandoraGuideTooltip?.attach(caption||input,english?hint.en:hint.ru,{hoverDelay:500});
  for(let n=1;n<input.options.length;n++){
   const desc=sourceSkill(sourceIndex,n);
   input.options[n].title=(english?desc.en:desc.ru)||'';
  }
 };

 const guild=section('Гильдия','Guild','guild');
 if(guild.dataset)guild.dataset.bookSection='guild';
 else guild.setAttribute?.('data-book-section','guild');
 select(guild,'Уровень гильдии','Guild level','guildLevel',
  Array.from({length:13},(_,i)=>[i,i===0?
   (english?'Manual guild buffs':'Ручной выбор усилений'):
   (english?'Guild Lv. ':'Гильдия Ур. ')+i]));
 const guildLevelInput=guild.querySelector?.('[data-book-setting="guildLevel"]');
 if(guildLevelInput){
  for(let i=1;i<=12;i++){
   const opt=guildLevelInput.options[i],hint=sourceSkill(0,i);
   if(opt)opt.title=english?hint.en||'':hint.ru||'';
  }
  if(guildLevel){
   const description=sourceSkill(0,guildLevel);
   root.PandoraGuideTooltip?.attach(guildLevelInput,
    (english?description.en:description.ru)||'',{hoverDelay:450});
  }
 }
 const passiveGroup=make('div',{class:'stage-guild-subsection stage-guild-passives'});
 const passiveTitle=make('strong',{text:english?'Passive guild enhancements':'Пассивные усиления гильдии'});
 passiveGroup.append(passiveTitle);
 guideLabel(passiveTitle,'buffs.guild.passiveHeading',
  'Пассивные усиления гильдии','Passive guild enhancements',options,
  'Усиливаются автоматически с повышением уровня гильдии.',
  'Automatically grow with the guild level.');
 guild.append(passiveGroup);
 const passiveSpecs=[
  {key:'guildHp',i:1,id:600000001,rank:guildPreview?.guildHp||0,rate:guildRate[guildPreview?.guildHp]||0},
  {key:'guildMp',i:2,id:600000011,rank:guildPreview?.guildMp||0,rate:guildRate[guildPreview?.guildMp]||0},
  {key:'guildLifeRecovery',i:3,id:600000021,rank:guildPreview?.guildLifeRecovery||0,rate:[0,5,8][guildPreview?.guildLifeRecovery]||0},
  {key:'guildManaRecovery',i:4,id:600000031,rank:guildPreview?.guildManaRecovery||0,rate:[0,5,8][guildPreview?.guildManaRecovery]||0},
  {key:'physicalReduction',i:5,id:600000071,
   rank:[0,3,6,10].indexOf(guildPreview?.physicalReduction||0),rate:guildPreview?.physicalReduction||0},
  {key:'magicReduction',i:6,id:600000081,
   rank:[0,3,6,10].indexOf(guildPreview?.magicReduction||0),rate:guildPreview?.magicReduction||0},
  {key:'experience',i:7,id:600000061,rank:Math.max(0,(guildPreview?.experience||0)-1),rate:guildPreview?.experience||0}
 ];
 if(!guildLevel){
  for(const [key,idx,id,vital] of [
   ['guildHp',1,600000001,true],['guildMp',2,600000011,true],
   ['guildLifeRecovery',3,600000021,false],
   ['guildManaRecovery',4,600000031,false],
   ['guildPhysicalReduction',5,600000071,false],
   ['guildMagicReduction',6,600000081,false],
   ['guildExperience',7,600000061,false]])
   guildChoice(passiveGroup,key,idx,id,vital);
 }else for(const spec of passiveSpecs){
  if(!spec.rank)continue;
  const source=guildSource[spec.i]||{},description=sourceSkill(spec.i,spec.rank);
  const line=make('div',{class:'stage-guild-passive-row',
   'data-guild-passive':spec.key});
  const id=spec.id+spec.rank-1;
  const sprite=skillIconForId(id)||skillIconForId(spec.id);
  if(sprite)line.append(make('img',{src:sprite,alt:'',width:30,height:30,
   loading:'lazy',class:'stage-guild-skill-icon',
   style:'display:block;width:30px;height:30px;min-width:30px;'+
    'max-width:30px;min-height:30px;max-height:30px;object-fit:contain'}));
  const record=gameTerms.skills?.[String(id)];
  const recordEn=gameTerms.englishSkills?.[String(id)]?.n;
  const suffix=['','I','II','III','IV','V','VI','VII','VIII'][spec.rank]||spec.rank;
  const title=(english?recordEn:record?.name)||
   ((english?source.sourceNameEn:source.nameRu)||spec.key)+' '+suffix;
  // Guild passive name and hover description come from the OS/Remaked
  // game catalog. They are not independent authorial D1/CAS copy: do not
  // expose synthetic buffs.guild.passive.* keys or tooltip-edit pencils.
  const name=sourceText('span',title,{class:'stage-guild-passive-name'});
  line.append(name,make('strong',{text:
   (spec.key==='physicalReduction'||spec.key==='magicReduction'?'−':'+')+
   spec.rate+'%'}));
  const originalDescription=english?description.en:description.ru;
  if(typeof originalDescription==='string'&&originalDescription.trim())
   root.PandoraGuideTooltip?.attach(name,originalDescription,{hoverDelay:650});
  passiveGroup.append(line);
 }

 const activeGroup=make('div',{class:'stage-guild-subsection stage-guild-actives'});
 const activeTitle=make('strong',{text:english?'Active guild enhancements':'Активные усиления гильдии'});
 activeGroup.append(activeTitle);
 guideLabel(activeTitle,'buffs.guild.activeHeading',
  'Активные усиления гильдии','Active guild enhancements',options,
  'Умения главы гильдии действуют на находящихся рядом союзников.',
  'The guild leader activates these skills for nearby allies.');
 guild.append(activeGroup);
 for(const [key,idx,id] of [
  ['guildHealing',8,600000211],['guildAll',9,600000221],
  ['guildArouse',10,600000231]])
  guildChoice(activeGroup,key,idx,id);

 const honor=section('Честь','Honor','honor');
 const honorTerm=make('span',{class:'stage-honor-term',text:english?'passive skill':'пассивное умение'});
 const honorHeading=honor.firstChild||honor.children?.[0];
 if(honorHeading)honorHeading.append(make('span',{text:' · '}),honorTerm);
 guideLabel(honorTerm,'buffs.honor',english?'passive skill':'пассивное умение',
  'passive skill',options);
 select(honor,'Пассивное умение за честь','Honor passive skill',
  'honorTitle',honorTitles.map(x=>[x.id,english?x.en:x.ru])
  .map(([id,fallback])=>[id,(id?
   (english?gameTerms.englishSkills?.[String(950000000+id)]?.n:
    gameTerms.skills?.[String(950000000+id)]?.name):null)||fallback]),
  false,true);
 const honorEffectLabels={
  allAttributes:['Все характеристики','All attributes'],
  healingSkills:['Эффективность лечащих умений','Healing skill potency'],
  attackPercent:['Физическая атака','Physical attack'],
  fireMagic:['Магический урон огнём','Fire magic damage'],
  fire:['Сопротивление огню','Fire resistance'],
  ice:['Сопротивление льду','Ice resistance'],
  burn:['Сопротивление ожогу','Burn resistance'],
  iceMagic:['Магический урон льдом','Ice magic damage'],
  castingResist:['Сопротивление прерыванию заклинаний','Cast interruption resistance'],
  freeze:['Сопротивление заморозке','Freeze resistance'],
  accuracy:['Точность','Accuracy'],lightningMagic:['Магия молний','Lightning magic'],
  lightning:['Сопротивление молниям','Lightning resistance'],
  knockdown:['Сопротивление падению','Knockdown resistance'],
  weaponPhysical:['Физический урон оружия','Physical weapon damage'],
  mountedRelease:['Характеристики верхом','Mounted attribute share'],
  incomingCriticalChance:['Шанс входящего критического удара','Incoming critical chance'],
  incomingCriticalDamage:['Критический урон по персонажу','Incoming critical damage'],
  light:['Сопротивление свету','Light resistance'],
  dark:['Сопротивление тьме','Dark resistance'],
  charm:['Сопротивление чарам','Charm resistance'],
  mentalState:['Сопротивление аномалиям духа','Mental status resistance'],
  magic:['Сопротивление магии','Magic resistance'],
  physicalState:['Сопротивление аномалиям тела','Physical status resistance'],
  potionRecovery:['Эффективность зелий','Potion efficiency'],
  defense:['Защита','Defense'],
  incomingPhysical:['Получаемый физический урон','Incoming physical damage'],
  dodge:['Уклонение','Evasion'],
  rangedDodge:['Уклонение от стрел','Ranged evasion'],
  frontAttack:['Урон при атаке спереди','Front attack damage']
 };
 const honorDescription=(item)=>{
  if(!item)return '';
  if(!item.id)return english?'No Honor bonus selected.':'Титул не выбран.';
  return Object.entries(item.effects||{}).map(([key,value])=>{
   const label=honorEffectLabels[key]?.[english?1:0]||key;
   return label+' '+(value>0?'+':'')+value+
    (['allAttributes','defense','accuracy','dodge'].includes(key)?'':'%');
  }).join(' · ');
 };
 const honorSelect=honor.querySelector?.('[data-book-setting="honorTitle"]');
 if(honorSelect){
  for(const entry of honorTitles){
   if(honorSelect.options?.[entry.id])
    honorSelect.options[entry.id].title=honorDescription(entry);
  }
  const current=honorTitles.find(item=>item.id===Number(buffs.honorTitle||0));
  const description=honorDescription(current);
  if(description){
   root.PandoraGuideTooltip?.attach(honorSelect,description,{hoverDelay:400});
   const hint=make('span',{class:'stage-honor-selected-hint',tabindex:0,
    'aria-label':description,text:'ⓘ'});
   root.PandoraGuideTooltip?.attach(hint,description,{hoverDelay:400});
   honorSelect.parentNode?.append(hint);
  }
 }
 // Source-gated informational magnitudes. These never activate a buff.
 const priestValues=modifiers?.priestCast||{};
 const inspiration=root.PandoraOSCalculator?.alliedInspirationPreview?.({
  skillCatalog:gameTerms.skills,classCatalog:gameTerms.classes||{}});
 const inspirationKnown=Number.isSafeInteger(inspiration?.castTimePercent)&&
  inspiration.castTimePercent>=1&&inspiration.castTimePercent<=100;
 const allyPreviews=root.PandoraOSCalculator?.alliedRecipientPreviews?.({
  skillCatalog:gameTerms.skills,classCatalog:gameTerms.classes||{},combat:modifiers?.combat})||{};
 const fixedPartySources=new Map([...fixedPartyIds].map(id=>[id,
  root.PandoraOSCalculator?.alliedBuffSource?.({id,
   skillCatalog:gameTerms.skills,classCatalog:gameTerms.classes||{}})]));
 // Match the strict model: only an absent field has a legacy default.
 // Null, strings and containers never become a valid hypothetical caster.
 const allyValue=(key,fallback)=>buffs[key]===undefined?fallback:buffs[key];
 const naturalRecovery=root.PandoraOSCalculator?.alliedNaturalRecoveryPreview?.({
  skillCatalog:gameTerms.skills,classCatalog:gameTerms.classes||{},
  casterLevel:allyValue('allyNaturalLevel',45)});
 const peaceSource=root.PandoraOSCalculator?.alliedBuffSource?.({
  id:340003001,skillCatalog:gameTerms.skills,classCatalog:gameTerms.classes||{}});
 const peaceful=root.PandoraOSCalculator?.alliedPeaceSongPreview?.({
  spi:allyValue('allyPeaceSpi',134),hymn:allyValue('allyPeaceHymn',30),
  skills:gameTerms.skills,classes:gameTerms.classes||{}});
 const allyProfileField=(parent,key,ru,en,min,max,fallback,extraClass='')=>{
  const raw=allyValue(key,fallback);
  const invalid=!Number.isSafeInteger(raw)||raw<min||raw>max;
  const rangeId='stageBookProfileRange_'+key;
  const label=make('label',{class:'stage-book-field'+extraClass},[
   make('span',{text:english?en:ru})]);
  const {input,commit}=profileNumber({type:'number',min,max,step:1,required:true,
   value:Number.isFinite(raw)?String(raw):'',
   'aria-invalid':invalid?'true':null,'aria-describedby':rangeId,
   'aria-label':english?en:ru,'data-book-setting':key,disabled:max<min},
   value=>onBuff(key,value));
  const caption=make('span');
  guideLabel(caption,'buffs.allyProfileRange','Допустимое значение:','Allowed value:',options);
  label.append(input,make('small',{id:rangeId,'data-book-profile-range':key,hidden:!invalid},[
   caption,' ',make('span',{'data-book-buff-summary':'profileRange:'+key,text:min+'–'+max})]));
  parent.append(profileField(label,input,commit,english,english?en:ru));
 };
 const restKnown=Number.isSafeInteger(allyPreviews.blessedRepose?.bonus);
 const priest=section('Усиления жреца','Priest buffs');
 if(priest.dataset)priest.dataset.bookSection='priest';
 else priest.setAttribute?.('data-book-section','priest');
 toggle(priest,english?'Use external priest':'Учитывать усиления другого жреца','priestEnabled');
 // "Жрец" is the current OS ENCHANTER class, NOT the earlier PRIEST
 // ("Священник"). The latter has different green branch caps.
 const priestSource=root.PandoraOSCalculator?.priestSourceAvailability?.({
  skillCatalog:gameTerms.skills,classCatalog:gameTerms.classes||{}});
 const priestCaps=priestSource?.classCaps||{};
 const priestCanLearn=id=>priestSource?.skills?.[id]===true;
 const selectedPriestIds=new Set([
  ...(Array.isArray(buffs.remakedSkillIds)?buffs.remakedSkillIds:[]),
  ...(buffs.priestGratia?[320007001]:[]),
  ...(buffs.priestLapisMedio?[320008001]:[]),
  ...(buffs.priestEncouragement?[320012001]:[])
 ]);
 const priestRequired=branch=>{
  let minimum=0;
  for(const id of selectedPriestIds){
   if(!priestCanLearn(id))continue;
   for(const req of priestSource.requirements[id]||[])
    if(req.branch===branch)minimum=Math.max(minimum,req.amount);
  }
  return minimum;
 };
 const priestFields=make('div',{class:'stage-priest-fields'});
 for(const [key,ru,en,branch] of [
  ['priestSpi','СД жреца','Priest SPR',null],
  ['priestBlessing','Благословение','Blessing mastery','blessing'],
  ['priestHymn','Песнопения','Hymn mastery','hymn']
 ]){
  // A learnability threshold (e.g. Exorcism 26) is checked by OS class
  // caps automatically; it does not enter the aura magnitude formula.
  const min=branch?priestRequired(branch):0;
  const max=branch&&priestSource?.valid?Number(priestCaps[branch]):500;
  // Match the calculator's missing-value fallback, without clamping a rank
  // restored from an old save. Only the user's commit may correct that rank.
  const raw=buffs[key]===undefined?0:buffs[key];
  const invalid=!Number.isSafeInteger(raw)||raw<min||raw>max;
  const rangeId='stageBookProfileRange_'+key;
  const label=make('label',{class:'stage-book-field'},[
   make('span',{text:english?en:ru})]);
  const {input,commit}=profileNumber({type:'number',min,max,step:1,required:true,
   value:Number.isFinite(raw)?String(raw):'','aria-invalid':invalid?'true':null,'aria-describedby':rangeId,
   'data-book-setting':key,'aria-label':english?en:ru,
   disabled:buffs.priestEnabled!==true||max<min},
   value=>onBuff(key,value));
  const rangeCaption=make('span');
  guideLabel(rangeCaption,'buffs.priestProfileRange',
   'Допустимое значение:','Allowed value:',options);
  const range=make('small',{id:rangeId,'data-book-profile-range':key,hidden:!invalid},[
   rangeCaption,' ',make('span',{'data-book-buff-summary':'profileRange:'+key,
    text:min+'–'+max})]);
  label.append(input,range);priestFields.append(profileField(label,input,commit,english,english?en:ru));
 }
 priest.append(priestFields);
 const skills=section('Личные умения','Self buffs','self');
 for(const [key,label,id] of [['combatLunge','Рывок',100051001],
  ['combatRage','Яростная атака',100052001],['combatDefender','Бастион (нужен щит)',100053001],
  ['combatConcentration','Сосредоточенность',100054001]]){
  // Keep both same-named source controls mounted through level/class changes.
  // Only an eligible or saved physical choice is visible beside the magic one.
  const source=gameTerms.skills?.[String(id)],card=combatSkillCards[key]||{
   id,name:source?.name||'#'+id,
   nameEn:gameTerms.englishSkills?.[String(id)]?.n||source?.name||'#'+id,
   reasonCopyKey:'supportUnavailable'};
  const row=toggle(skills,label,key,false,availability[key]===true,{...card,selfBuff:true});
  row.hidden=key==='combatConcentration'&&
   Boolean(nextMagicConcentrationPreview||buffs.nextMagicConcentration===true)&&
   availability[key]!==true&&buffs[key]!==true;
 }
 {
  const spell=gameTerms.skills?.['410000101'];
  const row=toggle(skills,'Сосредоточенность','nextMagicConcentration',false,Boolean(nextMagicConcentrationPreview),{
   id:410000101,name:spell?.name||'#410000101',selfBuff:true,
   nameEn:gameTerms.englishSkills?.['410000101']?.n||spell?.name||'#410000101',
   desc:spell?.desc,descEn:gameTerms.englishSkills?.['410000101']?.d||spell?.desc,
   icon:skillIconForId(410000101),
   reasonCopyKey:'supportUnavailable',
   summary:!nextMagicConcentrationPreview?null:english?'Next spell: +'+nextMagicConcentrationPreview.damageRate+
    '% damage · penetration +30 (fire, cold, lightning)':
    'Следующая атака: +'+nextMagicConcentrationPreview.damageRate+
    '% урона · пробитие +30 (огонь, холод, молния)'
  });
  row.hidden=!nextMagicConcentrationPreview&&buffs.nextMagicConcentration!==true;
 }
 const party=section('Усиления от союзников','Ally buffs','party');
 const lifeSign=remakedBuffRows.find(row=>row.id===320005001);
 toggle(party,'Знак жизни','lifeSign',true,true,lifeSign?{
  id:320005001,name:lifeSign.name,nameEn:lifeSign.nameEn,
  desc:lifeSign.description,
  descEn:gameTerms.englishSkills?.['320005001']?.d||lifeSign.description,
  icon:skillIconForId(320005001),
  summary:english?'Maximum HP +250 and +15%':'Максимум ОЗ +250 и +15%'
 }:null);
 for(const [id,key,required] of [
  [320012001,'priestEncouragement',61],
  [320007001,'priestGratia',8],
  [320008001,'priestLapisMedio',12]]){
  const row=remakedBuffRows.find(item=>item.id===id);
  const canonical=gameTerms.skills?.[String(id)],
   officialName=row?.name||canonical?.name||'#'+id,
   officialEnglish=row?.nameEn||
    gameTerms.englishSkills?.[String(id)]?.n||officialName;
  const benefit=id===320007001?'gratia':id===320008001?'lapisMedio':'encouragement';
  const amount=priestValues?.[benefit];
  const summary=Number.isFinite(amount)?(
   id===320012001?
    (english?'STR +':'СИЛ +')+amount+' · '+
    (english?'AGI +':'ПРВ +')+amount+' · '+
    (english?'INT +':'ИНТ +')+amount:
   (id===320007001?(english?'Attack speed +':'Скорость атаки +'):
    (english?'Defense +':'Защита +'))+amount
  ):null;
  toggle(priest,english?officialEnglish:officialName,key,false,
   buffs.priestEnabled===true&&priestCanLearn(id),
   {id,name:officialName,nameEn:officialEnglish,
    icon:skillIconForId(id),desc:row?.description,
    descEn:gameTerms.englishSkills?.[String(id)]?.d||row?.description,
    externalPriest:true,
    summary});
 }
 for(const [key,id,effect] of [
  ['combatWarCry',320001001,'warCry'],
  ['combatWindAssist',260006001,'windAssist'],
  ['combatWindBlessing',320004001,'windBlessing']
 ]){
  const skill=combatSkillCards[key]||{},record=gameTerms.skills?.[String(id)],
   official=gameTerms.englishSkills?.[String(id)];
  const name=record?.name||skill.name||'#'+id,nameEn=official?.n||skill.nameEn||name;
  const source=root.PandoraOSCalculator?.alliedBuffSource?.({id,
   skillCatalog:gameTerms.skills,classCatalog:gameTerms.classes||{}});
  const preview=source?allyPreviews[effect]:null;
  const category=effect==='warCry'?(english?' attack':' атаки'):
   effect==='windAssist'?(english?' evasion':' уклонения'):
    (english?' movement-speed index':' к скорости передвижения');
  const summary=preview?
   (preview.bonus>0?'+':'')+preview.bonus+category+
    (Number.isFinite(preview.base)?
     (english?' (base ':' (база ')+preview.base+')':''):null;
  toggle(party,name,key,false,availability[key]===true&&Boolean(source),{
   ...skill,id,name,nameEn,desc:record?.desc||skill.desc,
   descEn:official?.d||skill.descEn,summary,allyProfileValid:Boolean(preview)});
 }
 // These OS skills are not in the older Remaked Set.Buff toggles.
 // They are separate recipient effects, never the hero's trained skills.
 const windGust=root.PandoraOSCalculator?.alliedFreeWindPreview?.({
  skillCatalog:gameTerms.skills,classCatalog:gameTerms.classes||{}});
 const wild=gameTerms.skills?.['260010001'];
 const wildEn=gameTerms.englishSkills?.['260010001'];
 const wildName=wild?.name||'#260010001';
 toggle(party,wildName,'combatFreeWind',false,
  Boolean(windGust),{
   id:260010001,name:wildName,nameEn:wildEn?.n||wildName,
   desc:wild?.desc,descEn:wildEn?.d,icon:skillIconForId(260010001),
   reasonCopyKey:'supportUnavailable',allyProfileValid:Boolean(windGust),
   summary:windGust?(english?'Movement-speed index +':'Скорость передвижения +')+
    windGust.bonus+(windGust.endsOnMapChange?(english?' · ends on map change':
     ' · исчезает при смене карты'):''):null
  });
 if(buffs.combatFreeWind===true&&buffs.combatWindBlessing===true)
  party.append(make('small',{class:'stage-attribute-note',text:english?
   'Free Wind and Wind Blessing: bonuses are shown separately.':
   '«Вольный ветер» и «Благословение ветра»: прибавки показаны отдельно.'}));
 // One source-controlled setting per Remaked enhancement. The entries
 // already represented by Life Sign, priest and elemental resistance tools
 // deliberately stay in their original sections, without duplicate inputs.
 const readableBuffEffects={
  213702001:['Модель изменения интервала выстрела из арбалета.','Models changes to crossbow firing interval.'],
  213605001:['Повышает атаку, точность и дальность стрельбы. Во время действия нельзя двигаться.',
    'Increases attack, accuracy and firing range; movement is disabled.'],
  260002001:['Модель изменения скорости передвижения.','Models changes in movement speed.'],
  220001001:['Добавляет яд к атакам оружием. Сила эффекта зависит от мастерства.',
    'Adds poison aura damage to weapon attacks, scaling with mastery.'],
  430051001:['Добавляет урон тьмой к оружию, но наносит урон владельцу при атаках.',
    'Adds dark aura damage to attacks but also damages the wielder.'],
  168052001:['Уклонение −50%. Улучшает защиту от критических ударов.',
    'Evasion −50%; provides protection against critical hits.'],
  320002001:['Модель ускорения восстановления ОМ союзников.',
    'Models faster MP recovery for allies.'],
  320006001:['Модель изменения времени применения умений.',
    'Models changes in skill cast time.'],
  330005001:['Восстанавливает ОМ союзнику. Количество зависит от уровня применяющего союзника.',
    'Restores MP to an ally. The amount scales with the caster’s level.'],
  340003001:['Защищает союзника от слабых попаданий. Сила зависит от СД и Песнопения союзного Клирика.',
    'Protects an ally from small hits. Potency scales with allied Cleric SPR and Hymn.'],
  320003001:['Уменьшает получаемый группой урон. Сила зависит от Благословения жреца.',
    'Reduces damage taken by the party, scaling with priest Blessing.'],
  330051001:['Добавляет святую ауру оружию союзника. Сила зависит от СД жреца.',
    'Adds holy damage aura to an ally’s weapon, scaling with priest SPR.'],
  320011001:['Усиливает существующую ауру оружия (физические атаки с аурой) и урон стихийных заклинаний. Не прибавляет отдельный показатель общего АТК.',
    'Boosts an existing weapon aura (aura-assisted physical hits) and elemental spell damage. Does not add a separate general ATK bonus.'],
  340001001:['Повышает точность и уклонение ближайших союзников.',
    'Raises accuracy and evasion for nearby allies.'],
  340004001:['Повышает магическую атаку союзников и сокращает перезарядку умений.',
    'Increases allies’ magical damage and reduces skill cooldown.'],
  142051001:['Шанс критического удара +10%.','Critical hit chance +10%.'],
  260005001:['Уклонение +10.','Evasion +10.'],
  260008001:['Улучшает уклонение; эффект прекращается после полученного урона.',
    'Raises evasion; the effect ends after incoming hits.'],
  100055001:['Модель точности союзников с отдельными плоскими и процентными прибавками.',
    'Models allied accuracy with separate flat and percentage bonuses.']
 };
 // One shared source model for Buffs and Skill Effects avoids misleading
 // old fixed "+10" text on skills that now scale with trained mastery/AGI.
 const selfModelRows=(()=>{
  const rows=root.PandoraOSCalculator?.scalingSkillPreview?.({
   skillCatalog:gameTerms.skills,jobKey:options.heroJobKey,
   level:options.heroLevel,branchMasteries:options.heroMasteries,
   branchCaps:options.heroBranchCaps,weaponKind:options.heroWeaponKind,
   hasShield:options.heroHasShield,stats:modifiers?.stats,
   combat:modifiers?.combat});
  return [...(rows?.offense||[]),...(rows?.defense||[])];
 })();
 // Cross-module source path: the Buffs page must display exactly the
 // coefficient admitted by the same OS guard that applies the buff.
 // Never display frozen +100/+30 when a game source changes.
 const selfSourceNotes=new Map([260008001,260002001,213702001].map(id=>[
  id,root.PandoraRemakedBuffs?.selfBuffSourcePreview?.({
   id,skills:gameTerms.skills,jobKey:options.heroJobKey,
   level:options.heroLevel,weapon:{kind:options.heroWeaponKind},
   branchMasteries:options.heroMasteries,
   branchCaps:options.heroBranchCaps,stats:modifiers?.stats
  })||null
 ]));
 const buffEffectText=id=>{
  if(id===100058001){
   // Reuse the complete three-effect proof used by Skill Effects. A valid
   // revised coefficient may flow through; a changed penalty or ending
   // must not fall back to an old numeric claim from a description.
   const skill=selfModelRows.find(row=>row.id===id&&row.available);
   const model=skill?.coefficientModels?.find(row=>row.ep==='EP_DAMAGERATE_SCALE');
   if(model&&Number.isSafeInteger(model.amount))
    return (english?model.labelEn:model.labelRu)+' '+
     (model.amount>=0?'+':'')+model.amount+model.unit+
     (english?' · incoming damage +100%; ends after an attack':
      ' · получаемый урон +100%; прекращается после удара');
   return english?'No effect amount calculated for this build.':
    'Для этого билда величина эффекта не рассчитана.';
  }
  if([260008001,260002001,213702001].includes(id)){
   const proof=selfSourceNotes.get(id),amount=proof?.amount;
   if(Number.isSafeInteger(amount)){
    const label={
     260008001:english?'Evasion':'Уклонение',
     260002001:english?'Movement coefficient':'Коэффициент передвижения',
     213702001:english?'Attack-interval coefficient':'Коэффициент интервала атаки'
    }[id];
    return label+' '+(amount>=0?'+':'')+amount+
     (english?' (model)':' (модель)');
   }
   return english?'Coefficient not calculated for this build.':
    'Коэффициент для этого билда не рассчитан.';
  }
  if(id===142051001||id===260005001){
   const skill=selfModelRows.find(row=>row.id===id&&row.available);
   const model=skill?.coefficientModels?.[0];
   if(model&&Number.isSafeInteger(model.amount))
    return (id===142051001?(english?'Critical chance +':'Шанс крита +'):(english?'Evasion +':'Уклонение +'))+model.amount;
   return english?'No effect amount calculated for this build.':
    'Для этого билда величина эффекта не рассчитана.';
  }
  if(id===320006001)return inspirationKnown?
   (english?'Cast time: ':'Время применения: ')+inspiration.castTimePercent+
    (english?'% of normal (model)':'% обычного (модель)'):
   (english?'No cast speed calculated for this build.':
    'Скорость применения для этого билда не рассчитана.');
  if(id===330005001)return naturalRecovery?
   (english?'MP +':'ОМ +')+naturalRecovery.mpPerPulse+
    (english?' every 2 sec · ally level ':' каждые 2 сек. · уровень союзника ')+
    naturalRecovery.casterLevel:
   (english?'No MP recovery amount calculated for this build.':
    'Восстановление ОМ для этого билда не рассчитано.');
  return readableBuffEffects[id]?.[english?1:0]||'';
 };
 // A direct Hero Book render may not receive the higher-level Remaked
 // choices array (e.g. previews, editor tests). Recover external priest
 // skills and saved fixed party choices by their official OS IDs.
 const ownIds=new Set(remakedBuffRows.map(row=>row.id));
 const additionalPriestRows=[
  320003001,320011001,330051001,340001001,340003001,340004001,
  ...[...fixedPartyIds].filter(selectedLegacy)
 ].filter(id=>!ownIds.has(id)).map(id=>{
  const source=gameTerms.skills?.[String(id)];
  if(!source||source.id!==id||source.learnable!==true){
   if((!retainedAllyIds.has(id)&&!retainedPriestIds.has(id))||!selectedLegacy(id))return null;
   return {id,name:'',nameEn:gameTerms.englishSkills?.[String(id)]?.n,
    available:false,existing:false,counted:false,scope:'party'};
  }
  return {id,name:source.name,
   nameEn:gameTerms.englishSkills?.[String(id)]?.n||source.name,
   description:source.desc||'',available:true,existing:false,
   counted:fixedPartyIds.has(id)&&Boolean(fixedPartySources.get(id)),
   scope:'party',reason:'',reasonEn:''};
 }).filter(Boolean);
 for(const row of [...remakedBuffRows,...additionalPriestRows]){
  const retainedSelection=(row.scope==='self'||retainedAllyIds.has(row.id)||retainedPriestIds.has(row.id))&&
   selectedLegacy(row.id);
  if(row.existing||!row.name&&!retainedSelection)continue;
  // A removed source record must not trap a saved selection. Its identifier
  // remains honest when no official name is available in this snapshot.
  const name=row.name||'#'+row.id,nameEn=row.nameEn||name;
  // Blessing- and Hymn-dependent spells are received from another priest.
  // A fixed party effect without caster-attribute scaling remains with allies.
  const externalPriestSkill=[320003001,320011001,330051001,
   340001001,340004001].includes(row.id);
  const target=externalPriestSkill?priest:row.scope==='party'?party:skills;
  const description=english?gameTerms.englishSkills?.[String(row.id)]?.d:row.description;
  const priestReady=!externalPriestSkill||(
   buffs.priestEnabled===true&&priestCanLearn(row.id));
  const fixedPartyReady=!fixedPartyIds.has(row.id)||Boolean(fixedPartySources.get(row.id));
  toggle(target,english?nameEn:name,'legacySkill:'+row.id,false,
   row.available&&priestReady&&fixedPartyReady&&(row.id!==340003001||Boolean(peaceSource)),{
    name,
    id:row.id,nameEn,icon:skillIconForId(row.id),
    desc:row.description,descEn:description||row.description,
    reason:row.reason,reasonEn:row.reasonEn,
    ...(row.id===340003001&&!peaceSource||!fixedPartyReady?
     {reasonCopyKey:'supportUnavailable'}:{}),
    externalPriest:externalPriestSkill,selfBuff:row.scope==='self',
    allyProfileValid:fixedPartyIds.has(row.id)?row.available&&fixedPartyReady:
     row.id===330005001?row.available&&Boolean(naturalRecovery):
     row.id===320006001?row.available&&inspirationKnown:
     row.id===340003001?row.available&&Boolean(peaceSource)&&Boolean(peaceful):undefined,
    pending:!row.counted,
    summary:row.counted?({
     100055001:allyPreviews.massConcentration?
      (english?'Accuracy +':'Точность +')+
       allyPreviews.massConcentration.bonus+
       (english?' (base ':' (база ')+allyPreviews.massConcentration.base+')':
      null,
     320002001:restKnown&&allyPreviews.blessedRepose?
      (english?'MP recovery-speed index +':'Скорость восстановления ОМ +')+
       allyPreviews.blessedRepose.bonus:null,
     330004001:allyPreviews.divineBlessing?
      (english?'Magic resistance +':'Сопротивление магии +')+
       allyPreviews.divineBlessing.bonus:null,
     142051001:buffEffectText(142051001),
     260005001:buffEffectText(260005001),
     260008001:buffEffectText(260008001),
     260002001:buffEffectText(260002001),
     213702001:buffEffectText(213702001)
    }[row.id]):
     // Game-client description is useful even where current OS stacking is
     // not confirmed. Never present historical previews as final damage.
     (()=>{
      if(row.id===340003001&&!peaceSource)return null;
      const basic=buffEffectText(row.id)||description||row.description||
       '';
      const value=row.id===340001001?priestValues.minstrel:
       row.id===340004001?priestValues.sage:
       row.id===320003001?priestValues.groupBarrier:
       row.id===330051001?priestValues.holyWeapon:
       row.id===340003001?
        (selectedPriestIds.has(340003001)?peaceful?.value:null):null;
      if(Number.isFinite(value)){
       if(row.id===340001001)return (english?'Accuracy +':'Точность +')+value+
        (english?' · Evasion +':' · Уклонение +')+value;
       if(row.id===340004001){
        const delta=priestValues.sageCooldownDelta;
        return (english?'Elemental damage +':'Стихийный урон +')+value+'%'+
         (Number.isFinite(delta)?
          (english?' · Cooldown index ':' · Показатель отката ')+delta+
           (english?' pp (estimate)':' п.п. (расчёт)'):
          (english?' · Cooldown effect not calculated':' · Откат не рассчитан'));
       }
       if(row.id===320003001)return (english?'Incoming physical/magic damage ':'Получаемый физ./маг. урон ')+value+'%';
       if(row.id===330051001){
        const stacked=buffs.remakedSkillIds?.includes(320011001)&&
         Number.isFinite(priestValues.holyEnhanced);
        return stacked?(english?'Holy weapon aura +':'Святая аура оружия +')+
         priestValues.holyEnhanced+(english?' (with Enhance Enchantment)':
          ' (с Чарами усиления)'):
         (english?'Holy weapon aura +':'Святая аура оружия +')+value;
       }
       if(row.id===340003001)return (english?'Protected-hit threshold: ':
        'Порог защищённого удара: ')+value;
      }
      if(row.id===340003001)return english?
       'Select this allied buff to calculate protection with Cleric SPR and Hymn.':
       'Выберите усиление: сила защиты рассчитывается по СД и Песнопениям союзного Клирика.';
      if(row.id===320011001&&Number.isFinite(priestValues.enchantAuraRate)&&
       Number.isFinite(priestValues.enchantAuraFlat)){
       // The Holy total is already shown under Bless Weapon, never duplicate it.
       return (english?'Aura +':'Аура +')+priestValues.enchantAuraFlat+
        ' · '+(english?'Aura scaling +':'Усиление ауры +')+
        priestValues.enchantAuraRate+'% · '+
        (english?'Elemental spell bonus +':'Бонус стихийной магии +')+
        priestValues.enchantElementRate+'%';
      }
      if(row.id===320011001)return english?
       'Depends on priest SPR and Blessing.':
       'Зависит от СД и Благословения жреца.';
      return basic;
     })()});
  // An ally's Natural Recovery is affected by THAT caster's level, not by
  // the recipient's level/mastery and not by an invented skill-point budget.
  if(row.id===330005001&&Array.isArray(buffs.remakedSkillIds)&&
   buffs.remakedSkillIds.includes(330005001)){
   allyProfileField(party,'allyNaturalLevel','Уровень союзника','Ally level',20,55,45,
    ' stage-ally-natural-level');
  }
  if(row.id===340003001&&selectedPriestIds.has(340003001)){
   const caster=make('div',{class:'stage-priest-fields stage-ally-peace-fields'});
   // Keep saved numeric fields editable during a source outage. Learning
   // requirements and class caps may be shown only after source validation.
   const minHymn=peaceSource?.minimumHymn??0,maxHymn=peaceSource?.maximumHymn??500;
   if(peaceSource)caster.append(make('small',{class:'stage-attribute-note stage-ally-peace-note'},[
    make('span',{text:english?'Ally: Cleric · Healing':'Союзник: Клирик · Исцеление'}),
    ' ',make('strong',{text:String(peaceSource.requiredHealing)}),' ',
    make('span',{text:english?'required (automatic)':'необходимо (учитывается автоматически)'})
   ]));
   for(const [key,ru,en,min,max,defaultValue] of [
    ['allyPeaceSpi','СД союзника','Ally SPR',0,500,134],
    ['allyPeaceHymn','Песнопения союзника','Ally Hymn',minHymn,maxHymn,30]
   ]){
    allyProfileField(caster,key,ru,en,min,max,defaultValue);
   }
   party.append(caster);
  }
 }
 // A sibling of Ally Buffs using the exact same section and toggle
 // components; no nested accordion or separate resistance-only style.
 const elementalSkills=resistanceSkillChoices.filter(s=>s.id!==330004001);
 if(elementalSkills.length){
  const group=section('Усиления сопротивлений стихиям',
   'Elemental resistance buffs','elemental');
  group.append(make('p',{class:'stage-attribute-note',text:english?
   'These spells target an enemy. Here you preview their signed effects on your hero as the target. Only one spell can be active at a time. Selecting another replaces the previous one.':
   'Эти умения направлены на противника. Здесь можно увидеть, как они изменят сопротивления вашего героя, если он окажется целью. Одновременно действует только одно умение, выбор нового заменяет предыдущие.'}));
  const ru={fire:'Огонь',ice:'Лёд',lightning:'Молния',poison:'Яд',
   charm:'Чары',light:'Свет',dark:'Тьма',magic:'Магия'};
  const en={fire:'Fire',ice:'Ice',lightning:'Lightning',poison:'Poison',
   charm:'Charm',light:'Light',dark:'Dark',magic:'Magic'};
  for(const skill of elementalSkills){
   const effect=Object.entries(skill.effects).map(([type,value])=>
    (english?(en[type]||type):(ru[type]||type))+' '+(value>0?'+':'')+value).join(' · ');
   const game=gameTerms.skills?.[String(skill.id)];
   const translated=gameTerms.englishSkills?.[String(skill.id)];
   toggle(group,skill.name,'resistSkill:'+skill.id,false,skill.available!==false,{
    id:skill.id,name:skill.name,
    nameEn:translated?.n||skill.nameEn||skill.name,
    icon:skillIconForId(skill.id),desc:game?.desc,
    descEn:translated?.d||game?.desc,summary:effect,
    resistanceBuff:true,resistanceApplied:skill.id===selectedResistanceSkill
   });
  }
 }


}

// Use the same exact OS icon resolution as Path, Wiki and combat Buffs.
// Never infer artwork from a translated display label.
function gameSkillBadge(id,ru,en,terms,english,skillIconForId,onSkill=null){
 const interactive=typeof onSkill==='function';
 const skillName=gameSkillName(id,ru,en,terms,english);
 const label=make(interactive?'button':'span',{
  class:'stage-effect-skill-label'+(interactive?' stage-effect-skill-link':''),
  ...(interactive?{type:'button',
   'data-book-source-aria':'skillEncyclopediaPrefix',
   'data-book-source-name':skillName,
   'aria-label':(english?'Encyclopedia: ':'Энциклопедия: ')+skillName,
   onclick:()=>onSkill(id)}:{})});
 const source=skillIconForId?.(id);
 if(source){
  // Hard-limit intrinsic OS sprites even if an optional CSS file fails to load.
  const picture=make('img',{src:source,alt:'',loading:'lazy',
   width:26,height:26,class:'stage-effect-skill-icon',
   style:'display:block;width:26px;height:26px;min-width:26px;max-width:26px;'+
    'min-height:26px;max-height:26px;flex:0 0 26px;object-fit:contain'});
  picture.onerror=()=>{
   // When an original sprite fails, use only the known original-client
   // question mark, not unrelated artwork from another skill.
   if(picture.dataset.fallback==='1'){picture.remove();return}
   picture.dataset.fallback='1';picture.src='assets/skills/icons/skill_unknown.webp';
  };
  label.append(picture);
 }
 label.append(sourceText('span',skillName));
 root.PandoraSkillPreview?.attach(label,id);
 return label;
}
// Mirrors Remaked SkillView: individual skill outcomes, never the selected
// buff toggles or the 43 main result values.
function skillEffectsPage(body,{modifiers=null,gameTerms={},skillIconForId=()=>null,
 remakedBuffRows=[],availability={},combatSkillCards={},
 heroJobKey=null,heroLevel=1,heroMasteries={},heroBranchCaps={},
 heroWeaponKind='BARE_HAND',heroHasShield=false,
 onItem=()=>{},onSkill=null,editable=false,onTextEdit=null,overrides={}}={}){
 const en=document.documentElement?.lang==='en';
 const editorial={editable,onTextEdit,overrides};
 const gates=root.PandoraBookSkillThresholds;
 const healingNumber=new Intl.NumberFormat(en?'en-US':'ru-RU',
  {maximumFractionDigits:2});
 const skillMore=(kind,id)=>{
  const detail=make('details',{class:'stage-skill-gate-help stage-skill-more',
   'data-book-skill-more':kind+':'+String(id)});
  const summary=make('summary');
  const caption=make('span',{class:'stage-skill-more-copy',text:'Подробнее'});
  summary.append(caption);detail.append(summary);
  const locale=root.PandoraUILocale;
  const ownerKey=locale?.fieldKey?.(locale?.bookFieldKey?.('Подробнее'));
  // Reuse the globally seeded Book caption rather than duplicating D1.
  if(ownerKey){
   guideLabel(caption,ownerKey,'Подробнее','More details',editorial);
   if(editable&&typeof onTextEdit==='function')caption.tabIndex=0;
  }
  return detail;
 };
 const healingActionCopy=new Map(bookHealingActionCopyRows.map(row=>[row[0],row]));
 const healingCaption=key=>{
  const row=healingActionCopy.get(key);
  if(!row)throw Error('Unreviewed Healing action caption: '+key);
  const node=make('span',{class:'stage-heal-editorial',text:en?row[2]:row[1]});
  guideLabel(node,'effects.healing.'+key,row[1],row[2],editorial);
  if(editable&&typeof onTextEdit==='function')node.tabIndex=0;
  return node;
 };
 const scalingActionCopy=new Map(bookScalingActionCopyRows.map(row=>[row[0],row]));
 const scalingCaption=key=>{
  const row=scalingActionCopy.get(key);
  if(!row)throw Error('Unreviewed skill scaling authorial caption: '+key);
  const node=make('span',{class:'stage-scaling-editorial',text:en?row[2]:row[1]});
  guideLabel(node,'effects.scaling.'+key,row[1],row[2],editorial);
  if(editable&&typeof onTextEdit==='function')node.tabIndex=0;
  return node;
 };
 // Every source-calculated number/percent lives outside the owner CAS key.
 const healingValue=(value,kind)=>make('span',{
  class:'stage-heal-computed',...(kind?{'data-heal-value':kind}:{}),
  text:String(value)
 });
 const showBaseManaBudget=(node,action)=>{
  const budget=gates?.baseManaBudget?.({maxMana:modifiers?.mp,
   baseCost:action?.mana});
  if(!budget)return;
  const parts=[
   healingCaption('budgetLead'),' ',
   healingValue(budget.maxMana,'mana-pool'),' ',
   healingCaption('budgetUpTo'),' ',
   healingValue(budget.casts,'mana-casts'),' ',
   healingCaption('budgetCasts'),' ('
  ];
  if(en)parts.push(
   healingValue(budget.remainder,'mana-remaining'),' MP ',
   healingCaption('budgetLeft'),').'
  );
  else parts.push(
   healingCaption('budgetLeft'),' ',
   healingValue(budget.remainder,'mana-remaining'),' ОМ).'
  );
  node.append(make('small',{class:'stage-heal-mana-budget'},parts));
  const next=gates?.nextManaUse?.({maxMana:budget.maxMana,
   baseCost:budget.baseCost});
  if(next?.missing>0)node.append(make('small',{
   class:'stage-heal-mana-next'},[
   healingCaption('nextManaLead'),' ',
   healingValue('+'+healingNumber.format(next.missing),'mana-needed'),' ',
   healingCaption('nextManaTail')
  ]));
 };
 const skillAction=id=>root.PandoraOSCalculator?.healingActionPreview?.({
  skillCatalog:gameTerms.skills,skillId:id,combat:modifiers?.combat});
 const appendActionEffects=(node,action)=>{
  if(!action)return;
  if(action.castModel?.inspiration&&action.cast>0)
   node.append(make('small',{class:'stage-heal-cast-preview'},[
    healingCaption('inspirationLead'),' ',
    healingValue(healingNumber.format(action.castModel.seconds),'cast-seconds'),' ',
    healingCaption('inspirationTail')
   ]));
  if(Number.isFinite(action.manaRemainingIndex)&&
   action.manaRemainingIndex!==100)
   node.append(make('small',{class:'stage-attribute-note'},[
    healingCaption('manaCostLead'),' ',
    healingValue(healingNumber.format(action.manaRemainingIndex)+'%','mana-percent'),' ',
    healingCaption('manaCostTail')
   ]));
  if(Number.isFinite(action.cooldownIndex)&&action.cooldownIndex!==100)
   node.append(make('small',{class:'stage-attribute-note'},[
    healingCaption('cooldownLead'),' ',
    healingValue(healingNumber.format(action.cooldownIndex)+'%','cooldown-percent'),' ',
    healingCaption('cooldownTail')
   ]));
 };
 const appendHealingBreakdown=(node,row,pulse)=>{
  const parts=row?.breakdown;
  if(!parts||![parts.flat,parts.statPart,parts.levelPart,
   parts.masteryPart].every(Number.isFinite))return;
  // The exact source formula, source-derived stats and result values
  // remain immutable. Only human narration uses existing D1/CAS labels.
  // No second disclosure is nested inside this skill's More details.
  if(row.kind==='mp'&&row.id===330005001){
   node.append(make('small',{class:'stage-heal-breakdown'},[
    healingCaption('mpCalcLead'),' ',
    healingValue(heroLevel,'mp-level'),' × ',
    healingValue('10%','mp-coefficient'),', ',
    healingCaption('mpCalcRounding'),' ',
    healingValue(row.amount,'mp-result'),en?' MP ':' ОМ ',
    healingCaption('periodEvery'),' ',
    healingValue(2,'mp-period-seconds'),' ',
    healingCaption('periodSeconds')
   ]));
   return;
  }
  const stat=en?(parts.stat==='spi'?'SPR':'INT'):
   (parts.stat==='spi'?'СД':'ИНТ');
  const elements=[
   healingCaption('healingCalcLead'),' ',
   healingCaption('healingCalcBase'),' ',
   healingValue(healingNumber.format(parts.flat),'breakdown-base'),' + ',
   healingCaption('healingCalcStat'),' ',
   make('span',{class:'stage-heal-source-stat',text:stat}),' ',
   healingValue(healingNumber.format(parts.statPart),'breakdown-stat'),' + ',
   healingCaption('healingCalcLevel'),' ',
   healingValue(healingNumber.format(parts.levelPart),'breakdown-level'),' + ',
   healingCaption('healingCalcMastery'),' ',
   healingValue(healingNumber.format(parts.masteryPart),'breakdown-mastery'),
   ' · '
  ];
  if(pulse)elements.push(
   healingCaption('healingCalcPulse'),' ',
   healingValue(row.amount,'breakdown-result'),' ',
   healingCaption('periodEvery'),' ',
   healingValue(2,'breakdown-period-seconds'),' ',
   healingCaption('periodSeconds')
  );
  else elements.push(
   healingCaption('healingCalcPercentLead'),' ',
   healingValue(healingNumber.format(parts.healingPercent)+'%','breakdown-percent'),' ',
   healingCaption('healingCalcPercentTail')
  );
  node.append(make('small',{class:'stage-heal-breakdown'},elements));
 };
 const appendHealingMilestones=(node,row,periodic)=>{
  if(row.nextMastery&&Number.isSafeInteger(row.nextMastery.rank)){
   const mastery=row.nextMastery;
   node.append(make('small',{class:'stage-heal-mastery-next'},[
    healingCaption('nextMasteryLead'),' ',
    healingValue(mastery.rank,'mastery-rank'),' (',
    healingCaption('nextRemaining'),...(en?[]:[' ']),
    healingValue(mastery.remaining,'mastery-remaining'),'): ',
    healingValue('+'+mastery.gain,'mastery-gain'),en?' HP':' ОЗ'
   ]));
  }
  const next=row.nextAttribute;
  if(next&&Number.isSafeInteger(next.value)){
   const stat=en?(periodic?'SPR':'INT'):(periodic?'СД':'ИНТ');
   const statText=()=>make('span',{class:'stage-heal-source-stat',text:stat});
   const line=en?[
    healingCaption('attributeLead'),' ',healingCaption('attributeOutcome'),' ',
    healingValue('+'+next.gain,'attribute-gain'),' HP ',
    healingCaption('attributeAt'),' ',statText(),' ',
    healingValue(next.value,'attribute-value'),' (+',
    healingValue(next.remaining,'attribute-remaining'),' ',statText(),')'
   ]:[
    healingCaption('attributeLead'),' ',statText(),': ',
    healingCaption('attributeAt'),' ',
    healingValue(next.value,'attribute-value'),' (',
    healingCaption('nextRemaining'),' ',
    healingValue(next.remaining,'attribute-remaining'),') ',
    healingCaption('attributeOutcome'),' ',
    healingValue('+'+next.gain,'attribute-gain'),' ОЗ'
   ];
   node.append(make('small',{class:'stage-heal-mastery-next'},line));
  }
  if(row.nextLevel&&Number.isSafeInteger(row.nextLevel.value)){
   const next=row.nextLevel;
   const pulse=periodic||row.kind==='hp'||row.kind==='mp';
   const unit=en?(row.kind==='mp'?'MP':'HP'):(row.kind==='mp'?'ОМ':'ОЗ');
   const mode=healingCaption(pulse?'nextLevelPulse':'nextLevelCast');
   const line=[healingCaption('nextLevelLead')];
   if(en)line.push(
    ' ',healingValue('+'+next.gain,'level-gain'),' '+unit+' ',
    mode,' ',healingCaption('nextLevelAt'),' ',
    healingValue(next.value,'level-value'),' (',
    healingCaption('nextRemaining'),
    healingValue(next.remaining,'level-remaining'),' ',
    healingCaption('nextLevelUnit'),')'
   );
   else line.push(
    ' ',mode,': ',healingValue('+'+next.gain,'level-gain'),
    ' '+unit+' ',healingCaption('nextLevelAt'),' ',
    healingValue(next.value,'level-value'),' (',
    healingCaption('nextRemaining'),' ',
    healingValue(next.remaining,'level-remaining'),' ',
    healingCaption('nextLevelUnit'),')'
   );
   node.append(make('small',{class:'stage-heal-mastery-next'},line));
  }
 };
 const spells=(modifiers?.healingSpells?.rows||[]).filter(row=>row?.available===true);
 const periodic=(modifiers?.periodicRecovery?.rows||[]).filter(row=>row?.available===true);
 // Only the CURRENT hero's learnable healing spells, not hypothetical ally casts.
 const directIds=new Set(spells.map(row=>row.skillId));
 const periodicHeals=periodic.filter(row=>row.kind==='hp'&&!directIds.has(row.id));
 const healingRows=[...spells,...periodicHeals];
 if(healingRows.length){
  const group=make('section',{class:'stage-attribute-row stage-healing-spells'});
  group.append(make('strong',{text:en?'Healing skills':'Лечащие умения'}));
  for(const row of healingRows){
   if(!Number.isFinite(row?.amount))continue;
   const sourceId=row.skillId||(Number.isInteger(row.id)?row.id:
    ({firstAid:310001001,heal:310004001,healingAura:310021001,
      sanctuary:310023001,restoration:310022001})[row.id]);
   if(!Number.isSafeInteger(sourceId))continue;
   const pulse=row.kind==='hp'||sourceId===310002001||sourceId===310022001;
   const amount=String(row.amount)+(pulse?
    (en?' HP every 2 sec':' ОЗ каждые 2 сек.'):
    (en?' HP':' ОЗ'));
   const gameSkill=gameTerms.skills?.[String(sourceId)];
   const action=skillAction(sourceId);
   const preview=make('div',{class:'stage-heal-row',
    'data-healing-skill-id':String(sourceId)},[
    gameSkillBadge(sourceId,row.name,row.nameEn,gameTerms,en,skillIconForId,onSkill),
    make('strong',{text:amount})
   ]);
   const more=skillMore('healing',sourceId);
   appendActionEffects(more,action);
   showBaseManaBudget(more,action);
   // Combined capacity is defined only for direct, verified own heals.
   // A periodic 2-second pulse cannot be multiplied by a made-up duration.
   const totalHeal=!pulse?gates?.directHealingBudget?.({
    row,action,maxMana:modifiers?.mp}):null;
   if(totalHeal)more.append(make('small',{
    class:'stage-heal-total-capacity'},[
    healingCaption('totalLead'),' ',
    healingValue(healingNumber.format(totalHeal.total),'healing-total'),' ',
    healingCaption('totalPerTarget'),' ',
    healingValue(totalHeal.casts,'healing-casts'),' ',
    healingCaption('totalCasts'),' (',
    healingValue(totalHeal.amount,'healing-amount'),' × ',
    healingValue(totalHeal.casts,'healing-expression-casts'),')'
   ]));
   appendHealingMilestones(more,row,pulse);
   appendHealingBreakdown(more,row,pulse);
   if(more.childElementCount>1)preview.append(more);
   group.append(preview);
  }
  body.append(group);
 }
 // MP recovery is distinct from HP healing; Remaked MPsec and current OS agree on a modeled 2-second pulse.
 const manaPulses=periodic.filter(row=>row.kind==='mp');
 if(manaPulses.length){
  const details=make('details',{class:'stage-attribute-row stage-periodic-recovery'});
  details.append(make('summary',{text:en?'Skill MP recovery':'Восстановление ОМ умениями'}));
  for(const entry of manaPulses){
   if(!Number.isFinite(entry?.amount))continue;
   const preview=make('div',{class:'stage-periodic-row'},[
    gameSkillBadge(entry.id,entry.name,null,gameTerms,en,skillIconForId,onSkill),
    make('strong',{text:String(entry.amount)+' '+(en?'MP every 2 sec':'ОМ каждые 2 сек.')})
   ]);
   const more=skillMore('mp',entry.id);
   const action=skillAction(entry.id);
   if(action){
    appendActionEffects(more,action);
    showBaseManaBudget(more,action);
   }
   appendHealingMilestones(more,entry,true);
   appendHealingBreakdown(more,entry,true);
   if(more.childElementCount>1)preview.append(more);
   details.append(preview);
  }
  body.append(details);
 }
 // Skill Effects shows the theoretical effect of a CAST, independently
 // of whether the player enabled that skill in the Buffs chapter.
 // Fixed legacy buffs remain in Buffs; audited OS movement parameters are shown separately.
 const rows=root.PandoraOSCalculator?.scalingSkillPreview?.({
  skillCatalog:gameTerms.skills,jobKey:heroJobKey,level:heroLevel,
  branchMasteries:heroMasteries,branchCaps:heroBranchCaps,
  branchLabels:gameTerms.branchLabels,englishBranches:gameTerms.englishBranches,
  weaponKind:heroWeaponKind,hasShield:heroHasShield,
  stats:modifiers?.stats,combat:modifiers?.combat
 })||{offense:[],defense:[]};
 for(const [groupName,captionRu,captionEn,sectionClass,rowClass] of [
  ['offense','Атакующие умения','Offensive skills',
   'stage-attacking-skills','stage-offense-skill-row'],
  ['defense','Защитные умения','Defensive skills',
   'stage-defensive-skills','stage-defense-skill-row'],
  ['movement','Умения скорости передвижения',
   'Movement speed skills',
   'stage-movement-skills','stage-defense-skill-row'],
  ['utility','Контроль и ресурсы',
   'Control & resources',
   'stage-utility-skills','stage-defense-skill-row']
 ]){
  // Only effects calculable for this hero remain here. Static source
  // coefficients and enemy-target descriptors live in the Encyclopedia.
  const baseSkills=rows[groupName]||[];
  const skills=baseSkills.filter(skill=>
   skill.available===true&&!skill.hostile&&!skill.recipient&&
   (Number.isFinite(skill.amount)||
    (skill.coefficientModels||[]).some(part=>
     Number.isSafeInteger(part?.amount)&&
     part.confidence==='coefficient-model'&&
     (part?.roundingParts?.method==='floor-components'||
      part.ep==='EP_ONHIT_DAMAGE_SCALE'))));
  if(!skills.length)continue;
  const section=make('section',{class:'stage-attribute-row stage-healing-spells '+sectionClass});
  section.append(make('strong',{text:en?captionEn:captionRu}));
  for(const skill of skills){
   const source=gameTerms.englishSkills?.[String(skill.id)];
   const modelParts=[...(skill.coefficientModels||[]),
    ...(skill.sourceParameters||[])].filter(part=>
    Number.isSafeInteger(part?.amount)&&
    ['coefficient-model','source-parameter'].includes(part.confidence));
   // A computed coefficient is a useful result, not a placeholder dash.
   // Keep the label (strike/spell strength) so it is never mistaken
   // for final target damage or added to persistent hero ATK.
   const singlePart=!Number.isFinite(skill.amount)&&modelParts.length===1?
    modelParts[0]:null;
   const amount=Number.isFinite(skill.amount)?
    (skill.amount>0?'+':'')+String(skill.amount)+
     (en?skill.unit.replace(' защиты',' DEF').replace(' уклонения',' evasion')
      .replace(' АТК',' ATK').replace(' точности и уклонения',' accuracy & evasion')
      .replace(' урона светом',' holy damage').replace(' урона тьмой',' dark damage')
      .replace(' к СИЛ, ПРВ и ИНТ',' STR, AGI and INT')
      .replace(' инд.',' idx').replace(' сопротивления',' resistance')
      .replace(' урона',' damage'):skill.unit):
    singlePart?
     (en?singlePart.labelEn:singlePart.labelRu)+' '+
      (singlePart.amount>0?'+':'')+singlePart.amount+singlePart.unit:null;
   const detail=en?(skill.detailEn||source?.d||skill.description):
    (skill.detailRu||skill.description);
   const preview=make('div',{class:'stage-heal-row '+rowClass+
    (!skill.available?' stage-book-unavailable':'')},[
    gameSkillBadge(skill.id,skill.name,source?.n||skill.name,
     gameTerms,en,skillIconForId,onSkill),
    ...(amount!==null?[make('strong',{class:singlePart?
     'stage-skill-primary-coefficient':'',text:amount})]:[])
   ]);
   const more=skillMore('scaling-'+groupName,skill.id);
   // General skill descriptions are available via its tooltip and Wiki.
   if(modelParts.length&&!Number.isFinite(skill.amount)){
    // A single source-checked result is already the main line;
    // show secondary text only when the skill has MULTIPLE effects.
    if(!singlePart){
     const parts=modelParts.map(part=>
      (en?part.labelEn:part.labelRu)+' '+
      (part.amount>0?'+':'')+part.amount+part.unit).join(' · ');
     preview.append(make('small',{class:'stage-skill-os-coefficient-model'},[
      scalingCaption('effectsLead'),' ',
      make('span',{class:'stage-scaling-source-effects',text:parts})
     ]));
    }
    for(const part of modelParts){
     const p=part.roundingParts;
     if(p?.method!=='floor-components')continue;
     more.append(make('small',{class:'stage-skill-os-coefficient-model'},[
      scalingCaption('calculationLead'),' ',
      healingValue(p.base,'scaling-base'),' + ',
      make('span',{class:'stage-scaling-source-stat',text:en?'INT':'ИНТ'}),' ',
      healingValue(p.int,'scaling-int'),' + ',
      scalingCaption('calculationMastery'),' ',
      healingValue(p.mastery,'scaling-mastery'),' = ',
      healingValue(part.amount,'scaling-total')
     ]));
    }
   }
   // One next-step hint inside the existing disclosure, never a new panel.
   if(skill.nextStat?.stat==='int'&&
    Number.isSafeInteger(skill.nextStat.value)&&
    Number.isSafeInteger(skill.nextStat.remaining)){
    const next=skill.nextStat;
    const stat=en?'INT':'ИНТ';
    const sourceStat=()=>make('span',{class:'stage-scaling-source-stat',text:stat});
    more.append(make('small',{class:'stage-skill-coefficient-next'},[
     scalingCaption('nextIntLead'),' ',
     make('span',{class:'stage-skill-coefficient-uncertainty',
      text:en?'(model)':'(модель)'}),' ',
     healingValue('+'+next.gain,'scaling-next-int-gain'),' ',
     scalingCaption('nextIntAt'),' ',sourceStat(),' ',
     healingValue(next.value,'scaling-next-int-value'),' (',
     scalingCaption('nextIntRemaining'),...(en?[]:[' ']),
     healingValue(next.remaining,'scaling-next-int-remaining'),' ',
     sourceStat(),')'
    ]));
   }
   if(skill.nextMastery&&Number.isSafeInteger(skill.nextMastery.value)&&
    Number.isSafeInteger(skill.nextMastery.remaining)){
    const next=skill.nextMastery;
    const branch=gameBranchName(next.branch,gameTerms,en);
    // Next steps are increases of a hypothetical source coefficient, not proven damage percentages.
    const bonus='+1';
    const phrase=next.effect==='strike'?'nextMasteryStrike':'nextMasterySpell';
    more.append(make('small',{class:'stage-skill-coefficient-next'},[
     scalingCaption('nextMasteryLead'),' ',
     scalingCaption(phrase),' ',
     ...(['strike','spell'].includes(next.effect)?[make('span',{class:'stage-skill-coefficient-uncertainty',
      text:en?'(model)':'(модель)'})]:[]),' ',
     healingValue(bonus,'scaling-mastery-gain'),' ',
     scalingCaption('nextMasteryAt'),' ',
     ...(en?[]:['«']),
     make('span',{class:'stage-scaling-source-branch',text:branch}),
     ...(en?[]:['»']),' ',
     healingValue(next.value,'scaling-mastery-target'),' (',
     scalingCaption('nextMasteryRemaining'),...(en?[]:[' ']),
     healingValue(next.remaining,'scaling-mastery-remaining'),')'
    ]));
   }
   const action=gates?.sourceAction?.({
    skillCatalog:gameTerms.skills,skillId:skill.id,
    jobKey:heroJobKey,level:heroLevel,available:skill.available,
    branchCaps:heroBranchCaps,branchMasteries:heroMasteries
   });
   if(action){
    more.classList.add('stage-skill-action-meta');
    more.setAttribute('data-skill-action-id',String(skill.id));
    // Static action data is shown on this skill's Wiki page, not here.
    const inspired=gates?.inspiredCastTime?.({
     action,castTime:modifiers?.combat?.castTime
    });
    if(inspired)more.append(make('small',{
     class:'stage-heal-cast-preview'},[
     scalingCaption('inspiredLead'),' ',
     healingValue(healingNumber.format(inspired.seconds),'scaling-inspired-seconds'),' ',
     scalingCaption('inspiredBefore'),' ',
     healingValue(healingNumber.format(inspired.baseSeconds),'scaling-base-seconds'),' ',
     scalingCaption('inspiredAfter')
    ]));
   }
   // The same full-MP/base-cost calculation already used by healing:
   // show how many casts the CURRENT hero can afford, in this disclosure.
   // Zero-cost skills and unavailable actions remain untouched.
   showBaseManaBudget(more,action);
   if(more.childElementCount>1)preview.append(more);
   section.append(preview);
  }
  body.append(section);
 }
  // The Book is a calculator for the current hero, not a skill encyclopedia.
  // All source-only mechanics, multi-step chains, recipes, materials,
  // class-unavailable spells and descriptive abilities belong to Wiki → Skills.
  // These verified OS models remain in the calculator for the source audit.
  if(!body.querySelector('.stage-healing-spells, .stage-periodic-recovery,'+
   '.stage-attacking-skills, .stage-defensive-skills,'+
   '.stage-movement-skills, .stage-utility-skills'))
   body.append(make('p',{class:'stage-attribute-note',text:en?
    'No calculated skill effects for this build. Skill descriptions and requirements are in Encyclopedia → Skills.':
    'У текущего билда нет рассчитанных эффектов умений. Описания и требования смотри в Энциклопедии → Навыки.'}));

}
// Remaked uses three DISTINCT source matrices: Set.Status (43 totals),
// Set.ATK (extra offense) and Set.RES (recovery and specific defenses).
// Never copy a Set.Status number into Set.ATK/Set.RES display just to fill space.
function chapterNumber(key,ru,en,value,unit='',allowZero=false){
 if(!Number.isFinite(value)||(!allowZero&&value===0))return null;
 return {key,ru,en,value,unit};
}
const elementTerms=Object.freeze({
 fire:['Огонь','Fire'],ice:['Лёд','Ice'],lightning:['Молния','Lightning'],
 poison:['Яд','Poison'],charm:['Чары','Charm'],light:['Свет','Light'],
 dark:['Тьма','Dark'],magic:['Магия','Magic']
});
function attackChapterGroups(calc){
 if(!calc)return[];
 const groups=[
  {key:'weapon',ru:'Урон оружия и дальность',en:'Weapon damage and range',rows:[]},
  {key:'aura',ru:'Аура оружия',en:'Weapon aura damage',rows:[]},
  {key:'magic',ru:'Стихийная магия',en:'Elemental magic',rows:[]},
  {key:'conditions',ru:'Наложение состояний',en:'Inflicting status effects',rows:[]}
 ];
 const put=(g,key,ru,en,value,unit='',zero=false)=>{
  const row=chapterNumber(key,ru,en,value,unit,zero);
  if(row)groups[g].rows.push(row);
 };
 const combat=calc.combat||{},range=calc.attackRange||{};
 // Original equipped weapon W is not the separate mastery/title damage bonus.
 // Show the real base physical weapon attack, not misleading '1' for a sword.
 if(combat.attack?.unarmed===false)
  put(0,'weaponBase','Базовая физическая атака оружия',
   'Base physical weapon attack',combat.attack.weaponDamage,'',true);
 const racial=combat.racialWeapon;
 if(racial?.matchesCategory===true&&
  typeof racial.ru==='string'&&typeof racial.en==='string'&&
  Number.isSafeInteger(racial.id)){
  put(0,'racialWeaponFlat:'+racial.id,racial.ru+' · урон (ед.)',
   racial.en+' · damage (flat)',racial.flat);
  const numericRate=Number.isFinite(combat.attack?.racialBonus)?
   combat.attack.racialBonus-racial.flat:null;
  put(0,'racialWeaponRate:'+racial.id,
   racial.ru+' · прибавка от '+racial.percent+'%',
   racial.en+' · bonus from '+racial.percent+'%',
   numericRate,'',true);
 }
 // Weapon base and its bonuses must be distinct lines.
 put(0,'equippedWeaponRange','Дальность атаки надетого оружия',
  'Equipped weapon attack range',range.baseRanged??range.baseMelee);
 put(0,'racialRange','Зоркость · дальность стрельбы',
  'Eagle Eye · shooting range',range.racialRanged);
 if(Array.isArray(range.entries))range.entries.forEach((entry,i)=>{
  if(!entry||!['general','bow'].includes(entry.kind)||
   typeof entry.source!=='string'||!entry.source.trim())return;
  put(0,'gearRange:'+i,
   (entry.kind==='bow'?'Дальность стрельбы':'Дальность атаки')+' · '+entry.source,
   (entry.kind==='bow'?'Bow range':'Attack range')+' · '+entry.source,entry.amount);
 });
 put(0,'totalMeleeRange','Дальность атаки ближнего боя · всего',
  'Melee attack range · total',range.totalMelee);
 put(0,'totalRangedRange','Дальность атаки дальнего боя · всего',
  'Ranged attack range · total',range.totalRanged);
 const enchant=calc.priestApplied?.priestEnchantment;
 if(Number.isFinite(enchant?.magicRate))
  put(2,'priestEnchantElement','Чары усиления · урон стихийных заклинаний',
   'Enhance Enchantment · elemental spell damage',enchant.magicRate,'%');
 const song=calc.combat?.priestSong;
 if(Number(song?.sageElementDamage)>0)
  put(2,'priestSageElement','Песнь чар · стихийный урон',
   'Sage Song · elemental damage',song.sageElementDamage,'%');
 // A source-derived cooldown index delta, NOT confirmed cooldown seconds.
 if(Number(song?.sageCooldownDelta)<0)
  put(2,'priestSageCooldown','Песнь чар · снижение показателя отката (расчёт)',
   'Sage Song · cooldown index reduction (estimate)',song.sageCooldownDelta,' п.п.');
 const aura=calc.auraDamage?.elements||{};
 for(const [key,entry]of Object.entries(aura)){
  const term=elementTerms[key];if(!term)continue;
  put(1,'aura:'+key,'Урон ауры · '+term[0],'Aura damage · '+term[1],
   entry?.known);
 }
 // This source channel includes intrinsic gear and its active refinement.
 // Staff base percentages may already contribute to MATK; show the source
 // separately without adding it to MATK, gem, Honor or fire-only bonuses.
 put(2,'magicEquipment','Магическая атака · экипировка',
  'Magic attack · equipment',combat.spellDamageEquipmentRate,'%');
 // The gem, title, and source-verified fire refinement are DIFFERENT
 // components. Their server stacking is not established: never sum them.
 for(const [key,amount]of Object.entries(calc.elementalMagic||{})){
  const term=elementTerms[key];if(!term)continue;
  put(2,'magicHonor:'+key,'Магия '+term[0].toLowerCase()+' · титул',
   term[1]+' magic · title',amount,'%');
 }
 for(const [key,amount]of Object.entries(calc.gemstones?.magic||{})){
  const term=elementTerms[key];if(!term)continue;
  put(2,'magicGem:'+key,'Магия '+term[0].toLowerCase()+' · самоцвет',
   term[1]+' magic · gem',amount,'%');
 }
 for(const entry of calc.elementalRefinement?.entries||[]){
  if(entry?.element!=='fire')continue;
  if(entry.itemId===1862)put(2,'magicRefinement:1862:'+entry.grade,
   'Кинжал огня зноя +'+entry.grade+' · магия огня',
   'Dagger of Scorching Heat +'+entry.grade+' · fire magic',entry.rate,'%');
  if(entry.itemId===13034)put(2,'magicRefinement:13034:'+entry.grade,
   'Рунные штаны +'+entry.grade+' · магия огня',
   'Runic Pants +'+entry.grade+' · fire magic',entry.rate,'%');
 }
 for(const [key,amount]of Object.entries(calc.gemstones?.status||{})){
  const term=elementTerms[key];if(!term)continue;
  put(3,'statusChance:'+key,'Наложение · '+term[0],
   'Infliction · '+term[1],amount,'%');
 }
 put(3,'debuffDuration','Длительность накладываемых ослаблений',
  'Outgoing debuff duration',combat.secondary?.outgoingDebuffDuration,'%');
 put(3,'debuffSuccess','Шанс наложить ослабление',
  'Debuff application chance',combat.secondary?.debuffSuccess,'%');
 put(3,'racialAccuracy','Подавление гнева · эффект точности',
  'Anger Suppression · accuracy effect',combat.racialRate?.accuracy,'%');

 return groups.filter(g=>g.rows.length);
}
function defenseChapterGroups(calc){
 if(!calc)return[];
 const groups=[
  {key:'recovery',ru:'Пассивное восстановление',
   en:'Passive recovery',rows:[]},
  {key:'status',ru:'Сопротивления отдельным состояниям',
   en:'Individual status resistances',rows:[]},
  {key:'special',ru:'Дополнительная защита',
   en:'Additional defensive effects',rows:[]}
 ];
 const put=(g,key,ru,en,value,unit='',zero=false)=>{
  const row=chapterNumber(key,ru,en,value,unit,zero);
  if(row)groups[g].rows.push(row);
 };
 const a=calc.recoveryAmount,r=calc.regeneration;
 put(0,'hpRecoveryAmount','Восстановление ОЗ','HP recovery amount',a?.hp?.known,'',true);
 put(0,'mpRecoveryAmount','Восстановление ОМ','MP recovery amount',a?.mp?.known,'',true);
 put(0,'hpRecoverySpeed','Скорость восстановления ОЗ',
  'HP recovery speed',r?.hp?.total,' инд.',true);
 put(0,'mpRecoverySpeed','Скорость восстановления ОМ',
  'MP recovery speed',r?.mp?.total,' инд.',true);
 // Expose the independent ally component without counting it twice:
 // mpRecoverySpeed already includes this index once in the total.
 put(0,'mpRecoveryRepose','Благословенный покой · прибавка к скорости ОМ',
  'Blessed Repose · MP speed bonus',r?.mp?.allyBuff,' инд.');
 // Instant MP pulse from another player. This is NOT passive MP regeneration.
 if(calc.allyNaturalRecovery)
  put(0,'mpNaturalAlly','Природное восстановление союзника · ОМ каждые 2 сек.',
   'Allied Natural Recovery · MP every 2 sec',
   calc.allyNaturalRecovery.mpPerPulse,'',true);
 const statuses={
  burn:['Ожоги','Burn'],stun:['Оглушение','Stun'],
  numb:['Заморозка','Freeze'],tumble:['Падение','Knockdown'],
  knockback:['Отбрасывание','Knockback'],sleep:['Сон','Sleep'],
  silence:['Немота','Silence'],evil:['Проклятие','Curse'],
  curse:['Слабость','Weakness'],disease:['Болезнь','Disease'],
  madness:['Безумие','Madness'],blockBreak:['Пробитие блока','Block break']
 };
 for(const [key,value]of Object.entries(calc.resistances?.status||{})){
  if(!statuses[key])continue;
  put(1,'resistStatus:'+key,statuses[key][0],statuses[key][1],value,'%',true);
 }
 const res=calc.resistances||{};
 put(2,'racialDodge','Интуиция · эффект уклонения',
  'Intuition · evasion effect',calc.combat?.racialRate?.dodge,'%');
 put(2,'reflection','Отражение физического урона',
  'Physical damage reflection',res.physicalReflection,'%');
 put(2,'incomingDebuffDuration','Изменение длительности входящих ослаблений',
  'Incoming debuff duration change',res.incomingDebuffDurationReduction,'%');
 put(2,'damageNegation','Уклонение от физического урона',
  'Physical damage negation',res.damageNegation);
 for(const [i,e]of (calc.targetResistance?.entries||[]).entries()){
  if(!e||!Number.isFinite(e.change))continue;
  put(2,'targetResistance:'+i,'Урон от '+e.name+' · '+e.source,
   'Damage from '+e.nameEn+' · '+e.source,e.change,'%');
 }
 return groups.filter(g=>g.rows.length);
}
// Source breakdown of the existing 12 status totals. Equipment and Souls
// are only ONE component of those totals; this does not model server rolls.
function individualStatusSourceRows(traces,terms={},english=false,statusRows=[]){
 if(!Array.isArray(traces)||!terms||typeof terms!=='object')return [];
 const byEffect={
  EP_IMMUNE_BURN:'burn',EP_IMMUNE_STUN:'stun',
  EP_IMMUNE_NUMB:'numb',EP_IMMUNE_TUMBLE:'tumble',
  EP_IMMUNE_KNOCKBACK:'knockback',EP_IMMUNE_SLEEP:'sleep',
  EP_IMMUNE_SILENCE:'silence',EP_IMMUNE_EVIL:'evil',
  EP_IMMUNE_CURSE:'curse',EP_IMMUNE_DISEASE:'disease',
  EP_IMMUNE_RAVING:'madness',EP_BLOCK_BREAK_RESIST:'blockBreak'
 };
 const known=new Map(statusRows.filter(x=>
  typeof x?.key==='string'&&x.key.startsWith('resistStatus:'))
  .map(x=>[x.key.slice('resistStatus:'.length),english?x.en:x.ru]));
 const sums=new Map();
 for(const trace of traces){
  const status=byEffect[trace?.func],match=String(trace?.source||'')
   .match(/^(item|soul):([1-9][0-9]*)$/);
  const amount=trace?.value;
  if(!status||!known.has(status)||!match||
   !Number.isFinite(amount)||amount===0)continue;
  const id=Number(match[2]);
  if(!Number.isSafeInteger(id))continue;
  const rec=match[1]==='item'?terms.items?.[match[2]]:
   terms.souls?.[match[2]];
  if(rec?.id!==id||typeof rec.name!=='string'||!rec.name.trim())continue;
  const en=match[1]==='item'?terms.englishItems?.[match[2]]?.n:
   terms.englishSouls?.[match[2]]?.n;
  const name=english&&typeof en==='string'&&en.trim()?en:rec.name;
  const key=status+'|'+match[1]+':'+match[2];
  const old=sums.get(key);
  sums.set(key,{status,name,amount:(old?.amount||0)+amount});
 }
 return [...sums.values()].filter(x=>x.amount!==0).map(x=>({
  status:x.status,name:x.name,amount:x.amount,label:known.get(x.status)
 }));
}
function appendChapterGroups(body,groups,english,emptyRu,emptyEn,options={}){
 if(!groups.length){body.append(make('p',{class:'stage-attribute-note',
  text:english?emptyEn:emptyRu}));return;}
 const number=new Intl.NumberFormat(english?'en-US':'ru-RU',
  {maximumFractionDigits:2});
 for(const group of groups){
  const section=make('section',{class:'stage-attribute-row stage-chapter-group',
   'data-chapter-group':group.key});
  const heading=make('div',{class:'stage-chapter-heading'});
  const title=make('strong',{text:english?group.en:group.ru});
  heading.append(title);section.append(heading);
  guideLabel(title,(options.page||'attack')+'.group.'+group.key,group.ru,group.en,options);
  if(group.key==='status'&&options.page==='defense'){
   // Share the summary tooltip's existing D1 key, not another stale copy.
   const familyRows=summaryRows({}).flatMap(entry=>entry.rows);
   const family=[['Сопр. аном. тел.','Physical conditions'],
    ['Сопр. аном. дух.','Mental conditions']];
   const help=make('details',{class:'stage-status-family-guide'});
   const caption=make('span',{text:english?
    'What are body and mind ailments?':
    'Какие состояния относятся к телу и духу?'});
   help.append(make('summary',{},[caption]));
   guideLabel(caption,'defense.statusFamilyCaption',
    'Какие состояния относятся к телу и духу?',
    'What are body and mind ailments?',options);
   for(const [ru,en] of family){
    const index=familyRows.findIndex(row=>row.ru===ru);
    if(index<0)continue;
    const record=root.PandoraHonorGuide?.summary(options.overrides||{},index,ru,en);
    const description=guideDisplayText(english?record?.hintEn:record?.hintRu);
    if(!description)continue;
    const copy=make('span',{class:'stage-status-family-copy',text:description});
    const paragraph=make('p',{class:'stage-status-family-paragraph'},[copy]);
    if(options.editable&&typeof options.onTextEdit==='function'){
     const field=english?'hintEn':'hintRu',key='summary.'+index;
     const edit=event=>{
      event.preventDefault();event.stopPropagation();
      root.PandoraGuideTooltip?.dismiss();
      options.onTextEdit(copy,key,field,description);
     };
     copy.addEventListener('dblclick',edit);
     copy.setAttribute('aria-keyshortcuts','F2');
     copy.addEventListener('keydown',event=>{if(event.key==='F2')edit(event)});
     copy.tabIndex=0;

    }
    help.append(paragraph);
   }
   section.append(help);
  }
  const grid=make('div',{class:'stage-chapter-grid'});
  for(const row of group.rows){
   const labelSlot=make('div',{class:'stage-chapter-label'},[
    make('span',{text:english?row.en:row.ru})
   ]);
   const entry=make('div',{class:'stage-chapter-entry','data-chapter-stat':row.key},[
    labelSlot,
    make('strong',{text:number.format(row.value)+
     (row.unit===' инд.'?(english?' idx':' инд.'):row.unit)})
   ]);
   guideLabel(labelSlot.firstChild,(options.page||'attack')+'.'+row.key,
    row.ru,row.en,options);
   grid.append(entry);
  }
  section.append(grid);
  if(group.key==='weapon'&&options.page==='attack'){
   const ru='Дальность оружия и действующие бонусы складываются.';
   const en='Weapon range and active bonuses are added.';
   const hint=make('p',{class:'stage-attribute-note',text:english?en:ru});
   guideLabel(hint,'attack.rangeExplanation',ru,en,options);
   section.append(hint);
  }
   if(group.key==='status'&&options.page==='defense'){
    const sources=individualStatusSourceRows(options.statusSourceTraces,
     options.gameTerms,english,group.rows);
    if(sources.length){
     const breakdown=make('details',{class:'stage-status-source-breakdown'});
     breakdown.append(make('summary',{text:english?
      'Bonuses from equipment and Souls':'Вклад предметов и душ'}));
     breakdown.append(make('p',{class:'stage-attribute-note',text:english?
      'Direct item and Soul bonuses only. Titles, passives, sets and other effects may also change the totals above.':
      'Здесь только прямые бонусы вещей и душ. Титулы, пассивные умения, комплекты и другие эффекты тоже могут влиять на итоговые значения выше.'}));
     for(const source of sources){
      const display=(source.amount>0?'+':'')+number.format(source.amount)+'%';
      breakdown.append(sourceText('div',source.label+': '+display+' · '+source.name,
       {class:'stage-status-source-row'}));
     }
     section.append(breakdown);
    }
   }
   body.append(section);
 }
}
function appendItemEvents(body,calc,english,kind,gameTerms={}){
 const rows=[];
 const belongs=code=>kind==='attack'?/^EP_ONHIT_/.test(code):
  /^EP_ONDAMAGE_|^EP_ALL_CRITICAL$|^EP_RACE_TOUGH_HEART$|^EP_HEAL_LIFE_REGENERATOR$|^EP_DESTINE_WARDING$/.test(code);
 for(const entry of calc?.specialEquipment?.entries||[]){
  if(!belongs(entry.code))continue;
  rows.push({source:entry.source,ru:entry.ru,en:entry.en});
 }
 for(const entry of calc?.procPreview?.entries||[]){
  if(!belongs(entry.code))continue;
  const tail=entry.chance==null?'':' · '+entry.chance+'%';
  rows.push({source:entry.source,skillId:entry.skillId,
   triggerRu:entry.trigger||'Срабатывание',
   triggerEn:entry.triggerEn||entry.trigger||'Trigger',
   skillName:entry.skillName,skillNameEn:entry.skillNameEn,
   tail,
   ru:(entry.trigger||'Срабатывание')+' · '+entry.skillName+tail,
   en:(entry.triggerEn||entry.trigger||'Trigger')+' · '+
    (entry.skillNameEn||entry.skillName)+tail});
 }
 if(!rows.length)return;
 const panel=make('details',{class:'stage-attribute-row stage-source-events'});
 // The source-derived event count is not an authorial translation.
 // Keep its original bilingual Book text key separate from the live count.
 panel.append(make('summary',{},[
  make('span',{class:'stage-source-events-caption',text:english?
   'Item and Soul triggers':'Срабатывания предметов и душ'}),
  make('span',{class:'stage-book-live-count',text:' · '+rows.length})
 ]));
 for(const row of rows){
  const skill=gameTerms.skills?.[String(row.skillId)];
  const valid=Number.isSafeInteger(row.skillId)&&row.skillId>0&&
   skill?.id===row.skillId;
  if(!valid){
   panel.append(sourceText('p',row.source+' · '+(english?row.en:row.ru)));
   continue;
  }
  const line=make('p',{class:'stage-source-proc-skill'});
  line.append(document.createTextNode(row.source+' · '+
   (english?row.triggerEn:row.triggerRu)+' · '));
  const translated=gameTerms.englishSkills?.[String(row.skillId)];
  const name=english?(translated?.n||row.skillNameEn||skill.name):
   (skill.name||row.skillName);
  const skillLink=sourceText('span',name,{class:'stage-consumable-skill-name'});
  // Identical icon, level, mastery and description to Path; no new style.
  root.PandoraSkillPreview?.attach(skillLink,row.skillId);
  line.append(skillLink);
  if(row.tail)line.append(document.createTextNode(row.tail));
  panel.append(line);
 }
 body.append(panel);
}
function appendWeaponConditions(body,calc,items,english,options={}){
 const procLabel=key=>{
  const pair=bookPhoenixProcCopyRows.find(row=>row[0]===key);
  if(!pair)throw Error('Unreviewed Phoenix result caption: '+key);
  const node=make('span',{class:'stage-weapon-proc-caption',
   text:english?pair[2]:pair[1]});
  if(options.editable&&typeof options.onTextEdit==='function')node.tabIndex=0;
  guideLabel(node,'attack.phoenix.'+key,pair[1],pair[2],options);
  return node;
 };
 const active=items.map(row=>({row,
  bonus:root.PandoraConditionalItemBonuses?.activeFor?.(row)}))
  .filter(x=>x.bonus&&(x.bonus.phoenix||x.bonus.iceBlast||x.bonus.rows.length));
 const panel=make('details',{class:'stage-attribute-row stage-active-elemental'});
 panel.open=true;
 panel.append(make('summary',{text:(english?'Elemental weapon effects':
  'Эффекты стихийных оружий')}));
 if(!active.length)panel.append(make('p',{class:'stage-attribute-note',
  text:english?'No supported elemental weapon effect is active on the equipped weapon.':
   'На экипированном оружии нет активных подтверждённых стихийных эффектов.'}));
 for(const {row,bonus}of active){
  const rec=row.record||{},name=rec.name||'Оружие';
  panel.append(sourceText('strong',name+' · '+(bonus.element==='ice'?
   (english?'Ice +':'Лёд +'):(english?'Fire +':'Огонь +'))+row.refinement));
  // An itemForth fire-magic entry is already listed in Attack/Elemental Magic.
  const alreadyShown=(calc?.elementalRefinement?.entries||[])
   .some(e=>e.itemId===rec.id&&e.grade===row.refinement);
  for(const effect of bonus.rows){
   if(alreadyShown&&effect.name==='Магическая атака огнём')continue;
   panel.append(sourceText('p',(english?effect.nameEn||effect.name:effect.name)+
    ': '+(effect.absolute||effect.value<=0?'':'+')+effect.value+(effect.unit==='%'?'%':''),
    effect.absolute?{title:english?'From the item description; not a measured server chance.':
     'По описанию предмета; не измеренный серверный шанс.','data-weapon-condition':'ice-freeze'}:{}));
  }
  if(bonus.phoenix||bonus.iceBlast){
   const outcome=bonus.iceBlast?
    root.PandoraConditionalItemBonuses.iceBlastDamage(bonus.iceBlast,row.refinement,calc?.stats):
    root.PandoraConditionalItemBonuses.phoenixDamage(bonus.phoenix,row.refinement,calc?.stats);
   const label=bonus.iceBlast?(english?'Ice Blast · estimated damage':'Ледяной взрыв · расчётный урон'):
    (english?'Phoenix Flame · estimated damage':'Пламя феникса · расчётный урон');
   const format=v=>Number(v).toLocaleString(english?'en-US':'ru-RU',
    {maximumFractionDigits:2});
   panel.append(make('div',{class:'stage-skill-effect-row'},[
    sourceText('span',label),
    make('strong',{text:outcome?format(outcome.damage):'—'})
   ]));
   if(bonus.iceBlast?.spellHit)panel.append(sourceText('p',english?
    'Triggers on a magic hit':'Срабатывает при попадании заклинанием'));
   if(outcome)panel.append(make('small',{class:'stage-weapon-proc-metadata'},[
    procLabel('triggerChance'),' ',
    make('span',{class:'stage-weapon-proc-number',
     'data-weapon-proc-number':'chance',text:format(outcome.chance)+'%'}),
    ' · ',procLabel('cooldown'),' ',
    make('span',{class:'stage-weapon-proc-number',
     'data-weapon-proc-number':'cooldown',
     text:format(outcome.cooldown)+(english?' s':' с')})
   ]));
   if(outcome?.freeze!==undefined)panel.append(sourceText('p',
    (english?'Freeze chance per blast: ':'Шанс заморозки при взрыве: ')+format(outcome.freeze)+'%',
    {'data-weapon-condition':'blast-freeze'}));
  }
 }
 body.append(panel);
}
// Distinguish reach from equipment and reach of an activated skill.
function appendSkillAttackRange(body,calc,english,options={}){
 const rows=calc?.skillAttackRange?.rows||[];
 if(!rows.length)return;
 const section=make('details',{class:'stage-attribute-row stage-skill-attack-range',
  'data-book-section':'skillRange'});
 const titleRu='Дальность при использовании умений';
 const titleEn='Range while using skills';
 const title=make('span',{text:english?titleEn:titleRu});
 section.append(make('summary',{},[title]));
 guideLabel(title,'attack.caption.skillRange',titleRu,titleEn,options);
 const helpRu='Прибавка действует при использовании соответствующего умения и не меняет постоянную дальность оружия.';
 const helpEn='The bonus applies while using the corresponding skill; it does not change the weapon’s permanent range.';
 const help=make('p',{class:'stage-attribute-note',text:english?helpEn:helpRu});
 section.append(help);
 guideLabel(help,'attack.skillRangeHelp',helpRu,helpEn,options);
 const terms=options.gameTerms||{};
 // These captions belong to the author; the underlying source skill, range
 // numbers, branch name and unmet-requirement explanations do not. Reuse the
 // Book's existing bilingual CAS editor without creating label pencils.
 const authoredRange=(key,ru,en)=>{
  const node=make('span',{class:'stage-skill-range-editorial',text:english?en:ru});
  guideLabel(node,'attack.skillRange.'+key,ru,en,options);
  return node;
 };
 for(const row of rows){
  const skill=terms.skills?.[String(row.id)],official=terms.englishSkills?.[String(row.id)];
  if(skill?.id!==row.id)continue;
  const label=gameSkillBadge(row.id,row.name,official?.n,terms,english,
   options.skillIconForId||(()=>null));
  const size=Number.isSafeInteger(row.sourceBonus)?
   '+'+row.sourceBonus:'—';
  const sourcePart=Number.isSafeInteger(row.sourceConstant)&&
   Number.isSafeInteger(row.sourceMasteryPart);
  const branchName=gameBranchName('archery',terms,english);
  const timingToggle=row.mode==='toggle';
  const timing=authoredRange(timingToggle?'timingToggle':'timingUse',
   timingToggle?'Только при включённом умении':'Только при применении умения',
   timingToggle?'Only while toggled on':'Only when using this skill');
  const status=row.available?
   authoredRange('requirementsMet','Требования выполнены','Requirements met'):
   make('span',{class:'stage-skill-range-source-reason',
    text:(english?row.reasonEn:row.reasonRu)??'—'});
  const breakdown=sourcePart?make('small',{class:'stage-skill-range-breakdown'},[
   authoredRange('fromSkill','От умения','From skill'),
   make('span',{text:': '}),
   make('span',{class:'stage-skill-range-source-value',text:'+'+row.sourceConstant}),
   make('span',{text:' · '}),
   authoredRange('from','от','from'),
   make('span',{text:' '}),
   ...(english?[
    make('span',{class:'stage-skill-range-source-branch',text:branchName}),
    make('span',{text:' '}),
    authoredRange('mastery','мастерства','mastery')
   ]:[
    authoredRange('mastery','мастерства','mastery'),
    make('span',{text:' «'}),
    make('span',{class:'stage-skill-range-source-branch',text:branchName}),
    make('span',{text:'»'})
   ]),
   make('span',{text:': '}),
   make('span',{class:'stage-skill-range-mastery-value',text:'+'+row.sourceMasteryPart})
  ]):null;
  section.append(make('div',{class:'stage-heal-row stage-skill-attack-range-row'+
   (row.available?'':' stage-book-unavailable'),'data-range-skill':String(row.id)},[
   make('strong',{},[label]),
   make('small',{class:'stage-skill-range-bonus'},[
    authoredRange('bonus','Прибавка к дальности','Range bonus'),
    make('span',{text:': '}),
    make('span',{class:'stage-skill-range-bonus-value',text:size})
   ]),
   ...(breakdown?[breakdown]:[]),
   make('small',{class:'stage-skill-range-status'},[
    timing,make('span',{text:' · '}),status
   ])
  ]));
 }
 body.append(section);
}
function attackPage(body,calc,items,english,options={}){
 // A saved character setting. The help belongs to the actual word
 // “Верхом” instead of a paragraph permanently occupying Attack's height.
 const toggle=make('div',{class:'stage-book-check stage-mounted-toggle'},[
  make('input',{id:'stageBookMountedToggle',type:'checkbox',
   'data-book-setting':'mounted',checked:options.buffs?.mounted===true,
   onchange:event=>options.onBuff?.('mounted',event.target.checked)}),
  make('label',{for:'stageBookMountedToggle',class:'stage-mounted-label',
   tabindex:0,text:english?'Mounted':'Верхом'})
 ]);
 guideLabel(toggle.querySelector('.stage-mounted-label'),'attack.mountedToggle',
  'Верхом','Mounted',options);
 // Show the riding percentage with the on/off control in ONE compact row.
 // Reuse the original editable label/hint key rather than orphan D1 edits.
 const mountedStat=make('span',{class:'stage-mounted-stat','data-chapter-stat':'mountedRelease'});
 const mountedName=make('span',{class:'stage-mounted-stat-name',
  text:english?'Mounted attributes':'Характеристики верхом'});
 mountedStat.append(mountedName);
 guideLabel(mountedName,'attack.mountedRelease',
  'Характеристики верхом','Mounted attributes',options);
 const riding=calc?.mountedRelease?.known;
 const percent=Number.isFinite(riding)?
  new Intl.NumberFormat(english?'en-US':'ru-RU',{maximumFractionDigits:1}).format(riding)+'%':'—';
 mountedStat.append(make('strong',{class:'stage-mounted-percent',text:percent}));
 toggle.append(mountedStat);
 body.append(toggle);
 appendChapterGroups(body,attackChapterGroups(calc),english,
  'Для этого билда нет рассчитанных дополнительных атакующих показателей.',
  'No additional attack metrics calculated for this build.',{...options,page:'attack'});
 appendSkillAttackRange(body,calc,english,options);
 appendWeaponConditions(body,calc,items,english,options);
 appendItemEvents(body,calc,english,'attack',options.gameTerms);
}
function defensePage(body,calc,english,options={}){
 appendChapterGroups(body,defenseChapterGroups(calc),english,
  'Для этого билда нет рассчитанных дополнительных защитных показателей.',
  'No additional defense metrics calculated for this build.',{...options,page:'defense',
   statusSourceTraces:calc?.effects?.trace||[]});
 const conditional=calc?.battleMapCloaks?.entries||[];
 if(conditional.length){
  const panel=make('details',{class:'stage-attribute-row stage-battle-map-cloaks'});
  panel.append(make('summary',{},[
   make('span',{text:english?'Battle-map cloak effects':
    'Эффекты плащей на военных картах'}),
   make('span',{class:'stage-book-live-count',text:' · '+conditional.length})
  ]));
  for(const entry of conditional){
   const line=english?['All attributes +'+entry.all,'DEF +'+entry.armor,
    'HP +'+entry.hp]:['Все характеристики +'+entry.all,
     'Защита +'+entry.armor,'ОЗ +'+entry.hp];
   if(entry.resistance)line.push(english?
    'Damage-type resistance +'+entry.resistance:
    'Сопротивление типам урона +'+entry.resistance);
   if(entry.magic)line.push(english?
    'Magic resistance +'+entry.magic:
    'Сопротивление магии +'+entry.magic);
   panel.append(sourceText('p',entry.source+' · '+line.join(' · ')));
  }
  body.append(panel);
 }
 if(calc?.racialEffects?.survival){
  const survival=calc.racialEffects.survival;
  body.append(make('section',{class:'stage-attribute-row stage-racial-survival'},[
   make('strong',{text:english?'Dwarven racial survival':
    'Расовая стойкость цверга'}),
   make('p',{},[
    make('span',{text:english?'Stronghearted':'Упрямое сердце'}),': ',
    make('strong',{text:String(survival.chance)}),'% ',
    make('span',{text:english?'skill-source chance':'шанс по данным навыка'})
   ])
  ]));
 }
 const exp=calc?.experienceBonus?.entries||[];
 // The chapter exists even without an equipped experience bonus. Otherwise
 // a new hero appears to have "lost" it until a qualifying item is equipped.
 const expPanel=make('details',{class:'stage-attribute-row stage-experience-effects'});
 expPanel.append(make('summary',{text:english?'Experience gain bonuses':
  'Бонусы к опыту'}));
 if(exp.length){
  for(const e of exp)expPanel.append(sourceText('p',e.source+': '+
   (e.percent>0?'+':'')+e.percent+'%'));
 }else expPanel.append(make('p',{class:'stage-attribute-note',
  text:english?'No experience bonuses are currently active.':
   'Сейчас нет активных бонусов к опыту.'}));
 body.append(expPanel);
 appendItemEvents(body,calc,english,'defense',options.gameTerms);
}
// All chapters share the Summary disclosure affordance and remember user state.
function collapseBookSections(body,page){
 if(page==='summary'||typeof body.querySelectorAll!=='function')return;
 let index=0;
 for(const section of [...body.children].filter(node=>node.tagName==='SECTION')){
  const heading=section.querySelector(':scope > strong, :scope > .stage-chapter-heading');
  if(!heading)continue;
  const key=page+':'+(section.dataset.chapterGroup||section.dataset.bookSection||index++);
  const disclosure=make('details',{class:section.className+' stage-book-disclosure',
   'data-book-collapse':key});
  for(const attr of section.attributes)if(attr.name!=='class')
   disclosure.setAttribute(attr.name,attr.value);
  disclosure.open=expandedBookGroups.has(key)||
   (!collapsedBookGroups.has(key)&&bookSectionStartsOpen(page,section));
  const title=make('summary',{class:'stage-result-section-head'});
  title.append(make('span',{class:'stage-result-symbol',
   'aria-hidden':'true',text:'✦'}));
  if(heading.classList.contains('stage-chapter-heading')){
   while(heading.firstChild)title.append(heading.firstChild);
   heading.remove();
  }else title.append(heading);
  for(const actions of [...section.querySelectorAll(':scope > .stage-guide-actions')])
   title.append(actions);
  title.append(make('span',{class:'stage-result-chevron',
   'aria-hidden':'true',text:'⌄'}));
  while(section.firstChild)disclosure.append(section.firstChild);
  section.replaceWith(disclosure);
  disclosure.prepend(title);
  disclosure.addEventListener('toggle',()=>{
   if(disclosure.open){expandedBookGroups.add(key);collapsedBookGroups.delete(key)}
   else {expandedBookGroups.delete(key);collapsedBookGroups.add(key)}
  });
 }
 // Pre-existing <details> chapters must have the exact same heading as
 // sections above: left glyph, editable title, and chevron on the right.
 // Keep them as details (no nested disclosure, no duplicate headers).
 for(const detail of [...body.children].filter(node=>node.tagName==='DETAILS'&&
  !node.hasAttribute('data-book-collapse'))){
  const header=detail.querySelector(':scope > summary');
  if(!header)continue;
  const identifier=[...detail.classList].find(x=>x.startsWith('stage-')&&
   x!=='stage-attribute-row'&&x!=='stage-book-disclosure')||'section';
  const key=page+':detail:'+identifier;
  detail.classList.add('stage-book-disclosure');
  detail.dataset.bookCollapse=key;
  detail.dataset.bookDetail='true';
  detail.open=expandedBookDetails.has(key)||
   (!collapsedBookGroups.has(key)&&bookSectionStartsOpen(page,detail));
  const text=make('strong',{class:'stage-book-detail-title'});
  while(header.firstChild)text.append(header.firstChild);
  header.className='stage-result-section-head';
  header.append(make('span',{class:'stage-result-symbol',
   'aria-hidden':'true',text:'✦'}),text,make('span',{
    class:'stage-result-chevron','aria-hidden':'true',text:'⌄'}));
  detail.addEventListener('toggle',()=>{
   if(detail.open){expandedBookDetails.add(key);collapsedBookGroups.delete(key)}
   else {expandedBookDetails.delete(key);collapsedBookGroups.add(key)}
  });
 }

}
// Stable text identities: editing a caption never mutates the game skill or
// item catalog. Details retain their live record counts after localization.
const chapterCaptionSpecs=Object.freeze([
 ['effects','healing','.stage-healing-spells > strong','Лечащие умения','Healing skills'],
 ['effects','offense','.stage-attacking-skills > strong','Атакующие умения','Offensive skills'],
 ['effects','defense','.stage-defensive-skills > strong','Защитные умения','Defensive skills'],
 ['effects','periodic','.stage-periodic-recovery > summary','Восстановление ОМ умениями','Skill MP recovery'],
 ['effects','songs','.stage-song-skills > summary','Песни для выбранного класса','Songs available to this class'],
 ['recovery','potions','.stage-potion-book > strong','Эффекты зелий','Potion effects'],
 ['recovery','enabled','.stage-potion-book .stage-book-check > span','Показывать восстановление от зелий','Show potion recovery'],
 ['recovery','mana','.stage-mana-consumables > strong','Предметы восстановления ОМ','MP recovery items'],
 ['recovery','health','.stage-health-consumables > summary','Предметы восстановления ОЗ','HP recovery items'],
 ['defense','sources','.stage-status-source-breakdown > summary',
  'Вклад предметов и душ','Bonuses from equipment and Souls'],
 ['defense','experience','.stage-experience-effects > summary','Бонусы к опыту','Experience gain bonuses'],
 ['attack','elemental','.stage-active-elemental > summary','Эффекты стихийных оружий','Elemental weapon effects'],
 ['recovery','cures','.stage-status-cures > summary','Снятие состояний','Remove status effects'],
 ['recovery','skillItems','.stage-consumable-skills > summary','Предметы, активирующие умения','Items that activate skills']
]);
// Source-only inventory of the ALREADY established guideedit.book keys.
// A chapter heading must not receive a second generic ui-locale D1 identity.
const bookChapterCaptionCopyRows=Object.freeze(chapterCaptionSpecs.map(
 ([section,key,,ru,en])=>Object.freeze([section+'.caption.'+key,ru,en])));
function decorateChapterCaptions(body,page,options){
 for(const [section,key,selector,ru,en] of chapterCaptionSpecs){
  if(page!==section)continue;
  const node=body.querySelector?.(selector);
  if(!node)continue;
  let label=node;
  if(node.tagName?.toLowerCase()==='summary'){
   const text=String(node.textContent||'');
   // Chapter headers never display record counts: quantities belong inside.
   // The original text is replaced with a D1-editable caption below.
   node.replaceChildren();
   label=make('span',{text:ru});
   node.append(label);

  }
  guideLabel(label,section+'.caption.'+key,ru,en,options);
 }
}
// Build every child plan before touching either live or fresh DOM. The caller
// may then fall back to the untouched complete page if any later plan fails.
// Retained native controls and ancestors are never removed or reinserted.
function planBookChildren(current,fresh,pairs,extra=[]){
 const keep=new Set([...pairs.map(([before])=>before),...extra]);
 const replacements=new Map(pairs.map(([before,after])=>[after,before]));
 const next=[...fresh.childNodes].map(node=>replacements.get(node)||node);
 const retainedBefore=[...current.childNodes].filter(node=>keep.has(node));
 // A disappearing result may retain its pending caption until that editor
 // closes. Place it relative to the other retained nodes, without moving it.
 for(const node of retainedBefore.filter(node=>extra.includes(node))){
  const following=retainedBefore.slice(retainedBefore.indexOf(node)+1).find(item=>next.includes(item));
  const index=following?next.indexOf(following):next.length;
  next.splice(index,0,node);
 }
 const retainedAfter=next.filter(node=>keep.has(node));
 if(keep.size!==pairs.length+extra.length||retainedBefore.length!==keep.size||
  retainedAfter.length!==keep.size||retainedBefore.some((node,i)=>node!==retainedAfter[i]))return null;
 return ()=>{
  for(const node of [...current.childNodes])if(!keep.has(node))node.remove();
  let cursor=current.firstChild;
  for(const node of next){
   if(node===cursor)cursor=cursor.nextSibling;
   else current.insertBefore(node,cursor);
  }
 };
}
function planBookResultGrid(current,fresh){
 const before=[...current.children],after=[...fresh.children];
 const key=node=>summaryResultIdentity.get(node);
 // Semantic identities are internal to the renderer. Editable text and the
 // historical ordinal guide keys cannot identify a numerical result.
 if(before.some(node=>!key(node))||after.some(node=>!key(node)))return null;
 const byKey=new Map(before.map(node=>[key(node),node])),nextKeys=new Set(after.map(key));
 if(byKey.size!==before.length||nextKeys.size!==after.length)return null;
 const pairs=[],updates=[];
 for(const next of after){
  const node=byKey.get(key(next));
  if(!node||node.tagName!==next.tagName)continue;
  const label=node.firstElementChild,nextLabel=next.firstElementChild;
  const pending=bookHasPendingEditor(label);
  // When conditional rows shift, a pending editor keeps its original D1
  // callback/key. Its number still belongs to this same semantic result.
  // Other changed editorial keys need fresh callbacks from the normal node.
  if(!pending&&(label.getAttribute('data-guide-key')!==nextLabel.getAttribute('data-guide-key')||
   label.textContent!==nextLabel.textContent))continue;
  const value=node.querySelector(':scope > strong'),nextValue=next.querySelector(':scope > strong');
  if(!value||!nextValue)return null;
  updates.push(()=>{
   patchBookText(value,nextValue.textContent);
   for(const name of ['data-source-confidence','title'])patchBookAttribute(node,name,next.getAttribute(name));
   patchBookAttribute(value,'aria-label',nextValue.getAttribute('aria-label'));
  });
  pairs.push([node,next]);
 }
 const removed=before.filter(node=>!nextKeys.has(key(node))&&bookHasPendingEditor(node.firstElementChild));
 for(const node of removed){
  const value=node.querySelector(':scope > strong');if(!value)return null;
  updates.push(()=>{
   patchBookText(value,'—');
   for(const name of ['data-source-confidence','title'])patchBookAttribute(node,name,null);
   patchBookAttribute(value,'aria-label',null);
  });
 }
 let childPlan=planBookChildren(current,fresh,pairs,removed);
 // A changed noninteractive tile order can rebuild those tiles while the
 // pending editor and native section header remain connected.
 if(!childPlan)childPlan=planBookChildren(current,fresh,
  pairs.filter(([node])=>bookHasPendingEditor(node.firstElementChild)),removed);
 if(!childPlan)return null;
 return ()=>{for(const update of updates)update();childPlan()};
}
function refreshLiveBookChapter(current,fresh,page){
 const plans=[];
 if(page==='summary'){
  const groups=[...current.children],nextGroups=[...fresh.children];
  if(groups.length!==4||nextGroups.length!==4)return false;
  const sections=groups.map((node,index)=>{
   const next=nextGroups[index],heading=node.querySelector(':scope > summary'),
    nextHeading=next.querySelector(':scope > summary'),
    grid=node.querySelector(':scope > .stage-result-grid'),
    nextGrid=next.querySelector(':scope > .stage-result-grid');
   return node.matches('details.stage-result-section')&&next.matches('details.stage-result-section')&&
    node.dataset.resultIndex===next.dataset.resultIndex&&heading&&nextHeading&&grid&&nextGrid?
    {node,next,heading,nextHeading,grid,nextGrid}:null;
  });
  if(sections.some(row=>!row))return false;
  for(const {node,next,heading,nextHeading,grid,nextGrid} of sections){
   plans.push(planBookResultGrid(grid,nextGrid));
   plans.push(planBookChildren(node,next,[[heading,nextHeading],[grid,nextGrid]]));
  }
  plans.push(planBookChildren(current,fresh,sections.map(({node,next})=>[node,next])));
 }else{
  const key=page==='attack'?'mounted':page==='recovery'?'potionEffectsEnabled':null;
  if(!key)return false;
  const input=current.querySelector('[data-book-setting="'+key+'"]'),
   nextInput=fresh.querySelector('[data-book-setting="'+key+'"]');
  const row=input?.closest('.stage-book-check'),nextRow=nextInput?.closest('.stage-book-check');
  if(!row||!nextRow||input.type!==nextInput.type||input.checked!==nextInput.checked)return false;
  if(page==='attack'){
   if(row.parentElement!==current||nextRow.parentElement!==fresh)return false;
   const value=row.querySelector('.stage-mounted-percent'),nextValue=nextRow.querySelector('.stage-mounted-percent');
   if(!value||!nextValue)return false;
   plans.push(()=>patchBookText(value,nextValue.textContent));
   plans.push(planBookChildren(current,fresh,[[row,nextRow]]));
  }else{
   const group=row.parentElement,nextGroup=nextRow.parentElement,
    heading=group.querySelector(':scope > summary'),nextHeading=nextGroup.querySelector(':scope > summary');
   if(group.parentElement!==current||nextGroup.parentElement!==fresh||
    !group.matches('details.stage-potion-book')||!nextGroup.matches('details.stage-potion-book')||
    !heading||!nextHeading)return false;
   plans.push(planBookChildren(group,nextGroup,[[heading,nextHeading],[row,nextRow]]));
   plans.push(planBookChildren(current,fresh,[[group,nextGroup]]));
  }
 }
 if(plans.some(plan=>!plan))return false;
 for(const apply of plans)apply();
 return true;
}

const mountedBooks=new WeakMap();
function bookCopySnapshot(copy){
 return new Map(Object.entries(copy).filter(([key])=>key.startsWith('guideedit.book.')));
}
function sameBookCopy(previous,current){
 return previous.size===current.size&&[...current].every(([key,value])=>
  previous.has(key)&&previous.get(key)===value);
}
function render(target,{page,summaryFormat,items=[],icon=()=>null,skillIconForId=()=>null,onPage=()=>{},onClose=()=>{},modifiers=null,
 buffs={},vitalsBuffs={},onBuff=()=>{},onVital=()=>{},honorTitles=[],availability={},
 combatSkillCards={},resistanceSkillChoices=[],remakedBuffRows=[],
 heroJobKey=null,heroLevel=1,heroMasteries={},heroBranchCaps={},
 heroWeaponKind='BARE_HAND',heroHasShield=false,
 nextMagicConcentrationPreview=null,
 itemById=()=>null,onItem=()=>{},onSkill=null,gameTerms={},
 copy={},onTextEdit=null,canEdit=false,onHonor=()=>{},liveRefresh=false}={}){
 root.PandoraGuideTooltip?.dismiss();
 // Keep the same scrolling pane mounted on ordinary value changes: re-attaching
 // a newly animated pane used to reset scroll/focus and visibly flash the Book.
 const stablePanel=target.querySelector?.('.stage-book-page');
 const pinnedOwnerPanel=target.querySelector?.('#ownerBookAccessibilityCopy');
 const reusePanel=stablePanel?.dataset.bookVisible===page;
 const priorMount=mountedBooks.get(target),header=target.querySelector?.('.stage-attribute-head'),
  tabs=target.querySelector?.('.stage-attribute-tabs');
 // Book wrappers/options are newly composed by the app on every calculation.
 // Compare their underlying sources and immutable copy values instead.
 const heroIdentity=[heroJobKey,heroLevel,heroWeaponKind,heroHasShield];
 const identity=[page,document.documentElement?.lang,canEdit,
  ...['skills','englishSkills','items','englishItems','souls','englishSouls',
   'branchLabels','englishBranches','classes','englishClasses'].map(key=>{
    const source=gameTerms[key];
    // Missing alternate-language tables are passed as fresh empty objects.
    return source&&Object.keys(source).length?source:null;
   }),
  root.PandoraHonorGuide,root.PandoraUILocale,root.PandoraOwnerBilingual,
  root.PandoraEditorialDefaults,root.PandoraEditorialDefaults?.status?.().snapshot];
 const copySnapshot=bookCopySnapshot(copy);
 const sameSources=Boolean(reusePanel&&target.isConnected&&priorMount&&
  priorMount.panel===stablePanel&&priorMount.header===header&&priorMount.tabs===tabs&&
  header?.parentElement===target&&tabs?.parentElement===target&&
  identity.every((value,i)=>value===priorMount.identity[i])&&
  sameBookCopy(priorMount.copySnapshot,copySnapshot));
 const sameMount=sameSources&&heroIdentity.every((value,i)=>value===priorMount.heroIdentity[i]);
 const keepNavigation=liveRefresh&&sameMount;
 const copyOptions={overrides:copy,editable:canEdit,onTextEdit,onHonor,summaryFormat};
 const buffOptions={buffs,vitalsBuffs,onBuff,onVital,
  honorTitles,availability,combatSkillCards,resistanceSkillChoices,modifiers,
  gameTerms,remakedBuffRows,skillIconForId,nextMagicConcentrationPreview,
  heroJobKey,heroLevel,heroMasteries,heroBranchCaps,heroWeaponKind,heroHasShield,
  ...copyOptions};
 const pendingBuffEditor=page==='buffs'&&bookHasPendingEditor(stablePanel);
 if(sameSources&&page==='buffs'&&(!sameMount||liveRefresh||
   pendingBuffEditor||
   (numericBuffCommit&&stablePanel.contains(numericBuffCommit)))){
  const fresh=make('div');
  buffsPage(fresh,buffOptions);
  // A changed hero context alters requirements and summaries, not the fixed
  // Buffs controls. Validate that whole shape before retaining owner drafts.
  if(refreshBuffProfile(stablePanel,fresh,{
   // The app may render the same changed context more than once. Its later
   // ordinary render must retain the draft preserved by the first patch.
   allControls:!sameMount||liveRefresh||pendingBuffEditor,
   preserveDraft:(!sameMount||liveRefresh||pendingBuffEditor)&&!numericBuffCommit})){
   mountedBooks.set(target,{...priorMount,identity,heroIdentity,copySnapshot});return;
  }
 }
 if(reusePanel&&page==='summary')
  for(const node of stablePanel.querySelectorAll?.('details.stage-result-section')||[]){
   const index=Number(node.dataset.resultIndex);
   if(!Number.isInteger(index)||index<0||index>3)continue;
   if(node.open)collapsedSummaryGroups.delete(index);
   else collapsedSummaryGroups.add(index);
  }
 if(reusePanel&&page!=='summary')
  for(const group of stablePanel.querySelectorAll?.('details[data-book-collapse]')||[]){
   const key=group.dataset.bookCollapse;
   if(!key)continue;
   if(group.open){collapsedBookGroups.delete(key);
    if(group.dataset.bookDetail==='true')expandedBookDetails.add(key);
    else expandedBookGroups.add(key);
   }else {collapsedBookGroups.add(key);
    if(group.dataset.bookDetail==='true')expandedBookDetails.delete(key);
    else expandedBookGroups.delete(key);
   }
  }
 // Outer chapter groups already retain their state; keep each nested
 // source skill disclosure stable during live stats, CAS edits and localization.
 const skillMoreOpen=reusePanel&&page==='effects'?
  new Map([...stablePanel.querySelectorAll('details[data-book-skill-more]')]
   .map(detail=>[detail.dataset.bookSkillMore,detail.open])):null;
 const storedScroll=reusePanel?stablePanel.scrollTop:0;
 if(reusePanel){
  for(const child of [...target.children])
   if(child!==stablePanel&&child!==pinnedOwnerPanel&&
    !(keepNavigation&&(child===header||child===tabs)))child.remove();
 }else if(pinnedOwnerPanel){
  for(const child of [...target.children])if(child!==pinnedOwnerPanel)child.remove();
 }else target.replaceChildren();
 const chapterTitle=(key,ru)=>bookChapterTitle(key,ru,copy);
 const index=Math.max(0,bookPages.findIndex(([name])=>name===page));
 const chosen=bookPages[index][0],prior=bookPages[(index+bookPages.length-1)%bookPages.length][0],
  next=bookPages[(index+1)%bookPages.length][0];
 target.setAttribute('role','region');
 // The chapter count is generated state, not part of an editable D1 label.
 const bookTitleText=make('span',{class:'stage-book-title-text',
  text:document.documentElement?.lang==='en'?'HERO BOOK':'КНИГА ГЕРОЯ'});
 if(bookTitleText.dataset?.bookEditorialKey)
  bookTitleText.dataset.ownerCopyKey=bookTitleText.dataset.bookEditorialKey;
 const adjacent=id=>chapterTitle(id,bookPages.find(([key])=>key===id)[1]);
 const number=String(index+1).padStart(2,'0');
 const bookHeader=keepNavigation?header:make('div',{class:'stage-attribute-head'},[
  make('button',{type:'button',class:'stage-book-arrow',text:'‹','data-book-aria-action':'previous','data-folio':adjacent(prior),
   onclick:()=>onPage(prior),'aria-label':document.documentElement?.lang==='en'?'Previous page':'Предыдущая страница'}),
  make('div',{class:'stage-book-heading'},[
   make('span',{class:'stage-book-title-line'},[bookTitleText,
    make('span',{class:'stage-book-title-count',text:' · '+(index+1)+' / 6','data-folio':number+'  /  '+String(bookPages.length).padStart(2,'0')})]),
   make('strong',{'data-folio':number,text:chapterTitle(chosen,bookPages[index][1])})]),
  make('button',{type:'button',class:'stage-book-arrow',text:'›','data-book-aria-action':'next','data-folio':adjacent(next),
   onclick:()=>onPage(next),'aria-label':document.documentElement?.lang==='en'?'Next page':'Следующая страница'}),
  make('button',{type:'button',text:'✕',class:'stage-book-close','data-book-aria-action':'close',onclick:onClose,
   'aria-label':document.documentElement?.lang==='en'?'Return to portrait':'Вернуть портрет'})
 ]);
 if(!keepNavigation){
  if(reusePanel)target.insertBefore(bookHeader,stablePanel);
  else target.append(bookHeader);
 }
 const headingTitle=target.querySelector?.('.stage-book-heading strong');
 if(headingTitle&&!keepNavigation)guideLabel(headingTitle,'chapter.'+chosen,
  bookPages[index][1],bookEnglish[bookPages[index][1]]||bookPages[index][1],
  copyOptions);
 const nav=keepNavigation?tabs:make('nav',{class:'stage-attribute-tabs',role:'tablist','data-book-aria-action':'tabs','aria-label':document.documentElement?.lang==='en'?'Hero Book chapters':'Разделы книги героя'});
 if(!keepNavigation)for(const [name,label] of bookPages){
  const button=make('button',{
   type:'button',role:'tab',text:chapterTitle(name,label),id:'stageBookTab_'+name,
   'aria-controls':'stageBookPanel','aria-selected':String(chosen===name),
   'aria-pressed':String(chosen===name),'data-book-page':name,
   class:chosen===name?'chosen':'',
   onclick:event=>{
    if(event.target?.closest?.('.wiki-inline-input'))return;
    onPage(name);
   }
  });
  if(canEdit&&typeof onTextEdit==='function'){
   const display=chapterTitle(name,label);
   const caption=make('span',{class:'stage-book-tab-copy',text:display});

   const edit=event=>{
    event.preventDefault();event.stopPropagation();
    onTextEdit(caption,'chapter.'+name,
     document.documentElement?.lang==='en'?'en':'ru',display);
   };
   caption.addEventListener('dblclick',edit);
   root.PandoraOwnerTouchEdit?.(caption,edit,{interactive:true});
   caption.tabIndex=0;caption.setAttribute('aria-keyshortcuts','F2');
   caption.addEventListener('keydown',event=>{if(event.key==='F2')edit(event)});
   button.replaceChildren(caption);
   let pending=null;
   button.addEventListener('click',event=>{
    if(!event.detail||!caption.contains(event.target)||event.target.closest?.('input,textarea,select'))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(pending){clearTimeout(pending);pending=null;return}
    pending=setTimeout(()=>{pending=null;if(button.isConnected&&!button.disabled)button.click()},500);
   },true);
   nav.append(button);
  }else nav.append(button);
 }
 if(!keepNavigation){
  if(reusePanel)target.insertBefore(nav,stablePanel);
  else target.append(nav);
 }
 const body=make('div',{class:'stage-attribute-scroll stage-book-page',
  id:'stageBookPanel',role:'tabpanel','aria-labelledby':'stageBookTab_'+chosen,
  'data-book-visible':chosen});
 if(chosen==='summary')summaryPage(body,modifiers,copyOptions);
 if(chosen==='attack')attackPage(body,modifiers,items,document.documentElement?.lang==='en',
  {...copyOptions,buffs,onBuff,gameTerms,skillIconForId});
 if(chosen==='defense')defensePage(body,modifiers,document.documentElement?.lang==='en',
  {...copyOptions,buffs,gameTerms});
 if(chosen==='buffs')buffsPage(body,buffOptions);
 if(chosen==='effects')skillEffectsPage(body,{modifiers,gameTerms,skillIconForId,
  remakedBuffRows,availability,combatSkillCards,heroJobKey,heroLevel,heroMasteries,
   heroBranchCaps,heroWeaponKind,heroHasShield,onItem,onSkill,...copyOptions});
 if(chosen==='recovery'){
  const english=document.documentElement?.lang==='en';
  const percent=modifiers?.potion?.percent;
  const potions=make('section',{class:'stage-attribute-row stage-potion-book'});
  potions.append(make('strong',{text:english?'Potion effects':'Эффекты зелий'}));
  potions.append(make('label',{class:'stage-book-check'},[
   make('input',{type:'checkbox','data-book-setting':'potionEffectsEnabled',
    checked:buffs.potionEffectsEnabled===true,
    onchange:event=>onBuff('potionEffectsEnabled',event.target.checked)}),
   make('span',{text:english?'Show potion recovery':'Показывать восстановление от зелий'})]));
  const known=root.PandoraOSCalculator?.potionPreview?.({
   enabled:buffs.potionEffectsEnabled===true,
   potionRate:percent??null,maxHp:modifiers?.hp??null
  })||[];
  const shown=known.filter(x=>x.current);
  for(const entry of shown){
   const item=entry.id==null?null:itemById(entry.id);
   const row=make(item?'button':'div',{class:'stage-potion-item',
    ...(item?{type:'button','data-book-source-aria':'itemEncyclopediaPrefix',
     'data-book-source-name':item.name||entry.ru,
     'aria-label':(english?'Open in encyclopedia: ':'Открыть в энциклопедии: ')+(item.name||entry.ru),
     onclick:()=>onItem(entry.id)}:{})});
   const label=sourceText('span',item?.name||
    (english?(entry.en||entry.ru):(entry.ru||entry.en))||
    (english?'Potion':'Зелье'),{class:'stage-potion-name'});
   if(item){
    const source=icon(item);
    if(source){
     const picture=make('img',{src:source,alt:'',loading:'lazy'});
     picture.onerror=()=>picture.remove();
     row.append(picture);
    }
   }
   row.append(label,make('strong',{text:entry.value==null?'—':
    String(entry.value)+(entry.enabled?(english?' HP':' ОЗ'):'')}));
   potions.append(row);
  }
  if(!shown.length)potions.append(make('p',{class:'muted',
   text:english?'No potion values are available yet.':'Для текущих зелий ещё нет доступных значений.'}));
  body.append(potions);
  const manaItems=modifiers?.consumableRecovery?.rows||[];
  if(manaItems.length){
   const mana=make('section',{class:'stage-attribute-row stage-mana-consumables'});
   mana.append(make('strong',{text:english?'MP recovery items':'Предметы восстановления ОМ'}));
   for(const entry of manaItems){
    const item=itemById(entry.id);
    const row=make(item?'button':'div',{class:'stage-potion-item',
     ...(item?{type:'button','data-book-source-aria':'itemEncyclopediaPrefix',
      'data-book-source-name':item?.name||entry.name,
      'aria-label':(english?'Open in encyclopedia: ':'Открыть в энциклопедии: ')+(item?.name||entry.name),
      onclick:()=>onItem(entry.id)}:{})});
    if(item){
     const src=icon(item);
     if(src){const picture=make('img',{src,alt:'',loading:'lazy'});
      picture.onerror=()=>picture.remove();row.append(picture);}
    }
    row.append(sourceText('span',item?.name||entry.name,{class:'stage-potion-name'}),
     make('strong',{text:(entry.hp>0?entry.hp+(english?' HP + ':' ОЗ + '):'')+entry.mp+(english?' MP':' ОМ')}));
    mana.append(row);
   }
   mana.append(make('p',{class:'stage-periodic-hint',
    text:english?'Effect on use. Potion effectiveness is not applied to MP.':'Эффект при использовании. Бонус эффективности зелий к ОМ не применён.'}));
   body.append(mana);
  }
  const lifeItems=modifiers?.consumableRecovery?.healthRows||[];
  if(lifeItems.length){
   const health=make('details',{class:'stage-attribute-row stage-health-consumables'});
   health.append(make('summary',{text:(english?'HP recovery items':'Предметы восстановления ОЗ')}));
   for(const entry of lifeItems){
    const item=itemById(entry.id);
    const row=make(item?'button':'div',{class:'stage-potion-item',
     ...(item?{type:'button','data-book-source-aria':'itemEncyclopediaPrefix',
      'data-book-source-name':item?.name||entry.name,
      'aria-label':(english?'Open in encyclopedia: ':'Открыть в энциклопедии: ')+(item?.name||entry.name),
      onclick:()=>onItem(entry.id)}:{})});
    if(item){
     const src=icon(item);
     if(src){const picture=make('img',{src,alt:'',loading:'lazy'});
      picture.onerror=()=>picture.remove();row.append(picture)}
    }
    row.append(sourceText('span',item?.name||entry.name,{class:'stage-potion-name'}),
     make('strong',{text:entry.hp+(english?' HP':' ОЗ')}));
    health.append(row);
   }
   body.append(health);
  }
 }
 if(chosen==='recovery'){
  const english=document.documentElement?.lang==='en';
  const cures=modifiers?.statusCures?.rows||[];
  if(cures.length){
   const panel=make('details',{class:'stage-attribute-row stage-status-cures'});
   panel.append(make('summary',{text:(english?'Remove status effects':'Снятие состояний')}));
   for(const entry of cures){
    const item=itemById(entry.id);
    const row=make(item?'button':'div',{class:'stage-potion-item',
     ...(item?{type:'button','data-book-source-aria':'itemEncyclopediaPrefix',
      'data-book-source-name':item?.name||entry.name,
      'aria-label':(english?'Open in encyclopedia: ':'Открыть в энциклопедии: ')+(item?.name||entry.name),
      onclick:()=>onItem(entry.id)}:{})});
    if(item){
     const source=icon(item);
     if(source){const picture=make('img',{src:source,alt:'',loading:'lazy'});
      picture.onerror=()=>picture.remove();row.append(picture);}
    }
    row.append(sourceText('span',item?.name||entry.name,{class:'stage-potion-name'}),
     sourceText('strong',(english?entry.conditionsEn:entry.conditions).join(', ')));
    panel.append(row);
   }
   body.append(panel);
  }
  const consumableSkills=modifiers?.consumableSkills?.rows||[];
  if(consumableSkills.length){
   const section=make('details',{class:'stage-attribute-row stage-consumable-skills'});
   section.append(make('summary',{text:(english?
    'Items that activate skills':'Предметы, активирующие умения')}));
   for(const entry of consumableSkills){
    const item=itemById(entry.id);
    const displayName=item?.name||entry.name;
    // Navigation and skill previews must be independent keyboard targets.
    const row=make('div',{class:'stage-potion-item'});
    const itemLink=make(item?'button':'span',{
     class:'stage-potion-source',
     ...(item?{type:'button','data-book-source-aria':'itemOpenPrefix',
      'data-book-source-name':displayName,
      'aria-label':(english?'Open item: ':
      'Открыть предмет: ')+displayName,onclick:()=>onItem(entry.id)}:{})
    });
    if(item){
     const src=icon(item);
     if(src){const picture=make('img',{src,alt:'',loading:'lazy'});
      picture.onerror=()=>picture.remove();itemLink.append(picture);}
    }
    itemLink.append(sourceText('span',displayName,{class:'stage-potion-name'}));
    // Each activated skill has its own OS source tooltip. A single
    // concatenated string cannot reveal individual descriptions on hover.
    const skillNames=make('strong',{class:'stage-consumable-skill-names'});
    for(const [index,skill] of entry.skills.entries()){
     if(index)skillNames.append(make('span',{class:'stage-skill-separator',text:' · '}));
     const source=gameTerms.skills?.[String(skill.id)];
     const translated=gameTerms.englishSkills?.[String(skill.id)];
     const name=english?(translated?.n||source?.name||skill.name):
      (source?.name||skill.name);
     const badge=sourceText('span',name,{class:'stage-consumable-skill-name',
      tabindex:0,'data-triggered-skill-id':skill.id});
     const description=english?(translated?.d||source?.desc):(source?.desc);
     if(!root.PandoraSkillPreview?.attach(badge,skill.id))
      root.PandoraGuideTooltip?.attach(badge,
       description|| (english?'No description in the game catalog.':
        'Описание умения пока отсутствует в игровом каталоге.'),
       {hoverDelay:450});
     skillNames.append(badge);
    }
    row.append(itemLink,skillNames);
    section.append(row);
   }
   body.append(section);
  }
 }
 decorateChapterCaptions(body,chosen,copyOptions);
 collapseBookSections(body,chosen);
 if(skillMoreOpen)for(const detail of body.querySelectorAll('details[data-book-skill-more]')){
  if(skillMoreOpen.has(detail.dataset.bookSkillMore))
   detail.open=skillMoreOpen.get(detail.dataset.bookSkillMore);
 }
 // Section headings may have been bound before collapseBookSections moved
 // them into a native summary. Resolve ancestry after their final mount.
 if(canEdit)for(const caption of body.querySelectorAll?.('summary [data-guide-key]')||[])
  guardBookSummaryCaption(caption);
 // Existing chapter tabs and guide labels already own a dedicated editor.
 // Suppress generic pencils there and on actionable game/item controls.
 for(const node of body.querySelectorAll?.('[data-book-editorial-key]')||[]){
  if(node.closest('[data-guide-key],.stage-guide-actions,.stage-book-tab-owner,button,[role="button"],.stage-potion-item,.stage-item-row,.stage-skill-card')||
   node.querySelector('button,input,select,[role="button"]')){
   node.removeAttribute('data-book-editorial-key');continue;
  }
  node.setAttribute('data-owner-copy-key',node.dataset.bookEditorialKey);
 }
 if(reusePanel){
  if(!(keepNavigation&&refreshLiveBookChapter(stablePanel,body,chosen)))
   stablePanel.replaceChildren(...body.childNodes);
  stablePanel.scrollTop=storedScroll;
 }else target.append(body);
 // Owner-only, collapsed accessibility editing; no label pencils or
 // duplicate D1 action keys. Keep open drafts mounted on page/rerender.
 let ownerPanel=pinnedOwnerPanel;
 if(canEdit&&typeof onTextEdit==='function'){
  const language=document.documentElement?.lang==='en'?'en':'ru';
  if(ownerPanel&&ownerPanel.dataset.bookAriaLocale!==language&&
   !ownerPanel.querySelector('.wiki-inline-input,[data-owner-text-field]')){
   ownerPanel.remove();ownerPanel=null;
  }
  if(!ownerPanel){
   ownerPanel=make('details',{class:'studio-owner-interface-editor stage-book-a11y-owner'});
   ownerPanel.id='ownerBookAccessibilityCopy';
   ownerPanel.dataset.bookAriaLocale=language;
   const [,headingRu,headingEn]=bookA11yPanelCopyRows[0];
   const ownerHeading=make('span',{class:'stage-book-a11y-panel-heading',
    text:language==='en'?headingEn:headingRu});
   ownerPanel.append(make('summary',{},[ownerHeading]));
   guideLabel(ownerHeading,'book-aria.owner-panel-heading',
    headingRu,headingEn,copyOptions);
   ownerHeading.tabIndex=0;
   const rows=make('div',{class:'studio-owner-interface-fields'});
   for(const spec of bookAccessibilitySpecs()){
    const caption=make('span',{class:'studio-owner-interface-value',
     'data-book-a11y-owner':spec.id});
    caption.tabIndex=0; // F2 must be reachable without a pointer.
    guideLabel(caption,spec.key,spec.ru,spec.en,copyOptions);
    rows.append(make('div',{class:'studio-owner-interface-row'},[
     make('span',{class:'studio-owner-interface-name',
      text:language==='en'?spec.en:spec.ru}),caption
    ]));
   }
   ownerPanel.append(rows);
  }
  target.append(ownerPanel);
 }else ownerPanel?.remove();
 refreshBookAccessibility(target,copy,chosen);
 mountedBooks.set(target,{panel:reusePanel?stablePanel:body,header:bookHeader,tabs:nav,
  identity,heroIdentity,copySnapshot});
}
root.PandoraStageAttributes=Object.freeze({render,bookPages,bookText,bookEditorialKey,
 bookEditorialDefaults:bookEnglish,buffStatusCopyRows,buffRequirementCopyRows,
 bookRegionCopyRows,bookSourceActionCopyRows,bookPhoenixProcCopyRows,
 bookHealingActionCopyRows,
 bookScalingActionCopyRows,bookSkillDetailCopyRows,bookChapterCaptionCopyRows,
 bookA11yPanelCopyRows,bookAccessibleAliasRows,
 refreshAccessibility:refreshBookAccessibility,resetDisclosureState,
 summaryRows,attackChapterGroups,defenseChapterGroups,
 gameSkillName,gameBranchName,gameClassName});
})(typeof window==='undefined'?globalThis:window);
