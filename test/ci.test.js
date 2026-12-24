import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCI, ciRoute, classify, classifyJob, validTarget} from '../lib/ci.js';
const head='1'.repeat(40), old='2'.repeat(40), base='/repos/demo/project';
const input={repo:'demo/project',number:9,action:'summary'};
const pr={head:{sha:head},base:{repo:{private:false}},title:'Example PR'};
function fixtures(overrides={}){
 const calls=[];
 const fetcher=async(url,{redirect,headers})=>{
  assert.equal(redirect,'error');assert.equal(headers.authorization,undefined);
  const u=new URL(url),p=u.pathname;assert.equal(u.origin,'https://api.github.com');calls.push(p+u.search);
  const defaults={
    [base+'/pulls/9']:pr,
    [base+'/actions/runs']:{total_count:4,workflow_runs:[
      {id:1,workflow_id:7,head_sha:head,event:'pull_request',name:'CI old attempt',status:'completed',conclusion:'failure'},
      {id:2,workflow_id:7,head_sha:head,event:'pull_request',name:'CI',status:'completed',conclusion:'success'},
      {id:3,workflow_id:8,head_sha:old,event:'pull_request',name:'Old SHA',status:'completed',conclusion:'failure'},
      {id:4,workflow_id:9,head_sha:head,event:'pull_request',name:'Approval',status:'completed',conclusion:'action_required'}]},
    [base+'/commits/'+head+'/check-runs']:{total_count:2,check_runs:[{id:10,head_sha:head,name:'Check',status:'completed',conclusion:'neutral'},{id:11,head_sha:old,name:'Stale',status:'completed',conclusion:'failure'}]},
    [base+'/commits/'+head+'/statuses']:[{id:12,context:'Build',state:'failure'},{id:13,context:'Build',state:'success'}],
    [base+'/actions/runs/4']:{id:4,head_sha:head,event:'pull_request',status:'completed',conclusion:'action_required'},
    [base+'/actions/runs/4/jobs']:{total_count:0,jobs:[]}
  };
  let v=Object.hasOwn(overrides,p)?overrides[p]:defaults[p];
  if(typeof v==='function')v=v(u,calls);
  assert.notEqual(v,undefined,'unexpected API request '+p);
  return v instanceof Response?v:Response.json(v);
 };
 return {calls,options:{fetcher,cooldown:{until:0},clock:()=>100000}};
}
test('current-head only, no automatic job/log lookups, latest workflow and status observed',async()=>{
 const {options,calls}=fixtures();const r=await inspectCI(input,options);
 assert.equal(r.head,head);assert.equal(r.headConfirmed,true);assert.deepEqual(r.missing,[]);
 assert.deepEqual(r.runs.map(x=>[x.id,x.status]),[[4,'action'],[2,'passed']]);
 assert.deepEqual(r.checks.map(x=>x.status),['neutral']);
 assert.deepEqual(r.statuses.map(x=>x.status),['passed']);
 assert.equal(calls.length,5);assert.ok(!calls.some(x=>x.includes('/jobs')||x.includes('/logs')));
});
test('no executed jobs is not test failure; on-demand checks step metadata',async()=>{
 const {options}=fixtures();const r=await inspectCI({...input,action:'jobs',runId:4,head},options);
 assert.deepEqual(r.jobs,[]);assert.equal(r.runStatus,'action');assert.equal(r.complete,true);
 const f=fixtures({[base+'/actions/runs/4/jobs']:{total_count:1,jobs:[{id:8,run_id:4,head_sha:head,name:'JUnit',status:'completed',conclusion:'failure',steps:[{name:'Run tests',status:'completed',conclusion:'failure'}]}]}});
 const result=await inspectCI({...input,action:'jobs',runId:4,head},f.options);
 assert.equal(result.jobs[0].category,'test');assert.match(result.jobs[0].url,/github\.com\/demo\/project\/actions\/runs\/4\/job\/8$/);
});
test('private repo or moved PR head stops before reading details',async()=>{
 const a=fixtures({[base+'/pulls/9']:{...pr,base:{repo:{private:true}}}});
 await assert.rejects(()=>inspectCI(input,a.options),/Public PR/);assert.equal(a.calls.length,1);
 const b=fixtures();await assert.rejects(()=>inspectCI({...input,action:'jobs',runId:4,head:old},b.options),/head changed/);assert.equal(b.calls.length,1);
 let reads=0;
 const c=fixtures({[base+'/pulls/9']:()=>++reads===1?pr:{...pr,head:{sha:old}}});
 await assert.rejects(()=>inspectCI(input,c.options),/head changed/);
});
test('run must belong to current PR and head',async()=>{
 const a=fixtures({[base+'/actions/runs/4']:{id:4,event:'pull_request',head_sha:old}});
 await assert.rejects(()=>inspectCI({...input,action:'jobs',runId:4,head},a.options),/does not match/);assert.equal(a.calls.length,2);
});
test('partial API failures are explicitly marked and never passed',async()=>{
 const {options}=fixtures({[base+'/commits/'+head+'/check-runs']:new Response('',{status:502})});
 const r=await inspectCI(input,options);assert.deepEqual(r.missing,['checks']);assert.deepEqual(r.checks,[]);
});
test('paginate checks and stop at cap, mark incomplete',async()=>{
 const {options,calls}=fixtures({[base+'/commits/'+head+'/check-runs']:u=>({total_count:400,check_runs:Array.from({length:100},(_,i)=>({id:Number(u.searchParams.get('page'))*100+i,head_sha:head,name:'Check',status:'completed',conclusion:'success'}))})});
 const r=await inspectCI(input,options);assert.equal(r.checks.length,300);assert.ok(r.missing.includes('checks'));assert.equal(calls.filter(x=>x.includes('check-runs')).length,3);
});
test('classification is conservative and separates skipped / cancelled / timeout',()=>{
 assert.equal(classify('completed','skipped'),'skipped');assert.equal(classify('completed','cancelled'),'cancelled');
 assert.equal(classify('completed','timed_out'),'timeout');assert.equal(classify('completed','unrecognized'),'unknown');
 assert.equal(classifyJob({status:'completed',conclusion:'failure',steps:[{name:'Compile',conclusion:'failure'},{name:'Test',conclusion:'failure'}]}),'failed');
 assert.equal(classifyJob({status:'completed',conclusion:'failure',steps:[{name:'Install dependencies',conclusion:'failure'}]}),'setup');
});
test('route rejects invalid targets, requires marked request and shares cooldown',async()=>{
 let calls=0,now=100;const cooldown={until:0};const route=ciRoute(async()=>{calls++;return {head};},cooldown,()=>now);
 const req=(body,marked=true)=>new Request('http://localhost/api/dsh-github-pr-report/ci',{method:'POST',headers:{'content-type':'application/json',...(marked?{'x-dsh-pr-report':'1'}:{})},body:JSON.stringify(body)});
 assert.equal(validTarget({repo:'../project',number:9}),false);
 assert.equal((await route.fetch(req(input,false))).status,415);
 assert.equal((await route.fetch(req({...input,repo:'demo/project?x'}))).status,400);
 assert.equal((await route.fetch(req({...input,action:'jobs',head,runId:-1}))).status,400);
 assert.equal((await route.fetch(req(input))).status,200);
 cooldown.until=200;assert.equal((await route.fetch(req(input))).status,429);assert.equal(calls,1);
 now=201;assert.equal((await route.fetch(req(input))).status,200);
});
test('short page with larger advertised total stays incomplete',async()=>{
 const {options}=fixtures({[base+'/commits/'+head+'/check-runs']:{total_count:3,check_runs:[{id:10,head_sha:head,name:'One',status:'completed',conclusion:'success'}]}});
 const r=await inspectCI(input,options);assert.deepEqual(r.missing,['checks']);assert.equal(r.checks.length,1);
});
test('later page failure retains first page and marks incomplete',async()=>{
 const {options}=fixtures({[base+'/commits/'+head+'/check-runs']:u=>Number(u.searchParams.get('page'))===1?{total_count:150,check_runs:Array.from({length:100},(_,i)=>({id:i+1,head_sha:head,name:'Check '+i,status:'completed',conclusion:'success'}))}:new Response('',{status:502})});
 const r=await inspectCI(input,options);assert.equal(r.checks.length,100);assert.deepEqual(r.missing,['checks']);
});

