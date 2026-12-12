# 测试用例 — BUG-20261212-007 AI 分析 / AI 开发页签不再显示「定时测试运行中」横幅

本文是本单的用例清单：先统计，再按预期行为分组。每条用例写清准备什么数据、从哪里操作、期待什么结果，以及对应的测试文件与方法。规格编号与文字与 [README.md](./README.md) 的「规格清单」一致。怎么运行、当前红绿情况见文末「运行命令与当前结果」。

## 用例统计

- 本单新登记用例：**7 条**，全部是真实页面的行为用例（真实前后端 + 共享浏览器）。红绿状态随轮次变化：登记轮（2026-12-12）7 例全为断言红灯（`AssertionError`，功能未实现，预期如此；没有超时或加载错误）；开发轮实现已在停放工作区完成，实测 6 过 1 败（run-20261213-981），唯一失败的 SC-07 是用例自身完成点断言写错（等了实际不存在的 toast 提示，经开发轮 `atb return-analysis` 交回分析）；返工轮（2026-12-13）把 SC-07 完成点改到面板失败提示后，**7 例在工作区全部通过**（只改了用例，没改实现）。
- 分组：
  - EXPECT-01 运行期间显示等待横幅与终止入口：3 条（SC-01 至 SC-03）。
  - EXPECT-02 横幅随轻量刷新自动更新、不留过期：2 条（SC-04、SC-05）。
  - EXPECT-03 横幅上的「终止测试」可用：1 条（SC-06）。
  - EXPECT-04 当前轮接口读取失败时横幅保留、恢复后更新：1 条（SC-07）。
- 涉及文件：`scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs`（7 个具名回调）。
- 既有用例：本单**不修订**任何既有用例的断言或预期。

### 用例影响（既有用例）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-07 当前轮接口读取失败期间横幅保留并在恢复后更新（本单用例，返工修订） | `scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs` · `testBannerSurvivesCurrentApiFailureThenRecovers` | EXPECT-04：把「按既有方式提示错误」落定到实际既有行为——面板内 warn notice 失败提示（含失败原因，不经 toast），同 REQ-20261201-012 SC-38 口径 | 输入与其余预期不变；仅「失败确已发生」完成点由等 `#toast` 出现注入文案改为等面板失败 notice 出现；不是放宽断言，是修正等错位置的完成点 | 修改（2026-12-13 返工：run-20261213-981 探针实测 toast=false、面板 notice=true、横幅恰好 1 条完好——原断言等的是一个不会出现的提示） | `node --test scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs`（修订后 7 例全绿，本轮实测） |
| SC-TP-01 定时测试运行期间 AI 面板的提示（REQ-20261030-001） | `scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_TP_01_定时测试运行期间AI面板的提示` | EXPECT-01 至 EXPECT-03：恢复原行为 | 输入、预期、副作用都不变；失败原因是运行期间 AI 页签没有横幅 | 保留不改；修复后应恢复通过（本轮已实测通过） | `node --test --test-name-pattern="SC-TP-01" scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs`（登记时红灯：5 秒等不到「定时测试运行中」；本轮绿灯） |
| SC-06 停留在 AI 开发页签时按 2 秒节拍刷新当前轮与待人工确认、SC-07 停留在 AI 分析页签时按 2 秒节拍刷新（BUG-20261212-006） | `scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs` · `testStayingOnDevelopTabRefreshesEveryBeat`、`testStayingOnRefineTabRefreshesEveryBeat` | 回归边界：横幅恢复后，停在 AI 页签仍不得请求定时任务接口（人工 q3 不修订） | 不变 | 保留不改；本单修复不得让它们变红 | `node --test scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs` |
| 其余 `/api/batch/current`、`/api/refine/current` 的消费方用例（AI 开发 / AI 分析面板） | `scripts/tests/ui/tasks/` 下相关文件 | EXPECT-01：两个接口响应新增 `cronRun` 字段 | 新增字段不影响既有字段的读取；预期不变 | 保留不改 | 本轮未逐个执行；开发收口时跑这两个面板的关联用例 |

### 入口与装配

