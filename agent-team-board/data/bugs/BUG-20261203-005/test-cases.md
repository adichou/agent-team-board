# 用例 — BUG-20261203-005 慢请求与阻塞诊断日志

黑盒用例驱动真实看板（lite 装配 spawn `atb serve` + 共享页），环境边界用 litenvi-node：回包投递延迟经 lite-server 回包闸门注入，事件循环阻塞经测试进程同步 Atomics.wait 制造（服务进程与用例同事件循环）。断言口径：`agent-team-board/runtime/logs/perf.log`（JSON 行）与页面诊断入口 `window.boardPerf`。

**口径修订（2026-12-03 第 2 轮分析，依据开发侧交回证据 run-20261203-717）**：服务端 `kind:"request"` 耗时口径由「收到请求到回包发送完成」修订为「收到请求到 handler 写完回包」——litenvi-node（0.1.0，含最新 main）内存服务在回包实际投递后不发 `finish`/`close` 事件（闸门等待在内部 f_settle，对服务端 handler 不可见；探针：300 毫秒闸门客户端 307 毫秒收包、服务端 res 0 事件），服务端只有「handler 写完回包」这一个官方观测点；回包投递延迟属于网络阶段，服务端不计时，其端到端效果由 EXPECT-04 浏览器侧 `requestMs` 断言。慢请求记录行为按项目既有先例（SC-02 同步命令）用进程级阈值 0 验证。

**执行口径修订（2026-12-03 第 3 轮分析，依据开发侧交回证据 run-20261203-729）**：开发已实现（perf-log.mjs + server.mjs 接线 + 前端 window.boardPerf），SC-01/SC-02 稳定转绿；SC-03/SC-04 为用例执行口径缺陷，修订如下（业务规格不变，实现不改）：
- SC-04 原断言 `requestMs >= 500` 不可达成：闸门 500 毫秒计时在测试进程 `setTimeout` 创建，早于页面真正发起 fetch 约 15~25 毫秒（Playwright 点击可操作性检查 + 事件派发），浏览器口径从 fetch 发起起算（实测 474.6 / 477.4 / 485.4）。断言放宽为 `requestMs >= 450`（扣除 50 毫秒派发开销裕量；仍明显高于无延迟基线 <100 毫秒，「投递延迟计入浏览器口径」的验证不减）。
- SC-03 原 400 毫秒阻塞不能稳定覆盖 1 秒心跳（只有当某次心跳计划触发点落在阻塞窗口内且距窗口结束 ≥200 毫秒才产生 ms≥200 记录，窗口相位取决于服务启动耗时，实测 3 红 1 绿）。阻塞时长提高到 2000 毫秒（心跳间隔 1000 毫秒的 2 倍）：任意 2 倍间隔长度的窗口必含一个落在前半段的计划触发点，其拖延到窗口结束时 delay ≥1000 毫秒，稳定超过阈值 200 毫秒；「被拖延的心跳写 ms≥阈值记录」的规格验证不变。

## 用例统计

- 总数：4 条（真实行为红灯用例 4，占位 0）。
- EXPECT-01 慢请求日志：1 条（SC-01，阈值 0 验证记录行为；「未超阈值不写」负向核查并入 SC-03 所在的默认阈值环境执行，不单独登记用例）。
- EXPECT-02 同步命令耗时日志：1 条（SC-02，文件级阈值 0）。
- EXPECT-03 服务阻塞日志：1 条（SC-03，默认阈值 200 毫秒，另承担 EXPECT-01 负向核查）。
- EXPECT-04 浏览器详情耗时观测：1 条（SC-04，阈值 0 环境下与 EXPECT-01 的服务端记录经请求 ID 关联）。
- 涉及测试文件与方法：
  - `scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs`（进程级 `ATB_PERF_THRESHOLD_MS=0`，收尾恢复原值）：`testSyncCommandLoggedWithCommandDurationAndRequestId`、`testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold`、`testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId`。
  - `scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs`（默认阈值 200 毫秒）：`testServiceBlockageLoggedWhenEventLoopStalls`。
