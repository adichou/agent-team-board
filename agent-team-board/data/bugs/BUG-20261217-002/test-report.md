# 测试报告 — BUG-20261217-002 代码检视报告中，代码变更的行数指统计源代码，不要统计配置文件，测试代码

- 时间：2026-12-16T18:02:02.117Z
- 执行者：dev-l
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-002
- 上报时工作区 HEAD：52be882aaf04ef39cb3778fd851b4109ecc3f738

变更行数收窄为源代码口径（BUG-20261217-002）：摘除 case-dev-changes.mjs 聚合循环中依赖清单/配置(两处)/测试(三形态)/需求说明文档/产品文档五类分支的 f_accLineStats 累加，保留公开接口与其它代码两类源码分支；行数字段形态、概览行文案、前端渲染与空态兼容不动。npm run lint 通过；本单 3 条新用例全绿，修订后的 REQ-20261216-019 全文件 5 例全绿；新增界面用例稳定性复核单跑 5 轮全过、与同族文件并行 8/8 通过。引入来源 REQ-20261216-019：原统计范围按当时确认规格实现，本单为用户口径收窄决定。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:36:16.095Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-002 · 4597a5fcd8659e1aa35d78fbd69ac33adf7decb5 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T18:37:38.981Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-002 · 4597a5fcd8659e1aa35d78fbd69ac33adf7decb5 · `node --test --test-name-pattern ^(?:SC-01 混合变更只统计源代码行数|SC-02 纯配置与测试变更时显示无变更|SC-03 依赖清单与文档变更不计入行数)$ scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 混合变更只统计源代码行数
ok 2 - SC-02 纯配置与测试变更时显示无变更
ok 3 - SC-03 依赖清单与文档变更不计入行数
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T18:37:40.972Z · /Users/adichou/Documents/src/agent-team-board · b490d5dc21672dea37e6cf15239b5a958a6a6532 · `node --test --test-name-pattern ^(?:SC-01 混合变更只统计源代码行数|SC-02 纯配置与测试变更时显示无变更|SC-03 依赖清单与文档变更不计入行数)$ scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 混合变更只统计源代码行数
ok 2 - SC-02 纯配置与测试变更时显示无变更
ok 3 - SC-03 依赖清单与文档变更不计入行数
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-002/1797446175960-11cf4a1d`。
