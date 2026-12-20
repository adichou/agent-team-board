# 设计 — BUG-20261218-007 合回后全量测试 3 处红灯：lint 配置归类例外、断言校准与技能文档残留单号

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261217-024（配置文件范围统一：代码检视分类与发布清单对比采用 BUG-20261217-023 定下的配置文件扩展名清单；行为改版提交 47e7fa50e 只改 4 个源码文件、未同步 3 个既有用例文件，也未把随包 skills 文档的单号回填纳入回归）——第 1、2、4 处红灯由它引入；第 3 处红灯由 BUG-20261217-023 的收口文档内容引入（正文回填完整单号「BUG-20261217-023」进随包分发的 skills 文档）。两单均经 `ls agent-team-board/data/bugs/` 核验真实存在。
- 引入来源：未定位（排查过程：…）
- （登记时暂空：尚未排查）

## 根因分析

三件事叠加，同属「行为改版合回后回归不全」一类：

1. **行为改版未同步既有用例（第 1、2、4 处）**：BUG-20261217-024 给发布清单对比加了「共享配置扩展名清单」默认规则（release-inspect.mjs 经 config-scope.mjs 共享单点）。这一改动同时改变了三个既有用例所依赖的行为前提：SC-07（SPEC-04 未声明例外被无条件归类冲掉）、SC-13 与 release-diff-bug-20261216-018 SC-01（SPEC-09 删白名单口径被扩展名判定取代）。主工作区里只校准了 SC-13 并给 SC-07 补了例外，SC-01 漏掉——与 REQ-20261216-018 用例影响反查教训同型：改一个入口（release-diff 归类）必须反查全部调用它的测试文件，不能只改已经看到的那个。全测试目录 grep + 实跑核实：播种 .json 插件清单路径的用例除 rules 文件外还有 release-diff-bug-20261216-018；播种 .atb-lintest.yml / .swiftlint.yml 的用例只有 rules 文件（SC-06/SC-07），其余 release-diff 调用方（req-20261215-004、add-files、layout、prompt、prompt-ui、build-published-lock、config-scope 等）实测全绿。
2. **SPEC-04 例外缺位（第 1 处）**：REQ-20261216-018 SPEC-04 规定 lint 配置只在清单声明 atb-lintest 依赖时计入配置变更（Swift 精确规则已实现该判定）；共享扩展名清单「按扩展名、任意目录、不依赖清单文件存在」的设计在合并时没有为这两个已受精确规则管辖的文件留例外，形成两条规则对同一文件的冲突，未声明场景被共享规则抢先命中。
3. **文档单号回填破坏打包守护（第 3 处）**：BUG-20261217-023 收口时把「（BUG-20261217-023）」写进三条随包分发的 skills 文档正文；package.test.mjs SC-PACK-01 扫描随包四个 skills 目录全文完整单号，随即红灯。流程教训：收口文档改动若携带完整单号且落在随包分发目录，打包守护会在下一轮全量测试报红——单号引用应写「见仓库侧条目文档」类不带编号的说法。

另一个流程层面的根因：修复散在主工作区未提交、无条目收纳（本条目正是为收纳而登记）；且登记时「3 处红灯」的计数来自不完整的核对，全量实跑才能发现第 4 处。

## 方案

四处修复，前三处已在主工作区验证有效（22 过 0 败 + 第 4 处仍红的实测证据），随本单收口提交进 dev：

1. scripts/lib/release-inspect.mjs：共享配置扩展名规则加 SPEC-04 例外——`match` 追加 `!/(^|\/)\.(?:atb-lintest|swiftlint)\.ya?ml$/i`，未声明 atb-lintest 时两文件留 extra；声明时 Swift 精确规则（configExact）先匹配自然计入。不改 config-scope.mjs（守卫与代码检视两个使用方不受影响）。
2. scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs：SC-13 期望校准（.json 两个进配置变更 + 四个非配置扩展名路径主断言保留），注释按修订依据留痕。
3. scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs：SC-01 期望按同一口径校准（.codex-plugin / .zcode-plugin 两份 plugin.json 进配置变更；手动补充通路与不串组断言保留）。开发阶段按 SC-13 校准样式落笔，本分析不改已确认用例。
4. skills/atb-dev/core.md、skills/atb-req/SKILL.md、skills/atb-req/closeout.md：正文完整单号改述为不带单号说明，规则内容逐句保留。