- 用例影响：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 接口请求写 kind=request 记录 | perf-cmd-log…test.mjs / `testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold`（新方法） | EXPECT-01 耗时口径改为 handler 处理完成；验收改为阈值 0 验证记录行为 | 删除 700 毫秒回包闸门刺激与服务端 `ms >= 700` 断言（闸门延迟属投递阶段，服务端不计时，litenvi 内存服务无 finish/close 观测点）；改为阈值 0 下正常请求断言字段齐备 | 修改（换方法名重登记）：口径修订见上与 README EXPECT-01 口径边界 | 见「执行命令」 |
| SC-02 请求期间同步执行的 git 命令记 kind=cmd 记录 | perf-cmd-log…test.mjs / `testSyncCommandLoggedWithCommandDurationAndRequestId` | 无变化 | 无 | 保留（引用块领取时已登记，不再重复执行核验） | 同上 |
| SC-03 事件循环阻塞约 2000 毫秒记 kind=block 记录 | detail-perf…test.mjs / `testServiceBlockageLoggedWhenEventLoopStalls` | 无变化；新增 EXPECT-01 负向核查断言 | 增加基线断言：默认阈值下打开看板的正常请求不写 kind=request 记录 | 修改（方法名不变，引用块领取时已登记；第 3 轮把阻塞时长 400→2000 毫秒，消除心跳相位不确定性，见执行口径修订） | 见「执行命令」 |
| SC-04 详情投递延迟时浏览器两段耗时并与服务端记录经请求 ID 关联 | perf-cmd-log…test.mjs / `testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId` | EXPECT-04 明确 requestMs 覆盖端到端投递延迟；关联断言改在阈值 0 环境 | 断言 `requestMs >= 450`（第 3 轮由 500 放宽，扣除点击派发开销）、`renderMs` 非负、请求 ID 可查；文件在阈值 0 文件（默认阈值下正常详情请求无服务端记录，关联断言必空） | 修改（第 2 轮跨文件移动重登记；第 3 轮放宽 requestMs 阈值，见执行口径修订） | 见「执行命令」 |

- 核查范围：scripts/tests 全量目录中与请求耗时、日志、详情加载相关的用例（未发现覆盖本单行为的其他既有用例，无其他用例受影响）。
- 未覆盖范围（如实记录）：`atb serve` 终端同步输出不做断言（终端流不在 lite 装配的观测面内，开发阶段人工核对）；阈值边界值本身（200/201 毫秒）不单独验证，用阈值 0（记录行为）与默认阈值（负向核查）代替；服务端「handler 写完回包」耗时与真实 `http.ServerResponse` 的 `finish` 语义差异依赖上游 litenvi-node 是否补齐 finish/close（建议向上游提需求，不在本单范围）。

## 具体用例

### EXPECT-01 慢请求日志

#### 正常流程（阈值 0 验证记录行为）

##### SC-01 接口请求写 kind=request 记录且字段与实际请求一致

- 对应预期行为：EXPECT-01。
- 前置数据：一条已计划条目；本文件进程级阈值 0（服务端 handler 处理耗时远低于默认阈值，无法稳定超过；用 0 阈值验证记录行为本身）。
- 入口操作：打开看板，首屏自然发起 `GET /api/board` 轮询。
- 预期：perf.log 出现 `kind:"request"` 记录，`method:"GET"`、`path:"/api/board"`（不含项目参数）、`status:200`、`ms` 为非负数字、`requestId` 非空字符串。口径边界：耗时为「收到请求到 handler 写完回包」，不含投递阶段。
- 实际文件/方法：`scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` / `testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs","method":"testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold"}
```

#### 异常流程（默认阈值负向核查）

##### SC-03 附带核查 未超阈值的正常请求不写请求记录

- 对应预期行为：EXPECT-01（「未超阈值不写」）。
- 说明：并入 SC-03 用例（默认阈值 200 毫秒环境）执行——打开看板后的正常请求基线断言 `kind:"request"` 记录为 0 条，不单独登记用例。

### EXPECT-02 同步命令耗时日志

#### 正常流程（阈值 0 验证记录行为）

##### SC-02 请求期间同步执行的 git 命令记 kind=cmd 记录

- 对应预期行为：EXPECT-02。
- 前置数据：一条已提交条目；本文件进程级阈值 0（真实同步命令耗时不足 1 毫秒，无法稳定超过默认阈值，用 0 阈值验证记录行为本身）。
- 入口操作：打开看板，首屏提交状态查询 `/api/commit/item-status` 在服务端同步执行 `spawnSync('git', …)` 历史扫描。
- 预期：perf.log 出现 `kind:"cmd"` 记录，`command` 以 `git` 开头、`ms` 为非负数字、`requestId` 非空（命令发生在处理该请求期间）。
- 实际文件/方法：`scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` / `testSyncCommandLoggedWithCommandDurationAndRequestId`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs","method":"testSyncCommandLoggedWithCommandDurationAndRequestId"}
```

### EXPECT-03 服务阻塞日志

#### 正常流程（事件循环阻塞注入）

##### SC-03 事件循环被同步阻塞约 2000 毫秒时记 kind=block 记录

- 对应预期行为：EXPECT-03。
- 前置数据：一条已计划条目；看板已打开（基线断言空闲时无阻塞记录、默认阈值下正常请求无请求记录）。
- 入口操作：测试进程用 `Atomics.wait` 同步阻塞事件循环约 2000 毫秒（服务心跳被拖延；装配自检阻塞时长 ≥2000 毫秒）。阻塞时长取心跳间隔 1000 毫秒的 2 倍，保证必有一次计划触发点被拖延超过 1000 毫秒，不依赖心跳相位（原 400 毫秒口径不稳定，见执行口径修订）。
- 预期：perf.log 出现 `kind:"block"` 记录，`ms >= 200`（不低于阈值），含起止信息（`start`、`end`）。
- 实际文件/方法：`scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs` / `testServiceBlockageLoggedWhenEventLoopStalls`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs","method":"testServiceBlockageLoggedWhenEventLoopStalls"}
```

