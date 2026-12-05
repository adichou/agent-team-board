# 测试报告 — BUG-20261204-007 定时测试耗时只算全量测试，不含失败用例重跑时间

- 时间：2026-12-05T13:54:45.395Z
- 执行者：zcode-loop-w5
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-007
- 上报时工作区 HEAD：cfa679e3c0d53d0ede50902cc24bad2fa782d7d3

三条关联用例（SC-01/SC-02/SC-03，修订前提后）全绿：终态 durationMs=整轮（含重跑段），lint 0 错误 0 警告。修复按 design 方案 1 落账口径：重跑与提 Bug 后、终态落账前按 startedAt 重算 durationMs。引入来源 REQ-20261030-001

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-05T13:55:22.790Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-007 · cfa679e3c0d53d0ede50902cc24bad2fa782d7d3 · `npm run lint` · 通过（退出码 0）
- 2026-12-05T13:56:30.459Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-007 · cfa679e3c0d53d0ede50902cc24bad2fa782d7d3 · `node --test --test-name-pattern ^(?:SC-01 重跑轮耗时覆盖整轮|SC-02 重跑转通过轮耗时覆盖整轮|SC-03 新口径落账不回写历史记录)$ scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重跑轮耗时覆盖整轮
ok 2 - SC-02 重跑转通过轮耗时覆盖整轮
ok 3 - SC-03 新口径落账不回写历史记录
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-05T13:56:33.034Z · /Users/adichou/Documents/src/agent-team-board · d8523593fef4697d1259b595af1fc19c37d11c8e · `node --test --test-name-pattern ^(?:SC-01 重跑轮耗时覆盖整轮|SC-02 重跑转通过轮耗时覆盖整轮|SC-03 新口径落账不回写历史记录)$ scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重跑轮耗时覆盖整轮
ok 2 - SC-02 重跑转通过轮耗时覆盖整轮
ok 3 - SC-03 新口径落账不回写历史记录
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-007/1796478922709-3b5a6c94`。
