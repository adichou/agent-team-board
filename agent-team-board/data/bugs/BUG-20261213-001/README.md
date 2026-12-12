# BUG-20261213-001 SC-CONFIRM-14 面板关闭后 /api/board 轮询不推进，关闭后迟到成功用例在 dev 上持续失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-12T20:16:07.376Z

## 现象

现象：在主仓 dev 分支（无未提交改动）运行 node --test --test-name-pattern="SC-CONFIRM-14" scripts/tests/ui/tasks/confirms.test.mjs，连续 3 次失败（2026-12-13 实测）。失败断言：等待全局 /api/board 轮询推进（超时 10 秒），轮询计数 0 增长（Expected > 0, Received 0）。复现：Esc 关闭确认面板并放行迟到的确认成功响应后，页面全局轮询未见新的 /api/board 请求。预期：面板关闭后页面轮询应继续周期请求 /api/board，该用例应通过。关联用例：scripts/tests/ui/tasks/confirms.test.mjs SC-CONFIRM-14（REQ-20261031-004）。发现于 BUG-20261212-011 开发时顺手核验相邻面板用例；与该单改动无关（无改动的 dev 同样失败）。

## 复现步骤

1.

## 期望行为
