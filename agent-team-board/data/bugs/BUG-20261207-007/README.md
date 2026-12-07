# BUG-20261207-007 atb apidocs 命令组没写进总 --help，也没登记到看板命令注册表

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261201-006（引入了 atb apidocs 命令组，但没有同步加进总帮助文本和命令注册表）
- 创建：2026-12-07T12:41:20.085Z

## 现象

REQ-20261201-006 新增的 atb apidocs 命令组（start / issue / done / fail / show / draft-prompt / finalize）可以正常执行，但总帮助 atb --help 打印的手写 USAGE 文本里没有这一组，看板「命令」页用的命令注册表 cli-registry.mjs 里也没有它。用户从帮助和看板上都发现不了这组命令。

补充说明（2026-12-07 登记时实测）：

- `sh bin/atb --help` 的 131 行输出里搜不到「apidocs」。同一批功能里，AI 技能核对 `atb skillscheck` 和 AI 校对 `atb docscheck` 在总帮助里都有各自的段落，只有 `apidocs` 缺失。
- 在 `scripts/lib/cli-registry.mjs` 里搜不到「apidocs」（作为对照，`skillscheck` 的 5 个子命令都登记了）。
- 这是在给版本计划 BLD-20261207-001 做发布文档 AI 核对时被发现的：核对 AI 报了一条「缺失」差异，要把 `apidocs` 单独补进接口文档。

## 复现步骤

1. 在项目根执行 `sh bin/atb --help`（或 `node scripts/atb.mjs --help`），在输出里找 `apidocs`，找不到。
2. 执行 `sh bin/atb apidocs`，能看到它自己的用法说明，说明命令本身存在（实测退出码 1，输出以「✗ 用法：」开头）。
3. 打开看板「命令」页，或直接查看 `scripts/lib/cli-registry.mjs`，命令清单里没有 `apidocs`。

## 期望行为

- 总帮助 `atb --help` 里有 `apidocs` 一组，写法与 `docscheck`、`skillscheck` 两组一致：一段说明加各子命令的用法行。
- 看板「命令」注册表里登记 `apidocs` 的子命令；如果这组命令只给 Agent 会话用，按既有做法加 agentOnly 标记在看板隐藏（REQ-20260922-001），但注册表里仍然要有。
- `apidocs` 自己的用法说明里列出全部子命令，包括现在漏掉的 `draft-prompt`（实测 `sh bin/atb apidocs --help` 的输出里没有它，而 `scripts/atb.mjs` 里这个子命令存在）。
