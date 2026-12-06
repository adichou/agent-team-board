# 测试报告 — REQ-20261203-003 定时任务去掉变异测试部分，全量测试加上分支覆盖率统计和用例执行耗时统计。分支覆盖率如果比前一次要低需要告警显示。用例执行耗时统计如果有用例超过 2s 执行也要告警显示

- 时间：2026-12-06T07:05:50.782Z
- 执行者：zcode-loop-1206d
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003
- 上报时工作区 HEAD：664e75fbd07b558114232c2aa346d84ebae391ca

第 3 轮开发：修复 QA 轮 SC-23 红灯——f_parseCaseDurations 支持缩进的嵌套用例行（YAML 面按缩进精确对位），嵌套用例超 2 秒照常进 slowCases 告警；顶层用例行为不变。本单关联用例 32 条全绿（QA 文件 7 + 主文件 16 + 页脚 9），eslint 通过。引入来源：REQ-20261203-003 本单第 1 轮实现（见 design.md 引入来源节）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T07:05:52.709Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · 5425daf518172a94cd486a4c4ca82897ead7b9c0 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T07:07:24.015Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · 5425daf518172a94cd486a4c4ca82897ead7b9c0 · `node --test --test-name-pattern ^(?:SC-MU-01 新运行不再执行变异测试|SC-MU-03 历史 mutation 账本字段不被改写|SC-MU-02 历史变异记录只读保留且新运行无变异内容|SC-CV-01 首次运行采集覆盖率并说明暂无比较基准|SC-CV-02 覆盖率低于基准时告警|SC-CV-06 覆盖率高于基准时不算下降|SC-CV-07 覆盖率百分比保留两位小数落账|SC-CV-03 覆盖率与基准持平不算下降|SC-CV-04 基准选取跳过失败运行与无覆盖率运行|SC-CV-05 未采集到覆盖率时如实说明|SC-DU-01 用例超过 2 秒时告警|SC-DU-02 用例均不超 2 秒时不告警|SC-DU-03 恰好 2000ms 不算超时|SC-DU-04 失败重跑通过后仍按首轮统计耗时|SC-DU-05 失败用例自身超时也应计入耗时告警|SC-DU-06 lint 失败测试未运行时不采集覆盖率与耗时)$ scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` · 通过（退出码 0）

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

- 2026-12-06T07:07:27.620Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · 5425daf518172a94cd486a4c4ca82897ead7b9c0 · `node --test --test-name-pattern ^(?:QA-CV-08 覆盖率取 all files 行的分支列而不是行覆盖列|QA-CV-09 分支覆盖率 0% 与 100% 边界照常记录并可作基准|QA-CV-10 基准带多余小数位时按两位小数比较不算下降|QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准|QA-DU-07 嵌套在套件里的用例超 2 秒同样告警|QA-DU-08 刚超过 2 秒与多条超时用例逐条告警|QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块)$ scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - QA-CV-08 覆盖率取 all files 行的分支列而不是行覆盖列
ok 2 - QA-CV-09 分支覆盖率 0% 与 100% 边界照常记录并可作基准
ok 3 - QA-CV-10 基准带多余小数位时按两位小数比较不算下降
ok 4 - QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准
ok 5 - QA-DU-07 嵌套在套件里的用例超 2 秒同样告警
ok 6 - QA-DU-08 刚超过 2 秒与多条超时用例逐条告警
ok 7 - QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块
````

- 2026-12-06T07:07:29.766Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-003 · 5425daf518172a94cd486a4c4ca82897ead7b9c0 · `node --test --test-name-pattern ^(?:SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件|SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新)$ scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件
ok 2 - SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T07:07:36.075Z · /Users/adichou/Documents/src/agent-team-board · e24ea2c75fc30628349e69bdb1d8e26e5c9071c5 · `node --test --test-name-pattern ^(?:SC-MU-01 新运行不再执行变异测试|SC-MU-03 历史 mutation 账本字段不被改写|SC-MU-02 历史变异记录只读保留且新运行无变异内容|SC-CV-01 首次运行采集覆盖率并说明暂无比较基准|SC-CV-02 覆盖率低于基准时告警|SC-CV-06 覆盖率高于基准时不算下降|SC-CV-07 覆盖率百分比保留两位小数落账|SC-CV-03 覆盖率与基准持平不算下降|SC-CV-04 基准选取跳过失败运行与无覆盖率运行|SC-CV-05 未采集到覆盖率时如实说明|SC-DU-01 用例超过 2 秒时告警|SC-DU-02 用例均不超 2 秒时不告警|SC-DU-03 恰好 2000ms 不算超时|SC-DU-04 失败重跑通过后仍按首轮统计耗时|SC-DU-05 失败用例自身超时也应计入耗时告警|SC-DU-06 lint 失败测试未运行时不采集覆盖率与耗时)$ scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` · 通过（退出码 0）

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

- 2026-12-06T07:07:39.474Z · /Users/adichou/Documents/src/agent-team-board · e24ea2c75fc30628349e69bdb1d8e26e5c9071c5 · `node --test --test-name-pattern ^(?:QA-CV-08 覆盖率取 all files 行的分支列而不是行覆盖列|QA-CV-09 分支覆盖率 0% 与 100% 边界照常记录并可作基准|QA-CV-10 基准带多余小数位时按两位小数比较不算下降|QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准|QA-DU-07 嵌套在套件里的用例超 2 秒同样告警|QA-DU-08 刚超过 2 秒与多条超时用例逐条告警|QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块)$ scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - QA-CV-08 覆盖率取 all files 行的分支列而不是行覆盖列
ok 2 - QA-CV-09 分支覆盖率 0% 与 100% 边界照常记录并可作基准
ok 3 - QA-CV-10 基准带多余小数位时按两位小数比较不算下降
ok 4 - QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准
ok 5 - QA-DU-07 嵌套在套件里的用例超 2 秒同样告警
ok 6 - QA-DU-08 刚超过 2 秒与多条超时用例逐条告警
ok 7 - QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块
````

- 2026-12-06T07:07:41.720Z · /Users/adichou/Documents/src/agent-team-board · e24ea2c75fc30628349e69bdb1d8e26e5c9071c5 · `node --test --test-name-pattern ^(?:SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件|SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新)$ scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件
ok 2 - SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261203-003/1796540752532-7c8c5304`。
