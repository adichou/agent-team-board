# REQ-20261102-001 确认请求 60s 超时改用 AbortController+setTimeout，统一浏览器可测时钟并退役信号门面链

- 状态：以看板实时状态为准
- 创建：2026-11-02T04:39:18.105Z

## 背景

看板确认面板的每个动作（重新核验、保存草稿作答、保持挂起、确认并继续）都走同一个
`f_reqOpts()` 组装请求参数，给请求统一挂 60 秒客户端超时：60 秒内服务端没有回包，前端就
主动放弃并在面板上提示「请求超时（60 秒无响应）」，同时恢复按钮让用户可以重试（来源
BUG-20260923-001）。目前这个超时用浏览器原生的 `AbortSignal.timeout(60_000)` 实现，
是整个产品里唯一一处使用该 API 的地方。

问题出在测试上：Playwright 的 `page.clock` 假计时器可以接管页面上 JS 可见的
`setTimeout` / `setInterval` / `Date` / `requestAnimationFrame` 等计时器（现有用例大量用
`fastForward` 推进轮询周期），但够不着原生的 `AbortSignal.timeout`——它在 Chromium 的
C++ 侧实现，不走 JS 计时器。为了让「60 秒超时」这个行为可以被测试触发，REQ-20261031-006
专门搭了一条信号门面链：

- 产品代码 `scripts/web/actions/confirms.mjs` 不再用全局 `AbortSignal`，改为经页面
  importmap 从 `litenvi-node/lite-browser-timer.mjs` 导入一个垫片（默认透传原生行为，
  被测试 mock 后超时信号进入挂起批次，可手动触发）；
- `scripts/web/index.html` 增加 importmap 条目，`scripts/lib/browser-timer-resource.mjs`
  在服务端开 `/vendor/litenvi-node/lite-browser-timer.mjs` 同源路由提供这个模块；
- 测试侧 `scripts/tests/lib/browser-signals.mjs` 通过页面 evaluate 控制门面
  （`t_mock` / `t_fireSingalTimeout`），`scripts/tests/lib/lite-board.mjs` 把这些控制
  以 `timerMock` 选项和 `environment.timers` 暴露给用例。

同一个门面模块还提供 `setInterval` / `clearInterval` 垫片（周期 gate）：`board.mjs`
的主页轮询经它注册，批量开发用例（`batch-agent.test.mjs`）用 `t_tickIntervals()` 手动
推进轮询周期。这部分与确认超时无关，是另一条仍然在用的依赖。

## 痛点

1. **产品代码背着测试专用的间接层。** `confirms.mjs`、`index.html`、`server.mjs` 的
   vendor 路由、`lite-board.mjs` 的插桩，这条链存在的唯一原因是「原生
   `AbortSignal.timeout` 测不了」。产品里多出一个非标准导入路径和一条服务端白名单路由，
   读代码和改代码的人都要额外理解它，而它对用户没有任何功能价值。
2. **超时测试与其他计时器测试口径不统一。** 轮询、进度条等普通 `setTimeout` 场景已经用
   `page.clock` 的 `pauseAt` / `fastForward` 统一控制，唯独 60 秒超时要走「mock 门面 →
   手动触发超时信号」另一套机制，测试代码出现两套时钟口径。

把超时实现换成 `AbortController` + `setTimeout` 后，超时计时器回到 JS 可见的
`setTimeout`，`page.clock` 就能像控制其他计时器一样控制它，整条信号门面链里为「信号」
而设的部分可以退役，两个痛点同时解决。

## 规格

### SPEC-01 超时实现替换：reqOpts 改为 AbortController + setTimeout

对应痛点 1、2。把 `f_reqOpts()` 从 `AbortSignal.timeout(CONFIRM_REQ_TIMEOUT_MS)` 改为
显式控制器方案，语义对齐现有行为。

正常流程：

1. 前置条件：`CONFIRM_REQ_TIMEOUT_MS` 保持 `60_000` 不变；`f_confirmRequestError()` 的
   错误文案映射零改动。
2. 实现：`f_reqOpts()` 内创建 `AbortController`，用
   `setTimeout(60_000)` 到期调用 `controller.abort(new DOMException('…',
   'TimeoutError'))`——abort 原因必须是 `TimeoutError` DOMException，使现有
   `confirmRequestError` 对 `TimeoutError` / `AbortError` 的文案映射继续命中
   「请求超时（60 秒无响应）」。
