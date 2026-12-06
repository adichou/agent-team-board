# 测试报告 — BUG-20261206-002 AI 开发和 AI 测试如果同一 轮次还没结束，提示后直接拷贝提示词到剪贴板

- 时间：2026-12-06T04:05:06.396Z
- 执行者：zcode-batch-worker-20261206
- 测试框架：node:test + @playwright/test（lite UI 装配）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261206-002
- 上报时工作区 HEAD：b716860a287a5f9008522bf566916931c0404cfb

一轮未结束时启动被拒（AI 开发/需求页快捷入口/AI 测试开始与按条目发起），提示原因后直接拷贝本轮调度提示词；复制失败、取提示词失败如实区分并指引手动复制；其他原因被拒不拷贝。lint 0 错误 0 警告；本单 8 条用例、既有 8.4 与 SC-26、i18n 4 条均通过。SC-08 为护栏用例，用例文档已注明不登记。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T04:05:11.523Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261206-002 · b716860a287a5f9008522bf566916931c0404cfb · `npm run lint` · 通过（退出码 0）
- 2026-12-06T04:06:27.491Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261206-002 · b716860a287a5f9008522bf566916931c0404cfb · `node --test --test-name-pattern ^(?:SC-01 开发一轮未结束时点开始提示后直接拷贝本轮提示词|SC-02 开发一轮未结束时需求页快捷入口提示后直接拷贝本轮提示词|SC-03 开发复制失败时保留原因提示并指引手动复制|SC-04 开发取提示词失败时保留原因提示并说明获取失败|SC-05 测试一轮未结束时点开始提示后直接拷贝本轮提示词|SC-06 测试一轮未结束时按条目发起提示后直接拷贝本轮提示词|SC-07 测试复制失败时保留原因提示并指引手动复制)$ scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 开发一轮未结束时点开始提示后直接拷贝本轮提示词
ok 2 - SC-02 开发一轮未结束时需求页快捷入口提示后直接拷贝本轮提示词
ok 3 - SC-03 开发复制失败时保留原因提示并指引手动复制
ok 4 - SC-04 开发取提示词失败时保留原因提示并说明获取失败
ok 5 - SC-05 测试一轮未结束时点开始提示后直接拷贝本轮提示词
ok 6 - SC-06 测试一轮未结束时按条目发起提示后直接拷贝本轮提示词
ok 7 - SC-07 测试复制失败时保留原因提示并指引手动复制
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T04:06:32.050Z · /Users/adichou/Documents/src/agent-team-board · 79f74b109bcb54792d02d17d5768d71a8af846a6 · `node --test --test-name-pattern ^(?:SC-01 开发一轮未结束时点开始提示后直接拷贝本轮提示词|SC-02 开发一轮未结束时需求页快捷入口提示后直接拷贝本轮提示词|SC-03 开发复制失败时保留原因提示并指引手动复制|SC-04 开发取提示词失败时保留原因提示并说明获取失败|SC-05 测试一轮未结束时点开始提示后直接拷贝本轮提示词|SC-06 测试一轮未结束时按条目发起提示后直接拷贝本轮提示词|SC-07 测试复制失败时保留原因提示并指引手动复制)$ scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 开发一轮未结束时点开始提示后直接拷贝本轮提示词
ok 2 - SC-02 开发一轮未结束时需求页快捷入口提示后直接拷贝本轮提示词
ok 3 - SC-03 开发复制失败时保留原因提示并指引手动复制
ok 4 - SC-04 开发取提示词失败时保留原因提示并说明获取失败
ok 5 - SC-05 测试一轮未结束时点开始提示后直接拷贝本轮提示词
ok 6 - SC-06 测试一轮未结束时按条目发起提示后直接拷贝本轮提示词
ok 7 - SC-07 测试复制失败时保留原因提示并指引手动复制
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261206-002/1796529911417-0fe348cc`。
