# BUG-20261217-001 用例清单

本单修复「AI 开发 loop 核对响应超过 2048 字节时整体报错」：核对响应的体积分层管理——数据函数永远返回完整状态，只有给调度子代理的命令行输出做 2048 字节裁剪并注明「另有 N 条」；面板读取、开新一轮、全局简报三条看板通道不再被字节错误拦下；失败原因只从命令行输出裁掉，账本与看板现行通道不丢。本文先给出用例统计、影响与执行事实，再按预期行为（EXPECT-01 ~ EXPECT-05）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：5 条登记用例（两条黑盒线：① 命令行——mock agent 经虚拟子进程执行真实 `atb loop check`，断言输出字节、结构与运行账本；② 看板——lite-board 真实服务 + 页面渲染，断言 HTTP 回包与面板文本），全部为本轮新登记，登记时全部红灯（红灯点见「红灯与执行事实」）。另有 1 条护栏用例 SC-G1 随 CLI 文件守护「未超限不裁剪」不变式，按「护栏用例不登记」口径不列入登记、不计入总数。
- **用例分组**：EXPECT-01 → SC-01、SC-02；EXPECT-02 → SC-03；EXPECT-03 → SC-04；EXPECT-04 → SC-05；EXPECT-05 → SC-06（与 SC-01 共用同一测试方法，专核账本不丢原因的伴随断言）。五例红点互不重叠：SC-01 / SC-02 红在命令行整体抛错（退出码 1），SC-03 红在面板读取 400，SC-04 红在字节错误抢在业务判定之前，SC-05 红在全局简报行降级为错误。
- **测试文件与方法**：`scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs`：`testCheckJsonOutputStaysBoundedWithOversizeMergeQueue`（SC-01、SC-06）、`testCheckTextOutputNotesRemainderInsteadOfError`（SC-02）、`testSmallMergeQueueStaysUntouched`（SC-G1，护栏不登记）；`scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs`：`testPanelReadsCurrentRoundWithOversizeMergeQueue`（SC-03）、`testLoopStartFollowsBusinessRulesUnderOversizeQueue`（SC-04）、`testGlobalBriefSurvivesOversizeMergeQueue`（SC-05）。
- **分区与入口**：CLI 文件在 bin 分区（`scripts/tests/bin/tasks/`），被测入口为 package.json bin 声明的 `scripts/atb.mjs`（经 mock agent 以虚拟子进程执行 `node scripts/atb.mjs`，与同目录 `dev-loop-failed-run-exit-bug-20261216-004.test.mjs` 同一装配方式），helper 链 `i_createMockAgent`（scripts/tests/lib/mock-agent.mjs）→ litenvi-node 虚拟子进程；UI 文件在 ui 分区（`scripts/tests/ui/tasks/`），经 lite-board 真实页面入口（任务页签 → AI 开发分区）+ `environment.http.request` 直调真实 HTTP 接口，与同目录 `loop-panel-req-20261201-012.test.mjs` 同一装配方式。
- **环境与边界**：litenvi-node lite 链（lite-fs 内存卷 + lite-child_process / lite-process + lite-cmd-git 真 Git + lite-os），零真实 OS 进程。账本现场按 `lib/batch.mjs` 消费的字段形状种入（`phase=reported` + `merge.state` / `merge.reason`，`f_loopRuns` 口径：有 runId、无 batchId、executor≠manual）：22 条未 closed 的 merge 运行（15 条 pending、7 条 failed 且 `merge.reason` 各约 200 字——冲突文件清单 + 未通过用例清单的真实形状，长度在 `f_REASON_MAX_CHARS=200` 上限内），对齐真实事故（实测同形状 payload 4925 字节，与现场 3913 字节同量级）。世界不写派发设置——开发并发度取缺省 3（并发模式，事故项目的模式，合回编排判定所在分支）。npm 边界不装配——本单路径（核对、开新一轮判定、简报）不触发 npm。不 Mock 业务函数、不预置业务结果；SC-01 的「账本不丢原因」以独立读盘核对，不采信命令行自述。
- **命名口径说明**：本单测试文件按仓库现行约定命名 `.test.mjs`——领取回执的「TypeScript 生成约定」是模板行，本仓技术栈对照表（根 AGENTS.md）与 `npm test` 的发现规则（`node --test "scripts/tests/**/*.test.mjs"`）钉住 `.test.mjs`；写 `.test.ts` 不会被测试运行器发现执行，tech/node.md 亦要求沿用项目既有目录布局与测试形态，故沿用仓库口径。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 ~ SC-05（本单新增 5 条） | 上列两个文件的 5 个登记方法 | 落实 EXPECT-01 ~ EXPECT-05 全部新行为 | 超限时命令行不抛错、输出有界并注明；看板三通道恢复；账本原因不丢 | 新增：现有实现把字节超限当错误抛出，四条通道一起罢工，与本单预期相悖 | 见下方「运行命令」 |
| SC-06（伴随断言，与 SC-01 同方法） | `loop-check-oversize-…test.mjs` `testCheckJsonOutputStaysBoundedWithOversizeMergeQueue` 的预期 4 | 落实 EXPECT-05（失败原因不丢失） | 裁剪不得写回账本：`run.json` 的 `merge.reason` 原文完整 | 新增（伴随）：修复引入裁剪层后防止「裁了输出也裁了账本」 | 同上 |
| SC-G1（本单新增护栏，不登记） | 同 CLI 文件 `testSmallMergeQueueStaysUntouched` | 边界与不变式：未超限不裁剪、不注明、原因保留 | 登记时即为绿（现行正确行为），守护修复不把「始终裁剪」做进去 | 新增（护栏）：防开发时把裁剪做成无条件、破坏小清单协议 | 同上 |
| 全仓既有用例（反查核对，无修订） | 见下方「既有用例反查」 | 无行为变化（超限裁剪只在超限时发生） | 既有断言的小清单 / 空清单场景不触发裁剪 | 保留：逐项核对不受本单预期行为影响 | — |

