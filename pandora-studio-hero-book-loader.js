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
let pending=null;
function download(){
 return new Promise((resolve,reject)=>{
  const element=document.createElement('script');
  element.async=false;element.src=target.href;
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
root.PandoraHeroBookLoader=Object.freeze({
 ensure,ready,sourceFile:'pandora-studio-hero-book.js'
});
})(typeof window==='undefined'?globalThis:window);
