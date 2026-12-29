(function(root){
'use strict';
// Owner modules are optional for guests; the backend remains the sole source
// of permission. This loader only fetches pinned, same-origin presentation JS.
const self=document.currentScript;
if(!self?.src)throw Error('Missing owner tools loader URL');
const base=new URL(self.src,document.baseURI);
if(base.origin!==location.origin)throw Error('Owner tool URL must be same-origin');
const spec=Object.freeze({
 bilingual:Object.freeze({file:'pandora-studio-owner-bilingual.js',
  resolve:()=>root.PandoraOwnerBilingual,method:'pending'}),
 wikiCover:Object.freeze({file:'pandora-studio-wiki-cover-editor.js',
  resolve:()=>root.PandoraWikiCoverEditor,method:'open'}),
 progression:Object.freeze({file:'pandora-studio-progression-owner-editor.js',
  resolve:()=>root.PandoraProgressionOwnerEditor,method:'open'})
});
const pending=new Map();
function sourceURL(file){
 const url=new URL(file+base.search,base);
 const directory=path=>path.slice(0,path.lastIndexOf('/')+1);
 if(url.origin!==base.origin||directory(url.pathname)!==directory(base.pathname))
  throw Error('Owner tool path mismatch');
 return url.href;
}
function ready(kind){
 const item=spec[kind];
 return Boolean(item&&typeof item.resolve()?.[item.method]==='function');
}
function download(kind){
 const item=spec[kind];
 return new Promise((resolve,reject)=>{
  const element=document.createElement('script');
  element.async=false;element.src=sourceURL(item.file);
  element.dataset.ownerToolLazy=kind;
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;clearTimeout(timeout);
   element.onload=null;element.onerror=null;
   if(error){element.remove();reject(error)}
   else if(!ready(kind)){
    element.remove();reject(Error('Owner tool did not initialize: '+kind));
   }else resolve(item.resolve());
  };
  element.onload=()=>finish();
  element.onerror=()=>finish(Error('Owner tool unavailable: '+kind));
  const timeout=setTimeout(()=>finish(Error('Owner tool timed out: '+kind)),20000);
  document.head.append(element);
 });
}
function ensure(kind){
 if(!Object.hasOwn(spec,kind))return Promise.reject(Error('Unknown owner tool'));
 if(ready(kind))return Promise.resolve(spec[kind].resolve());
 if(pending.has(kind))return pending.get(kind);
 const operation=download(kind).then(result=>{pending.delete(kind);return result},
  error=>{pending.delete(kind);throw error});
 pending.set(kind,operation);
 return operation;
}
root.PandoraStudioOwnerToolsLoader=Object.freeze({
 ensureBilingual:()=>ensure('bilingual'),
 ensureProgression:()=>ensure('progression'),
 ensureWikiCover:()=>ensure('wikiCover'),
 readyBilingual:()=>ready('bilingual'),
 readyProgression:()=>ready('progression')
});
})(typeof window==='undefined'?globalThis:window);
