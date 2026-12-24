# 参与尺素 · Contributing to Silkletter

欢迎用中文或英文提交问题、复现步骤和补丁。请先阅读[行为准则](CODE_OF_CONDUCT.md)。\
Issues, reproductions and patches are welcome in Chinese or English. Please read the [code of conduct](CODE_OF_CONDUCT.md).

## 复现与修改 · Reproduce and change

1. 写明版本或提交、DSH 入口、预期和实际结果。用虚构数据复现，移除账号、私有路径、凭据和原始日志。\
   Identify the version or commit and DSH entry point. Compare expected and actual behavior using synthetic data. Omit personal accounts, private paths, credentials and raw logs.
2. 从目标分支创建工作分支。服务端逻辑在 `lib/`，DSH 客户端入口是 `client/client.js`。新增运行时文件时，请核对打包清单并验证宿主加载。\
   Branch from the intended base. Server code lives in `lib/`. DSH loads `client/client.js`. For new runtime files, check package contents and verify loading in an isolated host.
3. 为改动添加回归测试。仅在用户操作后匿名读取公开数据，遵守共享冷却时间。保留已有未读、历史时间和未核实状态。CI 仅核验当前提交，日志只链接到 GitHub。\
   Add a regression test. Keep public reads anonymous, explicit and subject to the shared cooldown. Preserve unread history, observation times and unknown states. Check CI against the current head and link to logs on GitHub.

请勿引入后台查询、凭据读取、私有仓库访问、模型调用或 GitHub 写操作。\
Avoid background requests, credential access, private repository reads, model calls and writes to GitHub.

## 本地验证 · Local checks

Node.js 22+。内置测试无需安装依赖。\
Use Node.js 22 or later. Built-in tests require no dependency installation.

```sh
npm test
npm pack --dry-run
```

界面改动请按[浏览器验证说明](qa/README.md)运行隔离用例。检查中英文、宽窄屏、键盘焦点和减少动态效果。\
For UI changes, run the [isolated browser fixtures](qa/README.md). Check both languages, wide and narrow views, keyboard focus and reduced motion.

在 PR 中注明实际运行的命令、结果与未验证项。浏览器模拟和 DSH 实机验证请分开记录。用户可见的变化写入[未发布记录](CHANGELOG.md#unreleased)。\
Record commands, results and untested areas in the PR. Report browser fixture and DSH host checks separately. Add user-visible changes to [Unreleased](CHANGELOG.md#unreleased).
