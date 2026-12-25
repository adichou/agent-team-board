# BUG-20261225-010 Swift 用例断言失败被误报为「编译失败（未进入用例执行）」

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T06:28:24.124Z

## 问题现象

litenvi-swift 项目 BUG-20261224-001 合回前验证失败，看板与 loop check 显示的原因是「编译失败（索引/构建阶段失败（未进入用例执行）；命令 swift package --disable-sandbox atb-lintest --filter LiteUITests.LiteFolderPickerTests/testLaunchFolderSelectionPathsRestoresOriginalPicker 退出码 1）：Building for debug」。

实际并不是编译失败：索引（macos、ios 两项）和构建都通过（Build complete），随后用例确实执行了，失败在断言上——「筛选用例 …testLaunchFolderSelectionPathsRestoresOriginalPicker：failed（任务 ios）失败（assertion）：Caught error: .deliveryTimedOut(LiteUI.ViewEndpointID(rawValue: "liteui-tests.ios-folder-picker"))」。

**已复现事实**（本单核实，非推测）：

1. 误报现场的完整命令输出留痕在 litenvi-swift 仓（只读）：`agent-team-board/runtime/commits/verification/BUG-20261224-001/1798160356736-cc978efb/0045.json`。该次执行的 stdout 里用例执行记录只有插件终端摘要（digestLines）形态——「筛选用例 <请求标识> → <规范标识>：failed（任务 ios，引擎 swiftpm，框架 swift-testing，显示名 iOS 启动参数临时覆盖选盘序列）」加一行缩进的「失败（assertion）：Caught error: .deliveryTimedOut(…)」，没有 swift-testing 原生的 ✔/✘ 逐用例行（iOS 任务经 xcodebuild 跑，逐用例结果从结果包取证，不向终端回显原生 ✔/✘ 行）。stderr 是正常构建进度（Building for debugging…、Build complete!）加「error: 测试任务 ios：xcodebuild test-without-building 执行失败（65）。…」与「筛选用例整体定性 assertion-failure，运行未通过…」汇总。
2. 误报机制（读本仓代码并按现场输出核对，`scripts/lib/stack-support/swift/lintest-info.mjs`）：`i_swiftRangeExecuted` 只认「✔/✘ + 方法名」原生存在与「✔/✘ Test "展示名" passed|failed」汇总行两种形态，摘要行「筛选用例 …：failed」认不出 → 请求方法被判「无执行记录」；随后 `i_swiftRangeVerdict` 的编译失败分支只看输出里是否同时出现 error:/warning: 词形与 build 类词形（BUG-20261225-003 放宽后不限行首）——现场 stderr 两者都有（error: 测试任务… + Building/xcodebuild），于是已执行且断言失败的用例被归为「编译失败（索引/构建阶段失败（未进入用例执行））」。输出里明明写着「筛选用例定性：assertion-failure」，结论却说编译失败。
3. 排查被误导的后果：调度与人工先按「编译失败」去查索引/构建，实际根因是停放工作区落后于 dev、缺少 REQ-20261215-002 测试提交 3387646 的夹具修复，把 dev 合进工作区即可解除——方向性误导浪费了一轮排查。
4. **同一识别缺口还有第二个用户可见面**：条目测试卡单方法运行（`/api/testing/case-run`）的通过判定同样经 `i_swiftRangeExecuted` 核对执行记录——摘要行形态的**通过**输出（退出码 0）会被「零匹配不假通过」误判为失败。与误报编译失败同根（认不出摘要行），修复须落在共享识别上（见预期行为 EXPECT-02）。
5. 部署面：当前发布版 ATB 2.0.2（`/usr/local/lib/node_modules/agent-team-board`，litenvi-swift 看板实际使用）同样没有摘要行识别，误报在部署版即会发生；本仓 dev 代码同一缺口仍在。

## 复现步骤

