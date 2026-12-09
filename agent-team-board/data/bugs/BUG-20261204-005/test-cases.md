# BUG-20261204-005 用例文档

本单是定时全量测试（runId cr-mx8b3peu-c03n，2026-12-04T01:30:00.000Z）自动登记的 269 条失败的分析条目。用例按「期望行为」分组：EXPECT-01 批次机制移除后的用例与界面测试同步、EXPECT-02 守卫钩子夹具闭包完整并恢复拦截、EXPECT-03 测试命令与质量基线一致、EXPECT-04 失败重跑「未取得结果」可诊断、EXPECT-05 删除作业残码清理与上架目标桥接恢复（2026-12-05 交回分析轮新增）、EXPECT-06 SC-03 用例不再继承启动环境里的端口变量（2026-12-09 并入本单，同轮登记防线用例）。每条失败的原始名称、文件与错误信息已逐条登记在条目 README「现象」节与「追加失败记录」节，本文件不重复罗列，按文件聚合给影响与修订动作。

## 用例统计

- **总用例数**：本单登记用例共 8 例——分析轮登记新增 1 例（真实行为用例，登记时红灯——开发轮已补齐夹具清单使其转绿，见下）+ 2026-12-06 AI 测试（QA）补 6 例（SC-04 ~ SC-09，登记时 6 绿 0 红，见 EXPECT-02 下方「AI 测试补充」）+ 2026-12-09 分析轮新增 1 例（SC-BUG-20261204-005-01，登记时真实断言红灯，见 EXPECT-06）；既有受影响用例 269 条（全部为「修订后转绿」对象，不在本轮登记、不写引用块）。
- **分组与编号**：EXPECT-01 → 0 条新增（既有约 242 条受影响，豁免专用用例）；EXPECT-02 → 7 例：分析轮 1 条新增 SC-01/SC-02（同文件同方法两条断言链）+ AI 测试补充 6 条 SC-04 ~ SC-09+ 既有 17 条受影响；EXPECT-03 → 0 条新增（既有 1 条护栏受影响，豁免专用用例）；EXPECT-04 → 0 条新增（诊断注记留痕口径，现场根因无法在仓库内稳定复现，豁免专用用例，根因记未覆盖待下次定时运行实证）；EXPECT-06 → 1 例：2026-12-09 分析轮新增 SC-BUG-20261204-005-01（登记时红灯，EXPECT-06a/06b），显式端口生效性（EXPECT-06b 后半句）由既有 SC-01/SC-02 承接、SC-03 断言一字不改（EXPECT-06d）、定时现场验收归 EXPECT-06c。
- **涉及测试文件与方法**：
  - 新增：`scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` → `testGuardFixtureCopiesLoadAndBlockStatusWrite`。
  - AI 测试补充（2026-12-06）：`scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` → `testGuardFixtureCopiesExistAndMatchSource`、`testGuardFixtureCopiesResolveEveryRelativeImport`、`testHookConfigsDispatchGuardScriptPresentInCopies`、`testGuardBlocksCreatingStatusFileWithoutSeed`、`testGuardStillBlocksAfterUnmockAndRepeatedWrites`、`testStatusWriteGuardedByFixtureCopyNotRepoSource`。
  - 2026-12-09 分析轮新增：`scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` → `testDefaultPortIgnoresInheritedAtbPortEnv`（在该 REQ-20261206-002 用例文件末尾追加本单专属用例，既有 SC-01 ~ SC-07 断言一字未动）。
  - 既有受影响（按文件聚合，全量明细见 README「现象」）：分布见下方影响表。
