# 测试报告 — BUG-20261219-016 定时任务静态检查段直启 eslint 报 spawn eslint ENOENT：lint 步骤应改回经 npm run 执行，上报收口 lint 也应经 i_stackOf 取栈对象调用

- 时间：2026-12-19T16:35:40.514Z
- 执行者：sess_subagent_agent_0a0fa87f-aa97-494a-b295-7a95610ec03b
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-016
- 上报时工作区 HEAD：f8b322ea2237d3eb3213b35081fc9b73b8a65784

定时任务静态检查段改回经 npm run lint 执行（i_stackOf 取栈命令），修复 eslint 本地安装时 spawn ENOENT；本单 SC-LN-01/02 与 3 个修订 bin 用例共 7 例全绿，npm run lint 0 错 0 警

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T16:45:06.117Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-016 · 2e36b25ab3163c9250b895fbe42010847926851f · `npm run lint` · 通过（退出码 0）
- 2026-12-19T16:46:37.742Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-016 · 2e36b25ab3163c9250b895fbe42010847926851f · `node --test --test-name-pattern ^(?:SC-LN-01 eslint 只装在项目本地时静态检查段经 npm run lint 执行|SC-LN-02 多栈命中同一 lint 脚本时 npm run lint 只执行一次)$ scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-LN-01 eslint 只装在项目本地时静态检查段经 npm run lint 执行
ok 2 - SC-LN-02 多栈命中同一 lint 脚本时 npm run lint 只执行一次
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-19T16:46:39.976Z · /Users/adichou/Documents/src/agent-team-board · ac22bb3a97d0fbf0e31e61c7bd162b16e9fb6304 · `node --test --test-name-pattern ^(?:SC-LN-01 eslint 只装在项目本地时静态检查段经 npm run lint 执行|SC-LN-02 多栈命中同一 lint 脚本时 npm run lint 只执行一次)$ scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-LN-01 eslint 只装在项目本地时静态检查段经 npm run lint 执行
ok 2 - SC-LN-02 多栈命中同一 lint 脚本时 npm run lint 只执行一次
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-016/1797698705995-e6051152`。
