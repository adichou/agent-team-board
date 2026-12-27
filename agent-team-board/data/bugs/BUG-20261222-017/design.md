# 设计 — BUG-20261222-017 工作区布局下自建内存卷的既有用例依赖检查失败：部分测试文件 fs mock 排除清单未附带存放根依赖链接

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261125-005（条目独立工作区，`atb list` 核验存在；工作区布局下测试依赖由存放根 `node_modules` 链接提供，链接不在自建排除清单内，本缺陷由此暴露）。与 BUG-20261221-012 同根因：该单只接线了共享装配（mock-agent `i_resetHookWorld`、lite-board `f_excludeRoots`）与一个自建清单文件（mergeback-rerun-failed），其 test-report 明确记录「约 45 个自建排除清单的测试文件（146 例）」为残余并登记 BUG-20261222-008 承接全量；本单是其中 BUG-20261222-012 开发现场实跑碰到的点名子集，按登记范围先行修复。

## 根因分析

litenvi-node 的 `lite-fs.t_mock({ exclude })` 按「路径前缀」决定真实盘透传与内存卷归属，不做符号链接解析。模拟 Agent 每次执行命令前，`i_installedAtbEnv`（scripts/tests/lib/installed-atb.mjs）经 lite-cmd-node 内置 npm 做 `npm install -g <源码目录>` 的依赖准备检查，沿 ATB 源码根逐级向上找 `node_modules/<包名>/package.json`：

- 主仓布局：源码根（仓库根）自带 `node_modules`，且仓库根本身在自建清单内（`[f_REPOSITORY, litenvi库目录]`），依赖检查读真实盘，通过。
- 工作区布局：源码根（条目工作区）没有自己的 `node_modules`，依赖在上层存放根的链接里。该链接路径不在自建清单内，`statSync` 落进内存卷，已装的 cron-parser 等依赖被误判缺失，装配期即抛「lite-cmd-node：npm 依赖未准备：cron-parser」——每个用例都死在 `i_installedAtbEnv`，业务断言未执行。

BUG-20261221-012 已给出共享助手 `i_dependencyExcludeRoots()`（installed-atb.mjs，纯路径推导：主仓布局返回空数组、工作区布局返回存放根链接），并接线了共享装配；本单缺陷面是未接线的自建清单文件——清单是文件内常量，天然不含该链接。实跑核实（2026-12-22，本单工作区）：确认受影响 5 个文件 22 例（swift-suite-filter-bug-20261221-011 7 例、swift-filter-bug-20261215-015 4 例、swift-stack-req-20261215-002 9 例、mergeback-env-atbdir-bug-20261217-026 1 例、js-loader-closeout-bug-20261218-011 1 例），红因全部相同；登记名单中 swift-manifest-bug-20261215-017（`t_mock` 前自带 `fs.existsSync` 布局判定、已把存放根列入排除）与 mergeback-env-atbdir-async-bug-20261217-026（走共享 `i_ensureServer` → lite-board `f_excludeRoots` 已接线）实测不受影响，已从范围修正。

调用链反查（四道检查步骤四）：依赖检查唯一入口是 `i_installedAtbEnv`，调用方为 mock-agent `f_installedPath`（模拟 Agent 与人工终端共用）；走共享装配的世界已由 BUG-20261221-012 修复并有 mock-agent-worktree-bug-20261221-012 SC-01 护栏，自建清单世界即上述 22 例 + 本单新登记 SC-01，无其他使用点。

## 方案

**开源选型（REQ-20260909-015）**：本单修复既有测试夹具的排除清单，无新增外部依赖，不涉及开源库引入。

复用 BUG-20261221-012 的共享助手 `i_dependencyExcludeRoots()`，给上述 5 个自建清单文件的 exclude 常量展开追加（形态与 mergeback-rerun-failed-bug-20261217-014 的既有接线一致：`exclude: [f_REPOSITORY, litenvi库目录, ...i_dependencyExcludeRoots()]`），并给本单新登记的红灯用例文件（self-exclude-worktree-bug-20261222-017.test.mjs）接同一助手。用例场景、输入与业务断言一字不动，只有夹具装配的 exclude 清单变化。

