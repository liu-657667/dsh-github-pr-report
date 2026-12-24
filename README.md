# 尺素 · Silkletter

**简体中文** · [English](README.en.md) · [项目主页](https://liu-657667.github.io/dsh-github-pr-report/) · [![CI](https://github.com/liu-657667/dsh-github-pr-report/actions/workflows/ci.yml/badge.svg)](https://github.com/liu-657667/dsh-github-pr-report/actions/workflows/ci.yml)

尺素是 DeepSeek Harness（DSH）的只读 GitHub 助手。输入用户名，按作者查找跨公开仓库的 PR，查看未读变化、Fork 与上游的差距、当前提交的 CI 和开发周报。公开查询无需 GitHub Token，不读取私有仓库，不调用模型，不写入 GitHub。

**v1.0.0 正式版** · [下载最新版本](https://github.com/liu-657667/dsh-github-pr-report/releases/latest) · [变更记录](CHANGELOG.md)

工作台支持简体中文和英文。在 DSH 侧栏打开「GitHub PR 看板」，就能从收件箱查看待处理的 PR。

![macOS 上的 DSH 窗口，左侧选中 GitHub PR 看板，右侧显示尺素收件箱和待处理的 PR](docs/silkletter-v100-dsh-inbox.webp)

*这五张截图来自 2026 年 12 月 24 日在 macOS 版 DSH 上实机验收的候选版本，其运行代码与 v1.0.0 正式版一致。图中展示当时的 GitHub 公开数据核验结果和历史快照，数据不会实时更新。*

<details>
<summary>收件箱 · 未读为零时，仍可查看上次扫描发现的待办</summary>

![收件箱显示 2 条待处理、4 条等待或待核实的 PR，以及筛选、排序和分项核验时间](docs/silkletter-v100-inbox.webp)

</details>

<details>
<summary>仓库 · 分别筛选落后于上游和未核实的 Fork</summary>

![仓库页将宿主工作区与公开 Fork 分列，历史记录中一个分支落后 25 次提交，另一个尚未核实](docs/silkletter-v100-repositories.webp)

</details>

<details>
<summary>CI 诊断 · 按当前提交核验并查看失败的工作流</summary>

![公开 PR 的 CI 核验结果，分别列出 6 个工作流、128 项检查和 3 条提交状态，下方显示失败的工作流及任务](docs/silkletter-v100-ci.webp)

</details>

<details>
<summary>开发周报 · 查看已保存的七天统计和前期对比</summary>

![2026 年 12 月 16 日至 22 日 UTC 的历史周报，显示默认分支提交、新建与合并 PR、发布事件和七日趋势](docs/silkletter-v100-weekly.webp)

</details>

## 开始使用

- 从 [GitHub Releases](https://github.com/liu-657667/dsh-github-pr-report/releases/latest) 下载插件安装包和 `SHA256SUMS`。v1.0.0 的安装包为 `dsh-github-pr-report-1.0.0.tgz`。在同一下载目录运行 `shasum -a 256 -c SHA256SUMS` 校验文件。
- DSH 桌面端通过「插件 → 已安装 → 添加插件」选择该本地包。Web 可在目标 profile 使用 `dsh plugin --profile web add /绝对路径/dsh-github-pr-report-1.0.0.tgz`。
- 在侧栏打开「GitHub PR 看板」，填用户名，点「刷新」。首次建立对照，之后按账号保存变化。可选「从 gh 识别」只在点击时调用 DSH 宿主已登录的 gh 获取用户名。插件不读取 gh 凭据，也不用凭据扫描公开数据。
- 可在 DSH 工作区的对话输入框执行 `/github-pr-report octocat`。结果在本地弹窗显示，可复制完整 Markdown。独立命令为 `node lib/cli.js octocat`，运行时会查询公开 GitHub。
- 打开、输入、筛选、切换模块或语言、翻阅历史和导出均不触发 GitHub 请求。核验互斥，服务端返回的有效冷却时间跨模块共享，客户端尽力保存到下次打开。没有轮询、自动重试或绕开限流的路径。

## 四个工作模块

| 模块 | 操作与判断依据 |
| --- | --- |
| 收件箱 | 未读、待处理、等待或待核实、完整报告均可搜索，每页 12 条。先筛选、排序，再分页。原文复制与导出保留整份报告。原始报告及部分记录为中文。 |
| 仓库 | 「读取公开 Fork」只读取当前账号最近最多 100 个仓库。按需核验单个 Fork 的默认分支与公开上游。可只看落后或未核实，支持每页 6、12、24 条，默认 6。 |
| 研墨 · CI 诊断 | 从收件箱选择开放 PR 或输入公开链接、`owner/repo#编号`，点击「核验 CI」。工作流、检查和提交状态分开统计。当前提交确认后定位已观测的失败，按需点「查看任务」。 |
| 长卷 · 开发周报 | 生成、查看或导出中英文 Markdown。默认沿用有效历史选择，无历史时取上一个完整 UTC 自然周。可自由选择今日及前 15 个 UTC 日期作为截止日。 |

**收件箱筛选**　CI 失败需要匹配当前提交并有实际失败作业。待评审要求非草稿 PR 有明确的个人或团队评审请求。有冲突取已确认的合并冲突。待我处理包括作者侧的 CI 作业失败、冲突或人工要求修改。缺失、过期和未确认字段不能满足条件。未读为空时可从待办预览筛选完整报告。默认按 GitHub 更新时间倒序，CI 排序依次为作业失败、待操作、运行中、通过、其他或未核实，同级按时间倒序。旧数据没有更新时间时保留原有相对次序。

**快照与诊断**　CI、合并状态和评审各自显示核验时间。搜索或明细部分失败时保存原未读和已知值，缺失记录不会被推断为关闭。Fork 以最后一次有效比较为准，分支变化或重试失败后只列历史值。落后 0 只能来自已核验的数字。

CI 摘要只复制核验时的 PR、提交 SHA、时间、已见失败项和 GitHub 链接。任务按需读取，未读和不完整项会注明。单独复制失败任务的日志链接不会下载日志。任务标题显示实际状态，能从失败步骤名称推断的分类单独列在下方，折叠后仍可见。分类无法证明根因。历史摘要、提交未经确认、工作流结果已变化时应重新核验。没有记录或只见通过记录都不能证明全部必需检查通过。插件不会批准或重跑任务，也不下载、执行或保存日志。

若宿主无法自动复制，尺素会打开只读文本框。可按 `⌘C` 或 `Ctrl+C` 手动复制，再按 `Esc` 返回。

**周报范围**　完整周从周一到周日。周日尚未结束时默认上一个周日。另选日期后，统计截至该日的滚动七天，与再往前七天比较。若核验时截止日未结束会提示。历史报告可离线查看，生成失败保留已有快照。提交来自默认分支搜索索引，PR 按作者及创建、合并日期统计，发布取公开事件，可能延迟。数据下限显示 ≥，未核实显示 —。

**快捷键**　焦点在工作台内时，`1` 至 `4` 按导航顺序切换，`/` 聚焦当前页可用的搜索或 CI 地址输入框，`R` 触发当前页的刷新、读取公开 Fork、核验 CI 或生成周报。快捷键沿用按钮的禁用及冷却条件。输入、编辑账号、选项浮层、组合输入、修饰键和长按均不触发，`Esc` 关闭浮层。仓库页快捷键不会读取本地目录或批量核验。

## 数据边界

- 每次最多发现 1,000 条 PR，深入检查最近更新的 50 条开放 PR。主工作流优先取 CI，其次匹配 Test、Build、Check、Verify 或 CI 开头的工作流。匹配后会额外读取一次 PR 复核提交，若无法确认则 CI 保持未核实。ClawSweeper 的已审提交判断独立于人工评审。CI 诊断和周报每个来源最多读取 300 条，匿名配额按来源及 IP 共享。
- 两个原有 v1 存储键保持独立。最多 6 个账号，每个账号最多 1,050 条 PR 基线、100 条未读、40 次 Fork 比较、5 个 CI 摘要及 6 份周报。收件箱写入上限 300 万 UTF-16 单元，工作台限 200 万，优先淘汰较早观测。旧收件箱在显式保存时补版本，新版未知格式拒绝覆盖。浏览器存储不足时提示，仅当前页保留新结果。任务细节和本地状态仅留当前页。
- 可选的「读取本地状态」与公开 API 分开。只读取 DSH 宿主在 `~/.config/dsh-github-pr-report/repositories.json` 或 `DSH_GITHUB_PR_REPORT_REPOSITORIES` 指定的 Git 工作区根目录（绝对路径 JSON 数组，最多 12 个，默认空）。仅配置可公开的工作区。只读检查分支和改动数量，并比较本地 main 与缓存的 upstream/main。不会执行 fetch、pull、push，不返回文件名或完整路径，不统计子模块变更。

## 开发与验证

Node.js 22+，使用 `npm test` 运行内置测试，无需安装项目依赖。`npm run test:package` 检查实际打包产物。`npm run test:browser` 使用[隔离浏览器环境](qa/README.md)。[参与贡献](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [评审对照](qa/muse-review.md)。

客户端保留 DSH ModuleLoader 单一入口及内嵌图像，不依赖远程字体或图片。页脚山水来自大都会艺术博物馆藏南宋佚名[《雪景待渡图》](https://www.metmuseum.org/art/collection/search/36007)（13.100.117，Public Domain），截取细节并转为透明淡墨。项目采用 [MIT 许可](LICENSE)，`private: true` 用于防止误发 npm registry。
