import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-os-character-calculator.js'))(env);
const C=env.PandoraOSCalculator;
const classes=JSON.parse(read('data/os/classes.json'));
const items=JSON.parse(read('data/os/items.json'));
const souls=JSON.parse(read('data/os/souls.json'));
const forth=JSON.parse(read('data/os/itemForth.json'));
const keys=['vit','str','agi','dex','spi','int'];
const zero=Object.fromEntries(keys.map(key=>[key,0]));
const race={vit:49,str:5,agi:40,dex:5,spi:53,int:71};
const options={classData:classes.CLERIC,raceData:race,jobData:zero,
 allocation:zero,level:45};
const item=(id,effects=[],AC=0)=>['item:'+id,
 {id,name:'Synthetic armor',slot:'body',AC,effects},0];

test('current numeric equipment/Forth magnitudes are integral; action-only null is not a stat',()=>{
 let scanned=0,actionNulls=0;
 for(const catalog of [items,souls,forth])
  for(const record of Object.values(catalog)){
   const arrays=catalog===forth?Object.values(record):
    [record.effects||[]];
   for(const effects of arrays)for(const effect of effects){
    // Consumables have legitimate action-only EP_* with a=null, such
    // as EP_RECOVERY_BURN; null means no numeric quantity to total.
    if(effect?.a===undefined)continue;
    if(effect.a===null){actionNulls++;continue;}
    assert.ok(Number.isSafeInteger(effect.a),effect.func+' invalid numeric source quantity');
    scanned++;
   }
  }
 assert.ok(scanned>2000,'inspect genuine current exported numeric effects');
 assert.ok(actionNulls>0,'retain action-only null magnitudes as distinct semantics');
 for(const record of Object.values(items))
  if(record.AC!==undefined&&record.AC!==null)
   assert.ok(Number.isSafeInteger(record.AC)&&record.AC>=0,
    'item armor uses integral nonnegative AC');
});

test('malformed large single source effect is skipped, valid independent effects remain',()=>{
 const bad=item(901901,[
  {func:'EP_MAXLIFE_CONST',a:1e308},
  {func:'EP_MAXLIFE_CONST',a:80},
  {func:'EP_FIRE_RESISTANCE_CONST',a:-3},
  {func:'EP_VITARITY_CONST',a:7}
 ]);
 const effect=C.gatherEffects([bad]);
 assert.equal(effect.health.hp,80);
 assert.equal(effect.bonuses.fire,-3);
 assert.equal(effect.flat.vit,7);
 assert.ok(effect.ignored.includes('EP_MAXLIFE_CONST'));
 assert.equal(effect.trace.length,3);
 const output=C.base({...options,records:[bad]});
 const expected=C.base({...options,records:[item(901901,bad[1].effects.slice(1))]});
 assert.equal(output.hp,expected.hp);
 assert.deepEqual(output.stats,expected.stats);
});

test('two individually safe equipment effects cannot overflow the aggregate',()=>{
 const effect=C.gatherEffects([item(901902,[
  {func:'EP_MAGIC_RESISTANCE_CONST',a:Number.MAX_SAFE_INTEGER},
  {func:'EP_MAGIC_RESISTANCE_CONST',a:1},
  {func:'EP_MAXLIFE_CONST',a:Number.MAX_SAFE_INTEGER},
  {func:'EP_MAXLIFE_CONST',a:100},
  {func:'EP_AGILITY_CONST',a:Number.MAX_SAFE_INTEGER},
  {func:'EP_AGILITY_CONST',a:10}
 ])]);
 assert.equal(effect.bonuses.magic,Number.MAX_SAFE_INTEGER);
 assert.equal(effect.health.hp,Number.MAX_SAFE_INTEGER);
 assert.equal(effect.flat.agi,Number.MAX_SAFE_INTEGER);
 assert.ok(effect.ignored.includes('EP_MAGIC_RESISTANCE_CONST'));
 assert.ok(effect.ignored.includes('EP_MAXLIFE_CONST'));
 assert.ok(effect.ignored.includes('EP_AGILITY_CONST'));
 assert.equal(effect.trace.length,3);
});

test('unsafe restored attributes fail closed before producing false derived combat values',()=>{
 const fresh=C.base(options);
 assert.deepEqual([fresh.hp,fresh.mp],[3145,1279]);
 for(const field of ['raceData','jobData']){
  const source=field==='raceData'?race:zero;
  for(const value of [1e308,Number.MAX_SAFE_INTEGER+1,-1e308]){
   const corrupted={...options,[field]:{...source,dex:value}};
   assert.equal(C.base(corrupted),null,field+' dex '+value);
  }
 }
 for(const value of [1e308,Number.MAX_SAFE_INTEGER+1]){
  assert.equal(C.base({...options,allocation:{dex:value}}),null);
  assert.equal(C.base({...options,supplementalFlat:{vit:value}})?.stats.vit,
   fresh.stats.vit,'unusable optional supplement must grant zero');
 }
 assert.equal(C.base({...options,records:[
  item(901903,[{func:'EP_STRENGTH_CONST',a:Number.MAX_SAFE_INTEGER}])
 ]}),null,'even a individually safe effect must not overflow combined STR');
});

test('HP and MP bonus calculation cannot return unsafe totals or percentages',()=>{
 const effects={health:{hp:5,mp:3},percent:{hp:[],mp:[]}};
 assert.equal(C.bonusFor('hp',3145,effects,{}).total,5);
 for(const bad of [1e308,Number.MAX_SAFE_INTEGER+1,Infinity,NaN]){
  const broken=structuredClone(effects);
  broken.health.hp=bad;
  assert.equal(C.bonusFor('hp',3145,broken,{}),null);
 }
 const huge={health:{hp:0,mp:0},
  percent:{hp:[{source:'bad',value:1e308}],mp:[]}};
 assert.equal(C.bonusFor('hp',3145,huge,{}),null);
 const near={health:{hp:Number.MAX_SAFE_INTEGER,mp:0},
  percent:{hp:[],mp:[]}};
 assert.equal(C.bonusFor('hp',3145,near,{}),null,
  'safe flat plus a real class base is no longer safe');
});

test('armor preview rejects unsafe sums without changing legitimate refinement',()=>{
 assert.equal(C.defensePreview({records:[item(901904,[],1e308)]}),null);
 assert.equal(C.defensePreview({records:[item(901905,[],-10)]}),null);
 assert.equal(C.defensePreview({records:[item(901906,[
  {func:'EP_ARMORCLASS_CONST',a:1e308}],10)]}),null);
 assert.equal(C.defensePreview({records:[item(901907,[
  {func:'EP_ARMORCLASS_SCALE',a:1e308}],10)]}),null);
 assert.equal(C.defensePreview({records:[
  item(901908,[],Number.MAX_SAFE_INTEGER),item(901909,[],1)
 ]}),null);
 const real=C.defensePreview({records:[
  ['item:12001',items[12001],0],['item:13001',items[13001],0]
 ]});
 assert.equal(real.known,11);
 assert.equal(real.armor,11);
 assert.equal(real.verified,false);
});
