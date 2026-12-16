# 测试报告 — BUG-20261216-015 定时测试失败：SC-07 宿主插件技能改壳且清单指向壳目录 等 14 条用例

- 时间：2026-12-16T17:59:08.029Z
- 执行者：dev-i
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-015
- 上报时工作区 HEAD：ebd523a46720b023440477e6fb22c4484006f23e

再分析后开发收口轮（run-20261217-1152）：完成工作区遗留的同步 dev 未完成合并（README.md 冲突取本单新版，dev 侧旧登记版追加失败记录的归属已在再分析分流），help 测试文件保持再分析收敛的 dev 侧干净版（与 dev 逐字一致，归因 BUG-20261216-012）。G1 业务修复已由并行单 BUG-20261216-012 在 dev 落地，本单无业务代码改动；落地范围为分析侧测试修订——G2 serve-command-module-mode 装配剔除 ATB_PORT/ATB_MODE/ATB_SERVICE_LOG（EXPECT-04）、G3 timer-real-wait-gate 淘汰失效 SC-1（EXPECT-05），随本轮收口合回 dev。验证（工作区根执行）：npm run lint 通过（0 错 0 警，退出码 0）；help 8/8、cli-copy 2/2、serve 污染环境与干净环境各 4/4、timer 1/1、skills 7/7、product-docs 4/4 全绿；package 8/9——唯一红 SC-PACK-01 预期 2 命中范围外文件 stack-support.md（另立单 BUG-20261217-003 承接，见 test-cases.md UC-01），本单范围断言无单号。开发轮未新增用例，test-cases.md 登记 12 块不变。引入来源：G1 由 BUG-20261216-004 引入（已由 BUG-20261216-012 修复）；G2 为 REQ-20261211-001/BUG-20261209-003 建立的测试装配未隔离发起环境；G3 由 REQ-20261215-004 引入；G4/G5 由 REQ-20261215-003 引入（dev 已修复）；G6 由 REQ-20261215-003 引入（已由 BUG-20261216-008 修复）。未跑全量（v2 口径）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:31:47.280Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-015 · fd85b9264bafedf3cd15e231c6ea56c5ccb879a2 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T18:33:11.386Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-015 · fd85b9264bafedf3cd15e231c6ea56c5ccb879a2 · `node --test --test-name-pattern ^(?:SC-01 atb --help 正常输出且全文没有条目编号|SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号|SC-07 独立 loop 帮助保留复跑说明且没有条目编号|SC-08 loop/run 参数错误保留用法且没有条目编号)$ scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb --help 正常输出且全文没有条目编号
ok 2 - SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
ok 3 - SC-07 独立 loop 帮助保留复跑说明且没有条目编号
ok 4 - SC-08 loop/run 参数错误保留用法且没有条目编号
````

- 2026-12-16T18:33:11.764Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-015 · fd85b9264bafedf3cd15e231c6ea56c5ccb879a2 · `node --test --test-name-pattern ^(?:SC-02 子命令迁移提示报错与初始化输出全文没有条目编号)$ scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 子命令迁移提示报错与初始化输出全文没有条目编号
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T18:33:12.523Z · /Users/adichou/Documents/src/agent-team-board · 9abd147b7b87c1b8102bc079b37e11057aaa8683 · `node --test --test-name-pattern ^(?:SC-01 atb --help 正常输出且全文没有条目编号|SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号|SC-07 独立 loop 帮助保留复跑说明且没有条目编号|SC-08 loop/run 参数错误保留用法且没有条目编号)$ scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb --help 正常输出且全文没有条目编号
ok 2 - SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
ok 3 - SC-07 独立 loop 帮助保留复跑说明且没有条目编号
ok 4 - SC-08 loop/run 参数错误保留用法且没有条目编号
````

- 2026-12-16T18:33:12.887Z · /Users/adichou/Documents/src/agent-team-board · 9abd147b7b87c1b8102bc079b37e11057aaa8683 · `node --test --test-name-pattern ^(?:SC-02 子命令迁移提示报错与初始化输出全文没有条目编号)$ scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 子命令迁移提示报错与初始化输出全文没有条目编号
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-015/1797445907147-cdc9a2c9`。
