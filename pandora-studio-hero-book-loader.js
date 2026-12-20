(function(root){
'use strict';
// Share one lazy module for the Book and build comparison.
const self=document.currentScript;
if(!self?.src)throw Error('Missing Hero Book loader URL');
const base=new URL(self.src,document.baseURI);
if(base.origin!==location.origin)throw Error('Hero Book loader must be same-origin');
const target=new URL('pandora-studio-hero-book.js'+base.search,base);
const directory=path=>path.slice(0,path.lastIndexOf('/')+1);
if(target.origin!==base.origin||directory(target.pathname)!==directory(base.pathname))
 throw Error('Hero Book module location mismatch');
const ready=()=>typeof root.PandoraStageAttributes?.render==='function'&&
 typeof root.PandoraStageAttributes?.summaryRows==='function'&&
 Array.isArray(root.PandoraStageAttributes?.bookPages);
let pending=null,attempt=0;
function download(){
 return new Promise((resolve,reject)=>{
  // Removing a timed-out script does not cancel its fetch in every browser.
  // A retry needs its own URL while preserving the release and local path.
  const requestUrl=new URL(target.href);
  if(attempt>0)requestUrl.searchParams.set('bookRetry',String(attempt));
  attempt++;
  const element=document.createElement('script');
  // This independent module must not wait behind an obsolete ordered script.
  element.async=true;element.src=requestUrl.href;
  element.dataset.heroBookLazy='';
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;clearTimeout(deadline);
   element.onload=null;element.onerror=null;
   if(error){element.remove();reject(error)}
   else if(!ready()){element.remove();reject(Error('Hero Book module did not initialize'))}
   else resolve(root.PandoraStageAttributes);
  };
  element.onload=()=>finish();
  element.onerror=()=>finish(Error('Hero Book module is unavailable'));
  const deadline=setTimeout(()=>finish(Error('Hero Book module timed out')),20000);
  document.head.append(element);
 });
}
function ensure(){
 if(ready())return Promise.resolve(root.PandoraStageAttributes);
 if(pending)return pending;
 pending=download().then(value=>{pending=null;return value},error=>{
  pending=null;throw error;
 });
 return pending;
}
const bindingDuration=520,returnDuration=460;
let cancelBinding=null;
function stopBinding(){return cancelBinding?.()}
function playBinding(hero,caption,profile,closing=false,from){
 const interrupted=stopBinding();
 const frame=hero?.closest('.portrait-frame');
 if(!frame||!caption||caption.hidden||!hero.naturalWidth||!hero.naturalHeight||
    root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const closedWidth=frame.clientWidth,H=frame.clientHeight,imageH=H-caption.offsetHeight;
 if(closedWidth<100||H<100||imageH<1)return;
 const initial=from??interrupted??(closing?1:0);
 const duration=closing?initial*returnDuration:(1-initial)*bindingDuration;
 if(duration<1)return;
 const stage=frame.parentElement,book=frame.querySelector('#stageAttributes');
 const surface=document.createElement('canvas'),ctx=surface.getContext('2d');
 if(!ctx)return;
 let request,progress=initial;
 function finish(){
  root.cancelAnimationFrame(request);
  surface.remove();
  frame.classList.remove('book-turn','book-closing');
  stage.style.removeProperty('--book-inset');
  if(closing)book.inert=false;
  cancelBinding=null;
  return progress;
 }
 cancelBinding=finish;
 frame.classList.add('book-turn');
 if(closing){frame.classList.add('book-closing');book.inert=true}
 const W=frame.clientWidth;
 const canvas=(w=W,h=H)=>{
  const node=document.createElement('canvas');
  node.width=w;node.height=h;return node;
 };
 surface.width=W;surface.height=H;
 surface.className=closing?'stage-book-return':'stage-book-binding';
 surface.setAttribute('aria-hidden','true');
 const pi=Math.PI,clamp=x=>Math.max(0,Math.min(1,x)),ease=t=>t*(.27+.73*t*(3-2*t));
 const unit=Math.min(W/574,H/594);
 function grad(c,x,y,u,v,stops){
  const g=c.createLinearGradient(x,y,u,v);
  for(const [p,col] of stops)g.addColorStop(p,col);
  return g;
 }
 function stripe(c,x,y,w,h,stops){
  if(w<=0)return;
  c.fillStyle=grad(c,x,y,x+w,y,stops);c.fillRect(x,y,w,h);
 }
 function diamond(c,x,y,r){
  c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);
  c.closePath();c.stroke();
 }
 function parchment(title){
  const sheet=canvas(),c=sheet.getContext('2d');
  c.fillStyle=grad(c,0,0,W,H,[[0,'#573f2a'],[.46,'#36261b'],[1,'#281a12']]);
  c.fillRect(0,0,W,H);
  c.strokeStyle='#8d6b42';c.lineWidth=1;
  for(const k of [6.5,11.5])c.strokeRect(k,k,W-2*k,H-2*k);
  c.strokeStyle='#ac8452';
  for(const [x,y,a] of [[12,12,0],[W-12,12,1],[W-12,H-12,2],[12,H-12,3]]){
   c.save();c.translate(x,y);c.rotate(a*pi/2);c.scale(unit,unit);
   c.stroke(new Path2D('M0 44V0H44 M0 33L6 27V18L18 6H27L33 0 M9 6L12 9 9 12 6 9Z'));
   c.restore();
  }
  c.save();c.translate(W/2,H/2-5*unit);c.scale(unit,unit);
  for(const dir of [-1,1]){
   c.save();c.scale(dir,1);
   c.strokeStyle=grad(c,18,0,195,0,[[0,'#ad8651'],[1,'#ac845200']]);
   c.beginPath();c.moveTo(20,0);c.lineTo(195,0);c.stroke();diamond(c,15,0,2.5);
   c.restore();
  }
  c.strokeStyle='#c3985d';diamond(c,0,0,7);diamond(c,0,0,3);
  if(title){
   c.fillStyle='#f3dfb6';c.textAlign='center';
   c.font='700 38px "Cormorant Garamond",Georgia,serif';
   c.fillText(caption.textContent.trim(),0,-27,530);
   c.fillStyle='#d5b68b';c.font='400 14px Manrope,Arial';
   c.fillText(profile,0,37,530);
  }
  c.restore();
  stripe(c,0,0,51*unit,H,[[0,'#120d09cb'],[.25,'#1b120948'],[1,'#110f0d00']]);
  return sheet;
 }
 const front=canvas(closedWidth,H),fc=front.getContext('2d');
 const cover=frame.querySelector('.chronicle-cover'),inner=cover?1-44/574:1;
 const scale=Math.min(closedWidth/hero.naturalWidth,imageH/hero.naturalHeight)*inner;
 const width=hero.naturalWidth*scale,height=hero.naturalHeight*scale;
 fc.fillStyle='#1e170f';fc.fillRect(0,0,closedWidth,H);
 fc.drawImage(hero,(closedWidth-width)/2,(imageH-height)/2,width,height);
 if(cover)fc.drawImage(cover,0,0,closedWidth,imageH);
 const style=root.getComputedStyle(caption);
 fc.fillStyle=grad(fc,0,imageH,0,H,[[0,'#3d2c1e'],[1,'#251b13']]);
 fc.fillRect(0,imageH,closedWidth,H-imageH);
 fc.fillStyle=style.borderTopColor;fc.fillRect(0,imageH,closedWidth,1);
 fc.fillStyle=style.color;fc.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
 fc.textAlign='center';fc.fillText(caption.textContent.trim(),closedWidth/2,H-6,closedWidth-20);
 // Rotate the paper into fold coordinates. The return side is mirrored
 // around the arc, with its projected width given by R * sin(angle).
 const a=-.055,w=Math.ceil(W*Math.cos(a)-H*Math.sin(a)),h=Math.ceil(H*Math.cos(a)-W*Math.sin(a));
 function paper(title){
  const sheet=canvas(w,h),g=sheet.getContext('2d');
  g.translate(w/2,h/2);g.rotate(-a);g.drawImage(parchment(title),-W/2,-H/2);
  return sheet;
 }
 const face=paper(true),reverse=paper(false),scratch=canvas(w,h),fold=scratch.getContext('2d');
 function turnLeaf(p){
  const q=ease(p),R=38*unit*(.18+.82*Math.sin(pi*p)**.7),s=w*(1-q)-R*q;
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(a);ctx.translate(-w/2,-h/2);
  ctx.globalAlpha=clamp(7*p)*clamp(8*(1-p));
  stripe(ctx,s+R-2,0,2.2*R+25*unit,h,[[0,'#0804009e'],[.35,'#08040047'],[1,'#08040000']]);
  ctx.globalAlpha=1;
  fold.clearRect(0,0,w,h);
  if(s>0)fold.drawImage(face,0,0,s,h,0,0,s+.3,h);
  fold.save();fold.translate(2*s+pi*R,0);fold.scale(-1,1);
  const back=s+pi*R;
  if(back<w)fold.drawImage(reverse,back,0,w-back,h,back-.3,0,w-back+.3,h);
  fold.restore();
  const slices=Math.max(9,Math.ceil(R/2));
  for(let i=0;i<slices;i++){
   const t=i/slices,left=Math.asin(t),right=Math.asin((i+1)/slices);
   const sw=R*(right-left),x=s+R*t;
   fold.drawImage(face,s+R*left,0,sw,h,x,0,R/slices+.75,h);
   fold.drawImage(reverse,s+R*(pi-right),0,sw,h,x,0,R/slices+.7,h);
  }
  fold.globalCompositeOperation='source-atop';
  stripe(fold,s-R*.74,0,1.74*R+1,h,[[0,'#38190300'],[.3,'#4e270e42'],[.48,'#602f1110'],
   [.69,'#ffecb34c'],[.83,'#fff2c18c'],[.92,'#8e532546'],[1,'#160b04c9']]);
  fold.globalCompositeOperation='source-over';ctx.drawImage(scratch,0,0);ctx.restore();
 }
 function draw(p){
  const t=clamp((p-.15)/.56),spread=t*t*(3-2*t);
  const inset=(W-closedWidth)/2*(1-spread);
  stage.style.setProperty('--book-inset',inset+'px');
  ctx.clearRect(0,0,W,H);
  if(p<=.35){
   ctx.save();ctx.translate(W/2,H/2);ctx.rotate(a);ctx.drawImage(face,-w/2,-h/2);ctx.restore();
  }
  else turnLeaf((p-.35)/.65);
  const q=ease(clamp(p/.71)),angle=q*pi*.565;
  if(angle<pi/2){
   ctx.save();ctx.translate(inset,0);
   const depth=Math.sin(angle),end=closedWidth*Math.cos(angle)/(1-depth*.273);
   stripe(ctx,end,0,W*depth*.25,H,[[0,'#0c0500a6'],[1,'#14080100']]);
   // Perspective projection on a rigid left hinge. Only the title leaf curls.
   const strips=Math.ceil(W/6);
   let x=0;
   for(let i=1;i<=strips;i++){
    const t=i/strips,k=1/(1-t*depth*.273),right=closedWidth*t*Math.cos(angle)*k;
    ctx.drawImage(front,(i-1)*closedWidth/strips,0,closedWidth/strips,H,x,H*(1-k)/2,right-x+.75,H*k);
    x=right;
   }
   ctx.globalAlpha=Math.sin(q*pi);
   stripe(ctx,0,0,end,H,[[0,'#170901cd'],[.12,'#361c0f66'],[.78,'#ffe9b530'],[1,'#3a1c0c77']]);
   stripe(ctx,end,0,13*unit*depth,H,[[0,'#362011'],[.18,'#e7c489'],[.48,'#886339'],[.68,'#edcf8a'],[1,'#3e2012']]);
   ctx.restore();
  }
  ctx.globalAlpha=Math.sin(pi*p)*.95;
  stripe(ctx,-18*unit,0,53*unit,H,[[0,'#13070000'],[.47,'#271204d9'],[.49,'#d7ad64'],[.55,'#301606ba'],[1,'#13070000']]);
  ctx.globalAlpha=1;
 }
 function advance(now){
  const t=clamp((now-start)/duration);
  if(t>=1||!surface.isConnected||frame.classList.contains('picking')||
     frame.classList.contains('attributes')===closing||
     frame.clientWidth!==W||frame.clientHeight!==H)return finish();
  progress=initial+((closing?0:1)-initial)*t;
  try{draw(progress)}catch{return finish()}
  request=root.requestAnimationFrame(advance);
 }
 draw(initial);frame.append(surface);
 surface.addEventListener('click',finish,{once:true});
 const start=performance.now();
 request=root.requestAnimationFrame(advance);
}

root.PandoraHeroBookLoader=Object.freeze({
 playBinding,stopBinding,
 ensure,ready,sourceFile:'pandora-studio-hero-book.js'
});
})(typeof window==='undefined'?globalThis:window);
