# BUG-20261218-013 用例清单

本单修复「同机多构建并存时，调度执行（合回 / 全量测试发起 / 自动提交）不校验构建一致性，提示词又用裸 `atb` 把构建选择交给 PATH，health 的 version 写死 0.1.1 无法区分两份代码」：四个调度执行入口在执行前校验执行构建与项目（或承载它的看板服务）同源，不一致就拒绝并点名两侧构建根；health 下发构建身份与真实版本；提示词指令统一为生成方构建的 node 绝对入口。本文先给出用例统计、影响与执行事实，再按预期行为（EXPECT-01 ~ EXPECT-05）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：7 条登记用例（黑盒：全部从真实 CLI 入口 / 真实看板服务公开接口驱动完整生产逻辑，核对命令退出码与文案、Git 提交、npm 命令账本、loop check 响应、health 载荷五处独立事实），全部为本轮新登记，登记时全部红灯（ERR_ASSERTION，红灯点见「红灯与执行事实」）。另有 2 条护栏用例（G1 普通项目无服务时行为不变、G2 服务同源时放行）随同文件守护放行边界不变式，按「护栏用例不登记」口径不列入本单登记、不计入总数。
- **用例分组**：EXPECT-01 → SC-05；EXPECT-02 → SC-01（loop mergeback）、SC-02（run autocommit）、SC-03（串行上报即合回的回执）、SC-07（loop fulltest --rerun）；EXPECT-03 → SC-04；EXPECT-04 → SC-06；EXPECT-05 → 豁免专用用例：放行边界属行为不变式（同源 / 无冲突一律放行），登记要求红灯与「行为不变」矛盾——由本文件两条不登记护栏（G1 / G2）与下方影响表中全部既有用例继续全绿共同守护。
- **测试文件与方法**：`scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs`：`testMergebackRefusedForForeignBuildOnAtbRepo`（SC-01）、`testRunAutocommitRefusedForForeignBuildOnAtbRepo`（SC-02）、`testSerialReceiptMergeRefusedForForeignBuildOnAtbRepo`（SC-03）、`testMergebackRefusedWhenBoardServiceIsAnotherBuild`（SC-04）、`testLoopPromptCommandsUseInvokerBuildEntry`（SC-06）、`testFulltestRerunRefusedForForeignBuildOnAtbRepo`（SC-07）、`testMergebackUnchangedForPlainProjectWithoutService`（G1，护栏不登记）、`testMergebackProceedsWhenBoardServiceMatchesBuild`（G2，护栏不登记）；`scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs`：`testHealthExposesBuildIdentityAndRealVersion`（SC-05）。
- **环境与边界**：litenvi-node lite 链（内存卷 + lite-child_process + lite-cmd-git 真 Git + lite-http / lite-server 内存网络），经 mock agent 完整执行 atb CLI；npm run lint / npm test 边界用用户级命令装配（退出码与输出可配置），命令账本（次数 / argv / 工作目录）作外部命令观测面。「异构构建」用真实仓库根（lite-fs 黑名单排除走真实盘）与内存卷里的样例项目根天然构成两份不同构建——本体项目样例按识别标记装配（清单名 agent-team-board + scripts/atb.mjs + scripts/lib + skills/），不复制任何 ATB 源码；假看板服务经 lite-server 虚拟服务挂在 127.0.0.1:8888（不绑真实 socket，不与开发机常驻看板撞口）；全文件 lite-http t_mock，健康探测不触真实端口。不 Mock 业务函数、不预置业务结果。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 ~ SC-04、SC-06、SC-07（本单新增 6 条） | `build-consistency-bug-20261218-013.test.mjs` 上列 6 个方法 | 落实 EXPECT-02 / EXPECT-03 / EXPECT-04 新行为 | 调度执行入口的前置校验（谁执行、与谁同源、拒绝文案要素）与提示词入口形态 | 新增：现有实现无任何构建校验、提示词用裸 `atb` 入口，与本单期望行为相悖 | 见「运行命令」 |
| SC-05（本单新增） | `build-consistency-health-bug-20261218-013.test.mjs` 的 `testHealthExposesBuildIdentityAndRealVersion` | 落实 EXPECT-01 新行为 | health 载荷新增 build 字段、version 改真实版本 | 新增：现行 version 写死 0.1.1、无 build 字段 | 见「运行命令」 |
| dev-loop-fulltest-bug-20261212-010（全部 7 例）、dev-loop-fulltest-autocommit-bug-20261217-015、dev-loop-concurrency-req-20261212-001、mergeback-rerun-failed-bug-20261217-014、dev-loop-fulltest-rerun-req-20261214-007、dev-loop-fulltest-pretest-fail-bug-20261217-013、deferred-mergeback 系列、loop-check-oversize-bug-20261217-001、mergeback-env-atbdir-bug-20261217-026、swift-mode-routing-req-20261216-012 等全部 loop mergeback / run autocommit / loop fulltest / run receipt 既有用例 | 各自文件 | EXPECT-02 / EXPECT-03 的放行边界 | 这些用例的项目根 package.json name 均为 'demo'（非 agent-team-board，本体项目校验不触发）；世界未在 8888 / 7777 挂看板服务（服务校验探测不到，放行）；修复实现经 lite-http 门面探测，未 t_mock 的世界转发真实 node:http，开发机上即便有真实 8888 / 7777 常驻看板，其 projects 列表也不含临时目录项目，仍放行 | 不修订：逐条核对均落放行边界；修复后应保持全绿（回归面） | 抽样实测（见「红灯与执行事实」）：dev-loop-fulltest-bug-20261212-010、dev-loop-fulltest-autocommit-bug-20261217-015 |
| dev-loop-prompt-parallel-fill-req-20261216-011（提示词用例） | 同上文件 | EXPECT-04 入口形态变化 | 其断言针对并行表述与串行旧句，未断言裸 `atb loop mergeback` / `atb loop fulltest` 字样 | 不修订：入口改 `node <路径>` 后既有断言全部仍成立（本轮实测全绿佐证） | 见「红灯与执行事实」 |
| ui/board 读 /api/health 的既有用例（board-confirm-ledger、confirms-legacy-cache、serve-assembly 系列等） | 各自文件 | EXPECT-01 载荷变化 | 新增 build 字段为增量；version 改值——全仓检索无任何既有用例断言 0.1.1，既有用例只断言 pid / startedAt / projects 等字段 | 不修订 | 全仓 grep 证据（无 0.1.1 断言）；修复后全量回归复核 |

