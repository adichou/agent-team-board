# 设计 — BUG-20261204-007 定时测试耗时只算全量测试，不含失败用例重跑时间

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：REQ-20261030-001（任务模块定时任务能力，经 `atb list` 核验真实存在）。排查过程：

- 用 `git log -L` 追踪 `scripts/lib/cron-tasks.mjs` 里 `const durationMs = Date.now() - startedMs;` 这一行，它随该单最初创建文件时引入，计时点固定在「全量 npm test 进程退出」这一刻。
- 同一单后续扩展的「失败用例重跑（SPEC-10）」与「自动提 Bug（SPEC-09）」阶段插在这个计时点之后执行，重跑与提 Bug 的时间没有并入终态 `durationMs`——功能刚上线时重跑段很短不明显，失败用例积累到数百条后差额达到半小时量级，2026-12-04 现场实测暴露（45m25s 整轮 vs 12m38s 显示）。
- 结论：不是某个后续单引入的回归，而是 REQ-20261030-001 自身的计费口径缺陷，随重跑阶段的使用规模放大。

## 根因分析

- `f_executeRun`（scripts/lib/cron-tasks.mjs 约 L1090）在全量进程 `close` 后立刻算 `durationMs`，失败路径之后还要跑 `f_rerunFailures`（最多两轮 `node --test`）和 `f_ensureAutoBug`（写 Bug + git 留痕提交），这些时间不计入。
- 终态落账（约 L1223）把提前算好的 `durationMs` 与落账时才取的 `finishedAt` 一起写入账本，于是账本内部自相矛盾：`finishedAt − startedAt` 是真实整轮，`durationMs` 只有全量段。
- 下游全部复用该字段：界面摘要卡/历史行（app.js `f_cronDuration(run.durationMs)`）、任务行说明、复制文本、自动 Bug 正文运行行——一处算错，处处偏小。

## 方案

**开源选型（REQ-20260909-015）**：无合适开源库可复用——这是本项目内部的记账口径修正（一处赋值时机 + 视图取值口径），不涉及通用能力，引入依赖成本高于自研，故自研。

修复方向（开发实施，两个可选落点，前者更直接）：

1. **落账口径（推荐）**：失败路径在重跑与提 Bug 完成、写终态账本时按 `startedAt` 重算 `durationMs`（即 `Date.now() − startedMs` 在 `f_finishRun` 处取值，或重跑后更新 `run.durationMs` 再传给 `f_ensureAutoBug` 与 `f_finishRun`）。这样账本、界面、复制文本、自动 Bug 正文天然一致（EXPECT-01 / 验收 3）。
2. **视图口径（备选）**：`f_runView` / `f_cronDuration` 对已结束的记录改用 `finishedAt − startedAt` 计算。注意必须同步处理自动 Bug 正文耗时，否则验收 3 不过。

无论哪种落点，都必须保持：运行中仍不写 `durationMs`（界面显示「—」，EXPECT-03）；无失败轮次两口径相等、行为不变（EXPECT-02）；已落账历史记录不回写（EXPECT-04）。

## 风险与边界

- **aborted 轮次不回写**：人工终止的运行由 abort 路径落账（含自身 `finishedAt`/`durationMs`），本单不改其口径。
- **输出截断 / lint 失败路径**：这两条路径没有重跑与提 Bug 阶段（提 Bug 在终态写账前同步完成），提前算与终态算差异极小；统一改在终态取值即可覆盖，不需要特判。
- **账本裁剪与归属逻辑不受影响**：`f_trimLedger`、失败归属、预期红灯排除只依赖运行记录结构，不改字段含义。
- **既有用例兼容**：cron 失败链路既有用例均不断言 `durationMs` 数值（已逐一核查），修复不触碰其断言；开发完成后按条目 test-cases.md 的三条红灯用例回归应全绿。
- **精度**：虚拟时钟用例下整轮值可精确断言；真实环境误差在毫秒级，验收允许 1 秒内误差。

