# BUG-20261216-004 用例清单

本单修复「AI 开发调度核对把已收尾失败运行永判异常相位且无解除出口」：已收尾（终态）的 failed+safeToContinue=false 运行不再让并发核对停在 needs_attention；串行项目暂停如实呈现并给出真实解除入口 `atb loop resume`；解除后调度恢复、历史账本原样保留。本文先给出用例统计、影响与执行事实，再按预期行为（EXPECT-01 ~ EXPECT-03）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：3 条登记用例（黑盒：从 `atb loop check` / `atb loop next` / `atb run receipt` / `atb loop resume` 真实 CLI 入口驱动，经 mock agent 在内存 Git 世界完整执行；核对 check 响应、实施锁文件、运行账本三处独立事实），全部为本轮新登记，登记时全部红灯（ERR_ASSERTION，红灯点见「红灯与执行事实」）。另有 2 条护栏用例 SC-G1 / SC-G2 随同文件守护「边界与不变式」，按「护栏用例不登记」口径不列入登记、不计入总数。
- **用例分组**：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-03。每项预期行为一条专用用例，三例红点互不重叠：SC-01 红在并发核对误判异常相位，SC-02 红在串行核对漏报暂停且提示无出口，SC-03 红在解除入口不存在。
- **测试文件与方法**：`scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs`：`testFinalizedFailedRunNotFlaggedAbnormal`（SC-01）、`testPausedProjectNoticeNamesRealExit`（SC-02）、`testLoopResumeReleasesPauseAndRestoresScheduling`（SC-03）、`testUnfinishedAbnormalPhaseStillFlagged`（SC-G1，护栏不登记）、`testSafeFailedCloseoutDoesNotPause`（SC-G2，护栏不登记）。
- **分区与入口**：bin 分区（`scripts/tests/bin/tasks/`），被测入口为 package.json bin 声明的 `scripts/atb.mjs`（经 mock agent 以虚拟子进程执行 `node scripts/atb.mjs`，与同目录 `dev-loop-concurrency-req-20261212-001.test.mjs` 同一装配方式）；helper 链：`i_createMockAgent`（scripts/tests/lib/mock-agent.mjs）→ litenvi-node 虚拟子进程完整执行真实 CLI。
- **环境与边界**：litenvi-node lite 链（lite-fs 内存卷 + lite-child_process + lite-process + lite-cmd-git 真 Git + lite-os），零真实 OS 进程。SC-01 用按真实事故账本字段形状（run-20261215-1045）种入的已收尾失败运行（内存卷夹具装配，模拟中断残留）；SC-02 / SC-03 用真实 CLI 收尾路径制造暂停现场（loop next → claim → run receipt failed）。世界并发度：SC-01 / SC-G1 / SC-G2 不写派发设置（取缺省 3 的并发模式，异常判定所在分支）；SC-02 / SC-03 显式写 `codex.devConcurrency: 1`（串行模式，项目暂停真实落占用的模式）。npm 边界不装配——本单路径（领取、失败回执、核对、解除）不触发 npm。不 Mock 业务函数、不预置业务结果；断言不采信 CLI 自述文本中的成功字样，以 check 响应、锁文件与运行账本交叉核对。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 ~ SC-03（本单新增 3 条） | `scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs` 上列 3 个方法 | 落实 EXPECT-01 ~ EXPECT-03 全部新行为 | 已收尾失败运行的异常判定（不再误判）、暂停呈现（串行核对如实 needs_attention）、解除出口（loop resume 存在且可执行） | 新增：现有实现把已收尾运行永判异常、串行核对漏报暂停、解除入口不存在，与本单预期相悖 | 见下方「运行命令」 |
| SC-G1、SC-G2（本单新增护栏，不登记） | 同文件 `testUnfinishedAbnormalPhaseStillFlagged`、`testSafeFailedCloseoutDoesNotPause` | 边界与不变式：真未收尾相位仍核对、安全失败不暂停不列异常 | 登记时即为绿（现行正确行为），守护本单修复不弱化这两层 | 新增（护栏）：防开发时顺手把异常判定或安全路径改坏 | 同上 |
| 全仓既有用例（反查核对，无修订） | 见下方「既有用例反查」 | 无行为变化 | 既有用例没有覆盖「failed 且未带 --safe-to-continue 收尾后的核对」场景（串行失败回执用例全部带 `--safe-to-continue`；强制收尾 UI 用例世界固定并发度 1 且收尾释放实施锁） | 保留：逐项核对不受本单预期行为影响 | — |

**既有用例反查**（按被改动入口反查调用痕迹，留档）：全仓检索 `f_loopAbnormalRuns`、`异常相位`、`暂停→恢复`、`项目已暂停`、`safeToContinue`、`--result failed`（测试目录），命中并逐一核对的处理：

