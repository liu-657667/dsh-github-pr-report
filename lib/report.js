const API = 'https://api.github.com';
const UI = 'https://github.com';
const PAGE = 100;
const SEARCH_MAX = 1000;
const MAX_OPEN = 50;
const CONCURRENCY = 3;
const RECENT = 5;
const loginPattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const repoPattern = /^[a-z\d_.-]+\/[a-z\d_.-]+$/i;

export class GitHubError extends Error {
  constructor(message, retryAt = null) {
    super(message);
    this.retryAt = retryAt;
  }
}

// Public anonymous requests share a cooldown across the sidebar and command.
export const githubCooldown = { until: 0 };
function limited(until) {
  return new GitHubError('触发 GitHub API 限额' + (until
    ? '，预计 ' + new Date(until).toISOString() + '（UTC）恢复' : '，请稍后重试'), until);
}
function retryDeadline(headers, now) {
  const value = headers.get('retry-after');
  const at = value && /^\d+$/.test(value.trim()) ? now + Number(value) * 1000
    : value ? Date.parse(value) : NaN;
  // Primary quota reset is authoritative only when GitHub confirms exhaustion.
  const reset = headers.get('x-ratelimit-remaining') === '0'
    ? Number(headers.get('x-ratelimit-reset')) * 1000 : NaN;
  return Math.max(0, ...[at, reset].filter(t => Number.isFinite(t) && t > now && t <= 8.64e15));
}

function pagePath(path, page) {
  return path + (path.includes('?') ? '&' : '?') + 'per_page=' + PAGE + '&page=' + page;
}

export function github({ fetcher = globalThis.fetch, signal, cooldown = githubCooldown, clock = Date.now } = {}) {
  let rateLimitError;
  return async function get(path) {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid GitHub API path');
    if (signal?.aborted) throw signal.reason;
    if (cooldown.until > clock()) throw limited(cooldown.until);
    if (rateLimitError) throw rateLimitError;
    const timeout = AbortSignal.timeout(12000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let r;
    try {
      r = await fetcher(API + path, {
        redirect: 'error',
        headers: { accept: 'application/vnd.github+json', 'user-agent': 'dsh-github-pr-report' },
        signal: combined,
      });
    } catch {
      if (signal?.aborted) throw signal.reason;
      throw new GitHubError('GitHub 请求未完成（网络、超时或重定向）');
    }
    if (!r.ok) {
      if (r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.has('retry-after')))) {
        const until = retryDeadline(r.headers, clock());
        if (until) cooldown.until = Math.max(cooldown.until, until);
        rateLimitError = limited(cooldown.until > clock() ? cooldown.until : null);
        throw rateLimitError;
      }
      throw new GitHubError('GitHub API 返回 HTTP ' + r.status);
    }
    return r.json();
  };
}

async function paginate(get, path, { key, cap = Infinity } = {}) {
  const all = [], ids = new Set();
  let total, complete = true;
  for (let page = 1; all.length < cap; page++) {
    const data = await get(pagePath(path, page));
    const list = key ? data[key] : data;
    if (!Array.isArray(list)) throw new GitHubError('GitHub 分页响应格式不符');
    if (key) {
      if (page === 1) total = data.total_count;
      if (!Number.isSafeInteger(total) || total < 0 || total !== data.total_count) complete = false;
    }
    for (const item of list) {
      if (item?.id !== undefined) {
        if (ids.has(item.id)) { complete = false; continue; }
        ids.add(item.id);
      }
      all.push(item);
    }
    if (!complete || list.length < PAGE || (key && all.length >= total)) {
      return { items: all.slice(0, cap), complete: complete && all.length <= cap && (!key || all.length === total) };
    }
  }
  return { items: all.slice(0, cap), complete: false };
}

function asCandidate(item) {
  const repo = item.repository_url?.slice((API + '/repos/').length);
  if (!item.repository_url?.startsWith(API + '/repos/') || !repoPattern.test(repo ?? '') || repo.split('/').some(p => p === '.' || p === '..') || !Number.isSafeInteger(item.number) || item.number < 1 || !item.pull_request) return null;
  return { repo, number: item.number, title: item.title ?? '', updated: item.updated_at ?? '', url: UI + '/' + repo + '/pull/' + item.number, state: item.state, mergedAt: item.pull_request.merged_at, draft: item.draft };
}

