# 测试报告 — BUG-20261209-003 看板与它启动的命令是否同模式没有用例保护：beta 看板经命令模块启动的命令走哪个入口、算哪种模式无人验证

- 时间：2026-12-09T23:33:51.926Z
- 执行者：zcode-dev-loop1210
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-003
- 上报时工作区 HEAD：6aea1b2a0324a3919b692eff6a7040268fa0c8f8

护栏单，引入来源 REQ-20261206-002（双模式需求只覆盖终端启动侧，看板经命令模块/自动派发启动命令一侧无用例保护）。只新增用例不改业务代码：scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs 共 4 例（分析轮编写并入库，开发轮核对断言未改）——SC-01 命令模块下发命令使用服务同目录入口并真实执行；SC-02 下发 serve 判 beta（缺省 7777 档经拦截观测、显式端口档真实走完启动路径）；SC-03 默认看板走 node_modules 安装产物入口判 default；SC-04 子进程 spawn 不带 env 覆盖、模式与看板环境一致；EXPECT-04 回执 CLI 路径随 SC-02/SC-03 双侧断言。实测 4 pass / 0 fail——护栏用例登记时即绿、本单没有红灯用例，按 REQ-20261124-002 口径待人工核对；相邻 serve-beta-mode-req-20261206-002 回归 8 pass / 0 fail；npm run lint 全仓退出码 0（分析轮所记 35 个 ui 既有错误已随 REQ-20261208-006 在 dev 修复）。分支相对 dev 仅 4 个文件：3 个条目文档 + 1 个新增测试文件。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T23:33:54.059Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-003 · 6aea1b2a0324a3919b692eff6a7040268fa0c8f8 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-003/1796859234003-70a88a64`。
