# 测试报告 — REQ-20261214-007 全量测试增加失败用例重跑机制（发版 main 全量测试与开发合回后全量测试），参考定时任务

- 时间：2026-12-14T06:26:32.096Z
- 执行者：REQ-20261214-007
- 测试框架：node --test（litenvi-node v2：lint + 本单关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-007
- 上报时工作区 HEAD：2219056c864e986b155b03c4d3335789751d05c1

发版侧与开发侧全量测试接入失败用例重跑（与定时任务同口径：按文件分组 node --test --test-name-pattern 重跑、最多两轮、转通过移出失败集、未取得结果按仍失败保留首轮错误并附诊断注记、重跑时间计入总耗时、独立进程组启动）。实现：新增共享重跑核心 scripts/lib/test-rerun.mjs；TAP 解析器按 atb/no-import-cycles 下沉指引从 cron-tasks.mjs 原样移入叶子模块 scripts/lib/tap-parse.mjs（cron 重跑行为与实现不变，cron 用例族 226/227 绿、唯一失败为 README 已知负载敏感 SC-CS-09 单跑即绿）；接入 build-main-test.mjs（同一隔离工作树重跑、作废窗口覆盖重跑、预算耗尽按超时收尾）、batch.mjs f_runRoundFullTest（项目根重跑、fulltestRun 带 rerun 子对象与进度、notice 写明轮次）、build.js renderMainTest 三种重跑形态与 i18n.js 8 条两语言词条。验证：lint 0 错 0 警；本单 8 条用例全绿（UI 侧连跑 3 次＋并行同族全绿）；受影响既有族 build 31 例全绿、bin 13 例在主仓同款 litenvi 1.2.0 下全绿（工作区 lock 装 1.1.0 与主仓 node_modules 漂移致基线即红 8 例，已对照确认非本单引入，详见 design.md 风险与边界）。未引入开源库，无 licenses.md。未验证项：bin 两个既有族在 lock 口径环境无法复跑（环境所致，基线同红）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-14T06:27:00.589Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-007 · 2219056c864e986b155b03c4d3335789751d05c1 · `npm run lint` · 通过（退出码 0）
- 2026-12-14T06:28:39.018Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-007 · 2219056c864e986b155b03c4d3335789751d05c1 · `node --test --test-name-pattern ^(?:SC-01 重跑转通过后发布成功且重跑留痕可见|SC-02 重跑两轮仍失败按失败口径提 Bug 并更新为最新错误|SC-03 重跑未取得结果按仍失败并保留首轮错误|SC-04 重跑进度页面可见且重跑期间 main 变更作废发布|SC-05 总预算在重跑期间耗尽按超时收尾且重跑整组终止)$ scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重跑转通过后发布成功且重跑留痕可见
ok 2 - SC-02 重跑两轮仍失败按失败口径提 Bug 并更新为最新错误
ok 3 - SC-03 重跑未取得结果按仍失败并保留首轮错误
ok 4 - SC-04 重跑进度页面可见且重跑期间 main 变更作废发布
ok 5 - SC-05 总预算在重跑期间耗尽按超时收尾且重跑整组终止
````

- 2026-12-14T06:28:47.687Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-007 · 2219056c864e986b155b03c4d3335789751d05c1 · `node --test --test-name-pattern ^(?:SC-06 重跑转通过后 fulltest 按通过留痕且带重跑留痕|SC-07 重跑两轮仍失败按失败留痕并写明轮次|SC-08 重跑进行中 loop check 带轮次与文件进度)$ scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 重跑转通过后 fulltest 按通过留痕且带重跑留痕
ok 2 - SC-07 重跑两轮仍失败按失败留痕并写明轮次
ok 3 - SC-08 重跑进行中 loop check 带轮次与文件进度
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-14T06:28:48.468Z · /Users/adichou/Documents/src/agent-team-board · 5350b78101a93093048008d4c09b99e6a370eca9 · `node --test --test-name-pattern ^(?:SC-01 重跑转通过后发布成功且重跑留痕可见|SC-02 重跑两轮仍失败按失败口径提 Bug 并更新为最新错误|SC-03 重跑未取得结果按仍失败并保留首轮错误|SC-04 重跑进度页面可见且重跑期间 main 变更作废发布|SC-05 总预算在重跑期间耗尽按超时收尾且重跑整组终止)$ scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重跑转通过后发布成功且重跑留痕可见
ok 2 - SC-02 重跑两轮仍失败按失败口径提 Bug 并更新为最新错误
ok 3 - SC-03 重跑未取得结果按仍失败并保留首轮错误
ok 4 - SC-04 重跑进度页面可见且重跑期间 main 变更作废发布
ok 5 - SC-05 总预算在重跑期间耗尽按超时收尾且重跑整组终止
````

- 2026-12-14T06:28:57.057Z · /Users/adichou/Documents/src/agent-team-board · 5350b78101a93093048008d4c09b99e6a370eca9 · `node --test --test-name-pattern ^(?:SC-06 重跑转通过后 fulltest 按通过留痕且带重跑留痕|SC-07 重跑两轮仍失败按失败留痕并写明轮次|SC-08 重跑进行中 loop check 带轮次与文件进度)$ scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 重跑转通过后 fulltest 按通过留痕且带重跑留痕
ok 2 - SC-07 重跑两轮仍失败按失败留痕并写明轮次
ok 3 - SC-08 重跑进行中 loop check 带轮次与文件进度
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261214-007/1797229620491-d6821269`。