## 实施记录（开发，2026-12-05）

### 已落地的修复（方案 1 落账口径，保留在工作区停放现场）

`scripts/lib/cron-tasks.mjs` 的 `f_executeRun`：`durationMs` 由 `const` 改 `let`；三处「全量段结束后还有耗时工作」的路径在终态前按 `startedAt` 重算整轮并同步 `run.durationMs`：

- 输出截断提 Bug 路径、lint 失败提 Bug 路径：在 `f_ensureAutoBug` 前重算（正文行与终态账本取同一值）。
- 失败重跑主路径：重跑结束后、提 Bug 前重算一次（自动 Bug 正文「当次运行」行引用）；终态落账时与 `finishedAt` 同一刻再取值，账本内 `durationMs ≡ finishedAt − startedAt`。
- ok 直通路径与启动失败路径维持全量段取值（无后续耗时，EXPECT-02 口径不变）；运行中不提前写值（EXPECT-03）、历史记录不回写（EXPECT-04）不受影响。

### 交回分析原因（用例前提与合并行为冲突，非实现问题）

实跑发现三条已确认用例的前提断言在本工作区合并 dev 后无法满足：合并带入的 BUG-20261204-006 给每轮重跑加了 10 分钟虚拟超时（`f_runNodeTest` 内 `setTimeout(RERUN_TIMEOUT_MS)` 竞速），而用例按「每轮重跑推进 15 分钟后经闸门放行」设计——超时先于放行触发，轮次被按「未取得结果」收口：SC-01/SC-03 整轮只有 30 分钟（前提断言 `wholeMs==2400000` 失败，实测 1800000），SC-02 第二轮闸门永不被放行（状态停在 running 直到轮询超时）。修复实现前后失败点完全一致，且与 test-cases.md 登记的红灯原因（600000 vs 2400000，合并前代码）不符。属已确认用例与现状不一致，按规则交回分析修订用例，未自行改用例。完整证据见 run 目录 return-evidence.md（run-20261205-787）。

修订结论（分析轮，2026-12-05）：三条用例的每轮重跑推进改 5 分钟（先于每轮 10 分钟虚拟超时放行）、期望整轮值与摘要卡断言随之重算（1200000 / 900000 / 1200000ms，20m0s），业务断言口径不变；明细见 test-cases.md「用例影响」。修订后在含上述修复实现的工作区实测三条全部通过（3 pass / 0 fail）。

### 显示口径补丁（开发轮，2026-12-06）

上一轮的方案 1 落账口径修复已合入 dev（提交 d8523593）。本轮处理 AI 测试轮留下的唯一红灯 SC-QA-03（EXPECT-03）：运行中的记录账本与接口 `durationMs` 都为空，但 `scripts/web/app.js` 的 `f_cronDuration` 直接用 `Number(ms)` 转换，`Number(null)` 得 0，落进「不足 1 秒显示 ms」分支，摘要卡显示「耗时 0ms」——恰好是 EXPECT-03 禁止的偏小固定值。

修复：`f_cronDuration` 开头先判空（`ms == null` 直接返回「—」），再走原数值分支。这与同文件 `f_cronStageDurationText` 的既有判空写法一致（那里注释写着「Number(null) 是 0，不能让它冒充不足 1 秒」），只是把同样的防错补到总耗时函数上；已结束轮次真实的数值 0 仍显示「0ms」，无失败轮次等既有口径不变。任务行「最近一次」说明、全局面板历史行、任务模块任务行、复制文本、摘要卡共用该函数，一处修复六处显示点同步，运行中一律显示「—」。

验证（2026-12-06，本工作区）：`node --test scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs` 修复前 9 绿 1 红、修复后 10 条全绿；`cron-duration-whole-round-bug-20261204-007.test.mjs` 三条全绿；`npm run lint` 0 错误 0 警告。
