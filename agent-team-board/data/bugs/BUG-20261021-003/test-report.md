# 测试报告 — BUG-20261021-003 Subcutaneous 固定整套超时导致有效用例集被截断

- 时间：2026-10-21T17:14:13.365Z
- 执行者：zcode-batch-110-8
- 测试框架：node:test
- 覆盖率：43%

## 总结

黑盒聚合入口整套超时改为规模感知有界预算(60s+30s/文件,clamp 150s~900s,ATB_BLACKBOX_TIMEOUT_MS 可覆盖并同样有界),替换固定150000ms;新增8用例全绿;子进程清理NODE_TEST_CONTEXT防用例被跳过;node@24 全量真实轮95/95通过78.72s退出0不再截断;引入来源REQ-20261021-002

## 明细

### 引入来源

REQ-20261021-002：其引入的聚合入口固定 `timeout: 150_000`，design.md 复验记录已记载"85 例全部通过后被入口固定 150s 超时截断（已登记 BUG-20261021-003）"。编号已经 `atb list` 核验存在。

### 复现与修复核验

- 修复前（登记轮，REQ-20261021-004 复核留痕）：95 例 134.06s/145.58s 贴近 150s 上限，自动重试轮被 spawnSync ETIMEDOUT 截断，末行 `Blackbox summary: unavailable ...`、退出非零。
- 修复后真实验证（本机 node@24、Chrome 无头）：
  - `ATB_BROWSER_CHANNEL=chrome npm exec --package=node@24 -- node --experimental-vm-modules scripts/tests/blackbox.test.mjs`
  - `Blackbox budget: files=12 timeout=420000ms (override: ATB_BLACKBOX_TIMEOUT_MS, bounds 150000..900000)`
  - `Blackbox summary: total=95 passed=95 failed=0 cancelled=0 skipped=0 todo=0 duration=78.72s`，exit=0
  - 预算 420s ≈ 实测时长的 5 倍余量，首轮与重试轮均不再截断；既有 2 项缺陷用例本轮亦通过（前序修复生效）。

### 单元与集成（新增 `scripts/tests/blackbox-timeout-bug-20261021-003.test.mjs`，8/8 通过）

- BB-TIMEOUT-01~06：`timeoutBudgetMs` 规模扩展（13 文件 450s）、下限 150s、上限 900s、env 合法覆盖、非法值回退、覆盖值同样 clamp。
- BB-TIMEOUT-07：入口临时副本 + 2 个瞬时用例真实运行——预算行与真实统计行（total=2 passed=2）、退出 0。
- BB-TIMEOUT-08（合同同步）：BB-REPORTER-01 导出清单期望更新为含 `timeoutBudgetMs`、`BLACKBOX_TIMEOUT_LIMITS`。
- 覆盖率：单测口径 blackbox.test.mjs 行覆盖 42.86%（reporter 与聚合执行分支由上述 node@24 全量真实轮覆盖执行）；新增纯函数 `timeoutBudgetMs` 全路径覆盖。
- 超时路径语义（ETIMEDOUT → 非零退出 + unavailable 摘要、不伪造计数）未改动，由 REQ-20261021-002 真实复验记录与本单真实验证共同保证。

### 改动文件

- `scripts/tests/blackbox.test.mjs`：新增 `BLACKBOX_TIMEOUT_LIMITS`、`timeoutBudgetMs`；聚合分支预算行输出、spawnSync 用预算超时、子进程 env 清理 `NODE_TEST_CONTEXT`（防入口被 node:test 发现执行时子用例被跳过）。
- `scripts/tests/blackbox-reporter-req-20261021-009.test.mjs`：导出清单期望同步。
- `scripts/tests/blackbox-timeout-bug-20261021-003.test.mjs`：新增测试。