登记名单中实测不受影响的两个文件不动：swift-manifest 的自带判定已生效，改成共享助手反而多一套并行口径；mergeback-env-atbdir-async 走共享装配，天然受益。

「逐文件接线」与「共享装配统一接线」的取舍：登记名单只有点名子集，逐文件接线改动面最小、与 BUG-20261221-012 的既有先例同形态；全量残余（约 40+ 文件）的统一方案（装配期自动接线或 litenvi 上游按符号链接识别作用域）仍归 BUG-20261222-008 承接，本单收口后其清单相应缩小，不影响该单成立。

## 风险与边界

- 内存隔离不放宽：新增排除只有存放根下的 `node_modules` 子树（依赖链接），看板数据仍在内存卷；主仓布局下助手返回空数组，清单行为不变。
- 「实际缺依赖仍报缺失」保持：链接只是让检查看到真实依赖；依赖真缺时向上逐级仍找不到，照旧报「依赖未准备」（EXPECT-02）。
- 本单只修登记点名的子集：其余自建清单文件（BUG-20261222-008 范围）在条目工作区布局仍会误报，属已知残余，不由本单扩大范围。
- 本单新登记的红灯用例复刻残余自建清单形态，修复前在条目工作区布局红（装配期断言失败）、主仓布局绿——红灯只由工作区布局触发，与 BUG-20261221-012 的 SC-01 同一性质；修复后两个布局都绿。

## 实施记录（开发阶段，dev-atb-22，2026-12-22）

按方案逐文件接线，改动全部在测试夹具装配，用例场景、输入与业务断言一字未动：

- 受影响 5 文件的全部自建 `fs.t_mock` 排除清单（共 8 处）追加 `...i_dependencyExcludeRoots()` 并补对应 import，形态与 BUG-20261221-012 接线先例（mergeback-rerun-failed-bug-20261217-014）一致：swift-suite-filter-bug-20261221-011（2 处）、swift-filter-bug-20261215-015（2 处）、swift-stack-req-20261215-002（2 处）、mergeback-env-atbdir-bug-20261217-026（1 处）、js-loader-closeout-bug-20261218-011（1 处）。
- 本单红灯用例文件 self-exclude-worktree-bug-20261222-017.test.mjs 的 `f_EXCLUDES` 常量同样追加共享助手展开（仅夹具清单变化）。
- 登记名单中实测不受影响的两文件（swift-manifest-bug-20261215-017、mergeback-env-atbdir-async-bug-20261217-026）未动，与分析结论一致。

验证结果（均在条目工作区布局实跑，命令、范围与退出码如下）：

- `npm run lint`（eslint . --max-warnings 0）：退出码 0，零错误零告警；未改任何 lint 规则或忽略项。
- 本单关联用例：`node --test scripts/tests/bin/agent/self-exclude-worktree-bug-20261222-017.test.mjs` 1/1 通过（SC-01 转绿）。
- 受影响 5 文件 22 例：`node --test`（5 文件一次执行）22/22 通过，全部跑到各自原业务断言。
- EXPECT-02 护栏：mock-agent-worktree-bug-20261221-012 SC-01（共享装配工作区护栏）通过；cli-bin-req-20261116-001 SC-CLIBIN-06（真实缺依赖安装明确报错、非零退出）通过——「实际缺依赖仍报缺失」不放宽。
- bin/agent 分区回归（`node --test scripts/tests/bin/agent/*.test.mjs`）：355 例，160 过 / 195 失败。做了 HEAD 基线对照（git archive 到同布局兄弟目录实跑）：基线 159 过 / 196 失败，失败名单逐条对比后与本单修复后完全一致、唯一差异是本单 SC-01 由失败转通过——195 个失败全部为既有残余（153 例为未接线自建清单的同一误报，归 BUG-20261222-008；其余约 42 例为工作区布局下守卫夹具、litenvi 工具态等与依赖检查无关的既有问题），无任何新增失败。完整输出已落盘 `runtime/dispatch/runs/run-20261222-1367/agent-regression-after-fix.log` 与 `agent-regression-baseline-head.log`。

