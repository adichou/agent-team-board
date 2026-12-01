# 测试报告 — BUG-20261201-006 退回已计划后重新领取：工作区在认领前已同步 dev 时，用例保护基线未随目标分支刷新，上报被误拦

- 时间：2026-12-01T08:34:37.987Z
- 执行者：zcode-dev-case-baseline
- 测试框架：node:test（litenvi 内存环境）+ ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-006
- 上报时工作区 HEAD：b70e1c7a15e45f6a3b411b874352825d0755d580

已修复：条目退回已计划后重新认领时，用例对照清单的校正改为只看结果——文件在本单工作区当前提交里的版本与 dev 最新版本相同（本单没动过）就换成 dev 版本；本单未提交或已提交到工作分支的改动仍保留认领时对照、照常拦截。认领同步成功即把 dev 最新提交交给校正，不再要求认领时工作区提交确实变了。引入来源：BUG-20261128-007。验证：npm run lint（eslint . --max-warnings 0）退出码 0；本单用例 scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs 3/3 通过（SC-01、SC-02 先红后绿；SC-03 为开发阶段补的护栏，写出即绿，已登记）；相邻套件 baseline-stale-entries-bug-20261129-001、requeue-baseline-bug-20261128-007、receipt-dev-deleted-baseline-bug-20261129-002、report-confirmed-cases-req-20261125-001 合计 24/24 通过。未改 lint 配置，未删改已确认用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T08:34:38.463Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-006 · b70e1c7a15e45f6a3b411b874352825d0755d580 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T08:36:40.334Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-006 · b70e1c7a15e45f6a3b411b874352825d0755d580 · `node --test --test-name-pattern ^(?:SC-01 认领前已同步 dev 时重新认领的对照版本随目标分支刷新|SC-02 认领前已同步 dev 时基线刷新不包庇本单改动的已确认用例|SC-03 认领前已同步 dev 时基线刷新不洗白本单已提交到工作分支的用例改动)$ scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 认领前已同步 dev 时重新认领的对照版本随目标分支刷新
ok 2 - SC-02 认领前已同步 dev 时基线刷新不包庇本单改动的已确认用例
ok 3 - SC-03 认领前已同步 dev 时基线刷新不洗白本单已提交到工作分支的用例改动
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T08:36:41.760Z · /Users/adichou/Documents/src/agent-team-board · 47c152c958a8981af18d70b6e65e95eedf69d102 · `node --test --test-name-pattern ^(?:SC-01 认领前已同步 dev 时重新认领的对照版本随目标分支刷新|SC-02 认领前已同步 dev 时基线刷新不包庇本单改动的已确认用例|SC-03 认领前已同步 dev 时基线刷新不洗白本单已提交到工作分支的用例改动)$ scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 认领前已同步 dev 时重新认领的对照版本随目标分支刷新
ok 2 - SC-02 认领前已同步 dev 时基线刷新不包庇本单改动的已确认用例
ok 3 - SC-03 认领前已同步 dev 时基线刷新不洗白本单已提交到工作分支的用例改动
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-006/1796114078305-dc31b362`。
