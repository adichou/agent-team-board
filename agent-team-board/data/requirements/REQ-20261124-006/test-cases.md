# 测试用例 — REQ-20261124-006

## 用例统计

共 7 个真实的页面验收用例，其中 3 个新增、4 个从前次分析保留或修订。全部用例位于 `scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs`。

| 规格 | 用例 | 数量 | 实际方法 |
| --- | --- | --- | --- |
| SPEC-01 定位与上下文 | SC-01 | 1 | `testViewUncoveredSource` |
| SPEC-02 失败与恢复 | SC-02、SC-04、SC-05、SC-06 | 4 | `testUnavailableSource`、`testSourceLoadingAndClose`、`testSourceTimeoutAndRetry`、`testLatestSourceSelectionWins` |
| SPEC-03 安全与只读 | SC-03 | 1 | `testUnsafeSource` |
| SPEC-04 报告语义与兼容 | SC-07 | 1 | `testUncoveredSourceLocaleAndEmptyReport` |

### 既有用例影响与修订依据

| 用例编号与名称 | 实际文件与方法 | 规格对输入和预期的影响 | 修订动作 |
| --- | --- | --- | --- |
| SC-01 查看未覆盖源码并切换区间 | 本单测试文件，`testViewUncoveredSource` | SPEC-01 要区分实际高亮与上下文。沿用第 2、4–5 行及相邻内容，补验相邻的第 3 行未标为未覆盖 | 补上上下文未被误标的断言，保留源码、报告、状态及 Git 只读检查 |
| SC-02 缺失文件与失效行号仍可切换 | 本单测试文件，`testUnavailableSource` | SPEC-02 要分别说明文件不存在、行号超出范围。同一初始报告继续足以复现这两个分支 | 保留；在确认错误反馈后增加断言，防止短文件内容冒充第 99 行 |
| SC-03 越界路径拒绝且源码脚本不执行 | 本单测试文件，`testUnsafeSource` | SPEC-03 明确项目内的链接也不能指向项目外。增加一个指向相同合成外部文件的链接条目，预期两种越界都拒绝读取 | 增加链接场景和对实际脚本节点的检查，保留脚本文本与全局变量观测 |
| SC-04 加载期间关闭不迟到重开 | 本单测试文件，`testSourceLoadingAndClose` | SPEC-02 允许关闭时取消网络，并要求无论旧响应是否投递，弹层不重开。沿用第 2 行，观察这一次读取的响应或取消 | 将泛化网络空闲等待换为对应文件请求进入门面、结束或取消后再核对界面 |
| SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 | `req-detail-testcase.test.mjs`，`testCoverageReportGenerationAndCommit` | 覆盖率命令输出、报告落盘和复制清单内容继续使用原输入与预期 | 复跑原用例，不改断言 |
| SC-ITEM-REPORT-01 一键生成测试报告两块并切页签 | `item-report.test.mjs`，`testItemReportGeneration` | 同一个报告生成入口、现有顶部时间和语言切换仍需可用 | 复跑原用例，不改断言 |

测试从 UI 分区的 `i_openReqBoard → i_openBoard` 进入真实 `scripts/atb.mjs serve`，从首页 `http://127.0.0.1:{port}/` 打开条目详情和代码检视。复用项目当前依赖 `litenvi-node 0.1.0` 与 Playwright。报告和源码仅在内存卷设置初始数据。通过已存在的文件读取接口 `GET /api/fs/file` 的响应边界控制等待或注入 504，读取逻辑由真实服务处理；如果实施中调整读取端点，测试中的故障和账本过滤与实际文件读取入口同步接线，保持用户行为和预期不变。

验证命令为 `npm run lint` 和 `node --test scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs`。并用 `node --test --test-name-pattern='SC-CASES-TAB-06|SC-ITEM-REPORT-01' scripts/tests/ui/requirements/req-detail-testcase.test.mjs scripts/tests/ui/requirements/item-report.test.mjs` 核对相邻行为。实际结果为 lint 退出 0，两个既有用例通过。登记的 7 例全部在报告已加载、切换语言已落定后，因缺少“查看代码”按钮触发 `ERR_ASSERTION`（实得 0，预期 1），无取消、跳过、待办或加载错误。后续交互断言要等功能实现后才能执行。服务 504 验证超时反馈及重试，客户端主动计时的时长不在本单验收范围。用 Chromium 直接打开本地 `ui-demo.html`，已验证区间和文件切换、加载、重试、缺文件、失效行号、空态，页面无脚本错误或外网请求。

## 具体用例

### SPEC-01 定位与上下文

#### 正常流程

##### SC-01 查看未覆盖源码并切换区间

报告列出 `scripts/demo.mjs` 的 2、4–5 行和 `scripts/other.mjs` 的第 2 行。从条目检视报告打开查看，默认展示第一处并标明当前工作区，切换区间再切换文件。第 2、4、5 行高亮，相邻上下文保留且第 3 行没有未覆盖标记。报告时间仍可见。关闭后继续查看原报告。独立核对报告、源码、条目状态、提交数与写请求均无变化。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testViewUncoveredSource"}
```

### SPEC-02 失败与恢复

#### 异常流程

##### SC-02 缺失文件与失效行号仍可切换

报告第一文件已删除，另列当前仅有 1 行的文件的第 99 行和一个可用文件。依次选择三处，前两处分别提示文件无法读取和行号无法定位，不拿第 1 行替代第 99 行。可用文件展示第 2 行的精确文本。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testUnavailableSource"}
```

##### SC-04 加载期间关闭不迟到重开

真实文件读取的响应先挂起。看到加载提示后关闭弹层，释放响应并等待对应文件请求完成或取消。弹层不重开，原报告保持可见，源码、报告和状态没有变化。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testSourceLoadingAndClose"}
```

##### SC-05 源码读取超时后重试同一位置

打开报告第一处 `scripts/demo.mjs` 第 2 行。第一次文件读取返回 HTTP 504，弹层提示错误并显示重试控件。点击重试后显示同一位置的精确源码，文件请求账本恰记录一次 504 和一次成功，报告和写请求保持原样。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testSourceTimeoutAndRetry"}
```

##### SC-06 旧文件迟到不覆盖最新选择

延迟默认文件 `scripts/demo.mjs` 的真实响应，读取中改选 `scripts/other.mjs`。后者的第 2 行先显示。放行旧读并等对应文件请求完成或取消，新选中的文件和代码仍显示，旧源码未替换内容，也未产生写请求。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testLatestSourceSelectionWins"}
```

### SPEC-03 安全与只读

#### 异常流程

##### SC-03 越界路径拒绝且源码脚本不执行

报告含相对父目录、指向同一项目外测试文件的符号链接，以及含脚本标记的合法项目内源码。逐一选择，越界位置提示拒绝且不显示测试文件的内容。合法源码按字符逐字展示，页面无该脚本节点，脚本未执行，未发业务写请求。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testUnsafeSource"}
```

### SPEC-04 报告语义与兼容

#### 正常流程

##### SC-07 英文查看源码并返回空报告

先在英文界面打开有未覆盖行的报告，确认英文查看入口、当前源码提示和关闭控件，示例代码保留原文。关闭后查看另一条没有未覆盖行的报告。空态仍可见，清单没有查看入口，且源码读取请求次数不增加。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testUncoveredSourceLocaleAndEmptyReport"}
```
