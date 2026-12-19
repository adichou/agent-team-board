# BUG-20261219-010 dev 基线全量 lint 失败：14 处页面全局入口未登记（atb/no-unregistered-browser-global-export）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T05:01:18.980Z

## 现象

在 BUG-20261219-009 工作区（分支 atb/BUG-20261219-009，与 dev 零差异的这 10 个文件）跑 npm run lint 实得 14 个既有 error（本单自身改动文件 lint 通过）：scripts/web/actions/bridge.mjs、actions/http.mjs、build.js、case-ref.js、commands.js、diff-view.js、i18n.js、md-rich.js 及 tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs、tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs——ATBActions / ATBCaseRef / ATBCommands / ATBDiffView / ATBI18N / ATBMdRich / ATBBuild / boardPerf 等页面全局入口未在规则 entries 登记。疑似 REQ-20261218-008（b2b22da16，lint 规则指引按技术栈通用化）引入或收紧规则后未同步登记清单，dev 基线全量 lint 现为红灯，后续条目无法按 v2 口径报告 lint 全量通过。复现：在 dev 或任意新建工作区执行 npm run lint。

## 复现步骤

1.

## 期望行为
