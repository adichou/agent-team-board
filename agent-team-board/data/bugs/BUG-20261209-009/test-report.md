# 测试报告 — BUG-20261209-009 两个合并 Bug 的真实数据验收项没有自动化用例：BUG-20261209-006 的 EXPECT-05、BUG-20261209-007 的 EXPECT-04 被豁免

- 时间：2026-12-09T09:21:29.517Z
- 执行者：sess_subagent_agent_0ec95e76-89d8-4106-8e62-5881f46ef4d1
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-009
- 上报时工作区 HEAD：086ca9b76a894773c710c9c47b2d7b3bfdb78b2d

为 BUG-20261209-006 EXPECT-05 与 BUG-20261209-007 EXPECT-04 被豁免的「2.0.0 真实数据预演」验收补自动化用例：按真实数据结构缩小后在内存 Git 固化三条护栏用例——SC-01 已发布条目漏选提交自动纳入并记原版本（released-item + 条目号 + 原版本编号，先于依赖它的所选提交重放，不报缺少前置提交）、SC-02 文档合并托管的混合提交文档跳过代码照常重放（docsManaged 留痕，main 文档保持文档合并版本）、SC-03 两场景叠加一次合并互不干扰且结果与各自单独跑一致。零业务代码改动（scripts/lib、server.mjs、web 不动）；本单与 006/007 用例文档未改。验证：本单用例 pass 3 / fail 0（护栏即绿，行为未回退）、关联回归 006+007 共 11 条全过、npm run lint 0 错 0 警，退出码均 0。用例已登记 test-cases.md，无豁免行。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T09:21:29.830Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-009 · 650c604f72b158ca18b40fdf816c9899c60511f9 · `npm run lint` · 通过（退出码 0）
- 2026-12-09T09:23:04.351Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-009 · 650c604f72b158ca18b40fdf816c9899c60511f9 · `node --test --test-name-pattern ^(?:SC-01 已发布条目漏选提交缩小场景自动纳入并记原版本|SC-02 文档托管的混合提交缩小场景文档跳过代码重放|SC-03 两场景叠加一次合并互不干扰)$ scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布条目漏选提交缩小场景自动纳入并记原版本
ok 2 - SC-02 文档托管的混合提交缩小场景文档跳过代码重放
ok 3 - SC-03 两场景叠加一次合并互不干扰
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T09:23:06.786Z · /Users/adichou/Documents/src/agent-team-board · 9cb19c091502b0992a2ab15ec49aa50400993ebe · `node --test --test-name-pattern ^(?:SC-01 已发布条目漏选提交缩小场景自动纳入并记原版本|SC-02 文档托管的混合提交缩小场景文档跳过代码重放|SC-03 两场景叠加一次合并互不干扰)$ scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布条目漏选提交缩小场景自动纳入并记原版本
ok 2 - SC-02 文档托管的混合提交缩小场景文档跳过代码重放
ok 3 - SC-03 两场景叠加一次合并互不干扰
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-009/1796808089730-84147c02`。
