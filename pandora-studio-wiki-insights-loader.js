(function(root){
'use strict';
// The verified skill evidence model is needed only after the Encyclopedia
// opens, not for the guest character builder's initial D1 bootstrap.
// No login, catalog edits, external domains or D1 write paths in this loader.
const self=document.currentScript;
if(!self?.src)throw Error('Missing Wiki insights loader URL');
const base=new URL(self.src,document.baseURI);
if(base.origin!==location.origin)throw Error('Wiki insights loader must be same-origin');
const path='pandora-studio-wiki-skill-insights.js';
const directory=p=>p.slice(0,p.lastIndexOf('/')+1);
const url=new URL(path+base.search,base);
if(url.origin!==base.origin||directory(url.pathname)!==directory(base.pathname))
 throw Error('Wiki insights path mismatch');
const ready=()=>typeof root.PandoraWikiSkillInsights?.inspect==='function'&&
 typeof root.PandoraWikiSkillInsights?.prerequisiteParameterComparison==='function'&&
 typeof root.PandoraWikiSkillInsights?.successorParameterComparisons==='function';
let pending=null;
function download(){
 return new Promise((resolve,reject)=>{
  const element=document.createElement('script');
  element.async=false;element.src=url.href;
  element.dataset.wikiInsightsLazy='true';
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;clearTimeout(timeout);
   element.onload=null;element.onerror=null;
   if(error){element.remove();reject(error)}
   else if(!ready()){
    element.remove();reject(Error('Wiki insights failed to initialize'));
   }else resolve(root.PandoraWikiSkillInsights);
  };
  element.onload=()=>finish();
  element.onerror=()=>finish(Error('Wiki insights code unavailable'));
  const timeout=setTimeout(()=>finish(Error('Wiki insights download timed out')),20000);
  document.head.append(element);
 });
}
function ensure(){
 if(ready())return Promise.resolve(root.PandoraWikiSkillInsights);
 if(pending)return pending;
 pending=download().then(value=>{pending=null;return value},
  error=>{pending=null;throw error});
 return pending;
}
root.PandoraWikiInsightsLoader=Object.freeze({ensure,ready});
})(typeof window==='undefined'?globalThis:window);
