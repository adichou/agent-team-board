# 测试报告 — REQ-20261221-002 atb 每次 serve 命令增加打印当前版本

- 时间：2026-12-24T19:20:45.918Z
- 执行者：agent-team-board-dev-5
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-002
- 上报时工作区 HEAD：a251c898fd43072fbde03561785cd42cc293b3c5

serve 两个成功出口各加一行「版本：<值>」输出：冷启动（含过旧自动重启同一出口）取 i_executingBuildIdentity().version（与 /api/health 同源，读不到按未知占位）；复用取运行实例健康载荷 info.version（旧实例无字段按未知占位，复用行为不变）。npm run lint 退出码 0；本单关联用例 3/3 全绿（红灯转绿），单跑循环 3 次与同族并行跑均通过。工作区布局下既有 serve 同族 10 例因装配缺 node_modules 环境性失败，基线同样失败、主仓 dev 全绿，与本单无关（详见 test-report.md）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-24T22:56:19.203Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-002 · 187b18a785d4326197ad84aac5ac98321b0170b3 · `npm run lint` · 通过（退出码 0）
- 2026-12-24T23:06:44.628Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-002 · 187b18a785d4326197ad84aac5ac98321b0170b3 · `node --test --test-name-pattern ^(?:SC-01 冷启动成功输出当前版本|SC-02 复用已有实例输出运行实例版本|SC-03 复用旧实例无版本字段按未知占位)$ scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 冷启动成功输出当前版本
ok 2 - SC-02 复用已有实例输出运行实例版本
ok 3 - SC-03 复用旧实例无版本字段按未知占位
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-24T23:06:48.143Z · /Users/adichou/Documents/src/agent-team-board · 2d355a8ecb08b718d6a95d83bbc819e8b386abfc · `node --test --test-name-pattern ^(?:SC-01 冷启动成功输出当前版本|SC-02 复用已有实例输出运行实例版本|SC-03 复用旧实例无版本字段按未知占位)$ scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 冷启动成功输出当前版本
ok 2 - SC-02 复用已有实例输出运行实例版本
ok 3 - SC-03 复用旧实例无版本字段按未知占位
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261221-002/1798152978927-0c22b61d`。
