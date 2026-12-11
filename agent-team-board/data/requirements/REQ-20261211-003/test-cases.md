# 测试用例 — REQ-20261211-003 两条等待页面定时器的用例改用页面假时钟，不再真实等待

> TDD 流程：分析阶段登记红灯用例（本单行为未实现时断言失败），开发把两条目标用例接上页面假时钟后跑绿。门禁经世界内虚拟 node --test 整文件真实运行目标文件（真实页面与生产前后端），只观测通过性与逐用例耗时，不做源码字符串检查、不用占位断言。

## 用例统计

- **总数**：登记红灯用例 2 条，全部在新文件 `scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs`（ui 分区）；SC-3、SC-4、SC-5 复用这 2 条门禁用例的断言承载（每组引用块与承载关系见具体用例），无独立新用例。无护栏用例登记；既有用例修订 2 条（按规格 SC-1 / SC-2 只换时间控制方式，见下方「用例影响」）。
- **规格覆盖**：SC-1（门禁 1 条）、SC-2（门禁 1 条）、SC-3（复用 SC-1 / SC-2 两条）、SC-4（复用 SC-1 / SC-2 两条）、SC-5（复用 SC-1 / SC-2 两条的退出码与看门狗断言）。
- **涉及文件与方法**：`scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 的 `test_SC_1_审核失败提示用例改用页面假时钟门禁`、`test_SC_2_批量提交徽标用例改用页面假时钟门禁`。
- **入口与装配**：ui 分区——经 lite 链装配（`atb serve` 启动、共享浏览器导航业务首页 `/?project=/mock/project`），耗时观测在世界内经虚拟 `node --test`（lite-child_process）整文件单独运行目标文件，真实执行生产页面链路（真实浏览器与前后端），按内层 TAP 逐用例 `duration_ms` 断言阈值，45 秒看门狗超时强杀。门禁口径对齐既有耗时门禁先例 `build-docs-prompt.test.mjs` 的 SC-BUILD-DOC-PROMPT-11。
- **红灯形态（2026-12-11 停放工作区实测）**：`node --test --test-name-pattern "^(SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒|SC-2 批量提交徽标用例整文件门禁：全部通过且目标用例低于1500毫秒)$" scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs`——退出码 1、stderr 为空，两条均失败于耗时断言（ERR_ASSERTION、failureType testCodeFailure）：SC-1 实际 4340.009ms、SC-2 实际 3012.170ms（阈值 1500ms）；同轮预期 1（目标文件整体通过，退出码 0）与预期 2（目标用例在 TAP 顶层恰好一次且 ok）全部通过——红灯只来自「真实等待尚未消除」，正是本单尚未实现的行为，不是装配失败。
- **lint**：`npx eslint --max-warnings 0 scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 实测 0 错误 0 警告（未改任何规则、配置或忽略项）。
- **用例影响（既有用例修订登记，2026-12-11 续处理分析轮）**：下表两条既有用例按规格 SC-1 / SC-2 修订——只换时间控制方式（真实等待改页面假时钟显式推进），断言内容逐字保留，属**规格要求的可执行用例修订**，不是放宽断言或跳过验证。修订现场来自开发轮 run-20261211-937 的实施（上报被 REQ-20261125-001 已确认用例保护检查拦下：该检查按认领基线逐字对照、不读文档，而本条修订登记当时未入档），本轮核对工作区改造与规格一致后在此登记，refine done 后按修订版重存基线，下次实施直接收口。

