# 测试报告 — BUG-20261219-008 版本计划的“基本信息”等页签需要往左靠齐，标题的状态标签删除

- 时间：2026-12-19T04:29:01.515Z
- 执行者：sess_subagent_agent_3f63788c-4588-4dd5-8b57-709e2c0305a0
- 测试框架：node:test + lite-browser

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-008
- 上报时工作区 HEAD：365188f6a1179cbfdc6fe3ba499db8706951e9a3

版本计划详情标题栏修复：.bld-detail-head-main flex 改 0 0 auto 使四页签紧跟标题左靠，新增 .rel-detail-head .bld-plan-acts margin-left:auto 保删除按钮贴右；renderDetail 标题 h3 去除 statusChipFor 状态徽标，状态保留在基本信息。本单 2 用例与 REQ-20261218-016 回归 4 例全绿，lint 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T05:43:52.546Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-008 · 1df8fd98a889b836bc4ed0f559a4e950f11e8fd0 · `npm run lint` · 通过（退出码 0）
- 2026-12-19T05:45:30.208Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-008 · 1df8fd98a889b836bc4ed0f559a4e950f11e8fd0 · `node --test --test-name-pattern ^(?:SC-01 页签紧跟标题左靠齐且删除按钮仍靠右|SC-02 标题状态标签删除且状态保留在基本信息)$ scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 页签紧跟标题左靠齐且删除按钮仍靠右
ok 2 - SC-02 标题状态标签删除且状态保留在基本信息
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-19T05:46:04.033Z · /Users/adichou/Documents/src/agent-team-board · 017a35d87362751da8781a1e25aec4f8ed2ffc26 · `node --test --test-name-pattern ^(?:SC-01 页签紧跟标题左靠齐且删除按钮仍靠右|SC-02 标题状态标签删除且状态保留在基本信息)$ scripts/tests/ui/build/release-plan-tabs-bug-20261219-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 页签紧跟标题左靠齐且删除按钮仍靠右
ok 2 - SC-02 标题状态标签删除且状态保留在基本信息
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-008/1797659032422-a8940543`。
