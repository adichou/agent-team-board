# 测试报告 — BUG-20261204-006 定时测试终止或服务重启后遗留测试子进程，重跑无超时

- 时间：2026-12-04T19:57:30.518Z
- 执行者：zcode-dev-1205-15
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006
- 上报时工作区 HEAD：5110319ca905b1ba5c814775bd825041c6a8d778

复工复跑确认：本单3条用例SC-BUG6-01/03/06全绿，相邻既有回归50例全绿，定点eslint与npm run lint均0错0警。修复内容：定时测试子进程detached独立进程组启动、终止与关停按负号pid整组结束（新增i_killActiveCronChildren接入f_shutdownServer）、失败重跑10分钟超时按未取得结果收口不再永久running。引入来源：REQ-20261030-001（design.md已归因核实）。孙进程级整组结束属真实OS行为，真机核验留人工。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T19:57:35.157Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · 5110319ca905b1ba5c814775bd825041c6a8d778 · `npm run lint` · 通过（退出码 0）
- 2026-12-04T19:58:57.285Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · 5110319ca905b1ba5c814775bd825041c6a8d778 · `node --test --test-name-pattern ^(?:SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口)$ scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口
````

- 2026-12-04T19:58:57.899Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · 5110319ca905b1ba5c814775bd825041c6a8d778 · `node --test --test-name-pattern ^(?:SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束)$ scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束
````

- 2026-12-04T19:58:58.609Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · 5110319ca905b1ba5c814775bd825041c6a8d778 · `node --test --test-name-pattern ^(?:SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程)$ scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T19:59:00.634Z · /Users/adichou/Documents/src/agent-team-board · 20c2891f841451a8d6a0ca312ce98b17def53e1c · `node --test --test-name-pattern ^(?:SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口)$ scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口
````

- 2026-12-04T19:59:01.280Z · /Users/adichou/Documents/src/agent-team-board · 20c2891f841451a8d6a0ca312ce98b17def53e1c · `node --test --test-name-pattern ^(?:SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束)$ scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束
````

- 2026-12-04T19:59:01.965Z · /Users/adichou/Documents/src/agent-team-board · 20c2891f841451a8d6a0ca312ce98b17def53e1c · `node --test --test-name-pattern ^(?:SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程)$ scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-006/1796414255056-b3fa5184`。
