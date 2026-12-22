# 设计 — REQ-20261222-003 ATB 通过 atb-lintest 统一执行和核验 Swift 范围测试

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

## 分析预案（2026-12-22，跨仓联调轮预研，供人工接受时参考）

- 现状：case-coverage.mjs（REQ-20261216-012 已合入）经主机 `swift test` 执行 Swift 范围用例；BUG-20261222-005 已修复 Swift Testing 显示名的零匹配误判。iOS 专属用例在 macOS 主机执行必然零匹配——litenvi-swift BUG-20261221-001 的收口提交正因此被拦截等待人工确认。
- 本单增量：ATB 侧把 Swift 范围用例执行统一切到 `atb-lintest --filter`（上游 atb-swift-lint REQ-20261222-001 提供契约），消费其结构化结果，逐条区分断言失败、编译失败、零匹配、部分未执行与插件能力缺失；插件调用失败要显式诊断，禁止静默回退主机 swift test。
- 验证建议：用 litenvi-swift 的 iOS 专属两用例（testLaunchFolderSelectionPathsRestoresOriginalPicker / testLaunchForwardsAppDelegateCallbacksOnlyWhileHosted）作真实回归——它们能同时证明平台路由、中文显示名关联与零匹配保护。实施后重启源码看板服务进程（当前 PID 95500 加载自 commit 69f26d407 dirty）再从看板入口复验。
