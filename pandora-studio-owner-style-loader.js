(function(root){
'use strict';
// Owner-only styles are optional for ordinary visitors; the authenticated
// owner login awaits the exact same-origin release-keyed resources before
// revealing editable UI. No token, D1 request, or account state lives here.
const self=document.currentScript;
if(!self?.src)throw Error('Missing owner style loader URL');
const base=new URL(self.src,document.baseURI);
if(base.origin!==location.origin)throw Error('Owner style loader must be same-origin');
const names=Object.freeze([
 'pandora-studio-owner-dock.css',
 'pandora-studio-progression-owner-editor.css'
]);
const readyFiles=new Set();
let pending=null;
function urlFor(file){
 const url=new URL(file+base.search,base);
 const dir=path=>path.slice(0,path.lastIndexOf('/')+1);
 if(url.origin!==base.origin||dir(url.pathname)!==dir(base.pathname))
  throw Error('Owner style file location mismatch');
 return url.href;
}
function download(file){
 return new Promise((resolve,reject)=>{
  const link=document.createElement('link');
  link.rel='stylesheet';link.href=urlFor(file);
  link.dataset.ownerStyleLazy=file;
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;clearTimeout(timeout);
   link.onload=null;link.onerror=null;
   if(error){link.remove();reject(error)}
   else{readyFiles.add(file);resolve()}
  };
  link.onload=()=>finish();
  link.onerror=()=>finish(Error('Owner stylesheet failed: '+file));
  const timeout=setTimeout(()=>finish(Error('Owner stylesheet timed out: '+file)),20000);
  document.head.append(link);
 });
}
function ready(){return names.every(file=>readyFiles.has(file))}
function ensure(){
 if(ready())return Promise.resolve();
 if(pending)return pending;
 pending=(async()=>{
  for(const file of names)if(!readyFiles.has(file))await download(file);
 })().then(()=>{pending=null},error=>{pending=null;throw error});
 return pending;
}
root.PandoraStudioOwnerStyles=Object.freeze({ensure,ready,files:names});
})(typeof window==='undefined'?globalThis:window);
