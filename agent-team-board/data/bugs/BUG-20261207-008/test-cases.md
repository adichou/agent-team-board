# 测试用例 — BUG-20261207-008 审查发布文档弹窗：「通过审核」等待期间按钮无处理中状态，失败原因不留在按钮旁

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本单为 Bug 分析轮产物：用例按预期行为（EXPECT）分组，黑盒驱动真实页面与生产审核接口，请求的慢与失败经 litenvi 故障注入控制。

## 用例统计

登记本单新行为红灯用例 3 例：SC-01、SC-02、SC-03，均通过真实页面（Playwright）与生产前后端执行，不使用业务函数替身。无护栏用例、无占位用例。

| 预期行为 | 登记用例 | 数量 | 实际方法（均在 `scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs`） |
| --- | --- | --- | --- |
| EXPECT-01 审核等待期间按钮有明确处理中状态 | SC-01、SC-02（部分） | 2 | `testReviewApproveBusyStateWhileRequestInFlight`、`testOtherColumnNotBlockedWhileOneReviewInFlight` |
| EXPECT-02 等待期间不重复触发审核，其余栏不受在途影响 | SC-01（同栏部分）、SC-02 | 2 | 同上两方法 |
| EXPECT-03 审核失败原因留在按钮旁，失败后可直接重试 | SC-03 | 1 | `testReviewFailureReasonStaysBesideButtonAndRetry` |

### 用例影响与修订依据

| 用例 | 文件/方法 | 行为与输入影响 | 本轮动作及原因 |
| --- | --- | --- | --- |
| SC-01 | 同上文件 `testReviewApproveBusyStateWhileRequestInFlight` | EXPECT-01 处理中态 + EXPECT-02 同栏不重复请求 | 新增：现状按钮渲染只看审核状态不看在途标记，点击后无任何反馈，2026-12-08 实跑红在「审核中…」文案缺失 |
| SC-02 | 同上文件 `testOtherColumnNotBlockedWhileOneReviewInFlight` | EXPECT-02 其余栏不受在途影响（按文件粒度互斥） | 新增：现状忙碌标记整个弹窗共用一份，某栏在途时其他栏点击被静默忽略，实跑红在英文栏请求未发出 |
| SC-03 | 同上文件 `testReviewFailureReasonStaysBesideButtonAndRetry` | EXPECT-03 失败留痕 + 可重试 | 新增：现状失败只进右上角提示（约 3.2 秒消失），无页面留痕，实跑红在 `data-review-error` 说明缺失 |

既有用例核查结论：`scripts/tests/ui/build/build-docs.test.mjs` 中审核相关既有断言（如 `SC-BUILD-DOC-01` 只读审查、逐文件通过审核后转「已审核」）只断言请求结束后的最终态，本单只新增在途中间态与失败留痕，不改最终态口径，既有用例不受影响、不修改；`scripts/tests/ui/build/` 其余文件与本次行为无交集。

入口为 ui 分区：`package.json.bin.atb` → `scripts/atb.mjs serve`；helper 链为 `i_openDocuments` → `i_openBuild` → `i_selectVersion` → `i_openBoard`（spawn `atb serve`，lite-server 真实 socket），UI 首跳页面 `http://127.0.0.1:{port}/?project=/mock/project` 后经页面导航进入发布页文档与翻译步骤。环境采用既有 `litenvi-node`（`file:../litenvi-node`，本机可解析）：审核请求的慢与失败经 `environment.http.injectFault` 公开门面控制（响应闸门挂起 / 一次 500 失败注入），不 Mock 自研业务函数，审核记录、文档求值等业务逻辑全部真实执行。

运行命令：`node --test scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs`；静态扫描：`npm run lint`。

2026-12-08 在本条目工作区的实际结果：整份文件 3 例全部失败（红灯），`failureType` 均为 `testCodeFailure`、error code 均为 `ERR_ASSERTION`（等待断言经 Playwright expect 自动等待后由 `assert.fail` 上抛），无加载错误、超时或环境失败——SC-01 红在 EXPECT-01「审核中…」文案缺失（按钮仍为「通过审核」）、SC-02 红在 EXPECT-01/02 中文栏处理中文案缺失且英文栏请求未发出、SC-03 红在 EXPECT-03 失败说明元素不存在。这正是缺陷未修复的现状，属有效开发输入红灯；`npx eslint <本文件>` 退出码 0（0 错误 0 警告）。

未覆盖：

