# 设计 — REQ-20261201-012 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

第 4 轮的回归修复只补回一行被误删的导入，不改变任何对外行为，没有新增风险。全量测试目前仍未转绿（原因见文末实施记录），本轮按用户决定不处理。第 5 轮把「开新一轮」的判定收敛到一个函数里，新增一种 400 拒绝（重复启动），见下方第 5 轮实施记录的影响面说明。第 6 轮按 AI 测试红灯补四处实现：一处是分析运行记录去掉一个恒为 null 的字段（对外形态更干净、无行为损失），三处是任务面板首帧与复制按钮的反馈补齐（新增两种首帧态展示与一个按钮回弹，均为纯展示层，不改动领取、回执、收口等业务链路）；其中「进入任务模块预取 AI 开发当前轮数据」会让面板打开时多一次 `/api/batch/current` 请求（失败静默记入面板状态，不弹错误刷屏），详见第 6 轮实施记录。

## 实施记录（第 6 轮，2026-12-06，run-20261206-817）：按 AI 测试四个红灯补齐实现（SC-35、SC-37、SC-38、SC-39）

### 出了什么问题

AI 测试（run-20261206-121720-95d7）对照规格与头脑风暴补写 SC-27～SC-40 共 14 条用例，实测 10 绿 4 红。四个红灯都不是装配问题，而是实现与已确认用例的真实差距：

1. **SC-35**：`atb refine next` 写下的分析运行记录（`runtime/refine/runs/<runId>/run.json`）仍带 `"batchId": null` 字段——批次概念已取消（SPEC-05-1 要求运行记录没有批次编号字段），开发侧运行记录（SC-01）早就没有这个字段，两侧口径不一致。
2. **SC-37**：面板读取 loop 状态期间（请求未返回）只显示「加载中…」，且「开始」按钮可点——状态还没读到就能开一轮，与 README「界面展示 · 加载中」（显示「读取中…」、按钮可见但不可点）不符。
3. **SC-38**：读取失败后面板永远停在「加载中…」，失败原因只弹一次 toast，没有「读取失败：原因」也没有「重试」，与 README「界面展示 · 读取失败」不符。
4. **SC-39**：点「复制调度提示词」后按钮文字不变（只弹 toast），与 README「复制后按钮短暂显示『已复制』」不符。

本轮只补实现，用例与 lint 配置零改动。

### 原因

1. `scripts/lib/refine-store.mjs` 的 `f_newRefineRun` 把调用方传入的 `batchId`（loop 运行恒为 null）无条件写进运行记录对象；批次时代的字段清理只改了消费方，没改这个写入点。
2. 任务面板（`scripts/web/app.js` + `scripts/web/actions/`）只在 `state.batchData` 为空时渲染一行「加载中…」，读取失败由 `refreshBatch` 的 catch 弹 toast 后被吞掉——没有「读取中 / 读取失败」的首帧状态机。AI 测试面板（REQ-20260908-024）已有同一问题的成熟解法（`state.test.error` + 面板失败态 + `#testRetry`），本轮回补 AI 开发与 AI 分析两个分区，沿用同一模式。
3. 复制按钮的点击监听没有按钮态反馈，成功信号只走 toast。

### 改了什么

**SC-35（一处）**：`scripts/lib/refine-store.mjs` 的 `f_newRefineRun` 改为 `batchId` 传了才写（loop 运行不再传，字段不落盘）；升级前旧记录里已有的 `batchId` 原样保留、读取与回执兼容逻辑不变（SPEC-11 存量口径）。全仓核对 `f_newRefineRun` 只有 loop 领取一个调用方。

**SC-37/38（AI 开发 + AI 分析两个分区对称实现）**：

