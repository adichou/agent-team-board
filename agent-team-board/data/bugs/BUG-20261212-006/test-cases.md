# 测试用例 — BUG-20261212-006 分层加载合并后定时任务页签数据不刷新

本文是本单的用例清单：先统计，再按预期行为分组。每条用例写清准备什么数据、从哪里操作、期待什么结果，以及对应的测试文件与方法。怎么运行、当前红绿情况见文末「运行命令与当前结果」。

## 用例统计

- 本单新登记用例：**10 条**，全部是真实页面的行为用例（真实前后端 + 共享浏览器），分析阶段全部为**断言红灯**（功能未实现，预期如此）。
- 分组：
  - EXPECT-01 进入「定时任务」页签即加载任务数据：3 条（SC-01、SC-02、SC-03；SC-03 同时验证 EXPECT-03 的中文文案）。
  - EXPECT-02 停留期间当前页签（或开着的全局面板）每 2 秒轻量刷新：5 条（SC-04 至 SC-08）。
  - EXPECT-03 读取失败提示文案中英文同步：1 条（SC-10；中文并入 SC-03）。
  - EXPECT-04 浏览器刷新后回到「定时任务」页签：1 条（SC-09）。
- 涉及文件：`scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs`（7 个具名回调）、`scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs`（3 个具名回调）。
- 既有用例：本单**不修订**任何既有用例的断言或预期。人工选定「口径 A 轻量刷新」后，依赖「停留期间自动更新」的既有用例预期原样保留，修复后应恢复通过。下表逐项列出。

### 用例影响（既有用例）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-08、SC-09（定时测试阶段进度） | `scripts/tests/ui/tasks/cron-stage-marker-req-20261204-001.test.mjs` · `testSilentNpmStartsTestStageOnProcessBoundary`、`testMarkerlessDurationsFromProcessWindows` | EXPECT-01：页签进入即取数 | 输入、预期、副作用都不变；失败原因是进入页签取不到数据 | 保留不改；修复后应恢复通过 | `node --test scripts/tests/ui/tasks/cron-stage-marker-req-20261204-001.test.mjs`（上一轮单跑 0 过 2 败，均在等任务行超时） |
| 其余 3 个 cron 文件 | `cron-run-now-req-20261130-004`、`cron-stage-run-req-20261204-001`、`cron-two-step-order-req-20261209-001` | EXPECT-01 / EXPECT-02 | 不变 | 保留不改 | 本轮未单跑；dev 全量结果见 README 问题现象 |
| SC-40 至 SC-43（运行记录与待人工确认） | `scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · 4 例 | EXPECT-02：AI 开发页签停留期间轻量刷新 | 不变。这些用例在页面打开后才由模拟 Agent 领取 / 上报，依赖页面定时刷新看到运行面板、「记录」二级页签与确认卡 | 保留不改（人工选口径 A，既有自动更新预期原样保留）；修复后应恢复通过 | `node --test --test-name-pattern="SC-40" scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs`（本轮单跑 0 过 1 败：30 秒等不到「记录」二级页签，`locator.click` 超时） |
| REQ-20261211-009 的「离开需求模块停止主刷新」用例 | `scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs` · `testLeavingRequirementsStopsMainRefreshChain` 等 | 回归边界：轻量刷新不得恢复主刷新链 | 不变（该文件只断言主刷新链三类请求零增量，不断言任务页签数据不刷新） | 保留不改 | 本轮未执行 |

### 入口与装配

- 分区：`scripts/tests/ui/tasks/`（UI 分区）。启动命令是 `atb serve`，经 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` 启动并导航到 `127.0.0.1:{port}/?project=…`。
- 时间边界：`pageClock: true`（页面加载前安装并暂停页面时钟，`i_openBoard` 代推首拍）。SC-01 至 SC-09 不推进时钟——时钟不走，没有任何 2 秒节拍可借，能证明数据是「进入页签」这个动作取的；SC-04 至 SC-08 由用例按 2 秒一拍推进 3 拍，观察每拍的请求。SC-10 用真实时钟（切英文后的重翻译依赖 0 毫秒定时器，暂停时钟下不触发）。
- 数据种子：装配期 `seed` 回调写入 `runtime/cron/tasks.json`（一条启用的定时任务，cron 取极少命中的时刻）。
- 故障注入：`f.environment.http.injectFault`（响应层，定时任务接口返回 500），用例内撤销。
- 观察面：`f.requests()` 请求账本（只读）与页面可见控件。
- 失败形态：等待一律取「是否等到」的布尔值，由用例内 `assert` 判定，红灯是 `ERR_ASSERTION`，不是超时。

