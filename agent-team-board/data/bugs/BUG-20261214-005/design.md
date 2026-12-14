# 设计 — BUG-20261214-005 定时任务自动提 Bug 去重范围过宽，且失败记录被追加到已合入的 Bug 单上

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261030-001 —— 定时任务能力里的「失败自动提 Bug 与去重追加」（规格 SPEC-09）。去重判据自那时起就是「失败用例名出现在旧单 README 中」，没有限定在失败记录范围内。
- 引入来源：REQ-20261207-001 —— 「追加失败记录后自动把该 Bug 退回已接受」。它把「追加」和「退回」串成了先追加、后退回的顺序，追加前没有判断目标单是否还能承接。在它之前，已合入的单同样会被追加，只是没有退回这一步和对应的受阻提示。

两个来源编号均已用 `atb list` 核验存在。以上是基于代码阅读（`scripts/lib/cron-tasks.mjs` 的 `f_findOpenAutoBug`、`f_appendBugRecord`、`f_returnAppendedBugToAccepted`、`f_ensureAutoBug`）得出的判断，登记时未做代码改动验证。

## 根因分析

对应代码在 `scripts/lib/cron-tasks.mjs`：

1. `f_findOpenAutoBug`（去重查找）：遍历所有非 done 的 Bug，只要 README 含自动登记标记，就执行 `readme.includes(f.name)`。README 里的「结果摘要」行带耗时告警清单，用例名在那里出现也算命中。
2. `f_ensureAutoBug`（创建或追加）：查到 `existing` 后立即 `f_appendBugRecord` 写文件，之后才调用 `f_returnAppendedBugToAccepted`；后者对已合入的单调用 `i_setStatus(…, 'accepted')` 被状态铁律拦截，错误原样返回写进运行记录的 `bugReturnError`，追加内容不会撤回。

## 方案

由开发阶段补充。登记时确认的要求（见 README 期望行为）：

- 承接追加的目标单状态限定为待接受（submitted）与已接受（accepted），其余状态不承接，直接新建。
- 去重比对范围收窄到旧单中明确的失败用例记录，结果摘要与耗时告警清单不参与命中。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确有使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 发布前 main 全量测试的自动提单（`f_ensureAutoBug` 之外的发布通路）是否同口径处理，开发时需要确认并明确写出结论。
- 已计划 / 开发中的单不再承接追加后，同一失败复发时会另开新单，人工需要自行合并处理——这是本次要求的状态限定带来的结果。
- 本单不处理 BUG-20261213-006 里已写入的那段追加记录，清理方式待人工决定。
