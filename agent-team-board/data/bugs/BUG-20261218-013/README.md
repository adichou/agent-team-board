# BUG-20261218-013 受管项目的服务进程与 atb 命令行可以来自不同构建（beta / default）且无一致性校验

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261212-001（loop mergeback 调度执行入口未含构建一致性校验；提示词裸 atb 指令随 REQ-20261216-011 引入；health version 写死 0.1.1 随 REQ-20260902-003 引入）
- 创建：2026-12-18T02:31:09.547Z

## 现象

同一台机器上 ATB 可以同时存在两份代码（两份「构建」）：全局安装版（default 模式，如 8888 端口的服务与 PATH 上的 `atb`）和源码仓库版（beta 模式，如 7777 端口的服务与 `node <仓库>/scripts/atb.mjs`）。一个受管项目可以出现这样的组合：看板服务进程来自其中一份构建，命令行操作却用另一份构建执行，两边直接读写同一份 runtime 账本、同一个 git 仓库。系统不做任何提示或拦截。

两份构建版本号相同（package.json 都是 2.0.1，`/api/health` 的 version 都是写死的 0.1.1），代码不同、行为不同，但没有任何字段能区分它们；atb 也没有 `--version` 命令。

实测（idiom-defense 与本仓，2026-12-18）：

- 服务：8888 端口，default 模式，进程来自 /usr/local/lib/node_modules/agent-team-board/scripts/server.mjs（12 月 17 日启动的旧构建）。
- 命令行混用：先后用源码仓库版入口执行过 deps list / deps debug，用全局安装版入口执行过 loop mergeback、run autocommit、loop fulltest。
- 后果一：合回前验证由旧构建执行，旧构建不认 .test.ts 的用例登记，条目 BUG-20261217-002 被稳定拦截；源码仓库版已支持。同版本号下无法从版本判断差异。
- 后果二：合回后的全量测试结果由旧构建判定并写 notice，调度员据 notice 归档，后来才发现判定有误（BUG-20261218-012）。

本单修复范围（与分析轮确认的边界）：**调度执行时的构建一致性校验**——合回、全量测试发起、自动提交这些「真正执行验证并写结果」的动作，必须校验执行代码与项目（或承载它的服务）是同一份构建，不一致就拒绝并说明；同时给每份构建一个可核对的构建身份，替代失真的 version 0.1.1，并把调度提示词里的裸 `atb` 入口改成与生成方构建同源的绝对入口。「测试未执行」的留痕区分属 BUG-20261218-012，不在本单。

## 复现步骤

1. 全局安装 ATB（`npm i -g agent-team-board`），用全局版 `atb serve` 为某受管项目启动 default 模式服务（8888）。
2. 另有 ATB 源码仓库检出，用 `node <仓库>/scripts/atb.mjs loop mergeback --dir <该项目>`（或直接 `atb loop mergeback`，PATH 解析到另一份构建）对同一项目执行合回与全量测试。
3. 两边都正常执行：合回前验证、合回、全量测试判定、结果留痕全部由「碰巧被调用的那份构建」完成，没有任何「构建不一致」的提示；同版本号下事后也无法从版本字段看出差异。

## 期望行为（规格）

调度执行链路只允许一份构建操作一个项目：执行前校验，不一致就拒绝，并给出两侧构建的身份与修正方式。

### EXPECT-01 构建身份与 health 下发

每份 ATB 代码能计算稳定的构建身份：构建根（入口脚本所在 `scripts/` 目录的上级目录的绝对真实路径）、该目录 git 提交与脏标记（取不到时为 null）。`/api/health` 下发 `build` 字段（`{ root, commit, dirty }`），与服务进程、命令行同源；`version` 字段改为读构建自身 package.json 的真实版本（读不到时为 null），替代写死的 0.1.1。现有字段（port / pid / startedAt / mode）不变。

### EXPECT-02 ATB 本体项目的调度执行同源校验

