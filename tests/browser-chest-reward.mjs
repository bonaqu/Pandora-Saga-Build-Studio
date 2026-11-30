import assert from 'node:assert/strict';

// Real Chromium: the user's level-15 scout chest, at desktop/mobile sizes and
// in both OS locales. Never needs production credentials or D1 writes.
export async function runChestRewardLayoutSmoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const openChest=async()=>{
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="chest"]').click();
  await page.locator('[data-wiki-record="51013"]').click();
  await page.locator('.wiki-level-reward').waitFor({state:'visible',timeout:20000});
 };
 const verify=async(locale)=>{
  const title=locale==='ru'?'Награда за достижение уровня':'Reward for reaching level';
  const level=locale==='ru'?'Уровень 15':'Level 15';
  const classText=locale==='ru'?'Класс: Следопыт':'Class: Scout';
  const card=page.locator('.wiki-level-reward');
  assert.equal(await card.locator('small').innerText(),title);
  assert.equal(await card.locator('strong').innerText(),level);
  assert.equal(await card.locator('.wiki-level-reward-class').innerText(),classText);
  const geo=await page.evaluate(()=>{
   const card=document.querySelector('.wiki-level-reward').getBoundingClientRect();
   const lv=document.querySelector('.wiki-level-reward-details strong').getBoundingClientRect();
   const chip=document.querySelector('.wiki-level-reward-class').getBoundingClientRect();
   return{cardWidth:card.width,left:card.left,right:card.right,
    levelBottom:lv.bottom,chipTop:chip.top,
    viewport:document.documentElement.clientWidth,
    overflow:Math.max(document.body.scrollWidth,document.documentElement.scrollWidth)-
     document.documentElement.clientWidth};
  });
  assert.ok(geo.cardWidth<=480+1,'Reward block is stretched: '+JSON.stringify(geo));
  assert.ok(geo.left>=-2&&geo.right<=geo.viewport+2,'Reward card exceeds viewport');
  assert.ok(geo.chipTop>=geo.levelBottom-2,
   'Class chip must be separate below level, not squeezed onto the same row');
  assert.ok(geo.overflow<=15,'Chest UI has horizontal overflow: '+JSON.stringify(geo));
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await openChest();
  await verify('ru');
  // Five individually guaranteed rewards preserve their actual OS roll
  // indices even when moved from groups into the compact assured grid.
  const guaranteedRolls=page.locator('.wiki-chest-assured-grid .wiki-chest-guaranteed-roll');
  assert.deepEqual((await guaranteedRolls.allInnerTexts()).sort(),
   ['Розыгрыш 1','Розыгрыш 2','Розыгрыш 3','Розыгрыш 4','Розыгрыш 5']);
  assert.ok(await page.locator('.wiki-chest-assured-grid .wiki-chest-reward').count()>1,
   'The real scout chest should display its 100%-listed rewards');
  // Synthetic two-reward view using real chest card DOM and production CSS:
  // auto-fit used to widen both to half the board. auto-fill must reserve
  // all eligible tracks, even when later track positions stay empty.
  const sparse=await page.evaluate(()=>{
   const real=document.querySelector('.wiki-chest-assured-grid');
   const cards=[...real.querySelectorAll('.wiki-chest-reward')].slice(0,2);
   const outer=document.createElement('div');
   outer.className='wiki-chest-board';
   outer.setAttribute('style','position:fixed;top:-10000px;left:0;width:1120px;visibility:hidden');
   const grid=document.createElement('div');
   grid.className='wiki-chest-assured-grid';
   for(const card of cards)grid.append(card.cloneNode(true));
   outer.append(grid);document.body.append(outer);
   const widths=[...grid.children].map(n=>n.getBoundingClientRect().width);
   const tracks=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
   const groupWidth=grid.getBoundingClientRect().width;
   outer.remove();
   return {widths,tracks,groupWidth};
  });
  assert.equal(sparse.widths.length,2);
  assert.ok(sparse.tracks>=4,'Sparse guaranteed rewards need reserved tracks: '+JSON.stringify(sparse));
  assert.ok(sparse.widths.every(w=>w>170&&w<320),
   'Sparse rewards must not stretch to fill the entire row: '+JSON.stringify(sparse));
  assert.ok(Math.abs(sparse.widths[0]-sparse.widths[1])<1.5);
  await page.setViewportSize({width:390,height:844});
  await verify('ru');
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="en"]').click();
  await openChest();
  await verify('en');
  assert.deepEqual((await page.locator('.wiki-chest-assured-grid .wiki-chest-guaranteed-roll')
   .allInnerTexts()).sort(),
   ['Roll 1','Roll 2','Roll 3','Roll 4','Roll 5']);
  // Source NPC chest 52002 includes real gold-only reward ranges (no item
  // ID). These must not become ghost item links or hidden "undefined" rows.
  const openNpcChest=async()=>{
   if(await page.locator('#dockClose').isVisible())
    await page.locator('#dockClose').click();
   await page.locator('#nav [data-tab="wiki"]').click();
   await page.locator('[data-wiki-chapter="chest"]').click();
   await page.locator('[data-wiki-record="52002"]').click();
   await page.locator('.wiki-chest-gold-reward').first()
    .waitFor({state:'visible',timeout:20000});
  };
  await openNpcChest();
  const sourceChances=await page.locator('.wiki-chest-reward .wiki-reward-percent').allInnerTexts();
  const values=sourceChances.map(value=>Number(value.replace(/[,%\s]/g,'')));
  assert.ok(values.every((value,i)=>i===0||value<=values[i-1]),
   'NPC chest rewards must be sorted by descending listed chance');
  assert.equal(await page.locator('.wiki-chest-gold-reward').first().innerText(),
   'Gold: 1,000–4,999');
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="ru"]').click();
  await openNpcChest();
  const ruGold=(await page.locator('.wiki-chest-gold-reward').first().innerText())
   .replace(/\s/g,' ');
  assert.equal(ruGold,'Золото: 1 000–4 999');
  const sourceItem=async itemId=>{
   await page.goto(base+'/#wiki/item/'+itemId,{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.locator('.wiki-page .wiki-source-flow').waitFor({state:'visible',timeout:30000});
  };
  // The grouped source rows must remain openable in ordinary Russian UI.
  await page.goto(base+'/#wiki/chest/51036',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const ruBelt=page.locator('.wiki-chest-board .wiki-chest-reward[data-reward-item="21001"]:visible');
  assert.equal(await ruBelt.count(),1);
  const ruToggle=ruBelt.locator('.wiki-chest-socket-toggle');
  assert.equal(await ruToggle.innerText(),'Показать варианты');
  await ruToggle.click();
  assert.equal(await ruBelt.count(),3);
  assert.equal(await ruBelt.first().locator('.wiki-chest-socket-toggle').getAttribute('aria-expanded'),'true');
  await ruBelt.first().locator('.wiki-chest-socket-toggle').click();
  assert.equal(await ruBelt.count(),1);
  // One big chest has 140 source rows but only 82 collapsed cards.
  const sourceCardCount=page.locator('.wiki-chest-visible-cards');
  const allSocketGroups=page.locator('.wiki-chest-socket-bulk');
  assert.match(await sourceCardCount.innerText(),/Карточек на экране: 82/);
  assert.equal(await allSocketGroups.innerText(),'Развернуть все группы');
  assert.equal(await allSocketGroups.getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward:visible').count(),82);
  await allSocketGroups.click();
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward:visible').count(),140);
  assert.equal(await allSocketGroups.getAttribute('aria-expanded'),'true');
  assert.equal(await allSocketGroups.innerText(),'Свернуть все группы');
  assert.equal(await sourceCardCount.isVisible(),false);
  await allSocketGroups.click();
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward:visible').count(),82);
  assert.match(await sourceCardCount.innerText(),/Карточек на экране: 82/);
  await sourceItem(13041);
  const leggings=page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/51016/"]')});
  assert.equal(await leggings.count(),1);
  assert.match(await leggings.innerText(),/\+3/);
  assert.match(await leggings.innerText(),/Слотов душ: 2/);
  assert.match(await leggings.innerText(),/Шанс внутри группы: 100%/);
  await sourceItem(21001);
  const belt=page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/51036/"]')});
  assert.equal(await belt.count(),3);
  assert.deepEqual((await belt.allInnerTexts()).map(s=>
   Number(s.match(/Слотов душ: (\d+)/)?.[1])).sort(),[1,2,3]);
  // Chest 80106 lists four independently priced source quantities for
  // the same crystal piece. Verify real rendered reward variants.
  await sourceItem(80107);
  const crystals=page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/80106/"]')});
  assert.equal(await crystals.count(),4);
  assert.deepEqual((await crystals.allInnerTexts()).map(s=>
   Number(s.match(/×(\d+)/)?.[1])).sort((a,b)=>a-b),[3,5,10,20]);
  // Explicit quantity variants: filter four rows without changing odds.
  await page.goto(base+'/#wiki/chest/80106',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const quantityPickerRu=page.locator('.wiki-chest-quantity-select');
  await quantityPickerRu.waitFor({state:'visible',timeout:30000});
  assert.deepEqual(await quantityPickerRu.locator('option').evaluateAll(nodes=>
   nodes.map(node=>node.value)),['all','3','5','10','20']);
  const quantityCards=page.locator('.wiki-chest-board .wiki-chest-reward:not([hidden])');
  assert.equal(await quantityCards.count(),4);
  await quantityPickerRu.selectOption('10');
  assert.equal(await quantityCards.count(),1);
  assert.equal(await quantityCards.first().getAttribute('data-reward-quantity'),'10');
  await quantityPickerRu.selectOption('3');
  assert.equal(await quantityCards.count(),1);
  assert.equal(await quantityCards.first().getAttribute('data-reward-quantity'),'3');
  await page.locator('.wiki-chest-filter-reset').click();
  assert.equal(await quantityCards.count(),4);
  await sourceItem(21001);
  const twoRolls=page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/51004/"]')});
  assert.equal(await twoRolls.count(),1);
  assert.match(await twoRolls.innerText(),/Розыгрыш 2/);
  // The item details are a modal workbench: its heading legitimately
  // intercepts clicks on the page header until the user closes it.
  // Exercise the real close -> locale -> reopen workflow, not a force click.
  await page.locator('#dockClose').click();
  await page.locator('.detail.is-open').waitFor({state:'hidden',timeout:10000});
  await page.locator('#locale [data-locale="en"]').click();
  await page.locator('#locale [data-locale="en"][aria-pressed="true"]')
   .waitFor({state:'visible',timeout:10000});
  await sourceItem(13041);
  const english=page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/51016/"]')});
  assert.match(await english.innerText(),/Soul slots: 2/);
  assert.match(await english.innerText(),/Chance within group: 100%/);
  await sourceItem(21001);
  const englishRoll=page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/51004/"]')});
  assert.match(await englishRoll.innerText(),/Roll 2/);
  await page.goto(base+'/#wiki/chest/51004',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const availableRolls=await page.locator('.wiki-chest-group-name').allInnerTexts();
  assert.ok(availableRolls.some(value=>/Options · group 3/.test(value)),
   'Player chest card must show the exact third source roll number');

  // English quantity labels and values follow the same source parameters.
  await page.goto(base+'/#wiki/chest/80106',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const englishQuantity=page.locator('.wiki-chest-quantity-filter');
  await englishQuantity.waitFor({state:'visible',timeout:30000});
  assert.match(await englishQuantity.innerText(),/Reward quantity/);
  await englishQuantity.locator('select').selectOption('20');
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward:not([hidden])').count(),1);
  await page.locator('.wiki-chest-filter-reset').click();
  // 51036 has independent source Soul 1/2/3 variants in the same roll.
  await page.goto(base+'/#wiki/chest/51036',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(await page.locator('.wiki-chest-variant-soul').count(),0);
  const rows=page.locator('.wiki-chest-board .wiki-chest-reward');
  assert.equal(await rows.count(),140);
  const groupedBelt=page.locator('.wiki-chest-board .wiki-chest-reward[data-reward-item="21001"]:visible');
  assert.equal(await groupedBelt.count(),1);
  const socketSummary=groupedBelt.locator('.wiki-chest-socket-summary');
  assert.match(await socketSummary.innerText(),/Soul slots: 1–3/);
  assert.match(await socketSummary.innerText(),/1 slot — 0.45%/);
  assert.match(await socketSummary.innerText(),/2 slots — 0.46%/);
  assert.match(await socketSummary.innerText(),/3 slots — 0.35%/);
  assert.match(await page.locator('.wiki-chest-visible-cards').innerText(),/Cards shown: 82/);
  assert.equal(await page.locator('.wiki-chest-socket-bulk').innerText(),'Expand all groups');
  const expand=socketSummary.locator('.wiki-chest-socket-toggle');
  assert.equal(await expand.innerText(),'Show variants');
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  await expand.click();
  const expandedBelt=page.locator('.wiki-chest-board .wiki-chest-reward[data-reward-item="21001"]:visible');
  assert.equal(await expandedBelt.count(),3);
  const actual=await expandedBelt.evaluateAll(nodes=>nodes.map(node=>({
   position:node.dataset.sourcePosition,slots:node.dataset.rewardSoul,
   chance:node.querySelector('.wiki-reward-percent')?.textContent?.trim()
  })).sort((a,b)=>a.slots.localeCompare(b.slots)));
  assert.deepEqual(actual,[
   {position:'1:13',slots:'1',chance:'0.45%'},
   {position:'1:14',slots:'2',chance:'0.46%'},
   {position:'1:15',slots:'3',chance:'0.35%'}
  ]);
  assert.equal(await expandedBelt.first().locator('.wiki-chest-socket-toggle').innerText(),'Collapse variants');
  await expandedBelt.first().locator('.wiki-chest-socket-toggle').click();
  assert.equal(await groupedBelt.count(),1);
  await page.locator('.wiki-chest-socket-bulk').click();
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward:visible').count(),140);
  assert.equal(await page.locator('.wiki-chest-socket-bulk').innerText(),'Collapse all groups');
  await page.locator('.wiki-chest-socket-bulk').click();
  assert.equal(await page.locator('.wiki-chest-board .wiki-chest-reward:visible').count(),82);
  assert.match(await page.locator('.wiki-chest-visible-cards').innerText(),/Cards shown: 82/);
  await page.locator('.wiki-chest-filter-type').selectOption('equipment');
  assert.equal(await groupedBelt.count(),1);
  // 51016 includes a different exact source variant with +3.
  await page.goto(base+'/#wiki/chest/51016',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  // A level-up reward box keeps its original compact UI, not category
  // selectors. The confirmed +3 stays visible on its source reward card.
  await page.locator('.wiki-chest-reward[data-reward-plus="3"]')
   .first().waitFor({state:'visible',timeout:30000});
  assert.ok((await page.locator('.wiki-chest-reward[data-reward-plus="3"]')
   .first().innerText()).includes('+3'));
  assert.equal(await page.locator('.wiki-chest-variant-plus').count(),0,
   'Level-up reward boxes intentionally do not show ordinary chest filters');

  // Navigate FROM an exact item acquisition row, not directly by chest URL.
  // Three belt entries point to the same chest and item ID but have distinct
  // source Soul metadata. Normal in-page click must focus only the chosen row.
  await sourceItem(21001);
  const targetSource=page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/51036/"]')})
   .filter({hasText:'Soul slots: 2'});
  assert.equal(await targetSource.count(),1);
  await targetSource.locator('a[href^="#wiki/chest/51036/"]').click();
  assert.equal(await page.locator('.wiki-chest-variant-soul').count(),0,
   'An exact source link does not bring back the removed facet');
  assert.match(new URL(page.url()).hash,/^#wiki\/chest\/51036\/21001$/);
  const focusedCards=page.locator('.wiki-chest-board .wiki-chest-reward:not([hidden])');
  assert.equal(await focusedCards.count(),1,
   'Only the actual belt row with Soul 2 should remain visible');
  assert.ok(await focusedCards.first().evaluate(node=>
   node.dataset.rewardItem==='21001'&&node.dataset.rewardSoul==='2'));
  assert.match(await page.locator('.wiki-chest-source-focus').innerText(),
   /From item card:/);
  const reset=page.locator('.wiki-chest-filter-reset');
  await reset.click();
  assert.equal(await page.locator('.wiki-chest-variant-soul').count(),0);
  assert.equal(await page.locator('.wiki-chest-reward[data-reward-item="21001"]:visible').count(),1,
   'After clearing source focus the three original belts collapse again');
  assert.equal(await focusedCards.count(),140);
  assert.equal(await reset.isVisible(),false);
  assert.equal(await page.locator('.wiki-chest-source-focus').isVisible(),false);

  // Same item + identical Soul/refine metadata may have DIFFERENT source
  // quantities and listed chances. Navigate to the original group/row,
  // not every row with the same item ID.
  await sourceItem(80107);
  const crystalSource=quantity=>page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/80106/"]')})
   .filter({hasText:'×'+quantity});
  assert.equal(await crystalSource(20).count(),1);
  await crystalSource(20).locator('a[href^="#wiki/chest/80106/"]').click();
  const exactCrystals=page.locator('.wiki-chest-board .wiki-chest-reward:not([hidden])');
  assert.equal(await exactCrystals.count(),1,
   'Item 80107 ×20 must not also select ×10/×5/×3');
  assert.equal(await exactCrystals.first().getAttribute('data-source-position'),'1:0');
  assert.match(await exactCrystals.first().innerText(),/×20/);
  assert.match(new URL(page.url()).hash,/^#wiki\/chest\/80106\/80107$/);
  await page.locator('.wiki-chest-filter-reset').click();
  assert.ok(await exactCrystals.count()>1);
  await sourceItem(80107);
  assert.equal(await crystalSource(3).count(),1);
  await crystalSource(3).locator('a[href^="#wiki/chest/80106/"]').click();
  assert.equal(await exactCrystals.count(),1);
  assert.equal(await exactCrystals.first().getAttribute('data-source-position'),'1:3');
  assert.match(await exactCrystals.first().innerText(),/×3/);
  await page.locator('.wiki-chest-filter-reset').click();

  // Several same-name item IDs collapse to one canonical Wiki card.
  // Source navigation MUST match the concrete reward ID, not the card ID.
  await sourceItem(90054);
  const aliasedReward=page.locator('.wiki-page .wiki-source-token')
   .filter({has:page.locator('a[href^="#wiki/chest/51005/"]')});
  assert.equal(await aliasedReward.count(),1);
  await aliasedReward.locator('a[href^="#wiki/chest/51005/"]').click();
  const actualAlias=page.locator('.wiki-chest-board .wiki-chest-reward:not([hidden])');
  assert.equal(await actualAlias.count(),5,
   'Level-up chests retain all independent guaranteed rewards');
  assert.equal(await page.locator('.wiki-chest-filter-reset').count(),0,
   'Level-up chests intentionally have no ordinary reward filter toolbar');
  const chosenAlias=page.locator('.wiki-chest-board .wiki-chest-reward.highlighted:not([hidden])');
  assert.equal(await chosenAlias.count(),1,
   'Only the actual source record should be highlighted within the full list');
  assert.equal(await chosenAlias.first().getAttribute('data-reward-item'),'90069');
  assert.equal(await chosenAlias.first().getAttribute('data-source-position'),'4:0');
  // Boundary source-only vector: tests the actual browser-loaded model
  // without publishing an invented +20 gameplay item or editing D1.
  const sourceMax=await page.evaluate(()=>{
   const M=window.PandoraStudioChestPresentation;
   const reward={i:13041,n:1,p:100,soul:0,plus:20};
   const source={roll:1,rewardIndex:0,itemId:'13041',
    quantity:1,percent:100,soul:0,plus:20};
   return {plus:M.rewardVariantKeys(reward).plus,
    explicitZero:M.rewardVariantKeys(reward).soul,
    position:M.rewardSourcePosition(source,[[reward]])};
  });
  assert.equal(sourceMax.plus,'20');
  assert.equal(sourceMax.explicitZero,'0');
  assert.equal(sourceMax.position,'1:0');
  assert.deepEqual(errors,[],'Browser JS error in scout, NPC or item source variants');
  console.log('Chromium chest rewards passed: scout level 15 and NPC gold ranges in RU/EN');
 }finally{await context.close()}
}
