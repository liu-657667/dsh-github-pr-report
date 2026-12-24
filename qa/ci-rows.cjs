// Measure the three CI record types using the same client and bridge as the preview.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {html}=require('./preview.cjs'),launch=require('./chromium.cjs');
const out=process.env.SILKLETTER_QA_LAYOUT_DIR||'/tmp/silkletter-layout';
const baseline=process.env.SILKLETTER_ROWS_BEFORE==='1',origin='http://127.0.0.1:12965/';
fs.mkdirSync(out,{recursive:true});
function seed(){
  const respond=window.fetch;
  window.fetch=async(url,opts)=>{
    const response=await respond(url,opts);
    if(!response.ok||!url.pathname.endsWith('/ci'))throw Error('Unexpected fixture request');
    const data=await response.json();
    if(data.jobs){
      data.jobs[0].name='check-plan';
      data.jobs[0].steps[1].name='Run tests · 跨年日期测试';
      if(window.jobCases)data.jobs=window.jobCases;
    }else{
      data.runs[0].name='CI';
      data.checks=[
        {id:2,name:'Build',status:'passed'},
        {id:3,name:'Integration tests',status:'running'},
        {id:4,name:'Static analysis',status:'unknown'},
        {id:5,name:'Verify packages / '+('toolchain-compatibility / '.repeat(8))+'Linux',status:'action'}
      ];
      data.statuses=[
        {id:6,name:'Preview',status:'passed'},
        {id:7,name:'Deploy · 验收环境',status:'cancelled'},
        {id:8,name:'Release'+'x'.repeat(233),status:'timeout'}
      ];
      data.runs.push({id:872,name:'Nightly '+('跨平台集成测试 '.repeat(16))+'macOS',status:'skipped',
        url:'https://github.com/demo/ink-calendar/actions/runs/872'});
    }
    return Response.json(data);
  };
}
function records(){
  const box=n=>n.getBoundingClientRect();
  return [...document.querySelectorAll('.prr-ci-record')].map(row=>{
    const head=row.querySelector('.prr-ci-record-head'),bounds=box(head);
    const [name,chip,type]=head.children;
    const rect=n=>{
      const r=box(n);
      return {x:r.left-bounds.left,y:r.top-bounds.top,w:r.width,h:r.height,
        center:r.top+r.height/2-bounds.top,overflow:n.scrollWidth-n.clientWidth};
    };
    const actions=row.querySelector('.prr-ci-actions');
    const end=actions?.lastElementChild||row.querySelector(':scope>a');
    const job=row.querySelector('.prr-ci-jobs');
    return {id:row.dataset.ciRecord,width:bounds.width,name:rect(name),chip:rect(chip),type:rect(type),
      status:chip.textContent,source:type.textContent,colors:[getComputedStyle(chip).color,getComputedStyle(chip).backgroundColor],
      muted:getComputedStyle(type).color,edge:bounds.right-box(end).right,
      actionWidth:box(end).width,task:job&&{height:box(job).height,width:box(job).width,value:job.innerText}};
  });
}
function verify(r){
  const {name,chip,type,width,id}=r;
  assert.ok(Math.abs(name.x)<=1&&Math.abs(r.edge)<=1,'record / action edges '+id);
  for(const part of [name,chip,type])assert.ok(part.overflow<=1&&part.x>=-1&&part.x+part.w<=width+1,'clipped '+id);
  assert.ok(chip.h<26&&type.h<24,'broken badge or type '+id);
  for(const [a,b] of [[name,chip],[chip,type]]){
    if(Math.abs(a.center-b.center)<1)assert.ok(Math.abs(b.x-a.x-a.w-6)<1,'inline gap '+id);
    else assert.ok(Math.abs(b.x)<1&&Math.abs(b.y-a.y-a.h-4)<1,'wrapped row '+id);
  }
  if(['runs:871','checks:2','statuses:6'].includes(id))assert.ok(Math.abs(name.center-type.center)<1,'short record on one line');
  if(['runs:872','checks:5','statuses:8'].includes(id))assert.ok(name.h>30&&chip.x<1,'long name wrap '+id);
}
function categoryText(lang,name){
  return lang==='zh'?'失败分类：'+name+'（依据步骤名称，不等同于根因）':
    'Failure category: '+name+' (based on step names, not a root cause).';
}
async function verifyPlan(job,lang,open){
  const zh=lang==='zh',failure=zh?'失败':'Failed';
  const info=await job.evaluate(details=>{
    const summary=details.querySelector('summary'),chip=summary.querySelector('.prr-chip');
    const note=summary.querySelector('.prr-ci-classification'),link=details.querySelector('a');
    const rect=note.getBoundingClientRect(),title=chip.getBoundingClientRect();
    return {open:details.open,status:chip.innerText,category:note.innerText,
      separate:rect.height>0&&rect.top>=title.bottom&&note.scrollWidth<=note.clientWidth+1,
      notices:(details.textContent.match(/根因|root cause/g)||[]).length,
      url:link.href,linkVisible:link.checkVisibility(),
      steps:[...details.querySelectorAll('.prr-ci-step .prr-chip')].map(n=>n.textContent)};
  });
  assert.deepEqual(info,{open,status:failure,category:categoryText(lang,zh?'测试步骤失败':'Test step failed'),
    separate:true,notices:1,url:'https://github.com/demo/ink-calendar/actions/runs/871/job/39',
    linkVisible:open,steps:[zh?'通过':'Passed',failure]});
}
async function verifyCases(page,workflow){
  const cases=[
    ['failed','失败','Failed','build','Compile','构建步骤失败','Build step failed'],
    ['failed','失败','Failed','setup','Install dependencies','准备步骤失败','Setup step failed'],
    ['failed','失败','Failed','failed','Run custom command'],
    ['failed','失败','Failed','test'], // A category without any supporting step.
    ['passed','通过','Passed'],['unknown','待核实','Unknown'],['timeout','超时','Timed out'],['startup','启动失败','Startup failure']
  ];
  await page.evaluate(cases=>{
    window.jobCases=cases.map(([status,,,category=status,step],i)=>({
      id:i+1,name:'Job '+(i+1),status,category,steps:step?[{name:step,status:'failed'}]:[],
      url:'https://github.com/demo/ink-calendar/actions/runs/871/job/'+(i+1)
    }));
  },cases);
  await workflow.locator('.prr-ci-actions button').click();
  await workflow.locator('[data-ci-job="871:8"]').waitFor();
  for(const lang of ['en','zh']){
    if(lang==='zh')await page.getByRole('button',{name:'中',exact:true}).click();
    const labels=await workflow.locator('.prr-ci-job-row').evaluateAll(rows=>rows.map(row=>[
      row.querySelector('summary .prr-chip').innerText,
      row.querySelector('summary .prr-ci-classification')?.innerText||'',
      !!row.querySelector('.prr-ci-copy-log')
    ]));
    assert.deepEqual(labels,cases.map(([status,zh,en,,,zhCategory,enCategory])=>[
      lang==='zh'?zh:en,zhCategory?categoryText(lang,lang==='zh'?zhCategory:enCategory):'',
      ['failed','timeout','startup'].includes(status)
    ]));
    assert.equal(await workflow.getByText(/根因|root cause/).count(),2);
  }
}
(async()=>{
 const browser=await launch(),errors=[],samples=[];
 try{
  const page=await browser.newPage({viewport:{width:1200,height:980},timezoneId:'Asia/Shanghai',locale:'zh-CN',reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.name));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.type());});
  await page.route('**/*',r=>{
    if(r.request().url()===origin)return r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
    errors.push('Unexpected traffic');return r.abort();
  });
  await page.clock.setFixedTime(new Date('2026-01-06T02:00:00Z'));
  await page.goto(origin);
  await page.locator('.prr-page').waitFor();
  await page.evaluate(seed);
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.locator('.prr-work-link').nth(2).click();
  await button('核验 CI').click();
  const workflow=page.locator('[data-ci-record="runs:871"]');
  await workflow.locator('.prr-ci-actions button').click();
  const job=workflow.locator('.prr-ci-job'),summary=job.locator('summary');
  await summary.waitFor();
  const frame=page.locator('.prr-frame');
  for(const lang of ['zh','en']){
   if(lang==='en')await button('EN').click();
   for(const width of [1200,390,360,681,768,1024,1440]){
    await page.setViewportSize({width,height:width<500?1120:980});
    await page.emulateMedia({colorScheme:width===768?'dark':'light'});
    await page.evaluate(()=>document.fonts.ready);
    const capture=async(section,id)=>{
      // Leave keyboard focus on the summary until the next pointer interaction.
      if(section==='collapsed')await workflow.locator('.prr-ci-record-head b').click();
      await frame.evaluate((f,id)=>{
        const row=f.querySelector('[data-ci-record="'+id+'"]');
        f.scrollTop+=row.getBoundingClientRect().top-f.getBoundingClientRect().top-6;
      },id);
      await frame.screenshot({path:path.join(out,'ci-rows-'+lang+'-'+width+'-'+section+'.png'),animations:'disabled'});
    };
    const save=[390,768,1200].includes(width);
    if(!baseline)await verifyPlan(job,lang,false);
    if(save)await capture('collapsed','runs:871');
    await summary.click();
    await workflow.locator('.prr-ci-step').first().waitFor();
    if(!baseline)await verifyPlan(job,lang,true);
    const items=await page.evaluate(records);
    assert.equal(items.length,9);
    assert.equal(items[0].task.value.includes('check-plan'),true);
    assert.deepEqual([...new Set(items.map(r=>r.source))],lang==='zh'?['工作流','检查','提交状态']:['Workflow','Check','Commit status']);
    if(!baseline)items.forEach(verify);
    samples.push({lang,width,items});
    if(save){
      await capture('task','runs:871');
      await capture('list','checks:2');
    }
    await summary.press('Enter');
    await workflow.locator('.prr-ci-step').first().waitFor({state:'hidden'});
   }
  }
  assert.deepEqual(await page.evaluate(()=>receipts.map(r=>r.action)),['summary','jobs']);
  if(!baseline){
    await verifyCases(page,workflow);
    assert.deepEqual(await page.evaluate(()=>receipts.map(r=>r.action)),['summary','jobs','jobs']);
    console.log('PASS: short job status, separate classification in both disclosure states, eight more bilingual jobs with one explicit refresh.');
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'ci-rows.json'),JSON.stringify(samples,null,2)+'\n');
  console.log(baseline?'Baseline':'PASS:',samples.length,'bilingual CI layouts,',samples.length*9,'records, three sources, long names and collapsed/expanded task, two explicit fixture requests for the layout matrix.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
