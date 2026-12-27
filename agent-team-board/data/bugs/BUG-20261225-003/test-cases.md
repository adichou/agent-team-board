# 测试用例 — BUG-20261225-003 Swift 编译失败的合回拒绝原因不再包含编译错误输出

## 用例统计

- 总用例数：2，均为本单新行为的红灯用例（真实断言红灯，非加载错误 / 跳过 / 超时）。另有 1 项不回退预期（EXPECT-03）由既有护栏用例守护，本单不登记（见「未覆盖范围」UC-01）。
- 各预期行为与用例：
  - EXPECT-01（编译失败被拒：原因分类「编译失败」并保留编译错误输出）→ SC-01，1 例。
  - EXPECT-02（断言失败被拒：原因保留用例名与断言错误详情）→ SC-02，1 例。
  - EXPECT-03（聚合摘要与筛选零匹配形态不回退）→ 无新登记，护栏守护。
- 文件与方法：`scripts/tests/bin/tasks/swift-closeout-bug-20261225-003.test.mjs` — `testCompileFailureReasonClassifiesAndKeepsOutput`（SC-01）、`testAssertionFailureReasonKeepsErrorDetail`（SC-02）。装配与入口：模拟 Agent 经宿主终端工具完整执行 `atb.mjs`（loop next / claim / report / receipt / loop mergeback，bin 分区），看板数据与项目文件落 lite 内存卷，Git 用真 Git，swift 在外部命令边界按场景装配（命令账本作观测面）。
- 当前红绿结果：本单 2 例均为有效断言红灯（ERR_ASSERTION，退出码 1，无标准错误）；修复后应转绿。

### 用例影响及变更说明（按入口反查留档）

以 `i_closeoutFailure`（scripts/lib/worktree-verification.mjs，聚合渲染所在）与 `i_swiftRangeVerdict`（scripts/lib/stack-support/swift/lintest-info.mjs，五类分类所在）两个入口反查全部测试调用方，共四组，逐组列出「测试文件、用例、是否受影响」：

| 测试文件 | 用例（方法） | 是否受影响 | 核查依据与动作 |
| --- | --- | --- | --- |
| scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs | SC-06（testMergebackReportsSwiftRunFailures） | 受影响（受益方） | 本单缺陷的直接检测者：修复后第一阶段（编译错误标记）与第二阶段（断言错误详情，此前被第一阶段失败遮住）都应转绿；其输入与断言与本单契约完全一致，**保留不修订**，随回归命令核验 |
| scripts/tests/ui/tasks/swift-closeout-bug-20261224-007.test.mjs | testConfirmShowsFullSwiftZeroMatchList | 不受影响 | 筛选零匹配组在本单契约下保持「分类计数 + 完整标识清单」形态、不附输出尾巴，完整标识在详情原因区仍只列一次；构建进度仍不报编译失败。全部断言继续成立，**保留** |
| scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs | SC-07 / SC-08 / SC-09 / 混合失败等 9 例 | 不受影响 | 断言全部为「存在」判定（分类词命中、标识包含、merged 数），编译失败组加受限输出尾巴与分类词形放宽不改变任何预期；其中 SC-08 与混合失败用例同时反证：分类放宽不得把纯构建进度或明确零匹配误报为编译失败。**保留** |
| scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs | 批量调用 4 例 | 不受影响 | 批量调用条目与补记结论走 `f_swiftFailureVerdict` 结构化结论（本就保留输出尾巴），不在本单改动面。**保留** |

无其他调用方（全仓检索 `i_closeoutFailure`、`i_swiftRangeVerdict`、`f_swiftCloseoutGroups` 的测试引用仅上述四组文件）。

### 执行命令

- 本单关联用例：`node --test scripts/tests/bin/tasks/swift-closeout-bug-20261225-003.test.mjs`
- 回归（修复后须全绿）：`node --test scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs scripts/tests/ui/tasks/swift-closeout-bug-20261224-007.test.mjs scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs`
- 静态检查：`npm run lint`

## 场景登记

- SCEN-01 真实词形编译失败（文件前缀 error:）被拒，原因分类「编译失败」且含编译错误输出标记（对应：EXPECT-01 SC-01）
- SCEN-02 断言失败被拒，原因含失败用例名与断言错误详情（对应：EXPECT-02 SC-02）
- SCEN-03 聚合摘要与筛选零匹配形态不回退：混合失败并列两类、零匹配完整标识只列一次、构建进度不误报编译失败（处置：UC-01）

## 未覆盖范围

- **UC-01 聚合摘要与筛选零匹配的不回退属性（EXPECT-03）不在本单新增登记。** 已有护栏用例守护该属性：`lintest-range-req-20261222-003.test.mjs` 的 `testMergebackClassifiesBuildFailure`（SC-08）与 `testMergebackListsMixedSwiftFailures`（编译失败并列零匹配、完整标识），`ui/tasks/swift-closeout-bug-20261224-007.test.mjs` 的 `testConfirmShowsFullSwiftZeroMatchList`（详情完整清单、标识只列一次、构建进度不误报）。护栏用例不登记、不写进条目用例。（结论：既有护栏当前全绿且已列回归命令核验，本单不重复登记；修复实现须保持其通过）

