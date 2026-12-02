(function(root){
'use strict';
// Heavy article/chest/Honor styling is needed only inside the Encyclopedia.
// Keep the global editor and startup modal CSS in the original HTML.
const current=document.currentScript;
if(!current?.src)throw Error('Missing Wiki style loader URL');
const base=new URL(current.src,document.baseURI);
if(base.origin!==location.origin)throw Error('Wiki styles must use the current origin');
const assets=Object.freeze(['pandora-studio-wiki-polish.css','pandora-studio-honor.css']);
const directory=path=>path.slice(0,path.lastIndexOf('/')+1);
const urlFor=name=>{
 const url=new URL(name+base.search,base);
 if(url.origin!==base.origin||directory(url.pathname)!==directory(base.pathname))
  throw Error('Wiki style path mismatch');
 return url.href;
};
const loaded=new Set(),pending=new Map();
const ready=({honor=false}={})=>
 (honor?assets:assets.slice(0,1)).every(name=>loaded.has(name));
function load(name){
 if(!assets.includes(name))return Promise.reject(Error('Unknown Wiki style'));
 if(loaded.has(name))return Promise.resolve();
 if(pending.has(name))return pending.get(name);
 const task=new Promise((resolve,reject)=>{
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href=urlFor(name);
  link.dataset.wikiStyleLazy=name;
  let settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;
   clearTimeout(timer);
   link.onload=null;link.onerror=null;
   if(error){link.remove();reject(error)}
   else{loaded.add(name);resolve()}
  };
  link.onload=()=>finish();
  link.onerror=()=>finish(Error('Wiki style unavailable: '+name));
  const timer=setTimeout(()=>finish(Error('Wiki style timed out: '+name)),20000);
  document.head.append(link);
 });
 const registered=task.then(value=>{pending.delete(name);return value},
  error=>{pending.delete(name);throw error});
 pending.set(name,registered);
 return registered;
}
function ensure({honor=false}={}){
 if(ready({honor}))return Promise.resolve(true);
 // A normal Wiki visit needs the article styles only. Honor-specific
 // layout is fetched when the reader actually chooses the Honor chapter.
 const needed=honor?assets:assets.slice(0,1);
 return Promise.all(needed.map(load)).then(()=>ready({honor}));
}
root.PandoraWikiStylesLoader=Object.freeze({ensure,ready,assets});
})(typeof window==='undefined'?globalThis:window);
