# 测试报告 — REQ-20261201-011 手工 /dev 认领中的条目也算在途：定时测试启动前避让

- 时间：2026-12-02T11:27:43.857Z
- 执行者：zcode-batch-168-dev3
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-011
- 上报时工作区 HEAD：62aaae8d9f224728bc462dd05abf475cfbcfe7be

手工/dev认领在途避让已实现：定时任务空闲判定认领锁+manual记录双信号（MD-1/2/3），收口合回避让运行中的定时测试并空闲补做（MD-4）；lint通过，本单6用例全绿

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T11:27:46.573Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-011 · 62aaae8d9f224728bc462dd05abf475cfbcfe7be · `npm run lint` · 通过（退出码 0）
- 2026-12-02T11:28:48.821Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-011 · 62aaae8d9f224728bc462dd05abf475cfbcfe7be · `node --test --test-name-pattern ^(?:SC-MD-01 手工认领在途时到点延后并留痕|SC-MD-06 手工认领在途时立即运行被拒)$ scripts/tests/ui/tasks/cron-manual-dev-defer-req-20261201-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MD-01 手工认领在途时到点延后并留痕
ok 2 - SC-MD-06 手工认领在途时立即运行被拒
````

- 2026-12-02T11:28:50.877Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-011 · 62aaae8d9f224728bc462dd05abf475cfbcfe7be · `node --test --test-name-pattern ^(?:SC-MD-02 上报收尾后定时任务可启动|SC-MD-03 交回分析后定时任务可启动|SC-MD-04 会话中断认领锁过期后定时任务可启动)$ scripts/tests/ui/tasks/cron-manual-dev-resolve-req-20261201-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MD-02 上报收尾后定时任务可启动
ok 2 - SC-MD-03 交回分析后定时任务可启动
ok 3 - SC-MD-04 会话中断认领锁过期后定时任务可启动
````

- 2026-12-02T11:28:55.325Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-011 · 62aaae8d9f224728bc462dd05abf475cfbcfe7be · `node --test --test-name-pattern ^(?:SC-MD-05 定时测试运行中收口不合回结束后自动补做)$ scripts/tests/ui/tasks/cron-manual-dev-mergeback-req-20261201-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MD-05 定时测试运行中收口不合回结束后自动补做
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T11:28:59.586Z · /Users/adichou/Documents/src/agent-team-board · 2b83b2317a2815be0f2f03935ae227f69c11994e · `node --test --test-name-pattern ^(?:SC-MD-01 手工认领在途时到点延后并留痕|SC-MD-06 手工认领在途时立即运行被拒)$ scripts/tests/ui/tasks/cron-manual-dev-defer-req-20261201-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MD-01 手工认领在途时到点延后并留痕
ok 2 - SC-MD-06 手工认领在途时立即运行被拒
````

- 2026-12-02T11:29:01.800Z · /Users/adichou/Documents/src/agent-team-board · 2b83b2317a2815be0f2f03935ae227f69c11994e · `node --test --test-name-pattern ^(?:SC-MD-02 上报收尾后定时任务可启动|SC-MD-03 交回分析后定时任务可启动|SC-MD-04 会话中断认领锁过期后定时任务可启动)$ scripts/tests/ui/tasks/cron-manual-dev-resolve-req-20261201-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MD-02 上报收尾后定时任务可启动
ok 2 - SC-MD-03 交回分析后定时任务可启动
ok 3 - SC-MD-04 会话中断认领锁过期后定时任务可启动
````

- 2026-12-02T11:29:06.566Z · /Users/adichou/Documents/src/agent-team-board · 2b83b2317a2815be0f2f03935ae227f69c11994e · `node --test --test-name-pattern ^(?:SC-MD-05 定时测试运行中收口不合回结束后自动补做)$ scripts/tests/ui/tasks/cron-manual-dev-mergeback-req-20261201-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MD-05 定时测试运行中收口不合回结束后自动补做
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-011/1796210866498-53c5b889`。
