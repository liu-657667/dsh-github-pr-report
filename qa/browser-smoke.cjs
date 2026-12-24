const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const {chromium}=require('playwright');
const sp=require('@sparticuz/chromium').default;
const react=fs.readFileSync(require('node:path').join(require('node:path').dirname(require.resolve('react')),'umd/react.development.js')),dom=fs.readFileSync(require('node:path').join(require('node:path').dirname(require.resolve('react-dom')),'umd/react-dom.development.js')),client=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'../client/client.js'));
const stamp=new Date().toISOString(),head='a'.repeat(40),login='demo',day=new Date(Date.parse(stamp)-86400000).toISOString().slice(0,10);
const keys=['commits','opened','merged','releases'];const days=Array.from({length:14},(_,i)=>new Date(Date.parse(day)-(13-i)*86400000).toISOString().slice(0,10));
const weekly={login,checkedAt:stamp,days,daily:days.map(date=>({date,...Object.fromEntries(keys.map(k=>[k,0]))})),totals:Object.fromEntries(keys.map(k=>[k,{current:0,previous:0,complete:true,available:true}])),repositories:[],recent:{merged:[],releases:[]}};
const seen={},unread={},lines=[];
for(let i=1;i<=100;i++){const id='demo/project#'+i;seen[id]={state:'open',ci:'failed',conflict:false,verifiedAt:{ci:stamp}}; unread[id]={title:'PR '+i,changes:{ci:'CI 作业失败'}};lines.push('- ['+id+'](https://github.com/demo/project/pull/'+i+') PR '+i+'：CI 作业失败');}
const inbox={login,accounts:{'@demo':{seen,unread,checkedAt:stamp,report:'# GitHub PR 报告：@demo\n生成时间（UTC）：'+stamp+'\n## 需要处理\n'+lines.join('\n')}}};
const forkRows=Array.from({length:36},(_,i)=>({repo:'demo/project-'+(i+1),defaultBranch:'main'})),fork={repo:'demo/project-24',upstream:'up/project',branch:'main',upstreamBranch:'main',ahead:0,behind:25,checkedAt:stamp};
const ci={repo:'demo/project',number:1,head,headConfirmed:true,missing:[],title:'PR 1',checkedAt:stamp,runs:[{id:1,name:'Cancelled workflow',status:'cancelled',url:'https://github.com/demo/project/actions/runs/1'},{id:2,name:'Stale workflow',status:'stale',url:'https://github.com/demo/project/actions/runs/2'}],checks:[],statuses:[]};
const unified={version:1,retryAt:0,accounts:{'@demo':{forks:{rows:forkRows,checkedAt:stamp},comparisons:{'demo/project-24':fork},ci:{'demo/project#1':ci},weekly:{[day]:weekly}}}};
const html='<!doctype html><html><head><meta charset="utf-8"><style>html,body,#root{width:100%;height:100%;margin:0}body{font-family:Arial,sans-serif}</style></head><body><div id="root"></div><script src="/react.js"></script><script src="/dom.js"></script><script>window.__ModuleLoader__={load({factory}){const runtime=factory(()=>React);runtime.apply({on(){},slots:{inject(n,fn){fn()},register(o,r){if(o.name==="main")window.Panel=r}}});}};</script><script src="/client.js"></script><script>ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(Panel));</script></body></html>';
let requests=[];const server=http.createServer((q,r)=>{if(q.url.startsWith('/api/')){requests.push(q.url);r.writeHead(429,{'content-type':'application/json'});r.end(JSON.stringify({error:'limited',retryAt:Date.now()+60000}));return;}if(q.url==='/react.js')r.end(react);else if(q.url==='/dom.js')r.end(dom);else if(q.url==='/client.js')r.end(client);else{r.setHeader('content-type','text/html; charset=utf-8');r.end(html);}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:await sp.executablePath(),args:sp.args,headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1200,height:850}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('429'))errors.push(m.text())});
 await page.addInitScript(({inbox,unified})=>{if(!localStorage.getItem('fixture')){localStorage.setItem('fixture','yes');localStorage.setItem('dsh-github-pr-report:inbox:v1',JSON.stringify(inbox));localStorage.setItem('dsh-github-pr-report:workbench:v1',JSON.stringify(unified));}},{inbox,unified});
 await page.goto('http://127.0.0.1:'+server.address().port);
 const button=(name)=>page.getByRole('button',{name,exact:true});
 await page.getByText('100 条 PR 有未读变化').waitFor();
 const measure=selector=>page.locator(selector).evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {text:n.textContent,width:r.width,height:r.height,top:r.top}}));
 const accountSelector='.prr-account button';
 if(process.env.SILKLETTER_QA_BASELINE){
  console.log('RC1 account button dimensions:',JSON.stringify(await measure(accountSelector)));
  return;
 }
 function same(values,property,label){assert.ok(values.length>=2,label+' missing buttons');assert.ok(Math.max(...values.map(v=>v[property]))-Math.min(...values.map(v=>v[property]))<=1,label+': '+JSON.stringify(values));}
 async function inspectButtons(lang,width){
  await page.setViewportSize({width,height:850});
  const account=await measure(accountSelector),language=await measure('.prr-language button');
  same(account,'height','account height '+lang+' '+width);same(account,'width','account width '+lang+' '+width);same(account,'top','account alignment '+lang+' '+width);
  same(language,'height','language height');same(language,'width','language width');
  const items=await measure('.prr-inbox-item:first-of-type > div:last-child button');same(items,'height','detail/read height');same(items,'top','detail/read aligned');
  assert.equal(Math.round(account[0].height),36);
  const dims=await page.evaluate(()=>({viewport:innerWidth,body:document.body.scrollWidth,paper:document.querySelector('.prr-workbench').scrollWidth}));
  assert.ok(dims.body<=dims.viewport+1&&dims.paper<=dims.viewport+1,JSON.stringify(dims));
  console.log('Matched account controls:',lang,width,JSON.stringify(account));
 }
 for(const width of [1200,768,390])await inspectButtons('zh',width);
 await button('EN').click();
 for(const width of [390,768,1200])await inspectButtons('en',width);
 await button('中').click();
 await page.screenshot({path:process.env.SILKLETTER_QA_BUTTONS||'/tmp/silkletter-buttons.png'});
 await button('切换账号').click();const edit=await measure('.prr-form button:visible');same(edit,'height','edit controls');
 await page.getByRole('textbox',{name:'GitHub 用户名'}).fill('another');
 assert.equal(await page.locator('.prr-inbox-item').count(),0);
 await button('取消').click();await page.getByText('100 条 PR 有未读变化').waitFor();
 assert.equal(requests.length,0);
 assert.equal(await page.locator('.prr-inbox-item').count(),12);
 await page.getByRole('region',{name:'PR 分页'}).count(); // pagination is a labeled generic div
 await button('下一页').click();assert.equal(await page.locator('.prr-inbox-item').count(),12);assert.ok(await page.locator('.prr-inbox-item').first().innerText().then(t=>t.includes('demo/project#88')));
 await page.getByRole('textbox',{name:'搜索已缓存 PR'}).fill('demo/project#1');assert.equal(await page.locator('.prr-inbox-item').count(),12);
 await page.getByRole('textbox',{name:'搜索已缓存 PR'}).fill('does-not-exist');await page.getByText('没有匹配的 PR。',{exact:true}).waitFor();assert.equal(await page.locator('.prr-inbox-item').count(),0);
 await page.getByRole('textbox',{name:'搜索已缓存 PR'}).fill('');
 await button('完整报告').click();assert.equal(await page.locator('.prr-group .prr-item').count(),12);
 assert.equal(await page.locator('textarea[aria-label="报告正文"]').inputValue(),inbox.accounts['@demo'].report);
 await button('展开').click();await page.getByText('落后提交 25',{exact:false}).waitFor();
 await button('前往仓库').click();assert.equal(await page.getByRole('textbox',{name:'搜索 Fork'}).inputValue(),'demo/project-24');assert.equal(await page.locator('.prr-repo-row').count(),1);
 await button('收件箱').click();if(await button('展开').isVisible())await button('展开').click();await button('前往 CI').click();await page.getByText('历史快照，查看任务前请先核验 CI。',{exact:false}).waitFor();
 await button('待处理').click();assert.equal(await page.locator('.prr-ci-record:visible').count(),2);assert.equal(await page.getByText('请先核验 CI',{exact:true}).count(),2);assert.equal(await button('查看任务').count(),0);
 await button('周报').click();assert.equal(await page.locator('[data-kind=date] > button').getAttribute('data-value'),day);
 assert.equal(await page.getByText('核验时截止日 UTC 尚未结束',{exact:false}).count(),0);
 for(const [label,lang] of [['导出中文 Markdown','zh'],['Export English Markdown','en']]){
  const d=await Promise.all([page.waitForEvent('download'),button(label).click()]).then(x=>x[0]);
  assert.equal(d.suggestedFilename(),'silkletter-weekly-demo-'+day+'-'+lang+'.md');
  const text=fs.readFileSync(await d.path(),'utf8');assert.ok(text.includes(day));assert.doesNotMatch(text,/尚未结束|final UTC day was incomplete/);
 }
 assert.equal(requests.length,0);
 await page.locator('[data-kind=date] > button').click();assert.equal(await page.locator('.prr-calendar-day').count(),16);await page.locator('.prr-calendar-day[data-date="'+stamp.slice(0,10)+'"]').click();await page.getByText('所选日期尚未生成',{exact:false}).waitFor();
 await button('EN').click();await page.getByText('selected date has not been generated',{exact:false}).waitFor();
 await page.locator('[data-kind=history] > button').click();assert.equal(await page.locator('.prr-history-row').count(),1);assert.equal(await page.locator('.prr-history-row[aria-pressed=true]').count(),1);await page.keyboard.press('Escape');assert.equal(await page.locator('.prr-picker-menu').count(),0);assert.ok(await page.locator('[data-kind=history] > button').evaluate(b=>document.activeElement===b));
 await page.locator('[data-kind=history] > button').click();await page.locator('.prr-history-row').click();assert.equal(await page.locator('[data-kind=date] > button').getAttribute('data-value'),day);assert.equal(await page.getByText('selected date has not been generated',{exact:false}).count(),0);assert.equal(requests.length,0);
 await button('中').click();await page.locator('[data-kind=date] > button').click();await page.locator('.prr-calendar-day[data-date="'+stamp.slice(0,10)+'"]').click();
 // A real user-triggered simulated failure must preserve the historical snapshot and shared cooldown.
 await button('生成周报').click();await page.getByText('保留上次快照',{exact:false}).waitFor();assert.equal(requests.length,1);
 await button('收件箱').click();assert.equal(await button('刷新').isDisabled(),true);
 await page.reload();await page.getByText('100 条 PR 有未读变化').waitFor();assert.equal(await button('刷新').isDisabled(),true);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('dsh-github-pr-report:inbox:v1')).accounts['@demo'].report),inbox.accounts['@demo'].report);
 await button('周报').click();assert.equal(await page.locator('[data-kind=date] > button').getAttribute('data-value'),day);assert.equal(requests.length,1);
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);const dims=await page.evaluate(()=>({viewport:innerWidth,body:document.body.scrollWidth,paper:document.querySelector('.prr-workbench').scrollWidth}));assert.ok(dims.body<=dims.viewport+1,JSON.stringify(dims));assert.ok(dims.paper<=dims.viewport+1,JSON.stringify(dims));
 await page.screenshot({path:process.env.SILKLETTER_QA_NARROW||'/tmp/silkletter-narrow.png'});await page.setViewportSize({width:1200,height:850});await button('收件箱').click();await button('展开').click();await page.screenshot({path:process.env.SILKLETTER_QA_DESKTOP||'/tmp/silkletter-desktop.png'});
 await page.getByRole('button',{name:'标为已读 demo/project#100',exact:true}).click();
 await page.getByText('99 条 PR 有未读变化').waitFor();assert.equal(await page.locator('.prr-inbox-item').count(),12);
 await page.reload();await page.getByText('99 条 PR 有未读变化').waitFor();assert.equal(requests.length,1);
 assert.deepEqual(errors,[]);console.log('PASS: 100 unread and 100 report rows bounded at 12; page/search/raw report, account cancel, bilingual file export, per-item read persistence, relevant fork jump, CI filter, historical date/export disclaimer, language, partial failure, shared cooldown, reload, 390px, no JS errors; requests='+requests.length);
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exit(1)});
