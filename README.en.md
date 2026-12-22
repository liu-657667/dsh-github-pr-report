# Chisu · DSH GitHub PR Report

[简体中文](README.md) · **English** · [Ink-wash project page](https://liu-657667.github.io/dsh-github-pr-report/)

A read-only GitHub pull request dashboard for DeepSeek Harness (DSH). Enter a GitHub username to find the PRs that account opened across public repositories, including upstream projects. See what's blocking open PRs and what was recently merged or closed. No model session, model API key, or GitHub token is required.

## Screenshot

![Chisu: GitHub PR inbox with ink-on-paper styling, public PRs, and a verification notice](docs/dsh-inbox-v033-beta1.webp)

Captured in DeepSeek Harness on macOS using a snapshot of public GitHub PRs. The v0.3.3 stable release uses the same interface.

**v0.3.4 is the stable ink-wash release.** The sidebar retains its rice-paper texture and ink landscape, with improved unread retention, independent verification timestamps, and rate-limit cooldown. [Download the stable package →](https://github.com/liu-657667/dsh-github-pr-report/releases/tag/v0.3.4)

### v0.3.4 stable: inbox reliability

- Partial search or detail failures keep unread changes and last confirmed values; a failed refresh explicitly labels cached results.
- CI, merge status, and reviews show independent verification times. Unknown fields do not advance their timestamps.
- When GitHub supplies a valid Retry-After or primary quota reset, scans pause until that deadline; no recovery time is invented otherwise.

## Install

Download a release `.tgz` from [GitHub Releases](https://github.com/liu-657667/dsh-github-pr-report/releases), or use a test package you were given. Use the absolute path to the downloaded package.

- **DSH Desktop:** Go to **Plugins → Installed → Add Plugin** (「插件 → 已安装 → 添加插件」), enter the package path, and enable the plugin. If an older version is already installed, uninstall only this plugin before adding the new package.
- **DSH Web:** Run the following command, then launch DSH Web with the same profile.

  ```sh
  dsh plugin --profile web add /absolute/path/dsh-github-pr-report-0.3.4.tgz
  ```

## Use the dashboard

1. Open **GitHub PR 看板** (GitHub PR Dashboard) in the DSH sidebar.
2. Enter a GitHub username and click **刷新** (Refresh). Opening the dashboard or typing does not send requests to GitHub.
3. Review the summary cards, status badges, and clickable PR list. Copy the Markdown report if you need to share it.

The slash command still works. In a DSH Web or Desktop workspace, send `/github-pr-report liu-657667` from the new-chat screen or an existing conversation. No Skill selection is required. The plugin shows the result or error in a dialog without starting a model turn.

## Run from source

Use Node.js 22 or newer; Node.js 24 is recommended. From the repository root:

```sh
node lib/cli.js liu-657667 > report.md
npm test
npm pack
```

These commands export the Markdown report, run the built-in tests, and create a local install package, respectively. The tests do not require installing plugin dependencies.

## PR inbox

- A successful refresh remembers the username on this DSH client. Alternatively, select **从 gh 识别** (Use gh account) to fill the username from GitHub CLI on the machine **running the DSH host**. This does not run a scan. A remote Web host cannot use the visitor's local gh login.
- The first refresh establishes a baseline. Later refreshes surface changes to human reviews, primary CI, merge conflicts, and PR closure or merge. Mark changes as read individually or all at once. Each account has separate history.
- The header shows the active account and the view tabs show their counts. Use **切换账号** (Switch account) to type a username or identify it using gh. When nothing is unread, the inbox shows actionable PRs from the latest scan.
- Unread history and the most recent small public report are stored per account on this client only. Cached reports show their scan time. Clearing site data removes them. Opening the panel, typing, and switching tabs do not send requests. Partial results never imply that an unknown check passed or that a missing PR closed.
- gh is used only to identify the username. PR scans are still anonymous and public-only; there are no GitHub writes, model calls, or scheduled refreshes.

## How the report works

- **Scope:** The plugin uses the public GitHub API without authentication. It does not read private repositories or reuse your local GitHub login for scans. It does not modify GitHub, request reviews, or run scheduled scans.
- **Search:** PRs are matched by author, not repository owner. One scan can discover up to 1,000 search results and fetch details for up to 50 open PRs. Truncated or incomplete results are flagged rather than treated as passing.
- **CI:** For the current PR head, the report prefers a workflow named CI and falls back to names starting with Test, Build, Check, or Verify. No matching workflow does not mean there are no checks. A workflow requiring action with zero jobs is marked as not started, not as a failed job.
- **Reviews:** For OpenClaw's ClawSweeper, the report compares the reviewed commit SHA with the current PR head to flag stale reviews. Other bots' review formats are not supported.
- **Rate limits and data:** GitHub's unauthenticated API limits requests by IP. A scan can return partial results. The plugin does not bypass those limits or follow redirects. It validates the username and builds links under a fixed GitHub domain. PR titles are displayed as data, not passed to a model; the report does not include review comment bodies or credentials.

## References

Design references: [project author's portfolio](https://liu-657667.github.io/), [Linear's UI redesign](https://linear.app/now/how-we-redesigned-the-linear-ui), and [GitHub Primer labels](https://primer.github.io/brand/components/Label/).

Implementation references: [DSH native commands](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/interaction/commands/README.md), [DSH Desktop](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md), and [GitHub issue and PR search](https://docs.github.com/en/rest/search/search#search-issues-and-pull-requests).

Code license: [MIT](LICENSE).
