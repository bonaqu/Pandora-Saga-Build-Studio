(function(root){
'use strict';
// Heavy catalog audit/approval modules are useful only after an authorized
// owner explicitly opens the catalog review panel. Public gameplay, D1 read
// verification and ordinary equipment editing must not download them.
const self=document.currentScript;
if(!self?.src)throw Error('Missing catalog tool loader script URL');
const loaderURL=new URL(self.src,document.baseURI);
if(loaderURL.origin!==location.origin)throw Error('Catalog tools require a same-origin loader');
const files=Object.freeze([
 ['pandora-os-catalog-import.js','PandoraCatalogImport'],
 ['pandora-os-catalog-diff.js','PandoraCatalogDiff'],
 ['pandora-os-catalog-review.js','PandoraOSCatalogReview'],
 ['pandora-os-catalog-human-review.js','PandoraCatalogHumanReview'],
 ['pandora-studio-catalog-safety.js','PandoraCatalogSafety'],
 ['pandora-os-catalog-workbench.js','PandoraOSCatalogWorkbench']
].map(row=>Object.freeze(row)));
const moduleUrl=name=>{
 const url=new URL(name+loaderURL.search,loaderURL);
 if(url.origin!==location.origin||url.pathname.slice(0,loaderURL.pathname.lastIndexOf('/')+1)!==
  loaderURL.pathname.slice(0,loaderURL.pathname.lastIndexOf('/')+1))
  throw Error('Catalog module origin/path mismatch');
 return url.href;
};
let styleLoaded=false,penStyle=false,penPending=null;
const loaded=()=>styleLoaded&&files.every(([,name])=>Boolean(root[name]));
let pending=null;
function downloadStyle(pen=false){
 if(pen?penStyle:styleLoaded)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const element=document.createElement('link');
  element.rel='stylesheet';
  element.href=pen?moduleUrl('pandora-studio-pen-panel.css'):moduleUrl('pandora-os-catalog-workbench.css');
  if(pen)element.dataset.ownerPenLazyStyle='';
  else element.dataset.ownerCatalogLazyStyle='';
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;
   clearTimeout(deadline);
   element.onload=null;element.onerror=null;
   if(error){element.remove();reject(error)}
   else{if(pen)penStyle=true;else styleLoaded=true;resolve()}
  };
  element.onload=()=>finish();
  element.onerror=()=>finish(Error('Catalog review style unavailable'));
  const deadline=setTimeout(()=>finish(Error('Catalog review style timed out')),20000);
  document.head.append(element);
 });
}
function download(file,pen=false){
 return new Promise((resolve,reject)=>{
  const element=document.createElement('script');
  element.async=false; // classic script order remains deterministic
  element.src=moduleUrl(file);
  if(pen)element.dataset.ownerPenLazy='';
  else element.dataset.ownerCatalogLazy='';
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;
   clearTimeout(deadline);
   element.onload=null;element.onerror=null;
   if(error){element.remove();reject(error)}else resolve();
  };
  element.onload=()=>finish();
  element.onerror=()=>finish(Error('Catalog tool unavailable: '+file));
  const deadline=setTimeout(()=>finish(Error('Catalog tool timed out: '+file)),20000);
  document.head.append(element);
 });
}
async function load(){
 await downloadStyle();
 for(const [file,symbol] of files){
  if(root[symbol])continue;
  await download(file);
  if(!root[symbol])throw Error('Catalog tool failed to initialize: '+file);
 }
 if(!loaded())throw Error('Catalog audit modules incomplete');
 return root.PandoraOSCatalogWorkbench;
}
function ensure(){
 if(loaded())return Promise.resolve(root.PandoraOSCatalogWorkbench);
 if(pending)return pending;
 pending=load().then(value=>{pending=null;return value},error=>{
  pending=null;
  throw error; // Next authorized click can retry after network recovery.
 });
 return pending;
}
function ensurePen(){
 if(!penPending)penPending=downloadStyle(true).then(async()=>{
  if(!root.PandoraPenPanel)await download('pandora-studio-pen-panel.js',true);
  if(!root.PandoraPenPanel?.open)throw Error('Missing PEN panel');
  return root.PandoraPenPanel;
 }).finally(()=>{penPending=null});
 return penPending;
}
root.PandoraStudioCatalogAdminLoader=Object.freeze({
 ensure,ensurePen,ready:loaded,sourceFiles:files.map(([file])=>file)
});
})(typeof window==='undefined'?globalThis:window);
