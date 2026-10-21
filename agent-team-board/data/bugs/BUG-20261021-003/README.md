# BUG-20261021-003 Subcutaneous 固定整套超时导致有效用例集被截断

- 状态：in-progress（已认领实施）
- 归属：独立 Bug
- 引入来源：REQ-20261021-002（其引入的黑盒聚合入口 `scripts/tests/blackbox.test.mjs` 将子进程 spawnSync 固定为 150000ms，见其 design.md 复验记录"85 例全部通过后被入口固定 150s 超时截断"）
- 创建：2026-10-21T05:56:55.078Z

## 现象

Subcutaneous（黑盒）聚合入口硬编码 150000ms，总计95例时运行时长已接近上限。本轮独立插桩执行134.06秒完成95例（93通过、2既有缺陷失败）；全量首轮145.58秒同样完成95例；自动重试在150秒被spawnSync ETIMEDOUT截断，末尾统计正确显示unavailable。REQ-20261021-003中也记录过整套超时。应核验并提供与用例规模/运行模式匹配的有界超时策略，保留异常非零退出和不完整统计提示，不能通过伪造计数或跳过用例处理。证据位于REQ-20261021-004/full-execution-output.txt；本轮仅登记，不修改正式入口时限。

## 复现步骤

1. `cd /Users/adichou/Documents/src/agent-team-board`
2. `ATB_BROWSER_CHANNEL=chrome npm exec --package=node@24 -- node --experimental-vm-modules scripts/tests/blackbox.test.mjs`
3. 观察：95 例完整执行需 134–146s，贴近入口内层 `timeout: 150_000`（`scripts/tests/blackbox.test.mjs` 聚合分支）；机器稍慢或 `npm test`（run-all）触发单文件重试轮时，子进程在 150s 被 spawnSync ETIMEDOUT 强杀，末行输出 `Blackbox summary: unavailable (execution did not produce a complete summary)`，退出码非零，该轮计数丢失。

## 期望行为

- 聚合入口的整套超时随 `blackbox/` 目录下测试文件数线性扩展（基础开销 + 每文件预算），不再是固定 150000ms；正常规模（13 文件 / 95 例，实测 134–146s）下首轮与重试轮都能完整执行。
- 超时始终有界：下限保底（浏览器冷启动开销）、上限封顶；支持 `ATB_BLACKBOX_TIMEOUT_MS` 环境覆盖但同样受上下限约束，非法值回退规模预算。
- 超预算时行为保持诚实：异常非零退出、末行 `Blackbox summary: unavailable ...`，不伪造计数、不跳过用例。
- 入口启动时输出预算规模行，便于核验当前策略取值。

## 验收标准

- [ ] `scripts/tests/blackbox.test.mjs` 导出纯函数 `timeoutBudgetMs(fileCount, env)` 与常量 `BLACKBOX_TIMEOUT_LIMITS`；spawnSync 超时取自该函数。
- [ ] 规模预算：base + perFile × 文件数（默认 60s + 30s/文件 → 13 文件 450s），下限 150s、上限 900s。
- [ ] `ATB_BLACKBOX_TIMEOUT_MS` 合法数值覆盖生效；非数字/非正数回退规模预算；覆盖值同样 clamp 到 [150s, 900s]。
- [ ] 聚合入口运行时输出预算规模行；正常路径完整执行并输出真实统计；ETIMEDOUT 路径维持非零退出 + unavailable 摘要（该路径行为由 REQ-20261021-002 真实复验记录覆盖，本单以单元与入口集成用例回归）。
- [ ] 既有合同测试 BB-REPORTER-01 的导出清单期望同步更新。
