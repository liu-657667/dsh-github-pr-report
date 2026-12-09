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
