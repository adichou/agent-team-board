# 设计 — BUG-20261207-004 发布页流程数据加载缓慢：合并影响分析对全部提交逐个起 git log，页面长时间停在加载中

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：未定位（排查过程：分析阶段核对了现场日志与代码——逐提交分析的读法随 REQ-20260921-015（逐提交展开、perItem 聚合）与 REQ-20260927-004（发布文档提交分类）演进到现状，共用忙碌标记随早期五步流程就存在；准确引入提交留修复阶段凭 git 定位）

## 根因分析

分析阶段已核实的两个直接原因（代码证据，修复方案由开发定）：

1. `GET /api/build/publish-plan`（scripts/server.mjs 装配处）每次同步调用 `i_analyzePublishIsolation`（scripts/lib/build-git.mjs），对每个条目的每个提交各起一次 `git log 主分支..提交`；进入文档页签、刷新、关闭弹窗、各保存后的重载、多开页面都走这个接口。「挑选合并」步（`POST /api/build/version/merge`）调用同一分析——那是需要它的地方，保留。
2. 前端五步操作共用一个忙碌标记 `pf.busy`（scripts/web/actions/build.mjs 的 doStartSummary / startTranslation / commitDocs 同置），而 `commitBtnHtml`（scripts/web/build.js）只看这一个标记就显示「⑤ 提交中…」；① 按钮启动在途只置 disabled、文案不变，看起来像没反应。

开发轮已归因：`/api/confirms` 每次轮询约 1 秒停顿的直接原因是确认清单装配（`i_legacyConfirmViews`，scripts/lib/confirm-store.mjs）每次轮询都经 `i_legacyRecoveryStatus` → `f_validate`（legacy-recovery.mjs）对全部历史调度运行目录逐个重跑无缓存的 git 校验（现网约 1800 个运行目录），与 BUG-20261202-002 同为「逐轮询重复全量校验」模式但代码位置不同。**本单不修复该缺陷**：它属确认清单模块，已登记专项 BUG-20261207-005（缓存校验结果，按运行目录 + HEAD + 证据文件变化失效）承接，避免同一缺陷两处实现冲突（BUG-20261207-003 的教训）；可观测化用例随该专项登记验证。本单轮次仍如实记 EXPECT-06 未覆盖。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
