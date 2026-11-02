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
