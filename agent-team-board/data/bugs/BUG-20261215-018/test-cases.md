# 测试用例 — BUG-20261215-018

## 用例统计

总数：登记红灯用例 5 个（SC-01～SC-05，均为本单新行为的有效断言红灯，修复前已逐例验证失败，失败原因见「执行与结果」）；开发阶段新增用例 1 个（SC-06，覆盖 EXPECT-02 枚举空分支——文件里没有测试方法时不执行命令，写出即绿、不属红灯）；另有受影响既有用例 1 个（修订，不登记红灯）与不受影响既有用例若干（核查依据见「用例影响」）；「运行全部」范围不变一项按豁免口径由既有护栏覆盖（见 EXPECT-06）。

| 预期行为（编号） | 用例 | 文件 / 方法 |
| --- | --- | --- |
| EXPECT-01 Swift 用例卡单跑 | SC-01 | scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftCardSingleRunExecutesLiteralFilter |
| EXPECT-02 整文件运行全部测试方法 | SC-03 / SC-06 | scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftWholeFileRunsAllMethods、testSwiftWholeFileNoMethodsExecutesNothing |
| EXPECT-03 零匹配不假通过 | SC-02 | scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftSingleRunZeroMatchFails |
| EXPECT-04 失败反馈可定位 | SC-04 | scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftWholeFilePartialFailureLocatable |
| EXPECT-05 引用定位错误不执行命令 | SC-05 | scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftRunUnknownMethodExecutesNothing |
| EXPECT-06 「运行全部」范围不变 | 豁免专用用例：既有护栏 SC-CASES-TAB-04（scripts/tests/ui/requirements/req-detail-testcase.test.mjs / testRunAllStateMachineAndPerCardResults）已断言运行全部恰好只对 JS 卡发起运行请求、Swift 卡不发起；本单保持其通过，不重复登记 |

测试文件与入口：scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs（ui/requirements 分区）——真实页面 + 生产前后端（lite 链：lite-board 装配 `atb serve`，页面走真实浏览器；SC-02 / SC-05 直调页面同一接口 `/api/testing/case-run`）；内存卷播种最小 SwiftPM 包（Package.swift 声明单一测试目标 ATBSwiftLintTests、path Tests），swift 命令在外部命令边界（lite-cmd-mgr 用户命令）装配输出与退出码，命令账本（argv、cwd）作运行装配的独立观测面，不依赖返回值自证；目标名推导走真实 `i_swiftTestTargetOf`（读真实 Package.swift 夹具）。

用例影响（既有用例反查与修订，按被改入口全仓检索）：

- 被改入口 1：`i_runCase` 的 `.swift` 分支（scripts/lib/case-run.mjs，本单新增运行装配）。反查调用方：仅 case-routes.mjs 的 `/api/testing/case-run` 一处；页面侧「运行全部」与单跑共用该接口。涉及测试文件：test-runner-selection-req-20261203-001.test.mjs（SC-TR-01～SC-TR-11）——全部针对 `.py` 与 JS 分支，`.swift` 拒绝行为无任何用例断言（全仓检索「暂不支持」「不支持单用例」「Swift 用例运行」仅命中实现注释），不受影响。
- 被改入口 2：case-ref.js 的「运行」按钮渲染条件（Swift 卡补上单跑入口）。反查命中 req-detail-testcase.test.mjs，受影响用例修订如下：

