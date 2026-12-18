# 测试报告 — BUG-20261217-004 REQ-20261216-018 识别规则改版后 4 处既有用例断言过期红灯

- 时间：2026-12-17T19:23:32.615Z
- 执行者：sess_subagent_agent_03ef5fd8-f064-4448-9557-df1a96926ce8
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-004
- 上报时工作区 HEAD：15c6ecaa664c609aefbcfdc28535eeea7f65e8cd

按 REQ-20261216-018 SPEC-09 新口径修订 4 处过期断言（release-diff-bug SC-01/02/03 改两段式：补充前留 extra 候选、经 declare 接口补充后入组不串组；layout SC-01 左栏只列默认归类 4 文件、commands/release.md 不入左栏，目录淡色断言改由子包 subpkg/Sources/app/main.swift 承担）。未改业务源码。验证：两文件 ESLint 0 错 0 警；本单 7 例全绿，相邻 release-diff 20 例（20261215-004/rules/add-files）同轮全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T20:48:57.250Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-004 · 7d91d9092d4fc9cad8c7467c3cbf4c8dd6cbcfa8 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T15:41:29.155Z · /Users/adichou/Documents/src/agent-team-board · d5fe86a6f11a6a7945af894d0646b735af4874f0 · `npm run lint` · 通过（退出码 0）

已合回，代码检视失败：复验期间 dev 已前进（本次选定 d5fe86a6f11a6a7945af894d0646b735af4874f0，现为 0fadc21707a16433a491174983d96009cb613897），本次结果作废，请重新选定版本后再复验

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-004/1797540537141-2cba86a8`。
