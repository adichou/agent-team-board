# 测试报告 — BUG-20261202-020 定时任务变异测试跑绿：SC-SITE-11 模块导航结构与 CI 无残留

- 时间：2026-12-02T22:59:18.855Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-board + 内存 Git + node --test TAP 桩，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-020
- 上报时工作区 HEAD：8a02f7645331821d8f9440fe224334daa073788c

本单误报已由既有用例级核验修复覆盖，本轮无代码改动：窗口内对 site-nav 型文件的变更只有删除 SC-SITE-12 与注释/import 收敛，SC-SITE-11 断言逐字未动——f_mutationCaseScope 断言表达式签名比对判无核验对象（BUG-20261202-011/012 修复链已合入 dev），文件不判 stable-green、不提 Bug、按 non-case 留痕。验证：本单 2 例红灯用例（SC-CASELEVEL-01 未变更用例不判跑绿提单 / SC-CASELEVEL-02 提单只落在断言变更用例）在当前 dev 工作区实测全部通过；同链关联回归此前复验均绿。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T22:59:21.211Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-020 · 8a02f7645331821d8f9440fe224334daa073788c · `npm run lint` · 通过（退出码 0）
- 2026-12-02T23:00:21.232Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-020 · 8a02f7645331821d8f9440fe224334daa073788c · `node --test --test-name-pattern ^(?:SC-CASELEVEL-01 窗口内未变更用例不得判稳定跑绿提单|SC-CASELEVEL-02 跑绿提单只落在断言变更用例上)$ scripts/tests/ui/tasks/cron-mutation-caselevel-bug-20261202-020.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CASELEVEL-01 窗口内未变更用例不得判稳定跑绿提单
ok 2 - SC-CASELEVEL-02 跑绿提单只落在断言变更用例上
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T23:00:23.208Z · /Users/adichou/Documents/src/agent-team-board · 6df82a0688ad97c0580611cf0cbb14388e459b41 · `node --test --test-name-pattern ^(?:SC-CASELEVEL-01 窗口内未变更用例不得判稳定跑绿提单|SC-CASELEVEL-02 跑绿提单只落在断言变更用例上)$ scripts/tests/ui/tasks/cron-mutation-caselevel-bug-20261202-020.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CASELEVEL-01 窗口内未变更用例不得判稳定跑绿提单
ok 2 - SC-CASELEVEL-02 跑绿提单只落在断言变更用例上
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-020/1796252361148-6de72c7d`。
