# 设计 — REQ-20261215-003 「已合入」成为独立状态：状态机、看板分栏、发布自动完成、atb 命令与文档一起调整

> 由 Agent 在 /dev 开发前补充，人可随时批注。本节为实施记录（2026-12-16 完成实现与验证）。

## 背景

「已合入」原来是「开发中 + Agent 已上报 + 合回账本 phase=committed」三条件在多处推算出来的概念，
「待测试」不是真实状态。本单把已合入变成状态机主干上的真实状态 `merged`
（submitted → accepted → planned → in-progress → merged → done），「待测试」整体退出。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单未引入新的开源库——全部改动在既有自研模块内完成
（状态机、账本写入、看板聚合、前端渲染），无可复用的现成库覆盖「给自研状态机加一个状态」这类仓库内改造，
不存在 vendor 复制；未使用开源库，不创建 licenses.md。

### 核心模块与两条系统通路

- **scripts/lib/merged-status.mjs（新建）**：共享模块，只依赖 core-base 与 commit-store（避免反向依赖环）。
  - `i_markItemMerged(dataDir, id, {by, note})`：仅 in-progress → merged，其他状态幂等跳过；
    两条留痕文案常量为模块内 `f_` 前缀常量（「代码合回 dev，自动置为已合入」/「存量迁移：已合入」，
    lint 规则 atb/no-unused-exports 要求仅本文件使用者非导出）。
  - `i_migrateLegacyMergedItems(dataDir)`：扫描「in-progress + agentCompletedAt + 合回账本有该条
    phase=committed 记录」的条目置为 merged，留痕「存量迁移：已合入」，幂等可重复执行。
- **SPEC-01 两条落账通路**：置状态挂在两个账本写入函数内部，天然覆盖单条上报收口、批量合回、
  重试合回、确认补交全部路径——
  - `scripts/lib/worktree.mjs` `f_writeMergeLedger`：写账本成功后无条件 `i_markItemMerged`；
  - `scripts/lib/git-flow.mjs` `f_writeAutoCommitLedger`：仅在完整提交形态（`!statusOverride && !pending.length`）
    时置为 merged；部分提交 / 失败挂起形态条目保持开发中（此时本就无「代码真的进了 dev」的事实）。
  - 顺序遵循已确认口径 3：先落账、后置状态；两步之间中断由存量迁移兜底。
- **SPEC-02/03 系统专属与无退回边**：`core.mjs` `f_TRANSITIONS` 加 `merged: []`（无出边，done 由发布
  专用通路走）；`setStatus` 对 `to === 'merged'` 直接拒绝（系统专属，与 accepted/planned/done 同类保护，
  专用通路不经 setStatus）；merged 状态下 claim / report / 退回分析 / 退回已计划等入口专属拒绝并指引
  「取消合入」；`i_cancelMerge` 放宽为接受 `status === 'merged'`（兼容存量推算形态）；上报信息不因进入
  merged 清除（SPEC-05，清除逻辑仍只在退回路径）。
- **SPEC-06 迁移时机（三处）**：`atb.mjs` f_main 命令分发前（init/migrate 除外）、`server.mjs`
  f_onListening 每项目启动、`/api/board` 聚合前——第三处覆盖「服务先启后播种」的测试与运行场景，幂等。
- **SPEC-07/08 发布与候选**：`build-publish.mjs` f_autoCompleteVersionItems 前置改为
  `status !== 'merged'` 即跳过并写「当前状态 X（非已合入），不流转」；`server.mjs` 候选 inScope 与
  assertCandidateScope、`scheduled-release.mjs` 候选过滤统一为「status === 'merged' 且未纳入版本」。
- **SPEC-09~14 看板**：`web/actions/board.mjs` 档位 f_LANES 去掉 confirming 加 merged，f_laneOf 将
  in-progress（含已上报）归入 developing 档，f_COMMIT_LANES 改 `['done','merged']`；`items.mjs` 状态
  文案加 merged: 已合入；`app.mjs` itemPresentation 加 `merged` 布尔、`testFlag: false`（口径 2：
  不另加已上报标记）、commitVisible 含 merged、actionLayout 'merged'（只保留取消合入等，SPEC-13）；
  `app.js` 删除 f_testFlagHtml / f_mergeStateBadgeHtml 及全部调用点，抽屉操作按状态分流；`style.css`
  加 `--merged` 配色与 `.s-merged`，删除 .s-confirming 与 .merge-flag 样式；`i18n.js` 中英文同步、
  删除「待测试」词条（含 cli-registry.mjs 的 run autocommit 描述与对应词条改为「重试收口自动提交」）。
