# 测试报告 — BUG-20261217-010 atb return-analysis 交回分析后旧的「待人工确认提交」记录不作废，条目无法重新认领

- 时间：2026-12-16T23:33:39.098Z
- 执行者：dev-9
- 测试框架：Node.js（node --test）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-010
- 上报时工作区 HEAD：93a770853a0327f8d451a8112defb8890da6db86

交回分析随单作废条目名下等待中的待人工确认提交挂起并恢复队列派发，重新排队后认领与派发不再被旧挂起拦截；复用停放工作区现场，实现与用例核对齐备后实测 npm run lint 0 错 0 警、本单关联用例 SC-01/02/03 全绿（SC-03 注入形状已返工修订，修复前红灯复现、修复后全绿）；引入来源 BUG-20261128-006（统一条目离开开发即作废提交挂起时漏掉交回分析专用通路）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T00:04:33.247Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-010 · 5cd9cd5e4ed9df33308290811d199ee915c12f2a · `npm run lint` · 通过（退出码 0）
- 2026-12-17T00:06:02.529Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-010 · 5cd9cd5e4ed9df33308290811d199ee915c12f2a · `node --test --test-name-pattern ^(?:SC-01 交回分析作废提交挂起并保留失败现场|SC-03 作废落账失败交回分析不生效解除故障后重试成功|SC-02 交回分析后重新排队派发与认领不再被旧挂起拦截)$ scripts/tests/bin/tasks/return-analysis-cancel-confirm-bug-20261217-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 交回分析作废提交挂起并保留失败现场
ok 2 - SC-02 交回分析后重新排队派发与认领不再被旧挂起拦截
ok 3 - SC-03 作废落账失败交回分析不生效解除故障后重试成功
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T00:06:03.312Z · /Users/adichou/Documents/src/agent-team-board · 57a2f650577d7a999169fea53f7018c2b0ef2de1 · `node --test --test-name-pattern ^(?:SC-01 交回分析作废提交挂起并保留失败现场|SC-03 作废落账失败交回分析不生效解除故障后重试成功|SC-02 交回分析后重新排队派发与认领不再被旧挂起拦截)$ scripts/tests/bin/tasks/return-analysis-cancel-confirm-bug-20261217-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 交回分析作废提交挂起并保留失败现场
ok 2 - SC-02 交回分析后重新排队派发与认领不再被旧挂起拦截
ok 3 - SC-03 作废落账失败交回分析不生效解除故障后重试成功
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-010/1797465873122-1a2f9202`。