- `scripts/web/actions/app.mjs`：`state.batch` 与 `state.refine` 各加 `error` 字段（与 `state.test.error` 同口径：error 非空且无数据 = 首帧失败；有数据 = 保留上一次结果并提示刷新失败；读取成功清除）。
- `scripts/web/actions/tasks.mjs`：`f_refreshBatchData` / `f_refreshRefineData` 读取失败不再抛给轮询（原因记入 `state.*.error` 并触发面板重绘），与 `f_refreshTestData` 同一模式；不再弹错误 toast 刷屏。
- `scripts/web/app.js`：新增 `f_developLoopPlaceholderHtml` / `f_refineLoopPlaceholderHtml`（首帧「读取中…」，失败显示「读取失败：原因」+「重试」按钮；「开始」「复制调度提示词」保持可见但「开始」不可点，防止状态不明时误开一轮）；`f_renderBatchDrawer` 的开发分支在「develop 模式且无数据」时渲染首帧态（codex 存量深链分支行为不变）；`f_renderZcodeBatchPanel` / `f_renderRefinePanel` 已有数据后刷新失败时顶部提示「读取失败：原因（显示的是上一次读取的结果）」，不清空上一次内容；新增 `#devRetry` / `#refineRetry` 绑定（清除失败原因并重读）。
- 两处首帧态刻意不用 `.chip.batch-st` 状态芯片、开发首帧的「开始」禁用提示沿用启动区同款文案（队列空 = 「暂无已计划候选…」）——SC-25 用「无 `.chip.batch-st`」断言面板未运行、SC-25 读取的禁用提示在首帧与就绪后语义一致，占位态不能冒充运行状态行，也不能给出与就绪后不同的提示文案。
- **预取（确定性）**：SC-38 的失败必须在用例点开 AI 开发分区前就落定，否则「读取失败」与用例读面板文本存在竞态（实测连输三次）。为此在 `setView('runs')` 进入任务模块时预取一次 AI 开发当前轮数据（不等待；develop / codex 模式不重复预取）——默认落地的 AI 分析分区加载期间，AI 开发分区的首帧结果已在路上，切过去时直接呈现「读取失败 / 正常面板」。附带效果：任务模块打开时多一次 `/api/batch/current` 请求。

**SC-39（两处）**：`scripts/web/actions/tasks.mjs` 的 `copyBatchPrompt` 返回复制是否成功（原来只弹 toast）；`scripts/web/app.js` 的 `#devCopyPrompt` 点击监听在复制成功后调 `f_flashCopiedButton`——按钮文字变「已复制」，1.5 秒后回弹（失败不闪烁，失败说明仍由 toast 承担）。

**i18n（中英同步，BUG-20260912-001 口径）**：新增三个词条并补英文——静态「面板状态读取中，等读取完成后再开始」「面板状态读取失败，点「重试」恢复后再开始」，动态「读取失败：◇（显示的是上一次读取的结果）」；「读取中…」「读取失败：◇」「重试」「已复制」沿用既有词条。

### 先红后绿的证据

四个红灯在改动前原样复现（SC-35 断言 `batchId` 字段存在；SC-37/38/39 断言红灯现象见用例文档「AI 测试实测红灯」注记），改动后全部转绿：

| 用例 | 文件 | 修复前 | 修复后 |
| ---- | ---- | ---- | ---- |
| SC-35 | `node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` | 红：运行记录含 `batchId: null` | 绿（该文件 25/25） |
| SC-37、SC-38、SC-39 | `node --test scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` | 三条红（现象见用例文档） | 绿（该文件 10/10） |
| SC-01～SC-40 全量 | 上面四个本单文件 | 36 绿 4 红 | 40/40 全绿（loop-next 25、loop-panel 10、new-init-entry 3、new-form-entry 2） |

`npm run lint` 退出码 0（0 错误 0 警告）。用例与 lint 配置零改动。

### 影面对照（不使任何既有用例由绿变红）

在同一工作区改动后实跑受影响面（与 dev 基线主仓对照）：

