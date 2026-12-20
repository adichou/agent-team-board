# 测试报告 — BUG-20261216-001 插件清单版本与 package.json 不同步，plugin-publish 版本一致守护用例在 dev 报红

- 时间：2026-12-16T12:22:13.521Z
- 执行者：dev-29
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-001
- 上报时工作区 HEAD：062b0b90f7a9471782bd1fb9336efd0eb633d28c

重复登记核验上报：本单与 BUG-20261215-013 为同一缺陷的重复登记（引入来源 REQ-20261212-005 发布写回只更新 npm 清单），其修复提交 36357b973 已合入 dev，本单零代码改动。工作区实测：四处清单版本均 2.0.1；守护用例文件 12/12 通过（SC-NPM-02 绿）；npm run lint 0 错误 0 警告。EXPECT-01 已满足，重复单处置（驳回/作废）待人工决定。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T13:04:14.159Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-001 · fd1f06370f2ac86acea7fd8b7a5562e92267ec22 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-001/1797426253940-a9641004`。
