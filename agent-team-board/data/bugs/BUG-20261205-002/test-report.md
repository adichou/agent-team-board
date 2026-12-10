# 测试报告 — BUG-20261205-002 派发面板打开后首轮轮询整抽屉重建，未保存草稿被清空

- 时间：2026-12-06T11:13:33.708Z
- 执行者：sess_46f53ced-3c13-4d51-9843-6a64f58d1c55
- 测试框架：node:test + litenvi-node lite 浏览器黑盒（Playwright）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-002
- 上报时工作区 HEAD：d201336a68203e3aaede26fdac91406f12051a95

QA 退回的红灯 SC-10 已修复：定时任务页签新建表单草稿不再被拉取失败的一拍清空——f_renderCronPanelRegion 替换分区前先取表单 live 输入值（名称、cron 表达式）与焦点位置，替换重绑后回填到重绘后的控件上；重绘只反映任务列表与失败提示变化，分区内表单不消费轮询数据。修复前实测 9 绿 1 红（SC-10 红，'' !== '草稿任务'），修复后本单 SC-01～SC-10 共 10 用例全绿；护栏 cron-tasks-ui / cron-stage-view / cron-stage-run / cron-stage-marker / cron-run-trigger / cron-failure-message 与 dispatch 家族 65 例通过；npm run lint 退出码 0；未新增用例、未改既有用例。引入来源：REQ-20261030-001（沿用 README 头部与 design.md 既有归因，已核验条目存在）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T11:13:38.832Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-002 · d201336a68203e3aaede26fdac91406f12051a95 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T11:15:10.741Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-002 · d201336a68203e3aaede26fdac91406f12051a95 · `node --test --test-name-pattern ^(?:SC-01 打开派发面板后首轮轮询不清未保存草稿|SC-02 定时任务拉取失败与恢复均不清草稿|SC-03 首轮轮询不丢输入焦点|SC-04 首轮轮询保留运行配置区全部未保存草稿|SC-05 无定时任务时首轮轮询不清草稿|SC-07 首轮定时任务请求挂起时不清草稿|SC-08 定时任务真实变化时派发面板草稿仍保留|SC-06 定时任务连续两拍失败后恢复均不清草稿且派发面板无错误提示|SC-10 定时任务页签新建表单草稿不因拉取失败被清空|SC-09 定时任务页签首轮到达只重绘分区且启停开关仍可用)$ scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 打开派发面板后首轮轮询不清未保存草稿
ok 2 - SC-02 定时任务拉取失败与恢复均不清草稿
ok 3 - SC-03 首轮轮询不丢输入焦点
ok 4 - SC-04 首轮轮询保留运行配置区全部未保存草稿
ok 5 - SC-05 无定时任务时首轮轮询不清草稿
ok 6 - SC-06 定时任务连续两拍失败后恢复均不清草稿且派发面板无错误提示
ok 7 - SC-07 首轮定时任务请求挂起时不清草稿
ok 8 - SC-08 定时任务真实变化时派发面板草稿仍保留
ok 9 - SC-09 定时任务页签首轮到达只重绘分区且启停开关仍可用
ok 10 - SC-10 定时任务页签新建表单草稿不因拉取失败被清空
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T11:15:17.154Z · /Users/adichou/Documents/src/agent-team-board · ed0a641d4d5f2fc1a58551ec0d694cb6b6ee83f7 · `node --test --test-name-pattern ^(?:SC-01 打开派发面板后首轮轮询不清未保存草稿|SC-02 定时任务拉取失败与恢复均不清草稿|SC-03 首轮轮询不丢输入焦点|SC-04 首轮轮询保留运行配置区全部未保存草稿|SC-05 无定时任务时首轮轮询不清草稿|SC-07 首轮定时任务请求挂起时不清草稿|SC-08 定时任务真实变化时派发面板草稿仍保留|SC-06 定时任务连续两拍失败后恢复均不清草稿且派发面板无错误提示|SC-10 定时任务页签新建表单草稿不因拉取失败被清空|SC-09 定时任务页签首轮到达只重绘分区且启停开关仍可用)$ scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 打开派发面板后首轮轮询不清未保存草稿
ok 2 - SC-02 定时任务拉取失败与恢复均不清草稿
ok 3 - SC-03 首轮轮询不丢输入焦点
ok 4 - SC-04 首轮轮询保留运行配置区全部未保存草稿
ok 5 - SC-05 无定时任务时首轮轮询不清草稿
ok 6 - SC-06 定时任务连续两拍失败后恢复均不清草稿且派发面板无错误提示
ok 7 - SC-07 首轮定时任务请求挂起时不清草稿
ok 8 - SC-08 定时任务真实变化时派发面板草稿仍保留
ok 9 - SC-09 定时任务页签首轮到达只重绘分区且启停开关仍可用
ok 10 - SC-10 定时任务页签新建表单草稿不因拉取失败被清空
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261205-002/1796555618755-5f862182`。
