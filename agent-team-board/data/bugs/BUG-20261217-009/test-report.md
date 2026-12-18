# 测试报告 — BUG-20261217-009 全量测试红灯：4 例时间敏感用例偶发失败（200ms 时钟边界与落账时机）

- 时间：2026-12-17T19:37:54.959Z
- 执行者：sess_subagent_agent_8433e634-b06a-4d17-b844-9fb80ecabec8
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-009
- 上报时工作区 HEAD：238806d06ea9bbfcb61a2ca10e79d435fbb24d12

用例债修订核验：四个涉案文件 29 例全过（SC-MR-02/SC-09/SC-14/QA02 等 11 例修订口径生效），整仓 lint 0 错 0 警；工作区遗留本地链接依赖已用 npm ci 恢复 npm 版后核验，未改规则与用例

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T20:46:04.567Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-009 · 80ed346afc9f4060a67f00f1344518217392d920 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T16:11:31.580Z · /Users/adichou/Documents/src/agent-team-board · 74f3c69ccdea93c6793bf651ce2c83e4fe75fc8d · `npm run lint` · 通过（退出码 0）

已合回，代码检视失败：复验期间 dev 已前进（本次选定 74f3c69ccdea93c6793bf651ce2c83e4fe75fc8d，现为 b2851eda566abf5ff88f9e7665ed2ec977a82dff），本次结果作废，请重新选定版本后再复验

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-009/1797540364471-567256e8`。
