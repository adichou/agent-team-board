# 测试用例 — REQ-20261220-001 AI 开发合回后跑全量用例，需要在已合入的条目上显示全量测试中

## 用例统计

本轮新登记 5 个红灯用例（5 个具名测试方法，同在一个新用例文件），覆盖 SPEC-01 至 SPEC-06 全部 6 项规格。其中 SPEC-03（非运行态不显示）的四条否定断言在现状代码下即成立、没有独立红灯可登记，其用例引用复用 SC-02 方法（该方法在无运行记录与启动失败两种状态下断言卡片与详情均无标注；passed 与 failed 两种状态的卡片侧断言在 SC-01 方法内、位于红灯点之后，实现后随全例转绿），引用块在本规格条目内重复登记，核验按文件与方法去重只跑一次。

| 规格 | 用例 | 数量 | 文件 / 方法 | 本轮红灯点 |
| --- | --- | --- | --- | --- |
| SPEC-01 运行中卡片标注 | SC-01 | 1 | `scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs` · `testMergedCardShowsFullTestRunningBadgeWhileRunning` | running 留痕下卡片无 `data-fulltest-flag` 标注 |
| SPEC-02 运行中详情标注 | SC-02 | 1 | 同上 · `testMergedDrawerShowsFullTestRunningBadgeWhileRunning` | running 留痕下详情状态行无标注 |
| SPEC-03 非运行态不显示 | SC-03 | 0（复用 SC-01 / SC-02 方法的否定断言） | 同上 · 复用上两方法 | 现状即满足，无红灯；随实现后回归 |
| SPEC-04 只属已合入条目 | SC-04 | 1 | 同上 · `testFullTestRunningBadgeLimitedToMergedItems` | 混排下 merged 卡片无标注 |
| SPEC-05 重跑中保持显示 | SC-05 | 1 | 同上 · `testFullTestRunningBadgeStaysDuringRerun` | running + rerun 进度下卡片与详情无标注 |
| SPEC-06 英文 Full test running | SC-06 | 1 | 同上 · `testFullTestRunningBadgeTranslatesToEnglish` | 英文界面标注不生效 |

### 用例影响与既有用例核查

本单为纯新增展示（读 `runtime/dispatch/loop.json` 的 `fulltestRun.status` 派生标注），不改既有接口行为与任何写通道。按被改动入口反查全部调用方：

| 用例文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| `scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs` | 不受影响 | 不种 `loop.json`：载荷无新字段时载荷新增键不触发既有断言；其否定断言（无「待测试」字样、无 `data-merge-state` 徽标）与新标注（文案「全量测试中」、属性 `data-fulltest-flag`）不冲突 |
| `scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs` | 不受影响 | 同上；状态行「已合入」断言不受旁侧追加标注影响 |
| `scripts/tests/ui/board/` 其余 6 个文件 | 不受影响 | 均不涉及已合入档卡片标注区或 loop 账本读取 |
| `scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` 等 loop 面板用例 | 不受影响 | 断言对象是 `/api/batch/current` 派生视图，本单不改该接口 |
| `scripts/tests/ui/i18n/i18n-wiring.test.mjs` | 不受影响 | 只断言脚本提供与切换接线，新增词条不影响 |

### 执行命令与当前红绿结果

- 静态检查：`npx eslint scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs --max-warnings 0` —— 通过（退出码 0，0 错误 0 警告）。
- 关联用例：`node --test scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs` —— 本轮实跑 5 例全部为断言红灯（ERR_ASSERTION），0 通过、0 跳过、0 取消，退出码 1。
- 每例的基线断言（已合入条目照常出现在已合入档、详情状态行显示「已合入」、非运行态无标注）都排在红灯点之前且全部通过，证明红灯来自本单新行为缺失，不是装配问题或等待超时。

### 未覆盖范围

- 任务页「AI 开发 loop」面板的运行态展示：面板读 `/api/batch/current`，其 `fulltest` 字段未下发、notice 仅在 `needs_attention` 时显示——属另一展示面（README「规格」引言已声明范围边界），本轮无用例。
- CLI 通道（`atb loop check` / `atb loop mergeback`）的运行态呈现是既有行为，不属本单新增，无红灯可登记。
- 标注随轮询「消失那一拍」的时序断言：SC-01 以切换留痕后的静态断言覆盖口径（passed 留痕下无标注），未对刷新时机单独计时。

## 具体用例

### SPEC-01 运行中已合入卡片显示「全量测试中」

完整规格文字（与 README 规格清单一致）：运行中已合入卡片显示「全量测试中」：全量测试留痕为运行中（`fulltestRun.status = "running"`）时，「已合入」档每张条目卡片顶部信息区显示「全量测试中」标注（带 `data-fulltest-flag` 属性），悬停提示说明这是合回后全量测试运行中的临时标注、结果留痕后消失；纯展示，不写任何账本或状态文件。

##### SC-01 运行中卡片显示标注且结束后消失

