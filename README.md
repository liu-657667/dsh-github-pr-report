# DSH GitHub PR 报告

**简体中文** · [English](README.en.md)

DeepSeek Harness 的只读插件。一次发现某个 GitHub 账号在所有公开仓库创建的 PR（包括上游仓库，不必逐个配置），把开放 PR 的阻塞和最近结案整理为 Markdown。可从 DSH 的对话输入框发起原生斜杠命令，不把报告交给模型生成，也不需要模型 Key。

## 实机界面

![macOS 版 DeepSeek Harness 的 GitHub PR 看板：左侧入口、用户名输入与公开 PR 统计](docs/dsh-sidebar-macos.webp)

Mac 实拍，已裁去会话与工作区区域。图中是 v0.2.1 的侧边栏，统计为截图时的公开数据。

## 使用

从 [v0.2.1 Release](https://github.com/liu-657667/dsh-github-pr-report/releases/tag/v0.2.1) 下载 `.tgz` 安装包。

侧边栏点「GitHub PR 看板」，填写用户名并点击「刷新」；打开看板或输入时不会向 GitHub 发请求。旧的斜杠指令仍可用。

在 DSH Web 或桌面版选择一个工作区。在新会话首页或现有会话的输入框键入 `/github-pr-report liu-657667` 并发送，不需要选 Skill，也不需要先和模型聊一句。0.2.1 以统计卡片、可点击的 PR 列表及状态标签显示报告，仍可复制 Markdown。

- **Web**：用 DSH CLI 执行 `dsh plugin --profile web add /绝对路径/dsh-github-pr-report-0.2.1.tgz`，在该 profile 启动 Web。
- **官方桌面版**：用「插件 → 已安装 → 添加插件」输入本地 `.tgz` 的绝对路径，安装后立即启用。如果已有旧版，先卸载这个插件再从新包安装；不需要更改其他插件或市场。
- **独立测试**：在源代码目录运行 `node lib/cli.js liu-657667 > report.md`。Node.js 22+，建议 Node 24。用 `npm test` 运行内置验证，无需下载插件依赖。生成安装包：`npm pack`。

## 判断依据和限制

- 只读公开 GitHub API。无 Token、私有仓库、写操作、自动催审或定时扫描。这一版本不注册浏览器 OAuth，也不读取电脑上已有的 GitHub 登录。
- 搜索按照作者，不按照仓库所有者。报告总数来自搜索快照，只深入查开放 PR；大账号单次发现最多 1,000 项，最多检查 50 条开放 PR。发现结果截断或详情读不全时会标明，不把未核实当成绿色。
- 当前提交的主 CI 优先使用名为 CI 的 PR 工作流，找不到时尝试 Test、Build、Check 或 Verify 开头的工作流。没有主 CI 记录不等于无任何检查。
- 有实际失败作业才标为作业失败；工作流显示需要操作且作业数为零时，标为未启动。OpenClaw ClawSweeper 的过期识别比对已审 SHA；其他机器人的评审格式暂未兼容。
- GitHub 未认证 API 受 IP 限额约束，一次或连续扫描可能出现部分结果。不会绕开限额或用一个 IP 请求激进并行。拒绝重定向、输入必须是 GitHub 用户名、所有链接由固定域名构造。
- DSH 空白首页没有会话消息流，收不到通用结果卡片。插件监听本次客户端命令执行结果，用全局弹窗呈现成功或错误，不发起模型会话。CLI 仍可单独导出 Markdown。
- GitHub 标题是外部数据，仅显示用，不交给模型执行。报告不输出原评论正文与私密凭证。

视觉参考：[个人主页](https://liu-657667.github.io/)、[Linear 的信息层级](https://linear.app/now/how-we-redesigned-the-linear-ui)和 [GitHub Primer 的状态标签](https://primer.github.io/brand/components/Label/)。

实现参考：[DSH 原生命令](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/interaction/commands/README.md)；[DSH 官方桌面](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md)；[GitHub 搜索](https://docs.github.com/en/rest/search/search#search-issues-and-pull-requests)。
