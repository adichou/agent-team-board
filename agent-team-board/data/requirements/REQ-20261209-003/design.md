# 设计 — REQ-20261209-003 删除以 Codex 后台自动派发为被测对象的测试用例（入口已隐藏），产品代码不动

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

Codex 后台自动派发的入口已随任务模块收敛为子代理模式而隐藏，但它的 45 条自动化用例还在全量测试里运行（分布在 `scripts/tests/ui/tasks/` 下 8 个整文件加 1 个文件里的 SC-07），2026-12-09 人工决定直接删除、不改写。本单分析阶段要交付三样东西：核对这批用例的条目归属并同步受影响条目的用例文档、给出删除范围的红灯校验用例、把需要人工决定的异常分支交回看板。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单是纯删除加一个测试文件，不引入任何新库，不创建 licenses.md。

- **删除范围（SPEC-01）**：开发阶段按 README 表格删除 8 个整文件；`report-coverage-prompt-bug-20261129-006.test.mjs` 只删 `SC-07 自动派发的执行者提示词不再要求填写覆盖率`（方法 `testDispatchWorkerPromptOmitsCoverageFlag`）这一条，SC-06 及其方法保留。分析阶段新增的构成校验用例 `scripts/tests/ui/tasks/req-20261209-003-dispatch-cases-removed.test.mjs`（登记于本条目 test-cases.md）删除完成后转绿，作为套件构成的长期护栏。
- **产品代码不动（SPEC-02）**：面板代码、`codex` 渲染分支、`/api/dispatch/*`、调度器相关逻辑保持现状。校验用例在删除未完成时经 `i_openBoard` 启动真实看板，顺带证明产品启动不受影响。
- **保留面（SPEC-03）**：执行 Agent 选项、认领者名字相关用例与共享辅助 `scripts/tests/lib/dispatch-world.mjs` 全部不动。已核实 `dispatch-world.mjs` 的使用方（`scripts/tests/bin/agent/` 多组 Agent 流程用例和保留的 report-coverage 文件）都在保留范围内。
- **条目文档同步（SPEC-04）**：归属核对结论见 README「分析核对记录」；本轮已完成 REQ-20261124-004、REQ-20261129-003、BUG-20261129-006 三个条目的淘汰登记并移除指向已删用例的引用块（明细见本条目 test-cases.md 用例统计的影响清单）。BUG-20261205-002 因删除后一条用例都不剩，曾按异常流程交回人工决定；2026-12-10 人工答复按淘汰登记处理、条目保留作历史记录，续跑已补做其 test-cases.md 的淘汰登记（移除 10 处引用块、新增「用例淘汰登记」小节）。
- **收尾（SPEC-05）**：删除的 8 个文件没有独占的测试辅助导入（共享辅助均有其他使用方），不会产生未使用文件；lint 与全量测试在开发收口时按仓库基线执行。

**红灯校验用例设计**：本单的「业务」就是测试套件，因此黑盒观察点选真实文件系统（8 个文件不存在）与真实 `node --test --test-name-pattern` 运行器（保留文件不再登记 SC-07），不做源码字符串检查。用例放在 ui 分区：删除未完成时经真实看板入口启动产品（ui 分区入口核验 + 产品未受影响的事实验证），删除完成后走免启动的快路径，不给全量套件增加常驻开销。

## 风险与边界

- **删除后产品代码失去自动化用例**：派发面板、`/api/dispatch/*` 与派发调度器不再有守护用例，存量执行记录的深链回归只能靠人工观察。这是 README 已声明的已知后果。
- **BUG-20261205-002 已按人工决定完成淘汰登记**：该条目全部 10 条登记用例都在删除范围，删除后一条用例不剩，曾 `refine hold` 交回人工；2026-12-10 人工答复按淘汰登记处理、条目保留作历史记录，续跑已移除其 test-cases.md 的 10 处引用块并新增「用例淘汰登记」小节。
- **REQ-20261124-004 的历史记录**：该条目文档里「既有用例影响」「运行命令」等小节保留当年改写 SC-DISPATCH-21、SC-11 的历史记录（只追加淘汰登记，不改写历史），避免伪造当时的过程事实。
- **BUG-20261129-006 的既有悬空引用**：其文档中 `testContinuePromptOmitsCoverageFlag` 的引用块在本单之前就已因 REQ-20261201-012 取消续接端点而失效，不属本单删除范围，本轮不动、只如实注记。

