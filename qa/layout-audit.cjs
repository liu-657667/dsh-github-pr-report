const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const launch=require('./chromium.cjs');
const {react,dom,client}=require('./fixture-runtime.cjs');
const stamp=new Date().toISOString(),head='a'.repeat(40),login='demo',day=new Date(Date.parse(stamp)-86400000).toISOString().slice(0,10);
const keys=['commits','opened','merged','releases'];const days=Array.from({length:14},(_,i)=>new Date(Date.parse(day)-(13-i)*86400000).toISOString().slice(0,10));
const weekly={login,checkedAt:stamp,days,daily:days.map((date,i)=>({date,...Object.fromEntries(keys.map((k,j)=>[k,(i+j)%7===0?0:(i+1)*(j+1)]))})),totals:Object.fromEntries(keys.map(k=>[k,{current:0,previous:0,complete:true,available:true}])),repositories:[],recent:{merged:[],releases:[]}};
const seen={},unread={},lines=[];
for(let i=1;i<=100;i++){const id='demo/project#'+i;seen[id]={state:'open',ci:'failed',conflict:false,verifiedAt:{ci:stamp}}; unread[id]={title:'PR '+i,changes:{ci:'CI 作业失败'}};lines.push('- ['+id+'](https://github.com/demo/project/pull/'+i+') PR '+i+'：CI 作业失败');}
const inbox={login,accounts:{'@demo':{seen,unread,checkedAt:stamp,report:'# GitHub PR 报告：@demo\n生成时间（UTC）：'+stamp+'\n## 需要处理\n'+lines.join('\n')}}};
const forkRows=Array.from({length:36},(_,i)=>({repo:'demo/project-'+(i+1),defaultBranch:'main'})),fork={repo:'demo/project-24',upstream:'up/project',branch:'main',upstreamBranch:'main',ahead:0,behind:25,checkedAt:stamp};
const ci={repo:'demo/project',number:1,head,headConfirmed:true,missing:[],title:'PR 1',checkedAt:stamp,runs:[{id:1,name:'Cancelled workflow',status:'cancelled',url:'https://github.com/demo/project/actions/runs/1'},{id:2,name:'Stale workflow',status:'stale',url:'https://github.com/demo/project/actions/runs/2'}],checks:[],statuses:[]};
forkRows[0]={repo:'demo/opentelemetry-java-instrumentation',defaultBranch:'main'};
forkRows[1]={repo:'demo/'+('unusually-long-repository-name-'.repeat(3))+'end',defaultBranch:'feature/extended-branch-name'};
const firstFork={...fork,repo:forkRows[0].repo,upstream:'upstream/opentelemetry-java-instrumentation'};
const unified={version:1,retryAt:0,accounts:{'@demo':{forks:{rows:forkRows,checkedAt:stamp},comparisons:{'demo/project-24':fork,[firstFork.repo]:firstFork},ci:{'demo/project#1':ci},weekly:{[day]:weekly}}}};
const html='<!doctype html><html><head><meta charset="utf-8"><style>html,body,#root{width:100%;height:100%;margin:0}body{font-family:Arial,sans-serif}</style></head><body><div id="root"></div><script src="/react.js"></script><script src="/dom.js"></script><script>window.__ModuleLoader__={load({factory}){const runtime=factory(()=>React);runtime.apply({on(){},slots:{inject(n,fn){fn()},register(o,r){if(o.name==="main")window.Panel=r}}});}};</script><script src="/client.js"></script><script>ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(Panel));</script></body></html>';
let requests=[];const server=http.createServer((q,r)=>{if(q.url.startsWith('/api/')){requests.push(q.url);r.writeHead(429,{'content-type':'application/json'});r.end(JSON.stringify({error:'limited',retryAt:Date.now()+60000}));return;}if(q.url==='/react.js')r.end(react);else if(q.url==='/dom.js')r.end(dom);else if(q.url==='/client.js')r.end(client);else{r.setHeader('content-type','text/html; charset=utf-8');r.end(html);}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await launch();
 try{
 const page=await browser.newPage({viewport:{width:1200,height:850}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('429'))errors.push(m.text())});
 await page.addInitScript(({inbox,unified})=>{if(!localStorage.getItem('fixture')){localStorage.setItem('fixture','yes');localStorage.setItem('dsh-github-pr-report:inbox:v1',JSON.stringify(inbox));localStorage.setItem('dsh-github-pr-report:workbench:v1',JSON.stringify(unified));}},{inbox,unified});
 const origin='http://127.0.0.1:'+server.address().port;
 await page.route('**/*',route=>{
   if(new URL(route.request().url()).origin===origin)return route.continue();
   errors.push('External request blocked');return route.abort();
 });
 await page.goto(origin);
 const button=(name)=>page.getByRole('button',{name,exact:true});
 await page.getByText('100 条 PR 有未读变化').waitFor();

 const out=process.env.SILKLETTER_QA_LAYOUT_DIR||'/tmp/silkletter-layout';fs.mkdirSync(out,{recursive:true});
 if(process.env.SILKLETTER_LAYOUT_ONLY_EMPTY){
   await page.evaluate(({inbox,stamp})=>{
     const a=inbox.accounts['@demo'];a.unread={};
     a.seen['demo/project#1'].verifiedAt={ci:stamp,review:stamp};
     localStorage.setItem('dsh-github-pr-report:inbox:v1',JSON.stringify(inbox));
   },{inbox,stamp});
   await page.reload();
   await page.getByText('没有未读变化。下面是上次扫描发现的待处理项。',{exact:true}).waitFor();
   const details=page.locator('.prr-ink-content .prr-select').first();
   await details.click();
   const values=await page.locator('.prr-focus .prr-freshness dd').allTextContents();
   assert.equal(values.length,3);assert.match(values[0],/^已核实/);assert.equal(values[1],'本次未核实');assert.match(values[2],/^已核实/);
   assert.ok(values.every(x=>!x.startsWith('；')));
   const pairs=await page.locator('.prr-focus >dl dd').evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().left));
   assert.equal(pairs.length,6);assert.ok(pairs.every(n=>Math.abs(n-pairs[0])<=1.1));
   const inset=await details.evaluate(n=>{const p=n.parentElement,r=n.getBoundingClientRect(),b=p.getBoundingClientRect(),style=getComputedStyle(p);return {left:parseFloat(style.paddingLeft),right:b.right-r.right-parseFloat(style.borderRightWidth)}});
   assert.ok(Math.abs(inset.left-inset.right)<=1.1,'card symmetric interior action inset '+JSON.stringify(inset));

   await page.locator('.prr-frame').evaluate(el=>el.scrollTop=0);
   await page.screenshot({path:out+'/inbox-no-unread.png',animations:'disabled'});
   // Single-column wide detail view mirrors the user's screenshot. Verify the
   // action belongs to CI rather than consuming an unrelated standalone row.
   await page.setViewportSize({width:1024,height:850});
   const panel=page.locator('.prr-focus');
   const row=panel.locator('.prr-focus-ci-value');
   const action=row.locator('button');
   assert.equal(await action.count(),1);
   const b=await action.boundingBox(),r=await row.boundingBox(),v=await row.locator('span').boundingBox();
   assert.ok(Math.abs((b.x+b.width)-(r.x+r.width))<=1.1);
   assert.ok(Math.abs((b.y+b.height/2)-(v.y+v.height/2))<=2.5);
   assert.ok(b.width<160&&b.height<=32.1);
   await panel.screenshot({path:out+'/detail-ci-inline.png',animations:'disabled'});
   await action.click();
   await page.getByRole('heading',{name:'CI 诊断',exact:true}).waitFor();
   assert.equal(await page.getByRole('textbox',{name:'公开 PR 地址或仓库#编号'}).inputValue(),'demo/project#1');


   assert.equal(requests.length,0);assert.deepEqual(errors,[]);
   console.log('PASS: zero unread / saved attention, CI and review verified, merge unverified, aligned labels and values; no API request');
   return;
 }

 const nav=page.locator('.prr-work-links .prr-work-link');
 await page.getByText('100 条 PR 有未读变化').waitFor();
 const layouts=[],popovers=[];
 async function recordPopup(kind,lang,width){
   const value=await page.locator('.prr-picker-menu').evaluate(n=>{
     const rect=n.getBoundingClientRect(),frame=n.closest('.prr-frame').getBoundingClientRect();
     const covered=[.15,.5,.85].some(k=>!n.contains(document.elementFromPoint(rect.left+rect.width*k,rect.top+rect.height*.5)));
     return {width:rect.width,height:rect.height,left:rect.left,top:rect.top,roomAbove:rect.top-frame.top,roomBelow:frame.bottom-rect.bottom,
       covered,horizontalOverflow:n.scrollWidth-n.clientWidth,background:getComputedStyle(n).backgroundColor};
   });
   assert.ok(value.horizontalOverflow<=1&&!value.covered&&value.background.startsWith('rgb('),JSON.stringify({kind,lang,width,value}));
   popovers.push({kind,lang,width,popup:value});
 }
 const mod=['inbox','repos','ci','weekly'];
 // Retain the largest observed deviation for each assertion in each layout.
 let alignment;
 function near(a,b,label,tolerance=1.1){
   const error=Math.abs(a-b);
   alignment[label]=Math.max(error,alignment[label]||0);
   assert.ok(error<=tolerance,label+' '+a+' vs '+b);
 }
 const boxes=selector=>page.locator(selector+':visible').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {text:n.textContent,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,cy:r.top+r.height/2}}));
 const group=async(selector,prop,label)=>{const r=await boxes(selector);assert.ok(r.length>=2,label+' missing');r.forEach(v=>near(v[prop],r[0][prop],label));return r};
 for(const lang of ['zh','en']){
  if(lang==='en')await button('EN').click();
  for(const width of [1440,1200,1024,768,390]){
   await page.setViewportSize({width,height:850});
   let titleX, rightX;
   for(let i=0;i<4;i++){
    alignment={};
    await nav.nth(i).click();await page.locator('.prr-frame').evaluate(el=>el.scrollTop=0);
    const headline=(await boxes('.prr-frame h1'))[0];
    const header=(await boxes('.prr-compact-head'))[0]; const left=header.left,right=header.right;
    if(rightX===undefined)rightX=right;else near(rightX,right,lang+' '+width+' right page rail');
    near(left,headline.left,'heading left rail');
    // Only mixed display text receives the optical baseline correction; no
    // transform/margin changes to the surrounding headings or right rails.
    const mixed=await page.locator('.prr-heading-latin:visible').evaluateAll(ns=>ns.map(n=>{
      const cs=getComputedStyle(n),card=n.parentElement,han=card.textContent.match(/[\u3400-\u9fff]+/g).join('');
      const ctx=document.createElement('canvas').getContext('2d');ctx.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;
      const center=t=>{const m=ctx.measureText(t);return (m.actualBoundingBoxDescent-m.actualBoundingBoxAscent)/2;};
      const font=parseFloat(cs.fontSize),delta=center(han)-center(n.textContent);
      return {text:n.textContent,px:parseFloat(cs.top),font,label:card.textContent,delta,expected:Math.max(-font*.15,Math.min(font*.15,delta))};
    }));
    if(lang==='en')assert.equal(mixed.length,0,'English headings must not shift');
    else {
      assert.ok(mixed.some(n=>n.label==='CI 诊断'),'mixed nav label');
      if(i===1)assert.ok(mixed.some(n=>n.label==='远端 Fork'&&n.text==='Fork'),'mixed repository title');
      if(i===2)assert.equal(mixed.filter(n=>n.label==='CI 诊断').length,2,'CI nav and headline');
      for(const n of mixed){assert.ok(Math.abs(n.px-n.expected)<=.08,'optical offset '+JSON.stringify(n));}
    }
    assert.ok(headline,mod[i]+' headline');
    if(titleX===undefined)titleX=headline.left;else near(titleX,headline.left,lang+' '+width+' page rail');
    const dims=await page.evaluate(()=>{const f=document.querySelector('.prr-frame'),p=document.querySelector('.prr-workbench');return {viewport:innerWidth,body:document.body.scrollWidth,paper:p.scrollWidth,frame:f.scrollWidth,client:f.clientWidth}});
    assert.ok(dims.body<=dims.viewport+1&&dims.paper<=dims.viewport+1&&dims.frame<=dims.client+1.1,lang+' '+width+' '+mod[i]+' overflow '+JSON.stringify(dims));
    const type=await page.evaluate(()=>Object.fromEntries(['.prr-compact-head h1','.prr-compact-head .prr-byline','.prr-compact-head .prr-button','.prr-unified .prr-section-head button','.prr-focus dt','.prr-focus dd','.prr-freshness dd','.prr-picker-trigger','.prr-chip'].flatMap(sel=>{
      const n=Array.from(document.querySelectorAll(sel)).find(e=>e.getClientRects().length);
      if(!n)return [];
      const cs=getComputedStyle(n);return [[sel,{font:cs.fontSize,lineHeight:cs.lineHeight,weight:cs.fontWeight,height:n.getBoundingClientRect().height}]];
    })));
    for(const [selector,style] of Object.entries(type)){
      if(selector==='.prr-compact-head h1')near(parseFloat(style.font),Math.max(27,Math.min(41,width*.04)),'heading font',.05);
      else assert.equal(style.font,'12px',selector+' typography');
    }
    layouts.push({lang,width,module:mod[i],left,right,dims,type,mixed,alignment});
    if(i===0){
      const account=await group('.prr-account button','height','account height');await group('.prr-account button','width','account width');await group('.prr-account button','top','account top');near(account[0].height,36,'account height token');
      near((await boxes('.prr-inbox-search input'))[0].left,headline.left,'inbox search left');
      const refresh=(await boxes('.prr-account-actions >button'))[1];near(refresh.right,right,'account action right rail');
      const exp=(await boxes('.prr-unified .prr-section-head > button'))[0];near(exp.right,right,'expand right rail');near(exp.height,36,'expand control height');
      const expFont=await page.locator('.prr-unified .prr-section-head > button').evaluate(n=>getComputedStyle(n).fontSize);
      assert.equal(expFont,'12px','expand typography');
      await page.locator('.prr-unified .prr-section-head > button').click();
      for(const b of await boxes('.prr-unified .prr-row-head > button')) near(b.right,right,'unified row right rail');
      await page.locator('.prr-unified .prr-section-head > button').click();
      const pag=await boxes('.prr-inbox-tools .prr-pagination > button');near(pag.at(-1).right,right,'inbox pagination end');
      const focus=(await boxes('.prr-focus'))[0],verify=page.locator('.prr-focus .prr-freshness');
      assert.equal(await verify.locator('dt').count(),3);assert.equal(await verify.locator('dd').count(),3);
      await group('.prr-focus .prr-freshness dt','left','freshness labels');
      await group('.prr-focus >dl dd','left','detail and freshness values shared rail');
      await group('.prr-focus >dl dt','left','detail and freshness labels shared rail');
      for(const el of await page.locator('.prr-inbox-item').all()){const box=await el.boundingBox(),actions=await el.locator(':scope >div:last-child').boundingBox();const padding=await el.evaluate(n=>parseFloat(getComputedStyle(n).paddingRight)+parseFloat(getComputedStyle(n).borderRightWidth));near(actions.x+actions.width,box.x+box.width-padding,'inbox row action right rail');}
      for(const value of await verify.locator('dd').allTextContents())assert.ok(!/^[；;]/.test(value),'no leading separator');
      const ciAction=(await boxes('.prr-focus-ci-value >button'))[0],ciValue=(await boxes('.prr-focus-ci-value >span'))[0],ciRow=(await boxes('.prr-focus-ci-value'))[0],ciLabel=(await boxes('.prr-focus-status >dt'))[0];
      near(ciAction.right,focus.right,'CI contextual action right rail');
      near(ciAction.height,32,'CI compact contextual control height');
      assert.ok(ciAction.width < 160,'CI contextual control no inflated width');
      assert.ok(ciAction.top>=ciRow.top-1.1 && ciAction.bottom<=ciRow.bottom+1.1,'action contained in its CI status row');
      near(ciLabel.top,ciValue.top,'CI status label and value baseline');
      if(ciAction.top<ciValue.bottom&&ciAction.bottom>ciValue.top)near(ciAction.cy,ciValue.cy,'CI compact action and text center');
      assert.ok(ciAction.bottom<(await boxes('.prr-focus .prr-freshness'))[0].top,'action precedes timestamps');
      await page.locator('.prr-inbox-tabs button').last().click();
      const report=(await boxes('.prr-ink-content'))[0],reportTools=await boxes('.prr-report-tools button');
      near(reportTools.at(-1).right,report.right,'report actions right rail');
      near(reportTools[0].height,reportTools[1].height,'report buttons equal height');
      await page.locator('.prr-inbox-tabs button').first().click();

    }
    if(i===1){
      const heads=await boxes('.prr-section-actions > h2'),actions=await boxes('.prr-section-actions > button'),rowButtons=await boxes('.prr-repo-row > button');
      assert.equal(heads.length,2);assert.equal(actions.length,2);assert.ok(rowButtons.length>=2);
      if(process.env.SILKLETTER_LAYOUT_BASELINE){console.log(JSON.stringify({heads,actions,rowButtons}));return;}
      [...actions,...rowButtons].forEach(b=>{near(b.right,actions[0].right,'repository action right edge');near(b.width,176,'action width');near(b.height,36,'action height');});
      heads.forEach((h,j)=>{near(h.left,headline.left,'section left edge');if(actions[j].top<h.bottom&&actions[j].bottom>h.top)near(h.cy,actions[j].cy,'title/action center');});
      const rowNames=await boxes('.prr-repo-row > div > b');rowNames.forEach((n,j)=>{near(n.left,headline.left,'repo title left');if(width>520&&n.height<=36.1)near(n.cy,rowButtons[j].cy,'row title/action center');});
      near((await boxes('.prr-fork-filter input'))[0].left,headline.left,'repo search left');
      await group('.prr-pagination > .prr-button','width','repo pagination width');
      near(actions[0].right,right,'repo header right rail');
      near((await boxes('.prr-fork-count'))[0].right,right,'fork count right rail');
      const repoPg=await boxes('.prr-pagination >button');near(repoPg.at(-1).right,right,'repository pagination right rail');
      near((await boxes('.prr-pagination >.prr-page-size'))[0].left,left,'repository pagination left rail');
      const sizePick=page.locator('[data-kind=page-size] > button');await sizePick.click();const sizePop=page.locator('.prr-picker-menu');await sizePop.waitFor();await recordPopup('page-size',lang,width);
      const sr=await sizePop.boundingBox(),sf=await page.locator('.prr-frame').boundingBox();assert.ok(sr.x>=0&&sr.x+sr.width<=width+1&&sr.y>=sf.y-1&&sr.y+sr.height<=sf.y+sf.height+1,'page size popover within frame '+JSON.stringify(sr));assert.equal(await sizePop.locator('.prr-choice-row').count(),3);
      await page.keyboard.press('Escape');await page.locator('.prr-frame').evaluate(el=>el.scrollTop=0);

    }
    if(i===2){
      const [inp]=(await boxes('.prr-ci-form input')),[sel]=(await boxes('.prr-ci-select .prr-picker-trigger')),[action]=(await boxes('.prr-ci-form button[type=submit]'));
      near(sel.left,left,'CI select left rail');near(inp.height,36,'CI field height');near(sel.height,36,'CI select height');
      if(inp.left>sel.left+1){near(inp.bottom,action.bottom,'CI form bottom');near(sel.bottom,inp.bottom,'CI select and input aligned');assert.ok(sel.width<=288.1,'CI select compact');}
      else{near(inp.left,sel.left,'CI stacked input edge');near(inp.width,sel.width,'CI stacked width');assert.ok(inp.top>sel.bottom,'CI stacked order');}
      const ciPick=page.locator('[data-kind=ci-pr] > button');await ciPick.click();const ciPop=page.locator('.prr-picker-menu');await ciPop.waitFor();await recordPopup('ci-pr',lang,width);assert.equal(await ciPop.locator('[aria-pressed=true]').count(),1);
      const cr=await ciPop.boundingBox(),cf=await page.locator('.prr-frame').boundingBox();assert.ok(cr.x>=0&&cr.x+cr.width<=width+1&&cr.y>=cf.y-1&&cr.y+cr.height<=cf.y+cf.height+1,'CI picker overflow '+JSON.stringify(cr));if(lang==='zh'&&(width===1200||width===390))await page.screenshot({path:out+'/ci-picker-'+width+'.png',animations:'disabled'});
      await page.keyboard.press('Escape');assert.equal(await ciPop.count(),0);
      const heads=await page.locator('.prr-ci-record-head:visible').evaluateAll(nodes=>nodes.map(head=>{
        const bounds=head.getBoundingClientRect();
        const items=Array.from(head.children,n=>{
          const r=n.getBoundingClientRect(),style=getComputedStyle(n),text=document.createRange();
          text.selectNodeContents(n);
          const inset=['paddingLeft','paddingRight','borderLeftWidth','borderRightWidth'].reduce((sum,k)=>sum+parseFloat(style[k]),0);
          return {kind:n.matches('.prr-chip')?'status':n.localName,left:r.left,right:r.right,top:r.top,bottom:r.bottom,
            cy:r.top+r.height/2,width:r.width,textWidth:text.getBoundingClientRect().width,inset,
            clipped:n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1};
        });
        return {left:bounds.left,right:bounds.right,items};
      }));
      assert.equal(heads.length,ci.runs.length,'CI record headers');
      for(const head of heads){
        assert.deepEqual(head.items.map(item=>item.kind),['b','status','small']);
        near(head.left,left,'CI record left rail');
        let previous,lineBottom;
        for(const item of head.items){
          assert.ok(item.textWidth>0&&!item.clipped&&item.right<=head.right+1.1,'CI heading content visible '+JSON.stringify(item));
          // A growing title or a full-width, right-aligned label would hide a large gap between the actual words.
          near(item.width-item.inset,item.textWidth,'CI compact '+item.kind);
          if(previous&&item.top<previous.bottom&&item.bottom>previous.top){
            near(item.left-previous.right,6,'CI inline '+item.kind+' gap',.25);
            near(item.cy,previous.cy,'CI inline vertical center');
          }else{
            near(item.left,head.left,'CI group line start');
            if(previous){
              assert.ok(previous.right+6+item.width>head.right-1.1,'CI item wrapped despite available space');
              near(item.top-lineBottom,4,'CI wrapped line gap');
            }
          }
          lineBottom=Math.max(lineBottom??item.bottom,item.bottom);
          previous=item;
        }
      }
      const cardNumbers=await group('.prr-ci-metrics .prr-repo-status','top','CI metric value baseline');
      near(action.right,right,'CI query right rail');
      const metrics=await boxes('.prr-ci-metrics .prr-repo-metric');near(metrics[0].left,left,'CI card left');near(metrics.at(-1).right,right,'CI card right');
      const cp=await boxes('.prr-pagination >button');near(cp.at(-1).right,right,'CI pagination right');
      near((await boxes('.prr-pagination >span'))[0].left,left,'CI pagination left');
      for(const b of await boxes('.prr-ci-actions >.prr-ci-job-unavailable'))near(b.right,right,'CI jobs unavailable right rail');assert.equal(await page.locator('.prr-ci-actions button').count(),0);
      for(const a of await boxes('.prr-ci-actions >a'))near(a.left,left,'CI logs left rail');

    }
    if(i===3){
      const date=await group('.prr-week-controls .prr-picker-trigger','height','weekly date height');
      await group('.prr-week-controls .prr-picker-trigger','width','weekly date width');
      await group('.prr-week-controls .prr-picker-trigger','top','weekly date align');
      near(date[0].left,left,'week date left rail');near(date[1].right,right,'week history right rail');assert.ok(date[0].width<=220.1,'date field compact');
      for(const kind of ['date','history']){
        const trigger=page.locator('[data-kind='+kind+'] > button');await trigger.click();const pop=page.locator('.prr-picker-menu');await pop.waitFor();await recordPopup(kind,lang,width);
        const rect=await pop.boundingBox(),wf=await page.locator('.prr-frame').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width+1&&rect.width<=288.1&&rect.y>=wf.y-1&&rect.y+rect.height<=wf.y+wf.height+1,'popup compact/overflow '+kind+' '+JSON.stringify(rect));
        assert.equal(await pop.locator('[aria-pressed=true]').count(),1);assert.equal(await pop.locator(kind==='date'?'.prr-calendar-day':'.prr-history-row').count(),kind==='date'?16:1);
        const overflow=await pop.evaluate(el=>el.scrollWidth>el.clientWidth+1);assert.equal(overflow,false,'picker horizontal overflow '+kind);
        if(lang==='zh'&&(width===1200||width===390))await page.screenshot({path:out+'/weekly-'+kind+'-'+width+'.png',animations:'disabled'});
        await page.keyboard.press('Escape');assert.equal(await pop.count(),0);
      }

      near((await boxes('.prr-section-actions >button'))[0].right,right,'week generate right rail');
      near((await boxes('.prr-trend-head .prr-picker-trigger'))[0].right,right,'week trend right rail');
      const metricPick=page.locator('[data-kind=metric] > button');await metricPick.click();const metricPop=page.locator('.prr-picker-menu');await metricPop.waitFor();await recordPopup('metric',lang,width);
      const mr=await metricPop.boundingBox(),mf=await page.locator('.prr-frame').boundingBox();assert.ok(mr.x>=0&&mr.x+mr.width<=width+1&&mr.y>=mf.y-1&&mr.y+mr.height<=mf.y+mf.height+1,'trend popover within frame '+JSON.stringify(mr));assert.equal(await metricPop.locator('.prr-choice-row').count(),4);
      await page.keyboard.press('Escape');await page.locator('.prr-frame').evaluate(el=>el.scrollTop=0);
      await group('.prr-week-barline >span','right','week chart numbers right');
      const cards=await boxes('.prr-week-metrics .prr-repo-metric');near(cards[0].left,left,'weekly card left');near(cards.at(-1).right,right,'weekly card right');

      const exp=await group('.prr-export-actions button','width','export width');await group('.prr-export-actions button','height','export height');near(exp.at(-1).right,right,'export right rail');
      const metrics=await boxes('.prr-week-metrics .prr-repo-status');const rows=new Map();for(const x of metrics){const key=Math.round(x.top);rows.set(key,(rows.get(key)||0)+1);}assert.ok([...rows.values()].every(n=>n===2||n===4),'weekly metric value alignment '+JSON.stringify(metrics));
    }
    if(lang==='zh'&&(width===1200||width===390||width===1024))await page.screenshot({path:out+'/'+mod[i]+'-'+width+'.png',animations:'disabled'});
    console.log('PASS',lang,width,mod[i]);
   }
  }
 }
 assert.equal(layouts.length,40);assert.equal(popovers.length,50);
 fs.writeFileSync(out+'/measurements.json',JSON.stringify({layouts,popovers},null,2)+'\n');
 assert.equal(requests.length,0);assert.deepEqual(errors,[]);console.log('PASS: 40 layout states, 50 opaque unobstructed picker states, no horizontal overflow or unexpected requests/errors');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exit(1)});
