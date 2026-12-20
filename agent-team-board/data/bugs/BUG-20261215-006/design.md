# 设计 — BUG-20261215-006 版本合并的警告留痕在重放落账时丢失：「请手工核对」类警告到不了版本记录

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261215-005（经 `atb list` 核验真实存在，状态 done）。该单修复「文档合并托管的删除与短路前提」时，其分析发现相邻缺陷：合并接口先 `version.mergeWarnings = r.warnings`、随后 `i_saveMergeReplays` 重读版本记录返回，警告字段丢失——记录在该单 test-cases.md 未覆盖范围 UC-06，结论「单独登记」。两缺陷无因果（本单不改托管豁免与短路判定），因此拆出本单独立修复。

## 根因分析

调用链（成功分支，`scripts/server.mjs` 合并接口 `/api/build/version/merge`）：

1. `const r = i_mergeIsolatedIntoMain(...)`——合并执行，返回 `{ results, replays, depsIncluded, warnings }`；警告在 `scripts/lib/build-git.mjs` 内产生（托管文档恢复提交失败约 1044 行、恢复失败约 1047 行、依赖拦截回退失败约 1247 行、临时工作树清理失败约 1259 行）。
2. `version = i_finishMerge(board, v.id, { results, mainSha })`——数据层读版本记录、写结果与状态，经 `f_writeVersion` 整份落盘。此时磁盘上还没有警告。
3. `version.mergeWarnings = r.warnings || []`——**只改了内存对象**，没有任何落盘调用。
4. `version = i_saveMergeReplays(board, v.id, r.replays)`——数据层重新从磁盘读取版本记录、合并 replays 后整份写回并返回新对象。步骤 3 的内存赋值被丢弃，`mergeWarnings` 从未写进 `version.json`。
5. （可选）`version = i_saveMergeDeps(...)` 同理重读磁盘，进一步确认磁盘上无警告。

失败分支（同文件约 1647–1650 行）同型：`i_finishMerge` 落盘失败结果后，`version.mergeWarnings = [错误文本]` 只改内存，之后无任何保存——异常警告同样丢失。

消费面核对：`mergeWarnings` 全仓仅 server.mjs 两处写入、`scripts/web/actions/build.mjs` toast 一处读取；版本详情没有任何渲染。当合并产生重放记录（绝大多数场景）时，接口返回的版本对象来自步骤 4 的重读结果，连「当次返回里出现一次」都不成立。除这两处外，调用链上没有其他使用点存在同类「写内存不落盘」问题（已反查 server.mjs 合并接口全部后续赋值与 build-store.mjs 全部落账函数）。

## 方案

方向性方案（开发可细化，验收以 README 期望行为为准）：

1. **警告落账下沉到数据层**：给 `i_finishMerge` 增加 `warnings` 入参（默认 `[]`），在它现有的一次 `f_writeVersion` 里把 `mergeWarnings` 一起落盘为顶层字段（字符串数组）。成功分支传 `r.warnings`、失败分支传 `[错误文本]`——两条分支天然共用同一落账入口，满足 EXPECT-03。
2. **整组替换语义**：每次合并尝试（`i_beginMerge` 后必经 `i_finishMerge`）用本次结果整组替换 `mergeWarnings`，无警告落 `[]`，不累加——满足 EXPECT-02 的不残留。放在 `i_finishMerge` 落账（而非另起保存调用）还能避免再次出现「先落盘、后改内存」的时序问题。
3. **server.mjs 删除两处内存赋值**，改为给 `i_finishMerge` 传参；接口返回的版本对象随落账结果自然携带该字段，页面 toast（`data.version.mergeWarnings`）行为恢复，响应契约不变（仍为顶层 `mergeWarnings`，不挪进 `merge` 子对象）。
4. **版本详情展示（EXPECT-04）**：`renderMergePane`（`scripts/web/build.js`）在失败提示行/合并完成行之后新增只读警告区块：标题「合并警告」（新增 i18n 键并在 `scripts/web/i18n.js` 同步英文），逐条渲染 `v.mergeWarnings`（来自 `/api/build/state` 整对象下发）；数组为空或缺失不渲染。数据已持久化，刷新后仍在。
5. 不需要迁移：存量版本记录没有该字段，读取按「无警告」处理；`i_saveMergeReplays` / `i_saveMergeDeps` / `i_saveMergeBaseline` / `i_recoverMerging` 等其余版本记录写入方都是整对象读改写，落账后自然保留该字段。

