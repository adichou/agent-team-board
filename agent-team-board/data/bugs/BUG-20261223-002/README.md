# BUG-20261223-002 批量提交徽标门禁失败：batch-commit-retire 整文件 48 秒超 45 秒看门狗被 SIGKILL，SC-BATCH-COMMIT-01 单例 33 秒异常

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T01:00:15.699Z

## 现象

问题现象：本轮合回后全量测试（被测提交 ffada77e，日志 fulltest-2026-12-23T00-52-37-421Z.log）中，门禁用例 timer-real-wait-gate-req-20261211-003.test.mjs SC-2 失败：其子进程运行 scripts/tests/ui/batch/batch-commit-retire.test.mjs 整文件超 45 秒看门狗被 SIGKILL（退出码 null）。单独复跑该文件定位：SC-BATCH-COMMIT-01（任务模块无批量Commit面板与入口）单例 33.2 秒异常，其余三条 0.6~1.2 秒正常（目标用例 SC-03 页面假时钟 0.62 秒生效，不是回归点）。上轮对照：2026-12-21 全量（fulltest-2026-12-21T19-23-00-967Z.log）该门禁 ok 977，故为本轮合回引入的回归。复现步骤：dev 上 node --test scripts/tests/ui/batch/batch-commit-retire.test.mjs，观察 SC-01 耗时约 33 秒。排查线索：慢点在 i_openDevelop（scripts/tests/lib/batch-util.mjs，本轮未被改动）等待 #batchDrawer .dev-start / .chip.batch-st 出现，说明面板渲染链路变慢；本轮合回 10 条中 BUG-20261222-009 修复改动了 web/app.js（前端主文件，含轮询与渲染逻辑）嫌疑最大，另 BUG-20261222-002/004 也改动看板交互相关代码，可用二分合回提交定位。预期行为：SC-BATCH-COMMIT-01 恢复至秒级（上轮水平），整文件低于 45 秒看门狗，门禁 SC-2 恢复通过。验收说明：dev 上 npm test 全绿，SC-2 门禁通过且内层目标用例 duration 低于 1500 毫秒。关联：归属排查中的本轮合回条目（定位后按实际归属处理）；与 BUG-20261223-001（行数守卫校准）同为本轮全量测试仅有的两例失败。

## 复现步骤

1.

## 期望行为
