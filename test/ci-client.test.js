import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Exercise the same ModuleLoader entry as the host, with no storage or network.
let client;
runInNewContext(readFileSync(new URL('../client/client.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load({ factory }) { client = factory(() => ({})); } } }
});
const checkedAt = '2026-01-01T00:00:00.000Z';
const head = 'a'.repeat(40);
const pr = 'https://github.com/demo/project/pull/9';
const url = 'https://github.com/demo/project/actions/runs/7';
const run = { id: 7, name: 'Tests', status: 'failed', url };
const summary = {
  repo: 'demo/project', number: 9, head, headConfirmed: true, checkedAt, missing: [],
  runs: [run], checks: [{ id: 7, name: 'Build', status: 'timeout' }], statuses: []
};
const job = {
  id: 8, name: 'Test matrix', status: 'failed', category: 'test', url: url + '/job/8',
  steps: [{ name: 'Do not copy step details', status: 'failed' }]
};
const details = {
  head, runId: 7, runStatus: 'failed', complete: true, checkedAt: '2026-01-01T00:05:00.000Z',
  jobs: [job]
};

test('CI Markdown names the exact PR, head and observed failures with independent timestamps', () => {
  for (const lang of ['zh', 'en']) {
    const text = client.ciMarkdown(summary, { 7: details }, lang);
    for (const part of ['[demo/project#9](' + pr + ')', head, checkedAt, details.checkedAt,
      'Tests', '(' + url + ')', 'Build', '(' + pr + '/checks)', 'Test matrix', '(' + job.url + ')']) {
      assert.ok(text.includes(part), part);
    }
    assert.equal(text.split(job.url).length, 2, 'source-local numeric IDs must not duplicate jobs');
    assert.match(text, lang === 'zh' ? /无法.*根因/ : /cannot establish a root cause/);
    assert.doesNotMatch(text, /Do not copy|Test step failed|测试步骤失败/);
  }
});

test('partial CI evidence, unread jobs and approval states never become verified job failures', () => {
  const limited = { ...summary, missing: ['checks'], checks: [] };
  const first = client.ciMarkdown(limited, {}, 'en');
  assert.match(first, /Unverified sources · checks/);
  assert.match(first, /Jobs not checked/);
  assert.doesNotMatch(first, /\/job\//);
  const jobs = ['action', 'cancelled', 'stale', 'unknown', 'running', 'passed', 'neutral', 'skipped']
    .map((status, id) => ({ ...job, id: id + 1, status, category: status, url: url + '/job/' + (id + 1) }));
  const partial = client.ciMarkdown(limited, { 7: { ...details, jobs, complete: false } }, 'zh');
  assert.match(partial, /任务列表不完整/);
  assert.match(partial, /尚未核实到失败任务/);
  assert.doesNotMatch(partial, /\/job\//);
});

test('CI refuses to copy unconfirmed heads, older jobs, changed run IDs and noncanonical links', () => {
  const unavailable = { ...summary, runs: [], checks: [], missing: ['workflows', 'checks', 'statuses'] };
  assert.equal(client.ciMarkdown(unavailable, {}, 'en'), '');
  for (const patch of [{ headConfirmed: false }, { missing: ['head'] }, { runs: [{ ...run, url: 'https://example.invalid' }] }]) {
    assert.equal(client.ciMarkdown({ ...summary, ...patch }, { 7: details }, 'en'), '');
  }
  for (const patch of [
    { head: 'b'.repeat(40) }, { runId: 3 }, { jobs: [job, job] },
    { jobs: [{ ...job, url: 'https://example.invalid' }] },
    { jobs: [{ ...job, url: url + '/job/10' }] },
    { jobs: [{ ...job, status: 'unknown', category: 'test' }] }
  ]) {
    assert.equal(client.ciMarkdown(summary, { 7: { ...details, ...patch } }, 'en'), '');
  }
});

test('CI keeps multiline job names literal in Markdown and strips direction overrides', () => {
  const name = 'x``y\n- [link](path)\u202E';
  const text = client.ciMarkdown(summary, { 7: { ...details, jobs: [{ ...job, name }] } }, 'en');
  assert.ok(text.includes('``` x``y - [link](path) ```'));
  assert.doesNotMatch(text, /\u202E|\n- \[link\]/);
});

test('a newer job receipt with a changed workflow outcome cannot substantiate the old failure',()=>{
  const changed={...details,runStatus:'passed',jobs:[]};
  assert.equal(client.ciMarkdown(summary,{7:changed},'zh'),'');
});
