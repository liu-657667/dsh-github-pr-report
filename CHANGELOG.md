# 尺素变更记录 · Silkletter changelog

## Unreleased

暂无待发布变更。 No pending changes.

## [v1.0.0](https://github.com/liu-657667/dsh-github-pr-report/releases/tag/v1.0.0) · 2026-12-24

[最新正式版 · Latest release](https://github.com/liu-657667/dsh-github-pr-report/releases/latest) · [与 v0.4.0 比较 · Compare with v0.4.0](https://github.com/liu-657667/dsh-github-pr-report/compare/v0.4.0...v1.0.0)

四个模块均支持中英文界面。CI 诊断和开发周报由预留入口变为可用功能。公开数据只在用户操作后读取，保留跨模块冷却、历史快照和未核实状态。

All four modules support Simplified Chinese and English. CI diagnostics and weekly reports are now available. Public queries require a user action. Shared cooldowns, saved observations and unknown states are preserved.

| 模块 | 本轮范围 | Scope |
| --- | --- | --- |
| 收件箱 · Inbox | 按 CI 失败、评审请求、冲突和待办筛选，按最近更新或 CI 严重度排序 | Filter by failed CI, requested reviews, conflicts and action items. Sort by update time or CI severity. |
| 仓库 · Repositories | 分开筛选落后与未核实的 Fork，保留每页 6、12、24 条 | Distinguish behind forks from unverified forks. Keep 6, 12 and 24 rows per page. |
| CI | 按当前提交定位失败，区分任务状态与基于步骤名的分类，多任务同时展开时步骤对齐 | Locate failures at the observed head. Job statuses and inferred categories appear separately. Expanded jobs share the same step alignment. |
| 周报 · Weekly | 保留历史选择，区分完整 UTC 自然周与自选截止日的滚动七天 | Preserve prior choices and distinguish a full UTC calendar week from a rolling seven-day period. |
| 工作台 · Workbench | 明确空状态和手动核验，完善键盘操作、状态文字、有限动效和缓存兼容性 | Clarify empty states and explicit checks. Improve keyboard controls, status labels, motion and cache compatibility. |
| 复制 · Clipboard | 复制带核验时间的 Markdown 诊断摘要和 GitHub 任务链接。宿主阻止自动复制时可手动选择文本 | Copy timestamped Markdown diagnostics and GitHub job links. Copy manually if the host blocks automatic copying. |

### 验收与开发历程 · Verification and milestones

正式版沿用在 macOS DSH 实机通过验收的 [`d6b8831`](https://github.com/liu-657667/dsh-github-pr-report/commit/d6b88319fd9042f2c0b638be8c6f9c31074d3db3) 的运行代码。验收覆盖多任务展开、语言切换、日志链接复制与粘贴以及历史记录保留。下列记录描述各自的开发构建。

The release uses the same runtime as `d6b8831`, verified in DSH on macOS. Checks covered simultaneous job expansion, language switching, copying and pasting a job link, and retention of historical data. The records below describe their respective development builds.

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
| [v0.4.0](https://github.com/liu-657667/dsh-github-pr-report/releases/tag/v0.4.0) | 2026-12-23 | 四页工作台、只读仓库核验、分页与本地搜索。CI 和周报为预留入口 | Four-page workbench, read-only repository checks, paging and cached search. CI and weekly views were placeholders. |
| v0.3.4 | 2026-12-21 | 部分失败保留历史值，分项核验时间和限流冷却 | Retained observations on partial failure, field-level timestamps and rate-limit cooldown |
| v0.3.3 | 2026-12-17 | 尺素水墨界面 | Ink-on-paper dashboard |
| v0.3.2 | 2026-12-15 | 修复刷新提示叠加 | Fixed overlapping refresh notices |
| v0.3.1 | 2026-12-10 | PR 收件箱与账号选择 | PR inbox and account picker |
| v0.2.1 | 2026-12-09 | 侧边栏按需查看 PR 报告 | On-demand sidebar reports |
| v0.1.3 | 2026-12-09 | 开源只读 PR 报告，支持斜杠命令与 Markdown | Open-source read-only reports, slash command and Markdown |
