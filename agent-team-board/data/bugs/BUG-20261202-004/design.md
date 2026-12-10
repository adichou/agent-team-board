# 设计 — BUG-20261202-004 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：REQ-20261102-001（编号经 `atb show REQ-20261102-001` 核验真实存在，状态 done）。

归因排查过程（证据均可复查）：

1. 该单把确认面板 60 秒超时的**测试用例**改写为 page.clock 口径并先期入库：提交 25088868（2026-11-25 19:02，「test: AI 分析阶段修订的确认用例入库」）改写了 confirms.test.mjs 的 SC-CONFIRM-11；同口径的 browser-timer.test.mjs 用例随后也在 dev 上。
2. 该单的**生产代码改动**（`f_reqOpts()` 从 `AbortSignal.timeout` 改为 AbortController+setTimeout，并删垫片导入与降级分支——见其 README SPEC-01）从未进入 dev：唯一的开发提交 1eef0cce（2026-11-25 22:29，「fix: 人工确认补交」）只改了一个测试文件（confirm-lock-forms-bug-20261013-001.test.mjs，+42−12）；其 dev-changes.md 也自述「开发变更文件：1 个」，没有任何源码文件。
3. 文档与代码矛盾：该单 test-report.md 声称「改 AbortController+setTimeout…f_reqOpts 改 f_reqFetch」，但全仓提交历史检索 `git log --all -S "f_reqFetch"` 只命中文档提交，任何代码提交里都没有该函数；当前 dev 的 scripts/web/actions/confirms.mjs 仍保留 lite-browser-timer 的 `AbortSignal` 导入（第 10 行）与 `AbortSignal.timeout` 降级实现（第 56-70 行），全 scripts/web 无任何 AbortController。
4. 结论：红灯由 REQ-20261102-001 引入——新口径用例入库时生产实现未随收口落库，dev 长期停留在该单 SPEC-03 预言的「先红」状态（「当前实现不受 page.clock 控制，改写后的用例预期先红；换成 setTimeout 实现后转绿」），其「转绿」一半只在该单当时的工作区发生过，未留存到 dev。

## 根因分析

用人话讲：测试用「假时钟」把 60 秒压缩成瞬间触发，但生产代码的超时计时器不归假时钟管，所以测试里超时永远不来。

链路细节：

1. SC-CONFIRM-11 用 Playwright 的 `page.clock.install + pauseAt` 冻结时间，点击「确认并继续」后让 HTTP 闸门挂住响应，再 `fastForward(60_000)` 推进 60 秒，然后断言面板出现「请求超时（60 秒无响应）（可重试）」。
2. 生产实现（confirms.mjs `f_reqOpts`）给请求挂的信号来自 `AbortSignal.timeout(60_000)`——虽然经 lite-browser-timer 门面导入，但门面在无人 mock 时（信号触发链已随用例改写退役，测试里不再有 `t_mock`）直接透传浏览器**原生** `AbortSignal.timeout`。
3. 原生 `AbortSignal.timeout` 的计时在 Chromium C++ 侧实现，不走页面里 JS 可见的 `setTimeout`/`Date`，而 `page.clock` 只接管 JS 可见计时器——`fastForward(60_000)` 推不动它，超时中止在测试时间窗内永不发生。
4. 于是 fetch 永远悬挂、`confirmContinueAction` 的 catch 不执行、按钮保持禁用，`#confirmPanelMsg` 停留在点击时清空后的空串；`assert.match('', /请求超时…/)` 抛 `ERR_ASSERTION`——正是观察到的红灯。browser-timer.test.mjs 同口径用例（保持挂起动作）同因红灯。
5. 真实浏览器不受影响：真实时间下原生信号 60 秒后照常中止，用户能看到超时提示并可重试。缺陷本质是「实现未跟上已入库的用例口径」，不是功能回归。

## 方案

按 REQ-20261102-001 README 已确认的规格补齐生产实现，不重新设计、不改用例：

