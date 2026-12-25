# 测试报告 — BUG-20261225-010 Swift 用例断言失败被误报为「编译失败（未进入用例执行）」

- 时间：2026-12-25T08:06:16.877Z
- 执行者：worker-k7x9q
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-010
- 上报时工作区 HEAD：c5bb9c15ae90c54f54017730e45b704664eb8f00

摘要行执行记录识别修复：lintest-info 的 i_swiftRangeExecuted 纳入「筛选用例 …：passed|failed」摘要行形态（passed/failed 算已执行，not-executed/not-found 不计，零匹配不假通过不变），i_swiftRangeVerdict 断言失败分支认 failed 摘要行并在 detail 附「失败（assertion）」断言信息；使用点零改动。lint 退出码 0，本单 2 例转绿，影响表回归 6 份 27 例全绿，SC-02 单跑 5 轮加并行复核通过。引入来源：未定位（排查过程见 design.md——执行记录识别未跟进插件摘要行形态，BUG-20261225-003 放宽编译失败词形放大了误报面）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T08:11:43.724Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-010 · fb9c8237b0154121177f3a86d2bf9a06c660023e · `npm run lint` · 通过（退出码 0）
- 2026-12-25T08:13:51.502Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-010 · fb9c8237b0154121177f3a86d2bf9a06c660023e · `node --test --test-name-pattern ^(?:SC-01 摘要行形态的断言失败归类断言失败)$ scripts/tests/bin/tasks/swift-digest-verdict-bug-20261225-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 摘要行形态的断言失败归类断言失败
````

- 2026-12-25T08:13:51.966Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-010 · fb9c8237b0154121177f3a86d2bf9a06c660023e · `node --test --test-name-pattern ^(?:SC-02 手动测试卡单跑认摘要行通过记录)$ scripts/tests/ui/requirements/swift-digest-card-run-bug-20261225-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 手动测试卡单跑认摘要行通过记录
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T08:13:54.008Z · /Users/adichou/Documents/src/agent-team-board · 69129387c00fe54aaa58e2c3752bdb32a738ad8b · `node --test --test-name-pattern ^(?:SC-01 摘要行形态的断言失败归类断言失败)$ scripts/tests/bin/tasks/swift-digest-verdict-bug-20261225-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 摘要行形态的断言失败归类断言失败
````

- 2026-12-25T08:13:55.492Z · /Users/adichou/Documents/src/agent-team-board · 69129387c00fe54aaa58e2c3752bdb32a738ad8b · `node --test --test-name-pattern ^(?:SC-02 手动测试卡单跑认摘要行通过记录)$ scripts/tests/ui/requirements/swift-digest-card-run-bug-20261225-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 手动测试卡单跑认摘要行通过记录
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-010/1798186303553-9dc7cc27`。