- `ui/tasks/tasks.test.mjs` 22/22 绿（r5 时该文件还有 22 条既有红，本轮 dev 上已由他单迁移转绿，本单改动后仍全绿）；
- `ui/batch` 全目录 28/28 绿；12 个 refine 相关套件（bin/tasks 4 个 + ui/tasks 8 个）103/103 绿——SC-35 的字段收缩没有影响任何分析回执 / 挂起 / 续跑路径；
- `force-closeout-req-20261206-001` 7/7、`i18n-wiring` 4/4、`board-poll-inflight-bug-20261202-003` 2/2、AI 测试面板与定时任务面板套件 29/29、`busy-round-copy-prompt-bug-20261206-002` 与 `worktree-records-refresh-bug-20261203-010` 全绿——预取与面板重绘没有打断任何轮询 / 草稿 / 观测断言；
- `dispatch-draft-poll-rebuild-bug-20261205-002` 的 SC-10 在工作区与 dev 基线（主仓 scripts 零改动，同一提交 `2ebdca5a`）同为红、失败断言相同（`'' !== '草稿任务'`）——属改动前既有失败，与本轮无关，本轮只报告不修。

### 与分析口径的两点说明（供人工复核参考，不阻塞本单）

1. AI 分析分区首帧态与 AI 开发分区对称实现（「读取中… / 读取失败：原因 + 重试」）：README「界面展示」的加载中 / 读取失败承诺写在两个 loop 分区的面板上，已确认用例只点了 AI 开发分区（SC-37/38），分析分区按同款补齐，避免同一面板两个分区承诺不一致。
2. SC-38 的确定性依赖「进入任务模块即预取」：没有预取时，「读取失败」的渲染与用例读面板文本存在真实竞态（点开分区后才发请求，实测连跑三次全输）。预取属于展示层时序安排，不改变任何判定逻辑；若人工认为该请求多余，可退回非预取方案，但 SC-38 将回归不稳定。

## 实施记录（第 5 轮，2026-12-05）：补上「已有一轮在运行时重复启动被拒绝」（SPEC-03-2）

### 出了什么问题

2026-12-04 晚，AI 测试（run-20261204-231123-7942）对本单六条补登记用例（SC-21～SC-26）实测：5 绿 1 红。红灯是 SC-26「已有一轮在运行时重复启动被拒绝」——在「本轮已开始（`runtime/dispatch/loop.json` 写过 `startedAt`）、无在途运行、队列里还有一条已计划条目」的现场，再点面板「开始」，`POST /api/batch/create` 返回 200 并照常开出新一轮（期望 400，提示「已有进行中的任务：同一时间只有一轮执行」）。这不是别的提交引入的新回归，而是 SPEC-03-2 一直没实现：第 3 轮改造 `/api/batch/create` 时只写了「队列已空则拒绝」，没有写「已有一轮在执行则拒绝」。系统据此把条目退回已计划，本轮按用例修复实现，用例零改动。

### 原因

改造后的 `scripts/server.mjs` 处理 `/api/batch/create` 时只做了一个判断：`i_checkLoop` 显示没有在途运行、且实时队列为空，才拒绝（提示「当前没有可领条目」）；其余情况一律 `i_loopReset` 重置标记并返回 200。`loop.json` 里「本轮已开始」的起点标记（`startedAt`）没有任何消费方，重复点「开始」会把起点时间悄悄改掉、再复制一份调度提示词，让人以为可以同时开两轮。

### 改了什么

只改业务实现两处，用例与 lint 配置零改动：

1. `scripts/lib/batch.mjs` 新增内部接口 `i_loopStart(dataDir)`（包内协作级别，消费方是 server），把「开新一轮」的三个判定收敛到一起，顺序是先拦截、后重置：
   - **已有一轮在执行 → 抛「已有进行中的任务：同一时间只有一轮执行」**（对应 SPEC-03-2）：满足「未终止，且（有在途运行，或本轮已开始且队列里还有可领条目）」即算在执行。终止后放行再开（SPEC-03-4，SC-14/SC-15 守护）；队列已空且无在途时不进入运行态（SPEC-03-1，SC-25 守护）。
   - **队列已空且无在途 → 抛「当前没有可领条目…」**：沿用原措辞与行为。
   - **放行 → `i_loopReset` 写起点标记**，返回候选数。
   - 拒绝路径不触碰 `loop.json`（SC-26 断言起点标记逐字不变）。
