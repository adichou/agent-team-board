# BUG-20261219-010 dev 基线全量 lint 失败：14 处页面全局入口未登记（atb/no-unregistered-browser-global-export）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T05:01:18.980Z

## 现象

2026-12-19 13:01（条目创建时）在 BUG-20261219-009 工作区（分支 atb/BUG-20261219-009，其中涉及报错的 10 个文件与 dev 零差异）执行 `npm run lint`，实得 14 个既有 error（该单自身改动文件 lint 通过），报错规则为 atb/no-unregistered-browser-global-export（页面全局入口未登记），涉及文件与页面全局入口：

- 页面源码 8 个：scripts/web/actions/bridge.mjs（ATBActions）、actions/http.mjs（boardPerf）、build.js（pkg_ATBBuild）、case-ref.js（ATBCaseRef）、commands.js（pkg_ATBCommands）、diff-view.js（ATBDiffView）、i18n.js（ATBI18N）、md-rich.js（ATBMdRich）
- 测试文件 2 个：scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs、scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs

当时 dev 基线全量 lint 为红灯，后续条目无法按 v2 口径报告 lint 全量通过。

**现状核验（2026-12-20 分析时）**：该问题已被 REQ-20261217-001（提交 2b6531fea / 3cef2d250，2026-12-19 13:49 合回 dev）修复——eslint.config.mjs 登记了 9 条 browserGlobalEntries，两个测试文件同步整改。当前在 dev 主仓与本单独立工作区分别执行 `npm run lint` 均 0 error 0 warning 通过（eslint . --max-warnings 0，退出码 0）。

## 复现步骤

问题存在时（2026-12-19 13:01 前的 dev 或其工作区）：

1. 检出 dev（或从 dev 建工作区，保持 eslint.config.mjs 无 browserGlobalEntries 登记的版本）。
2. 执行 `npm run lint`（= `eslint . --max-warnings 0`）。
3. 实得：14 个 atb/no-unregistered-browser-global-export error，分布在上述 8 个页面源码文件与 2 个测试文件，退出码非 0。

现状（2026-12-20）：同样步骤执行 `npm run lint`，0 error 0 warning，退出码 0——问题已不存在，无法复现。

## 期望行为

1. dev 基线（干净检出或零差异工作区）执行 `npm run lint` 必须 0 error 0 warning 通过，退出码 0。
2. scripts/web 受管源码对 window/globalThis 写自定义页面全局入口，必须在 eslint.config.mjs 的 browserGlobalEntries 清单登记（写明文件、属性名与含消费方的用途说明）；未登记的新增写入应被 lint 拦截，不允许静默进入 dev。
3. 登记清单的完整性有既有守护用例覆盖（scripts/tests/config/eslint.config.test.mjs）：生效配置以 error 接线该规则，并对 scripts/web 实际 lint 断言该规则消息数为 0。

## 界面展示

不涉及界面改动：本单仅为 lint 基线与规则登记问题，修复不改变任何看板界面布局、控件与交互，无需 ui-demo.html 演示。

## 验收说明

- 验收方式：在 dev 主仓与独立工作区各执行一次 `npm run lint`，退出码 0、无任何 error/warning 输出，即视为基线恢复（2026-12-20 已按此核验通过）。
- 引入归因与根因见 design.md；修复由 REQ-20261217-001 的登记与整改完成，本单不涉及界面改动，无需 ui-demo.html。
- 本单分析未登记红灯用例：问题已被 REQ-20261217-001 修复且核验通过，当前不存在「本单新行为」的可红灯断言；清单完整性由既有守护用例（scripts/tests/config/eslint.config.test.mjs 中 atb/no-unregistered-browser-global-export 相关用例）持续保障，属护栏用例，不在本单登记。
