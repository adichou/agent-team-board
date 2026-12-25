# 测试报告 — BUG-20261225-007 清单对比分组改四组后 release-diff-layout 存量用例仍断言旧三组标题

- 时间：2026-12-25T08:34:58.435Z
- 执行者：worker-k7f2xq
- 测试框架：node:test + Playwright（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-007
- 上报时工作区 HEAD：9421b94fa8601fbb1eaabe0b09f13c85286cfab0

存量用例断言同步，无生产行为改动：核对停放现场与条目文档一致（SC-01 分组断言四组化、夹具补 catalog 手动条目 api: subpkg、两处定稿注释与单号注记均在，测试文件自停放提交 ecd71f3a7 零变化），未改任何用例正文与生产代码。复验（本单工作区）：npm run lint 0 错误 0 警告退出码 0；release-diff-layout-req-20261216-016.test.mjs 4/4 绿；邻接回归 project-dirs-release-diff-req-20261221-004.test.mjs 3/3 绿。引入来源：REQ-20261221-004（4a31c4a9b 改四组分组，8b662d95e 漏改本存量用例）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T08:35:41.052Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-007 · 9421b94fa8601fbb1eaabe0b09f13c85286cfab0 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-007/1798187740966-c2ee93d5`。