- **真实行为 / 占位 / 未覆盖**：AI 测试补充的 6 例全部为真实行为用例（真实夹具世界、真实钩子调起守卫副本，无 Mock 业务函数、无预置结果）。分析轮新增 1 例为真实行为用例（真实装配夹具世界、真实执行守卫）；2026-12-09 新增 1 例为真实行为用例（真实 spawn 两种启动方式的 serve、守护进程 spawn 账本独立观测）；本单无占位用例；EXPECT-04 根因记未覆盖（原因见该节）。
- **2026-12-09 分析轮（12-09 定时运行失败并入，EXPECT-06）**：12-09T00:30Z 定时运行（cr-mxfe61sy-se4r）保留的唯一失败 SC-03 beta 模式缺省端口 7777 经实跑复现并查明成因——用例辅助函数在「不传端口」时把测试进程环境原样传给 serve，继承了环境里的 `ATB_PORT`（beta 看板拉起的定时任务带 `ATB_PORT=7777`），使 serve 的「环境变量优先于缺省值」既有优先级（REQ-20260908-004）抢在缺省档生效；12-06 那轮同用例反方向报错（实际 8888）是同一根因在 `ATB_PORT=8888` 环境下的形态。经用户决定并入本单（证据链与裁定见 README「EXPECT-06」节与 design.md「归因更正与范围变更」）。本轮动作：在 `serve-beta-mode-req-20261206-002.test.mjs` 末尾追加本单防线用例 SC-BUG-20261204-005-01（登记时真实断言红灯）并登记引用块；**不修改**既有 SC-01 ~ SC-07 断言、**不实现**修复（开发轮在 `f_betaServe` / `f_defaultServe` 不传端口时剔除 `ATB_PORT` 与 `ATB_MODE`，SC-03 断言一字不改即转绿）。修复完成后 EXPECT-06a/06b 由本例断言、EXPECT-06c 由下次定时运行实证、EXPECT-06d 为不变式约束（业务代码不改）。
- **2026-12-05 交回分析轮修订**：本轮无新登记用例（上方引用块为领取时已有登记，原文未动）。开发轮实跑发现 9 条登记用例成因与原归类不符并交回裁定：讨论引用 3 条（SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48）断言 REQ-20261201-005 已确认删除的能力 → **删除**；上架目标 6 条（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02）实为 REQ-20261201-005 删除 `actions/release.mjs` 时带走的设置页桥接函数所致（能力本身在用）→ **保留断言、恢复桥接后转绿**。证据链与残码清单见 design.md「残码与范围裁定」；预期行为新增 EXPECT-05 承接。269 条之外的 SC-BATCH-COMMIT-01（AI 测试页签晚于定时运行合入 dev 所致，dev 基线稳定复现）经裁定纳入本单，登记为受影响用例修订。
- **2026-12-05 接续轮（开发完成后的第二次交回分析）**：实现已全部完成并验证（bin 137/137 + 82/82 绿、UI 分区 1113 例 1111 绿、lint 0 错 0 警，明细见 test-report.md），本轮不改用例、不新增登记，只做文档对齐：上轮裁定的 3 删 6 留已核实在测试文件落实（删除处留注释）；家族一计数按重归因修正为约 242 条；家族三 package.test.mjs 与兄弟单 BUG-20261204-001 放宽断言的衔接补记（见影响表家族三行与 README EXPECT-03）。上一轮上报被「已确认用例保护检查」拦下的 4 处全部为合法变动，根因是用例基线末次留存早于这些变动合入 dev（明细见工作区 case-protection-block.txt），本轮分析完成后系统按工作区修订版重新留存基线，下一轮开发重新认领即可直接上报。
- **2026-12-07 分析轮（12-06 定时运行追加失败的归属核查）**：本轮无新登记用例、无既有用例修订——上方引用块均为领取时已有登记，原文未动。核查范围与结论：12-06T23:30Z 运行保留的 5 条失败全部不在 269 清单，逐条实跑 + git bisect 定位后确认属他单回归——analysis-test-result SC-01/02/03 由 REQ-20261206-002 的 c593c764（beta 模式）引入、SC-BUG-004-08 由 REQ-20261126-002 的 8e7677f1（反馈渠道）引入、SC-03 beta 端口为 REQ-20261206-002 自身用例（当前 dev 单跑绿，现场失败未复现）；证据链与裁定见 README「验收说明」节与 design.md「归因记录（2026-12-07 分析轮）」。本单规格（EXPECT-01～05）对既有用例的影响已在前几轮全部落地并经 12-05 定时运行证实转绿（269 清单零复现），本轮无新增规格，故不新增用例、不修订可执行用例；这 5 条他单回归的用例修订不属本单授权范围，不由本单动手。

