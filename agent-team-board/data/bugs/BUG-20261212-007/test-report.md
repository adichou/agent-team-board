# 测试报告 — BUG-20261212-007 AI 分析 / AI 开发页签不再显示「定时测试运行中」横幅（SC-TP-01 在 dev 上失败）

- 时间：2026-12-12T19:17:10.734Z
- 执行者：zcode-dev-1213-06
- 测试框架：node:node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-007
- 上报时工作区 HEAD：d1e88c2a78b9870232264fcf53ae71f6e113d869

复工完成：复用停放现场提交 5ca5a413 的实现（/api/batch/current 与 /api/refine/current 顶层新增 cronRun 字段，页面横幅改读 state.batchCronRun），分析轮修订 SC-07 完成点为面板 warn notice 后，修订版用例随本单合回。本单 7 例全绿，SC-TP-01 恢复通过，BUG-20261212-006 回归 3 例通过，npm run lint 0 错 0 警。引入来源：REQ-20261211-009。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T19:17:18.205Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-007 · d1e88c2a78b9870232264fcf53ae71f6e113d869 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T19:18:47.248Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-007 · d1e88c2a78b9870232264fcf53ae71f6e113d869 · `node --test --test-name-pattern ^(?:SC-01 运行中进入 AI 分析页签时显示定时测试等待提示|SC-02 运行中进入 AI 开发页签时显示定时测试等待提示|SC-03 停留在 AI 分析页签期间定时测试开始时横幅自动出现|SC-04 停留在 AI 分析页签期间定时测试结束后横幅自动消失|SC-05 从定时任务页签切到 AI 开发页签后运行结束横幅会消失|SC-06 在 AI 分析页签横幅终止测试后横幅消失|SC-07 当前轮接口读取失败期间横幅保留并在恢复后更新)$ scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 运行中进入 AI 分析页签时显示定时测试等待提示
ok 2 - SC-02 运行中进入 AI 开发页签时显示定时测试等待提示
ok 3 - SC-03 停留在 AI 分析页签期间定时测试开始时横幅自动出现
ok 4 - SC-04 停留在 AI 分析页签期间定时测试结束后横幅自动消失
ok 5 - SC-05 从定时任务页签切到 AI 开发页签后运行结束横幅会消失
ok 6 - SC-06 在 AI 分析页签横幅终止测试后横幅消失
ok 7 - SC-07 当前轮接口读取失败期间横幅保留并在恢复后更新
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T19:19:00.903Z · /Users/adichou/Documents/src/agent-team-board · 969af36259135d035800f6698c76aa556429d92b · `node --test --test-name-pattern ^(?:SC-01 运行中进入 AI 分析页签时显示定时测试等待提示|SC-02 运行中进入 AI 开发页签时显示定时测试等待提示|SC-03 停留在 AI 分析页签期间定时测试开始时横幅自动出现|SC-04 停留在 AI 分析页签期间定时测试结束后横幅自动消失|SC-05 从定时任务页签切到 AI 开发页签后运行结束横幅会消失|SC-06 在 AI 分析页签横幅终止测试后横幅消失|SC-07 当前轮接口读取失败期间横幅保留并在恢复后更新)$ scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 运行中进入 AI 分析页签时显示定时测试等待提示
ok 2 - SC-02 运行中进入 AI 开发页签时显示定时测试等待提示
ok 3 - SC-03 停留在 AI 分析页签期间定时测试开始时横幅自动出现
ok 4 - SC-04 停留在 AI 分析页签期间定时测试结束后横幅自动消失
ok 5 - SC-05 从定时任务页签切到 AI 开发页签后运行结束横幅会消失
ok 6 - SC-06 在 AI 分析页签横幅终止测试后横幅消失
ok 7 - SC-07 当前轮接口读取失败期间横幅保留并在恢复后更新
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-007/1797103038109-aac22708`。
