# 测试用例 — BUG-20261217-019

## 用例统计

登记 3 条新增红灯用例。复用项目的 litenvi 看板装配与内存 Git，通过真实「代码检视」入口检查逐笔报告。既有 BUG-20261202-005 的 SC-BUG-005-04 使用无有效声明的项目，继续验证缺省目录分类，无需修订。既有 Swift 默认目录报告用例的断言保持有效。提交分组、确认复验和工作区归组未在本文件直接覆盖。

### 用例影响（2026-12-19 第 1 次交回分析的裁决）

开发实现后，REQ-20261203-001 的既有已确认回归用例 SC-TR-10 转红：它按旧口径假设「任务设置只声明 `Tests/AppTests` 时，`scripts/tests` 下 JS 涉及文件仍运行」。本单已确认设计（README SPEC-01/03、design.md 已确认节）是人工在这之后对同一点的明确拍板——「显式声明存在时旧缺省目录只在被声明时计入，`scripts/tests` 只作两处都解析不到时的最后缺省」。后确认的口径覆盖旧口径，且本单要修的报告漏报正源于写死目录优先；因此**修订 SC-TR-10 匹配新解析口径，本单设计不变**。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-TR-10 混合涉及文件只运行 JS 组且 .py 进跳过清单（REQ-20261203-001 回归用例） | `scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` · `test_SC_TR_10_混合涉及文件只运行_JS_组且_py_进跳过清单` | 对应 REQ-20261203-001 SPEC-02 分组选择；本单 SPEC-01/03 改变测试目录解析口径 | 输入：任务设置 `testDirs` 由 `['Tests/AppTests']` 改为 `['Tests/AppTests', 'scripts/tests/ui']`（JS 涉及目录改为显式声明）；预期断言全部不变（node 组恰一次、只收 JS 文件、.py 进跳过清单、python3 零调用） | 修改：旧场景隐含依赖「缺省目录恒计入」，与新口径冲突；把 .mjs 所在目录一并显式声明后，「混合涉及文件只运行 JS 组」的分组回归意图完整保留。文件头与用例注释已记录修订依据 | `node --test scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` |

其余消费面核查（依据：反查改动入口 `i_isTestPath` / 原 `i_declaredTestDirs` / 新 `i_resolveTestDirs` 的全部测试调用痕迹）：直接引用测试目录口径的 7 个测试文件（含 SC-TR-02、SC-TR-03 与本单 3 例）修订后全部通过；未声明任何目录的既有用例沿「两处都解析不到回落 `scripts/tests`」缺省口径，与改前一致；其余 `testDir` 命中仅为方法名子串，无其他用例种子声明。修订后全仓 `npm run lint` 0 错 0 警。

执行 `node --test scripts/tests/ui/requirements/dev-changes-test-dirs-bug-20261217-019.test.mjs`。

### SPEC-01 合并 Node 项目与任务设置目录

**SPEC-01 合并 Node 项目与任务设置目录**：从根目录 ESLint 配置中的 atb-eslint-plugin `createConfig` 读取 `testDir`，与任务设置的 `testing.testDirs` 取并集。报告逐笔将这些目录内的文件列入测试用例变更，点击提交可查看文件明细。显式目录存在时，旧默认目录只在被声明时计入。

##### SC-01 两处声明合并

在项目配置目录、任务设置目录和历史默认目录各提交一个文件。报告应只列声明目录中的两项，弹层可打开该测试提交。实测只列默认目录。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-test-dirs-bug-20261217-019.test.mjs","method":"testCombinedDeclaredDirs"}
```

### SPEC-02 识别 SwiftPM 测试目录

**SPEC-02 识别 SwiftPM 测试目录**：从 `Package.swift` 读取每个 `testTarget` 的 `path`，未写 `path` 时采用 `Tests/<target名>`。报告分类使用这些目录，兼容任务设置追加的目录。

##### SC-02 自定义与缺省 Swift 目标

给两个 Swift 测试目标各提交一个文件。两项均应进入测试分类。实测仅识别默认路径的文件。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-test-dirs-bug-20261217-019.test.mjs","method":"testSwiftTargetDirs"}
```

### SPEC-03 采用可用声明或缺省值

**SPEC-03 采用可用声明或缺省值**：项目配置中没有可读取的测试目录声明时，按任务设置分类。项目配置和任务设置均未提供可用目录时，按 `scripts/tests/` 分类。

##### SC-03 只使用任务设置

项目配置不声明目录、任务设置声明 qa 时，提交 qa 和默认目录中的测试文件。预期仅 qa 文件进入报告。实测仍只列默认目录。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-test-dirs-bug-20261217-019.test.mjs","method":"testSettingsOnlyDir"}
```