test('CI uses public PRs on both reads, including job lookups',async()=>{
 for(const action of ['summary','jobs']){
  let reads=0;
  const priv={...pr,base:{repo:{private:true}}};
  const {options}=fixtures({[base+'/pulls/9']:()=>++reads===1?pr:priv});
  await assert.rejects(inspectCI({...input,action,head,runId:4},options),/Public PR/);
  assert.equal(reads,2);
 }
 for(const invalid of [{sha:[head]},{sha:head,repo:{private:true}}]){
  const {options,calls}=fixtures({[base+'/pulls/9']:{...pr,head:invalid}});
  await assert.rejects(inspectCI(input,options),/Public PR/);
  assert.equal(calls.length,1);
 }
});

test('explicitly different commit statuses are dropped and unknown conclusions stay unknown',async()=>{
 const {options}=fixtures({[base+'/commits/'+head+'/statuses']:[
  {id:1,context:'Build',sha:old,state:'failure'},
  {id:2,context:'Deploy',sha:head,state:'constructor'}
 ]});
 const summary=await inspectCI(input,options);
 assert.deepEqual(summary.statuses,[{id:2,name:'Deploy',status:'unknown'}]);
 assert.deepEqual(summary.missing,['statuses']);
 for(const status of ['toString','__proto__',['success']])assert.equal(classify('completed',status),'unknown');
});