- **SPEC-15~17 命令/接口/钩子**：`atb.mjs` list/status 用法与错误文案更新主干；`server.mjs` 状态接口
  `to === 'merged'` 403（系统专属文案）、merged 条目退回 403 指引取消合入；`state-guard.mjs` 写状态
  文件分支与 HTTP 正则各加 merged 拦截，口径与 accepted/planned/done 相同。

### SPEC-18 文档与发布文档清单

已随收口更新：AGENTS.md / AGENTS_en.md（状态铁律、流程措辞全部改为已合入口径）、
skills/atb-req/SKILL.md（状态机图）、closeout.md、batch.md、commands/dev.md、commands/board.md、
skills/atb-dev/core.md / v1.md / v2.md。

**发布文档（本单不随收口提交，发布材料需改的说法与位置）**：

- 根 `README.md` / `GUIDE.md` / `FEATURES.md`：凡「待测试」栏、「待测试中已合入」候选口径、
  「已合入 / 未合入」徽标的描述与截图说明，改为「开发中 | 已合入 | 已完成」三栏与
  「已合入且未纳入版本」候选口径。
- 根 `CHANGELOG.md`：本版变化由发布流程汇总。

### 上报拦截与交回分析（2026-12-16）

`atb report` 被已确认用例保护检查拦下：98 个既有用例正文相对认领基线有修订、1 个随 SPEC-13
改写标题（worktree-cleanup-release SC-23，方法名未变）。修订内容全部是本单规格的必然结果
（「待测试」整体退出、已合入独立状态取代徽标与推算口径），且 test-cases.md 留档指引明确把
夹具搬迁与断言改写放在开发阶段执行——与保护检查「认领基线逐字对照、修订须先经分析轮入库」
构成口径冲突。出路 1（恢复原文重报）会让这批用例对新代码跑红、收口复测必挂，不可行；
按出路 2 交回分析（return-analysis，工作区停放保留全部实施与用例修订）。分析轮核阅工作区
既有用例修订并完成完善后，重新认领即按修订版重新留存基线，届时重报无需再动用例。

### 分析续跑核阅结论（2026-12-16，run-20261216-012705-e4a7）

本轮按 refine next 返回的停放工作区核阅开发交回的现场，结论如下：

- **修订可归因**：本单触及 62 个测试文件（6 个新增红灯用例文件 + 56 个既有用例修订），修订
  全部可归因本单规格与已确认口径（SPEC-01/02/03/04/10/11/13/14、口径 2「待测试整体退出」），
  无删改断言语义换取通过。40 个修订 diff 带本单编号注释留痕（含全部语义改写点：report-closeout
  「重复 report 幂等补交」按 SPEC-13 改为已合入拒绝、ai-testing-offline OFFLINE-02 改为开发中
  展示、worktree-cleanup-release SC-06 预期放宽与 SC-23 标题改写等）；其余 22 个无注释文件经
  逐行 diff 核阅为纯机械搬迁（档位键 `confirming → developing/merged`、种子状态、徽标观测），
  合计 454 行无其他性质改动。test-cases.md 的夹具面预告清单已按实际修订结果收敛为逐文件清单
  与核阅结论；旧清单中 commit-poll-by-lane、detail-commit 与 build-merge-* 系列经核实不在改动
  面（只点已完成档或种子为已完成状态），留档注明核查依据。
- **验证（停放现场复测）**：`npm run lint` 0 错 0 警告；本单 7 个关联测试文件 27 例全绿；
  修订既有文件抽查 6 文件 25 例全绿（merge-state-req 8、merge-state-cli 2、ai-testing-offline 3、
  worktree-cleanup-release 8、report-closeout 1、report-summary-case-count 3）。
- **重新认领后的口径**：本轮分析入库后，开发重新认领即按修订版重新留存认领基线，重报无需再动
  既有用例正文；已知留痕两条（USAGE 帮助「待测试」措辞由 REQ-20261207-005 用例字面钉住、
  SC-NPM-02 见 BUG-20261215-022）维持原判，不阻塞本单。

### 已知留痕（不阻塞本单）

- **USAGE 帮助文本的「待测试」措辞**：`atb.mjs` 内 `run autocommit` 的 USAGE 行
  「重试到待测试自动提交（幂等，」被既有已确认用例
  `scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`（SC 断言）字面钉住；
  该用例属 REQ-20261207-005，本单按「断言语义不得删改换取通过」不动它。终端帮助这一处措辞留给
  后续单据（或该单维护时）一并调整；UI 命令面板侧（cli-registry.mjs + i18n.js）本单已改。
- **SC-NPM-02 既有红灯**：ui/build 分区 `bin/commands` 用例断言 `.codex-plugin/plugin.json` 版本与
  package.json 一致，主仓与 dev 分支同样失败（2.0.0 vs 2.0.1），与本单无关，已按流程登记
  BUG-20261215-022。

