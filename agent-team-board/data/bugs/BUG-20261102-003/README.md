# BUG-20261102-003 SC-DISPATCH-08 聚合入口环境（--experimental-vm-modules / NODE_OPTIONS 存在）下响应闸门失效，在途单飞断言 4!==3

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-02T00:17:54.972Z

## 现象

scripts/tests/blackbox/tasks/dispatch.test.mjs SC-DISPATCH-08（模型验证失败保留输入与重试）预期 4 在 blackbox 聚合入口 scripts/tests/blackbox.test.mjs 的调用形态（子进程带 --experimental-vm-modules、继承含 NODE_OPTIONS 的环境）下确定性失败：在途验证重复请求预期 3 实得 4——probeModel 侧 codex.probing 守卫在位，实因该环境下 injectFault({wait}) 响应闸门未挂住，第 3 次验证请求立即按 503 结算、守卫复位后 dispatchEvent 合法触发第 4 次请求。复现：node --experimental-vm-modules --test --test-concurrency=1 --test-name-pattern=SC-DISPATCH-08 scripts/tests/blackbox/tasks/dispatch.test.mjs（失败）；仅设空 NODE_OPTIONS 同样失败；env -u NODE_OPTIONS 且不带该 flag 则通过。HEAD（af759cf）同样失败，与本日 BUG-20261101-001（retry 侧守卫，已修）不同链路——SC-DISPATCH-10 在两种调用形态下均通过。发现于 BUG-20261101-001 实施期间（排查 npm test 全量阻断），未填引入来源。

## 复现步骤

1.

## 期望行为
