(function(root){
'use strict';
// The Hero Book is not required for the initial character or for guests
// viewing the basic planner. The same validated module also supplies A/B
// summaryRows for signed-in build comparison, so both flows share one loader.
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
// The same entry layer can cover either the loading state or the live book.
// It has no copy of the build, controls or chapter state.
const bindingDuration=520;
let cancelBinding=null;
function stopBinding(){cancelBinding?.()}
function playBinding(hero,caption,profession){
 stopBinding();
 const frame=hero?.closest('.portrait-frame');
 if(!frame||!caption||caption.hidden||!hero.naturalWidth||!hero.naturalHeight||
    root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const W=frame.clientWidth,H=frame.clientHeight;
 if(W<100||H<100)return;
 const canvas=(w=W,h=H)=>{
  const node=document.createElement('canvas');
  node.width=w;node.height=h;return node;
 };
 const surface=canvas(),ctx=surface.getContext('2d');
 if(!ctx)return;
 surface.className='stage-book-binding';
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
 function star(c,x,y,r){
  c.save();c.translate(x,y);
  for(let i=0;i<8;i++){
   const l=i%2?r*.56:r;
   c.beginPath();c.moveTo(0,-l);c.lineTo(l*.115,-l*.13);c.lineTo(0,0);
   c.lineTo(-l*.115,-l*.13);c.closePath();c.fill();c.rotate(pi/4);
  }
  c.restore();
 }
 // Draw both sides once. Keep the seal circular on narrow portrait frames.
 function parchment(title){
  const sheet=canvas(),c=sheet.getContext('2d');
  c.fillStyle=grad(c,0,0,W,H,[[0,'#ba8b52'],[.16,'#e1c38c'],[.64,'#f5dfb1'],[1,'#c59865']]);
  c.fillRect(0,0,W,H);
  c.strokeStyle='#674321';c.fillStyle='#674321';
  for(const d of [14,18,26].map(value=>value*unit))c.strokeRect(d,d,W-2*d,H-2*d);
  const edge=26*unit;
  for(const [x,y,a] of [[edge,edge,0],[W-edge,edge,1],[W-edge,H-edge,2],[edge,H-edge,3]]){
   c.save();c.translate(x,y);c.rotate(a*pi/2);c.scale(unit,unit);
   c.beginPath();c.arc(0,0,62,0,pi/2);c.arc(0,0,68,pi/2,0,true);c.stroke();
   star(c,23,23,20);c.restore();
  }
  c.save();c.translate(W/2,H/2-9*unit);c.scale(unit,unit);
  for(const r of [78,84,108,115,142]){c.beginPath();c.arc(0,0,r,0,pi*2);c.stroke()}
  for(let i=0;i<48;i++){
   c.beginPath();c.moveTo(0,-108);c.lineTo(0,i%3?-114:-135);c.stroke();
   if(i%6===0)diamond(c,0,-126,6);
   c.rotate(pi/24);
  }
  if(title)c.rotate(pi/8);
  star(c,0,0,97);c.fillStyle='#f1d8a3';c.beginPath();c.arc(0,0,26,0,pi*2);c.fill();
  c.stroke();c.fillStyle='#674321';star(c,0,0,21);c.restore();
  c.textAlign='center';
  for(const y of [H*.175,H*.825]){
   for(const side of [-1,1]){
    c.beginPath();c.moveTo(W/2+9*unit*side,y);c.lineTo(W/2+116*unit*side,y);c.stroke();
   }
   diamond(c,W/2,y,5*unit);
  }
  if(title){
   c.font='700 '+28*unit+'px "Cormorant Garamond",Georgia,serif';
   c.fillText(caption.textContent.trim(),W/2,H*.14,W*.67);
   c.font=17*unit+'px Georgia,serif';
   c.fillText(profession?'I   ·   '+profession:'I',W/2,H*.89,W*.66);
  }else for(const y of [.11,.89])star(c,W/2,H*y,18*unit);
  stripe(c,0,0,45*unit,H,[[0,'#2713029e'],[.18,'#7144263b'],[1,'#80522400']]);
  return sheet;
 }
 const front=canvas(),fc=front.getContext('2d'),imageH=H-caption.offsetHeight;
 const scale=Math.min(W/hero.naturalWidth,imageH/hero.naturalHeight);
 const width=hero.naturalWidth*scale,height=hero.naturalHeight*scale;
 fc.fillStyle='#1e170f';fc.fillRect(0,0,W,H);
 fc.drawImage(hero,(W-width)/2,(imageH-height)/2,width,height);
 const style=root.getComputedStyle(caption);
 fc.fillStyle='#422e1d';fc.fillRect(0,imageH,W,H-imageH);
 fc.fillStyle=style.borderTopColor;fc.fillRect(0,imageH,W,1);
 fc.fillStyle=style.color;fc.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
 fc.textAlign='center';fc.fillText(caption.textContent.trim(),W/2,H-6,W-20);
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
  ctx.clearRect(0,0,W,H);
  if(p<=.35){
   ctx.save();ctx.translate(W/2,H/2);ctx.rotate(a);ctx.drawImage(face,-w/2,-h/2);ctx.restore();
  }
  else turnLeaf((p-.35)/.65);
  const q=ease(clamp(p/.71)),angle=q*pi*.565;
  if(angle<pi/2){
   const depth=Math.sin(angle),end=W*Math.cos(angle)/(1-depth*.273);
   stripe(ctx,end,0,W*depth*.25,H,[[0,'#0c0500a6'],[1,'#14080100']]);
   // Perspective projection on a rigid left hinge. Only the title leaf curls.
   const strips=Math.ceil(W/6);
   let x=0;
   for(let i=1;i<=strips;i++){
    const t=i/strips,k=1/(1-t*depth*.273),right=W*t*Math.cos(angle)*k;
    ctx.drawImage(front,(i-1)*W/strips,0,W/strips,H,x,H*(1-k)/2,right-x+.75,H*k);
    x=right;
   }
   ctx.globalAlpha=Math.sin(q*pi);
   stripe(ctx,0,0,end,H,[[0,'#170901cd'],[.12,'#361c0f66'],[.78,'#ffe9b530'],[1,'#3a1c0c77']]);
   stripe(ctx,end,0,13*unit*depth,H,[[0,'#362011'],[.18,'#e7c489'],[.48,'#886339'],[.68,'#edcf8a'],[1,'#3e2012']]);
  }
  ctx.globalAlpha=Math.sin(pi*p)*.95;
  stripe(ctx,-18*unit,0,53*unit,H,[[0,'#13070000'],[.47,'#271204d9'],[.49,'#d7ad64'],[.55,'#301606ba'],[1,'#13070000']]);
  ctx.globalAlpha=1;
 }
 let request;
 function finish(){
  root.cancelAnimationFrame(request);
  surface.remove();cancelBinding=null;
 }
 function advance(now){
  const p=Math.max(0,(now-start)/bindingDuration);
  if(p>=1||!frame.classList.contains('attributes')||!surface.isConnected)return finish();
  draw(p);request=root.requestAnimationFrame(advance);
 }
 ctx.drawImage(front,0,0);frame.append(surface);
 cancelBinding=finish;
 surface.addEventListener('click',finish,{once:true});
 const start=performance.now();
 request=root.requestAnimationFrame(advance);
}

root.PandoraHeroBookLoader=Object.freeze({
 playBinding,stopBinding,
 ensure,ready,sourceFile:'pandora-studio-hero-book.js'
});
})(typeof window==='undefined'?globalThis:window);