**开源选型（REQ-20260909-015）**：本单为既有回归修复，不引入新依赖，无开源选型动作，不创建 licenses.md。

## 风险与边界

- 不改 lint 规则、配置或忽略项；不改判定逻辑（config-scope.mjs、case-dev-changes.mjs、state-guard 等共享方不动），例外只加在 release-inspect 的规则一处。
- 用例校准是本单修复动作的一部分（既有用例期望与 BUG-20261217-024 已确认口径冲突），不是「为过测改断言」：每处校准都保留原断言的可验证意图（否定断言、extra 断言、手动补充通路），并在用例注释与本单 test-cases.md 留痕修订依据。
- 回归锚：SC-06（声明依赖时计入）、release-diff-config-scope-bug-20261217-024 三例、其余 release-diff 调用方文件（分析轮实测全绿）在修复后必须保持绿；SC-PACK-01 的扫描覆盖前置（≥22 文件）保证守护面不缩水。
- 第 4 处修复（SC-01 校准）是否纳入本单由人工在接受时确认；若人工决定另立单，本单按登记文原 3 处收口，test-cases.md 的 EXPECT-02 第 2 处登记相应调整。

## 开发实施记录（2026-12-18，owner zcode-lint-merge-fix）

人工在接受时已把第 4 处（release-diff-bug-20261216-018 SC-01 校准）另派 BUG-20261218-006 承接；本单按登记文原 3 处收口，未改该用例文件。

实施方式：登记轮定位的修复当时已写在主工作区（fix-timer）但无条目收纳；本单认领后把主工作区 5 个文件的未提交差异原样搬进本单工作区（git patch 移入，逐字节与主工作区 diff 一致，主工作区保持未提交不动），再在本单工作区验证。四处落点与 design 方案一致：

1. `scripts/lib/release-inspect.mjs`：f_stackRules 共享配置扩展名规则追加 `!/(^|\/)\.(?:atb-lintest|swiftlint)\.ya?ml$/i` 排除（SPEC-04 例外），未声明 atb-lintest 时两个 lint 配置留 extra；声明时仍由 Swift 精确规则计入（SC-06 实测保持绿）。未改 config-scope.mjs，守卫与代码检视两个使用方不受影响。
2. `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs`：SC-13 期望按 BUG-20261217-024 已确认口径校准——两个 .json 进配置变更，四个非配置扩展名路径的否定断言与 extra 断言保留；修订依据写进用例注释。
3. `skills/atb-dev/core.md`（1 行）、`skills/atb-req/SKILL.md`（1 行）、`skills/atb-req/closeout.md`（2 行）：正文完整单号「BUG-20261217-023」改述为「单号见仓库侧条目文档」，通道适用范围、主题与 pathspec 合规、疑似密钥排除等规则表述逐句保留。

未动 lint 规则、配置、忽略项；未放松断言意图（校准仅调整与已确认行为口径冲突的期望，否定断言与手动补充通路断言全部保留）。

验证（全部在本单工作区 atb/BUG-20261218-007 实跑，修复前基线见 test-cases.md「红灯与执行事实」）：

- `npm run lint`：退出码 0，0 错误 0 警告。
- 修复前基线复跑：rules 文件 11 过 2 败（SC-07、SC-13 红）；package.test.mjs SC-PACK-01 红；stack-support 文件绿——与登记轮红灯清单一致。
- 修复后：rules 文件 13 过 0 败（含 SC-06 回归锚、SC-07、SC-13）；`node --test scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs` 15 过 0 败；package.test.mjs 9 过 0 败（SC-PACK-01 转绿）；release-diff-config-scope-bug-20261217-024 三例 0 败。
- release-diff-bug-20261216-018.test.mjs 的 SC-01 属 BUG-20261218-006（合回清单 pending），本单未触碰；全量里它仍红为已知分工。

