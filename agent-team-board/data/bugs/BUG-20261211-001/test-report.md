# 测试报告 — BUG-20261211-001 定时测试输出过长时通过/失败计数显示为 0

- 时间：2026-12-11T23:25:38.257Z
- 执行者：zcode-dev-loop1212
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-001
- 上报时工作区 HEAD：fb7ec0b9ed9b0dfc300d239bbc28a42ee664a033

定时测试输出过长时通过/失败计数显示为 0：passMatch/failMatch 改从完整输出 countSource 匹配（修复 REQ-20261203-003 提交 f4de343d 回退 BUG-20261201-008 修复引入的回归），截断摘要「总数未知」措辞改按计数是否可得分两态；护栏保留。lint 0 错误 0 警告；本单 3 用例全绿（SC-TR-01/02 修复前红灯已确认）；护栏 7 文件 46 用例 45 过 1 败，失败为既有 SC-MR-01 triggerAt 漂移（基线提交 d52025fa 同样失败，与本单无关，已登记 BUG-20261212-003）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T23:25:41.951Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-001 · fb7ec0b9ed9b0dfc300d239bbc28a42ee664a033 · `npm run lint` · 通过（退出码 0）
- 2026-12-11T23:27:13.941Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-001 · fb7ec0b9ed9b0dfc300d239bbc28a42ee664a033 · `node --test --test-name-pattern ^(?:SC-TR-02 输出截断但全部通过时仍说明已截断|SC-TR-01 输出截断且有失败用例时如实报告测试失败)$ scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-TR-01 输出截断且有失败用例时如实报告测试失败
ok 2 - SC-TR-02 输出截断但全部通过时仍说明已截断
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T23:27:15.418Z · /Users/adichou/Documents/src/agent-team-board · a02027baecf91fb3ca15a30b4e33c676fd9255a2 · `node --test --test-name-pattern ^(?:SC-TR-02 输出截断但全部通过时仍说明已截断|SC-TR-01 输出截断且有失败用例时如实报告测试失败)$ scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-TR-01 输出截断且有失败用例时如实报告测试失败
ok 2 - SC-TR-02 输出截断但全部通过时仍说明已截断
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261211-001/1797031541884-8db7c827`。
