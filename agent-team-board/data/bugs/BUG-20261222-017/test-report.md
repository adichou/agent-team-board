# 测试报告 — BUG-20261222-017 工作区布局下自建内存卷的既有用例依赖检查失败：部分测试文件 fs mock 排除清单未附带存放根依赖链接

- 时间：2026-12-22T15:33:54.805Z
- 执行者：dev-atb-22
- 测试框架：node:test + ESLint（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-017
- 上报时工作区 HEAD：bef2dbf6f16b9f607a96bbd1d73449f2e171018e

按方案接线 6 个文件的自建 fs mock 排除清单（5 个受影响文件 8 处 + 本单 SC-01 用例文件），统一追加共享助手 i_dependencyExcludeRoots() 展开的存放根依赖链接，用例断言一字未动。验证：npm run lint（--max-warnings 0）退出码 0；SC-01 在条目工作区布局转绿（1/1）；受影响 5 文件 22 例全部跑到原业务断言并通过；EXPECT-02 护栏（mock-agent-worktree-bug-20261221-012 SC-01、cli-bin SC-CLIBIN-06 缺依赖明确报错）通过；bin/agent 回归 355 例经 HEAD 基线对照，失败名单与基线完全一致、唯一差异为本单 SC-01 转绿，无新增失败（195 个既有失败为 BUG-20261222-008 范围残余等既有问题）。引入来源：REQ-20261125-005（条目独立工作区）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T01:33:52.905Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-017 · 6a7923946a52bc0d50c7102c9f9fe5cc47a5c9aa · `npm run lint` · 通过（退出码 0）
- 2026-12-23T01:36:42.299Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-017 · 6a7923946a52bc0d50c7102c9f9fe5cc47a5c9aa · `node --test --test-name-pattern ^(?:SC-01 自建排除清单的世界在条目工作区可启动模拟 Agent)$ scripts/tests/bin/agent/self-exclude-worktree-bug-20261222-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 自建排除清单的世界在条目工作区可启动模拟 Agent
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T01:36:43.689Z · /Users/adichou/Documents/src/agent-team-board · 3eeac69b3699bcf36d5fc7ba9e7d21f2e985ea18 · `node --test --test-name-pattern ^(?:SC-01 自建排除清单的世界在条目工作区可启动模拟 Agent)$ scripts/tests/bin/agent/self-exclude-worktree-bug-20261222-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 自建排除清单的世界在条目工作区可启动模拟 Agent
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-017/1797989632663-fc385e9c`。