| 用例编号与名称 | 实际文件/方法 | 对应预期变化 | 受影响断言 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染 | scripts/tests/ui/requirements/req-detail-testcase.test.mjs / testCasesTabRendersMarkdownAndRefCards | EXPECT-01：Swift 卡从「无运行按钮」变为「有运行按钮」 | `.coderef .cr-run` 总数 2→3；Swift 卡（第 4 卡）`.cr-run` 0→1；夹具小节标题「仅展示源码」→「Java 仅展示源码，Swift 可运行」 | 修订（规格变化：Swift 卡补上单跑入口，Java 卡行为不变）；修订后该用例在实现完成前为红灯，随本单实现转绿 | node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs |
| SC-CASES-TAB-04 运行全部状态机与逐卡结果归属 | 同文件 / testRunAllStateMachineAndPerCardResults | EXPECT-06：运行全部仍只运行 JS 卡 | 无需改动（断言「恰好两次 node 命令、case-run 请求恰 2 次、Java/Swift 块不发起运行请求」在 EXPECT-06 口径下继续成立） | 保留（核查依据：运行全部范围按规格显式保持 JS-only，本单不动；该用例即本项规格的护栏） | 同上 |

- 其余既有用例（worktree-drawer-req-20261125-005 的 SC-43、deep-link-removed-bug-20261211-003 等）仅用 JS 卡验证运行状态机，不涉及 Swift 卡渲染与 `.swift` 分支，不受影响。

执行与结果（分析口径）：

- lint：`npm run lint`（0 错误 0 警告，已执行）。
- 本单关联用例：`node --test scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs`——当前 5 红 0 绿，均为有效断言红灯（ERR_ASSERTION，退出码 1）：SC-01「Swift 卡源码解析成功后应出现「运行」按钮」实际 0 !== 1；SC-02「Swift 用例应可运行」实际 400「此脚本不支持单用例运行：Swift 用例需通过 xcodebuild / swift test 运行」；SC-03 / SC-04「整文件运行应完成」实际 400「Swift 用例运行需要 Xcode 工程 scheme / destination 或 SwiftPM 包，暂不支持从此入口执行」；SC-05「错误应指向方法定位失败」实际为「不支持单用例」拒绝文案。红灯即开发输入，实现后应全部转绿。
- 受影响既有用例：`node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs`——当前 9 绿 1 红：唯一红灯为修订后的 SC-CASES-TAB-01（Swift 卡运行按钮待实现），SC-CASES-TAB-04（运行全部范围护栏）保持绿灯。
- 工作区装配说明：本工作区内无本地 node_modules，验证前按既有工作区形态把主仓 node_modules 软链到工作区根（`ln -s /Users/adichou/Documents/src/agent-team-board/node_modules <工作区根>/node_modules`），使 litenvi 模拟 npm 的依赖准备检查第一步命中（与 BUG-20261215-017 分析轮同一做法）；页面壳静态资源走真实盘排除根，业务数据全落内存卷。

开发轮执行与结果（实现完成后收口前实测，2026-12-16）：

- lint：`npm run lint`（eslint . --max-warnings 0，退出码 0，0 错误 0 警告）。
- 本单关联用例：`node --test scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs`——6 绿 0 红（SC-01～SC-05 红灯全部转绿，开发新增 SC-06 绿）。
- 受影响既有用例：`node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs`——10 绿 0 红（修订后的 SC-CASES-TAB-01 转绿，护栏 SC-CASES-TAB-04 保持绿）；i18n 词典装配 `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs`——4 绿 0 红（新增词条「文件中未发现测试方法」中英文同步）。
- 新增界面用例稳定性复核（SC-06）：单跑循环 10 次全部通过（0 失败）；与相邻同族文件并行跑一次（本单用例文件 + req-detail-testcase 同轮 `node --test`）16/16 全部通过。

## 未覆盖范围

- UC-01 真实 swift 工具链的实际执行结果：自动化用例经 litenvi 外部命令边界装配 swift 的输出与退出码，不声称真实执行了 swift test；命令形态（`swift test --filter 目标.方法`、项目根执行）与合回验证完全同源（swift-cases.mjs 同一装配），字面量匹配本身是 Swift 工具链行为、非本单代码行为（结论：不处理——复用已由 REQ-20261215-002 / BUG-20261215-015 验证过的装配，无新增推导逻辑）。
- UC-02 「运行全部」纳入 Swift 卡（批量串行跑 swift test）：本单规格显式保持运行全部 JS-only（EXPECT-06），避免一次点按发起多条可能很慢的 swift test；后续如需批量 Swift 运行另立单（结论：不处理）。

