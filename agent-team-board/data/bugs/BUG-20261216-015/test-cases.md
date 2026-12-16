# BUG-20261216-015 测试用例

本单是定时全量测试 14 条失败用例的回归修复单。用例按预期行为分组：G1 组的 5 条无单号断言在上一轮分析时登记为红灯（开发轮期间，该业务缺陷由并行单 BUG-20261216-012 在 dev 落地修复——两处示例行去后缀并同步行数基准）；本单再分析（上一轮开发合回冲突退回）后，这 5 个引用块按「领取时已有登记」逐字保留，复核全部转绿，留作回归验收。其余各组要么已被并行改动修复（复核绿，留作回归验收），要么由分析阶段修订测试本体解决（修订落在本单工作区，随本单下一轮开发合回 dev，同样不登记红灯引用）。

## 用例统计

- 总数：12 个用例说明块（SC-01～SC-12），覆盖 EXPECT-01～EXPECT-07 全部七项预期；其中领取时已有登记 5 条（引用块与领取记录逐字一致，本轮不要求红灯）、分析侧修订落地 3 条、已修复复核 4 组（7 条原始失败用例的承接见各组说明）。
- 再分析背景（run-20261217-013022-3196）：上一轮开发上报后合回失败——本单对 help 行数基准的修订与并行单 BUG-20261216-012 在 dev 的同名校准冲突，人工退回再分析。处置：冲突处取 dev 侧版本（归因 BUG-20261216-012），文件与 dev 逐字一致；G1 业务修复视为已落地，本单不再需要开发改业务，剩余落地范围只有分析侧修订（G2 serve 装配隔离、G3 timer 门禁淘汰，均已在工作区）。
- 涉及测试文件与方法：
  - `scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`：`testHelpOutputHasNoItemIds`、`testHelpAliasesShareCleanOutput`、`testProseRemovedAndCommandsIntact`、`testLoopUsageHasNoItemIds`、`testBatchErrorUsageHasNoItemIds`
  - `scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs`：`testCliErrorsHaveNoItemIds`
  - `scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`：`testCommandServeStaysBeta`（及同文件其余三例的装配共享）
  - `scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs`：`test_SC_2_批量提交徽标用例改用页面假时钟门禁`（SC-1 块已淘汰删除）
  - `scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs`：`testPluginSkillsAreShellsPointedByManifests`
  - `scripts/tests/config/package.test.mjs`：`test_打包skills文档全文无单号且扫描覆盖发布清单`
  - `scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`：`testProductDocsClassifiedAsProductDocs` 等四例
- 红灯登记口径：本轮（再分析）没有新增登记。上轮登记的 5 个引用块与领取记录逐字一致，按「领取时已有登记」不再要求红灯、不执行、不对所在文件跑核验 lint；上轮登记时它们是有效红灯（用法文本带单号尚未修复），该业务缺陷现由并行单 BUG-20261216-012 在 dev 修复，本轮逐文件复核全部转绿，5 条引用留作回归验收。其余各组不登记引用块：已修复组复核已绿（登记引用块会被核验要求红灯，与事实不符）；修订/淘汰组由测试本体变更落地、修订后绿。
- 执行命令（工作区根执行，2026-12-17 再分析复核记录；依赖已随工作区 `npm install` 准备）：
  - `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`（结果：8/8 绿——G1 业务缺陷已由 BUG-20261216-012 在 dev 修复，冲突收敛后复核通过）
  - `node --test scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs`（结果：2/2 绿）
  - `ATB_PORT=8888 ATB_MODE=beta ATB_SERVICE_LOG=/tmp/agent-team-board.log node --test scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`（结果：4/4 绿；`env -u ATB_PORT -u ATB_MODE -u ATB_SERVICE_LOG` 干净环境对照同文件 4/4 绿）
  - `node --test scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs`（结果：1/1 绿——失效 SC-1 已淘汰，剩余门禁照常）
  - `node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs`（结果：7/7 绿）；`node --test scripts/tests/config/package.test.mjs`（结果：8/9——SC-PACK-01 预期 2 红为范围外新违规 stack-support.md 所致，已另立单 BUG-20261217-003，见未覆盖范围 UC-01；本单范围断言复核无单号）；`node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`（结果：4/4 绿）
  - `node node_modules/eslint/bin/eslint.js --max-warnings 0` 对上列四个本单测试文件：通过（0 错误 0 警告）