| 受影响用例（编号与名称） | 实际文件/方法 | 对应规格 | 受影响的输入、预期或副作用 | 修订动作及原因 |
| --- | --- | --- | --- | --- |
| `testReviewFailureReasonStaysBesideButtonAndRetry` | `scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs` | SC-1 | 变的只有「失败提示自动消失」的等待方式：原 8 秒真实时间 `expect.poll` 等 toast 消失，改为显式推进页面时间触发；失败说明出现与原文、按钮旁说明仍在、按钮恢复「通过审核」、重试转「已审核」、失败与重试各一次审核请求等断言逐字保留 | 打开发布页改传 `{ pageClock: true }`（lite 统一入口，经 `i_openDocuments` → `i_openBuild` → `i_openBoard` 原样透传）；推进前先断言基线（toast 类名不含 hidden，失败提示仍在显示）→ `page.clock.runFor(4000)` 一次推进超过提示停留时长（生产代码 3200 毫秒）→ 断言 toast 类名含 hidden、按钮旁失败说明（data-review-error 挂点）仍在。原因：SC-1 明确要求该用例启用页面假时钟、失败提示消失时刻改由测试显式推进后断言，消除三次约 1 秒的真实轮询等待 |
| `SC-BATCH-COMMIT-03 已完成条目未提交徽标`（`test_SC_BATCH_COMMIT_03_已完成条目未提交徽标`） | `scripts/tests/ui/batch/batch-commit-retire.test.mjs` | SC-2 | 变的只有「页面发出取提交状态请求」的等待方式：原真实等待页面 2 秒轮询，改为显式推进页面时间触发；行内直显「未提交」徽标、不请求已回退的批量 Commit 端点等断言逐字保留（原 `expect.poll` 断言与消息保留，阈值由 `> 0` 改为相对基线 `> base`，因打开看板的统一入口已代推首拍） | 打开看板经 `i_boardData` 透传 `pageClock: true`；推进前先记 `/api/commit/item-status` 请求计数基线（此时计数不因推进新增）→ `i_advancePollUntil` 按每拍 2000 毫秒推进到观察到请求为止（规避 BUG-20261210-003 在途保护跳拍不补发，不用固定睡眠）→ 保留原 `expect.poll` 断言（请求已发出）。原因：SC-2 明确要求该用例启用页面假时钟、推进超过一个轮询周期（2000 毫秒）后断言请求已发出，消除 2 秒级真实等待 |
| 其余用例（审核忙态两用例、批量提交其余三用例） | 同两文件 | SC-4 | 不受影响：不启用页面假时钟、断言内容零改动 | 保留不动，由门禁预期 1（整文件退出码 0）守护照常通过 |

  复测结果（2026-12-11 续处理轮，停放工作区实测，全绿）：`node --test scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs` 3 例通过（目标用例 492ms，改造前 4340ms）；`node --test scripts/tests/ui/batch/batch-commit-retire.test.mjs` 4 例通过（目标用例 258ms，改造前 3012ms）；`node --test scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 2 例通过（登记时的耗时红灯已转绿）——三个文件退出码均为 0，目标用例耗时均低于 1500 毫秒阈值（SC-3 达成）。改动文件及关联装配文件 `npx eslint --max-warnings 0`（build、batch 目标文件与 lite-board / lite-build-util）0 错误 0 警告。README「实施时需要先确认的两点」已在开发轮落实：`pageClock` 透传链路核对并实测通过；暂停时钟下发布页的点击（选版本、进文档步）与弹窗点击不依赖页面定时器，无需先推进时钟。

  复核记录（2026-12-11 第二次分析轮 run-20261211-222355-5530）：上一轮登记 done 转计划后人工把它移出计划退回已接受，本轮对该登记做真实复核，**结论：登记与工作区实现一致、修订依据成立、复测全绿，登记维持不变，无新增红灯用例**。逐项核对事实如下——

  1. **登记与实际改动逐字一致**：以开发轮 run-20261211-937 现场停放提交 `2ca6f8b7` 相对其合并基线 `eca3d021` 的差异为准（该提交只含两个目标测试文件与 design.md 实施记录；上一轮 `26db2f9e` 只补 test-cases.md），工作区当前 HEAD 与其一致、无未提交改动。build 文件仅两处改动：用例注释四要素同步记录 SC-1 时间控制改造；`i_openDocuments(t)` 改传 `{ pageClock: true }`；原 8 秒真实等待的 `expect.poll` 换成「推进前基线（toast 类名不含 hidden）→ `page.clock.runFor(4_000)`（一次超过提示停留时长 3200 毫秒）→ 断言 class 含 hidden」，按钮旁失败说明（data-review-error）仍在的断言逐字未动，其余断言（失败说明含服务端错误原文、按钮恢复「通过审核」、重试转「已审核」、失败与重试各一次审核请求）零改动。batch 文件仅一处改动：import 增加 `i_advancePollUntil`；`i_boardData` 透传 `pageClock: true`；推进前记 `/api/commit/item-status` 请求计数基线 `base`；按 `i_advancePollUntil` 推进到观察到请求为止；原 `expect.poll` 断言与消息保留、阈值由 `> 0` 改为 `> base`；「未提交」徽标与不请求已回退端点两断言零改动。与「用例影响」表格逐项对照无出入。
  2. **修订依据成立**：README 规格 SC-1 / SC-2 原文即要求这两条用例启用页面假时钟统一入口、把等待时刻改为测试显式推进后断言、其余断言逐字保留——本单的交付物就是这两条用例的时间控制改造（交回分析留痕 run-20261211-937 同口径）。所依赖的统一入口真实存在：`scripts/tests/lib/lite-board.mjs` 第 236–267 行的 `pageClock` 装配（REQ-20261208-006）；透传链路 `i_openDocuments` → `i_openBuild` → `i_openBoard` 均以 `...rest` 展开透传（`scripts/tests/lib/lite-build-util.mjs`），`i_boardData` 同样透传；`i_advancePollUntil`（lite-board.mjs 第 345 行起）实现与登记口径一致——每拍 `runFor(2_000)` 推进到观察到为止、最多 5 拍、无固定睡眠（BUG-20261210-003 在途保护口径）。
  3. **门禁登记可解析且断言结构一致**：门禁文件 `scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 的两个具名用例方法（`test_SC_1_审核失败提示用例改用页面假时钟门禁` 第 70 行、`test_SC_2_批量提交徽标用例改用页面假时钟门禁` 第 101 行）与本文档全部 8 个 code-ref-js 引用块一一对应、均可解析到唯一具名用例；文件内断言与登记描述一致（预期 1 内层退出码 0、含 45 秒看门狗 SIGKILL 强杀分支；预期 2 TAP 顶层恰一次且 ok；预期 3 duration_ms > 0 且 < 1500）。
  4. **本轮复测（停放工作区实测，全绿）**：`node --test` 三个文件各跑一次——build 文件 3 例通过（目标用例实测 484.7ms）、batch 文件 4 例通过（目标用例实测 252.2ms）、门禁文件 2 例通过；三个文件退出码均为 0，目标用例耗时均低于 1500 毫秒阈值（SC-3 持续达成）。工作区 `npm run lint`（eslint . --max-warnings 0）0 错误 0 警告，未改任何规则、配置或忽略项。本轮未新登记引用块，按领取规则已有引用块不重跑红灯、所在文件不另跑 lint。

  2026-12-12 续轮复核（run-20261212-020324-6816）：在停放提交 `03218654` 上重新运行耗时门禁，两条均通过，退出码为 0。门禁分别整文件运行两个目标测试文件，并验证目标用例单次通过且各自耗时低于 1500 毫秒。原有引用和用例修订登记保持有效。本轮无新增规格或用例。开发续跑时应以停放工作区里的修订版建立已确认用例基线，原因见设计中的复工收口记录。

