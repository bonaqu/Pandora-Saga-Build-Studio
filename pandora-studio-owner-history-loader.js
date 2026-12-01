(function(root){
'use strict';
// Manual override history is owner-only UI. Loading its presentation module
// does NOT authorize D1 reads or writes; the caller checks the owner session
// before and after the asynchronous code download.
const self=document.currentScript;
if(!self?.src)throw Error('Missing owner history loader URL');
const base=new URL(self.src,document.baseURI);
if(base.origin!==location.origin)throw Error('Owner history modules must be same-origin');
const file='pandora-studio-owner-change-review.js';
const moduleURL=new URL(file+base.search,base);
if(moduleURL.origin!==base.origin||
 moduleURL.pathname.slice(0,moduleURL.pathname.lastIndexOf('/')+1)!==
 base.pathname.slice(0,base.pathname.lastIndexOf('/')+1))
 throw Error('Owner history module path mismatch');
const ready=()=>typeof root.PandoraOwnerChangeReview?.inspect==='function';
let pending=null;
function download(){
 return new Promise((resolve,reject)=>{
  const element=document.createElement('script');
  element.async=false;element.src=moduleURL.href;
  element.dataset.ownerHistoryLazy='';
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;clearTimeout(deadline);
   element.onload=null;element.onerror=null;
   if(error){element.remove();reject(error)}
   else if(!ready()){element.remove();reject(Error('Owner history module not initialized'))}
   else resolve(root.PandoraOwnerChangeReview);
  };
  element.onload=()=>finish();
  element.onerror=()=>finish(Error('Owner history module unavailable'));
  const deadline=setTimeout(()=>finish(Error('Owner history module timed out')),20000);
  document.head.append(element);
 });
}
function ensure(){
 if(ready())return Promise.resolve(root.PandoraOwnerChangeReview);
 if(pending)return pending;
 pending=download().then(result=>{pending=null;return result},error=>{
  pending=null;throw error;
 });
 return pending;
}
root.PandoraStudioOwnerHistoryLoader=Object.freeze({
 ensure,ready,sourceFile:file
});
})(typeof window==='undefined'?globalThis:window);
