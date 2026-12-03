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
