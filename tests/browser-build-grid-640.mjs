import assert from 'node:assert/strict';

// Real CSS geometry and search filtering in Chromium; no production D1 calls.
export async function runSavedBuildGridSmoke(browser,base){
 const names=['QA one two three four five','QA two three four five',
  'QA three four five','QA four five','QA five','QA solo'];
 const builds=names.map((name,index)=>({
  id:(index+1).toString(16).repeat(32),name,
  createdAt:100+index,at:900-index,
  data:{race:1,job:8,level:10,name,points:{},mastery:{},stats:{},
   equipment:{},souls:{},refinements:{},gems:{}}
 }));
 const original=JSON.stringify([...builds].reverse());
 const activeId=builds[2].id;
 for(const width of [1680,390]){
  const context=await browser.newContext({viewport:{width,height:830}});
  await context.addInitScript(({token,library,activeId,hero})=>{
   sessionStorage.setItem('ps-active-build-id.v1',activeId);
   localStorage.setItem('ps-active-build-id.v1',activeId);
   localStorage.setItem('ps-build-library-secret.v1','f'.repeat(64));
   localStorage.setItem('ps-account-session.v1',
    JSON.stringify({token,username:'grid_qa',expires:Number.MAX_SAFE_INTEGER}));
   localStorage.setItem('ps-build-owner-scope.v1','account:grid_qa');
   localStorage.setItem('ps-build-library.v1',library);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify(hero));
  },{token:'t'.repeat(43),library:original,activeId,hero:builds[2].data});
  await context.route('**/*',route=>
   route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.locator('#nav [data-tab="builds"]').click();
   await page.locator('.build-card').first().waitFor({state:'visible'});
   const cards=page.locator('.build-card');
   const checkSelection=async()=>{
    const checks=page.locator('.build-card-compare input'),first=checks.first();
    const glyph=async(expected)=>{
     const style=await first.evaluate(node=>{
      const after=getComputedStyle(node,'::after');
      return {content:after.content,opacity:after.opacity,checked:node.checked};
     });
     assert.deepEqual(style,{content:'"✓"',opacity:expected?'1':'0',checked:expected},
      'Shared custom checkbox draws its selected state in the real CSSOM');
    };
    await glyph(false);await first.evaluate(node=>window.__compareSelectionInput=node);
    await first.scrollIntoViewIfNeeded();const box=await first.boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);await glyph(true);
    // Two Space presses keep the same native control and toggle once each.
    await first.focus();await page.keyboard.press('Space');await glyph(false);
    await page.keyboard.press('Space');await glyph(true);
    assert.equal(await first.evaluate(node=>node===window.__compareSelectionInput&&
     document.activeElement===node&&node.matches(':focus-visible')),true);
    await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');
    assert.equal(await first.evaluate(node=>document.activeElement===node),true);
    await checks.nth(1).click();await checks.nth(2).click();
    assert.deepEqual(await checks.evaluateAll(nodes=>nodes.map(node=>node.checked)),
     [false,true,true,false,false,false],'Only the two newest comparison choices stay selected');
    await glyph(false);await checks.nth(1).click();await checks.nth(2).click();
    assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-library.v1')),original);
   };
   await checkSelection();
   const current=page.locator('.build-card.is-current');
   assert.equal(await current.count(),1,'Exactly one saved build is active');
   assert.equal(await current.getAttribute('aria-current'),'true');
   assert.equal(await current.locator('h3').innerText(),names[2]);
   assert.equal(await current.locator('.build-card-current-label').innerText(),'● Текущий билд');
   assert.deepEqual(await cards.locator('h3').allInnerTexts(),names,
    'Creation order wins over reverse storage order and newer at revisions');
   // Sorting is a display preference only; card selection and storage survive.
   const sort=page.getByRole('combobox',{name:'Сортировка билдов'});
   await sort.selectOption('name');
   assert.deepEqual(await cards.locator('h3').allInnerTexts(),[
    'QA five','QA four five','QA one two three four five','QA solo',
    'QA three four five','QA two three four five'
   ]);
   await sort.selectOption('saved');
   assert.equal(await current.locator('h3').innerText(),names[2],
    'Sorting does not reassign the active editor build');
   assert.deepEqual(await cards.locator('h3').allInnerTexts(),names);
   const buttons=cards.first().locator('.build-card-actions > button');
   assert.equal(await buttons.count(),4,'Every card has four actions');
   assert.deepEqual(await cards.first().locator('.build-card-action-icon').allInnerTexts(),
    ['📂','↻','🔗','🗑'],'Icons for all four actions');
   assert.deepEqual(await cards.first().locator('.build-card-action-label').allInnerTexts(),
    ['Открыть','Перезаписать','Поделиться','Удалить'],'Readable action labels');
   assert.deepEqual(await buttons.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('type'))),
    ['button','button','button','button'],'Action buttons cannot submit a form');
   const tips=[
    'Загрузить этого героя в редактор.',
    'Заменить этот билд текущим героем.',
    'Создать ссылку для отправки билда.',
    'Удалить билд и отозвать его ссылки.'
   ];
   const popup=page.locator('#stage-guide-tooltip');
   for(let i=0;i<tips.length;i++){
    assert.equal(await buttons.nth(i).getAttribute('title'),null,
     'No duplicate native browser tooltip on action '+i);
    await buttons.nth(i).hover();
    await popup.waitFor({state:'visible',timeout:5000});
    assert.equal(await popup.innerText(),tips[i]);
    assert.match(await buttons.nth(i).getAttribute('aria-describedby')||'',
     /stage-guide-tooltip/,'Screen readers receive transient description');
    const rect=await popup.boundingBox();
    assert.ok(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width+1,
     'Game-style tooltip remains within the '+width+'px viewport');
    await page.mouse.move(1,1);
    await popup.waitFor({state:'hidden',timeout:3000});
    assert.equal(await buttons.nth(i).getAttribute('aria-describedby'),null,
     'Leaving the button removes transient description');
   }
   // Keyboard-only focus opens the same read-only hint without a mouse.
   await buttons.first().focus();
   await page.keyboard.press('Tab');
   await popup.waitFor({state:'visible',timeout:3000});
   assert.equal(await popup.innerText(),tips[1]);
   await page.keyboard.press('Escape');
   await popup.waitFor({state:'hidden',timeout:3000});
   assert.equal(await cards.count(),6,'Escape must not close the build library');
   const search=page.locator('.build-library-search');
   const grid=page.locator('.build-grid');
   for(const [term,count] of [['one',1],['two',2],['three',3],
    ['four',4],['five',5],['',6]]){
    await search.fill(term);
    const geo=await grid.evaluate(node=>{
     const children=[...node.children].filter(el=>!el.hidden);
     const cards=children.map(el=>{
      const b=el.getBoundingClientRect();
      return{left:b.left,top:b.top,width:b.width,right:b.right};
     });
     return{columns:getComputedStyle(node).gridTemplateColumns.split(' ').length,
      viewport:node.clientWidth,scrollWidth:node.scrollWidth,
      cards,overflow:Math.max(document.body.scrollWidth,
       document.documentElement.scrollWidth)-document.documentElement.clientWidth};
    });
    assert.equal(geo.cards.length,count,term+': visible card count');
    assert.equal(geo.columns,Math.min(count,4),term+': no unused scroll tracks');
    assert.ok(geo.cards.every(c=>Math.abs(c.width-390)<1),
     term+': saved card width remains constant');
    if(count>=5){
     assert.ok(Math.abs(geo.cards[0].top-geo.cards[3].top)<2,
      'First row contains exactly four cards');
     assert.ok(geo.cards[4].top>geo.cards[0].top+20,
      'Fifth card starts the next row');
     assert.ok(Math.abs(geo.cards[4].left-geo.cards[0].left)<2,
      'Fifth card starts at first column');
    }
    const needed=count>4?4:count;
    const contentWidth=needed*390+(needed-1)*12;
    assert.equal(geo.scrollWidth>geo.viewport+1,contentWidth>geo.viewport+1,
     term+': horizontal scrollbar occurs only when cards exceed available width');
    assert.ok(geo.overflow<=14,'No document-level horizontal overflow: '+geo.overflow);
   }
   // Mouse/touch clear is visible only when filtering and preserves focus.
   const clear=page.locator('.build-library-clear');
   assert.equal(await clear.isVisible(),false);
   await search.fill('three');
   assert.equal(await clear.isVisible(),true);
   assert.equal(await clear.getAttribute('aria-label'),'Очистить поиск');
   await clear.click();
   assert.equal(await search.inputValue(),'');
   assert.equal(await grid.locator('.build-card:visible').count(),6);
   assert.equal(await search.evaluate(el=>document.activeElement===el),true);
   assert.equal(await clear.isVisible(),false);
   // Escape clears the filter in place instead of closing the build library.
   await search.fill('two');
   await search.press('Escape');
   assert.equal(await search.inputValue(),'');
   assert.equal(await grid.locator('.build-card:visible').count(),6);
   assert.equal(await search.evaluate(el=>document.activeElement===el),true);
   // Additional RU/EN parity check after the real search/layout interactions.
   await page.locator('#dockClose').click();
   await page.locator('#locale [data-locale="en"]').click();
   await page.waitForFunction(()=>document.documentElement.lang==='en');
   await page.locator('#nav [data-tab="builds"]').click();
   await page.locator('.build-card').first().waitFor({state:'visible'});
   assert.equal(await page.locator('.build-card.is-current .build-card-current-label').innerText(),
    '● Current build');
   const enButtons=page.locator('.build-card').first().locator('.build-card-actions > button');
   assert.deepEqual(await enButtons.locator('.build-card-action-label').allInnerTexts(),
    ['Open','Overwrite','Share','Delete']);
   for(const [i,help] of [
    'Load this character in the editor.',
    'Replace this build with your current character.',
    'Create a link to share this build.',
    'Delete this build and revoke its links.'
   ].entries()){
    await enButtons.nth(i).hover();
    await popup.waitFor({state:'visible',timeout:5000});
    assert.equal(await popup.innerText(),help);
    await page.mouse.move(1,1);
    await popup.waitFor({state:'hidden',timeout:3000});
   }
   const englishSearch=page.locator('.build-library-search');
   assert.equal(await englishSearch.getAttribute('placeholder'),'Search by name, class or level…');
   assert.equal(await englishSearch.getAttribute('aria-label'),'Find a saved build');
   const englishSort=page.getByRole('combobox',{name:'Sort builds'});
   assert.equal(await englishSort.inputValue(),'saved');
   assert.deepEqual(await englishSort.locator('option').allInnerTexts(),
    ['Saved order','Name','Level','Class']);
   await englishSort.selectOption('class');
   assert.deepEqual(await cards.locator('h3').allInnerTexts(),names,
    'Equal classes must keep the original insertion order');
   await englishSort.selectOption('saved');
   await englishSearch.fill('no such build');
   assert.match(await page.locator('.build-grid + .muted').innerText(),/No builds match this search/);
   assert.equal(await page.locator('.build-library-clear').getAttribute('aria-label'),'Clear search');
   await page.locator('.build-library-clear').click();
   assert.equal(await englishSearch.inputValue(),'');
   assert.equal(await page.locator('.build-card:visible').count(),6);
   await checkSelection();
   // Filtering, hover and locale switching must not mutate saved player data.
   assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-library.v1')),original);
   // Enter in the name field invokes the same explicit Save New operation.
   const nameField=page.locator('.build-name-input');
   await nameField.fill('QA keyboard saved build');
   await nameField.press('Enter');
   await page.locator('.build-card').filter({hasText:'QA keyboard saved build'})
    .first().waitFor({state:'visible',timeout:10000});
   assert.equal(await page.locator('.build-card').count(),7);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium fixed four-slot build grid passed: 1–6 cards, search, overflow and order');
}
