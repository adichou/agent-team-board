# 设计 — BUG-20261217-001 AI 开发 loop 核对响应超过 2048 字节时整体报错，面板读取失败且无法开新一轮

> 由 Agent 在 /dev 开发前补充，人可随时批注。2026-12-17 分析轮（run-20261217-013013-1f35）按现行代码复核修订：修正了登记稿里「`atb loop next` 也调 `i_checkLoop`」的误判（实际调用方见下），方案细化为可实施的裁剪契约。

## 引入来源（源单）

- 引入来源：REQ-20261212-001（并发开发的延迟合回，在 `i_checkLoop` 的核对响应里加入合回队列 `mergeQueue`，最多 20 条、失败的带完整原因；该响应自 REQ-20260906-002 起整体限 2048 字节，超限即抛错，两处没有对齐）。提交 86a840592 引入 `f_mergeQueueView`。来源编号已经 `atb show` 核验存在。

## 根因分析（2026-12-17 分析轮按现行代码复核）

- `i_checkLoop`（`scripts/lib/batch.mjs` 1351–1467 行）同时承担两件事：算出当前轮完整状态，以及保证输出不超过 2048 字节（`f_CHECK_MAX_BYTES`，83 行）。它用「超限就整体抛错」实现后者——拼完 payload 一次性 `Buffer.byteLength(JSON.stringify(payload))`，超过 2048 就抛 `i_AtbError`（1462–1465 行），错误文案写死「请检查 notice 长度」。
- **调用方反查（谁在陪着这条检查）**：全仓检索 `i_checkLoop` 的调用点共四处，`atb loop next`（`i_loopNext`）**不在其中**（登记稿此处有误）：
  1. `scripts/atb.mjs` 1973 行——`atb loop check`（主调度核对入口；调度协议约束的是这一路，`batch.md`「回执与主会话核对响应各限 UTF-8 ≤2 KiB」）；
  2. `scripts/server.mjs` 3306 行——`GET /api/batch/current`（任务面板读取；本机 HTTP，无字节预算）；
  3. `scripts/lib/batch.mjs` 1092 行——`i_loopStart`（`POST /api/batch/create`，面板「开始 / 启动新一轮」；启动判定第一步先调核对，字节错误抢在所有业务判定之前抛出）；
  4. `scripts/lib/batch.mjs` 1920 行——`i_loopBrief`（`GET /api/batch/global` 的项目任务行；抛错被逐项目容错捕获，整行降级为 `status:'error'` 的「读取失败」行）。
- **体积从哪来**：`f_mergeQueueView`（1170 行）对合回清单 `slice(0, 20)` 且 `failed` 条目带完整 `reason`（上限 200 字 ≈ 600 字节 UTF-8）；22 条 merge 运行时视图含 20 条、7 条长原因，实测该字段 3406 字节，加 notice（153 字节）与其余字段合计 3913 字节——超限由合回清单驱动，与 notice 无关，报错归因错误。
- **触发条件与自愈**：`mergeQueue` 只在「有 pending 条目或处于 mergeback / fulltest 相位」时进入 payload（1457 行）；全量测试留痕归档后 merge 运行记 `closed`、`f_mergeRuns` 清空，现场自然消失（登记备注已说明，红灯用例按账本形状构造等价现场）。
- **同类检查核对（固定检查步骤四：上下文调用链上的其他使用点）**：开发子代理回执的字节检查 `f_RECEIPT_MAX_BYTES`（769 行）是另一份载荷（回执，不含合回清单），报错文案「请缩短 reason、用 reportRef 引用详细文件」归因准确、语义成立——**非同类缺陷，不改**。refine loop、构建模块没有同型「超限抛错」。`atb loop next` 回执无字节检查且不含合回清单（体积由条目字段决定），本单不扩协议。

## 方案

把「算状态」和「压协议」拆成两层：数据函数永远完整，压缩只发生在命令行输出前。