- 用例影响与变更说明（上轮逐项落地情况 + 本轮再分析修订）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令与结果 |
| --- | --- | --- | --- | --- | --- |
| SC-01～SC-05（G1 五条无单号断言） | 上列两个 commands 测试文件的五个具名用例 | EXPECT-01（新整理预期，行为约定不变） | 输入与预期不变；上轮登记时断言红（atb.mjs 示例行带 BUG-20261216-004），现缺陷已由 BUG-20261216-012 在 dev 修复 | 保留引用块（领取时已有登记，逐字一致，本轮不要求红灯）；复核留作回归验收 | help 与 cli-copy 两文件复核 8/8、2/2 全绿 |
| SC-06（help SC-02 行数基准） | help-no-item-ids … `testProseRemovedAndCommandsIntact` | EXPECT-02：基准随命令合法增删同步 | 输入不变；预期行数 110 → 111（BUG-20261216-004 新增 resume 一行） | 修改（上轮）：行数断言与注释同步基准；该修订与并行单 BUG-20261216-012 在 dev 的同名校准冲突导致合回失败，本轮再分析取 dev 侧版本收敛（归因 BUG-20261216-012，文件与 dev 逐字一致），基准 111 落地 | help 文件复核 8/8 绿，该例 111 行断言通过 |
| SC-08（serve 缺省档） | serve-command-module-mode … `testCommandServeStaysBeta` | EXPECT-04：判定不受发起环境污染 | 输入新增「发起环境带 ATB_PORT/ATB_MODE/ATB_SERVICE_LOG」形态；预期不变（缺省档 7777） | 修改（测试装配，上轮落在本单工作区，dev 尚未合入）：`liteProcess.t_mock` 世界环境与 `f_defaultServe` baseEnv 剔除三个 ATB 变量；头注释同步。随本单下一轮开发合回落地 | serve 文件污染环境复核 4/4 绿；干净环境对照同样全绿（生产逻辑未动） |
| SC-09（timer SC-1 审核失败门禁） | timer-real-wait-gate …（用例块已删除） | EXPECT-05：门禁目标被删后同步 | 目标文件 build-review-approve-busy-bug-20261207-008.test.mjs 已被 REQ-20261215-004 删除，用例只会报 Cannot find module | 删除（淘汰，上轮落在本单工作区，dev 尚未合入）：被验证行为（发布文档审核失败提示，挂点 data-review-error）随构建模块下线取消，生产代码与 UI 测试目录均无承接；替代验证：发布模块文档审核行为由 scripts/tests/ui/build/release-*.test.mjs 六文件覆盖。随本单下一轮开发合回落地 | timer 文件淘汰 SC-1 后复核 1/1 绿 |
| SC-10（skills SC-07 壳一致性） | skills-runtime-prompts … `testPluginSkillsAreShellsPointedByManifests` | EXPECT-03：壳与包内 description 一致 | 无变化（dev 已修复壳文案） | 保留：复核绿，留作回归验收 | skills 文件复核 7/7 绿 |
| SC-11（package SC-PACK-01） | package.test.mjs `test_打包skills文档全文无单号且扫描覆盖发布清单` | EXPECT-06：打包 skills 文档无单号 | 本单范围（atb-req 三份文档）无变化（dev 已去单号）；dev 新增 skills/references/stack-support.md（REQ-20261216-002）正文带单号，属范围外新违规 | 保留：本单范围断言复核无单号；范围外新违规另立单 BUG-20261217-003 承接（见未覆盖范围 UC-01） | package 文件复核 8/9——唯一红的预期 2 命中 stack-support.md，不涉本单六组根因 |
| SC-12（product-docs SC-01～04） | product-docs-req-20261215-005 … 四个具名用例 | EXPECT-07：用例使用现行筛选档 | 无变化（BUG-20261216-008 已改点 developing 档） | 保留：复核绿，留作回归验收（修复归属并行条目） | product-docs 文件复核 4/4 绿 |

## 未覆盖范围

- UC-01 打包 skills 文档扫描（package SC-PACK-01 预期 2）在再分析复核时命中范围外新违规：skills/references/stack-support.md（REQ-20261216-002 提交 0750a6d7d 新增的技术栈接入指导）正文 12 处带完整条目编号，违反「发布包内 skills 文档正文无完整单号」约定；该文件与本单六组根因无关（定时任务登记后才合入 dev 的新文件），不在本单修复与验收口径内，本单 EXPECT-06 的验收对象维持为原三份 atb-req 文档（复核无单号）。（结论：另立单——BUG-20261217-003）
- UC-02 当次运行记录里的分支覆盖率下降告警与 715 条用例耗时告警不在本单用例范围（与本单六组根因无关，耗时已有登记例外体系承接）。（结论：不处理——覆盖率随失败用例修复自然回升，耗时告警由登记例外体系承接，均不属本单根因）
- UC-03 serve 同文件其余三例（SC-BUG-20261209-003-01/03/04）未单独登记说明——它们与 SC-08 共享同一装配，装配修订对它们是环境纯化、断言无一改动（污染环境复跑 4/4 绿已含它们）。（结论：不处理——共享装配的复核已覆盖，无独立行为变化）

