# 测试用例 — REQ-20261124-006

## 用例统计

本单新增 4 个真实页面行为用例，修改 0、删除 0，无占位断言。全部位于 scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs；统计只计下列登记方法一次。

| 规格 | 用例 | 数量 | 实际方法 |
| --- | --- | --- | --- |
| SPEC-01 定位与上下文（兼 SPEC-04） | SC-01 | 1 | testViewUncoveredSource |
| SPEC-02 失败与恢复 | SC-02、SC-04 | 2 | testUnavailableSource、testSourceLoadingAndClose |
| SPEC-03 安全与只读 | SC-03 | 1 | testUnsafeSource |

### 既有用例影响与修订依据

核查 req-detail-testcase.test.mjs 的 SC-CASES-TAB-06（testCoverageReportGenerationAndCommit）及相邻生成、复制验证：其输入为覆盖率命令输出，断言报告持久化、计数、复制文件行号；本单不改变该行为，保留，不改原断言。新增查看行为独立写入上表测试文件。新文件为 ui 分区，helper 链 i_openReqBoard → i_openBoard，启动 scripts/atb.mjs serve，首页 http://127.0.0.1:{port}/，然后真实页面导航到条目检视报告。

本轮先完成以上影响分析，再新增测试。执行命令：`npm run lint`；`node --test scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs`。实际执行：初始 `npm run lint` 退出 0；关联测试退出 1，4 例均在已完成报告加载后的“查看代码”入口数量断言失败（ERR_ASSERTION，actual 0 / expected 1），0 通过、4 失败、0 取消/跳过/待办。初次列表分栏装配问题已修正，不计作有效红灯；修正后全文件约 1.9 秒完成。预期红灯为报告尚无“查看代码”可见入口的断言失败；文件加载错误、测试超时不算有效红灯。

未覆盖范围：完整英文文案、符号链接越界、空清单、复制回归及快速切换迟到响应尚未新增专项自动化；开发验收需补核这些规格。取消关闭场景由 SC-04 覆盖，网络超时的专用时钟场景本轮未覆盖。不将红灯前尚未执行的后续断言说成已验证。

## 具体用例

### SPEC-01 定位与上下文

#### 正常流程

##### SC-01 查看未覆盖源码并切换区间

输入：报告列 scripts/demo.mjs 的 2、4-5 行和 scripts/other.mjs 的 2 行，工作区存在精确示例源码。操作：打开条目检视报告，点击查看代码，切换另一个文件。预期：当前工作区标注、报告日期、目标代码和相邻行可见；未覆盖行高亮，切换后显示另一文件；关闭回到报告；报告、状态、源码及提交数不变。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testViewUncoveredSource"}
```

### SPEC-02 失败与恢复

#### 异常流程

##### SC-02 缺失文件与失效行号仍可切换

输入：报告第一文件已删除，另列当前仅 1 行文件的第 99 行及可用文件。操作：打开查看，选择失效位置，再选可用文件。预期：分别提示文件不可用、行号无法定位，不显示伪目标；可用文件仍展示准确源码。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testUnavailableSource"}
```

##### SC-04 加载期间关闭不迟到重开

输入：报告有可用文件，文件读取响应被门面闸门挂起。操作：查看代码、观察加载、关闭、释放响应。预期：加载态可见且关闭有效，迟到响应不重开弹层，报告保持可见、状态和报告不变。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testSourceLoadingAndClose"}
```

### SPEC-03 安全与只读

#### 异常流程

##### SC-03 越界路径拒绝且源码脚本不执行

输入：报告含 ../outside.mjs 与 scripts/markup.mjs，项目外文件含外部机密标识，源码含 script 标记。操作：打开查看，先看越界，再切换合法文件。预期：拒绝越界、不展示机密；合法源码按文本可见且不执行脚本；无业务写请求、Git 提交及文件变化。

```code-ref-js
{"path":"scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs","method":"testUnsafeSource"}
```