2. `scripts/server.mjs` 的 `/api/batch/create` 处理改为调用 `i_loopStart`，成功回执内容不变（`ok/created/agent/counts/prompt`）。

连带一处访问级别降级：`i_loopReset` 原导出给 server 用，收敛后只剩 batch.mjs 内部使用，全仓无其他消费方（grep 核对，仅注释提及），按项目约定取消导出并改名 `f_loopReset`——这也是 `npm run lint` 的 `atb/no-unused-exports` 判定要求，不是为过 lint 而改规则。

### 先红后绿的证据

修复前（工作区在改动前与 dev 同源）：

| 用例 | 命令 | 修复前 | 修复后 |
| ---- | ---- | ---- | ---- |
| SC-26 | `node --test scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` | 红：`重复启动应被拒绝：200 {"ok":true,"created":true,…}`（200 ≠ 400），文件 5/6 通过 | 绿：6/6 |
| SC-21～SC-24 | `node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` | 绿（15/15） | 绿（15/15） |
| SC-16～SC-18 | `node --test scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` | 绿（3/3） | 绿（3/3） |
| SC-19、SC-20 | `node --test scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` | 绿（2/2） | 绿（2/2） |

改动前先实测确认红灯存在（上面的 SC-26 红），再改实现跑绿；`npm run lint` 修复过程中一度报 `i_loopReset` 死导出，按降级处理后 0 错误 0 警告（退出码 0）。

### 影响面对照（不使任何既有用例由绿变红）

改动只影响「重复点开始」这一种 previously-放行的场景；单次启动、终止后重启、队列空拒绝的路径行为不变。在同一工作区改动前后各跑一轮对照：

- `scripts/tests/ui/tasks/tasks.test.mjs`（25 例）：改动前后同为 3 绿 22 红——22 条失败全部是既有迁移未完成的失败（该文件属本单「受影响的既有用例」B 类改写范围，按用户决定本轮不处理）。对照方法：先把本单两处源码改动暂存出去、在 dev 原版代码上跑一份纯净基线，再还原改动跑同一文件，逐用例名单见 `runtime/dispatch/runs/run-20261205-765/` 下 pristine-tasks.test-tap.txt（原版）与 after-tasks.test-tap.txt（修复后），两者逐用例一致，无一条由绿变红。
- `scripts/tests/ui/requirements/requirements-tasks.test.mjs`（7 例）：改动前后同为 6 绿 1 红（SC-REQ-TASK-07，既有失败）。
- `scripts/tests/ui/batch/receipt-usage.test.mjs`、`retire-dep-blocked-req-20261124-004.test.mjs`、`worker-spec-refresh-bug-20261202-034.test.mjs`：改动前后同为全红（既有失败），数量不变。

### 上报受阻记录（2026-12-05）：用例保护检查误报，已登记 BUG-20261205-001 待人工决策

修复完成、用例与 lint 全绿之后，`atb report` 被「已确认用例保护检查」拦下：指认 `scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs` 的 SC-04 被「本单修改」。本轮没有触碰任何测试文件（改动只有 `scripts/lib/batch.mjs`、`scripts/server.mjs`），工作区该文件与 dev 完全一致。误报根因：上轮合回后工作区目录被清理，本轮认领在工作区「新建/重建」分支里进行，该分支返回值不带 `baselineSync`，BUG-20261201-006 的基线校正（把 dev 上他单改过的测试文件条目换成目标分支版本）被跳过——基线里留存的还是 r4 认领时的旧版本，而 dev 在 r4 认领后由 BUG-20261204-004（bebf4642）改过这个文件，对照时把 dev 自带的改动误算到本单头上。拦截提示的「恢复到认领时的版本」会把 dev 已合入的他单改动回退掉，不能照做；用例本身没有写错，也不需要交回分析修订。已按 /bug 口径登记 BUG-20261205-001（独立 Bug，不填引入来源），本条目按「需人工决策」流程 hold：请人工决定是批准按 BUG-20261201-006 同一口径校正该文件的基线条目后原运行重新上报，还是先修复 BUG-20261205-001 再重新认领。证据与归因全文：`agent-team-board/runtime/dispatch/runs/run-20261205-765/report-blocked-case-protection.md`。本单第 5 轮修复本身（两处源码改动 + 26/26 用例 + lint 0/0）已完成并随工作区保留。

