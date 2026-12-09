# DSH GitHub PR Report

[简体中文](README.md) · **English**

A read-only GitHub pull request dashboard for DeepSeek Harness (DSH). Enter a GitHub username to find the PRs that account opened across public repositories, including upstream projects. See what's blocking open PRs and what was recently merged or closed. No model session, model API key, or GitHub token is required.

## Screenshot

![GitHub PR dashboard in DeepSeek Harness on macOS, showing the sidebar entry, username field, and PR counts](docs/dsh-sidebar-macos.webp)

DSH Desktop on macOS running v0.2.1. The session and workspace areas were cropped out. Counts reflect public data at the time of capture.

## Install

Download the `.tgz` from the [v0.2.1 GitHub Release](https://github.com/liu-657667/dsh-github-pr-report/releases/tag/v0.2.1). Use the absolute path to the downloaded package.

- **DSH Desktop:** Go to **Plugins → Installed → Add Plugin** (「插件 → 已安装 → 添加插件」), enter the package path, and enable the plugin. If an older version is already installed, uninstall only this plugin before adding the new package.
- **DSH Web:** Run the following command, then launch DSH Web with the same profile.

  ```sh
  dsh plugin --profile web add /absolute/path/dsh-github-pr-report-0.2.1.tgz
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

## How the report works

- **Scope:** The plugin uses the public GitHub API without authentication. It does not read private repositories or reuse your local GitHub login. It does not modify GitHub, request reviews, or run scheduled scans.
- **Search:** PRs are matched by author, not repository owner. One scan can discover up to 1,000 search results and fetch details for up to 50 open PRs. Truncated or incomplete results are flagged rather than treated as passing.
- **CI:** For the current PR head, the report prefers a workflow named CI and falls back to names starting with Test, Build, Check, or Verify. No matching workflow does not mean there are no checks. A workflow requiring action with zero jobs is marked as not started, not as a failed job.
- **Reviews:** For OpenClaw's ClawSweeper, the report compares the reviewed commit SHA with the current PR head to flag stale reviews. Other bots' review formats are not supported.
- **Rate limits and data:** GitHub's unauthenticated API limits requests by IP. A scan can return partial results. The plugin does not bypass those limits or follow redirects. It validates the username and builds links under a fixed GitHub domain. PR titles are displayed as data, not passed to a model; the report does not include review comment bodies or credentials.

## References

Design references: [project author's portfolio](https://liu-657667.github.io/), [Linear's UI redesign](https://linear.app/now/how-we-redesigned-the-linear-ui), and [GitHub Primer labels](https://primer.github.io/brand/components/Label/).

Implementation references: [DSH native commands](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/interaction/commands/README.md), [DSH Desktop](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md), and [GitHub issue and PR search](https://docs.github.com/en/rest/search/search#search-issues-and-pull-requests).

Code license: [MIT](LICENSE).
