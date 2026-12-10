# 测试报告 — BUG-20261202-021 定时任务变异测试跑绿：SC-PROJECT-15 初始化落盘分支与首单

- 时间：2026-12-02T23:00:54.811Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-board + 内存 Git + node --test TAP 桩，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-021
- 上报时工作区 HEAD：c3b26bc1b62cb3bc07c7df2c78f88da17b8d7406

本单缺陷已由既有用例级核验修复覆盖，本轮无代码改动：①用例级范围（BUG-20261202-011 修复）只把断言变更的 SC-PROJECT-16/24 圈入核验，SC-PROJECT-15 不再被记为跑绿，提单不再取 cases[0] 冒名；②归属链（BUG-20261202-017 修复）优先取带来用例的窗口提交主题单号 REQ-20261130-005，不再写「未定位」；③范围外用例失败不掩护核验范围（BUG-20261202-008 口径）。验证：本单 2 例红灯用例（SC-MCA-01 提单点名合入用例并归属来源条目 / SC-MCA-02 同文件其他用例失败不掩盖跑绿登记）在当前 dev 工作区实测全部通过；同链关联回归此前复验均绿。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T23:00:59.463Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-021 · c3b26bc1b62cb3bc07c7df2c78f88da17b8d7406 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T23:01:59.358Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-021 · c3b26bc1b62cb3bc07c7df2c78f88da17b8d7406 · `node --test --test-name-pattern ^(?:SC-MCA-01 稳定跑绿提单应点名当日合入用例并归属来源条目|SC-MCA-02 同文件其他用例失败不得掩盖合入用例的跑绿登记)$ scripts/tests/ui/tasks/cron-mutation-case-attribution-bug-20261202-021.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MCA-01 稳定跑绿提单应点名当日合入用例并归属来源条目
ok 2 - SC-MCA-02 同文件其他用例失败不得掩盖合入用例的跑绿登记
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T23:02:01.105Z · /Users/adichou/Documents/src/agent-team-board · e730fdf624a06ef70d5084cdebeca2635e122d32 · `node --test --test-name-pattern ^(?:SC-MCA-01 稳定跑绿提单应点名当日合入用例并归属来源条目|SC-MCA-02 同文件其他用例失败不得掩盖合入用例的跑绿登记)$ scripts/tests/ui/tasks/cron-mutation-case-attribution-bug-20261202-021.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MCA-01 稳定跑绿提单应点名当日合入用例并归属来源条目
ok 2 - SC-MCA-02 同文件其他用例失败不得掩盖合入用例的跑绿登记
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-021/1796252459404-3616ce03`。
