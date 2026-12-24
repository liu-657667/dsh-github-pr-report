import { githubAccountRoute } from './github-account.js';
import { repositoriesRoute } from './repositories.js';
import { sidebarRoute } from './sidebar-route.js';
import { ciRoute } from './ci.js';
import { weeklyRoute } from './weekly.js';
import { report } from './report.js';
export const name = 'github-pr-report';
export const inject = ['commands'];

export function apply(ctx) {
  ctx.inject?.(['connection'], (scope) => {
    scope.connection.fetch?.register(sidebarRoute());
    scope.connection.fetch?.register(githubAccountRoute());
    scope.connection.fetch?.register(repositoriesRoute());
    scope.connection.fetch?.register(ciRoute());
    scope.connection.fetch?.register(weeklyRoute());
  });
  ctx.commands.register({
    name: 'github-pr-report',
    description: '按 GitHub 用户名生成公开 PR 状态报告（只读）',
    input: { hint: '<GitHub 用户名>' },
    async handler({ rawInput, signal }) {
      try {
        return { kind: 'success', text: await report(rawInput.trim(), { signal }) };
      } catch (error) {
        return { kind: 'error', text: error.message };
      }
    },
  });
}
