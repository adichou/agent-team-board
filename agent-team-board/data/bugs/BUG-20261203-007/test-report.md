# 测试报告 — BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态

- 时间：2026-12-03T08:26:29.449Z
- 执行者：batch-169-2
- 测试框架：node --test（Playwright 页面用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-007
- 上报时工作区 HEAD：443619f22bb920e04dd0bee6a55a71cecdaf9c31

补回 beta-apple.mjs 拆分遗漏的 DEFAULT_APP_REPO/ASC_CONFIG_PATH 常量与 f_runTool/f_derToJwsRaw；lint 通过，build-beta-boundary 25 条与关联内测 10 条全部通过

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T08:26:29.799Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-007 · 443619f22bb920e04dd0bee6a55a71cecdaf9c31 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-007/1796286389754-0658af91`。