- 失败说明的具体样式（颜色/字号）不在断言范围：界面只约定挂点 `data-review-error` 与「红色小字」基调，样式细节随实现按现有错误样式沿用，黑盒用例断言文本与可见性。
- 审核成功路径的持久化（审核记录 hash 固化）由既有用例与后端逻辑保证，本单不重复验证——本单只改前端按钮状态与失败留痕，不改审核记录口径。
- toast 文案与时长（约 3.2 秒）沿用现状，不在本单修改范围，未单独断言。

## 具体用例

### EXPECT-01 审核等待期间按钮有明确处理中状态

#### 正常流程

##### SC-01 点击后按钮立即「审核中…」并禁用，请求结束转已审核

- 对应预期行为：EXPECT-01（正常流程）+ EXPECT-02（同栏不重复触发）。
- 前置数据：已合并版本 + 五份默认语言发布文档（README.md 等「已总结待审核」）；审查弹窗已打开在 README 页签。
- 真实入口操作：先断言按钮基线（「通过审核」可点）；注入响应闸门挂起审核请求后点击 README.md 栏「通过审核」，等待请求进入账本；随后用 `dispatchEvent('click')` 再触发一次点击；最后放行闸门。
- 明确预期（操作前基线 → 操作后事实）：
  - 基线：按钮文本恰为「通过审核」、enabled；
  - 点击后：按钮立即含「审核中…」文本且 disabled（处理中状态不受 toast 消失影响，始终在按钮上）；
  - 等待期间脚本派发点击后：审核请求账本恰 1 条（不发出第二个请求）；
  - 放行后：按钮转含「已审核」文本。
- 独立观测：页面可见按钮文本与 disabled 属性、lite-server 请求账本（`f.requests('POST', '/api/build/docs/review')`）。
- 实际文件/方法：`scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs` → `testReviewApproveBusyStateWhileRequestInFlight`。

```code-ref-js
{"path":"scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs","method":"testReviewApproveBusyStateWhileRequestInFlight"}
```

### EXPECT-02 等待期间不重复触发审核，其余栏不受在途影响

#### 正常流程

##### SC-02 某栏在途时其余栏照常可点照常发请求

- 对应预期行为：EXPECT-02（其余栏不受在途影响）+ EXPECT-01（处理中态）。
- 前置数据：中英双语语言集版本（langs: cn, en）+ 七份发布文档（默认五份 + README_en.md「已翻译待审核」）；审查弹窗已打开在 README 页签（中文、英文两栏并排）。
- 真实入口操作：注入响应闸门后先点 README.md 栏「通过审核」并等请求挂起；断言英文栏基线后点 README_en.md 栏「通过审核」；最后放行闸门。
- 明确预期：
  - README.md 在途时其按钮含「审核中…」；README_en.md 按钮 enabled 且文本仍为「通过审核」（不受他栏在途影响）；
  - 点击英文栏后：审核请求账本达 2 条（英文栏发出自己的请求），英文栏按钮也含「审核中…」；
  - 放行后：两栏按钮都转含「已审核」。
- 独立观测：两栏按钮文本与 disabled 属性、lite-server 请求账本。
- 实际文件/方法：同文件 → `testOtherColumnNotBlockedWhileOneReviewInFlight`。

```code-ref-js
{"path":"scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs","method":"testOtherColumnNotBlockedWhileOneReviewInFlight"}
```

### EXPECT-03 审核失败原因留在按钮旁，失败后可直接重试

#### 正常流程

##### SC-03 失败原因留按钮旁不随提示消失，重试成功清说明转已审核

- 对应预期行为：EXPECT-03（正常 + 异常反馈与恢复）。
- 前置数据：已合并版本 + 五份默认语言发布文档；审查弹窗已打开；注入一次审核请求失败（HTTP 500 + 服务端错误文案「审核失败注入：README.md 不存在或不可读（用例注入）」，once 消耗后重试走真实接口）。
- 真实入口操作：点击 README.md 栏「通过审核」等失败返回；观察按钮旁说明、等 toast 自动隐藏后再观察；随后直接再点同一按钮重试。
- 明确预期：
  - 失败后：按钮旁出现 `[data-review-error="README.md"]` 说明且含服务端错误原文；toast 自动隐藏后说明仍可见（不随提示消失）；
  - 失败后按钮恢复 enabled、文本含「通过审核」（可直接重试）；
  - 重试后：失败说明清除（元素计数 0）、按钮转含「已审核」，审核请求账本恰 2 条（失败与重试各一次）。
- 独立观测：页面按钮旁说明元素、按钮文本与 disabled 属性、`#toast` 的 hidden 类（提示消失信号）、lite-server 请求账本。
- 实际文件/方法：同文件 → `testReviewFailureReasonStaysBesideButtonAndRetry`。

```code-ref-js
{"path":"scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs","method":"testReviewFailureReasonStaysBesideButtonAndRetry"}
```
