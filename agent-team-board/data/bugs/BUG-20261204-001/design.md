# 设计 — BUG-20261204-001 全量用例报错修复

> 由 Agent 在 /dev 开发前补充，人可随时批注。本设计的全部结论基于 2026-12-04 在 dev（HEAD 5180a6e9）的一次全量 `npm test` 实测（日志要点已摘录进本文，退出码 1，1363 例中 269 失败）与 Git 提交核查。

## 引入来源（源单）

本条不是单一来源引入的缺陷，而是「多处改动没有同步维护全量测试」叠加的结果。按证据（提交哈希均已核实）逐个列明：

1. **主源单：REQ-20261201-012「去掉批次概念」**（条目已核验存在，当前 in-progress）。实现分两笔进入 dev：26c602fe（2026-12-03 22:47）与 7f6ea0dd（2026-12-03 23:46）。这两笔共改 8–9 个源码文件（batch.mjs、refine-store.mjs、atb.mjs、server.mjs、app.js、i18n.js 等），**没有同步修订任何调用旧批次命令的测试文件**。全量实测中 234 个失败（132 个直呼「批次机制已移除」+ 45 个空输出 JSON 解析失败 + 57 个 UI 等旧运行态元素超时）都指向这一处。项目开启 litenvi 后开发只跑关联用例，这批债因此累积到全量运行才暴露。
2. **依赖仓升级：litenvi-node（file: 本地依赖，非本仓条目）**。/Users/adichou/Documents/src/litenvi-node HEAD b54fa90（2026-12-01 02:40）把 lite-ai-agent 从「只跑钩子管线」升级为「可直接调用的宿主工具」（Write/Edit/apply_patch/exec_command 自行触发钩子、补丁严格匹配上下文）。失败报错栈第一手指向该仓 i-ai-agent-tools.mjs（「File has not been read yet」）——17 个失败（6 个先读后写 + 11 个守卫不再拦截）由此引入。本仓曾以 REQ-20261130-002（26363e1e，已核验存在）迁移过一批用例到新宿主接口，但未覆盖上述 17 个。
3. **人工撤回：a611646b（2026-12-03 20:21，人工提交）**——主题「撤回过宽的合回兜底闸」，删除 scripts/lib/worktree.mjs 中 BUG-20261203-006 的兜底闸实现（-35 行，含 f_reportedChangeSet 与整理提交后的遗留检查）。BUG-20261203-006 的登记用例因此在当前 dev 上必败。**这 1 个失败归属 006，不计入本条缺陷**，列在此处只为解释全量报告里它的存在。
4. **REQ-20261203-003「定时任务去掉变异测试部分，全量测试加分支覆盖率统计」**（条目已核验存在，当前 in-progress）：提交 f4de343d 给 package.json 的 test 脚本加 `--experimental-test-coverage`，守护用例 scripts/tests/config/package.test.mjs 的正则（`node --test` 后紧跟带引号通配）未同步，1 个失败由此引入。
5. **其余 16 个失败：未定位**。初步线索指向 2026-12-03 前后的界面类提交（7f6ea0dd、0fa6841a「讨论提示词加加载答案」、5fb91cab「慢请求日志与 Git 异步」），但尚未逐例核实，不排除存在产品缺陷。修复阶段先定位再定归属，禁止把未定位失败归到任何单号名下。

## 根因分析

按六类失败逐类归因（数字与实测日志一一对应）：

### 1. 批次命令残留用例（132 + 45 = 177 个）

用例还按旧世界观写：先 `refine create` / `batch create` 建一轮，再 `batch check` / `batch next` 推进。REQ-20261201-012 删除了这些命令，命令入口统一改报「批次机制已移除（REQ-20261201-012）」。两类表现：

- 断言「命令应成功」的用例直接失败（如 delete-worktree-req-20261126-005.test.mjs 的 SC-01～SC-05、SC-07、护栏、SC-10～SC-14，worktree-lifecycle 的 SC-49 等）；
- 不查成败、直接 `JSON.parse` 命令输出的用例报「Unexpected end of JSON input」（如 refine-verification-req-20261124-002.test.mjs 的 SC-01～SC-31、refine-autocommit-bug-20261125-001.test.mjs 的 SC-01～SC-12——已核对该文件 82 行确实调用 `refine create --json`）。