## 实施记录（2026-12-10，开发轮）

改动只落在 `scripts/tests/`（8 个整文件删除 + 3 个文件修改），产品代码零改动，Git 差异已核对。

- **SPEC-01 删除范围**：按规格删除 `scripts/tests/ui/tasks/` 下 8 个整文件（合计 1916 行）；`report-coverage-prompt-bug-20261129-006.test.mjs` 只删 SC-07（`testDispatchWorkerPromptOmitsCoverageFlag`）及其独占的私有辅助（`f_openDispatch`、`f_runsOf`、`f_statusApi`、`f_reportCommandOf`）与独占导入，SC-06 用例体与文件头注释逐字未动。文件头与文末 SC-08 淘汰注记只按事实更新（注明 SC-07 已随本单删除），不改写历史语义。
- **SPEC-05 收尾比设计预估多一步**：原设计判断「共享辅助均有其他使用方，不会产生未使用」在文件层面成立，但导出层面不成立——全仓 ESLint 的 `atb/no-unused-exports` 核出 `dispatch-world.mjs` 有 7 个导出随本单删除失去全部消费方。按规则修正代码（未动任何 lint 配置）：删除 `i_newDispatchRoot`、`i_seedDispatchSettings`、`i_seedPolicies`、`i_releaseHangs`、`i_defineWorker`、`i_runsRootOf` 及其专属内部件（`f_rootSeq`、`f_fHung`、`TERMINAL_PHASES`、`f_fStartingRun`）与专属导入；`i_dataDirOf` 降为文件私有 `f_dataDirOf`。文件与两个仍有消费方的导出（`i_installDispatchHook`——保留的 SC-06 用例使用；`i_seedLedgerItem`——`scripts/tests/bin/agent/` 12 组用例使用）按 SPEC-03 保留；`t_installNodeCommands()` 模块级安装保留——`dev-closeout.test.mjs` 等用例的 atb spawn 链依赖该安装副作用。`batch-util.mjs` 只更新一条指向已删 `dispatch.test.mjs` 的注释引用。
- **验证结果**（工作区根目录执行）：护栏用例 SC-01 转绿（0.44 秒，免启动快路径）；SC-06 单跑通过；SC-07 名称模式枚举已无用例行；`dispatch-world.mjs` 的 12 组 bin/agent 消费用例全量复跑 46 例全绿（含 `dev-closeout.test.mjs` 1 例）；`npm run lint` 全仓 0 错误 0 警告。SC-06 运行即红灯路径看板启动的持续证据：产品启动不受本单影响。

## 采纳记录（2026-12-10，第 2 次分析轮）

开发轮 `atb report` 被 REQ-20261125-001 已确认用例保护检查拦下：45 条被删用例都在第 1 次分析轮领取基线里、属「已确认用例」，开发侧无删除豁免，唯一合法路径是交回分析修订。本轮逐项复核开发轮已就位的改动后采纳为分析轮的用例修订结果（登记见 test-cases.md「用例修订登记」）：8 个整文件删除与 SPEC-01 清单逐一一致；SC-07 只删用例本体、独占辅助与导入，SC-06 逐字保留；`dispatch-world.mjs` 只清理失去消费方的死导出与专属内部件（`i_installDispatchHook`、`i_seedLedgerItem` 与 `t_installNodeCommands()` 安装副作用保留）；`batch-util.mjs` 仅注释更新；产品代码零改动。复核后在条目工作区复跑验证：护栏 SC-01 转绿（0.45 秒免启动快路径）、SC-06 通过（约 1.3 秒）、SC-07 枚举无匹配用例（TAP 只剩文件级行）、12 组 bin/agent 消费用例 46 例全绿（2.8 秒）、`npm run lint` 全仓 0 错误 0 警告。

遗留注记（不属本单范围，如实记录）：`scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` 与 `cron-dispatch-history-bug-20261130-004.test.mjs` 各有一处「与 dispatch-scheduling 的 ATB_TICK_MS 同型用法」行内注释仍指向已删文件，属别的条目测试文件里的表述残留，不影响行为、测试与 lint，本单未改动。
