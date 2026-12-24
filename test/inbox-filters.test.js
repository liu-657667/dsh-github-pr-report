import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { scanReport, githubCooldown } from '../lib/report.js';
import { apply } from '../lib/index.js';

let client;
runInNewContext(readFileSync(new URL('../client/client.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load({ factory }) { client = factory(() => ({})); } } },
});

const id = 'demo/project#1', head = 'a'.repeat(40), prior = 'b'.repeat(40);
const now = '2026-12-24T00:00:00Z', then = '2026-12-22T00:00:00Z';
const reviewer = { login: 'alice', type: 'User' };
const failedJob = { id: 9, run_id: 7, head_sha: head, status: 'completed', conclusion: 'failure' };
const fixture = ({ title = 'UI', pr = {}, reviews = [], run = {}, jobs = [failedJob], workflowCount = 1, confirm } = {}) => {
  const calls = [];
  const pull = { base: { repo: { private: false } }, head: { sha: head }, state: 'open', mergeable: true,
    draft: false, requested_reviewers: [], requested_teams: [], updated_at: now, ...pr };
  const get = async path => {
    calls.push(path);
    if (path.startsWith('/search/issues?')) return { total_count: 1, items: [{
      number: 1, repository_url: 'https://api.github.com/repos/Demo/Project', title,
      state: 'open', updated_at: then, pull_request: {},
    }] };
    if (path.endsWith('/pulls/1')) return confirm && calls.filter(p => p === path).length === 2 ? confirm(pull) : pull;
    if (path.includes('/actions/runs?')) return { total_count: workflowCount, workflow_runs: [{
      id: 7, name: 'CI', head_sha: head, event: 'pull_request', pull_requests: [{ number: 1 }],
      status: 'completed', conclusion: 'failure', ...run,
    }] };
    if (path.includes('/jobs?')) return { total_count: jobs.length, jobs };
    if (path.includes('/comments?')) return [];
    if (path.includes('/reviews?')) return [...reviews];
    throw Error('Unexpected request ' + path);
  };
  return { calls, get, now: () => new Date(now), cooldown: { until: 0 } };
};
const scan = options => scanReport('demo', fixture(options));
const update = (previous, data) => client.updateInbox(previous, data.observations, data.searchIncomplete, data.checkedAt, data.inboxIndex);
const verifiedAt = { ci: now, review: now, conflict: now };

test('inbox view metadata uses PR update time and explicit non-draft review requests, never missing reviews', async () => {
  const data = await scan({ pr: { requested_reviewers: [reviewer] } });
  assert.deepEqual(data.inboxIndex[id], { updatedAt: now, reviewRequested: true });
  const fresh = update(null, data);
  assert.deepEqual(Object.keys(fresh.unread), []);
  const restored = client.normalizeInbox({ login: 'demo', accounts: { '@demo': fresh } });
  const row = restored.accounts['@demo'].seen[id];
  assert.equal(row.updatedAt, now);
  assert.equal(row.reviewRequested, true);
  assert.equal(row.ci, 'failed');
  const team = await scan({ pr: { requested_teams: [{ slug: 'release-team' }] } });
  assert.equal(team.inboxIndex[id].reviewRequested, true);
  for (const pr of [{}, { draft: true, requested_reviewers: [reviewer] },
    { requested_reviewers: [{ login: 'agent', type: 'Bot' }] }, { requested_teams: [{}] }]) {
    const other = await scan({ pr });
    assert.equal(other.inboxIndex[id].reviewRequested, undefined);
    assert.equal(update(fresh, other).seen[id].reviewRequested, undefined);
  }
});

test('author actions reflect the latest decision per reviewer, including dismissal, independently of the last comment', async () => {
  const request = { id: 11, user: reviewer, submitted_at: then, state: 'CHANGES_REQUESTED' };
  const comment = { id: 12, user: { ...reviewer, login: 'bob' }, submitted_at: now, state: 'COMMENTED' };
  const data = await scan({ reviews: [comment, request] });
  assert.equal(data.observations[0].review, '12:COMMENTED');
  assert.equal(data.inboxIndex[id].changesRequested, true);
  for (const state of ['APPROVED', 'DISMISSED']) {
    const resolved = await scan({ reviews: [request, { ...comment, state, user: { ...reviewer, login: 'Alice' } }] });
    assert.equal(resolved.inboxIndex[id].changesRequested, undefined);
  }
});

test('a changed PR head invalidates old details, while a failed confirmation preserves independent fields', async () => {
  const changed = await scan({ confirm: pull => ({ ...pull, head: { sha: prior } }) });
  assert.equal(changed.incomplete, true);
  assert.deepEqual(changed.observations[0].verified, { ci: false, conflict: false, review: false });
  assert.doesNotMatch(changed.report, /CI 作业失败|actions\/runs/);
  const failed = await scan({ confirm() { throw Error('limited'); } });
  assert.equal(failed.incomplete, true);
  assert.deepEqual(failed.observations[0].verified, { ci: false, conflict: true, review: true });
  assert.equal(failed.observations[0].ci, undefined);
  assert.doesNotMatch(failed.report, /CI 作业失败|actions\/runs/);
  for (const pr of [{ base: { repo: { private: true } } }, { base: {} },
    { head: { sha: [head] } }, { head: { sha: head, repo: { private: true } } }]) {
    const mock = fixture({ pr });
    const result = await scanReport('demo', mock);
    assert.equal(mock.calls.length, 2);
    assert.equal(result.observations[0].verified.ci, false);
    const changed = await scan({ confirm: pull => ({ ...pull, ...pr }) });
    assert.equal(changed.observations[0].verified.ci, false);
  }
});

test('a rate-limited job read prevents the final head request and shares its explicit deadline', async () => {
  const mock = fixture(), cooldown = { until: 0 }, requests = [];
  const data = await scanReport('demo', { cooldown, fetcher: async (url, init) => {
    const path = url.slice('https://api.github.com'.length);
    assert.equal(init.headers.authorization, undefined);
    requests.push(path);
    return path.includes('/jobs?')
      ? new Response('', { status: 429, headers: { 'retry-after': '30' } })
      : Response.json(await mock.get(path));
  } });
  assert.equal(requests.at(-1).includes('/jobs?'), true);
  assert.equal(requests.filter(path => path.endsWith('/pulls/1')).length, 1);
  assert.equal(data.observations[0].verified.ci, false);
  assert.equal(data.retryAt, cooldown.until);
  assert.ok(data.retryAt > Date.now());
});

test('DSH slash command honors the same active cooldown without starting a scan', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw Error('unexpected request'); });
  const before = githubCooldown.until;
  t.after(() => { githubCooldown.until = before; });
  githubCooldown.until = Date.now() + 60_000;
  let command;
  apply({ commands: { register(value) { command = value; } } });
  const result = await command.handler({ rawInput: 'demo' });
  assert.equal(result.kind, 'error');
  assert.match(result.text, /GitHub API 限额/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('foreign workflows, mixed jobs, short pages and unknown statuses never produce CI success or failure', async () => {
  for (const options of [
    { run: { event: 'push', conclusion: 'success' } },
    { run: { event: undefined } }, { run: { head_repository: { private: true } } },
    { run: { head_sha: prior, conclusion: 'success' } },
    { run: { pull_requests: [{ number: 100 }] } },
    { jobs: [{ ...failedJob, run_id: 8 }] }, { jobs: [{ ...failedJob, head_sha: prior }] },
    { jobs: [{ ...failedJob, run_id: undefined }] }, { jobs: [{ ...failedJob, head_sha: undefined }] },
    { jobs: [{ ...failedJob, id: undefined }] }, { jobs: [{ ...failedJob, status: undefined }] },
    { jobs: [{ ...failedJob, status: 'in_progress' }] },
    { workflowCount: 2, run: { conclusion: 'success' } },
    { run: { status: 'mystery', conclusion: 'success' } },
  ]) {
    const data = await scan(options);
    assert.equal(data.observations[0].verified.ci, false);
    assert.equal(data.observations[0].ci, undefined);
    assert.doesNotMatch(data.report, /CI 作业失败|主 CI 通过|主 CI 排队或等待中/);
  }
});

test('a PR title containing a CI label stays a title, even with no verified workflow', async () => {
  const title = 'UI：主 CI 通过；合并冲突';
  const data = await scan({ title, run: { head_sha: prior } });
  const item = client.parseReport(data.report).groups.flatMap(group => group.items)[0];
  assert.equal(item.title, title);
  assert.deepEqual(Array.from(item.tags), ['无主 CI 记录']);
  assert.equal(data.observations[0].verified.ci, false);
});

test('partial rows preserve prior values without manufacturing new independently verified changes', () => {
  const before = client.updateInbox(null, [{
    id, state: 'open', ci: 'passed', conflict: false, review: '9:APPROVED',
    verified: { ci: true, conflict: true, review: true },
  }], false, then);
  const after = client.updateInbox(before, [{
    id, state: 'open', ci: 'failed', review: '10:CHANGES_REQUESTED',
    verified: { ci: false, conflict: true, review: false },
  }], false, now);
  assert.equal(after.seen[id].review, '9:APPROVED');
  assert.equal(after.seen[id].ci, 'passed');
  assert.deepEqual(Object.values(after.seen[id].verifiedAt), [then, then, then]);
  assert.deepEqual(Object.keys(after.unread), []);
});

const key = n => 'demo/project#' + n;
function accountFixture() {
  const rows = [
    { ci: 'failed' },
    { ci: 'running', reviewRequested: true },
    { ci: 'passed', conflict: true },
    { ci: 'approval', changesRequested: true },
    { ci: 'failed', conflict: true, reviewRequested: true, verifiedAt: { ci: then, conflict: then, review: then } },
    { ci: 'failed', state: 'merged' },
    { ci: 'failed', conflict: true, verifiedAt: { ci: then, conflict: now } },
    { state: 'open' },
  ];
  const seen = {}, unread = {};
  rows.forEach((row, i) => {
    const keyId = key(i + 1);
    seen[keyId] = { state: 'open', verifiedAt, updatedAt: now.replace('24T', (10 + i) + 'T'), ...row };
    unread[keyId] = { title: 'Feature ' + (i + 1), changes: { ci: 'CI 作业失败' } };
  });
  return { checkedAt: now, seen, unread };
}
const selected = (account, filter = 'all', sort = 'updated', term = '') =>
  client.pageInbox([], account.unread, 'inbox', false, 1, 12, { account, filter, sort, term });

test('inbox filters require independently verified open fields and ignore stale, unread and terminal labels', () => {
  const account = accountFixture(), before = JSON.stringify(account);
  for (const [filter, expected] of Object.entries({ failed: [1], review: [2], conflict: [7, 3], mine: [7, 4, 3, 1] })) {
    const view = selected(account, filter);
    assert.deepEqual(Array.from(view.ids), expected.map(key));
    assert.deepEqual(Object.keys(view.unread), expected.map(key));
    assert.equal(selected({ ...account, stale: true }, filter).total, 0);
  }
  assert.deepEqual(Array.from(selected(account, 'mine', 'severity', 'feature 3').ids), [key(3)]);
  assert.equal(JSON.stringify(account), before);
});

test('sorting is global before paging, including across report groups, with stable fallback for RC8 records', () => {
  const account = accountFixture();
  assert.deepEqual(Array.from(selected(account).ids), [8, 7, 6, 5, 4, 3, 2, 1].map(key));
  assert.deepEqual(Array.from(selected(account, 'all', 'severity').ids), [1, 4, 2, 3, 8, 7, 6, 5].map(key));
  const row = n => ({ label: key(n).toUpperCase(), title: 'Feature ' + n });
  const groups = [
    { title: '需要处理', items: [row(1), row(3), row(4)] },
    { title: '等待、通过或待核实', items: [row(2), row(5)] },
  ];
  const page = client.pageInbox(groups, {}, 'all', false, 2, 2, { account });
  assert.deepEqual(Array.from(page.ids), [key(3), key(2)]);
  assert.equal(page.total, 5);
  assert.equal(page.pages, 3);
  assert.equal(page.groups[0].items[0].section, groups[0].title);
  assert.equal(page.groups[0].items[1].section, groups[1].title);
  assert.equal(groups[0].items[0].section, undefined);
  const old = { ...account, seen: {} };
  assert.equal(selected(old).undated, true);
  assert.deepEqual(Array.from(selected(old).ids), Object.keys(old.unread).reverse());
  assert.equal(selected(old, 'failed').total, 0);
});

test('unavailable bot comments cannot erase a verified human decision or a pending review request',async()=>{
  const data=fixture({run:{conclusion:'success'},pr:{requested_reviewers:[reviewer]},
    reviews:[{id:27,user:reviewer,submitted_at:now,state:'CHANGES_REQUESTED'}]});
  const get=data.get;
  data.get=path=>{if(path.includes('/comments?'))throw Error('unavailable');return get(path);};
  const result=await scanReport('demo',data);
  assert.equal(result.incomplete,true);
  assert.equal(result.observations[0].verified.review,true);
  assert.equal(result.inboxIndex[id].changesRequested,true);
  assert.equal(result.inboxIndex[id].reviewRequested,true);
  assert.match(result.report,/未完整核实：评论/);
});
