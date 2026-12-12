# 测试报告 — BUG-20261212-010 并发开发合回后由 ATB 启动全量测试并记录真实结果

- 时间：2026-12-12T20:00:55.198Z
- 执行者：zcode-dev-1213-11
- 测试框架：Node.js（node:test + litenvi-node lite 链）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-010
- 上报时工作区 HEAD：678559a607a767626b8b7190f7ea2286f291b900

合回后全量测试收归 ATB 确定性发起并按真实结果留痕放行（引入来源 REQ-20261212-001 SPEC-07）：并发>1 的 loop mergeback 处理完清单后在项目根发起恰好一次 npm test（f_runRoundFullTest，运行记录防重复），被测提交/运行状态/日志路径留痕 loop.fulltestRun 并经 loop check 新增 fulltest 字段可查；启动失败记 start-failed 带原因、保持待处理、重跑 mergeback 可重试；真实退出码定 passed/failed、日志落 runtime/dispatch/；loop fulltest 无真实结果或申报不一致拒绝归档，--rerun 显式复测新结果取代旧结果；并发=1 流程不变（SC-07 护栏）。

## 明细

本轮为复工单（前轮 run-20261213-986 实现已入工作区分支，交回分析定稿 SC-02 夹具后复用现场）：
开发只复核实现与定稿夹具、未新增用例，验证范围按仓库规则为「lint + 本单关联用例」，未跑全量。

实际执行（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-010，均退出码 0）：

- `node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` → 退出码 0，
  7 pass / 0 fail（SC-01 ~ SC-06 登记用例全绿 + SC-07 护栏绿）。
- `node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs` → 退出码 0，
  6 pass / 0 fail（受影响既有用例，夹具仅扩 npm test 分支，断言未改）。
- `npm run lint`（eslint . --max-warnings 0）→ 退出码 0，0 错误 0 警告。

（覆盖率不在此自报，统一以「npm run test:coverage」（node --test --experimental-test-coverage）
内置报告与「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T20:01:31.261Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-010 · 678559a607a767626b8b7190f7ea2286f291b900 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T20:03:01.219Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-010 · 678559a607a767626b8b7190f7ea2286f291b900 · `node --test --test-name-pattern ^(?:SC-01 合回完成后 ATB 自动在项目根发起一次全量测试|SC-02 启动失败留痕待处理保留且重试可启动|SC-03 真实退出结果被测提交与日志留痕可查|SC-04 申报与真实结果不一致时手填留痕被拒|SC-05 重复核对与恢复调度不重复启动同一轮测试|SC-06 失败经复测后按真实结果归档放行)$ scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合回完成后 ATB 自动在项目根发起一次全量测试
ok 2 - SC-02 启动失败留痕待处理保留且重试可启动
ok 3 - SC-03 真实退出结果被测提交与日志留痕可查
ok 4 - SC-04 申报与真实结果不一致时手填留痕被拒
ok 5 - SC-05 重复核对与恢复调度不重复启动同一轮测试
ok 6 - SC-06 失败经复测后按真实结果归档放行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T20:03:02.150Z · /Users/adichou/Documents/src/agent-team-board · 3dec04ae35ac95a566d51b8b9794209f6fdea973 · `node --test --test-name-pattern ^(?:SC-01 合回完成后 ATB 自动在项目根发起一次全量测试|SC-02 启动失败留痕待处理保留且重试可启动|SC-03 真实退出结果被测提交与日志留痕可查|SC-04 申报与真实结果不一致时手填留痕被拒|SC-05 重复核对与恢复调度不重复启动同一轮测试|SC-06 失败经复测后按真实结果归档放行)$ scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合回完成后 ATB 自动在项目根发起一次全量测试
ok 2 - SC-02 启动失败留痕待处理保留且重试可启动
ok 3 - SC-03 真实退出结果被测提交与日志留痕可查
ok 4 - SC-04 申报与真实结果不一致时手填留痕被拒
ok 5 - SC-05 重复核对与恢复调度不重复启动同一轮测试
ok 6 - SC-06 失败经复测后按真实结果归档放行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-010/1797105691177-cb3f3005`。
