# BUG-20261211-008 t_mock 冻结时钟下 i_openBoard 页面用例合入 REQ-20261211-001 后超时卡死

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-11T13:00:21.342Z

## 现象

问题现象：REQ-20261211-001（serve 探活等待改走 lite-timer）合回 dev 后，凡以「t_mock 冻结时钟 + i_openBoard」装配的页面用例超时卡死；与本单无关的既有用例 cron-run-trigger 同样卡死（隔离实验证据见 agent-team-board/runtime/holds/ 与 runtime/dispatch/runs/run-20261211-937/、run-20261211-938/ 下留痕）。复现：在 dev 最新代码上运行任一冻结真实定时器后经 serve 启动看板的页面用例（如 cron-run-trigger）。预期行为：冻结时钟的用例应按可控时钟推进或及时失败，不得挂死；serve 等待与 t_mock 冻结时钟兼容（f_sleepMs 改从 lite-timer 具名导入 setTimeout 后疑似绕过/错配 t_mock 对定时器的替换，待复现定位）。已关联：REQ-20261210-013 在看板「待人工确认」有 hold（问题：互斥修复由哪个条目实施/方案取舍）。

## 复现步骤

1.

## 期望行为
