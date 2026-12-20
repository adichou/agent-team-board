# 用例 — BUG-20261220-007 定时任务覆盖率段规格冲突

> 处置方向已由人工定稿为**方案 A：收窄 014 实现**（2026-12-20 第 1 轮挂起答复，README「人工定稿记录」），边界组合「声明 ts 且声明 typescript 依赖」确认按 SC-14 同口径、随开发自测（README SCEN-05 / UC-01）。本文件按定稿方案 A 登记：EXPECT-01 为本单新行为的红灯用例；EXPECT-02 ～ EXPECT-04 为护栏，由 014 与 BUG-20261219-016 的既有已确认用例守护，本单不重复登记。

## 用例统计

- 总用例数：1（本单新登记的用例，方案 A 实现后已转绿）；EXPECT-02 / EXPECT-03 / EXPECT-04 三项豁免专用用例（护栏，见各组说明）。SCEN-05（交叉组合边界）处置为 UC-01，随开发自测、不登记用例。
- 各预期行为分布：
  - EXPECT-01 无声明的多栈项目覆盖率段恢复逐栈执行：SC-01（1 例，绿灯）。
  - EXPECT-02 显式声明 ts 的项目行为不变：豁免专用用例（014 SC-14 守护）。
  - EXPECT-03 显式声明 js 的项目行为不变：豁免专用用例（014 SC-13 守护）。
  - EXPECT-04 lint 去重与既有断言不受影响：豁免专用用例（BUG-20261219-016 SC-LN-01 / SC-LN-02 守护）。
- 涉及测试文件与方法：`scripts/tests/ui/tasks/cron-coverage-multistack-bug-20261220-007.test.mjs` 的 `testUndeclaredMultiStackCoverageRunsJsStackOnce`（浏览器黑盒：真实页面 + 生产前后端，npm / node 在命令边界经 litenvi 命令替身打桩，时钟冻结）。
- 分区与入口记录（分析侧口径）：用例放 `scripts/tests/ui/` 分区（`ui/tasks/`，与既有定时任务页面用例同区）；入口为 `atb serve` 启动 + 浏览器导航 `127.0.0.1:{port}/`（`i_openBoard` 装配，`scripts/tests/lib/lite-board.mjs`），页面操作路径「任务 → 定时任务页签 → 立即运行」；helper 链 = `i_openBoard`（内含 seed / goto / 首轮轮询）→ `i_runPollCycle`，命令替身经 `litenvi-node/lite-cmd-mgr.mjs` 的 `t_defineUserCommand`，时钟经 `litenvi-node/lite-timer.mjs`。替身没有逐例卸载接口，按既有口径单独成文件。
- 本轮执行命令（条目工作区根目录）：
  - 用例：`node --test scripts/tests/ui/tasks/cron-coverage-multistack-bug-20261220-007.test.mjs`
  - 受影响既有用例回归：`node --test scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs`、`node --test scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs`
  - lint：`npm run lint`（当前 0 错误 0 警告）
- 当前红绿结果（分析轮实测，2026-12-20，工作区提交 016795da5b 之后）：新用例红灯，失败点为预期 2「无声明多栈项目覆盖率段应逐栈执行、JS 栈命令恰发起一次」（0 !== 1，ERR_ASSERTION，有效断言红灯）；同轮 `npm run lint` 全仓 0 错误 0 警告；既有 SC-LN-01 通过、SC-LN-02 红灯（014 越界现场，与本单红灯同源）、014 SC-13 / SC-14 未单跑（其文件在 dev 全量测试中为绿灯，见 fulltest-2026-12-20T05-48-47-813Z.log 仅 SC-LN-02 与一个无关界面时序用例失败）。
- 开发轮红绿结果（2026-12-20，方案 A 实现后单跑，条目工作区）：SC-01 通过（1/1，绿灯，断言未改）；SC-LN-01 / SC-LN-02 通过（2/2，SC-LN-02 断言未改恢复绿灯）；014 SC-13 / SC-14 通过（2/2）；`npm run lint` 全仓 0 错误 0 警告。SCEN-05 交叉组合（声明 ts 且声明 typescript 依赖）经临时自测用例验证：声明优先、node 调用 0 次（一个都不跑）、npm run lint 恰一次、失败收尾摘要含「覆盖率测试未运行」与 tsx、不自动提 Bug，自测后临时文件已删除、未登记用例（UC-01 口径）。

