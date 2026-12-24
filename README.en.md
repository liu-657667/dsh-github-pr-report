# Silkletter · 尺素

[简体中文](README.md) · **English** · [Ink-wash project page](https://liu-657667.github.io/dsh-github-pr-report/)

**A single sheet for your development day.** A read-only GitHub developer workbench for DeepSeek Harness (DSH). Enter a GitHub username to find the PRs that account opened across public repositories, including upstream projects. See what's blocking open PRs and what was recently merged or closed. No model session, model API key, or GitHub token is required.

## v1.0.0-rc.8 · Consistent compact selectors (desktop acceptance pending)

The weekly controls retain both page rails at a maximum 220px each, with a compact paper popover. The entire field opens the menu; the chevron is purely decorative. CI PR choice, manual public PR input and check action share a row on wide screens and stack on narrow ones. Trend metric and repository page size use the same paper selection component. Menus adapt to the visible space above or below the field. Selection alone does not query GitHub; RC.7 CI unavailable-state guidance remains.

![Compact calendar (cloud browser fixture)](docs/silkletter-v100-rc8-compact-calendar.png)
![Compact saved scrolls (cloud browser fixture)](docs/silkletter-v100-rc8-compact-history.png)
![CI PR selector (cloud browser fixture)](docs/silkletter-v100-rc8-ci-picker.png)

## v1.0.0-rc.7 · Paper calendar and saved scrolls (superseded by RC.8)

The weekly report uses a shared paper popover for its date and saved reports. The 16 available UTC days are grouped by month and weekday, including year boundaries; keyboard selection and Escape are supported. Saved scrolls show the report period and selection, without GitHub reads. CI job actions now explain saved snapshots, unconfirmed heads, checks in progress and rate-limit cooldowns instead of displaying an inactive button.

![Paper calendar (cloud browser fixture)](docs/silkletter-v100-rc7-calendar.png)
![Saved scrolls (cloud browser fixture)](docs/silkletter-v100-rc7-history.png)
![CI job guidance (cloud browser fixture)](docs/silkletter-v100-rc7-ci-guidance.png)

## v1.0.0-rc.6 · Contextual CI action (desktop acceptance passed)

The compact CI diagnostics action now sits on the CI status row, aligned to the text and wrapped naturally when necessary. Navigation and caching are unchanged.

![CI status row (cloud browser fixture)](docs/silkletter-v100-rc6-ci-detail.png)

## v1.0.0-rc.5 · Mixed-script optical alignment (desktop acceptance pending)

Mixed CJK/Latin display headings use the current system glyph metrics for subtle optical alignment, recalibrated on resize. Pure Chinese and pure English are unchanged. RC.4 grid, business logic, and caches are preserved.

![Mixed-script title alignment (cloud fixture)](docs/silkletter-v100-rc5-typography.png)

## v1.0.0-rc.4 · Shared left and right alignment (desktop acceptance pending)

All four modules share content rails; expand, pagination, row actions, weekly date controls, export, and chart values align. CI, merge status, and review verification times are separate label/value rows without leading separators. Forty real-browser layout states (two languages × five viewport widths × four modules), a separate zero-unread/saved-attention case and functional regression are checked. No changes to business logic, caches or access permissions.

![Inbox alignment (cloud browser fixture)](docs/silkletter-v100-rc4-inbox.png)

## v1.0.0-rc.3 · Four-module layout grid (desktop acceptance pending)

Repository headings align vertically with equal-width actions in a common right column. Search artwork sits inside the input, aligned to the left rail. CI fields, status columns and metric values, weekly date fields, trend controls and export buttons share consistent layout. Narrow screens wrap controls and long repository names instead of clipping. Actual browser measurements across 24 layout states (two languages × three widths × four modules), plus functional regression, passed. RC.2 was installed on Mac with caches preserved; RC.3 changes visual layout only.

![Repository layout / 仓库布局（浏览器示例数据）](docs/silkletter-v100-rc3-repos.png)

## v1.0.0-rc.2 · Visual polish (desktop install accepted)

Icon and text actions share a 36px control height; account switch and refresh have equal widths and align, as do pagination and detail/read actions. Language controls remain compact and equal-sized. Actual browser measurements passed at 390, 768 and 1200px in both languages. RC.1 passed full Mac restart acceptance; RC.2 changes no business logic or cache behavior.

![Browser fixture / 浏览器示例](docs/silkletter-v100-rc2-buttons.png)

## v1.0.0-rc.1 · Quality release candidate (not yet published)

![v1.0.0-rc.1 Inbox paging and observed attention (cloud browser fixture)](docs/silkletter-v100-rc1-inbox.png)

- Inbox, attention and full report views page at 12 rows. Search spans the complete cached data; Markdown copy/export still uses the entire report. Avoid repeated parsing of unchanged reports.
- Historical reports restore their selected end date and only warn that the last UTC day was incomplete if it was incomplete when observed. A different selected but ungenerated date is distinguished from the displayed snapshot.
- CI attention consistently includes cancelled and stale records; interrupted or duplicate CI pagination retains observed records and marks incompleteness.
- Jump from an observed fork task directly to its cached row. Isolate invalid cached entries; when the separate workbench cache reaches two million characters, evict older observation snapshots, never original Inbox data.
- v0.7.0-beta.1 passed core macOS DSH acceptance (panel reopen, navigation, cached data, bilingual UI). RC.1 passed final Mac regression including a full quit and restart. Stable remains v0.4.0.

## v0.7.0-beta.1 · Unified workbench (accepted)

![Unified observed attention with the original inbox (example data)](docs/silkletter-v070-unified-preview.png)

The Inbox has a collapsible cross-module attention section, one row per observed public PR or fork. It shows observation times for CI attention and behind-fork snapshots, without changing PR unread counts or automatically refreshing. Missing observations do not establish health; navigate to the respective module and explicitly verify.

Account-scoped persistent public fork lists, up to 40 fork comparisons, 5 CI summaries and 6 weekly report snapshots, for up to 6 accounts, with a bounded cache size. Reopening displays historical observations; verify the current head before reading jobs. Local host worktrees and job details remain session-only. Original v1 inbox storage and unread records remain intact, including rollback to the old plugin. Storage failure is visible; no existing cache is cleared. Shared rate-limit cooldown survives reopening; public reads are mutually exclusive within one workbench, with no background polling.

Weekly reports allow a UTC end date (today or up to 15 days earlier), comparing the seven days ending on that date with the prior seven. Saved reports can be switched and exported in either language offline. Public event and search caps still apply. v0.5.0 and v0.6.0 candidates passed macOS DSH acceptance; v0.7.0 passed core desktop regression; final candidate acceptance precedes one consolidated release and market update.

## v0.6.0 · Long scroll developer weekly report (accepted)

![Developer weekly report with example data](docs/silkletter-v060-weekly-preview.png)

Use the selected Inbox account and click Generate report. Compare the last seven UTC calendar days (including today) with the previous seven: indexed default-branch commits, authored PRs opened and merged, and public release events. Switch the ink-wash daily trend metric, page through active repositories, view recent merges and releases, and export independent Chinese or English Markdown. Navigation, language switching, and export do not request GitHub.

Only public REST data is queried; each search is capped at 300 rows, and public events are capped at 300 and may be delayed. Default-branch commit search is not the complete contribution graph. Today UTC is still in progress. ≥ indicates partial observed counts, — means unverified; a wholly failed refresh retains the current view’s previous snapshot with a notice. The weekly snapshot stays in the current session; no inbox cache migration, token access, or model calls.

This candidate integrates the CI diagnostics already accepted in macOS DSH with the new weekly module. Stable remains v0.4.0 pending consolidated release; v0.6.0 desktop acceptance passed.

## v0.5.0 · CI diagnostics (accepted, bundled with v0.6.0)

![CI diagnostics workbench with example data](docs/silkletter-v050-ci-preview.png)

Actual Chromium rendering, example data. CI diagnostics passed macOS DSH desktop acceptance.

Choose an open PR from the inbox or enter a public GitHub PR URL or `owner/repo#number`. Explicitly check CI to read the current head SHA, workflows, check runs, and commit statuses separately. Absence of checks and incomplete results never mean all required checks passed. View workflow jobs on demand, expand step status, and open original logs on GitHub; no raw logs or credentials are downloaded. Job failure categories are inferred from failed step names, not a root-cause diagnosis. Zero executed jobs with action required is shown separately from execution failures. The inbox and repository state are unchanged.

The candidate uses the anonymous public REST API, with up to 300 records per source, shared rate-limit cooldown, and a final head verification. It does not auto-run, rerun, approve, execute log content, write to GitHub, or call a model.

## v0.4.0 interface preview

![Silkletter v0.4.0 rendered workbench with example data](docs/silkletter-v040-preview.png)

Actual rendered UI with example data; the release was independently installed and verified in macOS DSH.

## Earlier macOS screenshot

![Silkletter: GitHub PR inbox with ink-on-paper styling, public PRs, and a verification notice](docs/dsh-inbox-v033-beta1.webp)

Captured in DeepSeek Harness on macOS using a snapshot of public GitHub PRs. This is the historical v0.3.3 screenshot; v0.4.0 uses the new four-page workbench.

**v0.4.0 stable.** Four-page ink-wash workbench, read-only repository observations, pagination, and cached search. [Download the stable package →](https://github.com/liu-657667/dsh-github-pr-report/releases/tag/v0.4.0)

### v0.3.4 stable: inbox reliability

- Partial search or detail failures keep unread changes and last confirmed values; a failed refresh explicitly labels cached results.
- CI, merge status, and reviews show independent verification times. Unknown fields do not advance their timestamps.
- When GitHub supplies a valid Retry-After or primary quota reset, scans pause until that deadline; no recovery time is invented otherwise.

## Install

Download a release `.tgz` from [GitHub Releases](https://github.com/liu-657667/dsh-github-pr-report/releases), or use a test package you were given. Use the absolute path to the downloaded package.

- **DSH Desktop:** Go to **Plugins → Installed → Add Plugin** (「插件 → 已安装 → 添加插件」), enter the package path, and enable the plugin. If an older version is already installed, uninstall only this plugin before adding the new package.
- **DSH Web:** Run the following command, then launch DSH Web with the same profile.

  ```sh
  dsh plugin --profile web add /absolute/path/dsh-github-pr-report-0.4.0.tgz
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

## v0.4.0 · Four-page workbench

The ink-and-paper workbench, named Silkletter in English and 尺素 in Chinese, adds four navigation entries, cached inbox search and details, and Markdown export without migrating the existing inbox cache. The language switch covers the workbench shell and repository view; original PR report text is still Chinese. Movable type printing represents Copy, and the landscape becomes a subtle background behind the account and language controls. The brief ink reveal uses locally bundled artwork and honors reduced motion; it is not a continuously running fluid simulation.

Repository status is opt-in. On the DSH host, create `~/.config/dsh-github-pr-report/repositories.json` with a JSON array of absolute repository root paths, or set `DSH_GITHUB_PR_REPORT_REPOSITORIES` to the same JSON. Maximum 12 roots. Clicking the local read button inspects the host only and shows the current worktree and the cached `upstream/main` comparison separately. No fetch, pull, push, index writes, full paths or file names are returned; submodule changes are excluded. Public remote fork listing covers at most 100 recent owned repositories, and only the selected fork is compared online. Unknown states are not synchronized states. In v0.4.0, CI diagnostics and weekly reports were planned entries. The v0.6.0 candidate implements both planned modules.

### Pagination and fixed paper frame

The public fork list supports local pagination (6 by default, 12 or 24 per page), name search, and result counts. Paging and searching use the cached list, not additional API requests. Only the selected fork displays a loading label. The paper navigation and ink landscape stay within the viewport while content scrolls separately; compact screens use the top navigation.

Each module retains its own content scroll position while switching.

Footer landscape: detail from [Waiting for the Ferry](https://www.metmuseum.org/art/collection/search/36007), unidentified artist, Southern Song dynasty, The Metropolitan Museum of Art, accession 13.100.117 (Public Domain). Cropped and luminance-mapped to transparent ink to blend into the paper.
