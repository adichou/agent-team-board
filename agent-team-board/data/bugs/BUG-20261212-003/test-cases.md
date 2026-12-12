# 用例 — BUG-20261212-003 界面用例 SC-MR-01 稳定失败：手动运行 triggerAt 比受理时刻晚 1 秒

## 用例统计

- 总数：1 例修订（本单全部用例范围），涉及文件 1 个：`scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs`（10 例）。
- 各预期行为对应：EXPECT-01 → SC-01（修订 SC-MR-01，1 例）；EXPECT-02 → SC-02（SC-MR-02~05 口径保留，4 例回归确认，不改动断言）。
- 用例影响与变更（修订动作及原因）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-MR-01 空闲时立即运行直接提交并落账 | scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs · `testManualRunStartsWhenIdle` | EXPECT-01：triggerAt 断言基准从「mock 纪元」改为「受理时冻结时钟读数」 | 输入不变；仅断言基准与注释修订，规格语义（triggerAt=受理时刻）不变 | 修改（BUG-20261212-003：首例开板装配推进共享时钟后，纪元硬比较必然漂移） | `node --test scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs` |
| SC-MR-02~05（4 例） | 同文件 · `testManualRunKeepsCronSchedule` / `testManualRunKeepsTaskDisabled` / `testManualRunRerunsFailures` / `testManualRunCanBeAborted` | EXPECT-02：口径保留 | 无（非首例开板，装配推进不发生，断言继续成立） | 保留（不随本单改动；单独运行任一例会变成首例而翻车，见 design.md 风险节，另行登记） | 同上（同文件一次运行覆盖） |

- 无红灯用例声明：本单无新开发行为——生产代码经调用链核对无缺陷（triggerAt 记录的就是受理时刻），交付物是既有用例的断言基准修订；修订后用例即为绿且稳定，不存在「红灯→实现后转绿」的新行为用例，`refine done` 按 `--no-red-tests` 声明。本轮实际执行：`npm run lint`（0 错误 0 警告）+ 上述文件 3 次（10/10、10/10、10/10）。
- 未覆盖范围：无新增未覆盖项；分支基线上与本单无关的既有失败用例（7 个 cron 界面用例文件）不在本单验证范围，清单与初步分类见 design.md「风险与边界」，建议单独登记。

## 具体用例

### EXPECT-01 triggerAt 断言以受理时读数为基准，SC-MR-01 全绿且稳定

#### 正常流程

##### SC-01 空闲时立即运行直接提交并落账（修订 SC-MR-01）

- 对应预期行为：EXPECT-01。实际文件/方法：`scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs` · `testManualRunStartsWhenIdle`（即 SC-MR-01）。
- 前置数据：冻结时钟开板（mock 起点 2026-11-30T10:00:30.000Z）；npm 替身两段编排成功（lint 段即时通过、test:coverage 段返回通过 TAP）。
- 真实入口操作：页面任务行点「立即运行：夜间全量测试」，点击前取 `liteTimer.now()` 为受理基准。
- 明确预期：无二次确认对话框；`POST /api/cron-tasks/<id>/run` 恰一次；账本一条 ok 记录且 `trigger: "manual"`、`triggerAt` 等于点击时冻结时钟读数（受理时刻）；`exitCode` 0、用例计数取 TAP 汇总；两段编排各执行一次（REQ-20261211-004 形态断言）；行内说明以「手动触发」开头且含「通过」；任务列表接口 `lastRun.trigger` 带出 manual。
- 独立观测：运行账本文件 `runtime/cron/runs.json` 落盘内容（非接口回显）；npm 命令调用账本；请求账本恰一次。
- 本轮结果：修订后全绿，复跑 3 次稳定（10/10、10/10、10/10）。

### EXPECT-02 同文件其余用例的既有口径不被本单改动

#### 正常流程

##### SC-02 SC-MR-02~05 口径保留回归确认

- 对应预期行为：EXPECT-02。实际文件/方法：同文件 `testManualRunKeepsCronSchedule`（SC-MR-02）、`testManualRunKeepsTaskDisabled`（SC-MR-03）、`testManualRunRerunsFailures`（SC-MR-04）、`testManualRunCanBeAborted`（SC-MR-05）。
- 说明：这 4 例的 triggerAt/任务基线断言依赖「非首例开板」前提（文件首例 SC-MR-01 已承担装配期时钟推进），当前成立且全绿；本单不改其断言。
- 明确预期：整文件运行 10/10 通过；SC-MR-02 的手动记录 `triggerAt` 仍为 mock 纪元、到点记录为 cron 分钟；SC-MR-03 停用保持；SC-MR-04 重跑一轮；SC-MR-05 终止落 aborted 且手动标记保留。
- 独立观测：同 SC-01（账本落盘、调用账本、请求账本）。
- 已知边界（不在本单修复）：单独运行其中任一例会使其成为首例而暴露同一基准问题；连同 `cron-stage-marker-req-20261204-001` SC-08、`cron-two-step-order-req-20261209-001` SC-2S-01 的同族失败，建议统一改为受理/起止时刻取时钟读数口径后另行登记收口（证据见 design.md「根因分析」「风险与边界」）。
