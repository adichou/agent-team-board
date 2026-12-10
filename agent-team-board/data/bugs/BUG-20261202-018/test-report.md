# 测试报告 — BUG-20261202-018 定时任务变异测试跑绿：demo-embed 路由匹配与放行

- 时间：2026-12-02T22:56:36.742Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-board + 内存 Git + node --test TAP 桩，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-018
- 上报时工作区 HEAD：0a19ccf63ea12238f90bed0a2e2bdb0a0f644c84

本单误报已由既有用例级核验修复覆盖，本轮无代码改动：窗口内对既有用例仅补 t.after 清理逻辑（用例标题与断言逐字不变）时，f_mutationCaseScope 按断言表达式签名比对判无新增/断言变更用例（BUG-20261202-012 修复，已合入 dev），该文件不判 stable-green、不提 Bug、按 non-case 如实留痕。验证：本单红灯用例 SC-BUG01 在当前 dev 工作区实测通过（原登记为红灯：stable-green+提单+failed 三断言，现全部满足预期）；关联回归 cron-mutation-req-20261127-001 与 BUG-20261202-011/012 套件此前复验均绿。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T22:56:39.169Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-018 · 0a19ccf63ea12238f90bed0a2e2bdb0a0f644c84 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T22:57:38.742Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-018 · 0a19ccf63ea12238f90bed0a2e2bdb0a0f644c84 · `node --test --test-name-pattern ^(?:SC-BUG01 窗口内仅补清理逻辑的既有文件不判稳定跑绿不提 Bug)$ scripts/tests/ui/tasks/cron-mutation-bug-20261202-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG01 窗口内仅补清理逻辑的既有文件不判稳定跑绿不提 Bug
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T22:57:40.398Z · /Users/adichou/Documents/src/agent-team-board · 65db6df371cf3d1ad54fa9cc4bd26a98771c9ab1 · `node --test --test-name-pattern ^(?:SC-BUG01 窗口内仅补清理逻辑的既有文件不判稳定跑绿不提 Bug)$ scripts/tests/ui/tasks/cron-mutation-bug-20261202-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG01 窗口内仅补清理逻辑的既有文件不判稳定跑绿不提 Bug
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-018/1796252199110-caa992fa`。
