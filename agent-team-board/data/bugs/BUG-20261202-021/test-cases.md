# BUG-20261202-021 测试用例

## 用例统计

总数 2 条，全部为本轮新登记的红灯用例（当前实现按文件级候选/判定/提单，两条均在目标断言处真实失败；红灯即开发输入，不代表本单已完成）。分组与预期行为对应：

| 预期行为 | 用例 | 数量 | 文件与具名方法 |
| --- | --- | --- | --- |
| EXPECT-01 变异核验与判定按用例粒度 | SC-MCA-02 | 1 | cron-mutation-case-attribution-bug-20261202-021.test.mjs · testMergedCaseGreenSurvivesSiblingFailure |
| EXPECT-02 提单内容指向真实合入用例 | SC-MCA-01 | 1 | cron-mutation-case-attribution-bug-20261202-021.test.mjs · testStableGreenBugNamesMergedCase |
| EXPECT-03 引入来源按规格归属 | （无独立用例） | — | 由 SC-MCA-01 的「引入来源」「itemId」断言关联覆盖，统计只计一次 |

用例影响与变更说明：本单为新增行为验证，不修改任何既有用例；已核对 REQ-20261127-001 的既有用例 SC-MUT-01~06（scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs），它们覆盖窗口/基线选择、三轮判定、复用提单与未核验口径，均以「文件级 TAP 全绿」为输入、不涉及「文件内混入窗口外用例时的点名与归属」，与本单期望行为无重叠，故保留不动、不纳入红灯登记。

测试装配（复用清单既有环境，未新增依赖）：litenvi-node 0.1.0（package.json 已声明）；入口分区为 ui——经 `i_openBoard`（scripts/tests/lib/lite-board.mjs）调用链启动 `atb serve` 并以浏览器导航 `http://127.0.0.1:{port}/?project=/mock/project` 进入看板首页；环境边界控制在内存 Git（lite-cmd-git）、mock 时钟（lite-timer.t_mock / t_advanceMs）与命令闸门（`npm test` 用户命令回包、`node --test` 按 t_onRun 回包 TAP），生产逻辑 cron-tasks.mjs 变异阶段真实执行。不 Mock 自研业务函数。

执行命令：

- 单文件：`node --test scripts/tests/ui/tasks/cron-mutation-case-attribution-bug-20261202-021.test.mjs`
- lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-case-attribution-bug-20261202-021.test.mjs --max-warnings 0`（当前 0 错误 0 警告）
- 预期红灯：SC-MCA-01 失败于「提单应点名当日断言变更的用例」（当前提单用例名取文件 TAP 首个 ok 用例，且引入来源写「未定位」）；SC-MCA-02 失败于「存在跑绿的合入用例时本轮仍应失败」（当前文件级判定把本轮记为 ok，不提单）。

## 具体用例

### EXPECT-02 提单内容指向真实合入用例

#### 正常流程

##### SC-MCA-01 稳定跑绿提单应点名当日合入用例并归属来源条目

- 对应预期行为：EXPECT-02（并关联覆盖 EXPECT-01 的记录粒度与 EXPECT-03 的来源归属）。
- 前置数据：看板条目 REQ-20261101-003（done）；内存 Git dev 分支，昨日 0 点前最后提交只含测试文件 `scripts/tests/init-mutation-attr.test.mjs` 的存量用例 SC-DEMO-01（文件名不含条目单号）；昨日窗口内功能分支给同一文件新增断言变更用例 SC-DEMO-02 并快进合入，提交说明带「REQ-20261101-003」。
- 真实入口操作：经看板 HTTP 接口创建定时任务（POST /api/cron-tasks，cron `* * * * *`，时区 Asia/Shanghai），推进 mock 时钟触发「昨日集成核验」；变异阶段在基线 worktree 上复验合入文件，`node --test` 闸门回包两条用例三轮全绿的 TAP（SC-DEMO-01 排在 ok 清单第一条，复刻真实运行 cr-mx5mo02y-zgs0 的顺序）。
- 明确预期与独立观测：读取 `agent-team-board/runtime/cron/runs.json` 当次运行——本轮 status=failed、该文件条目 stable-green 且 runs=3、基线=窗口前最后 dev 提交；稳定跑绿应自动提一个 Bug，其 README 点名「SC-DEMO-02 断言变更用例」而非存量用例名，`引入来源` 行含 REQ-20261101-003（不写「未定位」）；账本该条目 itemId=REQ-20261101-003。
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-case-attribution-bug-20261202-021.test.mjs · testStableGreenBugNamesMergedCase

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-mutation-case-attribution-bug-20261202-021.test.mjs", "method": "testStableGreenBugNamesMergedCase"}
```

### EXPECT-01 变异核验与判定按用例粒度

#### 异常流程

##### SC-MCA-02 同文件其他用例失败不得掩盖合入用例的跑绿登记

- 对应预期行为：EXPECT-01（文件级执行不得改变用例级结论的异常分支）。
- 前置数据：同 SC-MCA-01 的 Git 装配与条目。
- 真实入口操作：同一入口触发变异核验；`node --test` 闸门回包「存量用例 SC-DEMO-01 断言失败（ERR_ASSERTION）、合入用例 SC-DEMO-02 通过」的 TAP。
- 明确预期与独立观测：合入用例三轮跑绿应照常完成复验并提单（README 点名 SC-DEMO-02、引入来源 REQ-20261101-003），本轮因存在跑绿的合入用例记 failed；`node --test` 至少实际启动 3 次（首轮加两次复跑），不因同文件其他用例失败而中止——当前实现整文件判 failed、本轮记 ok 且不提单，即掩盖偏离。
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-case-attribution-bug-20261202-021.test.mjs · testMergedCaseGreenSurvivesSiblingFailure

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-mutation-case-attribution-bug-20261202-021.test.mjs", "method": "testMergedCaseGreenSurvivesSiblingFailure"}
```
