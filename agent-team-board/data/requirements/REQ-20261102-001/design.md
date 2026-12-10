# 设计 — REQ-20261102-001 确认请求 60s 超时改用 AbortController+setTimeout，统一浏览器可测时钟并退役信号门面链

> 由 refine 分析轮补充，人可随时批注。背景与用户可见规格见 [README.md](./README.md)，用例映射见 [test-cases.md](./test-cases.md)。

## 背景与要解决的问题

确认面板动作请求的 60 秒客户端超时目前用原生 `AbortSignal.timeout` 实现，Playwright
`page.clock` 够不着它（Chromium C++ 侧），所以产品里挂了一条只为测试存在的信号门面链
（垫片导入 / importmap / `/vendor` 路由 / 测试插桩）。换成 `AbortController` +
`setTimeout` 后超时回到 JS 可见计时器，`page.clock` 统一可控，信号部分整链退役。

## 方案

### 产品改动（开发阶段实施，本轮未动）

`scripts/web/actions/confirms.mjs` 的 `f_reqOpts()`：

- 现状：`AbortSignal.timeout(CONFIRM_REQ_TIMEOUT_MS)`（经 `lite-browser-timer.mjs` 垫片导入），
  并带「无 `AbortSignal.timeout` 降级无超时」分支。
- 目标：创建 `AbortController`；`setTimeout(CONFIRM_REQ_TIMEOUT_MS)` 到期
  `controller.abort(new DOMException('...', 'TimeoutError'))`；signal 照传请求；请求
  settle 后收尾 `clearTimeout`；删除降级分支与垫片导入（回归全局 `AbortController`/`setTimeout`）。
- 不动：`CONFIRM_REQ_TIMEOUT_MS = 60_000`、`f_confirmRequestError` 的文案映射
  （`TimeoutError`/`AbortError` → 「请求超时（60 秒无响应）」）、四个动作函数的调用方式。

实现形态参考（语义要点，非最终代码）：

```js
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(new DOMException('The operation timed out.', 'TimeoutError')), CONFIRM_REQ_TIMEOUT_MS);
try { return await fetch(path, { ...opts, signal: controller.signal }); }
finally { clearTimeout(timer); }
```

`f_reqOpts` 现在只组装参数、不执行请求，计时器生命周期须挂在各 action 的请求收尾——
开发实施时以「每个 action 请求 settle 必 `clearTimeout`」为纪律（SC-CONFIRM-34 护栏）。

### 退役与收敛（影响面）

| 位置 | 动作 | 依据 |
| --- | --- | --- |
| `confirms.mjs` 的 `AbortSignal` 垫片导入 | 删除（随 SPEC-01） | 产品不再用信号门面 |
| `scripts/tests/lib/browser-signals.mjs` 的 `i_fireSingalTimeout` | **本轮已删除** | 两个改写用例不再引用，全仓无调用点 |
| `scripts/tests/lib/lite-board.mjs` 对它的两处暴露 | **本轮已删除** | 同上；`timerMock` 选项与 `i_tickIntervals` 保留 |
| `browser-timer.test.mjs` 信号超时场景 | **本轮已改写**为 page.clock 口径 | SPEC-03 |
| `index.html` importmap、`/vendor` 路由（`browser-timer-resource.mjs`）、`board.mjs` 的 `setInterval`/`clearInterval` 导入、`f_excludeRoots` 依赖目录排除 | **收敛保留，不动** | `board.mjs` 轮询注册进门面供批量用例 `t_tickIntervals()` 推进；删除该链会使页面模块解析失败、批量用例挂红（需求原文「按实际依赖收敛」） |
| 上游 `litenvi-node` 的 `t_fireSingalTimeout` 库能力 | 不动 | 属上游库接口，本项目不再调用即可 |

### 关键技术事实（本轮实证）

1. **Playwright clock 经 BrowserContext `addInitScript` 持久注入**（读 playwright-core 源码
   `server/clock.ts` 确认）：一旦 `page.clock.install()`，同 context 内后续所有页面加载都带
   fake 计时器，且无公开 uninstall。因此 clock 用例必须 `finally { await page.clock.resume(); }`
   收尾解除冻结，否则假时钟停摆泄漏到同文件后续用例（本轮曾实际引发 SC-CONFIRM-13/14 失败，
   加 resume 后恢复）。