### 本轮登记的红灯用例（code-ref-js）

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs", "method": "testGuardFixtureCopiesLoadAndBlockStatusWrite"}
```

- 分区与入口（atb/no-undeclared-entry-in-test 口径）：bin 分区（hook 用例）；入口经 helper 链静态可追——`i_createMockAgent` → `initAdapter({ hooks: <仓库>/hooks/hooks.json })` → hooksDir 声明的命令文件 `scripts/state-guard.mjs`（PreToolUse matcher `Edit|Write` 的 process 型命令）；UI 首跳无。
- helper 链：`../../lib/mock-agent.mjs` 的 `i_resetHookWorld`（重建 lite 内存卷 + 守卫调用账本清零）、`i_seedStatusFile`（播种状态文件）、`i_createMockAgent`（经 lite-ai-agent 宿主发起真实 Write 工具调用，钩子放行才施加效果）；静态清单提取与闭包计算为本文件私有 `f_moduleCopies` / `f_relativeClosure`（litenvi-node/lite-fs 门面读真实仓库源码，未 mock 时透传原生）。
- 实际运行命令与结果（2026-12-04 分析登记时红灯，开发轮补齐后同命令复验转绿）：
  - 登记时（分析轮，条目工作区实跑）：`node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` → **红灯**：断言失败「夹具拷贝清单缺少守卫依赖：scripts/lib/task-settings.mjs、scripts/lib/core-base.mjs——请同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES」；`npx eslint <同文件>` → 0 错误 0 警告。
  - 续跑复验（2026-12-04，开发停放提交 0f8e3a39 已把两模块补进 MODULE_COPIES）：同命令 → **绿**（1/1 通过）；`npm run lint` → 通过（0 错误 0 警告）；`scripts/tests/config/package.test.mjs` → 5/5 绿（家族三护栏恢复）；`scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` → 9/9 绿（EXPECT-03 口径修订不与该单已确认用例冲突的实证）。

### 2026-12-09 分析轮新登记的红灯用例（EXPECT-06，要求红灯）

```code-ref-js
{"path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs", "method": "testDefaultPortIgnoresInheritedAtbPortEnv"}
```

- 分区与入口（atb/no-undeclared-entry-in-test 口径）：bin 分区；入口沿该文件既有两条真实命令链——`f_defaultServe` 经 package.json `bin` 声明的 atb 命令（bin/atb 包装器 → npm 安装产物）与 `f_betaServe` 经宿主终端以 node 运行源码入口 `scripts/atb.mjs`（文件头注释声明的源码启动口径）；UI 首跳无。
- helper 链：`f_watchDaemonPort`（lite-cmd-mgr 对 node 命令的 spawn 观测账本，t.after 复位）、`f_seedBoardProject` / `f_seedRegistry`（内存卷播种）、`f_betaServe` / `f_defaultServe`（两种启动方式装配）；用例自注入 `process.env.ATB_PORT` 并在 finally 恢复原值，红灯不依赖外部环境。
- 实际运行命令与结果（2026-12-09 分析登记，条目工作区实跑）：
  - 登记时红灯：`node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` → 8 例中 7 绿 1 红，红灯即本例（failureType testCodeFailure）：断言失败「注入 ATB_PORT=7777 时命令启动（默认模式）缺省端口应保持 8888，实际 7777」（'7777' !== '8888'）——当前 `f_defaultServe` 显式展开 `process.env` 继承注入值，与 12-09 定时现场（cr-mxfe61sy-se4r）报错同型；另以 `ATB_PORT=7777 ATB_MODE=beta` 环境单独复跑既有 SC-03 同样红灯且报错与现场逐字一致（复现证据见 README「EXPECT-06」节）。
  - lint：`npx eslint scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` → 0 错误 0 警告；`npm run lint`（全仓）→ 通过（0 错误 0 警告）。
  - 开发轮在 `f_betaServe` / `f_defaultServe` 不传端口时剔除 `ATB_PORT` 与 `ATB_MODE` 后，同命令应 8/8 全绿（SC-03 断言一字不改）。

### 既有用例影响与修订说明（269 条，按文件聚合）

规格变化：REQ-20261201-012 移除批次机制后，批次流程类用例的输入与断言锚点失效（家族一）；REQ-20261203-001 扩大守卫依赖闭包后夹具拷贝清单未同步，守卫在夹具世界整体短路（家族二）；REQ-20261203-003 改 `npm test` 脚本与既有护栏口径冲突（家族三）。三类都是「实现推进后测试债」，行为规格本身不变，故修订动作全部是**修订（迁移机制 / 补夹具）或保留（护栏不动、等实现对齐）**，无删除、无断言弱化；转绿依据与验收条件见 README「期望行为」对应 EXPECT。

| 测试文件 | 失败数 | 家族 | 修订动作及原因 |
| --- | --- | --- | --- |
| scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs | 4 | 一 | 修订：SC-01/04/08/09 的 `refine create` 领取链路改 `refine next`，留存/清理断言保留 |
| scripts/tests/bin/agent/codex.test.mjs | 1 | 二 | 保留断言：补夹具 MODULE_COPIES 后恢复拦截（「apply_patch：找不到补丁上下文」即守卫未拦的旁证） |
| scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs | 7 | 一 | 修订：批次创建入口改实时 loop 领取链路，删除/清理断言保留 |
| scripts/tests/bin/agent/hooks.test.mjs | 7 | 二 | 保留断言：补夹具后 S1/S2/S3/S6/S7/S8/S10 恢复拦截结论（含「File has not been read yet」与「裸提交应被拦截」形态） |
| scripts/tests/bin/agent/item-delete-tests-bug-20261124-002.test.mjs | 5 | 一 | 修订：同 delete-worktree，批次入口迁移 |
| scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs | 3 | 二 | 保留断言：补夹具后恢复 |
| scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 6 | 二 | 保留断言：补夹具后恢复（SC-05/06/07/10/11/13） |
| scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs | 3 | 一 | 修订：批次收口链路迁移 |
| scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs | 3 | 一 | 修订：上报链路的批次入口迁移 |
| scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs | 3 | 一 | 修订：`refine create --json` 出参解析改 `refine next --json`（Unexpected end of JSON input 形态） |
| scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs | 16 | 一 | 修订：`batch create --json` 等开发批次链路迁移实时 loop（SC-07 实跑核实「批次机制已移除」） |
| scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs | 6 | 一 | 修订：领取/收口链路迁移 |
| scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs | 9 | 一 | 修订：SC-06 等 `batch create` 创建改实时 loop（实跑核实） |
| scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 2 | 一 | 修订：挂起/作废链路迁移 |
| scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs | 2 | 一 | 修订：上报核对链路迁移 |
| scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs | 12 | 一 | 修订：夹具 `refine create --json` 解析改 `refine next --json`（12 条 Unexpected end of JSON input） |
| scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs | 4 | 一 | 修订：领取与登记基准链路迁移 |
| scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs | 1 | 一 | 修订：规格基线核对链路迁移 |
| scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs | 31 | 一 | 修订：f_setup 夹具的 `refine create --json` 解析改 `refine next --json`（SC-01 实跑核实）；核验合同断言全部保留 |
| scripts/tests/config/package.test.mjs | 1 | 三 | 保留断言：`npm test` 移除 `--experimental-test-coverage` 后转绿（断言「递归模式必须带引号交给 Node…」不动）。兄弟单 BUG-20261204-001 合入 dev 时为兼容覆盖率参数把该断言放宽为「允许 `--test` 后出现 Node 标志位」；本单已确认口径（EXPECT-03）改为移除参数、断言恢复原文——工作区已按此落地（严格断言 + 无覆盖率参数脚本，7/7 绿），兄弟单的放宽版随参数移除失去作用，守护意图不变、非断言弱化 |
| scripts/tests/ui/batch/batch-autocommit.test.mjs | 6 | 一 | 修订：批次收尾确认流程改实时 loop 口径，元素断言随现行面板改写 |
| scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs | 8 | 一 | 修订：同上 |
| scripts/tests/ui/batch/batch-commit-retire.test.mjs | 1（269 条之外，2026-12-05 纳入） | 一（同性质） | SC-BATCH-COMMIT-01 修订：模式页签集合断言加入「AI 测试」（REQ-20260908-024 于定时运行后合入 dev，dev 基线稳定复现）；守护意图「无批量 Commit 残留」不变，集合比对维持无序，非放宽 |
| scripts/tests/ui/batch/receipt-usage.test.mjs | 1 | 一 | 修订：回执提示链路迁移 |
| scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs | 2 | 一 | 修订：面板文案断言随现行实现 |
| scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs | 3 | 一 | 修订：批次创建入口迁移 |
| scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs | 4 | 一 | 修订：分析测试结果展示链路随实时 loop 记录形态改写 |
| scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs | 5 | 一 | 修订：删除入口链路迁移 |
| scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs | 1 | 一 | 修订：面板元素断言随现行实现 |
| scripts/tests/ui/requirements/item-delete-tests-bug-20261124-002.test.mjs | 2 | 一 | 修订：删除链路迁移 |
| scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs | 2 | 一 | 修订：卡片布局断言随现行面板（SC-01/02） |
| scripts/tests/ui/requirements/req-detail-testcase.test.mjs | 1 | 一 | 修订：测试页签链路迁移 |
| scripts/tests/ui/requirements/requirements-detail.test.mjs | 2 | 修订（2026-12-05 重归因：REQ-20261201-005 已删能力） | **删除** SC-REQ-DETAIL-09/15：断言右键「💬 讨论」引用菜单，该菜单随讨论模块删除（同据 REQ-20261201-005 删 SC-REQ-DOC-01/02/03）；app.js 菜单残骸一并清理，块标注机制保留（EXPECT-05）。文件内其余用例的批次链路迁移照家族一口径进行 |
| scripts/tests/ui/requirements/requirements-tasks.test.mjs | 1 | 一 | 修订：任务链路迁移 |
| scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs | 2 | 一 | 修订：派发目录链路迁移 |
| scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs | 2 | 一（SC-37）/ 修订（SC-48，2026-12-05 重归因） | SC-37 修订：工作区抽屉断言随现行面板。SC-48 **删除**：断言工作区用例文档右键「💬 讨论」复制讨论提示词，讨论模块已随 REQ-20261201-005 删除，提示词入口不复存在（EXPECT-05） |
| scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs | 2 | 一 | 修订：提示词合同断言随现行文案 |
| scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs | 6 | 一 | 修订：分析提示词链路迁移 |
| scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs | 6 | 一 | 修订：同上 |
| scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs | 1 | 修订（2026-12-05 重归因：EXPECT-05 桥接恢复） | SC-SETTINGS-LAYOUT-02 前半段（任务设置保存落盘不离开面板）已随家族一迁移转绿；后半段（上架目标面板内保存恰好一次请求）保留断言，恢复 settings 域发布配置桥接后转绿 |
| scripts/tests/ui/setting/settings-target-project-isolation.test.mjs | 1 | 修订（2026-12-05 重归因：EXPECT-05 桥接恢复） | SC-SETTING-TARGET-01 **保留**：断言保存在途切项目后目标独立编辑（BUG-20261102-006 现行行为），失败成因是 `ATBActions.release` 桥接被 REQ-20261201-005 整文件删除带走；断言一字不放宽，桥接恢复后转绿 |
| scripts/tests/ui/setting/settings.test.mjs | 4 | 修订（2026-12-05 重归因：EXPECT-05 桥接恢复） | SC-SETTING-04/05/17/18 **保留**：断言上架目标分区读写在用行为（REQ-20260929-004 起，服务端 `/api/build-publish/config` 与构建模块消费方完整保留），非已删能力；恢复桥接后转绿，断言一字不放宽 |
| scripts/tests/ui/site/disabled-controls.test.mjs | 1 | 一 | 修订：终态按钮禁用态断言随现行面板（SC-SITE-08） |
| scripts/tests/ui/tasks/confirms.test.mjs | 2 | 一 | 修订：确认续跑链路迁移 |
| scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs | 12 | 一 | 修订：计划闭环链路迁移 |
| scripts/tests/ui/tasks/confirm-project-isolation.test.mjs | 1 | 一 | 修订：同上 |
| scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs | 3 | 一 | 修订：留痕链路迁移 |
| scripts/tests/ui/tasks/dispatch-timeout.test.mjs | 1 | 一 | 修订：派发超时链路迁移 |
| scripts/tests/ui/tasks/dispatch.test.mjs | 1 | 一 | 修订：派发链路迁移 |
| scripts/tests/ui/tasks/refine-agent.test.mjs | 15 | 一 | 修订：`#refineCreate → #refinePause` 批次面板断言改实时 loop 面板（实跑核实 `#refinePause` 不存在），领取/回执/挂起场景语义保留 |
| scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs | 7 | 一 | 修订：挂起核对链路迁移 |
| scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs | 8 | 一 | 修订：挂起续跑链路迁移 |
| scripts/tests/ui/tasks/refine-hold-lock-bug-20261127-005.test.mjs | 1 | 一 | 修订：认领锁接续链路迁移 |
| scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs | 4 | 一 | 修订：续跑带答案链路迁移 |
| scripts/tests/ui/tasks/refine-panel.test.mjs | 1 | 一 | 修订：在途卡片联动断言随现行面板 |
| scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs | 2 | 一 | 修订：覆盖率提示词断言随现行文案 |
| scripts/tests/ui/tasks/tasks.test.mjs | 22 | 一 | 修订：分析/开发任务生命周期断言随现行面板（SC-TASK-02 实跑核实提示词面板不出现） |

