# 测试报告 — BUG-20261130-003 打开看板条目详情时长时间显示加载中

- 时间：2026-12-01T23:50:53.104Z
- 执行者：zcode-exec-loop-1202
- 测试框架：node:test（litenvi lite 链 + 命令钩子控制 Git）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261130-003
- 上报时工作区 HEAD：ca7df886395c6cf9239f66c76a42bd7fbc1adaca

详情首屏不再内联同步 Git：i_worktreeView 增加 reverify 选项，i_getItemDetail 跳过目标检出核对（targetTipPending 标记），新增只读端点 GET /api/item/<编号>/worktree，前端抽屉装配后异步补齐复验信息（每条目去重；失败降级为复验信息区提示），「重新复验」点击先等待在途核对再弹确认框。引入来源 BUG-20261129-008（复验视图把同步 Git 挂进详情读取路径）。验证：本单 2 例（rev-parse 闸门保持进行中 / 注入失败两种形态下详情照常 200 并携带编号）红转绿全过；lint 触及 6 个源文件与本单测试文件均 0 诊断；关联回归 worktree-reverify 1 例、worktree-drawer 13 例、worktree-lifecycle 48 例全绿。未跑全量，未测量覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T23:50:53.417Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261130-003 · ca7df886395c6cf9239f66c76a42bd7fbc1adaca · `npm run lint` · 通过（退出码 0）
- 2026-12-01T23:52:37.365Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261130-003 · ca7df886395c6cf9239f66c76a42bd7fbc1adaca · `node --test --test-name-pattern ^(?:SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示|SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示)$ scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示
ok 2 - SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T23:52:39.721Z · /Users/adichou/Documents/src/agent-team-board · f91f09dbc11ab2147cd720d924c741ec70078ba9 · `node --test --test-name-pattern ^(?:SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示|SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示)$ scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示
ok 2 - SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261130-003/1796169053329-b27146bc`。