**既有用例反查**（按被改动入口 `i_checkLoop` / `atb loop check` / `loop.json` 状态反查调用痕迹，留档）：全仓检索 `i_checkLoop`、`loop.*check`、`batch/current`、`batch/global`、`batch/create`、`mergeQueue`（测试目录），命中并逐一核对的处理：

- `scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`：SC-30 / SC-33 断言 `atb loop check --json` 输出 ≤2048 字节与必保字段——小清单场景不触发裁剪，修复后仍应通过（ EXPECT-01 的「必保字段齐全」与其同口径）。
- `scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs`：SC-02 / SC-03 / SC-05 断言小清单 `mergeQueue` 的数组形态、条目字段与 `failed` 条目 `reason` 保留——「裁剪只在超限时发生」保证不受影响。
- `scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`：面板「读取失败 + 重试」首帧态用例注入 503 故障（传输层注入，非字节超限），修复不改变该行为——不受影响。
- `scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs`、`panel-light-refresh-bug-20261212-006.test.mjs`、`cron-ai-banner-bug-20261212-007.test.mjs`：读 `/api/batch/current` 的小清单世界（无 merge 运行或个位数记录），不触发裁剪——不受影响。
- 全仓无任何用例断言「核对响应超过」报错文案（检索 0 命中）——移除抛错无既有断言需要同步。

### 运行命令

