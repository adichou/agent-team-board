# 测试报告 — REQ-20261203-003 定时任务去掉变异测试部分，全量测试加上分支覆盖率统计和用例执行耗时统计。分支覆盖率如果比前一次要低需要告警显示。用例执行耗时统计如果有用例超过 2s 执行也要告警显示

- 时间：2026-12-04T18:52:28.471Z
- 执行者：zcode-dev-1205-10
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003
- 上报时工作区 HEAD：16907f15503c5a658adf47fb486c5df8a344af45

复工复验：停放现场已含上一轮实现（去变异测试、覆盖率采集比较、耗时统计与页脚文案）及 SC-15 修复（f_parseCaseDurations 补匹配 not ok 行）；本轮复跑本单关联用例全绿——主文件 16 条、页脚 004 文件 2 条、页脚 1130 文件 4 条、截断输出 3 条，退出码均 0；npm run lint 通过（--max-warnings 0，退出码 0）；工作区树干净，无新增改动

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T18:52:30.588Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · 16907f15503c5a658adf47fb486c5df8a344af45 · `npm run lint` · 通过（退出码 0）
- 2026-12-04T18:53:44.030Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · 16907f15503c5a658adf47fb486c5df8a344af45 · `node --test --test-name-pattern ^(?:SC-MU-01 新运行不再执行变异测试|SC-MU-03 历史 mutation 账本字段不被改写|SC-MU-02 历史变异记录只读保留且新运行无变异内容|SC-CV-01 首次运行采集覆盖率并说明暂无比较基准|SC-CV-02 覆盖率低于基准时告警|SC-CV-06 覆盖率高于基准时不算下降|SC-CV-07 覆盖率百分比保留两位小数落账|SC-CV-03 覆盖率与基准持平不算下降|SC-CV-04 基准选取跳过失败运行与无覆盖率运行|SC-CV-05 未采集到覆盖率时如实说明|SC-DU-01 用例超过 2 秒时告警|SC-DU-02 用例均不超 2 秒时不告警|SC-DU-03 恰好 2000ms 不算超时|SC-DU-04 失败重跑通过后仍按首轮统计耗时|SC-DU-05 失败用例自身超时也应计入耗时告警|SC-DU-06 lint 失败测试未运行时不采集覆盖率与耗时)$ scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` · 通过（退出码 0）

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
ok 10 - SC-CV-06 覆盖率高于基准时不算下降
ok 11 - SC-CV-07 覆盖率百分比保留两位小数落账
ok 12 - SC-DU-03 恰好 2000ms 不算超时
ok 13 - SC-DU-04 失败重跑通过后仍按首轮统计耗时
ok 14 - SC-DU-05 失败用例自身超时也应计入耗时告警
ok 15 - SC-DU-06 lint 失败测试未运行时不采集覆盖率与耗时
ok 16 - SC-MU-03 历史 mutation 账本字段不被改写
````

- 2026-12-04T18:53:47.770Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · 16907f15503c5a658adf47fb486c5df8a344af45 · `node --test --test-name-pattern ^(?:SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件|SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新)$ scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件
ok 2 - SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T18:53:54.047Z · /Users/adichou/Documents/src/agent-team-board · f897fd2247fa768c78208c6cbeab26103dcf5b97 · `node --test --test-name-pattern ^(?:SC-MU-01 新运行不再执行变异测试|SC-MU-03 历史 mutation 账本字段不被改写|SC-MU-02 历史变异记录只读保留且新运行无变异内容|SC-CV-01 首次运行采集覆盖率并说明暂无比较基准|SC-CV-02 覆盖率低于基准时告警|SC-CV-06 覆盖率高于基准时不算下降|SC-CV-07 覆盖率百分比保留两位小数落账|SC-CV-03 覆盖率与基准持平不算下降|SC-CV-04 基准选取跳过失败运行与无覆盖率运行|SC-CV-05 未采集到覆盖率时如实说明|SC-DU-01 用例超过 2 秒时告警|SC-DU-02 用例均不超 2 秒时不告警|SC-DU-03 恰好 2000ms 不算超时|SC-DU-04 失败重跑通过后仍按首轮统计耗时|SC-DU-05 失败用例自身超时也应计入耗时告警|SC-DU-06 lint 失败测试未运行时不采集覆盖率与耗时)$ scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` · 通过（退出码 0）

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
ok 10 - SC-CV-06 覆盖率高于基准时不算下降
ok 11 - SC-CV-07 覆盖率百分比保留两位小数落账
ok 12 - SC-DU-03 恰好 2000ms 不算超时
ok 13 - SC-DU-04 失败重跑通过后仍按首轮统计耗时
ok 14 - SC-DU-05 失败用例自身超时也应计入耗时告警
ok 15 - SC-DU-06 lint 失败测试未运行时不采集覆盖率与耗时
ok 16 - SC-MU-03 历史 mutation 账本字段不被改写
````

- 2026-12-04T18:53:57.460Z · /Users/adichou/Documents/src/agent-team-board · f897fd2247fa768c78208c6cbeab26103dcf5b97 · `node --test --test-name-pattern ^(?:SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件|SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新)$ scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件
ok 2 - SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261203-003/1796410350472-3e4ad47e`。
