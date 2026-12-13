(function(root){
'use strict';
const M=root.PandoraSkillProgression;
const tr=(api,ru,en)=>api.lang==='en'?en:ru;
// Display-only labels for OS element codes. Leave the D1 catalog untouched.
const ELEMENT_LABELS=Object.freeze({
 FIRE:['Огонь','Fire'],HOLY:['Свет','Light'],COLD:['Лёд','Ice'],
 LIGHTNING:['Молния','Lightning'],CHARM:['Чары','Charm'],
 DARK:['Тьма','Dark'],POISON:['Яд','Poison']
});
// A blocked-skill reason is built from audited authorial RU/EN copy AND
// separate runtime source data. No original class/skill names, points or
// numerical thresholds are owned by these keys.
const heroSkillReadinessCopyRows=Object.freeze([
 ['skillGateCycle','Циклическая зависимость навыков','Cyclic skill prerequisite'],
 ['skillGateWrongClass','Не подходит профессии','Unavailable to this class'],
 ['skillGateUnknownLevel','Неизвестный уровень изучения','Unknown character level requirement'],
 ['skillGateRequiredLevel','Требуется уровень','Requires level'],
 ['skillGateBadRequirements','Неизвестные требования навыка','Unknown skill requirements'],
 ['skillGateUnknownRequirement','Неизвестное условие','Unknown requirement'],
 ['skillGateClassMaximum','предел профессии','class maximum'],
 ['skillGateTrained','освоено','trained'],
 ['skillGateClassUnavailable','недоступно для профессии','unavailable to this class'],
 ['skillGateAllocated','вложено','allocated'],
 ['skillGatePreviousMissing','Предыдущее умение не найдено','Required previous skill not found'],
 ['skillGatePreviousRequired','Требуется предыдущее умение','Requires previous skill'],
 ['skillGateLearningMethod','Особый способ изучения','Special learning method required'],
 ['skillGateUnknownMethod','Неизвестный способ изучения','Unknown learning method'],
 ['skillGateUnknownAdditional','Неизвестное дополнительное условие','Unknown additional requirement'],
 ['skillGateAdditionalRequirement','Дополнительное условие','Unverified additional requirement']
]);
const heroSkillReadinessCopyByKey=new Map(
 heroSkillReadinessCopyRows.map(([key,ru,en])=>[key,{key,ru,en}])
);

const elementLabel=(element,api)=>{
 if(typeof element!=='string')return null;
 const code=element.trim().toUpperCase();
 if(!code||code==='NONE')return null;
 const labels=Object.hasOwn(ELEMENT_LABELS,code)?ELEMENT_LABELS[code]:null;
 return labels?labels[api.lang==='en'?1:0]:tr(api,'Неизвестно','Unknown');
};
// Hero skill search follows the same word-order-independent convention as
// equipment and encyclopedia pickers, without changing catalog identities.
const matchesSkillSearch=(label,query)=>
 root.PandoraSearchField.matches(label,query);
function make(tag,attr={},children=[]){
 const e=document.createElement(tag);
 for(const [key,val]of Object.entries(attr)){
  if(key==='text')e.textContent=val;
  else if(key==='class')e.className=val;
  else if(key.startsWith('on'))e.addEventListener(key.slice(2),val);
  else if(['disabled','checked','selected','hidden','required','readOnly','multiple'].includes(key))
   e[key]=Boolean(val); // HTML boolean attributes: disabled="false" is STILL disabled.
  else if(val!==undefined&&val!==null)e.setAttribute(key,String(val));
 }
 for(const v of children)e.append(typeof v==='string'?document.createTextNode(v):v);
 // Hero Path uses the same compact SVG edit and paging affordances.
 const controlIcon=tag==='button'&&!children.length?
  ({'✎':'edit','←':'arrow-left','→':'arrow-right'}[attr.text]):null;
 if(controlIcon){
  const icon=root.PandoraStudioIcons?.create(controlIcon);
  if(icon)e.replaceChildren(icon);
 }
 if(tag==='input'&&attr.type==='number')root.PandoraNumericField?.prepare(e);
 return e;
}
// A count is runtime data, but its visible noun must agree with the locale.
const skillCountLabel=(count,locale='ru')=>{
 const n=Number.isSafeInteger(count)&&count>=0?count:0;
 if(locale==='en')return n+' '+(n===1?'skill':'skills');
 const category=new Intl.PluralRules('ru').select(n);
 return n+' '+(category==='one'?'умение':category==='few'?'умения':'умений');
};
// Fixed UI help stays separate from skill names, thresholds and player input.
const authored=(api,key,ru,en,tag='p',cls='muted')=>{
 const value=api.copyLabel?.(key,ru,en)||tr(api,ru,en);
 const node=make(tag,{class:cls,text:value});
 if(api.canEdit&&typeof api.editLabel==='function')
  api.editLabel(node,key,ru,en);
 return node;
};
// Native action guards are shared with the other owner surfaces through
// heroPathApi. One pending action per app, not one timer per caption.
// Bind only author-written copy. Game levels and skill names are immutable
// suffixes, never sent to the owner D1 string editor.
const bindPathCopy=(api,node,key,ru,en,attribute='text',suffix='',prefix='')=>{
 if(typeof api.bindCopy==='function')
  api.bindCopy(node,key,ru,en,attribute,suffix,prefix);
 else{
  const value=prefix+(api.copyLabel?.(key,ru,en)||tr(api,ru,en))+suffix;
  if(attribute==='text')node.textContent=value;
  else node.setAttribute(attribute,value);
 }
 return node;
};
function requirementRow(api,name,metrics){
 const row=make('p',{class:'path-skill-requirement-row'});
 row.append(make('span',{class:'path-requirement-name',text:name}));
 for(const [key,ru,en,value] of metrics){
  // Punctuation and the calculated requirement stay outside the author
  // text node: double-click edits only the bilingual metric label.
  const caption=authored(api,key,ru,en,'span','path-requirement-caption');
  row.append(make('span',{text:' · '}),caption,make('span',{text:' '}),
   make('span',{class:'path-requirement-value',text:String(value)}));
 }
 return row;
}
// Match the established Origin stat button behavior: one point per click,
// continuous increments after holding 340 ms, repeat every 85 ms.
// During a hold we update state in place; pointerup refreshes derived values.
function bindPathHoldStep(button,step,commit,api){
 let delay=null,interval=null,active=false,skipClick=false,changed=false;
 const cleanup=()=>{
  if(delay!==null){clearTimeout(delay);delay=null}
  if(interval!==null){clearInterval(interval);interval=null}
  active=false;button.classList?.remove?.('is-repeating');
 };
 const finish=()=>{
  const dirty=changed;changed=false;cleanup();
  if(dirty)commit();
 };
 const run=()=>{
  if(button.disabled||!button.isConnected){finish();return}
  if(step())changed=true;
  else if(active)finish();
 };
 button.addEventListener('pointerdown',event=>{
  if(event.button!==0||event.isPrimary===false)return;
  root.PandoraNumericField?.commitPending(document.activeElement);
  if(button.disabled||!button.isConnected)return;
  cleanup();active=true;changed=false;skipClick=true;run();
  if(!active)return;
  delay=setTimeout(()=>{
   delay=null;
   if(!active||button.disabled||!button.isConnected){finish();return}
   button.classList?.add?.('is-repeating');
   interval=setInterval(run,85);
  },340);
 });
 button.addEventListener('pointerup',finish);
 button.addEventListener('pointercancel',finish);
 button.addEventListener('pointerleave',finish);
 button.addEventListener('lostpointercapture',finish);
 button.addEventListener('blur',finish);
 button.addEventListener('click',event=>{
  if(event?.detail===0){
   root.PandoraNumericField?.commitPending(document.activeElement);
   skipClick=false;run();finish();return;
  }
  if(skipClick){skipClick=false;return}
  run();finish();
 });
 button.addEventListener('keydown',event=>{if(event.key==='Escape')finish()});
 bindPathCopy(api,button,'pathHoldRepeatAria',
  'Нажмите, чтобы изменить на 1; удерживайте для повторения.',
  'Click to change by 1; hold to repeat.','aria-description');
}
// First matching ID wins, matching the original Array.find semantics.
function indexSkills(skills){
 const byId=new Map();
 for(const skill of skills||[]){
  if(!skill||skill.id===undefined||skill.id===null)continue;
  const id=String(skill.id);
  if(!byId.has(id))byId.set(id,skill);
 }
 return byId;
}
// Group matching skills once per render; keep the source catalog's order and
// include each skill once even if its requirements repeat the same branch.
function indexSkillsByBranch(skills,job){
 const byBranch=new Map();
 for(const skill of skills||[]){
  if(!allowedForJob(skill,job)||!Array.isArray(skill.reqs))continue;
  const seen=new Set();
  for(const req of skill.reqs){
   const branch=req?.branch;
   if(typeof branch!=='string'||seen.has(branch))continue;
   seen.add(branch);
   if(!byBranch.has(branch))byBranch.set(branch,[]);
   byBranch.get(branch).push(skill);
  }
 }
 return byBranch;
}
// One definition of class entitlement for the branch rail, skill gallery
// and prerequisite checking.  Invalid truthy strings such as "false" are
// not authoritative OS permissions and must never leak into unlocked lists.
function allowedForJob(skill,job){
 const classes=skill?.classes;
 return !!classes&&typeof classes==='object'&&!Array.isArray(classes)&&
  Object.hasOwn(classes,job)&&(classes[job]===1||classes[job]===true);
}
function validSourceLevel(raw){
 // Optional metadata may be absent; if supplied, require a nonnegative
 // integer number/decimal text.  JS coercion of [] and blanks into zero is
 // not evidence of a real game requirement.
 if(typeof raw!=='number'&&typeof raw!=='string')return false;
 if(typeof raw==='string'&&!/^\+?\d+(?:\.0+)?$/.test(raw.trim()))return false;
 return Number.isSafeInteger(Number(raw))&&Number(raw)>=0;
}
function readiness(skill,api,seen=new Set(),skillIndex){
 const byId=skillIndex||indexSkills(api.skillCatalog);
 const problems=[],problemParts=[],state=api.state,job=api.job;
 // Public 'problems' keeps the existing locale-specific plain strings used
 // by callers and regression checks. problemParts is presentation metadata:
 // only a {key,ru,en} part is authorial and D1-editable, never a runtime part.
 const reason=key=>{
  const row=heroSkillReadinessCopyByKey.get(key);
  if(!row)throw Error('Unknown Hero Path skill reason: '+key);
  return row;
 };
 const runtime=value=>({text:String(value)});
 const add=(...parts)=>{
  problemParts.push(parts);
  problems.push(parts.map(part=>part.key?
   tr(api,part.ru,part.en):part.text).join(''));
 };
 if(seen.has(String(skill.id))){
  add(reason('skillGateCycle'));
  return {learned:false,problems,problemParts};
 }
 const chain=new Set(seen);chain.add(String(skill.id));
 if(!allowedForJob(skill,job))add(reason('skillGateWrongClass'));
 if(skill.charLevel!==undefined&&!validSourceLevel(skill.charLevel))
  add(reason('skillGateUnknownLevel'));
 else if(Number(skill.charLevel)>state.level)
  add(reason('skillGateRequiredLevel'),runtime(' '),runtime(skill.charLevel));
 if(skill.reqs!==undefined&&!Array.isArray(skill.reqs))
  add(reason('skillGateBadRequirements'));
 const required=Array.isArray(skill.reqs)?skill.reqs:[];
 for(const req of required){
  const raw=req?.amount,need=Number(raw);
  if(!req||typeof req.branch!=='string'||!req.branch.trim()||
   (typeof raw!=='number'&&typeof raw!=='string')||
   (typeof raw==='string'&&!/^\+?\d+(?:\.0+)?$/.test(raw.trim()))||
   !Number.isSafeInteger(need)||need<=0){
   add(reason('skillGateUnknownRequirement'));continue;
  }
  // The MELEE parent uses trained proficiency across five child branches,
  // rather than allocated points in the non-allocatable martial branch.
  if(req.branch==='martial'&&skill.branchRaw==='MELEE'){
   const name=api.branchName('melee'),cap=M.meleeGroupCap(api.branchCaps);
   const trained=M.meleeGroupTrained(state,api.innate,api.branchCaps);
   if(cap<need)add(runtime(name),runtime(': '),reason('skillGateClassMaximum'),
    runtime(' '),runtime(cap),runtime('/'),runtime(need));
   if(trained<need)add(runtime(name),runtime(': '),reason('skillGateTrained'),
    runtime(' '),runtime(trained),runtime('/'),runtime(need));
   continue;
  }
  const name=api.branchName(req.branch);
  // Saved investments survive profession changes, but they cannot unlock
  // requirements that the new profession has no capacity to train.
  if(typeof api.cap==='function'){
   const cap=api.cap(req.branch);
   if(!Number.isInteger(cap)||cap===0)
    add(runtime(name),runtime(': '),reason('skillGateClassUnavailable'));
  }
  const points=M.branchPotential(state,req.branch,api.innate,api.branchCaps);
  // Unlocking a skill requires allocated branch points, not green proficiency:
  // otherwise the first skill could never be used to start training green.
  if(points<need)add(runtime(name),runtime(api.lang==='en'?' : ':': '),
   reason('skillGateAllocated'),runtime(' '),runtime(points),runtime('/'),runtime(need));
 }
 if(skill.prereq){
  const previous=byId.get(String(skill.prereq));
  if(!previous)add(reason('skillGatePreviousMissing'));
  else{
   const prerequisite=readiness(previous,api,chain,byId);
   if(!prerequisite.learned)
    add(reason('skillGatePreviousRequired'),runtime(' '),
     runtime(api.lang==='en'?'“':'«'),runtime(previous.name),
     runtime(api.lang==='en'?'”':'»'));
  }
 }
 if(skill.learnable===false)add(reason('skillGateLearningMethod'));
 else if(skill.learnable!==undefined&&skill.learnable!==true)
  add(reason('skillGateUnknownMethod'));
 if(skill.reqLevel!==undefined&&!validSourceLevel(skill.reqLevel))
  add(reason('skillGateUnknownAdditional'));
 else if(Number(skill.reqLevel)>0&&!required.length)
  add(reason('skillGateAdditionalRequirement'),runtime(' '),runtime(skill.reqLevel));
 return {learned:!problems.length,problems,problemParts};
}
// A linked 50-level version is the same skill family in the character
// planner, never a second simultaneous skill effect. A level threshold alone
// is insufficient: check class, learned branch and complete source lineage.
function effectiveSkillCatalog(skills,api){
 const source=Array.isArray(skills)?skills:[];
 const index=indexSkills(source),hidden=new Set(),aliases=new Map(),upgrades=new Map();
 for(const advanced of source){
  if(!advanced||advanced.prereq==null||advanced.learnable!==true||
     Number(advanced.charLevel)!==50)continue;
  const base=index.get(String(advanced.prereq));
  if(!base||Number(base.charLevel)>=50||base.branch!==advanced.branch||
     typeof base.name!=='string'||base.name!==advanced.name||
     !allowedForJob(base,api.job))continue;
  if(!allowedForJob(advanced,api.job)){
   hidden.add(String(advanced.id));continue;
  }
  upgrades.set(String(base.id),advanced);
  if(readiness(advanced,api,new Set(),index).learned){
   hidden.add(String(base.id));aliases.set(String(base.id),String(advanced.id));
  }else{
   hidden.add(String(advanced.id));aliases.set(String(advanced.id),String(base.id));
  }
 }
 return {skills:source.filter(skill=>!hidden.has(String(skill?.id))),
  aliases,upgrades};
}

// A skill belongs in the Hero Path gallery only when this class could
// eventually learn it. Current shortages (level/allocated points) do not
// hide it; permanent blockers do. The Encyclopedia remains comprehensive.
// Validate the full predecessor chain without relying on current allocation.
function futureSkillReachable(skill,api,skillIndex=indexSkills(api.skillCatalog)){
 const caps=api.branchCaps||{},innate=api.innate||{};
 const needs=new Map(),chain=new Set();
 let meleeNeed=0;
 const maxLevel=Number.isInteger(api.maxLevel)?api.maxLevel:55;
 const capFor=branch=>{
  const explicit=M.classLimit(branch,caps);
  const other=typeof api.cap==='function'?api.cap(branch):null;
  return explicit===null&&Number.isInteger(other)?Math.min(90,other):explicit;
 };
 const visit=current=>{
  if(!current||current.id==null||!allowedForJob(current,api.job)||
     current.learnable!==true)return false;
  const id=String(current.id);
  if(chain.has(id))return false;
  chain.add(id);
  if(current.charLevel!==undefined&&(!validSourceLevel(current.charLevel)||
     Number(current.charLevel)>maxLevel))return false;
  if(current.reqLevel!==undefined&&!validSourceLevel(current.reqLevel))return false;
  if(current.reqs!==undefined&&!Array.isArray(current.reqs))return false;
  const reqs=Array.isArray(current.reqs)?current.reqs:[];
  if(Number(current.reqLevel)>0&&!reqs.length)return false;
  for(const req of reqs){
   if(!req||typeof req.branch!=='string'||!req.branch.trim()||
      !validSourceLevel(req.amount)||Number(req.amount)<1)return false;
   const threshold=Number(req.amount);
   if(req.branch==='martial'&&current.branchRaw==='MELEE'){
    if(M.meleeGroupCap(caps)<threshold)return false;
    meleeNeed=Math.max(meleeNeed,threshold);
    continue;
   }
   const cap=capFor(req.branch);
   if(!Number.isInteger(cap)||cap<threshold)return false;
   needs.set(req.branch,Math.max(needs.get(req.branch)||0,threshold));
  }
  if(current.prereq!=null&&String(current.prereq).trim()){
   const prior=skillIndex.get(String(current.prereq));
   if(!prior||!visit(prior))return false;
  }
  return true;
 };
 if(!visit(skill))return false;
 const budget=api.maxSkillPoints;
 if(Number.isInteger(budget)&&budget>=0){
  let minimum=0,meleeCommitted=0,meleeInitial=0;
  for(const [branch,need] of needs){
   const innatePoints=M.branchBase(innate,branch);
   const additional=Math.max(0,need-innatePoints);
   minimum+=additional;
   if(M.MELEE.includes(branch))meleeCommitted+=need;
  }
  if(meleeNeed){
   meleeInitial=M.MELEE.reduce((sum,key)=>sum+
    Math.min(capFor(key)||0,M.branchBase(innate,key)),0);
   // Training green cannot exceed allocated potential. Account for branch
   // requirements already spending part of the group capacity.
   minimum+=Math.max(0,meleeNeed-Math.max(meleeCommitted,meleeInitial));
  }
  if(minimum>budget)return false;
 }
 return true;
}
// The branch list is the desktop scroller. Move the existing rich preview
// outside that clipping context while it is visible; never clone source or
// D1-bound nodes. Only one preview owns global listeners at a time.
let activeMilestonePreview=null,milestonePreviewSequence=0;
function dismissMilestonePreview(){
 const active=activeMilestonePreview;
 if(!active)return;
 activeMilestonePreview=null;
 active.cleanup?.();
 root.PandoraGuideTooltip?.unlinkDescription(active.tick,active.preview.id);
 active.tick.classList.remove('is-hovered');
 active.preview.classList.remove('path-milestone-floating');
 active.preview.removeAttribute('style');
 if(active.tick.isConnected)active.tick.append(active.preview);
 else active.preview.remove();
}
function positionMilestonePreview(){
 const active=activeMilestonePreview;
 if(!active)return;
 const {tick,preview}=active;
 if(!tick.isConnected||!preview.isConnected||!tick.getClientRects?.().length){
  dismissMilestonePreview();return;
 }
 const rect=tick.getBoundingClientRect();
 const vw=document.documentElement?.clientWidth||root.innerWidth;
 const vh=root.innerHeight||document.documentElement?.clientHeight;
 const scroller=tick.closest?.('#skillBranches')?.getBoundingClientRect();
 if(rect.bottom<Math.max(0,scroller?.top??0)||
    rect.top>Math.min(vh,scroller?.bottom??vh)){
  dismissMilestonePreview();return;
 }
 const pad=8;
 preview.style.width=Math.max(100,Math.min(280,vw-pad*2))+'px';
 preview.style.maxHeight=Math.max(80,Math.min(280,vh-pad*2))+'px';
 const box=preview.getBoundingClientRect();
 preview.style.left=Math.max(pad,Math.min(vw-box.width-pad,
  rect.left+rect.width/2-box.width/2))+'px';
 const above=rect.top-box.height-pad;
 preview.style.top=Math.max(pad,Math.min(vh-box.height-pad,
  above>=pad?above:rect.bottom+pad))+'px';
}
function showMilestonePreview(tick,preview,mode){
 if(!document.body||!tick.isConnected||!preview.isConnected)return;
 if(activeMilestonePreview?.tick===tick){
  activeMilestonePreview.mode=mode;positionMilestonePreview();return;
 }
 dismissMilestonePreview();
 const active={tick,preview,mode};
 activeMilestonePreview=active;
 if(!preview.id)preview.id='path-milestone-tooltip-'+(++milestonePreviewSequence);
 preview.classList.add('path-milestone-floating');
 document.body.append(preview);
 root.PandoraGuideTooltip?.linkDescription(tick,preview.id);
 const escape=event=>{
  if(event.key!=='Escape')return;
  dismissMilestonePreview();
  if(event.target?.closest?.('.wiki-inline-input,[contenteditable="true"],[contenteditable="plaintext-only"]'))return;
  event.preventDefault();event.stopPropagation();
 };
 const hide=()=>dismissMilestonePreview();
 document.addEventListener?.('scroll',positionMilestonePreview,{capture:true,passive:true});
 document.addEventListener?.('pointerdown',hide,true);
 document.addEventListener?.('keydown',escape,true);
 root.addEventListener?.('resize',positionMilestonePreview,{passive:true});
 root.addEventListener?.('blur',hide);
 // Replacing a group, owner rerender or an external subtree removal must
 // not leave a body-level tooltip with a detached source.
 const observer=typeof MutationObserver==='function'?
  new MutationObserver(()=>{
   if(activeMilestonePreview===active&&(!tick.isConnected||!preview.isConnected))
    dismissMilestonePreview();
  }):null;
 observer?.observe(document.body,{childList:true,subtree:true});
 active.cleanup=()=>{
  observer?.disconnect();
  document.removeEventListener?.('scroll',positionMilestonePreview,true);
  document.removeEventListener?.('pointerdown',hide,true);
  document.removeEventListener?.('keydown',escape,true);
  root.removeEventListener?.('resize',positionMilestonePreview);
  root.removeEventListener?.('blur',hide);
 };
 positionMilestonePreview();
}
function attachPointHelp(node){
 const guide=root.PandoraGuideTooltip;
 if(typeof guide?.attach!=='function')return;
 // The owner can replace data-help without rebuilding this label. Refresh
 // the shared tooltip from its live value before its ordinary event runs.
 const currentHelp=()=>node.getAttribute('data-help')||'';
 const sync=()=>guide.attach(node,currentHelp());
 for(const event of ['pointerenter','focus','pointerdown'])
  node.addEventListener(event,sync,{capture:true});
 sync();node.classList.add('path-help-portal');
}
// Skill markers are sorted once per render; nearest hover uses binary search.
function nearestMilestone(marks,fraction){
 if(!marks.length||!Number.isFinite(fraction))return null;
 let low=0,high=marks.length;
 while(low<high){
  const middle=Math.floor((low+high)/2);
  if(marks[middle].thresholdFraction<fraction)low=middle+1;
  else high=middle;
 }
 const before=marks[low-1],after=marks[low];
 if(!before)return after||null;
 if(!after)return before;
 // At an exact midpoint choose the earlier threshold, as before.
 return fraction-before.thresholdFraction<=after.thresholdFraction-fraction?before:after;
}
function viewGrowth(target,api){
 dismissMilestonePreview();
 target.replaceChildren();
 const {state,groups,selectedGroup,expandedBranch,job,skillCatalog,budget}=api,auto=state.masteryAuto!==false;
 const innate=api.innate||{},caps=api.branchCaps||{};
 const skillIndex=indexSkills(skillCatalog),skillsByBranch=indexSkillsByBranch(effectiveSkillCatalog(skillCatalog,api).skills,job);
 for(const group of groups){
  const branchKeys=group.branches.filter(key=>key!=='race');
  const wrap=make('section',{class:'game-tree-group'});
  const head=make('div',{class:'game-tree-head-row'});
  const groupButton=make('button',{type:'button',class:'game-tree-head'+(selectedGroup===group.id?' active':''),
   'aria-expanded':String(selectedGroup===group.id),'data-path-group':group.id,
   onclick:()=>api.onGroup(group.id)});
  // Game totals are immutable spans; never overwrite live D1 captions when
  // a slider or mastery control changes only its numerical values.
  const groupCount=make('small',{class:'path-group-summary'}),groupValues=[];
  for(const [copyKey,ru,en] of [
   ['pathGroupTrained','освоено','trained'],
   ['pathGroupLearned','изучено','learned'],
   ['pathGroupInvested','вложено','invested']
  ]){
   const caption=authored(api,copyKey,ru,en,'span','path-group-summary-copy');
   const value=make('span',{class:'path-group-summary-value'});
   groupCount.append(make('span',{text:groupValues.length?' · ':''}),
    caption,make('span',{text:' '}),value);
   groupValues.push(value);
   if(api.canEdit)api.guardAction?.(groupButton,caption);
  }
  const refreshGroupSummary=()=>{
   groupValues[0].textContent=String(branchKeys.reduce((total,key)=>total+M.branchMastery(state,key,innate,caps),0));
   groupValues[1].textContent=String(branchKeys.reduce((total,key)=>total+M.branchPotential(state,key,innate,caps),0));
   groupValues[2].textContent=String(branchKeys.reduce((total,key)=>total+M.potential(state,key),0));
  };
  refreshGroupSummary();
  const captionKey='group.'+group.id;
  const name=api.copyLabel?.(captionKey,group.ru,group.en)||
   (api.lang==='en'?group.en:group.ru);
  const caption=make('strong',{text:name});
  api.editLabel?.(caption,captionKey,group.ru,group.en);
  if(api.canEdit)api.guardAction?.(groupButton,caption);
  groupButton.append(caption,groupCount);
  head.append(groupButton);
  wrap.append(head);
  if(selectedGroup===group.id){
   // The game client also shows the Racial line under Special, greyed out.
   // Race passives are chosen in Origin and do not spend branch skill points.
   if(group.branches.includes('race')){
    const race=make('button',{type:'button',disabled:true,
     class:'branch-row disabled-branch path-racial-unavailable',
     'data-path-branch':'race',
     'aria-label':tr(api,'Расовые навыки: не прокачиваются очками веток','Racial skills: no branch point allocation')});
     bindPathCopy(api,race,'racialUnavailableAria',
      'Расовые навыки: не прокачиваются очками веток',
      'Racial skills: no branch point allocation','aria-label');
    const info=make('div');
    const ru='Расовые',en='Racial',key='racialBranch';
    const value=api.copyLabel?.(key,ru,en)||tr(api,ru,en);
    const caption=make('strong',{text:value});
    if(api.canEdit&&typeof api.editLabel==='function'){
     // Content-editable inputs cannot be focused inside a disabled button.
     // Overlay a sibling caption onto the same disabled row instead.
     race.append(info,make('b',{class:'count',text:'—'}));
     const row=make('div',{class:'path-racial-owner-row'},[race]);
     const captionHost=make('div',{class:'path-racial-owner-caption'},[caption]);
     api.editLabel(caption,key,ru,en);
     row.append(captionHost);wrap.append(row);
    }else{
     info.append(caption);race.append(info,make('b',{class:'count',text:'—'}));
     wrap.append(race);
    }
   }
   for(const key of branchKeys){
    const points=M.potential(state,key),base=M.branchBase(innate,key),
     trained=M.branchMastery(state,key,innate,caps),cap=Math.min(90,api.cap(key)),
     level=M.branchPotential(state,key,innate,caps),isOpen=expandedBranch===key;
    const branch=make('button',{type:'button',disabled:cap===0&&points===0,
     class:'branch-row'+(isOpen?' active':'')+(cap===0?' disabled-branch':''),
     'aria-expanded':String(isOpen),'data-path-branch':key,
     onclick:()=>api.onExpand(key,isOpen)});
    const info=make('div');
    // Mastery is already displayed in its compact numeric input below the rail.
    // Duplicating it in the header adds/removes a whole line at zero -> one.

    const branchCount=make('b',{class:'count',
     text:cap>0?level+' / '+cap:points>0?points+' / 0':'—'});
    const refreshBranchCountAria=(invested,mastery)=>{
     // One bilingual D1 caption describes three independent live values.
     // Rebinding on hold/drag updates only numbers, never the saved copy.
     bindPathCopy(api,branchCount,'pathBranchStatsAria',
      'Старт / вложено / мастерство:',
      'Innate / invested / mastery:','aria-label',
      ' '+base+' / '+invested+' / '+mastery);
    };
    refreshBranchCountAria(points,trained);
    info.append(make('strong',{text:api.branchName(key)}));
    branch.append(info,branchCount);wrap.append(branch);
    if(!isOpen)continue;
    const editor=make('div',{class:'inline-branch-editor'});
    const available=budget.total!==null&&api.allocationReady&&(cap>0||points>0);
    const track=make('div',{class:'inline-mastery-track path-integrated-track','aria-label':tr(api,'Единая полоса вложенных очков и освоенного мастерства ','Shared spent-points and trained-mastery bar: ')+api.branchName(key)});
    bindPathCopy(api,track,'branchTrackAria',
     'Единая полоса вложенных очков и освоенного мастерства',
     'Shared spent-points and trained-mastery bar:','aria-label',' '+api.branchName(key));
    const visualMax=90; // fixed game-wide scale, never cap + budget
    const bed=make('div',{class:'inline-mastery-bed'}),gold=make('div',{class:'inline-mastery-fill'}),
          green=make('div',{class:'inline-mastery-green'}),
          locked=make('div',{class:'inline-mastery-locked'});
    // The active fill, class limit, value marker and native thumb all share
    // the same 21px rail inset (range inset 12px + 18px thumb / 2).
    const railInset=21;
    const positionOnRail=(fraction)=>{
     const offset=railInset*(1-2*fraction);
     return 'calc('+(fraction*100).toFixed(6)+'% '+
      (offset<0?'-':'+')+' '+Math.abs(offset).toFixed(6)+'px)';
    };
    const widthOnRail=(fraction)=>
     'calc('+(fraction*100).toFixed(6)+'% - '+(2*railInset*fraction).toFixed(6)+'px)';
    const setPotentialEdge=()=>{
     locked.hidden=cap>=visualMax;
     locked.style.left=positionOnRail(Math.max(0,Math.min(1,cap/visualMax)));
     // The D1-bound caption and constant cap are not reset during a drag.
    };
    // Retain both source numbers after owner D1 binding, not only the cap.
    bindPathCopy(api,locked,'pathClassLimitAria','Предел профессии:',
     'Class limit:','aria-label',' '+cap+' / '+visualMax);
    setPotentialEdge();
    const currentNotch=make('span',{class:'path-current-notch','aria-hidden':'true'});
    const milestonesOnTrack=[],unlockRows=[];
    const paint=()=>{
     const invested=M.potential(state,key),level=M.branchPotential(state,key,innate,caps);
     const mastery=M.branchMastery(state,key,innate,caps);
     refreshBranchCountAria(invested,mastery);
     const goldFraction=Math.max(0,Math.min(1,level/visualMax));
     const greenFraction=Math.max(0,Math.min(1,mastery/visualMax));
     // Gold marks D + extra allocations, green marks actual learned
     // proficiency from zero. Class limit and scale remain fixed.
     gold.style.width=widthOnRail(goldFraction);
     green.style.width=widthOnRail(greenFraction);
     currentNotch.style.left=positionOnRail(goldFraction);
     setPotentialEdge();
     // Preserve all four runtime numbers; only the source-authored prefix
     // is eligible for RU/EN owner D1/CAS edits and undo.
     bindPathCopy(api,range,'pathRangeValueAria',
      'Очки ветки / мастерство / вложено сверх старта / предел:',
      'Branch points / mastery / extra invested / limit:',
      'aria-valuetext',' '+level+' / '+mastery+' / '+invested+' / '+cap);
     for(const entry of milestonesOnTrack)
      entry.tick.classList.toggle('reached',
       !entry.locked&&entry.skills.some(skill=>readiness(skill,api,new Set(),skillIndex).learned));
     for(const entry of unlockRows){
      const learned=readiness(entry.skill,api,new Set(),skillIndex).learned;
      entry.button.classList.toggle('reached',!entry.locked&&learned);
      // Only readiness changes. Keep authored labels, active inputs and pending
      // owner edits mounted instead of rebuilding the entire branch on blur.
      const editing=entry.word.isContentEditable||
       entry.word.querySelector?.('.wiki-inline-input,[contenteditable="true"]');
      if(!editing){
       entry.word.hidden=entry.separator.hidden=!entry.locked&&!learned;
      }
     }
    };
    track.append(bed,gold,green,locked);
    track.append(currentNotch);
    const range=make('input',{type:'range',min:'0',max:String(visualMax),step:'1',
     value:String(level),disabled:!available,
     'aria-label':tr(api,'Прокачка ветки ','Allocated branch level: ')+api.branchName(key),
     'data-branch-control':key+':potential-range'});
    bindPathCopy(api,range,'pathRangeAria','Прокачка ветки',
     'Allocated branch level:','aria-label',' '+api.branchName(key));
    track.append(range);paint();
    const numeric=make('input',{type:'number',min:'0',
     max:String(Math.max(points,Math.max(0,cap-base))),step:'1',
     value:String(points),class:'path-potential-number',disabled:!available,
     'aria-label':tr(api,'Точное количество вложенных очков ','Exact branch points: ')+api.branchName(key),
     'data-branch-control':key+':potential-number'});
    bindPathCopy(api,numeric,'pathExactAria','Точное количество вложенных очков',
     'Exact branch points:','aria-label',' '+api.branchName(key));
    const restorePotential=()=>{
     const current=String(M.potential(state,key));
     range.value=String(M.branchPotential(state,key,innate,caps));numeric.value=current;
     root.PandoraNonCredentialGuard?.sync(numeric);
    };
    const update=(requested,final,preserveGrowth=false)=>{
     if(!Number.isInteger(requested)||requested<0){restorePotential();return}
     const target=api.onAllocate(key,requested,final,preserveGrowth);
     if(!Number.isInteger(target)){restorePotential();return}
     range.value=String(M.branchPotential(state,key,innate,caps));numeric.value=String(target);
     numeric.max=String(Math.max(target,Math.max(0,cap-base)));
     root.PandoraNonCredentialGuard?.sync(numeric);
     branchCount.textContent=cap>0?
      M.branchPotential(state,key,innate,caps)+' / '+cap:
      target>0?target+' / 0':'—';

     refreshGroupSummary();
     input.value=String(M.branchMastery(state,key,innate,caps));
     root.PandoraNonCredentialGuard?.sync(input);
     input.max=String(M.branchPotential(state,key,innate,caps));
     // The class limit is constant while dragging; preserve its D1 caption.
     paint();
     // Range completion may rebuild the rail. Numeric and stepper commits
     // synchronize the same nodes so native blur can finish its next action.
    };
    range.addEventListener('input',()=>update(Number(range.value)-base,false));
    range.addEventListener('change',()=>update(Number(range.value)-base,true));
    let committingPotential=false;
    const commitPotential=()=>{
     // Refunding a final forbidden point legitimately replaces Growth.
     // Native change during that same unmount must not re-enter its render.
     if(committingPotential)return;
     committingPotential=true;
     try{
      const raw=numeric.value.trim();
      update(raw===''?0:Number(raw),true,true);
     }finally{committingPotential=false}
    };
    numeric.addEventListener('change',commitPotential);
    root.PandoraNumericField?.registerCommit(numeric,commitPotential);
    const skills=skillsByBranch.get(key)||[];
    const marks=api.milestones(skills,key,cap);
    let unlockDetails=null;
    if(marks.length){
     const ticks=make('div',{class:'path-integrated-milestones'});
     // A future/unreachable skill can require more than the 90-point track.
     // Keep it in the accessible list below, but never draw its marker off-rail.
     const byThreshold=new Map();
     for(const mark of marks){
      const threshold=mark.threshold;
      if(!Number.isFinite(threshold)||threshold<0||threshold>visualMax)continue;
      if(!byThreshold.has(threshold))byThreshold.set(threshold,[]);
      byThreshold.get(threshold).push(mark);
     }
     const orderedThresholds=[...byThreshold.keys()].sort((a,b)=>a-b);
     for(const threshold of orderedThresholds){
      const at=byThreshold.get(threshold);
      const lockedAt=at.every(mark=>mark.locked);
      const skillsAt=at.flatMap(mark=>mark.skills);
      const learned=skillsAt.some(skill=>readiness(skill,api,new Set(),skillIndex).learned);
      // Milestones require total branch points, whereas "Spent" shows
      // additional points after the class start. Keep their geometry shared.
      const neededInvestment=Math.max(0,threshold-base);
      const investmentHint=tr(api,'Начально (оч.): ','Initially (pts): ')+base+
       tr(api,' · Вложено (оч.): ',' · Invested (pts): ')+neededInvestment;
      const tick=make('span',{class:'path-unlock-notch'+
       (lockedAt?' unreachable':learned?' reached':'')+
       (threshold/visualMax<.26?' edge-left':threshold/visualMax>.74?' edge-right':''),
       'data-milestone-points':String(threshold),
       'data-milestone-invested':String(neededInvestment),tabindex:'0',
       'aria-label':threshold+tr(api,' оч. ветки. ',' branch pts. ')+
        investmentHint+'. '+skillsAt.map(skill=>skill.name).join(', ')});
      tick.style.left=(threshold/visualMax*100).toFixed(4)+'%';
      const preview=make('div',{class:'path-milestone-tooltip',role:'tooltip'});
      preview.append(
       make('strong',{text:threshold+tr(api,' оч. ветки',' branch pts')}),
       make('small',{class:'path-milestone-investment',text:investmentHint})
      );
      for(const skill of skillsAt){
       const row=make('div',{class:'path-milestone-preview'});
       const source=api.icon(skill.branch,skill);
       if(source){
        const img=make('img',{src:source,alt:''});
        img.onerror=()=>img.remove();
        row.append(img);
       }
       const info=make('div',{class:'path-milestone-copy'});
       info.append(make('b',{text:skill.name||tr(api,'Умение','Skill')}));
       if(skill.desc)info.append(make('small',{text:skill.desc}));
       else{
        const absent=make('small');
        bindPathCopy(api,absent,'pathMilestoneNoDesc','Описание отсутствует.','No description available.');
        info.append(absent);
       }
       if(Number.isFinite(skill.mana)&&skill.mana>=0){
        const cost=make('small',{class:'path-milestone-cost'}),label=make('span');
        bindPathCopy(api,label,'pathMilestoneMana','Затрат ОМ:','MP cost:','text',' ');
        cost.append(label,make('span',{text:String(skill.mana)}));
        info.append(cost);
       }
       row.append(info);
       preview.append(row);
      }
      tick.append(preview);ticks.append(tick);
      if(document.body)tick.classList.add('path-milestone-managed');
      tick.addEventListener('focus',()=>{
       if(tick.matches?.(':focus-visible'))showMilestonePreview(tick,preview,'focus');
      });
      tick.addEventListener('blur',()=>{
       if(activeMilestonePreview?.tick===tick)dismissMilestonePreview();
      });
      milestonesOnTrack.push({tick,preview,skills:skillsAt,locked:lockedAt,
       thresholdFraction:threshold/visualMax});
     }
     track.append(ticks);
     // Range handles dragging; hover the nearest notch without placing hit targets over the thumb.
     let hovered=null,dragging=false;
     const clearHover=()=>{
      if(hovered){
       hovered.tick.classList.remove('is-hovered');
       if(activeMilestonePreview?.tick===hovered.tick&&activeMilestonePreview.mode==='hover')
        dismissMilestonePreview();
      }
      hovered=null;
     };
     track.addEventListener('pointerdown',()=>{dragging=true;clearHover()});
     track.addEventListener('pointerup',()=>{dragging=false});
     track.addEventListener('pointercancel',()=>{dragging=false;clearHover()});
     track.addEventListener('pointerleave',()=>{dragging=false;clearHover()});
     track.addEventListener('pointermove',event=>{
      if(dragging||event.pointerType==='touch')return;
      const rect=range.getBoundingClientRect();
      const left=rect.left+9,travel=Math.max(1,rect.width-18);
      const nearest=nearestMilestone(milestonesOnTrack,(event.clientX-left)/travel);
      const distance=nearest?Math.abs(event.clientX-(left+nearest.thresholdFraction*travel)):Infinity;
      const next=event.clientY>=rect.top&&event.clientY<=rect.bottom&&
       distance<=10?nearest:null;
      if(next===hovered)return;
      clearHover();
      if(next){
       hovered=next;next.tick.classList.add('is-hovered');
       showMilestonePreview(next.tick,next.preview,'hover');
      }
     });
     // A separate collapsed list provides access to every skill without covering the drag surface.
     unlockDetails=make('details',{class:'path-unlock-details'});
     // The caption belongs to the author; the number of matching skills
     // comes from the live catalog and must never be written as D1 copy.
     const unlockSummary=make('summary');
     // Keep previously saved shared UI translations as the fallback;
     // this rail-specific caption has its own direct editor only when the
     // owner deliberately overrides it.
     const fallbackRu=root.PandoraUILocale?.text('skillsOnTrack','ru')||'Умения на шкале';
     const fallbackEn=root.PandoraUILocale?.text('skillsOnTrack','en')||'Skills on track';
     const unlockCaption=authored(api,'skillsOnTrackCaption',fallbackRu,
      fallbackEn,'span','path-unlock-heading');
     unlockSummary.append(unlockCaption,make('span',{
      class:'path-unlock-count',
      text:' · '+marks.reduce((total,mark)=>total+mark.skills.length,0)}));
     if(api.canEdit)api.guardAction?.(unlockSummary,unlockCaption);
     unlockDetails.append(unlockSummary);
     const list=make('div',{class:'path-unlock-list'});
     for(const mark of [...marks].sort((a,b)=>a.threshold-b.threshold)){
      for(const skill of mark.skills){
       const gate=readiness(skill,api,new Set(),skillIndex);
       const button=make('button',{type:'button',class:'path-unlock-skill'+
        (mark.locked?' unreachable':gate.learned?' reached':''),
        onclick:()=>api.onSkill(skill)});
       bindPathCopy(api,button,'pathUnlockPoints','оч.','pts','aria-label','',
        (skill.name||tr(api,'Умение','Skill'))+', '+mark.threshold+' ');
       const icon=api.icon(skill.branch,skill);
       if(icon){
        const img=make('img',{src:icon,alt:''});
        img.onerror=()=>img.remove();
        button.append(img);
       }
       const copy=make('span',{class:'path-unlock-copy'});
       const status=make('small',{class:'path-unlock-status'});
       status.append(make('span',{text:String(mark.threshold)}));
       const unit=authored(api,'pathUnlockPoints','оч.','pts',
        'span','path-unlock-unit');
       status.append(make('span',{text:' '}),unit);
       const word=authored(api,mark.locked?'pathUnlockOverCap':'pathUnlockReady',
        mark.locked?'выше лимита':'доступно',
        mark.locked?'above limit':'available','span','path-unlock-state');
       const separator=make('span',{text:' · '});
       word.hidden=separator.hidden=!mark.locked&&!gate.learned;
       status.append(separator,word);
       unlockRows.push({button,word,separator,skill,locked:mark.locked});
       copy.append(make('strong',{text:skill.name||tr(api,'Умение','Skill')}),status);
       button.append(copy);list.append(button);
       if(api.canEdit){
        api.guardAction?.(button,unit);
        api.guardAction?.(button,word);
       }
      }
     }
     unlockDetails.append(list);
    }
    const input=make('input',{type:'number',min:'0',
     max:String(level),step:'1',
     value:String(trained),disabled:auto||!available,
     'aria-label':tr(api,'Мастерство ','Mastery: ')+api.branchName(key),
     'data-branch-control':key+':mastery-number'});
    bindPathCopy(api,input,'pathMasteryAria','Мастерство',
     'Mastery:','aria-label',' '+api.branchName(key));
    const commitMastery=()=>{
     const raw=input.value.trim(),requested=raw===''?0:Number(raw);
     if(!Number.isInteger(requested)||requested<0||
      !api.onMastery(key,requested,true,true)){
       input.value=String(M.branchMastery(state,key,innate,caps));
       root.PandoraNonCredentialGuard?.sync(input);return;
     }
     input.value=String(M.branchMastery(state,key,innate,caps));
     root.PandoraNonCredentialGuard?.sync(input);
     refreshGroupSummary();paint();
    };
    input.addEventListener('change',commitMastery);
    root.PandoraNumericField?.registerCommit(input,commitMastery);
    const controls=make('div',{class:'path-point-controls'});
    const stepPotential=delta=>{
     const before=M.potential(state,key);
     update(before+delta,false);
     return M.potential(state,key)!==before;
    };
    const stepMastery=delta=>{
     if(state.masteryAuto!==false)return false;
     const before=M.branchMastery(state,key,innate,caps),next=before+delta;
     if(next<0||next>M.branchPotential(state,key,innate,caps)||
      !api.onMastery(key,next,false))return false;
     input.value=String(M.branchMastery(state,key,innate,caps));
     root.PandoraNonCredentialGuard?.sync(input);
     refreshGroupSummary();paint();
     return M.branchMastery(state,key,innate,caps)!==before;
    };
    const pointField=(name,helpKey,ruHelp,enHelp,field,mastery=false)=>{
     const group=make('div',{class:'path-point-group'+(mastery?' path-point-mastery':'')+
      (mastery&&auto?' path-point-mastery-auto':'')});
     field.id='path-'+key+(mastery?'-mastery':'-invested');
     const help=api.copyLabel?.(helpKey,ruHelp,enHelp)||tr(api,ruHelp,enHelp);
     const title=make('label',{class:'path-point-name',for:field.id,text:name,
      tabindex:'0','data-help':help,'aria-label':name+'. '+help});
     bindPathCopy(api,title,helpKey,ruHelp,enHelp,'data-help');
     bindPathCopy(api,title,helpKey,ruHelp,enHelp,'aria-label','',name+'. ');
     attachPointHelp(title);
     const stepper=make('div',{class:'path-point-stepper'});
     const minus=make('button',{type:'button',class:'path-point-step path-point-decrement',
      text:'−',disabled:field.disabled,
      'aria-label':tr(api,'Уменьшить ','Decrease ')+name+
       tr(api,' на один',' by one')});
     const plus=make('button',{type:'button',class:'path-point-step path-point-increment',
      text:'+',disabled:field.disabled,
      'aria-label':tr(api,'Увеличить ','Increase ')+name+
       tr(api,' на один',' by one')});
     // Only authorial action copy is D1-editable; preserve live field labels.
    bindPathCopy(api,minus,'pathDecreaseAria','Уменьшить ','Decrease ',
     'aria-label',name+tr(api,' на один',' by one'));
    bindPathCopy(api,plus,'pathIncreaseAria','Увеличить ','Increase ',
     'aria-label',name+tr(api,' на один',' by one'));
    const step=mastery?stepMastery:stepPotential;
     const commit=mastery?
      ()=>api.onMastery(key,M.branchMastery(state,key,innate,caps),true,true):
      ()=>update(M.potential(state,key),true,true);
     bindPathHoldStep(minus,()=>step(-1),commit,api);
     bindPathHoldStep(plus,()=>step(1),commit,api);
     stepper.append(minus,field,plus);group.append(title,stepper);
     return group;
    };
    controls.append(
     pointField(root.PandoraUILocale?.text('exactPoints',api.lang)||tr(api,'Вложено','Spent'),
      'branchPointHelp','Очки умений, распределяемые при развитии персонажа.',
      'Skill points allocated as the character develops.',numeric),
     pointField(root.PandoraUILocale?.text('greenMastery',api.lang)||tr(api,'Мастерство','Mastery'),
      'greenMasteryHelp','Растёт при использовании умений этой ветки, а также соответствующих типов атак или оружия.',
      'Increases when using this branch’s skills or its corresponding attack or weapon types.',input,true)
    );
    // The owner edits captions, not the source-backed branch limit or
    // starting points. Reuse existing bilingual D1 keys when available.
    const baseline=base>0?make('span',{class:'path-innate-baseline'},[
     authored(api,'innateBaselineLabel','Начально (оч.):',
      'Initially (pts):','span','path-innate-copy'),
     make('span',{class:'path-innate-value',text:' '+String(base)})]):null;
    if(baseline)bindPathCopy(api,baseline,'innateBaselineAria',
     'Начальная прокачка класса:','Starting branch points:','aria-label',' '+String(base));
    const limitCaption=make('span',{class:'path-track-limit-value'},[
     authored(api,'pathLimitPoints','Лимит (оч.):',
      'Limit (pts):','span','path-limit-copy'),
     make('span',{class:'path-limit-number',text:' '+String(cap)})
    ]);
    // Focusable owner captions must not live inside an aria-hidden subtree.
    const legend=make('div',{class:'path-track-legend',
     'aria-hidden':api.canEdit?null:'true'},[
     make('span',{text:'0'}),
     make('span',{class:'path-track-limit'},[limitCaption,...(baseline?[baseline]:[])]),
     make('span',{text:String(visualMax)})
    ]);
    editor.append(track,legend);
    if(unlockDetails)editor.append(unlockDetails);
    editor.append(controls);
    if(!available){
     const copy=!api.allocationReady?
      ['pathPointsLoading','Загружаются таблицы очков и лимитов класса.','Loading class point and limit tables…']:
      cap===0?
      ['pathBranchCapZero','Для этой профессии ветка заблокирована (лимит 0).','This class cannot train this branch (limit 0).']:
      ['pathPointsUnavailable','Недостаточно доступных очков.','Not enough available points.'];
     editor.append(authored(api,...copy));
    }
    if(points>0&&cap===0)editor.append(authored(api,'pathPointsPreserved',
     'Ветка недоступна для текущей профессии. Прежние вложения сохранены и могут быть возвращены.',
     'Branch unavailable to this class. Old allocations are preserved and can be refunded.',
     'p','budget-excess'));
    wrap.append(editor);
   }
   // Race passives belong in Origin and need no extra reminder on this screen.
  }
  target.append(wrap);
 }
}
function viewSkills(target,details,api){
 const scrollPage=target.closest?.('#pathSkillsPage')||null;
 const previousScroll=(scrollPage||target.querySelector?.('.path-skill-grid'))?.scrollTop||0;
 target.replaceChildren();details.replaceChildren();details.hidden=true;
 if(!api.catalogReady){
  target.append(authored(api,'skillCatalogLoading','Каталог умений загружается.','Loading skill catalog…'));return
 }
 const skillIndex=indexSkills(api.skillCatalog);
 const effective=effectiveSkillCatalog(api.skillCatalog,api);
 const ordered=effective.skills.filter(skill=>futureSkillReachable(skill,api,skillIndex)&&
  matchesSkillSearch(typeof api.skillSearchText==='function'?
   api.skillSearchText(skill):String(skill.name||'')+' '+String(skill.id??''),api.query))
  .map(skill=>({skill,gate:readiness(skill,api,new Set(),skillIndex)})).filter(({gate})=>
   api.filter==='all'||(api.filter==='known'?gate.learned:!gate.learned));
 // Stable order for browsing matches. Pinning the inspected skill changes
 // card placement only, never what "previous/next in results" means.
 ordered.sort((a,b)=>Number(b.gate.learned)-Number(a.gate.learned)||
  String(a.skill.name||'').localeCompare(String(b.skill.name||''),'ru'));
 const rawSelectedId=api.selectedSkill?.id==null?'':String(api.selectedSkill.id);
 const selectedId=effective.aliases.get(rawSelectedId)||rawSelectedId;
 const rows=[...ordered];
 rows.sort((a,b)=>Number(String(b.skill.id)===selectedId)-
  Number(String(a.skill.id)===selectedId));
 // Runtime count is never submitted to owner D1 copy.
  const countForm=api.lang==='en'?(rows.length===1?'one':'many'):
   new Intl.PluralRules('ru').select(rows.length);
  const countCopy=countForm==='one'?['skillCountOne','умение','skill']:
   countForm==='few'?['skillCountFew','умения','skills']:
   ['skillCountMany','умений','skills'];
  target.append(make('p',{class:'path-skill-count'},[
   make('span',{class:'path-skill-count-value',text:String(rows.length)+' '}),
   authored(api,...countCopy,'span','path-skill-count-caption')
  ]));
 const grid=make('div',{class:'path-skill-grid'});
 for(const {skill,gate}of rows.slice(0,api.shown||24)){
  const item=make('button',{type:'button',class:'path-skill-card'+(gate.learned?' learned':' locked')+
    (selectedId===String(skill.id)?' active':''),
   'data-skill-id':String(skill.id),
   'aria-current':String(skill.id)===selectedId?'true':'false',
   onclick:()=>api.onInspect(skill)});
  const skillAriaPrefix=(skill.name||tr(api,'Умение без названия','Unnamed skill'))+' · ';
  if(gate.learned)bindPathCopy(api,item,'skillCardAvailableAria','доступно','available',
   'aria-label','',skillAriaPrefix);
  else bindPathCopy(api,item,'skillCardUnavailableAria','недоступно','unavailable',
   'aria-label','',skillAriaPrefix);
  const src=api.icon(skill.branch,skill);
  if(src){const img=make('img',{src,alt:''});img.onerror=()=>img.replaceWith(make('span',{text:'✦'}));item.append(img)}
  else item.append(make('span',{text:'✦'}));
  item.append(make('span',{text:skill.name||tr(api,'Умение без названия','Unnamed skill')}));
  grid.append(item);api.hover(item,skill);
 }
 target.append(grid);
 // Preserve scroll while editing the same skill, but reveal a newly
 // selected skill at the top instead of leaving it outside the scroller.
 const changedSelection=target.dataset.selectedSkillId!==selectedId;
 target.dataset.selectedSkillId=selectedId;
 if(rows.length>(api.shown||24)){
  const ru='Показать ещё',en='Show more',key='skillShowMore';
  const title=api.copyLabel?.(key,ru,en)||tr(api,ru,en);
  const caption=make('span',{class:'path-more-copy',text:title});
  const remain=make('span',{class:'path-more-count',text:' ('+
   (rows.length-(api.shown||24))+')'});
  const showMore=make('button',{type:'button',class:'path-show-more',
   onclick:event=>{
    // Never load more game records when an owner finishes editing a caption.
    if(event?.target?.closest?.('.wiki-inline-input'))return;
    api.onMoreSkills();
   }},[caption,remain]);
  if(api.canEdit&&typeof api.editLabel==='function'){
   api.editLabel(caption,key,ru,en);
   api.guardAction?.(showMore,caption);
   // F2 belongs to the focused native button; the nested caption is not
   // a separate tab stop. Forward just the owner edit shortcut to the same
   // direct-caption editor and cancel any pending click via onStarted.
   showMore.addEventListener('keydown',event=>{
    if(event.target!==showMore||event.key!=='F2')return;
    event.preventDefault();event.stopPropagation();
    caption.dispatchEvent(new KeyboardEvent('keydown',{
     key:'F2',bubbles:true,cancelable:true
    }));
   });
   target.append(showMore);
  }else target.append(showMore);
 }
 if(!rows.length)target.append(authored(api,'skillSearchEmpty',
  'По этим параметрам навыки не найдены.','No skills match these filters.'));
 const selected=api.selectedSkill?rows.find(row=>String(row.skill.id)===selectedId):null;
 if(selected){details.hidden=false;
  const skill=selected.skill,gate=selected.gate;
  details.append(make('h3',{text:skill.name||tr(api,'Умение без названия','Unnamed skill')}));
  const listIndex=ordered.findIndex(row=>String(row.skill.id)===selectedId);
  if(listIndex>=0&&ordered.length>1&&typeof api.onInspect==='function'){
   const listNav=make('nav',{class:'path-skill-list-nav',
    'aria-label':tr(api,'Навигация по найденным умениям','Browse matching skills')});
   bindPathCopy(api,listNav,'skillBrowseAria','Навигация по найденным умениям',
    'Browse matching skills','aria-label');
   const move=(delta,icon,ru,en)=>{
    const next=ordered[listIndex+delta]?.skill;
    const label=tr(api,ru,en)+(next?' '+next.name:'');
    const button=make('button',{type:'button',class:'path-skill-list-step',
      'data-skill-list-direction':delta<0?'previous':'next',
      'aria-label':label,title:next?.name||null,
      disabled:!next,text:icon,
      onclick:()=>{if(next)api.onInspect(next,{pagerDirection:delta<0?'previous':'next'})}});
     // Skill names are current catalog data, not owner-edited descriptions.
     const suffix=next?' '+next.name:'';
     return delta<0?bindPathCopy(api,button,'skillListPreviousAria','Предыдущее в списке:',
      'Previous in list:','aria-label',suffix):
      bindPathCopy(api,button,'skillListNextAria','Следующее в списке:',
       'Next in list:','aria-label',suffix);
   };
   // Only the connecting word is authored copy; selected index and total
   // remain immutable live search results. Keep the exact RU/EN visual
   // defaults ('из' and '/') while enabling direct owner D1/CAS on the span.
   const pager=make('span',{class:'path-skill-list-position'},[
    make('span',{class:'path-skill-list-current',text:String(listIndex+1)}),
    make('span',{text:' '}),
    authored(api,'skillPagerSeparator','из','/','span','path-skill-pager-separator'),
    make('span',{class:'path-skill-list-total',text:' '+String(ordered.length)})
   ]);
   listNav.append(move(-1,'←','Предыдущее в списке:','Previous in list:'),
    pager,move(1,'→','Следующее в списке:','Next in list:'));
   details.append(listNav);
  }
  details.append(skill.desc?make('p',{text:skill.desc}):
    authored(api,'skillDescriptionUnavailable','Описание умения отсутствует.',
     'Skill description unavailable.'),
   gate.learned?
    authored(api,'skillReady','✓ Условия выполнены','✓ Requirements met',
     'p','path-skill-yes'):
    (()=>{// No gameplay string enters the D1 editor: only authorial spans do.
     const line=make('p',{class:'path-skill-no'});
     line.append(make('span',{class:'path-skill-lock-symbol',text:'🔒 '}));
     for(const [i,parts] of gate.problemParts.entries()){
      if(i)line.append(make('span',{class:'path-skill-reason-separator',text:' · '}));
      for(const part of parts)line.append(part.key?
       authored(api,part.key,part.ru,part.en,'span','path-skill-reason-copy'):
       make('span',{class:'path-skill-reason-source',text:part.text}));
     }
     return line;
    })());
  const stats=make('dl',{class:'path-skill-metadata'});
  const field=(key,ru,en,value,valueCopy=null)=>{
   if(value===null||value===undefined||value==='')return;
   const label=authored(api,key,ru,en,'dt','path-skill-meta-label');
   const dd=make('dd',{text:String(value)});
   if(valueCopy)bindPathCopy(api,dd,...valueCopy);
   stats.append(label,dd);
  };
  // A verified zero means no character-level threshold, not an unknown one.
  // Branch thresholds remain visible separately below.
  if(skill.charLevel!==0&&skill.charLevel!==undefined&&skill.charLevel!==null)
   field('skillCharacterLevel','Уровень персонажа','Character level',skill.charLevel);
  field('skillMana','Мана / ОМ','Mana / MP',skill.mana);
  field('skillCast','Подготовка','Cast time',skill.cast);
  field('skillCooldown','Перезарядка','Cooldown',skill.cooldown);
  field('skillRange','Дальность','Range',
   skill.rangeFromWeapon?tr(api,'Зависит от оружия','Depends on weapon'):skill.range,
   skill.rangeFromWeapon?['skillWeaponRange','Зависит от оружия','Depends on weapon']:null);
  field('skillElement','Стихия','Element',elementLabel(skill.element,api));
  if(skill.powerStat!==undefined&&skill.powerStat!==null&&skill.powerStat!=='')
   field('skillAttribute','Характеристика','Attribute',
    typeof api.attributeLabel==='function'?api.attributeLabel(skill.powerStat):
     tr(api,'Неизвестная характеристика','Unknown attribute'));
   details.append(stats);
  const nextVersion=effective.upgrades.get(String(skill.id));
  const previousVersion=skill.prereq==null?null:
   skillIndex.get(String(skill.prereq));
  const isUpgrade=Number(skill.charLevel)===50&&
   previousVersion?.name===skill.name&&
   previousVersion?.branch===skill.branch;
  if(nextVersion||isUpgrade){
   const oldSkill=isUpgrade?previousVersion:skill;
   const newSkill=isUpgrade?skill:nextVersion;
   const oldCast=Number(oldSkill?.cast),newCast=Number(newSkill?.cast);
   const hasTiming=Number.isFinite(oldCast)&&Number.isFinite(newCast)&&
    oldCast!==newCast;
   // Verified levels and cast values are separate immutable nodes.
    const before=isUpgrade?
     ['skillUpgradeCurrentBefore','Улучшенная версия с ','Improved version from level ']:
     ['skillUpgradeFutureBefore','С ','An improved version becomes available from level '];
    const after=isUpgrade?
     ['skillUpgradeCurrentAfter','-го уровня для подходящей профессии.',' for an eligible class.']:
     ['skillUpgradeFutureAfter','-го уровня для подходящей профессии доступна улучшенная версия.',' for an eligible class.'];
    const note=make('p',{class:'path-skill-version-note'},[
     authored(api,...before,'span','path-version-copy'),
     make('span',{class:'path-version-level',text:'50'}),
     authored(api,...after,'span','path-version-copy')
    ]);
    if(hasTiming)note.append(
     authored(api,'skillUpgradeCastBefore',' Подготовка: ',' Cast time: ','span','path-version-copy'),
     make('span',{class:'path-version-timing',text:String(oldCast)+' → '+String(newCast)}),
     authored(api,'skillUpgradeCastAfter',' с.',' s.','span','path-version-copy')
    );
    details.append(note);
  }
  const requirements=Array.isArray(skill.reqs)?skill.reqs:[];
  if(requirements.length){
   const reqList=make('div',{class:'path-skill-prereqs'});
   reqList.append(authored(api,'skillRequirementsHeading','Требования по веткам','Branch requirements','strong','path-skill-requirements-title'));
   for(const req of requirements){
    if(!req||!req.branch)continue;
    if(req.branch==='martial'&&skill.branchRaw==='MELEE'){
     const cap=M.meleeGroupCap(api.branchCaps);
     const available=M.MELEE.reduce((sum,key)=>sum+
      M.branchPotential(api.state,key,api.innate,api.branchCaps),0);
     const mastered=M.meleeGroupTrained(api.state,api.innate,api.branchCaps);
     reqList.append(requirementRow(api,api.branchName('melee'),[
      ['pathReqThreshold','порог','threshold',req.amount],
      ['pathReqClassCap','предел','class cap',cap],
      ['pathReqAllocated','изучено','allocated',available],
      ['pathReqTrained','освоено','trained',mastered]
     ]));
     continue;
    }
    const base=M.branchBase(api.innate,req.branch);
    const value=M.branchPotential(api.state,req.branch,api.innate,api.branchCaps);
    const green=M.branchMastery(api.state,req.branch,api.innate,api.branchCaps);
    reqList.append(requirementRow(api,api.branchName(req.branch),[
      ['pathReqThreshold','порог','threshold',req.amount],
      ['pathReqInnate','старт','innate',base],
      ['pathReqPotential','доступно','potential',value],
      ['pathReqTrained','освоено','trained',green]
     ]));
   }
   details.append(reqList);
  }
  // Preserve the existing separately editable RU/EN previous-skill
  // caption and source name. Make the existing value keyboard-navigable,
  // instead of adding a second previous-skill card or duplicate label.
  const classCanOpen=allowedForJob;
  const navigate=related=>{
   if(typeof api.onNavigateSkill==='function')api.onNavigateSkill(related);
   else if(typeof api.onInspect==='function')api.onInspect(related);
  };
  if(skill.prereq){
   const before=skillIndex.get(String(skill.prereq));
   const title=authored(api,'skillPreviousLabel','Предыдущее умение',
    'Previous skill','span','path-skill-previous-label');
   const canNavigate=before?.name&&classCanOpen(before,api.job);
   const current=before?.name?
    make(canNavigate?'button':'span',{class:'path-skill-previous-value',text:before.name,
     ...(canNavigate?{'type':'button',
      'data-related-skill-id':String(before.id),
      'aria-label':tr(api,'Предыдущее умение: ','Previous skill: ')+before.name,
      onclick:()=>navigate(before)}:{})}):
    authored(api,'skillPrerequisiteMissing','Умение отсутствует в каталоге',
     'Skill not in catalog','span','path-skill-previous-value');
    if(canNavigate)bindPathCopy(api,current,'skillPreviousAria','Предыдущее умение:',
     'Previous skill:','aria-label',' '+before.name);
   const row=make('p',{class:'path-skill-prereqs path-skill-previous-row'});
   row.append(title,make('span',{class:'path-skill-previous-separator',text:': '}),current);
   details.append(row);
  }
  const successors=api.skillCatalog.filter(row=>
   row?.prereq!=null&&String(row.prereq)===String(skill.id)&&
   classCanOpen(row,api.job));
  if(successors.length){
   const lineage=make('nav',{class:'path-skill-lineage',
    'aria-label':tr(api,'Продолжение умения','Skill upgrades')});
   bindPathCopy(api,lineage,'skillLineageAria','Продолжение умения',
    'Skill upgrades','aria-label');
   for(const related of successors){
    const label=related.name||tr(api,'Умение без названия','Unnamed skill');
    const button=make('button',{type:'button',
     class:'path-skill-lineage-link',
     'data-related-skill-id':String(related.id),
     'aria-label':tr(api,'Следующее умение: ','Next skill: ')+label,
     onclick:()=>navigate(related)});
    bindPathCopy(api,button,'skillNextAria','Следующее умение:',
     'Next skill:','aria-label',' '+label);
    // The published skill name comes from the catalog. Only the short
    // "Next" action caption belongs to the D1 author editor.
    const nextCaption=authored(api,'skillNextLink','Следующее →',
     'Next →','span','path-skill-lineage-caption');
    button.append(nextCaption,make('span',{
     class:'path-skill-lineage-name',text:' '+label}));
    if(api.canEdit)api.guardAction?.(button,nextCaption);
    lineage.append(button);
   }
   details.append(lineage);
  }
  // Raw effect codes remain in the encyclopedia, not the quick skill card.
  if(typeof api.skillWiki==='function')details.append(api.skillWiki(skill));
 }
 // Restore only after details and the Show more action have their final
 // height. Restoring a page before its details exist clamps scrollTop to 0.
 (scrollPage||grid).scrollTop=changedSelection?0:previousScroll;
}
root.PandoraHeroPath=Object.freeze({viewGrowth,viewSkills,readiness,skillCountLabel,effectiveSkillCatalog,futureSkillReachable});
})(typeof window==='undefined'?globalThis:window);