失败分布最集中的文件：refine-verification-req-20261124-002（31）、tasks.test.mjs（22）、worktree-lifecycle-req-20261125-005（共 16 个，15 个属本类、1 个属下文第 4 类 006）、refine-agent.test.mjs（15）、delete-worktree-req-20261126-005（12）、refine-autocommit-bug-20261125-001（12）、confirm-close-on-plan-bug-20261128-004（12）等。delete-worktree 一文件即覆盖 SC-01～SC-05、SC-07、护栏与 SC-10～SC-14 共 12 个用例。

### 2. 旧建轮界面用例（57 个）

UI 用例的公共装配（如 scripts/tests/ui/tasks/refine-agent.test.mjs 的 f_start）先点 `#refineCreate` 再等 `#refinePause` 可见。批次移除后，「启动分析」是一轮实时 loop，页面交互变了：点击后 5 秒内 `#refinePause` 不出现（元素本身在 app.js 4916 行仍存在，出现条件不再满足）。tasks.test.mjs（22）、refine-agent（15）、refine-next-continuation（4）、confirm-runtime-traces（3）、refine-hold 系列（3）、worker-spec-refresh（2）、batch-autocommit（2）等都在此列。

### 3. litenvi-node 宿主工具接口变化（6 + 11 = 17 个）

升级后的接口有两处合同变化，本仓 mock 装配（scripts/tests/lib/mock-agent.mjs）与其上的用例未跟上：

- **Write/Edit 必须先 Read**：hooks.test.mjs S1/S2/S3 等 6 个用例直接写文件，报「File has not been read yet. Read it first before writing to it.」（栈顶 i-ai-agent-tools.mjs:52）。同文件 S4/S5 通过——先读后写的路径是好的，问题只在未读先写。
- **守卫不再拦截**：hooks.test.mjs S6/S7/S8/S10、lite-ai-agent-req-20261126-004（2）、mock-agent-init-adapter-req-20261130-002（4）、codex.test.mjs（1）共 11 个用例期望「裸 git commit / 状态直写 / 改状态补丁被拦截」，实测 `blocked=false` 或 apply_patch 报「找不到补丁上下文」。新接口下工具自行触发钩子的方式与旧断言假设不一致，具体失配点需在修复阶段对照依赖仓接口定位。

### 4. 归属 BUG-20261203-006 的用例（1 个）

worktree-lifecycle-req-20261125-005.test.mjs 1856 行「整理后仍有未提交业务文件时停止合回」在 1876 行断言「有遗留业务文件时不得快进 dev」失败：期望 dev 停在 85aa635e，实际前进到 43aca38a（mock 世界内提交号，每次运行不同）。机制清楚：闸门代码（2ec578db 引入）被 a611646b 撤回后，合回不再检查整理提交后的遗留未提交文件，夹具留下的 src/leftover.js 被直接带进 dev。该用例在闸门修正版回到 dev 前必败——归属 006，不是本条要修的对象。

### 5. 测试脚本守护失配（1 个）

scripts/tests/config/package.test.mjs 24 行要求 test 脚本匹配 `/node --test ["']scripts\/tests\/\*\*\/\*\.test\.mjs["']/`，实际脚本是 `node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"`——中间多了覆盖率标志，正则不认。守护意图（防通配被 shell 展开）仍有效，只是没算上新标志。

### 6. 未定位（16 个）

已按现象归堆、每堆留线索，尚未定位到具体提交行：

- **上架目标设置页 6 个**：SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02。典型现象：#rtSave 保存按钮在「当前项目初态 none」时被禁用（用例期望可用）、.release-target 区域文本不符、locator.check 超时。
- **讨论菜单/提示词 3 个**：SC-REQ-DETAIL-09、SC-REQ-DETAIL-15（右键等不到「💬 讨论」菜单项）、SC-48 讨论提示词内容（worktree-drawer）。
- **确认续跑剪贴板 2 个**：SC-CONFIRM-31、SC-CONFIRM-05（t_clipboard 取不到内容）。
- **其余 5 个**：SC-BUG-005-06（代码检视页签点击 30 秒超时）、SC-CASES-TAB-06（抽屉滚动位置断言）、SC-SITE-08（终态「启动新一轮」按钮禁用态找不到 next）、SC-DISPATCH-20（强杀结算后执行记录未清空）、SC-DISPATCH-17（#cxTimeout 超时）。

