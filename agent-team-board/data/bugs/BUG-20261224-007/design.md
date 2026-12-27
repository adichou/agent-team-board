# 设计 — BUG-20261224-007 Swift 合回摘要误报编译失败且未列出零匹配用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261222-003（经 `atb list` 核验真实存在）。该需求的 SPEC-08 给 `i_closeoutFailure` 增加 Swift 五类分类时，Swift 分支只从失败集合取首条记录交给 `f_swiftFailureVerdict`，后续失败记录（尤其零匹配补记）不进摘要。

## 根因分析

`scripts/lib/worktree-verification.mjs` 的 `i_closeoutFailure` 在没有 Node TAP 失败明细时只看 `failed[0]`：首条是 Swift 编译失败时，直接返回首条的 `f_swiftFailureVerdict` 结论，同阶段后续零匹配补记条目（退出码 1 的 `f_zeroMatchEntry`）被整体遮住。同时旧结论的诊断文本从 `i_swiftLabel(args)` 的命令标签反推标识，命令标签过长被截断时 target 或 suite 不完整。CLI 合回短原因与待人工确认详情各自渲染，但源头是同一份首条结论，所以两处一致地误报、漏列。

## 方案

不引入新依赖（复用既有 `i_swiftRangeVerdict` 五类分类，无合适的现成聚合库，自研聚合渲染约六十行）：

1. `i_closeoutFailure` 的 Swift 分支改为聚合：同一阶段全部 swift 失败记录逐条经 `i_swiftRangeVerdict` 分类后按类别分组计数，每组「分类 N 条」，标识从 `entry.args` 的 `--filter` 实参取完整筛选参数（目标.类型链/方法），重复标识只计一次；旧插件输出的明确零匹配文本（No matching test cases were run）在构建/未知形态前优先按零匹配归类；零匹配类别展示为「筛选零匹配」。受限预算（CLI 短原因 200 字）装不下完整清单时只保留各类计数头并注明完整清单在待人工确认详情查看。
2. 同阶段还有非 Swift 失败（Node/TS 进程异常退出、无 TAP 明细）时原文以「附：」随后保留，不因聚合丢失；超时结论仍最高优先。
3. 看板侧同一份分类结果消费：`f_classifySuspendReason` 新增 Swift 收口聚合分类（识别计数头，逐类拆 `causeParts` 供整词翻译），只有零匹配时结论条不得出现「编译失败」；详情原因区改用完整原因渲染（完整原因 `errorFull` 装完整标识清单，短原因装不下），错误块省去会重复标识的摘要行，原始输出保留在既有可展开区域。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- Node TAP 失败明细路径（`f_caseSummary`）行为不变；lint 与 Swift 同轮失败在现场不会发生（lint 失败即提前返回），聚合只在 Swift 分支生效。
- 既有 REQ-20261222-003 SC-07/SC-08/SC-09 用例断言的类别词（零匹配 / 编译失败 / 断言失败）在新聚合文案中继续出现，输入与预期未改动。
- 详情原因区改用完整原因只影响归类为 Swift 收口聚合的记录；Git 失败等既有记录的呈现不变。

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

## 调用链核对

`i_runCloseoutChecks` 及异步对应入口逐方法执行 Swift 范围测试，并为退出 0 但未确认执行的方法追加零匹配记录。记录保留完整 `args`，用于从实际筛选参数恢复方法标识。随后同步与异步收口均调用 `i_closeoutFailure` 生成短原因和完整原因。当前 Swift 分支从失败集合取首条，并将截断后的诊断重新交给 `i_swiftRangeVerdict` 分类。真实首条编译失败覆盖后续结果，长命令标签也会截断 target 或 suite。CLI 读取短原因，待人工确认详情读取失败摘要和附加全文。

安装依赖失败、普通 Node 验证、Swift 重新核验入口不在本单修复范围。合回后若关联 Swift 复验调用同一收口聚合能力，失败原因同样按该阶段实际验证记录生成。
