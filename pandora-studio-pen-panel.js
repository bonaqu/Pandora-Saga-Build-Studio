(function(root){
'use strict';
// Owner-only. Measurements live in this dialog, never in the character,
// browser storage, user overrides or the automatic catalog comparison.
function open({h,modal,calculator,weapons,equipped,heroRange,image,alias,branch,lang,caption,save}){
 const tr=(ru,en)=>lang==='en'?en:ru;
 const el=(tag,cls,text)=>h(tag,{class:cls,...(text==null?{}:{text})});
 const label=(key,ru,en,tag='span')=>{
  const node=el(tag,'pen-copy');caption(node,key,ru,en);return node;
 };
 const button=(cls,text,onclick)=>h('button',{class:cls,text,onclick,type:'button'});
 const span=(text,cls='')=>el('span',cls,text);
 const box=(cls,...children)=>h('div',{class:cls},children);
 const empty=()=>['','',''];
 const missing=w=>w.PEN==null;
 const range=(a,b)=>a===b?String(a):a+'–'+b;
 const ids=new Map(weapons.map(w=>[Number(w.id),w]));
 const pending=()=>weapons.filter(w=>missing(w)&&!saved.has(w.id));
 const saved=new Map(),drafts=new Map();
 let item=pending().find(w=>Number(w.id)===Number(equipped))||pending()[0]||weapons[0];
 if(!item)throw Error('Missing weapons');
 let listMode=pending().length?'missing':'all',busy=false,demo=false;
 const known=w=>saved.get(w.id)??w.PEN;
 const current=()=>demo?sample:drafts.get(item.id);
 const sample=[['87','100','50'],['77','100','12']];
 const hasData=rows=>rows.some(row=>row.some(s=>s.trim()!==''));
 const dirty=()=>[...drafts.values()].some(hasData);
 const pane=box('pen-panel'),rail=el('aside','pen-rail'),main=el('section','pen-main');
 const search=h('input',{type:'search',class:'pen-find',placeholder:tr('Название или № оружия','Weapon name or ID'),
  'aria-label':tr('Поиск оружия','Search weapons')});
 const list=box('pen-weapons'),total=span('','pen-total');
 const tabMissing=button('',tr('Без PEN','Missing PEN'),()=>filter('missing'));
 const tabAll=button('',tr('Все','All'),()=>filter('all'));
 const portrait=w=>{
  const src=image(w);
  return src?h('img',{src,alt:'',width:44,height:44,loading:'lazy'}):span('◇','pen-empty-icon');
 };
 const compact=w=>String(w.name||'№'+w.id);
 const nav=box('pen-list-count',label('weapons','Оружие','Weapons'),total);
 rail.append(nav,box('pen-tabs',tabMissing,tabAll),search,list);
 const demoButton=button('pen-example','',()=>{
  if(!ids.has(1))return;
  demo=!demo;render();
 });
 demoButton.hidden=!ids.has(1);
 const lead=box('pen-lead',label('lead','Надень оружие в игре. Введи обе границы физической атаки героя и зелёное число в скобках из умений.',
  'Equip this weapon in the game. Enter both physical attack limits and the green number in parentheses from Skills.','p'),demoButton);
 const header=box('pen-identity'),dataRows=box('pen-rows');
 const action=button('pen-add',tr('＋ Ещё замер','＋ Add reading'),()=>{
  if(busy||demo)return;
  const rows=current();if(rows.length>=12)return;
  rows.push(empty());inputs();dataRows.lastElementChild.querySelector('input').focus();update();
 });
 const reset=button('pen-reset',tr('Очистить','Clear'),()=>{
  if(busy||demo||!hasData(current()))return;
  if(current().length>1&&!confirm(tr('Очистить замеры этого оружия?','Clear readings for this weapon?')))return;
  drafts.set(item.id,[empty()]);inputs();update();dataRows.querySelector('input').focus();
 });
 const hint=el('details','pen-guide');
 hint.append(el('summary','',tr('Где смотреть значения?','Where do I find these numbers?')),
  label('attackHelp','Открой характеристики героя в игре. Из строки физической атаки возьми левое и правое число. Можно вставить диапазон целиком в первое поле.',
   'In the game, read the left and right numbers on the physical attack line of the character sheet. Paste the whole range into the first field if you like.','p'),
  label('rankHelp','В умениях найди указанную выше ветку. В записи 54.0(41)/70 нужно зелёное число 41 в скобках. Введи его как есть.',
   'Find the branch shown above in Skills. For 54.0(41)/70 use the green number 41 in parentheses. Enter it as shown.','p'),
  label('method','Из максимума вычитается потеря атаки. И процент потери, и сама потеря округляются вниз. Поэтому один замер может подходить нескольким PEN.',
   'The game subtracts a loss from maximum attack. The percentage and the loss are both rounded down, so several PEN values can match a reading.','p'),
  el('code','','r = ⌊100 × PEN / (200 + 6 × M)⌋\nmin = max − ⌊max × r / 100⌋'));
 const readHead=box('pen-measure-title',label('measure','Замеры в игре','In-game readings','h3'),hint);
 const heads=box('pen-heads',span('№'),label('min','Мин. атака','Min ATK'),label('max','Макс. атака','Max ATK'),
  label('mastery','Мастерство','Mastery'),span('PEN'),span(''));
 const output=el('section','pen-output'),notice=el('p','pen-notice');
 notice.setAttribute('role','status');
 const value=el('b','pen-value'),explain=box('pen-explain'),details=box('pen-details');
 const number=box('pen-number',span('PEN'),value);
 const commit=button('pen-commit','',submit);
 const next=button('pen-next',tr('Следующее оружие →','Next weapon →'),()=>{
  const w=pending()[0];if(!w)return;
  search.value='';listMode='missing';choose(w);
 });
 const footer=box('pen-foot',notice,commit,next);
 const experiment=el('details','pen-experiment');
 const tryRank=h('input',{type:'range',min:0,max:90,step:1,'aria-label':tr('Пробное мастерство','Test mastery')});
 const tryMax=h('input',{type:'text',inputmode:'numeric','aria-label':tr('Пробный максимум атаки','Test maximum attack')});
 const rankValue=el('output',''),variants=box('pen-details');
 experiment.append(el('summary','',tr('Сравнить при другом мастерстве','Compare at another mastery')),
  box('pen-model',h('label',{},[tr('Мастерство ','Mastery '),rankValue,tryRank]),
   h('label',{},[tr('Макс. атака','Max ATK'),tryMax])),
  variants,el('small','',tr('Это прогноз. В замеры попадут только числа, которые ты введёшь выше.',
  'Preview only. Only the readings entered above count towards PEN.')));
 output.append(box('pen-summary',number,explain),details,experiment);
 function predict(){
  const {candidates}=read(),mastery=Number(tryRank.value),maximum=Number(tryMax.value);
  const groups=[],kind=item.kind,key=calculator.characterAttackBranch[kind];
  rankValue.textContent=mastery;
  for(const PEN of candidates||[]){
   if(!/^\d+$/.test(tryMax.value)||maximum<1)break;
   const spread=calculator.characterSheetPhysicalAttackRange({maximum,weapon:{kind,PEN},branchMasteries:{[key]:mastery}});
   const min=spread?.minimum,prev=groups.at(-1);
   if(prev&&prev.min===min)prev.to=PEN;
   else groups.push({from:PEN,to:PEN,min});
  }
  const tag=tr('Мин. ','Min ');
  variants.replaceChildren(...groups.map(g=>span((g.min==null?'—':tag+g.min)+' → PEN '+range(g.from,g.to),'pen-check')));
  if(!groups.length)variants.textContent=tr('Укажи целый максимум больше нуля.','Enter a positive whole number.');
 }
 tryRank.oninput=tryMax.oninput=predict;
 main.append(lead,header,readHead,heads,dataRows,box('pen-actions',action,reset),output,footer);
 pane.append(rail,main);
 const dialog=modal(tr('Расчёт пробития','Calculate penetration'),pane,{
  canClose:()=>!busy&&!pane.querySelector('.wiki-inline-input')&&(!dirty()||
   confirm(tr('Закрыть панель и удалить несохранённые замеры?','Discard unsaved readings and close?')))
 });
 dialog.classList.add('pen-dialog');
 const title=dialog.querySelector('h2');
 caption(title,'heading','Расчёт пробития','Calculate penetration');
 function filter(key){
  listMode=key;search.value='';drawList();
 }
 function drawList(){
  const q=search.value.toLowerCase().trim().replace(/^[№#]\s*/,'');
  const pool=listMode==='missing'?pending():weapons;
  const filtered=pool.filter(w=>!q||(/^\d+$/.test(q)?String(w.id)===q:
   [w.name,alias(w.id),branch(calculator.characterAttackBranch[w.kind])].join(' ').toLowerCase().includes(q)));
  for(const [tab,k] of [[tabMissing,'missing'],[tabAll,'all']])tab.setAttribute('aria-pressed',String(listMode===k));
  tabMissing.textContent=tr('Без PEN','Missing PEN')+' · '+pending().length;
  total.textContent=filtered.length+' / '+weapons.length;
  const top=list.scrollTop,left=list.scrollLeft,frag=document.createDocumentFragment();
  for(const w of filtered){
   const b=button('pen-pick','',()=>choose(w));
   b.dataset.weapon=w.id;b.setAttribute('aria-pressed',String(!demo&&item.id===w.id));
   const num=known(w);
   const meta='№'+w.id+(num!=null?'   ·   PEN '+num:'');
   b.append(portrait(w),box('pen-pick-info',el('strong','',compact(w)),el('small','',meta)));
   if(hasData(drafts.get(w.id)||[]))b.append(span('●','pen-dot'));
   frag.append(b);
  }
  if(!filtered.length)frag.append(el('p','pen-nothing',q?tr('Ничего не найдено','No matches'):
   tr('У всего оружия указан PEN.','All weapons have PEN.')));
  list.replaceChildren(frag);list.scrollTop=top;list.scrollLeft=left;
 }
 function choose(w){
  if(busy)return;
  item=w;demo=false;render();
  if(innerWidth<740)main.scrollIntoView({block:'start'});
  else main.scrollTop=0;
 }
 function inputs(){
  const rows=current();dataRows.replaceChildren();
  rows.forEach((values,i)=>{
   const row=box('pen-reading',span(String(i+1).padStart(2,'0'),'pen-index'));
   const labels=[tr('Минимальная атака','Minimum attack'),tr('Максимальная атака','Maximum attack'),tr('Зелёное мастерство','Green mastery')];
   const controls=values.map((v,k)=>{
    const input=h('input',{type:'text',inputmode:'numeric',value:v,placeholder:k===2?'0–90':'—',
     'data-pen-field':['min','max','mastery'][k],readOnly:demo,
     'aria-label':labels[k]+' · '+(i+1)});
    input.addEventListener('input',()=>{
     if(demo)return;values[k]=input.value.trim();update();
    });
    input.addEventListener('paste',event=>{
     if(demo)return;
     const raw=event.clipboardData?.getData('text')?.trim()||'';
     const matched=k===0?raw.match(/^(\d+)\s*[-–—…]\s*(\d+)$/):
      k===2?raw.match(/^\d+(?:[.,]\d+)?\s*\((\d+)\)\s*\/\s*\d+$/):null;
     if(!matched)return;
     event.preventDefault();
     matched.slice(1).forEach((v,j)=>{controls[k+j].value=values[k+j]=v});
     if(k===0)controls[2].focus();update();
    });
    input.addEventListener('keydown',e=>{
     if(e.key==='Enter'){e.preventDefault();(controls[k+1]||row.nextElementSibling?.querySelector('input')||action).focus()}
    });
    return input;
   });
   const remove=button('pen-remove','×',()=>{
    if(demo||busy)return;
    rows.splice(i,1);if(!rows.length)rows.push(empty());
    inputs();update();dataRows.children[Math.min(rows.length-1,i)].querySelector('input').focus();
   });
   remove.disabled=demo;remove.setAttribute('aria-label',tr('Убрать замер ','Remove reading ')+(i+1));
   row.append(...controls,span('','pen-range'),remove);
   dataRows.append(row);
  });
 }
 function render(){
  const w=demo?ids.get(1):item;
  if(!drafts.has(item.id))drafts.set(item.id,[empty()]);
  demoButton.textContent=demo?tr('← К замерам','← My readings'):tr('Пример со Спатой','Spata example');
  const key=calculator.characterAttackBranch[w.kind];
  const knownValue=known(w);
  header.replaceChildren(box('pen-art',portrait(w)),box('pen-id-text',
   el('small','',demo?tr('УЧЕБНЫЙ ПРИМЕР','WORKED EXAMPLE'):'№'+w.id+'   ·   '+(knownValue==null?
    tr('Нет данных о PEN','PEN missing'):'PEN '+knownValue)),el('h3','',compact(w)),
   span(tr('Ветка · ','Branch · ')+(key?branch(key):'—'))),
   box('pen-base',span(tr('Уровень','Level')),el('b','',w.level??'—')));
  drawList();inputs();update();
 }
 function read(){
  const rows=current();
  if(!hasData(rows))return {status:'empty'};
  const readings=rows.map(row=>row.map(x=>/^\d+$/.test(x)?Number(x):NaN))
   .map(([minimum,maximum,mastery])=>({minimum,maximum,mastery}));
  return {...calculator.solveWeaponPen(readings),readings};
 }
 function update(){
  const r=read(),w=demo?ids.get(1):item;
  const unique=r.status==='unique',bad=r.status==='invalid'||r.status==='conflict';
  const isSaved=saved.has(w.id),existing=known(w),mapped=Boolean(calculator.characterAttackBranch[w.kind]);
  experiment.open=false;experiment.hidden=r.status!=='ambiguous'||!mapped;
  if(experiment.hidden)variants.replaceChildren();
  else{
   const preview=r.suggestion||r.readings.at(-1);
   tryRank.value=preview.mastery;tryMax.value=preview.maximum;predict();
  }
  action.disabled=demo||current().length>=12;reset.disabled=demo||!hasData(current());
  for(const [i,row] of [...dataRows.children].entries()){
   const info=r.rows?.[i],invalid=(i===r.invalidIndex&&!current()[i].includes(''))||info?.count===0;
   row.classList.toggle('is-error',invalid);
   row.querySelector('.pen-range').textContent=info?.count?range(info.from,info.to):'—';
   for(const input of row.querySelectorAll('input'))input.setAttribute('aria-invalid',String(invalid&&input.value!==''));
  }
  output.dataset.state=r.status;value.textContent=unique?r.pen:r.count?range(r.from,r.to):'—';
  let heading,message;
  const extra=[];
  if(r.status==='empty'){
   heading=tr('Введи три числа','Enter three values');
   message=tr('Например, из атаки 87–100 введи 87 и 100. Из записи 54.0(41)/70 возьми 41. Можно вставить обе строки целиком.',
    'For an attack range of 87–100, enter 87 and 100. For 54.0(41)/70, enter 41. You can paste both strings.');
   if(isSaved){
    output.dataset.state='unique';value.textContent=existing;
    heading=tr('Пробитие сохранено','Penetration saved');
    message=tr('При смене героя или мастерства минимум атаки обновится автоматически.',
     'Minimum attack will update automatically when the hero or mastery changes.');
   }
  }else if(r.status==='invalid'){
   const v=current()[r.invalidIndex]||[];
   const partial=v.includes('');
   heading=tr('Замер ','Reading ')+((r.invalidIndex??0)+1);
   message=partial?tr('Заполни все три поля или убери незавершённый замер.','Complete all three fields or remove the unfinished row.'):
    tr('Введи целые числа. Максимум больше нуля, минимум от 0 до максимума, мастерство от 0 до 90.',
     'Use whole numbers. Maximum must be positive, minimum between 0 and maximum, mastery between 0 and 90.');
   if(partial)output.dataset.state='partial';
  }else if(bad){
   heading=tr('Значения не сходятся','Readings disagree');
   message=tr('Проверь границы атаки, ветку и оружие. Ни один PEN не объясняет все замеры.','Check attack limits, branch and weapon. No PEN fits every reading.');
  }else if(unique){
   heading=tr('Одно значение подходит ко всем замерам','One value fits every reading');
   message=demo?tr('Учебные значения для Спаты. Диапазоны 65–69 и 63–65 пересекаются только на 65.','Sample Spata readings. The ranges 65–69 and 63–65 overlap only at 65.'):
    tr('Обратная проверка по формуле Книги героя','Verified with the Hero Book formula');
   for(const [i,reading] of r.readings.entries()){
    const predicted=calculator.characterSheetPhysicalAttackRange({maximum:reading.maximum,weapon:{kind:w.kind,PEN:r.pen},
     branchMasteries:{[calculator.characterAttackBranch[w.kind]]:reading.mastery}});
    if(predicted)extra.push(span('✓  '+(i+1)+'   ·   '+predicted.minimum+'–'+predicted.maximum,'pen-check'));
   }
  }else{
   const s=r.suggestion;
   heading=tr('Осталось вариантов · ','Possible values · ')+r.count;
   message=s?tr('Добавь замер того же оружия при другом мастерстве. Пример для мастерства ','Add a reading for this weapon at a different mastery. Example at mastery ')+s.mastery+
    tr(' и максимума атаки ',' and maximum attack ')+s.maximum+'.':
    tr('При доступных уровнях мастерства варианты неразличимы. Нужен PEN из независимого источника.',
     'These values are indistinguishable at available mastery levels. Verify PEN from an independent source.');
   if(s)for(const g of s.groups.slice(0,7))extra.push(span(tr('Мин. ','Min ')+g.minimum+' → PEN '+range(g.from,g.to),'pen-check'));
   if(s?.groups.length>7)extra.push(span('+'+(s.groups.length-7)));
  }
  if(!demo&&(unique||isSaved&&r.status==='empty')){
   const hero=heroRange(w.id,unique?r.pen:existing);
   if(hero)extra.push(span(tr('АТК текущего героя ','Current hero ATK ')+hero.minimum+'–'+hero.maximum,'pen-check'));
  }
  explain.replaceChildren(el('strong','',heading),el('p','',message));
  details.replaceChildren(...extra);
  const allow=!demo&&existing==null&&mapped;
  commit.hidden=!allow;commit.disabled=!unique||busy;
  commit.textContent=unique?tr('Записать PEN ','Save PEN ')+r.pen+tr(' в D1',' to D1'):tr('Записать в D1','Save to D1');
  next.hidden=demo||!isSaved||pending().length===0;
  notice.textContent=demo?tr('Пример не сохраняется. Твои замеры остались в панели.','This example cannot be saved. Your readings are still here.'):
   isSaved?tr('Сохранено в D1. Книга героя обновлена.','Saved to D1. Hero Book updated.'):
   existing!=null?tr('Режим проверки. В D1 уже есть PEN ','Check only. D1 already contains PEN ')+existing+'.':
   !mapped?tr('Неизвестна ветка оружия. Запись недоступна.','Unknown weapon branch. Saving unavailable.'):
   unique?tr('Проверь замеры. После записи минимум атаки пересчитается.','Check your readings. Saving recalculates minimum attack.'):
   tr('Для записи нужен один точный результат.','Saving requires a single result.');
 }
 async function submit(){
  if(demo||busy||known(item)!=null||pane.querySelector('.wiki-inline-input'))return;
  const r=read(),w=item;
  if(r.status!=='unique'||!calculator.characterAttackBranch[w.kind])return;
  if(!confirm(compact(w)+' · №'+w.id+'\nPEN '+r.pen+'\n\n'+tr('Сохранить пробитие в D1 для всех игроков?','Save penetration to D1 for all players?')))return;
  busy=true;pane.inert=true;commit.disabled=true;
  notice.textContent=tr('Сохраняю и проверяю D1…','Saving and checking D1…');
  try{
   await save(w.id,r.readings,r.pen);
   saved.set(w.id,r.pen);drafts.delete(w.id);render();
  }catch(error){
   notice.textContent=String(error?.message||tr('Проверь соединение и повтори сверку.','Check your connection and data.'));
   commit.disabled=false;
  }finally{busy=false;pane.inert=false}
 }
 search.oninput=drawList;
 pane.addEventListener('pointerdown',event=>{
  if(pane.querySelector('.wiki-inline-input')&&!event.target.closest('.wiki-inline-input')){
   event.preventDefault();event.stopPropagation();
  }
 },true);
 render();
 const active=list.querySelector('[aria-pressed="true"]');
 if(active)list.scrollTop=Math.max(0,active.offsetTop-list.offsetTop-8);
}
root.PandoraPenPanel=Object.freeze({open});
})(window);
