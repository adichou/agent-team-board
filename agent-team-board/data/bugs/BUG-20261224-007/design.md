# 设计 — BUG-20261224-007 Swift 合回摘要误报编译失败且未列出零匹配用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
- 引入来源：未定位（排查过程：…）
- （登记时暂空：尚未排查）

## 根因分析

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

## 当前线索

`scripts/lib/worktree-verification.mjs` 的 `i_closeoutFailure` 在 Swift 分支取首个失败记录交给 `f_swiftFailureVerdict`。这解释了摘要为什么没有覆盖后续零匹配。分类优先级及出错时是否读到完整输出需要进一步核验。

优先直接消费已存在的结构化状态和 ATB 补记的明确零匹配记录，再兼容旧插件的明确零匹配文本。保留构建失败、用例失败与未知错误分类。用完整命令参数或逐方法结果获得标识，避免从截断的命令标签反推。收口命令和待人工确认详情使用同一份分类结果。

## 现场复验标识

litenvi-swift REQ-20261215-002 合回前记录中的 8 条零匹配判定：

- `LiteFileManagerTests.LiteFileManagerTests/testInjectWaitCancelsPendingCopy`
- `LiteFileManagerTests.LiteFileManagerTests/testNativeFileManagerSignaturesPreserveExistingMoveDestination`
- `LiteFileManagerTests.LiteFileManagerTests/testReplaceItemAtPublishesStagedFile`
- `LiteFileManagerTests.LiteFileManagerTests/testNativeMoveAttributesAndSymbolicLink`
- `LiteUITests.LiteFolderPickerTests/testLaunchFolderSelectionPathsRestoresOriginalPicker`
- `LiteUITests.LiteFolderPickerTests/testLaunchForwardsAppDelegateCallbacksOnlyWhileHosted`
- `LiteUITests.LiteAppTests/testClickDeliversMockSelection`
- `LiteUITests.LiteFolderPickerTests/testGetReturnsMockUntilUnmocked`

回归样本至少覆盖多条零匹配、日志同时包含构建进度和明确 zero-match、真实编译失败与零匹配同轮发生，以及摘要长度不足时仍可在详情查看完整标识。
