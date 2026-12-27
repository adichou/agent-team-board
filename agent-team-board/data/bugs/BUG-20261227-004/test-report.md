# 测试报告 — BUG-20261227-004 测试夹具按「相对测试文件向上数四级」定位仓库 node_modules，在条目独立工作区内运行时链到不存在的路径，致 ESLint 无法启动、用例批量误报失败

- 时间：2026-12-27T05:39:05.618Z
- 执行者：agent-team-board-BUG-20261227-004
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-004
- 上报时工作区 HEAD：e68da2b5b2d1df2a4c7aed982ea36b602d2bb119

34个受影响测试文件夹具依赖定位统一改经i_dependencyRoot()（32精确写法34处+2变体），守护用例3/3转绿，lint 0错0警；移除绕行软链后干净工作区219/219过，主仓对照219/219逐例一致（EXPECT-01/02/03达成），约定写入test-writing.md。范围外发现serve类5文件同缺陷，另登记BUG-20261227-005。引入来源BUG-20261212-011。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-27T05:41:59.116Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-004 · 0ba7f7789bd0933e2c8e710ccb8b38214c2475b3 · `npm run lint` · 通过（退出码 0）
- 2026-12-27T05:44:27.560Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-004 · 0ba7f7789bd0933e2c8e710ccb8b38214c2475b3 · `node --test --test-name-pattern ^(?:SC-01 工作区布局下夹具依赖定位应解析到 eslint|SC-02 测试夹具不再相对定位仓库 node_modules|SC-03 测试约定写明夹具依赖定位须经 i_dependencyRoot)$ scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 工作区布局下夹具依赖定位应解析到 eslint
ok 2 - SC-02 测试夹具不再相对定位仓库 node_modules
ok 3 - SC-03 测试约定写明夹具依赖定位须经 i_dependencyRoot
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-27T05:44:28.514Z · /Users/adichou/Documents/src/agent-team-board · 9b94b7c83733c0ac63f9d0c4d99be95eb9548400 · `node --test --test-name-pattern ^(?:SC-01 工作区布局下夹具依赖定位应解析到 eslint|SC-02 测试夹具不再相对定位仓库 node_modules|SC-03 测试约定写明夹具依赖定位须经 i_dependencyRoot)$ scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 工作区布局下夹具依赖定位应解析到 eslint
ok 2 - SC-02 测试夹具不再相对定位仓库 node_modules
ok 3 - SC-03 测试约定写明夹具依赖定位须经 i_dependencyRoot
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261227-004/1798350118968-3e9425db`。