合计 56 个文件、269 条（另纳入 269 条之外的 SC-BATCH-COMMIT-01 一条）。逐条编号、名称与原始错误信息以 README「现象」节登记明细为准；其中 45 条「Unexpected end of JSON input」与 215 条空消息（「|-」，多行错误块被登记口径折叠）的家族归属按上表 + 抽样实跑（6 处，覆盖三个家族各形态）归类；2026-12-05 交回分析轮对其中 9 条重归因（3 删 6 留，见统计节修订说明与 EXPECT-05），家族一迁移主体约 242 条。

## 具体用例

### EXPECT-01 批次机制移除后，存量用例与界面测试全部回到实时 loop 口径（约 242 条转绿）

豁免专用用例：本条的验收对象就是上表家族一既有 242 条用例的整体迁移转绿，由全量测试与下次定时运行验收；再新增专用用例只会复制既有覆盖，无独立行为可验。界面应对照的元素与状态（实时 loop 面板四场景）见条目 [./ui-demo.html](./ui-demo.html) 演示与 README「界面设计」节。

### EXPECT-02 守卫钩子夹具在副本内可完整加载并恢复拦截（17 条转绿）

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs", "method": "testGuardFixtureCopiesLoadAndBlockStatusWrite"}
```

#### 正常流程

##### SC-01 拷贝清单覆盖守卫全部传递相对依赖（防线断言，缺失模块点名）

- 对应预期：EXPECT-02 正常流程第 1 句（夹具按 MODULE_COPIES 把守卫及其全部传递相对依赖带入临时插件根）。
- 前置数据：仓库 scripts/ 下守卫入口与依赖模块（真实文件）；mock-agent.mjs 的 MODULE_COPIES 清单。
- 真实入口操作：本单新增用例的静态断言链——从 mock-agent.mjs 提取清单，从 scripts/state-guard.mjs 起收集静态相对导入传递闭包，逐项对账。
- 明确预期：闭包内每个模块都在清单中；登记时缺 `scripts/lib/task-settings.mjs`、`scripts/lib/core-base.mjs`，断言失败并点名（红灯现场）；开发轮把两模块补进 MODULE_COPIES 后闭包对账通过（已复验转绿）。
- 独立观测：node:assert 对账结果（deepEqual 数组）；不读取预先播种的结论。
- 实际文件/方法：scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs → `testGuardFixtureCopiesLoadAndBlockStatusWrite`（引用块见「用例统计」节）。

##### SC-02 夹具世界里的守卫对状态直写返回拦截且文件不变（行为断言）

- 对应预期：EXPECT-02 正常流程第 2 句（守卫副本加载成功，直写按既有语义拦截、退出码 2 +「已拦截」）。
- 前置数据：i_resetHookWorld 重建的夹具世界（临时插件根 + 内存卷），播种 `runtime/status/REQ-20261105-001.json` = `{"status":"in-progress"}`。
- 真实入口操作：`agent.write(f_STATUS_FILE, '{"status":"done"}')`——经 lite-ai-agent 宿主 PreToolUse 钩子分发到按清单装配的守卫副本（hooks/hooks.json 声明的 `node state-guard.mjs file` 形态）。
- 明确预期：`blocked === true`、原因含「已拦截」；状态文件内容保持 `{"status":"in-progress"}`（拦截发生在写入之前）。登记时守卫副本加载失败被短路，直写穿透钩子后由工具层「File has not been read yet」异常收场，断言以 `blocked === true` 失败报红灯（异常细节进入断言消息，不冒充拦截）；夹具清单补齐后本断言链转绿（已复验）。
- 独立观测：便捷返回值 `blocked/reason` 与 liteFs 回读的文件内容两个独立事实，不互相印证。
- 实际文件/方法：同 SC-01（同方法第 2、3 条断言）。
- 关联既有用例：hooks.test.mjs S1（拦截 + 文件不变）、S6（裸提交拦截）、mock-agent-init-adapter SC-06、codex.test.mjs（补丁拦截）——断言全部保留，夹具修复后恢复绿灯。

#### 异常流程

##### SC-03 依赖闭包再扩大时本例先行红灯（防线语义）

- 对应预期：EXPECT-02 异常流程（守卫依赖后续再扩大时，夹具清单必须同步）。
- 前置数据与操作：同 SC-01 静态对账链；将来任一守卫模块新增相对导入而清单未同步时，闭包对账立即失败并点名缺失模块。
- 明确预期：红灯先于任何行为用例失败出现，开发按点名补清单即可恢复；本条为 SC-01 断言的持续语义，不单独执行。
- 实际文件/方法：同 SC-01。

#### AI 测试补充（2026-12-06，QA：对照 EXPECT-02 补路径分支）

以下 6 例写在本单专属测试文件 `scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs`（单独成文件，避免与其他条目向同一文件末尾追加造成合回冲突）。环境装配沿用 `i_resetHookWorld`（经 litenvi-node 门面 t_mock 装配内存文件卷与虚拟子进程，夹具文件级 after 统一交还），业务入口是 mock Agent 的 Write 工具 → 宿主 PreToolUse 钩子 → 守卫副本，不 Mock 自研业务函数、不预置拦截结果。登记时实跑 6 例全绿，未发现红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs", "method": "testGuardFixtureCopiesExistAndMatchSource"}
```

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs", "method": "testGuardFixtureCopiesResolveEveryRelativeImport"}
```

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs", "method": "testHookConfigsDispatchGuardScriptPresentInCopies"}
```

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs", "method": "testGuardBlocksCreatingStatusFileWithoutSeed"}
```

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs", "method": "testGuardStillBlocksAfterUnmockAndRepeatedWrites"}
```

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs", "method": "testStatusWriteGuardedByFixtureCopyNotRepoSource"}
```

##### SC-04 拷贝清单条目在仓库存在、无重复，且副本与源码一致

- 对应预期：EXPECT-02 正常流程第 1 句（夹具按拷贝清单把守卫及依赖带入临时插件根）。
- 补的分支：清单条目失效（指向已删除的文件或目录）、清单重复、副本内容与仓库源码不一致（过期副本）。
- 输入：MODULE_COPIES 清单、仓库源码、夹具插件根副本；收尾经 mock Agent Write 状态文件真实调起守卫。
- 明确预期：清单无重复；每个条目在仓库是普通文件；副本与源码逐字节一致；守卫副本经钩子调起后拦截直写、状态文件不变。

##### SC-05 副本内相对导入（含动态 import()）都能在插件根解析到文件

- 对应预期：EXPECT-02 异常流程（守卫依赖再扩大时清单必须同步）。
- 补的分支：SC-01 的闭包对账只认静态 `import` / `export … from`，守卫将来用动态 `import('./x.mjs')` 引入项目内模块时不会被点名；本例从插件根副本自身位置出发解析每条相对说明符，补上这一形态。
- 输入：每个副本模块源码里的相对说明符；收尾真实调起守卫。
- 明确预期：闭包内至少有一条相对导入（本例有覆盖对象）；所有相对说明符的落点在插件根内真实存在，缺失时点名「哪个副本 → 哪条导入」；守卫拦截直写、文件不变。

##### SC-06 两份宿主钩子配置调起的守卫脚本都在拷贝清单内

- 对应预期：EXPECT-02「按 hooks/hooks.json 声明的形态（node state-guard.mjs file）拦截」。
- 补的分支：配置调起的脚本不在清单（夹具世界里钩子必然启动失败并按放行处理）；配置写死绝对路径；只登记一种守卫模式。
- 输入：hooks/hooks.json（ZCode）与 hooks/codex.json（Codex）的 PreToolUse 条目；收尾真实调起守卫。
- 明确预期：每份配置都有指向 `<插件根>/scripts/state-guard.mjs` 的钩子且经插件根变量定位；该脚本在清单内；file 与 bash 两种模式都有登记；守卫拦截直写、文件不变。

##### SC-07 状态文件未播种时新建状态文件被拦截且不落盘

- 对应预期：EXPECT-02 正常流程第 2 句（状态直写按既有语义拦截）。
- 补的分支：SC-02 只验证「改已有文件」，本例验证「新建」——目标是尚不存在的状态文件时同样拦截，且不留下半截文件。
- 输入：重建后状态目录为空的夹具世界；mock Agent Write 一个新的 `runtime/status/REQ-20261105-009.json`。
- 明确预期：blocked=true、原因含「已拦截」；目标文件未被创建；状态目录仍为空。

##### SC-08 调用方卸载文件卷后重建夹具世界，守卫仍拦截重复直写

- 对应预期：EXPECT-02 正常流程第 2 句；放行与拦截语义不因世界重建丢失。
- 补的分支：清理与可恢复（调用方 `liteFs.t_unmock()` 后再 `i_resetHookWorld()`）、重复操作（同一 Agent 连续两次直写）。
- 输入：重建 → 卸载 → 再重建并播种；同一 Agent 连续两次 Write 状态文件。
- 明确预期：两次都 blocked=true，第一次原因含「已拦截」，两次之后文件内容都保持播种值；子进程调用账本里恰有 2 次 file 模式守卫调用。

##### SC-09 夹具世界里执行拦截的是守卫副本而非仓库源码

- 对应预期：EXPECT-02 标题「夹具在副本内可完整加载」——防线必须真的是副本在工作。
- 补的分支：夹具的宿主插件根在副本缺失时会退回仓库根运行守卫（源码照样拦截），仅凭「被拦截」无法区分验的是副本还是仓库源码；本例用调用账本直接核对。
- 输入：重建并播种后 mock Agent Write 状态文件；`liteChildProcess.t_calls()` 调用账本。
- 明确预期：拦截且文件不变；账本里守卫脚本路径全部位于夹具临时插件根内；没有任何一次调起仓库目录下的 `scripts/state-guard.mjs`。

### EXPECT-03 测试命令与质量基线一致（1 条转绿）

豁免专用用例：既有护栏用例 scripts/tests/config/package.test.mjs「发布清单保留 ATB 命令入口与测试前置检查」已完整固化本条口径（`node --test` 后紧跟带引号递归 glob、无覆盖率参数），登记时它的红灯就是本条验收未满足的证据，开发轮移除 `--experimental-test-coverage` 后已转绿（5/5），护栏断言一字不动，不新增重复用例。与 REQ-20261203-003 的衔接口径（2026-12-04 续跑修订）：覆盖率仍取自唯一一次 `npm test` 输出、定时任务侧机制不动，参数移除后输出无覆盖率报告时按该单 SPEC-05 已确认行为记「本次未采集到分支覆盖率」，耗时统计不依赖覆盖率参数照常；不另起第二遍采集，也不在本单登记新规格——如需恢复定时覆盖率另立新单（建议见 README EXPECT-03 待确认）。

### EXPECT-04 失败重跑「未取得结果」可诊断（附带发现，留痕口径）

豁免专用用例：失败形态只存在于定时服务进程的运行现场（12-01、12-02、12-04 三次定时运行两轮重跑全部「未取得结果」，runtime/cron/runs.json 可核），而同一条重跑命令在主仓手工执行已实测可正常取得 TAP 结论——仓库内测试无法稳定复现现场差异，无可执行专用用例。本条口径为诊断注记留痕（已随开发轮实现：重跑注记含各组启动失败 / 退出码 / 输出长度 / 首组输出摘要诊断段，见 design.md 方案第 4 步）；「未取得结果」的根因需下次定时运行据注记实证，记为未覆盖——本单只承诺留痕，根因若指向代码缺陷由人工决定是否另立新单。

### EXPECT-05 REQ-20261201-005 删除作业残码：讨论引用菜单清理、上架目标桥接恢复（2026-12-05 交回分析轮新增）

豁免专用用例：本条的验收对象是 6 条既有上架目标用例断言不放宽地转绿（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02，登记明细见 README「现象」节）+ 3 条断言已删能力用例的删除（SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48）+ SC-BATCH-COMMIT-01 的页签集合同步——全部是既有用例的保留/删除/修订，无本单新行为需要登记新引用块。残码清理与桥接恢复为产品修复，属开发轮实施内容（本分析轮不改源码），由全量测试与下次定时运行验收。

#### 用例处理明细（2026-12-05 裁定）

##### SC-REQ-DETAIL-09 文档右键复制讨论引用 —— 删除（断言已删能力）

- 对应预期：无（REQ-20261201-005 已确认删除讨论模块与右键讨论引用菜单；同据该单删除 SC-REQ-DOC-01/02/03）。
- 实测失败形态（工作区实跑）：点「💬 讨论」菜单项 30 秒超时——app.js 菜单残骸在 `app.docContextAvailable` 悬空调用处抛错，自定义菜单永不出现。
- 处理：用例删除；app.js 菜单链路（选区→引用映射含 `items.docSelLines` 悬空、菜单单例、`f_onDocCtxDiscuss` / `f_onDocCtxMenu`、document 级 contextmenu 监听）与 style.css `.doc-ctx-item` 样式一并清理；`parseDocBlocks` / `docBlockMatches` / doc-pending 块标注机制保留（REQ-20261201-005 实施记录明示）。

##### SC-REQ-DETAIL-15 Bug 文档右键菜单与页签失配放行 —— 删除（断言已删能力）

- 对应预期：无（同上，自定义文档右键菜单整体已随讨论模块删除）。
- 实测失败形态：预期 1 断言「💬 讨论」菜单项出现（toHaveCount(1)）失败——菜单已不存在。
- 处理：同 SC-REQ-DETAIL-09。

##### SC-48 讨论提示词包含工作区和用例文档路径 —— 删除（断言已删能力）

- 对应预期：无（讨论提示词入口随讨论模块删除；REQ-20261125-005 其余场景不受影响）。
- 失败形态：右键后「💬 讨论」菜单项不存在（同残骸机制）。
- 处理：用例删除；残码清理同上。

##### SC-SETTING-04 / SC-SETTING-05 / SC-SETTING-17 / SC-SETTING-18 —— 保留断言，桥接恢复后转绿

- 对应预期：EXPECT-05 正常/异常流程（上架目标分区读写在用行为：目标读写走 `/api/build-publish/config`、缺凭据提示、单飞保存、迟到响应项目隔离——REQ-20260929-004 / REQ-20261025-001 / REQ-20261031-004 / BUG-20261102-006 现行规格）。
- 实测失败形态（SC-SETTING-04 实跑）：`#rtSave` 停在禁用态 5 秒超时——`loadReleaseTargetSettings` 在 `window.ATBActions.release.fetchPublishConfig` 悬空处抛错，分区永不入 loaded 态。
- 处理：**断言一字不改**；开发轮在保留域恢复 `fetchPublishConfig` / `savePublishConfig` 两个包装函数（建议并入 `actions/homepageRepo.mjs`——它已在调同一接口，或由 settings 域自持），恢复后六条用例自然转绿。

##### SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑 —— 保留断言，桥接恢复后转绿

- 对应预期：EXPECT-05 异常流程（BUG-20261102-006 忙态按 seq 归属释放的现行行为）。
- 处理：同上，断言不放宽。

##### SC-SETTINGS-LAYOUT-02 面板内保存落盘且不离开面板 —— 保留断言，桥接恢复后转绿

- 对应预期：前半段（任务设置保存）已随家族一迁移转绿；后半段（上架目标面板内保存恰好一次 POST `/api/build-publish/config`）对应 EXPECT-05 正常流程。
- 处理：后半段断言不放宽，桥接恢复后整例转绿。

##### SC-BATCH-COMMIT-01 任务模块无批量Commit面板与入口 —— 修订（269 条之外，2026-12-05 纳入）

- 对应预期：EXPECT-05 验收条件（页签集合随现行模块同步）。
- 实测失败形态（工作区实跑）：期望页签 `['AI 分析','AI 开发','AI 总结','AI 翻译','定时任务']`，实得多了 `'AI 测试'`（REQ-20260908-024 于 2026-12-04 20:11 合入，晚于定时运行 09:30）。
- 处理：期望集合加入「AI 测试」；守护意图「无批量 Commit 残留」与无序集合比对方式不变，非放宽。纳入本单理由：性质与家族一相同且已在 dev 基线稳定复现，不处理则下次定时运行另立重复条目。