## 场景登记

- SCEN-01 用法文本新增命令示例行时带上了规则来源单号，用户从 --help / loop 帮助 / 参数错误输出读到编号（对应：EXPECT-01 SC-01、SC-02、SC-03、SC-04、SC-05）
- SCEN-02 命令合法新增后用法行数基准未同步，结构断言报行数不符（对应：EXPECT-02 SC-06）
- SCEN-03 定时测试由在跑看板服务派生，发起环境的 ATB 语义变量穿透进 mock 世界污染缺省档判定（对应：EXPECT-04 SC-08）
- SCEN-04 门禁引用的目标测试文件随模块重构被删除，门禁报加载错误而非如实失效（对应：EXPECT-05 SC-09）
- SCEN-05 包内技能文档更新文案后壳文档未同步，两者 description 漂移（对应：EXPECT-03 SC-10）
- SCEN-06 发布包内文档正文写入规则来源单号，打包扫描拒绝（对应：EXPECT-06 SC-11）
- SCEN-07 状态机取消旧筛选档后既有 UI 用例仍点旧档控件，等待超时（对应：EXPECT-07 SC-12）

## 具体用例

### EXPECT-01 atb 用法与错误输出全文不出现条目编号

本组 5 条在上一轮分析时登记为本单红灯（业务缺陷：scripts/atb.mjs 两处 `atb loop resume` 示例行带「（幂等；BUG-20261216-004）」后缀）。该缺陷已由并行单 BUG-20261216-012 在 dev 落地修复（两处后缀去除，说明文字其余逐字不变、行数不变）；本单再分析复核 5 条全部转绿，引用块按领取时已有登记保留，留作回归验收。五条断言入口互不相同（主入口、三入口一致性、loop 独立帮助、loop/run 参数错误、子命令迁移提示与初始化输出），回归时逐条核对，不要只看第一个文件。

#### 正常流程

##### SC-01 atb --help 正常输出且全文没有条目编号

对应 EXPECT-01；输入：内存世界装配后执行 `atb --help`（空看板）；预期：退出码 0、输出用法主体与复跑命令说明，标准输出与标准错误全文搜不到完整条目编号；上轮登记时红，命中「第29行 BUG-20261216-004：atb loop resume …」，现缺陷已修复，复核绿。文件/方法与登记引用：

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testHelpOutputHasNoItemIds"
}
```

##### SC-02 三种 help 入口输出同一份干净用法

对应 EXPECT-01；输入：依次执行 `atb --help`、`atb help`、`atb -h`；预期：三者退出码 0、输出逐字相同、全文无条目编号——改一处必须三种入口同时干净；上轮登记时红（同源命中），复核绿。文件/方法与登记引用：

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testHelpAliasesShareCleanOutput"
}
```

##### SC-03 独立 loop 帮助保留复跑说明且没有条目编号

对应 EXPECT-01；输入：分别执行 `atb loop --help`、`atb loop help`、不带参数的 `atb loop`；预期：退出码 0、复跑命令说明在标准输出、标准错误为空、三个入口帮助全文无条目编号；上轮登记时红（BATCH_USAGE 示例行命中），复核绿。文件/方法与登记引用：

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testLoopUsageHasNoItemIds"
}
```

##### SC-04 loop/run 参数错误保留用法且没有条目编号

对应 EXPECT-01；输入：依次执行 `atb loop bogus`、`atb run`、`atb run receipt`、`atb run bogus demo` 四种错误调用；预期：退出码 1、保留对应诊断与含复跑说明的用法、输出无条目编号；上轮登记时红（run 无子命令打印 BATCH_USAGE 命中），复核绿。文件/方法与登记引用：

```code-ref-js
{
  "path": "scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs",
  "method": "testBatchErrorUsageHasNoItemIds"
}
```

#### 异常流程

##### SC-05 子命令迁移提示报错与初始化输出全文没有条目编号

对应 EXPECT-01（异常路径：错误与提示输出同样不得带编号）；输入：触发子命令迁移提示报错与初始化输出；预期：全文无完整条目编号；上轮登记时红，命中「第7行 BUG-20261216-004：atb loop resume …」，复核绿。文件/方法与登记引用：

```code-ref-js
{
  "path": "scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testCliErrorsHaveNoItemIds"
}
```

### EXPECT-02 用法行数基准随命令增删同步修订

#### 正常流程

##### SC-06 说明段落全部消失，命令一条不少，共 111 行

对应 EXPECT-02；输入：内存世界装配后执行 `atb --help`；预期：被删说明不再出现、既有命令一条不少、输出共 111 行（107 基准 + 合回/留痕/复跑三行 + BUG-20261216-004 新增 resume 一行）且首行标题、第三行「用法：」、无连续空行、末尾不留空行。本条基准修订（110 → 111）与并行单 BUG-20261216-012 在 dev 的同名校准在上一轮合回时冲突（本单被退回再分析的直接原因），再分析取 dev 侧版本收敛——文件现与 dev 逐字一致，基准 111 已在 dev 落地；属测试侧同步，无业务改动，不登记红灯引用。文件/方法：`scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` 的 `testProseRemovedAndCommandsIntact`。

### EXPECT-03 宿主插件技能壳与包内技能 description 一致

#### 正常流程

##### SC-10 壳 SKILL.md 与包内技能 frontmatter 一致

对应 EXPECT-03；输入：真实仓库 plugin/skills/ 三技能壳、包内 skills/ 正文与两份插件清单、package.json；预期：壳存在、name/description 与包内一致、壳正文只写运行时读取指引与 atb init 兜底、清单指向壳目录、包内保留完整正文。领取时 dev 快照复跑已绿（壳文案已同步为「已合入」版），留作回归验收，不登记红灯引用。文件/方法：`scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 的 `testPluginSkillsAreShellsPointedByManifests`。

