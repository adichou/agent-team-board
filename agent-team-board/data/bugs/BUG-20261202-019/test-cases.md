# 测试用例 — BUG-20261202-019 定时任务变异测试跑绿：SC-REQ-DEMO-01（变异阶段对「删用例 + 非断言重构」的既有文件误报跑绿并冒名提单）

## 用例统计

本单要验证的行为（预期行为编号见 [README](./README.md)）共 **1 条红灯用例**；另有护栏用例引用既有测试文件（现有行为不变，防止修复时误放宽，按规则不登记进条目用例）。

- 测试文件：`scripts/tests/ui/tasks/cron-mutation-bug-20261202-019.test.mjs`（本单新增）
- 入口分区：`ui/`——经 lite 看板装配真实启动 `atb serve` 并导航到业务首页（`http://127.0.0.1:{port}/?project=/mock/project`），定时任务经看板 HTTP 接口 `POST /api/cron-tasks` 创建，变异阶段走 cron-tasks.mjs 的真实调度、Git 基线工作区与复验进程链路。
- 调用的 helper 链：`i_openBoard` / `i_boardData` / `i_item`（`scripts/tests/lib/lite-board.mjs`，看板页面与内存卷装配）、`i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`，内存 Git 操作面）、`mgr`（`litenvi-node/lite-cmd-mgr.mjs`，npm / node 命令替身）、`liteTimer`（`litenvi-node/lite-timer.mjs`，虚拟时钟推演定时触发与昨日窗口）、`register` 加载钩子（向 cron-tasks.mjs 预置 lite-timer 导入，与既有 `cron-mutation-req-20261127-001.test.mjs` 同一装配）。
- 环境边界说明：唯一定制的边界是复验子进程——`node --test` 一律回绿 TAP（模拟基线上实现齐备、复验全绿）。变异阶段本身（候选选取、基线工作区检出、三轮复验、提单归属、Bug 落盘）全部走真实生产代码，Git 仓库是真实内存 Git，不用业务替身。

| 预期行为 | 用例编号 | 数量 | 当前结果 |
| --- | --- | --- | --- |
| EXPECT-01 窗口内未触碰用例断言的文件不作核验对象（不判跑绿、不提单、运行不判失败） | SC-BUG19-01 | 1 | 红灯（当前代码把该文件判 stable-green、自动提 Bug、本轮 failed） |
| EXPECT-02 提单用例名必须是真实核验对象，不取 `cases[0]` 冒名 | 护栏（不登记） | — | 由同系列 008（SC-02）/ 011 / 013 的红灯用例覆盖，本单场景无可核验用例、根本不提单，与 EXPECT-01 同一现场验证 |
| EXPECT-03 存量用例与其实现保持有效 | 护栏（不登记） | — | 绿灯（本单分析阶段实测，见下） |

**用例影响**：核查了变异阶段既有用例 `scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`（SC-MUT-01 至 SC-MUT-06）与同系列已登记用例（BUG-20261202-009 SC-BUG01 纯删除形态、BUG-20261202-010/012 装配迁移形态、BUG-20261202-013/014/015 搬迁形态）。既有覆盖没有一条针对「窗口变更 = 删除用例 + import/常量非断言重构、存量用例块逐字未动」的形态——本单正是该形态（REQ-20261130-004 提交 2b524e25 对 req-ui-demo.test.mjs 的实际触达），文件级判定下用例块比对若被「文件有非用例行改动」绕过仍会误报。因此**没有需要修订的既有用例**，本轮只新增测试文件，不修改任何既有测试。

**护栏对照**（执行命令相同，不登记进条目用例）：

| 护栏点 | 既有用例（文件 / 方法） | 对应预期 |
| --- | --- | --- |
| 演示页实现齐备时 SC-REQ-DEMO-01…04 保持通过 | `scripts/tests/ui/requirements/req-ui-demo.test.mjs` / `test_SC_REQ_DEMO_01_浏览只读与编辑拖拽`（及 02–04） | EXPECT-03 |
| 真实新增用例三轮全绿仍提 Bug | `scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` / `testStableGreen`（SC-MUT-03） | EXPECT-02 |
| 红绿混合 / 加载失败 / 无合入口径不变 | 同上 / `testMixedMutation`、`testLoadingFailure`、`testSkipMutation` | EXPECT-03 |
| 提单用例名必须是真实核验对象 | `scripts/tests/ui/tasks/cron-mutation-bug-20261202-009.test.mjs` 同系列及 008 SC-02 | EXPECT-02 |

**EXPECT-03 的分析阶段实测记录**（本单工作区，2026-12-02）：

