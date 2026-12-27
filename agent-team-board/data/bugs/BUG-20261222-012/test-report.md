# 测试报告 — BUG-20261222-012 收口零匹配确认按目标首个文件查展示名：同目标其他文件里带 @Test 标题的用例被误判零匹配

- 时间：2026-12-22T14:15:42.220Z
- 执行者：dev-atb-2
- 测试框架：Node.js（node:test）+ ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-012
- 上报时工作区 HEAD：2a5ee86c3eda789fe59548d9cb814847a02d8a2b

收口零匹配确认改按登记方法自己的文件查 Swift 展示名：i_closeoutCases 的 swift 分组逐方法记录登记路径（paths），同步体 i_runCloseoutChecks 与异步体 i_runCloseoutChecksAsync 的 f_swiftZeroMatch 取参从 group.file 改为 group.paths.get(method)，f_swiftZeroMatch 本体与既有判定口径不变，无公共接口变更、无新增依赖。验证：两条分析登记红灯用例修复前复跑确认红（失败原因即 Bug 现场零匹配文本）、修复后转绿（单跑 3 遍稳定 + 同族并行 9 例全过）；受影响既有用例 27 例全部保持通过（含 BUG-20261222-005 两条显示名护栏）；npm run lint 0 错误 0 警告。环境留痕：工作区布局下既有用例自建 fs mock 排除清单缺存放根依赖链接（BUG-20261221-012 残留），装配期误报依赖缺失，主仓 dev 基线对照全过，按守卫指引准备工作区 node_modules 链接后全部通过，残留已登记 BUG-20261222-017 不在本单修。未验证移交人工：真实 litenvi-swift 仓库合回前复验（README 验收第 3 条）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T22:57:12.436Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-012 · 09c21b7cfb7a6444392aea6cc3ccce3fb1ed9686 · `npm run lint` · 通过（退出码 0）
- 2026-12-22T22:59:47.442Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-012 · 09c21b7cfb7a6444392aea6cc3ccce3fb1ed9686 · `node --test --test-name-pattern ^(?:SC-01 同目标多文件的带显示名用例按登记文件确认执行)$ scripts/tests/bin/tasks/swift-display-name-file-bug-20261222-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 同目标多文件的带显示名用例按登记文件确认执行
````

- 2026-12-22T22:59:47.959Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-012 · 09c21b7cfb7a6444392aea6cc3ccce3fb1ed9686 · `node --test --test-name-pattern ^(?:SC-02 确认并继续重试合回时带显示名用例按登记文件确认执行)$ scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 确认并继续重试合回时带显示名用例按登记文件确认执行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T22:59:49.512Z · /Users/adichou/Documents/src/agent-team-board · d4fe8a39197bffc5f86e374a4a460f5b9be062a1 · `node --test --test-name-pattern ^(?:SC-01 同目标多文件的带显示名用例按登记文件确认执行)$ scripts/tests/bin/tasks/swift-display-name-file-bug-20261222-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 同目标多文件的带显示名用例按登记文件确认执行
````

- 2026-12-22T22:59:54.910Z · /Users/adichou/Documents/src/agent-team-board · d4fe8a39197bffc5f86e374a4a460f5b9be062a1 · `node --test --test-name-pattern ^(?:SC-02 确认并继续重试合回时带显示名用例按登记文件确认执行)$ scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 确认并继续重试合回时带显示名用例按登记文件确认执行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-012/1797980232298-4b38d137`。
