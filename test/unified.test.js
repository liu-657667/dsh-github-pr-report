import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../client/client.js',import.meta.url),'utf8');
function runtime(storage=new Map()){
  let rt;runInNewContext(source,{window:{__ModuleLoader__:{load({factory}){rt=factory(()=>({}))}}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});return rt;
}
const checkedAt='2026-12-23T11:00:00Z';
const ci=(n=1,status='failed',extra={})=>({repo:'demo/project',number:n,head:'a'.repeat(40),headConfirmed:true,missing:[],checkedAt,runs:[{id:1,name:'CI',status,url:'https://github.com/demo/project/actions/runs/1'}],checks:[],statuses:[],...extra});
const fork=(name='a',behind=2)=>({repo:'demo/'+name,upstream:'up/project',checkedAt,behind,ahead:0});
const weekly=(login='demo',day=23)=>{const days=Array.from({length:14},(_,i)=>'2026-12-'+String(day-13+i).padStart(2,'0')); const kinds=['commits','opened','merged','releases'];return {login,checkedAt,days,daily:days.map(date=>({date,...Object.fromEntries(kinds.map(k=>[k,0]))})),totals:Object.fromEntries(kinds.map(k=>[k,{current:0,previous:0,complete:true,available:true}])),repositories:[],recent:{merged:[],releases:[]}}};
test('new cache is isolated from existing inbox, writes do not mutate original or create unread',()=>{
  const old='{"login":"demo","accounts":{"@demo":{"unread":{"demo/project#1":{"title":"keep"}}}}}',store=new Map([['dsh-github-pr-report:inbox:v1',old]]);
  const rt=runtime(store),start=rt.loadUnified(),next=rt.mergeUnified(start,'demo','ci',ci());
  assert.equal(Object.keys(start.accounts).length,0);assert.equal(rt.saveUnified(next),true);
  assert.equal(store.get('dsh-github-pr-report:inbox:v1'),old);
  assert.equal(runtime(store).loadUnified().accounts['@demo'].ci['demo/project#1'].head,'a'.repeat(40));
});
test('account isolation, case normalization, independent concurrent module updates',()=>{
  const rt=runtime();let s=rt.loadUnified();s=rt.mergeUnified(s,'Demo','ci',ci());s=rt.mergeUnified(s,'DEMO','compare',fork());s=rt.mergeUnified(s,'demo','weekly',weekly());s=rt.mergeUnified(s,'other','weekly',weekly('other'));
  assert.equal(Object.keys(s.accounts).length,2);assert.ok(s.accounts['@demo'].ci['demo/project#1']);assert.ok(s.accounts['@demo'].comparisons['demo/a']);assert.equal(s.accounts['@other'].weekly['2026-12-23'].login,'other');assert.equal(Object.keys(s.accounts['@other'].ci).length,0);
});
test('deduplicates observations by logical PR and fork; known closed PR omitted',()=>{
  const rt=runtime();let s=rt.loadUnified();for(let i=0;i<5;i++){s=rt.mergeUnified(s,'demo','ci',ci());s=rt.mergeUnified(s,'demo','compare',fork());}
  assert.equal(rt.crossModuleRows({},s.accounts['@demo']).length,2);
  assert.equal(rt.crossModuleRows({seen:{'demo/project#1':{state:'merged'}}},s.accounts['@demo']).length,1);
  s=rt.mergeUnified(s,'demo','ci',ci(1,'passed'));s=rt.mergeUnified(s,'demo','compare',fork('a',0));assert.equal(rt.crossModuleRows({},s.accounts['@demo']).length,0);
});
test('incomplete CI remains attention even when observed checks passed',()=>{
  const rt=runtime();let s=rt.mergeUnified(rt.loadUnified(),'demo','ci',ci(1,'passed',{missing:['head'],headConfirmed:false}));const row=rt.crossModuleRows({},s.accounts['@demo'])[0];assert.equal(row.partial,true);assert.equal(row.count,0);
});
test('six accounts, five CI and six weekly snapshots bounded; newer updates retained',()=>{
  const rt=runtime();let s=rt.loadUnified();for(let n=1;n<=8;n++)s=rt.mergeUnified(s,'demo','ci',ci(n));for(let n=17;n<=23;n++)s=rt.mergeUnified(s,'demo','weekly',weekly('demo',n));assert.equal(Object.keys(s.accounts['@demo'].ci).length,5);assert.ok(!s.accounts['@demo'].ci['demo/project#1']);assert.equal(Object.keys(s.accounts['@demo'].weekly).length,6);assert.ok(!s.accounts['@demo'].weekly['2026-12-17']);
  for(let n=1;n<=7;n++)s=rt.mergeUnified(s,'user'+n,'weekly',weekly('user'+n));assert.equal(Object.keys(s.accounts).length,6);
});
test('cooldown is shared, monotonic and survives restart; invalid timestamps ignored',()=>{
  const store=new Map(),rt=runtime(store);let s=rt.mergeUnified(rt.loadUnified(),'','cooldown',100);s=rt.mergeUnified(s,'','cooldown',90);s=rt.mergeUnified(s,'','cooldown',Infinity);rt.saveUnified(s);assert.equal(runtime(store).loadUnified().retryAt,100);
});
test('corrupted and incompatible storage remains untouched and does not crash',()=>{
  const store=new Map(),rt=runtime(store);store.set(rt.unifiedKey,'{"broken":true}');assert.equal(rt.loadUnified().version,1);assert.equal(store.get(rt.unifiedKey),'{"broken":true}');store.set(rt.unifiedKey,'{broken');assert.equal(Object.keys(rt.loadUnified().accounts).length,0);
});
test('rejects mismatched accounts, external links and malformed snapshots',()=>{
  const rt=runtime();let s=rt.loadUnified();s=rt.mergeUnified(s,'demo','weekly',weekly('other'));s=rt.mergeUnified(s,'other','compare',fork());const bad=ci();bad.runs[0].url='https://example.com/';s=rt.mergeUnified(s,'demo','ci',bad);s=rt.mergeUnified(s,'demo','weekly',{...weekly(),login:4});assert.equal(Object.keys(s.accounts).length,0);
});
test('storage quota failure leaves prior snapshot untouched',()=>{
  const rt=runtime();assert.equal(rt.saveUnified({value:'x'.repeat(2_000_001)}),false);
});

test('historic period note depends on observation date, not wall clock, in both exports',()=>{
 const rt=runtime(), historic=weekly('demo',22), sameDay=weekly();
 assert.equal(rt.weeklyPeriodNote(historic,'zh'),'');
 assert.equal(rt.weeklyPeriodNote(historic,'en'),'');
 assert.doesNotMatch(rt.weeklyMarkdown(historic,'zh'),/尚未结束/);
 assert.doesNotMatch(rt.weeklyMarkdown(historic,'en'),/day was incomplete/);
 assert.match(rt.weeklyMarkdown(sameDay,'zh'),/核验时截止日 UTC 尚未结束/);
 assert.match(rt.weeklyMarkdown(sameDay,'en',true),/final UTC day was incomplete/);
});
test('cancelled and stale CI are counted in the same attention category as failed',()=>{
 const rt=runtime();let s=rt.loadUnified();s=rt.mergeUnified(s,'demo','ci',ci(1,'cancelled'));s=rt.mergeUnified(s,'demo','ci',ci(2,'stale'));
 assert.equal(rt.crossModuleRows({},s.accounts['@demo']).length,2);
 assert.ok(rt.ciConcern.includes('cancelled'));assert.ok(rt.ciConcern.includes('stale'));
});
test('over-budget new cache evicts older observations only; newest and cooldown persist',()=>{
 const rt=runtime();let s=rt.loadUnified();s=rt.mergeUnified(s,'','cooldown',100);
 for(let i=0;i<10;i++){
  const value=ci(i+1,'failed',{checkedAt:new Date(Date.parse(checkedAt)+i*1000).toISOString(),checks:Array.from({length:300},(_,j)=>({id:j+1,name:'x'.repeat(240),status:'failed'})),statuses:Array.from({length:300},(_,j)=>({id:j+1,name:'x'.repeat(240),status:'failed'})),runs:Array.from({length:300},(_,j)=>({id:j+1,name:'x'.repeat(240),status:'failed',url:'https://github.com/demo/project/actions/runs/'+(j+1)}))});
  s=rt.mergeUnified(s,'demo'+i%2,'ci',value);
 }
 assert.ok(JSON.stringify(s).length<=2_000_000);assert.equal(rt.saveUnified(s),true);
 assert.ok(s.accounts['@demo1'].ci['demo/project#10']);assert.ok(!s.accounts['@demo0'].ci['demo/project#1']);assert.equal(s.retryAt,100);
});
test('malformed inbox account or row cannot hide a valid unread record; old report-only baseline stays absent',()=>{
 const rt=runtime(),valid={title:'keep',changes:{ci:'CI 作业失败'}};
 const input={login:'demo',accounts:{'@demo':{seen:{'demo/project#1':{state:'open',ci:'failed'},'demo/project#2':null},unread:{'demo/project#1':valid,'demo/project#2':null}},'@old':{report:'old'},'@broken':null}};
 const next=rt.normalizeInbox(input);assert.equal(next.accounts['@demo'].unread['demo/project#1'].title,'keep');
 assert.equal(Object.keys(next.accounts['@demo'].unread).length,1);assert.equal(Object.keys(next.accounts['@demo'].seen).length,1);
 assert.equal(next.accounts['@old'].seen,undefined);assert.equal(next.accounts['@broken'],undefined);
 assert.equal(input.accounts['@demo'].unread['demo/project#2'],null);
});
test('unread and report paging is bounded, ordered, does not mutate source, handles repeated logical ids',()=>{
 const rt=runtime(),items=Array.from({length:31},(_,i)=>({label:'demo/project#'+(i+1)}));
 const groups=[{title:'需要处理',items:items.slice(0,15)},{title:'等待、通过或待核实',items:[items[14],...items.slice(15)]}];
 const page=rt.pageInbox(groups,{},'all',false,2);
 assert.equal(page.total,32);assert.equal(page.ids.length,12);assert.equal(page.groups.reduce((n,g)=>n+g.items.length,0),12);assert.equal(page.groups[0].totalItems,15);assert.equal(groups[0].items.length,15);
 assert.equal(rt.pageInbox(groups,{},'all',false,99).page,3);
 const unread=Object.fromEntries(items.map((v,i)=>[v.label,{title:'PR '+i,changes:{ci:'changed'}}]));
 const u=rt.pageInbox(groups,unread,'inbox',false,1);
 assert.equal(Object.keys(u.unread).length,12);assert.equal(u.ids[0],items.at(-1).label);assert.equal(Object.keys(unread).length,31);
});
