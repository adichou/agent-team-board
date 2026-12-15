# 测试用例 — BUG-20261215-017

## 用例统计

总数：登记红灯用例 3 个（SC-01～SC-03，均为本单新行为的有效断言红灯）；另有护栏用例 1 个不登记（见「用例影响」）。

| 预期行为（规格编号） | 用例 | 文件 / 方法 |
| --- | --- | --- |
| EXPECT-01 | SC-01 | scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs / testRefineFilterUsesDeclaredTargetName |
| EXPECT-02 | SC-02 | scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs / testMergebackFilterUsesDeclaredTargetName |
| EXPECT-03 | SC-03 | scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs / testFilterDegradesToMethodNameOnly |

测试文件与入口：scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs（bin/tasks 分区）——模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done、loop next/claim/report/receipt/mergeback）；看板数据与项目文件落 lite 内存卷，Git 用真 Git；swift 在外部命令边界承接（装配输出与退出码，命令账本 argv 作过滤实参观测面）；Package.swift 夹具用真实 atb-swift-lint 的多行声明形态（design.md 引用的原文形状，含依赖嵌套 .product(name: "Yams")）。

用例影响（全部为新增，无既有用例修订）：

- 影响通道核对：目标名推导的唯一实现在 scripts/lib/swift-cases.mjs 的 f_manifestTestTargets，经 i_swiftTestTargetOf 被两处消费——分析核验（scripts/lib/refine-verification.mjs f_groupSwiftByTarget，对应 EXPECT-01 / SC-01 与 EXPECT-03 / SC-03）和合回前验证及合回后复验（scripts/lib/worktree-verification.mjs i_closeoutCases，对应 EXPECT-02 / SC-02）；全仓检索无其他使用点。任务设置 testing.swiftTargets / testDirs 声明通道仅在清单推导不出时生效，本单不改其行为（BUG-20261215-015 SC-02 既有用例覆盖，不受影响）。
- 既有用例反查（按被改入口反查调用它的测试文件）：全仓检索 Package.swift 夹具含 .testTarget 的测试，命中 swift-filter-bug-20261215-015.test.mjs（SC-01～SC-04）与 swift-stack-req-20261215-002.test.mjs；两者清单夹具均为单行声明（name 紧跟左括号），现实现与修复形态（`^\s*name:`）解析结果相同，不受影响；护栏用例覆盖「单行含嵌套 product」变体（见下）。
- 护栏用例（不登记红灯、不写引用块）：同文件「护栏 单行声明含嵌套 product 时仍取声明名」（testOneLineWithProductKeepsDeclaredName），修复前后均应为绿灯；Node 项目合回验证行为不变由既有 JS 合回用例回归覆盖。

执行与结果（分析口径）：

- lint：`npm run lint`（0 错误 0 警告，已执行）。
- 本单关联用例：`node --test scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs`——当前 3 红 1 绿：SC-01～SC-03 为有效断言红灯（实际过滤实参为 Yams.方法，ERR_ASSERTION，退出码 1），护栏用例绿灯；红灯为开发输入，修复后应全部转绿。
- 工作区装配说明：本工作区内无 node_modules，依赖按仓库布局由存放根共享链接提供；测试的 lite-fs 排除清单在工作区形态下额外排除存放根，使模拟 npm 的依赖准备检查沿父目录命中同一份依赖（见测试文件 f_EXCLUDES 注释）。

## 未覆盖范围

- UC-01 真实 swift 工具链的 --filter 字面量匹配行为：自动化用例经 litenvi 外部命令边界装配 swift 的输出与账本，不声称真实执行了 swift test；字面量匹配本身是 Swift 工具链行为，非本单代码行为（结论：不处理——真实工具链核对已在分析阶段人工执行并留痕（README 复现步骤 5），自动化以真实清单形态加命令边界覆盖同一推导行为，无需另立单）。

## 具体用例

### EXPECT-01 目标名取 target 自己的 name: 实参

目标名取 target 自己的 name: 实参（单行与多行声明一致，不取嵌套实参名）： 前置环境为含 .testTarget 多行声明、依赖嵌套 .product(name: "Yams", package: "Yams") 的 SwiftPM 包，登记文件位于声明 path 目录；操作为分析核验（refine done）登记该文件的 Swift 用例引用并执行 swift test --filter；预期结果为过滤实参恰为「ATBSwiftLintTests.方法」字面量，不出现「Yams.方法」等依赖名。

