# 测试报告 — BUG-20261126-008 已停放的文本过长，已经遮盖了单号和挤占了其他按钮的位置

- 时间：2026-11-28T02:20:11.689Z
- 执行者：zcode-batch-137-9
- 测试框架：node:test+Playwright(litenvi)
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-008
- 上报时工作区 HEAD：804e1769a04b61f7e79a2b3eab9c63a9c5446716

列表卡片工作区标注过长遮单号挤按钮（引入 REQ-20261125-005）：style.css 让 .wt-flag 按可用空间收缩省略、标注在场时单号不参与收缩；SC-01/02/03 先红后绿，护栏 17 条绿，lint 0 错 0 警；未测覆盖率不报数。worktree-records SC-40/42 为既有失败与本单无关。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T02:20:49.847Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-008 · 804e1769a04b61f7e79a2b3eab9c63a9c5446716 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T02:20:57.332Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-008 · 804e1769a04b61f7e79a2b3eab9c63a9c5446716 · `node --test --test-name-pattern ^(?:SC-01 长原因停放标注不遮盖单号、不挤占按钮（1280px）|SC-02 最窄档窗口下长原因停放标注同样不破坏布局（1024px）|SC-03 长原因合回失败标注不遮盖单号、不挤占按钮（1280px）)$ scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 长原因停放标注不遮盖单号、不挤占按钮（1280px）
ok 2 - SC-02 最窄档窗口下长原因停放标注同样不破坏布局（1024px）
ok 3 - SC-03 长原因合回失败标注不遮盖单号、不挤占按钮（1280px）
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261126-008/1795832449737-cc7c3905`。
