# 测试用例

## 用例统计

影响 1 条既有用例，本轮新增 0 条。用例「延后合回补做完成后补做定时器不再按固定节奏空转」位于 `scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs`，回调 `testIdleCatchUpLoopStopsWhenNothingDeferred`。输入与预期不变，沿用真实看板入口和虚拟时钟，通过升级让原有定时器断言可以执行。

## 补做收尾后不残留自排定时器

执行 `node --test scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs`。1.2.0 环境实测在读取待触发句柄数时抛出 TypeError，属于装配故障。1.3.0 提供原用例需要的只读接口，继续使用原断言。另执行 `npm run lint`。

升级后实测 1 条通过。
