# 测试报告 — BUG-20261202-025 定时任务变异测试跑绿：SC-01 无引用块拒绝并给写法示例

- 时间：2026-12-02T23:04:23.613Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-board + 内存 Git + node --test TAP 桩，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-025
- 上报时工作区 HEAD：702acdaf281c6c12b3357ebc5dad3081a00fd2c7

跑绿提单归属优先级修正：稳定跑绿提单先取窗口内把该文件带入核验的提交主题单号（带来用例/断言变更的条目），主题解析不出再回退 文件名单号→方法名→登记路径 既有归属链。修复场景：同一测试文件被两个条目分别登记（code-ref-js 同 path），旧口径按登记路径命中带来旧用例的条目 REQ-20261001-003，现按窗口提交主题正确归属 REQ-20261001-004。TDD：本单 SC-MB-01（提单点名窗口新增用例 SC-B-01、来源写 REQ-20261001-004、旧用例不冒名）先红后绿；关联回归 BUG-20261202-008/010/013/014/015/021 共 12 例全绿；eslint 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T23:04:26.023Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-025 · 702acdaf281c6c12b3357ebc5dad3081a00fd2c7 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T23:05:25.466Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-025 · 702acdaf281c6c12b3357ebc5dad3081a00fd2c7 · `node --test --test-name-pattern ^(?:SC-MB-01 跑绿提单点名窗口内变更用例)$ scripts/tests/ui/tasks/cron-mutation-case-bug-20261202-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MB-01 跑绿提单点名窗口内变更用例
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T23:05:26.921Z · /Users/adichou/Documents/src/agent-team-board · 1a0e3d77626e9add28c4a7a905ee36c1e9c67594 · `node --test --test-name-pattern ^(?:SC-MB-01 跑绿提单点名窗口内变更用例)$ scripts/tests/ui/tasks/cron-mutation-case-bug-20261202-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MB-01 跑绿提单点名窗口内变更用例
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-025/1796252665965-1ab62e53`。
