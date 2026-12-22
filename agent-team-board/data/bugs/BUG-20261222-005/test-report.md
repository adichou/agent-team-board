# 测试报告 — BUG-20261222-005 收口零匹配确认不认 Swift Testing 显示名：带 @Test 标题的用例合回前验证被误拒

- 时间：2026-12-22T00:23:43.768Z
- 执行者：codex-display
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-005
- 上报时工作区 HEAD：81560ca77913aff205f855514b3cbc9fb949bd21

真实 Swift 显示名日志复核、7 项回归和全仓 ESLint 通过。使用本仓构建重试收口。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T01:24:14.254Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-005 · c2c2f3c78cf70321a7b4211233e956dc75a75ee3 · `npm run lint` · 通过（退出码 0）
- 2026-12-22T01:26:11.597Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-005 · c2c2f3c78cf70321a7b4211233e956dc75a75ee3 · `node --test --test-name-pattern ^(?:显示名可作为 Swift 收口复验的执行证据|其他显示名不能放行 Swift 收口)$ scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - 显示名可作为 Swift 收口复验的执行证据
ok 2 - 其他显示名不能放行 Swift 收口
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T01:26:13.196Z · /Users/adichou/Documents/src/agent-team-board · 0697e645198922e7a900ee8027104cc8257b260c · `node --test --test-name-pattern ^(?:显示名可作为 Swift 收口复验的执行证据|其他显示名不能放行 Swift 收口)$ scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - 显示名可作为 Swift 收口复验的执行证据
ok 2 - 其他显示名不能放行 Swift 收口
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-005/1797902654068-f4862fb7`。