1. **`i_checkLoop` 不再抛字节错误**（`scripts/lib/batch.mjs`）：删除 1462–1465 行的超限抛错，永远返回完整 payload。`f_CHECK_MAX_BYTES` 常量移交给输出裁剪层（或保留并在裁剪层引用），不再约束数据函数。
2. **新增命令行输出裁剪入口**（建议 `i_checkLoopCli(dataDir)`，与 `i_checkLoop` 同文件导出）：调用 `i_checkLoop` 取完整 payload，超过 `f_CHECK_MAX_BYTES` 时按固定优先级压缩，目标 ≤2048 字节：
   - 必保字段：`version`、`status`、`nextAction`、`counts`、`current`、`currents`（并发度上限 10，`currents` 本身有界）；
   - `notice` 超长时截断（保头、省略号衔接）；
   - `mergeQueue` 保持数组形态与既有条目字段（`runId` / `itemId` / `owner` / `state`），逐级裁剪：先去掉每条的 `reason` → 再从队尾减少条数 → 最后整段去掉；
   - 每次裁剪后，实际展示条数少于全部 merge 运行条数（`counts.pendingMerge + counts.mergeFailed`，含 `f_mergeQueueView` 固有 20 条上限截掉的部分）时，注明「另有 N 条」：payload 加独立字符串字段（建议 `mergeQueueNote`，形如「另有 N 条」），文本输出打印同一句；未裁剪（展示数 = 总数）时不下发该字段；
   - 裁剪只在该函数内完成、不写回任何账本；`atb loop check` 的 `--json` 与文本两种输出取同一份裁剪结果。
3. **`scripts/atb.mjs` 的 `loop check` 分支改调裁剪入口**（1973 行）：合回清单打印与「另有 N 条」提示行同步（文本模式按现有版式加一行注明）。
4. **服务端三处不动代码、自动恢复**：`/api/batch/current`、`i_loopStart`、`i_loopBrief` 继续调 `i_checkLoop` 拿完整状态——面板读取、开新一轮、全局简报不再被字节错误拦下；`/api/batch/current` 现行响应字段不追加（面板经条目卡「合回失败」标注与「待人工确认」卡片呈现完整原因，走 `/api/board` 与确认账本，不经过本路径；给面板追加 `mergeQueue` 展示属新界面需求，不在本单）。

**开源选型（REQ-20260909-015）**：本单为既有自研函数的输出分层重构，无新增外部能力需求——未使用开源库，不创建 licenses.md。

## 用例

- 既有 `loop-next-req-20261201-012`（SC-30 / SC-33）钉住的「`atb loop check --json` 输出 ≤2048 字节、必保字段齐全」保持通过；`dev-loop-concurrency-req-20261212-001`（SC-02 / SC-03 / SC-05）的小清单 `mergeQueue` 结构、`reason` 保留断言保持通过——「裁剪只在超限时发生」的不变式保证它们不受影响。
- 新增登记 5 条红灯（2 个测试文件）：CLI 文件 `loop-check-oversize-bug-20261217-001.test.mjs`（SC-01 超限时 `--json` 有界且注明、SC-02 文本模式不报错）、UI/HTTP 文件 `loop-panel-oversize-bug-20261217-001.test.mjs`（SC-03 面板读取 200、SC-04 开新一轮按业务规则判定、SC-05 全局简报行不降级）；护栏「未超限不裁剪不注明」同文件存在、按护栏口径不登记。账本现场按 `f_mergeRuns` 消费的字段形状种入（`phase=reported`、`merge.state`、`merge.reason`），不依赖已消失的真实现场。映射见 test-cases.md。

## 风险与边界