**开源选型（REQ-20260909-015）**：未使用开源库——本单是自研数据流时序修正（落账时机与字段持久化），无成熟开源库可替代，不引入依赖、不创建 licenses.md。

## 实施记录（2026-12-15，dev-9）

按方向性方案落地，四个文件：

1. `scripts/lib/build-store.mjs`：`i_finishMerge` 增加 `warnings` 入参（默认 `[]`），把 `mergeWarnings` 作为顶层字符串数组字段随本次合并结果在同一次 `f_writeVersion` 落盘（条目化去空白、整组替换）；成功与失败分支共用该落账入口，重放 / 依赖纳入的后续整对象读改写自然保留该字段。
2. `scripts/server.mjs`：成功分支 `i_finishMerge(..., warnings: r.warnings || [])`；失败分支（catch）传 `warnings: [错误文本]`；删除原两处「只写内存对象」的赋值——接口返回的版本对象随落账结果自然携带该字段，toast 契约不变。
3. `scripts/web/build.js`：`renderMergePane` 新增只读警告区块——位置在失败提示行 / 合并完成行之后，`bld-iso-note` 警示形态，标题「⚠ 合并警告」（`<strong>` 单独成节点以命中 i18n 词条），正文逐行 `data-i18n-skip` 原样展示服务端文本；数组为空 / 字段缺失 / `status='merging'` 均不渲染。
4. `scripts/web/i18n.js`：新增静态词条 `'合并警告': 'Merge warnings'`（BUG-20260912-001 中文原文为键口径）。

验证：`npm run lint` 0 错误 0 警告；关联用例 SC-03 真绿（失败分支警告落账 + 重试清空全链路成立）。

## 用例缺陷（开发中实测发现，交回分析修订）

SC-01/SC-02/SC-04 共用的 `f_seedDocsScenario` 与文档化前置数据矛盾：文档（test-cases.md 与测试注释一致）要求「dev 上**先** M → **再** DOC」，实际代码**先提交 DOC 再提交 M**——导致 M 的父提交（dev 的 DOC）DOC.md 内容与 main 合并后完全一致，BUG-20261215-005 豁免判据（main ≠ 父基线）恒不成立（实测 `baseEqHead=true`），恢复 + amend 步骤不执行，注入的 `git commit` 失败无命中点，警告恒不产生。SC-01/SC-04 在任何实现下都不可能变绿，SC-02 的 `[]` 断言空转通过。建议：dev 顺序改回 M → DOC → X（main 侧仍单独提交 DOC 并落 docsMerge 账），使豁免成立、警告可产生。详细证据见 runtime/dispatch/runs/run-20261215-1052/returned-analysis.md。已按铁律交回分析（run receipt --result returned），未改动任何已确认用例。

## 用例修订落地（2026-12-15，交回重析 run-20261215-233940-e35e）

分析核对开发侧证据后完成修订，只动测试文件 `scripts/tests/ui/build/build-merge-warnings-bug-20261215-006.test.mjs` 的共用播种函数 `f_seedDocsScenario`（含注释），实现侧四个文件未动：

1. **dev 提交顺序改回 M → DOC → X**（与文档化前置一致）：M 的父基线回到四行原文，与 main 当前不同 → `f_managedExemptOf` 豁免成立 → cherry-pick M 成功后走「checkout 恢复 + commit --amend」→ 注入的 `git commit` 失败命中 amend → 警告产生。docHash/docMain 取法随之明确：docHash = dev 上的文档提交（M 之上只改第 2 行）、docMain = main 侧文档重放提交。
2. **main 侧文档重放内容定为与 M 提交一致**（DOC.md 第 4 行 MIX 版）：修订首轮实跑发现内存 Git 的 cherry-pick 按整文件三方应用（litenvi `f_applyTreeDelta`，node_modules/litenvi-node/scripts/lite-cmd-git.mjs），同一文件两侧都有改动即整文件冲突——开发建议里「第 2、4 行互不重叠」的行级干净重放在本测试环境不可实现。干净重放要求 main 的 DOC.md 等于 M 的父基线或 M 的提交内容二者之一，托管豁免又要求 main ≠ 父基线，故取唯一可行组合「main 当前 = M 提交内容」；语义上即「文档合并已把该文件演进到 M 的文档部分状态，重放对文档零差异、代码部分照常落盘」，恢复 + amend 失败路径照常执行、警告照常产生。