## 具体用例

### EXPECT-01 Swift 用例卡支持单用例运行

Swift 用例卡支持单用例运行： 前置为 `code-ref-swift` 引用块能解析到文件与方法；操作为点 Swift 卡片的「运行」按钮；预期为出现「运行中…」运行中态（按钮禁用防重复），随后按真实结果显示绿勾或失败反馈，后台真实执行 `swift test --filter <目标>.<方法>`（执行目录为项目根，实参为「目标.方法」字面量，目标名沿既有推导：Package.swift 声明 → testing.swiftTargets → testing.testDirs → Tests/ 缺省约定，推导不出退化为仅方法名）。

#### 正常流程

##### SC-01 Swift 卡单跑按字面量实参真实运行并通过

- 对应预期：EXPECT-01（页面入口，真实卡片与真实路由）。
- 前置数据：内存卷 Package.swift 声明测试目标 ATBSwiftLintTests（path Tests）、Tests/ExampleTests.swift 含 testSave / testDelete；条目 test-cases.md 登记该文件的 testSave；swift 命令装配为 testSave 通过（✔ 记录 + 退出码 0）。
- 真实入口操作：打开条目「测试用例」页签，Swift 卡点「运行」。
- 预期：Swift 卡出现「运行」按钮；点击后卡片显示绿勾、按钮恢复可再次运行；swift 账本恰一次调用，argv 为 `['test', '--filter', 'ATBSwiftLintTests.testSave']`，cwd 为项目根。
- 独立观测：swift 命令账本（argv、cwd），不依赖返回值自证。
- 实际文件/方法：scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftCardSingleRunExecutesLiteralFilter

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs",
  "method": "testSwiftCardSingleRunExecutesLiteralFilter"
}
```

### EXPECT-02 「运行整个文件」运行该文件全部测试方法

「运行整个文件」运行该文件全部测试方法： 前置为 Swift 测试文件里声明了多个测试方法（方法名 test 前缀或紧邻 @Test 属性，与登记检查同一识别口径）；操作为点 Swift 卡片的「运行整个文件」；预期为不再报「暂不支持」，按文件枚举全部测试方法、每个方法一条 `swift test --filter`（与合回验证同形态），全部方法真实执行且通过才判通过；枚举不到测试方法时不执行命令、不判通过，返回明确提示。

#### 正常流程

##### SC-03 整文件运行枚举文件内全部测试方法并通过

- 对应预期：EXPECT-02（页面入口）。
- 前置数据：ExampleTests.swift 含 testSave / testDelete 两个测试方法；两个方法的过滤实参均装配为通过（✔ + 退出码 0）。
- 真实入口操作：Swift 卡点「运行整个文件」，捕获同一请求的响应。
- 预期：运行完成且 `passed` 为 true；卡片显示绿勾；swift 账本恰两次调用，两条 `--filter` 实参分别携带 `ATBSwiftLintTests.testSave` 与 `ATBSwiftLintTests.testDelete` 字面量，cwd 均为项目根。
- 独立观测：HTTP 响应（状态与 passed）+ swift 命令账本（argv、cwd）互相印证。
- 实际文件/方法：scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftWholeFileRunsAllMethods

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs",
  "method": "testSwiftWholeFileRunsAllMethods"
}
```

##### SC-06 整文件枚举不到测试方法不执行命令（开发阶段新增）