## 方案

**开源选型（REQ-20260909-015）**：本条是测试债清理与接口对齐，不引入任何新库，无需 licenses.md。

修复动作只针对本条范围内的失败，按类推进：

1. **批次命令残留用例（177 个）**：以 REQ-20261201-012 之后的真实行为为准改写——用例改为直接 `refine next` 领取（不再建轮）；确属验证「批次机制已取消」的保留改写为断言新入口报错。完全围绕已取消批次行为、且新世界里没有等价场景的用例，按规格淘汰并在 test-cases.md 记淘汰依据。改写时逐文件核对断言的业务点（工作区清理、回执核验、自动转计划等）在新流程下依然成立，不迁就现状弱化断言。
2. **旧建轮界面用例（57 个）**：更新公共装配（i_openRefine / f_start 一类 helper）与选择器到新 loop 交互：以页面实际的新启动入口与新运行态元素为断言对象。涉及中英文文案的同步跑 i18n 测试（BUG-20260912-001）。
3. **litenvi-node 相关（17 个）**：先在分析/开发阶段对照依赖仓当前接口修订 mock-agent.mjs 与用例（未读先写的用例补先读；守卫类用例按新钩子触发方式重验拦截是否仍应成立）。**若确认需要改 litenvi-node 代码或版本**，这是能力缺口：向用户说明冲突点（依赖仓接口变化 vs 本仓用例假设）、官方建议路径（在依赖仓完成能力修订并按 REQ-20261106-003 流程切换写法），征得同意后再动依赖仓，本条内不私自改平级仓文件。
4. **守护用例正则（1 个）**：把 `--experimental-test-coverage` 纳入 package.test.mjs 的正则（守护意图不变：`node --test` 必须收到带引号的递归通配）。这是用例跟随规格（REQ-20261203-003 已确认的脚本形态）修订，不是放宽断言。
5. **未定位（16 个）**：修复阶段逐例复跑并定位（每例记录现象、线索提交、定位结论）。定位后三分：测试债则改用例；产品缺陷则在本条只记录并另立 Bug 条目，不在本条改产品代码；归属其他在途条目的写明单号。定位结论补进本文档根因分析。
6. **明确不动**：006 登记用例（1 个）不碰；不恢复 a611646b 撤回的闸门代码（那是 006 的复工内容）；不为转绿删用例、加 skip/todo、放宽断言或改 lint 配置。

## 风险与边界

- **归属风险**：REQ-20261201-012 仍 in-progress，它自己的收口可能顺手改部分遗留用例。动手前需人工确认 234 个测试债的修订归属——在本条修，还是留给 012 收口前处理，避免两边重复改同一批文件。同理 REQ-20261203-003 也 in-progress。
- **改写质量风险**：批次用例数量大（约 234 个），机械「改成能过」会掩盖真实回归。每处改写必须对照新行为的业务断言（独立最终事实），不能只把「命令应成功」改成「命令不报错」。
- **依赖仓边界**：litenvi-node 是 file: 平级仓依赖，本条不得直接改其代码；需要依赖侧修订时走用户确认（见方案 3）。
- **未定位失败可能藏产品缺陷**：如上架目标页 #rtSave 初始禁用若确认为产品回归，应另立条目修复产品，而不是把用例改成接受禁用态。
- **验收口径**：本条完成后 `npm test` 应退出码 0（或仅剩点名的 006 外部失败）；覆盖率仍按仓库口径只作报告参考，不设门槛；不得以删减用例、放宽断言、跳过测试或修改 lint 让套件通过。

## 修复进展补录（第一轮，2026-12-04，受阻交回）

### 归因结论（覆盖根因分析六类中的四类）

