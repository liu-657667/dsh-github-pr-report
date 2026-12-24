import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { windowFor, kinds } from '../lib/weekly.js';

const source=readFileSync(new URL('../client/client.js',import.meta.url),'utf8');
const stamp='2026-01-04T12:00:00Z', id='example/repo#7';
const row={state:'open',ci:'failed',conflict:false,review:null,updatedAt:stamp,
  reviewRequested:true,verifiedAt:{ci:stamp,conflict:stamp,review:stamp}};
const unread={title:'Fixture PR',changes:{ci:'CI 作业失败'}};
const inbox=()=>({login:'Demo',accounts:{'@demo':{checkedAt:stamp,seen:{[id]:row},unread:{[id]:unread},
  report:'# GitHub PR 报告：@Demo\n生成时间（UTC）：'+stamp}}});

function client(store=new Map(),write=(key,value)=>store.set(key,value)) {
  let api;
  runInNewContext(source,{
    window:{__ModuleLoader__:{load({factory}){api=factory(()=>({}));}}},
    localStorage:{getItem:key=>store.get(key)??null,setItem:write},
    fetch(){assert.fail('Cache access must not fetch');},
  });
  return api;
}

test('unversioned inbox upgrades on explicit save only, preserving unread and independent verification',()=>{
  const store=new Map(), rt=client(store);
  const old=JSON.stringify(inbox());
  store.set(rt.inboxKey,old);
  const loaded=rt.loadInbox();
  assert.equal(store.get(rt.inboxKey),old);
  assert.equal(rt.saveInbox(loaded),true);
  assert.equal(JSON.parse(store.get(rt.inboxKey)).version,1);
  assert.deepEqual(JSON.parse(JSON.stringify(client(store).loadInbox().accounts)),inbox().accounts);
  assert.equal(store.has(rt.unifiedKey),false);
});

test('bad trailing entries cannot mask valid rows, fabricate verification or show another account’s report',()=>{
  const rt=client(), value=inbox(), account=value.accounts['@demo'];
  account.seen[id]={...row,ci:'constructor',review:{},conflict:'false',updatedAt:'invalid'};
  account.unread['../repo#2']=unread;
  account.unread['https://github.com/example/repo/pull/2']=unread;
  account.report='# GitHub PR 报告：@other';
  for(let i=1;i<=7;i++)value.accounts['@bad'+i]=null;
  const loaded=rt.normalizeInbox(value).accounts['@demo'];
  assert.deepEqual(Object.keys(loaded.unread),[id]);
  assert.equal(loaded.report,undefined);
  assert.deepEqual(Object.keys(loaded.seen[id].verifiedAt),[]);
  for(const key of ['ci','review','conflict','updatedAt']) assert.equal(loaded.seen[id][key],undefined);
  assert.equal(account.seen[id].ci,'constructor');
});

test('incompatible schemas protect both stored payloads and retain a valid cooldown',()=>{
  const store=new Map(), rt=client(store);
  const future=JSON.stringify({...inbox(),version:2,retryAt:1234});
  for(const key of [rt.inboxKey,rt.unifiedKey])store.set(key,future);
  for(const value of [rt.loadInbox(),rt.loadUnified()]){
    assert.equal(Object.keys(value.accounts).length,0);
    assert.equal(value.retryAt,1234);
  }
  assert.equal(rt.saveInbox(inbox()),false);
  assert.equal(rt.saveUnified(rt.loadUnified()),false);
  for(const value of store.values())assert.equal(value,future);
});

test('a delayed write from another panel cannot shorten a saved cooldown',()=>{
  const store=new Map(), rt=client(store), stale=client(store);
  const before=stale.loadUnified();
  assert.equal(rt.saveUnified(rt.mergeUnified(before,'','cooldown',900)),true);
  assert.equal(stale.saveUnified(stale.mergeUnified(before,'demo','weeklyEnd','2026-01-03')),true);
  assert.equal(rt.loadUnified().retryAt,900);
  assert.equal(rt.saveInbox({...inbox(),retryAt:800}),true);
  assert.equal(stale.saveInbox({...inbox(),retryAt:0}),true);
  assert.equal(rt.loadInbox().retryAt,800);
});

test('quota denial and inbox budget refusal leave the last successful writes intact',()=>{
  const store=new Map(), rt=client(store);
  assert.equal(rt.saveInbox(inbox()),true);
  assert.equal(rt.saveUnified(rt.mergeUnified(rt.loadUnified(),'','cooldown',100)),true);
  const saved=new Map(store);
  const blocked=client(store,()=>{throw new DOMException('Full','QuotaExceededError');});
  assert.equal(blocked.saveInbox({...inbox(),retryAt:200}),false);
  assert.equal(blocked.saveUnified(blocked.mergeUnified(blocked.loadUnified(),'','cooldown',300)),false);
  assert.equal(rt.saveInbox({...inbox(),padding:'字'.repeat(3_000_001)}),false);
  assert.deepEqual(store,saved);
});

