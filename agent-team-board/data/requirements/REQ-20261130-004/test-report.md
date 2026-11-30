# 测试报告 — REQ-20261130-004 支持定时任务立即运行

- 时间：2026-11-30T12:59:56.907Z
- 执行者：zcode-dev-cron-run-now
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-004
- 上报时工作区 HEAD：a1b1e25eada73b44048783532a7745489bb6cf32

「立即运行」功能已实现；本轮只给本单测试文件补文件级 after，复位 lite-fs / lite-child_process / lite-http 三个共享门面，修复 30 条 atb/no-unmocked-litenvi-in-test（修复后本单测试文件与 5 个业务文件 lint 均为 0）；用例输入、预期、断言未改，未改 lint 规则/配置。node --test 本单 10 例通过（退出 0），关联 5 个定时任务文件 39 例通过（退出 0）。未跑全量，未测量覆盖率。

## 明细

执行目录：`/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-004`。

### 这一轮改了什么（用户授权顺带清全仓 lint 之后的最终状态）

- 本单测试文件相对 dev 没有变化（上一轮加的文件级收尾已由公共装配覆盖，本轮删除）。
- 改了两个公共测试装配：`scripts/tests/lib/lite-board.mjs` 的文件级收尾补四个门面的 `t_unmock`，并把故障注入的移除函数改为直接交给用例的 `t.after`（Spike，有效）；`scripts/tests/lib/mock-agent.mjs` 文件级收尾补 lite-child_process 的 `t_unmock`。没有进任何用例正文，lint 规则、配置未动。
- 全仓 lint 从 2192 条（153 个文件）降到 72 条（17 个文件），仍未退出 0；剩余清单见同目录 `lint-full-repo-stats.md`。

### lint

| 范围 | 结果 |
| --- | --- |
| 全仓 `npm run lint`，动手前 | 2192 个错误，退出码 1 |
| 全仓 `npx eslint . --max-warnings 0`，改完两个装配的收尾后 | 220 个错误，退出码 1 |
| 全仓 `npx eslint . --max-warnings 0`，再改注入卸载方式后（当前） | 72 个错误（入口未声明 46、未 mock 复位 18、注入未清理 1、进程状态未恢复 7），退出码 1 |
| 本单测试文件与 5 个业务文件 | 0 |

### 测试（`node --test`）

| 范围 | 结果 | 退出码 |
| --- | --- | --- |
| 本单 `cron-run-now-req-20261130-004`（10 例） | 10 通过，0 失败 | 0 |
| 关联 5 个 cron 文件（tasks-ui、run-trigger、run-failure、mutation、footer） | 39 通过，0 失败 | 0 |
| 依赖这两个装配的全部 170 个测试文件，5 个一批并行跑，每个文件独立进程 | 共 1173 例：1124 通过，49 失败；157 个文件全通过，13 个文件有失败 | 见下 |

13 个有失败的文件逐个在 dev 分支（项目根）单独复跑对照，通过/失败数完全一致，属既有失败，不是本轮改动引入：`browser-timer`、`worktree-records-req-20261125-005`、`dispatch`、`tasks`、`confirms`、`analysis-test-result-req-20261124-007`、`test-change-details-req-20261125-002`、`build-beta-req-20261001-002`、`build-beta-boundary`、`case-registration-req-20261125-004`、`refine-verification-req-20261124-002`、`refine-autocommit-bug-20261125-001`、`i18n-wiring`。其中 `browser-timer`、`dispatch`、`confirms`、`tasks`、`i18n-wiring`、`build-beta-boundary` 六个在本工作区又单独串行复跑一遍，结果不变。

未运行全量测试；未测量覆盖率，不报告覆盖率数字。

### 收口未完成（需人工处理）

全仓 lint 仍非 0（改注入卸载后又把 170 个依赖文件整批复跑一遍，结果与上表相同），合回前验证仍会失败。剩余 72 条都需要改用例正文，而上报时的「已确认用例保护检查」不允许改动已确认用例正文，所以本轮没有继续修。处理建议见同目录 `closeout-blocked.md`。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-30T18:41:15.712Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-004 · a8576d5dcdc66b1172e578358b2b1effbbc5a9e9 · `npm run lint` · 通过（退出码 0）
- 2026-11-30T18:42:10.626Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-004 · a8576d5dcdc66b1172e578358b2b1effbbc5a9e9 · `node --test --test-name-pattern ^(?:SC-MR-01 空闲时立即运行直接提交并落账|SC-MR-02 手动运行不改变下一次cron触发|SC-MR-03 停用任务立即运行后保持停用|SC-MR-06 已有定时测试运行时拒绝并提示原因|SC-MR-07 AI任务在途时拒绝并写在途来源|SC-MR-08 并发触发只启动一次运行|SC-MR-10 任务不存在时触发返回400|SC-MR-04 手动运行失败后复用重跑流程|SC-MR-05 手动运行可人工终止|SC-MR-09 全局结果区标记手动触发与复制文本)$ scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MR-01 空闲时立即运行直接提交并落账
ok 2 - SC-MR-02 手动运行不改变下一次cron触发
ok 3 - SC-MR-03 停用任务立即运行后保持停用
ok 4 - SC-MR-04 手动运行失败后复用重跑流程
ok 5 - SC-MR-05 手动运行可人工终止
ok 6 - SC-MR-06 已有定时测试运行时拒绝并提示原因
ok 7 - SC-MR-07 AI任务在途时拒绝并写在途来源
ok 8 - SC-MR-08 并发触发只启动一次运行
ok 9 - SC-MR-09 全局结果区标记手动触发与复制文本
ok 10 - SC-MR-10 任务不存在时触发返回400
(node:58217) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-30T18:42:28.803Z · /Users/adichou/Documents/src/agent-team-board · 1463ba0b72f1969dfd89fc326f07ce5dd9db0407 · `node --test --test-name-pattern ^(?:SC-MR-01 空闲时立即运行直接提交并落账|SC-MR-02 手动运行不改变下一次cron触发|SC-MR-03 停用任务立即运行后保持停用|SC-MR-06 已有定时测试运行时拒绝并提示原因|SC-MR-07 AI任务在途时拒绝并写在途来源|SC-MR-08 并发触发只启动一次运行|SC-MR-10 任务不存在时触发返回400|SC-MR-04 手动运行失败后复用重跑流程|SC-MR-05 手动运行可人工终止|SC-MR-09 全局结果区标记手动触发与复制文本)$ scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MR-01 空闲时立即运行直接提交并落账
ok 2 - SC-MR-02 手动运行不改变下一次cron触发
ok 3 - SC-MR-03 停用任务立即运行后保持停用
ok 4 - SC-MR-04 手动运行失败后复用重跑流程
ok 5 - SC-MR-05 手动运行可人工终止
ok 6 - SC-MR-06 已有定时测试运行时拒绝并提示原因
ok 7 - SC-MR-07 AI任务在途时拒绝并写在途来源
ok 8 - SC-MR-08 并发触发只启动一次运行
ok 9 - SC-MR-09 全局结果区标记手动触发与复制文本
ok 10 - SC-MR-10 任务不存在时触发返回400
(node:58312) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261130-004/1796064075591-158dd67c`。
