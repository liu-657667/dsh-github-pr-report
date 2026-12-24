import { github, githubCooldown, publicHead, matchesPull } from './report.js';

const positive = n => Number.isSafeInteger(n) && n > 0;
const hash = /^[a-f0-9]{40}$/i;
const repo = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i;
export function validTarget(input) {
  return typeof input?.repo === 'string' && input.repo.length <= 200 && repo.test(input.repo)
    && !input.repo.split('/').some(x => x === '.' || x === '..') && positive(input.number);
}
const printable = (v, max = 240) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0,max) : '';
const conclusions = { success:'passed', failure:'failed', timed_out:'timeout', action_required:'action', cancelled:'cancelled',
  skipped:'skipped', neutral:'neutral', stale:'stale', startup_failure:'startup' };
const commitStates = { success:'passed', pending:'running', failure:'failed', error:'failed' };
function known(table,key) {
  return typeof key==='string' && Object.hasOwn(table,key) ? table[key] : 'unknown';
}
export function classify(status, conclusion) {
  if (['queued','requested','waiting','pending','in_progress'].includes(status)) return 'running';
  return status==='completed' ? known(conclusions,conclusion) : 'unknown';
}
// Only use job/step metadata. No execution, raw log downloads, or third-party URLs.
export function classifyJob(job) {
  const kind = classify(job.status, job.conclusion);
  if (kind !== 'failed') return kind;
  const failed = (Array.isArray(job.steps) ? job.steps : []).filter(s => s?.conclusion === 'failure' && (!s.status || s.status==='completed'));
  if (!failed.length) return 'failed';
  const names = failed.map(s => String(s.name ?? ''));
  const categories = names.map(n => /\b(test|tests|testing|pytest|junit|vitest)\b/i.test(n) ? 'test'
    : /\b(compile|build|typecheck|type-check)\b/i.test(n) ? 'build'
    : /\b(set up|setup|install|restore cache|checkout|download)\b/i.test(n) ? 'setup' : 'failed');
  return new Set(categories).size === 1 ? categories[0] : 'failed';
}
async function pages(get, path, key, cap = 300) {
  const rows = [], ids = new Set();
  let total = null, complete = true, received = 0;
  for (let page=1; received<cap; page++) {
    let data;
    try { data=await get(path+(path.includes('?')?'&':'?')+'per_page=100&page='+page); }
    catch (error) {
      if(page===1)throw error;
      return {rows,complete:false};
    }
    const list=key ? data?.[key] : data;
    if(!Array.isArray(list)){
      if(page===1)throw Error('Unexpected GitHub response');
      return {rows,complete:false};
    }
    if(key){
      const count=data.total_count;
      if(!Number.isSafeInteger(count)||count<0)complete=false;
      else if(total===null)total=count;
      else if(total!==count)complete=false;
    }
    received+=list.length;
    for(const item of list){
      if(!positive(item?.id)||ids.has(item.id)){complete=false;continue;}
      ids.add(item.id);
      if(rows.length<cap)rows.push(item);
      else complete=false;
    }
    if(list.length<100||(total!==null&&received>=total))
      return {rows,complete:complete&&received<=cap&&(total===null?!key:rows.length===total)};
  }
  return {rows,complete:false};
}
function newest(rows,key) {
  const latest=new Map();
  for(const row of rows) {
    const k=key(row);
    if(!latest.has(k)||row.id>latest.get(k).id) latest.set(k,row);
  }
  return [...latest.values()].sort((a,b)=>b.id-a.id);
}
export async function inspectCI(input, options={}) {
  if (!validTarget(input)) throw Error('Invalid public PR');
  const get=github(options), base='/repos/'+input.repo, pull=base+'/pulls/'+input.number, root='https://github.com/'+input.repo;
  const pr=await get(pull);
  const head=publicHead(pr);
  if(input.action==='jobs' && input.head!==head) throw Error('PR head changed; refresh checks');
  const clock=options.clock??Date.now;
  if(input.action==='jobs') {
    if(!positive(input.runId)) throw Error('Invalid run ID');
    const run=await get(base+'/actions/runs/'+input.runId);
    if(run?.id!==input.runId || !matchesPull(run,head,input.number)) throw Error('Run does not match current PR head');
    const data=await pages(get,base+'/actions/runs/'+run.id+'/jobs?filter=latest','jobs');
    const jobs=data.rows.filter(j=>positive(j.id) && j.run_id===run.id && j.head_sha===head).map(j=>({
      id:j.id,name:printable(j.name),status:classify(j.status,j.conclusion),category:classifyJob(j),
      steps:(Array.isArray(j.steps)?j.steps:[]).slice(0,100).map(s=>({name:printable(s?.name),status:classify(s?.status,s?.conclusion)})),
      url:root+'/actions/runs/'+run.id+'/job/'+j.id
    }));
    if(options.signal?.aborted)throw options.signal.reason;
    if(publicHead(await get(pull))!==head) throw Error('PR head changed; refresh checks');
    return {head,runId:run.id,jobs,complete:data.complete&&jobs.length===data.rows.length,runStatus:classify(run.status,run.conclusion),
      checkedAt:new Date(clock()).toISOString()};
  }
  const sources=await Promise.allSettled([
    pages(get,base+'/actions/runs?head_sha='+head+'&event=pull_request','workflow_runs'),
    pages(get,base+'/commits/'+head+'/check-runs?filter=latest','check_runs'),
    pages(get,base+'/commits/'+head+'/statuses',null)
  ]);
  if(options.signal?.aborted) throw options.signal.reason;
  const missing=[], names=['workflows','checks','statuses'];
  const values=sources.map((s,i)=>{
    if(s.status==='rejected'||!s.value.complete) missing.push(names[i]);
    return s.status==='fulfilled'?s.value.rows:[];
  });
  const runs=newest(values[0].filter(r=>positive(r.id)&&matchesPull(r,head,input.number)), r=>positive(r.workflow_id)?r.workflow_id:r.id)
    .map(r=>({id:r.id,name:printable(r.name),status:classify(r.status,r.conclusion),url:root+'/actions/runs/'+r.id}));
  const checks=values[1].filter(c=>positive(c.id)&&c.head_sha===head).map(c=>({id:c.id,name:printable(c.name),status:classify(c.status,c.conclusion)}));
  const matchingStatuses=values[2].filter(s=>positive(s.id)&&typeof s.context==='string'&&(!Object.hasOwn(s,'sha')||s.sha===head));
  if(matchingStatuses.length!==values[2].length && !missing.includes('statuses'))missing.push('statuses');
  const statuses=newest(matchingStatuses,s=>s.context)
    .map(s=>({id:s.id,name:printable(s.context),status:known(commitStates,s.state)}));
  // If rate-limited mid-read retain only an explicitly partial receipt. Do not pretend it was a complete result.
  let finalPR;
  try { finalPR=await get(pull); }
  catch(e) {
    if(options.signal?.aborted) throw e;
    missing.push('head');
  }
  const headConfirmed=!missing.includes('head');
  if(headConfirmed && publicHead(finalPR)!==head) throw Error('PR head changed; refresh checks');
  return {repo:input.repo,number:input.number,title:printable(pr.title),head,headConfirmed,runs,checks,statuses,missing,
    checkedAt:new Date(clock()).toISOString(),...(options.cooldown?.until>clock()?{retryAt:options.cooldown.until}:{})};
}
export function ciRoute(inspect=inspectCI,cooldown=githubCooldown,clock=Date.now) {
  let inFlight=false;
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
  return {path:'/api/dsh-github-pr-report/ci',methods:['POST'],requestBody:'buffered',async fetch(request){
    if(request.headers.get('x-dsh-pr-report')!=='1'||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??'')) return reply({error:'Invalid request'},415);
    let input;
    try {const raw=await request.text();if(raw.length>512) return reply({error:'Request too large'},400);input=JSON.parse(raw);}catch{return reply({error:'Invalid JSON'},400);}
    if(!validTarget(input)||!['summary','jobs'].includes(input.action)||(input.action==='jobs'&&(typeof input.head!=='string'||!hash.test(input.head)||!positive(input.runId)))) return reply({error:'Invalid PR or run'},400);
    if(cooldown.until>clock())return reply({error:'GitHub API cooldown',retryAt:cooldown.until},429);
    if(inFlight)return reply({error:'CI request already running'},409);
    inFlight=true;
    try{return reply(await inspect(input,{signal:AbortSignal.any([request.signal,AbortSignal.timeout(60000)]),cooldown,clock}));}
    catch(e){return reply({error:printable(e.message)||'CI request failed',...(cooldown.until>clock()?{retryAt:cooldown.until}:{})},cooldown.until>clock()?429:502);}
    finally{inFlight=false;}
  }};
}
