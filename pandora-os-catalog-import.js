(function prepareCatalogImport(root){
"use strict";
const base=["meta","classes","skills","items","souls","monsters","drops","maps","instances","racialPassives","itemForth","unison","trades"];
const serialSources=[["tables","tables"],["expertise","expertise"],["chests","chests"],["stringsEn","strings.en"]];
const files=[...base,...serialSources.map(([,source])=>source)];
const datasets=[...base,"tradeMeta","legacyLocale",...serialSources.map(([dataset])=>dataset)];
const unsafeKeys=new Set(['__proto__','prototype','constructor']);
function checkKeys(dataset,entries){
 const seen=new Set();
 for(const row of entries){
  const key=row?.key;
  if(typeof key!=='string'||!key||unsafeKeys.has(key)||seen.has(key))
   throw Error('Unsafe or duplicate '+dataset+' record key: '+String(key));
  seen.add(key);
  // A record dictionary must not point at another record's identity.
  if(row.value?.id!=null&&String(row.value.id)!==key&&dataset!=='trades')
   throw Error('Mismatched '+dataset+' record identity: '+key);
 }
}
// Source JSON is untrusted until validated: nested prototype keys could
// otherwise mutate plain-object maps when selective records are merged.
function checkNestedKeys(value,path='',depth=0){
 if(!value||typeof value!=='object')return;
 if(depth>24)throw Error('Catalog record nesting exceeds safe limit: '+path);
 if(Array.isArray(value)){
  for(let i=0;i<value.length;i++)checkNestedKeys(value[i],path+'['+i+']',depth+1);
  return;
 }
 for(const [key,entry] of Object.entries(value)){
  if(unsafeKeys.has(key))throw Error('Unsafe nested catalog key: '+path+'.'+key);
  checkNestedKeys(entry,path?path+'.'+key:key,depth+1);
 }
}
function checkIdentity(rows,dataset){
 const ids=new Set();
 for(const value of rows){
  if(!value||!Number.isSafeInteger(value.id)||value.id<1||ids.has(value.id))
   throw Error('Duplicate or invalid '+dataset+' ID');
  ids.add(value.id);
 }
}
function normalize(snapshot,legacy){
 const get=(o,k)=>{if(!o||typeof o!=="object"||Array.isArray(o))throw Error("Invalid dataset "+k);return o};
 get(snapshot,"snapshot");
 checkNestedKeys(snapshot,'source');
 const meta=get(snapshot.meta,"meta"),expected=meta.counts||{};
 const result={};result.meta=[{key:"all",value:meta}];
 for(const key of base.slice(1)){
  const input=key==="instances"&&Array.isArray(snapshot[key])?snapshot[key]:get(snapshot[key],key);
  if(key==="trades"){
   if(!Array.isArray(input.trades))throw Error("Missing trade recipes");
   checkIdentity(input.trades,'trade recipe');
   result.trades=input.trades.map((value,i)=>({key:String(i).padStart(6,"0"),value}));
   result.tradeMeta=[{key:"all",value:{npcs:get(input.npcs,"npcs"),mapNames:get(input.mapNames,"mapNames"),limitMeta:get(input.limitMeta,"limitMeta")}}];
  }else{
   if(key==='instances')checkIdentity(input,'instance');
   result[key]=Array.isArray(input)?input.map((value,i)=>({key:String(value.id??i),value})):
    Object.entries(input).map(([recordKey,value])=>({key:recordKey,value}));
  }
  checkKeys(key,result[key]);
  if(result[key].length!==Number(expected[key]))throw Error("Incomplete "+key+": "+result[key].length+" of "+expected[key]);
 }
 const localization=get(legacy,"legacy localization");
 if(!localization.game||!localization.ui)throw Error("Legacy language source not found");
 const records=[];
 for(const namespace of ["game","ui"]){
  for(const locale of ["ru","en","jp","tw"]){
   const source=localization[namespace]?.[locale]||{};
   for(const [key,value]of Object.entries(source)){
    if(typeof value!=="string"||!value.trim())continue;
    records.push({key:String(records.length).padStart(6,"0"),value:{namespace,locale,key,text:value,source:"Legacy approved terminology"}});
   }
  }
 }
 if(records.length<1000||records.length>10000)throw Error("Unreasonable localization count");

 const extraCounts={legacyLocale:records.length};
 for(const [dataset,source] of serialSources){
  const value=get(snapshot[source],source);
  if(dataset==="stringsEn"){
   if(value.locale!=="en")throw Error("Not an English translation source");
   for(const group of ["items","skills","monsters","souls","classes"]){
    const exp=Number(meta?.localeCounts?.en?.[group]);
    if(Number.isInteger(exp)&&Object.keys(value[group]||{}).length!==exp)throw Error("Incomplete English translations: "+group);
   }
  }
  const serialized=JSON.stringify(value),segments=[];
  for(let i=0;i<serialized.length;i+=6000){
   segments.push({key:String(segments.length).padStart(6,"0"),value:{chunk:segments.length,data:serialized.slice(i,i+6000)}});
  }
  if(!segments.length)throw Error("No data in "+source);
  result[dataset]=segments;extraCounts[dataset]=segments.length;
 }

 result.legacyLocale=records;
 return {datasets,entries:result,extraCounts,
  counts:Object.fromEntries(datasets.map(k=>[k,result[k].length]))};
}
// Current official JSON exports can omit the older manifest's counts and
// fingerprints. Review the received records without inventing upstream
// attestations or changing the raw source. Declared counts still have to
// match exactly; only ABSENT counts are measured in a disposable validation
// copy. The reviewed publication uses compose() and strict normalize().
function inspectSource(snapshot,legacy){
 const object=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
 if(!object(snapshot)||!object(snapshot.meta))throw Error('Invalid dataset meta');
 checkNestedKeys(snapshot,'source');
 const meta=snapshot.meta;
 if(Object.hasOwn(meta,'counts')&&!object(meta.counts))throw Error('Invalid source counts');
 if(Object.hasOwn(meta,'localeCounts')&&!object(meta.localeCounts))throw Error('Invalid source locale counts');
 if(Object.hasOwn(meta.localeCounts||{},'en')&&!object(meta.localeCounts.en))throw Error('Invalid source English counts');
 const counts={...meta.counts},english={...meta.localeCounts?.en};
 const derivedCounts=[],derivedLocaleCounts=[];
 for(const name of base.slice(1)){
  const value=snapshot[name],rows=name==='trades'?value?.trades:value;
  if(!(object(rows)||name==='instances'&&Array.isArray(rows)||name==='trades'&&Array.isArray(rows)))
   throw Error('Invalid dataset '+name);
  if(!Object.hasOwn(counts,name)){
   counts[name]=Object.keys(rows).length;derivedCounts.push(name);
  }else if(!Number.isSafeInteger(counts[name])||counts[name]<0)
   throw Error('Invalid source count: '+name);
 }
 for(const name of ['items','skills','monsters','souls','classes']){
  if(!object(snapshot['strings.en']?.[name]))throw Error('Invalid English translations: '+name);
  if(!Object.hasOwn(english,name)){
   english[name]=Object.keys(snapshot['strings.en'][name]).length;derivedLocaleCounts.push(name);
  }else if(!Number.isSafeInteger(english[name])||english[name]<0)
   throw Error('Invalid source English count: '+name);
 }
 const hasFingerprints=Object.hasOwn(meta,'sha');
 if(hasFingerprints&&(!object(meta.sha)||!Object.keys(meta.sha).length||
   Object.values(meta.sha).some(value=>typeof value!=='string'||!/^[a-f0-9]{16}$/i.test(value))))
  throw Error('Invalid source file fingerprints');
 normalize({...snapshot,meta:{...meta,counts,
  localeCounts:{...meta.localeCounts,en:english}}},legacy);
 return {counts,localeCounts:{en:english},derivedCounts,derivedLocaleCounts,hasFingerprints};
}
root.PandoraCatalogImport=Object.freeze({base,files,datasets,normalize,inspectSource});
})(typeof window==='undefined'?globalThis:window);
