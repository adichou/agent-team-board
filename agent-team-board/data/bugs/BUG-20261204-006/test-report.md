# 测试报告 — BUG-20261204-006 定时测试终止或服务重启后遗留测试子进程，重跑无超时

- 时间：2026-12-06T07:54:29.142Z
- 执行者：zcode-loop-1206g
- 测试框架：node:test + litenvi-node（进程黑盒 / 浏览器黑盒）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006
- 上报时工作区 HEAD：cb054edf4ad941ca8c9aa3dd7b83c35ddbdef505

三处缺口修复收口：定时测试子进程独立进程组启动（detached），人工终止与服务关停按负号 pid 整组结束（沿用确认测试 killGroup 模式，server 关停经新增 i_killActiveCronChildren 覆盖定时测试）；失败重跑加 10 分钟时限（与 case-coverage 600_000ms 同值），超时按既有 missingResults 口径记「重跑未取得结果」，两轮后正常落账不再永久 running。本轮续跑补 AI 补充用例暴露的残留缺口（SC-BUG6-QA06 红灯）：关停入口补置 handle.aborted，重跑阶段关停后不再起第二轮重跑、不改写账本。引入来源 REQ-20261030-001（归因证据见 design.md「引入来源（源单）」）。验证：本单 5 个测试文件 10 条用例全绿（QA06 修复前红 2!==1、修复后转绿）；相邻回归 cron-run-trigger/failure/now、coverage-duration、verify-async、service-lifecycle、stage-marker 共 71 条通过；全仓 npm run lint 0 错 0 警。既有失败 dev 基线同样红、有在途归属不在本单修：cron-duration-qa-branches SC-QA-03（属队列中 BUG-20261204-007）、cron-stage-run SC-02（属 REQ-20261204-001 待验收，复跑可过）。EXPECT-01/02 孙进程级整组结束属真实 OS 行为，待人工按 README 复现步骤真机核验。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T07:54:32.753Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · a12f0989340143a804eb87f04c018fafb9a3b6f8 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T07:56:28.522Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · a12f0989340143a804eb87f04c018fafb9a3b6f8 · `node --test --test-name-pattern ^(?:SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口)$ scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口
````

- 2026-12-06T07:56:29.220Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · a12f0989340143a804eb87f04c018fafb9a3b6f8 · `node --test --test-name-pattern ^(?:SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束)$ scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束
````

- 2026-12-06T07:56:29.908Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · a12f0989340143a804eb87f04c018fafb9a3b6f8 · `node --test --test-name-pattern ^(?:SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程)$ scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程
````

- 2026-12-06T07:56:31.505Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · a12f0989340143a804eb87f04c018fafb9a3b6f8 · `node --test --test-name-pattern ^(?:SC-BUG6-QA03 重跑阶段人工终止后迟到的超时不改写账本|SC-BUG6-QA04 全量已输出通过汇总但未退出时终止不按通过落账|SC-BUG6-QA01 重跑在时限内转通过后越过时限不再终止或改写账本|SC-BUG6-QA02 首轮重跑超时后第二轮在时限内转通过)$ scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-QA01 重跑在时限内转通过后越过时限不再终止或改写账本
ok 2 - SC-BUG6-QA02 首轮重跑超时后第二轮在时限内转通过
ok 3 - SC-BUG6-QA03 重跑阶段人工终止后迟到的超时不改写账本
ok 4 - SC-BUG6-QA04 全量已输出通过汇总但未退出时终止不按通过落账
````

- 2026-12-06T07:56:33.427Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-006 · a12f0989340143a804eb87f04c018fafb9a3b6f8 · `node --test --test-name-pattern ^(?:SC-BUG6-QA05 SIGINT 关停服务时运行中的定时测试子进程以 SIGKILL 结束|SC-BUG6-QA06 重跑阶段关停服务时挂住的重跑进程被结束|SC-BUG6-QA07 没有运行中的定时测试时关停服务不影响已落账记录)$ scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-QA05 SIGINT 关停服务时运行中的定时测试子进程以 SIGKILL 结束
ok 2 - SC-BUG6-QA06 重跑阶段关停服务时挂住的重跑进程被结束
ok 3 - SC-BUG6-QA07 没有运行中的定时测试时关停服务不影响已落账记录
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T07:56:35.491Z · /Users/adichou/Documents/src/agent-team-board · 1a9c5f9a00026541f790f7f64b6b16111b8da3d2 · `node --test --test-name-pattern ^(?:SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口)$ scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口
````

- 2026-12-06T07:56:36.033Z · /Users/adichou/Documents/src/agent-team-board · 1a9c5f9a00026541f790f7f64b6b16111b8da3d2 · `node --test --test-name-pattern ^(?:SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束)$ scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束
````

- 2026-12-06T07:56:36.683Z · /Users/adichou/Documents/src/agent-team-board · 1a9c5f9a00026541f790f7f64b6b16111b8da3d2 · `node --test --test-name-pattern ^(?:SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程)$ scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程
````

- 2026-12-06T07:56:37.995Z · /Users/adichou/Documents/src/agent-team-board · 1a9c5f9a00026541f790f7f64b6b16111b8da3d2 · `node --test --test-name-pattern ^(?:SC-BUG6-QA03 重跑阶段人工终止后迟到的超时不改写账本|SC-BUG6-QA04 全量已输出通过汇总但未退出时终止不按通过落账|SC-BUG6-QA01 重跑在时限内转通过后越过时限不再终止或改写账本|SC-BUG6-QA02 首轮重跑超时后第二轮在时限内转通过)$ scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-QA01 重跑在时限内转通过后越过时限不再终止或改写账本
ok 2 - SC-BUG6-QA02 首轮重跑超时后第二轮在时限内转通过
ok 3 - SC-BUG6-QA03 重跑阶段人工终止后迟到的超时不改写账本
ok 4 - SC-BUG6-QA04 全量已输出通过汇总但未退出时终止不按通过落账
````

- 2026-12-06T07:56:39.974Z · /Users/adichou/Documents/src/agent-team-board · 1a9c5f9a00026541f790f7f64b6b16111b8da3d2 · `node --test --test-name-pattern ^(?:SC-BUG6-QA05 SIGINT 关停服务时运行中的定时测试子进程以 SIGKILL 结束|SC-BUG6-QA06 重跑阶段关停服务时挂住的重跑进程被结束|SC-BUG6-QA07 没有运行中的定时测试时关停服务不影响已落账记录)$ scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG6-QA05 SIGINT 关停服务时运行中的定时测试子进程以 SIGKILL 结束
ok 2 - SC-BUG6-QA06 重跑阶段关停服务时挂住的重跑进程被结束
ok 3 - SC-BUG6-QA07 没有运行中的定时测试时关停服务不影响已落账记录
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-006/1796543672052-6293a4f7`。
