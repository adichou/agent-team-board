# 测试报告 — BUG-20261126-007 工作区目录场景，详情页面无法正确显示界面设计 tab

- 时间：2026-11-28T02:02:22.585Z
- 执行者：zcode-batch-137-8
- 测试框架：node:test + Playwright
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-007
- 上报时工作区 HEAD：e573904f4c84c4359f92d783c01a89080cf32c17

复工收口：业务实现沿用停放工作区已落地的四处修复（载荷 worktree.uiDemo、页签按视图取标记、demo-embed 路由 ?source=worktree 守卫、前端装载携带数据源），未再改动；分析已修订 SC-WTDEMO-03 夹具（认领后删工作区继承演示并核对两目录，原断言保留）。复跑本单关联用例 2 文件 6 条全绿，npm run lint 0 错误 0 警告。引入来源 REQ-20261125-005。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T02:03:04.629Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-007 · b414cbca770a6e8569cb75b74f7c0b3b2c47aa1a · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261126-007/1795831384532-d6dfa414`。
