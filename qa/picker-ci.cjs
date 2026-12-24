const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const {chromium}=require('playwright');
const sp=require('@sparticuz/chromium').default;
const react=fs.readFileSync(require('node:path').join(require('node:path').dirname(require.resolve('react')),'umd/react.development.js')),dom=fs.readFileSync(require('node:path').join(require('node:path').dirname(require.resolve('react-dom')),'umd/react-dom.development.js')),client=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'../client/client.js'));
const stamp="2026-01-05T12:00:00.000Z",head='a'.repeat(40),login='demo',day=new Date(Date.parse(stamp)-86400000).toISOString().slice(0,10);
const keys=['commits','opened','merged','releases'];const days=Array.from({length:14},(_,i)=>new Date(Date.parse(day)-(13-i)*86400000).toISOString().slice(0,10));
const weekly={login,checkedAt:stamp,days,daily:days.map(date=>({date,...Object.fromEntries(keys.map(k=>[k,0]))})),totals:Object.fromEntries(keys.map(k=>[k,{current:0,previous:0,complete:true,available:true}])),repositories:[],recent:{merged:[],releases:[]}};
const seen={},unread={},lines=[];
for(let i=1;i<=100;i++){const id='demo/project#'+i;seen[id]={state:'open',ci:'failed',conflict:false,verifiedAt:{ci:stamp}}; unread[id]={title:'PR '+i,changes:{ci:'CI 作业失败'}};lines.push('- ['+id+'](https://github.com/demo/project/pull/'+i+') PR '+i+'：CI 作业失败');}
const inbox={login,accounts:{'@demo':{seen,unread,checkedAt:stamp,report:'# GitHub PR 报告：@demo\n生成时间（UTC）：'+stamp+'\n## 需要处理\n'+lines.join('\n')}}};
const forkRows=Array.from({length:36},(_,i)=>({repo:'demo/project-'+(i+1),defaultBranch:'main'})),fork={repo:'demo/project-24',upstream:'up/project',branch:'main',upstreamBranch:'main',ahead:0,behind:25,checkedAt:stamp};
const ci={repo:'demo/project',number:1,head,headConfirmed:true,missing:[],title:'PR 1',checkedAt:stamp,runs:[{id:1,name:'Approval workflow',status:'action',url:'https://github.com/demo/project/actions/runs/1'},{id:2,name:'Stale workflow',status:'stale',url:'https://github.com/demo/project/actions/runs/2'}],checks:[],statuses:[]};
const priorDay='2026-01-02',priorDays=Array.from({length:14},(_,i)=>new Date(Date.parse(priorDay)-(13-i)*86400000).toISOString().slice(0,10));const prior={...weekly,days:priorDays,daily:priorDays.map(date=>({date,...Object.fromEntries(keys.map(k=>[k,1]))}))};
const unified={version:1,retryAt:0,accounts:{'@demo':{forks:{rows:forkRows,checkedAt:stamp},comparisons:{'demo/project-24':fork},ci:{'demo/project#1':ci},weekly:{[priorDay]:prior,[day]:weekly}}}};
const html='<!doctype html><html><head><meta charset="utf-8"><style>html,body,#root{width:100%;height:100%;margin:0}body{font-family:Arial,sans-serif}</style></head><body><div id="root"></div><script src="/react.js"></script><script src="/dom.js"></script><script>window.__ModuleLoader__={load({factory}){const runtime=factory(()=>React);runtime.apply({on(){},slots:{inject(n,fn){fn()},register(o,r){if(o.name==="main")window.Panel=r}}});}};</script><script src="/client.js"></script><script>ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(Panel));</script></body></html>';