- `scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs`：6 例全走 reported 上报与合回路径，无 failed 回执、无异常相位断言——不受影响。
- `scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs`：SC-03/SC-04 强制收尾已认领运行后断言 check=continue——强制收尾释放实施锁、无暂停标记；其世界并发度固定 1（`f_openTask`），串行核对不查异常清单，收尾后也无在途——不受影响。
- `scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`：失败回执（第 521 行等）全部带 `--safe-to-continue`（safe=true 不落暂停、不列异常）；其余为 blocked / reported——不受影响。
- 其余 `--result failed` 命中（`worktree-lifecycle`、`parked-flag-layout`、`parked-return-flag`、`worktree-drawer`、`confirm-cancel-return-planned` 等）均为 blocked+safe 或 manual 运行——不涉本单改动面。
- 无任何既有用例断言 `i_implAttentionError` 文案（含「暂停→恢复」「项目已暂停」）——文案重写无既有断言需要同步。

### 运行命令

```bash
# 本单 3 条登记用例（登记时全部红灯；修复后应全绿）+ 2 条护栏
node --test scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不改规则；与全仓 lint 同口径）：

```bash
npm run lint
```

### 红灯与执行事实（2026-12-16 分析轮）

- 本单 3 条登记用例实测全部红灯（ERR_ASSERTION，非环境错误），红灯点与本单缺陷一一对应：SC-01 红在「已收尾失败运行不应让核对停在 needs_attention」，实测 notice 原样复现事故文案（「运行 run-20261008-9001（REQ-20261216-101，owner w1，failed） 处于收尾未完成的异常相位……命令行收尾：atb run receipt …」），`nextAction` 实为 needs_attention、期望 continue；SC-02 红在同点镜像（串行暂停现场 `nextAction` 实为 continue、期望 needs_attention，提示缺 `loop resume`）；SC-03 红在「atb loop resume 应真实存在且退出码 0」，实测报「未知子命令 loop resume」。实际执行：`node --test scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs` 退出码 1，3 fail / 2 pass（SC-G1、SC-G2 护栏为绿）。
- 本单新文件 lint（`npm run lint`，`--max-warnings 0`，全仓口径）0 错误 0 警告。

### 未覆盖范围

- **并发模式下失败回执的项目暂停从未生效**（相邻缺陷，待人工决定是否单独登记）：`f_holdImplAttention` 在运行相位写为终态之后才按在途过滤并发位，必然落空——并发模式失败收尾后项目并不真暂停。本单不改该行为（改它意味着并发失败收尾从「不锁项目」变为「硬暂停项目」，属行为扩大），详见 design.md「风险与边界」；本单交付的 `atb loop resume` 与文案修正已为其备好解除出口。SC-02 / SC-03 因此选择串行世界（暂停真实落占用的模式）验证暂停呈现与解除。
- **并发模式核对对暂停的呈现**：并发分支的 `paused?.attention` 检查保留现状；由于上述相邻缺陷，并发模式实际没有可呈现的暂停现场，本单不在并发世界断言暂停提示。
- **任务面板渲染**：本单无新增界面控件，面板按现行方式呈现 status 与 notice 文本（README「界面展示」），不在本单断言。
- **批次时代遗留暂停占用**（带 batchId 的 attention）：升级前存量，本单解除谓词明确不碰，不设用例。
- **loop resume 的人工专属语义**：与 loop abort 同级不设拦截（README 边界与不变式）；是否收紧为面板人工专属属后续需求，不在本单用例范围。

## 具体用例

### EXPECT-01 已收尾的失败运行不再判为「收尾未完成的异常相位」：【前置环境】并发度大于 1 的项目存在一条已收尾的失败运行（phase=failed、safeToContinue=false、有回执与 finishedAt、工作区已停放），无在途运行、无真未收尾异常相位、实施占用无暂停标记。【操作或触发】执行 atb loop check，随后 atb loop next。【预期结果】该运行不再被列为异常相位：check 不再因此返回 needs_attention（本场景为 continue、status=idle），提示中不再出现「收尾未完成的异常相位」表述，也不再建议对它执行 atb run receipt；loop next 能正常领取队列条目——调度不再被历史账本挡住。已收尾运行自身的账本（phase、safeToContinue 留痕）原样保留，不被复活或改写。

核心场景：现有实现把这条终态运行列为「异常相位」并建议 `atb run receipt`（对已收尾运行必然被拒的死路出口），实测红灯复现了事故提示原文；修复后核对回 continue、领取恢复、账本留痕不动。异常账本用真实事故字段形状种入（夹具装配），核对入口为真实 CLI。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs","method":"testFinalizedFailedRunNotFlaggedAbnormal"}
```

