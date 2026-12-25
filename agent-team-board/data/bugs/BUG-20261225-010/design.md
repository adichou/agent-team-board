# 设计 — BUG-20261225-010 Swift 用例断言失败被误报为「编译失败（未进入用例执行）」

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：未定位（排查过程：误报出自 `scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftRangeVerdict`——请求的方法没有被认出「执行记录」时，只要输出同时含 `error:` / `warning:` 词形和 build 类词形，就归为编译失败。没有确认是哪次提交引入。两条相关的已合入改动供排查参考，编号经 `atb list` 核验存在：BUG-20261225-003（提交 77200b8b0）放宽了编译失败的词形、不再要求行首，会让「Caught error:」这类输出更容易满足编译失败的词形条件，但根因更可能在执行记录识别一侧；BUG-20261224-007（提交 5e349a04c）把逐方法失败的合回原因改成了聚合摘要。）

## 根因分析

真实输出里用例的失败行形如「筛选用例 …：failed（任务 ios）失败（assertion）：Caught error: .deliveryTimedOut(…)」，推测没有被 `i_swiftRangeExecuted` 认成该方法的执行记录；而同一份输出里有「Caught error:」和「Build complete / Building for debug」，于是落入编译失败分支。这是读代码得出的推测，没有用真实输出跑过。

## 方案

用例已执行且失败时，优先归为断言失败：识别「筛选用例 …：failed」「✘ Test … failed」以及结构化结果里该用例的失败记录，并带上断言信息。只有确实没有用例执行记录、且停在索引/构建阶段时才报编译失败。不涉及开源库引入。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