test('rate limit during the summary cannot confirm the head or trigger another request',async()=>{
 const {options,calls}=fixtures({[base+'/commits/'+head+'/statuses']:new Response('',{status:429,headers:{'retry-after':'60'}})});
 const summary=await inspectCI(input,options);
 assert.equal(summary.headConfirmed,false);
 assert.deepEqual(summary.missing,['statuses','head']);
 assert.equal(summary.retryAt,160000);
 assert.equal(calls.length,4);
 await assert.rejects(inspectCI(input,options),/GitHub API/);
 assert.equal(calls.length,4);
});

test('jobs are bound to the requested run and head, links are constructed locally',async()=>{
 const current={id:19,run_id:4,head_sha:head,name:'Test',status:'completed',conclusion:'failure',
  html_url:'https://example.invalid',steps:[null,{status:'completed',conclusion:'failure',name:'Build'}]};
 const {options,calls}=fixtures({[base+'/actions/runs/4/jobs']:{total_count:3,jobs:[current,
  {...current,id:20,head_sha:old},{...current,id:21,run_id:9}]}});
 const result=await inspectCI({...input,action:'jobs',runId:4,head},options);
 assert.equal(result.complete,false);
 assert.equal(result.jobs.length,1);
 assert.equal(result.jobs[0].steps[0].status,'unknown');
 assert.equal(result.jobs[0].url,'https://github.com/demo/project/actions/runs/4/job/19');
 assert.equal(result.jobs[0].category,'build');
 assert.equal(calls.length,4);
 assert.equal(calls.some(path=>path.includes('/logs')),false);
});
test('duplicate IDs across pages are not counted twice',async()=>{
 const {options}=fixtures({[base+'/commits/'+head+'/check-runs']:u=>({total_count:101,check_runs:Array.from({length:Number(u.searchParams.get('page'))===1?100:1},(_,i)=>({id:i+1,head_sha:head,name:'Check '+i,status:'completed',conclusion:'success'}))})});
 const r=await inspectCI(input,options);assert.equal(r.checks.length,100);assert.deepEqual(r.missing,['checks']);
});
