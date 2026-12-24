# 尺素变更记录 · Silkletter changelog

## Unreleased

v1.0.0 候选基于 `1.0.0-rc.8`（`32c5ccf`）。当前正式版为 [v0.4.0](https://github.com/liu-657667/dsh-github-pr-report/releases/tag/v0.4.0)。以下内容为开发范围，尚未发布。

The v1.0.0 candidate builds on `1.0.0-rc.8` (`32c5ccf`). The current stable release is v0.4.0. The following work is under review.

| 模块 | 本轮范围 | Scope |
| --- | --- | --- |
| 收件箱 · Inbox | 按 CI 失败、评审请求、冲突和待办筛选，按最近更新或 CI 严重度排序 | Filter by failed CI, requested reviews, conflicts and action items. Sort by update time or CI severity. |
| 仓库 · Repositories | 分开筛选落后与未核实的 Fork，保留每页 6、12、24 条 | Distinguish behind forks from unverified forks. Keep 6, 12 and 24 rows per page. |
| CI | 按当前提交定位失败，复制带核验时间的 Markdown 摘要和 GitHub 任务链接 | Locate failures at the observed head. Copy timestamped Markdown and GitHub job links. |
| 周报 · Weekly | 保留历史选择，区分完整 UTC 自然周与自选截止日的滚动七天 | Preserve prior choices and distinguish a full UTC calendar week from a rolling seven-day period. |
| 工作台 · Workbench | 明确空状态和手动核验，完善键盘操作、状态文字、有限动效和缓存兼容性 | Clarify empty states and explicit checks. Improve keyboard controls, status labels, motion and cache compatibility. |

### 候选基线 · Candidate history

以下是开发里程碑。对应记录描述各自构建，当前改动需另行验证。

These development milestones are untagged. Each linked verification record covers its own build only.

| 构建 · Build | 主要变化 | Highlights |
| --- | --- | --- |
| [1.0.0-rc.8](qa/verification-rc8.md) | 五种选择框均整框可点，紧凑浮层适配宽窄屏 | Five full-field pickers with compact responsive popovers |
| [RC7](qa/verification-rc7.md) | 跨年 UTC 日历、历史卷宗、CI 任务不可用原因 | Cross-year UTC calendar, saved reports and explicit reasons for unavailable CI jobs |
| [RC6](qa/verification-rc6.md) | CI 诊断入口移至状态行 | Inline CI diagnostics action |
| [RC5](qa/verification-rc5.md) | 混排标题按实际字形校准 | Optical alignment for mixed-script headings |
| [RC4](qa/verification-rc4.md) | 统一左右边界，分行显示各项核验时间 | Shared content edges and separate verification timestamps |
| [RC3](qa/verification-rc3.md) | 四模块统一标题与操作列 | Consistent heading and action columns |
| [RC2](qa/verification-rc2.md) | 统一常用按钮尺寸与对齐 | Consistent button sizes and alignment |
| [RC1](qa/verification-2026-12-23.md) | 收件箱分页、部分 CI 结果、缓存限额与历史导出修正 | Inbox pagination, partial CI results, cache bounds and historical export fixes |
| 0.7.0-beta.1 | 跨模块待办、按账号保存快照、共享冷却 | Cross-module attention, per-account snapshots and shared cooldown |
| 0.6.0 | 开发周报与中英文导出 | Weekly reports and bilingual exports |
| 0.5.0-beta.1 | 当前提交 CI 诊断与按需任务核验 | Current-head CI diagnostics and on-demand job metadata |

## Git 标签 · Git tags

日期取标签所指提交。Dates refer to the tagged commits.

| 标签 · Tag | 日期 · Date | 主要变化 | Highlights |
| --- | --- | --- | --- |
| v0.4.0 | 2026-12-23 | 四页工作台、只读仓库核验、分页与本地搜索。CI 和周报为预留入口 | Four-page workbench, read-only repository checks, paging and cached search. CI and weekly views were placeholders. |
| v0.3.4 | 2026-12-21 | 部分失败保留历史值，分项核验时间和限流冷却 | Retained observations on partial failure, field-level timestamps and rate-limit cooldown |
| v0.3.3 | 2026-12-17 | 尺素水墨界面 | Ink-on-paper dashboard |
| v0.3.2 | 2026-12-15 | 修复刷新提示叠加 | Fixed overlapping refresh notices |
| v0.3.1 | 2026-12-10 | PR 收件箱与账号选择 | PR inbox and account picker |
| v0.2.1 | 2026-12-09 | 侧边栏按需查看 PR 报告 | On-demand sidebar reports |
| v0.1.3 | 2026-12-09 | 开源只读 PR 报告，支持斜杠命令与 Markdown | Open-source read-only reports, slash command and Markdown |
