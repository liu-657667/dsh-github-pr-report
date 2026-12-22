# 尺素 · DSH GitHub PR 看板

**简体中文** · [English](README.en.md) · [水墨项目主页](https://liu-657667.github.io/dsh-github-pr-report/)

DeepSeek Harness 的只读插件。一次发现某个 GitHub 账号在所有公开仓库创建的 PR（包括上游仓库，不必逐个配置），把开放 PR 的阻塞和最近结案整理为 Markdown。可从 DSH 的对话输入框发起原生斜杠命令，不把报告交给模型生成，也不需要模型 Key。

## 实机界面

![尺素 · GitHub PR 收件箱：宣纸水墨界面、公开 PR 列表和待核实提示](docs/dsh-inbox-v033-beta1.webp)

水墨界面在 macOS DeepSeek Harness 中实拍，展示 GitHub 公开 PR 数据快照。v0.3.3 正式版采用同一套界面。

**v0.3.3 水墨正式版**：侧栏改为宣纸、淡墨与山水，保留原有账号识别、PR 状态、缓存和未读逻辑。[下载正式安装包 →](https://github.com/liu-657667/dsh-github-pr-report/releases/tag/v0.3.3)

### v0.3.4-beta.1 验证候选

- 部分搜索页或 PR 明细请求失败时保留历史未读和上次确认值；整次失败会明确标注缓存。
- CI、合并状态和评审分别显示核验时间；未核实的分项不刷新时间。
- GitHub 返回有效的 Retry-After 或主配额恢复时间时，冷却期内暂缓扫描；未提供时不猜测恢复时间。

## 使用

从 [GitHub Releases](https://github.com/liu-657667/dsh-github-pr-report/releases) 下载正式安装包，或使用拿到的测试 `.tgz`。

侧边栏点「GitHub PR 看板」，填写用户名并点击「刷新」；打开看板或输入时不会向 GitHub 发请求。旧的斜杠指令仍可用。

在 DSH Web 或桌面版选择一个工作区。在新会话首页或现有会话的输入框键入 `/github-pr-report liu-657667` 并发送，不需要选 Skill，也不需要先和模型聊一句。0.2.1 以统计卡片、可点击的 PR 列表及状态标签显示报告，仍可复制 Markdown。

- **Web**：用 DSH CLI 执行 `dsh plugin --profile web add /绝对路径/dsh-github-pr-report-0.3.3.tgz`，在该 profile 启动 Web。
- **官方桌面版**：用「插件 → 已安装 → 添加插件」输入本地 `.tgz` 的绝对路径，安装后立即启用。如果已有旧版，先卸载这个插件再从新包安装；不需要更改其他插件或市场。
- **独立测试**：在源代码目录运行 `node lib/cli.js liu-657667 > report.md`。Node.js 22+，建议 Node 24。用 `npm test` 运行内置验证，无需下载插件依赖。生成安装包：`npm pack`。

## PR 收件箱

- 手填一次用户名，成功刷新后会在当前 DSH 客户端记住。也可点「从 gh 识别」，使用 **运行 DSH 的电脑** 上已登录 GitHub.com 的 GitHub CLI；识别只填用户名，不会自动扫描。远程 Web 宿主不使用访问者电脑的 gh。
- 第一次刷新建立对照。以后点「刷新」，在「未读」查看人工评审、主 CI 状态、合并冲突和结案变化。可以逐条或一次标为已读；切账号不会混用记录。
- 收件箱顶部显示当前账号和各分类计数；「切换账号」可手填或从 gh 识别。没有未读变化时，会直接显示上次扫描的待处理项。
- 未读记录和最近一份小型公开报告按账号保存在当前客户端，不会跨设备同步；清除站点数据也会清除记录。缓存报告注明上次刷新时间。打开看板、输入用户名、切换视图不会发请求。
- GitHub 限流或数据不齐时，不会把未核实的字段当成已通过，也不会把缺失的 PR 当成关闭。
- gh 仅用于查用户名。扫描还是匿名读取 GitHub 的公开 PR，不复用 gh 凭据，不读取私有仓库，不写 GitHub，也没有后台自动刷新。

## 判断依据和限制

- 只读公开 GitHub API。无 Token、私有仓库、写操作、自动催审或定时扫描。不注册浏览器 OAuth；只有点击「从 gh 识别」才使用宿主 gh 已登录状态读取用户名，扫描本身不使用登录凭据。
- 搜索按照作者，不按照仓库所有者。报告总数来自搜索快照，只深入查开放 PR；大账号单次发现最多 1,000 项，最多检查 50 条开放 PR。发现结果截断或详情读不全时会标明，不把未核实当成绿色。
- 当前提交的主 CI 优先使用名为 CI 的 PR 工作流，找不到时尝试 Test、Build、Check 或 Verify 开头的工作流。没有主 CI 记录不等于无任何检查。
- 有实际失败作业才标为作业失败；工作流显示需要操作且作业数为零时，标为未启动。OpenClaw ClawSweeper 的过期识别比对已审 SHA；其他机器人的评审格式暂未兼容。
- GitHub 未认证 API 受 IP 限额约束，一次或连续扫描可能出现部分结果。不会绕开限额或用一个 IP 请求激进并行。拒绝重定向、输入必须是 GitHub 用户名、所有链接由固定域名构造。
- DSH 空白首页没有会话消息流，收不到通用结果卡片。插件监听本次客户端命令执行结果，用全局弹窗呈现成功或错误，不发起模型会话。CLI 仍可单独导出 Markdown。
- GitHub 标题是外部数据，仅显示用，不交给模型执行。报告不输出原评论正文与私密凭证。

视觉参考：[个人主页](https://liu-657667.github.io/)、[Linear 的信息层级](https://linear.app/now/how-we-redesigned-the-linear-ui)和 [GitHub Primer 的状态标签](https://primer.github.io/brand/components/Label/)。

实现参考：[DSH 原生命令](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/interaction/commands/README.md)；[DSH 官方桌面](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md)；[GitHub 搜索](https://docs.github.com/en/rest/search/search#search-issues-and-pull-requests)。
