import { scanReport, githubCooldown } from './report.js';

const loginPattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;

export function sidebarRoute(makeReport = scanReport, cooldown = githubCooldown, clock = Date.now) {
  let inFlight = false;
  const reply = (value, status = 200) => Response.json(value, {
    status, headers: { 'cache-control': 'no-store' },
  });
  return {
    path: '/api/dsh-github-pr-report/scan',
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      if (request.headers.get('x-dsh-pr-report') !== '1'
        || !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return reply({ error: '请从 DSH 看板发起扫描。' }, 415);
      }
      let login;
      try {
        const body = await request.text();
        if (body.length > 256) return reply({ error: '请求内容过长。' }, 400);
        login = JSON.parse(body)?.login;
      } catch {
        return reply({ error: '请求格式不正确。' }, 400);
      }
      if (typeof login !== 'string' || !loginPattern.test(login)) {
        return reply({ error: '请输入有效的 GitHub 用户名。' }, 400);
      }
      if (cooldown.until > clock()) return reply({ error: '触发 GitHub API 限额，保留上次记录。', retryAt: cooldown.until }, 429);
      if (inFlight) return reply({ error: '已有一次扫描正在运行，请稍候。' }, 409);
      inFlight = true;
      try {
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(90000)]);
        const result = await makeReport(login, { signal, cooldown });
        return reply(typeof result === 'string' ? { report: result } : result);
      } catch (error) {
        const reason = error?.name === 'TimeoutError' ? '扫描超时，请稍后重试。' : error?.message;
        return reply({ error: reason || 'GitHub 扫描未完成。', ...(error?.retryAt > clock() ? { retryAt: error.retryAt } : {}) }, error?.retryAt > clock() ? 429 : 502);
      } finally {
        inFlight = false;
      }
    },
  };
}
