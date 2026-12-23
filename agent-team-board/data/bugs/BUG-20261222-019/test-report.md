# 测试报告 — BUG-20261222-019 source-fixture 夹具的临时源码根在条目工作区布局报 ERR_MODULE_NOT_FOUND（litenvi-node）

- 时间：2026-12-23T07:14:23.635Z
- 执行者：dev-atb-35
- 测试框架：Node.js (node:test) + ESLint（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-019
- 上报时工作区 HEAD：a4d221385efc3b8759c45839bfd337b8be25ba50

source-fixture 隔离源码根的依赖链接改为从夹具实际解析到的 litenvi-node 入口文件逐级向上定位所属 node_modules 边界（找不到时退回源码根内 node_modules），主仓与条目独立工作区两种布局都指向真实可解析的依赖目录，修复工作区布局真实 node 子进程报 ERR_MODULE_NOT_FOUND 的问题。关联用例 SC-ATB-01（scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs）修复前必红（ERR_MODULE_NOT_FOUND）、修复后在工作区布局连跑 3 次全绿；npm run lint（eslint . --max-warnings 0）0 错误 0 警告，未改规则与配置，未删改已确认用例。引入来源：REQ-20261125-005。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T08:51:04.126Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-019 · ba96a391869173effb93340e0eb837dbbea333ff · `npm run lint` · 通过（退出码 0）
- 2026-12-23T08:53:48.574Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-019 · ba96a391869173effb93340e0eb837dbbea333ff · `node --test --test-name-pattern ^(?:SC-ATB-01 分支切换重写脚本后全局 atb 仍可执行)$ scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-ATB-01 分支切换重写脚本后全局 atb 仍可执行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T08:53:49.647Z · /Users/adichou/Documents/src/agent-team-board · d430b35ab9e0e39e0e2998566235d968d10d7240 · `node --test --test-name-pattern ^(?:SC-ATB-01 分支切换重写脚本后全局 atb 仍可执行)$ scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-ATB-01 分支切换重写脚本后全局 atb 仍可执行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-019/1798015863990-6af85b17`。