## 具体用例

### EXPECT-01 进入「定时任务」页签即加载任务数据

#### 正常流程

##### SC-01 在任务模块内切到「定时任务」页签，任务行立即出现，主刷新链保持暂停

- 对应预期行为：SC-01。
- 前置数据：`runtime/cron/tasks.json` 里一条启用的定时任务「夜间全量测试」；页面停在需求模块。
- 真实入口操作：点顶栏「任务」（`button.view-tab[data-view="runs"]`），再点「定时任务」页签（`#runsView [data-bmode="cron"]`）；全程不推进页面时钟。
- 明确预期：任务行可见；`GET /api/cron-tasks` 请求数至少 1；`/api/board`、`/api/holds`、`/api/commit/item-status` 的请求数与进入前相等。
- 独立观测：页面任务行、请求账本。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs` · `testSwitchingToCronTabLoadsTasks`。
- 当前结果：红灯（任务行没出现）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs",
  "method": "testSwitchingToCronTabLoadsTasks"
}
```

##### SC-02 离开任务模块再回来（页签停在「定时任务」）时重新加载任务数据

- 对应预期行为：SC-02。
- 前置数据：同 SC-01；先进入定时任务页签并等到任务行。
- 真实入口操作：点顶栏「需求」离开，再点「任务」回来；不推进页面时钟。
- 明确预期：任务行可见；`GET /api/cron-tasks` 请求数比离开前多；三类主刷新请求计数与离开任务模块前（停在需求模块时的基线）相等。
- 独立观测：页面任务行、请求账本。
- 实际文件/方法：同文件 · `testReturningToRunsReloadsCronTab`。
- 当前结果：红灯。说明：现状下它红在前提断言（首次进入就看不到任务行，即 SC-01 的问题）；「离开再回来」这条通道在现状代码里同样不取数（`setView('runs')` → `refreshBatch` 在定时任务模式直接返回），SC-01 修好后它才真正验证自己的预期。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs",
  "method": "testReturningToRunsReloadsCronTab"
}
```

#### 异常流程

##### SC-03 进入页签时读取失败有提示，故障解除后重新进入可恢复

- 对应预期行为：SC-03（并验证 EXPECT-03 的中文文案）。
- 前置数据：同 SC-01 的定时任务；故障注入 `GET /api/cron-tasks` 返回 500，原因文字「定时任务暂时不可用（注入）」。
- 真实入口操作：进入任务模块并切到「定时任务」页签；随后撤销故障，切到「AI 开发」页签再切回「定时任务」。
- 明确预期：失败提示可见，文字含「定时任务读取失败」、注入的原因与「重新进入页签后重试」，不含「随轮询自动重试」；恢复后任务行可见、失败提示消失。
- 独立观测：面板内的警告提示条、任务行。
- 实际文件/方法：同文件 · `testCronTabLoadFailureThenRecover`。
- 当前结果：红灯（一直停在加载中，没有失败提示）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs",
  "method": "testCronTabLoadFailureThenRecover"
}
```

### EXPECT-02 停留期间当前页签（或开着的全局面板）每 2 秒轻量刷新，主刷新链照旧暂停

#### 正常流程

##### SC-04 停留在定时任务页签时按 2 秒节拍轻量刷新

