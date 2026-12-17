# 测试报告 — BUG-20261218-001 服务启动时无条件创建并启动 Codex 自动派发调度器（入口已隐藏），留下每 4 秒空转的常驻定时器

- 时间：2026-12-17T20:26:08.476Z
- 执行者：zcode-worker-bug20261218
- 测试框架：node:test (litenvi v2)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-001
- 上报时工作区 HEAD：42bb10dd6527f908c0bb60a9253c6c92528e6144

f_onListening 启动恢复核对改为仅对 codex.enabled===true 的项目调用 f_schedulerFor（读同一份 runtime/dispatch/settings.json，缺省 false 口径一致）；未启用项目启动不再创建/启动调度器，懒建接口不变。验证：npm run lint 通过；本单 3 条用例全绿（修复前 SC-01 红灯复现、修复后转绿），serve 启动相关既有用例 8 条回归通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T20:53:34.474Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-001 · 1327a11481f97e097133b985a941746d9bdabd5a · `npm run lint` · 通过（退出码 0）
- 2026-12-17T20:55:01.562Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-001 · 1327a11481f97e097133b985a941746d9bdabd5a · `node --test --test-name-pattern ^(?:SC-BUG-20261218-001-01 未启用项目启动不做派发恢复核对)$ scripts/tests/bin/tasks/serve-dispatch-scheduler-startup-bug-20261218-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261218-001-01 未启用项目启动不做派发恢复核对
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T20:55:02.514Z · /Users/adichou/Documents/src/agent-team-board · 10c4bb4de998e11761c80ddf764c51468307ab80 · `node --test --test-name-pattern ^(?:SC-BUG-20261218-001-01 未启用项目启动不做派发恢复核对)$ scripts/tests/bin/tasks/serve-dispatch-scheduler-startup-bug-20261218-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261218-001-01 未启用项目启动不做派发恢复核对
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-001/1797540814350-97b0db2f`。