- 分区：`scripts/tests/ui/tasks/`（UI 分区）。启动命令是 `atb serve`，经 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` 启动并导航到 `127.0.0.1:{port}/?project=…`。helper 链：仅 `i_openBoard`。
- 时间边界：页面用真实时钟（停在任务模块时每 2 秒一拍轻量刷新，等待上限 5 秒）；服务端定时任务到点检查的时钟经 `node:module` register hook 落在 `litenvi-node/lite-timer.mjs`，用例冻结在 2026-11-25 10:00:30 后推进 61 秒到触发分钟；到期节奏经环境变量 `ATB_CRON_TICK_MS=100` 加速（文件级 `after` 恢复原值）。与 `cron-run-trigger-req-20261030-001` 同型装配。
- 命令边界：npm 用户命令替身（`mgr.t_defineUserCommand`）——lint 段即时通过，test:coverage 段写出一行 TAP 后挂起不退出，用例释放闸门让它成功结束（`t.after` 兜底释放）。
- 观察面：运行账本 `runtime/cron/runs.json`（独立事实源，只读）、请求账本 `f.requests`（只读）、页面可见控件。
- 故障注入：`f.environment.http.injectFault`（响应层，`/api/refine/current` 返回 500），用例内撤销。
- 等待口径：等待一律取「是否等到」的布尔值（`waitFor` / `expect.poll` 后转布尔），由用例内 `assert` 判定，红灯是 `ERR_ASSERTION` 而不是超时。

## 具体用例

### EXPECT-01 定时测试运行期间，AI 分析 / AI 开发页签显示等待横幅与终止入口

#### 正常流程

##### SC-01 运行中进入 AI 分析页签时显示定时测试等待提示

- 前置：一条定时测试正在运行（运行账本最新一轮状态为 `running`）；页面停在需求模块。
- 操作：点顶栏「任务」，再点「AI 分析」页签。
- 预期结果：面板顶部出现琥珀色横幅，写明任务名与「等待定时测试结束」；横幅上有可见的「终止测试」按钮；停留期间 `GET /api/cron-tasks` 请求数与进入前相等；`/api/refine/current` 的响应里 `cronRun.status` 为 `running`、`cronRun.taskName` 为运行中的任务名。
- 判定：横幅可见且含上述文字；`#cronAbortTest` 可见；定时任务接口请求数前后相等；接口响应的 `cronRun` 字段如上。
- 独立观测：运行账本 `running`、页面横幅、请求账本、接口响应。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs` · `testRefineTabShowsBannerWhileCronRunning`。
- 当前结果：红灯（5 秒等不到横幅）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs",
  "method": "testRefineTabShowsBannerWhileCronRunning"
}
```

##### SC-02 运行中进入 AI 开发页签时显示定时测试等待提示

- 前置：同 SC-01（定时测试运行中，页面停在需求模块）。
- 操作：点顶栏「任务」，再点「AI 开发」页签。
- 预期结果：横幅出现并写明「等待定时测试结束」；「终止测试」按钮可见；停留期间 `GET /api/cron-tasks` 请求数与进入前相等；`/api/batch/current` 的响应里 `cronRun.status` 为 `running`、`cronRun.taskName` 为运行中的任务名。
- 判定：横幅可见且含上述文字；`#cronAbortTest` 可见；定时任务接口请求数前后相等；接口响应的 `cronRun` 字段如上。
- 独立观测：同 SC-01。
- 实际文件/方法：同文件 · `testDevelopTabShowsBannerWhileCronRunning`。
- 当前结果：红灯（5 秒等不到横幅）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs",
  "method": "testDevelopTabShowsBannerWhileCronRunning"
}
```

##### SC-03 停留在 AI 分析页签期间定时测试开始时横幅自动出现

- 前置：没有定时测试在运行；用户已停在「AI 分析」页签，面板没有横幅。
- 操作 / 系统触发：用户不做任何操作，定时任务到点开始运行。
- 预期结果：不做任何操作，横幅随页签的轻量刷新自动出现，写明任务名。
- 判定：先断言基线（无运行、无横幅）；账本出现运行后，5 秒内横幅可见且含任务名。
- 独立观测：运行账本从空到出现运行、页面横幅。
- 实际文件/方法：同文件 · `testBannerAppearsWhenCronStartsWhileStaying`。
- 当前结果：红灯（运行已开始，5 秒等不到横幅）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs",
  "method": "testBannerAppearsWhenCronStartsWhileStaying"
}
```

### EXPECT-02 横幅随轻量刷新自动更新：运行结束后消失，不留过期的「运行中」

#### 正常流程

##### SC-04 停留在 AI 分析页签期间定时测试结束后横幅自动消失

