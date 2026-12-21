# 设计 — BUG-20261221-012 条目工作区布局下 mock-agent 测试依赖检查失败：存储根 node_modules 链接不在 fs mock 排除清单

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261125-005（条目独立工作区，`atb list` 核验存在；工作区布局下测试依赖由存放根 `node_modules` 链接提供，BUG-20261212-011 把链接从工作区内移到存放根后，链接路径进一步落在 fs mock 排除清单之外，本缺陷由此暴露）

## 根因分析

litenvi-node 的 `lite-fs.t_mock({ exclude })` 按「路径前缀」决定真实盘透传与内存卷归属，不做符号链接解析。npm 依赖检查（lite-cmd-node 内置 npm 的 `npm install -g <源码目录>`）沿源码根逐级向上找 `node_modules/<包名>/package.json`：

- 主仓布局：源码根自身有 `node_modules`，且源码根本就在排除清单内（各测试世界都排除仓库根），依赖检查读真实盘，通过。
- 工作区布局：源码根（工作区）没有自己的 `node_modules`，依赖在上层存放根的链接里。该链接路径不在任何排除清单内，`statSync` 落进内存卷，已装的 cron-parser 等依赖被误判缺失，安装检查在业务断言之前抛「npm 依赖未准备」。

受影响的装配面有三类：

1. 共享装配 `scripts/tests/lib/mock-agent.mjs`（`i_resetHookWorld`）：排除清单缺存放根链接——本单 SC-01 与 14 个文件的用例世界。
2. 共享装配 `scripts/tests/lib/lite-board.mjs`（`f_excludeRoots`）：同样缺——lite-board 世界的用例。
3. 自建排除清单的测试文件（如 `mergeback-rerun-failed-bug-20261217-014.test.mjs` 的 `f_world`）：清单是文件内常量，天然不含该链接。

另有一个同域隐患一并修复：钩子夹具的依赖符号链接（`f_ensureHookFixture` 里 `tmpRoot/node_modules → 仓库根/node_modules`）在工作区布局下悬空（工作区根没有 `node_modules`），守卫的裸 specifier（`litenvi-node/…`）解析失败、钩子按「运行失败」放行，拦截类断言随之失真。

## 方案

**开源选型（REQ-20260909-015）**：本单修复既有测试夹具的排除清单与链接指向，无新增外部依赖，不涉及开源库引入。

新增一个小助手放在测试夹具 `scripts/tests/lib/installed-atb.mjs`（安装与依赖属它的领域，mock-agent 已依赖它）：

- `i_dependencyRoot()`：litenvi-node 实际解析落点向上一层的 `node_modules`，即依赖真实所在的那份。主仓布局就是源码根内那份；工作区布局经存放根链接命中主仓那份。纯路径推导（`import.meta.resolve`），不读文件系统，不依赖 mock 状态。
- `i_dependencyExcludeRoots(source)`：主仓布局返回空数组（依赖已在被排除的源码根内）；工作区布局返回存放根链接路径，调用方展开进各自的 exclude 清单。

接线四处：

1. `mock-agent.mjs` `i_resetHookWorld`：exclude 展开追加 `i_dependencyExcludeRoots()`——SC-01 与全部共享装配世界一次修复，调用方无需逐个测试文件添加该路径。
2. `mock-agent.mjs` `f_ensureHookFixture`：钩子夹具符号链接目标从「仓库根/node_modules」改为 `i_dependencyRoot()`，工作区布局不再悬空，守卫的 litenvi 导入恢复可用。
3. `lite-board.mjs` `f_excludeRoots()`：同样展开追加，lite-board 世界一并修复。
4. `mergeback-rerun-failed-bug-20261217-014.test.mjs` `f_world`：该文件自建清单，属于分析点名「修复共享装配后应重新执行到原业务断言」的既有回归，给它的 exclude 清单补同一个共享路径。用例场景、输入与业务断言一字未动，只有夹具装配一行变化。

## 风险与边界

- 内存隔离不放宽：新增排除只有存放根下的 `node_modules` 子树（依赖链接），看板数据仍在内存卷；主仓布局的推导结果为空数组，行为不变。
- 「实际缺依赖仍报缺失」保持：链接只是让检查看到真实依赖；依赖真缺时向上逐级仍找不到，照旧报「依赖未准备」。
- 已知残余（同根因、不在本单确认范围）：其余约 45 个自建排除清单的测试文件（146 例）在工作区布局仍会误报依赖缺失。规格 EXPECT-01 明确「调用方无需逐个测试文件添加该路径」，litenvi 又未提供装配期追加排除的入口，因此不逐文件改清单；已另行登记新单承接（登记号见 test-report.md）。
- 另发现两个与本单无关的既有缺陷，均已登记新单、不在本单修：钩子夹具副本清单缺 `code-scan.mjs`（主仓 dev 现状即 14 例红灯）；部分自建守卫夹具把 node_modules 链接建在自己的临时板上、指向仓库根，工作区布局悬空。
