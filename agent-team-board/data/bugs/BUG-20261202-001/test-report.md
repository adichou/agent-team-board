# 测试报告 — BUG-20261202-001 atb run autocommit 对手工开发运行（manual-单号，无批次号）重试收口提交时崩溃：path 参数为 null

- 时间：2026-12-02T15:26:13.521Z
- 执行者：zcode-exec-1202
- 测试框架：node --test（本单 2 例先红后绿 + worktree-lifecycle 48 例 + refine-autocommit 12 例）+ eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-001
- 上报时工作区 HEAD：1d6ea8220cbdaa83e5dc17d4ac49f8c3047e6ba9

i_retryAutoCommit 不再按批次号硬取批次：手工运行（manual-单号，batchId null）回退用 dataDir 父目录作项目根，重试合回与快照提交走同一安全值；未上报守卫与批量运行行为不变。SC-BUG-01/02 先红后绿 2/2，回归 48+12 全绿，lint 0 错 0 警告。引入来源 REQ-20260911-009

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T15:26:16.899Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-001 · 1d6ea8220cbdaa83e5dc17d4ac49f8c3047e6ba9 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T15:27:39.328Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-001 · 1d6ea8220cbdaa83e5dc17d4ac49f8c3047e6ba9 · `node --test --test-name-pattern ^(?:SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回|SC-BUG-02 手工开发重试合回成功后，再执行同一命令不重复提交)$ scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回
ok 2 - SC-BUG-02 手工开发重试合回成功后，再执行同一命令不重复提交
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T15:27:40.264Z · /Users/adichou/Documents/src/agent-team-board · a4814cfe848b9c4e5c0120bac49216931e7c6304 · `node --test --test-name-pattern ^(?:SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回|SC-BUG-02 手工开发重试合回成功后，再执行同一命令不重复提交)$ scripts/tests/bin/agent/autocommit-manual-bug-20261202-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回
ok 2 - SC-BUG-02 手工开发重试合回成功后，再执行同一命令不重复提交
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-001/1796225176711-37648c6b`。