验证（实现未动、只改播种）：`node --test scripts/tests/ui/build/build-merge-warnings-bug-20261215-006.test.mjs` → 4 pass / 0 fail（SC-01～SC-04 全绿，含 SC-02「不残留」断言真实生效）；`npm run lint` → 0 错误 0 警告。逐用例影响与修订动作清单见 test-cases.md 统计节「交回重析修订记录」。

## 复核与上报（2026-12-16，dev-15，run-20261215-1058）

复工自停放工作区：实现侧四文件（dev-9 停放提交 2f65a960）与重析修订后的测试文件均在位。本轮未改任何业务源码与用例，只做复核与上报：

- 静态检查：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告（exit 0）。
- 关联用例：`node --test scripts/tests/ui/build/build-merge-warnings-bug-20261215-006.test.mjs` → 4 pass / 0 fail；单跑共 4 遍（首轮 + 稳定性复核 3 遍）全部通过。
- 界面用例稳定性复核（v2 口径）：单跑循环 3 遍全绿；与相邻同族文件（build-i18n-bug-20261208-001、build-deps-req-20261208-003）并行跑一次 21/21 全绿，本单 SC-01～SC-04 均通过。
- 受影响既有用例：build 模块 i18n 用例（build-i18n-bug-20261208-001）随并行跑通过——新增「合并警告」标题词条不影响既有中英同步断言；build-deps（合并依赖纳入，同落账子系统）同绿。
- 开发未新增用例（4 例均为分析登记），用例文档无需补登记；`report --dry-run` 预检无未登记用例。
- 测试输出留档：`runtime/dispatch/runs/run-20261215-1058/`（test-run-1.log、stability-loop.log、parallel-run.log）。

## 复核与上报（2026-12-16，dev-f1，run-20261216-1083）

复工自停放工作区（人工撤单重排后重新领取）：实现侧四文件（dev-9）与重析修订后的测试文件均在位、工作区干净，本轮未改任何业务源码与用例，只做复核与上报：

- 静态检查：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告（exit 0）。
- 关联用例：`node --test scripts/tests/ui/build/build-merge-warnings-bug-20261215-006.test.mjs` 单跑 3 遍，每遍 4 pass / 0 fail。
- 界面用例稳定性复核（v2 口径）：本单 4 例在全部跑法中均通过——单跑 3 遍全绿；与相邻同族文件（build-i18n-bug-20261208-001、build-deps-req-20261208-003）三文件并行 6 遍，本单 4 例 6/6 全绿，组合 21/21 全绿 5 遍。
- 同族并行偶发观察：第 1 遍并行出现相邻单（BUG-20261208-001，已完成）SC-07「提交门禁缺口行英文断言」1 例失败（绿锚点已过、断言在其后，疑似两次断言之间状态请求插空完成、面板重渲染回中文原文）——同组合复跑 5 遍全绿、该用例单跑 10/10 全绿、不含本单文件的 17 例并行全绿，与本单改动无机制关联（本单不改 docs 步渲染与翻译管线）。按「新问题按 /bug 登记」口径登记 BUG-20261216-002 跟踪，不按环境偶发忽略。
- 开发未新增用例（4 例均为分析登记），用例文档无需补登记。
- 测试输出留档：`runtime/dispatch/runs/run-20261216-1083/`（single-run-1~3.log、parallel-run.log、parallel-run-2~5.log、parallel-noitem.log、i18n-alone.log）。

## 风险与边界

- **不改警告的产生条件与文案**：build-git.mjs 四个警告产生点保持原样，只修落账通道；合并机制（重放、托管豁免、依赖拦截）不在本单范围。
- **响应契约兼容**：`mergeWarnings` 保持顶层字段，页面 toast 与未来消费方读取方式不变；旧版本记录无字段按空处理。
- **界面文案双语**：新增「合并警告」标题文案必须中文原文为键、`scripts/web/i18n.js` 同步 EN（BUG-20260912-001），并跑 i18n 相关测试；警告正文为服务端动态中文文本，与现有 toast 同源不翻译。
- **用例影响面**：本单为新增行为；`mergeWarnings` 无既有用例断言（已反查 scripts/tests 全量 grep），不修改任何既有已确认用例；新行为用例见 test-cases.md（4 例红灯登记）。
- **重试语义**：失败重试合并时 `i_finishMerge` 要求状态 merging（`i_beginMerge` 已置），警告随本次尝试替换；服务重启恢复（`i_recoverMerging`）不产生警告输入，保持现有「失败可重试」口径。
