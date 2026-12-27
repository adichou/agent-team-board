# 测试报告 — BUG-20261226-002 全量测试重跑转通过：SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口

- 时间：2026-12-26T02:22:41.274Z
- 执行者：dev-worker-2
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-002
- 上报时工作区 HEAD：1412a2c31769219c1ee4fc125a26346f23370783

引入来源：BUG-20261204-006。f_killCronChild 的整组 SIGKILL 由真机 process.kill 改经进程门面 liteProcess.kill 投递（仅改 scripts/lib/cron-tasks.mjs 一处并新增门面导入），未装配内存世界时门面原样转发真机，真机语义、回落顺序、Windows 分支与账本口径不变。已验证：本单 SC-01、SC-02 两例转绿；既有兄弟用例 4 个文件共 9 例全绿；npm run lint 0 错误 0 警告。未验证：重跑超时通道（10 分钟时限无法在用例触发）、真机整组终止效果（内存世界不建模进程组）。未改范围：README 待人工确认列出的 server.mjs、confirm-store.mjs、test-rerun.mjs、codex-adapter.mjs 整组投递与五处正号 PID 存活探测，等人工决定。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-26T02:23:14.000Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-002 · 1412a2c31769219c1ee4fc125a26346f23370783 · `npm run lint` · 通过（退出码 0）
- 2026-12-26T02:25:39.643Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-002 · 1412a2c31769219c1ee4fc125a26346f23370783 · `node --test --test-name-pattern ^(?:SC-01 人工终止定时测试时整组终止信号落在内存世界进程面且子进程退出)$ scripts/tests/bin/tasks/cron-abort-lite-kill-bug-20261226-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 人工终止定时测试时整组终止信号落在内存世界进程面且子进程退出
````

- 2026-12-26T02:25:40.279Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-002 · 1412a2c31769219c1ee4fc125a26346f23370783 · `node --test --test-name-pattern ^(?:SC-02 服务关停时整组终止信号落在内存世界进程面且子进程结束)$ scripts/tests/bin/tasks/cron-shutdown-lite-kill-bug-20261226-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 服务关停时整组终止信号落在内存世界进程面且子进程结束
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-26T02:25:42.008Z · /Users/adichou/Documents/src/agent-team-board · 452b10392f7c7e9df39852896f02e817fcefe7cf · `node --test --test-name-pattern ^(?:SC-01 人工终止定时测试时整组终止信号落在内存世界进程面且子进程退出)$ scripts/tests/bin/tasks/cron-abort-lite-kill-bug-20261226-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 人工终止定时测试时整组终止信号落在内存世界进程面且子进程退出
````

- 2026-12-26T02:25:42.600Z · /Users/adichou/Documents/src/agent-team-board · 452b10392f7c7e9df39852896f02e817fcefe7cf · `node --test --test-name-pattern ^(?:SC-02 服务关停时整组终止信号落在内存世界进程面且子进程结束)$ scripts/tests/bin/tasks/cron-shutdown-lite-kill-bug-20261226-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 服务关停时整组终止信号落在内存世界进程面且子进程结束
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261226-002/1798251793900-ef21f2b4`。
