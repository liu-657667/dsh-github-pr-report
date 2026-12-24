const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {html}=require('./preview.cjs');
const launch=require('./chromium.cjs');
const dir=process.env.SILKLETTER_QA_LAYOUT_DIR||'/tmp/silkletter-layout';
fs.mkdirSync(dir,{recursive:true});
const file=path.join(dir,'Silkletter-preview.html');
fs.writeFileSync(file,html);
const origin='http://127.0.0.1:12927/';
const errors=[],external=[];
const inbox='dsh-github-pr-report:inbox:v1',workbench='dsh-github-pr-report:workbench:v1';

async function makePage(browser,mode){
  const page=await browser.newPage({viewport:{width:1200,height:925},locale:'zh-CN',timezoneId:'Asia/Shanghai',
    reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(7000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  await page.route('**/*',route=>{
    if(route.request().url()===origin)return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
    if(route.request().url()===pathToFileURL(file).href)return route.continue();
    external.push(route.request().resourceType());
    return route.abort();
  });
  await page.clock.setFixedTime(new Date('2026-01-06T02:00:00Z'));
  if(mode!=='file')await page.addInitScript(mode=>{window.testHost=true;window.emptyFixture=mode==='empty';},mode);
  await page.goto(mode==='file'?pathToFileURL(file).href:origin);
  await page.locator('.prr-page').waitFor();
  return page;
}
async function contrast(page){
  return page.evaluate(()=>{
    function light(rgb){
      const c=rgb.match(/[.\d]+/g).slice(0,3).map(v=>v/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
      return .2126*c[0]+.7152*c[1]+.0722*c[2];
    }
    const ratios={};
    for(const node of document.querySelectorAll('.prr-note,.prr-chip,.prr-freshness dd,.prr-toolbar-status,.prr-itemtitle,.prr-title,.prr-byline,.prr-fork-delta b')){
      if(!node.getClientRects().length)continue;
      let bg=node;
      while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
      const a=light(getComputedStyle(node).color),b=light(getComputedStyle(bg).backgroundColor);
      const key=node.className+' '+(node.dataset.tone||'');
      ratios[key]=Math.min(ratios[key]||22,(Math.max(a,b)+.05)/(Math.min(a,b)+.05));
    }
    return ratios;
  });
}
(async()=>{
 const browser=await launch();
 try{
  console.log('Chromium',browser.version());
  const fresh=await makePage(browser,'empty');
  await fresh.getByText(/无需 Token/).waitFor();
  await fresh.screenshot({path:path.join(dir,'first-open.png')});
  const input=fresh.locator('.prr-form input:visible');
  await input.fill('demo');
  await fresh.locator('.prr-frame').focus();
  for(const k of ['2','r','/'])await fresh.keyboard.press(k);
  assert.deepEqual(await fresh.evaluate(()=>window.receipts),[]);
  await fresh.locator('.prr-form button[type=submit]:visible').click();
  await fresh.locator('.prr-account').waitFor();
  await fresh.getByRole('button',{name:'周报',exact:true}).click();
  assert.equal(await fresh.locator('[data-kind=date] > button').getAttribute('data-value'),'2026-01-04');
  await fresh.locator('[data-kind=date] > button').click();
  await fresh.locator('[data-date="2026-01-02"]').click();
  assert.deepEqual(await fresh.evaluate(()=>window.receipts),[{api:'scan',login:'demo'}]);
  await fresh.reload();
  await fresh.getByRole('button',{name:'周报',exact:true}).click();
  assert.equal(await fresh.locator('[data-kind=date] > button').getAttribute('data-value'),'2026-01-02');
  await fresh.close();

  const page=await makePage(browser,'normal');
  const key=k=>page.keyboard.press(k),focus=()=>page.locator('.prr-frame').focus();
  const click=sel=>page.locator(sel).click();
  const filter=id=>click('[data-filter="'+id+'"]'),fork=id=>click('[data-fork-filter="'+id+'"]');
  const ids=()=>page.locator('.prr-inbox-item a').evaluateAll(links=>links.map(a=>Number(a.textContent.split('#').pop())));
  const requests=()=>page.evaluate(()=>window.receipts);
  const stored=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
  const shot=async name=>{await page.mouse.move(1,1);await page.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});};
  await page.locator('.prr-inbox-item').first().waitFor();
  const original=await stored(inbox);
  assert.deepEqual(await ids(),[43,42,39,37,35]);
  await shot('review-inbox');
  for(const scheme of ['light','dark']){
    await page.emulateMedia({colorScheme:scheme,reducedMotion:'reduce'});
    const ratios=await contrast(page);
    console.log(scheme,'minimum text contrast',Math.min(...Object.values(ratios)).toFixed(2));
    assert.ok(Object.keys(ratios).length>5&&Object.values(ratios).every(v=>v>=4.5),JSON.stringify(ratios));
    assert.equal(await page.evaluate(()=>document.getAnimations().length),0);
    if(scheme==='dark')await shot('review-dark');
  }
  await page.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});
  await click('[data-sort=severity]');
  assert.deepEqual(await ids(),[42,43,39,37,35]);
  for(const [mode,expected] of Object.entries({failed:[42],review:[43],conflict:[39],mine:[42,39,37]})){
    await filter(mode);assert.deepEqual(await ids(),expected);
    assert.equal(await page.getByText('全部标为已读').count(),0);
  }
  await shot('review-filter');
  await focus();await key('/');
  assert.ok(await page.locator('.prr-inbox-tools input').evaluate(n=>n===document.activeElement));
  await page.keyboard.type('r1234/');
  await page.getByText('没有匹配的 PR。',{exact:true}).waitFor();
  await page.getByRole('button',{name:'清除筛选',exact:true}).click();
  await page.evaluate(()=>window.commandEvent('fixture','github-pr-report',{kind:'success',text:window.demoReport}));
  await page.locator('dialog[open]').waitFor();
  await key('r');await key('2');
  await shot('command-overlay');
  await key('Escape');
  await page.locator('dialog').waitFor({state:'detached'});
  await focus();await key('2');
  assert.equal(await page.locator('.prr-repo-row').count(),6);
  await fork('behind');assert.equal(await page.locator('.prr-repo-row').count(),1);
  assert.equal(await page.locator('.prr-fork-delta b').textContent(),'12');
  await fork('unknown');assert.equal(await page.locator('.prr-repo-row').count(),6);
  assert.equal(await page.locator('.prr-fork-delta').count(),0);
  await fork('all');assert.equal(await page.locator('[data-behind=false]').textContent(),'0');
  const ratios=await contrast(page);assert.ok(Object.values(ratios).every(x=>x>=4.5),JSON.stringify(ratios));
  await shot('review-repos');
  for(const width of [390,1200]){
    await page.setViewportSize({width,height:900});
    for(const size of [12,24,6]){
      await click('[data-kind=page-size] > button');
      await key('r');await key('3');await key('/');
      await click('[data-choice="'+size+'"]');
      assert.equal(await page.locator('.prr-repo-row').count(),size);
      const geometry=await page.locator('.prr-repo-row').evaluateAll(rows=>rows.map(row=>{
        const rect=row.getBoundingClientRect(), b=row.querySelector('button').getBoundingClientRect();
        return [rect.height,b.height,row.scrollWidth-row.clientWidth];
      }));
      assert.ok(geometry.every(([h,b,d])=>h>36&&b===36&&d<=1));
      console.log('Fork width',width,'size',size,'first row px',geometry[0][0]);
    }
  }
  await focus();await key('/');await page.keyboard.type('paper-tools');
  await key('r');await key('1');
  assert.equal(await page.locator('.prr-work-link[aria-current=page]').innerText(),'仓库');
  await page.locator('.prr-fork-filter input').fill('');
  await focus();await key('3');
  await click('[data-kind=ci-pr] > button');await key('r');await key('4');await key('Escape');
  await focus();await key('/');await key('r');await key('2');
  assert.ok(await page.locator('.prr-ci-form input').evaluate(n=>n===document.activeElement));
  await focus();await key('4');
  for(const kind of ['history','date','metric']){
    await click('[data-kind='+kind+'] > button');await key('r');await key('2');await key('/');await key('Escape');
  }
  await click('[data-kind=history] > button');await click('.prr-history-row[data-date="2025-12-28"]');
  assert.equal((await stored(workbench)).accounts['@demo'].weeklyEnd,'2025-12-28');
  await page.locator('.prr-frame').evaluate(n=>n.scrollTop=0);
  await shot('review-weekly');
  await focus();await key('1');
  await page.locator('.prr-account-actions button').first().click();
  await focus();await key('r');await key('4');
  await page.getByRole('button',{name:'取消',exact:true}).click();
  await focus();
  await page.evaluate(()=>{
    const frame=document.querySelector('.prr-frame');
    for(const opts of [{repeat:true},{ctrlKey:true},{altKey:true},{metaKey:true},{shiftKey:true},{isComposing:true}]){
      frame.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'r',...opts}));
    }
    const editor=document.createElement('div');editor.contentEditable='true';frame.append(editor);
    editor.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'r'}));editor.remove();
  });
  assert.deepEqual(await requests(),[]);
  assert.deepEqual(await stored(inbox),original);
  await focus();await key('2');
  await page.evaluate(()=>window.failNext=true);
  await page.locator('.prr-repo-row button').first().click();
  await page.locator('.prr-repo-row[data-observation=unknown]').first().getByText(/上次记录/).waitFor();
  await fork('behind');assert.equal(await page.locator('.prr-repo-row').count(),0);
  await fork('unknown');assert.match(await page.locator('.prr-repo-row').first().innerText(),/未核实/);
  await page.locator('.prr-repo-row button').first().click();
  await page.waitForFunction(()=>document.querySelector('.prr-repo-row b')?.textContent==='demo/brush-notes');
  await fork('behind');assert.equal(await page.locator('.prr-repo-row').count(),1);
  for(const [n,api] of [['2','repositories'],['3','ci'],['4','weekly'],['1','scan']]){
    await focus();await key(n);await key('r');
    await page.waitForFunction(()=>!document.querySelector('[data-verify]:disabled'));
    assert.equal((await requests()).at(-1).api,api);
  }
  assert.deepEqual((await requests()).map(x=>x.action||x.api),['compare','compare','list','summary','weekly','scan']);
  await page.reload();await page.locator('.prr-account').waitFor();await focus();await key('4');
  assert.equal(await page.locator('[data-kind=date] > button').getAttribute('data-value'),'2025-12-28');
  await focus();await key('1');
  const before=await stored(inbox);
  await page.evaluate(()=>Storage.prototype.setItem=()=>{throw new DOMException('No space','QuotaExceededError');});
  await page.locator('.prr-inbox-item [aria-label^="标为已读"]').first().click();
  await page.getByText(/浏览器无法保存记录/).waitFor();
  assert.deepEqual(await stored(inbox),before);
  assert.deepEqual(await requests(),[]);
  const offline=await makePage(browser,'file');
  await offline.locator('.prr-inbox-item').first().waitFor();
  await offline.getByRole('button',{name:'CI 诊断',exact:true}).first().click();
  await offline.locator('[data-verify=ci]').click();
  await offline.locator('.prr-ci-copy-summary').waitFor();
  await offline.getByRole('button',{name:'查看任务',exact:true}).click();
  await offline.locator('.prr-ci-copy-log').waitFor();
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PASS: first use, offline HTML, DSH slots + slash overlay, filtering, sorting, keyboard guards, all five pickers, 6/12/24, last complete UTC week and saved history, failed retry, quota, zero passive requests and no external traffic');
 }catch(error){console.error(errors,external);throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
