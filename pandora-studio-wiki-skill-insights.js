(function(root){
'use strict';
// Encyclopedic, read-only projection of already source-verified OS models.
// The Book must not repeat general catalog mechanics as character statistics.
// Do not infer final damage, proc chance, duration or actual inventory.
const methods=Object.freeze([
 ['complexSkillSourcePreview',null],
 ['statusApplicationPreview',null],
 ['enemyDebuffPreview',null],
 ['tacticalSkillPreview',null],
 ['rangedAmmoPreview',{weaponKind:'BOW'}],
 ['rangedAmmoPreview',{weaponKind:'CROSSBOW'}],
 ['combatTechniquePreview',{weaponKind:'2H_SWORD'}],
 ['specializedSkillPreview',null],
 ['supportEffectPreview',null],
 ['situationalSkillPreview',{weaponKind:'LANCE'}],
 ['skillExecutionChains',null],
 ['skillExecutionChains',{onHit:true}],
 ['craftingSkillPreview',null],
 ['trapSkillCostPreview',null],
 ['songSkillPreview',null]
]);
const cache=new WeakMap();
// Source objects can be updated in place by the owner editor. Fingerprint the
// reachable skill actions and relevant class caps to invalidate stale proofs
// without scanning all catalog records for every Encyclopedia lookup.
const evidenceLinkKinds=new Set([
 'EP_SKILL_EXEC','EP_SKILL_EXEC_COUNT','EP_SKILL_EXEC_DIFFUSION',
 'EP_SKILL_PARRY_COUNTER','EP_ATTACK_BLOCK_BREAK',
 'EP_ONHIT_SKILL_EXEC','EP_ONHIT_SKILL_EXEC_CHANGE_BA',
 'EP_ONHIT_CASTING_TARGET'
]);
function evidenceRevision(catalog,classes,id){
 const seen=new Set(),pending=[id],nodes=[],jobs=new Set();
 if(id===260006002)pending.push(260006001);
 while(pending.length&&seen.size<128){
  const current=pending.shift();
  if(!Number.isSafeInteger(current)||current<=0||seen.has(current))continue;
  seen.add(current);
  const skill=catalog[String(current)];
  nodes.push([current,skill??null]);
  if(!skill||typeof skill!=='object')continue;
  for(const job of Object.keys(skill.classes||{}))jobs.add(job);
  if(Number.isSafeInteger(skill.prereq)&&skill.prereq>0)
   pending.push(skill.prereq);
  for(const fx of Array.isArray(skill.funcs)?skill.funcs:[]){
   if(!evidenceLinkKinds.has(fx?.ep))continue;
   const target=fx.fv1?.[3];
   if(Number.isSafeInteger(target)&&target>0)pending.push(target);
  }
 }
 return JSON.stringify([nodes,[...jobs].sort().map(job=>
  [job,classes[job]?.branchCaps??null])]);
}
// Official November 13 game patch: source-pinned gameplay explanations.
// These are mechanics verified in news #9, NOT calculated final damage.
function officialPatchNotes(skill,catalog){
 const id=Number(skill?.id),effects=Array.isArray(skill?.funcs)?skill.funcs:[];
 const has=ep=>effects.some(x=>x?.ep===ep);
 // Linked source-only claims need the exact canonical child, not merely a
 // similarly shaped record placed under its map key.
 const childHas=(target,ep)=>{
  const child=catalog?.[String(target)];
  return child?.id===target&&child.learnable===false&&
   Array.isArray(child.funcs)&&child.funcs.some(x=>x?.ep===ep);
 };
 // Comparative release notes must retain their verified original duration.
 const previous=(target,cast,cooldown=null)=>{
  const parent=catalog?.[String(target)];
  return parent?.id===target&&parent.learnable===true&&
   parent.cast===cast&&(cooldown===null||parent.cooldown===cooldown);
 };
 const note=(ru,en)=>[{ru,en,editorialKey:'osPatch'+id}],none=[];
 if([320006001,320006002].includes(id)&&skill.name==='Воодушевление'&&
    skill.skillType==='ALLY'&&has('EP_SKILL_DELAY_FIN'))
  return note('Умение можно применять и на самого персонажа.',
   'This skill can now be cast on yourself.');
 if([340001001,340003001,340004001].includes(id)&&
    skill.skillType==='TOGGLE'&&has('EP_UNABLE_CAST'))
  return note('Во время действия этой песни теперь разрешено использовать зелья.',
   'Potions can now be used while this song is active.');
 if(id===440009001&&skill.name==='Немая буря'&&
    effects.some(x=>x?.ep==='EP_SKILL_EXEC'&&x.fv1?.[3]===440009002)&&
    childHas(440009002,'EP_DESTINED_KNOCKBACK'))
  return note('Умение периодически стягивает противников к центру. Число срабатываний зависит от мастерства и достигает трёх при 87 ед. мастерства. Потеря ОМ за одно срабатывание уменьшена.',
   'This skill periodically pulls enemies toward the center. The number of triggers scales with mastery, reaching three at 87 mastery. MP loss per trigger was reduced.');
 if(id===440011001&&skill.name==='Чума'&&skill.skillType==='ENEMY'&&
    effects.some(x=>x?.ep==='EP_SKILL_EXEC'&&x.fv1?.[3]===440011002)&&
    childHas(440011002,'EP_CAUSE_EVIL')&&
    childHas(440011002,'EP_CAUSE_DISEASE'))
  return note('Умение теперь применяется на выбранного противника.',
   'This skill now targets a selected enemy.');
 if(id===420004002&&skill.name==='По следам ветра'&&
    skill.charLevel===50&&skill.prereq===420004001&&skill.cast===1&&
    skill.classes?.CONJURER===1&&has('EP_ALL_RESISTANCE_CONST')&&
    previous(420004001,5))
  return note('Улучшенная версия Заклинателя с 50-го уровня: подготовка 1 с вместо 5 с; дополнительное сопротивление стихиям растёт с Силой духа (СД). Точное итоговое сопротивление проверяйте в расчётах персонажа.',
   'Conjurer level-50 upgrade: 1 s cast instead of 5 s; additional elemental resistance scales with Spirit. See character calculations for the actual result.');
 if(id===420005002&&skill.name==='Летящее лезвие'&&
    skill.charLevel===50&&skill.prereq===420005001&&
    skill.cast===2&&skill.cooldown===12&&skill.classes?.CONJURER===1&&
    previous(420005001,3.5,10))
  return note('Улучшенная версия Заклинателя с 50-го уровня: подготовка 2 с вместо 3,5 с; перезарядка 12 с вместо 10 с.',
   'Conjurer level-50 upgrade: cast reduced from 3.5 s to 2 s; cooldown increased from 10 s to 12 s.');
 if(id===420007101&&skill.name==='Песчаная буря'&&
    skill.charLevel===50&&skill.prereq===420007001&&skill.cast===4&&
    effects.some(x=>x?.ep==='EP_SKILL_EXEC'&&x.fv1?.[3]===420007102)&&
    childHas(420007102,'EP_ELEMENT_DAMAGE')&&
    previous(420007001,7))
  return note('На 50-м уровне Заклинателю доступна усиленная версия: время подготовки 4 с вместо 7 с и повышенный урон.',
   'At level 50, Conjurer gains an improved version with a 4 s cast instead of 7 s and increased damage.');
 return none;
}

// Some OS entries advertise learnable=true but have no class acquisition
// path or require mastery beyond every current class cap. Present their
// source-limited status ONLY in Wiki, never as a build buff or final effect.
function accessNotice(skill,skillCatalog,classes){
 if(skill.id===260006002){
  const main=skillCatalog?.['260006001'];
  const effects=record=>(record?.funcs||[]).map(f=>
   [f.ep,f.dir,f.fv1,f.fv2]);
  if(skill.learnable!==true||skill.skillType!=='MYSELF'||
   skill.branch!=='exorcism'||Object.keys(skill.classes||{}).length||
   !main||main.id!==260006001||!main.learnable||
   main.skillType!=='PARTY_ALL'||main.branch!=='exorcism'||
   !Object.values(main.classes||{}).some(Boolean)||
   skill.funcs?.length!==2||
   effects(skill).some((row,i)=>row[0]!==[
    'EP_AVOIDANCE_CONST','EP_AVOIDANCE_SCALE'][i]||
    row[1]!=='TARGET'||JSON.stringify(row[2])!==JSON.stringify([0,0,0,15])||
    JSON.stringify(row[3])!==JSON.stringify([0,0,0,0]))||
   JSON.stringify(effects(skill))!==JSON.stringify(effects(main)))
   return null;
  return {kind:'no-class-variant',relatedSkillId:260006001,
   ru:'У этой версии умения нет профессий, которым она назначена в текущих данных игры. У основного «Помощь ветра» есть список профессий и тот же эффект. Не следует прибавлять его второй раз; отдельный способ изучения этой версии не подтверждён.',
   en:'This skill variant has no assigned classes in current game data. The main Speedy Gale skill has classes and the same effect. Do not stack this variant as a second bonus; a separate learning path is not verified.'};
 }
 if(skill.id!==300001001&&skill.id!==300002001)return null;
 const physical=skill.id===300001001;
 const effect=skill.funcs?.[0];
 const expected=physical?'EP_SPECIAL_WARDING':'EP_ELEMENT_BARRIER';
 const value=physical?[0,0,0,100]:[0,0,0,1];
 if(skill.learnable!==true||skill.skillType!=='ENEMY'||
  skill.branch!=='benevolence'||skill.branchRaw!=='PRAYER'||
  skill.reqs?.length!==1||skill.reqs[0]?.branch!=='benevolence'||
  skill.reqs[0]?.amount!==102||skill.funcs?.length!==1||
  effect?.ep!==expected||effect?.dir!=='TARGET'||
  JSON.stringify(effect.fv1)!==JSON.stringify(value)||
  JSON.stringify(effect.fv2)!==JSON.stringify(physical?[0,0,0,1]:[0,0,0,0]))
  return null;
 const permitted=Object.entries(skill.classes||{}).filter(([,allowed])=>allowed===1);
 if(!permitted.length||permitted.some(([job])=>
  !Number.isSafeInteger(classes[job]?.branchCaps?.benevolence)))return null;
 const max=Math.max(...permitted.map(([job])=>classes[job].branchCaps.benevolence));
 if(max>=102)return null;
 return {kind:'above-class-cap',required:102,maximum:max,
  ru:'По игровым данным для изучения требуется мастерство «Исцеление» 102, а наибольший предел профессии в текущем каталоге — '+max+'. Обычный путь изучения с такими пределами недоступен. Особые способы получения этого умения не подтверждены.',
  en:'The game files require Healing mastery 102, but the highest class limit in the current catalog is '+max+'. Ordinary learning is not possible within these caps. Special acquisition methods are unverified.'};
}
// Two OS Toxify variants had a verified material cost but no Wiki evidence.
// Pin the complete skill action signature: any drift disables this insight,
// rather than inventing an item, count, damage, or duration.
function poisonItemSource(skill){
 const upgraded=skill.id===220001003;
 if(skill.id!==220001001&&!upgraded)return null;
 const rank=upgraded?61:12,previous=upgraded?220001001:null;
 const same=(f,ep,dir,fv1,fv2)=>
  f?.ep===ep&&f?.dir===dir&&
  JSON.stringify(f.fv1)===JSON.stringify(fv1)&&
  JSON.stringify(f.fv2)===JSON.stringify(fv2);
 const zero=[0,0,0,0];
 if(skill.learnable!==true||skill.skillType!=='MYSELF'||
  skill.branch!=='alchemy'||skill.charLevel!==0||
  skill.prereq!==previous||skill.mana!==15||skill.cast!==2||
  skill.cooldown!==10||skill.reqs?.length!==1||
  skill.reqs[0]?.branch!=='alchemy'||skill.reqs[0]?.amount!==rank||
  skill.funcs?.length!==3||
  !same(skill.funcs[0],'EP_AURAPOISON_CONSTANT','TARGET',
   upgraded?[0,10,15,6]:[0,10,5,5],zero)||
  !same(skill.funcs[1],'EP_CONSUME_ITEM','CASTER',
   [0,0,0,50056],[0,0,0,1])||
  !same(skill.funcs[2],'EP_LOST_CHANGE_WEAPON','TARGET',zero,zero))
  return null;
 return {notes:[{
  ru:'Эффект яда прекращается при смене оружия.',
  en:'The poison effect ends when changing weapons.',
  editorialKey:'osSourcePoison'+skill.id
 }],paths:[],extra:[{type:'requiredItem',count:1,itemId:50056}],
  sourceOnly:true,finalAmount:null};
}
// Four OS hymns launch an area action and then a recipient-side effect.
// This source whitelist documents links, not server timing or final combat.
const hymnProofs=Object.freeze({
 340001001:{area:340001002,final:340001003,req:[['hymn',8]],
  previous:null,move:0,mana:30,effects:[
   ['EP_TOHIT_CONST',[13,0,13,4]],['EP_AVOIDANCE_CONST',[13,0,13,4]]],
  ru:'Создаёт область, повышающую точность и уклонение союзников.',
  en:'Creates an area that raises allies’ accuracy and evasion.'},
 340001004:{area:340001005,final:340001006,req:[['hymn',8]],
  previous:340001001,move:225,mana:30,effects:[
   ['EP_TOHIT_CONST',[13,0,13,4]],['EP_AVOIDANCE_CONST',[13,0,13,4]]],
  ru:'Улучшенная версия создаёт область, повышающую точность и уклонение союзников, а также ускоряет исполнителя.',
  en:'Upgraded song: raises allies’ accuracy and evasion in an area and increases the performer’s movement speed.'},
 340003001:{area:340003002,final:340003003,
  req:[['benevolence',61],['hymn',30]],previous:null,move:225,mana:33,
  effects:[['EP_DAMAGE_CLEAR',[60,0,30,10]]],
  ru:'Создаёт область с защитой союзников от слабых попаданий.',
  en:'Creates an area that protects allies from weak hits.'},
 340004001:{area:340004002,final:340004003,
  req:[['blessing',71],['hymn',30]],previous:null,move:225,mana:33,
  effects:[['EP_SKILL_BENCH_FIN',[-28,0,-17,-5]],
   ['EP_ELEMENT_DAMAGE_SCALE',[8,0,8,4]]],
  ru:'Создаёт область, усиливающую стихийный урон и сокращающую перезарядку умений союзников.',
  en:'Creates an area that boosts allies’ elemental damage and shortens skill cooldowns.'}
});
function hymnChainEvidence(skill,catalog,classes){
 const p=hymnProofs[skill.id];if(!p)return null;
 const zero=[0,0,0,0];
 const same=(f,ep,dir,v1,v2=zero)=>f?.ep===ep&&f.dir===dir&&
  JSON.stringify(f.fv1)===JSON.stringify(v1)&&
  JSON.stringify(f.fv2)===JSON.stringify(v2);
 if(skill.learnable!==true||skill.skillType!=='TOGGLE'||
  skill.branch!=='hymn'||skill.charLevel!==0||
  skill.prereq!==p.previous||skill.mana!==p.mana||
  skill.cast!==0||skill.cooldown!==5||
  JSON.stringify(skill.reqs?.map(r=>[r.branch,r.amount]))!==JSON.stringify(p.req)||
  skill.funcs?.length!==4||
  !same(skill.funcs[0],'EP_SKILL_EXEC_COUNT','TARGET',
   [0,0,0,p.area],[0,0,0,4])||
  !same(skill.funcs[1],'EP_MOVESPEED_CONST','CASTER',[0,0,p.move,0])||
  !same(skill.funcs[2],'EP_TOGGLE','CASTER',[0,0,-20,50],[0,0,0,5])||
  !['EP_STATE_CHANT','EP_UNABLE_CAST'].some(ep=>
   same(skill.funcs[3],ep,'CASTER',zero))||
  (p.previous!=null&&catalog?.[String(p.previous)]?.id!==p.previous))
  return null;
 // Raw classes lists can be broad; at least one current job must meet
 // ALL of the genuine acquisition caps. The open build is irrelevant here.
 if(!Object.entries(classes||{}).some(([job,entry])=>
  skill.classes?.[job]===1&&p.req.every(([branch,rank])=>
   Number.isSafeInteger(entry?.branchCaps?.[branch])&&
   entry.branchCaps[branch]>=rank)))return null;
 const area=catalog?.[String(p.area)],end=catalog?.[String(p.final)];
 if(area?.id!==p.area||area.learnable!==false||
  area.skillType!=='SPHERE'||area.branch!=='hymn'||
  area.funcs?.length!==1||
  !same(area.funcs[0],'EP_SKILL_EXEC','TARGET',[0,0,0,p.final])||
  end?.id!==p.final||end.learnable!==false||
  end.skillType!=='ALLY'||end.branch!=='hymn'||
  end.funcs?.length!==p.effects.length||
  !p.effects.every(([ep,vector],i)=>
   same(end.funcs[i],ep,'TARGET',vector)))return null;
 return {notes:[{ru:p.ru,en:p.en,editorialKey:'osSourceHymn'+skill.id}],
  paths:[[skill.id,p.area,p.final]],
  extra:[],pathKind:'hymn',sourceOnly:true,finalAmount:null};
}
// An exact, source-only note for the current level-50 Saboteur passive.
// The new second vector must NOT be treated as a final trap limit or damage.
function trapCapacityEvidence(skill,classes){
 if(skill.id!==240009001)return null;
 const expected=[
  ['EP_TRAP_CNT','TARGET',[0,0,5,0],[0,0,0,0]],
  ['EP_ELEMENT_DAMAGE_SCALE','TARGET',[0,0,14,0],[0,0,0,0]]
 ];
 if(skill.learnable!==true||skill.skillType!=='PASSIVE'||
  skill.element!==null||skill.branch!=='trap'||
  skill.branchRaw!=='TECHNIQUE_TRAP'||skill.charLevel!==50||
  skill.reqLevel!==0||skill.isLevelBased!==true||
  skill.prereq!==null||skill.powerStat!=='STR'||
  skill.mana!==0||skill.cast!==0||skill.cooldown!==0||
  skill.damage!==null||skill.weaponUse!==null||
  JSON.stringify(skill.aoe)!=='[0,0]'||
  JSON.stringify(skill.reqs)!=='[]'||
  JSON.stringify(skill.classes)!=='{"DISTURBANCE":1}'||
  !Number.isSafeInteger(classes?.DISTURBANCE?.branchCaps?.trap)||
  classes.DISTURBANCE.branchCaps.trap<1||
  JSON.stringify(skill.funcs?.map(f=>[f.ep,f.dir,f.fv1,f.fv2]))!==
   JSON.stringify(expected))return null;
 return {notes:[{
  ru:'С 50-го уровня это пассивное умение влияет на предел установленных ловушек и усиливает взрывающиеся ловушки в зависимости от мастерства. Точное число дополнительных ловушек и итоговый урон не подтверждены.',
  en:'From level 50, this passive affects the number of placed traps and strengthens explosive traps based on mastery. The exact extra trap count and final damage are not verified.',
  editorialKey:'osSourceTrap'+skill.id
 }],paths:[],extra:[],pathKind:'trap-passive',
  sourceOnly:true,finalAmount:null};
}
function rowsOf(result){
 if(!result||typeof result!=='object')return [];
 return ['rows','defense','magic','help','stealth','other'].flatMap(
  key=>Array.isArray(result[key])?result[key]:[]);
}
// Three composite OS spells: source-matched navigation and readable game
// mechanics belong only to the Encyclopedia, never to the Hero Book.
const compositeSkillNotes=Object.freeze({
 410002001:{
  kind:'RADIATION',element:'FIRE',branch:'element',stat:'INT',
  effects:[
   ['EP_ELEMENT_DAMAGE','TARGET',[100,0,100,50],[0,0,0,0]],
   ['EP_SKILL_EXEC','TARGET',[0,0,0,500000005],[0,0,9,9]]],
  linked:500000005,childKind:'ENEMY',childBranch:'race',
  childElement:null,childStat:'SPI',
  childEffects:[['EP_CAUSE_BURN','TARGET',[0,0,0,10],[0,0,0,100]]],
  ru:'Наносит прямой огненный урон и отдельно вызывает ожог.',
  en:'Deals direct fire damage and separately applies a burn.'},
 430053001:{
  kind:'ENEMY',element:'DARK',branch:'darkness',stat:'SPI',
  effects:[
   ['EP_ELEMENT_DAMAGE','TARGET',[40,0,40,26],[0,0,0,0]],
   ['EP_SKILL_EXEC','TARGET',[0,0,0,430053002],[0,0,0,0]]],
  linked:430053002,childKind:'ENEMY',childBranch:'darkness',
  childElement:'DARK',childStat:'SPI',
  childEffects:[
   ['EP_HEAL_LIFE_REGENERATOR','TARGET',[-4,0,-10,-4],[0,0,0,2]],
   ['EP_STOP_NATURAL_HEAL','TARGET',[0,0,0,1],[0,0,0,1]]],
  ru:'Наносит прямой урон тьмой и дополнительно влияет на восстановление ОЗ.',
  en:'Deals direct dark damage and separately changes HP recovery.'},
 410004001:{
  kind:'ENEMY',element:'FIRE',branch:'element',stat:'INT',
  effects:[
   ['EP_ELEM_DELAYED_BONUS','CASTER',[0,0,0,6],[0,0,0,180]],
   ['EP_ELEMENT_DAMAGE','TARGET',[90,0,180,29],[0,0,0,0]]],
  ru:'Вызывает отложенный огненный взрыв. Его мощность зависит от задержки.',
  en:'Causes a delayed fire explosion whose power depends on the delay.'}
});
const sameGameEffect=(actual,expected)=>actual?.ep===expected[0]&&
 actual.dir===expected[1]&&
 JSON.stringify(actual.fv1)===JSON.stringify(expected[2])&&
 JSON.stringify(actual.fv2)===JSON.stringify(expected[3]);
function compositeActionEvidence(skill,skillCatalog){
 const spec=compositeSkillNotes[skill.id];if(!spec)return null;
 if(skill.learnable!==true||skill.skillType!==spec.kind||
  skill.element!==spec.element||skill.branch!==spec.branch||
  skill.powerStat!==spec.stat||!Array.isArray(skill.funcs)||
  skill.funcs.length!==spec.effects.length||
  !skill.funcs.every((fx,i)=>sameGameEffect(fx,spec.effects[i])))
  return null;
 const child=spec.linked!=null?skillCatalog[String(spec.linked)]:null;
 if(spec.linked!=null&&(child?.id!==spec.linked||
  child.learnable!==false||child.skillType!==spec.childKind||
  child.branch!==spec.childBranch||
  child.element!==spec.childElement||child.powerStat!==spec.childStat||
  child.damage!==null||!Array.isArray(child.funcs)||
  child.funcs.length!==spec.childEffects.length||
  !child.funcs.every((fx,i)=>sameGameEffect(fx,spec.childEffects[i]))))
  return null;
 return {notes:[{ru:spec.ru,en:spec.en,
  editorialKey:'osSourceComposite'+skill.id}],
  paths:child?[[skill.id,child.id]]:[],extra:[],
  sourceOnly:true,finalAmount:null};
}

// Gameplay chains for the Encyclopedia: reuse the already pinned OS damage
// signatures wherever possible. These describe actions, NOT a cast-total
// or a new numerical Hero Book formula.
const specialLinkedProofs=Object.freeze([
  {
    "id": 213608001,
    "path": [
      {
        "id": 213608001,
        "learnable": true,
        "kind": "POINT",
        "element": "FIRE",
        "stat": "STR",
        "branch": "archery",
        "charLevel": 50,
        "prereq": null,
        "reqs": [],
        "damage": null,
        "effects": [
          [
            "EP_SKILL_EXEC",
            "TARGET",
            [
              0,
              0,
              0,
              213608002
            ],
            [
              0,
              0,
              0,
              0
            ]
          ],
          [
            "EP_CONSUME_AMMO",
            "CASTER",
            [
              0,
              0,
              0,
              0
            ],
            [
              0,
              0,
              0,
              1
            ]
          ]
        ]
      },
      {
        "id": 213608002,
        "learnable": false,
        "kind": "SPHERE",
        "element": "FIRE",
        "stat": "STR",
        "branch": "archery",
        "charLevel": 0,
        "prereq": null,
        "reqs": [],
        "damage": {
          "kernel": "element",
          "slotIndex": 1
        },
        "effects": [
          [
            "EP_CAUSE_BURN",
            "TARGET",
            [
              0,
              0,
              0,
              5
            ],
            [
              0,
              0,
              0,
              100
            ]
          ],
          [
            "EP_ELEMENT_DAMAGE",
            "TARGET",
            [
              0,
              0,
              80,
              60
            ],
            [
              0,
              0,
              0,
              0
            ]
          ]
        ]
      }
    ],
    "damageIndex": 1
  },
  {
    "id": 330061001,
    "path": [
      {
        "id": 330061001,
        "learnable": true,
        "kind": "POINT",
        "element": "HOLY",
        "stat": "INT",
        "branch": "exorcism",
        "charLevel": 0,
        "prereq": null,
        "reqs": [
          {
            "branch": "exorcism",
            "amount": 54
          }
        ],
        "damage": null,
        "effects": [
          [
            "EP_SKILL_EXEC",
            "TARGET",
            [
              0,
              0,
              0,
              330061002
            ],
            [
              0,
              0,
              0,
              0
            ]
          ]
        ]
      },
      {
        "id": 330061002,
        "learnable": false,
        "kind": "SPHERE",
        "element": "HOLY",
        "stat": "INT",
        "branch": "exorcism",
        "charLevel": 0,
        "prereq": null,
        "reqs": [],
        "damage": {
          "kernel": "element",
          "slotIndex": 1
        },
        "effects": [
          [
            "EP_MAGIC_RESISTANCE_SCALE",
            "TARGET",
            [
              0,
              0,
              0,
              -50
            ],
            [
              0,
              0,
              0,
              0
            ]
          ],
          [
            "EP_ELEMENT_DAMAGE",
            "TARGET",
            [
              50,
              0,
              50,
              5
            ],
            [
              0,
              0,
              0,
              0
            ]
          ],
          [
            "EP_ELEMENT_DAMAGE",
            "TARGET",
            [
              50,
              0,
              50,
              5
            ],
            [
              0,
              0,
              0,
              0
            ]
          ],
          [
            "EP_ELEMENT_DAMAGE",
            "TARGET",
            [
              50,
              0,
              50,
              5
            ],
            [
              0,
              0,
              0,
              0
            ]
          ]
        ]
      }
    ],
    "damageIndex": 1
  }
]);
// Exact source action signatures for Encyclopedia links only. These records
// preserve catalog fields without calculating damage against any creature.
const linkedSkillProofs=Object.freeze([
 {
  "id": 240002001,
  "path": [
   {
    "id": 240002001,
    "learnable": true,
    "kind": "POINT",
    "element": null,
    "stat": "DEX",
    "branch": "trap",
    "charLevel": 0,
    "prereq": null,
    "reqs": [
     {
      "branch": "trap",
      "amount": 26
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_CONSUME_ITEM",
      "CASTER",
      [
       0,
       0,
       0,
       65007
      ],
      [
       0,
       0,
       0,
       1
      ]
     ],
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       240002050
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_CANCEL_TRAP",
      "CASTER",
      [
       0,
       0,
       0,
       240002050
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 240002050,
    "learnable": false,
    "kind": "CIRCLE",
    "element": null,
    "stat": "DEX",
    "branch": "trap",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": {
     "kernel": "element",
     "slotIndex": 0
    },
    "effects": [
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       350,
       100,
       70,
       50
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_CAUSE_KNOCKBACK",
      "TARGET",
      [
       0,
       0,
       0,
       200
      ],
      [
       0,
       0,
       0,
       1
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
  "id": 410014001,
  "path": [
   {
    "id": 410014001,
    "learnable": true,
    "kind": "POINT",
    "element": "COLD",
    "stat": "INT",
    "branch": "element",
    "charLevel": 0,
    "prereq": null,
    "reqs": [
     {
      "branch": "element",
      "amount": 54
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       410014002
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 410014002,
    "learnable": false,
    "kind": "SPHERE",
    "element": "COLD",
    "stat": "INT",
    "branch": "element",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": {
     "kernel": "element",
     "slotIndex": 0
    },
    "effects": [
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       150,
       0,
       48,
       13
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_DESTINED_KNOCKBACK",
      "TARGET",
      [
       0,
       0,
       0,
       200
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
  "id": 410014003,
  "path": [
   {
    "id": 410014003,
    "learnable": true,
    "kind": "POINT",
    "element": "COLD",
    "stat": "INT",
    "branch": "element",
    "charLevel": 0,
    "prereq": 410014001,
    "reqs": [
     {
      "branch": "element",
      "amount": 71
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       410014004
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 410014004,
    "learnable": false,
    "kind": "SPHERE",
    "element": "COLD",
    "stat": "INT",
    "branch": "element",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": {
     "kernel": "element",
     "slotIndex": 0
    },
    "effects": [
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       200,
       0,
       110,
       13
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_DESTINED_KNOCKBACK",
      "TARGET",
      [
       0,
       0,
       0,
       200
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
  "id": 410022001,
  "path": [
   {
    "id": 410022001,
    "learnable": true,
    "kind": "BOLT",
    "element": "LIGHTNING",
    "stat": "INT",
    "branch": "element",
    "charLevel": 0,
    "prereq": null,
    "reqs": [
     {
      "branch": "element",
      "amount": 12
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       410022050
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 410022050,
    "learnable": false,
    "kind": "SPHERE",
    "element": "LIGHTNING",
    "stat": "INT",
    "branch": "element",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": {
     "kernel": "element",
     "slotIndex": 0
    },
    "effects": [
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       100,
       0,
       150,
       25
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
  "id": 420007001,
  "path": [
   {
    "id": 420007001,
    "learnable": true,
    "kind": "POINT",
    "element": "NONE",
    "stat": "SPI",
    "branch": "embody",
    "charLevel": 0,
    "prereq": null,
    "reqs": [
     {
      "branch": "embody",
      "amount": 61
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       420007002
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 420007002,
    "learnable": false,
    "kind": "SPHBOLT",
    "element": "CHARM",
    "stat": "SPI",
    "branch": "embody",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": {
     "kernel": "element",
     "slotIndex": 0
    },
    "effects": [
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       60,
       0,
       80,
       27
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_CAUSE_SLEEP",
      "TARGET",
      [
       0,
       0,
       0,
       20
      ],
      [
       40,
       0,
       40,
       0
      ]
     ],
     [
      "EP_DESTINED_KNOCKBACK",
      "TARGET",
      [
       0,
       0,
       0,
       300
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
  "id": 430001003,
  "path": [
   {
    "id": 430001003,
    "learnable": true,
    "kind": "ENEMY",
    "element": "DARK",
    "stat": "INT",
    "branch": "darkness",
    "charLevel": 45,
    "prereq": 430001001,
    "reqs": [
     {
      "branch": "darkness",
      "amount": 21
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       430001004
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 430001004,
    "learnable": false,
    "kind": "SPHERE",
    "element": "DARK",
    "stat": "INT",
    "branch": "darkness",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": {
     "kernel": "element",
     "slotIndex": 1
    },
    "effects": [
     [
      "EP_LIFE_ABSORB",
      "CASTER",
      [
       0,
       0,
       0,
       50
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       180,
       0,
       80,
       40
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
  "id": 430052002,
  "path": [
   {
    "id": 430052002,
    "learnable": true,
    "kind": "ENEMY",
    "element": "DARK",
    "stat": "SPI",
    "branch": "darkness",
    "charLevel": 45,
    "prereq": 430052001,
    "reqs": [
     {
      "branch": "darkness",
      "amount": 8
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       430052003
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 430052003,
    "learnable": false,
    "kind": "SPHERE",
    "element": "DARK",
    "stat": "SPI",
    "branch": "darkness",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": {
     "kernel": "element",
     "slotIndex": 0
    },
    "effects": [
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       5,
       0,
       5,
       15
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_CAUSE_POISON",
      "TARGET",
      [
       180,
       0,
       180,
       40
      ],
      [
       0,
       0,
       30,
       70
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
  "id": 430053003,
  "path": [
   {
    "id": 430053003,
    "learnable": true,
    "kind": "ENEMY",
    "element": "DARK",
    "stat": "SPI",
    "branch": "darkness",
    "charLevel": 45,
    "prereq": 430053001,
    "reqs": [
     {
      "branch": "darkness",
      "amount": 26
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       430053004
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 430053004,
    "learnable": false,
    "kind": "SPHERE",
    "element": "DARK",
    "stat": "SPI",
    "branch": "darkness",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": {
     "kernel": "element",
     "slotIndex": 0
    },
    "effects": [
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       40,
       0,
       40,
       26
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       430053005
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 430053005,
    "learnable": false,
    "kind": "ENEMY",
    "element": "DARK",
    "stat": "SPI",
    "branch": "darkness",
    "charLevel": 0,
    "prereq": null,
    "reqs": [],
    "damage": null,
    "effects": [
     [
      "EP_HEAL_LIFE_REGENERATOR",
      "TARGET",
      [
       -4,
       0,
       -10,
       -4
      ],
      [
       0,
       0,
       0,
       2
      ]
     ],
     [
      "EP_STOP_NATURAL_HEAL",
      "TARGET",
      [
       0,
       0,
       0,
       1
      ],
      [
       0,
       0,
       0,
       1
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
  "id": 430056001,
  "path": [
   {
    "id": 430056001,
    "learnable": true,
    "kind": "POINT",
    "element": "POISON",
    "stat": "INT",
    "branch": "darkness",
    "charLevel": 0,
    "prereq": null,
    "reqs": [
     {
      "branch": "darkness",
      "amount": 54
     }
    ],
    "damage": null,
    "effects": [
     [
      "EP_SKILL_EXEC",
      "TARGET",
      [
       0,
       0,
       0,
       430056002
      ],
      [
       0,
       0,
       0,
       0
      ]
     ]
    ]
   },
   {
    "id": 430056002,
    "learnable": false,
    "kind": "SPHERE",
    "element": "POISON",
    "stat": "INT",
    "branch": "darkness",
    "charLevel": 0,
    "prereq": null,
    "reqs": [
     {
      "branch": "darkness",
      "amount": 35
     }
    ],
    "damage": {
     "kernel": "element",
     "slotIndex": 0
    },
    "effects": [
     [
      "EP_ELEMENT_DAMAGE",
      "TARGET",
      [
       120,
       0,
       120,
       15
      ],
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      "EP_CAUSE_CURSE",
      "TARGET",
      [
       0,
       0,
       0,
       15
      ],
      [
       0,
       0,
       0,
       20
      ]
     ]
    ]
   }
  ],
  "damageIndex": 1
 },
 {
   "id": 410026001,
   "path": [
     {
       "id": 410026001,
       "learnable": true,
       "kind": "POINT",
       "element": "LIGHTNING",
       "stat": "INT",
       "branch": "element",
       "charLevel": 0,
       "prereq": null,
       "reqs": [
         {
           "branch": "element",
           "amount": 61
         },
         {
           "branch": "exorcism",
           "amount": 40
         }
       ],
       "damage": null,
       "effects": [
         [
           "EP_SKILL_EXEC",
           "TARGET",
           [
             0,
             0,
             0,
             410026002
           ],
           [
             0,
             0,
             0,
             0
           ]
         ]
       ]
     },
     {
       "id": 410026002,
       "learnable": false,
       "kind": "SPHERE",
       "element": "LIGHTNING",
       "stat": "INT",
       "branch": "element",
       "charLevel": 0,
       "prereq": null,
       "reqs": [],
       "damage": {
         "kernel": "element",
         "slotIndex": 0
       },
       "effects": [
         [
           "EP_ELEMENT_DAMAGE",
           "TARGET",
           [
             200,
             0,
             50,
             5
           ],
           [
             0,
             0,
             0,
             0
           ]
         ],
         [
           "EP_SKILL_EXEC_GETON",
           "TARGET",
           [
             0,
             0,
             0,
             410026003
           ],
           [
             0,
             0,
             0,
             0
           ]
         ],
         [
           "EP_SKILL_EXEC",
           "TARGET",
           [
             0,
             0,
             0,
             410026004
           ],
           [
             0,
             0,
             0,
             0
           ]
         ]
       ]
     },
     {
       "id": 410026004,
       "learnable": false,
       "kind": "ENEMY",
       "element": "LIGHTNING",
       "stat": "INT",
       "branch": "element",
       "charLevel": 0,
       "prereq": null,
       "reqs": [],
       "damage": null,
       "effects": [
         [
           "EP_MOVESPEED_SCALE",
           "TARGET",
           [
             0,
             0,
             0,
             -20
           ],
           [
             0,
             0,
             0,
             0
           ]
         ]
       ]
     }
   ],
   "damageIndex": 1,
   "sidecars": [
     {
       "parent": 410026002,
       "via": "EP_SKILL_EXEC_GETON",
       "node": {
         "id": 410026003,
         "learnable": false,
         "kind": "ENEMY",
         "element": "LIGHTNING",
         "stat": "INT",
         "branch": "element",
         "charLevel": 0,
         "prereq": null,
         "reqs": [],
         "damage": null,
         "effects": [
           [
             "EP_UNABLE_MOVE",
             "TARGET",
             [
               0,
               0,
               0,
               0
             ],
             [
               0,
               0,
               0,
               0
             ]
           ]
         ]
       }
     }
   ]
 },
 {
   "id": 213608001,
   "path": [
     {
       "id": 213608001,
       "learnable": true,
       "kind": "POINT",
       "element": "FIRE",
       "stat": "STR",
       "branch": "archery",
       "charLevel": 50,
       "prereq": null,
       "reqs": [],
       "damage": null,
       "effects": [
         [
           "EP_SKILL_EXEC",
           "TARGET",
           [
             0,
             0,
             0,
             213608002
           ],
           [
             0,
             0,
             0,
             0
           ]
         ],
         [
           "EP_CONSUME_AMMO",
           "CASTER",
           [
             0,
             0,
             0,
             0
           ],
           [
             0,
             0,
             0,
             1
           ]
         ]
       ]
     },
     {
       "id": 213608002,
       "learnable": false,
       "kind": "SPHERE",
       "element": "FIRE",
       "stat": "STR",
       "branch": "archery",
       "charLevel": 0,
       "prereq": null,
       "reqs": [],
       "damage": {
         "kernel": "element",
         "slotIndex": 1
       },
       "effects": [
         [
           "EP_CAUSE_BURN",
           "TARGET",
           [
             0,
             0,
             0,
             5
           ],
           [
             0,
             0,
             0,
             100
           ]
         ],
         [
           "EP_ELEMENT_DAMAGE",
           "TARGET",
           [
             0,
             0,
             80,
             60
           ],
           [
             0,
             0,
             0,
             0
           ]
         ]
       ]
     }
   ],
   "damageIndex": 1,
   "requiredWeapon": "BOW"
 }
]);
// Source evidence pins the root -> attack -> optional status chain.
// These Encyclopedia notes do not calculate a final damage packet.
const linkedSkillCopy=Object.freeze({
 213608001:{
  ru:'Выстрел расходует один боеприпас; отдельное действие наносит огненный удар и накладывает ожог.',
  en:'The shot consumes one piece of ammunition. Its linked action deals fire damage and applies a burn.'},
 330061001:{
  ru:'Действие снижает магическое сопротивление цели и содержит три отдельных световых удара.',
  en:'The action reduces the target’s magic resistance and has three separate light-damage entries.'},
 410026001:{
  ru:'Молния поражает цель; связанные эффекты отдельно ограничивают её передвижение.',
  en:'Lightning hits the target; separate linked effects restrict its movement.'}
});
function sourceLinkedEvidence(skill,catalog,classes){
 const spec=linkedSkillProofs.find(row=>row.id===skill.id)||
  specialLinkedProofs.find(row=>row.id===skill.id);
 if(!spec||!Array.isArray(spec.path)||spec.path.length<2||
  !Number.isSafeInteger(spec.damageIndex)||spec.damageIndex<1||
  spec.damageIndex>=spec.path.length)return null;
 const first=spec.path[0];
 const sameNode=(actual,node)=>actual?.id===node.id&&
  actual.learnable===node.learnable&&actual.skillType===node.kind&&
  actual.element===node.element&&actual.powerStat===node.stat&&
  actual.branch===node.branch&&actual.charLevel===node.charLevel&&
  actual.prereq===node.prereq&&
  JSON.stringify(actual.reqs)===JSON.stringify(node.reqs)&&
  JSON.stringify(actual.damage)===JSON.stringify(node.damage)&&
  actual.funcs?.length===node.effects.length&&
  node.effects.every((expected,i)=>sameGameEffect(actual.funcs[i],expected));
 if(skill.id!==first.id||skill.learnable!==true||
  !spec.path.every(node=>sameNode(catalog[String(node.id)],node)))
  return null;
 const playable=Object.entries(classes||{}).some(([job,record])=>
  skill.classes?.[job]===1&&
  first.charLevel<=55&&
  first.reqs.every(req=>Number.isSafeInteger(record?.branchCaps?.[req.branch])&&
   record.branchCaps[req.branch]>=req.amount));
 if(!playable)return null;
 if(first.prereq!=null){
  const before=catalog[String(first.prereq)];
  if(before?.id!==first.prereq||before.learnable!==true)return null;
 }
 for(let i=1;i<spec.path.length;i++){
  const parent=catalog[String(spec.path[i-1].id)];
  if(!parent?.funcs?.some(fx=>fx.ep==='EP_SKILL_EXEC'&&
   fx.dir==='TARGET'&&fx.fv1?.[3]===spec.path[i].id))return null;
 }
 const sidePaths=[];
 for(const side of spec.sidecars||[]){
  const parent=catalog[String(side.parent)];
  const target=catalog[String(side.node?.id)];
  if(!sameNode(target,side.node)||
   !parent?.funcs?.some(fx=>fx.ep===side.via&&fx.dir==='TARGET'&&
    fx.fv1?.[3]===side.node.id))return null;
  sidePaths.push([skill.id,side.parent,side.node.id]);
 }
 const hit=catalog[String(spec.path[spec.damageIndex].id)];
 if(hit?.damage?.kernel!=='element'||
  hit.funcs?.[hit.damage.slotIndex]?.ep!=='EP_ELEMENT_DAMAGE')
  return null;
 const official=linkedSkillCopy[skill.id]||{
  ru:'Умение запускает связанное действие с прямым попаданием. Другие эффекты действуют отдельно.',
  en:'The skill triggers a linked direct hit. Other effects are separate.'
 };
 return {notes:[{...official,editorialKey:'osSourceLinked'+skill.id}],
  paths:[spec.path.map(row=>row.id),...sidePaths],
  extra:[],pathKind:'damage',sourceOnly:true,finalAmount:null};
}

/**
 * Compare only published resource/timing fields across an explicit skill
 * predecessor ID. A prerequisite link is not proof of automatic replacement
 * or of final combat damage, chance, duration, or server execution.
 */
function prerequisiteParameterComparison({skillCatalog,id}={}){
 if(!skillCatalog||typeof skillCatalog!=='object'||Array.isArray(skillCatalog))
  return null;
 const currentId=Number(id),current=skillCatalog[String(currentId)];
 if(!Number.isSafeInteger(currentId)||currentId<=0||
  current?.id!==currentId||current.learnable!==true||
  !Number.isSafeInteger(current.charLevel)||current.charLevel<0||
  current.charLevel>55)return null;
 const previousId=current.prereq;
 if(!Number.isSafeInteger(previousId)||previousId<=0||
  previousId===currentId)return null;
 const previous=skillCatalog[String(previousId)];
 if(previous?.id!==previousId||previous.learnable!==true||
  !Number.isSafeInteger(previous.charLevel)||previous.charLevel<0||
  previous.charLevel>55)return null;
 // One shared class is required in BOTH directions of Wiki navigation.
 // A predecessor ID is source data, not proof of an executable upgrade.
 if(!Object.keys(current.classes||{}).some(job=>
  current.classes[job]===1&&previous.classes?.[job]===1))return null;
 const keys=['mana','cast','cooldown'];
 const valid=value=>typeof value==='number'&&Number.isFinite(value)&&
  value>=0&&value<=1000000;
 if(keys.some(key=>!valid(previous[key])||!valid(current[key])))
  return null;
 const changes=[];
 if(previous.charLevel!==current.charLevel)
  changes.push({key:'charLevel',before:previous.charLevel,after:current.charLevel});
 // reqLevel is compared ONLY when both single-branch source requirements
 // exactly agree with their own reqLevel and address the SAME branch.
 const exactSingleReq=record=>Array.isArray(record.reqs)&&
  record.reqs.length===1&&record.reqs[0]?.branch===record.branch&&
  Number.isSafeInteger(record.reqLevel)&&record.reqLevel>=0&&
  record.reqs[0].amount===record.reqLevel;
 if(exactSingleReq(previous)&&exactSingleReq(current)&&
  previous.reqs[0].branch===current.reqs[0].branch&&
  previous.reqLevel!==current.reqLevel)
  changes.push({key:'reqLevel',before:previous.reqLevel,after:current.reqLevel});
 for(const key of keys)if(previous[key]!==current[key])
  changes.push({key,before:previous[key],after:current[key]});
 // Raw source range is comparable only when BOTH records explicitly
 // exclude weapon-derived distance. Never infer final projectile reach.
 if(previous.rangeFromWeapon===false&&current.rangeFromWeapon===false&&
  valid(previous.range)&&valid(current.range)&&
  previous.range!==current.range)
  changes.push({key:'range',before:previous.range,after:current.range});
 if(!changes.length)return null;
 return {skillId:currentId,previousId,
  sourceOnly:true,certainty:'catalog-parameters-only',
  finalDamage:null,changes};
}

/**
 * Source-only successor comparisons using the same fail-closed predecessor
 * proof and the Encyclopedia's currently visible, class-matched ID list.
 * A successor ID alone does not establish a legal character build.
 */
function successorParameterComparisons({skillCatalog,id,successorIds}={}){
 const rootId=Number(id),root=skillCatalog?.[String(rootId)];
 if(!Number.isSafeInteger(rootId)||rootId<=0||
  root?.id!==rootId||root.learnable!==true||
  !Array.isArray(successorIds))return [];
 const seen=new Set(),rows=[];
 for(const candidate of successorIds.slice(0,8)){
  if(!Number.isSafeInteger(candidate)||candidate<=0||
   seen.has(candidate))continue;
  seen.add(candidate);
  const proof=prerequisiteParameterComparison({
   skillCatalog,id:candidate});
  if(!proof||proof.previousId!==rootId)continue;
  const next=skillCatalog[String(candidate)];
  if(!Object.keys(next.classes||{}).some(job=>
    next.classes[job]===1&&root.classes?.[job]===1))continue;
  rows.push(proof);
 }
 return rows;
}

function inspect({skillCatalog,classes,id,calculator}={}){
 const skill=skillCatalog?.[String(id)];
 if(!skill||skill.id!==Number(id)||!skill.learnable||
  !Array.isArray(skill.funcs)||!classes||typeof classes!=='object'||
  !calculator)return null;
 const revision=evidenceRevision(skillCatalog,classes,skill.id);
 const old=cache.get(skillCatalog);
 if(old?.classes===classes&&old?.calculator===calculator){
  const saved=old.values.get(skill.id);
  if(saved&&saved.revision===revision)return saved.value;
 }
 const store=old?.classes===classes&&old?.calculator===calculator?old:
  {classes,calculator,values:new Map()};
 if(store!==old)cache.set(skillCatalog,store);
 const remember=value=>{
  store.values.set(skill.id,{revision,value});
  return value;
 };
 const notice=accessNotice(skill,skillCatalog,classes);
 // These exceptional source records have no ordinary playable build.
 // Don't run 28 exhaustive model inspectors just to render an access note.
 if(notice){
  const result={notes:[],paths:[],extra:[],accessNotice:notice,
   sourceOnly:true,finalAmount:null};
  return remember(result);
 }
 const poison=poisonItemSource(skill);
 if(poison){
  return remember(poison);
 }
 const composite=compositeActionEvidence(skill,skillCatalog);
 if(composite){
  return remember(composite);
 }
 const hymn=hymnChainEvidence(skill,skillCatalog,classes);
 if(hymn){
  return remember(hymn);
 }
 const trapPassive=trapCapacityEvidence(skill,classes);
 if(trapPassive){
  return remember(trapPassive);
 }
 const jobs=Object.keys(classes).filter(job=>
  skill.classes?.[job]===1&&classes[job]?.branchCaps);
 const notes=[],paths=[],extra=[];
 for(const jobKey of jobs){
  const caps=classes[jobKey].branchCaps;
  const opts={skillCatalog,jobKey,level:55,branchCaps:caps,branchMasteries:caps};
  for(const [method,more] of methods){
   if(typeof calculator[method]!=='function')continue;
   const result=calculator[method]({...opts,...(more||{})});
   for(const row of rowsOf(result)){
    if(row?.id!==skill.id)continue;
    if((row.noteRu||row.noteEn)&&!notes.some(
     n=>n.ru===row.noteRu&&n.en===row.noteEn))
     notes.push({ru:row.noteRu||'',en:row.noteEn||''});
    if(Array.isArray(row.paths))for(const path of row.paths){
     if(!Array.isArray(path)||path[0]!==skill.id||
      !path.every(n=>Number.isSafeInteger(n)&&skillCatalog[String(n)]))continue;
     const key=path.join(':');
     if(!paths.some(p=>p.join(':')===key))paths.push(path);
    }
    if(Array.isArray(row.uses)&&row.produces&&
     !extra.some(item=>item.type==='recipe'))
     extra.push({type:'recipe',uses:row.uses,produces:row.produces});
    if(Number.isSafeInteger(row.count)&&row.count>0&&
     method==='trapSkillCostPreview'&&!extra.some(x=>x.type==='trap'))
     extra.push({type:'trap',count:row.count,itemId:65007});
    if(Number.isSafeInteger(row.requiredItemCount)&&
     Number.isSafeInteger(row.requiredItemId)&&
     !extra.some(x=>x.type==='requiredItem'))
     extra.push({type:'requiredItem',count:row.requiredItemCount,
      itemId:row.requiredItemId});
    if(Number.isSafeInteger(row.specialResourceValue)&&
     !extra.some(x=>x.type==='resource'))
     extra.push({type:'resource',value:row.specialResourceValue});
   }
  }
  // Every qualifying class uses the same verified source effects. A single
  // complete set of notes avoids repeated scans of all 28 class snapshots.
  if(notes.length||paths.length||extra.length)break;
 }
 // The game catalog provides direct resource quantities even when no
 // numeric combat model exists. Report only the exact source FV2 count,
 // without claiming proc chance, final damage or actual inventory.
 // Do not duplicate strictly modeled recipes, traps and resurrection costs.
 const materialModeled=extra.some(row=>['recipe','trap','requiredItem'].includes(row.type));
 // A linked action requires its complete pre-existing child signature proof.
 // Showing a generic standalone resource cost must never resurrect a
 // previously rejected multi-stage ability as seemingly source-verified.
 const linkedActionEP=new Set(['EP_SKILL_EXEC','EP_ONHIT_SKILL_EXEC',
  'EP_ONHIT_SKILL_EXEC_CHANGE_BA','EP_SKILL_EXEC_COUNT',
  'EP_SKILL_EXEC_DIFFUSION','EP_SKILL_PARRY_COUNTER',
  'EP_ATTACK_BLOCK_BREAK','EP_ONHIT_CASTING_TARGET']);
 const linkedAction=(skill.funcs||[]).some(f=>linkedActionEP.has(f?.ep));
 for(const effect of linkedAction?[]:skill.funcs||[]){
  if(!effect||!['EP_CONSUME_ITEM','EP_CONSUME_AMMO'].includes(effect.ep)||
   Object.keys(effect).sort().join(',')!=='dir,ep,fv1,fv2'||
   !Array.isArray(effect.fv1)||effect.fv1.length!==4||
   effect.fv1.slice(0,3).some(v=>v!==0)||
   !Array.isArray(effect.fv2)||effect.fv2.length!==4||
   effect.fv2.slice(0,3).some(v=>v!==0)||
   !Number.isSafeInteger(effect.fv2[3])||effect.fv2[3]<1)continue;
  if(effect.ep==='EP_CONSUME_ITEM'){
   if(materialModeled||!['CASTER','TARGET'].includes(effect.dir)||
    !Number.isSafeInteger(effect.fv1[3])||effect.fv1[3]<1)continue;
   extra.push({type:'sourceMaterial',itemId:effect.fv1[3],
    count:effect.fv2[3],sourceOnly:true});
  }else if(effect.dir==='CASTER'&&effect.fv1[3]===0&&
   !extra.some(row=>row.type==='sourceAmmo')){
   extra.push({type:'sourceAmmo',count:effect.fv2[3],sourceOnly:true});
  }
 }
 // Add source-pinned action chains without losing existing verified
 // item costs, song details or full trap paths already found above.
 const linked=sourceLinkedEvidence(skill,skillCatalog,classes);
 if(linked){
  for(const note of linked.notes){
   if(!notes.some(row=>row.ru===note.ru&&row.en===note.en))notes.push(note);
  }
  for(const path of linked.paths){
   if(!paths.some(row=>row.join(':')===path.join(':')))paths.push(path);
  }
 }
 for(const note of officialPatchNotes(skill,skillCatalog)){
  if(!notes.some(x=>x.ru===note.ru&&x.en===note.en))notes.push(note);
 }
 // A trap needs BOTH a valid execution chain and the strict, complete
 // source proof used by trapSkillCostPreview. Generic execution graphs alone
 // do not prove a trap's resulting effect.
 const trapVerified=extra.some(x=>x.type==='trap')&&
  paths.some(path=>path.length>=2&&path[0]===skill.id&&
   path.every((nodeId,index)=>index===0||
    skillCatalog[String(nodeId)]?.learnable===false));
 const result=notes.length||paths.length||extra.length?
  {notes,paths,extra,
   ...(trapVerified?{pathKind:'trap'}:linked?{pathKind:'damage'}:{}),
   sourceOnly:true,finalAmount:null}:null;
 return remember(result);
}
root.PandoraWikiSkillInsights=Object.freeze({inspect,officialPatchNotes,prerequisiteParameterComparison,successorParameterComparisons});
})(typeof window==='undefined'?globalThis:window);