### EXPECT-04 serve 缺省档判定不受发起进程 ATB 环境污染

#### 异常流程

##### SC-08 污染环境下命令模块下发 serve 仍按 beta 缺省 7777 观测

对应 EXPECT-04；输入：以 `ATB_PORT=8888 ATB_MODE=beta ATB_SERVICE_LOG=/tmp/agent-team-board.log` 发起测试（模拟在跑看板服务派生定时测试的真实环境），内存世界起 beta 看板后命令模块不带端口下发 serve；预期：缺省档守护进程环境 `ATB_MODE=beta` 且 `ATB_PORT=7777`——该判定只由被测逻辑决定，不随发起环境漂移。本条已由分析阶段修订装配（世界环境剔除三个 ATB 变量）转绿（修订落在本单工作区，dev 合入随本单下一轮开发落地），再分析复核污染环境与干净环境均 4/4 绿；不登记红灯引用。文件/方法：`scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` 的 `testCommandServeStaysBeta`（同文件 -01/-03/-04 三例共享同一装配）。

### EXPECT-05 耗时门禁随被测行为下线同步

#### 异常流程

##### SC-09 门禁目标被删后门禁文件自洽且剩余门禁照常

对应 EXPECT-05；输入：指向已删除目标文件的门禁用例（timer SC-1）；预期处置：按规格淘汰该用例（被验证行为「发布文档审核失败提示」随 REQ-20261215-004 构建模块下线取消，依据与替代验证见 design.md 根因分析），文件头注释同步；剩余门禁（SC-2 批量提交徽标）照常全绿，全量测试不再出现该目标的 Cannot find module 失败。本条已由分析阶段淘汰落地（SC-1 用例块删除；淘汰落在本单工作区，dev 合入随本单下一轮开发落地），再分析复核 1/1 绿，不登记红灯引用。文件/方法：`scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 的 `test_SC_2_批量提交徽标用例改用页面假时钟门禁`。

### EXPECT-06 打包 skills 文档全文无单号

#### 正常流程

##### SC-11 打包 skills 文档扫描无完整单号

对应 EXPECT-06；输入：npm 打包清单覆盖的 skills/ 文档；预期：全文不出现完整条目编号、扫描覆盖发布清单。本单范围（atb-req 三份文档）领取时 dev 快照复跑已绿（文档已去单号），留作回归验收，不登记红灯引用。再分析复核时扫描命中范围外新违规 stack-support.md（REQ-20261216-002 新增文件，见未覆盖范围 UC-01），已另立单 BUG-20261217-003 承接；该违规不属本单验收口径。文件/方法：`scripts/tests/config/package.test.mjs` 的 `test_打包skills文档全文无单号且扫描覆盖发布清单`。

### EXPECT-07 检视报告产品文档用例使用现行筛选档

#### 正常流程

##### SC-12 产品文档检视四例在现行六档下全绿

对应 EXPECT-07；输入：内存仓库关联提交 + 真实「代码检视」生成管线；预期：四条用例（根目录与 SKILL 文档新增、修改与删除形态、分类边界、无产品文档空态）全部通过，不再等待已删除的 confirming 档控件。已由并行条目 BUG-20261216-008 修复（用例 `f_review` 改点 developing 档），领取时 dev 快照复跑 4/4 绿，留作回归验收，不登记红灯引用。文件/方法：`scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs` 的 `testProductDocsClassifiedAsProductDocs`、`testProductDocModifyAndDelete`、`testProductDocBoundaries`、`testProductDocsEmptyRowShowsNoChange`。
