# 设计 — REQ-20261204-004 AI  测试支持指定条目

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

「AI 测试」队列原本只能按上报时间最旧优先整队领取，人工复核后想单独重测某一条、或对可疑结果只核验某一条时没有入口。本单要求给 `atb test next` / `atb test prompt` 补上条目编号位置参数，并在看板「AI 测试」分区的队列行加「按条目发起」按钮；领不了时明确报错（带编号与原因），不悄悄改领其他条目。该能力同时是母单 REQ-20260908-024《支持 AI 测试 loop 流程》规格 1 第 8 条与规格 8 第 4 条的内容。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单未引入新的开源库——所需能力（CLI 参数解析、JSON 账本、看板 DOM 事件）全部由项目既有代码承担，无合适第三方库可复用，也未复制任何库源码进仓库，故不创建 licenses.md。

**实施记录（2026-12-05 开发轮核对）**：开发轮接手时核对发现，指定条目能力已随母单 REQ-20260908-024 的开发与 AI 测试轮全部落地 dev（提交 a88517b1「feat: 支持AI 测试 loop流程」实现、b3a2cf2a「test: 支持AI 测试 loop流程」把本单分析轮预写的三份红灯用例文件随母单测试轮合入 dev），本工作区分支合并 dev 后代码与用例均已就位。本轮工作为逐条规格核对实现位置、真实运行全部关联用例验证行为，并将结论留档于此；未改任何业务实现、测试与 lint 配置。各规格的实现落点：

- SPEC-01 / SPEC-05（CLI 指定领取与明确报错）：`scripts/lib/test-store.mjs`——`i_nextTestItemLoop` 接收 `itemId`，指定时走 `f_nextSpecifiedTestItem`：本轮已终止、已有在途运行、条目不可领（`f_specifiedHold` 统一准入，区分挂起待人工 / 锁被持有 / 登记失效 / 不在队列 / 不存在）各自抛带编号与原因的 `i_AtbError`，命令以非 0 退出；领取本身复用自动模式同一机制（`f_claimTestItem`：认领锁、工作区、基线冻结、QA 指引、运行记录），并在 loop.json 记 `specifiedItemId` 指定轮标记。
- SPEC-02（CLI 指定提示词）：`f_buildPrompt(root, specifiedItemId)` 生成带编号、带 `test next <条目ID>` 领取命令与「只领取该条目 / 收尾后本轮结束」说明的提示词；`atb test prompt <条目ID>` 先经 `i_specifiedTestItemHold` 同一准入，不可领时 `f_die` 非 0 报错；不带编号时仍输出通用提示词。
- SPEC-03（看板按条目发起）：`scripts/web/app.js` 队列行渲染 `data-test-item-start` 「按条目发起」小按钮（沿用 `.btn` 样式），`scripts/web/actions/tasks.mjs` 点击后 POST `/api/test/create` 带 `itemId`；`scripts/server.mjs` 端点转 `i_startTestRound({ itemId })`（同一准入与单飞互斥），成功后复制带编号提示词并 toast；新增文案全部进 `scripts/web/i18n.js` 中英同步。
- SPEC-04（指定轮收尾自动结束）：`f_finishSpecifiedRound` 在 done / fail / release 回执落地后发现本轮指定条目匹配即写 `finishedAt` 并清除指定标记，面板回「可再点开始」；非指定轮回执不改本轮状态。
- SPEC-06（定时测试运行中暂缓）：`scripts/atb.mjs` `f_testCmd` 领取前先查 `i_cronRunBlock`，运行中立即以非 0 退出，提示写明「定时测试运行中」与被暂缓的条目编号；不建锁、不建运行记录、不改条目状态。

## 风险与边界

- 未指定条目时的自动模式行为本单零改动：`i_nextTestItemLoop` 只在带 `itemId` 时走指定分支；既有自动模式用例（test-next / test-prompt / test-loop-panel 等）本轮复跑全部通过，佐证无回归。
- 指定领取与自动领取共用单飞互斥与队列准入：指定一条被锁 / 挂起 / 不在队列的条目会收到带编号的非 0 报错，属预期行为。
- 用例现状说明：分析轮预写的 10 条用例按「当时实现尚未落地」预期红灯；本轮接手时实现已随母单落地，同一批用例按规格断言全部转绿，属「开发完成后转绿」的正常路径，不涉及改用例、放宽断言或跳过。

## 验证记录（2026-12-05，litenvi 关联用例口径，未跑全量）

| 命令（工作区根执行） | 范围 | 结果 |
| --- | --- | --- |
| `node --test scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs` | SC-01～SC-08（CLI 8 条） | 8/8 通过，退出码 0 |
| `node --test scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs` | SC-09（看板按条目发起） | 1/1 通过，退出码 0 |
| `node --test scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs` | SC-10（指定轮收尾自动结束） | 1/1 通过，退出码 0 |
| `node --test scripts/tests/bin/test/test-next-req-20260908-024.test.mjs scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs` | 邻区自动模式既有用例（无回归佐证） | 30/30 通过，退出码 0 |
| `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` | 界面文案中英同步守护 | 4/4 通过，退出码 0 |
| `npm run lint` | 全仓 ESLint（规则、配置、忽略项均未改动） | 0 错误 0 警告，退出码 0 |

## 新增明细

（无：开发轮未发现新的稳定失败或与本单无关的问题。）