1. 实现齐备时：`node --test --test-name-pattern "SC-REQ-DEMO-01" scripts/tests/ui/requirements/req-ui-demo.test.mjs` → `ok 1`（pass 1 / fail 0）；
2. 变异实证：把演示页拖拽门控改坏（ui-demo.html `pointerdown` 回调去掉 `editBox.checked` 判断，浏览模式可拖拽）后复跑同一命令 → `not ok 1`（fail 1）——用例能抓到实现破坏；
3. `git checkout --` 还原演示页后工作区干净，用例恢复通过。

这直接反证了自动登记时「用例没有验证到当日合入的实现」的说法：SC-REQ-DEMO-01 有效性成立，误报出在变异阶段的核验对象口径。

**运行命令**（在条目工作区根执行）：

```bash
# 本单用例（红灯：修复前应见 ERR_ASSERTION 断言失败，而非加载错误）
node --test scripts/tests/ui/tasks/cron-mutation-bug-20261202-019.test.mjs
# 护栏（既有变异用例应保持全绿）
node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs
# 被点名用例护栏（实现齐备应全绿）
node --test scripts/tests/ui/requirements/req-ui-demo.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/ui/tasks/cron-mutation-bug-20261202-019.test.mjs --max-warnings 0
```

**当前红绿结果**（分析阶段）：SC-BUG19-01 红灯 1 条（首断言「不得判 stable-green」失败，ERR_ASSERTION，实际值 true≠false；夹具账本同时复现了事故三特征——stable-green、`cases[0]` 冒名提单、itemId=null，属真实断言红灯而非装配失败）。护栏文件未在本轮改动；req-ui-demo.test.mjs 的 SC-REQ-DEMO-01 已按上文实测通过。lint 0 错误 0 警告。

**未覆盖范围**：

- EXPECT-01 中「跳过原因可读」的具体文案：跳过记录的落点与形态由开发实现定，红灯用例只断言核心合同（不判 stable-green、不提 Bug、本轮通过），文案断言留给开发补用例。
- EXPECT-02 的「按窗口提交主题归属条目」增强（010 方向）：本单场景不提单，不涉及；该口径由 010 的用例覆盖，本单不重复登记。
- SC-REQ-DEMO-02…04 的逐条变异实证只做了 SC-REQ-DEMO-01（被点名用例）；其余三条同文件同机理，护栏由既有全量测试保障，不逐条造变异实验。

## 具体用例

### EXPECT-01 窗口内未触碰用例断言的文件不作核验对象

#### 正常流程

##### SC-BUG19-01 基线已含实现与用例、窗口内仅删用例并做非断言重构时，不判稳定跑绿、不提 Bug、本轮通过

- 对应预期：EXPECT-01 主场景，复刻 BUG-20261202-019 的真实事故链路（基线 c47c9d4d 已含 REQ-20260928-002 的演示页实现与 SC-REQ-DEMO-01…05，窗口内 2b524e25 删除 SC-REQ-DEMO-05 并重构 import/常量，SC-REQ-DEMO-01 用例块逐字未动）。
- 前置数据：内存 Git 仓库基线提交（昨日 0 点前）含两用例测试文件 SC-KEEP-01、SC-DROP-02（外加 litenvi import 与常量行）；看板有已完结条目 REQ-20261101-003；昨日窗口内另一分支删除 SC-DROP-02、去掉 import、改写常量值（SC-KEEP-01 逐字不变）后快进合入 dev；测试文件名不带条目编号（复刻真实事故的归属缺口——提单 itemId=null 写「未定位」）；`node --test` 替身一律回绿 TAP（首条 ok 即事故中被冒名的存量用例）。
- 真实入口操作：`POST /api/cron-tasks` 创建「昨日集成核验」任务（timezone Asia/Shanghai）→ 虚拟时钟推进到期触发 → 等运行落定终态（含变异阶段）。
- 预期与观测位置（三条断言当前全部红灯）：
  - 变异结果明细（`runtime/cron/runs.json` 的 `mutation.results`）中该文件不得出现 `stable-green` 记录；
  - `data/bugs/` 下不得新建变异跑绿 Bug（运行前无 Bug，运行后仍为空——不产生「存量用例被冒名」的误报单）；
  - 运行终态为通过（`status` 为 `ok`），摘要不得因该文件判失败。
- 实际文件/方法：

```code-ref-js
{ "path": "scripts/tests/ui/tasks/cron-mutation-bug-20261202-019.test.mjs", "method": "test_SC_BUG19_窗口内仅删用例与非断言重构时不判稳定跑绿不提单" }
```
