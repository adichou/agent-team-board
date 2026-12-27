# 测试报告 — BUG-20261227-005 serve 类测试夹具以仓库根常量拼接 node_modules 链接进假世界，条目工作区内运行时悬空致 serve 用例环境性失败

- 时间：2026-12-27T07:15:31.587Z
- 执行者：agent-team-board-BUG-20261227-005
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-005
- 上报时工作区 HEAD：87a6d7ef024d3859145a67248ed596f4a62f961c

5 个 serve 测试夹具行改经 i_dependencyRoot()（导入行同步扩充），守护文件 f_legacyServeFixtureLink 同步；引入来源 BUG-20261127-001（source-fixture.mjs 首建「仓库根常量拼接 node_modules」写法，5 个 serve 单各自复制）。干净工作区 21/21 全过（修复前 11 例环境性失败）、主仓对照 21/21 不变、守护 2 例红转绿、lint 0 错 0 警、SC-01 模式扫描零残留。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-27T07:19:36.231Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-005 · 87a6d7ef024d3859145a67248ed596f4a62f961c · `npm run lint` · 通过（退出码 0）
- 2026-12-27T07:22:27.591Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-005 · 87a6d7ef024d3859145a67248ed596f4a62f961c · `node --test --test-name-pattern ^(?:SC-02 工作区布局下 serve 夹具依赖链接应命中真实依赖|SC-01 测试夹具不再以仓库根常量拼接 node_modules 链进假世界)$ scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 测试夹具不再以仓库根常量拼接 node_modules 链进假世界
ok 2 - SC-02 工作区布局下 serve 夹具依赖链接应命中真实依赖
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-27T07:42:01.529Z · /Users/adichou/Documents/src/agent-team-board · 63e8dc12617c0554ae75a335374d918a22dbe1cc · `npm run lint` · 通过（退出码 0）
- 2026-12-27T07:44:34.665Z · /Users/adichou/Documents/src/agent-team-board · 63e8dc12617c0554ae75a335374d918a22dbe1cc · `node --test --test-name-pattern ^(?:SC-02 工作区布局下 serve 夹具依赖链接应命中真实依赖|SC-01 测试夹具不再以仓库根常量拼接 node_modules 链进假世界)$ scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 测试夹具不再以仓库根常量拼接 node_modules 链进假世界
ok 2 - SC-02 工作区布局下 serve 夹具依赖链接应命中真实依赖
````


已合回，代码检视失败：复验期间 dev 已前进（本次选定 63e8dc12617c0554ae75a335374d918a22dbe1cc，现为 43f623185a6e70b33cf04e93f4c5da7da82eb3d6），本次结果作废，请重新选定版本后再复验

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261227-005/1798355976137-771979bf`。
