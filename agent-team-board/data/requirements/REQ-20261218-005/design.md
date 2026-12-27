# 设计 — REQ-20261218-005 技术栈单文件接入：lintest-info 统一 lint 与测试命令模板

> 由 Agent 在 /dev 开发前补充，人可随时批注。

> **REQ-20261218-011 修订注记（2026-12-18）**：开发记录中的「`package.json` exports 登记三个栈文件入口面」是过渡安排，已随人工决策「栈目录改为静态路由，取消动态加载」由 REQ-20261218-011 移除——lintest-info 模板导出统一 i_ 前缀（`i_testOne` 等），调用方与用例经静态路由返回的栈对象使用裸名方法，不直接导入契约文件；本条目原 6 例模板行为断言已转移（见 test-cases.md 顶部处置说明与 REQ-20261218-011 未覆盖范围 UC-01）。下方开发记录按历史口径保留作过程记录。

## 背景

## 方案

（技术选型、接口设计、影响面）

### 开发记录（run-20261218-1184，第一轮开发交回分析时补记）

- 已落地：`scripts/lib/stack-support/{js,ts,swift}/lintest-info.mjs`（version=1、六模板、parseResults、SPEC-12 转义与根内路径校验）；SPEC-08 迁移完成——9 个调用方改引栈模块，`ts-cases.mjs` / `swift-cases.mjs` / `swift-mode.mjs` 已删除，i_ 协作函数逐口迁入栈目录不改行为；`package.json` exports 登记三个栈文件入口面。
- 自研理由（REQ-20260909-015 三选一）：无合适开源库——命令模板是 ATB 各栈运行口径的收敛，属项目自有约定，未引入新依赖。
- 同步改动：`skills/references/stack-support.md` 样板路径改指栈目录；`AGENTS.md` 对照表补回指南链接（修复 dev 既有失败的护栏 SC-10）；护栏用例 stack-support-doc-req-20261216-002 的样板路径断言随迁移同步（断言意图不变）。
- 验证结果：`npm run lint` 0 错 0 警；关联回归约 130 例全绿（swift-stack / swift-filter / swift-manifest / swift-mode-routing / ts-cases / case-run-swift / case-registration / refine-verification / test-runner-selection / cron 两段编排 / stack-support-doc 等）。
- 关联用例状态：SC-02 绿；SC-01 / SC-03 / SC-04 / SC-05 / SC-06 红灯，归因为用例夹具与断言缺陷（litenvi lite-fs 内存卷不支持 mkdtempSync、夹具横跨真实盘与内存卷两作用域、SC-06 过滤实参下标与 SC-01 矛盾），详见执行账本 `runtime/dispatch/runs/run-20261218-1184/return-analysis-notes.md`；已按流程交回分析，未改动任何已确认用例。

### 开发记录（run-20261218-1203，第三轮复核与合回阻塞声明）

- 第 1、2 轮实现现场复核完好（工作分支含停放提交 b07f7761a 的全部实现与 fix-timer 合并解突结果）：栈目录三个 `lintest-info.mjs`、9 个调用方迁移、`ts-cases.mjs` / `swift-cases.mjs` / `swift-mode.mjs` 删除均在，本轮未再改业务代码与用例。
- 验证结果：`npm run lint` 0 错 0 警；本单关联用例 6/6 绿；迁移涉及调用方回归 12 个文件 104 例全绿（swift-stack / swift-filter / swift-manifest / swift-mode-routing / ts-cases / case-run-swift / case-registration / refine-verification / test-runner-selection / test-runner-settings / cron 两段编排 / stack-support-doc）。
- 合回阻塞（同 run-20261218-1194 失败原因，本轮复核仍存在）：主仓（fix-timer 检出目录）有未提交改动 `AGENTS.md`、`skills/references/stack-support.md`，与本单分支改动文件重叠，收口脏文件检查必拦。两处均属用户未提交改动，worker 不可动：AGENTS.md 未提交版与本分支已提交版逐字一致（内容冗余，改动时间早于本单创建）；stack-support.md 未提交版含从未入库的 33/66 行措辞改动、且缺本单 57 行样板路径更新（`swift-cases.mjs` 删除后该指针必须随本单更新，护栏用例断言此路径，撤掉分支侧改动会让护栏在合回后转红）。需人工决策（提交 / 暂存 / 授权并入本单 doc 组），已 hold 声明并交 blocked 回执，工作区停放保留现场。

### 开发记录（run-20261218-1206，复工收口：人工授权并入 doc 组）

- 人工决策已补齐（q1/q2 均答「授权并入本单 doc 组」），条目复工回已计划，本轮重新领取（runId run-20261218-1206，owner zcode-dev-d7）。实现未重做：停放提交 b07f7761a 链上的全部实现与上轮 fix-timer 合并解突结果原样保留。
- 认领同步冲突已解：fix-timer 前进（并入 REQ-20261218-002 栈骨架）后认领时系统同步产生 `package.json` exports 冲突，按两侧并集保留——REQ-002 的 `lang-router` / `load-stack-support` / `registry` 三条 + 本单三条 `stack-support/{js,ts,swift}/lintest-info.mjs`。
- 按人工授权口径处理主仓两文件（q1/q2）：AGENTS.md 未提交版与本分支已提交版逐字一致（diff 复核），doc 组本就携带同内容；stack-support.md 未提交版的 33/66 行措辞改动（「已随 REQ-20261218-001 下线」→「已下线（单号见仓库侧条目文档）」）逐字并入工作区分支版（不做其他改写），与本单 57 行样板路径更新形成并集。随后把主仓这两处脏文件恢复为 HEAD（内容已全部由 doc 组落账承载，字节级核对在先），使合回脏文件检查可放行；主仓其余未提交改动一律未碰。
- 验证结果见 test-report.md（lint 与本单关联用例，另跑迁移涉及调用方回归）。

## 风险与边界


**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