- 对应预期：EXPECT-02（枚举空分支；开发阶段新增用例，写出即绿，不属登记红灯）。
- 前置数据：ExampleTests.swift 只含非测试辅助方法 save() / remove()（无 test 前缀、无紧邻 @Test 属性，与登记检查同一识别口径）。
- 真实入口操作：POST /api/testing/case-run 整文件运行该文件（页面「运行整个文件」同一接口）。
- 预期：状态 400 且错误匹配「文件中未发现测试方法」（提示经 i18n 词典现译）；swift 账本为零条调用，不判通过。
- 独立观测：HTTP 响应 + swift 命令账本（零调用）。
- 实际文件/方法：scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftWholeFileNoMethodsExecutesNothing

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs",
  "method": "testSwiftWholeFileNoMethodsExecutesNothing"
}
```

### EXPECT-03 据实判定：零匹配不假通过

据实判定：零匹配不假通过： 前置为 swift 命令装配为退出码 0 但输出没有该方法的 ✔/✘ 执行记录（如实参拼错、目标推导错）；操作为单用例运行；预期为判失败（`passed: false`），不按退出码放行，与合回验证零匹配口径一致。

#### 异常流程

##### SC-02 零匹配退出码 0 不假通过

- 对应预期：EXPECT-03（页面「运行」同一接口）。
- 前置数据：swift 装配为退出码 0、输出仅 `Test run finished`（无方法执行记录）。
- 真实入口操作：POST /api/testing/case-run 单跑 testSave。
- 预期：接口完成运行（状态 200）但 `passed` 为 false、`exitCode` 0 如实回传、命令携带 `--filter ATBSwiftLintTests.testSave` 字面量；swift 账本恰一次调用。
- 独立观测：HTTP 响应 + swift 命令账本。
- 实际文件/方法：scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftSingleRunZeroMatchFails

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs",
  "method": "testSwiftSingleRunZeroMatchFails"
}
```

### EXPECT-04 失败反馈可定位

失败反馈可定位： 前置为整文件运行中任一方法失败；操作为点「运行整个文件」后打开「错误详情」；预期为整体判失败、卡片不出现绿勾，弹层能看到运行的 swift test 命令与输出（含失败方法名），能照着找到是哪个方法、哪条命令出了问题。

#### 异常流程

##### SC-04 整文件部分失败判失败且错误详情可定位

- 对应预期：EXPECT-04（页面入口）。
- 前置数据：testSave 装配为通过（✔ + 退出码 0）、testDelete 装配为失败（✘ + 退出码 1）。
- 真实入口操作：Swift 卡点「运行整个文件」，打开「错误详情」弹层。
- 预期：运行完成但 `passed` 为 false；卡片不出现绿勾、出现「错误详情」入口；弹层包含失败方法名 testDelete 与 swift test 命令。
- 独立观测：HTTP 响应 + 弹层实际渲染文本。
- 实际文件/方法：scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftWholeFilePartialFailureLocatable

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs",
  "method": "testSwiftWholeFilePartialFailureLocatable"
}
```

### EXPECT-05 引用定位错误不执行命令

引用定位错误不执行命令： 前置为引用块登记的方法在文件里不存在；操作为单用例运行；预期为按既有引用解析错误口径返回（「未找到方法：<方法名>」），不发起任何 swift 命令。

#### 异常流程

##### SC-05 方法定位失败不执行命令

- 对应预期：EXPECT-05（页面「运行」同一接口）。
- 前置数据：同 SC-01 的项目与文件，方法为不存在的 testGhost。
- 真实入口操作：POST /api/testing/case-run 单跑 testGhost。
- 预期：状态 400 且错误匹配「未找到方法」；swift 账本为零条调用。
- 独立观测：HTTP 响应 + swift 命令账本（零调用）。
- 实际文件/方法：scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs / testSwiftRunUnknownMethodExecutesNothing

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs",
  "method": "testSwiftRunUnknownMethodExecutesNothing"
}
```

### EXPECT-06 「运行全部」范围保持不变

豁免专用用例：页签头部「运行全部」仍只运行可运行 JS 卡、Swift 卡不参与，本单不改这一行为；既有护栏用例 SC-CASES-TAB-04（req-detail-testcase.test.mjs / testRunAllStateMachineAndPerCardResults）已断言运行全部恰好只对 JS 卡发起运行请求、Java/Swift 块不发起，修订后保持绿灯即为验收，不重复登记。