调度执行入口——`atb loop mergeback`、`atb run autocommit <RUN-ID>`、串行模式（并发度 = 1）上报即合回的回执（`atb run receipt --result reported`）、`atb loop fulltest --rerun`——在执行任何合回或全量测试动作前校验：若所操作项目根本身是一份 ATB 构建（项目根 package.json 的 name 为 agent-team-board 且 scripts/atb.mjs 存在，复用 i_isAtbProjectRoot 同一口径并加 scripts/atb.mjs 存在性），则执行构建根必须与项目根同源（构建根真实路径一致）；不一致时拒绝执行（命令非 0 退出 / 回执拒绝），报错点名项目构建根与执行构建根（路径、git 提交与脏标记，取到的才显示），并给出修正方式（在项目根用 `node scripts/atb.mjs` 执行同一命令，或纠正 PATH 上 atb 指向的构建）。校验先于证据核对与任何 git 写操作；受管工作区、账本与 loop 相位不因拒绝而变化。

### EXPECT-03 受管项目的服务构建同源校验

项目根不是 ATB 本体项目时，调度执行入口（同 EXPECT-02 四处）执行前探测本机两个模式缺省端口（8888、7777）上的看板服务 `/api/health`（经 lite-http 门面，探测不到按无服务处理）；对 `projects` 含本项目根的服务，校验其 `build.root` 与执行构建根同源，不一致时同样拒绝并说明（点名服务端口、服务构建根、执行构建根与修正方式）。探测不到服务、或项目不在任何服务的项目列表里时放行——离线操作与显式非缺省端口的服务不受阻碍。

### EXPECT-04 调度提示词入口同源

`atb loop prompt` 输出的调度提示词中，所有让子代理执行的 atb 命令入口统一为 `node <生成方构建的 scripts/atb.mjs 绝对路径> <命令>`（与「调度核对入口」行同形态），不再出现依赖 PATH 解析的裸 `atb loop mergeback`、`atb loop fulltest` 等形态。

### EXPECT-05 放行边界（行为不变式）

同源时一律放行：非 ATB 本体项目且无冲突服务时行为与现状完全一致（含全部既有合回 / 全量测试用例场景）；项目根与执行构建同源时放行；服务构建根与执行构建根一致时放行。校验不增加可感知的额外延迟（探测超时短、连接拒绝即返回）。

## 根因

调用链与责任分布（步骤四上下文调用链分析）：

1. **构建无身份**：`/api/health` 的 version 写死 '0.1.1'（scripts/server.mjs f_handleApi），与 package.json 版本（2.0.1）和实际代码都无关；CLI 侧也没有任何构建标识。两份构建同版本号时无法区分——这是「混用无法被发现」的基础。
2. **模式 ≠ 构建**：beta/default 只是启动方式（scripts/lib/launch-mode.mjs 按入口是否在 node_modules 内判定），不标识代码来自哪份检出；两份不同代码完全可以同模式。
3. **serve 的新旧判定语义失真**：`atb serve` 复用前只比较「本次执行构建的磁盘 mtime」与「在跑服务的 startedAt」（scripts/atb.mjs f_serverCodeMtime / f_serveCmd）。它回答的是「磁盘代码比服务新吗」，不是「服务和我同一份代码吗」——跨构建复用时旧构建可以静默复用别处的新服务，也可能把别人的服务当「过旧」重启。
4. **调度执行入口无校验**：`loop mergeback` / `run autocommit` / 回执合回 / `loop fulltest --rerun`（scripts/lib/batch.mjs i_loopMergeback、i_retryAutoCommit、i_finishRun、i_loopFulltest）对任何 `--dir` 项目直接执行验证、合回与全量测试，不校验执行代码与项目或服务的关系；项目账本（runtime/）也不记录执行方构建，事后无法审计「这个结果是谁跑出来的」。
5. **提示词入口交给 PATH**：调度提示词的合回与全量测试指令用裸 `atb`（scripts/lib/batch.mjs f_generatePrompt 的 mergeback / fulltest 动作行），经 PATH 解析到哪份构建全凭机器安装状态（实测 /usr/local/bin/atb → 旧全局版）；同一提示词的「调度核对入口」却用 `node <生成方构建绝对路径>`——同一份提示词两种口径，合回子代理被引导到错误构建。