### 用例影响（既有用例核对清单）

按被改动入口反查（步骤四 + v2 反查口径）：被改位置是 `scripts/lib/cron-tasks.mjs` 覆盖率段的规划编排（nodeStacks 循环），消费它的测试文件全量检索 `f_executeRun` 的调用痕迹（`立即运行`、`runs.json`、`stages`、`coverageRun` 断言）核对如下：

| 测试文件 | 用例 | 是否受影响 | 说明 |
| --- | --- | --- | --- |
| scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs | SC-LN-02（testMultiStackLintDedupedToSingleNpmRun） | 受影响（已被 014 打破，本单修复对象） | 方案 A（已定稿采纳）下断言不改、随实现转绿 |
| scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs | SC-LN-01（testCronLintRunsViaNpmRun） | 不受影响 | 单栈（识别只命中 js）项目不经多栈规划分支，方案 A 修复前后行为一致；实测通过 |
| scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs | SC-13 / SC-14（014 登记） | 不受影响（护栏） | 方案 A 的收窄以保住这两条为目标；dev 全量测试当前绿灯，修复后须保持 |
| scripts/tests/ui/tasks/ 其余 cron-*.test.mjs（约 40 个） | 各文件定时任务用例 | 不受影响 | 假项目清单均无 atb 声明且不声明 typescript 依赖（或声明 tsx），识别为单 js 栈，不经多栈 unavailable 分支；检索未发现其他断言多栈覆盖率的文件 |
| scripts/tests/ui/tasks/cron-coverage-*、cron-duration-* 等覆盖率采集类 | 覆盖率表解析、基线比较用例 | 不受影响 | 单栈装配；覆盖率解析逻辑（f_parseBranchCoverage 等）本单不动 |

## 场景登记

- SCEN-01 无 atb 声明、清单声明 typescript 依赖（自动识别 js + ts）、TS 栈缺 tsx 的项目跑定时覆盖率：JS 栈命令发起一次后按「覆盖率测试未运行」失败收尾——014 前的既有行为，被 cf4122ebb9 打破，由本单红灯用例验收（对应：EXPECT-01 SC-01）。
- SCEN-02 显式声明 ts、TS 栈缺 tsx 的项目跑定时覆盖率：一个都不跑、如实失败（对应：EXPECT-02）——护栏由 014 登记的 SC-14 用例守护。
- SCEN-03 显式声明 js（即使声明 typescript 依赖）的项目跑定时覆盖率：只按 JS 栈跑一次、整体成功（对应：EXPECT-03）——护栏由 014 登记的 SC-13 用例守护。
- SCEN-04 多栈命中同一 lint 脚本：去重后 npm run lint 恰一次（对应：EXPECT-04）——护栏由 BUG-20261219-016 登记的 SC-LN-01 / SC-LN-02 用例守护。
- SCEN-05 显式声明 ts 且清单同时声明 typescript 依赖（js + ts 两栈、TS 栈缺 tsx）：声明优先、一个都不跑——人工第 1 轮答复 q2 确认按 SC-14 同口径，随开发自测（处置：UC-01）。

## 未覆盖范围

- UC-01 显式声明 ts 且同时声明 typescript 依赖的交叉组合：实现收窄按声明优先分支天然覆盖该组合（与 SC-14 同口径），随开发自测、不单独立单，本单不登记用例（结论：不做——人工第 1 轮答复 q2 确认随开发自测，不单独立单）。
- UC-02 清单声明 tsx 的多栈项目：两栈都能拼出命令、逐栈执行，方案 A 修复前后行为一致（不经历 unavailable 分支），无可断言的新行为（结论：不做——修复前后行为一致，不另设用例）。
- UC-03 Swift 项目：走 `f_executeSwiftRun` 独立通路，不经过本单改动的 nodeStacks 覆盖率段（结论：不做——不在本单影响面内）。

