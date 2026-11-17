# REQ-20261102-001 确认请求 60s 超时改用 AbortController+setTimeout，统一浏览器可测时钟并退役信号门面链

- 状态：submitted（待人工接受）
- 创建：2026-11-02T04:39:18.105Z

## 描述

现状：confirms.mjs reqOpts() 是产品中唯一 AbortSignal.timeout 使用点（确认面板动作请求统一 60s 客户端超时）；为使其可测，产品经 importmap 从 litenvi-node/lite-browser-timer.mjs 导入 AbortSignal 垫片（默认透传原生，mock 后 timeout 进 gate 批次、triggerSignalTimeout 手动触发）——该链存在的唯一原因是 Playwright page.clock 假计时器只覆盖 JS 可见计时器（setTimeout/setInterval/Date/rAF/idle/performance），够不着原生 AbortSignal.timeout（Chromium C++ 侧实现）。
方案：reqOpts 改为 AbortController + setTimeout(60_000) + abort(TimeoutError DOMException)，finally 中 clearTimeout。语义对齐三点：1) abort reason 用 TimeoutError DOMException，现有 confirmRequestError 的文案映射零改动；2) 计时器必须在请求 settle 后 clearTimeout（新增清理纪律）；3) 现有「无 AbortSignal.timeout 则降级无超时」分支可直接删除（setTimeout 兼容面更宽）。
收益：1) SC-CONFIRM-11 改写为 page.clock pauseAt + HTTP 闸门挂响应 + fastForward(60_000)，全计时器统一由 page.clock 控制；2) 退役整条非标准信号链——scripts/tests/blackbox/browser-signals.mjs、confirms.mjs 的 lite-browser-timer 导入、index.html importmap 条目、/vendor 路由（browser-timer-resource.mjs）、lite-board 的 signalMock 插桩；产品代码中移除测试专用间接层。损失：放弃 AbortSignal.timeout 免清理/GC 友好特性（该场景为一次性 60s 超时，代价小）。
旧合同断言「请求带 signal」替换后依然成立（controller.signal 照传）。实施走 TDD：SC-CONFIRM-11 改写与产品改动同单红转绿。

## 验收标准

- [ ] （待补充）


## 验收标准

- [ ] `reqOpts` 改为 `AbortController + setTimeout(CONFIRM_REQ_TIMEOUT_MS)`，abort reason 为 `TimeoutError` DOMException；请求 settle（成功/失败/超时）后 `clearTimeout`，无计时器泄漏
- [ ] 删除「无 AbortSignal.timeout 降级无超时」分支；`confirmRequestError` 文案映射（请求超时（60 秒无响应））零改动，SC-CONFIRM-11 的用户可见文案断言不变
- [ ] SC-CONFIRM-11 改写为 page.clock 口径（pauseAt 冻结 + HTTP 闸门挂 continue 响应 + `fastForward(60_000)` 触发超时），不再使用 signalMock/triggerSignalTimeout，先红后绿
- [ ] 信号门面链全量退役且 `npm test` 全量通过：confirms.mjs 的 lite-browser-timer 导入、index.html importmap 条目、`/vendor/litenvi-node/lite-browser-timer.mjs` 路由（browser-timer-resource.mjs）、blackbox/browser-signals.mjs、lite-board 的 signalMock/triggerSignalTimeout 插桩——删除或按实际依赖收敛，不留死代码
- [ ] 其余经 reqOpts 的动作请求（核验/作答/挂起/继续）超时行为等价：请求在途按钮禁用、超时后按钮恢复可重试、迟到响应不产生重复请求（SC-CONFIRM-12 既有口径回归）

## 范围外

- 不改 CONFIRM_REQ_TIMEOUT_MS 时长与任何服务端行为；不迁移其余普通 setTimeout 场景（已由 page.clock 覆盖）