3. `controller.signal` 照常放入请求参数——既有契约「动作请求带 signal」保持成立。
4. 请求 settle（成功、失败或超时）后在收尾处 `clearTimeout`，不残留计时器（新增清理
   纪律；原 `AbortSignal.timeout` 自带免清理 / GC 友好特性，本场景为一次性 60 秒超时，
   放弃该特性的代价可忽略）。

异常流程：

1. **旧环境分支删除**：现行「无 `AbortSignal.timeout` 则降级为无超时」的兼容分支直接
   删除——`setTimeout` 的兼容面更宽，不需要降级。
2. **超时发生**：请求被中止，走既有错误路径——面板提示「请求超时（60 秒无响应）（可重
   试）」、按钮恢复可用、不自动重发（SC-CONFIRM-11 用户可见断言不变）。
3. **迟到响应**：超时放弃后服务端响应才回来，不得产生第二次请求或改写面板上的超时提示
   （既有口径）。

### SPEC-02 用户可见行为保持不变

对应痛点 1 的另一半：这次是内部实现替换，用户在确认面板上看不到任何差别。

正常流程：经 `f_reqOpts()` 的全部动作请求（重新核验 / 草稿作答 / 保持挂起 / 确认并继续）
的超时行为等价——请求在途时按钮禁用、60 秒无响应显示统一超时文案、超时后按钮恢复可重
试、作答失败时输入保留。

异常流程：busy 期间关闭 / 重开 / 切换面板的迟到隔离口径（BUG-20260923-001 的面板代
token）不变；重复点击不重复发请求（SC-CONFIRM-12 既有口径回归）。

### SPEC-03 超时测试统一到 page.clock 口径

对应痛点 2。SC-CONFIRM-11「六十秒超时释放忙态」从信号门面口径改写为 page.clock 口径：

正常流程：`page.clock.install` + `pauseAt` 冻结时间 → 真实入口点击「确认并继续」→
HTTP 闸门挂起 continue 响应 → `fastForward(60_000)` 触发超时 → 断言超时文案、按钮恢
复、请求恰一次。全计时器统一由 page.clock 控制，不再使用 signalMock /
triggerSignalTimeout。

异常流程（同用例内）：放行被挂起的迟到响应后，超时提示不被改写、确认请求仍只有一次。
实施走 TDD：用例改写与产品改动同单红转绿——当前实现（原生 `AbortSignal.timeout`）
不受 page.clock 控制，改写后的用例预期先红；换成 `setTimeout` 实现后转绿。

### SPEC-04 信号门面链退役与按实际依赖收敛

对应痛点 1。信号部分全量退役，周期部分按实际依赖收敛保留。

退役（信号专属，删除后不留死代码）：

1. `confirms.mjs` 的 `AbortSignal` 垫片导入（随 SPEC-01 一并消失）。
2. `scripts/tests/lib/browser-signals.mjs` 的 `i_fireSingalTimeout()`。
3. `scripts/tests/lib/lite-board.mjs` 中 `environment.timers` 与 `f_liteBrowser` 组合上
   对 `i_fireSingalTimeout` 的暴露。
4. `scripts/tests/ui/tasks/browser-timer.test.mjs` 中依赖信号门面的超时场景（改写为
   page.clock 口径，见 SPEC-03 的同型改法）；其中「门面不改写全局原生信号」「导航后新
   模块实例默认透传」等纯库行为验证随信号链退役删除（它们验证的是 litenvi-node 上游库
   的行为，REQ-20261031-006 已在上游交付验收）。

收敛保留（周期 gate 的实际依赖，需求原文「删除或按实际依赖收敛」的收敛分支）：

1. `scripts/web/actions/board.mjs` 仍从 `lite-browser-timer.mjs` 导入
   `setInterval` / `clearInterval`（主页 2 秒轮询注册进门面，供批量用例
   `t_tickIntervals()` 手动推进）——**这条依赖本轮不动**，importmap 条目、
   `/vendor/litenvi-node/lite-browser-timer.mjs` 路由（`browser-timer-resource.mjs`）
   因此继续服务它，不能删除。
2. `browser-signals.mjs` 的 `i_setTimerMock` / `i_tickIntervals`、`lite-board.mjs` 的
   `timerMock` 选项与对应暴露保留（`batch-agent.test.mjs` 等仍在使用）。
3. 收敛后本单关联确认面板、浏览器计时器及批量周期 gate 用例必须通过：批量用例（interval gate）不受影响，确认面板用例按
   新口径通过。

