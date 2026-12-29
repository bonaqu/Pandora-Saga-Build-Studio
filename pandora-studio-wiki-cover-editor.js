(function(root){
'use strict';
// Owner-only presentation. File bytes and filenames never enter the override.
// A bounded, re-encoded static WebP keeps the original framing editable.
async function prepareCover(file,tr){
 if(!file.size||file.size>16*1024*1024)
  throw Error(tr('Выбери файл размером до 16 МБ.','Choose a file up to 16 MB.'));
 const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const prefix=String.fromCharCode(...header);
 const type=prefix.startsWith('\x89PNG\r\n\x1a\n')?'image/png':
  prefix.startsWith('\xff\xd8\xff')?'image/jpeg':
  prefix.startsWith('RIFF')&&prefix.slice(8)==='WEBP'?'image/webp':'';
 if(!type||(file.type&&file.type!==type))
  throw Error(tr('Подойдут только PNG, JPEG или WebP.','Use a PNG, JPEG or WebP file.'));
 const image=await createImageBitmap(file).catch(()=>null);
 if(!image)throw Error(tr('Не удалось открыть изображение. Проверь файл.',
  'Could not open this image. Check the file.'));
 try{
  const side=Math.max(image.width,image.height);
  if(side>8192||image.width*image.height>32000000)
   throw Error(tr('Уменьши картинку до 32 Мп и 8192 пикселей по длинной стороне.',
    'Resize the image to at most 32 MP and 8192 pixels on the longest side.'));
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  // Reserve room in the 96,000-character value for the data prefix and crop.
  // Lower quality once before scaling down dense or transparent artwork.
  for(let size=Math.min(960,side);size>0;size=Math.floor(size*.8)){
   canvas.width=Math.max(1,Math.round(image.width*size/side));
   canvas.height=Math.max(1,Math.round(image.height*size/side));
   ctx.imageSmoothingQuality='high';
   ctx.drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [.92,.8]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
    if(blob?.type!=='image/webp')throw Error(tr(
     'Этот браузер не сохраняет WebP. Попробуй другую версию браузера.',
     'This browser cannot save WebP. Try another browser version.'));
    if(blob.size<=71700)return await new Promise((resolve,reject)=>{
     const reader=new FileReader();
     reader.onload=()=>resolve(reader.result);
     reader.onerror=()=>reject(reader.error);
     reader.readAsDataURL(blob);
    });
   }
  }
  throw Error(tr('Не удалось уменьшить изображение.','Unable to resize the image.'));
 }finally{image.close()}
}

function open({h,modal,lang,previous,save,renderCrop,seal}){
 const tr=(ru,en)=>lang==='en'?en:ru;
 const defaults={shape:'oval',mode:'cover',zoom:100,x:0,y:0};
 let original=null;
 try{
  const value=JSON.parse(previous);
  if(typeof value?.src==='string'&&value.src.startsWith('data:image/webp;base64,'))
   original=value;
 }catch{/* A broken value can still be replaced or reset to the seal. */}
 let draft=original?{...original}:null,showSeal=!draft,saving=false,loading=false;
 const button=(name,ru,en)=>h('button',{class:'button-action',type:'button',
  'data-cover-action':name,text:tr(ru,en)});
 const wrap=h('div',{class:'wiki-cover-editor'});
 const box=h('div',{tabindex:'0',role:'group','aria-label':tr(
  'Положение картинки. Перетащи или используй стрелки.',
  'Image position. Drag or use arrow keys.')});
 const stamp=seal();
 const preview=h('div',{class:'wiki-cover-preview'},[box,stamp]);
 const file=h('input',{type:'file',accept:'image/png,image/jpeg,image/webp',hidden:true});
 const choose=button('choose','Выбрать файл','Choose file');
 const reset=button('reset','Вернуть печать','Restore seal');
 const recenter=button('recenter','Сбросить кадр','Reset crop');
 const dismiss=button('cancel','Отмена','Cancel');
 const apply=button('save','Сохранить','Save');
 apply.classList.add('primary');
 const status=h('p',{class:'wiki-cover-status',role:'status'});
 const zoom=h('input',{type:'range',min:100,max:450,step:1,value:100,
  'aria-label':tr('Масштаб','Zoom')});
 const amount=h('output');
 const options=(field,label,choices)=>h('div',{class:'wiki-cover-row',role:'group',
  'aria-label':label},choices.map(([value,ru,en])=>h('button',{
   type:'button',class:'button-action',['data-'+field]:value,text:tr(ru,en),
   onclick:()=>{
    if(draft[field]===value)return;
    draft[field]=value;
    if(field==='mode')draft.x=draft.y=0;
    sync();
   }
  })));
 const controls=h('div',{class:'wiki-cover-framing'},[
  h('p',{text:tr('Перетащи картинку внутри рамки или сдвинь её стрелками.',
   'Drag inside the frame or use the arrow keys to move the image.')}),
  options('shape',tr('Рамка','Frame'),[
   ['oval','Овал','Oval'],['arch','Арка','Arch'],['panel','Панно','Panel']]),
  options('mode',tr('Расположение','Fit'),[
   ['cover','Заполнить','Fill'],['contain','Вписать','Fit']]),
  h('label',{},[tr('Масштаб','Zoom'),zoom,amount]),recenter
 ]);
 wrap.append(preview,file,h('div',{class:'wiki-cover-row'},[choose,reset]),controls,
  h('p',{class:'wiki-cover-help',text:tr(
   'PNG, JPEG или WebP до 16 МБ. После сохранения весь снимок будет доступен посетителям, включая края за рамкой.',
   'PNG, JPEG or WebP up to 16 MB. Visitors can access the entire saved image, including areas outside the frame.')}),status,
  h('div',{class:'wiki-cover-row wiki-cover-actions'},[dismiss,apply]));
 const dialog=modal(tr('Обложка энциклопедии','Encyclopedia cover'),wrap,
  {canClose:()=>!saving});
 const close=dialog.querySelector('button.close');
 // Disabling a focused button drops focus to the document. Park it inside
 // the shared dialog so Escape and the Tab loop still work during a request.
 const heading=dialog.querySelector('h2');
 const message=(text,error=false)=>{
  status.classList.toggle('error',error);
  status.textContent=text;
 };
 const frameButtons=[...controls.querySelectorAll('button')];
 function sync(){
  const busy=saving||loading;
  const custom=draft&&!showSeal;
  stamp.hidden=Boolean(custom);
  controls.hidden=box.hidden=!custom;
  box.inert=busy;
  choose.disabled=busy;
  reset.hidden=!draft&&previous===null;
  reset.textContent=showSeal&&draft?tr('К картинке','Use image'):tr('Вернуть печать','Restore seal');
  reset.disabled=busy||(!draft&&showSeal&&previous===null);
  close.disabled=dismiss.disabled=saving;
  for(const node of frameButtons){
   node.disabled=busy;
   if(!custom||node===recenter)continue;
   const field=node.hasAttribute('data-mode')?'mode':'shape';
   node.setAttribute('aria-pressed',String(node.dataset[field]===draft[field]));
  }
  zoom.disabled=busy;
  if(custom){
   zoom.value=String(draft.zoom);
   amount.textContent=draft.zoom+'%';
   renderCrop(box,draft);
  }
  updateSave();
 }
 function updateSave(){
  const unchanged=showSeal?previous===null:
   original&&Object.keys(draft).every(k=>draft[k]===original[k]);
  apply.disabled=Boolean(loading||saving||unchanged);
 }
 file.onchange=async()=>{
  const selected=file.files[0];file.value='';
  if(!selected||saving||loading)return;
  heading.focus({preventScroll:true});
  loading=true;sync();message(tr('Готовим изображение…','Preparing image…'));
  try{
   const src=await prepareCover(selected,tr);
   if(!wrap.isConnected)return;
   draft={src,...defaults,shape:draft?.shape||defaults.shape};
   showSeal=false;message('');
  }catch(error){
   message(error.message||tr('Не удалось открыть файл.','Could not open the file.'),true);
  }finally{
   loading=false;
   if(wrap.isConnected){
    sync();
    if(document.activeElement===heading)choose.focus({preventScroll:true});
   }
  }
 };
 choose.onclick=()=>file.click();
 reset.onclick=()=>{
  showSeal=draft?!showSeal:true;
  message(showSeal?tr('Сохрани изменения, чтобы вернуть печать.',
   'Save to restore the seal.'):'');
  sync();
 };
 recenter.onclick=()=>{Object.assign(draft,{mode:'cover',zoom:100,x:0,y:0});sync()};
 zoom.oninput=()=>{draft.zoom=Number(zoom.value);sync()};
 const clamp=n=>Math.max(-1000,Math.min(1000,Math.round(n)));
 function move(x,y){
  draft.x=clamp(x);draft.y=clamp(y);
  renderCrop(box,draft);updateSave();
 }
 let drag=null;
 box.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||saving||loading)return;
  const image=box.querySelector('img');
  if(!image?.naturalWidth)return;
  box.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:draft.x,startY:draft.y,
   width:Math.abs(image.offsetWidth-box.clientWidth),
   height:Math.abs(image.offsetHeight-box.clientHeight)};
 };
 box.onpointermove=e=>{
  if(drag?.id!==e.pointerId||!box.hasPointerCapture(e.pointerId)||saving||loading)return;
  move(drag.width?drag.startX+2000*(e.clientX-drag.x)/drag.width:drag.startX,
   drag.height?drag.startY+2000*(e.clientY-drag.y)/drag.height:drag.startY);
 };
 box.onlostpointercapture=()=>{drag=null};
 box.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const step=e.shiftKey?100:25;
  move(draft.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),
   draft.y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0));
 };
 dismiss.onclick=()=>close.click();
 apply.onclick=async()=>{
  if(apply.disabled||saving||loading)return;
  heading.focus({preventScroll:true});
  saving=true;sync();message(tr('Сохраняем…','Saving…'));
  try{
   await save(showSeal?null:JSON.stringify(draft));
   saving=false;
   if(dialog.isConnected){close.disabled=false;close.click()}
  }catch(error){
   saving=false;sync();
   message(error.httpStatus===401?tr('Войди в редактор заново.','Sign in to the editor again.'):
    error.message||tr('Не удалось сохранить обложку.','Could not save the cover.'),true);
   if(dialog.isConnected)apply.focus({preventScroll:true});
  }
 };
 sync();
 return dialog;
}
root.PandoraWikiCoverEditor=Object.freeze({open});
})(window);
