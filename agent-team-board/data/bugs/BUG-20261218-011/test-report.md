# 测试报告 — BUG-20261218-011 JS 用例（.mjs/.js）逐用例运行不带项目 test 脚本的 TypeScript 加载器，与 npm test 口径不一致导致合回前验证误报

- 时间：2026-12-18T09:02:09.986Z
- 执行者：sess_subagent_agent_6c496feb-aee2-4241-aae1-5ed154137780
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-011
- 上报时工作区 HEAD：f0723207b88c1c75b9dd48691e3c5d8536d42aeb

2 条登记红灯用例转绿（SC-01 看板单用例运行、SC-02 合回前验证）：JS 用例（.mjs/.js）运行器推导收敛到 JS 栈 lintest-info 唯一事实源，项目 test 脚本为 node --test 形态且声明 TS 加载器时前置同一加载器，与 npm test 口径一致；7 处使用点统一消费同一推导，TAP 判定与执行目录不变。npm run lint 0 错 0 警；7 处使用点既有用例回归全绿（case-run 27、合回验证 52、确认复验 46、失败重跑 20、定时重跑 17、红灯核验 35、栈模板与路由门禁 29，另 timer/deferred 相关 15）；fix-timer 已知 12 条稳定失败用例（BUG-20261218-017 范围）修复前后表现一致：同一组文件 24 测 12 败，失败集合相同。引入来源：REQ-20261216-009（TypeScript 运行器按扩展名分流，.mjs/.js 分支未把项目 test 脚本口径纳入推导）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T09:02:10.429Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-011 · f0723207b88c1c75b9dd48691e3c5d8536d42aeb · `npm run lint` · 通过（退出码 0）
- 2026-12-18T09:03:53.725Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-011 · f0723207b88c1c75b9dd48691e3c5d8536d42aeb · `node --test --test-name-pattern ^(?:SC-01 单用例运行按项目 test 脚本口径前置 TS 加载器)$ scripts/tests/ui/requirements/js-loader-case-run-bug-20261218-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 单用例运行按项目 test 脚本口径前置 TS 加载器
````

- 2026-12-18T09:03:54.998Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-011 · f0723207b88c1c75b9dd48691e3c5d8536d42aeb · `node --test --test-name-pattern ^(?:SC-02 合回前验证对登记 \.mjs 用例按项目口径带加载器执行)$ scripts/tests/bin/tasks/js-loader-closeout-bug-20261218-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 合回前验证对登记 .mjs 用例按项目口径带加载器执行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T09:03:56.005Z · /Users/adichou/Documents/src/agent-team-board · a02ffe5d5fd73ff7a4d32154ef24ac4f273e0320 · `node --test --test-name-pattern ^(?:SC-01 单用例运行按项目 test 脚本口径前置 TS 加载器)$ scripts/tests/ui/requirements/js-loader-case-run-bug-20261218-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 单用例运行按项目 test 脚本口径前置 TS 加载器
````

- 2026-12-18T09:03:57.085Z · /Users/adichou/Documents/src/agent-team-board · a02ffe5d5fd73ff7a4d32154ef24ac4f273e0320 · `node --test --test-name-pattern ^(?:SC-02 合回前验证对登记 \.mjs 用例按项目口径带加载器执行)$ scripts/tests/bin/tasks/js-loader-closeout-bug-20261218-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 合回前验证对登记 .mjs 用例按项目口径带加载器执行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-011/1797584530314-e7f5c4de`。
