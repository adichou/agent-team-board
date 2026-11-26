# 测试用例 — REQ-20261125-002

## 用例统计

登记 5 条新行为用例，均通过真实看板操作生成检视报告或打开详情，当前均因断言未满足而红灯。无占位。

| 规格 | 用例 | 数量 | 方法 |
| --- | --- | ---: | --- |
| SPEC-01 用例明细与提示 | SC-01 | 1 | `testCaseDetailsSections` |
| SPEC-02 按文件位置显示代码差异 | SC-02、SC-03 | 2 | `testOrderedTestDiff`、`testOrderedConfigurationDiff` |
| SPEC-03 复制选中文件 | SC-04 | 1 | `testCopyCaseAndDiffDetails` |
| SPEC-05 差异边界 | SC-05 | 1 | `testDiffFileBoundaries` |

用例文件是 `scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs`，归入 UI 分区。`i_openReqBoard` 经 `i_openBoard` 运行清单 `bin.atb` 指向的 `scripts/atb.mjs serve`，浏览器首跳 `http://127.0.0.1:<实际端口>/`。用例的准备步骤通过 `i_createMockAgent` 执行真实认领和上报，版本文件和提交在 litenvi-node 0.1.0 的内存卷及 Git 沙盒里。只有外部 Node 测试命令的 TAP 输出经 `lite-cmd-mgr` 提供，报告生成、落盘、解析与显示走生产逻辑。

### 既有用例影响

查阅并执行了以下两组既有用例，8 条均通过，输入和预期不需修订。

| 既有用例 | 文件及方法 | 本轮关系 |
| --- | --- | --- |
| SC-ITEM-REPORT-01 一键生成测试报告两块并切页签 | `scripts/tests/ui/requirements/item-report.test.mjs` · `testItemReportGeneration` | 现有断言验证默认选中、原始差异内容、旧报告可见性和落盘，不限定多处差异排列，继续保留。 |
| SC-ITEM-REPORT-02 生成完成不跨条目跳转 | 同一文件 · `testItemReportNoCrossJump` | 渲染改动发生在报告打开后，生成完成时的条目隔离继续保留。 |
| BUG-20261124-001 SC-01 至 SC-06 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · `testAnalysisFileModified`、`testAnalysisFileUnchanged`、`testTotalCasesShown`、`testMissingBaselineNotice`、`testAddedRemovedCases`、`testRestoredCases` | 保留基线、合计、文件分类、缺失基线和还原无净变化的原有断言。右侧显示调整不改变这些结果。 |

```sh
npm run lint
node --test scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs
node --test scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs scripts/tests/ui/requirements/item-report.test.mjs
```

本轮自动测试尚未覆盖英文文案、剪贴板拒绝和旧报告主动重新生成。兼容布局、空态、生成中、失败后重试和复制预览可在离线演示中核对。标签颜色、主题和窗口适配依现有主题手工检视。

## 具体用例

### SPEC-01 用例明细与用例外代码提示

#### 正常流程

##### SC-01 用例明细分框并提示用例外代码变化

关联 SPEC-04。准备一个用例各有一条新增、修改、删除、未改，且辅助代码发生变化的测试文件。点击条目基本信息的「代码检视」，打开「测试用例变更」并选中该文件。预期两区可独立识别，四条状态与原名称在「用例明细」，混合变更提示也在该区，代码只在下方差异区。落盘报告同时记录混合提示。当前红灯落在缺少具名用例明细区。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testCaseDetailsSections"}
```

### SPEC-02 按文件位置显示代码差异

#### 正常流程

##### SC-02 测试差异把同处旧行和新行放在一起

准备同一测试文件的两处装配改动，`early` 从 10 改为 11，`late` 从 20 改为 21，中间保留定位行。选中差异后，预期先显示 `early` 旧行、新行，再显示 `late` 旧行、新行，定位注释可见，磁盘文件仍为开发版本。当前红灯落在两条新行排在两条旧行之前。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testOrderedTestDiff"}
```

##### SC-03 配置差异沿用同一种文件内顺序

比较 `review.config.mjs` 的两处替换，`first` 从 10 改为 11，`last` 从 20 改为 21。通过配置详情选择该文件，预期按文件先后展示两组旧行、新行，磁盘配置内容保持开发版本。当前红灯落在先显示两条新行，再显示两条旧行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testOrderedConfigurationDiff"}
```

### SPEC-03 复制选中文件

#### 正常流程

##### SC-04 复制结果保留区域标题提示和差异顺序

打开有用例和辅助代码变更的测试文件详情，点击右栏「复制」后读取剪贴板。预期先有用例区标题和新增用例、辅助代码提示，再有差异区标题和两处按旧行、新行顺序排列的正文。复制后重新读盘，原报告内容保持一致。当前红灯落在实际剪贴板缺第一段标题及混合变更提示，差异也未成对排序。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testCopyCaseAndDiffDetails"}
```

### SPEC-05 差异边界

#### 异常流程

##### SC-05 新增删除和长差异在独立代码区展示

在报告中逐项选择新建文件、删除文件和改为 2010 行的辅助文件。预期新文件仅有加行，删除文件仅有减行，大文件在独立代码区保留可读前缀和正数省略提示，切换后检视报告保持原样。当前红灯落在新增文件缺少独立代码区。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testDiffFileBoundaries"}
```
