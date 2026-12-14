# BUG-20261214-004 全量测试下两例失败：SC-CS-09 连续 3 次全量失败（单跑通过）与 SC-BUILD-DOC-PROMPT-11 耗时超 5 秒阈值

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T02:33:53.795Z
- 引入来源：REQ-20261214-003（例 1 的用例随该单新增）；例 2 未定位（见 design.md）

## 问题现象

全量测试（约 2300 例）在并行负载下有两例失败，单独运行都通过。两例原因不同，分开说明。

### 例 1：SC-CS-09「重复确认不重复写脚本不重复建任务」全量必失败

- 位置：`scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs` 的 SC-CS-09。
- 现象：全量测试里点「添加脚本并创建任务」按钮，等 10 秒超时。日志显示定位到按钮时它已是「提交中…」禁用态，随后元素被移出页面，驱动反复重试直到超时。
- 规律：连续 3 次全量运行全部失败（被测提交 83cfe9b40、2138e455a、f3bf453c6）；单文件单独运行一直通过（两遍 11/11）。

### 例 2：SC-BUILD-DOC-PROMPT-11「慢用例单独运行 5 秒内且保持通过」负载下超阈值

- 位置：`scripts/tests/ui/build/build-docs-prompt.test.mjs` 的 SC-BUILD-DOC-PROMPT-11。
- 现象：被测子用例「不同语言顺序的总结和校对提示覆盖页面与 Agent」每轮都通过，只是耗时越过 5000ms 阈值。空载单独运行约 1 秒（用例自身 996–1070ms，3 遍），全量负载下实测 5067ms 和 7474ms。
- 规律：只在全量负载下偶发越线，原因定位中（见 design.md）。

## 复现步骤

### 例 1

1. 在项目根执行 `npm test`（全量）。
2. 看 TAP 输出里 SC-CS-09 的失败详情：`locator.click: Timeout 10000ms exceeded`，调用日志依次是「locator resolved to <button disabled …>提交中…</button>」「element was detached from the DOM, retrying」。
3. 对比：`node --test scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs` 单独运行，同一用例通过。

### 例 2

1. 全量运行时看 SC-BUILD-DOC-PROMPT-11 的失败详情：`该用例单独运行耗时应低于 5000ms（实际 …ms）`。
2. 对比：`node --test --test-name-pattern='不同语言顺序' scripts/tests/ui/build/build-docs-prompt.test.mjs` 单独运行，用例自身耗时约 1 秒。

## 预期行为

### EXPECT-01 例 1：用例在全量负载下也能测到「连点两次」

- 用例模拟的是用户在确认按钮上手快连点两次。两次点击之间不能有让页面插空完成请求的机会，所以全量、单跑结果一致，都是通过。
- 改法已定：把第 380–382 行由浏览器驱动发出的两次点击，改成在页面内同一段脚本里对同一个按钮同步连点两次。
- 原有三条断言原样保留：任务恰好创建一条；脚本只补一次且已有脚本值不被改动；任务列表里该名称只有一行。
- 业务源码不改。

### EXPECT-02 例 2：定位后另行确定

- 本轮约束：每个测试用例应在 2 秒内执行完，不采用放宽耗时阈值的做法。
- 具体修法待原因定位后补充。
