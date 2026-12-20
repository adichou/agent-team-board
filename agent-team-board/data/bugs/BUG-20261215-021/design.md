# 设计 — BUG-20261215-021 dep-baseline 用例同款合并等待反模式：等待条件在合并开始前即成立，偶发读到 draft 失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261213-004（编号经 `atb list` 核验真实存在）。该需求的浏览器功能用例
  `scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` 写作时，`f_runMerge` 的等待
  条件写成了「状态不等于 merging」，版本初始的 draft 天然满足该条件，竞态由此引入。发现链：
  BUG-20261215-008 的根因分析反查全仓调用点时定位到本文件是同款第二处，经人工确认（该单
  refine hold 答复）单独登记为本单修复。

## 根因分析

**等待条件的基线选错了**（与 BUG-20261215-008 同一根因，该单 design.md 已论证）：`expect.poll`
的等待条件应当描述「变化之后的样子」（终态），而 `not.toBe('merging')` 描述的是「不是某个
中间态」——版本记录从创建起就是 draft（夹具 `i_VERSION.status = 'draft'`），条件在合并还没
开始时就成立：

```
用例点击确认合并 ──► fetch POST /api/build/version/merge 在途 ──► 服务端 handler：
                                                                  draft → merging →（合并）→ merged
        │
        └─ expect.poll(状态).not.toBe('merging')：poll 首跳若落在「在途」窗口，
           读到 draft ≠ merging，立即通过 → 用例往下读 → 断言 merged 实得 draft
```

负载高时 poll 首跳更容易抢在服务端写状态之前，所以偶发；单独重跑时服务端先写状态，就能等
到终态，所以「重跑即通过」。这是用例缺陷，不是合并基线落账功能缺陷——本文件守护的行为
（第一次合并落账 `merge.baselineMainSha`、之后不覆盖）在既有用例里全绿。

**调用链上的使用点核对（四道检查·步骤四）**：全仓检索 `not.toBe('merging')` 等待写法（本轮
以本单工作区基线复核），命中两个文件：

1. `scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`——BUG-20261215-008 的
   登记现象文件，该单已在自己的工作区修复（等待条件改等终态）并走收口；本单不改它，避免
   两单改同一文件互相冲突。
2. `scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` 的 `f_runMerge`（本单登记
   的现象文件）——与第 1 处是同一段代码的复制品（逐字相同，含 message），版本夹具同样从
   draft 起步，竞态完全相同。

本文件内 `f_runMerge` 的调用点（受影响路径全列）：既有用例「第一次合并开始时把合并前 main
头记入版本记录」调用 1 次、「之后的合并不覆盖已记录的合并前基线」调用 2 次——两处用例都会
在竞态窗口下提前读到 draft 偶发失败；`f_runMerge` 是文件内局部函数，无其他文件引用（已检索
确认）。修复 helper 一处，三个调用点全部受益。

除 `not.toBe('merging')` 外，全仓其余 `expect.poll` 等待写法已逐条核对（本轮完成）：等计数的
`toBe`、等内容出现的 `toContain`、等「值离开记录基线」的 `not.toBe(startedBefore)`
（build-deps-req-20261208-003.test.mjs——等 `merge.startedAt` 变化，draft 时值仍等于基线，
等待正确不放行）均无本款缺陷，无遗漏使用点。

## 方案

把 `f_runMerge` 的等待条件从「不等于中间态」改为「等于终态」：

```js
// 修复前（缺陷）：draft 天生满足条件，合并开始前即放行
...).not.toBe('merging');
// 修复后：等到 merged / failed 终态才放行（与本仓合并等待用例主流写法一致）
...).toMatch(/^(merged|failed)$/);
```

参照写法来源（既有先例，非自造）：`build-deps-req-20261208-003.test.mjs`、
`build-merge-docpath-bug-20261209-005.test.mjs`、`build-merge-realdata-bug-20261209-009.test.mjs`
等多个合并等待用例均用 `toMatch(/^(merged|failed)$/)`；BUG-20261215-008 修复同款反模式用的
也是这一写法。

红灯用例（SC-01，已登记进本文件）用 litenvi-node 1.2.0 公开的传输层 `wait` 闸门
（`f.environment.http.injectFault` 挂起 POST /api/build/version/merge，请求未达服务端
handler）把偶发竞态变成确定性窗口：已验证当前实现下连跑 3 次稳定红（actual 'draft' /
expected 'merged'）、临时改用修复写法后转绿（验证后已还原，修复留给开发）。故障注入走
litenvi 公开接口，属正常测试装配，未自制环境能力。

**开源选型（REQ-20260909-015）**：本单不引入新的开源库——只改既有测试的等待条件，复用项目
已声明的 litenvi-node（1.2.0）与 @playwright/test 既有依赖，无 vendor、无 licenses.md。

## 风险与边界

- **只改测试文件**：修复对象是 `f_runMerge` 一处等待条件（含必要的注释说明），不触任何业务
  源码；既有两条用例的输入与断言逐字不动。
- **不碰另一处同款**：`build-local-deps-req-20261116-003.test.mjs` 的同款反模式属
  BUG-20261215-008 的登记范围，修复随该单收口合回；本单不改该文件。
- **时序余量**：红灯用例的 400 毫秒放行延迟远超 `expect.poll` 默认轮询间隔（100 毫秒），修复
  前的失败不依赖运气；闸门经 `t.after` 兜底放行并解除注入，用例提前失败也不把挂起请求泄漏
  给后续用例。
- **不掩盖问题**：不放宽断言、不加重试、不延长超时（验收口径见 README EXPECT-02）。

## 实施记录（复工轮）

- **现场核对**：复用原工作区（分支 `atb/BUG-20261215-021`，已同步 dev）。上一轮停放现场已含
  本单全部改动，相对 dev 的源码差异仅 1 个测试文件，共三处：`f_runMerge` 等待条件改为
  `toMatch(/^(merged|failed)$/)`（含 3 行注释）、新增 SC-01 用例
  `testMergeWaitHoldsUntilTerminalWhileRequestInFlight`（含 litenvi lite-timer 导入）。
  既有两条用例的输入与断言逐字未动，未触任何业务源码，符合 EXPECT-02 边界。
- **验证（v2 口径：lint + 本单关联用例）**：
  - `npm run lint`（eslint . --max-warnings 0）退出码 0，0 错误 0 警告。
  - 全文件 `node --test scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs`：
    3 条（既有 2 + SC-01）全部通过，退出码 0。
  - SC-01 新增界面用例稳定性复核：单跑循环 5 次全部通过；与相邻同族
    `build-deps-req-20261208-003.test.mjs` 并行跑一次 10 条全部通过。
- **未新增开发用例**：SC-01 系分析阶段登记的红灯用例，开发阶段没有新增用例，用例文档无需
  补登记；开发只改实现（等待条件），不删改任何已确认用例。
