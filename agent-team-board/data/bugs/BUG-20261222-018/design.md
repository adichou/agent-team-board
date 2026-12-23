# 设计 — BUG-20261222-018 既有依赖库调试用例在条目工作区布局下无法装配测试环境（fs 排除缺 i_dependencyExcludeRoots）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261221-012（编号经 `atb list` 核验真实存在，merged）。该单确立条目工作区布局的依赖语义——依赖由存放根共享 `node_modules` 链接提供——并引入共享助手 `i_dependencyExcludeRoots()`（scripts/tests/lib/installed-atb.mjs），但只把共享装配（mock-agent `i_resetHookWorld`、lite-board `f_excludeRoots`）与分析点名的文件接了线；本单 5 个依赖库调试用例文件是当时未点名的自建排除清单文件，工作区布局语义生效后暴露该缺口。发现来源：BUG-20261222-016 开发阶段跑相邻用例核查时发现。

## 根因分析

缺陷链条（2026-12-23 在本单工作区实测复现，复现步骤见 README）：

1. 条目工作区布局（REQ-20261125-005，BUG-20261212-011 起链接建在工作区存放根）下，依赖解析沿父目录逐级向上命中存放根链接 `/Users/adichou/Documents/src/agent-team-board-worktrees/node_modules`（主仓 node_modules），见 scripts/tests/lib/installed-atb.mjs `i_dependencyRoot` 头注释。
2. 5 个依赖库调试用例文件用文件内常量自建 `fs.t_mock` 排除清单：`exclude: [f_REPOSITORY, litenvi 库目录]`——仓库根是工作区根，存放根链接不在其中，被 lite-fs 内存卷遮住。
3. 用例经 mock agent 执行首条命令时走 f_installedPath → `i_installedAtbEnv`（installed-atb.mjs:33 抛错点），lite-cmd-node 的内置 npm 依赖就绪检查沿源码根逐级向上找依赖：链接被遮，已装的 cron-parser 被误判缺失，报「lite-cmd-node：npm 依赖未准备：cron-parser。本地链接安装不联网下载，请先在源码目录准备依赖」。检查发生在业务断言执行前，18 例全灭（mergeback SC-03 走共享 `i_ensureServer` 装配、共享清单已接线，不受影响）。
4. 主仓布局依赖本就在被排除的仓库根内，同批用例 19 例全过——缺陷只在工作区布局出现。

上下文调用链核对（步骤四，不擅自扩大范围）：共享装配两处已由 BUG-20261221-012 接线；js-loader-closeout、mergeback-env-atbdir、swift-filter、swift-stack、swift-suite-filter 5 个自建清单文件已由 BUG-20261222-017（已合回，commit 3eeac69b3）接线，均不含本单 5 文件；其余自建清单文件残余（2026-12-22 口径 101 文件 496 例）归 BUG-20261222-008（开发中）。本单只收登记点名的 5 个依赖库调试文件与本单样本文件，不扩大范围。

## 方案

给 5 个受影响文件与本单样本文件（scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs）的 `fs.t_mock` 排除清单各补 `...i_dependencyExcludeRoots()`（`import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs'`），同 BUG-20261221-012 / BUG-20261222-017 已合回的接线形态；主仓布局下助手返回空数组、清单不变、行为不变；断言逻辑零改动，用例不迁移、不重写。受影响文件逐文件清单与修订动作见 test-cases.md 用例统计。

**开源选型（REQ-20260909-015）**：本单为测试装配修复，复用项目既有 litenvi-node 依赖与仓内共享助手 `i_dependencyExcludeRoots()`，不引入新开源库、不复制库源码，不创建 licenses.md。

## 风险与边界

- **与 BUG-20261222-008 的关系**：008（开发中）计划以共享装配助手统一承接全部自建清单文件（其登记约束引 BUG-20261221-012 EXPECT-01「调用方无需逐个测试文件添加该路径」）。本单按登记范围先行逐文件接线 5 个文件（同已合回 017 形态）；若 008 先合回并统一接线，本单 5 文件的最终形态以 008 为准。两单是否并单、先后安排由人工核对时定夺，本单不代作决定。
- **不放宽护栏**：排除范围仅新增存放根依赖链接子树；依赖检查契约（真实缺依赖仍报「npm 依赖未准备」）与内存隔离（看板业务数据在内存卷）不得放宽，见 test-cases.md EXPECT-02。
- **不触碰 lint 与既有用例**：不改 eslint 规则、配置或忽略项；受影响 5 文件只改 exclude 一行与 import，断言与场景不改，避免与各源单的历史用例登记漂移。
- **红灯形态**：样本红灯是 `assert.doesNotReject` 断言失败（非装配抛错裸奔），成因唯一性已验证（临时接线即转绿、已还原红灯）。