## 具体用例

### EXPECT-01 无声明的多栈项目覆盖率段恢复逐栈执行，JS 栈命令照常发起一次

预期行为全文：没有 atb 声明、清单声明 typescript 依赖而被自动识别为 js + ts 两栈的项目（TS 栈缺 tsx、任务设置未配 TypeScript 测试命令），定时任务覆盖率段维持 014 合回前的逐栈行为——JS 栈的覆盖率命令照常发起并执行恰好一次；随后 TS 栈构成不出命令，仍按既有口径失败收尾（摘要「覆盖率测试未运行：缺少 tsx 加载器…」、测试段记未执行、不自动提 Bug）；静态检查段不受影响（npm run lint 去重恰一次、记通过）。

#### 正常流程

##### SC-01 无声明的多栈项目 JS 栈覆盖率命令照常发起一次

- 对应预期行为：EXPECT-01（场景登记 SCEN-01）。
- 前置数据：一条启用的定时任务；`/mock/project/package.json` 带 `lint: "eslint . --max-warnings 0"` 与 `test:coverage` 脚本、devDependencies 声明 `typescript: ^5.0.0`、无 atb 字段、未声明 tsx（测试数据按真实形状：脚本行带旗标，与本体仓库一致；刻意不注册 eslint / tsx 替身，模拟两者都不在 PATH 的真实环境）。
- 真实入口操作：浏览器「任务 → 定时任务」页签，任务行点「立即运行」，等运行落终态。
- 明确预期：命令账本里 `npm run lint` 恰一次、无直启 eslint；node 调用恰一次（红灯断言：现状为 0 次）；静态检查段记 passed；运行整体 failed、摘要含「覆盖率测试未运行」与 tsx；bugIds 为空。
- 独立观测：litenvi 命令账本 `calls` + `runtime/cron/runs.json` 运行账本（stages / summary / bugIds），两处互相印证。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-coverage-multistack-bug-20261220-007.test.mjs",
  "method": "testUndeclaredMultiStackCoverageRunsJsStackOnce"
}
```

#### 异常流程

异常口径已并入 SC-01 的失败收尾断言（TS 栈缺 tsx 的「覆盖率测试未运行」失败即本场景的异常路径，与 014 前口径一致），不另设用例。

### EXPECT-02 显式声明 ts 的项目行为不变（护栏）

豁免专用用例：014 已登记并以 `scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs` 的 SC-14（`testCronExplicitTsRunsTsStack`）守护——声明 ts 且缺 tsx 时一个栈都不跑、摘要点名 tsx、不自动提 Bug；本单方案 A 的收窄以保持它绿灯为约束，无新行为可断言，不重复登记。人工第 1 轮确认的交叉组合边界（声明 ts 且同时声明 typescript 依赖，场景登记 SCEN-05）同按 SC-14 口径随开发自测，处置为 UC-01，本单不登记用例。

### EXPECT-03 显式声明 js 的项目行为不变（护栏）

豁免专用用例：014 已登记并以同文件 SC-13（`testCronExplicitJsRunsJsStackOnly`）守护——声明 js（即使清单声明 typescript 依赖）只按 JS 栈跑一次、运行整体成功；无新行为可断言，不重复登记。

### EXPECT-04 lint 去重与既有断言不受影响（护栏）

豁免专用用例：BUG-20261219-016 已登记并以 `scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs` 的 SC-LN-01 / SC-LN-02 守护——静态检查段经 npm run lint 执行、多栈命中同一脚本去重恰一次；方案 A 修复后 SC-LN-02 断言原样保持并通过（它同时是本单修复的回归验证），无新行为可断言，不重复登记。