#### 正常流程

##### SC-01 已收尾失败运行不再判为异常相位且调度可继续

- 准备数据：内存 Git 世界（并发度取缺省 3），队列 1 条已计划条目（REQ-20261216-101）；按真实事故账本形状种入已收尾失败运行 run-20261008-9001（phase=failed、safeToContinue=false、receipt.json、finishedAt、worktree parked）。
- 入口操作：`atb loop check --json` → `atb loop next --by w2 --json`。
- 预期：check `nextAction=continue`；notice 不含「异常相位」、不含 `atb run receipt`；loop next 退出码 0 且领到 REQ-20261216-101；run-20261008-9001 账本 phase 仍为 failed、safeToContinue 仍为 false（独立读运行账本核对，不被复活或改写）。
- 独立观测：loop check 响应、loop next 退出码与返回载荷、内存卷运行账本三处互证。

### EXPECT-02 项目暂停如实呈现，且提示指向真实可执行的解除入口：【前置环境】串行项目（开发并发度 = 1），子代理以 failed（safeToContinue=false）回执收尾，实施占用带暂停标记（impl.lock 的 attention: true）。【操作或触发】执行 atb loop check；此时 atb loop next / claim 被拒。【预期结果】暂停未解除期间，check 如实返回 needs_attention（不再谎报 continue），提示说明项目暂停（定位到来源运行编号与条目、带原因），并给出真实存在的解除入口 atb loop resume（附需先人工核对遗留改动的说明）；领取被拒的错误说明给出同一出口；两条提示都不再引用已随批次机制移除的「暂停→恢复」路径，不出现「批次 未知」这类无效定位，也不把 atb run receipt 当已收尾运行的出口。

异常流程：暂停是真实存在的阻塞（全部实施入口被拒），核对却谎报 continue、被拒提示指向已移除的「暂停→恢复」死路。修复后两处提示一致且可执行；暂停未解除期间 needs_attention 不消失（不谎报正常）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs","method":"testPausedProjectNoticeNamesRealExit"}
```

#### 异常流程

##### SC-02 项目暂停如实呈现并指向真实解除入口

- 准备数据：内存 Git 世界（串行，`codex.devConcurrency: 1`），队列 2 条已计划条目；子代理经真实入口失败收尾（loop next → claim → `atb run receipt <RUN-ID> --result failed --reason "环境级失败（样例）"`）。
- 入口操作：`atb loop check --json` → `atb loop next --by w2 --json`。
- 预期：装配基线 impl.lock `attention=true`（独立读锁文件核对）；check `nextAction=needs_attention`；notice 匹配 `loop resume`、含来源运行编号，不匹配「暂停→恢复」、「批次 未知」、`atb run receipt`；loop next 退出码非 0 且错误说明匹配 `loop resume`。
- 独立观测：impl.lock 文件、loop check 响应、loop next 退出码与错误输出三处互证。

### EXPECT-03 解除入口真实可执行并恢复调度：【前置环境】同 EXPECT-02（串行项目、项目暂停中）。【操作或触发】人工核对遗留改动后执行 atb loop resume --reason "<核对结论>"；随后 loop check、重复执行一次 loop resume、loop next。【预期结果】resume 退出码 0，实施占用的暂停标记解除；loop check 不再因暂停返回 needs_attention（无其他异常时恢复 continue）；loop next 能正常领取队列条目；已收尾失败运行的账本原样保留（phase、safeToContinue 不被复活或改写，历史可查）；重复执行 loop resume 幂等（退出码 0、无副作用，不再出现暂停提示、不改变调度状态）。

完整解除闭环：解除 → 核对恢复 → 幂等复验 → 领取恢复 → 历史账本不动。现有实现 `loop resume` 子命令不存在（实测红灯「未知子命令」），修复后整条链路走通。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs","method":"testLoopResumeReleasesPauseAndRestoresScheduling"}
```

#### 正常流程

##### SC-03 解除入口真实可执行并恢复调度

- 准备数据：同 SC-02 的串行失败收尾暂停现场。
- 入口操作：`atb loop resume --reason "已核对遗留改动，工作区现场保留（样例）"` → `loop check` → 再次 `loop resume` → `loop check` → `atb loop next --by w2 --json`。
- 预期：首次 resume 退出码 0 且 impl.lock 删除（暂停标记解除，独立核对文件系统）；两次 check 均非 needs_attention，重复解除后 notice 无「项目已暂停」/「loop resume」字样；loop next 退出码 0 且领到 REQ-20261216-102；失败运行账本 phase/safeToContinue 逐字不变（独立读运行账本核对）。
- 独立观测：resume/check/next 退出码、内存卷实施锁与运行账本互证；不采信命令成功字样。
