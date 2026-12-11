# 测试报告 — REQ-20261210-013 提供定时发布的功能

- 时间：2026-12-11T16:28:07.741Z
- 执行者：zcode-dev-schedrel-resume
- 测试框架：node:test（本单 11 例 + 全量回归对照 BUG-20261211-008 台账）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-013
- 上报时工作区 HEAD：294f1ee8d30b8b70e4ca77229148aec19595bd70

复工补跑：5 例被阻塞用例（SC-3/4/8/9/10）随 dev 合入的 lite-board.mjs 修复全部实测绿，本单 11/11 全绿（含 SC-SR-10 轮询提醒），lint 0 错 0 警。全量 node --test --test-timeout=60000（参数须在 glob 前；npm test -- 转发形态子进程拿不到超时会挂死）2049 例：2039 过/8 败/2 取消，与 BUG-20261211-008 台账逐项对齐——cron-shutdown-paths 文件级超时取消、cron-tasks-result SC-01 既有失败、4 例 cron 时间戳外溢均按预期复现；npm-otp 偶发未复现；build-beta-boundary 与 SC-REQ-BATCH-09 为负载偶发（单文件复跑全绿）。台账外新增确定性失败 2 例归因本单：REQ-20261210-006 HP-OFFLINE-01 与 REQ-20261031-001 SC-SETTINGS-LAYOUT-01 断言设置分区恰 4 个入口，本单新增定时发布第五分区致 5!==4（同一两文件在 dev 主仓全绿）；恢复绿色须人工修订该两例断言口径（4→5），本单未代改他人已确认用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T16:28:08.158Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-013 · 4aa37885240dd5ed3e85211715791de9b86f2832 · `npm run lint` · 通过（退出码 0）
- 2026-12-11T16:29:45.411Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-013 · 4aa37885240dd5ed3e85211715791de9b86f2832 · `node --test --test-name-pattern ^(?:SC-SR-01 设置页定时发布分区与默认配置|SC-SR-02 保存周期并持久化回显|SC-SR-03 非法周期整体拒绝)$ scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SR-01 设置页定时发布分区与默认配置
ok 2 - SC-SR-02 保存周期并持久化回显
ok 3 - SC-SR-03 非法周期整体拒绝
````

- 2026-12-11T16:29:47.190Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-013 · 4aa37885240dd5ed3e85211715791de9b86f2832 · `node --test --test-name-pattern ^(?:SC-SR-04 到点自动创建发布计划|SC-SR-05 双周节奏只在偶数周触发)$ scripts/tests/ui/build/scheduled-release-auto-create-req-20261210-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SR-04 到点自动创建发布计划
ok 2 - SC-SR-05 双周节奏只在偶数周触发
````

- 2026-12-11T16:29:48.028Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-013 · 4aa37885240dd5ed3e85211715791de9b86f2832 · `node --test --test-name-pattern ^(?:SC-SR-09 启动 AI 分析前弹提醒且不阻塞|SC-SR-10 在途运行检测提醒且不重复弹|SC-SR-11 提醒状态查询与发布后消失)$ scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SR-09 启动 AI 分析前弹提醒且不阻塞
ok 2 - SC-SR-10 在途运行检测提醒且不重复弹
ok 3 - SC-SR-11 提醒状态查询与发布后消失
````

- 2026-12-11T16:29:49.654Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-013 · 4aa37885240dd5ed3e85211715791de9b86f2832 · `node --test --test-name-pattern ^(?:SC-SR-06 无候选条目不创建|SC-SR-07 已有未发布定时计划不重复创建|SC-SR-08 错过触发点不补跑)$ scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SR-06 无候选条目不创建
ok 2 - SC-SR-07 已有未发布定时计划不重复创建
ok 3 - SC-SR-08 错过触发点不补跑
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T16:29:50.963Z · /Users/adichou/Documents/src/agent-team-board · 841945a4c4ca955bc005534e8e7db814005609bc · `node --test --test-name-pattern ^(?:SC-SR-01 设置页定时发布分区与默认配置|SC-SR-02 保存周期并持久化回显|SC-SR-03 非法周期整体拒绝)$ scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SR-01 设置页定时发布分区与默认配置
ok 2 - SC-SR-02 保存周期并持久化回显
ok 3 - SC-SR-03 非法周期整体拒绝
````

- 2026-12-11T16:29:52.592Z · /Users/adichou/Documents/src/agent-team-board · 841945a4c4ca955bc005534e8e7db814005609bc · `node --test --test-name-pattern ^(?:SC-SR-04 到点自动创建发布计划|SC-SR-05 双周节奏只在偶数周触发)$ scripts/tests/ui/build/scheduled-release-auto-create-req-20261210-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SR-04 到点自动创建发布计划
ok 2 - SC-SR-05 双周节奏只在偶数周触发
````

- 2026-12-11T16:29:53.399Z · /Users/adichou/Documents/src/agent-team-board · 841945a4c4ca955bc005534e8e7db814005609bc · `node --test --test-name-pattern ^(?:SC-SR-09 启动 AI 分析前弹提醒且不阻塞|SC-SR-10 在途运行检测提醒且不重复弹|SC-SR-11 提醒状态查询与发布后消失)$ scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SR-09 启动 AI 分析前弹提醒且不阻塞
ok 2 - SC-SR-10 在途运行检测提醒且不重复弹
ok 3 - SC-SR-11 提醒状态查询与发布后消失
````

- 2026-12-11T16:29:54.986Z · /Users/adichou/Documents/src/agent-team-board · 841945a4c4ca955bc005534e8e7db814005609bc · `node --test --test-name-pattern ^(?:SC-SR-06 无候选条目不创建|SC-SR-07 已有未发布定时计划不重复创建|SC-SR-08 错过触发点不补跑)$ scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SR-06 无候选条目不创建
ok 2 - SC-SR-07 已有未发布定时计划不重复创建
ok 3 - SC-SR-08 错过触发点不补跑
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261210-013/1797006487996-b475d874`。
