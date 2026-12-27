# 测试报告 — REQ-20261222-006 看板服务只允许一个实例运行：启动时发现另一端口的实例直接报错

- 时间：2026-12-22T06:06:28.574Z
- 执行者：zcode-single-instance-r2
- 测试框架：node:test + litenvi-node（lint + 本单关联用例 + 全量对比）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-006
- 上报时工作区 HEAD：f5509798fac20368239f18ef31d150c3deded46a

看板服务单实例闸门收口复工轮（zcode-single-instance-r2）：停放现场完整复用，9 个既有用例装配修订随本轮收口进 dev。验证实测：本单新用例 8/8；被修订 9 文件单跑第一批 35/35、第二批 9/9（与 dev 基线一致）；npm run lint 0 错误 0 警告；主仓布局临时克隆全量对比最终确认——dev 基线（7291ed7）2490 例/37 失败，本单实现 2498 例/38 失败，36 例基线失败清单完全一致，偶发 2 例（release-skipped-npm 选择器竞态 4/4 复绿、feedback-channel perf 阈值计时 12/12 复绿）均与本单无机制关联，闸门相关新增失败 0。文档同步核对齐全（server-instance.mjs/atb.mjs serve/server.mjs 头注释与 package.json envVars 均已声明）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T06:06:29.426Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-006 · f5509798fac20368239f18ef31d150c3deded46a · `npm run lint` · 通过（退出码 0）
- 2026-12-22T06:11:18.990Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261222-006 · f5509798fac20368239f18ef31d150c3deded46a · `node --test --test-name-pattern ^(?:SC-01 异端口已有实例时 serve 报错退出不另起|SC-02 同端口已有实例时 serve 复用行为不变|SC-03 无实例启动后登记写入本次实例信息|SC-04 并发启动最终只有一个实例运行|SC-05 残留登记按无实例处理并覆盖|SC-06 僵死进程登记报错退出并点名进程号|SC-07 正常退出后登记被清除|SC-08 直接启动 server\.mjs 同受单实例约束)$ scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 异端口已有实例时 serve 报错退出不另起
ok 2 - SC-02 同端口已有实例时 serve 复用行为不变
ok 3 - SC-03 无实例启动后登记写入本次实例信息
ok 4 - SC-04 并发启动最终只有一个实例运行
ok 5 - SC-05 残留登记按无实例处理并覆盖
ok 6 - SC-06 僵死进程登记报错退出并点名进程号
ok 7 - SC-07 正常退出后登记被清除
ok 8 - SC-08 直接启动 server.mjs 同受单实例约束
````


## 合回后复验

- 2026-12-22T06:11:26.579Z · /Users/adichou/Documents/src/agent-team-board · 099dd5e408d9b4236c31a08e8eddba3dbbb67333 · `npm install` · 通过（退出码 0）

- 2026-12-22T06:11:27.477Z · /Users/adichou/Documents/src/agent-team-board · 099dd5e408d9b4236c31a08e8eddba3dbbb67333 · `node --test --test-name-pattern ^(?:SC-01 异端口已有实例时 serve 报错退出不另起|SC-02 同端口已有实例时 serve 复用行为不变|SC-03 无实例启动后登记写入本次实例信息|SC-04 并发启动最终只有一个实例运行|SC-05 残留登记按无实例处理并覆盖|SC-06 僵死进程登记报错退出并点名进程号|SC-07 正常退出后登记被清除|SC-08 直接启动 server\.mjs 同受单实例约束)$ scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 异端口已有实例时 serve 报错退出不另起
ok 2 - SC-02 同端口已有实例时 serve 复用行为不变
ok 3 - SC-03 无实例启动后登记写入本次实例信息
ok 4 - SC-04 并发启动最终只有一个实例运行
ok 5 - SC-05 残留登记按无实例处理并覆盖
ok 6 - SC-06 僵死进程登记报错退出并点名进程号
ok 7 - SC-07 正常退出后登记被清除
ok 8 - SC-08 直接启动 server.mjs 同受单实例约束
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261222-006/1797919589128-af0387f2`。