export async function discover(get, login) {
  const q = 'is:pr is:public author:' + login;
  const path = '/search/issues?q=' + encodeURIComponent(q) + '&sort=updated&order=desc';
  let totalCount = 0;
  let incomplete = false;
  const rows = new Map();
  let rawCount = 0;
  for (let page = 1; page * PAGE <= SEARCH_MAX; page++) {
    let data;
    try { data = await get(pagePath(path, page)); }
    catch (e) {
      if (page === 1 || e?.name === 'AbortError' || e?.name === 'TimeoutError') throw e;
      incomplete = true;
      break;
    }
    if (!Array.isArray(data.items) || !Number.isSafeInteger(data.total_count)) throw new GitHubError('GitHub 搜索响应格式不符');
    if (page === 1) totalCount = data.total_count;
    incomplete ||= data.incomplete_results === true || data.total_count !== totalCount;
    rawCount += data.items.length;
    for (const item of data.items) {
      const row = asCandidate(item);
      if (row) rows.set(row.repo.toLowerCase() + '#' + row.number, row);
    }
    if (data.items.length < PAGE || rows.size >= totalCount) break;
  }
  incomplete ||= rawCount !== rows.size || rows.size !== totalCount;
  return { rows: [...rows.values()], totalCount, incomplete };
}

const sha = /^[0-9a-f]{40}$/i;
export function publicHead(pr, message = 'Public PR or head not verified') {
  const hash = pr?.head?.sha;
  if (pr?.base?.repo?.private !== false || pr.head?.repo?.private === true || typeof hash !== 'string' || !sha.test(hash))
    throw new GitHubError(message);
  return hash;
}
export function matchesPull(run, head, number) {
  const refs = run?.pull_requests;
  return run?.head_sha === head && run.event === 'pull_request' && run.head_repository?.private !== true
    && (refs == null || (Array.isArray(refs) && (!refs.length || refs.some(p => p?.number === number))));
}
const human = user => typeof user?.login === 'string' && loginPattern.test(user.login)
  && user.type !== 'Bot' && !/-bot$/i.test(user.login);
const utcStamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) && Number.isFinite(Date.parse(value));
const bot = /^(?:clawsweeper)(?:\[bot\])?$/i;
function botReview(items, row) {
  return items.flatMap(c => {
    if (!bot.test(c.user?.login ?? '') || !Number.isSafeInteger(c.id)) return [];
    const found = /^\*\*Reviewed head:\*\*\s+`([0-9a-f]{7,40})`/mi.exec(c.body ?? '');
    return found ? [{ sha: found[1], updated: c.updated_at ?? '', url: row.url + '#issuecomment-' + c.id }] : [];
  }).sort((a, b) => b.updated.localeCompare(a.updated))[0];
}

function labelRun(run, jobs) {
  if (!run) return '无主 CI 记录';
  const c = run.conclusion;
  if (run.status !== 'completed') return run.status === 'in_progress' ? '主 CI 运行中'
    : ['queued', 'pending', 'waiting', 'requested'].includes(run.status) ? '主 CI 排队或等待中' : 'CI 未核实';
  if (c === 'success') return '主 CI 通过';
  const failed = jobs?.items.filter(x => x.conclusion === 'failure' && x.status === 'completed') ?? [];
  if (failed.length) return 'CI 作业失败（' + failed.length + (jobs.complete ? '' : '+') + ' 项）';
  if (jobs?.complete && jobs.items.length === 0) {
    if (c === 'action_required') return 'CI 未启动，需审批或其他操作';
    if (c === 'failure') return '工作流报失败，但没有执行作业';
  }
  if (c === 'action_required') return 'CI 需要操作，作业执行情况待核实';
  if (c === 'failure') return '工作流报失败，未确认失败作业';
  return '主 CI：' + (c ?? '结论未知');
}

