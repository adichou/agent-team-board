# BUG-20261224-007 测试用例

## 用例统计

本轮新增 2 例，分别覆盖 CLI 混合失败与看板详情完整清单。测试使用项目现有 `litenvi-node`，在 Swift 子进程边界重放原始输出。ATB 的合回、挂起和页面渲染均走生产入口。

- 既有用例影响：REQ-20261222-003 的 SC-07（`testMergebackRejectsSummaryOnlyEvidence`）、SC-08（`testMergebackClassifiesBuildFailure`）、SC-09（`testMergebackClassifiesAssertionFailure`）位于 `scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs`。它们分别核对无执行证据时拦截、编译失败和断言失败分类，原输入与预期继续有效，无需修订。新 CLI 用例复用其装配。

### 场景登记

- SCEN-01 首项编译失败、后续多条零匹配，CLI 展示两类原因（对应：EXPECT-01 SC-01）
- SCEN-02 从看板打开挂起详情，含构建进度的多条零匹配显示完整筛选标识（对应：EXPECT-02 SC-02）
- SCEN-03 长标识在卡片显示总数，打开详情后每条完整标识只显示一次（对应：EXPECT-02 SC-02）

### 执行命令

- `node --test --test-name-pattern='Swift 合回 CLI 分别列出' scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs`
- `node --test scripts/tests/ui/tasks/swift-closeout-bug-20261224-007.test.mjs`
- `npm run lint`

### 执行结果

- CLI 同文件完整运行 9 例，原有 8 例通过。SC-01 因首条编译失败掩盖后续零匹配而触发 `ERR_ASSERTION`。
- SC-02 在真实看板打开详情后触发 `ERR_ASSERTION`，原因区未分类为「筛选零匹配」，只显示首条的截断标识。
- 工作区 `npm run lint` 基线通过，两个变更文件按项目配置复核为 0 错误、0 警告。Playwright 验证了单文件演示的详情展开、原缺陷对照、空状态以及读取失败后重试。

## 具体用例

### EXPECT-01 收口 CLI 按本轮验证记录分别列出真实失败类型和完整零匹配标识。

##### SC-01 混合失败应分别展示

首个 Swift 筛选返回编译错误，后两条带构建进度但没有执行记录。批量合回应被拦截，并同时列出编译失败和两条完整零匹配标识。当前红灯发生在第二类原因缺失的断言。

```code-ref-js
{"path":"scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs","method":"testMergebackListsMixedSwiftFailures"}
```

### EXPECT-02 待人工确认详情显示完整零匹配清单，核验仍阻断合回。

##### SC-02 打开挂起详情核对完整长标识

Swift 的四条筛选均退出 0，输出构建进度和零用例汇总。CLI 上报后打开待人工确认详情。核对条目仍在开发中且保留工作区，预览显示零匹配总数。详情显示筛选零匹配，每条完整标识只展示一次，且不误报编译失败。

```code-ref-js
{"path":"scripts/tests/ui/tasks/swift-closeout-bug-20261224-007.test.mjs","method":"testConfirmShowsFullSwiftZeroMatchList"}
```