#### 正常流程

##### SC-01 多行声明的目标名取自己的 name 不取依赖 product 名

- 对应预期：EXPECT-01（分析核验路径，refine done）。
- 前置数据：多行声明且依赖嵌套 .product(name: "Yams", package: "Yams") 的 Package.swift；登记文件 Tests/Plugin/Rules/ATBLintestNoLitenviCleanupInTestTests.swift 含方法 tupleInjectionRequiresRevocation。
- 真实入口操作：模拟 Agent 执行 refine next → 写条目文档（code-ref-swift 引用）→ refine done；swift 命令在命令边界装配为红灯。
- 预期：refine done 核验成功；swift test --filter 的实参恰为 ATBSwiftLintTests.tupleInjectionRequiresRevocation，不出现 Yams. 开头的实参。
- 独立观测：swift 命令账本 argv（--filter 实参逐条提取），不依赖返回值自证。
- 实际文件/方法：scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs / testRefineFilterUsesDeclaredTargetName

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs",
  "method": "testRefineFilterUsesDeclaredTargetName"
}
```

### EXPECT-02 合回前验证与合回后复验同一目标名口径

合回前验证与合回后复验同一目标名口径： 前置环境同 EXPECT-01，同一测试 target 下登记多个方法；操作为开发上报触发的合回前验证（report）与 loop mergeback 合回后复验；预期结果为每个登记方法的过滤实参均恰为「声明目标名.方法」，不合并成一条实参、不携带依赖名。

#### 正常流程

##### SC-02 合回路径目标名同样取声明名

- 对应预期：EXPECT-02（合回前验证 + 合回后复验，i_closeoutCases）。
- 前置数据：同 EXPECT-01 的多行声明清单；同一 target 下两个登记文件（Tests/Plugin/Rules/ 与 Tests/Config/）各含一个登记方法。
- 真实入口操作：模拟 Agent 执行 loop next → claim → report → run receipt → loop mergeback；swift 命令装配为通过（✔ 记录含方法名、退出码 0）。
- 预期：合回成功；两个登记方法的过滤实参在合回前后两阶段均恰为 ATBSwiftLintTests.tupleInjectionRequiresRevocation 与 ATBSwiftLintTests.testConfigLoads，不出现 Yams. 开头的实参，也没有一条实参同时携带两个方法。
- 独立观测：swift 命令账本 argv（合回前后全部 --filter 实参）。
- 实际文件/方法：scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs / testMergebackFilterUsesDeclaredTargetName

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs",
  "method": "testMergebackFilterUsesDeclaredTargetName"
}
```

### EXPECT-03 解析不出 name: 实参时不猜

解析不出 name: 实参时不猜、按既有口径退化： 前置环境为测试 target 声明省略 name: 标签等解析不出名字的形态、任务设置未声明 testing 分区；操作为登记该包 Swift 用例引用并执行分析核验；预期结果为不把依赖嵌套 name 当作目标名，沿「swiftTargets 声明 → testDirs 声明 → Tests/ 缺省约定 → 按文件分组」推导，推导不出时过滤实参退化为仅方法名。

#### 正常流程

##### SC-03 解析不出名字时退化为仅方法名不返回依赖名

- 对应预期：EXPECT-03（分析核验路径的退化口径）。
- 前置数据：首实参省略 name: 标签的多行声明（Swift 允许的合法写法），依赖嵌套 .product(name: "Yams")；登记文件 Tests/SampleTests.swift 直接位于 Tests/ 根（SwiftPM 缺省约定推导不出目标），任务设置无 testing 分区。
- 真实入口操作：模拟 Agent 执行 refine next → 写条目文档（code-ref-swift 引用）→ refine done；swift 命令装配为红灯。
- 预期：refine done 核验成功；过滤实参恰为仅方法名 tupleInjectionRequiresRevocation（无目标名前缀），不出现含 Yams 的实参。
- 独立观测：swift 命令账本 argv（--filter 实参逐条提取，整串相等比较）。
- 实际文件/方法：scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs / testFilterDegradesToMethodNameOnly

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs",
  "method": "testFilterDegradesToMethodNameOnly"
}
```
