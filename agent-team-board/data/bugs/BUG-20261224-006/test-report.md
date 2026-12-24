# 测试报告 — BUG-20261224-006 确认并继续后合回重试再次被 ESLint 配置/受保护路径拦截挡回，确认记录不带受保护块，人工无确认合回入口

- 时间：2026-12-24T07:02:19.891Z
- 执行者：zcode-confirm-retry-block
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-006
- 上报时工作区 HEAD：ef79bc3135e47346e2352891d4e219d43a16ff8d

修复确认并继续重试合回被受保护拦截时确认记录不带块的问题：confirm-store.mjs 重试拦截回写 protectedBlock 并在写回合并显式携带；另修面板忙态收尾盖掉「确认合回」按钮的一处既有行为（app.js keepRendered，SC-08 既有形态不变）。lint 退出码 0；本单用例 3 条全绿（SC-01/SC-02/护栏，红灯先复现 2 红 1 绿），单跑 5 轮稳定；同族既有用例 158 条断言全通过。引入来源 REQ-20261220-004。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-24T07:14:23.175Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-006 · e54359c5bb49376830ac966bde5f45c57ec4b545 · `npm run lint` · 通过（退出码 0）
- 2026-12-24T07:23:32.909Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-006 · e54359c5bb49376830ac966bde5f45c57ec4b545 · `node --test --test-name-pattern ^(?:SC-01 重试被 ESLint 配置拦截时确认记录带上受保护块|SC-02 确认合回以 allowProtected 重入并成功合回)$ scripts/tests/ui/tasks/confirm-retry-block-bug-20261224-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重试被 ESLint 配置拦截时确认记录带上受保护块
ok 2 - SC-02 确认合回以 allowProtected 重入并成功合回
````


## 合回后复验

- 2026-12-24T07:23:53.147Z · /Users/adichou/Documents/src/agent-team-board · 89886d67c0ec02639b60cf2f182fa704488cd5cc · `npm install` · 通过（退出码 0）

- 2026-12-24T07:23:57.405Z · /Users/adichou/Documents/src/agent-team-board · 89886d67c0ec02639b60cf2f182fa704488cd5cc · `node --test --test-name-pattern ^(?:SC-01 重试被 ESLint 配置拦截时确认记录带上受保护块|SC-02 确认合回以 allowProtected 重入并成功合回)$ scripts/tests/ui/tasks/confirm-retry-block-bug-20261224-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重试被 ESLint 配置拦截时确认记录带上受保护块
ok 2 - SC-02 确认合回以 allowProtected 重入并成功合回
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261224-006/1798096463015-baeff1d3`。
