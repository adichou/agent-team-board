# 测试报告 — BUG-20261202-011 定时任务变异测试跑绿：SC-01 开发新增用例未登记时上报被拦下，补登记后重新上报成功

- 时间：2026-12-02T22:37:38.205Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-timer 虚拟时钟 / lite-cmd-mgr 打桩 / 内存 Git，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-011
- 上报时工作区 HEAD：9652407aa1df8a46997a72ebd879eec82e95a575

变异阶段改用例级核验：3.5 步先逐文件比对基线与窗口版本圈出新增/断言变更用例（scopeByFile），无核验对象（纯删用例/改模板）的文件不进入复验、不判稳定跑绿、不提 Bug、不计入断言成功计数；稳定跑绿提单的用例名按核验对象逐条记录（不再用 cases[0] 顶替），标题与去重仍取第一条（同来源合单不变）；3.6 步窗口实现核查与用例级范围叠加（有核验对象即便无实现提交也按用例核验）。TDD：本单 2 例（testDeletionOnlyNoStableGreen / testBugNamesVerifiedCase）先红后绿；关联回归 REQ-20261127-001 六例 SC-MUT-01~06、BUG-20261202-008/009/010 与 20261201-003 套件共 21 例全绿；eslint 两改动文件 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T22:37:40.165Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-011 · 9652407aa1df8a46997a72ebd879eec82e95a575 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T22:38:39.317Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-011 · 9652407aa1df8a46997a72ebd879eec82e95a575 · `node --test --test-name-pattern ^(?:BUG-20261202-011 只删存量用例的文件不得判稳定跑绿提单|BUG-20261202-011 稳定跑绿提单用例名应为核验出跑绿的用例)$ scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261202-011 只删存量用例的文件不得判稳定跑绿提单
ok 2 - BUG-20261202-011 稳定跑绿提单用例名应为核验出跑绿的用例
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T22:38:41.135Z · /Users/adichou/Documents/src/agent-team-board · fcd4b42043b1672d12aaa31004a82e4321aacf95 · `node --test --test-name-pattern ^(?:BUG-20261202-011 只删存量用例的文件不得判稳定跑绿提单|BUG-20261202-011 稳定跑绿提单用例名应为核验出跑绿的用例)$ scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261202-011 只删存量用例的文件不得判稳定跑绿提单
ok 2 - BUG-20261202-011 稳定跑绿提单用例名应为核验出跑绿的用例
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-011/1796251060099-ab13158f`。