```bash
# 本单 5 条登记用例（登记时全部红灯；修复后应全绿）+ 1 条护栏
node --test scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs
node --test scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不改规则；与全仓 lint 同口径）：

```bash
npm run lint
```

### 红灯与执行事实（2026-12-17 分析轮）

- 本单 5 条登记用例实测全部红灯（ERR_ASSERTION，非环境错误），红灯点与本单缺陷一一对应：SC-01 红在「`atb loop check --json` 应退出码 0」，实测退出码 1、报「核对响应超过 2048 字节（4925）：请检查 notice 长度」（种子现场实测 4925 字节，与现场 3913 字节同量级）；SC-02 同点镜像（文本模式 1 !== 0，同一报错）；SC-03 红在「面板读取应 200」，实测 400；SC-04 红在「拒绝原因应是业务规则『已有进行中的任务』」，实测错误即「核对响应超过 2048 字节（4925）」——字节错误抢在业务判定之前；SC-05 红在「项目行 status 应为 ok」，实测 'error'。实际执行：`node --test scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs` 退出码 1，2 fail / 1 pass（SC-G1 护栏为绿）；`node --test scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs` 3 fail。
- 本单新文件 lint（`npm run lint`，`--max-warnings 0`，全仓口径）0 错误 0 警告。

### 未覆盖范围

- **裁剪算法的中间形态**：先去 `reason` 再减条数的逐级顺序只以「展示条目无 `reason` 字段 + N = 总数 − 展示条数」两端约束，不断言中间态（条数减到几条属实现自由度）；`notice` 截断无专例（真实 notice 有界，≤2048 总界约束已覆盖）。
- **任务面板渲染合回清单**：面板现行不渲染 `mergeQueue`（面板经条目卡「合回失败」标注与「待人工确认」卡片呈现失败原因，走 `/api/board` 与确认账本）；给面板追加合回清单展示属新界面需求，不在本单（README「界面展示」）。
- **`atb loop next` 回执体积**：领取回执不含合回清单、无字节检查，本单不改（README「边界与不变式」）；如需另立协议约束应单独登记。
- **开发子代理回执的 2048 字节上限（`f_RECEIPT_MAX_BYTES`）**：另一份载荷、报错归因准确，非同类缺陷，不设用例（design.md 根因分析已核对）。
- **串行模式（并发度 = 1）的超限现场**：串行分支的 `nextAction` 判定不同（无 mergeback），但 `mergeQueue` 进入 payload 的条件与裁剪层与模式无关，SC-01/SC-02 的并发世界已覆盖裁剪行为；串行世界的字节界由既有 SC-30 / SC-33 护栏覆盖。

## 具体用例

### EXPECT-01 命令行核对输出有界且不报错，裁剪注明「另有 N 条」：【前置环境】并发模式项目，运行账本存在 22 条未 closed 的 merge 运行（15 条 `pending`、7 条 `failed` 且 `merge.reason` 各约 200 字，形状对齐真实合回失败原因），无可领条目、无在途运行。【操作或触发】执行 `atb loop check --json` 与 `atb loop check`（文本）。【预期结果】两条命令退出码 0，不出现「核对响应超过 2048 字节」报错。`--json` 输出可解析、UTF-8 ≤2048 字节，`version` / `status` / `nextAction` / `counts` / `current` / `currents` 字段齐全（`counts.pendingMerge` = 15、`counts.mergeFailed` = 7，`nextAction` 如实为 `mergeback`）；合回清单 `mergeQueue` 保持数组形态、条目字段（`runId` / `itemId` / `owner` / `state`）不变，超限裁剪按固定优先级进行：先去掉每条的失败原因，再减少条数，最后整段去掉；实际展示条数少于总条数时，输出注明「另有 N 条」（N = 22 − 展示条数，覆盖超过 20 条上限与被裁剪两部分，JSON 以独立字段、文本以提示行承载同一句注明）。文本模式输出同样退出码 0、含同一「另有 N 条」注明、不含字节超限报错。

核心场景：现有实现把超限当错误整体抛出（实测 4925 字节现场退出码 1），调度与面板一起拿不到核对结果。修复后命令行输出成为唯一做裁剪的层，必保字段与计数如实全量，被裁部分以「另有 N 条」注明。异常分支（文本模式）与正常分支（`--json` 协议形态）各一条专用用例。

```code-ref-js
{"path":"scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs","method":"testCheckJsonOutputStaysBoundedWithOversizeMergeQueue"}
```

#### 正常流程

##### SC-01 超限时 --json 核对输出有界且注明另有条数

- 准备数据：内存 Git 世界（并发度取缺省 3），种入 22 条未 closed 的 merge 运行（15 条 pending、7 条 failed 长原因，`f_loopRuns` 消费字段形状），无可领条目。
- 入口操作：`atb loop check --json`（真实 CLI，虚拟子进程执行）。
- 预期：退出码 0；输出 UTF-8 ≤2048 字节；`version/status/nextAction/counts/current/currents` 齐全且 `nextAction=mergeback`、`pendingMerge=15`、`mergeFailed=7`；`mergeQueue` 展示条数 <22 且条目不带 `reason`；`mergeQueueNote` 形如「另有 N 条」且 N = 22 − 展示条数。
- 独立观测：命令输出字节与解析后的 JSON 结构互证；计数与账本种子一一对应（计数不被裁剪）。

#### 异常流程

##### SC-02 超限时文本模式核对不报错并注明另有条数

- 准备数据：同 SC-01 的账本现场。
- 入口操作：`atb loop check`（不带 `--json`，主调度提示词里的实际形态）。
- 预期：退出码 0（现状实测 1）；输出不含「核对响应超过」；含「另有 N 条」注明；保留 `mergeback` 结论与「待合回 15」计数文本。
- 独立观测：命令退出码与文本输出互证。

```code-ref-js
{"path":"scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs","method":"testCheckTextOutputNotesRemainderInsteadOfError"}
```

### EXPECT-02 面板读取恢复：核对响应不再整体报错：【前置环境】同 EXPECT-01 的账本现场。【操作或触发】面板轮询读取 `GET /api/batch/current?project=<项目根>`（或打开任务页「AI 开发」页签）。【预期结果】接口返回 200 与完整当前轮状态（`nextAction=mergeback`、`counts` 含待合回 15 / 合回失败 7、`notice` 正常下发），不再出现「核对响应超过 2048 字节」错误；页签不再显示「读取失败：…」，能显示当前轮状态行；「重试」读取成功。

核心场景：面板读取与命令行核对共用 `i_checkLoop`，字节超限时面板首帧态停在「读取失败：核对响应超过…」。修复后接口返回完整状态，页面按现行渲染显示当前轮。接口回包与页面文本两处互证。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs","method":"testPanelReadsCurrentRoundWithOversizeMergeQueue"}
```

