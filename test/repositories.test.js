import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, stat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configuredRoots, loadConfiguredRoots, parseLocalStatus, inspectLocal, localRepositories, listForks, compareFork, repositoriesRoute } from '../lib/repositories.js';

const fixed=()=>Date.parse('2026-12-23T03:00:00Z');
const now='2026-12-23T03:00:00.000Z';
test('only explicit absolute host roots are accepted and deduplicated',()=>{
  assert.deepEqual(configuredRoots({DSH_GITHUB_PR_REPORT_REPOSITORIES:JSON.stringify(['/a','a','/a','/b',42])}),['/a','/b']);
  assert.deepEqual(configuredRoots({DSH_GITHUB_PR_REPORT_REPOSITORIES:'oops'}),[]);
  assert.deepEqual(configuredRoots({}),[]);
});
test('host config file is opt-in and explicit environment takes precedence',async t=>{
  const home=await mkdtemp(join(tmpdir(),'chisu-config-'));t.after(()=>rm(home,{recursive:true,force:true}));
  assert.deepEqual(await loadConfiguredRoots({},home),[]);
  const dir=join(home,'.config','dsh-github-pr-report');await mkdir(dir,{recursive:true});
  await writeFile(join(dir,'repositories.json'),JSON.stringify(['/fixture/repo']));
  assert.deepEqual(await loadConfiguredRoots({},home),['/fixture/repo']);
  assert.deepEqual(await loadConfiguredRoots({DSH_GITHUB_PR_REPORT_REPOSITORIES:'[]'},home),[]);
});
test('porcelain v2 status recognizes detached HEAD and rename record without exposing paths',()=>{
  const raw=['# branch.oid '+'a'.repeat(40),'# branch.head (detached)','1 .M N... sample filename','2 R. N... new name','? original name','? new directory/'].join('\0');
  assert.deepEqual(parseLocalStatus(raw),{branch:null,detached:true,oid:'a'.repeat(40),tracking:null,uncommitted:2,untracked:1});
});
test('real Git fixture separates worktree from cached main, preserves index and ignores private remote URLs',async t=>{
  const root=await mkdtemp(join(tmpdir(),'chisu-repo-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
  git('init','-b','main');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
  await writeFile(join(root,'data.txt'),'one');git('add','data.txt');git('commit','-m','base'); const base=git('rev-parse','HEAD');
  git('remote','add','origin','https://github.com/demo/fork.git');git('remote','add','upstream','https://github.com/parent/main.git');
  git('switch','-c','temp');await writeFile(join(root,'data.txt'),'two');git('commit','-am','upstream change');const ahead=git('rev-parse','HEAD');
  git('update-ref','refs/remotes/upstream/main',ahead);git('switch','-c','feature/demo',base);await writeFile(join(root,'data.txt'),'local change');await writeFile(join(root,'new.txt'),'untracked');
  const index=join(root,'.git','index');const before=await readFile(index);const mt=(await stat(index)).mtimeMs;
  const r=await inspectLocal(root,{clock:fixed});assert.equal(r.origin,'demo/fork');assert.equal(r.upstream,'parent/main');
  assert.deepEqual(r.worktree,{branch:'feature/demo',detached:false,oid:base,tracking:null,uncommitted:1,untracked:1,checkedAt:now});
  assert.deepEqual(r.localMain,{ahead:0,behind:1,basis:'refs/remotes/upstream/main',observedAt:now});
  assert.deepEqual(await readFile(index),before);assert.equal((await stat(index)).mtimeMs,mt);assert.equal(git('rev-parse','main'),base);
  git('remote','set-url','origin','https://credential@example.invalid/secret');
  assert.equal((await inspectLocal(root,{clock:fixed})).origin,null);
  git('update-ref','-d','refs/remotes/upstream/main');assert.equal((await inspectLocal(root,{clock:fixed})).localMain,null);
});
test('failed host inspection returns basename and explicit unknown, not path, stderr or fake zero',async()=>{
  const result=await localRepositories({roots:['/confidential/path/project'],clock:fixed,inspect:async()=>{throw Error('private data')}});
  assert.equal(result.rows[0].name,'project');assert.equal(result.rows[0].checkedAt,now);assert.ok(result.rows[0].error);assert.ok(!JSON.stringify(result).includes('/confidential')&&!JSON.stringify(result).includes('private data'));
});
test('fork listing is bounded and does not look up private or non-owned repositories',async()=>{
  const calls=[];
  const result=await listForks('demo',{clock:fixed,get:async p=>{calls.push(p);return [{fork:true,private:false,full_name:'demo/fork',default_branch:'main'},{fork:true,private:true,full_name:'demo/private'},{fork:false,private:false,full_name:'demo/not'},{fork:true,private:false,full_name:'other/fork'}]}});
  assert.equal(calls.length,1);assert.deepEqual(result,{rows:[{repo:'demo/fork',defaultBranch:'main'}],truncated:false,checkedAt:now});
});
test('compares selected public fork against parent default branch and separate online time',async()=>{
  const calls=[];const result=await compareFork('demo','fork',{clock:fixed,get:async p=>{calls.push(p);return calls.length===1?{fork:true,private:false,full_name:'demo/fork',default_branch:'dev',parent:{private:false,full_name:'upstream/original',default_branch:'main'}}:{ahead_by:2,behind_by:5}}});
  assert.deepEqual(calls,['/repos/demo/fork','/repos/upstream/original/compare/main...demo%3Adev']);
  assert.deepEqual(result,{repo:'demo/fork',upstream:'upstream/original',branch:'dev',upstreamBranch:'main',ahead:2,behind:5,checkedAt:now});
  await assert.rejects(compareFork('demo','fork',{get:async()=>({fork:true,private:true})}),/公开 Fork/);
});
const req=(body,mark=true)=>new Request('http://localhost/api/dsh-github-pr-report/repositories',{method:'POST',headers:{'content-type':'application/json',...(mark?{'x-dsh-pr-report':'1'}:{})},body:JSON.stringify(body)});
test('route accepts only marked actions, no client filesystem path, and shared cooldown leaves local status available',async()=>{
  let calls=0;const cooldown={until:fixed()+1000};const route=repositoriesRoute({clock:fixed,cooldown,local:async()=>({rows:[],configured:0}),makeGet:()=>async()=>{calls++;return []}});
  assert.equal((await route.fetch(req({action:'local'},false))).status,415);
  assert.equal((await route.fetch(req({action:'local',path:'/private'}))).status,400);
  assert.equal((await route.fetch(req({action:'compare',login:'demo',repo:'../foo'}))).status,400);
  assert.equal((await route.fetch(req({action:'list',login:'demo'}))).status,429);
  const r=await route.fetch(req({action:'local'}));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(calls,0);
  cooldown.until=0;assert.equal((await route.fetch(req({action:'list',login:'demo'}))).status,200);assert.equal(calls,1);
});
