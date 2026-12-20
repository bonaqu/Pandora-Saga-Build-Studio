(function(root){
'use strict';
const el=(tag,attrs={},children=[])=>{
 const e=document.createElement(tag);
 if((tag==='input'||tag==='textarea')&&
  String(attrs.type||'').toLowerCase()!=='password'){
  // Gameplay fields are not credentials; Yandex Browser ignores many "off"
  // hints and recommends "none" for suppressing autofill (best effort).
  attrs={...attrs,autocomplete:'none','aria-autocomplete':'none',
   'data-lpignore':'true','data-1p-ignore':'true',
   'data-bwignore':'true','data-form-type':'other'};
 }
 for(const [k,v] of Object.entries(attrs)){
  if(k==='class')e.className=v;else if(k==='text')e.textContent=v;
  else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
  else if(['disabled','checked','selected','hidden','required','readOnly','multiple'].includes(k))
   e[k]=Boolean(v);
  else if(v!==null&&v!==undefined)e.setAttribute(k,String(v));
 }
 for(const child of children)e.append(typeof child==='string'?document.createTextNode(child):child);
 // Share compact SVG controls with the rest of the site without growing buttons.
 if(tag==='button'&&!children.length&&['✎','×','✕'].includes(attrs.text)){
  const icon=root.PandoraStudioIcons?.create(attrs.text==='✎'?'edit':'close');
  if(icon)e.replaceChildren(icon);
 }
 if(tag==='input'&&String(attrs.type||'').toLowerCase()==='search')
  root.PandoraSearchField?.prepare(e);
 return e;
};
// Search only source-backed Soul names. No fuzzy translation or item-ID
// matching: the UI's chosen locale and verified RU/EN aliases are searchable.
function matchesSoulSearch(record,query){
 const names=[record?.name,record?.nameEn,record?.sourceNameRu,record?.sourceNameEn]
  .filter(value=>typeof value==='string').join(' ');
 return root.PandoraSearchField.matches(names,query);
}
// Static authorial equipment summary copy, already using owner D1 CAS.
// Values, game IDs, Soul capacities, and refinement numbers are NOT copy.
const equipmentSummaryCopy=Object.freeze({
 'field.soulCompatible':['Подходящие слоты','Compatible slots'],
 'field.type':['Тип','Type'],
 'field.level':['Уровень','Level'],
 'field.attack':['Атака','Attack'],
 'field.magicAttack':['Магическая атака','Magic attack'],
 'field.defense':['Защита','Defense'],
 'field.slots':['Слоты душ','Soul slots'],
 'field.speed':['Скорость','Speed'],
 'field.range':['Дальность','Range'],
 'field.gemType':['Тип самоцвета','Gemstone type'],
 'field.element':['Стихия улучшения','Refinement element'],
 'field.specialEffect':['Особый эффект','Special effect'],
 unavailable:['Данные о предмете пока не загружены','Item information is not loaded yet'],
 wearableBy:['Подходит','Wearable by'],
 outfitNote:['Броня + штаны · одна вещь','Armor + pants · one item'],
 socketedSoulHeading:['Вставленные души','Socketed Souls']
});
const summaryCopyField=id=>[id,...equipmentSummaryCopy['field.'+id]];

function summary(record,icon,kind='item',context=null){
 if(!record){
  const [ru,en]=equipmentSummaryCopy.unavailable;
  const missing=el('p',{class:'muted',text:context?.copyLabel?.('unavailable',ru,en)||
   (document.documentElement?.lang==='en'?en:ru)});
  context?.editLabel?.(missing,'unavailable',ru,en);
  return missing;
 }
 const presenter=root.PandoraItemPresentation,english=document.documentElement?.lang==='en';
 const locale=english?'en':'ru',tr=(ru,en)=>english?en:ru;
 const wrap=el('div',{class:'stage-rich-summary'}),head=el('div',{class:'stage-rich-head'});
 const src=icon(record,kind);
 const art=context?.showcase?el('span',{class:'seal','aria-hidden':'true'}):head;
 if(src){
  const img=el('img',{src,alt:''});
  img.onerror=()=>img.replaceWith(el('span',{text:'✦'}));
  art.append(img);
 }
 if(context?.showcase){
  if(!src)art.textContent='✧';
  if(context.refinement>0)art.append(el('em',{text:'+'+context.refinement}));
  head.append(art);
 }
 const baseName=presenter?.displayName(record,tr('Без названия','Unnamed item'),locale)||tr('Без названия','Unnamed item');
 const shownName=kind==='item'&&context?
  globalThis.PandoraEnchantModel?.equipmentName?.(baseName,context.slot||record.slot,context.refinement,context.gem,locale)||baseName:
  baseName;
 head.append(el('strong',{text:shownName,
  ...(kind==='item'?{'data-edit-key':'item.'+record.id}:{})}));
 const grade=Number(context?.refinement)||0;

 wrap.append(head);
 // IDs are internal database keys, never player-facing data.
 // The visible item's Armor "12+X" uses the WHOLE bonus from +1.2 DEF
 // per refinement grade. This is distinct from the "+N" in the item name.
 // Character DEF still accumulates fractional tenths from all armor pieces.
 const armorBonus=kind==='item'&&context&&record.name!=='-'?
  globalThis.PandoraEnchantModel?.armorPreview?.(record.AC,grade,context.slot||record.slot):null;
 const armorDisplay=armorBonus&&armorBonus.increment>0?
  armorBonus.base+'+'+armorBonus.increment:record.AC;
 const gem=kind==='item'&&context?
  globalThis.PandoraEnchantModel?.normalizeForSlot?.(context.slot||record.slot,context.gem):null;
 const gemElement=gem&&globalThis.PandoraEnchantModel?.elements?.find(e=>e.id===gem.element);
 const gemType=gem&&globalThis.PandoraEnchantModel?.types?.find(e=>e.id===gem.type);
 // Conditional effects belong in Properties, not in an unexplained rail badge.
 // A +7 grade alone never activates them without fire and valid equipment.
 const phoenix=kind==='item'&&context?.equipped?
  root.PandoraConditionalItemBonuses?.activeFor?.({
   record,refinement:grade,gem,issue:context.issue||[]
  })?.phoenix:null;
 const freeze=kind==='item'&&context?.equipped&&record.id===2651?
  root.PandoraConditionalItemBonuses?.activeFor?.({record,refinement:grade,gem,
   issue:context.issue||[]})?.rows.find(row=>row.absolute&&row.unit==='%'):null;
 // Physical weaponPlus is also the calculation's backward-compatible
 // default when an older saved build has a grade but no gemstone selected.
 // A magical gemstone instead selects only the magicPlus table.
 const attackPlus=kind==='item'&&context&&
  (context.slot||record.slot)==='weapon'&&gem?.type!=='magical'&&grade>0?
  globalThis.PandoraEnchantModel?.weaponPreview?.(record.W,grade,context.tables?.weaponPlus):null;
 const attackDisplay=attackPlus&&attackPlus.increment>0?
  attackPlus.base+'+'+attackPlus.increment:record.W;
 const magicPlus=kind==='item'&&context&&
  (context.slot||record.slot)==='weapon'&&gem?.type==='magical'&&grade>0?
  globalThis.PandoraEnchantModel?.magicPreview?.(grade,context.tables?.magicPlus):null;
 const showSoulSlots=kind==='item'&&Boolean(
  root.PandoraEquipmentPlan?.supportsSoulSlot?.(context?.slot||record.slot));
 // Equipped copies have a known capacity: one readable "used/available" row.
 // Unselected previews retain the catalog's plain total, and zero stays "0".
 const socketCapacity=context?.capacity??record.soulslot;
 const socketedCount=context?.socketedCount??(Array.isArray(context?.souls)?
  context.souls.slice(0,Math.max(0,Number(socketCapacity)||0)).filter(Boolean).length:0);
 const activeSockets=Number.isInteger(context?.capacity)?
  Math.min(Math.max(0,Number(socketedCount)||0),Math.max(0,context.capacity)):0;
 const displayedSlots=Number.isInteger(context?.capacity)&&context.capacity>0?
  activeSockets+'/'+context.capacity:socketCapacity;
 const rows=kind==='soul'?
 [[tr('Подходящие слоты','Compatible slots'),(record.slots||[])
   .map(slot=>presenter?.slotLabel(slot,locale)||slot).join(', ')]]:
 [[tr('Тип','Type'),presenter?.kind(record,locale)||tr('Предмет','Item')],
 [tr('Уровень','Level'),record.level],[tr('Атака','Attack'),attackDisplay],
 ...(magicPlus?[[tr('Магическая атака','Magic attack'),'+'+magicPlus.rate+'%']]:[]),
 [tr('Защита','Defense'),armorDisplay],
 ...(showSoulSlots?[[tr('Слоты душ','Soul slots'),displayedSlots]]:[]),
 [tr('Скорость','Speed'),record.atkspeed],[tr('Дальность','Range'),record.range]];
 const wearers=kind==='item'?root.PandoraUIPlanner?.outfitWearers?.(record,locale):null;
 if(gem&&grade>0){
  if((context.slot||record.slot)==='weapon'&&gemType)
   rows.push([tr('Тип самоцвета','Gemstone type'),english?gemType.en:gemType.ru]);
  if(gemElement)rows.push([tr('Стихия улучшения','Refinement element'),
   english?gemElement.en:gemElement.ru]);
 }
 if(phoenix)rows.push([tr('Особый эффект','Special effect'),
  tr('Пламя феникса','Phoenix Flame')]);
 else if(freeze)rows.push([tr('Особый эффект','Special effect'),
  tr(freeze.name,freeze.nameEn)+': '+freeze.value+'%']);
 // Keep per-row translation/editor keys aligned with dynamically inserted
 // magical refinements and hidden Soul slots. Index drift formerly assigned
 // Defense the "Slots" editor key on magically enhanced weapons.
 const fieldNames=kind==='soul'?
  [summaryCopyField('soulCompatible')]:
  ['type','level','attack',...(magicPlus?['magicAttack']:[]),
   'defense',...(showSoulSlots?['slots']:[]),'speed','range']
   .map(summaryCopyField);
 if(gem&&grade>0){
  if((context.slot||record.slot)==='weapon'&&gemType)
   fieldNames.push(summaryCopyField('gemType'));
  if(gemElement)fieldNames.push(summaryCopyField('element'));
 }
 if(phoenix)fieldNames.push(summaryCopyField('specialEffect'));
 else if(freeze)fieldNames.push(summaryCopyField('specialEffect'));
 const dl=el('dl',{class:'stage-rich-fields'});
 rows.forEach(([key,value],index)=>{
  if(value===null||value===undefined||value==='')return;
  const dd=el('dd',{text:String(value)}),field=fieldNames[index];
  const dt=el('dt',{text:field?context?.copyLabel?.('field.'+field[0],field[1],field[2])||key:key});
  if(field)context?.editLabel?.(dt,'field.'+field[0],field[1],field[2]);
  if(kind==='item'&&field?.[0]==='slots'){
   dd.dataset.editKey='itemslots.'+record.id;
   if(context?.canEdit&&typeof context.onEditSourceSocketDefault==='function'){
    // Open only after the complete double-click gesture. Opening during
    // its second click can immediately blur the input and auto-save/close it.
    // Direct F2 remains available without requiring mouse interaction.
    dd.tabIndex=0;
    dd.setAttribute('aria-keyshortcuts','F2');
    dd.addEventListener('dblclick',event=>{
     event.preventDefault();event.stopPropagation();
     context.onEditSourceSocketDefault(dd);
    });
    dd.addEventListener('keydown',event=>{
     if(event.key!=='F2')return;
     event.preventDefault();event.stopPropagation();
     context.onEditSourceSocketDefault(dd);
    });
   }
   if(Number.isInteger(context?.capacity)&&context.capacity>0){
    // Quiet, accessible status: muted amber for some Souls, green only when full.
    // Empty is neutral; zero-capacity items remain plain "0".
    dd.className='stage-soul-slot-count';
    dd.dataset.soulFill=activeSockets===0?'empty':
     activeSockets===context.capacity?'full':'partial';
    dd.replaceChildren(
     el('span',{class:'stage-soul-count-used',text:String(activeSockets)}),
     document.createTextNode('/'+context.capacity));
    dd.setAttribute('aria-label',tr(
     activeSockets+' из '+context.capacity+' слотов душ занято',
     activeSockets+' of '+context.capacity+' Soul slots occupied'));
   }
  }
  dl.append(dt,dd);
 });
 // Variant 02 — wearable races belong to the ordinary item stat rows.
 // Keep the exact catalog order and RU/EN names, without a separate card,
 // extra border, clickable chips, or gameplay data changes.
 if(wearers?.length){
  const [labelRu,labelEn]=equipmentSummaryCopy.wearableBy;
  const labelNode=el('dt',{class:'stage-gear-wearers-label',
   text:context?.copyLabel?.('wearableBy',labelRu,labelEn)||tr(labelRu,labelEn)});
  context?.editLabel?.(labelNode,'wearableBy',labelRu,labelEn);
  const value=el('dd',{class:'stage-gear-wearers-value'});
  wearers.forEach((wearer,index)=>{
   if(index)value.append(document.createTextNode(' · '));
   value.append(el('span',{class:'stage-gear-wearer-name',text:wearer}));
  });
  dl.append(labelNode,value);
 }
 if(dl.children.length)wrap.append(dl);
 if(kind==='item'&&root.PandoraUIPlanner?.occupiesBodyAndLegs?.(record))
  {const [ru,en]=equipmentSummaryCopy.outfitNote;
   const note=el('small',{class:'stage-outfit-note',
    text:context?.copyLabel?.('outfitNote',ru,en)||tr(ru,en)});
   context?.editLabel?.(note,'outfitNote',ru,en);
   wrap.append(note);}
 if(record.desc){
  const descriptionContext=kind==='item'?presenter?.itemDescriptionContext?.(record,locale):null;
  const desc=el('p',{class:'stage-rich-desc',
   text:presenter?.description(record.desc,descriptionContext)||record.desc});
  desc._sourceDescription=record.desc;
  desc._itemDescriptionContext=descriptionContext;
  if(kind==='item'){
   if(english){desc.dataset.ownerRecord='item:'+record.id;desc.dataset.ownerField='descEn'}
   else desc.dataset.editKey='itemdesc.'+record.id;
  }
  wrap.append(desc);
 }
 if(kind==='item'&&Array.isArray(context?.souls)&&context.souls.length){
  const group=el('div',{class:'stage-gear-souls'});
  // Stable bilingual owner copy; never edit the equipped Soul IDs/names.
  const [titleRu,titleEn]=equipmentSummaryCopy.socketedSoulHeading;
  const title=el('strong',{text:context?.copyLabel?.('socketedSoulHeading',titleRu,titleEn)||
   tr(titleRu,titleEn)});
  context?.editLabel?.(title,'socketedSoulHeading',titleRu,titleEn);
  group.append(title);
  for(const soul of context.souls){
   const row=el('div',{class:'stage-gear-soul'});
   const src=icon(soul,'soul');
   if(src){const img=el('img',{src,alt:''});img.onerror=()=>img.remove();row.append(img)}
   const info=el('div',{class:'stage-gear-soul-info'});
   info.append(el('b',{text:presenter?.displayName(soul,tr('Душа','Soul'),locale)||tr('Душа','Soul')}));
   if(soul.desc)info.append(el('small',{text:presenter?.description(soul.desc)||soul.desc}));
   row.append(info);group.append(row);
  }
  wrap.append(group);
 }
 return wrap;
}
// A short intentional hover prevents rapid pointer movement across trade,
// loot and equipment links from opening a large item tooltip every time.
// All item and Soul previews use this single controller and timing.
const ITEM_PREVIEW_HOVER_DELAY_MS=650;
let livePreview=null,liveTarget=null,pendingPreview=null,liveRemovalObserver=null;
function cancelPendingPreview(){
 if(!pendingPreview)return;
 clearTimeout(pendingPreview.timer);
 pendingPreview=null;
}
let focusPreviewToken=0;
function dismissPreview(){
 cancelPendingPreview();
 // As with short Hero Book tooltips, observe only while rich preview exists.
 liveRemovalObserver?.disconnect();
 liveRemovalObserver=null;
 livePreview?.remove();
 root.PandoraGuideTooltip.unlinkDescription(liveTarget,livePreview?.id);
 livePreview=null;liveTarget=null;
}
function queuePreview(target,show){
 cancelPendingPreview();
 const timer=setTimeout(()=>{
  if(pendingPreview?.target!==target)return;
  pendingPreview=null;
  if(target.isConnected&&target.matches(':hover'))show();
 },ITEM_PREVIEW_HOVER_DELAY_MS);
 pendingPreview={target,timer,show};
}
// An item window must not linger after navigation, scrolling, closing the
// page, clicking elsewhere or leaving the link before its timer completes.
document.addEventListener?.('pointerdown',event=>{
 if((liveTarget&&!liveTarget.contains(event.target))||
  (pendingPreview&&!pendingPreview.target.contains(event.target)))
  dismissPreview();
},true);
document.addEventListener?.('keydown',event=>{
 if(event.key!=='Escape'||!livePreview&&!pendingPreview)return;
 // Escape must cancel an already scheduled post-focus preview as well.
 // Otherwise the next animation frame can reopen the tooltip immediately.
 focusPreviewToken++;
 dismissPreview();
 event.preventDefault();
 event.stopImmediatePropagation();
},true);
document.addEventListener?.('scroll',()=>{
 // Browser auto-scroll-to-hover can finish after pointerenter. Re-arm the
 // delay for a still-hovered link instead of silently losing its preview.
 if(livePreview)dismissPreview();
 else if(pendingPreview){
  const {target,show}=pendingPreview;
  if(target.isConnected&&target.matches(':hover'))queuePreview(target,show);
  else cancelPendingPreview();
 }
},{capture:true,passive:true});
document.addEventListener?.('visibilitychange',()=>{
 if(document.hidden)dismissPreview();
});
root.addEventListener?.('hashchange',dismissPreview);
root.addEventListener?.('popstate',dismissPreview);
root.addEventListener?.('blur',dismissPreview);
function attachPreview(target,record,icon,kind='item',context=null){
 if(!record)return;
 // Never allow the browser's native title bubble to compete with our preview.
 target.removeAttribute('title');
 target.querySelectorAll?.('[title]').forEach(node=>node.removeAttribute('title'));
 const show=()=>{
  if(!target.isConnected||target.querySelector?.('[data-issue-tooltip]:hover')||
   liveTarget===target&&livePreview?.isConnected)return;
  dismissPreview();
  const tip=el('aside',{id:'stage-gear-tooltip',class:'stage-hover-preview stage-item-tooltip',
   role:'tooltip'},[summary(record,icon,kind,context)]);
  livePreview=tip;liveTarget=target;
  document.body.append(tip);
  root.PandoraGuideTooltip.linkDescription(target,tip.id);
  const box=target.getBoundingClientRect(),vw=document.documentElement.clientWidth,
   vh=window.innerHeight||innerHeight;
  tip.style.maxWidth=Math.max(180,Math.min(380,vw-16))+'px';
  tip.style.maxHeight=Math.max(110,vh-16)+'px';
  const w=tip.getBoundingClientRect().width,h=tip.getBoundingClientRect().height;
  // Keep the rich tooltip outside the document flow and away from the
  // hovered element so its appearance cannot oscillate the pointer hitbox.
  const right=box.right+10,left=box.left-w-10;
  const preferredLeft=Boolean(target.closest?.('.right-rail'));
  const preferredRight=Boolean(target.closest?.('.left-rail'));
  const rightFits=right+w<=vw-8,leftFits=left>=8;
  const x=preferredLeft&&leftFits?left:preferredRight&&rightFits?right:
   rightFits?right:leftFits?left:
   Math.max(8,Math.min(vw-w-8,box.left+box.width/2-w/2));
  const y=Math.max(8,Math.min(vh-h-8,box.top));
  tip.style.left=x+'px';tip.style.top=y+'px';
  if(typeof MutationObserver==='function'&&document.body){
   liveRemovalObserver=new MutationObserver(()=>{
    if(liveTarget===target&&!target.isConnected)dismissPreview();
   });
   liveRemovalObserver.observe(document.body,{childList:true,subtree:true});
  }
 };
 const remove=()=>{
  if(liveTarget===target||pendingPreview?.target===target)dismissPreview();
 };
 target.addEventListener('pointerenter',event=>{
  if(event.pointerType==='touch')return;
  if(target.querySelector?.('[data-issue-tooltip]:hover'))return;
  dismissPreview();
  queuePreview(target,show);
 });
 target.addEventListener('pointerover',event=>{
  if(event.target?.closest?.('[data-issue-tooltip]')){dismissPreview();return}
  if(event.relatedTarget?.closest?.('[data-issue-tooltip]')&&target.matches(':hover'))
   queuePreview(target,show);
 });
 target.addEventListener('pointerleave',remove);
 target.addEventListener('pointerdown',remove);
 target.addEventListener('focus',()=>{
  const token=++focusPreviewToken;
  // Keyboard focus remains immediately accessible, but the browser may
  // scroll the focused link into view after dispatching focus. A scroll
  // dismisses all stale popups, so re-open on the next frame if the same
  // keyboard-focused item is still active. Pointer focus is unaffected.
  if(target.matches(':focus-visible'))show();
  root.requestAnimationFrame?.(()=>{
   if(token===focusPreviewToken&&target.isConnected&&document.activeElement===target&&
    target.matches(':focus-visible')&&!livePreview)show();
  });
 });
 target.addEventListener('blur',()=>{focusPreviewToken++;remove()});
 target.addEventListener('click',remove);
}
// Shared vector icons for all item tabs, right-click actions and navigation.
const actionIconNames=Object.freeze({
 choose:'choose',replace:'choose',details:'details',properties:'details',
 souls:'souls',remove:'remove'
});
const actionIconPaths=Object.freeze({
 choose:['M4 7h16','M16 3l4 4-4 4','M20 17H4','M8 13l-4 4 4 4'],
 details:['M8 6h13','M8 12h13','M8 18h13','M3 6h.01','M3 12h.01','M3 18h.01'],
 souls:['M12 2l8 9-8 11-8-11 8-9','M4 11h16','M9 7l3 15 3-15'],
 remove:['M18 6 6 18','M6 6l12 12'],
 'arrow-right':['M5 12h14','M13 6l6 6-6 6']
});
function actionIcon(action,{forward=false}={}){
 const name=forward&&action==='details'?'arrow-right':actionIconNames[action];
 if(!name)return null;
 // The shared vector factory draws all live site icons; standalone test fixtures
 // keep their isolated fallback without requiring the entire app bootstrap.
 const shared=root.PandoraStudioIcons?.create(name,{
  paths:actionIconPaths[name],cssClass:'stage-action-svg',marker:'data-gear-icon'
 });
 if(shared)return shared;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [key,value] of Object.entries({
  viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
  'stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round',
  'aria-hidden':'true',focusable:'false','data-gear-icon':name,
  class:'stage-action-svg'
 }))svg.setAttribute(key,value);
 for(const d of actionIconPaths[name]){
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d',d);svg.append(path);
 }
 return svg;
}
// Shared defaults for item settings and the context menu. The established
// editorial keys stay stable so earlier D1 RU/EN customizations survive.
const actionLabels=Object.freeze({
 choose:Object.freeze(['Выбрать вещь','Choose item']),
 replace:Object.freeze(['Выбрать другую вещь','Choose another item']),
 properties:Object.freeze(['Свойства','Properties']),
 souls:Object.freeze(['Управление душами','Manage Souls']),
 remove:Object.freeze(['Снять вещь','Unequip item'])
});
// Independent, already-editable tooltip copy for each equipment tab.
const equipmentTabHints=Object.freeze({
 choose:['Выбрать или сменить предмет в этом слоте.','Choose or replace gear in this slot.'],
 details:['Посмотреть свойства, заточку и слоты душ.','View properties, refinement and Soul sockets.'],
 souls:['Вставить, заменить или снять душу.','Insert, replace or remove a Soul.']
});
// Original static RU/EN equipment labels for controls and ARIA prefixes.
// The live numbers, item/Soul names and slot capacities are never authored copy.
const equipmentInterfaceCopy=Object.freeze({
 pickerSlotHeading:['Слот','Slot'],
 pickerItemClose:['Закрыть настройку','Close item settings'],
 pickerItemSettings:['Настройка предмета','Item settings'],
 pickerPropertiesGroup:['Свойства предмета','Item properties'],
 chooseItemEmpty:['Сначала выбери предмет.','Choose an item first.'],
 socketCapacityHeading:['Слоты душ','Soul slots'],
 socketOverflowHint:['Сначала извлеките души из лишних слотов','Remove Souls from extra sockets first'],
 refinementHeading:['Заточка: +0…+10','Refinement: +0…+10'],
 gemTypeLabel:['Тип','Type'],
 gemElementLabel:['Стихия','Element'],
 pickerSoulSlotAria:['Слот души','Soul slot'],
 pickerEmptySoul:['пусто','empty'],
 pickerSoulSlotCaption:['Слот','Slot'],
 soulSlotsHeading:['Слоты душ','Soul slots'],
 soulSearch:['Поиск совместимой души','Find a compatible Soul'],
 pickerSoulSearchAria:['Поиск души','Find Soul'],
 soulShowMore:['Показать ещё души','Show more Souls'],
 soulProgressLabel:['Душ','Souls'],
 soulSearchEmpty:['Совместимых душ не найдено','No compatible Souls found'],
 soulRemove:['Извлечь душу из выбранного слота','Remove Soul from selected slot']
});
// Genitive phrases keep the unavailable-state explanation natural in RU.
const SOUL_SLOT_NOUNS=Object.freeze({
 weapon:['этого оружия','weapon'],shield:['этого щита','shield'],
 head:['этого шлема','helmet'],body:['этой брони','armor'],
 gloves:['этих перчаток','gloves'],legs:['этих штанов','pants'],
 feet:['этой обуви','boots'],belt:['этого пояса','belt']
});
function soulUnavailableCopy(slot,capacity,english=false){
 const [ru,en]=SOUL_SLOT_NOUNS[slot]||['этого предмета','item'];
 if(capacity===0)return english?
  'Soul management for this '+en+' is unavailable: 0 Soul slots.':
  'Управление душами '+ru+' недоступно: 0 слотов для душ.';
 return english?
  'Soul slot count for this '+en+' is unknown. Soul management is unavailable.':
  'Количество слотов душ '+ru+' неизвестно. Управление душами недоступно.';
}
// The catalogue and Soul grid share a selection strip. An item has a
// one-click shortcut, while a Soul must be confirmed for the current socket.
function showcaseSort(kind,selected,change){
 const en=document.documentElement?.lang==='en';
 const options=[['default','По умолчанию','Default'],['name','По имени','By name']];
 if(kind!=='soul')options.push(['level','По уровню','By level']);
 if(kind==='socketed')options.push(['capacity','По гнёздам','By sockets']);
 const select=el('select',{class:'showcase-sort','aria-label':en?'Sort by':'Сортировка'},
  options.map(([value,ru,label])=>el('option',{value,text:en?label:ru,selected:selected===value})));
 select.addEventListener('change',()=>change(select.value));
 return select;
}
function showcaseNote(rec,kind,locale){
 const p=root.PandoraItemPresentation;
 const context=kind==='item'?p?.itemDescriptionContext?.(rec,locale):null;
 const text=rec.desc&&(p?.description(rec.desc,context)||rec.desc);
 return String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,2).join(' · ');
}
function showcaseApproval({label,apply,soul=false}){
 const detail=el('small'),name=el('strong'),art=el('span',{class:'showcase-mini'});
 const preview=el('div',{class:'showcase-preview'},[art,el('span',{},[detail,name])]);
 const confirm=el('button',{type:'button',class:'showcase-apply',disabled:true,text:label,
  ...(soul?{'data-apply-soul':''}:{'data-apply-item':''})});
 let current=null;
 function select(choice){
  if(current===choice)return;
  current?.button.classList.remove('inspected');
  if(soul)current?.button.setAttribute('aria-pressed','false');
  current=choice;
  preview.hidden=!choice;
  confirm.disabled=!choice||choice.same;
  if(!choice){art.replaceChildren();name.textContent='';detail.textContent='';return}
  choice.button.classList.add('inspected');
  if(soul)choice.button.setAttribute('aria-pressed','true');
  name.textContent=choice.name;detail.textContent=choice.subtitle;
  const src=choice.button.querySelector('img')?.getAttribute('src');
  art.replaceChildren(src?el('img',{src,alt:'',onerror:()=>art.replaceChildren()}):'✧');
 }
 confirm.addEventListener('click',event=>{
  if(current?.button.isConnected&&!confirm.disabled)apply(current,event);
 });
 function track(button,data){
  const choice={...data,button};
  // After installation keep the socket's actual Soul in the strip.
  // Never pre-arm a replacement with an unrelated first result.
  if(soul&&data.occupied){
   if(data.same&&!current)select(choice);
  }else if(!current)select(choice);
  if(soul){
   button.addEventListener('click',event=>{
    if(!event.target.closest('.wiki-inline-input'))select(choice);
   });
  }else{
   button.addEventListener('focus',()=>select(choice));
   // Delay only the preview on pointer transit to the bottom action.
   // Crossing another row on the way there should not change the target.
   let timer;
   button.addEventListener('pointerenter',event=>{
    if(event.pointerType==='mouse')timer=setTimeout(()=>{if(button.isConnected)select(choice)},150);
   });
   button.addEventListener('pointerleave',()=>clearTimeout(timer));
  }
 }
 return {preview,confirm,track,clear:()=>select(null)};
}