- 对应预期行为：SC-04。
- 前置数据：同 SC-01 的定时任务；已进入定时任务页签，在途请求落定。
- 真实入口操作：不做任何操作，页面时钟推进 3 个 2 秒节拍。
- 明确预期：`GET /api/cron-tasks` 请求数比推进前多至少 2；三类主刷新请求计数不变。
- 独立观测：请求账本。
- 实际文件/方法：同文件 · `testStayingOnCronTabRefreshesEveryBeat`。
- 当前结果：红灯（推进前后定时任务请求数都是 0）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs",
  "method": "testStayingOnCronTabRefreshesEveryBeat"
}
```

##### SC-05 停留期间读取失败与恢复都自动反映到页面

- 对应预期行为：SC-05。
- 前置数据：同 SC-01；已在定时任务页签看到任务行。
- 真实入口操作：全程不切页签。注入 `GET /api/cron-tasks` 返回 500，推进 3 拍；撤销故障，再推进 3 拍。
- 明确预期：故障期间失败提示可见且含注入的原因；撤销故障后任务行可见、失败提示消失。
- 独立观测：面板内的警告提示条、任务行。
- 实际文件/方法：同文件 · `testStayingOnCronTabReflectsFailureAndRecovery`。
- 当前结果：红灯（红在前提断言：首次进入看不到任务行；SC-01 修好后它才验证「停留期间自动反映」）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs",
  "method": "testStayingOnCronTabReflectsFailureAndRecovery"
}
```

##### SC-06 停留在 AI 开发页签时按 2 秒节拍刷新当前轮与待人工确认

- 对应预期行为：SC-06。
- 前置数据：默认看板（无条目）；已进入任务模块并切到「AI 开发」页签（`#runsView [data-bmode="develop"]`）。
- 真实入口操作：不做任何操作，页面时钟推进 3 个 2 秒节拍。
- 明确预期：`/api/batch/current` 与 `/api/confirms` 请求数各比推进前多至少 2；`/api/cron-tasks` 计数不变；三类主刷新请求计数不变。
- 独立观测：请求账本。
- 实际文件/方法：`scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs` · `testStayingOnDevelopTabRefreshesEveryBeat`。
- 当前结果：红灯（推进前后 `/api/batch/current` 都是 2 次：进入时的两次，停留期间零新增）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs",
  "method": "testStayingOnDevelopTabRefreshesEveryBeat"
}
```

##### SC-07 停留在 AI 分析页签时按 2 秒节拍刷新当前轮、候选与待人工确认

- 对应预期行为：SC-07。
- 前置数据：默认看板；已进入任务模块并切到「AI 分析」页签（`#runsView [data-bmode="refine"]`）。
- 真实入口操作：不做任何操作，页面时钟推进 3 个 2 秒节拍。
- 明确预期：`/api/refine/current`、`/api/refine/candidates` 与 `/api/confirms` 请求数各比推进前多至少 2；`/api/batch/current` 与 `/api/cron-tasks` 计数不变；三类主刷新请求计数不变。
- 独立观测：请求账本。
- 实际文件/方法：同文件 · `testStayingOnRefineTabRefreshesEveryBeat`。
- 当前结果：红灯（推进前后 `/api/refine/current` 都是 2 次）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs",
  "method": "testStayingOnRefineTabRefreshesEveryBeat"
}
```

##### SC-08 非需求模块下开着的全局面板按 2 秒节拍刷新

- 对应预期行为：SC-08。
- 前置数据：默认看板；点顶栏「发布」（`button.view-tab[data-view="build"]`）进入发布模块，再点顶栏「全局」（`#btnGlobal`）打开面板，等面板可见、在途请求落定。
- 真实入口操作：不做任何操作，页面时钟推进 3 个 2 秒节拍。
- 明确预期：`/api/batch/global` 与 `/api/cron/global` 请求数各比推进前多至少 2；三类主刷新请求计数不变。
- 独立观测：请求账本。
- 实际文件/方法：同文件 · `testGlobalPanelRefreshesEveryBeatOutsideRequirements`。
- 当前结果：红灯（推进前后 `/api/batch/global` 都是 1 次：打开时的那一次）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs",
  "method": "testGlobalPanelRefreshesEveryBeatOutsideRequirements"
}
```

### EXPECT-03 读取失败的提示文案改为「重新进入页签后重试」，中英文同步

中文文案由 SC-03 验证（同一条提示条），本组只有英文用例。

#### 正常流程

##### SC-10 英文界面下读取失败提示同步显示英文

- 对应预期行为：SC-10。
- 前置数据：同 SC-01 的定时任务；故障注入 `GET /api/cron-tasks` 返回 500，原因用 ASCII 标记 `SERVICE_UNAVAILABLE_MARKER`（原因属服务端数据，原样显示，残留的汉字只可能是未翻译的界面文案）。
- 真实入口操作：进入任务模块并切到「定时任务」页签；点顶栏语言按钮 `#btnLang` 切到英文，等「定时任务」页签文字变成「Scheduled tests」。
- 明确预期：提示条文字含「Failed to load scheduled tasks: SERVICE_UNAVAILABLE_MARKER」与「re-enter the tab to retry」，不含汉字。
- 独立观测：面板内的警告提示条文字。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs` · `testCronLoadFailureNoticeIsEnglish`。
- 当前结果：红灯（红在前提断言：读取失败时还没有失败提示）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs",
  "method": "testCronLoadFailureNoticeIsEnglish"
}
```

