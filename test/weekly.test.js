import test from 'node:test';
import assert from 'node:assert/strict';
import { weeklyReport, weeklyRoute, windowFor } from '../lib/weekly.js';
const now=Date.parse('2026-12-23T11:00:00Z'), clock=()=>now, repo='demo/project';
const response=(items,total=items.length,partial=false)=>({items,total_count:total,incomplete_results:partial});
const commit=(date,sha='a'.repeat(40))=>({sha,repository:{full_name:repo,private:false},author:{login:'demo'},commit:{author:{date},message:'message',committer:{email:'private@example.com'}}});
const pr=(number,created_at,merged_at)=>({number,repository_url:'https://api.github.com/repos/'+repo,user:{login:'demo'},created_at,pull_request:{merged_at},title:'PR'});
const release=(id,date)=>({id:String(id),public:true,type:'ReleaseEvent',actor:{login:'demo'},repo:{name:repo},created_at:date,payload:{action:'published',release:{id,tag_name:'v1'}}});
const fixture=(opts={})=>async url=>{
  let u=new URL(url),q=u.searchParams.get('q')||'';
  assert.equal(u.origin,'https://api.github.com');
  if(u.pathname==='/search/commits'){
    if(opts.missing)return new Response('',{status:503});
    return Response.json(response([commit('2026-12-17T00:00:00Z'),commit('2026-12-16T23:59:59Z','b'.repeat(40))],opts.partial?9:2,!!opts.partial));
  }
  if(u.pathname==='/search/issues'&&q.includes('is:merged'))return Response.json(response([pr(1,'2026-10-01','2026-12-22T12:00:00Z')]));
  if(u.pathname==='/search/issues')return Response.json(response([pr(2,'2026-12-23T10:59:00Z',null)]));
  if(u.pathname==='/users/demo/events/public'){
    const r=release(7,'2026-12-20T12:00:00Z');return Response.json([r,release(8,'2026-12-15T12:00:00Z')]);
  }
  throw Error('unexpected path '+u.pathname);
};
test('UTC two seven-day periods start and end correctly',()=>{
  const w=windowFor(now);assert.equal(w.start,'2026-12-10');assert.equal(w.days[7],'2026-12-17');assert.equal(w.end,'2026-12-23');assert.equal(w.days.length,14);
});
test('four sources counted independently with dates, prior week and public-only normalized output',async()=>{
  const d=await weeklyReport({login:'demo'},{fetcher:fixture(),clock,cooldown:{until:0}});
  assert.deepEqual(Object.values(d.totals).map(v=>[v.current,v.previous,v.complete]),[[1,1,true],[1,0,true],[1,0,true],[1,1,true]]);
  assert.equal(d.daily[6].commits,1);assert.equal(d.daily[7].commits,1);assert.equal(d.daily[13].opened,1);
  assert.equal(d.repositories.length,1);assert.equal(d.recent.merged[0].url,'https://github.com/demo/project/pull/1');
  assert.ok(!JSON.stringify(d).includes('private@example.com'));
});
test('partial search is a lower bound, unavailable is null and not zero',async()=>{
  const p=await weeklyReport({login:'demo'},{fetcher:fixture({partial:true}),clock,cooldown:{until:0}});
  assert.equal(p.totals.commits.current,1);assert.equal(p.totals.commits.complete,false);
  const m=await weeklyReport({login:'demo'},{fetcher:fixture({missing:true}),clock,cooldown:{until:0}});
  assert.equal(m.totals.commits.current,null);assert.equal(m.daily[7].commits,null);assert.equal(m.repositories[0].commits,null);assert.equal(m.totals.opened.current,1);
});
test('invalid usernames reject before any network; total outage never fabricates empty data',async()=>{
  await assert.rejects(()=>weeklyReport({login:'../x'},{fetcher:()=>assert.fail()}),/Invalid/);
  await assert.rejects(()=>weeklyReport({login:'demo'},{fetcher:()=>Promise.resolve(new Response('',{status:503})),clock,cooldown:{until:0}}),/unavailable/);
});
test('event cap or page failure marks release tally partial, never counts unrelated actor',async()=>{
  const f=fixture();
  const fetcher=async url=>{
    const u=new URL(url);
    if(u.pathname.includes('/events/'))return Response.json(Array.from({length:100},(_,i)=>({...release((Number(u.searchParams.get('page'))-1)*100+i+1,'2026-12-22T10:00:00Z'),actor:{login:'not-demo'}})));
    return f(url);
  };
  const d=await weeklyReport({login:'demo'},{fetcher,clock,cooldown:{until:0}});
  assert.equal(d.totals.releases.complete,false);assert.equal(d.totals.releases.current,0);
});
test('marked endpoint rejects invalid requests and enforces shared cooldown and concurrent guard',async()=>{
  let resolve,calls=0;const cooldown={until:0};
  const route=weeklyRoute(()=>{calls++;return new Promise(r=>resolve=r)},cooldown,clock);
  const req=(body,marked=true)=>new Request('http://localhost/api/dsh-github-pr-report/weekly',{method:'POST',headers:{'content-type':'application/json',...(marked?{'x-dsh-pr-report':'1'}:{})},body:JSON.stringify(body)});
  assert.equal((await route.fetch(req({login:'demo'},false))).status,415);
  assert.equal((await route.fetch(req({login:'demo',repo:'x'}))).status,400);
  cooldown.until=now+30000;assert.equal((await route.fetch(req({login:'demo'}))).status,429);assert.equal(calls,0);cooldown.until=0;
  const first=route.fetch(req({login:'demo'}));await new Promise(r=>setImmediate(r));
  assert.equal((await route.fetch(req({login:'demo'}))).status,409);resolve({ok:true});assert.equal((await first).status,200);
});
test('selected UTC end date shifts both periods, rejects future, too old and impossible dates',()=>{
  const w=windowFor(now,'2026-12-18');assert.equal(w.days[7],'2026-12-12');assert.equal(w.end,'2026-12-18');assert.equal(w.start,'2026-12-05');
  for(const bad of ['2026-12-24','2026-12-07','2026-11-31','2026-12-01T00:00:00Z',null])assert.throws(()=>windowFor(now,bad),/Invalid/);
});
test('weekly route validates requested range before any API call',async()=>{
  let called=0;const route=weeklyRoute(async i=>{called++;return i},{until:0},clock);
  const req=end=>new Request('http://localhost/api/dsh-github-pr-report/weekly',{method:'POST',headers:{'content-type':'application/json','x-dsh-pr-report':'1'},body:JSON.stringify({login:'demo',end})});
  assert.equal((await route.fetch(req('2026-13-01'))).status,400);assert.equal(called,0);const r=await route.fetch(req('2026-12-18'));assert.equal(r.status,200);assert.equal((await r.json()).end,'2026-12-18');assert.equal(called,1);
});
