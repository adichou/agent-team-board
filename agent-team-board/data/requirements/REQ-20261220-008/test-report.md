# 测试报告 — REQ-20261220-008 分支浏览界面去掉，代码删掉。

- 时间：2026-12-20T19:34:11.893Z
- 执行者：sess_subagent_agent_f4d0aae4-6c50-493b-9016-4c8053fdb004
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-008
- 上报时工作区 HEAD：4f574de7efe4941534a11283b8700e46bd816732

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T19:42:48.119Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-008 · 4f574de7efe4941534a11283b8700e46bd816732 · `npm run lint` · 通过（退出码 0）
- 2026-12-20T19:44:33.137Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-008 · 4f574de7efe4941534a11283b8700e46bd816732 · `node --test --test-name-pattern ^(?:SC-REMOVAL-01 构建模块导航只剩版本计划|SC-REMOVAL-02 分支浏览专属端点全部 404|SC-REMOVAL-03 gitgraph 静态资源不再下发)$ scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REMOVAL-01 构建模块导航只剩版本计划
ok 2 - SC-REMOVAL-02 分支浏览专属端点全部 404
ok 3 - SC-REMOVAL-03 gitgraph 静态资源不再下发
````

- 2026-12-20T19:44:34.567Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-008 · 4f574de7efe4941534a11283b8700e46bd816732 · `node --test --test-name-pattern ^(?:SC-PROJECT-12 构建页签快照恢复与未知模块回落)$ scripts/tests/ui/project/project.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PROJECT-12 构建页签快照恢复与未知模块回落
````


## 合回后复验

- 2026-12-20T19:44:36.442Z · /Users/adichou/Documents/src/agent-team-board · d6ded38505848264492de8ae0fee0c55a3f93607 · `npm install` · 通过（退出码 0）

- 2026-12-20T19:44:37.002Z · /Users/adichou/Documents/src/agent-team-board · d6ded38505848264492de8ae0fee0c55a3f93607 · `node --test --test-name-pattern ^(?:SC-REMOVAL-01 构建模块导航只剩版本计划|SC-REMOVAL-02 分支浏览专属端点全部 404|SC-REMOVAL-03 gitgraph 静态资源不再下发)$ scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REMOVAL-01 构建模块导航只剩版本计划
ok 2 - SC-REMOVAL-02 分支浏览专属端点全部 404
ok 3 - SC-REMOVAL-03 gitgraph 静态资源不再下发
````

- 2026-12-20T19:44:38.714Z · /Users/adichou/Documents/src/agent-team-board · d6ded38505848264492de8ae0fee0c55a3f93607 · `node --test --test-name-pattern ^(?:SC-PROJECT-12 构建页签快照恢复与未知模块回落)$ scripts/tests/ui/project/project.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PROJECT-12 构建页签快照恢复与未知模块回落
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261220-008/1797795768027-e02106c9`。
