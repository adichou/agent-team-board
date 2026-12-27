# BUG-20261222-017 工作区布局下自建内存卷的既有用例依赖检查失败：部分测试文件 fs mock 排除清单未附带存放根依赖链接

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T14:14:03.778Z

## 问题现象

BUG-20261221-012 的修复把存放根 node_modules 链接接进了共享装配（mock-agent 的 `i_resetHookWorld`、lite-board 的 `f_excludeRoots`）与分析点名的合回回归文件，但用文件内常量自建 `fs.t_mock` 排除清单的测试文件没有接同一共享助手：在条目工作区布局运行时，npm 依赖检查把已装依赖误判缺失，报「lite-cmd-node：npm 依赖未准备：cron-parser」，失败发生在测试环境装配期（`i_installedAtbEnv`），业务断言未执行；主仓布局同批用例全部通过。BUG-20261222-012 开发现场实跑复现（2026-12-22，工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-012）。

2026-12-22 在本单工作区（工作区布局）实跑核实登记名单，实测结果：

- 确认受影响（失败原因均为「npm 依赖未准备」）：`swift-suite-filter-bug-20261221-011`（7 例）、`swift-filter-bug-20261215-015`（4 例）、`swift-stack-req-20261215-002`（9 例）、`mergeback-env-atbdir-bug-20261217-026`（1 例）、`js-loader-closeout-bug-20261218-011`（1 例），共 5 个文件 22 例。
- 名单中两个文件实测不受影响，从本单范围修正：`swift-manifest-bug-20261215-017`（4 例全过）在 `t_mock` 前自带仓库布局判定、工作区形态已把存放根列入排除；`mergeback-env-atbdir-async-bug-20261217-026`（1 例过）走共享 `i_ensureServer` 装配（lite-board `f_excludeRoots` 已接线）。

## 复现步骤

1. 准备环境：在由看板创建的条目独立工作区（如本单工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-017）确认上层存放根有指向主仓的 `node_modules` 链接、工作区自身无独立 `node_modules`。
2. 在该工作区执行 `node --test scripts/tests/bin/agent/self-exclude-worktree-bug-20261222-017.test.mjs`（本单登记的红灯用例，自建排除清单复刻残余形态）。
3. 观察结果：SC-01 红在「启动不应拒绝」断言（`assert.doesNotReject`），失败栈顶是 `i_installedAtbEnv`（scripts/tests/lib/installed-atb.mjs），错误为「lite-cmd-node：npm 依赖未准备：cron-parser」——依赖检查在装配期失败，`atb list` 尚未执行到业务断言。
4. 对照既有用例：同工作区执行第 2 步中确认受影响的 5 个既有文件（见现象段清单），22 例全部在同一位置以同一原因失败；同批用例在主仓布局（主仓检出目录内运行）全部通过。

## 预期行为

- EXPECT-01 自建排除清单的测试世界在条目工作区布局下能通过依赖检查：自建 `fs.t_mock` 排除清单须涵盖依赖真实所在路径（工作区布局即存放根 `node_modules` 链接，复用 BUG-20261221-012 的共享助手 `i_dependencyExcludeRoots()` 或等效接线）。验收：本单 SC-01 与上述 22 例既有用例在条目工作区布局全部通过装配期检查、跑到各自原业务断言并全部通过；主仓布局行为不变。
- EXPECT-02 依赖检查的既有护栏与内存隔离不放宽：实际缺依赖时仍如实报告缺失；排除范围仅新增依赖链接子树，看板业务数据仍隔离在内存卷，不出现额外真实盘写入。验收：主仓布局下 `mock-agent-worktree-bug-20261221-012` SC-01 等既有护栏用例继续通过；人为清空依赖链接目标时依赖检查仍报「npm 依赖未准备」。

### 界面展示

不涉及界面改动。缺陷发生在 Node.js 测试环境装配期（模拟 Agent 启动真实 ATB 前的依赖检查），无任何界面与交互变化。
