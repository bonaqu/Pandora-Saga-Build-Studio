(function (root) {
  'use strict';

  // A review changes records, never live D1 rows. The active snapshot stays
  // untouched until the separate authenticated publish transaction succeeds.
  const atomicDatasets = new Set(['meta', 'instances', 'trades', 'tables', 'expertise', 'chests']);
  const labels = Object.freeze({
    meta: 'Версия и параметры сервера', classes: 'Классы', skills: 'Умения', items: 'Предметы',
    souls: 'Души', monsters: 'Монстры', drops: 'Добыча',
    maps: 'Карты', instances: 'Подземелья', racialPassives: 'Расовые способности',
    itemForth: 'Усиления предметов', unison: 'Комплекты',
    trades: 'Обмены NPC', tables: 'Игровые формулы',
    expertise: 'Мастерство', chests: 'Сундуки', 'strings.en': 'Английский перевод'
  });
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const plain = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));

  // Only source description typography is presentation-only. Do not strip
  // spaces or HTML from identifiers, names, formulas, prices or effects.
  const descriptionFields=new Set(['desc','descEn','d','blurb','blurbRu']);
  const compactDescription = text => text.replace(/<br\s*\/?>/gi,'').replace(/\r\n?|\n/g,'');
  function stable(value, key='', semantics=true) {
    if (typeof value==='string' && semantics && descriptionFields.has(key))
      return compactDescription(value);
    if (Array.isArray(value)) return value.map(v=>stable(v,key,semantics));
    if (plain(value)) {
      return Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k],k,semantics)]));
    }
    return value;
  }
  const strictEqual=(left,right)=>JSON.stringify(stable(left,'',false))===JSON.stringify(stable(right,'',false));
  const equal = (left,right)=>JSON.stringify(stable(left)) === JSON.stringify(stable(right));
  // Source fingerprints/counts are integrity diagnostics, not player-visible
  // game changes. A level cap, class/branch definition or unknown game parameter
  // still requires explicit owner review.
  const technicalMetaKeys=new Set(['sha','counts','localeCounts','warnings',
    'curated','generatedAt','updatedAt','sourceUpdatedAt']);
  const gameplayMetadata=value=>Object.fromEntries(
    Object.entries(value||{}).filter(([key])=>!technicalMetaKeys.has(key)));
  const metadataOnlyTechnical=(before,after)=>
    equal(gameplayMetadata(before),gameplayMetadata(after));

  const id = (dataset, key) => dataset + '\u0000' + key;

  function entries(dataset, value) {
    if (atomicDatasets.has(dataset)) return {'@dataset': value};
    if (dataset === 'strings.en') {
      const result = {};
      for (const [section, group] of Object.entries(value || {})) {
        if (section === 'locale') continue;
        if (!plain(group)) {
          result[section] = group;
          continue;
        }
        for (const [key, row] of Object.entries(group)) result[section + '/' + key] = row;
      }
      return result;
    }
    return plain(value) ? value : {};
  }


  // Localized dungeon copy is a project-authored extension, not an OS game stat.
  // Only the six previously reviewed quest translations may be imported.
  const approvedRuInstanceIds=new Set([
    20030040,20030070,20030080,20030090,20030100,20030110
  ]);
  function indexedInstances(rows){
    if(!Array.isArray(rows))return null;
    const map=new Map();
    for(const row of rows){
      if(!plain(row)||!Number.isSafeInteger(row.id)||row.id<1||map.has(row.id))
        return null;
      map.set(row.id,row);
    }
    return map;
  }
  // Never overwrite a D1 translation or reinterpret an outdated archived
  // quest. Every other field must match BOTH D1 and current official OS.
  function sourceMatchedRussianInstances(published,current,archive){
    const old=indexedInstances(published);
    const live=indexedInstances(current);
    const saved=indexedInstances(archive);
    if(!old||!live||!saved||old.size!==live.size)return [];
    const verified=[];
    for(const [id,row] of old){
      if(!approvedRuInstanceIds.has(id)||Object.hasOwn(row,'blurbRu'))continue;
      const game=live.get(id),archived=saved.get(id);
      if(!game||!archived||Object.hasOwn(game,'blurbRu'))continue;
      const {blurbRu,...sourceRow}=archived;
      if(typeof blurbRu!=='string'||!blurbRu.trim()||
         !strictEqual(row,game)||!strictEqual(row,sourceRow))continue;
      verified.push({id,name:row.name,blurbRu});
    }
    return verified;
  }
  // Official OS may omit the project's RU localization entirely. Keep an
  // existing authored RU description when its English source has not changed.
  function preserveRussianInstances(published,current){
    const old=indexedInstances(published);
    if(!old||!Array.isArray(current))return current;
    return current.map(row=>{
      const prior=old.get(row?.id);
      if(!plain(row)||!prior||Object.hasOwn(row,'blurbRu')||
         typeof prior.blurbRu!=='string'||!prior.blurbRu.trim()||
         prior.blurb!==row.blurb)return row;
      return {...row,blurbRu:prior.blurbRu};
    });
  }

  function changes(dataset, previous, current) {
    const oldRecords = entries(dataset, previous);
    const newRecords = entries(dataset, dataset==='instances'?
      preserveRussianInstances(previous,current):current);
    const result = [];
    for (const key of new Set([...Object.keys(oldRecords), ...Object.keys(newRecords)])) {
      if (equal(oldRecords[key], newRecords[key])) continue;
      const kind = !Object.hasOwn(oldRecords, key) ? 'added' :
        !Object.hasOwn(newRecords, key) ? 'removed' : 'changed';
      const value = newRecords[key] ?? oldRecords[key];
      const title = value?.name?.ru || value?.name || value?.n || value?.title || key;
      result.push({dataset, key, id: id(dataset, key), kind,
        title: typeof title === 'string' ? title : key,
        before: oldRecords[key], after: newRecords[key]});
    }
    return result;
  }

  // The public OS website exports a presentation projection, not the complete
  // canonical catalogue used by this application. Missing records/fields in
  // that export are not deletion instructions. Keep this adapter explicit:
  // archive/full-snapshot changes() and compose() retain their old semantics.
  const sourceRecordFields={
    classes:'id name parent baseClass hp mp statCaps branchCaps',
    skills:'id name skillType element learnable mana cast cooldown motion range rangeFromWeapon aoe branch branchRaw reqs reqLevel charLevel isLevelBased prereq powerStat classes funcs damage weaponUse desc iconId',
    items:'id name kind slot twoHanded level W PEN range atkspeed AC block plus aura soulslot classes icon effects desc unobtainable',
    souls:'id name slots icon price effects desc',
    monsters:'id name level life vit str agi dex spi int warding ac magicProtection resists lvMod',
    maps:'name mobs',drops:'d s',racialPassives:'raceId key skills',unison:'id members rows'
  };
  for(const key of Object.keys(sourceRecordFields))
    sourceRecordFields[key]=new Set(sourceRecordFields[key].split(' '));
  const compactStatEffects=Object.freeze({hp:'EP_MAXLIFE_CONST',mp:'EP_MAXMANA_CONST'});
  const compactAbilityEffects=Object.freeze(['EP_VITARITY_CONST','EP_STRENGTH_CONST',
    'EP_AGILITY_CONST','EP_DEXTERITY_CONST','EP_SPIRITUAL_CONST','EP_INTELIGENCE_CONST']);
  const nullableSkillFields=new Set(['element','prereq','damage','weaponUse','powerStat']);
  const nullableItemFields=new Set(['AC','PEN','W','atkspeed','block','level','range','slot','aura','desc']);
  const newSourceRequired={
    classes:'id name parent baseClass hp mp statCaps branchCaps',
    skills:'id name skillType element learnable mana cast cooldown motion range rangeFromWeapon aoe branch branchRaw reqs reqLevel charLevel isLevelBased prereq powerStat classes funcs damage weaponUse',
    items:'id name kind slot twoHanded level W PEN range atkspeed AC block plus aura soulslot classes effects',
    souls:'id name slots price effects',
    monsters:'id name level life vit str agi dex spi int warding ac magicProtection resists',
    maps:'name mobs',drops:'d',racialPassives:'raceId key skills',unison:'id members rows'
  };

  // Apply the owner glossary only to the reviewed candidate. The original
  // responses remain intact for the second read and integrity checks.
  function alignLocale(dataset,candidate,prior){
    if(dataset==='maps'){
      for(const [id,row] of Object.entries(candidate)){
        const published=prior?.[id]?.name;
        if(typeof row?.name==='string'&&/^[^а-яё]+\(preview\)$/iu.test(row.name)&&
           typeof published==='string'&&/[а-яё]/iu.test(published))
          row.name=published;
      }
    }
    if(dataset==='skills'){
      const skill=candidate[320012001];
      if(typeof skill?.desc==='string')
        skill.desc=skill.desc.replace(/проворство(?= и интеллект цели\.)/gu,'проворность');
    }
    if(dataset!=='strings.en')return;
    const codes={VIT:'STA',SPI:'SPR'};
    for(const group of ['items','souls','skills']){
      for(const [id,row] of Object.entries(candidate[group]||{})){
        if(typeof row?.d!=='string')continue;
        // Only stat bonuses, never narrative text, effect IDs or powerStat.
        row.d=row.d.replace(/\b(?:sta|vit|str|agi|dex|spr|spi|int)\b(?=\s*[+-]\d)/gi,
          token=>codes[token.toUpperCase()]||token.toUpperCase());
        if(group==='skills'&&id==='320012001')
          row.d=row.d.replace('Strength, Agility, and Intelligence.','Strength, Agility, and Intellect.');
        if(group==='items'&&id==='11212')
          row.d=row.d.replace('Per every 4 enhancement levels:<br>INT +1<br>INT +1 for every 4 levels of enhancement',
            'Per every 4 enhancement levels:<br>INT +1');
      }
    }
  }

  function prepareCurrentSource(previous,raw,sourceFiles){
    if(!plain(previous)||!plain(raw)||!plain(previous.meta)||!plain(raw.meta)||
      !Array.isArray(sourceFiles)||!sourceFiles.includes('meta'))
      throw Error('Incomplete current-source comparison');
    const unsafe=new Set(['__proto__','prototype','constructor']);
    const inspect=(value,path='',depth=0)=>{
      if(!value||typeof value!=='object')return;
      if(depth>24)throw Error('Current source nesting exceeds safe limit: '+path);
      for(const [key,child] of Object.entries(value)){
        if(unsafe.has(key))throw Error('Unsafe current source key: '+path+'.'+key);
        inspect(child,path?path+'.'+key:key,depth+1);
      }
    };
    inspect(raw);inspect(previous);
    const coverage={mode:'partial-export',datasets:{},retainedRecords:0,
      retainedFields:0,matchedSummaries:0,presentationFields:0,emptyDatasets:[],unsupported:[],requiresReview:false};
    let dataset,stats;
    const retained=(kind,amount=1)=>{stats[kind]+=amount;coverage[kind]+=amount};
    const unsupported=(path,reason,before,source,missing)=>{
      const issue={dataset,path:path.join('.'),reason,...(missing?{missing}:{}),
        ...(before!==undefined?{published:clone(before)}:{}),source:clone(source)};
      stats.unsupported.push(issue);coverage.unsupported.push(issue);
      return clone(before);
    };
    const finite=value=>typeof value==='number'&&Number.isFinite(value);
    // Compact hp/mp/abi values name the same base EP_* coefficient a. Only
    // update a UNIQUE existing effect; an aggregate never authorizes invented
    // directions, scaling b, condition ranges or a guessed new effect row.
    const compactStats=(before,source,path,{readOnly=false}={})=>{
      if(!plain(source)||!Array.isArray(before))
        return unsupported(path,'compact-stats-without-canonical-effects',before,source);
      const result=clone(before);
      for(const [key,value] of Object.entries(source)){
        const codes=key==='abi'?compactAbilityEffects:
          compactStatEffects[key]?[compactStatEffects[key]]:null;
        const numbers=key==='abi'?value:[value];
        if(!codes||!Array.isArray(numbers)||numbers.length!==codes.length||!numbers.every(finite)){
          unsupported([...path,key],'unsupported-compact-stat',undefined,value);continue;
        }
        codes.forEach((code,index)=>{
          const matches=result.filter(effect=>plain(effect)&&effect.func===code);
          const numeric=matches.every(effect=>finite(effect.a));
          const expected=numeric?matches.reduce((sum,effect)=>sum+effect.a,0):null;
          if(numeric&&numbers[index]===expected){
            stats.matchedSummaries++;coverage.matchedSummaries++;return;
          }
          if(!readOnly&&matches.length===1&&numeric){matches[0].a=numbers[index];return}
          unsupported([...path,key,...(key==='abi'?[String(index)]:[])],
            readOnly?'conflicting-canonical-and-compact-values':'ambiguous-compact-stat-change',
            expected,numbers[index]);
        });
      }
      // The summary does not carry the remaining canonical effect metadata.
      retained('retainedFields',before.reduce((n,row)=>n+Object.keys(row||{}).length,0));
      return result;
    };
    const keyedArray=(before,source,path,key,{effects=false,orderSensitive=false}={})=>{
      if(!Array.isArray(before))before=[];
      if(!source.length){
        // Empty public registries carry no removal proof. A supplied empty
        // per-record effect/requirement list does, however, express a valid
        // clear in the canonical schema and must remain a visible change.
        if(effects||key==='branch')return [];
        retained('retainedRecords',before.length);return clone(before);
      }
      const keyOf=row=>plain(row)&&row[key]!=null?String(row[key]):null;
      if(source.some(row=>keyOf(row)===null))
        return unsupported(path,'array-record-without-identity',before,source);
      const result=clone(before),seen=new Set(),matched=[];
      for(const row of source){
        const identity=keyOf(row);
        const candidates=before.map((old,index)=>({old,index})).filter(({old})=>
          keyOf(old)===identity&&(!effects||row.dir==null||old.dir===row.dir));
        if(candidates.length>1){
          unsupported([...path,identity],'ambiguous-array-identity',candidates.map(x=>x.old),row);continue;
        }
        const index=candidates[0]?.index;
        const marker=index===undefined?'new:'+identity+(effects?':'+String(row.dir||''):''):index;
        if(seen.has(marker))throw Error('Duplicate current source array identity: '+path.join('.')+'/'+identity);
        seen.add(marker);
        if(index===undefined){
          if(effects&&(!plain(row)||typeof row[key]!=='string'||!row[key].trim()||
            key==='ep'&&(!Array.isArray(row.fv1)||row.fv1.length!==4||!row.fv1.every(finite)||
              !Array.isArray(row.fv2)||row.fv2.length!==4||!row.fv2.every(finite)||typeof row.dir!=='string')||
            key==='func'&&(!finite(row.a)||!/^itemForth\./.test(path.join('.'))&&typeof row.dir!=='string'))){
            unsupported([...path,identity],'incomplete-new-canonical-effect',undefined,row);continue;
          }
          const next=merge(undefined,row,[...path,identity]);
          if(next===undefined)continue;
          result.push(next);
          matched.push(result.length-1);
        }else{
          result[index]=merge(before[index],row,[...path,identity]);matched.push(index);
        }
      }
      const omitted=before.filter((_,index)=>!seen.has(index));
      retained('retainedRecords',omitted.length);
      if(orderSensitive){
        const reordered=matched.some((index,i)=>i>0&&index<matched[i-1]);
        if(!omitted.length)return matched.map(index=>result[index]);
        if(reordered)return unsupported(path,'partial-effect-order-is-ambiguous',before,source);
      }
      return result;
    };
    const arrayKey=path=>{
      const name=path.join('.');
      if(name==='instances'||name==='trades.trades')return 'id';
      if(name==='chests.boxes'||name==='chests.npc')return 'i';
      if(name==='tables.forge.rates')return 'plus';
      if(name==='tables.forge.gemTiers')return 'tier';
      if(name==='tables.forge.hammers')return 'id';
      if(/^skills\.[^.]+\.reqs$/.test(name))return 'branch';
      return null;
    };
    const isRecordPath=path=>path.length===2&&(!!sourceRecordFields[path[0]]||path[0]==='itemForth')||
      path.length===3&&path[0]==='strings.en';
    const requiredNewFields=path=>{
      const name=path.join('.');
      if(path.length===2&&newSourceRequired[path[0]])return newSourceRequired[path[0]].split(' ');
      if(path.length===3&&path[0]==='strings.en')return ['n'];
      if(/^instances\.[^.]+$/.test(name))return ['id','name','kind','blurb','mobs'];
      if(/^trades\.trades\.[^.]+$/.test(name))return ['id','i','mats','npc'];
      if(/^trades\.npcs\.[^.]+$/.test(name))return ['name','maps'];
      if(/^chests\.boxes\.[^.]+$/.test(name))return ['i','rolls'];
      if(/^chests\.npc\.[^.]+$/.test(name))return ['i','key','rolls'];
      if(/^tables\.forge\.rates\.[^.]+$/.test(name))return ['plus','weapon','armor'];
      if(/^tables\.forge\.gemTiers\.[^.]+$/.test(name))return ['tier','rate','cost'];
      if(/^tables\.forge\.hammers\.[^.]+$/.test(name))return ['id','effect','limit','factor','role'];
      return null;
    };
    // Validate known types before entering an object/array merge. Otherwise a
    // new record has no old scalar to compare against and e.g. W:{raw:100}
    // could become a publishable value despite not being an attack number.
    const knownFieldValid=(value,path)=>{
      const name=path.join('.'),field=path.at(-1),kind=path[0];
      if(path.length===3&&sourceRecordFields[kind]){
        if(['name','kind','slot','skillType','element','branch','branchRaw','powerStat',
          'parent','baseClass','key','aura','icon','desc'].includes(field))
          return typeof value==='string'&&(field==='desc'||value.trim().length>0);
        if(['learnable','rangeFromWeapon','isLevelBased','twoHanded','unobtainable'].includes(field))
          return typeof value==='boolean';
        if(['effects','funcs','aoe','reqs','weaponUse','slots','mobs','skills','members','rows','d','s'].includes(field))
          return Array.isArray(value);
        if(['classes','hp','mp','statCaps','branchCaps','resists','damage'].includes(field))return plain(value);
        if(field==='id')return kind==='classes'?typeof value==='string'&&value.length>0:
          Number.isSafeInteger(value)&&value>0;
        if(kind==='items'&&['AC','PEN','W','atkspeed','block','level','plus','range','soulslot'].includes(field))
          return Number.isSafeInteger(value)&&value>=0&&!(field==='level'&&value===0)&&
            !(field==='soulslot'&&value>3);
        if(kind==='skills'&&['mana','cast','cooldown','motion','range'].includes(field))return finite(value)&&value>=0;
        if(kind==='skills'&&['reqLevel','charLevel','prereq','iconId'].includes(field))
          return Number.isSafeInteger(value)&&value>=0;
        if(kind==='monsters'&&['level','life','vit','str','agi','dex','spi','int','warding','ac','magicProtection','lvMod'].includes(field))
          return finite(value);
        if(kind==='souls'&&field==='price'||kind==='racialPassives'&&field==='raceId')
          return Number.isSafeInteger(value)&&value>=0;
      }
      if(/^classes\.[^.]+\.(?:hp|mp|statCaps|branchCaps)\.[^.]+$/.test(name)||
        /^(?:items|skills)\.[^.]+\.classes\.[^.]+$/.test(name)||
        /^monsters\.[^.]+\.resists\.[^.]+$/.test(name)||
        /^(?:items|souls)\.[^.]+\.effects\.[^.]+\.(?:a|b|min|max)$/.test(name)||
        /^itemForth\.[^.]+\.[^.]+\.[^.]+\.(?:a|b)$/.test(name)||
        /^skills\.[^.]+\.reqs\.[^.]+\.amount$/.test(name))return finite(value);
      if(/^skills\.[^.]+\.funcs\.[^.]+\.(?:ep|dir)$/.test(name)||
        /^skills\.[^.]+\.damage\.kernel$/.test(name)||
        /^strings\.en\.[^.]+\.[^.]+\.[nd]$/.test(name))return typeof value==='string';
      if(/^skills\.[^.]+\.damage\.slotIndex$/.test(name))return Number.isSafeInteger(value)&&value>=0;
      if(/^trades\.trades\.[^.]+\.(?:id|i|exp|gold|honor)$/.test(name))return Number.isSafeInteger(value)&&value>=0;
      return true;
    };
    const plainArrayAllowed=(source,path)=>{
      const name=path.join('.'),ids=values=>values.every(value=>Number.isSafeInteger(value)&&value>0);
      if(/^maps\.[^.]+\.mobs$/.test(name)||/^racialPassives\.[^.]+\.skills$/.test(name)||
        /^unison\.[^.]+\.members$/.test(name)||/^instances\.[^.]+\.mobs$/.test(name)||
        /^trades\.trades\.[^.]+\.npc$/.test(name))return ids(source);
      if(/^souls\.[^.]+\.slots$/.test(name))return source.length>0&&
        source.every(value=>['weapon','shield','head','body','gloves','legs','feet','belt'].includes(value))&&
        new Set(source).size===source.length;
      if(name==='meta.locales')return source.every(value=>typeof value==='string'&&value.length>0);
      if(/^skills\.[^.]+\.weaponUse$/.test(name)||name==='expertise.branchNames')
        return source.every(value=>typeof value==='string'&&value.trim().length>0)&&new Set(source).size===source.length;
      if(/^trades\.npcs\.[^.]+\.maps$/.test(name))return ids(source);
      if(/^skills\.[^.]+\.funcs\.[^.]+\.fv[12]$/.test(name))
        return source.length===4&&source.every(finite);
      return false;
    };
    const positiveId=value=>Number.isSafeInteger(value)&&value>0;
    const integerRange=(value,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
    const chance=value=>finite(value)&&value>=0&&value<=100;
    const onlyKeys=(row,keys)=>plain(row)&&Object.keys(row).every(key=>keys.includes(key));
    const optional=(row,key,valid)=>!Object.hasOwn(row,key)||valid(row[key]);
    // A row is one roll, including repeated, identical rolls. Map and row
    // order can change in OS. First consume exact copies one-for-one, then
    // pair an unambiguous change by trigger, monster and reward identities.
    // Never treat a shortened public projection as permission to erase rolls.
    const zoneReward=item=>onlyKeys(item,['i','lo','hi','slotN','slotP'])&&
      positiveId(item.i)&&integerRange(item.lo,0,1000)&&integerRange(item.hi,item.lo,1000)&&
      Object.hasOwn(item,'slotN')===Object.hasOwn(item,'slotP')&&
      optional(item,'slotN',n=>integerRange(n,0,3))&&optional(item,'slotP',chance);
    const zoneRule=row=>onlyKeys(row,['kind','mob','base','perMember','items'])&&
      (row.kind==='csv'&&!Object.hasOwn(row,'mob')||row.kind==='hook'&&optional(row,'mob',positiveId))&&
      chance(row.base)&&chance(row.perMember)&&Array.isArray(row.items)&&row.items.length>0&&
      row.items.every(zoneReward);
    const rollKey=(row,exact)=>JSON.stringify([row.kind,row.mob,
      row.items.map(i=>exact?[i.i,i.lo,i.hi,i.slotN,i.slotP]:i.i).sort(),
      ...(exact?[row.base,row.perMember]:[])]);
    const groupRolls=(rows,indices,exact)=>{
      const groups=new Map();
      for(const index of indices){
        const key=rollKey(rows[index],exact);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(index);
      }
      return groups;
    };
    // The same item can occur in two different slot variants. An omitted
    // pair of slot fields is not a request to remove one of those variants.
    const losesSlotVariant=(prior,next)=>{
      const count=new Map();
      for(const item of next.items)if(item.slotN!=null)count.set(item.i,(count.get(item.i)||0)+1);
      for(const item of prior.items)if(item.slotN!=null){
        if(!count.get(item.i))return true;
        count.set(item.i,count.get(item.i)-1);
      }
      return false;
    };
    const zoneChanges=(before,source)=>{
      const old=new Set(before.keys()),fresh=new Set(source.keys());
      const exact=groupRolls(before,old,true),edits=new Map();
      for(const j of fresh){
        const i=exact.get(rollKey(source[j],true))?.pop();
        if(i!==undefined){old.delete(i);fresh.delete(j)}
      }
      const matched=source.length-fresh.size;
      const available=groupRolls(before,old,false);
      for(const [key,incoming] of groupRolls(source,fresh,false)){
        const prior=available.get(key);
        if(!prior)continue;
        // Differing old variants or multiple competing edits cannot be
        // mapped by list position. Keep the whole affected map unchanged.
        if(groupRolls(before,prior,true).size>1||groupRolls(source,incoming,true).size>1)return null;
        for(const j of incoming){
          const i=prior.pop();
          if(i===undefined)break;
          if(losesSlotVariant(before[i],source[j]))return null;
          edits.set(i,j);old.delete(i);fresh.delete(j);
        }
      }
      // An unmatched, overlapping reward pool on the same trigger may be
      // a replacement or a truncated list. Appending it would grant another
      // independent attempt. Only append when the old pool was accounted for.
      const unmatched=new Set();
      const rewardKey=(row,item)=>JSON.stringify([row.kind,row.mob,item.i]);
      for(const i of old)for(const item of before[i].items)unmatched.add(rewardKey(before[i],item));
      for(const j of fresh)if(source[j].items.some(item=>unmatched.has(rewardKey(source[j],item))))
        return null;
      const rows=clone(before),diff=[];
      for(const [i,j] of edits){
        rows[i]=clone(source[j]);diff.push({before:clone(before[i]),after:clone(source[j])});
      }
      for(const j of fresh){
        rows.push(clone(source[j]));diff.push({before:null,after:clone(source[j])});
      }
      return {rows,detail:{matched,retained:old.size,changed:edits.size,added:fresh.size,diff}};
    };
    const projectZones=(before=[],source,catalog)=>{
      const path=['tables','zoneDrops'];
      if(!Array.isArray(source))return unsupported(path,'invalid-zone-map',before,source);
      const index=zones=>{
        const result=new Map();
        for(const zone of zones){
          if(!positiveId(zone?.map)||result.has(zone.map))
            throw Error('Invalid or duplicate current source array identity: tables.zoneDrops');
          result.set(zone.map,zone);
        }
        return result;
      };
      const existing=index(before),incoming=index(source),result=index(clone(before));
      const exists=(key,id)=>Object.hasOwn(catalog[key]||previous[key]||{},id);
      for(const map of new Set([...existing.keys(),...incoming.keys()])){
        const prior=existing.get(map),next=incoming.get(map),rows=prior?.rows||[];
        const detail={map,matched:0,added:0,changed:0,retained:rows.length,diff:[]};
        coverage.zoneDrops.push(detail);
        const skip=reason=>{
          detail.status='skipped';detail.reason=reason;
          if(reason==='invalid-zone-map')unsupported([...path,map],reason,prior,next);
          else unsupported([...path,map,'rows'],reason,prior?.rows,next.rows);
        };
        if(!next){detail.status='retained';retained('retainedRecords',rows.length);continue}
        if(!onlyKeys(next,['map','rows'])||!Array.isArray(next.rows)||!prior&&!next.rows.length){
          skip('invalid-zone-map');continue;
        }
        if(strictEqual(prior,next)){
          Object.assign(detail,{status:'matched',matched:rows.length,retained:0});continue;
        }
        if(!next.rows.every(zoneRule)||!rows.every(zoneRule)){skip('invalid-zone-rule');continue}
        if(!exists('maps',map)||next.rows.some(row=>
          row.mob!=null&&!exists('monsters',row.mob)||row.items.some(item=>!exists('items',item.i)))){
          skip('unresolved-zone-reference');continue;
        }
        const projected=zoneChanges(rows,next.rows);
        if(!projected){skip('ambiguous-zone-rule');continue}
        Object.assign(detail,projected.detail);
        detail.status=!prior?'added':detail.diff.length?'changed':detail.retained?'retained':'matched';
        retained('retainedRecords',detail.retained);
        result.set(map,{...result.get(map),map,rows:projected.rows});
      }
      return [...result.values()];
    };
    const dropRow=(row,special=false)=>onlyKeys(row,['i','p','lo','hi','n','slotAdd','souls',...(special?['t']:[])])&&
      positiveId(row.i)&&chance(row.p)&&integerRange(row.lo,0,1000)&&integerRange(row.hi,row.lo,1000)&&
      optional(row,'n',value=>integerRange(value,1,999999))&&optional(row,'slotAdd',value=>integerRange(value,0,3))&&
      optional(row,'souls',value=>Array.isArray(value)&&value.length<=20&&value.every(pair=>
        Array.isArray(pair)&&pair.length===2&&positiveId(pair[0])&&chance(pair[1])))&&
      (!special||typeof row.t==='string'&&row.t.trim().length>0);
    const materialRow=row=>onlyKeys(row,['i','n'])&&positiveId(row.i)&&integerRange(row.n,1);
    const chestReward=row=>{
      if(!plain(row)||!chance(row.p))return false;
      if(Object.hasOwn(row,'gold'))return onlyKeys(row,['gold','p'])&&Array.isArray(row.gold)&&row.gold.length===2&&
        integerRange(row.gold[0],0)&&integerRange(row.gold[1],row.gold[0]);
      return onlyKeys(row,['i','n','p','soul','plus'])&&positiveId(row.i)&&integerRange(row.n,1,999999)&&
        optional(row,'soul',value=>integerRange(value,0,3))&&optional(row,'plus',value=>integerRange(value,0,10));
    };
    const unisonRow=row=>onlyKeys(row,['func','minC','maxC','minL','maxL','a','b'])&&
      typeof row.func==='string'&&row.func.trim().length>0&&integerRange(row.minC,0)&&integerRange(row.maxC,row.minC)&&
      integerRange(row.minL,0,10)&&integerRange(row.maxL,row.minL,10)&&['a','b'].every(key=>
        onlyKeys(row[key],['f','p','c'])&&['f','p','c'].every(coefficient=>finite(row[key][coefficient])));
    // These are explicitly known record sequences, not a generic array
    // replacement. Material/reward membership is supplied in full; missing
    // metadata is retained only when a source identity resolves unambiguously.
    // Effect conditions, like funcs/effects above, are partial registries.
    const recordSequence=(before,source,path,{key,variants=[],valid,retainOmitted=false,coefficients=false,unique=false})=>{
      const old=Array.isArray(before)?before:[],result=[],matches=[],seen=new Set();
      for(const row of source){
        if(!plain(row))return unsupported(path,'invalid-canonical-array-row',before,source);
        const identity=key(row);
        if(identity==null)return unsupported(path,'array-record-without-identity',before,source);
        let candidates=old.map((prior,index)=>({prior,index})).filter(({prior})=>key(prior)===identity);
        if(candidates.length>1)candidates=candidates.filter(({prior})=>variants.every(field=>
          !Object.hasOwn(row,field)||strictEqual(prior[field],row[field])));
        const combine=prior=>{
          const value={...clone(prior),...clone(row)};
          if(coefficients)for(const field of ['a','b'])if(plain(prior?.[field])&&plain(row[field]))
            value[field]={...clone(prior[field]),...clone(row[field])};
          return value;
        };
        if(candidates.length>1&&!candidates.every(({prior})=>strictEqual(combine(prior),combine(candidates[0].prior))))
          return unsupported(path,'ambiguous-array-identity',before,source);
        const match=candidates[0],value=combine(match?.prior);
        const marker=match?match.index:'new:'+identity+':'+JSON.stringify(variants.map(field=>row[field]));
        if((unique||retainOmitted)&&seen.has(marker))
          return unsupported(path,'duplicate-canonical-array-identity',before,source);
        if(!valid(value))return unsupported(path,'invalid-or-incomplete-canonical-array-row',before,source);
        seen.add(marker);matches.push(match?.index);result.push(value);
        for(const field of Object.keys(match?.prior||{}))if(!Object.hasOwn(row,field))retained('retainedFields');
      }
      if(!retainOmitted||!source.length)return result;
      const combined=clone(old),indices=[];
      result.forEach((row,index)=>{
        if(matches[index]===undefined){indices.push(combined.length);combined.push(row)}
        else{combined[matches[index]]=row;indices.push(matches[index])}
      });
      const missing=old.filter((_,index)=>!seen.has(index));
      retained('retainedRecords',missing.length);
      if(!missing.length)return result;
      if(indices.some((index,i)=>i>0&&index<indices[i-1]))
        return unsupported(path,'partial-effect-order-is-ambiguous',before,source);
      return combined;
    };
    const canonicalArray=(before,source,path)=>{
      const name=path.join('.');
      if(/^drops\.[^.]+\.[ds]$/.test(name))return {handled:true,value:recordSequence(before,source,path,{
        key:row=>positiveId(row?.i)?String(row.i):null,valid:row=>dropRow(row,path.at(-1)==='s'),unique:true})};
      if(/^trades\.trades\.[^.]+\.mats$/.test(name))return {handled:true,value:recordSequence(before,source,path,{
        key:row=>positiveId(row?.i)?String(row.i):null,valid:materialRow,unique:true})};
      if(/^chests\.(?:boxes|npc)\.[^.]+\.rolls$/.test(name)){
        if(!source.every(Array.isArray))return {handled:true,value:unsupported(path,'invalid-chest-reward-groups',before,source)};
        const allPrevious=Array.isArray(before)?before.flat():[],issuesBefore=stats.unsupported.length;
        const groups=source.map((group,index)=>recordSequence(allPrevious,group,[...path,String(index)],{
          key:row=>Object.hasOwn(row||{},'gold')?'gold':positiveId(row?.i)?'item:'+row.i:null,
          variants:['gold','n','plus','soul'],valid:chestReward}));
        if(stats.unsupported.length>issuesBefore)return {handled:true,value:clone(before)};
        return {handled:true,value:groups};
      }
      if(/^unison\.[^.]+\.rows$/.test(name))return {handled:true,value:recordSequence(before,source,path,{
        key:row=>typeof row?.func==='string'?row.func:null,variants:['minC','maxC','minL','maxL'],
        valid:unisonRow,retainOmitted:true,coefficients:true})};
      if(name==='tables.lvModify'||name==='tables.dropModify'){
        const fields=name==='tables.dropModify'?['diff','mod']:
          ['diff','atk','def','magicDef','resistRate','magicEffectResist','effectTime','magicProtection'];
        return {handled:true,value:recordSequence(before,source,path,{
          key:row=>Number.isSafeInteger(row?.diff)?String(row.diff):null,
          valid:row=>onlyKeys(row,fields)&&fields.every(field=>finite(row[field])),retainOmitted:true,unique:true})};
      }
      return {handled:false};
    };
    const merge=(before,source,path)=>{
      const name=path.join('.'),field=path.at(-1);
      if(source===null){
        // A missing measurement is not a reset. Explicit numeric 0 remains valid.
        if(path.length===3&&path[0]==='items'&&field==='PEN'&&Number.isSafeInteger(before))
          return unsupported(path,'missing-weapon-pen',before,source);
        const nullable=path.length===3&&(
          path[0]==='skills'&&(nullableSkillFields.has(field)||field==='desc')||
          path[0]==='items'&&nullableItemFields.has(field)||
          path[0]==='classes'&&field==='parent')||
          /^(?:items|souls)\.[^.]+\.effects\.[^.]+\.(?:a|b|exclusive|dir)$/.test(name)||
          /^itemForth\.[^.]+\.[^.]+\.[^.]+\.(?:a|b)$/.test(name);
        if(before===null||nullable)return null;
        return unsupported(path,'unexpected-null',before,source);
      }
      if(!knownFieldValid(source,path))
        return unsupported(path,'invalid-canonical-field-type',before,source);
      const newRequired=before===undefined?requiredNewFields(path):null;
      if(newRequired&&(!plain(source)||newRequired.some(key=>!Object.hasOwn(source,key))))
        return unsupported(path,'incomplete-new-record',before,source,
          newRequired.filter(key=>!plain(source)||!Object.hasOwn(source,key)));
      if(path.length===2&&sourceRecordFields[path[0]]&&plain(source)&&Object.hasOwn(source,'id')&&
        (String(source.id)!==path[1]||path[0]!=='classes'&&
          (!Number.isSafeInteger(source.id)||source.id<1)))
        throw Error('Invalid current source record identity: '+name);
      const identity=Array.isArray(source)?arrayKey(path):null;
      if(identity){
        const ids=new Set();
        for(const row of source){
          const value=row?.[identity];
          if(!plain(row)||(identity==='branch'?typeof value!=='string'||!value.trim():
            !Number.isSafeInteger(value)||value<1)||ids.has(String(value)))
            throw Error('Invalid or duplicate current source array identity: '+name);
          ids.add(String(value));
        }
      }
      if(strictEqual(before,source))return clone(before);
      if(/^itemForth\.[^.]+\.[^.]+$/.test(name)&&plain(source))
        return compactStats(before,source,path);
      if(Array.isArray(source)){
        const canonical=canonicalArray(before,source,path);
        if(canonical.handled)return canonical.value;
        if(/^skills\.[^.]+\.aoe$/.test(name)){
          if(!source.length||source.length>2||!source.every(value=>finite(value)&&value>=0)||
            source.length<2&&(!Array.isArray(before)||before.length!==2))
            return unsupported(path,'invalid-or-unresolved-area-tuple',before,source);
          if(source.length<2)retained('retainedFields',2-source.length);
          return source.length===2?clone(source):[source[0],before[1]];
        }
        const key=arrayKey(path);
        if(key)return keyedArray(before,source,path,key);
        if(/^(?:items|souls)\.[^.]+\.effects$/.test(name)||
          /^itemForth\.[^.]+\.[^.]+$/.test(name))
          return keyedArray(before,source,path,'func',{effects:true,orderSensitive:true});
        if(/^skills\.[^.]+\.funcs$/.test(name))
          return keyedArray(before,source,path,'ep',{effects:true,orderSensitive:true});
        if(plainArrayAllowed(source,path))return clone(source);
        // Never reinterpret an unrecognized sequence as an unordered patch.
        // Its supplied change remains visible as a diagnostic, not as equality.
        return unsupported(path,'unsupported-array-schema',before,source);
      }
      if(plain(source)){
        if(before!==undefined&&!plain(before))
          return unsupported(path,'incompatible-object-schema',before,source);
        const result=clone(before)||{},issuesBefore=stats.unsupported.length;
        for(const key of Object.keys(before||{}))if(!Object.hasOwn(source,key))
          retained(isRecordPath([...path,key])?'retainedRecords':'retainedFields');
        for(const [key,value] of Object.entries(source)){
          // Resolve map, monster and item references against the complete
          // candidate below, even when the caller supplied tables first.
          if(name==='tables'&&key==='zoneDrops')continue;
          if(path.length===2&&(path[0]==='items'||path[0]==='souls')&&key==='st')continue;
          if(path.length===2&&path[0]==='skills'&&['page','dmg','hits','adds'].includes(key))continue;
          if(path.length===2&&sourceRecordFields[path[0]]&&
            !sourceRecordFields[path[0]].has(key)&&!Object.hasOwn(before||{},key)){
            unsupported([...path,key],'unknown-canonical-record-field',undefined,value);continue;
          }
          const next=merge(before?.[key],value,[...path,key]);
          if(next!==undefined)result[key]=next;
        }
        if(path.length===2&&(path[0]==='items'||path[0]==='souls')&&Object.hasOwn(source,'st')){
          const effects=compactStats(result.effects,source.st,[...path,'st'],
            {readOnly:Object.hasOwn(source,'effects')});
          if(effects!==undefined)result.effects=effects;
        }
        if(path.length===2&&path[0]==='skills'){
          if(Object.hasOwn(source,'funcs')&&plain(before?.damage)&&
            !(Number.isSafeInteger(source.damage?.slotIndex)&&source.damage.slotIndex>=0)&&result.damage!=null&&
            Number.isSafeInteger(before.damage.slotIndex)){
            const index=before.damage.slotIndex,old=before.funcs?.[index],next=result.funcs?.[index];
            if(!old||!next||old.ep!==next.ep||old.dir!==next.dir){
              unsupported([...path,'funcs'],'retained-damage-slot-changed',before.funcs,source.funcs);
              result.funcs=clone(before.funcs);
            }
          }
          if(Object.hasOwn(source,'page')){stats.presentationFields++;coverage.presentationFields++}
          if(Object.hasOwn(source,'dmg')){
            const expected=result.damage==null?0:1;
            if(source.dmg!==expected)unsupported([...path,'dmg'],
              'compact-damage-flag-needs-full-functions',expected,source.dmg);
            else{stats.matchedSummaries++;coverage.matchedSummaries++}
          }
          if(Object.hasOwn(source,'hits')){
            const attacks=(result.funcs||[]).filter(row=>row.ep==='EP_PLAYER_ATTACK'&&
              Array.isArray(row.fv1)&&row.fv1.length===4&&row.fv1.slice(0,3).every(value=>value===0));
            if(!Number.isSafeInteger(source.hits)||source.hits<1||attacks.length!==1)
              unsupported([...path,'hits'],'ambiguous-compact-hit-count',undefined,source.hits);
            else if(Object.hasOwn(source,'funcs')&&attacks[0].fv1[3]!==source.hits)
              unsupported([...path,'hits'],'conflicting-canonical-and-compact-values',attacks[0].fv1[3],source.hits);
            else if(attacks[0].fv1[3]===source.hits){stats.matchedSummaries++;coverage.matchedSummaries++}
            else attacks[0].fv1[3]=source.hits;
          }
          if(Object.hasOwn(source,'adds')){
            const known=new Set((result.funcs||[]).map(row=>row.ep));
            if(!Array.isArray(source.adds)||source.adds.some(ep=>typeof ep!=='string'||!known.has(ep)))
              unsupported([...path,'adds'],'compact-effect-name-without-full-function',undefined,source.adds);
            else{stats.matchedSummaries++;coverage.matchedSummaries++}
          }
        }
        if(path[0]==='instances'&&path.length===2&&before?.blurbRu&&
          Object.hasOwn(source,'blurb')&&source.blurb!==before.blurb&&!Object.hasOwn(source,'blurbRu'))
          unsupported([...path,'blurbRu'],'translation-source-changed',before.blurbRu,source.blurb);
        if(newRequired&&stats.unsupported.length>issuesBefore)
          return unsupported(path,'invalid-new-record',undefined,source);
        return result;
      }
      if(!['number','string','boolean'].includes(typeof source)||
        typeof source==='number'&&!Number.isFinite(source)||
        before!=null&&typeof before!==typeof source)
        return unsupported(path,'incompatible-value-type',before,source);
      if(path.length===3&&['name','kind','slot','skillType'].includes(field)&&
        (typeof source!=='string'||!source.trim()))
        return unsupported(path,'invalid-canonical-label',before,source);
      if(path.length===3&&['learnable','rangeFromWeapon','isLevelBased','twoHanded','unobtainable'].includes(field)&&
        typeof source!=='boolean')
        return unsupported(path,'invalid-canonical-flag',before,source);
      if(path.length===3&&path[0]==='items'&&
        ['AC','PEN','W','atkspeed','block','level','plus','range','soulslot'].includes(field)&&
        (!Number.isSafeInteger(source)||source<0||field==='level'&&source===0||field==='soulslot'&&source>3))
        return unsupported(path,'invalid-item-number',before,source);
      if(path.length===3&&path[0]==='skills'&&
        (['mana','cast','cooldown','motion','range'].includes(field)&&(!finite(source)||source<0)||
         ['reqLevel','charLevel'].includes(field)&&(!Number.isSafeInteger(source)||source<0)))
        return unsupported(path,'invalid-skill-number',before,source);
      return source;
    };
    const snapshot={};
    for(dataset of sourceFiles){
      if(!Object.hasOwn(previous,dataset)||!Object.hasOwn(raw,dataset))
        throw Error('Missing current source dataset: '+dataset);
      if(dataset==='instances'?!Array.isArray(raw[dataset]):!plain(raw[dataset]))
        throw Error('Invalid current source dataset: '+dataset);
      stats={receivedRecords:Object.keys(entries(dataset,raw[dataset])).length,
        retainedRecords:0,retainedFields:0,matchedSummaries:0,presentationFields:0,
        supportedChanges:0,emptySource:Object.keys(raw[dataset]).length===0,unsupported:[]};
      if(stats.emptySource)coverage.emptyDatasets.push(dataset);
      coverage.datasets[dataset]=stats;
      if(stats.emptySource&&['classes','items','skills','souls','monsters'].includes(dataset)&&
        Object.keys(previous[dataset]||{}).length)
        unsupported([dataset],'empty-required-dataset',undefined,raw[dataset]);
      snapshot[dataset]=merge(previous[dataset],raw[dataset],[dataset]);
      alignLocale(dataset,snapshot[dataset],previous[dataset]);
      stats.supportedChanges=changes(dataset,previous[dataset],snapshot[dataset]).length;
      if(dataset==='meta'&&metadataOnlyTechnical(previous.meta,snapshot.meta))stats.supportedChanges=0;
    }
    coverage.zoneDrops=[];
    if(snapshot.tables&&Object.hasOwn(raw.tables,'zoneDrops')){
      dataset='tables';stats=coverage.datasets.tables;
      const zones=projectZones(previous.tables.zoneDrops,raw.tables.zoneDrops,snapshot);
      if(zones!==undefined)snapshot.tables.zoneDrops=zones;
      stats.supportedChanges=changes(dataset,previous.tables,snapshot.tables).length;
    }
    // The enriched candidate is a curated projection. It must not claim raw
    // upstream fingerprints, even when every supplied comparable value agrees.
    delete snapshot.meta.sha;snapshot.meta.curated=true;
    snapshot.meta.counts={...snapshot.meta.counts};
    for(const name of sourceFiles)if(!['meta','strings.en','tables','expertise','chests'].includes(name))
      snapshot.meta.counts[name]=count(name,snapshot[name]);
    snapshot.meta.localeCounts={...snapshot.meta.localeCounts,
      en:{...snapshot.meta.localeCounts?.en}};
    for(const name of ['items','skills','monsters','souls','classes'])
      snapshot.meta.localeCounts.en[name]=Object.keys(snapshot['strings.en']?.[name]||{}).length;
    coverage.requiresReview=coverage.unsupported.length>0;
    return {snapshot,coverage};
  }

  // Typography-only records are intentionally NOT game changes. A separate
  // explicit owner action may restore authentic source line breaks in D1.
  function withSourceFormatting(before,after,key=''){
    if(typeof before==='string'&&typeof after==='string'&&
       descriptionFields.has(key)&&compactDescription(before)===compactDescription(after))
      return after;
    if(Array.isArray(before)&&Array.isArray(after)&&before.length===after.length)
      return before.map((row,index)=>withSourceFormatting(row,after[index],key));
    if(plain(before)&&plain(after)){
      const output={...before};
      for(const k of Object.keys(before))
        if(Object.hasOwn(after,k))
          output[k]=withSourceFormatting(before[k],after[k],k);
      return output;
    }
    return before;
  }
  function formattingChanges(dataset,previous,current){
    if(dataset==='meta')return [];
    const before=entries(dataset,previous),after=entries(dataset,current),result=[];
    for(const key of Object.keys(before)){
      if(!Object.hasOwn(after,key)||!equal(before[key],after[key]))continue;
      const formatted=withSourceFormatting(before[key],after[key]);
      if(strictEqual(formatted,before[key])||!strictEqual(formatted,after[key]))continue;
      result.push({dataset,key,id:id(dataset,key),after:formatted});
    }
    return result;
  }

  function count(dataset, value) {
    if (dataset === 'instances') return Array.isArray(value) ? value.length : 0;
    if (dataset === 'trades') return Array.isArray(value?.trades) ? value.trades.length : 0;
    return plain(value) ? Object.keys(value).length : 0;
  }

  function putRecord(snapshot, change) {
    const {dataset, key, after} = change;
    if (atomicDatasets.has(dataset)) {
      snapshot[dataset] = clone(after);
    } else if (dataset === 'strings.en') {
      const [section, ...rest] = key.split('/');
      if (!rest.length) {
        if (after === undefined) delete snapshot[dataset][section];
        else snapshot[dataset][section] = clone(after);
      } else {
        const entryKey = rest.join('/');
        if (!plain(snapshot[dataset][section])) snapshot[dataset][section] = {};
        if (after === undefined) delete snapshot[dataset][section][entryKey];
        else snapshot[dataset][section][entryKey] = clone(after);
      }
    } else {
      if (after === undefined) delete snapshot[dataset][key];
      else snapshot[dataset][key] = clone(after);
    }
  }

  function compose(previous, current, accepted, sourceFiles,
    {syncFormatting=false,syncRussianInstances=false,localInstances=null}={}) {
    if (!plain(previous?.meta) || !plain(current?.meta) || !Array.isArray(sourceFiles)) {
      throw Error('Incomplete OS catalog sources');
    }
    if (previous['strings.en']?.locale !== 'en' || current['strings.en']?.locale !== 'en') {
      throw Error('Invalid English locale');
    }
    const output = clone(previous);
    for (const dataset of sourceFiles) {
      if (dataset === 'meta') continue;
      if (!Object.hasOwn(previous, dataset) || !Object.hasOwn(current, dataset)) {
        throw Error('Missing reviewed dataset: ' + dataset);
      }
      for (const change of changes(dataset, previous[dataset], current[dataset])) {
        if (accepted.has(change.id)) putRecord(output, change);
      }
    }
    if(syncFormatting){
      for(const dataset of sourceFiles){
        if(dataset==='meta')continue;
        for(const change of formattingChanges(dataset,previous[dataset],current[dataset]))
          putRecord(output,change);
      }
    }
    if(syncRussianInstances){
      const verified=sourceMatchedRussianInstances(
        previous.instances,current.instances,localInstances);
      if(!verified.length)throw Error('Нет подтверждённых русских описаний для публикации');
      const original=indexedInstances(previous.instances);
      const additions=new Map(verified.map(row=>[row.id,row.blurbRu]));
      output.instances=output.instances.map(row=>{
        if(!additions.has(row?.id))return row;
        if(!strictEqual(row,original?.get(row.id)))
          throw Error('Для подземелья выбраны несовместимые игровые изменения');
        return {...row,blurbRu:additions.get(row.id)};
      });
    }
    // Server metadata may change independently of equipment or skills.
    // Never auto-apply its cap/version/hash without the owner's selection.
    const acceptMeta = accepted.has(id('meta', '@dataset'));
    const sameDataAsSource = sourceFiles.filter(name => name !== 'meta')
      .every(name => strictEqual(output[name], current[name]));
    const sameMetaAsSource = acceptMeta || equal(previous.meta, current.meta);
    const identicalToSource = sameDataAsSource && sameMetaAsSource;
    output.meta = clone(acceptMeta ? current.meta : previous.meta);
    if (!identicalToSource) {
      // CSV hashes only attest a complete matching upstream snapshot.
      delete output.meta.sha;
      output.meta.curated = true;
    }
    output.meta.counts = {...output.meta.counts};
    for (const dataset of sourceFiles) {
      if (dataset === 'meta' || dataset === 'strings.en' ||
          dataset === 'tables' || dataset === 'expertise' || dataset === 'chests') continue;
      output.meta.counts[dataset] = count(dataset, output[dataset]);
    }
    output.meta.localeCounts = {...output.meta.localeCounts,
      en: {...output.meta.localeCounts?.en}};
    for (const section of ['items', 'skills', 'monsters', 'souls', 'classes']) {
      output.meta.localeCounts.en[section] =
        Object.keys(output['strings.en'][section] || {}).length;
    }
    return output;
  }

  // Verify the exact game records chosen by the administrator before any D1 batch.
  // Source-only line breaks have semantic equality; separately approved RU
  // dungeon descriptions are checked by compose() and its whitelist.
  function auditSelection(previous,current,staged,accepted,sourceFiles,
    {syncRussianInstances=false}={}) {
    let approved=0,retained=0;
    // Catalog settings, including game-level caps, must also be present if
    // selected. Recomputed counts and source checksum metadata are excluded.
    const metaSelected=accepted.has(id('meta','@dataset'));
    const expectedMeta=metaSelected?current.meta:previous.meta;
    if(!metadataOnlyTechnical(staged.meta,expectedMeta))
      throw Error('Подготовленные настройки каталога отличаются от выбора');
    if(changes('meta',previous.meta,current.meta).length){
      if(metaSelected)approved++;else retained++;
    }
    for(const dataset of sourceFiles){
      if(dataset==='meta')continue; // Recomputed counters may differ from source.
      const before=entries(dataset,previous[dataset]);
      const actual=entries(dataset,staged[dataset]);
      for(const change of changes(dataset,previous[dataset],current[dataset])){
        const selected=accepted.has(change.id);
        const expected=selected?change.after:before[change.key];
        if(dataset==='instances'&&syncRussianInstances&&!selected)continue;
        if(!equal(actual[change.key],expected))
          throw Error('Подготовленные данные отличаются от выбора: '+dataset+'/'+change.key);
        if(selected)approved++;else retained++;
      }
    }
    return {approved,retained};
  }

  function retainLegacyRows(rows) {
    if (!plain(rows)) throw Error('Published D1 legacy locale is missing');
    const locales={game:{},ui:{}};
    for(const namespace of ['game','ui'])
      for(const locale of ['ru','en','jp','tw']) locales[namespace][locale]=Object.create(null);
    const records=[];
    for(const [key,value] of Object.entries(rows)){
      const {namespace,locale,text,key:label}=value||{};
      if (!/^[0-9]{6}$/.test(key) || !Object.hasOwn(locales,namespace) ||
          !Object.hasOwn(locales[namespace],locale) ||
          typeof label!=='string'||!label.trim() ||
          typeof text!=='string'||!text.trim() ||
          Object.hasOwn(locales[namespace][locale],label))
        throw Error('Invalid or duplicate D1 translation: '+key);
      locales[namespace][locale][label]=text;
      records.push({key,value:clone(value)});
    }
    if(records.length<1000||records.length>10000)
      throw Error('Incomplete D1 translations: '+records.length);
    return {locales,records};
  }

  root.PandoraOSCatalogReview = Object.freeze({
    atomicDatasets, labels, id, changes, formattingChanges, compose,
    prepareCurrentSource,
    sourceMatchedRussianInstances, preserveRussianInstances,
    retainLegacyRows, auditSelection, equal, strictEqual, metadataOnlyTechnical
  });
})(typeof window === 'undefined' ? globalThis : window);
