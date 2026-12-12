# 测试报告 — BUG-20261212-001 看板卡片「已停放 · 交回分析」标注在分析重跑后不更新

- 时间：2026-12-12T18:15:34.533Z
- 执行者：zcode-dev-1213-02
- 测试框架：litenvi 开启：eslint + 本单关联用例

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-001
- 上报时工作区 HEAD：223fdf90dfbcfb9fd92f002ef1070326e5f6cd7f

修复看板卡片「已停放 · 交回分析」标注在分析重跑后不更新：服务端 f_attachWorktreeSummaries 新增 returnReplanned 小字段（按状态历史：最近一次 开发中→已接受 之后又进过计划且当前不在开发中），卡片标注届时只显示「已停放」，悬停提示与工作区记录保留完整原因不改写；列表仍不下发整段历史、刷新签名未扩大；详情抽屉补停放提示条（只覆盖交回分析停放，受阻/失败/清理记录已解除等其余停放沿 SC-37、SC-11 已确认现状），词条「工作区已停放」进中英文案表。引入来源：REQ-20261125-005（已核验）。本单 10 条用例修复前 5 红 5 绿、修复后全绿；lint 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T18:15:42.807Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-001 · 223fdf90dfbcfb9fd92f002ef1070326e5f6cd7f · `npm run lint` · 通过（退出码 0）
- 2026-12-12T18:17:11.568Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-001 · 223fdf90dfbcfb9fd92f002ef1070326e5f6cd7f · `node --test --test-name-pattern ^(?:SC-01 交回分析后重新进入计划，卡片只标注「已停放」|SC-02 条目移入计划后无需重载，轮询后卡片即显示「已停放」|SC-03 重新进计划后被移出计划，卡片仍只标注「已停放」|SC-05 重新进计划后详情抽屉仍能看到完整交回原因|SC-09 英文界面下重新进计划的停放条目标注为 Parked)$ scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 交回分析后重新进入计划，卡片只标注「已停放」
ok 2 - SC-02 条目移入计划后无需重载，轮询后卡片即显示「已停放」
ok 3 - SC-03 重新进计划后被移出计划，卡片仍只标注「已停放」
ok 4 - SC-05 重新进计划后详情抽屉仍能看到完整交回原因
ok 5 - SC-09 英文界面下重新进计划的停放条目标注为 Parked
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T18:17:18.445Z · /Users/adichou/Documents/src/agent-team-board · 61965d56d3de75652877da923a8ce5a68eb2a6b0 · `node --test --test-name-pattern ^(?:SC-01 交回分析后重新进入计划，卡片只标注「已停放」|SC-02 条目移入计划后无需重载，轮询后卡片即显示「已停放」|SC-03 重新进计划后被移出计划，卡片仍只标注「已停放」|SC-05 重新进计划后详情抽屉仍能看到完整交回原因|SC-09 英文界面下重新进计划的停放条目标注为 Parked)$ scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 交回分析后重新进入计划，卡片只标注「已停放」
ok 2 - SC-02 条目移入计划后无需重载，轮询后卡片即显示「已停放」
ok 3 - SC-03 重新进计划后被移出计划，卡片仍只标注「已停放」
ok 4 - SC-05 重新进计划后详情抽屉仍能看到完整交回原因
ok 5 - SC-09 英文界面下重新进计划的停放条目标注为 Parked
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-001/1797099342742-e8a27d45`。