### 与分析口径的两点说明（供人工复核参考，不阻塞本单）

1. 「已有一轮在执行」里「有在途运行」不要求 `startedAt` 存在：调度会话直接 `loop next` 领取（不经面板「开始」）时 `loop.json` 可能还没写起点标记，此时点「开始」同样按 SPEC-03-2 拒绝，避免人工误以为可以并行开第二会话。终止态（`aborted`）不受此判断影响，仍可再开。
2. 本轮未动的既有失败：`tasks.test.mjs` 等 B/C 类迁移与本轮之前已存在的失败，按用户在 r4 时的决定继续不处理；本单 26 条登记用例全部绿灯。

## 实施记录（第 4 轮，2026-12-04）：修复「登记条目 / 初始化看板」入口报未定义

### 出了什么问题

本条目的功能提交 `26c602fe`（去掉批次概念）合入后，在终端执行 `atb new req`、`atb new bug`、`atb init` 会立刻失败并提示「✗ i_localDateStamp is not defined」；在网页上点「新建」表单的「创建」或首页的「初始化」，服务器返回 500。也就是说，登记条目和初始化看板这两个最基础的入口整体不可用，与本条目要去掉的批次功能并无关系。

### 原因

- `scripts/lib/core.mjs`（看板核心数据层）自己有两处要用「当天的日期戳」这个工具函数 `i_localDateStamp`：初始化时把它写进 `runtime/config.json` 的 `date` 字段；生成需求 / Bug 编号时用它拼出 `REQ-日期-序号`。函数本体一直由 `scripts/lib/core-base.mjs` 导出。
- 回归之前，`core.mjs` 除了自己用，还把这个函数「再导出」一次转给 `refine-store.mjs` 使用。`26c602fe` 去掉批次概念时，`refine-store.mjs` 不再需要它，于是提交把 `refine-store.mjs` 里的用法和导入删掉了——这是对的；但它顺手把 `core.mjs` 里的「再导出行」和「导入行」也一起删了，而 `core.mjs` 自己的两处用法还在，于是运行到那里就报未定义。
- 项目 lint 没有启用「检查未定义变量」的规则（`no-undef`），所以静态扫描拦不住，只有真正执行到新建 / 初始化时才暴露。

### 改了什么

只改业务实现一处：在 `scripts/lib/core.mjs` 从 `./core-base.mjs` 的导入列表里补回 `i_localDateStamp`（回到 `26c602fe` 之前的位置），并在上方加两行注释说明「这是本文件自用」，避免以后再被当成无人使用而误删。没有改动任何测试用例、lint 规则或配置。

**没有补回「再导出行」**，判断依据：再导出块的用途是让既有的引用方不必改导入路径。查遍全仓，回归之后没有任何文件从 `core.mjs` 按名导入这个函数——`batch.mjs` 一直直接从 `core-base.mjs` 导入，`refine-store.mjs` 已不再使用，测试代码也没有引用（`requirements-lifecycle` 用例用的是测试侧自己写的同名私有函数）。没有使用方的导出按项目的访问级别约定不应保留，所以只补导入、不补再导出。

### 先红后绿的证据

修复前先运行两个新用例文件，5 条全部因为回归而失败：

| 用例 | 文件 | 修复前（原样） | 修复后 |
| ---- | ---- | ---- | ---- |
| SC-16 | `scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` | `atb new req 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`，实际退出码 1 | 通过 |
| SC-17 | 同上 | `atb new bug 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`，实际退出码 1 | 通过 |
| SC-18 | 同上 | `atb init 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`，实际退出码 1 | 通过 |
| SC-19 | `scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` | `新建需求应创建成功（服务器回包：{"error":"i_localDateStamp is not defined"}）`，`500 !== 201` | 通过 |
| SC-20 | 同上 | `页面初始化应成功（服务器回包：{"error":"i_localDateStamp is not defined"}）`，`500 !== 200` | 通过 |

