# 测试报告 — BUG-20261212-004 标准模式和 beta 模式的项目列表互相独立，当前在标准模式中还能看到 agent-team-board 的项目，但是切换过去界面很多地方报错

- 时间：2026-12-13T13:16:03.249Z
- 执行者：bug-20261212-004
- 测试框架：node:test + ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-004
- 上报时工作区 HEAD：4e5529a3d139f825455e1ebbbdb851bee97b141e

修复默认模式项目列表泄漏（引入来源 BUG-20261211-002，已核实工作区 git log --all 含该单 7 提交，只堵 /api/health 一处）：server.mjs 的 /api/register、/api/init、/api/project/remove、/api/project/remove-missing 响应 projects 改经既有 f_visibleProjectsByMode()，/api/project/scan 的 rows/summary/defaultProject 改按可见口径且保持纯读取不播种；web/actions/project.mjs 的 resolveInitialProject 对「上次选择」记忆按健康载荷可见列表校验，不属列表回退默认项目（深链仍走服务端既有拒绝）。验证：npm run lint 全仓 0 错误 0 警告；本单关联用例 5/5 绿（serve-project-scope-bug-20261212-004 API 3 例、project-scope-ui-bug-20261212-004 页面 2 例）；BUG-20261211-002 三文件与 serve-beta-mode-req-20261206-002 回归 16/16 绿；未删改用例、未调整 lint 规则。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T13:16:40.338Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-004 · 4e5529a3d139f825455e1ebbbdb851bee97b141e · `npm run lint` · 通过（退出码 0）
- 2026-12-13T13:21:34.871Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-004 · 4e5529a3d139f825455e1ebbbdb851bee97b141e · `node --test --test-name-pattern ^(?:SC-BUG-20261212-004-01 导入与初始化响应不含 agent-team-board 项目|SC-BUG-20261212-004-02 移出与批量移出响应不含 agent-team-board 项目|SC-BUG-20261212-004-03 扫描 rows 与 defaultProject 不含 agent-team-board 项目)$ scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261212-004-01 导入与初始化响应不含 agent-team-board 项目
ok 2 - SC-BUG-20261212-004-02 移出与批量移出响应不含 agent-team-board 项目
ok 3 - SC-BUG-20261212-004-03 扫描 rows 与 defaultProject 不含 agent-team-board 项目
````

- 2026-12-13T13:21:35.886Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-004 · 4e5529a3d139f825455e1ebbbdb851bee97b141e · `node --test --test-name-pattern ^(?:SC-BUG-20261212-004-04 移出普通项目后列表不回现 agent-team-board 项目|SC-BUG-20261212-004-05 记忆指向 agent-team-board 项目时启动回退默认项目)$ scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261212-004-04 移出普通项目后列表不回现 agent-team-board 项目
ok 2 - SC-BUG-20261212-004-05 记忆指向 agent-team-board 项目时启动回退默认项目
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-13T13:21:39.117Z · /Users/adichou/Documents/src/agent-team-board · 0e4b4dea9522ede5318681d7c7bfa0a1c0ef3350 · `node --test --test-name-pattern ^(?:SC-BUG-20261212-004-01 导入与初始化响应不含 agent-team-board 项目|SC-BUG-20261212-004-02 移出与批量移出响应不含 agent-team-board 项目|SC-BUG-20261212-004-03 扫描 rows 与 defaultProject 不含 agent-team-board 项目)$ scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261212-004-01 导入与初始化响应不含 agent-team-board 项目
ok 2 - SC-BUG-20261212-004-02 移出与批量移出响应不含 agent-team-board 项目
ok 3 - SC-BUG-20261212-004-03 扫描 rows 与 defaultProject 不含 agent-team-board 项目
````

- 2026-12-13T13:21:40.177Z · /Users/adichou/Documents/src/agent-team-board · 0e4b4dea9522ede5318681d7c7bfa0a1c0ef3350 · `node --test --test-name-pattern ^(?:SC-BUG-20261212-004-04 移出普通项目后列表不回现 agent-team-board 项目|SC-BUG-20261212-004-05 记忆指向 agent-team-board 项目时启动回退默认项目)$ scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261212-004-04 移出普通项目后列表不回现 agent-team-board 项目
ok 2 - SC-BUG-20261212-004-05 记忆指向 agent-team-board 项目时启动回退默认项目
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-004/1797167800192-3efc04f9`。