let releaseShowcase=null;
function transitionPicker(panel,opening){
 releaseShowcase?.();
 dismissPreview();
 const frame=panel.closest('.portrait-frame'),stage=frame.parentElement;
 if(!frame.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const rails=[...stage.querySelectorAll('.equipment-rail')];
 const left=rails.map(node=>node.getBoundingClientRect().left);
 const duration=opening?285:220;
 const timing={duration,easing:opening?'cubic-bezier(.2,.8,.2,1)':'cubic-bezier(.4,0,.65,1)'};
 const animations=[];
 // The actual picker becomes hidden immediately on close, returning focus
 // to the slot. The outgoing layer cannot receive events, focus, or edits.
 let layer;
 if(!opening){
  const bounds=panel.getBoundingClientRect(),base=stage.getBoundingClientRect();
  layer=el('div',{class:'stage-picker showcase-exit','data-view':panel.dataset.view,'aria-hidden':'true'});
  layer.inert=true;
  Object.assign(layer.style,{width:bounds.width+'px',height:bounds.height+'px',
   left:(bounds.left-base.left)+'px',top:(bounds.top-base.top)+'px'});
  const scroll=[...panel.querySelectorAll('.stage-rich-list,.stage-picker-list,.stage-rich-body,.stage-rich-summary,.showcase-tools')].map(e=>[e,e.scrollTop]);
  layer.append(...panel.childNodes);
  stage.append(layer);
  for(const [e,y] of scroll)e.scrollTop=y;
 }
 const stop=()=>{
  if(releaseShowcase!==stop)return;
  releaseShowcase=null;layer?.remove();animations.forEach(a=>a.cancel());
 };
 releaseShowcase=stop;
 const closed={opacity:0,clipPath:'inset(5% 38% round 8px)',transform:'translateY(6px)'};
 const open={opacity:1,clipPath:'inset(0 0 round 0px)',transform:'translateY(0)'};
 const surface=layer||panel;
 const effect=surface.animate(opening?[closed,open]:[open,closed],timing);
 animations.push(effect);effect.onfinish=effect.oncancel=stop;
 return ()=>{
  rails.forEach((node,i)=>{
   const delta=left[i]-node.getBoundingClientRect().left;
   if(delta)animations.push(node.animate([{translate:delta+'px 0'},{translate:'0px 0'}],timing));
  });
 };
}

function render(root,api){
 const {record,slot,mode,icons,refinement,souls,gems,gameTables}=api;
 const plan=globalThis.PandoraEquipmentPlan;
 const refinable=plan.canRefine(slot);
 const cap=Number.isInteger(api.capacity)?api.capacity:plan.socketCapacity(record);
 // Availability of the tab depends on the *slot type*, not socket count.
 // Zero/unknown capacity is a readable state, never permission to insert Souls.
 const hasSouls=plan.supportsSoulSlot(slot);
 if(mode==='gems'||mode==='souls'&&(!hasSouls||!record)){api.changeMode('details');return}
 const english=document.documentElement?.lang==='en',tr=(ru,en)=>english?en:ru;
 const copy=(key,ru,en)=>{
  const fixed=equipmentInterfaceCopy[key];
  if(fixed)[ru,en]=fixed;
  return api.copyLabel?.(key,ru,en)||tr(ru,en);
 };
 // Bind only immutable user-facing prefixes; numeric slots, Soul names and
 // selected state stay outside the D1 editorial value.
 const bind=(node,key,ru,en,attribute='text',suffix='')=>{
  if(equipmentInterfaceCopy[key])[ru,en]=equipmentInterfaceCopy[key];
  if(api.bindInterfaceText)return api.bindInterfaceText(node,key,ru,en,attribute,suffix);
  const value=copy(key,ru,en)+suffix;
  if(attribute==='text')node.textContent=value;
  else node.setAttribute(attribute,value);
  return node;
 };
 const editable=(node,key,ru,en,options)=>{
  if(equipmentInterfaceCopy[key])[ru,en]=equipmentInterfaceCopy[key];
  api.editLabel?.(node,key,ru,en,options);return node;
 };
 const guardCaptionAction=(button,caption)=>{
  if(!api.canEdit)return;
  let pending=null;
  button.addEventListener('click',event=>{
   if(!event.detail||!caption.contains(event.target)||event.target.closest?.('input,textarea,select'))return;
   event.preventDefault();event.stopImmediatePropagation();
   if(pending){clearTimeout(pending);pending=null;return}
   pending=setTimeout(()=>{
    pending=null;
    // A single caption click must not overwrite an editor opened during
    // the owner double-click window.
    if(button.isConnected&&!button.disabled&&!root.querySelector('[data-owner-text-field],.wiki-inline-input'))
     button.click();
   },500);
  },true);
 };
 // The owner edits only the semantic caption; the real equipment slot name
 // remains source-backed and cannot accidentally be saved as D1 copy.
 const fallbackSlotLabel=api.slotLabel||tr('Слот: ','Slot: ')+slot;
 const currentSlotName=api.slotName||
  fallbackSlotLabel.replace(/^(?:Слот|Slot):\s*/, '');
 const titlePrefix=editable(el('span',{class:'stage-picker-slot-prefix',
  text:copy('pickerSlotHeading','Слот','Slot')}),
  'pickerSlotHeading','Слот','Slot');
 const title=el('strong',{class:'stage-picker-slot-title'},[
  titlePrefix,el('span',{text:': '+currentSlotName})
 ]);
 const titleWrap=el('div',{class:'stage-picker-slot-title-wrap'},[title]);

 const head=el('div',{class:'stage-picker-head'},[
  titleWrap,
  bind(el('button',{type:'button',text:'✕',onclick:api.close}),
   'pickerItemClose','Закрыть настройку','Close item settings','aria-label')
 ]);root.append(head);
 const labeledAction=(button,key,ru,en,prefix='')=>{
  if(!api.canEdit)return button;
  const caption=editable(el('span',{class:'stage-copy-caption',text:copy(key,ru,en)}),key,ru,en);
  button.replaceChildren(...(prefix?[el('span',{class:'stage-action-glyph',
   'aria-hidden':'true'},[prefix])]:[]),caption);
  guardCaptionAction(button,caption);
  // The caption is nested in a native action: keyboard focus stays on the
  // button, so F2 must forward to its existing inline D1/CAS editor.
  // Enter/Space still activate the genuine gear control without editing.
  button.setAttribute('aria-keyshortcuts','F2');
  button.addEventListener('keydown',event=>{
   if(event.target!==button||event.key!=='F2'||event.altKey||
    event.ctrlKey||event.metaKey||event.shiftKey)return;
   event.preventDefault();event.stopPropagation();
   caption.dispatchEvent(new KeyboardEvent('keydown',{
    key:'F2',bubbles:true,cancelable:true
   }));
  });
  return button;
 };
 const tabs=bind(el('nav',{class:'stage-rich-tabs'+(hasSouls?' has-souls':' no-souls'),
  role:'group'}),'pickerItemSettings','Настройка предмета','Item settings','aria-label');
 // Choosing gear opens the separate item picker. Properties/Souls are one
 // settings surface with a shared frame and a visible divider.
 const chooseGroup=el('div',{class:'stage-rich-choose-group'});
 const settingsGroup=bind(el('div',{class:'stage-rich-settings-group',role:'group'}),
  'pickerPropertiesGroup','Свойства предмета','Item properties','aria-label');
 tabs.append(chooseGroup,settingsGroup);
 const sections=['choose','details'];
 if(hasSouls)sections.push('souls');
 for(const key of sections){
  const action=key==='choose'?'replace':key==='details'?'properties':'souls';
  const [ru,en]=actionLabels[action],text=copy('tab.'+key,ru,en);
  const hints=equipmentTabHints;
  const returningToDetails=mode==='choose'&&key==='details'&&Boolean(record);
  const glyph=actionIcon(key,{forward:returningToDetails});
  const button=el('button',{type:'button',
   class:(mode===key?'chosen':'')+(returningToDetails?' return-to-properties':''),
   'aria-pressed':String(mode===key),
   'data-stage-tab':key,disabled:!record&&key!=='choose',
   onclick:event=>{
    if(event?.target?.closest?.('.wiki-inline-input'))return;
    if(key!==mode)api.changeMode(key,event?.detail===0);
   }});
  button.append(el('span',{class:'stage-tab-symbol','aria-hidden':'true'},[glyph]),
   document.createTextNode(text));
  if(returningToDetails){
   button.setAttribute('aria-label',tr('Перейти к свойствам','Go to properties'));
  }else{
   const actionHelp=copy('hint.'+key,...hints[key]);
   bind(button,'hint.'+key,...hints[key],'aria-description');
   // render(root) receives a DOM node, not the global tooltip controller.
   // Reuse the shared popup for pointer, keyboard and touch.
   globalThis.PandoraGuideTooltip?.attach(button,actionHelp,{hoverDelay:300});
  }
  (key==='choose'?chooseGroup:settingsGroup).append(labeledAction(
   button,'tab.'+key,ru,en,actionIcon(key,{forward:returningToDetails})));
 }
 root.append(tabs);
 if(!record){
  const ru='Сначала выбери предмет.',en='Choose an item first.';
  root.append(editable(el('p',{class:'muted',text:copy('chooseItemEmpty',ru,en)}),
   'chooseItemEmpty',ru,en));return
 }
 const positions=plan.asSocketArray(souls);
 const busy=positions.slice(0,cap??0).filter(Boolean).length;
 const count=()=>el('small',{class:'showcase-fill',text:busy+' / '+cap});
 function sockets(inProperties){
  const row=el('div',{class:'stage-rich-sockets'});
  for(let i=0;i<cap;i++){
   const value=positions[i],live=value&&api.catalog.souls?.[String(value.id)],soul=live||value;
   const selected=!inProperties&&i===api.selectedSocket;
   const button=el('button',{type:'button',class:selected?'selected':'',
    ...(inProperties?{'data-open-socket':i}:{'aria-pressed':String(selected),'data-socket-index':i}),
    onclick:()=>api.openSocket(i)});
   const soulName=soul?(globalThis.PandoraItemPresentation?.displayName(soul,
    tr('Душа','Soul'),english?'en':'ru')||soul.name||tr('Душа','Soul')):
    copy('pickerEmptySoul','пусто','empty');
   bind(button,'pickerSoulSlotAria','Слот души','Soul slot','aria-label',' '+(i+1)+': '+soulName);
   if(!soul)button.dataset.soulEmptySlot=String(i+1);
   const src=soul&&icons(soul,'soul');
   const art=el('span',{class:'showcase-orb'});
   if(src){const image=el('img',{src,alt:''});image.onerror=()=>image.replaceWith('✦');art.append(image)}
   else art.append(el('span',{class:'stage-soul-slot-empty',text:value?'✦':'+'}));
   const caption=bind(el('small',{}),'pickerSoulSlotCaption','Слот','Slot','text',' '+(i+1));
   button.append(art,el('span',{class:'showcase-socket-label'},[caption,
    el('b',{text:value?soulName:tr('Свободно','Empty')})]));
   row.append(button);
   // A saved identity alone has no verified effect description.
   if(live)attachPreview(button,soul,icons,'soul');
  }
  return row;
 }
 const body=el('div',{class:'stage-rich-body'+(mode==='details'?' stage-rich-details':'')});root.append(body);
 if(mode==='details'){
  const info=summary(record,icons,'item',{slot,refinement,equipped:true,showcase:true,
   issue:api.issue||[],
   gem:globalThis.PandoraEnchantModel?.normalizeForSlot?.(slot,gems),
   capacity:cap,socketedCount:plan.asSocketArray(souls).slice(0,Math.max(0,cap??0))
    .filter(Boolean).length,tables:gameTables,copyLabel:copy,editLabel:editable,
   canEdit:api.canEdit,onEditSourceSocketDefault:api.onEditSourceSocketDefault});
  const tools=el('div',{class:'showcase-tools'});
  body.append(info);
  if(refinable||hasSouls)body.append(tools);
  else body.classList.add('showcase-plain');
  if(plan.supportsSoulSlot(slot)&&typeof api.updateSocketCapacity==='function'){
   const frame=el('fieldset',{class:'stage-enchant-fieldset stage-soul-capacity-fieldset'});
   frame.append(editable(el('legend',{text:copy('socketCapacityHeading',
    'Слоты душ','Soul slots')}),
    'socketCapacityHeading','Слоты душ','Soul slots'));
   const choices=el('div',{class:'stage-enchant-options is-element-options'});
   for(let n=0;n<=3;n++){
    const occupiedBeyond=plan.asSocketArray(souls).slice(n).some(Boolean);
    const btn=bind(el('button',{type:'button',text:String(n),
     class:n===cap?'chosen':'','aria-pressed':String(n===cap),
     'data-socket-capacity':String(n),
     title:occupiedBeyond?copy('socketOverflowHint',
      'Сначала извлеките души из лишних слотов',
      'Remove Souls from extra sockets first'):'',
     disabled:occupiedBeyond,
     onclick:()=>api.updateSocketCapacity(n)}),
     'socketCapacityHeading','Слоты душ','Soul slots','aria-label',': '+n);
    choices.append(btn);
   }
   frame.append(choices);
   if(plan.asSocketArray(souls).slice(1).some(Boolean)){
    const ru='Сначала извлеките души из лишних слотов';
    const en='Remove Souls from extra sockets first';
    frame.append(editable(el('small',{class:'stage-socket-capacity-hint',
     text:copy('socketOverflowHint',ru,en)}),'socketOverflowHint',ru,en));
   }
   if(Number.isInteger(cap))frame.append(count());
   tools.append(frame);
   if(plan.canSocket(slot,record,cap))tools.append(sockets(true));
  }
  if(refinable){
   const grade=Number(refinement)||0,buttons=el('div',{class:'stage-grade'});
   for(let n=0;n<=10;n++)buttons.append(el('button',{type:'button',text:'+'+n,
    class:n===grade?'chosen':'','aria-pressed':String(n===grade),'data-grade':String(n),onclick:()=>api.updateGrade(n)}));
   const forgeFrame=el('fieldset',{class:'stage-enchant-fieldset stage-refine-fieldset'});
   forgeFrame.append(editable(el('legend',{
    text:copy('refinementHeading','Заточка: +0…+10','Refinement: +0…+10')}),
    'refinementHeading','Заточка: +0…+10','Refinement: +0…+10'),buttons);
   tools.append(forgeFrame);
   // Item properties expose actual grade; inferred weapon math stays out of the editor.
   const model=globalThis.PandoraEnchantModel,choice=model.normalize(gems);
   const elementIcons={fire:'🔥',ice:'❄️',lightning:'⚡',poison:'☠️',
    light:'☀️',dark:'🌑',rainbow:'🌈'};
   const elementPaths={
    fire:'M13 2q2 5-3 10-2-2-2-5-5 4-3 10 2 6 8 5 7-1 6-9-1-5-6-11z',
    ice:'M12 2v20M3 7l18 10M3 17L21 7M9 4l3 3 3-3M9 20l3-3 3 3M5 11l2-2V6M17 18v-3l3-2M4 13l3 2v3M17 6v3l3 2',
    lightning:'M14 2 4 14h7l-1 8 10-13h-7z',
    poison:'M8 3h8M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M7 14h10 M10 17h1',
    light:'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M12 7a5 5 0 1 1-.01 0z',
    dark:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11z',
    rainbow:'M2 18a10 10 0 0 1 20 0M5 18a7 7 0 0 1 14 0M8 18a4 4 0 0 1 8 0'
   };
   const group=(label,entries,key)=>{
    const box=el('fieldset',{class:'stage-enchant-fieldset stage-enchant-inline stage-enchant-'+key});
    const line=el('div',{class:'stage-enchant-options '+(key==='element'?'is-element-options':'is-type-options')});
    const editKey=key==='type'?'gemTypeLabel':'gemElementLabel';
    const baseRu=key==='type'?'Тип':'Стихия',baseEn=key==='type'?'Type':'Element';
    box.append(editable(el('legend',{text:copy(editKey,baseRu,baseEn)}),
     editKey,baseRu,baseEn));
    for(const option of entries){
     const glyph=key==='element'?globalThis.PandoraStudioIcons?.create(option.id,
      {paths:[elementPaths[option.id]],cssClass:'showcase-element'}):null;
     const iconText=key==='element'&&!glyph?(elementIcons[option.id]||'✦')+' ':'';
     const captionKey='gem.'+key+'.'+option.id;
     // An existing D1 rename must affect both the text and accessible name.
     const name=copy(captionKey,option.ru,option.en);
     const button=el('button',{type:'button',
      text:iconText+name,
      class:choice?.[key]===option.id?'chosen':'',
      'aria-pressed':String(choice?.[key]===option.id),
      'data-enchant-key':key,'data-enchant-value':option.id,
      onclick:event=>{
       if(event?.target?.closest?.('.wiki-inline-input'))return;
       api.assignGem({type:key==='type'?option.id:(choice?.type||'physical'),
        element:key==='element'?option.id:(choice?.element||'fire')});
      }});
     bind(button,editKey,baseRu,baseEn,'aria-label',': '+name);
     if(glyph&&!api.canEdit)button.prepend(glyph);
     line.append(labeledAction(button,captionKey,option.ru,option.en,glyph||iconText));
    }
    box.append(line);return box;
   };

   if(slot==='weapon')tools.append(group(tr('Тип','Type'),model.types,'type'));
   tools.append(group(tr('Стихия','Element'),model.elements,'element'));
  }
  if(api.unequip){
   const remove=bind(el('span',{}),'pickerUnequip','Снять предмет','Unequip item');
   root.append(el('div',{class:'stage-picker-foot'},[
    el('button',{type:'button',class:'stage-picker-unequip',onclick:api.unequip},[actionIcon('remove'),remove])
   ]));
  }
 }else if(mode==='souls'){
  // Use the same permission model as insertion; a visible tab is not a socket.
  if(!plan.canSocket(slot,record,cap)){
   const zero=cap===0;
   const key=(zero?'soulUnavailableZero.':'soulUnavailableUnknown.')+slot;
   const ru=soulUnavailableCopy(slot,cap,false);
   const en=soulUnavailableCopy(slot,cap,true);
   const notice=el('p',{class:'stage-soul-unavailable',
    'role':'status','data-soul-unavailable':zero?'zero':'unknown',
    'data-soul-slot-type':slot,text:copy(key,ru,en)});
   const row=el('div',{class:'stage-soul-unavailable-row'});
   row.append(editable(notice,key,ru,en));

   body.append(row);
   return;
  }
  const row=sockets(false);
  const title=editable(el('h4',{text:copy('soulSlotsHeading','Слоты душ','Soul slots')}),
   'soulSlotsHeading','Слоты душ','Soul slots');
  const summaryLine=el('div',{class:'showcase-soul-head'},[title,count(),row]);
  body.append(summaryLine);
  const next=showcaseApproval({soul:true,
   label:positions[api.selectedSocket]?tr('Заменить','Replace'):tr('Вставить','Insert'),
   apply:({record})=>api.assignSoul(record)});
  const searchRu='Поиск совместимой души',searchEn='Find a compatible Soul';
  const query=el('input',{type:'search',placeholder:copy('soulSearch',searchRu,searchEn),
   'data-soul-query':'1','data-equipment-copy-placeholder':'soulSearch',
    value:api.soulQuery||''});
  bind(query,'pickerSoulSearchAria','Поиск души','Find Soul','aria-label');
  const list=el('div',{class:'stage-rich-list'});
  // Render at most 80 compatible Souls initially, but never make the rest of
  // the catalog inaccessible. Appending pages leaves existing rows, previews
  // and owner editors mounted instead of rebuilding the whole list.
  const pageSize=80;
  let results=[],shown=0;
  const moreRu='Показать ещё души',moreEn='Show more Souls';
  const more=el('button',{type:'button',class:'stage-soul-more',
   text:copy('soulShowMore',moreRu,moreEn),'data-soul-more':''});
  const progress=el('small',{class:'stage-soul-progress','data-soul-progress':'',
   role:'status','aria-live':'polite'});
  // Edit only the caption while keeping the live numbers and Soul IDs outside D1.
  // These nodes stay mounted when another page of Souls is appended.
  const progressRu='Душ',progressEn='Souls';
  const progressLabel=editable(el('span',{'data-soul-progress-label':'',
   text:copy('soulProgressLabel',progressRu,progressEn)}),
   'soulProgressLabel',progressRu,progressEn);
  const progressCount=el('span',{'data-soul-progress-count':''});
  if(english)progress.append(progressCount,document.createTextNode(' '),progressLabel);
  else progress.append(progressLabel,progressCount);

  const moreControl=labeledAction(more,'soulShowMore',moreRu,moreEn);
  const paging=el('div',{class:'stage-soul-more-row'},[moreControl,progress]);
  const updatePaging=()=>{
   list.dataset.soulVisible=String(shown);
   list.dataset.soulTotal=String(results.length);
   // The fully loaded list still needs its accurate count. Hide the More
   // action (and its owner pencil) without discarding the status node.
   progressCount.textContent=english?shown+' of '+results.length:
    ': '+shown+' из '+results.length;
   moreControl.hidden=shown>=results.length;
   if(results.length&&paging.parentNode!==list)list.append(paging);
   else if(!results.length&&paging.parentNode===list)paging.remove();
  };
  const appendResults=start=>{
   let firstNew=null;
   for(const rec of results.slice(start,shown)){
    const button=el('button',{type:'button',class:'stage-rich-result','aria-pressed':'false'});
    const src=icons(rec,'soul');
    if(src){const image=el('img',{src,alt:''});image.onerror=()=>image.replaceWith(el('span',{text:'✦'}));button.append(image)}
    const name=globalThis.PandoraItemPresentation?.displayName(rec,
     tr('Душа без названия','Unnamed Soul'),english?'en':'ru')||
     tr('Душа без названия','Unnamed Soul');
    const caption=el('span',{text:name,class:'stage-soul-result-caption'});
    let row=button;
    if(api.canEdit){
     caption.setAttribute('data-owner-record','soul:'+rec.id);
     caption.setAttribute('data-owner-field',english?'nameEn':'name');
     button.append(caption);
     guardCaptionAction(button,caption);
    }else button.append(caption);
    const note=showcaseNote(rec,'soul',english?'en':'ru');
    if(note)button.append(el('small',{class:'showcase-effect',text:note}));
    next.track(button,{record:rec,name,subtitle:copy('pickerSoulSlotCaption','Слот','Slot')+' '+(api.selectedSocket+1),
     occupied:Boolean(positions[api.selectedSocket]),same:String(positions[api.selectedSocket]?.id)===String(rec.id)});
    // No extra wrapper: keep the real list grid and the clicked More control.
    if(paging.parentNode===list)list.insertBefore(row,paging);
    else list.append(row);
    if(!firstNew)firstNew=button;
    attachPreview(button,rec,icons,'soul');
   }
   updatePaging();
   return firstNew;
  };
  more.addEventListener('click',()=>{
   if(shown>=results.length)return;
   const focused=document.activeElement===more,previous=shown;
   shown=Math.min(results.length,shown+pageSize);
   api.onSoulShown?.(shown);
   const firstNew=appendResults(previous);
   // The last page removes the More control. Hand keyboard focus to its
   // first newly available Soul instead of dropping it to the page body.
   if(focused&&shown===results.length)firstNew?.focus({preventScroll:true});
  });
  const draw=({resetPage=false}={})=>{
   list.replaceChildren();next.clear();
   results=Object.values(api.catalog.souls||{}).filter(rec=>
    plan.validSoul(rec,slot)&&matchesSoulSearch(rec,query.value||''));
   if(sort.value==='name')results.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),english?'en':'ru'));
   const restored=Number.isInteger(api.soulShown)&&api.soulShown>=pageSize?
    api.soulShown:pageSize;
   shown=Math.min(results.length,resetPage?pageSize:restored);
   if(!results.length){
    updatePaging();
    const ru='Совместимых душ не найдено',en='No compatible Souls found';
    list.append(editable(el('p',{class:'muted',text:copy('soulSearchEmpty',ru,en)}),
     'soulSearchEmpty',ru,en));
    return;
   }
   appendResults(0);
  };
  query.addEventListener('input',()=>{api.onSoulQuery?.(query.value);draw({resetPage:true})});
  if(api.canEdit)body.append(editable(el('label',{
   class:'stage-soul-search-caption',text:copy('soulSearch',searchRu,searchEn)}),
   'soulSearch',searchRu,searchEn,{onCommitted:visible=>{query.placeholder=visible;}}));
  const removeRu='Извлечь душу из выбранного слота';
  const removeEn='Remove Soul from selected slot';
  const remove=el('button',{type:'button',class:'stage-enchant-reset',
   text:'✕ '+copy('soulRemove',removeRu,removeEn),
   onclick:event=>{
    if(event?.target?.closest?.('.wiki-inline-input'))return;
    api.assignSoul(null);
   }});
  remove.disabled=!positions[api.selectedSocket];
  summaryLine.append(labeledAction(remove,'soulRemove',removeRu,removeEn,'✕'));
  const sort=showcaseSort('soul',api.soulSort,order=>{
   api.onSoulSort?.(order);list.scrollTop=0;draw();
  });
  const filters=el('div',{class:'showcase-filters'},[query,sort]);
  body.append(filters,list);
  root.append(el('div',{class:'stage-picker-foot'},[next.preview,next.confirm]));
  draw();
 }
}
root.PandoraStageItemUI=Object.freeze({
 render,summary,showcaseSort,showcaseNote,showcaseApproval,transitionPicker,matchesSoulSearch,attachPreview,dismissPreview,actionIcon,actionLabels,soulUnavailableCopy
});
})(typeof window==='undefined'?globalThis:window);
