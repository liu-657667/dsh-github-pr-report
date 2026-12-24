// Compare simultaneous disclosures in the offline owner preview using the packaged client.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),launch=require('./chromium.cjs'),{html}=require('./preview.cjs');
const out=process.env.SILKLETTER_QA_LAYOUT_DIR||'/tmp/silkletter-layout';
const baseline=process.env.SILKLETTER_ALIGNMENT_BEFORE==='1';
fs.mkdirSync(out,{recursive:true});
const file=path.join(out,'Silkletter-preview.html');
fs.writeFileSync(file,html);
const url=pathToFileURL(file).href;
function measure(workflow){
  const box=node=>node.getBoundingClientRect();
  return [...workflow.querySelectorAll('.prr-ci-job-row')].map(row=>{
    const job=row.querySelector('details'),title=job.querySelector('summary');
    const copy=row.querySelector('.prr-ci-copy-log'),steps=[...job.querySelectorAll('.prr-ci-step')];
    const body=job.querySelector('p'),bounds=box(row),name=document.createRange();
    name.selectNodeContents(title.firstChild);
    return {id:row.dataset.ciJob,open:job.open,status:title.querySelector('.prr-chip').innerText,
      left:bounds.left,right:bounds.right,divider:[box(job).left,box(job).right],border:getComputedStyle(job).borderBottomWidth,
      link:[box(body).left,box(body).right],titleLines:new Set([...name.getClientRects()].map(r=>r.top)).size,
      overflow:Math.max(...[row,job,title,...steps].map(n=>n.scrollWidth-n.clientWidth)),
      copy:copy&&{right:box(copy).right,width:box(copy).width,text:copy.innerText,
        clear:box(copy).left>=box(title).right||box(copy).top>=box(title).bottom,
        aboveSteps:box(copy).bottom<=box(body).top},
      steps:steps.map(step=>{
        const name=box(step.firstElementChild),badge=box(step.querySelector('.prr-chip'));
        return {left:name.left,right:badge.right,stepRight:box(step).right,clear:name.right<=badge.left||name.bottom<=badge.top};
      })};
  });
}
function verify(sample){
  const {jobs:[pass,fail],lang,mode}=sample;
  assert.equal(pass.id,'871:38');assert.equal(fail.id,'871:39');
  assert.equal(pass.status,lang==='zh'?'通过':'Passed');assert.equal(fail.status,lang==='zh'?'失败':'Failed');
  assert.equal(pass.copy,null);
  assert.equal(fail.copy.text,mode==='copied'?(lang==='zh'?'已复制':'Copied'):(lang==='zh'?'复制日志链接':'Copy log link'));
  for(const job of [pass,fail]){
    assert.ok(job.open&&job.overflow<=1&&job.steps.length===3&&job.border==='1px');
    if(mode==='long')assert.ok(job.titleLines>1,'long title did not wrap');
    for(const step of job.steps)assert.ok(step.clear);
  }
  const lefts=[pass,fail].flatMap(j=>[j.left,j.divider[0],j.link[0],...j.steps.map(s=>s.left)]);
  const rights=[pass,fail].flatMap(j=>[j.right,j.divider[1],j.link[1],...j.steps.flatMap(s=>[s.right,s.stepRight])]);
  sample.leftError=Math.max(...lefts)-Math.min(...lefts);
  sample.rightError=Math.max(...rights,fail.copy.right)-Math.min(...rights,fail.copy.right);
  sample.badgeError=Math.abs(pass.steps.at(-1).right-fail.steps[0].right);
  sample.lineError=Math.abs(pass.divider[1]-fail.divider[1]);
  if(!baseline){
    assert.ok(sample.leftError<=.5&&sample.rightError<=.5,JSON.stringify(sample));
    assert.ok(fail.copy.clear&&fail.copy.aboveSteps,JSON.stringify(sample));
  }
}
(async()=>{
  const browser=await launch(),samples=[],errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1200,height:1100},deviceScaleFactor:2,locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce',serviceWorkers:'block'});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.name));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.type());});
    await page.route('**/*',r=>{if(r.request().url()===url)return r.continue();errors.push('External request');return r.abort();});
    await page.clock.setFixedTime(new Date('2026-01-06T02:00:00Z'));
    await page.addInitScript(()=>{
      window.copies=[];
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{copies.push(text);}}});
    });
    await page.goto(url);
    const dpr=await page.evaluate(()=>devicePixelRatio);
    assert.equal(dpr,2);
    const button=name=>page.getByRole('button',{name,exact:true});
    await page.getByRole('navigation').getByRole('button',{name:'CI 诊断',exact:true}).click();
    await button('核验 CI').click();
    await button('查看任务').click();
    const workflow=page.locator('[data-ci-record="runs:871"]'),copy=workflow.locator('.prr-ci-copy-log');
    const frame=page.locator('.prr-frame');
    for(const id of [38,39])await workflow.locator('[data-ci-job="871:'+id+'"] summary').click();
    async function sample(lang,width,mode){
      const data={lang,width,mode,dpr,jobs:await workflow.evaluate(measure)};
      verify(data);samples.push(data);
      if([390,768,1200].includes(width)&&mode!=='copied'){
        await frame.evaluate(f=>{
          const row=f.querySelector('[data-ci-record="runs:871"]');
          f.scrollTop+=row.getBoundingClientRect().top-f.getBoundingClientRect().top-6;
        });
        await frame.screenshot({path:path.join(out,'align-'+lang+'-'+width+'-'+mode+'.png'),animations:'disabled',scale:'css'});
      }
    }
    for(const long of [false,true]){
      if(long){
        // A second explicit jobs request stress-tests wrapping of real text nodes.
        await page.evaluate(()=>{
          const respond=window.fetch;
          window.fetch=async(...args)=>{
            const result=await respond(...args),data=await result.json();
            for(const job of data.jobs){
              job.name=(job.name+' / '+('toolchain-linux-macos-'.repeat(12))).slice(0,240);
              job.steps[1].name='Build'+'x'.repeat(235);
            }
            return Response.json(data);
          };
        });
        await workflow.locator('.prr-ci-actions button').click();
        await workflow.locator('summary').filter({hasText:/toolchain-linux/}).first().waitFor();
      }
      for(const lang of ['zh','en']){
        if(lang==='en')await button('EN').click();
        else if(long)await button('中').click();
        for(const width of [360,390,680,681,768,1024,1200,1440,1728]){
          await page.setViewportSize({width,height:width<=680?1340:1100});
          await page.emulateMedia({colorScheme:width===768?'dark':'light'});
          await page.evaluate(()=>document.fonts.ready);
          await sample(lang,width,long?'long':'normal');
          if(!long){
            await copy.click();
            await copy.getByText(lang==='zh'?'已复制':'Copied',{exact:true}).waitFor();
            await sample(lang,width,'copied');
            await workflow.locator('.prr-ci-record-head b').click();
          }
        }
      }
    }
    const actions=await page.evaluate(()=>receipts.map(r=>r.action));
    assert.deepEqual(actions,['summary','jobs','jobs']);
    assert.ok(await page.evaluate(()=>copies.length===18&&copies.every(v=>v==='https://github.com/demo/ink-calendar/actions/runs/871/job/39')));
    assert.deepEqual(errors,[]);
    const max=key=>Math.max(...samples.map(s=>s[key]));
    if(baseline)assert.ok(max('lineError')>100&&max('badgeError')>100);
    fs.writeFileSync(path.join(out,'ci-job-alignment.json'),JSON.stringify(samples,null,2)+'\n');
    console.log(baseline?'Baseline':'PASS:',samples.length,'simultaneous job pairs, max errors in CSS px, left',max('leftError'),'right',max('rightError'),'adjacent badges',max('badgeError'),'dividers',max('lineError'),'; 18 isolated copies, three explicit requests.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
