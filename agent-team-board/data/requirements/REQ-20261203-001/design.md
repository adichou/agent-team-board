# 设计 — REQ-20261203-001 测试复验按文件类型选择运行器：支持 Swift Testing / XCTest 与 Python，不再对非 JS 用例执行 node --test

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**识别与分组（2026-12-03 作答回填）**：测试文件判定从「`i_TEST_PATH_PREFIX` 单口径」扩为三路——`scripts/tests/` 前缀（现状不变）、工程文件自动推断（SwiftPM `Tests/<目标名>/`、Xcode unit-test / UI-test target 源文件含同步目录组）、任务设置新分区声明。收口分组（`scripts/lib/git-flow.mjs` / `scripts/lib/worktree.mjs` 的 `f_groupChangedPaths`）与复验范围（`scripts/lib/confirm-store.mjs` 的 `f_involvedTestFiles`）共用同一判定函数（建议落 `scripts/lib/commit-store.mjs` 并导出），两处同时纳入新口径；本仓库现状为回归基线，Node 项目行为零变化。

**运行器分组**：`i_runProjectTestsAsync` 内部先按扩展名 / 语言把涉及文件分组，各组依序运行并各自记录 `cmd` / `exitCode`，结果对象保持 `cmd` / `exitCode` / `ok` / `tail` / `skipped` 兼容（多组时新增组级明细字段，不破坏现有消费方）；进度识别（`f_createTestCaseTracker`）扩 Python `... ok` / `FAILED` 与 Swift `Test Case` / `✔/✘` 行。Swift 需要 scheme / destination 时按「report 记录 → 唯一 scheme → 项目声明 → 如实报无法确定」取值，destination 缺省取已启动模拟器，必要时复验自行启动（人工点核验视为明确要求）。

**单用例入口**：`scripts/lib/case-run.mjs` 的 `i_runCase` 与 `/api/testing/case-run` 增加 `wholeFile` 形态；非 JS 脚本无法精确选单用例时返回「此脚本不支持单用例运行」（不执行命令），`wholeFile: true` 时按类型选运行器整文件执行。

**设置存储**：`scripts/lib/task-settings.mjs` 新增 `testing` 分区（`testDirs` 数组、`swiftTargets` / `scheme` / `destination` / `pythonCommand` 可选字符串），读写校验沿现有分区模式（非法值整体拒绝）；设置页新增「测试运行器」分区块，i18n 同步中英文。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。本单初评：Xcode 工程解析可评估 xcodeproj 类 npm 库（Ruby xcodeproj 的 Node 同类），无合适维护库时自研最小解析（只读 target 与文件清单），到开发阶段定并在此回填。

**开发阶段回填（2026-12-03）**：未引入任何新的开源依赖，不创建 licenses.md。理由：本单核心是「按扩展名分组选运行器 + 复验范围与收口分组共用测试路径判定 + 逐行正则识别 Python / Swift 用例输出」，都是小而确定的逻辑，npm 上没有维护中的成熟库专门覆盖这个组合；xcodeproj 类库只解决 Xcode 工程文件解析，引入成本远高于本单 SwiftPM 路径推断的最小自研（根目录 Package.swift + `Tests/<目标名>/` 路径推断），故按「无合适库」自研最小实现。

## 风险与边界