- **调度协议兼容**：裁剪后 `mergeQueue` 仍是数组、条目字段不变，只可能少 `reason` 与条数；主调度按 `nextAction` / `counts` 决策，`counts` 永远如实全量（`pendingMerge` / `mergeFailed` 计全部 22 条），「另有 N 条」注明补足清单被裁的信息差。
- **裁剪下限**：必保字段自身有界（并发度 ≤10 的 `currents`、固定形状的 `counts`、截断后的 `notice`），`mergeQueue` 逐级裁掉后必然能压进 2048 字节；极端情况（理论上必保字段即超限，现实参数下不可达）开发时以「保字段、去内容」同思路兜底，不让命令行重新抛错。
- **不改变任何业务判定**：`i_loopStart` 的「已有进行中的任务」「串行合回未结束」「无可领条目」三条拒绝、`i_checkLoop` 的 `nextAction` 判定、20 条视图上限本身都保持原样——本单只移除字节错误的抢跑与误伤，不放松任何检查。
- **合并冲突提示**：`scripts/lib/batch.mjs` 是高频改动文件，开发时若 1351–1467 行附近有并发改动，以「删除抛错 + 新增裁剪函数」为最小 diff 原则，不顺手重构周边。

## 实施记录（2026-12-17 开发轮，run-20261217-1161）

实际改动三处，验证全绿；其中第 3 处对原方案做了一处按 README 为准的修正，说明如下。

1. **`scripts/lib/batch.mjs`**：`i_checkLoop` 删除整体字节超限抛错——数据函数永远返回完整核对状态（不再约束面板读取、开新一轮、全局简报三条看板通道）。新增导出 `i_checkLoopCli(dataDir)`：仅命令行核对使用，未超限时原样返回（不裁剪、不注明）；超限时在输出副本上按固定优先级裁剪——① 去掉合回清单每条的 `reason` → ② `notice` 截断（按码点截、保头加省略号，辅助函数 `f_truncateUtf8`）→ ③ 从队尾减少条数 → ④ 减空整段去掉；仍有极端超限则兜底「保字段、去内容」（清 notice / fulltest / 在途清单内容，必保字段键全部保留），任何情况不让命令行重新抛错。实际展示条数少于全部合回运行条数（`counts.pendingMerge + counts.mergeFailed`，含 20 条视图上限截掉的部分）时，以 `mergeQueueNote` 字段注明「另有 N 条」。裁剪只发生在该函数内，不写回任何账本。
2. **`scripts/atb.mjs`**：`loop check` 分支改调 `i_checkLoopCli`（`--json` 与文本两种输出取同一份裁剪结果），文本模式在合回清单之后打印同一句注明（`合回清单另有 N 条` 提示行）；其余输出版式不变。
3. **`scripts/server.mjs`（按 README 为准修正原方案一句话）**：`/api/batch/current` 回包的 `counts` 对象内补 `pendingMerge` / `mergeFailed` 两个数值字段。原方案写「现行响应字段不追加」，但 README 的 EXPECT-02 明确要求「`counts` 含待合回 15 / 合回失败 7」，已登记红灯用例 SC-03 也逐字断言这两个字段（红灯时先死在 400，该断言未被跑到；修复后暴露）——规格与用例为准，在现有 `counts` 对象内补这两个字段：不追加顶层字段、面板不新增控件，「不追加 `mergeQueue` 清单展示」的边界保持不变。
4. **面板与简报零改动恢复**：`/api/batch/current` 路由其余部分、`i_loopStart`、`i_loopBrief` 代码未动——`i_checkLoop` 不再抛错后，面板读取（SC-03）、开新一轮按业务规则判定（SC-04）、全局简报（SC-05）自动恢复。

验证事实（全部真实执行）：`node --test scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs` 与 `node --test scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs` 退出码 0，5 条登记用例 + 1 条护栏（SC-G1）全绿；界面用例稳定性复核——UI 文件单跑循环 5 轮全部通过，与相邻同族 `loop-panel-req-20261201-012.test.mjs` 并行跑一次 16/16 全部通过；`npm run lint`（`--max-warnings 0`，全仓口径）0 错误 0 警告。
