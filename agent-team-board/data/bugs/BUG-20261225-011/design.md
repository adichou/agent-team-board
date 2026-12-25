# 设计 — BUG-20261225-011 Swift 用例登记路径推导测试 target 时按 SwiftPM 目录约定取名，Xcode 工程的 iOS 测试被推成不存在的 target

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：未定位（排查过程：行为出自 `scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftTestTargetOf`，它最后一档按 SwiftPM 缺省目录约定取 `Tests/<第一段>/` 作为测试 target 名，对 Xcode 工程不成立。该函数注释里标注的来历有三处，编号均在本仓 `atb list` 中存在，供排查：BUG-20261215-015（Package.swift 与任务设置声明优先、按声明 path 取最长匹配）、BUG-20261221-011（按登记文件源码推导包裹类型链）。哪一次提交引入「目录首段即 target 名」这一缺省口径没有查。）

## 根因分析

登记在 `Tests/iOS/<文件>.swift` 的用例，在 cam-media-man 这类 Xcode 工程里不属于任何 SwiftPM 测试 target；函数前三档都推导不出，落到最后一档得到 `iOS`，而 Xcode 测试计划里没有这个名字的 target。以上为读代码加下游诊断记录得出的结论，未在该工程实跑验证。

上游插件侧的误拦另由 atb-swift-lint 的 BUG-20261225-001 处理；两条都解决后下游合回前验证才能跑通。可选修复方向（供分析阶段参考，未定）：从 Xcode 工程或测试计划读取真实 target 并与路径段对应；或允许在任务图配置里声明「路径段 → 测试计划 target」映射；推导不出时如实返回空并给出诊断，而不是产出目录名。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
