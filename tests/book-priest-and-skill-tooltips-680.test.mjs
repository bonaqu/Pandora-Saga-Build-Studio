import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const engine=read('pandora-os-character-calculator.js'),
 book=read('pandora-studio-hero-book.js'),app=read('pandora-studio-app.js');
const host={};Function('window',engine)(host);
const C=host.PandoraOSCalculator,skills=JSON.parse(read('data/os/skills.json'));
const cast=(spi,blessing,hymn,catalog=skills)=>C.priestCastPreviews({
 spi,blessing,hymn,skills:catalog});

test('current OS and Remaked floors update priest per-cast values independently of activation',()=>{
 const r=cast(134,90,30);
 assert.equal(r.gratia,22);
 assert.equal(r.lapisMedio,12);
 assert.equal(r.encouragement,9);
 assert.equal(r.groupBarrier,-28);
 assert.equal(r.holyWeapon,10);
 assert.equal(r.minstrel,24);
 assert.equal(r.sage,16);
 const changed=cast(105,61,12);
 assert.equal(changed.encouragement,6);
 assert.equal(changed.gratia,18);
 assert.equal(changed.lapisMedio,10);
 assert.equal(changed.groupBarrier,-22);
 assert.equal(cast(-1,90,30).gratia,null);
});
test('source mismatch is fail-closed for each priest numeric line',()=>{
 const forged=structuredClone(skills);
 forged['320012001'].funcs.find(f=>f.ep==='EP_STRENGTH_CONST').fv1[2]=99;
 forged['320007001'].funcs.find(f=>f.ep==='EP_ATTACKINTERVAL_SCALE').fv1[1]=1;
 const r=cast(134,90,30,forged);
 assert.equal(r.encouragement,null);
 assert.equal(r.gratia,null);
 assert.equal(r.lapisMedio,12);
});
test('Book lists all supported ally numeric summaries and distinct priest stat bonuses',()=>{
 assert.match(book,/Одновременно действует только одно умение/);
 assert.match(book,/priestValues=modifiers\?\.priestCast\|\|\{\}/);
 assert.match(book,/СИЛ \+/);
 assert.match(book,/ПРВ \+/);
 assert.match(book,/ИНТ \+/);
 assert.match(book,/320002001:restKnown/);
 assert.match(book,/const inspirationKnown=/);
 assert.match(book,/alliedInspirationPreview\?\.\(/);
 assert.equal(C.alliedInspirationPreview({skillCatalog:skills})?.castTimePercent,50);
 const wrongScope=structuredClone(skills);
 wrongScope[320006001].skillType='ENEMY';
 assert.equal(C.alliedInspirationPreview({skillCatalog:wrongScope}),null,
  'Book numeric helper accepts only the confirmed allied source');
 assert.match(book,/const inspirationKnown=Number\.isSafeInteger/);
 assert.match(book,/alliedNaturalRecoveryPreview\?\.\(\{\s*skillCatalog:gameTerms\.skills,classCatalog:gameTerms\.classes\|\|\{\},\s*casterLevel:allyValue\('allyNaturalLevel',45\)/);
 assert.doesNotMatch(book,/const naturalKnown=osVector\(330005001/,
  'Natural summary reuses the strict supported-FV helper instead of a second literal coefficient gate');
 assert.match(book,/Модель изменения времени применения умений/);
 assert.match(book,/naturalRecovery\.mpPerPulse/);
 assert.match(book,/Уровень союзника/);
 // Despair now uses its complete model proof. Its live summary and source
 // drift are covered by browser-hero-book-live-recalc and the 971 model suite.
 assert.doesNotMatch(book,/базовый коэффициент \+40%/);
 assert.doesNotMatch(book,/с Чарами усиления, модель/);
 assert.doesNotMatch(book,/text:'≈ '\+entry\.amount/);
 assert.match(book,/priestValues\.holyEnhanced/);
});
test('Path rich tooltip has one reusable source for Buffs, Effects and triggered items',()=>{
 assert.match(app,/window\.PandoraSkillPreview=Object\.freeze\(\{/);
 assert.match(app,/skillHover\(node,localized\)/);
 assert.match(app,/button.addEventListener\('pointermove',event=>\{/);
 assert.match(app,/entry\.reqs/);
 assert.match(app,/path-skill-hover-tooltip/);
 assert.match(book,/root\.PandoraSkillPreview\?\.attach\(label,id\)/);
 assert.match(book,/root\.PandoraSkillPreview\?\.attach\(badge,skill\.id\)/);
 assert.match(book,/root\.PandoraSkillPreview\?\.attach\(sourceName,skill\.id\)/);
 assert.match(book,/sourceText\('label',displayName,\{for:checkbox\.id\}\):info/);
 assert.match(app,/const id=combatSkillCatalog\.supportSkillIds\[kind\],ability=skillMap\[String\(id\)\]/,
  'Both wind cards keep the canonical source ID even when the record is missing');
 assert.match(app,/if\(type==='skill'&&typeof window!=='undefined'\)/);
 assert.match(app,/window\.PandoraSkillPreview\?\.attach\(link,displayId\)/);
});