### EXPECT-04 浏览器刷新后回到「定时任务」页签

#### 正常流程

##### SC-09 浏览器刷新后恢复到定时任务页签

- 对应预期行为：SC-09。
- 前置数据：同 SC-01 的定时任务。
- 真实入口操作：点顶栏「任务」，再点「定时任务」页签（这一步把浏览态写入快照）；等落定后刷新页面（`page.reload()`），等任务模块页签行出现。
- 明确预期：「定时任务」页签带选中态（class 含 `active`）；任务行可见。
- 独立观测：页签的选中态、页面任务行。
- 实际文件/方法：同文件 · `testReloadingOnCronTabRestoresIt`。
- 当前结果：红灯（红在自己的第一条断言：刷新后「定时任务」页签不是选中态，快照恢复落到默认页签）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs",
  "method": "testReloadingOnCronTabRestoresIt"
}
```

## 未覆盖范围

- **定时发布提醒在非需求模块的检测**：人工答复「不处理，单独登记」，不属于本单，未写用例。
- **AI 总结、AI 翻译页签与存量 Codex 深链面板的轻量刷新**：人工答复点名的范围是「定时任务、AI 开发与分析的当前轮与记录、待人工确认、全局面板」，没有逐项点名这三个；按「只刷新当前页签自己的数据」的同一原则，它们停留期间也应刷新（`/api/build/docs-summary/current`、`/api/build/docs-translate/current` 等）。本轮没有为它们写专用用例，是否纳入请人工在审核时确认；纳入则按 SC-06 同形补两条。
- **停留期间用户可见的内容变化**（定时任务到点运行、Agent 领取后出现运行面板与确认卡）：SC-05 覆盖「失败与恢复」两种可见变化；「运行开始 / 领取后出现记录」由既有用例（4 个 cron 文件、worktree-records SC-40 至 SC-43）覆盖，本单不重复登记。
- **轻量刷新的在途保护**（上一拍未返回时跳过本拍）：README 列为建议而非验收条件，未写用例。
- **全局面板开着时的可见内容变化**：SC-08 只断言请求节拍；面板内容的重绘沿用既有口径，未另写用例。
- **发布、命令、设置模块进入后的取数**：代码上不依赖主刷新链，本轮未逐个实测；需在无并行负载下重跑全量确认。

## 运行命令与当前结果

在本单工作区根目录执行：

```bash
# 本单关联用例（10 例，分析阶段全部红灯：ERR_ASSERTION）
node --test scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs scripts/tests/ui/tasks/panel-light-refresh-bug-20261212-006.test.mjs

# 静态检查（项目真实配置，0 错误 0 警告）
npm run lint

# 文案改动涉及的 i18n 相关测试（开发时必须跑）
node --test "scripts/tests/ui/i18n/*.test.mjs"

# 修复后应恢复通过的既有用例
node --test scripts/tests/ui/tasks/cron-stage-marker-req-20261204-001.test.mjs
node --test scripts/tests/ui/tasks/cron-stage-run-req-20261204-001.test.mjs
node --test scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs
node --test scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs
node --test scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs
# 回归边界：离开需求模块后主刷新链仍完全停止
node --test scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs
```

尚需实现的行为：

1. 进入「定时任务」页签时取一次定时任务数据（SC-01、SC-02），读取失败时显示失败提示（SC-03）。
2. 停留在任务模块或开着全局面板时，每 2 秒只刷新当前页签 / 面板自己的数据（SC-04 至 SC-08），主刷新链保持暂停。
3. 定时任务读取失败的提示文案改为「重新进入页签后重试」并同步英文（SC-03、SC-10）。
4. 浏览快照恢复时接受「定时任务」页签（SC-09）。