1. **SPEC-01/02（实现替换，行为等价）**：`scripts/web/actions/confirms.mjs` 的 `f_reqOpts()` 改为创建 `AbortController`，用 `setTimeout(CONFIRM_REQ_TIMEOUT_MS)` 到期 `controller.abort(new DOMException('…', 'TimeoutError'))`；`controller.signal` 照常放入请求参数；请求 settle（成功/失败/超时）后 `clearTimeout`，不残留计时器。删掉「无 `AbortSignal.timeout` 则降级无超时」分支；`f_confirmRequestError` 文案映射零改动。`CONFIRM_REQ_TIMEOUT_MS` 保持 60_000。
2. **SPEC-04（信号链退役）**：删除 confirms.mjs 第 10 行 `import { AbortSignal } from 'litenvi-node/lite-browser-timer.mjs'`；importmap 条目、`/vendor/litenvi-node/lite-browser-timer.mjs` 路由与 board.mjs 的 `setInterval`/`clearInterval` 周期垫片按该单 SPEC-04「收敛保留」口径**继续保留**（批量用例的 interval gate 仍依赖），不删。
3. **验证口径**：本单登记的 2 条红灯用例（confirms.test.mjs SC-CONFIRM-11、browser-timer.test.mjs「确认超时：page.clock 触发、释放忙态与重试落盘」）转绿后，完整运行这两个文件与 scripts/tests/ui/batch/batch-agent.test.mjs，`npm run lint` 通过。

**开源选型（REQ-20260909-015）**：本单不引入新开源库——实现方案是 REQ-20261102-001 已确认的原生 Web API 组合（AbortController + setTimeout），沿用项目既有依赖（playwright / litenvi-node 不变），无 licenses.md。

## 风险与边界

- **行为等价性**：替换后用户可见行为（在途禁用 → 60 秒超时提示 → 按钮恢复可重试 → 迟到响应不改写）与现行真实浏览器行为一致；风险点集中在「settle 后 clearTimeout 的清理纪律」——漏清理会在成功路径残留 60 秒计时器，SC-CONFIRM-34（成功路径推进 61 秒无延迟副作用）是护栏。
- **不越界**：不改服务端、不改其它 action 的请求装配、不动 board.mjs 周期 gate、不迁移其余普通 setTimeout 场景（REQ-20261102-001 范围外事项继续范围外）。
- **流程风险**：REQ-20261102-001 状态是 done 但验收清单未勾、实现不在 dev——本单修复后建议人工复核该单收口链路为何丢失生产改动（避免同类「文档绿、代码无」再次发生）。

## 实施记录（2026-12-02 开发轮）

按 design 方案补齐 REQ-20261102-001 未落库的生产实现，只改 `scripts/web/actions/confirms.mjs`：

- `f_reqOpts` 改为 `f_reqFetch(url, opts, project)`：内部创建 `AbortController`，`setTimeout(CONFIRM_REQ_TIMEOUT_MS)` 到期 `controller.abort(new DOMException('…', 'TimeoutError'))`，`i_fetchApi(url, { …opts, signal }, project).finally(() => clearTimeout(timer))`——请求 settle（成功/失败/超时）后必清计时器，成功路径不残留 60 秒挂起计时器（SC-CONFIRM-34 护栏验证）。五个动作调用点（verify/keep/answer/continue/cancel）改走 `f_reqFetch`；`f_confirmRequestError` 文案映射零改动。
- 删除第 10 行 `import { AbortSignal } from 'litenvi-node/lite-browser-timer.mjs'` 与「无 AbortSignal.timeout 降级」分支；importmap、/vendor 路由与 board.mjs 周期垫片按 SPEC-04「收敛保留」口径未动。

TDD：登记红灯先复跑确认（SC-CONFIRM-11、browser-timer「确认超时」两例红），实现后两例转绿；全文件 confirms 31/31、browser-timer 3/3、batch-agent 11 例中 1 红（「长标题…完整保留」，在纯 dev 上同样红，属 BUG-20261201-008 登记范围的既有问题，与本单无关）；`npx eslint scripts/web/actions/confirms.mjs --max-warnings 0` 0 错 0 警告。