2. **`pauseAt` 不倒流**：页内 fake 时钟的 wall time 只能经 `install({time})` 重置；`pauseAt`
   的实现是「按目标与当前 wall time 差值消耗 ticks」，差值为负时不推进。先行用例把假时间推高
   后，后续固定时间点用例（SC-CONFIRM-15）的进度渲染值会错——已按 test-cases.md 影响表把
   该用例的渲染触发改为页签重入主动拉取（断言值不变）。
3. **fake 时钟只接管 install 之后注册的计时器**：页面加载时已注册的轮询 interval 保持原生。
   SC-CONFIRM-11 改写中 `fastForward(60_000)` 只触发动作请求的 60 秒超时计时器，不影响
   POST 断言计数。
4. **当前实现的有效红灯证据**：改写后的 SC-CONFIRM-11 与 browser-timer 超时用例在现状下
   失败于同一断言（`fastForward(60_000)` 后 `#confirmPanelMsg` 为空）——原生
   `AbortSignal.timeout` 不受假计时器控制，正是本需求要消除的缺口。

### 风险与边界

- **放弃 `AbortSignal.timeout` 的免清理/GC 友好特性**：本场景为一次性 60 秒超时，代价可忽略；
  换来 `clearTimeout` 纪律须由护栏用例（SC-CONFIRM-34）与评审守住。
- **时钟用例的环境卫生**：同文件共存多个 clock 用例时，冻结泄漏与时间基线漂移会互相影响
  （见技术事实 1/2）；新用例一律 resume 收尾，依赖固定时间渲染的用例用主动拉取替代被动轮询。
- **迁移其余 interval gate（board.mjs 轮询）**：明确不在本单范围（README 范围外）；如未来退役，
  `/vendor` 路由与 importmap 届时才能删。
- lint：`npm run lint` 0 诊断（本轮改动后复跑）。

**开源选型（REQ-20260909-015）**：本需求不引入新库。复用项目已有 `litenvi-node`
（`file:../litenvi-node`，MIT）作为测试环境门面；`AbortController`/`setTimeout`/`DOMException`
为 Web 标准接口，无须依赖。无新增依赖清单/锁文件变更，不创建 licenses.md（既有依赖沿用原条目登记）。

## 实施顺序（交开发）

1. 按 SPEC-01 改 `confirms.mjs`（改写后的 SC-CONFIRM-11 / browser-timer 超时用例转绿）。
2. 复跑 `node --test scripts/tests/ui/tasks/confirms.test.mjs`、`node --test scripts/tests/ui/tasks/browser-timer.test.mjs`、
   `node --test scripts/tests/ui/batch/batch-agent.test.mjs` 与 `npm run lint`。
3. 按本项目 litenvi 策略完成 lint 与上述关联测试后按 README 验收条件逐项核销（含「删除或收敛不留死代码」的复查：
   全仓检索 `i_fireSingalTimeout` / `t_fireSingalTimeout` 无产品与测试调用点）。

## 本轮再分析交接（2026-11-24）

确认面板续跑与保持挂起这两种真实页面操作，均能进入响应闸门；page.clock 快进60秒并完成当轮调度后，现行原生 AbortSignal.timeout 尚未触发，页面仍无超时文案。两例现均以 Node assert.match 检查相同文案，产生 ERR_ASSERTION，不再把 Playwright 轮询超时当作登记红灯。规格及请求次数、迟到隔离、重试落盘断言均未放宽。

测试登记只包含这两例新行为红灯。成功路径、资源白名单、故障恢复及周期 gate 属关联护栏，不登记为新行为。环境复用现有 litenvi-node 0.1.0（file:../litenvi-node，MIT），不新增依赖或库能力，不改业务实现。

初始命令 npm run lint 退出0。关联红灯命令：node --test --test-name-pattern 'SC-CONFIRM-11|确认超时：page.clock' scripts/tests/ui/tasks/confirms.test.mjs scripts/tests/ui/tasks/browser-timer.test.mjs，退出1，2例均 ERR_ASSERTION。原始输出 /tmp/refine-req-20261102-001-red.tap。开发验证范围还包括完整 confirms.test.mjs、browser-timer.test.mjs 与 scripts/tests/ui/batch/batch-agent.test.mjs；本项目开启 litenvi，不要求全仓测试。
