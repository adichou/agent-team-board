# 测试用例 — BUG-20261124-001

## 用例统计

本轮新增 6 个真实页面黑盒用例，分别验证开发基线、未改用例、用例总数与基线缺失；不包含占位断言。分析交付登记的均为新行为红灯用例，测试文件为 `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs`。统计范围是本条目的关联用例，非全项目。

| 预期行为 | 用例 | 数量 | 方法 |
| --- | --- | --- | --- |
| EXPECT-01 开发基线与净变化 | SC-01、SC-02、SC-05、SC-06 | 4 | testAnalysisFileModified、testAnalysisFileUnchanged、testAddedRemovedCases、testRestoredCases |
| EXPECT-02 总数与开发变更并列 | SC-03 | 1 | testTotalCasesShown |
| EXPECT-03 无基线如实提示 | SC-04 | 1 | testMissingBaselineNotice |

影响检查：已阅读 `scripts/tests/ui/requirements/item-report.test.mjs` 的 `testItemReportGeneration`（SC-ITEM-REPORT-01）。它以历史提交验证文件状态计数、两栏差异与覆盖率等既有行为，并未构造开发开始快照。本轮保留该用例及其文件计数断言，在新文件补充本 Bug 的开发基线与用例计数，不把文件计数偷换成用例计数。页面新统计可追加到既有行，不要求删除文件计数或改变弹层布局。无既有断言需要放宽。

入口：复用 `i_openReqBoard → i_openBoard`，实际执行 `scripts/atb.mjs serve` 并浏览首页 `/`；虚拟 Agent 执行真实 CLI claim/report 建立开发前后时点，业务数据、Git 落在 litenvi 内存卷，文件/进程/网络门面由既有夹具显式 mock 并收尾。只在外部 Node 测试命令边界提供原始 TAP，不替换报告生成业务。已有 `litenvi-node` 目录依赖复用，无新增依赖。

执行命令：`node --test scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs`；静态扫描 `npm run lint`。实际结果见 design.md 的本轮分析交接；预期红灯是检视结果不符合以下独立断言，不是装配失败。

## 具体用例

### EXPECT-01 开发开始基线与真实净变化

#### 正常流程

##### SC-01 分析阶段未跟踪测试文件开发后修改归修改

前置：分析阶段创建 2 个用例，文件尚未提交；从 CLI 认领保存开发快照。输入：仅修改其中 1 个用例的断言，report 收口后从基本信息点击代码检视。预期：该测试文件落盘报告归修改，新增用例标题为空，分析用例不重新计为新增；未改的另一用例仍在文件中。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs","method":"testAnalysisFileModified"}
```

##### SC-02 分析阶段文件开发未改不计开发净变化

前置：未跟踪分析测试包含 2 个用例，认领后仅修改生产文件。预期：代码检视报告不得将该测试文件列为开发新增/修改/删除，文件仍存在且两条用例保留；报告重复读取无额外业务写入。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs","method":"testAnalysisFileUnchanged"}
```

##### SC-05 开发增删用例计入净变化且删除不计总数

前置：分析阶段有甲、乙两个用例。开发删除乙，新增丙。预期：新增明细仅丙、删除明细仅乙，甲不重复算新增；总数为 2，删除的乙不再计入完成后总数。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs","method":"testAddedRemovedCases"}
```

##### SC-06 开发改后还原不计净变化

前置：分析阶段文件包含甲、乙；开发先修改甲断言，随后恢复原文。预期：报告测试变更列表为空，文件原文完整保留，不因开发中途曾修改而计入净变化。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs","method":"testRestoredCases"}
```

### EXPECT-02 用例总数与开发变更同时可见

#### 正常流程

##### SC-03 关联范围总用例包含开发未改用例

前置：分析阶段关联 2 个用例。开发修改 1 个用例，另 1 个保持不变。预期：测试用例变更所在行显示“用例总数 2”，并显示“AI 开发后变更”；文件只有 1 个，不能将总数计为 1。独立读取测试源文件核实未改用例保留。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs","method":"testTotalCasesShown"}
```

### EXPECT-03 基线不足时诚实提示

#### 异常流程

##### SC-04 历史条目缺失开发基线不得默认开发新增

前置：历史待测试条目有测试提交但无开发快照。入口：基本信息点击代码检视。预期：测试用例变更区域说明“无法准确区分”，不能把历史首次入库默认解释为开发新增。生成后仍在原条目，不影响其状态。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs","method":"testMissingBaselineNotice"}
```