一句话根因：ATB 没有构建身份、调度执行入口也不做构建一致性校验，提示词又用裸 `atb` 把构建选择交给 PATH，于是同机多构建并存时，任何一份构建（包括旧版）都能静默执行合回验证与全量测试判定并写结果。

## 修复方案要点

1. 新增构建身份模块（建议 scripts/lib/build-consistency.mjs）：按入口 import.meta.url 计算构建根真实路径 + git 提交 / 脏标记；`/api/health` 下发 `build` 字段、version 改读 package.json（EXPECT-01）。git 经 lite-child_process 门面，测试世界取不到时为 null。
2. 四个调度执行入口（EXPECT-02 / EXPECT-03 列明的命令）前置同一校验函数：项目是 ATB 本体项目 → 比对项目构建根；否则探测 8888 / 7777 两个缺省端口的在跑服务（经 lite-http 门面，与 serve 探活同机制），项目在其列表 → 比对服务构建根；不一致抛 i_AtbError（非 0 退出 / 回执拒绝），文案点名两侧构建根与修正方式。探测超时短（1.5 秒内），连接拒绝即无服务。
3. f_generatePrompt 的 mergeback / fulltest 动作行裸 `atb` 改为 `node <atbPath>`（atbPath 即现有参数，与「调度核对入口」行同源）（EXPECT-04）。

## 影响面与用例影响

- scripts/lib/batch.mjs：四个调度执行入口前置校验；f_generatePrompt 提示词入口形态。
- scripts/server.mjs：/api/health 增加 build 字段、version 改真实版本。
- scripts/atb.mjs：校验入口接线（命令层传执行构建身份）；本单不改 serve 的复用判定（见「待人工确认」）。
- 新增 scripts/lib/build-consistency.mjs（构建身份 + 一致性校验，开发阶段落码）。

受影响既有用例反查（按被改入口检索全部调用测试）：

| 既有用例（文件） | 是否受影响 | 核查依据 |
| --- | --- | --- |
| dev-loop-fulltest-bug-20261212-010、dev-loop-concurrency-req-20261212-001、mergeback-rerun-failed-bug-20261217-014、dev-loop-fulltest-autocommit-bug-20261217-015、dev-loop-fulltest-rerun-req-20261214-007、dev-loop-fulltest-pretest-fail-bug-20261217-013、deferred-mergeback 系列、loop-check-oversize-bug-20261217-001、mergeback-env-atbdir-bug-20261217-026、swift-mode-routing-req-20261216-012 等全部 loop mergeback / run autocommit / loop fulltest / run receipt 用例 | 不受影响（放行边界） | 样例世界项目根 package.json name 均为 'demo'（非 agent-team-board）→ EXPECT-02 不触发；世界均未在 8888 / 7777 挂看板服务 → EXPECT-03 探测不到，放行。修复实现经 lite-http 门面探测，未 t_mock 的世界转发真实 node:http——开发机上即便有真实 8888 / 7777 服务，其 projects 列表也不会含临时目录项目，仍放行 |
| dev-loop-prompt-parallel-fill-req-20261216-011（提示词用例） | 不受影响 | 其断言针对并行表述与串行旧句，未断言裸 `atb loop mergeback` / `atb loop fulltest` 字样；入口改 `node <路径>` 后既有断言全部仍成立 |
| ui/board 健康相关用例（board-confirm-ledger、confirms-legacy-cache、serve-assembly 系列等读 /api/health 的用例） | 不受影响 | 现有用例断言 pid / startedAt / projects 等字段；新增 build 字段为增量，version 改值无既有用例断言 0.1.1（全仓检索无此断言） |

## 场景登记

