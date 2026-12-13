# 测试报告 — BUG-20261212-012 合回盘点按提交历史列出路径：中间加过又移除的软链接仍被卡，报「不是可安全回带的常规文件」

- 时间：2026-12-13T02:05:13.621Z
- 执行者：dev-2
- 测试框架：node:test + 浏览器用例

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-012
- 上报时工作区 HEAD：f756d3a22161b8a89bbcc58bd62e4e6a1143a502

引入来源 BUG-20261203-006（已核验）。合回验证和分组提交按最终差异及未提交改动盘点，忽略历史中已移除的软链接，保留草稿和上报现场成果。确认面板点名仍阻塞的非常规文件并给出处理办法，保留原始输出。npm run lint 通过；关联 SC-01、SC-02 及 i18n 接线 4 条均通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T02:09:37.935Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-012 · f756d3a22161b8a89bbcc58bd62e4e6a1143a502 · `npm run lint` · 通过（退出码 0）
- 2026-12-13T02:14:01.743Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-012 · f756d3a22161b8a89bbcc58bd62e4e6a1143a502 · `node --test --test-name-pattern ^(?:SC-01 历史软链接不妨碍尚有真实净差异的分支合回)$ scripts/tests/bin/agent/mergeback-symlink-history-bug-20261212-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 历史软链接不妨碍尚有真实净差异的分支合回
````

- 2026-12-13T02:14:02.485Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-012 · f756d3a22161b8a89bbcc58bd62e4e6a1143a502 · `node --test --test-name-pattern ^(?:SC-02 非常规文件失败时面板归类点名路径与处理指引，不再显示原因未知)$ scripts/tests/ui/tasks/confirm-classify-nonregular-file-bug-20261212-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 非常规文件失败时面板归类点名路径与处理指引，不再显示原因未知
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-13T02:14:05.958Z · /Users/adichou/Documents/src/agent-team-board · 63436a258596ba5ee5e2c8bd0e6546daf5b234e6 · `node --test --test-name-pattern ^(?:SC-01 历史软链接不妨碍尚有真实净差异的分支合回)$ scripts/tests/bin/agent/mergeback-symlink-history-bug-20261212-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 历史软链接不妨碍尚有真实净差异的分支合回
````

- 2026-12-13T02:14:06.619Z · /Users/adichou/Documents/src/agent-team-board · 63436a258596ba5ee5e2c8bd0e6546daf5b234e6 · `node --test --test-name-pattern ^(?:SC-02 非常规文件失败时面板归类点名路径与处理指引，不再显示原因未知)$ scripts/tests/ui/tasks/confirm-classify-nonregular-file-bug-20261212-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 非常规文件失败时面板归类点名路径与处理指引，不再显示原因未知
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-012/1797127777741-4231ba86`。