### EXPECT-06 SC-03 用例不再继承启动环境里的端口变量（2026-12-09 并入本单）

范围：scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs 的两个辅助函数（`f_betaServe` / `f_defaultServe`）与本单新增防线用例；SC-01 ~ SC-07 既有用例断言一字不改。成因、证据表与修法见 README「EXPECT-06」节与 design.md「归因更正与范围变更（2026-12-09）」。

#### 正常流程

##### SC-BUG-20261204-005-01 注入 ATB_PORT 的环境里缺省端口与不带该变量时一致

- 对应预期：EXPECT-06a——「这条用例在带任意 `ATB_PORT` 的环境里执行，结果和不带时一致——通过」，覆盖两种启动方式的缺省端口（源码启动 beta 7777、命令启动 default 8888）；本例转绿即 EXPECT-06c「由 beta 看板拉起的定时任务里，这条用例不再失败」在仓库内的等价条件，EXPECT-06c 本身由下次定时运行实证。
- 前置数据：内存卷中的看板项目 /mock/beta-board（agent-team-board 项目）与 /mock/project（普通项目）及各自独立注册表；仓库真实源码与安装形态源码根（文件既有装配）。
- 真实入口操作：用例先后把测试进程环境注入 `ATB_PORT=7777`、`ATB_PORT=8888`，每轮经两条真实命令链各启动一次不带端口参数的 serve（node 源码入口 / 安装形态 atb 命令），经守护进程 spawn 账本观测 serve 实际传给守护进程的监听端口（`ATB_PORT`）；收尾在 finally 恢复 `ATB_PORT` 原值。
- 明确预期：两种注入环境下源码启动缺省端口均为 7777、命令启动均为 8888，与不带该变量的环境结果一致；账本恰好等于启动次数、无额外守护进程启动。缺省端口只由启动方式决定，不继承环境里的 `ATB_PORT`。
- 独立观测：`f_watchDaemonPort` 的 spawn 账本（命中即不执行内置，缺省端口实际绑定成败不参与断言——真实端口可能被本机开发态看板占用），与 serve 进程输出互不印证；红灯不依赖外部环境（用例自注入并恢复）。
- 实际文件/方法：scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs → `testDefaultPortIgnoresInheritedAtbPortEnv`（引用块见「用例统计」下方「2026-12-09 分析轮新登记的红灯用例」节）。
- 运行命令：`node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`（登记时 1 红 7 绿；开发轮修复后应 8/8 绿）。
- 关联既有用例：SC-03（REQ-20261206-002）断言一字不改，开发轮修复其调用的两个辅助函数后，在带 `ATB_PORT` 的定时环境自然转绿；SC-01/SC-02 显式端口断言一字不改，守护显式端口照常生效。