- SC-01（对应：EXPECT-02）loop mergeback 在 ATB 本体项目上被异构构建拒绝：项目是本体项目、执行构建不同 → 非 0 退出、报错点名两个构建根、不产生合回、不发起全量测试。
- SC-02（对应：EXPECT-02）run autocommit 同型拒绝：重试合回入口在校验处拦截，验证与 git 均不执行。
- SC-03（对应：EXPECT-02）串行上报即合回的回执被拒：回执非 0、合回不发生、工作区保留，可用正确构建重试回执。
- SC-04（对应：EXPECT-03）受管项目由异构服务承载时拒绝：服务在缺省端口、列表含项目、构建根不同 → 拒绝并点名服务端口与两侧构建根。
- SC-05（对应：EXPECT-01）health 下发构建身份与真实版本：build.root 等于服务自身构建根，version 等于 package.json 版本。
- SC-06（对应：EXPECT-04）提示词无裸 atb 调度入口：并发模式提示词中合回 / 全量测试指令均为 node 绝对入口形态。
- SC-07（对应：EXPECT-02）loop fulltest --rerun 同型拒绝：复测入口在校验处拦截，不发起测试进程。
- 放行边界场景（对应：EXPECT-05，处置：护栏用例不登记）非本体项目无服务时 mergeback 行为不变、同构服务时放行——随本单测试文件内不登记护栏守护，另由上表全部既有用例继续全绿守护。

## 验收说明

- 关联用例：`node --test scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs`（SC-01 ~ SC-04、SC-06、SC-07 与护栏）与 `node --test scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs`（SC-05）。登记时全部红灯（红灯点见 test-cases.md「红灯与执行事实」），修复后应全绿。
- lint：`npm run lint`（或对两个新文件单跑 eslint --max-warnings 0）0 错误 0 警告。
- 上表「影响面与用例影响」列出的既有用例在修复后保持全绿（放行边界的回归面）。

## 界面展示

不涉及界面改动：本单只改命令行为、/api/health 载荷与提示词文本，看板页面无新增控件或布局变化。

## 未覆盖范围

- **loop check / loop next 等查询与领取命令不校验**：它们不执行验证与合回；串行模式上报的合回由回执校验覆盖（SC-03），并发模式由 mergeback 校验覆盖（SC-01）。
- **loop check 的 notice 短入口（如「用 atb run autocommit 逐条重试」）保持裸形态**：该文案面向主调度会话自身（已在正确构建上执行 check），主会话把它转抄给子代理的泄露路径由 EXPECT-04 的提示词修复覆盖；受 2KiB 核对响应预算约束，本单不在 notice 里展开绝对路径。
- **显式非缺省端口的服务、服务未运行时的离线混用**：探测不到即放行（EXPECT-03 明确的降级口径），此类组合不在本单检测范围。
- **项目 → 服务实例的持久绑定登记**（原 README 期望方向 2 的完整形态）：需要新增绑定登记与失效处理，超出本单；现按「缺省端口探测 + 项目列表匹配」的轻量口径落地。
- **beta 模式承载受管项目的准入规则**（原期望方向 5）：属策略决定，见「待人工确认」。
- **同版本号旧构建独自完成整轮调度的检测**：全链路同一份旧构建时（服务同源、项目非本体）构成一致状态，不属「混用」，本单不检测其新旧。

## 待人工确认

1. **serve 复用判定的跨构建失真是否单独登记**：`atb serve` 用「本构建磁盘 mtime vs 服务 startedAt」判新旧，跨构建时可能把别处的新服务当过旧重启、或静默复用旧服务。同类问题但不在「调度执行」链路上，本单不修；建议单独登记 Bug，由人工决定排期。
2. **beta 服务承载受管项目的准入策略**（原期望方向 5）：当前 beta 服务可承载任意项目。若后续要求「受管项目只由 default 服务承载」或相反，需要新的规格单，本单不预设。

## 关联

- BUG-20261218-005、BUG-20261218-011、BUG-20261218-012：本次事故里暴露的另外三个缺陷，均与两份构建并存有关；012 负责「测试未执行」的留痕区分，与本单的构建校验不重叠。
- REQ-20261212-001 / REQ-20261216-011：loop mergeback 机制与并发调度提示词（裸 atb 入口的来源）。