## 具体用例

### 正常流程

### SC-1 发布文档审核失败用例改用页面假时钟

完整规格：发布文档审核失败用例改用页面假时钟：build-review-approve-busy-bug-20261207-008.test.mjs 的 testReviewFailureReasonStaysBesideButtonAndRetry 打开发布页时启用页面假时钟统一入口（lite-board 的 pageClock 选项），失败提示自动消失的时刻改由测试显式推进页面时间后断言——推进前先断言基线（失败提示仍在显示），推进超过提示显示时长后再断言提示已隐藏（toast 的 class 含 hidden）、按钮旁失败说明（data-review-error 挂点）仍在；其余断言逐字保留（失败说明出现且含服务端错误原文、按钮恢复「通过审核」可点、重试成功转「已审核」、失败与重试各发出一次审核请求）。

验证路径：分析阶段的可观察承载是整文件耗时门禁——改造完成后该用例断言不变、目标文件在 45 秒看门狗内整体通过，且目标用例 duration_ms 低于 1500 毫秒（不再有三次约 1 秒的真实轮询等待）。「启用 pageClock、显式推进、推进前基线」是改造后用例的内部结构要求，随开发实施并按本条规格评审核对；门禁黑盒只观测通过性与耗时。

##### SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒

- 前置：lite 世界装配（空看板，仅承载世界内虚拟 node --test）。
- 操作：整文件单独运行 `scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs`（3 条用例，45 秒看门狗）→ 断言内层退出码 0 → 断言目标用例在 TAP 顶层恰好执行一次且为 ok → 断言其 duration_ms 低于 1500 毫秒。
- 现状（红灯，已转绿）：登记时目标用例实测 4340.009ms，耗时断言失败（ERR_ASSERTION）；前两项预期通过。2026-12-11 开发按 SC-1 完成改造（见用例影响修订登记）后复测通过，目标用例 492ms。

