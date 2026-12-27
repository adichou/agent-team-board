# BUG-20261222-018 既有依赖库调试用例在条目工作区布局下无法装配测试环境（fs 排除缺 i_dependencyExcludeRoots）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T15:00:33.559Z

## 问题现象

在条目工作区（atb/<编号> 工作分支）里单跑 5 个依赖库调试用例文件——dep-debug-cli-req-20261216-004、dep-debug-disk-truth-bug-20261217-027、dep-debug-batch-apply-bug-20261217-022、dep-debug-off-link-bug-20261217-020、mergeback-depdebug-restore-bug-20261218-005——时用例失败，报「lite-cmd-node：npm 依赖未准备：cron-parser。本地链接安装不联网下载，请先在源码目录准备依赖」。原因：这些文件用文件内常量自建 `fs.t_mock` 排除清单，只排除了仓库源码根与 litenvi 库目录，没带 BUG-20261221-012 引入的工作区依赖排除（`i_dependencyExcludeRoots()`）；工作区布局下依赖在存放根共享 node_modules 链接里，该链接不在清单内就被内存卷遮住，mock agent 首条命令的内置 npm 依赖就绪检查（`i_installedAtbEnv`）把已装依赖误判缺失并抛错，业务断言未执行。同样的文件在主仓布局全部通过。

2026-12-23 在本单工作区（工作区布局，/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-018，分支 atb/BUG-20261222-018）实跑核实登记名单，实测结果：

- 确认受影响（失败原因均为上述依赖检查误报，失败栈顶均在 `i_installedAtbEnv`，scripts/tests/lib/installed-atb.mjs）：`dep-debug-cli-req-20261216-004`（6 例全失败）、`dep-debug-disk-truth-bug-20261217-027`（4 例全失败）、`dep-debug-batch-apply-bug-20261217-022`（3 例全失败）、`dep-debug-off-link-bug-20261217-020`（3 例全失败）、`mergeback-depdebug-restore-bug-20261218-005`（3 例中 2 例失败——SC-01 / SC-02 走文件内自建清单世界；SC-03 走共享 `i_ensureServer` 装配，lite-board `f_excludeRoots` 已由 BUG-20261221-012 接线，不受影响、通过）。合计 18 例失败。
- 主仓布局对照：同 5 个文件在主仓检出目录（dev，/Users/adichou/Documents/src/agent-team-board）实跑 19 例全部通过——缺陷只在条目工作区布局出现。
- 已合回条目修复范围核实：BUG-20261222-017（已合回）实际接线的是 js-loader-closeout-bug-20261218-011、mergeback-env-atbdir-bug-20261217-026、swift-filter-bug-20261215-015、swift-stack-req-20261215-002、swift-suite-filter-bug-20261221-011 及其新增护栏文件，不含本单 5 个文件；本单 5 个文件在 dev 现状检索 `i_dependencyExcludeRoots` 均为 0 处，现象未被已合回条目修掉。BUG-20261222-016 / BUG-20261222-019 未改这 5 个文件的装配。
- 范围重叠说明：开发中的 BUG-20261222-008（自建 fs mock 排除清单文件在工作区布局误报依赖缺失，2026-12-22 实测口径 101 文件 496 例）已把本单 5 个文件计入其范围，承接路线为共享装配助手，其登记合同只收样本断言红灯、逐文件恢复核验归修复单。本单按登记范围先行修复这 5 个依赖库调试用例文件（同已合回 BUG-20261222-017 的逐文件接线形态）；两单是否并单、先后如何安排，由人工核对时定夺。

## 复现步骤

1. 准备环境：在看板创建的条目独立工作区（如本单工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-018）确认上层存放根有指向主仓的 `node_modules` 链接（/Users/adichou/Documents/src/agent-team-board-worktrees/node_modules）、工作区自身无独立 `node_modules`。
2. 在该工作区执行 `node --test scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs`。
3. 观察结果：4 例全部失败，失败栈顶是 `i_installedAtbEnv`（scripts/tests/lib/installed-atb.mjs），错误为「lite-cmd-node：npm 依赖未准备：cron-parser。本地链接安装不联网下载，请先在源码目录准备依赖」——依赖检查在装配期失败，业务断言未执行。
4. 本单红灯样本：执行 `node --test scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs`，SC-01 红在「装配不应拒绝」断言（`assert.doesNotReject`），同一底层错误。
5. 对照主仓布局：在主仓检出目录（/Users/adichou/Documents/src/agent-team-board）执行第 2 步同一命令，4 例全部通过。

## 预期行为

- EXPECT-01 依赖库调试系用例的测试世界在条目工作区布局下能通过依赖检查：5 个文件的 `fs.t_mock` 自建排除清单补上 BUG-20261221-012 引入的共享助手 `i_dependencyExcludeRoots()`（同已合回 BUG-20261222-017 的接线形态；主仓布局下该助手返回空数组、清单与行为不变），断言逻辑不变。验收：本单 SC-01 与上述 18 例既有用例在条目工作区布局全部通过装配期检查、跑到各自原业务断言并全部通过（mergeback SC-03 保持通过，5 文件合计 19 例全绿）；主仓布局 19 例继续全部通过。
- EXPECT-02 依赖检查的既有护栏与内存隔离不放宽：实际缺依赖时仍如实报告缺失；排除范围仅新增存放根依赖链接子树，看板业务数据仍隔离在内存卷，不出现额外真实盘写入。验收：主仓布局下 `mock-agent-worktree-bug-20261221-012` SC-01 等既有护栏用例继续通过；人为清空依赖链接目标时依赖检查仍报「npm 依赖未准备」。

## 验收说明

- 验收命令（条目工作区内）：`node --test scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs`（本单样本 SC-01 转绿）；另跑受影响 5 文件（命令清单见 test-cases.md）在条目工作区布局 19 例全绿，并在主仓布局对照 19 例全绿；lint 用 `npx eslint scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs` 0 错误 0 警告。
- 范围：只给本单样本文件与受影响 5 个测试文件的 `fs.t_mock` 排除清单接线共享助手，不改业务源码、不改断言逻辑、不改依赖声明（复用项目既有 litenvi-node 与仓内共享助手，无新增开源依赖，不创建 licenses.md）。
- 边界：BUG-20261222-008（开发中）的共享装配承接路线不受本单影响——若 008 先合回并统一接线，本单 5 个文件的最终形态以 008 为准，两单去留与先后由人工核对时定夺。

## 界面展示

不涉及界面改动。缺陷发生在 Node.js 测试环境装配期（模拟 Agent 启动真实 ATB 前的依赖检查），无任何界面与交互变化。