1. **批次命令残留（177 例）+ 旧建轮界面（57 例）**：引入来源 REQ-20261201-012「去掉批次概念」——批次 CLI（`batch create/next/check`、`refine create` 建轮语义）、批次账本（`runtime/dispatch/batches/`、`runtime/refine/batches/`）、retry/continue/pause 端点与暂停控件被移除，存量用例仍按批次世界装配与断言。这是失败主体，处置 = 用例改写为 loop 世界（直接领取 + loop.json 观察），已取消行为按 012 淘汰。
2. **litenvi-node 接口（17 例）**：不是依赖仓接口变化。引入来源 REQ-20261203-001「测试复验按文件类型选择运行器」——它给 scripts/lib/commit-store.mjs 新增了 task-settings.mjs、core-base.mjs 两个 import，而 scripts/tests/lib/mock-agent.mjs 的 `MODULE_COPIES`（mock 钩子的模块快照清单）没有跟着补，钩子进程启动即崩、宿主按放行处理，守卫用例的拦截断言全部落空。处置 = 补 `MODULE_COPIES`（已做）；依赖仓 litenvi-node 无需任何改动，方案 3 的用户确认路径不触发。
3. **守护正则（1 例）**：REQ-20261203-003 已确认 package.json scripts.test 带 `--experimental-test-coverage`，package.test.mjs 的正则未跟上（用例债，非产品问题），已按原守护意图修订。
4. **006 外部归属（1 例）**：BUG-20261203-006 登记用例，保持原样。
5. **基线未定位（16 例）**：第一轮尚未逐例三分，清单不变（见根因分析第 6 节），待续作处理。

### 第一轮产品修复（均为 REQ-20261201-012 回归，scripts/lib/refine-store.mjs）

1. `i_checkRefineLoop`：本轮失败项计入 busy（新增 `f_refineLoopFailedItems`，按条目取最新一轮判定 failed 且未重开）；存在在途运行时不再返回 stop，改返回 needs_attention（等待回执补派）——012 改动把这两种情形都误判成「处理完毕」。
2. `i_nextRefineItemLoop`：候选三级排序（confirmed 续跑记录 → 进行中 → 其余按创建时间），修复重新接受条目插队违反 REQ-20260907-003 / BUG-20260908-010 排队尾契约。
3. `continuationHandoff` 从批次账本移到运行账本（`run.continuationHandoff`，`i_resumeAfterAnalysisConfirm` 幂等判定同步收紧），修复 interrupted 交接运行无法 `refine fail` 收尾。

### 第一轮用例改写结果

- CLI/服务侧 15 个文件约 159 例全部跑绿（worktree-lifecycle 仅剩 006 外部 1 例）；UI settings 3 文件 13 例、UI tasks 3 文件 33 例跑绿；守护正则 1 例绿。明细与淘汰登记见 test-cases.md「用例影响」回填区。
- 剩余存量约 85 例 / 29 文件 + tasks.test.mjs（22 例，方案已定未落盘），分类与续作入口见 test-cases.md 待续清单。

### 第一轮收尾方式

开发容量不足（剩余改写量约等于已完成量），未达验收口径（C01/C02），不做 report，按 worker 规范以 blocked 回执交回；工作区停放保留全部改动，续作从 tasks.test.mjs 逐场景改写开始。

## 修复进展补录（第二轮 + 第三轮，2026-12-05，本轮上报）

### 第二轮（2026-12-05 凌晨，运行被释放为残留预留，改动由第三轮收编）

第二轮实施（run-20261204-763）在认领合并 dev 后完成了第一批续作改写，但运行被调度侧释放为「残留预留」，未及上报，21 个文件的改写以未提交形态留在停放工作区（含 scripts/lib/batch.mjs 一处产品修复）。第三轮认领时按 SPEC-07 收编为现场保存提交（25f05e0f）后继续。第二轮落盘内容：

