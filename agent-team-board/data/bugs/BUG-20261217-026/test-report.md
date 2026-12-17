# 测试报告 — BUG-20261217-026 看板验证子进程继承了 ATB_DIR 环境变量，带 ATB_DIR 上报时合回前验证误报关联用例失败

- 时间：2026-12-17T17:34:03.690Z
- 执行者：zcode-verify-env-atbdir-2
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-026
- 上报时工作区 HEAD：fff2f8763428edf0235f8ec69e3ccb658adc3e40

合回前验证启动子进程时清理 ATB_DIR（同步与异步两处入口），不再把板根覆盖传给被测 CLI；新用例 2/2（修复前红），既有复核用例 15 例全绿，lint 0 错

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T17:34:04.019Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-026 · fff2f8763428edf0235f8ec69e3ccb658adc3e40 · `npm run lint` · 通过（退出码 0）
- 2026-12-17T17:35:44.216Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-026 · fff2f8763428edf0235f8ec69e3ccb658adc3e40 · `node --test --test-name-pattern ^(?:SC-01 带ATB_DIR上报时同步验证子进程环境不含ATB_DIR)$ scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带ATB_DIR上报时同步验证子进程环境不含ATB_DIR
````

- 2026-12-17T17:35:44.672Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-026 · fff2f8763428edf0235f8ec69e3ccb658adc3e40 · `node --test --test-name-pattern ^(?:SC-02 确认并继续重试合回时异步验证子进程环境不含ATB_DIR)$ scripts/tests/bin/tasks/mergeback-env-atbdir-async-bug-20261217-026.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 确认并继续重试合回时异步验证子进程环境不含ATB_DIR
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T17:35:46.629Z · /Users/adichou/Documents/src/agent-team-board · 45cb089e526bf192c24144662b1822a910fc8cce · `node --test --test-name-pattern ^(?:SC-01 带ATB_DIR上报时同步验证子进程环境不含ATB_DIR)$ scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带ATB_DIR上报时同步验证子进程环境不含ATB_DIR
````

- 2026-12-17T17:35:47.156Z · /Users/adichou/Documents/src/agent-team-board · 45cb089e526bf192c24144662b1822a910fc8cce · `node --test --test-name-pattern ^(?:SC-02 确认并继续重试合回时异步验证子进程环境不含ATB_DIR)$ scripts/tests/bin/tasks/mergeback-env-atbdir-async-bug-20261217-026.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 确认并继续重试合回时异步验证子进程环境不含ATB_DIR
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-026/1797528843939-038a4fa0`。
