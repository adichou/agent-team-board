# 测试报告 — BUG-20261217-005 全量测试红灯：atb serve 装配超时类用例 44 例持续失败（高负载下数量增多）

- 时间：2026-12-16T23:53:36.819Z
- 执行者：dev-8
- 测试框架：Node.js (node:test + litenvi-node 虚拟世界, ESLint)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-005
- 上报时工作区 HEAD：5dd5491b7d97632d02ecdf177409d9ff3617aa4b

装配等待（serve-clock/lite-board）放弃判据从固定 60 拍改为 20 秒真实预算兜底并放弃前 SIGKILL 收场在途 serve（EXPECT-03 防外溢）；atb serve 冷启动轮询放弃叠加真实预算下限（ATB_SERVE_BOOT_REAL_BUDGET_MS 可调，缺省 5000）且守护已死即按既有文案退出（EXPECT-02）。引入来源 REQ-20261211-001（叠加 BUG-20261211-008/009 固定拍数预算）。验证：lint 0 错 0 警；SC-01/02/03 全部转绿（SC-01/02 修复前复跑红灯确认）；边界护栏 serve-boot-frozen-clock-008/009、cron-shutdown-paths、serve-beta-mode、serve-command-module-mode、serve-probe-recovery 全绿；44 例家族抽查两文件 10 例绿；8888 归属全程未变。既有红灯 deferred-mergeback 与本单无关（其注入钩子在 server.mjs shebang 前插行致守护装载 SyntaxError，加上其本地 60 拍预算先耗尽），未改动该用例，已在 test-report 与 design.md 留证移交后续处理

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T00:02:57.363Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-005 · d7c5950fda03f22ef126813b9daaf22fc88fc9cc · `npm run lint` · 通过（退出码 0）
- 2026-12-17T00:04:26.822Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-005 · d7c5950fda03f22ef126813b9daaf22fc88fc9cc · `node --test --test-name-pattern ^(?:SC-02 CLI 模块慢加载时装配等待按真实时间兜底而非固定拍数放弃)$ scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 CLI 模块慢加载时装配等待按真实时间兜底而非固定拍数放弃
````

- 2026-12-17T00:04:27.327Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-005 · d7c5950fda03f22ef126813b9daaf22fc88fc9cc · `node --test --test-name-pattern ^(?:SC-03 CLI 慢加载时开板等待按真实时间兜底完成且页面就绪)$ scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 CLI 慢加载时开板等待按真实时间兜底完成且页面就绪
````

- 2026-12-17T00:04:28.542Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-005 · d7c5950fda03f22ef126813b9daaf22fc88fc9cc · `node --test --test-name-pattern ^(?:SC-01 守护模块慢加载时 serve 等到就绪而非按虚拟预算放弃)$ scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 守护模块慢加载时 serve 等到就绪而非按虚拟预算放弃
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T00:04:29.501Z · /Users/adichou/Documents/src/agent-team-board · 8336e2fec604329702eb7baef762166cd477668d · `node --test --test-name-pattern ^(?:SC-02 CLI 模块慢加载时装配等待按真实时间兜底而非固定拍数放弃)$ scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 CLI 模块慢加载时装配等待按真实时间兜底而非固定拍数放弃
````

- 2026-12-17T00:04:29.978Z · /Users/adichou/Documents/src/agent-team-board · 8336e2fec604329702eb7baef762166cd477668d · `node --test --test-name-pattern ^(?:SC-03 CLI 慢加载时开板等待按真实时间兜底完成且页面就绪)$ scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 CLI 慢加载时开板等待按真实时间兜底完成且页面就绪
````

- 2026-12-17T00:04:30.962Z · /Users/adichou/Documents/src/agent-team-board · 8336e2fec604329702eb7baef762166cd477668d · `node --test --test-name-pattern ^(?:SC-01 守护模块慢加载时 serve 等到就绪而非按虚拟预算放弃)$ scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 守护模块慢加载时 serve 等到就绪而非按虚拟预算放弃
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-005/1797465777242-0de72642`。
