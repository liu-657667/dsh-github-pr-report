import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { delimiter } from 'node:path';
import { promisify } from 'node:util';

const loginPattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const run = promisify(execFile);

export async function signedInLogin({ runCommand = run, environment = process.env, signal } = {}) {
  const pass = [
    'PATH', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'SystemRoot', 'SYSTEMROOT', 'WINDIR',
    'GH_CONFIG_DIR', 'XDG_CONFIG_HOME', 'XDG_RUNTIME_DIR', 'DBUS_SESSION_BUS_ADDRESS',
    'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy',
    'SSL_CERT_FILE', 'SSL_CERT_DIR', 'LANG', 'LC_ALL',
  ];
  const env = Object.fromEntries(pass.flatMap(key => typeof environment[key] === 'string' ? [[key, environment[key]]] : []));
  Object.assign(env, { GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' });
  if (process.platform === 'darwin') env.PATH = [env.PATH, '/opt/homebrew/bin', '/usr/local/bin'].filter(Boolean).join(delimiter);
  const { stdout } = await runCommand('gh', ['api', 'user', '--hostname', 'github.com', '--jq', '.login'], {
    timeout: 6000, maxBuffer: 4096, cwd: homedir(), env, signal, windowsHide: true,
  });
  const login = stdout.trim();
  if (!loginPattern.test(login)) throw new Error('Invalid GitHub username');
  return login;
}

export function githubAccountRoute(lookup = signedInLogin) {
  let inFlight = false;
  const reply = (data, status = 200) => Response.json(data, {
    status, headers: { 'cache-control': 'no-store' },
  });
  return {
    path: '/api/dsh-github-pr-report/account',
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      // DSH's fetch bridge owns browser authentication and Host/Origin checks.
      if (request.headers.get('x-dsh-pr-report') !== '1'
        || !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return reply({ error: '请从 DSH 看板识别账号。' }, 403);
      }
      if (inFlight) return reply({ error: '正在识别 GitHub 账号。' }, 409);
      inFlight = true;
      try {
        const login = await lookup({ signal: request.signal });
        if (!loginPattern.test(login)) throw new Error('Invalid GitHub username');
        return reply({ login });
      } catch (error) {
        return reply({ error: error?.code === 'ENOENT'
          ? 'DSH 宿主未找到 gh。可手填一次，或安装 GitHub CLI。'
          : '未能识别 gh 账号。请在运行 DSH 的电脑确认 gh 已登录 GitHub.com，或手填一次。' }, 422);
      } finally {
        inFlight = false;
      }
    },
  };
}
