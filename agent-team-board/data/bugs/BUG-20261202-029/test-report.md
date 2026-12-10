# 测试报告 — BUG-20261202-029 定时任务变异测试跑绿：T1-lite 设置非法选择矩阵与计数器保留

- 时间：2026-12-02T23:06:32.931Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-board + 内存 Git + node --test TAP 桩，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-029
- 上报时工作区 HEAD：92ca627b354dcebe7539c48e26b54a4d8d3b28f5

本单误报已由既有用例级核验修复覆盖，本轮无代码改动：窗口内对既有测试文件仅删除存量用例（含其专属 import），剩余用例断言逐字未动——f_mutationCaseScope 断言表达式签名比对判无核验对象（BUG-20261202-011/012 修复链已合入 dev），文件不判 stable-green、不提 Bug、按 non-case 留痕；提单也不再用剩余存量用例冒名。验证：本单 2 例红灯用例（SC-01 存量用例不判跑绿 / SC-02 提单不冒名剩余用例）在当前 dev 工作区实测全部通过；同链关联回归此前复验均绿。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T23:06:35.441Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-029 · 92ca627b354dcebe7539c48e26b54a4d8d3b28f5 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T23:07:35.405Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-029 · 92ca627b354dcebe7539c48e26b54a4d8d3b28f5 · `node --test --test-name-pattern ^(?:SC-01 窗口内仅删除用例时存量用例不得判稳定跑绿|SC-02 跑绿提单不得冒名文件剩余的存量用例)$ scripts/tests/ui/tasks/cron-mutation-delete-case-bug-20261202-029.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 窗口内仅删除用例时存量用例不得判稳定跑绿
ok 2 - SC-02 跑绿提单不得冒名文件剩余的存量用例
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T23:07:37.348Z · /Users/adichou/Documents/src/agent-team-board · bbf6ecbadbb0a056a8884dbae9bf10f1c1e003d1 · `node --test --test-name-pattern ^(?:SC-01 窗口内仅删除用例时存量用例不得判稳定跑绿|SC-02 跑绿提单不得冒名文件剩余的存量用例)$ scripts/tests/ui/tasks/cron-mutation-delete-case-bug-20261202-029.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 窗口内仅删除用例时存量用例不得判稳定跑绿
ok 2 - SC-02 跑绿提单不得冒名文件剩余的存量用例
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-029/1796252795383-de34ac21`。
