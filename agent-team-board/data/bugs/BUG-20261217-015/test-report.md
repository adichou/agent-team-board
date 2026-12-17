# 测试报告 — BUG-20261217-015 经 run autocommit 合入的条目没有合回后全量测试记录，loop 空闲后 fulltest --rerun 被拒

- 时间：2026-12-16T23:29:47.427Z
- 执行者：dev-7
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-015
- 上报时工作区 HEAD：af4085997c8f1e96c3dd0a58b32b839bc9e06091

放开 atb loop fulltest --rerun 的空闲补测入口：不经串行合回的合入（run autocommit 重试、并发度 1 上报即合回、确认补交）后，loop 空闲、账本无待合回/合回失败清单且 dev HEAD 与最近一次全量测试留痕的被测提交不一致（含无留痕）时放行补测并留痕真实结果；无新合入或有待合回清单时维持拒绝。引入来源：BUG-20261212-010（全量测试发起与留痕只在 loop mergeback 流程内触发）。lint 0 错 0 警，本单 4 条用例与受影响 6 文件 32 条既有用例全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T00:01:26.596Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-015 · cc69d4190ffcbc49c3534f62cbd57368755d8be7 · `npm run lint` · 通过（退出码 0）
- 2026-12-17T00:02:54.246Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-015 · cc69d4190ffcbc49c3534f62cbd57368755d8be7 · `node --test --test-name-pattern ^(?:SC-01 autocommit 合入后空闲补测放行并留痕真实结果|SC-03 从未留痕的项目允许首次补测|SC-02 补测失败后申报门槛生效复测转通过归档放行)$ scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 autocommit 合入后空闲补测放行并留痕真实结果
ok 2 - SC-02 补测失败后申报门槛生效复测转通过归档放行
ok 3 - SC-03 从未留痕的项目允许首次补测
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T00:02:55.179Z · /Users/adichou/Documents/src/agent-team-board · 3ee58a717ed45eb399ef8ae32a521de5e00c8e8e · `node --test --test-name-pattern ^(?:SC-01 autocommit 合入后空闲补测放行并留痕真实结果|SC-03 从未留痕的项目允许首次补测|SC-02 补测失败后申报门槛生效复测转通过归档放行)$ scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 autocommit 合入后空闲补测放行并留痕真实结果
ok 2 - SC-02 补测失败后申报门槛生效复测转通过归档放行
ok 3 - SC-03 从未留痕的项目允许首次补测
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-015/1797465686458-0644835a`。
