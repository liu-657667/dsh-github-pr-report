// Use isolated Chromium documents. A real Permissions Policy denies the Web API
// inside the frame. The legacy sink never reaches the machine's clipboard.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {html}=require('./preview.cjs'),launch=require('./chromium.cjs');
const out=process.env.SILKLETTER_QA_LAYOUT_DIR||'/tmp/silkletter-layout';
fs.mkdirSync(out,{recursive:true});
const secure='http://127.0.0.1:12928/',insecure='http://silkletter.invalid/';
const errors=[],unexpected=[],marker='private-fixture-only-8f1';
const app='.prr-page',modal='.prr-copy-dialog',overlay='.prr-dialog';
function instrument(){
  if(location.pathname!=='/client')return;
  window.testHost=true;
  const state=window.sink={calls:[],legacy:'false',denials:0};
  // Keep just the current synthetic receipt in memory. Never log copied text.
  if(top!==self){
    const original=navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText=async value=>{
      if(document.featurePolicy?.allowsFeature('clipboard-write')!==false)throw Error('No policy');
      state.calls.push('native');
      try{return await original(value);}
      catch(e){if(e.name==='NotAllowedError')state.denials++;throw e;}
    };
  }
  Object.defineProperty(document,'execCommand',{configurable:true,value:cmd=>{
    const field=document.activeElement;
    state.calls.push(cmd);
    state.valid=cmd==='copy'&&field.tagName==='TEXTAREA'&&field.readOnly&&field.selectionStart===0
      &&field.selectionEnd===field.value.length&&!!field.value&&navigator.userActivation.isActive;
    state.inOverlay=!!field.closest('.prr-dialog[open]');
    state.text=field.value;
    if(state.legacy==='throw')throw Error('blocked');
    return state.legacy==='ok';
  }});
}
async function open(browser,mode,width=1200){
  const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  page.setDefaultTimeout(5500);
  page.on('pageerror',err=>errors.push(err.name));
  page.on('console',msg=>{
    if(msg.text().includes(marker))errors.push('text in console');
    else if(msg.type()==='error'){
      if(mode==='frame'&&/permissions? policy.*(?:clipboard-write|clipboard API has been blocked)/i.test(msg.text()))return;
      errors.push('unexpected console error');
    }
  });
  await page.addInitScript(instrument);
  const origin=mode==='insecure'?insecure:secure;
  await page.route('**/*',route=>{
    const url=route.request().url();
    const send=body=>route.fulfill({status:200,contentType:'text/html; charset=utf-8',body});
    if(url===origin+'client')return send(html);
    if(url===origin&&mode==='frame')return send('<style>*{margin:0;border:0}iframe{width:100vw;height:100vh}</style>'+
      '<iframe title="DSH fixture" src="/client" allow="clipboard-write \'none\'; clipboard-read \'none\'"></iframe>');
    unexpected.push(route.request().resourceType());return route.abort();
  });
  await page.goto(mode==='frame'?origin:origin+'client');
  const f=mode==='frame'?page.frames().find(frame=>frame.url()===origin+'client'):page.mainFrame();
  await f.locator(app).waitFor();
  if(mode==='frame')assert.equal(await f.evaluate(()=>isSecureContext&&document.featurePolicy.allowsFeature('clipboard-write')===false),true);
  if(mode==='insecure')assert.equal(await f.evaluate(()=>!isSecureContext&&!navigator.clipboard),true);
  return {page,f};
}
const btn=(f,name)=>f.getByRole('button',{name,exact:true});
const focus=el=>el.evaluate(n=>n===document.activeElement);
async function selected(f,value){
  const field=f.locator(modal+' textarea[readonly]');
  await field.waitFor();
  assert.ok(await field.evaluate((n,expected)=>n.value===expected&&n===document.activeElement&&n.selectionStart===0&&n.selectionEnd===expected.length,value));
  assert.equal(await f.locator(modal).evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.getBoundingClientRect().width<=innerWidth),true);
}
async function dismiss(page,f,control,byKey=true){
  if(byKey)await page.keyboard.press('Escape');
  else await btn(f.locator(modal),'Close').click();
  await f.locator(modal).waitFor({state:'detached'});
  assert.ok(await focus(control));
  assert.doesNotMatch(await control.innerText(),/已复制|Copied/);
}
async function diagnosis(browser){
  const {page,f}=await open(browser,'frame');
  await btn(f.getByRole('navigation'),'CI 诊断').click();
  await btn(f,'核验 CI').click();
  await btn(f,'查看任务').click();
  const copy=f.locator('.prr-ci-copy-summary'),link=f.locator('.prr-ci-copy-log');
  await link.waitFor();
  const saved=await f.evaluate(()=>JSON.stringify(localStorage));
  // Trusted keyboard activation inside the iframe invokes the actual blocked API.
  await copy.focus();await page.keyboard.press('Enter');
  await f.locator(modal).waitFor();
  const text=await f.evaluate(()=>sink.text);
  assert.ok(text.includes('demo/ink-calendar#42')&&text.includes('/job/39'));
  await selected(f,text);
  assert.deepEqual(await f.evaluate(()=>[sink.denials,sink.calls,sink.valid]),[1,['native','copy'],true]);
  await page.screenshot({path:path.join(out,'copy-manual-ci.png')});
  await page.keyboard.press('ArrowLeft');await btn(f.locator(modal),'全选').click();
  await selected(f,text);
  for(const key of ['r','1','2','4','/'])await page.keyboard.press(key);
  await dismiss(page,f,copy);
  await f.evaluate(()=>{sink.legacy='ok';});
  await link.click();await link.getByText('已复制').waitFor();
  assert.ok(await focus(link));
  assert.deepEqual(await f.evaluate(()=>[sink.text,sink.denials,sink.valid,document.querySelectorAll('textarea[tabindex="-1"]').length]),
    ['https://github.com/demo/ink-calendar/actions/runs/871/job/39',2,true,0]);
  const failedJob=f.locator('[data-ci-job="871:39"] .prr-ci-job');
  await failedJob.locator('summary').click();
  await btn(f,'收件箱').click();await btn(f,'完整报告').click();
  const report=f.locator('.prr-report-tools button').first();
  await f.evaluate(()=>{sink.legacy='throw';});
  await report.click();
  await selected(f,await f.evaluate(()=>demoReport));
  await dismiss(page,f,report);
  assert.ok(await failedJob.evaluate(n=>n.open));
  assert.equal(await f.evaluate(()=>sink.denials),3);
  assert.equal(await f.evaluate(()=>JSON.stringify(localStorage)),saved);
  assert.deepEqual(await f.evaluate(()=>receipts.map(r=>r.action)),['summary','jobs']);
  await page.close();
  console.log('PASS: Chromium iframe denied three native writes (NotAllowedError), simulated legacy false/true/throw, selection, focus, hidden job and unchanged storage. Two explicit fixture requests.');
}
async function reports(browser){
  const {page,f}=await open(browser,'insecure',390);
  await btn(f,'EN').click();
  await btn(f,'Full report').click();
  const trigger=f.locator('.prr-report-tools button').first();
  const saved=await f.evaluate(()=>JSON.stringify(localStorage));
  await f.evaluate(()=>{sink.legacy='ok';});
  await trigger.focus();
  // A backward document selection must survive temporary textarea selection.
  await f.evaluate(()=>{
    const node=document.querySelector('.prr-compact-head h1').firstChild;
    getSelection().setBaseAndExtent(node,4,node,1);
    sink.previous=getSelection().toString();
  });
  await page.keyboard.press('Space');
  await trigger.getByText('Copied').waitFor();
  assert.ok(await focus(trigger));
  assert.ok(await f.evaluate(()=>sink.text===demoReport&&sink.valid&&sink.previous.length===3&&
    getSelection().toString()===sink.previous&&getSelection().anchorOffset===4&&getSelection().focusOffset===1));
  const emit=(text,kind='success')=>f.evaluate(({text,kind})=>window.commandEvent('fixture','github-pr-report',{kind,text}),{text,kind});
  const result=f.locator(overlay),copy=result.locator('.prr-tools>button').first();
  const message='## Example report · demo\n'+('回归测试 · Sample text '.repeat(1100))+'\n'+marker+' <script>example</script>';
  await emit(message);
  await copy.click();await copy.getByText('Copied').waitFor();
  assert.ok(await f.evaluate(value=>sink.text===value&&sink.valid&&sink.inOverlay,message));
  assert.ok(await focus(copy));
  await f.evaluate(()=>{sink.legacy='false';});
  await copy.click();await selected(f,message);
  await page.screenshot({path:path.join(out,'copy-manual-overlay-390.png')});
  await page.keyboard.press('Tab');assert.ok(await focus(btn(f.locator(modal),'Select all')));
  await page.keyboard.press('Enter');await selected(f,message);
  await dismiss(page,f,copy,false);
  assert.equal(await result.isVisible(),true);
  await emit('Usage · '+marker,'error');
  await f.evaluate(()=>{Object.defineProperty(document,'execCommand',{value:undefined});});
  await copy.click();await selected(f,'Usage · '+marker);
  await dismiss(page,f,copy);
  assert.equal(await result.isVisible(),true);
  await copy.click();await selected(f,'Usage · '+marker);
  await emit('another result');
  await f.locator(modal).waitFor({state:'detached'});
  assert.equal(await result.isVisible(),true);
  assert.equal(await result.locator('.prr-raw textarea').inputValue(),'another result');
  await page.keyboard.press('Escape');await result.waitFor({state:'detached'});
  assert.equal(await f.evaluate(()=>JSON.stringify(localStorage)),saved);
  assert.equal(await f.evaluate(()=>document.body.textContent.includes('private-fixture-only-8f1')),false);
  assert.deepEqual(await f.evaluate(()=>receipts),[]);
  await page.close();
  console.log('PASS: actual insecure context without Clipboard API, simulated legacy success, backward selection restored, nested command success/error, long literal text, English 390px, Tab/Escape, new result, no requests.');
}
async function lifecycle(browser){
  const {page,f}=await open(browser,'mock');
  await f.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{
      sink.calls.push('write');
      if(sink.delay)await new Promise((_,reject)=>{sink.reject=reject;});
      sink.standard=text;
    }}});
  });
  await btn(f,'完整报告').click();
  const trigger=f.locator('.prr-report-tools button').first();
  await trigger.evaluate(n=>n.click());
  assert.deepEqual(await f.evaluate(()=>sink.calls),[]);
  await trigger.click();await trigger.getByText('已复制').waitFor();
  assert.ok(await f.evaluate(()=>sink.standard===demoReport&&sink.calls.join()==='write'));
  await f.evaluate(()=>{sink.delay=true;});
  await trigger.click();await trigger.click();
  assert.deepEqual(await f.evaluate(()=>sink.calls),['write','write']);
  await btn(f,'仓库').click();
  await f.evaluate(()=>sink.reject(Error('late refusal')));
  const result=f.locator(overlay),copy=result.locator('.prr-tools>button').first();
  await f.evaluate(()=>commandEvent('fixture','github-pr-report',{kind:'success',text:'First result'}));
  await copy.click();
  await f.evaluate(()=>commandEvent('fixture','github-pr-report',{kind:'success',text:'New result'}));
  await result.getByText('New result',{exact:true}).first().waitFor({state:'attached'});
  await f.evaluate(()=>sink.reject(Error('late refusal')));
  assert.deepEqual(await f.evaluate(()=>sink.calls),['write','write','write']);
  assert.equal(await f.locator(modal).count(),0);
  await f.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{get(){throw Error('unavailable');}});});
  await copy.click();await selected(f,'New result');
  await dismiss(page,f,copy);
  await f.evaluate(()=>{
    sink.legacy='ok';
    Object.defineProperty(navigator,'userActivation',{value:{isActive:false}});
  });
  const before=await f.evaluate(()=>sink.calls.length);
  await copy.click();await selected(f,'New result');
  await dismiss(page,f,copy);
  assert.equal(await f.evaluate(()=>sink.calls.length),before);
  assert.deepEqual(await f.evaluate(()=>receipts),[]);
  await page.close();
  console.log('PASS: expired activation skips execCommand, explicit actions only, mocked standard success, duplicate suppression, stale rejections after navigation or replacement, throwing clipboard getter, zero requests.');
}
(async()=>{
 const browser=await launch();
 try{
   await diagnosis(browser);await reports(browser);await lifecycle(browser);
   assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
   console.log('PASS: four copy controls, no off-origin requests or leaked console marker.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
