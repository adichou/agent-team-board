# 测试报告 — BUG-20261221-010 发布模块的左侧的版本计划竖形页签删除

- 时间：2026-12-21T14:47:47.966Z
- 执行者：dev-12
- 测试框架：Node.js（node --test + ESLint）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-010
- 上报时工作区 HEAD：f587b31cd3f7af58ab98dcc3e29d3b17bcde7b83

发布模块左缘单页签竖形导航整链路移除：build.js 删 rail 渲染与 data-bld-tab 点击绑定（bld-layout 简化为内容单列，TABS 与 actions 层快照回落校验保留）；style.css 删 .bld-rail 规则、共用选择器只删 .bld-rail 半边（.filter-bar chips 不受影响）；i18n.js 删「发布模块导航」键中英同步。SC-1～SC-5 共 5 例全绿（红灯确认 3 例红后转绿），i18n 配套用例 16 例绿，npm run lint 0 错误 0 警告；新增界面用例单跑 10 遍全绿、与同族文件并行通过。待人工目检：需求模块 chips 形态。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:14:20.034Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-010 · 71b54d7d0615241df1229368418be3d7c8bdbad8 · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:16:21.980Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-010 · 71b54d7d0615241df1229368418be3d7c8bdbad8 · `node --test --test-name-pattern ^(?:SC-1 发布模块无左缘导航且直接落在版本计划内容|SC-4 非git空态照常且无左缘导航|SC-2 移除导航后版本页签与步骤页签操作不受影响)$ scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1 发布模块无左缘导航且直接落在版本计划内容
ok 2 - SC-2 移除导航后版本页签与步骤页签操作不受影响
ok 3 - SC-4 非git空态照常且无左缘导航
````

- 2026-12-21T16:16:23.761Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-010 · 71b54d7d0615241df1229368418be3d7c8bdbad8 · `node --test --test-name-pattern ^(?:SC-REMOVAL-01 构建模块导航只剩版本计划)$ scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REMOVAL-01 构建模块导航只剩版本计划
````

- 2026-12-21T16:16:24.830Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-010 · 71b54d7d0615241df1229368418be3d7c8bdbad8 · `node --test --test-name-pattern ^(?:SC-PROJECT-12 构建页签快照恢复与未知模块回落)$ scripts/tests/ui/project/project.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PROJECT-12 构建页签快照恢复与未知模块回落
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:16:26.662Z · /Users/adichou/Documents/src/agent-team-board · c03626c13a3bc4d9a2ec889fa2e6588fe578ac52 · `node --test --test-name-pattern ^(?:SC-1 发布模块无左缘导航且直接落在版本计划内容|SC-4 非git空态照常且无左缘导航|SC-2 移除导航后版本页签与步骤页签操作不受影响)$ scripts/tests/ui/build/release-rail-removal-bug-20261221-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1 发布模块无左缘导航且直接落在版本计划内容
ok 2 - SC-2 移除导航后版本页签与步骤页签操作不受影响
ok 3 - SC-4 非git空态照常且无左缘导航
````

- 2026-12-21T16:16:28.844Z · /Users/adichou/Documents/src/agent-team-board · c03626c13a3bc4d9a2ec889fa2e6588fe578ac52 · `node --test --test-name-pattern ^(?:SC-REMOVAL-01 构建模块导航只剩版本计划)$ scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REMOVAL-01 构建模块导航只剩版本计划
````

- 2026-12-21T16:16:30.281Z · /Users/adichou/Documents/src/agent-team-board · c03626c13a3bc4d9a2ec889fa2e6588fe578ac52 · `node --test --test-name-pattern ^(?:SC-PROJECT-12 构建页签快照恢复与未知模块回落)$ scripts/tests/ui/project/project.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PROJECT-12 构建页签快照恢复与未知模块回落
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-010/1797869659789-7a0f2f19`。
