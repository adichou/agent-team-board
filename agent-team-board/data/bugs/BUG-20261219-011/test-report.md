# 测试报告 — BUG-20261219-011 全量测试基线红灯：SC-12 指南引用的源码路径与函数名真实存在（REQ-20261218-011 改名 i_manifestTestTargets 未同步指南与测试）

- 时间：2026-12-19T16:17:39.566Z
- 执行者：sess_subagent_agent_fe3f69e8-8266-4433-801f-f23b1f1c9f74
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-011
- 上报时工作区 HEAD：885cebe1b60de515f2f148cc72e55b77d2f884d4

指南与SC-12抽核清单已同步现名i_manifestTestTargets（REQ-20261218-011改名引入）。验证：node --test stack-support-doc测试文件13例全过退出码0；npx eslint单文件与npm run lint均0错0警；指南grep无旧名f_manifestTestTargets。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T16:38:33.644Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-011 · 3638a0515dbc81cfde5a70be3750e1bc9f475d41 · `npm run lint` · 通过（退出码 0）
- 2026-12-19T16:40:05.056Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-011 · 3638a0515dbc81cfde5a70be3750e1bc9f475d41 · `node --test --test-name-pattern ^(?:SC-13 指南引用的清单解析函数为改名后的现名|SC-12 指南引用的源码路径与函数名真实存在)$ scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-12 指南引用的源码路径与函数名真实存在
ok 2 - SC-13 指南引用的清单解析函数为改名后的现名
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-19T16:40:05.927Z · /Users/adichou/Documents/src/agent-team-board · 79cdff35b16b8a2a356cb171ceb00c2be8a01f5d · `node --test --test-name-pattern ^(?:SC-13 指南引用的清单解析函数为改名后的现名|SC-12 指南引用的源码路径与函数名真实存在)$ scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-12 指南引用的源码路径与函数名真实存在
ok 2 - SC-13 指南引用的清单解析函数为改名后的现名
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-011/1797698313528-81616765`。