#### 正常流程

##### SC-03 超限时面板读取返回 200 与完整状态

- 准备数据：lite-board 世界（真实服务 + 页面），种入同 EXPECT-01 的 22 条 merge 运行 + 1 条已计划条目。
- 入口操作：打开任务页「AI 开发」分区（真实页面轮询），并直调 `GET /api/batch/current?project=<项目根>`。
- 预期：接口 200；`counts.pendingMerge=15`、`counts.mergeFailed=7`、`nextAction=mergeback`、`notice` 为字符串；页签文本不含「读取失败」且含「AI 开发 loop」标题。
- 独立观测：HTTP 回包（状态码 + JSON 字段）与页面渲染文本互证。

### EXPECT-03 开新一轮按业务规则判定，不再被字节错误挡住：【前置环境】同 EXPECT-01 的账本现场，另有一条已计划条目；本轮已开始（`loop.json` 有 `startedAt`）。【操作或触发】先直接点「开始」（`POST /api/batch/create`，未终止态）；再用面板「终止本轮」（`POST /api/batch/abort`）终止后再次点「开始」。【预期结果】未终止时被拒，拒绝原因是业务规则「已有进行中的任务：同一时间只有一轮执行」——不再是字节超限报错（业务判定不再被字节检查抢跑）；人工终止后再次开始返回 200（`ok:true`、`created:true`、带调度提示词），终止标记被清除，新一轮真实可开。

