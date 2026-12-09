# 测试报告 — BUG-20261209-002 依赖查找不认重放副本：已在 main 上的提交被报成「缺少前置提交」，合并被假障碍中止

- 时间：2026-12-09T02:50:06.127Z
- 执行者：dev-worker
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-002
- 上报时工作区 HEAD：97c5ea60fdcdf4bccdb89f776b77bade2e6dfef0

修复依赖查找不认重放副本（BUG-20261209-002）：候选循环排除「重放记录副本已是 main 祖先」的提交（原始 hash 是 main 祖先由 git log 天然排除），这类已在 main 上的提交不再被当成「缺少前置提交」blocker，也不纳入重放；确有未进 main 前置时点名口径不变（EXPECT-03）。归因引入来源 REQ-20261208-003（候选只按原始 hash 判断可达性）。红灯先行：SC-01/SC-02 修复前红灯（与 test-cases.md 分析轮记录一致），修复后 3 条用例全绿；同一路径既有用例 25 条（build-deps-req-20261208-003 / swallow+recover BUG-20261208-004 / included BUG-20261208-003 / merge-snapshot）无回归；lint（eslint --max-warnings 0 build-git.mjs + 本单测试文件）0 错 0 警。未新增用例，用例文档无需改。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T02:50:08.756Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-002 · 97c5ea60fdcdf4bccdb89f776b77bade2e6dfef0 · `npm run lint` · 通过（退出码 0）
- 2026-12-09T02:51:42.853Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-002 · 97c5ea60fdcdf4bccdb89f776b77bade2e6dfef0 · `node --test --test-name-pattern ^(?:SC-01 重放副本在 main 的祖先不再被报成缺少前置提交|SC-02 报错只点名确实未进 main 的前置提交)$ scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重放副本在 main 的祖先不再被报成缺少前置提交
ok 2 - SC-02 报错只点名确实未进 main 的前置提交
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T02:51:45.073Z · /Users/adichou/Documents/src/agent-team-board · 56d5fc14171e1e2e431305ab1e251405b211c4b8 · `node --test --test-name-pattern ^(?:SC-01 重放副本在 main 的祖先不再被报成缺少前置提交|SC-02 报错只点名确实未进 main 的前置提交)$ scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重放副本在 main 的祖先不再被报成缺少前置提交
ok 2 - SC-02 报错只点名确实未进 main 的前置提交
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-002/1796784608687-45869a71`。
