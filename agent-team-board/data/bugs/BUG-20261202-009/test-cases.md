# 测试用例 — BUG-20261202-009 定时任务变异测试跑绿：SC-02（变异阶段对只删用例的既有文件误报跑绿）

## 用例统计

本单要验证的行为（预期行为编号见 [README](./README.md)）共 **1 条红灯用例**；另有 4 条护栏用例引用既有测试文件（现有行为不变，防止修复时误放宽，按规则不登记进条目用例）。

- 测试文件：`scripts/tests/ui/tasks/cron-mutation-bug-20261202-009.test.mjs`（本单新增）
- 入口分区：`ui/`——经 lite 看板装配真实启动 `atb serve` 并导航到业务首页（`http://127.0.0.1:{port}/?project=/mock/project`），定时任务经看板 HTTP 接口 `POST /api/cron-tasks` 创建，变异阶段走 cron-tasks.mjs 的真实调度、Git 基线工作区与复验进程链路。
- 调用的 helper 链：`i_openBoard` / `i_boardData` / `i_item`（`scripts/tests/lib/lite-board.mjs`，看板页面与内存卷装配）、`i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`，内存 Git 操作面）、`mgr`（`litenvi-node/lite-cmd-mgr.mjs`，npm / node 命令替身）、`liteTimer`（`litenvi-node/lite-timer.mjs`，虚拟时钟推演定时触发与昨日窗口）、`register` 加载钩子（向 cron-tasks.mjs 预置 lite-timer 导入，与既有 `cron-mutation-req-20261127-001.test.mjs` 同一装配）。
- 环境边界说明：唯一定制的边界是复验子进程——`node --test` 一律回绿 TAP（模拟基线上实现齐备、复验全绿）。变异阶段本身（候选选取、基线工作区检出、三轮复验、提单归属、Bug 落盘）全部走真实生产代码，Git 仓库是真实内存 Git，不用业务替身。

| 预期行为 | 用例编号 | 数量 | 当前结果 |
| --- | --- | --- | --- |
| EXPECT-01 只删除或未改用例的既有文件，不作为跑绿核验对象 | SC-BUG01 | 1 | 红灯（当前代码把该文件判 stable-green、自动提 Bug、本轮 failed） |
| EXPECT-02 新增或断言有变更的用例仍照常核验 | 护栏（不登记） | — | 绿灯（既有行为） |
| EXPECT-03 三轮复验、不稳定与未核验口径不变 | 护栏（不登记） | — | 绿灯（既有行为） |

**用例影响**：核查了变异阶段既有用例 `scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`（SC-MUT-01 至 SC-MUT-06）与相关定时任务用例（`cron-footer-bug-20261201-004`、`cron-truncated-output-bug-20261201-003`）。这些用例全部只覆盖「昨日合入新文件 / 无合入 / 工作区失败 / 红绿混合 / 加载失败」场景，没有任何用例覆盖「基线已含该文件、窗口内仅删除用例」的场景——即本单新行为，无既有断言与之冲突。因此**没有需要修订的既有用例**，本轮只新增测试文件，不修改任何既有测试。

**护栏对照**（EXPECT-02 / EXPECT-03，执行命令相同）：

| 护栏点 | 既有用例（文件 / 方法） | 对应预期 |
| --- | --- | --- |
| 新文件三轮全绿仍提 Bug | `scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` / `testStableGreen`（SC-MUT-03） | EXPECT-02 |
| 红绿混合记不稳定 | 同上 / `testMixedMutation`（SC-MUT-05） | EXPECT-03 |
| 加载失败记未核验 | 同上 / `testLoadingFailure`（SC-MUT-06） | EXPECT-03 |
| 工作区失败记未核验、无合入跳过 | 同上 / `testUnavailableBaseline`（SC-MUT-04）、`testSkipMutation`（SC-MUT-02） | EXPECT-03 |

**运行命令**（在条目工作区根执行）：

```bash
# 本单用例（红灯：修复前应见 ERR_ASSERTION 断言失败，而非加载错误）
node --test scripts/tests/ui/tasks/cron-mutation-bug-20261202-009.test.mjs
# 护栏（既有变异用例应保持全绿）
node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/ui/tasks/cron-mutation-bug-20261202-009.test.mjs --max-warnings 0
```

**当前红绿结果**（分析阶段）：SC-BUG01 红灯 1 条（首断言「不得判 stable-green」失败，代码 ERR_ASSERTION，属真实断言红灯而非装配失败）；护栏文件未在本轮执行（既有用例最近一次全量运行中为通过状态，本轮未改动它们）。lint 0 错误 0 警告。

**未覆盖范围**：

- EXPECT-01 中「跳过原因可读」的具体文案：跳过记录的落点与形态（整体 skipped 还是逐文件记录）由开发实现定，红灯用例只断言核心合同（不判 stable-green、不提 Bug、本轮通过），文案断言留给开发补用例。
- 待确认建议（混合文件只按新增用例判定、提单按窗口提交归属）：未登记用例，人工确认范围后再议。
- 真实多轮定时的时序类分支（触发中终止、账本并发追加）：与本单改动无交叠，沿用既有机制，不凭空造用例。

## 具体用例

### EXPECT-01 只删除或未改用例的既有文件，不作为跑绿核验对象

#### 正常流程

##### SC-BUG01 基线已含实现与用例、窗口内仅删除用例时，不判稳定跑绿、不提 Bug、本轮通过

- 对应预期：EXPECT-01 主场景，复刻 BUG-20261202-009 的真实事故链路（基线 c47c9d4d 已含 REQ-20261130-002 实现与测试，窗口内 2b524e25 只删除 SC-18）。
- 前置数据：内存 Git 仓库基线提交（昨日 0 点前）含两用例测试文件 SC-DEL-01、SC-DEL-02；看板有已完结条目 REQ-20261101-003（文件名含其编号，对齐真实事故的按文件名归属路径）；昨日窗口内另一分支只删除 SC-DEL-02 并快进合入 dev；`node --test` 替身一律回绿 TAP。
- 真实入口操作：`POST /api/cron-tasks` 创建「昨日集成核验」任务（timezone Asia/Shanghai）→ 虚拟时钟推进到期触发 → 等运行落定终态（含变异阶段）。
- 预期与观测位置（三条断言当前全部红灯）：
  - 变异结果明细（`runtime/cron/runs.json` 的 `mutation.results`）中该文件不得出现 `stable-green` 记录；
  - `data/bugs/` 下不得新建变异跑绿 Bug（运行前无 Bug，运行后仍为空）；
  - 运行终态为通过（`status` 为 `ok`），摘要不得因该文件判失败。
- 实际文件/方法：

```code-ref-js
{ "path": "scripts/tests/ui/tasks/cron-mutation-bug-20261202-009.test.mjs", "method": "test_SC_BUG01_窗口内仅删除用例的既有文件不判稳定跑绿不提_Bug" }
```