```code-ref-js
{"path":"scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs","method":"test_SC_1_审核失败提示用例改用页面假时钟门禁"}
```

### SC-2 批量提交徽标用例改用页面假时钟

完整规格：批量提交徽标用例改用页面假时钟：batch-commit-retire.test.mjs 的「SC-BATCH-COMMIT-03 已完成条目未提交徽标」打开看板时启用页面假时钟统一入口（lite-board 的 pageClock 选项），页面发出取提交状态请求的时刻改由测试显式推进页面时间后断言——推进前先断言基线（取提交状态请求计数未因推进新增），推进超过一个轮询周期（2000 毫秒）后再断言 /api/commit/item-status 请求已发出；其余断言逐字保留（行内直显「未提交」徽标、不请求已回退的批量 Commit 端点）。

验证路径：与 SC-1 同构的整文件耗时门禁——改造完成后目标用例不再真实等待页面 2 秒轮询，duration_ms 低于 1500 毫秒；「启用 pageClock、推进一个轮询周期、推进前基线」随开发实施并按本条规格评审核对。

##### SC-2 批量提交徽标用例整文件门禁：全部通过且目标用例低于1500毫秒

- 前置：lite 世界装配（空看板，仅承载世界内虚拟 node --test）。
- 操作：整文件单独运行 `scripts/tests/ui/batch/batch-commit-retire.test.mjs`（4 条用例，45 秒看门狗）→ 断言内层退出码 0 → 断言目标用例在 TAP 顶层恰好执行一次且为 ok → 断言其 duration_ms 低于 1500 毫秒。
- 现状（红灯，已转绿）：登记时目标用例实测 3012.170ms，耗时断言失败（ERR_ASSERTION）；前两项预期通过。2026-12-11 开发按 SC-2 完成改造（见用例影响修订登记）后复测通过，目标用例 258ms。

```code-ref-js
{"path":"scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs","method":"test_SC_2_批量提交徽标用例改用页面假时钟门禁"}
```

### SC-3 两条用例不再真实等待

完整规格：两条用例不再真实等待：改造后两条用例单独运行时不再出现 1 秒级或 2 秒级的真实等待空档（用例开头的文件启动开销除外），每条用例自身的耗时按目标文件单独运行的 TAP 逐用例 duration_ms 计降到 1500 毫秒以内。

