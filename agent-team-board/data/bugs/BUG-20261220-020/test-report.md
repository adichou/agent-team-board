# 测试报告 — BUG-20261220-020 全量测试重跑转通过：SC-03 缺失版本可发起原运行补传

- 时间：2026-12-21T13:43:36.252Z
- 执行者：dev-2
- 测试框架：node:test + Playwright(litenvi-node)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-020
- 上报时工作区 HEAD：c3005309d7315c6b06c4781a6e6dd625895143b3

SC-03 重载后模块页签点击改按 .view-tab[data-view=build] 属性定位，消除与发布启动按钮（可访问名称同为「发布」）的角色歧义；产品源码零改动。npm run lint 0 错误 0 警告；关联用例文件连续 4 轮 4/4 全绿；与相邻同族 3 文件并行 13/13 通过。引入来源：BUG-20261218-019。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T15:57:55.695Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-020 · cceb2072b5f5b60ee88ebe6c9590c22f7af1208c · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-020/1797868675570-fc087048`。
