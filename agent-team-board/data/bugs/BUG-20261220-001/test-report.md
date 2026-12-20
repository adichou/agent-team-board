# 测试报告 — BUG-20261220-001 017 技术栈一致性门槛按 package.json typescript 依赖把本仓识别为 TS 项目，合回后全量测试 50 例既有 .mjs 用例红灯

- 时间：2026-12-20T05:59:43.138Z
- 执行者：sess_subagent_agent_1fbf7865-55a2-4188-8652-044d299fa5ea
- 测试框架：node:test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-001
- 上报时工作区 HEAD：96ff7c872e12ffb718e0a7f614eb9928d87e1f44

技术栈一致性门槛拒绝提示追加 atb.language 声明出路（未显式声明时带，判定不改）；引入来源 BUG-20261217-017；lint 与关联用例 11 例通过

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T07:11:03.955Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-001 · 79226147f5faa13407a4dc6ff892f892ac94f274 · `npm run lint` · 通过（退出码 0）
- 2026-12-20T07:12:40.546Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-001 · 79226147f5faa13407a4dc6ff892f892ac94f274 · `node --test --test-name-pattern ^(?:SC-01 未声明的混合栈项目登记 mjs 用例被拒且提示写明 atb\.language 出路)$ scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未声明的混合栈项目登记 mjs 用例被拒且提示写明 atb.language 出路
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T07:12:41.767Z · /Users/adichou/Documents/src/agent-team-board · f148638e085d4bf63ff3c406bbd563df6c69d1a5 · `node --test --test-name-pattern ^(?:SC-01 未声明的混合栈项目登记 mjs 用例被拒且提示写明 atb\.language 出路)$ scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未声明的混合栈项目登记 mjs 用例被拒且提示写明 atb.language 出路
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-001/1797750663890-beba0771`。
