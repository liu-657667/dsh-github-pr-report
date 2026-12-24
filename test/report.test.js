import test from 'node:test';
import assert from 'node:assert/strict';
import { discover, report, scanReport, github } from '../lib/report.js';
import { apply } from '../lib/index.js';
const head = 'a'.repeat(40), old = 'b'.repeat(40);
const oct = 'https://api.github.com/repos/octo/demo';
const row = (number, p={}) => ({number, state:'open', title:'Feature **text**', repository_url:oct, updated_at:'2026-12-09T01:00:00Z', pull_request:{merged_at:null}, ...p});
const fixture = ({items=[row(1)], state='open', mergeable=true, run='action_required', jobs=[], comments=[], reviews=[], errors=[]}={}) => async path => {
  assert.match(path, /^\//);
  if(errors.some(s=>path.includes(s))) throw Error('HTTP 403');
  if(path.startsWith('/search/issues')) return {total_count:items.length,items};
  if(path.includes('/actions/runs?')) return {total_count:1, workflow_runs:[{ id:123, name:'CI', event:'pull_request', head_sha:head, status:'completed', conclusion:run }]};
  if(path.includes('/jobs?')) return {total_count:jobs.length,jobs:jobs.map((job,i)=>({id:i+1,run_id:123,head_sha:head,status:'completed',...job}))};
  if(path.includes('/comments?')) return comments;
  if(path.includes('/reviews?')) return reviews;
  if(path.endsWith('/pulls/1')) return {base:{repo:{private:false}},head:{sha:head},state,mergeable,mergeable_state:mergeable?'blocked':'dirty',draft:false};
  throw Error('Unexpected request: '+path);
};
const bot = (h, name='clawsweeper[bot]') => ({id:3, user:{login:name},body:'**Reviewed head:** '+String.fromCharCode(96)+h+String.fromCharCode(96),updated_at:'2026-12-09T02:00:00Z'});

test('approval is not a test failure',async()=>{
  const text = await report('octocat',{get:fixture()});
  assert.match(text,/CI 未启动，需审批或其他操作/);
  assert.doesNotMatch(text,/CI 作业失败/);
  assert.match(text,/https:\/\/github.com\/octo\/demo\/actions\/runs\/123/);
});
test('a finished failure with no jobs is not proof a test ran',async()=>{
  assert.match(await report('octocat',{get:fixture({run:'failure'})}),/工作流报失败，但没有执行作业/);
});
test('a real failed job is actionable and not confused with conflict or stale review',async()=>{
  const text=await report('octocat',{get:fixture({run:'failure',mergeable:false,jobs:[{conclusion:'failure'}],comments:[bot(old)]})});
  assert.match(text,/合并冲突、机器人评审过期、检查失败作业/);
  assert.match(text,/CI 作业失败（1 项）/);
});
test('missed detail requests are disclosed without inventing facts',async()=>{
  const text=await report('octocat',{get:fixture({errors:['/jobs?','/comments?']})});
  assert.match(text,/作业执行情况待核实/);
  assert.match(text,/未完整核实/);
  assert.match(text,/不代表没有阻塞/);
  assert.match(text,/部分详情待核实/);
});
test('bot identity, short head match, and markdown escapes',async()=>{
  const text=await report('octocat',{get:fixture({comments:[bot(head.slice(0,12)),bot(old,'stranger')]})});
  assert.doesNotMatch(text,/评审过期/);
  assert.match(text,/Feature &#42;&#42;text&#42;&#42;/);
});
test('counts only default public author search and merged vs closed',async()=>{
  const items=[row(1),row(2,{state:'closed',pull_request:{merged_at:'2026-12-08T00:00:00Z'}}),row(3,{state:'closed'})];
  const text=await report('octocat',{get:fixture({items})});
  assert.match(text,/开放 \*\*1\*\*，已合并 \*\*1\*\*，关闭未合并 \*\*1/);
  assert.match(text,/最近合并\n- 2026-12-08/);
});
test('pagination discovers a PR outside first page',async()=>{
  const path=[];
  const d=await discover(async p=>{path.push(p);return {total_count:101,items:p.endsWith('page=1')?Array.from({length:100},(_,i)=>row(i+1)):[row(101)]};},'octocat');
  assert.equal(d.rows.length,101);
  assert.equal(d.incomplete,false);
  assert.match(decodeURIComponent(path[0]),/is:pr is:public author:octocat/);
});
test('search cap and invalid URLs are reported as partial',async()=>{
  const d=await discover(async()=>({total_count:1001,items:[row(1,{repository_url:'https://example.com/repos/octo/demo'})]}),'octocat');
  assert.equal(d.incomplete,true);
  assert.equal(d.rows.length,0);
});
test('author input cannot append search filters',async()=>{
  await assert.rejects(report('octocat is:private',{get:async()=>assert.fail()}),/用法/);
});
test('rate limit is distinguished from generic API error and no auth is sent',async()=>{
  const get=github({fetcher:async (url,init)=>{
    assert.equal(url,'https://api.github.com/test');
    assert.equal(init.redirect,'error');
    assert.equal(init.headers.authorization,undefined);
    return new Response('{}',{status:403,headers:{'x-ratelimit-remaining':'0'}});
  }});
  await assert.rejects(get('/test'),/GitHub API 限额/);
});
test('native DSH command registration and usage',async()=>{
  let cmd;
  apply({commands:{register(x){cmd=x;}}});
  assert.equal(cmd.name,'github-pr-report');
  const result=await cmd.handler({rawInput:'   '});
  assert.equal(result.kind,'error');
  assert.match(result.text,/用法/);
});

test('structured scan observations distinguish authoritative CI and human reviews from incomplete details', async () => {
  const review = { id: 60, state: 'COMMENTED', submitted_at: '2026-12-10T02:00:00Z', user: { login: 'reviewer', type: 'User' } };
  const botSubmission = { ...review, id: 61, submitted_at: '2026-12-10T03:00:00Z', user: { login: 'status-bot', type: 'Bot' } };
  const exact = await scanReport('octocat', { get: fixture({ reviews: [review, botSubmission] }) });
  assert.deepEqual(exact.observations, [{ id: 'octo/demo#1', title: 'Feature **text**', state: 'open', ci: 'approval', conflict: false, review: '60:COMMENTED', verified: { ci: true, conflict: true, review: true } }]);
  assert.equal(exact.incomplete, false);
  const partial = await scanReport('octocat', { get: fixture({ errors: ['/jobs?', '/reviews?'] }) });
  assert.deepEqual(partial.observations, [{ id: 'octo/demo#1', title: 'Feature **text**', state: 'open', conflict: false, verified: { ci: false, conflict: true, review: false } }]);
  assert.equal(partial.searchIncomplete, false);
  assert.equal(partial.incomplete, true);
  const closed = await scanReport('octocat', { get: fixture({ items: [row(1, { state: 'closed', pull_request: { merged_at: '2026-12-09' } })] }) });
  assert.equal(closed.observations[0].state, 'merged');
});

test('cooldown blocks more requests across scans and expires at the explicit server deadline', async () => {
  let time = 100000, calls = 0;
  const cooldown = { until: 0 };
  const fetcher = async () => ++calls === 1
    ? new Response('{}', { status: 429, headers: { 'retry-after': '30' } })
    : new Response('{}');
  const opts = { fetcher, cooldown, clock: () => time };
  await assert.rejects(github(opts)('/test'), e => e.retryAt === 130000);
  await assert.rejects(github(opts)('/test'), e => e.retryAt === 130000);
  assert.equal(calls, 1);
  time = 130001;
  await github(opts)('/test');
  assert.equal(calls, 2);
});
test('no invented retry deadline; a rate-limited scan stops subsequent requests', async () => {
  const cooldown = { until: 0 };
  let calls = 0;
  const get = github({ cooldown, fetcher: async () => {
    calls++;
    return new Response('{}', { status: 429 });
  } });
  await assert.rejects(get('/test'), e => e.retryAt === null);
  await assert.rejects(get('/test'), e => e.retryAt === null);
  assert.equal(calls, 1);
  assert.equal(cooldown.until, 0);
});
test('later search-page failure retains enumerated rows and marks search incomplete', async () => {
  const d = await discover(async p => {
    if (p.endsWith('page=1')) return {total_count:101,items:Array.from({length:100},(_,i)=>row(i+1))};
    throw Error('rate limited');
  }, 'octocat');
  assert.equal(d.rows.length, 100);
  assert.equal(d.incomplete, true);
});