async function details(get, row, signal) {
  const base = '/repos/' + row.repo;
  const purl = base + '/pulls/' + row.number;
  let pr = await get(purl);
  const invalidHead = '未确认公开 PR 或提交 SHA';
  let hash = publicHead(pr, invalidHead);
  if (pr.mergeable === null) {
    await new Promise(resolve => setTimeout(resolve, 250));
    if (signal?.aborted) throw signal.reason;
    pr = await get(purl);
    hash = publicHead(pr, invalidHead);
  }
  const request = [
    ['CI', paginate(get, base + '/actions/runs?head_sha=' + hash + '&event=pull_request', { key: 'workflow_runs', cap: 200 })],
    ['评论', paginate(get, base + '/issues/' + row.number + '/comments', { cap: 200 })],
    ['人工评审', paginate(get, purl + '/reviews', { cap: 200 })],
  ];
  const results = await Promise.allSettled(request.map(x => x[1]));
  if (signal?.aborted) throw signal.reason;
  const missing = [];
  const values = results.map((x, i) => {
    if (x.status === 'fulfilled') {
      if (!x.value.complete) missing.push(request[i][0] + '分页不完整（最多 200 项）');
      return x.value.items;
    }
    missing.push(request[i][0] + '：' + x.reason.message);
    return [];
  });
  const candidates = values[0].filter(x => Number.isSafeInteger(x?.id) && x.id > 0 && matchesPull(x, hash, row.number))
    .sort((a, b) => b.id - a.id);
  const run = candidates.find(x => x.name === 'CI') ?? candidates.find(x => /^(test|build|check|verify|ci)(\b|[_-])/i.test(x.name ?? ''));
  let knownCi = results[0].status === 'fulfilled' && results[0].value.complete;
  let jobs;
  if (knownCi && run?.status === 'completed' && ['failure', 'action_required'].includes(run.conclusion)) {
    try {
      const page = await paginate(get, base + '/actions/runs/' + run.id + '/jobs', { key: 'jobs', cap: 300 });
      const items = page.items.filter(j => Number.isSafeInteger(j?.id) && j.id > 0 && j.head_sha === hash && j.run_id === run.id);
      jobs = { items, complete: page.complete && items.length === page.items.length };
      if (!jobs.complete) missing.push('CI 作业未完整核实');
    }
    catch (e) { if (signal?.aborted) throw signal.reason; missing.push('CI 作业：' + e.message); }
  }
  // Confirm the head after the last CI read. A failed check leaves the other
  // observations usable, but a changed head invalidates the whole old detail.
  if (knownCi && run) {
    let confirmed;
    try { confirmed = await get(purl); }
    catch (e) {
      if (signal?.aborted) throw signal.reason;
      knownCi = false;
      missing.push('CI：' + e.message);
    }
    if (knownCi) {
      if (publicHead(confirmed, invalidHead) !== hash)
        throw new GitHubError('PR 提交已变化或未确认，请重新核验');
      pr = confirmed;
    }
  }
  const review = botReview(values[1], row);
  const reviews = new Map();
  for (const v of values[2].sort((a,b) => (a.submitted_at ?? '').localeCompare(b.submitted_at ?? ''))) {
    if (human(v.user) && Number.isSafeInteger(v.id) && v.id > 0 && ['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(v.state)) reviews.set(v.user.login.toLowerCase(), v.state);
  }
  const latestHuman = values[2].filter(v => human(v.user) && Number.isSafeInteger(v.id) && v.id > 0
    && ['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED'].includes(v.state)).at(-1);
  const ci = knownCi ? labelRun(run, jobs) : 'CI 未核实';
  const knownReviews = results[2].status === 'fulfilled' && results[2].value.complete;
  const knownComments = results[1].status === 'fulfilled' && results[1].value.complete;
  const inbox = {
    ...(typeof pr.mergeable === 'boolean' ? { conflict: pr.mergeable === false || pr.mergeable_state === 'dirty' } : {}),
    ...(knownCi && ci.startsWith('CI 作业失败') ? { ci: 'failed' }
      : knownCi && run?.status === 'completed' && run.conclusion === 'success' ? { ci: 'passed' }
      : knownCi && run?.conclusion === 'action_required' && jobs?.complete && jobs.items.length === 0 ? { ci: 'approval' }
      : knownCi && run && ['queued', 'in_progress', 'requested', 'waiting', 'pending'].includes(run.status) ? { ci: 'running' } : {}),
    ...(knownReviews ? { review: latestHuman ? latestHuman.id + ':' + latestHuman.state : null } : {}),
  };
  const verified = {
    ci: knownCi && Object.hasOwn(inbox, 'ci'),
    conflict: Object.hasOwn(inbox, 'conflict'),
    review: knownReviews, // Bot comments have their own completeness flag.
  };
  const flags = [];
  const changesRequested = knownReviews && [...reviews.values()].includes('CHANGES_REQUESTED');
  const reviewRequested = pr.draft === false && (
    (Array.isArray(pr.requested_reviewers) && pr.requested_reviewers.some(human))
    || (Array.isArray(pr.requested_teams) && pr.requested_teams.some(team => typeof team?.slug === 'string' && team.slug.trim()))
  );
  if (inbox.conflict === true) flags.push('合并冲突');
  if (changesRequested) flags.push('人工要求修改');
  if (knownComments && review && !hash.startsWith(review.sha.toLowerCase())) flags.push('机器人评审过期');
  if (knownCi && ci.startsWith('CI 作业失败')) flags.push('检查失败作业');
  return { ...row, state: pr.state, mergedAt: pr.merged_at, draft: pr.draft, head: hash,
    updated: utcStamp(pr.updated_at) ? pr.updated_at : row.updated, reviewRequested, changesRequested,
    mergeUnknown: typeof pr.mergeable !== 'boolean', ci, ciName: knownCi ? run?.name : undefined,
    ciUrl: knownCi && run ? UI + '/' + row.repo + '/actions/runs/' + run.id : null,
    review: knownComments ? review : undefined, flags, missing, inbox, verified };
}

async function pool(items, fn) {
  let cursor = 0;
  const out = [];
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
}

const clean = (s, max = 180) => [...String(s).replace(/[\r\n\t]/g, ' ').replace(/\p{Cf}/gu, '')].slice(0, max).join('').replace(/[&<>"'\\`*_{}\[\]~|!()]/g, x => '&#' + x.codePointAt(0) + ';');
const link = row => '[' + row.repo + '#' + row.number + '](' + row.url + ')';
// A title may itself contain the delimiter followed by a convincing status.
const titleText = row => clean(row.title).replaceAll('：', '&#65306;');
const date = s => /^\d{4}-\d\d-\d\d/.test(s ?? '') ? s.slice(0,10) : '日期未知';

export async function scanReport(login, { get, fetcher, signal, now = () => new Date(), cooldown = githubCooldown } = {}) {
  if (!loginPattern.test(login)) throw new Error('用法：/github-pr-report <GitHub 用户名>（例如 octocat）');
  get ??= github({ fetcher, signal, cooldown });
  const d = await discover(get, login);
  const open = d.rows.filter(row => row.state === 'open');
  const merged = d.rows.filter(row => row.state === 'closed' && row.mergedAt);
  const closed = d.rows.filter(row => row.state === 'closed' && !row.mergedAt);
  const rows = await pool(open.slice(0, MAX_OPEN), async row => {
    try { return await details(get, row, signal); }
    catch (e) {
      if (signal?.aborted) throw signal.reason;
      return { ...row, flags: [], ci: '详情未核实', missing: [e.message] };
    }
  });
  if (signal?.aborted) throw signal.reason;
  const checkedAt = now().toISOString();
  const active = rows.filter(row => row.state === 'open');
  const changed = rows.filter(row => row.state !== 'open');
  const report = [
    '# GitHub PR 报告：@' + login,
    '生成时间（UTC）：' + checkedAt,
    '公开 PR 搜索：开放 **' + open.length + '**，已合并 **' + merged.length + '**，关闭未合并 **' + closed.length + '**；已发现 ' + d.rows.length + ' 条。',
  ];
  if (d.incomplete) report.push('⚠️ 搜索结果不完整（GitHub 报告 ' + d.totalCount + ' 条，单查询最多 1,000 条）；数量仅代表本次收到的记录。');
  if (open.length > MAX_OPEN) report.push('⚠️ 只核查最近更新的 ' + MAX_OPEN + ' 条开放 PR；其余只列链接。');
  if (changed.length) report.push('⚠️ ' + changed.length + ' 条 PR 在扫描期间关闭，顶部为搜索时的快照。');
  function section(title, lines) { report.push('', '## ' + title, ...(lines.length ? lines : ['无'])); }
  function openLine(x) {
    const label = x.ciName && x.ciName !== 'CI' ? x.ci + '（' + x.ciName + '）' : x.ci;
    const ci = x.ciUrl ? '[' + clean(label) + '](' + x.ciUrl + ')' : clean(label);
    const rev = x.review ? '；[ClawSweeper 评审](' + x.review.url + ')' : '';
    return '- ' + link(x) + ' ' + titleText(x) + '：' + (x.draft ? 'Draft；' : '') + (x.flags.length ? x.flags.join('、') + '；' : '') + ci + rev + (x.mergeUnknown ? '；合并状态待计算' : '') + (x.missing?.length ? '；未完整核实：' + clean(x.missing.join('、')) : '');
  }
  const uncertain = active.filter(x => x.missing?.length || x.mergeUnknown).length;
  if (uncertain) report.push('⚠️ ' + uncertain + ' 条开放 PR 的详情未完整核实，不代表没有阻塞。');
  const actionable = active.filter(x => x.flags.length).map(openLine);
  section('需要处理', actionable.length ? actionable : uncertain ? ['未确认有需处理项；部分详情待核实。'] : []);
  section('等待、通过或待核实', active.filter(x => !x.flags.length).map(openLine));
  if (open.length > MAX_OPEN) section('开放 PR（未检查详情）', open.slice(MAX_OPEN).map(x => '- ' + link(x) + ' ' + titleText(x)));
  if (changed.length) section('扫描过程中状态变化', changed.map(x => '- ' + link(x) + (x.mergedAt ? ' 已合并' : ' 已关闭，未合并')));
  section('最近合并', merged.sort((a,b) => b.mergedAt.localeCompare(a.mergedAt)).slice(0, RECENT).map(x => '- ' + date(x.mergedAt) + ' ' + link(x) + ' ' + titleText(x)));
  section('最近更新的未合并关闭 PR', closed.slice(0, RECENT).map(x => '- ' + date(x.updated) + ' ' + link(x) + ' ' + titleText(x)));
  const observed = new Map(d.rows.map(row => [row.repo.toLowerCase() + '#' + row.number, row]));
  for (const row of rows) observed.set(row.repo.toLowerCase() + '#' + row.number, row);
  const observations = [...observed].flatMap(([id, row]) => {
    const state = row.state === 'open' ? 'open' : row.state === 'closed'
      ? (typeof row.mergedAt === 'string' && row.mergedAt ? 'merged' : row.mergedAt === null ? 'closed' : undefined)
      : undefined;
    return state ? [{
      id, title: String(row.title).slice(0, 180), state, ...(row.inbox ?? {}),
      ...(state === 'open' ? { verified: row.verified ?? { ci: false, conflict: false, review: false } } : {}),
    }] : [];
  });
  // Keep the RC8 change-tracking contract independent of optional view metadata.
  const inboxIndex = Object.fromEntries(observations.map(({ id, state, verified }) => {
    const row = observed.get(id);
    const reviewKnown = state === 'open' && verified.review;
    return [id, {
      ...(utcStamp(row.updated) ? { updatedAt: row.updated } : {}),
      ...(reviewKnown && row.reviewRequested ? { reviewRequested: true } : {}),
      ...(reviewKnown && row.changesRequested ? { changesRequested: true } : {}),
    }];
  }));
  return { report: report.join('\n'), observations, inboxIndex, checkedAt, retryAt: cooldown.until > Date.now() ? cooldown.until : null, searchIncomplete: d.incomplete, incomplete: d.incomplete || active.some(row => row.missing?.length || row.mergeUnknown) || open.length > MAX_OPEN };
}

export async function report(login, options) {
  return (await scanReport(login, options)).report;
}
