# 测试报告 — BUG-20261216-002 i18n 同族界面用例并行跑偶发失败：build-i18n-bug-20261208-001 SC-07 提交门禁缺口行英文断言 1/6 次红灯

- 时间：2026-12-16T05:23:53.895Z
- 执行者：dev-main
- 测试框架：Node.js + node:test + @playwright/test（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-002
- 上报时工作区 HEAD：a992a6ddbab5ac3d966378581020c678a0526a02

SC-07 锚点修订复核通过：锚点改用 ready 态提交门禁行（.bld-docs-gate）自动等待断言，预期 2～6 逐字保留、改动仅该测试文件 +15/-2、零业务源码与 lint 规则改动。验证：npm run lint 0 错 0 警（退出码 0）；关联用例单跑 10 轮 × 10/10 全绿；同族三文件并行 8 轮 × 21/21 全绿（原败率 1/6 场景连绿 8 轮）。引入来源：BUG-20261208-001（其 SC-07 用例把绿锚点选在 loading 态即渲染的「④ AI 翻译」按钮、锚点后紧跟一次性读取，经 atb show 核验该单存在）。

## 明细

（过程证据口径：本项目已引入 litenvi-node（v2），交付证据为 lint 退出码与本单关联用例退出码，
不跑全量；覆盖率不在此自报，统一以「npm run test:coverage」内置报告为准，仅作报告不设门槛。
以下为开发轮（owner dev-main，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-002`，
分支 `atb/BUG-20261216-002`，依赖 npm ci 装配）独立复核实测，2026-12-16。）

### 已验证

| # | 验证项 | 命令（工作区内执行） | 结果 | 判定 |
| --- | --- | --- | --- | --- |
| 1 | 改动范围 | `git diff dev...HEAD --numstat` | 仅 `scripts/tests/ui/build/build-i18n-bug-20261208-001.test.mjs` +15/-2；SC-07 六项断言对象全部保留（预期 1 升级为门禁行自动等待断言，预期 2～6 逐字未动），无 skip/todo/only；`scripts/web/`、`scripts/lib/`、lint 规则零改动 | 通过（EXPECT-02） |
| 2 | 静态检查 | `npm run lint`（`eslint . --max-warnings 0`） | 退出码 0，0 错误 0 警告 | 通过 |
| 3 | 关联用例单跑循环 | `node --test scripts/tests/ui/build/build-i18n-bug-20261208-001.test.mjs` 连跑 10 轮 | 每轮退出码 0、10/10 通过、0 失败（10/10 × 10 轮）；日志 `runtime/dispatch/runs/run-20261216-1105/dev-single-loop.log` | 通过（EXPECT-01） |
| 4 | 同族三文件并行多轮 | `node --test build-merge-warnings-bug-20261215-006.test.mjs build-i18n-bug-20261208-001.test.mjs build-deps-req-20261208-003.test.mjs` 连跑 8 轮 | 每轮退出码 0、21/21 通过、0 失败，SC-07 每轮均为 ok；登记轮原败率 1/6 的场景连绿 8 轮；日志 `runtime/dispatch/runs/run-20261216-1105/dev-parallel-loop.log` | 通过（EXPECT-03） |

预期 1～3 的验收口径（README「预期行为」节）逐项满足：修订后单跑循环全绿（本轮 10 轮）、修订不弱化验证且不外溢（+15/-2 范围核对）、同族并行多轮零红灯（本轮 8 轮）。分析轮的实测记录（修订前基线并行 8 轮全绿、机理演示、修订后单跑 10 轮 + 并行 8 轮）见 test-cases.md 执行记录表，与本轮结果一致。

### 未验证 / 阻塞项

- 无阻塞项。两项如实记录的未覆盖范围（沿 test-cases.md「未覆盖范围」节，非本单交付缺口）：
  1. 红灯按命令不可稳定复现（登记轮 1/6、分析轮与本轮基线共 16 遍未再现）——红灯证据为生产失败日志 `runtime/dispatch/runs/run-20261216-1083/parallel-run.log` 与分析轮冻结时钟机理演示，不伪造可执行红灯用例；
  2. 全仓库其他英文模式 i18n 用例的锚点形态未逐文件全量排查（抽查未见同款暴露面），如需全面体检另行登记。
- 引入来源归因：BUG-20261208-001 的 SC-07 用例写法（锚点选在 loading 态即渲染的「④ AI 翻译」按钮 + 锚点后一次性读取）；经 `atb show BUG-20261208-001` 核验该单真实存在（状态 done），来源已写入 README 头部与 design.md「引入来源（源单）」节。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T05:47:05.548Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-002 · a992a6ddbab5ac3d966378581020c678a0526a02 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-002/1797400025475-3b758fab`。
