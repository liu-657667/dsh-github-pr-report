import test from 'node:test';
import assert from 'node:assert/strict';
import { githubAccountRoute, signedInLogin } from '../lib/github-account.js';

const request = (marked = true, origin = 'http://localhost') => new Request('http://localhost/api/dsh-github-pr-report/account', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin, ...(marked ? { 'x-dsh-pr-report': '1' } : {}) },
  body: '{}',
});

test('asks gh only for the github.com login and does not pass ambient GitHub tokens', async () => {
  const environment = { PATH: '/bin', GH_TOKEN: 'never-forward', GITHUB_TOKEN: 'never-forward', GH_DEBUG: 'api', UNRELATED_SECRET: 'never-forward', GH_CONFIG_DIR: '/explicit/profile' };
  const login = await signedInLogin({ environment, async runCommand(bin, args, options) {
    assert.equal(bin, 'gh');
    assert.deepEqual(args, ['api', 'user', '--hostname', 'github.com', '--jq', '.login']);
    assert.equal(options.env.GH_TOKEN, undefined);
    assert.equal(options.env.GITHUB_TOKEN, undefined);
    assert.equal(options.env.GH_DEBUG, undefined);
    assert.equal(options.env.UNRELATED_SECRET, undefined);
    assert.equal(options.env.GH_CONFIG_DIR, '/explicit/profile');
    assert.equal(options.env.GH_PROMPT_DISABLED, '1');
    assert.equal(options.timeout, 6000);
    assert.equal(options.shell, undefined);
    return { stdout: 'Octocat\n' };
  } });
  assert.equal(login, 'Octocat');
  assert.equal(environment.GH_TOKEN, 'never-forward');
  await assert.rejects(signedInLogin({ runCommand: async () => ({ stdout: 'invalid account' }) }));
});

test('only a marked JSON request is allowed; errors never return subprocess details', async () => {
  let called = 0;
  const route = githubAccountRoute(async () => { called++; return 'octocat'; });
  assert.equal((await route.fetch(request(false))).status, 403);
  const untyped = new Request('http://localhost/api/dsh-github-pr-report/account', { method: 'POST', headers: { 'x-dsh-pr-report': '1' } });
  assert.equal((await route.fetch(untyped)).status, 403);
  assert.equal(called, 0);
  const result = await route.fetch(request());
  assert.deepEqual(await result.json(), { login: 'octocat' });
  assert.equal(result.headers.get('cache-control'), 'no-store');
  const fail = githubAccountRoute(async () => { throw Error('sensitive subprocess stderr fixture'); });
  const rejected = await fail.fetch(request());
  assert.equal(rejected.status, 422);
  assert.ok(!(await rejected.text()).includes('sensitive subprocess stderr fixture'));
});
