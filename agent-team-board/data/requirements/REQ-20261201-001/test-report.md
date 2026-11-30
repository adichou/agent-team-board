# 测试报告 — REQ-20261201-001 AI 分析按规格逐项映射测试用例并在上报时校验 README 基线

- 时间：2026-11-30T19:59:47.144Z
- 执行者：zcode-batch-164-4
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-001
- 上报时工作区 HEAD：3ec4cebc635db6baa250c423160cd5f4dbf28463

refine done 增加规格映射核验：带工作区条目先提交条目分支、按提交版 README/用例文档逐项核对（SPEC-02/03），不一致退回并保留提交与来源分支哈希（SPEC-04）；首次成功提交为规格基线（SPEC-05）；领取时点切换新旧规则（SPEC-06）；分析提示词补映射要求（SPEC-01）。lint 通过；本单用例 1/1 绿，相邻套件 92/92 绿

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-30T19:59:50.950Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-001 · 3ec4cebc635db6baa250c423160cd5f4dbf28463 · `npm run lint` · 通过（退出码 0）
- 2026-11-30T20:00:38.462Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-001 · 3ec4cebc635db6baa250c423160cd5f4dbf28463 · `node --test --test-name-pattern ^(?:SC-02 不一致退回后使用新提交复核)$ scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 不一致退回后使用新提交复核
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-30T20:00:39.048Z · /Users/adichou/Documents/src/agent-team-board · 6521f0707bfc4f557355ca162a34a75698c5ac91 · `node --test --test-name-pattern ^(?:SC-02 不一致退回后使用新提交复核)$ scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 不一致退回后使用新提交复核
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-001/1796068790900-ed570869`。