### 上报受阻与交回分析（2026-12-18）

`atb report` 被已确认用例保护检查拦下：SC-13 在认领基线（认领那一刻的用例文件版本）里还是旧期望，开发侧对已确认用例正文的修订在系统上只能由**分析轮**完成（检查的两条出路：恢复原文，或交回分析修订；无开发侧放行通道）。本单校准是登记轮确认的修复动作本身（EXPECT-02），不应恢复旧期望，故按系统口径 `atb return-analysis` 交回分析：由分析轮把 SC-13 校准落到用例文件（工作区已写好待采纳，内容与本文件方案第 2 条一致、修复后实测 15 过 0 败），随新一轮认领刷新对照基线后开发再上报。同单批的 BUG-20261218-006 即此先例（校准在分析轮完成并提交条目分支 9508ae102）。其余三处修复（release-inspect.mjs 例外、skills 三文档去单号）不涉及用例正文，已实施并在工作区验证全绿，停放保留现场待复工直接上报。

### 分析轮落地（2026-12-18，owner 会话 BUG-20261218-007）

交回分析轮已把 SC-13 校准作为本单用例修订落地核对，结论：**采纳，无需再改用例文件**。开发轮写入停放现场（提交 b5db9f44b）的校准按 BUG-20261217-024 已确认口径逐项核对一致——.json 在 config-scope.mjs 共享配置扩展名清单内（第 21 行），024 用例 SC-03 已确认共享扩展名文件按扩展名、任意子目录进配置分组；hooks/hooks.json 与 .claude-plugin/plugin.json 进配置变更即此口径，SPEC-09 对四个非配置路径的否定断言与 extra 精确清单断言原样保留，修订依据已写进用例注释。test-cases.md 的影响说明、修订依据与当前结果已同步（见其「交回分析轮的修订落地」「交回分析轮复核」节）。

分析轮实测（停放工作区，未改任何业务源码、lint 规则与配置）：`npm run lint` 退出码 0（0 错 0 警）；rules 文件 13 过 0 败（SC-06/07/13 全绿）；package.test.mjs 9 过 0 败（SC-PACK-01 绿）；回归锚 config-scope-024 三例与 stack-support-packaging 两例全绿。

收口说明：本分析轮未占 refine 运行（分析队列最旧优先，前两条 accepted 单正等人工处置，不越位领取），SC-13 落地以未提交改动留在停放工作区（test-cases.md 与 design.md 的分析轮记录 + 已含校准的用例文件），条目分支提交随下一轮系统收口完成。**开发复工需要做的**：等条目经新一轮分析（refine done 自动转计划）或人工置计划后认领本单——认领即以工作区现状（含校准与分析轮记录）刷新对照基线，已确认用例保护不再拦 SC-13；随后复跑上方命令确认全绿，直接 `atb report` 上报即可，无需再改代码或用例。

### 补走 refine done 收尾（2026-12-18，run-20261218-111955-00a6）

上一轮分析改动（SC-13 修订依据与开发复工指引）没有走 refine done 收尾（人工直接置计划），系统上 refine 仍记未完善，开发认领时对照基线停留在旧版 SC-13，上报被已确认用例保护拦下。本轮补走完整的 refine done：上一轮写好的条目文档（test-cases.md「交回分析轮的修订落地」「交回分析轮复核」、design.md「分析轮落地」）随本轮回执由系统提交，SC-13 修订依据自此进入认领基线，开发复工按上文「开发复工需要做的」执行即可。本轮复核停放现场仍然全绿（lint 0 错 0 警、rules 文件 13 过 0 败、package.test 9 过 0 败），未改业务源码、用例正文与 lint 规则/配置。