### 运行命令

```bash
# 本单 7 条登记用例（登记时全部红灯；修复后应全绿）
node --test scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs
node --test scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs
# 放行边界回归面抽样（修复后应保持全绿）
node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不改规则）：

```bash
node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs
```

### 红灯与执行事实（2026-12-18 分析轮，工作区实测）

- 本单 7 条登记用例实测全部红灯（ERR_ASSERTION，非环境错误），红灯点与本单缺陷一一对应：SC-01 / SC-03 / SC-04 / SC-07 合回 / 回执 / 复测照常执行（退出码 0、merged=1 / committed、npm test 已发起留痕 passed）；SC-02 lint 修复后 autocommit 重试照常合入成功（退出码 0、工作区被合回删除）；SC-05 health.version 为写死的 0.1.1（≠ package.json 的 2.0.1）且无 build 字段；SC-06 提示词无 node 形态合回入口且裸 `atb loop mergeback` / `atb loop fulltest` 仍在。合跑结果：9 tests / 7 fail（SC-01 ~ SC-04、SC-06、SC-07、SC-05）/ 2 pass（G1 / G2 护栏为绿）。
- 放行边界回归面抽样实测：dev-loop-fulltest-bug-20261212-010（7 例）+ dev-loop-fulltest-autocommit-bug-20261217-015 + dev-loop-prompt-parallel-fill-req-20261216-011 共 14 例全绿——普通项目（name=demo）与提示词既有断言均不受本单规格影响。
- 两个新文件 lint（`--max-warnings 0`）0 错误 0 警告。
- 夹具要点（供开发轮复核）：项目清单带 lint 脚本（`node -e "0"`）使合回前验证真实执行 `npm run lint`（与 dev-loop-fulltest-autocommit 夹具同口径）；假看板服务用 lite-server 虚拟服务形态（`listen({ virtual: true, host: '127.0.0.1', port })`）——真实 socket 绑定 8888 会与开发机常驻看板撞口（首轮实测 EADDRINUSE 证实），虚拟服务经 lite-http 内存传输按 (127.0.0.1, 8888) 精确匹配可达且零真实绑定。

### 未覆盖范围

- **本体项目 + 同源构建的放行正例**：执行构建根与项目根同源（在 ATB 仓库内用 `node scripts/atb.mjs` 操作自身）需要把真实仓库当作被测项目，会写真实仓库数据——样例世界无法构造，由护栏 G1 / G2 的放行语义与全部既有用例（均经同源路径照常执行）共同守护；开发轮实现时以 G1 / G2 与既有用例全绿作为「未误伤」证据。
- **loop check / loop next 等查询与领取命令不校验**（README 未覆盖范围已列）：不属调度执行入口，无用例。
- **显式非缺省端口服务、服务未运行的离线混用**：放行降级口径（EXPECT-03 明示），无用例。
- **notice 短入口（如「用 atb run autocommit 逐条重试」）保持裸形态**：主调度会话自身已在正确构建上，泄露路径由 EXPECT-04 提示词修复覆盖；受 2KiB 核对响应预算约束，本单不改，无用例。

## 具体用例

### EXPECT-01 构建身份与 health 下发：【前置环境】任一由本检出 server.mjs 装配的真实看板服务。【操作或触发】GET /api/health。【预期结果】version 等于构建自身 package.json 的真实版本（读不到时为 null），替代写死的 0.1.1；新增 build 字段下发构建身份 `{ root, commit, dirty }`（root 为服务构建根真实路径，与 CLI 侧同源同口径；commit / dirty 取不到时为 null）；既有字段 port / pid / startedAt / mode 保留。

核心场景：同机两份构建同版本号（package.json 都是 2.0.1）且 health version 都写死 0.1.1 时完全无法区分；构建身份是后续一切同源校验与人工排障的对照面。

```code-ref-js
{"path":"scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs","method":"testHealthExposesBuildIdentityAndRealVersion"}
```

#### 正常流程

##### SC-05 health 下发构建身份与真实版本

- 准备数据：lite-board 装配的真实看板服务（本检出的 server.mjs，业务数据在内存卷，服务源码走真实盘）；期望版本经真实盘 package.json 读取比对，不写死字面量。
- 入口操作：`GET /api/health`（environment.http.request 直调）。
- 预期：version === package.json 版本（登记时实际 0.1.1，红灯）；build 字段在位且 build.root === 本检出仓库根真实路径（登记时无 build 字段，红灯）；port / pid / startedAt / mode 保留。
- 独立观测：期望值来自真实盘 package.json 与测试文件所在检出路径两处独立事实，不采信服务自述；git 提交 / 脏标记在页面装配的内存世界取不到，按规格「取不到为 null」不断言。

### EXPECT-02 ATB 本体项目的调度执行同源校验：【前置环境】所操作项目根本身是一份 ATB 构建（package.json name 为 agent-team-board 且 scripts/atb.mjs 存在），与执行构建互为异构。【操作或触发】四个调度执行入口之一：atb loop mergeback、atb run autocommit <RUN-ID>、串行模式上报即合回的回执（atb run receipt --result reported）、atb loop fulltest --rerun。【预期结果】执行前校验执行构建根与项目根同源（构建根真实路径一致），不一致即拒绝：命令 / 回执非 0 退出，报错点名项目构建根与执行构建根（路径、git 提交与脏标记取到的才显示）并说明构建不一致、给出修正方式（在项目根用 node scripts/atb.mjs 执行同一命令，或纠正 PATH 上 atb 指向）；校验先于证据核对与任何 git 写操作——不产生合回提交、工作区保留、不发起全量测试、loop 相位与账本不变。

异常流程：旧构建（PATH 解析到的全局安装版）对本体检出执行合回验证与全量测试判定，正是事故里条目被旧逻辑稳定拦截、误判被写账本的路径——必须在执行前拦下。

```code-ref-js
{"path":"scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs","method":"testMergebackRefusedForForeignBuildOnAtbRepo"}
```

#### 异常流程

##### SC-01 本体项目上异构构建执行 mergeback 被拒绝

- 准备数据：本体项目标记的样例世界（清单名 agent-team-board + scripts/atb.mjs + scripts/lib + skills/），1 条经完整上报成为待合回的条目（并发缺省 > 1，上报只登记待合回）；npm test 装配为退出码 0（用于证明拒绝时测试进程未被发起）；执行 CLI 来自真实仓库构建。
- 入口操作：`atb loop mergeback --by merger --json`。
- 预期：非 0 退出；文案含项目根路径（项目构建根）、真实仓库根（执行构建根）与「构建」字样；dev HEAD 不变（git rev-parse 独立观测）；npm 命令账本中 test 调用 0 次；loop check 的 nextAction 保持 mergeback、待合回运行保持 pending。
- 独立观测：退出码与文案、Git rev-parse、npm 命令账本、loop check 响应四处互证。

```code-ref-js
{"path":"scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs","method":"testRunAutocommitRefusedForForeignBuildOnAtbRepo"}
```

#### 异常流程

##### SC-02 本体项目上异构构建执行 autocommit 重试被拒绝

- 准备数据：本体项目标记的串行世界（派发设置并发度 1），项目清单带 lint 脚本，npm run lint 装配为失败——首轮回执的合回前验证失败、工作区保留、回执仍退出 0；随后把 lint 改为通过（用例中途改装配 state，模拟开发者修复）。
- 入口操作：`atb run autocommit <RUN-ID> --json`。
- 预期：非 0 退出；文案点名两侧构建根并含「构建」；lint 命令账本恰 1 次（首回合回用过）——校验发生在合回前验证之前，重试不再执行验证；dev HEAD 不变；工作区保留（fs 存在性独立观测）。
- 独立观测：退出码与文案、npm 命令账本（lint 次数）、Git rev-parse、内存卷文件存在性四处互证。

```code-ref-js
{"path":"scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs","method":"testSerialReceiptMergeRefusedForForeignBuildOnAtbRepo"}
```

#### 异常流程

##### SC-03 本体项目上异构构建的串行合回回执被拒绝

- 准备数据：本体项目标记的串行世界（并发度 1），lint / npm test 均装配为通过（若不拦截，回执将内联合回并删除工作区）。
- 入口操作：loop next → claim → 工作区写实现文件 → report → `atb run receipt <RUN-ID> --result reported --json`。
- 预期：回执非 0 退出；文案点名两侧构建根并含「构建」；dev HEAD 不变；工作区保留；npm test 账本 0 次（串行模式合回后才会发起全量测试，合回未发生即不应发起）。
- 独立观测：退出码与文案、Git rev-parse、内存卷工作区存在性、npm 命令账本四处互证。

```code-ref-js
{"path":"scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs","method":"testFulltestRerunRefusedForForeignBuildOnAtbRepo"}
```

#### 异常流程

##### SC-07 本体项目上异构构建执行 fulltest 复测被拒绝

- 准备数据：本体项目标记的世界，无在途运行、无既有全量留痕（空闲首轮补测路径），npm test 装配为通过（用于证明拒绝时测试进程未被发起）。
- 入口操作：`atb loop fulltest --rerun --json`。
- 预期：非 0 退出；文案点名两侧构建根并含「构建」；npm test 账本 0 次；loop check 的 nextAction 不进入 fulltest（相位未推进）。
- 独立观测：退出码与文案、npm 命令账本、loop check 响应三处互证。

### EXPECT-03 受管项目的服务构建同源校验：【前置环境】项目根不是 ATB 本体项目（普通受管项目），本机缺省端口（8888 / 7777）上有看板服务在跑且其 health 的 projects 含本项目，服务构建根与执行构建根不同。【操作或触发】四个调度执行入口之一（用例覆盖 loop mergeback）。【预期结果】执行前校验服务构建根（health.build.root）与执行构建根同源，不一致即拒绝：非 0 退出，报错点名服务端口、服务构建根、执行构建根并说明构建不一致与修正方式；探测不到服务或项目不在任何服务的项目列表里时放行（离线操作不受阻碍）。

异常流程：受管项目的看板服务由旧全局构建承载（default 8888）、命令行却用另一份构建执行合回——事故实测的第二种混用组合。

```code-ref-js
{"path":"scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs","method":"testMergebackRefusedWhenBoardServiceIsAnotherBuild"}
```

#### 异常流程

##### SC-04 受管项目由异构服务承载时 mergeback 被拒绝

- 准备数据：普通受管项目（清单名 demo），1 条经完整上报成为待合回的条目（并发缺省）；8888 端口假看板服务（lite-server 虚拟服务，不绑真实 socket）：/api/health 返回 ok、projects 含本项目根、build.root 为 `/mock/other-atb-build`（另一份构建）；npm test 装配为通过。
- 入口操作：`atb loop mergeback --by merger --json`。
- 预期：非 0 退出；文案含 8888（服务端口）、`/mock/other-atb-build`（服务构建根）、真实仓库根（执行构建根）与「构建」字样；dev HEAD 不变；npm test 账本 0 次。
- 独立观测：退出码与文案、Git rev-parse、npm 命令账本三处互证；探测经 lite-http 内存传输，全程不触真实端口。

### EXPECT-04 调度提示词入口同源：【前置环境】并发度 > 1 的普通受管项目（合回 / 全量测试指令行在提示词中出现）。【操作或触发】atb loop prompt。【预期结果】提示词中所有让子代理执行的 atb 命令入口统一为 `node <生成方构建的 scripts/atb.mjs 绝对路径> <命令>`（与「调度核对入口」行同形态）；裸 `atb loop mergeback`、`atb loop fulltest` 等依赖 PATH 解析的形态不再出现。

核心场景：合回子代理按提示词执行命令，裸 `atb` 经 PATH 解析到哪份构建全凭机器安装状态——实测 /usr/local/bin/atb 指向旧全局版时合回子代理被引导到旧构建。

```code-ref-js
{"path":"scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs","method":"testLoopPromptCommandsUseInvokerBuildEntry"}
```

#### 异常流程（实现前红灯：裸入口仍在）

##### SC-06 调度提示词合回与全量测试指令用同源 node 入口

- 准备数据：普通受管项目（并发缺省 > 1），2 条已计划条目。
- 入口操作：`atb loop prompt`。
- 预期：提示词含 `node <生成方构建 scripts/atb.mjs> loop mergeback` 形态（期望路径按执行构建根计算）；不含裸 `atb loop mergeback`、`atb loop fulltest` 字样。
- 独立观测：提示词全文（CLI 真实输出）字符串断言；期望入口路径与「调度核对入口」行同源推导。

### EXPECT-05 放行边界（行为不变式）：【前置环境】非 ATB 本体项目且无冲突服务（或服务同源、项目根与执行构建同源）。【操作或触发】任一调度执行入口。【预期结果】一律放行，行为与现状完全一致（合回发生、全量测试发起与留痕照旧），校验不增加可感知延迟——不得对现有任何合法组合误加阻碍。

豁免专用用例：放行边界属行为不变式，登记用例要求登记时红灯、与「行为保持不变」矛盾；由本文件两条不登记护栏（G1 普通项目无服务时 mergeback 全流程照旧、G2 服务构建根与执行构建同源时放行）与本单影响表全部既有用例修复后继续全绿共同守护（本轮实测 G1 / G2 绿、既有回归面抽样 14 例绿）。