const summary=()=>({repo:'example/repo',number:7,head:'f'.repeat(40),headConfirmed:true,missing:[],checkedAt:stamp,
  runs:[],statuses:[],checks:[{id:1,name:'Unit tests',status:'unknown'}]});
test('invalid CI records are isolated before counting history, without dropping unknown observations',()=>{
  const rt=client(), ci={[id]:summary()};
  for(const [i,invalid] of [{head:[summary().head]},{missing:['head']},{checks:[{id:0,name:'Bad',status:'passed'}]},
    {checks:[{id:1,name:'Bad',status:'toString'}]},{checks:[{id:1,name:'Bad',status:'build'}]}].entries()){
    ci['example/repo#'+(i+1)]={...summary(),number:i+1,...invalid};
  }
  const account=rt.normalizeUnified({version:1,accounts:{'@demo':{ci}}}).accounts['@demo'];
  assert.deepEqual(Object.keys(account.ci),[id]);
  assert.equal(rt.crossModuleRows({},account)[0].count,1);
});

test('one oversized snapshot never displaces valid workbench history or the shared cooldown',()=>{
  const rt=client();
  let previous=rt.mergeUnified(rt.loadUnified(),'','cooldown',300);
  previous=rt.mergeUnified(previous,'demo','ci',summary());
  const next=rt.mergeUnified(previous,'other','ci',{...summary(),title:'x'.repeat(2_000_001),
    checkedAt:'2026-01-04T13:00:00Z'});
  assert.equal(next.retryAt,300);
  assert.equal(next.accounts['@demo'].ci[id].number,7);
  assert.equal(next.accounts['@other'],undefined);
});

test('a shared cooldown still fits at the exact workbench limit, evicting only the older observation',()=>{
  const store=new Map(), rt=client(store);
  const list={checkedAt:'2026-01-03T10:00:00Z',rows:[{repo:'demo/project'}]};
  let state=rt.mergeUnified(rt.loadUnified(),'demo','forks',list);
  state=rt.mergeUnified(state,'demo','ci',{...summary(),title:''});
  state.accounts['@demo'].ci[id].title='x'.repeat(2_000_000-JSON.stringify(state).length);
  assert.equal(rt.saveUnified(state),true);
  assert.equal(store.get(rt.unifiedKey).length,2_000_000);
  const limited=rt.mergeUnified(state,'','cooldown',1_800_000_000_000);
  assert.equal(rt.saveUnified(limited),true);
  assert.equal(client(store).loadUnified().retryAt,1_800_000_000_000);
  assert.equal(limited.accounts['@demo'].forks,null);
  assert.equal(limited.accounts['@demo'].ci[id].number,7);
  assert.equal(state.accounts['@demo'].forks,list);
});

function weekly() {
  const {days}=windowFor(Date.parse(stamp),'2026-01-03');
  return {login:'demo',checkedAt:stamp,days,
    daily:days.map(date=>({date,...Object.fromEntries(kinds.map(k=>[k,0]))})),
    totals:Object.fromEntries(kinds.map(k=>[k,{current:0,previous:0,complete:true,available:true}])),
    repositories:[],recent:{merged:[],releases:[]}};
}
test('weekly date selection is scoped per account and independent of saved cross-year reports',()=>{
  const store=new Map(), rt=client(store);
  let state=rt.mergeUnified(rt.loadUnified(),'demo','weekly',weekly());
  state=rt.mergeUnified(state,'DEMO','weeklyEnd','2025-12-31');
  state=rt.mergeUnified(state,'demo','weeklyEnd','2026-02-29');
  state=rt.mergeUnified(state,'other','weeklyEnd','2026-01-02');
  assert.equal(rt.saveUnified(state),true);
  const accounts=client(store).loadUnified().accounts;
  assert.equal(accounts['@demo'].weeklyEnd,'2025-12-31');
  assert.equal(accounts['@other'].weeklyEnd,'2026-01-02');
  assert.deepEqual(Object.keys(accounts['@demo'].weekly),['2026-01-03']);
});

test('a corrupt weekly date range or mismatched PR link cannot replace a usable snapshot',()=>{
  const rt=client(), previous=rt.mergeUnified(rt.loadUnified(),'demo','weekly',weekly());
  const gap=weekly(), wrongLink=weekly();
  gap.days[3]=gap.daily[3].date=gap.days[2];
  wrongLink.recent.merged.push({repo:'example/repo',date:'2026-01-03',url:'https://github.com/example/repo/pull/other/7'});
  for(const bad of [gap,wrongLink]){
    const next=rt.mergeUnified(previous,'demo','weekly',bad);
    assert.deepEqual(next,previous);
  }
});
