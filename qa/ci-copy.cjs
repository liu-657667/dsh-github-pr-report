// Run the shipped ModuleLoader client against loopback only. No host profile or clipboard.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const launch = require('./chromium.cjs');
const { react, dom, client } = require('./fixture-runtime.cjs');

const output = process.env.SILKLETTER_QA_LAYOUT_DIR || '/tmp/silkletter-layout';
const target = { repo:'demo/ink-calendar', number:42 };
const pr = target.repo + '#' + target.number, root = 'https://github.com/' + target.repo;
const head = '67ac901e8db3f20dad06aa045d0ee169b0c71235', old = '1'.repeat(40);
const checkedAt = '2026-01-05T02:16:00.000Z', jobTime = '2026-01-05T02:17:00.000Z';
const runId = 871, runURL = root + '/actions/runs/' + runId;
const run = { id:runId, name:'Calendar · 浏览器回归', status:'failed', url:runURL };
const summary = { ...target, head, checkedAt, headConfirmed:true, title:'修复跨年周报的 UTC 日期偏移',
  missing:['checks'], checks:[], statuses:[{ id:18, name:'Lint', status:'passed' }],
  runs:[...Array.from({length:15}, (_,i)=>({id:900-i, name:'Build '+(i+1),
    status:i===1?'running':'passed', url:root+'/actions/runs/'+(900-i)})), run] };
const failure = { id:39, name:'跨年日历 · Chromium', status:'failed', category:'test', url:runURL+'/job/39',
  steps:[{ name:'安装依赖', status:'passed' },{ name:'运行跨年日期测试', status:'failed' }] };
const jobs = { head, runId, checkedAt:jobTime, runStatus:'failed', complete:false, jobs:[
  ...Array.from({length:14}, (_,i)=>({id:i+1, name:'Suite '+(i+1), status:'passed',
    category:'passed', steps:[], url:runURL+'/job/'+(i+1)})), failure] };
const historical = { ...summary, head:old, missing:[], runs:[run], checkedAt:'2026-01-04T02:00:00.000Z' };
const inbox = { login:'demo', accounts:{'@demo':{seen:{[pr]:{state:'open'}}, unread:{}, checkedAt}} };
const storeKey = 'dsh-github-pr-report:workbench:v1';
const unified = { version:1, retryAt:0, accounts:{'@demo':{ci:{[pr]:historical}}} };

const html = '<!doctype html><meta charset="utf-8"><style>html,body,#root{width:100%;height:100%;margin:0}body{font-family:Arial,sans-serif}</style>'+
  '<div id="root"></div><script src="/react.js"></script><script src="/dom.js"></script>'+
  '<script>window.__ModuleLoader__={load({factory}){factory(()=>React).apply({on(){},slots:{inject(n,fn){fn()},register(o,r){if(o.name==="main")window.Panel=r}}})}}</script>'+
  '<script src="/client.js"></script><script>ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(Panel));</script>';
const files = new Map([['/',html],['/react.js',react],['/dom.js',dom],['/client.js',client]]);
const errors = [], requests = [];
const endpoint = '/api/dsh-github-pr-report/ci';
let pending;
const server = http.createServer(async (req,res)=>{
  try {
    if(req.url==='/favicon.ico')return res.writeHead(204).end();
    if(files.has(req.url)&&req.method==='GET'){
      res.setHeader('Content-Type',req.url==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8');
      return res.end(files.get(req.url));
    }
    assert.equal(req.url,endpoint);
    assert.equal(req.method,'POST');
    assert.equal(req.headers['x-dsh-pr-report'],'1');
    assert.ok(pending,'unsolicited CI request');
    const {payload,reply}=pending;
    pending=null;
    let raw='';
    for await(const chunk of req)raw+=chunk;
    const actual=JSON.parse(raw);
    requests.push(actual);
    assert.deepEqual(actual,payload);
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify(reply));
  }catch(error){
    errors.push(error.message);
    res.writeHead(400).end();
  }
});

