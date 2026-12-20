# 测试报告 — BUG-20261218-013 受管项目的服务进程与 atb 命令行可以来自不同构建（beta / default）且无一致性校验

- 时间：2026-12-18T09:50:53.030Z
- 执行者：sess_subagent_agent_574e184b-6e38-4825-ae6c-a5f523af800e
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-013
- 上报时工作区 HEAD：4ba0b3d3e79c0572ea5b4ecd92166714e6aadf6a

调度执行链路构建一致性校验修复完成：新增构建身份模块（构建根 realpath + git 提交/脏标记 + package.json 真实版本），/api/health 下发 build 字段、version 改真实版本（替代写死 0.1.1）；loop mergeback、run autocommit、串行上报即合回的回执、loop fulltest --rerun 四入口前置同源校验（本体项目比对项目构建根，受管项目探测 8888/7777 服务比对 build.root，探测不到放行），合回体在合回前验证通过、即将写 dev 的时刻校验，不一致非 0 退出并点名两侧构建根与修正方式；调度提示词合回/全量测试指令统一为 node 生成方构建绝对入口。引入来源：REQ-20261212-001（调度入口无校验），裸 atb 随 REQ-20261216-011，version 0.1.1 随 REQ-20260902-003。本单 9 条用例登记时 7 红 2 绿、修复后全绿；npm run lint 0 错 0 警；关联既有用例回归 9 组 135 例全绿；主干已知 11 条稳定失败修复前后不变；真实环境实跑：提示词绝对入口在临时项目实际完成合回与全量测试（真实服务在跑、projects 不含临时项目、探测放行），第二份构建对本体检出执行 fulltest --rerun 被拒（退出码 1、点名两侧构建根）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T09:55:02.527Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-013 · 4ba0b3d3e79c0572ea5b4ecd92166714e6aadf6a · `npm run lint` · 通过（退出码 0）
- 2026-12-18T09:56:38.688Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-013 · 4ba0b3d3e79c0572ea5b4ecd92166714e6aadf6a · `node --test --test-name-pattern ^(?:SC-05 health 下发构建身份与真实版本)$ scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 health 下发构建身份与真实版本
````

- 2026-12-18T09:56:39.903Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-013 · 4ba0b3d3e79c0572ea5b4ecd92166714e6aadf6a · `node --test --test-name-pattern ^(?:SC-01 本体项目上异构构建执行 mergeback 被拒绝|SC-02 本体项目上异构构建执行 autocommit 重试被拒绝|SC-03 本体项目上异构构建的串行合回回执被拒绝|SC-07 本体项目上异构构建执行 fulltest 复测被拒绝|SC-04 受管项目由异构服务承载时 mergeback 被拒绝|SC-06 调度提示词合回与全量测试指令用同源 node 入口)$ scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 本体项目上异构构建执行 mergeback 被拒绝
ok 2 - SC-02 本体项目上异构构建执行 autocommit 重试被拒绝
ok 3 - SC-03 本体项目上异构构建的串行合回回执被拒绝
ok 4 - SC-04 受管项目由异构服务承载时 mergeback 被拒绝
ok 5 - SC-06 调度提示词合回与全量测试指令用同源 node 入口
ok 6 - SC-07 本体项目上异构构建执行 fulltest 复测被拒绝
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T09:56:40.958Z · /Users/adichou/Documents/src/agent-team-board · 39ee05b7cb7478387c8ded24d44e07bd44450da0 · `node --test --test-name-pattern ^(?:SC-05 health 下发构建身份与真实版本)$ scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 health 下发构建身份与真实版本
````

- 2026-12-18T09:56:42.904Z · /Users/adichou/Documents/src/agent-team-board · 39ee05b7cb7478387c8ded24d44e07bd44450da0 · `node --test --test-name-pattern ^(?:SC-01 本体项目上异构构建执行 mergeback 被拒绝|SC-02 本体项目上异构构建执行 autocommit 重试被拒绝|SC-03 本体项目上异构构建的串行合回回执被拒绝|SC-07 本体项目上异构构建执行 fulltest 复测被拒绝|SC-04 受管项目由异构服务承载时 mergeback 被拒绝|SC-06 调度提示词合回与全量测试指令用同源 node 入口)$ scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 本体项目上异构构建执行 mergeback 被拒绝
ok 2 - SC-02 本体项目上异构构建执行 autocommit 重试被拒绝
ok 3 - SC-03 本体项目上异构构建的串行合回回执被拒绝
ok 4 - SC-04 受管项目由异构服务承载时 mergeback 被拒绝
ok 5 - SC-06 调度提示词合回与全量测试指令用同源 node 入口
ok 6 - SC-07 本体项目上异构构建执行 fulltest 复测被拒绝
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-013/1797587702366-2860e822`。