- 前置：定时测试运行中，用户停在「AI 分析」页签并已看到横幅。
- 操作 / 系统触发：用户不切页签，定时测试跑完。
- 预期结果：账本该轮记为 `ok`；横幅随轻量刷新移除，「终止测试」入口消失；全程 `GET /api/cron-tasks` 请求数不变。
- 判定：账本状态 `ok`；横幅节点 5 秒内从页面移除；`#cronAbortTest` 数量为 0；定时任务接口请求数前后相等。
- 独立观测：运行账本 `ok`、页面横幅节点、请求账本。
- 实际文件/方法：同文件 · `testBannerClearsWhenCronEndsWhileStaying`。
- 当前结果：红灯（红在前提断言：运行期间 AI 页签没有横幅；SC-01 修好后才验证「结束后消失」）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs",
  "method": "testBannerClearsWhenCronEndsWhileStaying"
}
```

##### SC-05 从定时任务页签切到 AI 开发页签后运行结束横幅会消失

- 前置：定时测试运行中；用户先停在「定时任务」页签并看到「运行中」。
- 操作：点「AI 开发」页签，之后不再切页签；定时测试跑完。
- 预期结果：切到 AI 开发页签时横幅显示（此时确实在运行）；运行结束后横幅随轻量刷新移除、「终止测试」入口消失，不留下过期的「运行中」；离开「定时任务」页签后 `GET /api/cron-tasks` 请求数不再增加。
- 判定：账本状态 `ok`；横幅节点 5 秒内从页面移除；`#cronAbortTest` 数量为 0；定时任务接口请求数与切到 AI 开发页签后相等。
- 独立观测：运行账本 `ok`、页面横幅节点、请求账本。
- 实际文件/方法：同文件 · `testStaleBannerFromCronTabClearsAfterRunEnds`。
- 当前结果：红灯（实测复现过期横幅：前提「切到 AI 开发有横幅」成立，运行结束后 5 秒内横幅仍在）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs",
  "method": "testStaleBannerFromCronTabClearsAfterRunEnds"
}
```

### EXPECT-03 横幅上的「终止测试」可用：二次确认后终止本次运行

#### 正常流程

##### SC-06 在 AI 分析页签横幅终止测试后横幅消失

- 前置：定时测试运行中，用户停在「AI 分析」页签并已看到横幅。
- 操作：点横幅上的「终止测试」，在确认对话框点「终止」。
- 预期结果：弹出二次确认；确认后账本该轮记为 `aborted` 并留「已人工终止」标注；横幅移除，「终止测试」入口消失。
- 判定：对话框可见；账本状态 `aborted` 且含「已人工终止」；横幅节点 5 秒内移除；`#cronAbortTest` 数量为 0。
- 独立观测：运行账本、页面横幅节点。
- 实际文件/方法：同文件 · `testAbortFromBannerClearsIt`。
- 当前结果：红灯（红在前提断言：运行期间 AI 页签没有横幅）。取消不终止由既有用例 SC-TP-01 覆盖。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs",
  "method": "testAbortFromBannerClearsIt"
}
```

### EXPECT-04 当前轮接口读取失败时横幅保留上一次内容，恢复后自动更新

#### 异常流程

##### SC-07 当前轮接口读取失败期间横幅保留并在恢复后更新

- 前置：定时测试运行中，用户停在「AI 分析」页签并已看到横幅。
- 操作 / 系统触发：`/api/refine/current` 读取失败（返回 500）若干拍；随后接口恢复，定时测试跑完。
- 预期结果：读取失败期间面板内按既有方式显示失败提示（warn notice，含失败原因，不经 toast——同 REQ-20261201-012 SC-38 的读取失败口径，BUG-20261212-006 注释亦明言读取失败不弹 toast），横幅保留上一次的内容（恰好一条，仍写明等待），不消失也不重复；接口恢复且运行结束后横幅移除，「终止测试」入口消失。
- 判定：面板失败 notice（含注入原因）出现后，横幅数量为 1 且含「等待定时测试结束」；账本状态 `ok` 后横幅节点 5 秒内移除；`#cronAbortTest` 数量为 0。
- 独立观测：面板内失败 notice（`#runsView .notice.warn`）、横幅节点、运行账本。
- 实际文件/方法：同文件 · `testBannerSurvivesCurrentApiFailureThenRecovers`。
- 当前结果：通过（2026-12-13 返工修订完成点后实测）。历史：登记轮与开发轮此例红灯，红点都在「失败确已发生」完成点等 `#toast` 出现注入文案——而既有行为是在面板内以 notice 提示（探针实测 toast=false、面板 notice=true，证据 `runtime/dispatch/runs/run-20261213-981/evidence-sc07-probe.md`），属于用例写错完成点，不是功能缺陷；修订只把等待位置改到面板失败 notice，其余断言（横幅恰好 1 条、仍写明等待、恢复后移除）原样保留并已全绿。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs",
  "method": "testBannerSurvivesCurrentApiFailureThenRecovers"
}
```

## 未覆盖范围

- **浏览器刷新后直接落在任务模块**：与「从需求模块进入 AI 页签」走同一条取数路径，未单写用例。
- **AI 开发页签的接口读取失败**（`/api/batch/current` 返回 500）：与 SC-07 同形，SC-07 只覆盖 AI 分析页签。
- **横幅就地更新不打断输入草稿与焦点**：由 BUG-20261204-005 的既有用例（SC-DISPATCH-17）覆盖，本单要求沿用该做法，未重复登记。
- **英文界面下的横幅文案**：本单不改文案，不涉及 i18n，未写用例。
- **顶栏「全局」面板开着时的横幅**：全局面板开着时轻量刷新本来就会取定时任务数据，现状不受影响，未写用例。

## 运行命令与当前结果

在本单工作区根目录执行：

```bash
# 本单新登记用例（7 例；登记轮全红，返工修订 SC-07 完成点后全绿）
node --test scripts/tests/ui/tasks/cron-ai-banner-bug-20261212-007.test.mjs