输入：一条已合入条目（状态 merged + 合回账本 `phase=committed` 留痕），`runtime/dispatch/loop.json` 分别按 running / passed / failed 三种真实留痕形状装配三次；从已合入档列表观测。预期：running 下卡片出现 `data-fulltest-flag` 标注、文案「全量测试中」、悬停 title 含全量测试说明；passed 与 failed 下同一卡片无标注。当前红灯：running 存在性断言失败（标注缺失）；两条否定断言位于红灯点之后，实现后随全例转绿。

```code-ref-js
{"path":"scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs","method":"testMergedCardShowsFullTestRunningBadgeWhileRunning"}
```

### SPEC-02 运行中详情状态行显示「全量测试中」

完整规格文字（与 README 规格清单一致）：运行中详情状态行显示「全量测试中」：同一时刻打开任一已合入条目的详情抽屉，基本信息「状态」行的「已合入」徽标旁显示同款「全量测试中」标注（同带 `data-fulltest-flag`）。

##### SC-02 运行中详情状态行显示标注且非运行态不显示

输入：同一条已合入条目，loop.json 分别按 running / 不种（无本轮运行记录）/ start-failed 三种情形装配三次；先看列表再看详情抽屉基本信息。预期：running 下状态行「已合入」旁出现 `data-fulltest-flag` 标注；无记录与 start-failed 下详情与卡片均无标注。当前红灯：running 存在性断言失败（标注缺失）；其余为基线与否定断言。

```code-ref-js
{"path":"scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs","method":"testMergedDrawerShowsFullTestRunningBadgeWhileRunning"}
```

### SPEC-03 非运行态不显示标注

完整规格文字（与 README 规格清单一致）：非运行态不显示标注：留痕为 `passed` / `failed` / `start-failed`，或 `loop.json` 不存在、无 `fulltestRun` 字段时，已合入条目的卡片与详情都不显示该标注，展示与现状完全一致；结果本身仍经既有通道（`atb loop check`、任务页执行记录、转通过自动 Bug）呈现。

##### SC-03 四种非运行状态下卡片与详情均无标注

本规格是否定断言，现状代码下即成立、无独立红灯：无记录与 start-failed 两种状态的卡片与详情否定断言在下例方法内（位于 running 红灯点之后）；passed 与 failed 两种状态的卡片否定断言在 SC-01 方法内（同样位于红灯点之后）。实现后随 SC-01 / SC-02 全例转绿即本规格验收通过，不单独登记红灯。

```code-ref-js
{"path":"scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs","method":"testMergedDrawerShowsFullTestRunningBadgeWhileRunning"}
```

### SPEC-04 标注只属于已合入条目

完整规格文字（与 README 规格清单一致）：标注只属于已合入条目：看板混有待接受、已接受、已计划、开发中、已完成条目时，标注只出现在 `status = merged` 的条目卡片上，其余档位条目一律不带。

##### SC-04 混排数据下仅已合入卡片带标注

输入：待接受 / 开发中（已上报）/ 已完成 / 已合入（含合回账本）各一条，loop.json 按 running 留痕装配；逐档切换观测。预期：待接受、开发中、已完成档整档无 `data-fulltest-flag`；已合入档卡片有标注。当前红灯：已合入档存在性断言失败（前三档的否定断言已先行通过，证明红灯点确为本单新行为）。

```code-ref-js
{"path":"scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs","method":"testFullTestRunningBadgeLimitedToMergedItems"}
```

### SPEC-05 失败用例重跑进行中保持显示

完整规格文字（与 README 规格清单一致）：失败用例重跑进行中保持显示：首轮失败、失败用例重跑进行中（留痕仍 `running` 且 `rerun` 子字段带轮次与文件进度）时，卡片与详情标注保持显示；重跑进度数字不在标注上展示（进度仍以 `atb loop check` 与日志为准）。

##### SC-05 重跑进行中卡片与详情保持显示

输入：一条已合入条目，loop.json 按 running + rerun 进度真实留痕形状（`{"round":1,"fileIndex":1,"fileCount":3}`）装配。预期：卡片与详情的 `data-fulltest-flag` 标注都在。当前红灯：卡片存在性断言失败（标注缺失）。

```code-ref-js
{"path":"scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs","method":"testFullTestRunningBadgeStaysDuringRerun"}
```

### SPEC-06 英文界面显示 Full test running

完整规格文字（与 README 规格清单一致）：英文界面显示 Full test running：语言切到 English 后，卡片与详情标注显示「Full test running」，词条在 `scripts/web/i18n.js` 静态词典登记（键 = 中文原文「全量测试中」）。

##### SC-06 切英文后卡片与详情标注为 Full test running

输入：同一条已合入条目，loop.json 按 running 留痕装配；先确认中文标注出现（前置），点顶栏语言按钮切英文，再看卡片与详情。预期：两处标注文案均为 Full test running。当前红灯：前置的中文存在性断言失败（标注缺失），实现后若词条缺失则红灯点落在英文文案断言上。

```code-ref-js
{"path":"scripts/tests/ui/board/merged-fulltest-running-req-20261220-001.test.mjs","method":"testFullTestRunningBadgeTranslatesToEnglish"}
```