1. 准备环境：atb-swift-lint 已接入（V2）的 Swift 项目，测试经 iOS 任务（xcodebuild）执行——插件范围执行的 stdout 只有「筛选用例 …」摘要行形态的逐用例记录，无 ✔/✘ 逐条行。
2. 让一条登记用例真实执行且断言失败（如 BUG-20261224-001 的 `.deliveryTimedOut`），走合回流程：`atb loop mergeback`。
3. 看合回失败原因：现状显示「编译失败 1 条（索引/构建阶段失败（未进入用例执行））」，而输出里「筛选用例定性：assertion-failure」「失败（assertion）：Caught error: …」表明用例已执行且断言失败。
4. 只读对照既有现场（无需构造）：`/Users/adichou/Documents/src/litenvi-swift/agent-team-board/runtime/commits/verification/BUG-20261224-001/1798160356736-cc978efb/0045.json`（完整 stdout/stderr）与 `…/runtime/dispatch/runs/run-20261225-008/run.json`（`autoCommit.reason` / `errorFull` 的误报原文）。
5. 本仓代码级复现（红灯用例，见 test-cases.md）：

   ```bash
   node --test scripts/tests/bin/tasks/swift-digest-verdict-bug-20261225-010.test.mjs
   node --test scripts/tests/ui/requirements/swift-digest-card-run-bug-20261225-010.test.mjs
   ```

   当前各报 1 例断言失败：前者失败信息即「失败原因应分类断言失败：合回前验证失败：编译失败 1 条（索引/构建阶段失败（未进入用例执行））：LiteUITests.LiteFolderPickerTests/testLaunchFolderSelectionPathsRestoresOriginalPicker…」；后者失败信息为通过输出被判 `passed:false`。

## 预期行为

正常流程在前，不回退约束在后。分类只认「用例执行记录」这个事实：有记录且失败 → 断言失败；真停在索引/构建阶段、没有任何用例执行记录 → 才报编译失败。

- **EXPECT-01 已执行且断言失败：结论分类「断言失败」并带用例名与断言信息。** 插件范围执行输出里的「筛选用例 <请求标识> → …：failed（任务 …，显示名 …）」摘要行及随后缩进的「失败（assertion）：<断言信息>」行构成该用例的执行记录与失败证据；当请求的用例有这样的记录时（无论输出里有没有 ✔/✘ 逐条行），失败结论应分类「断言失败」，结论要点名该用例，并带上断言信息（如 `Caught error: .deliveryTimedOut(…)`），使排查可直接定位到断言本身。不得因 stderr 同时出现构建进度与「error: 测试任务 …」汇总行而归为「编译失败（索引/构建阶段失败（未进入用例执行））」。合回被拒、条目工作区保留等既有行为不变（用例失败本来就应阻断合回，本单只纠正原因分类）。验收：SC-01 场景（BUG-20261224-001 现场输出形状，合回入口）下失败原因同时含「断言失败」、登记用例名与 `deliveryTimedOut` 断言信息，且不含「编译失败」。
- **EXPECT-02 摘要行构成执行记录：通过单跑不得误报零匹配。** 「筛选用例 …：passed（…）」摘要行同样构成该用例的执行记录。条目测试卡单方法运行（页面「运行」按钮同一接口 `/api/testing/case-run`）在退出码 0 且输出只有摘要行通过记录时，应判通过，不得按「零匹配不假通过」报失败。该判定经共享执行记录识别（`scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftRangeExecuted`）实现，修复落在共享识别上，使走同一函数的使用点一并受益：合回验证逐方法路径的零匹配拦截（`worktree-verification.mjs` `f_swiftZeroMatch`）、全量失败重跑的执行确认与注记（`batch.mjs`）、单跑通过判定（`case-run.mjs`）；`i_swiftRangeVerdict` 的断言分支与五类分类经 `i_swiftRangeExecuted` 复用同一识别（EXPECT-01 的载体）。验收：SC-02 场景（摘要行通过输出，退出码 0）下单跑返回 `passed: true`。
- **不回退（既有护栏守护，不另登记）：真编译失败仍报编译失败。** 输出确实没有用例执行记录（无摘要行、无 ✔/✘ 行）且停在索引/构建阶段（error:/warning: 诊断词形 + build 类词形）时，仍分类「编译失败」。由既有护栏用例守护：`scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs` SC-08（`testMergebackClassifiesBuildFailure`）与混合失败用例；插件能力缺失（SC-10）、汇总不能冒充执行证据（SC-07）两既有合同同样不得回退。

### 界面展示

不涉及界面改动。本单只改变失败原因文本的内容（分类与断言信息）与执行记录的认定口径，原因文本的展示渠道（CLI 回执、看板待人工确认详情原因区、test-report 验证记录、测试卡运行结果）与界面结构均不变；各渠道沿用现有加载、空、失败状态。