# 修复后应恢复通过的既有用例
node --test --test-name-pattern="SC-TP-01" scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs

# 回归边界：停在 AI 页签不请求定时任务接口（人工 q3 不修订）
node --test scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs

# 静态检查（项目真实配置，0 错误 0 警告）
npm run lint
```

各轮实际结果（工作区分支 `atb/BUG-20261212-007`）：

- 登记轮（2026-12-12，分析阶段）：新登记 7 例 0 过 7 败，全部 `AssertionError`（功能未实现，预期红灯）；`npm run lint` 通过（0 错误 0 警告）；`panel-light-refresh-bug-20261212-006.test.mjs` 当轮未执行。
- 开发轮验证（2026-12-13，run-20261213-981）：实现已在停放工作区完成，本单 7 例 6 过 1 败——唯一失败 SC-07，红在「失败确已发生」完成点等了 `#toast`（既有行为是面板 notice 提示，不经 toast；探针实测 toast=false、面板 notice=true、横幅恰好 1 条完好，证据 `agent-team-board/runtime/dispatch/runs/run-20261213-981/evidence-sc07-probe.md`）；SC-TP-01 通过；`npm run lint` 0 错误 0 警告。开发轮据此把用例修订交回分析。
- 返工轮（2026-12-13，本轮）：修订 SC-07 完成点断言后重跑——本单 7 例 **7 过 0 败**；`npm run lint` 通过（0 错误 0 警告，exit 0）；`panel-light-refresh-bug-20261212-006.test.mjs` 3 过 0 败（回归边界保持）；SC-TP-01 通过（横幅已恢复）。本轮只改了用例与文档，未改业务源码。

行为清单（已在停放工作区实现——提交 `5ca5a413`：`/api/batch/current` 与 `/api/refine/current` 响应顶层新增 `cronRun` 字段、复用 `scripts/lib/cron-tasks.mjs` 的运行视图、横幅改读 `state.batchCronRun`；随开发阶段合回 dev。以下保留登记轮行为清单供逐项核对）：

1. `/api/batch/current` 与 `/api/refine/current` 的响应新增 `cronRun` 字段（含「没有当前轮」的精简响应），没有运行时为 `null`（SC-01、SC-02）。
2. AI 分析 / AI 开发页签的横幅改从这两个接口的 `cronRun` 取数，随进入时的取数与停留期间的轻量刷新更新：运行中显示、结束后消失、不留过期横幅（SC-01 至 SC-05）。
3. 横幅上的「终止测试」在 AI 页签可用（SC-06）。
4. 当前轮接口读取失败时横幅保留上一次内容，恢复后自动更正（SC-07）。
5. 以上都不得让停在 AI 页签时新增 `/api/cron-tasks` 请求（BUG-20261212-006 的 SC-06 / SC-07 保持通过）。