说明：本规格覆盖两条目标用例各一次，SC-1 与 SC-2 两条门禁用例分别承载（各自的预期 3 即本规格的阈值断言），红灯证据与阈值口径完全一致，不再另设独立用例。

##### SC-3 耗时阈值断言（由 SC-1 / SC-2 门禁用例的预期 3 承载）

- 承载：SC-1 门禁的预期 3（审核失败提示用例 duration_ms < 1500，红灯实测 4340.009ms）＋ SC-2 门禁的预期 3（未提交徽标用例 duration_ms < 1500，红灯实测 3012.170ms）。
- 转绿条件：开发改造后两条门禁的预期 3 在真实运行中同时通过（已于 2026-12-11 复测达成，见用例影响复测结果）。

```code-ref-js
{"path":"scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs","method":"test_SC_1_审核失败提示用例改用页面假时钟门禁"}
```

```code-ref-js
{"path":"scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs","method":"test_SC_2_批量提交徽标用例改用页面假时钟门禁"}
```

### SC-4 其余用例不受影响

完整规格：其余用例不受影响：两个目标文件里未启用页面假时钟的其余用例（审核忙态两用例、批量提交其余三用例）照常运行且全部通过——目标文件整体运行退出码为 0，任何用例的断言内容都不因本单改变。

说明：本规格由两条门禁用例的预期 1（内层退出码 0）承载——两个目标文件都整文件运行，其余用例与目标用例在同一次真实运行里共同判定；断言内容不变由本条规格约束开发实施（门禁只能观测通过性，不读源码）。

##### SC-4 整文件退出码断言（由 SC-1 / SC-2 门禁用例的预期 1 承载）

- 承载：SC-1 门禁的预期 1（build 文件 3 条用例整体通过）＋ SC-2 门禁的预期 1（batch 文件 4 条用例整体通过）；登记时两条预期均通过（其余用例本就照常），红灯不在本规格。
- 转绿条件：改造后两条门禁的预期 1 继续通过（其余用例不受 pageClock 影响）。

```code-ref-js
{"path":"scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs","method":"test_SC_1_审核失败提示用例改用页面假时钟门禁"}
```

```code-ref-js
{"path":"scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs","method":"test_SC_2_批量提交徽标用例改用页面假时钟门禁"}
```

### 异常流程

### SC-5 门禁的失败判定

完整规格：门禁的失败判定：目标文件任一用例失败（含目标用例自身断言失败）或整体运行超过 45 秒看门狗被强杀（SIGKILL、退出码 null）时，对应耗时门禁用例必须以断言失败（ERR_ASSERTION）报红退出，不得误报通过；本单登记的红灯形态即门禁的耗时断言失败（实测 4340 毫秒与 3012 毫秒，超出 1500 毫秒阈值），内层失败分支由门禁的退出码断言承载。

说明：失败判定由两条门禁用例的预期 1 承载——内层退出码断言把「任一用例失败（退出码非 0）」「看门狗强杀（退出码 null、signal SIGKILL）」都判为门禁失败，不误报通过；它与其正常判定共用同一具名用例，红灯证据与 SC-1 / SC-2 共用（登记时的红灯正是门禁自身的耗时断言失败，内层失败分支是同一断言链的另一种触发形态），不另设独立红灯用例。

##### SC-5 内层失败与看门狗强杀判红（由 SC-1 / SC-2 门禁用例的预期 1 承载）

- 承载：SC-1 / SC-2 门禁的预期 1（`assert.equal(closed.code, 0, …)`——退出码非 0 与 null 都不等）。
- 转绿条件：改造后任一目标文件若出现用例失败或超时，门禁即以 ERR_ASSERTION 报红（退出码断言分支）。

```code-ref-js
{"path":"scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs","method":"test_SC_1_审核失败提示用例改用页面假时钟门禁"}
```

```code-ref-js
{"path":"scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs","method":"test_SC_2_批量提交徽标用例改用页面假时钟门禁"}
```
