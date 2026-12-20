# 测试报告 — BUG-20261219-010 dev 基线全量 lint 失败：14 处页面全局入口未登记（atb/no-unregistered-browser-global-export）

- 时间：2026-12-19T23:26:56.389Z
- 执行者：BUG-20261220-001
- 测试框架：Node.js 内置测试（node:test）+ ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-010
- 上报时工作区 HEAD：8ba65412627b06a657bf2db62bf7af4ee10af1c3

无需改源码：14 处页面全局入口未登记已由 REQ-20261217-001（提交 2b6531fea 登记 browserGlobalEntries、3cef2d250 整改 2 个测试文件）修复。引入来源：REQ-20261217-001。本次在独立工作区复验：npm run lint（eslint . --max-warnings 0）退出码 0、0 error 0 warning；守护用例 scripts/tests/config/eslint.config.test.mjs 36/36 通过。未跑全量（并发期间由主调度统一发起）。日志：runtime/dispatch/runs/run-20261220-1285/

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T23:28:58.255Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-010 · 8ba65412627b06a657bf2db62bf7af4ee10af1c3 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-010/1797722938188-e72cd15f`。
