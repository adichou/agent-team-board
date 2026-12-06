# 测试报告 — REQ-20261206-001 看板任务面板：在途开发运行支持人工强制收尾并释放实施锁

- 时间：2026-12-06T04:13:53.223Z
- 执行者：batch-worker-zcode-01
- 测试框架：node:test + Playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261206-001
- 上报时工作区 HEAD：af615c6a1fcd70327ea3dcbf563c26584dcd47e7

任务面板新增在途运行强制收尾：接口、释放实施锁、条目回已计划、人工留痕、核对提示带命令；7 例通过，lint 通过

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T04:13:56.899Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261206-001 · af615c6a1fcd70327ea3dcbf563c26584dcd47e7 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T04:15:49.388Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261206-001 · af615c6a1fcd70327ea3dcbf563c26584dcd47e7 · `node --test --test-name-pattern ^(?:SC-01 强制收尾需二次确认且取消或空原因不产生改动|SC-07 英文界面下强制收尾入口与确认框显示英文|SC-05 强制收尾失败时保留确认框且可重试|SC-02 未认领的运行强制收尾后释放预留并恢复取单|SC-03 已认领的运行强制收尾后停放工作区并保留改动|SC-04 已上报未交回执的运行强制收尾后回已计划并留痕|SC-06 核对提示带出强制收尾命令写法)$ scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 强制收尾需二次确认且取消或空原因不产生改动
ok 2 - SC-02 未认领的运行强制收尾后释放预留并恢复取单
ok 3 - SC-03 已认领的运行强制收尾后停放工作区并保留改动
ok 4 - SC-04 已上报未交回执的运行强制收尾后回已计划并留痕
ok 5 - SC-05 强制收尾失败时保留确认框且可重试
ok 6 - SC-06 核对提示带出强制收尾命令写法
ok 7 - SC-07 英文界面下强制收尾入口与确认框显示英文
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T04:16:10.652Z · /Users/adichou/Documents/src/agent-team-board · 498c73cb87dd72d06a8a34fc0889cf0909338929 · `node --test --test-name-pattern ^(?:SC-01 强制收尾需二次确认且取消或空原因不产生改动|SC-07 英文界面下强制收尾入口与确认框显示英文|SC-05 强制收尾失败时保留确认框且可重试|SC-02 未认领的运行强制收尾后释放预留并恢复取单|SC-03 已认领的运行强制收尾后停放工作区并保留改动|SC-04 已上报未交回执的运行强制收尾后回已计划并留痕|SC-06 核对提示带出强制收尾命令写法)$ scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 强制收尾需二次确认且取消或空原因不产生改动
ok 2 - SC-02 未认领的运行强制收尾后释放预留并恢复取单
ok 3 - SC-03 已认领的运行强制收尾后停放工作区并保留改动
ok 4 - SC-04 已上报未交回执的运行强制收尾后回已计划并留痕
ok 5 - SC-05 强制收尾失败时保留确认框且可重试
ok 6 - SC-06 核对提示带出强制收尾命令写法
ok 7 - SC-07 英文界面下强制收尾入口与确认框显示英文
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261206-001/1796530436801-de58db3b`。
