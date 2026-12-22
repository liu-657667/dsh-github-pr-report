import assert from 'node:assert/strict';
import test from 'node:test';
import { sidebarRoute } from '../lib/sidebar-route.js';

const request = (login, marked = true) => new Request('http://localhost/api/dsh-github-pr-report/scan', {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(marked ? { 'x-dsh-pr-report': '1' } : {}) },
  body: JSON.stringify({ login }),
});
test('sidebar route requires a marked JSON request and a valid username before scanning', async () => {
  let calls = 0;
  const route = sidebarRoute(async () => { calls++; return 'report'; });
  assert.equal((await route.fetch(request('octocat', false))).status, 415);
  assert.equal((await route.fetch(request('octocat repo:example/private'))).status, 400);
  assert.equal(calls, 0);
  const response = await route.fetch(request('octocat'));
  assert.deepEqual(await response.json(), { report: 'report' });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(calls, 1);
});
test('sidebar prevents concurrent duplicate scans and releases its guard on error', async () => {
  let reject;
  let calls = 0;
  const route = sidebarRoute(async () => {
    if (++calls === 1) return new Promise((_, fail) => { reject = fail; });
    return 'report';
  });
  const running = route.fetch(request('octocat'));
  while (!reject) await new Promise(resolve => setImmediate(resolve));
  assert.equal((await route.fetch(request('octocat'))).status, 409);
  reject(new Error('API 限流'));
  assert.equal((await running).status, 502);
  assert.equal((await route.fetch(request('octocat'))).status, 200);
});

test('sidebar does not invoke the scanner for any account during a shared cooldown', async () => {
  let time = 1000, calls = 0;
  const cooldown = { until: 0 };
  const route = sidebarRoute(async () => {
    calls++;
    cooldown.until = 31000;
    return { report: 'partial', retryAt: 31000, incomplete: true };
  }, cooldown, () => time);
  assert.equal((await route.fetch(request('octocat'))).status, 200);
  const blocked = await route.fetch(request('another'));
  assert.equal(blocked.status, 429);
  assert.equal((await blocked.json()).retryAt, 31000);
  assert.equal(calls, 1);
  time = 31001;
  assert.equal((await route.fetch(request('octocat'))).status, 200);
  assert.equal(calls, 2);
});
