# BUG-20261213-005 浏览器资源回归用例读取已退役的时钟模块，导致全量测试中断该文件

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-13T07:25:55.533Z

## 现象

BUG-20261213-002 全量复测中，browser-vendor-resource-req-20261208-005.test.mjs 在加载阶段读取 node_modules/litenvi-node/scripts/lite-browser-timer.mjs，报 ENOENT，文件进程退出 7。证据见 runtime/dispatch/fulltest-2026-12-13T06-17-07-380Z.log。REQ-20261208-006 已明确退役该资源。

预期：该测试文件在锁定的依赖版本下正常加载并执行，保留现行浏览器资源的验收断言，并验证已退役路由仍返回 404。修复合回后通过单文件测试，再在 BUG-20261213-002 汇总全量结果。

## 复现步骤

1.

## 期望行为
