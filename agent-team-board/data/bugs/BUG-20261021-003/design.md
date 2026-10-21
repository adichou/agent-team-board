# 设计 — BUG-20261021-003 Subcutaneous 固定整套超时导致有效用例集被截断

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261021-002（引入了本缺陷）
  - 该需求的黑盒聚合入口 `scripts/tests/blackbox.test.mjs` 在聚合分支以 `spawnSync(..., { timeout: 150_000 })` 运行整套子用例，固定值不随用例规模扩展；其 design.md 复验记录已如实记载"85 例全部通过后被入口固定 150s 超时截断（已登记 BUG-20261021-003）"。编号已经 `atb list` 核验存在（REQ-20261021-002，in-progress）。
  - 关联：REQ-20261021-003 复验时同样记录过整套超时；REQ-20261021-004 复核轮的业务黑盒聚合亦受同一上限约束。

## 根因分析

聚合入口（`scripts/tests/blackbox.test.mjs` 聚合分支）对子进程 `node --test` 采用**固定整套超时 150000ms**：

1. 该入口先用 `readdirSync(recursive)` 发现 `blackbox/` 下全部 `.test.mjs`（当前 13 个文件、95 例），再一次性 spawnSync 顺序执行（`--test-concurrency=1`，每例独立启动完整页面与内存后端，单套实测 134–146s）。
2. 150s 上限在立项时对应的用例规模较小；用例集增长到 95 例后运行时长贴近上限，正常运行余量只剩约 4–16s。机器稍慢、或 `npm test`（run-all，BUG-20260922-005）对首跑失败文件 sweep 后重试一轮时，子进程即在 150s 被 spawnSync 以 ETIMEDOUT 强杀——首轮通过的有效用例集在重试轮被整体截断，该轮只剩 `unavailable` 摘要。
3. 固定值与"用例规模/运行模式"完全解耦是根因：整套预算应随发现的文件数扩展并保持有界，而不是一个常数。

## 方案

**开源选型（REQ-20260909-015）**：本修复为既有入口内的超时预算纯函数（十余行），无合适的外部库可替代（Node `child_process` 原生超时即实现载体），自研理由：无合适库——规模感知预算是本项目用例结构（每文件独立浏览器会话）的领域逻辑。

`scripts/tests/blackbox.test.mjs`：

- 新增导出 `BLACKBOX_TIMEOUT_LIMITS = { base: 60_000, perFile: 30_000, min: 150_000, max: 900_000 }` 与纯函数 `timeoutBudgetMs(fileCount, env = process.env)`：
  - 规模预算 = base + perFile × fileCount（60s 基础开销 + 30s/文件浏览器会话预算；13 文件 → 450s，约为实测 146s 的 3 倍）。
  - `ATB_BLACKBOX_TIMEOUT_MS` 为合法正数时覆盖规模预算；非数字、非正数回退规模预算（容错不报错）。
  - 最终结果 clamp 到 [min, max]：下限保底浏览器冷启动开销（小套件维持原 150s 行为），上限 900s 保证**有界**，覆盖值同样受约束（防误配 0/负/超大）。
- 聚合分支 spawnSync 改用 `timeout: timeoutBudgetMs(files.length)`；spawn 前输出一行预算规模行（文件数、毫秒预算、覆盖提示），保证策略取值可观测、可核验。
- ETIMEDOUT/异常路径行为不动：`assert.ifError(result.error)` 非零退出、`process.on('exit')` 末行输出 `Blackbox summary: unavailable ...`，不伪造计数、不跳过用例（该诚实语义由 REQ-20261021-002 引入并复验，本单保持）。
- 合同测试 BB-REPORTER-01 的导出清单期望同步加上两个新导出。

不修改 `run-all.mjs` 的文件级 180s：外层对**每次 spawn 独立计时**，重试轮实测 146s < 180s 可完整通过；本 Bug 的截断者是内层固定 150s。外层预算若将来在慢环境成为新瓶颈，按新问题登记（见风险节）。

## 风险与边界

- 上限 900s 意味着最坏情况（子进程卡死）单轮最长等待 15 分钟才被强杀；这是"有界"的代价，可用 `ATB_BLACKBOX_TIMEOUT_MS` 收紧（不低于 150s）。`npm test` 全量路径下 run-all 的文件级 180s 兜底仍会先于 900s 生效（SIGKILL、exit=124、非零退出），诚实性不受影响。
- 预算行输出在摘要行之前，不解析既有摘要契约（`Blackbox summary: ...` 末行语义不变）。
- 纯函数默认值基于当前实测（95 例 134–146s）；用例持续增长时 `perFile × 文件数` 自动扩展，越过 900s 封顶属预期再评估点。