修复后的验证：

- 两个用例文件 5/5 通过；`npm run lint` 退出码 0。
- 真实命令冒烟（在临时空目录用本工作区的 CLI）：`atb init` 输出「已初始化看板数据目录」、分支为 dev；`atb new req "冒烟：登记一条需求" --desc "…"` 返回 `REQ-20261204-001`；`atb new bug "冒烟：登记一个缺陷"` 返回 `BUG-20261204-001`；`runtime/config.json` 的计数为需求 1、Bug 1。
- 既有用例逐条核对：在同一工作区只切换这一行导入，各跑一轮对照（16 个测试文件、共 124 条用例）。协调方给出的 37 条里，**28 条由红转绿**；**1 条（`drawer-tabs-row` 的 SC-REQ-TABSROW-05）修复前后都是绿的**，与回归无关；**8 条没有转绿**，它们修复前后失败原因完全相同——都卡在已被本条目功能移除的批次命令上（`batch check`、`refine create`，报「批次机制已移除（REQ-20261201-012）」），属于尚未执行的既有用例迁移范围，本轮按用户决定不处理，也没有去改它们。8 条是：`ui/batch/batch-autocommit` 的「队列已结束但确认未闭环时不提示可启动新一轮」「待确认提交与失败记录并存时优先提示人工核对」「待确认提交与在途执行并存时优先提示核对在途」；`bin/agent/delete-worktree-req-20261126-005` 的 SC-01、SC-02、SC-05；`bin/tasks/refine-existing-refs-bug-20261128-008` 的 SC-01；`bin/tasks/refine-autocommit-bug-20261125-001` 的 SC-12。对照中没有任何用例由绿变红，说明这次修复没有引入新问题。

### 仍未解决、本轮不处理

**全量测试没有转绿。** 剩余失败分两类：一是本条目「受影响的既有用例」里 B、C 两类的迁移尚未执行（上文的 8 条就在这一类）；二是本轮之前就存在的失败。用户已决定本轮不做这部分，所以本轮没有运行全量用例，也没有修改任何既有用例或公共测试辅助。

### 附加诊断：是否还有同类遗漏

用放在仓库外的临时 ESLint 配置启用 `no-undef`，对工作区 `scripts/` 做只读扫描（`hooks/` 下没有 JS 文件），并在仓库外核对所有按名导入是否真的存在于目标模块（这是 `no-undef` 抓不到的盲区：再导出被删、别处仍按名导入）。结论：

- 生产用的 Node 代码（`scripts/lib`、`atb.mjs`、`server.mjs` 等）没有未定义引用；全部 334 个 `.mjs` 文件的按名导入没有缺失。`26c602fe` 没有留下其他「导入被删但仍被使用」的问题，所以没有需要一并补回的内容。
- 发现一处**与本次回归无关**的悬空引用，只报告不修：`scripts/web/app.js` 第 75 行 `renderBanner: (...args) => f_renderBanner(...args)` 引用的 `f_renderBanner` 已不存在——它是由 REQ-20261201-005 的提交 `3d417870`（2026-12-02，早于 `26c602fe`）删掉定义时漏删的调用桩。目前仓库里没有任何地方真正调用它（只在 `actions/application.mjs` 里作为参数向下传递），所以页面照常工作；但一旦有人调用 `renderBanner` 就会报未定义。
- 其余扫描结果都不是问题：压缩的第三方库（`mermaid.min.js`、`marked.min.js` 等）里的 `define` 等是打包产物；测试文件里的 `state`、`f_renderDrawer` 等出现在 `f.page.evaluate` 回调里，属于浏览器页面上下文的全局，是跨上下文扫描的误报。
