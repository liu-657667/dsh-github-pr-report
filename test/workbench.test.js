import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

let rt;
runInNewContext(readFileSync(new URL('../client/client.js',import.meta.url),'utf8'),{
  window:{__ModuleLoader__:{load({factory}){rt=factory(()=>({}));}}},
  fetch(){assert.fail('No request expected');}
});
const rows=Array.from({length:40},(_,i)=>({repo:'Demo/repo-'+i,defaultBranch:'main'}));
const checkedAt='2026-01-02T00:00:00Z';
const cmp=(i,patch={})=>({repo:rows[i].repo,branch:'main',upstream:'up/repo',ahead:0,behind:2,checkedAt,...patch});
const map=Object.fromEntries(rows.map((row,i)=>[row.repo.toLowerCase(),cmp(i)]));

test('Fork filters exclude invalid, stale and different-branch data from both confirmed outcomes',()=>{
  for(const patch of [{stale:true},{behind:null},{behind:-1},{behind:'0'},{ahead:null},{branch:'dev'},
    {branch:undefined},{repo:'Demo/other'},{checkedAt:'invalid'}]){
    const values={'demo/repo-0':cmp(0,patch)};
    assert.equal(rt.forkObservation(rows[0],values),'unknown');
    assert.equal(rt.pageForks(rows,'',1,6,'behind',values).total,0);
  }
  assert.equal(rt.forkObservation(rows[0],{}),'unknown');
  assert.equal(rt.forkObservation({...rows[0],defaultBranch:null},map),'unknown');
  assert.equal(rt.forkObservation(rows[0],{'demo/repo-0':cmp(0,{ahead:2,behind:0})}),'current');
  assert.equal(rt.forkObservation(rows[0],map),'behind');
});

test('Fork filtering precedes paging, composes with search, and preserves the accepted density',()=>{
  const values={...map,'demo/repo-21':cmp(21,{stale:true}),'demo/repo-2':cmp(2,{behind:0})};
  assert.equal(rt.pageForks(rows,'',1).size,6);
  for(const size of [6,12,24]){
    const view=rt.pageForks(rows,'REPO-2',100,size,'behind',values);
    assert.equal(view.total,9);
    assert.equal(view.page,Math.ceil(9/size));
    assert.equal(view.end,9);
    const unknown=rt.pageForks(rows,'repo-2',100,size,'unknown',values);
    assert.equal(unknown.total,1);
    assert.equal(unknown.rows[0],rows[21]);
  }
  assert.equal(rows.length,40);
});

test('A failed Fork retry persists as historical, is absent from actionable rows and clears on success',()=>{
  const old=rt.mergeUnified(rt.loadUnified(),'demo','compare',cmp(0,{stale:true}));
  const account=rt.normalizeUnified(JSON.parse(JSON.stringify(old))).accounts['@demo'];
  assert.equal(rt.crossModuleRows({},account).length,0);
  assert.equal(account.comparisons['demo/repo-0'].checkedAt,checkedAt);
  assert.equal(rt.forkObservation(rows[0],account.comparisons),'unknown');
  const fresh=rt.mergeUnified(old,'demo','compare',cmp(0));
  assert.equal(rt.crossModuleRows({},fresh.accounts['@demo']).length,1);
});

test('No history starts at the last fully elapsed UTC Sunday even across New Year and leap day',()=>{
  for(const [today,expected] of [['2026-01-01','2025-12-28'],['2026-01-04','2025-12-28'],
    ['2026-01-05','2026-01-04'],['2024-02-29','2024-02-25']]){
    assert.equal(rt.weeklyEndDate(today,null),expected);
  }
});

test('An in-range saved choice takes precedence over newer snapshots. Expired history remains untouched.',()=>{
  const weekly={'2025-12-10':{},'2025-12-25':{},'2025-12-30':{}};
  assert.equal(rt.weeklyEndDate('2026-01-01',{weekly,weeklyEnd:'2025-12-25'}),'2025-12-25');
  for(const weeklyEnd of ['invalid','2025-12-10','2026-01-02',undefined])
    assert.equal(rt.weeklyEndDate('2026-01-01',{weekly,weeklyEnd}),'2025-12-30');
  assert.equal(rt.weeklyEndDate('2026-01-01',{weekly:{'2025-12-10':{}}}),'2025-12-28');
  assert.ok(weekly['2025-12-10']);
});

test('Shortcuts ignore editing, composition, repeat, popup and modified key events',()=>{
  const event={key:'r',target:{closest:()=>null},currentTarget:{querySelector:()=>null}};
  for (const key of ['1','2','3','4','/','r','R']){
    assert.equal(rt.shortcutKey({...event,key},false),key.toLowerCase());
    assert.equal(rt.shortcutKey({...event,key},true),'');
  }
  for(const patch of [{key:'5'},{altKey:true},{shiftKey:true},{ctrlKey:true},{metaKey:true},
    {repeat:true},{defaultPrevented:true},{nativeEvent:{isComposing:true}},{keyCode:229},
    {target:{isContentEditable:true}},{target:{closest:()=>true}},{currentTarget:{querySelector:()=>true}}])
    assert.equal(rt.shortcutKey({...event,...patch},false),'');
});