## 具体用例

### EXPECT-01 编译失败被拒：原因分类「编译失败」并保留编译错误输出

完整规格文字（与 README 预期行为 EXPECT-01 一致）：swift 逐方法编译失败导致合回被拒时（合回前验证或重试合回任一入口），拒绝原因应：① 显式给出「编译失败」分类——真实 swift 诊断的常见词形（如「文件路径:行:列: error: 描述」前缀，`error:` 不在行首）不得误归为「筛选零匹配」；② 在分类摘要之外保留原始错误输出的受限尾巴（长度沿既有输出尾巴口径裁剪），使 `ATB-SAMPLE-COMPILE-ERROR` 这类编译错误标记可直接从原因定位。合回被拒、条目工作区保留、可修复后经系统登记的重试入口重新合回，这些既有行为不变。

#### 正常流程

##### SC-01 真实词形编译失败：原因含「编译失败」分类与编译错误输出

- 对应预期行为：EXPECT-01（复现回归输入沿 README 复现步骤 SC-06 场景，词形换为真实 swiftc 诊断形态）。
- 前置数据：普通 SwiftPM 包（AlphaTests 目标含 testExample），条目登记该方法的 code-ref-swift 引用，条目上报进入待合回。
- 真实入口操作：`atb loop mergeback --by merger --json`，合回前验证发起 `swift test --filter AlphaTests.AlphaTests/testExample`，swift 命令边界装配为退出码 1、stdout 构建进度、stderr `/tmp/demo/Tests/AlphaTests/AlphaTests.swift:5:9: error: cannot build module "DemoSwift" (ATB-SAMPLE-COMPILE-ERROR)`（文件前缀词形 + 样例标记，噪声在前）。
- 预期：① 合回被拒（merged 为 0、failed 为 1）；② 失败原因匹配「编译失败」——当前该词形不满足行首 `error:` 判定被归入「筛选零匹配」，断言红灯；③ 失败原因匹配 `ATB-SAMPLE-COMPILE-ERROR`——当前聚合摘要不含任何原始输出，断言红灯。独立观测：CLI 回执 `results[0].reason`（命令账本佐证筛选确已发起）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-closeout-bug-20261225-003.test.mjs",
  "method": "testCompileFailureReasonClassifiesAndKeepsOutput"
}
```

### EXPECT-02 断言失败被拒：原因保留失败用例名与断言错误详情

完整规格文字（与 README 预期行为 EXPECT-02 一致）：swift 逐方法断言失败导致合回被拒时，拒绝原因除分类与标识清单外应保留原始输出的受限尾巴，使失败用例名与断言错误详情（如 `ATB-SAMPLE-ASSERT-FAIL`）可直接定位（REQ-20261215-002 SPEC-02-3 与 SC-06 重试阶段的既有契约）。验收：断言失败条目（✘ 执行记录 + 断言错误输出）的合回失败原因同时含登记方法名与断言错误输出标记。

#### 异常流程

##### SC-02 断言失败：原因含登记用例名与断言错误详情

- 对应预期行为：EXPECT-02（断言失败属编译失败不可用时的失败形态，按异常流程分组）。
- 前置数据：同 SC-01 装配与登记。
- 真实入口操作：`atb loop mergeback --by merger --json`，swift 命令边界装配为退出码 1、stdout `✘ Test testExample recorded an issue` + 缩进断言详情 `ATB-SAMPLE-ASSERT-FAIL: Expectation failed` + `✘ Test run with 1 test failed`（swift testing 真实失败形态）。
- 预期：① 合回被拒（基线）；② 失败原因含登记用例名 testExample（聚合标识清单承载，当前已满足，作为先基线断言）；③ 失败原因含断言错误详情 `ATB-SAMPLE-ASSERT-FAIL`——当前聚合形态丢失原始输出（SC-06 重试阶段同一缺口，此前被第一阶段失败遮住），断言红灯。独立观测：CLI 回执 `results[0].reason`。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-closeout-bug-20261225-003.test.mjs",
  "method": "testAssertionFailureReasonKeepsErrorDetail"
}
```

### EXPECT-03 聚合摘要与筛选零匹配形态不得回退

完整规格文字（与 README 预期行为 EXPECT-03 一致）：修复不得为找回输出尾巴而破坏 BUG-20261224-007 已登记的行为：① 编译失败与筛选零匹配同轮发生时，拒绝原因仍并列列出两个分类并完整列出零匹配标识清单，首条编译失败不遮住后续零匹配；② 筛选零匹配组保持「分类计数 + 完整标识清单」形态，完整标识在待人工确认详情的原因区只列一次，构建进度或零用例汇总不得被误报为「编译失败」（旧插件输出的明确零匹配文本仍优先按零匹配归类）。

豁免专用用例：不回退属性由既有护栏用例守护（lintest-range-req-20261222-003.test.mjs 的 SC-08 与混合失败用例、ui/tasks/swift-closeout-bug-20261224-007.test.mjs 的详情清单用例，当前全绿），护栏用例不登记、不写进条目用例，随回归命令核验（见未覆盖范围 UC-01）。