## 用例与夹具搬迁（按 test-cases.md 留档指引）

- 本单 23 条红灯用例分布于 7 个文件（board、drawer、cli、closeout、guard、docs、release-scope 分区），
  实现后全部跑绿（board 4、drawer 3、cli 5、closeout 2、guard 2、docs 4、release-scope 7）。
- 既有用例夹具按等价构造搬迁（断言语义未删改换取通过），约 45 个文件：
  - **机械搬迁**：档位键 confirming→developing/merged、种子状态加 merged、徽标观测改 `status` 断言、
    合回后状态断言 in-progress→merged（含历史留痕文案断言）。
  - **被本单取消的行为改写**（均有注释留痕）：「合回后再次上报」类用例改为 SPEC-13 拒绝口径；
    「待测试标记」展示断言按已确认口径 2 改写为「开发中 + 无待测试标记」
    （ai-testing-offline OFFLINE-02）；worktree-cleanup-release SC-06 预期 2 因 merged 拦截先于
    提交挂起检查触发，放宽为 `/已合入|待人工确认提交/`。
  - **等价构造补齐**：merged-status-drawer 加 f_seedCleanupWorktree（生产端工作区视图只读
    runtime/workspaces/ 登记，种子写条目字段会被 f_attachWorktreeSummaries 覆盖）；
    release-scope-autodone 加候选行/空态装配等待（纯等待原语，红灯语义不变）；
    report-summary-case-count 的 f_board 加 lane 参数——registered=true 时收口验证在 lite 命令边界
    不可执行（合回挂起，条目保持开发中，看 developing 档）、registered=false 时收口无需跑用例、
    条目自动置为已合入（看 merged 档）。

## 风险与边界

- merged 无出边（`f_TRANSITIONS['merged'] = []`），已完成只能由发布专用通路
  （i_completeItemOnRelease，前置 status === 'merged'）触达；取消合入是唯一「离开已合入」的方式，
  行为不变（新建回退单与复制单），由人工在看板操作。
- 存量迁移在读不到合回账本时不动条目（保持开发中），不会误伤无账本的外部条目。
- 验证口径：`npm run lint` 0 错 0 警告；7 个关联测试文件逐个全绿；整目录兜底
  bin/agent（290）、bin/tasks（247）、ui/requirements（499）、ui/site+board（69）、ui/tasks（501）
  全绿，ui/build 仅剩既有 SC-NPM-02（BUG-20261215-022）。

## 复工第三轮：同步 dev、解决遗留冲突并复测（2026-12-16，run-20261216-1101）

分析轮把修订版用例入库、条目重新置计划后，本单按停放工作区复工。本轮没有新增业务改动与用例，
只做三件事：同步 dev、解决同步遗留冲突、在同步后的代码上复测。

- **同步 dev 与遗留冲突**：复工前工作区留有上一次系统同步（dev → atb/REQ-20261215-003）
  未完成的合并，唯一冲突文件 `scripts/lib/worktree.mjs`——两侧在同一位置各加了一条 import
  （本单的 `i_markItemMerged` 与 dev 上 BUG-20261215-004 的依赖一致性预检 import），按保留双方
  解决并完成该同步合并（合并提交 274605853，dev 侧带入 BUG-20261215-004/006/008/009/010/012/013
  等修复）。除该冲突文件外，本轮未改任何源码与用例。首次上报时并发合回又推进了 dev，
  报告时同步在 `commands/dev.md` 步骤 5/6 二次冲突——dev 侧只把收尾规则链接改为仓库相对路径写法，
  本单侧是 SPEC-18 的「待测试 → 已合入」措辞改写，按两边都取（本单措辞 + dev 路径写法）解决并
  完成第二次同步合并（合并提交 e1b7843cc），除该文件外本轮未再改源码与用例。
- **复测（同步后代码）**：`npm run lint` 0 错 0 警告；本单 7 个关联测试文件 27 例全绿
  （cli/closeout/guard/docs 13、board 4、drawer 3、release-scope 7）——第一次同步合并后与
  第二次同步合并（含 commands/dev.md 冲突解决）后各复测一轮，均全绿。界面用例稳定性复核：
  board 单跑 3 轮全过；board + drawer + merge-state 同族并行 7/7 全过（第一次同步后执行）。
- **已知留痕更新**：SC-NPM-02（`publish-npm-req-20261127-003` 与
  `plugin-publish-req-20261126-001`）已随 dev 上 BUG-20261215-013 的修复消失，本轮复测两文件
  21/21 全绿，不再是遗留红灯；USAGE 帮助文本的「待测试」措辞留痕维持原判（REQ-20261207-005
  用例字面钉住，本单不动它，UI 命令面板侧已改）。

### 上报再次被用例保护检查拦下（2026-12-16，本轮交回分析）

