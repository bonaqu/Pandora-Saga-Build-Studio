(function(root){
'use strict';
// Saved build comparison needs the account library; it has no role in the
// guest editor or the mandatory D1 catalog integrity checkpoint.
const script=document.currentScript;
if(!script?.src)throw Error('Missing build-comparison loader URL');
const base=new URL(script.src,document.baseURI);
if(base.origin!==location.origin)throw Error('Build comparison must be same-origin');
const assets=Object.freeze({
 js:'pandora-studio-build-comparison.js',
 css:'pandora-studio-build-comparison.css'
});
const directory=path=>path.slice(0,path.lastIndexOf('/')+1);
const urlFor=name=>{
 const url=new URL(name+base.search,base);
 if(url.origin!==base.origin||directory(url.pathname)!==directory(base.pathname))
  throw Error('Build comparison asset location mismatch');
 return url.href;
};
let stylesheetLoaded=false,stylePending=null,modelPending=null,pending=null;
const modelReady=()=>typeof root.PandoraBuildComparison?.calculatePair==='function'&&
 typeof root.PandoraBuildComparison?.compactResults==='function';
const ready=()=>stylesheetLoaded&&modelReady();
function fetchStyles(){
 if(stylesheetLoaded)return Promise.resolve();
 if(stylePending)return stylePending;
 stylePending=new Promise((resolve,reject)=>{
  const link=document.createElement('link');
  link.rel='stylesheet';link.href=urlFor(assets.css);
  link.dataset.buildComparisonLazy='css';
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;clearTimeout(timer);
   link.onload=null;link.onerror=null;
   if(error){link.remove();reject(error)}
   else{stylesheetLoaded=true;resolve()}
  };
  link.onload=()=>finish();
  link.onerror=()=>finish(Error('Build comparison styles unavailable'));
  const timer=setTimeout(()=>finish(Error('Build comparison styles timed out')),20000);
  document.head.append(link);
 }).then(value=>{stylePending=null;return value},error=>{
  stylePending=null;throw error;
 });
 return stylePending;
}
function fetchModel(){
 if(modelReady())return Promise.resolve();
 if(modelPending)return modelPending;
 modelPending=new Promise((resolve,reject)=>{
  const node=document.createElement('script');
  node.async=false;node.src=urlFor(assets.js);
  node.dataset.buildComparisonLazy='js';
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;clearTimeout(timer);
   node.onload=null;node.onerror=null;
   if(error){node.remove();reject(error)}
   else if(!modelReady()){
    node.remove();reject(Error('Build comparison model did not initialize'));
   }else resolve()
  };
  node.onload=()=>finish();
  node.onerror=()=>finish(Error('Build comparison module unavailable'));
  const timer=setTimeout(()=>finish(Error('Build comparison module timed out')),20000);
  document.head.append(node);
 }).then(value=>{modelPending=null;return value},error=>{
  modelPending=null;throw error;
 });
 return modelPending;
}
function ensure(){
 if(ready())return Promise.resolve(root.PandoraBuildComparison);
 if(pending)return pending;
 // Requests can overlap; retry only the asset that actually failed.
 pending=Promise.all([fetchStyles(),fetchModel()]).then(()=>{
  if(!ready())throw Error('Build comparison assets incomplete');
  return root.PandoraBuildComparison;
 }).then(value=>{pending=null;return value},error=>{
  pending=null;throw error;
 });
 return pending;
}
root.PandoraBuildComparisonLoader=Object.freeze({
 ensure,ready,assets:Object.freeze({...assets})
});
})(typeof window==='undefined'?globalThis:window);
