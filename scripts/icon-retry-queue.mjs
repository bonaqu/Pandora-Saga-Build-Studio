// Stable, bounded recovery queue for original icons after an approved catalog update.
// Never substitute artwork, retry transient non-404 failures as normal, and prioritize
// never-before-tested icons over old 404s. Rotate old 404 batches by the Actions run ID
// so later catalog releases can discover originals that appeared after an earlier 404.
const identity=row=>row.kind+'/'+row.stem;
export function prioritizeIconRetries(pending,known404,priority,seed=0){
 if(!Array.isArray(pending)||!(known404 instanceof Set)||
  typeof priority!=='function')throw TypeError('Invalid original-icon recovery queue');
 const fresh=[],byPriority=new Map();
 for(const row of pending){
  if(!known404.has(identity(row))){fresh.push(row);continue}
  const group=priority(row);
  if(!Number.isSafeInteger(group)||group<0)
   throw TypeError('Invalid original-icon retry priority');
  if(!byPriority.has(group))byPriority.set(group,[]);
  byPriority.get(group).push(row);
 }
 const offset=Number.isSafeInteger(seed)&&seed>=0?seed:0;
 const known=[];
 for(const bucket of [...byPriority.keys()].sort((a,b)=>a-b)){
  const group=byPriority.get(bucket);
  // A different verified release schedules a different slice of the old
  // backlog. Local/manual replay without a run ID is stable and auditable.
  const shift=offset%group.length;
  known.push(...group.slice(shift),...group.slice(0,shift));
 }
 return [...fresh,...known];
}
