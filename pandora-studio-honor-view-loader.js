(function(root){
'use strict';
// The Honor article is not needed for gameplay or the first Wiki screen.
// Keep the tiny loader on the ordinary bootstrap path; fetch the larger view
// on a Wiki visit or a direct Honor selection. No accounts or Worker calls.
const self=document.currentScript;
if(!self?.src)throw Error('Missing Honor loader script URL');
const base=new URL(self.src,document.baseURI);
if(base.origin!==location.origin)throw Error('Honor view loader must be same-origin');
const target=new URL('pandora-studio-honor-view.js'+base.search,base);
if(target.origin!==base.origin||
 target.pathname.slice(0,target.pathname.lastIndexOf('/')+1)!==
 base.pathname.slice(0,base.pathname.lastIndexOf('/')+1))
 throw Error('Honor view module path mismatch');
const ready=()=>typeof root.PandoraHonorView?.render==='function'&&
 typeof root.PandoraHonorView?.stopObserving==='function';
let pending=null;
function download(){
 return new Promise((resolve,reject)=>{
  const element=document.createElement('script');
  // No dependencies on other optional views. Slow skill insights must not
  // keep an already downloaded Honor renderer in the ordered script queue.
  element.async=true;
  element.src=target.href;
  element.dataset.honorLazy='';
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;
   clearTimeout(deadline);
   element.onload=null;element.onerror=null;
   if(error){element.remove();reject(error)}
   else if(!ready()){element.remove();reject(Error('Honor view module did not initialize'))}
   else resolve(root.PandoraHonorView);
  };
  element.onload=()=>finish();
  element.onerror=()=>finish(Error('Honor view module is unavailable'));
  const deadline=setTimeout(()=>finish(Error('Honor view module timed out')),20000);
  document.head.append(element);
 });
}
function ensure(){
 if(ready())return Promise.resolve(root.PandoraHonorView);
 if(pending)return pending;
 pending=download().then(value=>{pending=null;return value},error=>{
  pending=null;throw error; // A user-triggered retry must be able to recover.
 });
 return pending;
}
root.PandoraStudioHonorViewLoader=Object.freeze({
 ensure,ready,sourceFile:'pandora-studio-honor-view.js'
});
})(typeof window==='undefined'?globalThis:window);