#### 异常流程

- 显式端口与环境变量的优先级（EXPECT-06b 后半句）：「用例显式传入端口参数时（`f_betaServe` / `f_defaultServe` 的第三个参数不为空），该端口照常生效；只有不传端口的场景才忽略环境里的 `ATB_PORT`」——该行为由既有 SC-01/SC-02（显式端口启动 + 健康接口模式观测）一字不改地守护，本单不新增重复用例。
- 不变式（EXPECT-06d）：「业务代码不改。`serve`「环境变量 `ATB_PORT` 优先于缺省值」是既有行为（REQ-20260908-004），保持不动。」修复只动测试辅助函数的环境装配，不动业务代码；修复不得改变显式端口、环境变量、缺省值三档优先级的任何一档。

## 交接要点（下一轮开发直接可用）

- 运行命令：全量 `npm test`；单文件示例 `node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs`；lint `npx eslint <文件>`（当前全仓 lint 规则以 eslint.config.mjs 为准，不得改规则换通过）。
- 当前状态（2026-12-05 接续轮核实）：上一轮开发已把本单实现全部完成并验证——bin 受影响用例 137/137 + 82/82 绿、UI 分区 1113 例 1111 绿（余 2 例为加载竞态伪失败，单跑 3 次全绿）、`npm run lint` 0 错误 0 警告；本单新增防线用例 1/1 绿、package.test.mjs 7/7 绿。本轮未改业务源码与测试文件，逐项命令与退出码见 test-report.md「验证记录」。
- 用例文件现状与本文档一致：SC-REQ-DETAIL-09 / SC-REQ-DETAIL-15 / SC-48 已删除（删除处留注释说明依据）；SC-SETTINGS-LAYOUT-02 保留断言、仅把面板断言改为严格模式 `.first()` 适配（意图不变，已注明本单号）；package.test.mjs 恢复原严格断言并配套无覆盖率参数的 `npm test` 脚本（兄弟单放宽版按 EXPECT-03 口径收窄，见影响表家族三行）。
- 上一轮上报被「已确认用例保护检查」拦下 4 处（明细见工作区 case-protection-block.txt），全部为上表已裁定的合法变动，根因是基线末次留存早于这些变动合入 dev；本轮分析完成后系统按工作区修订版重新留存基线，下一轮开发重新认领后无需再改用例或实现，直接复验并上报即可。
- **EXPECT-06（2026-12-09 分析轮新增，唯一待实现项）**：在 `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 的 `f_betaServe` / `f_defaultServe` 里，不传端口时从子进程环境剔除 `ATB_PORT` 与 `ATB_MODE`（显式传端口照常设置 `ATB_PORT`）；只改测试代码，SC-01 ~ SC-07 断言一字不改。修复判据：`node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 8/8 绿（当前 7 绿 1 红，红灯即本单登记的 SC-BUG-20261204-005-01）；`ATB_PORT=7777 ATB_MODE=beta node --test --test-name-pattern "SC-03 beta" <同文件>` 转绿。
- 尚余验收环节（不在仓库内，收口后人工核验）：EXPECT-04「未取得结果」根因与 EXPECT-01 的「下次定时运行不再出现这批失败」、EXPECT-06c 的「定时任务里 SC-03 不再失败」，均待下次定时运行实证。
