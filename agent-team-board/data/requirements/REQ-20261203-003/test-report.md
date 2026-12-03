# 测试报告 — REQ-20261203-003 定时任务去掉变异测试部分，全量测试加上分支覆盖率统计和用例执行耗时统计。分支覆盖率如果比前一次要低需要告警显示。用例执行耗时统计如果有用例超过 2s 执行也要告警显示

- 时间：2026-12-03T12:45:51.420Z
- 执行者：zcode-dev-170-11
- 测试框架：litenvi-node（lite 门面 + playwright 黑盒 UI 用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003
- 上报时工作区 HEAD：e256f8d64f8d3c8ad22fc2f651172f0f0eb3c874

定时任务移除变异测试阶段（历史 mutation 记录只读保留，新运行无 mutation 字段、摘要无变异行，成败只由全量阶段决定）；全量测试采集分支覆盖率（all files 行保留两位，与最近一次 ok 且有覆盖率的运行比较，严格下降告警，无基准/未采集如实说明）与用例耗时（>2000ms 进 slowCases 并告警）；界面摘要卡与历史展开新增覆盖率行/告警与耗时告警块（cron-coverage-note/alert、cron-slow-cases-alert，沿用警示配色），页脚五行与空状态文案按 SPEC-07 定稿中英同步；顺带把截断时 TAP 通过/失败计数改为按保存范围解析（截掉记 null）。验证：npm run lint 通过；本单 9 条用例 + 2 个页脚文件 4 条 + 截断输出 3 条共 16 条关联用例全部通过；tasks 目录 269 条中仅 4 条失败且与主仓基线一致（既有失败，与本单无关）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T12:45:56.026Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · e256f8d64f8d3c8ad22fc2f651172f0f0eb3c874 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T12:46:55.776Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · e256f8d64f8d3c8ad22fc2f651172f0f0eb3c874 · `node --test --test-name-pattern ^(?:SC-MU-01 新运行不再执行变异测试|SC-MU-02 历史变异记录只读保留且新运行无变异内容|SC-CV-01 首次运行采集覆盖率并说明暂无比较基准|SC-CV-02 覆盖率低于基准时告警|SC-CV-03 覆盖率与基准持平不算下降|SC-CV-04 基准选取跳过失败运行与无覆盖率运行|SC-CV-05 未采集到覆盖率时如实说明|SC-DU-01 用例超过 2 秒时告警|SC-DU-02 用例均不超 2 秒时不告警)$ scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CV-01 首次运行采集覆盖率并说明暂无比较基准
ok 2 - SC-CV-02 覆盖率低于基准时告警
ok 3 - SC-CV-03 覆盖率与基准持平不算下降
ok 4 - SC-CV-04 基准选取跳过失败运行与无覆盖率运行
ok 5 - SC-CV-05 未采集到覆盖率时如实说明
ok 6 - SC-DU-01 用例超过 2 秒时告警
ok 7 - SC-DU-02 用例均不超 2 秒时不告警
ok 8 - SC-MU-01 新运行不再执行变异测试
ok 9 - SC-MU-02 历史变异记录只读保留且新运行无变异内容
````

- 2026-12-03T12:46:58.439Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · e256f8d64f8d3c8ad22fc2f651172f0f0eb3c874 · `node --test --test-name-pattern ^(?:SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件|SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新)$ scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件
ok 2 - SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新
````


## 合回后复验

- 2026-12-03T12:47:04.986Z · /Users/adichou/Documents/src/agent-team-board · f4de343d88c7922eb083fe94c6060655b31c1a73 · `npm install` · 通过（退出码 0）

- 2026-12-03T12:47:05.727Z · /Users/adichou/Documents/src/agent-team-board · f4de343d88c7922eb083fe94c6060655b31c1a73 · `node --test --test-name-pattern ^(?:SC-MU-01 新运行不再执行变异测试|SC-MU-02 历史变异记录只读保留且新运行无变异内容|SC-CV-01 首次运行采集覆盖率并说明暂无比较基准|SC-CV-02 覆盖率低于基准时告警|SC-CV-03 覆盖率与基准持平不算下降|SC-CV-04 基准选取跳过失败运行与无覆盖率运行|SC-CV-05 未采集到覆盖率时如实说明|SC-DU-01 用例超过 2 秒时告警|SC-DU-02 用例均不超 2 秒时不告警)$ scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CV-01 首次运行采集覆盖率并说明暂无比较基准
ok 2 - SC-CV-02 覆盖率低于基准时告警
ok 3 - SC-CV-03 覆盖率与基准持平不算下降
ok 4 - SC-CV-04 基准选取跳过失败运行与无覆盖率运行
ok 5 - SC-CV-05 未采集到覆盖率时如实说明
ok 6 - SC-DU-01 用例超过 2 秒时告警
ok 7 - SC-DU-02 用例均不超 2 秒时不告警
ok 8 - SC-MU-01 新运行不再执行变异测试
ok 9 - SC-MU-02 历史变异记录只读保留且新运行无变异内容
````

- 2026-12-03T12:47:08.212Z · /Users/adichou/Documents/src/agent-team-board · f4de343d88c7922eb083fe94c6060655b31c1a73 · `node --test --test-name-pattern ^(?:SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件|SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新)$ scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件
ok 2 - SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261203-003/1796301955949-d15d4e6d`。