const calls=[];
let confirmHead=true,mode='normal',hold=false,release;
const server=http.createServer(async(q,r)=>{
 if(q.url.startsWith('/api/')){
  let buf='';for await(const c of q)buf+=c;const payload=JSON.parse(buf);calls.push(payload);
  r.setHeader('content-type','application/json');
  if(mode==='limited'){r.writeHead(429);r.end(JSON.stringify({error:'limited',retryAt:Date.parse(stamp)+60000}));return;}
  if(payload.action==='summary'){if(hold)await new Promise(resolve=>{release=resolve;});r.end(JSON.stringify({...ci,headConfirmed:confirmHead}));return;}
  assert.equal(payload.action,'jobs');assert.equal(payload.head,head);assert.equal(payload.runId,1);
  if(hold)await new Promise(resolve=>{release=resolve;});r.end(JSON.stringify({head,runId:1,jobs:[],complete:true,runStatus:'action',checkedAt:stamp}));return;
 }
 if(q.url==='/react.js')r.end(react);else if(q.url==='/dom.js')r.end(dom);else if(q.url==='/client.js')r.end(client);else{r.setHeader('content-type','text/html; charset=utf-8');r.end(html);}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:await sp.executablePath(),args:sp.args,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:850}}),errors=[];
  await page.clock.setFixedTime(new Date(stamp));
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('429'))errors.push(m.text())});
  await page.addInitScript(({inbox,unified})=>{localStorage.setItem('dsh-github-pr-report:inbox:v1',JSON.stringify(inbox));localStorage.setItem('dsh-github-pr-report:workbench:v1',JSON.stringify(unified));},{inbox,unified});
  await page.goto('http://127.0.0.1:'+server.address().port);page.setDefaultTimeout(12000);
  const btn=name=>page.getByRole('button',{name,exact:true}),date=page.locator('[data-kind=date] > button'),history=page.locator('[data-kind=history] > button'),menu=page.locator('.prr-picker-menu');
  async function wholeField(trigger,kind){
   for(const pos of ['text','middle','chevron']){
      const box=await trigger.boundingBox();assert.ok(box&&box.width>38);const x=pos==='text'?10:pos==='middle'?box.width/2:box.width-9;
      await trigger.click({position:{x,y:box.height/2}});assert.equal(await trigger.getAttribute('aria-expanded'),'true');assert.equal(await page.locator('[data-kind='+kind+'] .prr-picker-menu').count(),1);await page.keyboard.press('Escape');assert.equal(await menu.count(),0);
   }
  }
  await btn('周报').click();await wholeField(date,'date');await wholeField(history,'history');await date.click();await page.screenshot({path:'/tmp/rc8-calendar-crossyear.png',animations:'disabled'});
  assert.equal(await menu.locator('.prr-calendar-month').count(),2);
  const valid=await menu.locator('.prr-calendar-day').evaluateAll(nodes=>nodes.map(n=>n.dataset.date));
  assert.equal(valid.length,16);assert.equal(valid[0],'2025-12-21');assert.equal(valid.at(-1),'2026-01-05');
  assert.equal(await menu.locator('button[aria-current=date]').count(),1);
  assert.equal(await menu.locator('[aria-pressed=true]').count(),1);
  await menu.locator('[data-date="2025-12-21"]').click();assert.equal(await date.getAttribute('data-value'),'2025-12-21');assert.equal(await menu.count(),0);
  await history.click();await page.screenshot({path:'/tmp/rc8-history.png',animations:'disabled'});assert.equal(await menu.locator('.prr-history-row').count(),2);
  await menu.locator('[data-date="2026-01-02"]').click();assert.equal(await date.getAttribute('data-value'),'2026-01-02');assert.equal(await history.getAttribute('data-value'),'2026-01-02');
  await history.click();await menu.locator('[data-date="2026-01-04"]').click();assert.equal(await date.getAttribute('data-value'),'2026-01-04');
  await date.click();await history.click();assert.equal(await menu.count(),1);assert.equal(await menu.locator('.prr-history-row').count(),2);
  await page.locator('.prr-compact-head h1').click();assert.equal(await menu.count(),0);
  await date.focus();await page.keyboard.press('Enter');assert.equal(await menu.count(),1);assert.equal(await page.locator('.prr-calendar-day[aria-pressed=true]').evaluate(e=>e===document.activeElement),true);
  await page.keyboard.press('Escape');assert.equal(await menu.count(),0);assert.equal(await date.evaluate(e=>e===document.activeElement),true);assert.equal(calls.length,0);
  const metric=page.locator('[data-kind=metric] > button');await metric.scrollIntoViewIfNeeded();await wholeField(metric,'metric');await metric.click();await menu.locator('[data-choice=opened]').click();assert.equal(await metric.getAttribute('data-value'),'新建 PR');assert.equal(calls.length,0);
  await btn('仓库').click();const size=page.locator('[data-kind=page-size] > button');await size.scrollIntoViewIfNeeded();await wholeField(size,'page-size');await size.click();await menu.locator('[data-choice="12"]').click();assert.equal(await size.getAttribute('data-value'),'12');assert.equal(await page.locator('.prr-repo-row').count(),12);assert.equal(calls.length,0);
  await btn('CI 诊断').click();const ciSelect=page.locator('[data-kind=ci-pr] > button');await wholeField(ciSelect,'ci-pr');await ciSelect.click();await menu.locator('[data-choice="demo/project#2"]').click();assert.equal(await page.locator('.prr-ci-form input').inputValue(),'demo/project#2');assert.equal(await page.locator('.prr-ci-metrics').count(),0);
  await ciSelect.click();await menu.locator('[data-choice="demo/project#1"]').click();assert.equal(await page.locator('.prr-ci-form input').inputValue(),'demo/project#1');assert.equal(calls.length,0);
  await page.getByText('历史快照，查看任务前请先核验 CI。',{exact:true}).waitFor();assert.equal(await btn('查看任务').count(),0);
  assert.equal(await page.getByText('请先核验 CI',{exact:true}).count(),2);
  confirmHead=false;hold=true;await btn('核验 CI').click();await page.getByText('正在核验 CI',{exact:true}).first().waitFor();while(!release)await new Promise(r=>setTimeout(r,10));hold=false;release();release=null;await page.getByText('尚未确认当前提交，请重新核验 CI 后查看任务。',{exact:true}).waitFor();assert.equal(await btn('查看任务').count(),0);
  confirmHead=true;await btn('核验 CI').click();await btn('查看任务').first().waitFor();assert.equal(await btn('查看任务').count(),2);
  hold=true;await btn('查看任务').first().click();await page.getByText('正在读取任务…',{exact:true}).waitFor();while(!release)await new Promise(r=>setTimeout(r,10));hold=false;release();release=null;await page.getByText('没有执行任务，需人工操作；通常是等待审批，未确认原因。',{exact:true}).waitFor();
  assert.equal((await page.locator('.prr-ci-jobs').innerText()).includes('任务核验时间'),true);assert.equal(calls.length,3);
  mode='limited';await btn('重新核验任务').click();await page.getByText('限流冷却中',{exact:true}).first().waitFor();assert.equal(await btn('查看任务').count(),0);assert.equal(await btn('核验 CI').isDisabled(),true);assert.equal(calls.length,4);
  await btn('EN').click();assert.equal(await page.getByText('Rate-limit cooldown',{exact:true}).count(),2);
  assert.deepEqual(errors,[]);console.log('PASS: cross-year 16 UTC dates, keyboard/focus/Escape/outside, two historical snapshots offline; 15 whole-field clicks at three positions on five pickers; page size, trend and CI PR selection offline; CI historical/unconfirmed/loading/zero jobs/cooldown and EN reasons, four explicit calls only');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exit(1)});
