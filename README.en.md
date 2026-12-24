# Silkletter · 尺素

[简体中文](README.md) · **English** · [Project page](https://liu-657667.github.io/dsh-github-pr-report/) · [![CI](https://github.com/liu-657667/dsh-github-pr-report/actions/workflows/ci.yml/badge.svg)](https://github.com/liu-657667/dsh-github-pr-report/actions/workflows/ci.yml)

Silkletter is a read-only GitHub assistant for DeepSeek Harness (DSH). Find PRs authored by a GitHub user across public repositories, inspect forks and CI, and export weekly reports. Public queries need no GitHub token. The plugin does not access private GitHub repositories, invoke models or write to GitHub.

**Stable release v1.0.0** · [Download the latest release](https://github.com/liu-657667/dsh-github-pr-report/releases/latest) · [Changelog](CHANGELOG.md)

The workbench supports Simplified Chinese and English. Open the GitHub PR panel in the DSH sidebar to see which pull requests need your attention.

![DSH on macOS with the GitHub PR panel selected in the sidebar and the Silkletter inbox showing PRs that need attention](docs/silkletter-v100-dsh-inbox.webp)

*These five screenshots show the candidate tested in DSH on macOS on December 24, 2026. Its runtime code matches v1.0.0. The images show results from public GitHub checks and saved snapshots. They do not update live.*

<details>
<summary>Inbox · Review action items from the last scan even when there are no unread changes</summary>

![Inbox showing two action items, four waiting or unverified PRs, filters, sorting and per-field verification times](docs/silkletter-v100-inbox.webp)

</details>

<details>
<summary>Repositories · Filter forks that are behind upstream or still unverified</summary>

![Local worktrees and public forks shown separately, with one branch recorded as 25 commits behind and another unverified](docs/silkletter-v100-repositories.webp)

</details>

<details>
<summary>CI diagnostics · Inspect a failed workflow for the current PR head</summary>

![CI results for a public PR showing six workflows, 128 checks and three commit statuses, followed by a failed workflow and its jobs](docs/silkletter-v100-ci.webp)

</details>

<details>
<summary>Weekly report · Compare a saved seven-day snapshot with the preceding week</summary>

![Saved report for December 16–22, 2026 UTC with default-branch commits, opened and merged PRs, release events and a daily trend chart](docs/silkletter-v100-weekly.webp)

</details>

## Getting started

- Download the plugin archive and `SHA256SUMS` from [GitHub Releases](https://github.com/liu-657667/dsh-github-pr-report/releases/latest). For v1.0.0, choose `dsh-github-pr-report-1.0.0.tgz`. Run `shasum -a 256 -c SHA256SUMS` in the folder containing both files.
- In DSH Desktop, open Plugins → Installed → Add plugin and select the local archive. For Web, run `dsh plugin --profile web add /absolute/path/dsh-github-pr-report-1.0.0.tgz` in the intended profile.
- Open the GitHub PR panel in the sidebar. Enter a username and choose Refresh. The first scan establishes a baseline. Optional gh detection uses the signed-in CLI on the DSH host only when requested, to obtain the username. The plugin does not read gh credentials or use them for scans.
- Run `/github-pr-report octocat` in a DSH workspace for a copyable Markdown report in a local dialog. The standalone command `node lib/cli.js octocat` also queries public GitHub data.
- Opening a panel, typing, switching views or languages, navigating saved reports and exporting do not initiate GitHub requests. Public checks in a panel are mutually exclusive. Modules share explicit server cooldowns and persist them where storage permits. There is no polling or automatic retry.

## Workbench

**Inbox.** Search unread changes, action items, waiting or unverified records and the full report. Filter and sort before paging, 12 rows per page. The original report and some details remain in Chinese. Exports and copies include the full report. Unread changes and each field’s last verified value survive incomplete scans. Missing PRs are never presumed closed.

CI failure requires an actual failed job on the verified head. Review requested requires an explicit person or team request on a non-draft PR. Conflicts require verified merge data. My actions covers failed jobs, conflicts and human change requests. Filters ignore stale or missing evidence. The default order is newest GitHub update first. CI severity puts failures before approval, running, passing and unknown states. Ties use update time. Undated records retain relative order.

**Repositories.** Read up to 100 recently updated public repositories, then compare individual forks to their public upstream on demand. Filter by observed lag or unverified status. A failed retry or changed branch leaves previous values marked historical. Only a verified zero means no lag. Choose 6, 12 or 24 rows per page, with 6 as the default.

**CI diagnostics.** Choose an open PR, paste a public GitHub PR URL or enter `owner/repo#number`. Check CI verifies the current head and locates an observed failure. Workflows, checks and commit statuses are separate. View jobs reads job and step metadata on demand. Copy a failed job’s GitHub link or a Markdown summary with PR, head SHA, timestamps, observed failures, links and coverage gaps. The job heading shows its reported status. When supported by failed step names, a separate category remains visible even when collapsed. It cannot establish the root cause. Saved results, unconfirmed heads and changed workflow outcomes require another check. Empty or partial results cannot establish that all required checks passed. The plugin never downloads, executes or stores logs, approves runs or reruns jobs.

If the host blocks automatic copying, Silkletter opens a read-only text box. Press `⌘C` or `Ctrl+C` to copy the selection and `Esc` to return.

**Weekly report.** The default is the last valid choice, otherwise the last completed Monday–Sunday week in UTC. On Sunday the current day is still incomplete. Choose today or one of the previous 15 UTC dates to compare the seven days ending on that date with the preceding seven. Reports flag an incomplete final day, use ≥ for observed lower bounds and — for unavailable counts. Commits use the default-branch search index. Authored PRs use creation and merge dates. Public release events may be delayed. Browse saved reports offline and export Chinese or English Markdown. Failed generation retains the previous snapshot.

**Shortcuts.** With focus in the workbench, use `1`–`4` in navigation order, `/` for an available search or PR field, and `R` for Refresh, List public forks, Check CI or Generate report. The same button limits and cooldowns apply. Editing, text entry, IME composition, open pickers, modifiers and repeat events suppress shortcuts. Escape closes a picker. No shortcut reads local worktrees or compares every fork.

## Scope and storage

- Discovery stops at 1,000 PRs. Up to 50 recently updated open PRs receive details. Primary CI prefers a workflow named CI, then a Test, Build, Check, Verify or CI prefix. A matched primary workflow requires an additional PR read to confirm the head. Bot comments and human review decisions are evaluated independently. Detailed CI and weekly sources are capped at 300 records each. Anonymous requests share IP limits.
- The original two v1 keys stay separate. Up to six accounts retain 1,050 baseline entries, 100 unread changes, 40 fork comparisons, five CI summaries and six weekly snapshots each. The inbox write ceiling is three million UTF-16 units. The workbench evicts older observations to stay within two million. Original unversioned inboxes upgrade on explicit save. Unknown versions are protected against overwrite. Storage failures leave new results in the current page with a warning. Job details and local observations are session-only.
- The optional local action inspects only roots explicitly listed by the DSH host in `~/.config/dsh-github-pr-report/repositories.json` or `DSH_GITHUB_PR_REPORT_REPOSITORIES`. Supply a JSON array of up to 12 absolute paths to public worktrees. Default is empty. Branch and change counts are separate from local main versus cached upstream/main. No fetch, pull, push, index changes, file names or full paths. Submodule changes are excluded.

## Development

Node.js 22+ runs `npm test` without installing project dependencies. Use `npm run test:package` to inspect the packed artifact and `npm run test:browser` with the [isolated browser fixture](qa/README.md). See [Contributing](CONTRIBUTING.md), [Code of conduct](CODE_OF_CONDUCT.md) and the [review matrix](qa/muse-review.md).

DSH loads one ModuleLoader client with embedded art and local fonts. The footer adapts a public-domain detail from [the Metropolitan Museum of Art, 13.100.117](https://www.metmuseum.org/art/collection/search/36007), an anonymous Southern Song landscape. [MIT license](LICENSE). The private package flag prevents accidental publication to the npm registry.
