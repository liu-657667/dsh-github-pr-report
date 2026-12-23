import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { realpath, readFile, stat } from 'node:fs/promises';
import { isAbsolute, basename, join } from 'node:path';
import { devNull, homedir } from 'node:os';
import { github, githubCooldown } from './report.js';

const exec = promisify(execFile);
const loginPattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const repoPattern = /^[a-z\d_.-]{1,100}$/i;
const validRepo = value => typeof value === 'string' && repoPattern.test(value) && !['.', '..'].includes(value);
const fullName = value => typeof value === 'string' && value.split('/').length === 2 && loginPattern.test(value.split('/')[0]) && validRepo(value.split('/')[1]);
const stamp = clock => new Date(clock()).toISOString();

// Only paths explicitly configured on the DSH host are inspected. Browser input never names a path.
export function configuredRoots(environment = process.env) {
  try {
    const roots = JSON.parse(environment.DSH_GITHUB_PR_REPORT_REPOSITORIES ?? '[]');
    if (!Array.isArray(roots)) return [];
    return [...new Set(roots.filter(root => typeof root === 'string' && isAbsolute(root) && !root.includes('\0')))].slice(0, 12);
  } catch { return []; }
}
// Native desktop hosts may prefer an explicitly created config file instead of shell env.
export async function loadConfiguredRoots(environment=process.env, home=homedir()) {
  if (Object.hasOwn(environment,'DSH_GITHUB_PR_REPORT_REPOSITORIES')) return configuredRoots(environment);
  const filename=join(home,'.config','dsh-github-pr-report','repositories.json');
  try {
    const info=await stat(filename);
    if(!info.isFile()||info.size>16384)return [];
    return configuredRoots({DSH_GITHUB_PR_REPORT_REPOSITORIES:await readFile(filename,'utf8')});
  } catch { return []; }
}
function githubSlug(url) {
  const m = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([a-z\d-]+\/[a-z\d_.-]+?)(?:\.git)?\/?$/i.exec(url);
  return m && fullName(m[1]) ? m[1] : null;
}
function counts(text) {
  const m = /^(\d+)\s+(\d+)$/.exec(text.trim());
  return m ? { ahead: Number(m[1]), behind: Number(m[2]) } : null;
}
export function parseLocalStatus(text) {
  let branch = null, oid = null, tracking = null, uncommitted = 0, untracked = 0;
  const records = text.split('\0');
  for (let i=0; i<records.length; i++) {
    const line = records[i];
    if (line.startsWith('# branch.head ')) branch = line.slice(14);
    else if (line.startsWith('# branch.oid ')) oid = line.slice(13);
    else if (line.startsWith('# branch.upstream ')) tracking = line.slice(18);
    else if (/^[12u] /.test(line)) { uncommitted++; if (line.startsWith('2 ')) i++; }
    else if (line.startsWith('? ')) untracked++;
  }
  return { branch: branch === '(detached)' ? null : branch, detached: branch === '(detached)', oid: /^[a-f0-9]{40,64}$/.test(oid ?? '') ? oid : null,
    tracking, uncommitted, untracked };
}
export async function inspectLocal(root, { run = exec, clock = Date.now, resolve = realpath, environment = process.env, signal } = {}) {
  const env = Object.fromEntries(['PATH','HOME','USERPROFILE','SystemRoot','SYSTEMROOT','WINDIR','LANG','LC_ALL'].flatMap(k => typeof environment[k] === 'string' ? [[k, environment[k]]] : []));
  Object.assign(env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: devNull, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' });
  const dir = await resolve(root);
  const git = async args => {
    const { stdout } = await run('git', ['--no-optional-locks','-c','core.fsmonitor=false','-c','core.untrackedCache=false','-C',dir,...args], { cwd: dir, env, timeout: 6000, maxBuffer: 1024*1024, signal, windowsHide: true });
    return stdout;
  };
  const name = basename(dir);
  const top = (await git(['rev-parse','--show-toplevel'])).trim();
  if (await resolve(top) !== dir) throw Error('Not the configured worktree root');
  const worktree = parseLocalStatus(await git(['status','--porcelain=v2','--branch','-z','--untracked-files=normal','--ignore-submodules=all']));
  const checkedAt = stamp(clock);
  let origin = null, upstream = null, localMain = null;
  try { origin = githubSlug((await git(['config','--local','--get','remote.origin.url'])).trim()); } catch {}
  try { upstream = githubSlug((await git(['config','--local','--get','remote.upstream.url'])).trim()); } catch {}
  // This is not a fetch: compare cached canonical-name tracking reference only.
  if (upstream) {
    try {
      const delta = counts(await git(['rev-list','--left-right','--count','refs/heads/main...refs/remotes/upstream/main','--']));
      if (delta) localMain = { ...delta, basis: 'refs/remotes/upstream/main', observedAt: stamp(clock) };
    } catch {}
  }
  return { name, origin, upstream, worktree: { ...worktree, checkedAt }, localMain };
}
export async function localRepositories({ roots, inspect = inspectLocal, signal, clock = Date.now } = {}) {
  roots ??= await loadConfiguredRoots();
  const rows = [];
  for (const root of roots) {
    if (signal?.aborted) throw signal.reason;
    try { rows.push(await inspect(root, { signal, clock })); }
    catch { rows.push({ name: basename(root), error: '无法核实该宿主工作区', checkedAt: stamp(clock) }); }
  }
  return { configured: roots.length, rows, checkedAt: stamp(clock) };
}
export async function listForks(login, { get, clock = Date.now } = {}) {
  if (!loginPattern.test(login)) throw Error('Invalid login');
  // At most 100 repositories; no per-fork calls until the user selects an item.
  const raw = await get('/users/' + encodeURIComponent(login) + '/repos?type=owner&sort=updated&per_page=100&page=1');
  if (!Array.isArray(raw)) throw Error('GitHub 返回无效仓库列表');
  return { rows: raw.filter(row => row?.fork === true && row.private === false && fullName(row.full_name) && row.full_name.split('/')[0].toLowerCase() === login.toLowerCase())
    .map(row => ({ repo: row.full_name, defaultBranch: typeof row.default_branch === 'string' ? row.default_branch : null })), truncated: raw.length === 100, checkedAt: stamp(clock) };
}
export async function compareFork(login, repo, { get, clock = Date.now } = {}) {
  if (!loginPattern.test(login) || !validRepo(repo)) throw Error('Invalid fork');
  const row = await get('/repos/' + encodeURIComponent(login) + '/' + encodeURIComponent(repo));
  if (!row || row.fork !== true || row.private !== false || !fullName(row.full_name) || row.full_name.toLowerCase() !== (login+'/'+repo).toLowerCase()
      || row.parent?.private !== false || !fullName(row.parent?.full_name) || typeof row.default_branch !== 'string' || typeof row.parent.default_branch !== 'string'
      || !row.default_branch || !row.parent.default_branch) throw Error('只支持当前账号的公开 Fork 与公开上游');
  const [parentOwner, parentRepo] = row.parent.full_name.split('/');
  const spec = encodeURIComponent(row.parent.default_branch) + '...' + encodeURIComponent(login + ':' + row.default_branch);
  const cmp = await get('/repos/' + encodeURIComponent(parentOwner) + '/' + encodeURIComponent(parentRepo) + '/compare/' + spec);
  if (!Number.isSafeInteger(cmp?.ahead_by) || cmp.ahead_by < 0 || !Number.isSafeInteger(cmp?.behind_by) || cmp.behind_by < 0) throw Error('GitHub 返回无效比较结果');
  return { repo: row.full_name, upstream: row.parent.full_name, branch: row.default_branch, upstreamBranch: row.parent.default_branch,
    ahead: cmp.ahead_by, behind: cmp.behind_by, checkedAt: stamp(clock) };
}
export function repositoriesRoute({ local = localRepositories, makeGet = github, cooldown = githubCooldown, clock = Date.now } = {}) {
  let inFlight = false;
  const reply = (body, status=200) => Response.json(body, { status, headers: {'cache-control':'no-store'} });
  return { path:'/api/dsh-github-pr-report/repositories', methods:['POST'], requestBody:'buffered', async fetch(request) {
    if (request.headers.get('x-dsh-pr-report') !== '1' || !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return reply({error:'请从 DSH 看板读取仓库。'},415);
    let body;
    try { const raw = await request.text(); if (raw.length > 512) throw Error(); body = JSON.parse(raw); } catch { return reply({error:'请求格式不正确。'},400); }
    const action = body?.action;
    if (!['local','list','compare'].includes(action) || Object.keys(body ?? {}).some(k => !['action','login','repo'].includes(k)) || (action !== 'local' && (typeof body.login !== 'string' || !loginPattern.test(body.login))) || (action === 'compare' && !validRepo(body.repo))) return reply({error:'请求参数无效。'},400);
    if (inFlight) return reply({error:'正在读取仓库。'},409);
    if (action !== 'local' && cooldown.until > clock()) return reply({error:'GitHub 限流冷却，保留已知状态。',retryAt:cooldown.until},429);
    inFlight = true;
    try {
      const signal = AbortSignal.any([request.signal,AbortSignal.timeout(90000)]);
      if (action === 'local') return reply(await local({signal,clock}));
      const get = makeGet({signal,cooldown,clock});
      return reply(action === 'list' ? await listForks(body.login,{get,clock}) : await compareFork(body.login,body.repo,{get,clock}));
    } catch (error) { return reply({error: action === 'local' ? '宿主工作区读取未完成。' : error?.message || 'GitHub 核验未完成。', ...(error?.retryAt > clock() ? {retryAt:error.retryAt} : {})},error?.retryAt > clock() ? 429 : 502); }
    finally { inFlight = false; }
  }};
}