### EXPECT-04 浏览器详情耗时观测

#### 补充路径分支（2026-12-04 QA 第 4 轮：重复操作 / 低阈值短阻塞 / 非接口请求边界）

##### SC-05 重复打开详情累积记录且各次请求 ID 互不覆盖

- 对应预期行为：EXPECT-04（重复操作分支：多次打开不丢记录、请求 ID 不串号）。
- 前置数据：两条已提交条目；阈值 0 环境（perf-cmd-log 文件）。
- 入口操作：同一页面依次点击两条列表条目，各打开一次详情。
- 预期：`window.boardPerf` 累积至少两条记录，每条 `requestId` 非空且互不相同、`requestMs` 与 `renderMs` 均为非负数字——已有记录不被后续打开覆盖。
- 实际文件/方法：`scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` / `testRepeatedDetailOpensAccumulateRecordsWithDistinctRequestIds`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs","method":"testRepeatedDetailOpensAccumulateRecordsWithDistinctRequestIds"}
```

##### SC-06 低于阈值的短阻塞不写阻塞记录（EXPECT-03 负向）

- 对应预期行为：EXPECT-03（「超出阈值才写」的负向分支）。
- 前置数据：一条已计划条目；默认阈值 200 毫秒环境（detail-perf 文件）；基线无阻塞记录。
- 入口操作：测试进程用 `Atomics.wait` 同步阻塞事件循环约 100 毫秒（低于阈值；被拖延心跳的 delay 不可能超过阻塞本身，负向确定性成立、不依赖相位）。
- 预期：观察窗口内（以主轮询 2 秒一次的第 3 次 `/api/board` 请求为时间流逝信号，覆盖至少两个心跳周期）perf.log 不出现任何 `kind:"block"` 记录。
- 实际文件/方法：`scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs` / `testShortStallBelowThresholdDoesNotLogBlock`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs","method":"testShortStallBelowThresholdDoesNotLogBlock"}
```

##### SC-07 非 /api/ 请求不生成请求 ID 也不写请求记录（EXPECT-01 边界）

- 对应预期行为：EXPECT-01（口径边界：只有 `/api/` 请求生成请求 ID 并计时）。
- 前置数据：一条已计划条目；阈值 0 环境（所有接口请求都会记录，非接口路径的记录藏不住）。
- 入口操作：打开看板后，页面以绕过缓存方式再取一次首页文档 `GET /`（静态资源，非 `/api/` 路径）。
- 预期：该响应无 `x-request-id` 头；perf.log 中 `kind:"request"` 记录的 `path` 全部以 `/api/` 开头。
- 实际文件/方法：`scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` / `testNonApiRequestGetsNoRequestIdAndNoPerfRecord`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs","method":"testNonApiRequestGetsNoRequestIdAndNoPerfRecord"}
```

#### 正常流程（详情投递延迟注入）

##### SC-04 详情回包投递延迟时浏览器保留两段耗时并与服务端记录经请求 ID 关联

- 对应预期行为：EXPECT-04（关联断言对应 EXPECT-01）。
- 前置数据：一条已提交条目（「待接受」档）；阈值 0 环境（关联依赖服务端记录存在，默认阈值下正常详情请求无服务端记录）。
- 入口操作：经回包闸门把 `GET /api/item/<id>` 回包投递延迟约 500 毫秒后放行，点击列表条目打开详情，等详情渲染完成。
- 预期：`window.boardPerf` 出现本次记录，`requestId` 非空、`requestMs >= 450`（fetch 发起到响应体读完，覆盖含投递在内的端到端耗时；闸门 500 毫秒计时早于页面 fetch 约 15~25 毫秒点击派发开销，断言取 500−50 裕量，仍明显高于无延迟基线 <100 毫秒）、`renderMs` 为非负数字（数据就绪到详情可见）；且该 `requestId` 能在 perf.log 的 `kind:"request"` 记录（路径 `/api/item/<id>`，阈值 0）中查到。
- 实际文件/方法：`scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` / `testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs","method":"testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId"}
```

## 执行命令

- 全文件：`node --test scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs`
- 单例：`node --test --test-name-pattern '^<方法名>$' scripts/tests/ui/tasks/<文件名>.test.mjs`
- lint：`npx eslint scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs --max-warnings 0`（当前 0 错误 0 警告）
- 当前结果（2026-12-03 第 3 轮分析实测，实现已在停放工作区）：4 条全部通过（连续两轮全文件运行 4/4 绿；lint 0 错误 0 警告）。