1. **tasks.test.mjs 22 例全部场景改写**（429 行）：开轮改「开始」按钮 + POST /api/batch/create、领取刷新走 CLI、运行态看 loop 账本；暂停/续跑相关断言随 012 淘汰；种子去掉 i_seedBatch、run.json 去掉 batchId。
2. **批次账本语义类 14 例**（batch-commit-confirm-continue 8、batch-autocommit 6）：`batch check/next` 账本断言改 `loop check/next` + `runtime/dispatch/loop.json` 观察点；挂起确认卡改 loop 世界横幅（「后续条目继续派发」）。
3. **种子/装配类约 19 文件**（batch/*、requirements/*、tasks/* 其余文件）：去批次种子、命令改 loop 口径、文案与选择器对齐新面板。
4. **产品修复 scripts/lib/batch.mjs `i_resumeAfterConfirm`**（REQ-20261201-012 迁移回归缺口）：批次账本文件随 012 取消后，升级前存量确认记录确认时 `f_getBatch` 直接抛「找不到批次」，旧版挂起写下的待核对占用（impl.lock attentionKind=confirm）无人解除，`loop next` 一直报「项目已挂起」。修复为账本缺失时按已收尾处理、只解除该旧版占用（batch-autocommit 改写用例覆盖该路径）。

### 第三轮（本轮）：dev 同步、剩余失败逐例三分、全部本单范围改写收绿

1. **dev 同步**：现场收编后合并最新 dev（278ac969，并入 63 个提交——含 REQ-20261201-012 的 d1ab1621/i_loopStart、BUG-20261203-010 修复、BUG-20261203-004 工作区有效性收紧、REQ-20261203-003 覆盖率与耗时统计、REQ-20261124-004 收尾即补派与摘要区等），全部改写在新基线上复验。
2. **合并后的全量实测**（/tmp 留档日志，1576 例）：22 失败——较第一轮基线 269 失败大幅收敛后，剩余失败逐例定位并三分如下。
3. **测试债改写（本轮 7 处，全部跑绿）**：
   - batch-util.mjs：i_BATCH_ID / i_RUN_ID 改写后无跨文件消费方，收窄为文件私有 f_BATCH_ID / f_RUN_ID；i_seedBatch（连同 f_batchLedger）无消费方，按 012 淘汰删除（lint 死导出清理，实现淘汰非断言放宽）。
   - disabled-controls SC-SITE-08：旧「已结束批次」种子（i_seedBatch + refine/batches 账本）改 loop 运行记录推导「已结束一轮」（开发侧一条 reported、分析侧一条 done，均无 batchId）；禁用态视觉与 title 原因断言逐字保留。
   - analysis-test-result SC-01～04（4 例）：f_prepareRound 去掉 `refine create`（012：直接 refine next 领取即开新一轮）。
   - retire-dep-blocked SC-09：预期 3 改按 loop 世界最旧优先串行契约观察「第二条可领取」——第一条认领后受阻回执离开队列再领取第二条（依赖不阻塞队列的业务点不变）；不再假设「释放预留后轮到下一条」。
   - worker-spec-refresh SC-WS-01：存量历史运行记录补 batchId（批次时代的真实形态；loop 视图不把带 batchId 的记录当作本轮状态），启动入口与刷新断言不变。
   - tasks SC-TASK-04：启动按钮文案断言「启动」→「开始」（012 面板口径，与 dev 上 loop-panel 用例一致）。
   - dev-changes-tips SC-BUG-005-06：预期 3 按 BUG-20261202-033 已确认规格修订——摘要区不再提供「代码检视」按钮（count 0 断言），重新生成统一从基本信息按钮触发；「留在基本信息、就地刷新」业务点保留。依据：88bc7f05 已合入，report-summary-copy-bug-20261202-033 用例同口径。
   - wt-ui-demo-embed-routes SC-WTDEMO-05/06：夹具按 BUG-20261203-004 收紧后的工作区有效性契约补造主仓登记目录（.git 指针须指向主仓 .git/worktrees/<名字> 且登记存在）；404 不顶替、200 装载工作区版本的业务断言逐字未动。
   - dispatch-timeout SC-DISPATCH-20：预期 3 按 REQ-20261124-004 已确认的「收尾即复算等待原因并立即补派」契约修订——不再要求「当前执行清空」的空窗观测点，改为断言被强杀的执行让出当前执行位、执行器不暂停；「失败条目不重派、后续条目正常派发」业务点保留。
4. **产品缺陷另立条目（2 例，本条不改产品代码）**：
   - SC-DISPATCH-17（派发面板打开后首轮轮询整抽屉重建、未保存草稿被清空）→ **BUG-20261205-002**。定位：f_refreshCronTasks 的 cronTasksSig 首次观察前未设值，首轮轮询必判变化并重建抽屉（调试捕获渲染调用栈实锤；轮询载荷逐字稳定）。
   - SC-CASES-TAB-06（抽屉重建后滚动位置未恢复，923 被钳到 253）→ **BUG-20261205-003**。定位：摘要区报告异步装载完成后无二次回填滚动位置，渲染时同步回写在内容长高前执行被钳制。
5. **外部归属（不改，逐条点名）**：BUG-20261203-009 3 例（SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48，docContextAvailable 被删）、BUG-20261204-010 6 例（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02，release 域调用残留）。BUG-20261203-006 的 1 例在合并后的 dev 上已转绿（工作区合回闸相关行为随 BUG-20261203-004 修复变化），不再列为外部失败。
6. **006 归属变化说明**：第一轮基线里归属 006 的「整理后仍有未提交业务文件时停止合回」用例，在合并 dev（含 BUG-20261203-004 修复 bb5c0844 与 012 后续实现）后转绿，本条未改该用例、未恢复 a611646b 撤回的闸门代码（git diff 可核）。
7. **原 16 例未定位失败的最终去向（C05 对照表，5+2+9=16）**：
   - 转绿且有定位说明（5 例）：SC-CONFIRM-31、SC-CONFIRM-05（第二轮运行记录去批次编号改写后转绿）；SC-SITE-08、SC-BUG-005-06、SC-DISPATCH-20（本轮测试债改写，定位结论见上文第 3 点）。
   - 另立产品 Bug（2 例）：SC-DISPATCH-17 → BUG-20261205-002；SC-CASES-TAB-06 → BUG-20261205-003（见上文第 4 点）。
   - 归属其他在途条目（带单号，9 例）：BUG-20261204-009 3 例、BUG-20261204-010 6 例（见上文第 5 点）。
   - 其余本轮改写转绿的失败（SC-TASK-04、SC-09、SC-WS-01、analysis-test-result SC-01～04 等）属「待续清单」的种子/装配类测试债，不在 16 例未定位之列，处置记录同样见上文第 3 点。

## 修复进展补录（第四轮复工复核，2026-12-05，run-20261205-775）

第三轮上报被用例保护检查拦下（152 例标记），人工已批准按已确认规格改写/淘汰过时用例；现场收编为停放提交（8f49b22e）后本轮重新认领，合并最新 dev 成功（a0423aa8，增量仅两条新立 Bug 登记文档），不重跑全量，按复工口径做代表性验证：抽查改写文件复跑全绿（tasks 22/22、refine-verification 31/31、第三轮处置 4 文件 14/14，退出码均 0）、`npm run lint` 退出码 0。统计对比沿用第三轮数字。

**单号更正**：本补录第 5 点把讨论菜单 3 例（SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48）的归属写成 BUG-20261203-009，属笔误（第 7 点 C05 对照表写的 BUG-20261204-009 才是对的）。BUG-20261203-009 实为「代码检视报告摘要『测试用例变更』行只显示文件数」（done，与 docContextAvailable 无关）；这 3 例的专属缺陷单是 **BUG-20261204-009**「文档右键的讨论菜单无法打开」（其 README 逐字点名这 3 例失败，planned 待实施；BUG-20261203-010 是含这 3 例的 19 例登记汇总单，条目详情组缺陷已拆专属单）。第四轮在含最新 dev 的工作区复测 3 例仍红（💬 讨论菜单项找不到），待 009 修复合入 dev 后转绿。最终归属以 test-report.md「复工复核」节为准。

## 修复进展补录（第五轮分析复核登记，2026-12-05，run-20261205-034951-0e80）

开发轮改写全部完成后，上报被用例保护检查拦下；机制根因已查明——hold 复工重认领走「非干净周期沿用旧基线」分支，停放改写永远会被拦。人工已批准本条按已确认规格改写/淘汰过时用例，交回分析轮复核并正式登记这些改写。分析轮（refine-5）只复核与登记，未改动任何改写用例的断言。复核结论：改写与登记一致、断言全部针对当前已确认行为、无空洞断言——抽查 6 个文件覆盖三轮改写（mock-agent 夹具、package 守护正则、tasks 全场景、refine-verification 领取改直领、analysis-test-result 去 refine create、disabled-controls SC-SITE-08），C03～C07 全部复核通过；`npm run lint` 退出码 0、抽样复跑退出码 0。全量复跑实测数字与逐例清单见 test-report.md「分析轮复核登记」节。

**一处转绿归因更正**：上文第四轮之前的补录写「006 未复工但触发条件随 BUG-20261203-004 修复消失」，经分析轮核实不准确——dev 实际已含 BUG-20261203-006 自己的修正版合回闸门提交 6cb80904（2026-12-04 20:44，006 仍 in-progress），该登记用例转绿应归因于修正版闸门回到 dev。不变的结论是：本条未改该用例（testStopsMergeWithUncommittedBusinessFile 零改动）、未恢复 a611646b 撤回的代码（worktree.mjs 相对 dev 零改动，git diff 可核）。

## 修复进展补录（QA 红灯修复轮，2026-12-06，run-20261206-820）

AI 测试轮（2026-12-06）为上文三处产品修复补登记 9 条可执行黑盒用例（QA-01～QA-09，专属文件 scripts/tests/bin/loop/refine-loop-fix-bug-20261204-001.test.mjs，随提交 2716d3e7 入 dev），实测 3 条红灯；本轮认领（工作区基线 cbd0aefd，与 dev 顶端一致）后复跑复现与登记一致，逐条定位并修复。三处红灯都是产品缺口，用例与 lint 配置零改动：

1. **QA-01 / QA-02：失败出局的条目把 total 计数撑大**。`f_refineLoopCounts` 的公式是「候选全量 + 终态」，但失败出局的条目 status 仍是 accepted、还在候选队列里，于是同一个条目在候选里计一次、又在 failed 终态里计一次：2 条目失败 1 条时 total 显示 3（应 2），两条都失败时显示 4（应 2）。引入来源：REQ-20261201-012——26c602fe 创建 f_refineLoopCounts 时公式就是「候选全量 + 终态」（git log -L 核验）；本条前几轮只把失败出局条目从 remaining 里排除，没修 total。修复：total 改按「remaining + 四类终态」恒等（与批次版 f_refineBatchState 注释声明的恒等式同口径），失败出局项只计一次（failed 终态）。
2. **QA-09：旧交接运行的迟到失败回执破坏接手的新运行**。确认续跑后原运行落 interrupted + continuationHandoff，条目可被 `refine next` 优先再领（本条产品修复 2 的三级排序），新运行领取后分析索引指向新运行（refining + 新 runId）。此时旧会话补记失败回执，`i_finishRefineRun` 的 failed 分支会无条件把分析索引覆写成 unrefined + 旧 runId——接手中的续跑被错误拉回「未完善」。引入来源：REQ-20261201-012——交接形态改记运行账本（interrupted 但允许补回执）且领取不再受批次账本约束后，这条迟到覆写路径才在 loop 世界成立；正常运行的失败回执没有该竞态（在途条目不可被再领）。修复：failed 分支写分析索引前先读当前记录，仅当本轮是交接运行、且索引已指向别的运行（refining + 不同 runId）时跳过写入——迟到回执只落运行账本自身；带工作区（reaccepted）与普通（runId）两条写状态分支同受保护，QA-07 的「续跑未被接手时补记失败」行为不变。
3. 其余 6 条（QA-03～QA-08）修复前即绿，本轮复跑仍绿。

验证（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-001）：QA 专属文件 9/9 全绿；关联回归 133 例全绿——第一批 85/85（refine-loop-fix 9、refine-verification 31、refine-next-continuation、confirm-close-on-plan、refine-loop-recovery、refine-agent），第二批 48/48（refine-hold-continue、refine-check-hold、refine-hold-lock、confirm-runtime-traces、refine-loop-reset、tasks 22 例）；`npm run lint` 退出码 0。改动仅 scripts/lib/refine-store.mjs 两处（f_refineLoopCounts 的 total 公式、i_finishRefineRun 的 failed 分支状态写入加交接接手保护）。