> 分析说明：需求描述原文把 importmap 条目与 /vendor 路由列入「退役」，但核查发现
> `board.mjs` 的周期垫片导入仍依赖这条加载链（否则页面轮询模块解析失败、批量用例挂
> 红）。按验收标准「删除或按实际依赖收敛，不留死代码」的收敛口径处理；若人工希望连周期
> gate 一起退役（board.mjs 轮询也改走 page.clock），那是另一个条目的范围。

### 界面设计

本需求不改变任何界面布局、控件与样式——改动全部在请求参数组装层。涉及界面的部分是确认
面板动作按钮的状态机行为，必须与现状逐点一致：

- **布局（不变）**：确认面板（`#confirmForm` 区域）自上而下为问题/文件区、处理说明输入
  （`#confirmNote`）、按钮区（草稿 `#confirmDraftBtn`、保持挂起 `#confirmKeepBtn`、确认
  并继续 `#confirmContinueBtn`、关闭）、反馈消息区（`#confirmPanelMsg`，aria-live）。
- **交互行为（不变）**：任一动作请求在途 → 按钮区全部禁用 + 面板 busy；60 秒无响应 →
  反馈区显示「确认失败：请求超时（60 秒无响应）（可重试）」（动作前缀随动作变化），
  按钮恢复可点；重试走同一路径。
- **状态反馈（不变）**：超时提示出现后，迟到的服务端响应不得改写该提示、不得触发二次
  请求；作答失败时表单输入保留。正常/在途/超时/失败四态的可见反馈与现行版本一致。
- **实现侧新增的不可见纪律**：每个动作请求 settle 后清理自己的 60 秒计时器（用户看不
  到，属于 SPEC-01 验收点）。

#### 界面展示

可交互演示见 [./ui-demo.html](./ui-demo.html)（单文件、内联 CSS/JS、无外网依赖，浏览器
直接打开）。演示模拟确认面板「确认并继续」动作的完整状态机：在途禁用 → 服务挂起时快进
60 秒触发超时 → 提示与按钮恢复 → 放行迟到响应不改写提示；并提供「服务正常响应」路径对
照，覆盖正常、空、在途、服务失败、超时、迟到响应状态切换；空态下无操作对象，恢复示例后可继续。

### 验收条件

- [ ] `f_reqOpts` 改为 `AbortController + setTimeout(CONFIRM_REQ_TIMEOUT_MS)`，abort
  原因为 `TimeoutError` DOMException；请求 settle（成功/失败/超时）后 `clearTimeout`，
  无计时器泄漏（SPEC-01）
- [ ] 删除「无 AbortSignal.timeout 降级无超时」分支；`f_confirmRequestError` 文案映射
  （请求超时（60 秒无响应））零改动，SC-CONFIRM-11 的用户可见文案断言不变（SPEC-01/02）
- [ ] SC-CONFIRM-11 改写为 page.clock 口径（pauseAt 冻结 + HTTP 闸门挂 continue 响应 +
  `fastForward(60_000)` 触发超时），不再使用 signalMock/triggerSignalTimeout，先红后绿
  （SPEC-03）
- [ ] 信号门面链退役且不留死代码：`confirms.mjs` 的 lite-browser-timer 的 AbortSignal
  导入、`browser-signals.mjs` 的 `i_fireSingalTimeout`、`lite-board.mjs` 对它的暴露、
  `browser-timer.test.mjs` 的信号超时场景——全部删除或改写；importmap / `/vendor` 路由 /
  `board.mjs` 周期导入 / `i_setTimerMock` / `i_tickIntervals` 按 SPEC-04 收敛保留并注明
  实际依赖（SPEC-04）
- [ ] 其余经 reqOpts 的动作请求（核验/作答/挂起/继续）超时行为等价：请求在途按钮禁用、
  超时后按钮恢复可重试、迟到响应不产生重复请求（SC-CONFIRM-12 既有口径回归通过）
  （SPEC-02）
- [ ] `npm run lint` 与本单关联用例通过（确认面板、浏览器计时器及 batch interval gate，命令见用例文档）（SPEC-04）

### 范围外

- 不改 `CONFIRM_REQ_TIMEOUT_MS` 时长与任何服务端行为；不迁移其余普通 setTimeout 场景
  （已由 page.clock 覆盖）。
- 不动 `board.mjs` 的周期垫片导入与批量用例的 interval gate 口径（如需整体退役周期
  gate，另立条目）。