第二次同步合并后上报，用例保护检查拦下 8 个用例（item-report、per-commit-req-20261201-002、
req-detail-testcase 三文件）。核查结论：**本轮没有改任何测试文件**——被拦用例正文相对认领基线的
变化全部来自第二次同步带入的 dev 侧改动（并发合回的 REQ-20261215-005 第五分类与
BUG-20261215-018）；检查按「工作区对 dev 逐用例」归因时，把认领基线里已留存的本单夹具搬迁
（confirming → developing，分析轮 run-20261216-012705-e4a7 核阅入库、重新认领时拍进基线）记成了
本单改动。3 个被拦文件在合并后工作区复测 14/14 全绿（dev 第五分类与本单分栏搬迁共存有效）。

- 出路 1（把用例恢复到认领时版本）不可行：被拦用例正文已含 dev 侧另一条目核准的断言，
  「恢复」等于删掉 REQ-20261215-005 的核准内容并重新与 dev 分叉。
- 按「用例问题交回分析」的既定通路交回分析（与上一轮同款冲突的同一处理先例）：期间有新一轮
  分析完成后重新认领即按当前工作区重新留存基线（覆盖 dev 同批变化），重报即可通过。
  基线刷新口径核验：无新分析轮的单纯重新认领不会刷新这类文件（f_refreshSyncedFiles 只在
  工作区与 dev 逐字一致时更新基线），故不重走分析轮拦截会持续。
- 长期修复已登记 **BUG-20261216-005**（检查器在该场景应按基线/dev/工作区三向逐用例归因）；
  证据落盘 `runtime/dispatch/runs/run-20261216-1101/case-protection-block-evidence.md`。
- 本轮实施改动合计：两轮 dev 同步合并（274605853、e1b7843cc）+ 两个冲突文件解决 +
  design.md 记录；无业务代码与用例改动。

## 分析轮核阅与基线重留（2026-12-16，run-20261216-105456-fd7a）

复工第三轮交回分析后，本分析轮（refine-4）按停放工作区核阅现场并完成完善。本轮目的只有一个：
按 test-baseline「期间有新一轮分析完成」口径重新留存认领基线，让开发重新认领后重报不再被已确认
用例保护检查拦下；检查器三向归因的长期修复已另行登记 BUG-20261216-005，不在本单处理。

- **无新增业务与用例改动**：工作区相对上一轮停放现场，除本节与 test-cases.md 的核阅留档外，
  无任何源码与测试改动。上轮被拦的 8 个用例正文变化确认为 dev 并发合回带入的他单核准内容
  （REQ-20261215-005 第五分类、BUG-20261215-018），按现状保留、不恢复原文——恢复会删除他单
  核准断言并与 dev 重新分叉（上轮出路 1 不可行的同一结论）。
- **核阅验证（停放现场复测）**：`npm run lint` 0 错 0 警告；本单 7 个关联测试文件 27 例全绿
  （board 4、drawer 3、cli 5、closeout 2、guard 2、docs 4、release-scope 7）；上轮被拦三个
  文件 14 例全绿（item-report 2、per-commit-req-20261201-002 2、req-detail-testcase 10），
  dev 侧变化与本单分栏搬迁共存有效。
- **引用块口径**：test-cases.md 的 30 个 code-ref-js 引用块与领取记录逐字一致（均属领取时已有
  登记），本轮不新增引用块——实现已全部完成且跑绿，新登记引用块会被红灯核验拒绝，口径不成立。
- **重新认领后的口径**：与上一轮一致——本轮完善 done 入库后，开发重新认领即按当前工作区重新
  留存基线，重报无需再动既有用例正文；USAGE 帮助「待测试」措辞留痕维持原判（REQ-20261207-005
  用例字面钉住），不阻塞本单。

## 复工第四轮：基线重留后重新上报（2026-12-16，run-20261216-1102）

分析轮（refine-4）完善 done 入库后本单重新认领，按当前工作区重新留存认领基线。本轮无新增业务
改动与用例改动，只做验证与上报：

- **现场核对**：工作区停在上一轮系统同步后的合并提交（116475118），相对 dev 零落后、工作树干净；
  未改任何源码与用例。
- **复测（同步后代码）**：`npm run lint` 0 错 0 警告；本单 7 个关联测试文件 27 例全绿
  （board 4、drawer 3、cli 5、closeout 2、guard 2、docs 4、release-scope 7）；上轮被拦的三个
  文件 14 例全绿（item-report 2、per-commit-req-20261201-002 2、req-detail-testcase 10）——
  dev 侧变化与本单分栏搬迁共存有效，基线重留后重报不应再被用例保护检查拦下。
- 若上报仍被拦（预期外），按 worker 规范如实交回分析，不自行改用例。