异常→恢复的完整闭环：现有实现里字节错误抢在所有业务判定之前（`i_loopStart` 第一步就调 `i_checkLoop`），该拒绝的被字节错误拒绝、该放行的也被字节错误拒绝。修复后先业务判定、后正常放行。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs","method":"testLoopStartFollowsBusinessRulesUnderOversizeQueue"}
```

#### 异常流程

##### SC-04 开新一轮按业务规则判定且终止后可开

- 准备数据：lite-board 世界，种入同 EXPECT-01 的账本现场 + `loop.json { startedAt, aborted:false }` + 1 条已计划条目。
- 入口操作：`POST /api/batch/create`（未终止）→ `POST /api/batch/abort`（面板「终止本轮」同款）→ 再次 `POST /api/batch/create`。
- 预期：第一次 400 且错误含「已有进行中的任务」、不含「核对响应超过」；终止 200；第二次 200（`ok`、`created`、`prompt` 非空），`loop.json` 的 `aborted` 被清除为 false。
- 独立观测：三次 HTTP 回包与 `loop.json` 落盘内容互证（终止标记的真实清除，不只看回包自述）。

### EXPECT-04 全局简报恢复：项目任务行不再降级为错误：【前置环境】同 EXPECT-01 的账本现场，另有 1 条在途运行（`phase=running`，已认领）。【操作或触发】`GET /api/batch/global`（任务页「在工作」聚合读取）。【预期结果】本项目的聚合行 `status='ok'`，`tasks` 含 `kind='develop'` 的运行中简报行（计数含待合回 15 / 合回失败 7），不再出现「读取失败：核对响应超过 …」的错误行。

核心场景：全局简报经逐项目容错聚合，`i_loopBrief` 抛错被捕获后整行降级为错误——用户看到的是「该项目读取失败」而非运行状态。修复后简报行正常出现且计数如实。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs","method":"testGlobalBriefSurvivesOversizeMergeQueue"}
```

#### 正常流程

##### SC-05 超限时全局简报行不降级且简报在位

- 准备数据：lite-board 世界，种入同 EXPECT-01 的账本现场 + 1 条 `phase=running` 在途运行。
- 入口操作：直调 `GET /api/batch/global`。
- 预期：本项目行 `status='ok'`；`tasks` 含 `kind='develop'` 简报；`brief.counts.pendingMerge=15`、`mergeFailed=7`。
- 独立观测：聚合接口回包的项目行状态与任务行内容互证。

### EXPECT-05 失败原因不丢失：裁剪只发生在命令行输出层：【前置环境】同 EXPECT-01 的账本现场。【操作或触发】执行 EXPECT-01 / EXPECT-02 的命令与请求后，独立读盘核对。【预期结果】运行账本 `run.json` 的 `merge.reason` 原文完整（裁剪不写回账本）；面板与「待人工确认」页经现行通道（条目卡「合回失败」标注悬停全文、确认卡片）看到的完整原因不受影响——这两条通道不经过 2048 字节路径，本单不改它们的行为。

伴随断言与现行通道核对：账本完整性由 SC-01 同方法的预期 4 承担（独立读盘核对 `merge.reason` 原文）；看板现行通道（条目卡标注、确认卡片）不经 `i_checkLoop` 字节路径，本单零改动面，由 SC-03 的接口恢复断言旁证面板读取链路整体可用。护栏「未超限不裁剪」（SC-G1，不登记）进一步锁定输出层不越界写账本。

```code-ref-js
{"path":"scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs","method":"testCheckJsonOutputStaysBoundedWithOversizeMergeQueue"}
```

#### 正常流程

##### SC-06 裁剪后账本失败原因原文完整

- 准备数据：同 SC-01 的账本现场（7 条 failed 各带长约 200 字的原因）。
- 入口操作：`atb loop check --json` 之后独立读运行账本。
- 预期：任一 failed 运行的 `run.json` 中 `merge.reason` 与种入原文逐字一致（裁剪不写回账本）；对照输出层展示条目不带 `reason`（两层分工）。
- 独立观测：内存卷运行账本文件原文与命令输出互证。

### 边界护栏（不登记）

##### SC-G1 未超限时核对输出完整不裁剪

- 准备数据：1 条 pending + 1 条短原因 failed（响应远小于 2048 字节）。
- 入口操作：`atb loop check --json`。
- 预期：退出码 0；无 `mergeQueueNote` 字段；`mergeQueue` 完整 2 条且 failed 条目携带 `reason` 原文。
- 独立观测：JSON 结构互证。护栏用例不登记、不计入总数，守护「裁剪只在超限时发生」的不变式（既有 SC-30 / SC-33 / dev-loop-concurrency 小清单断言同层防护）。
