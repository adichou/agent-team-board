# 设计 — BUG-20261215-008 合并拒绝本地依赖的用例偶发失败：等待条件在合并开始前即成立

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261116-003（编号经 `atb list` 核验真实存在）。该需求的浏览器功能用例
  （`scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`）写作时，`f_runMerge`
  的等待条件写成了「状态不等于 merging」，版本初始的 draft 天然满足该条件，竞态由此引入。

## 根因分析

**等待条件的基线选错了。** `expect.poll` 的等待条件应当描述「变化之后的样子」（终态），而
`not.toBe('merging')` 描述的是「不是某个中间态」——版本记录从创建起就是 draft，条件在合并
还没开始时就成立：

```
用例点击确认合并 ──► fetch POST /api/build/version/merge 在途 ──► 服务端 handler：
                                                                  draft → merging →（合并）→ failed
        │
        └─ expect.poll(状态).not.toBe('merging')：poll 首跳若落在「在途」窗口，
           读到 draft ≠ merging，立即通过 → 用例往下读 → 断言 failed 实得 draft
```

负载高时 poll 首跳更容易抢在服务端写状态之前，所以偶发；单独重跑时服务端先写状态，就能等
到 failed，所以「重跑即通过」。这是用例缺陷，不是合并拒绝功能缺陷——同文件其他四条同类用例
全数通过，且它们调用的是同一个 `f_runMerge`，修复 helper 一处即全部受益。

**调用链上的使用点核对（四道检查·步骤四）**：全仓检索 `not.toBe('merging')` 等待写法，命中
两个文件：

1. `scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs:57`（本单登记的现象文件）。
2. `scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs:28`——REQ-20261213-004 的
   用例文件，`f_runMerge` 是同一段代码的复制品（逐字相同，含 message），版本夹具同样从
   draft 起步，竞态完全相同；其用例断言 merged，撞上时同样会读到 draft 偶发失败。

第 2 处属其他条目的关联用例，按技能规程不擅自扩大改动范围。处置已经人工确认（refine hold
第 1 轮答复）：**单独登记 Bug 修复**——该用例文件属已完成条目 REQ-20261213-004（done），不
属本单登记现象范围，不得顺带修改已完成条目的用例；按仓库规则新问题用 /bug 单独登记，修复
方向与本单一致（等待条件改为等终态写法），登记时可引用本单根因分析。本单不改该文件。

## 方案

把 `f_runMerge` 的等待条件从「不等于中间态」改为「等于终态」：

```js
// 修复前（缺陷）：draft 天生满足条件，合并开始前即放行
...).not.toBe('merging');
// 修复后：等到 merged / failed 终态才放行（与本仓合并等待用例主流写法一致）
...).toMatch(/^(merged|failed)$/);
```

参照写法来源（既有先例，非自造）：`build-merge-docpath-bug-20261209-005.test.mjs`、
`build-deps-req-20261208-003.test.mjs`、`build-merge-realdata-bug-20261209-009.test.mjs` 等
多个合并等待用例均用 `toMatch(/^(merged|failed)$/)`。

红灯用例（SC-01）用 litenvi-node 1.2.0 公开的 `lite-http.t_inject` 传输层 `wait` 闸门挂起
合并请求（浏览器经真实 loopback socket 到达的请求在进 handler 前被挂起，放行后继续前往
handler），把偶发竞态变成确定性窗口：已验证当前实现下稳定红（`'draft' !== 'failed'`）、
临时改用修复写法后转绿（验证后还原，修复留给开发）。故障注入走 litenvi 公开 `t_` 接口，
属正常测试装配，未自制环境能力。

**开源选型（REQ-20260909-015）**：本单不引入新的开源库——只改既有测试的等待条件，复用项目
已声明的 litenvi-node（1.2.0）与 @playwright/test 既有依赖，无 vendor、无 licenses.md。

## 风险与边界

- **只改测试文件**：修复对象是 `f_runMerge` 一处等待条件（含必要的注释说明），不触任何
  业务源码；既有用例的输入与断言逐字不动。
- **时序余量**：红灯用例的 400 毫秒放行延迟远超 `expect.poll` 默认轮询间隔（100 毫秒），
  修复前的失败不依赖运气；闸门经 `t.after` 兜底放行，用例提前失败也不把挂起请求泄漏给
  后续用例。
- **不掩盖问题**：不放宽断言、不加重试、不延长超时（验收口径见 README EXPECT-02）。
- **已确认（人工答复，refine hold 第 1 轮 q1）**：`dep-baseline-req-20261213-004.test.mjs`
  的同款反模式不在本单修，人工选择单独登记 Bug 修复——该文件属已完成条目
  REQ-20261213-004 的关联用例，本单不改它，开发侧只处理本单登记的现象文件；后续修复以
  单独 Bug 跟踪，修复方向与本单一致（等待条件改等终态写法），登记时引用本单根因分析。

## 实施记录（dev-10，2026-12-15）

- **改动**：只改 `scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` 的
  `f_runMerge`——等待条件从 `.not.toBe('merging')` 改为 `.toMatch(/^(merged|failed)$/)`，
  并补两行注释说明「终态为基线」的原因（引用本单编号）。与方案节完全一致，写法对照
  `build-deps-req-20261208-003.test.mjs:73` 等本仓主流合并等待用例。既有 15 条用例的输入
  与断言逐字未动（diff 已核对，仅 helper 一处条件 + 注释）；无新增用例（SC-01 为分析阶段
  登记，已在工作区 HEAD 提交中）；不触任何业务源码。
- **验证（v2 口径：lint + 本单关联用例）**：
  - 修复前基线：SC-01 单跑稳定红，断言 `'draft' !== 'failed'`，与登记现象中的生产偶发
    失败信息一致（确定性复现成立）。
  - 修复后：SC-01 转绿；全文件 16 条用例（既有 15 + SC-01）单跑全绿（`# pass 16 # fail 0`）。
  - `npm run lint`（eslint . --max-warnings 0）通过，0 错误 0 警告；未改动任何 lint
    规则、配置或忽略项。
  - 新增界面用例稳定性复核（v2 要求）：SC-01 单跑循环 5 次 全部通过；与相邻同族合并用例
    文件（build-merge-docsmanaged-bug-20261215-005、build-deps-req-20261208-003、
    build-merge-docpath-bug-20261209-005）并行跑一次，4 文件 30 条全过（`# pass 30`）。
- **引入来源**：REQ-20261116-003（见「引入来源（源单）」节）；`dep-baseline-req-20261213-004`
  的同款反模式按人工确认不在本单修，需单独登记 Bug。

## 实施记录（dev-g1 复工复核，2026-12-16）

上一轮（dev-10）上报后人工撤单重排；本轮复工复用原工作区（已同步 dev），代码与文档现场
未变，重新按 v2 口径验证一遍，结果与上一轮一致：

- **改动核对**：diff 仅 `f_runMerge` 一处等待条件（`.not.toBe('merging')` →
  `.toMatch(/^(merged|failed)$/)`）+ 注释 + SC-01 用例与条目文档；既有 15 条用例输入与
  断言逐字未动，未触业务源码。
- **验证（v2 口径）**：`npm run lint` 通过（0 错误 0 警告）；SC-01 单跑通过；全文件
  `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`
  16 pass / 0 fail；SC-01 单跑循环 5 次全过；与同族 4 文件并行跑 30 pass / 0 fail。
- 未改任何 lint 规则、配置或忽略项；未删改用例。