async function verify(browser,origin){
  const context=await browser.newContext({viewport:{width:1200,height:720},serviceWorkers:'block',
    locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue();
    errors.push('External request blocked');
    return route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  await page.clock.setFixedTime(new Date('2026-01-05T02:18:00.000Z'));
  await page.addInitScript(({inbox,unified,storeKey})=>{
    if(!localStorage.getItem(storeKey)){
      localStorage.setItem('dsh-github-pr-report:inbox:v1',JSON.stringify(inbox));
      localStorage.setItem(storeKey,JSON.stringify(unified));
    }
    window.copies=[];
    // Never pass a legacy copy attempt to Chromium's system clipboard.
    Object.defineProperty(document,'execCommand',{value:()=>false});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if(window.rejectCopy)throw Error('fixture denied');
      window.copies.push(text);
    }}});
  },{inbox,unified,storeKey});
  await page.goto(origin);
  const button=name=>page.getByRole('button',{name,exact:true});
  const check=page.locator('[data-verify="ci"]');
  const copy=page.locator('.prr-ci-copy-summary'), link=page.locator('.prr-ci-copy-log');
  const record='[data-ci-record="runs:'+runId+'"]', job='[data-ci-job="'+runId+':39"]';
  const noCopy=async()=>{assert.equal(await copy.count(),0);assert.equal(await link.count(),0);};
  async function request(control,action,reply){
    assert.equal(pending,null);
    pending={payload:{...target,action,...(action==='jobs'?{head,runId}:{})},reply};
    const response=page.waitForResponse(r=>r.url()===origin+endpoint);
    await control.click();
    assert.equal((await response).status(),200);
    assert.equal(pending,null);
  }
  // Check geometry before any Playwright click can scroll the target into view.
  async function located(selector){
    await page.waitForFunction(selector=>{
      const node=document.querySelector(selector);
      if(!node)return false;
      const rect=node.getBoundingClientRect(),frame=node.closest('.prr-frame');
      const area=frame.getBoundingClientRect();
      return frame.scrollTop>0&&rect.height>0&&rect.top>=area.top-1&&rect.bottom<=area.bottom+1;
    },selector);
  }
  async function clipboard(control){
    const count=await page.evaluate(()=>window.copies.length);
    await control.click();
    await page.waitForFunction(n=>window.copies.length===n+1,count);
    return page.evaluate(()=>window.copies.at(-1));
  }
  async function manualCopy(control,expected,title,closeLabel){
    const calls=requests.length;
    const copies=await page.evaluate(()=>{window.rejectCopy=true;return window.copies.length;});
    await control.click();
    const dialog=page.locator('.prr-copy-dialog');
    await dialog.getByText(title,{exact:true}).waitFor();
    await dialog.getByRole('button',{name:closeLabel,exact:true}).waitFor();
    const field=dialog.locator('textarea[readonly]');
    assert.equal(await field.inputValue(),expected);
    await page.waitForFunction(node=>node===document.activeElement&&node.selectionStart===0&&
      node.selectionEnd===node.value.length,await field.elementHandle());
    assert.doesNotMatch(await control.innerText(),/已复制|Copied/);
    assert.doesNotMatch(await dialog.innerText(),/已复制|Copied/);
    if(closeLabel==='Close')await page.screenshot({path:path.join(output,'copy-manual-link-en-390.png'),animations:'disabled'});
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(node=>node===document.activeElement,await control.elementHandle());
    assert.doesNotMatch(await control.innerText(),/已复制|Copied/);
    assert.equal(await page.evaluate(()=>{window.rejectCopy=false;return window.copies.length;}),copies);
    assert.equal(requests.length,calls);
  }
  const saved=()=>page.evaluate(({storeKey,pr})=>JSON.parse(localStorage.getItem(storeKey)).accounts['@demo'].ci[pr],{storeKey,pr});

  await button('CI 诊断').click();
  await page.getByText(/历史快照，查看任务前/).waitFor();
  await noCopy();
  assert.equal(await button('查看任务').count(),0);
  assert.equal(requests.length,0);
  await request(check,'summary',{...summary,headConfirmed:false,missing:['checks','head']});
  await page.getByText(/尚未确认当前提交/).waitFor();
  await noCopy();
  assert.equal(await button('查看任务').count(),0);
  assert.deepEqual(await saved(),historical);

  await request(check,'summary',summary);
  await located(record+' .prr-ci-record-head');
  assert.equal(await page.locator('.prr-ci-record').first().getAttribute('data-ci-record'),'runs:890');
  assert.equal(await page.locator('.prr-ci-metrics .prr-repo-status').nth(1).innerText(),'—');
  const before=await clipboard(copy);
  assert.ok(before.includes('['+pr+']('+root+'/pull/42)'));
  assert.ok(before.includes(head)&&before.includes(checkedAt)&&before.includes(runURL));
  assert.match(before,/任务未核验/);
  assert.doesNotMatch(before,/\/job\//);
  assert.equal(requests.length,2);

  await request(page.locator(record+' .prr-ci-actions button'),'jobs',jobs);
  await located(job+' summary');
  assert.equal(await page.locator('.prr-ci-job-row').first().getAttribute('data-ci-job'),runId+':9');
  assert.equal(await link.count(),1);
  assert.equal(await clipboard(link),failure.url);
  const text=await clipboard(copy);
  for(const part of [pr,head,checkedAt,runURL,jobTime,failure.name,'('+failure.url+')','部分来源未核实','任务列表不完整','根因']){
    assert.ok(text.includes(part),part);
  }
  assert.doesNotMatch(text,/运行跨年日期测试|Suite |任务未核验/);
  await manualCopy(copy,text,'手动复制','关闭');
  assert.equal(await page.evaluate(()=>window.copies.length),3);
  assert.equal(requests.length,3);

  // A smaller, explicitly refreshed result keeps the detail view readable in the previews.
  await button('待处理').click();
  const refresh=page.locator(record+' .prr-ci-actions button');
  await request(refresh,'jobs',{...jobs,jobs:[failure],complete:true});
  await page.locator('.prr-ci-job-row[data-ci-job="'+runId+':9"]').waitFor({state:'detached'});
  await page.locator(job+' summary').click();
  const external=page.locator(job+' details a');
  assert.equal(await external.getAttribute('href'),failure.url);
  assert.equal(await external.getAttribute('target'),'_blank');
  assert.match(await external.getAttribute('rel'),/noopener/);
  await page.mouse.move(1,1);
  fs.mkdirSync(output,{recursive:true});
  for(const [width,height] of [[1200,1080],[390,1450]]){
    await page.setViewportSize({width,height});
    await page.evaluate(async width=>{
      await document.fonts.ready;
      const frame=document.querySelector('.prr-frame');
      frame.scrollTop=0;

      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    },width);
    for(const control of [copy,link]){
      const rect=await control.boundingBox(), frame=await page.locator('.prr-frame').boundingBox();
      assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=width+1&&rect.y>=frame.y-1&&rect.y+rect.height<=height+1,JSON.stringify({width,rect,frame}));
    }
    await page.screenshot({path:path.join(output,'diagnosis-'+width+'.png'),animations:'disabled'});
  }
  await button('EN').click();
  const english=await clipboard(copy);
  assert.ok(english.includes(failure.url)&&english.includes('Unverified sources')&&english.includes('root cause'));
  const englishLink=await clipboard(link);
  assert.equal(englishLink,failure.url);
  await manualCopy(link,englishLink,'Copy manually','Close');
  assert.equal(requests.length,4);
  await button('中').click();
  await request(refresh,'jobs',{...jobs,head:old});
  await page.getByText(/无效响应.*历史结果/).waitFor();
  await noCopy();
  assert.equal(await button('查看任务').count(),0);
  assert.deepEqual(await saved(),summary);
  await page.reload();
  await button('CI 诊断').click();
  await page.getByText(/历史快照，查看任务前/).waitFor();
  await noCopy();
  assert.equal(await page.locator('.prr-ci-jobs').count(),0);
  assert.deepEqual(requests.map(r=>r.action),['summary','summary','jobs','jobs','jobs']);
  assert.deepEqual(errors,[]);
}

(async()=>{
  pending=null;
  let browser;
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
    browser=await launch();
    await verify(browser,'http://127.0.0.1:'+server.address().port);
    console.log('PASS: CI history, unconfirmed and old heads, partial evidence, cross-page run and job location, isolated bilingual Markdown and log link, manual copy selection and focus recovery in both languages, 1200/390 screenshots, five explicit loopback requests.');
  }finally{
    await browser?.close();
    server.close();
  }
})().catch(error=>{console.error(error,errors);process.exitCode=1;});
