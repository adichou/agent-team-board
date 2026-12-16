# BUG-20261216-015 定时测试失败：SC-07 宿主插件技能改壳且清单指向壳目录 等 14 条用例

- 状态：以 Status Board 为准（再分析完善通过后由系统自动转入计划）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T07:49:12.231Z
- 再分析：2026-12-17（run-20261217-013022-3196；上一轮开发上报后合回冲突退回，见 design.md「再分析记录」）

## 问题现象

- 来源：定时任务自动登记（REQ-20261030-001）
看板定时任务「每天自动化测试」在 2026-12-16T07:30:00.000Z 触发的全量测试有未被排除的失败用例，由看板自动登记。

**结论先行**：这 14 条失败不是同一个缺陷，按根因分成 6 组（对应下文期望行为 EXPECT-01～EXPECT-07，其中 EXPECT-06 与 EXPECT-07 的失败清单见原始记录）。首 refining 轮在领取时的工作区（dev 快照 e12f60aa8）逐文件复跑核实；2026-12-17 再分析（上一轮开发合回冲突退回）在当前工作区逐文件复核，现状分三类：

| 分组 | 失败用例 | 根因 | 现状与处置（2026-12-17 再分析复核） |
| --- | --- | --- | --- |
| G1 用法文本带单号 | help SC-01/02/05/07/08、cli-copy SC-02（共 6 条） | atb.mjs 两处 `atb loop resume` 示例行带「（幂等；BUG-20261216-004）」后缀，违反「用法全文无条目编号」既有约定 | 已由并行单 BUG-20261216-012 在 dev 落地修复（去后缀并同步行数基准 111）；上一轮开发对本单的修复因与该单合回冲突未落地，退回后按 dev 版本收敛，复核全绿。本单不再需要开发改业务 |
| G2 环境穿透 | serve SC-BUG-20261209-003-02（1 条） | 测试由在跑看板服务（8888 beta）派生时，发起进程环境带 ATB_PORT/ATB_MODE/ATB_SERVICE_LOG，经 liteProcess 世界环境（缺省同源 process.env）穿透进「spawn 未传 env」的下发 serve 子进程，污染缺省档 7777 判定 | dev 现状仍可复现。属测试装配缺陷，分析阶段已在本单工作区修订装配隔离（剔除三个 ATB 变量），污染/干净环境复核均 4/4 绿，随本单下一轮开发合回 dev 落地 |
| G3 门禁目标被删 | timer-real-wait-gate SC-1（1 条） | REQ-20261215-004 把构建模块重构为发布模块时整批删除了 ui/build/ 旧测试（含门禁目标 build-review-approve-busy-bug-20261207-008.test.mjs），耗时门禁文件未同步；审核失败提示行为已随模块下线取消 | dev 现状仍失败（Cannot find module）。属用例失效，分析阶段已在本单工作区按规格淘汰该门禁用例，复核 1/1 绿，随本单下一轮开发合回 dev 落地 |
| G4 技能壳漂移 | skills-runtime-prompts SC-07（1 条） | 壳 plugin/skills/atb-req/SKILL.md 的 description 仍是「待测试」旧文案，与包内 skills/ 文档（「已合入」）不一致 | 已修复（壳与包内 description 均为「已合入」版），复核绿，无需再动 |
| G5 打包文档带单号 | package SC-PACK-01（1 条） | skills/atb-req/ 三份文档更新状态机说明时把规则来源单号 REQ-20261215-003 写进了正文 | 已修复（atb-req 三份文档已无单号），复核绿，无需再动。另：再分析复核发现范围外新违规——REQ-20261216-002 新增的 skills/references/stack-support.md 正文带单号导致同用例仍红，与本单六组根因无关，已另立单 BUG-20261217-003 承接（见 test-cases.md 未覆盖范围 UC-01） |
| G6 筛选档失效 | product-docs SC-01～04（4 条） | REQ-20261215-003 取消「待测试」档后，用例仍点已不存在的 `#filterBar [data-filter="confirming"]`，等待超时 | 已由并行条目 BUG-20261216-008 修复（用例改点 developing 档），复核绿，无需再动 |

原始失败清单（定时任务登记原文，保留作证据；当次运行 cr-mxpt8shl-0cqd · 触发 2026-12-16T07:30:00.000Z · 退出码 1 · 耗时 1151425ms）：

- 失败用例：SC-07 宿主插件技能改壳且清单指向壳目录
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs
- 错误信息：atb-req 壳与包内技能的 description 应一致
+ actual - expected

+ 'Agent Team Board（atb）需求管理技能：用 /req 登记需求、/bug 提 bug、/dev 认领需求或 Bug 并开发上报、/board 打开 Status Board 看板时使用；提及 atb、agent-team-board、REQ-/BUG- 单号、「已计划」「待测试」，或让 AI 分析、AI 开发领取看板任务时也用它。'
- 'Agent Team Board（atb）需求管理技能：用 /req 登记需求、/bug 提 bug、/dev 认领需求或 Bug 并开发上报、/board 打开 Status Board 看板时使用；提及 atb、agent-team-board、REQ-/BUG- 单号、「已计划」「已合入」，或让 AI 分析、AI 开发领取看板任务时也用它。'
- 失败用例：SC-02 子命令迁移提示报错与初始化输出全文没有条目编号
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs
- 错误信息：子命令报错与初始化输出全文不应出现条目编号，命中：
第7行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗
+ actual - expected

+ [
+   '第7行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗'
+ ]
- []
- 失败用例：SC-01 atb --help 正常输出且全文没有条目编号
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：用法全文不应出现条目编号，命中：
第29行 BUG-20261216-004：atb loop resume --reason "核对结论"         
+ actual - expected

+ [
+   '第29行 BUG-20261216-004：atb loop resume --reason "核对结论"         '
+ ]
- []
- 失败用例：SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：atb --help 用法全文不应出现条目编号，命中：
第29行 BUG-20261216-004：atb loop resume --reason "核对结论"         
+ actual - expected

+ [
+   '第29行 BUG-20261216-004：atb loop resume --reason "核对结论"         '
+ ]
- []
- 失败用例：SC-02 说明段落全部消失，命令一条不少，共 110 行
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：用法应共 110 行（原基准 107 行，新增合回、全量测试留痕和复跑三行），实际 111 行

111 !== 110
- 失败用例：SC-07 独立 loop 帮助保留复跑说明且没有条目编号
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：loop 帮助不应出现条目编号：atb loop --help 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗；atb loop help 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗；atb loop 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗
+ actual - expected

+ [
+   'atb loop --help 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗',
+   'atb loop help 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗',
+   'atb loop 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗'
+ ]
- []
- 失败用例：SC-08 loop/run 参数错误保留用法且没有条目编号
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：参数错误用法不应出现条目编号：atb loop bogus 第8行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗；atb run 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗；atb run receipt 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗；atb run bogus demo 第8行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗
+ actual - expected

+ [
+   'atb loop bogus 第8行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗',
+   'atb run 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗',
+   'atb run receipt 第6行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗',
+   'atb run bogus demo 第8行 BUG-20261216-004：atb loop resume --reason "核对结论"  人工核对失败遗'
+ ]
- []
- 失败用例：SC-BUG-20261209-003-02 命令模块下发serve仍为beta模式
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs
- 错误信息：缺省档守护进程 ATB_PORT 应为 beta 缺省 7777（守护进程环境带发起进程的 ATB_PORT=8888、ATB_MODE=beta、ATB_SERVICE_LOG=/tmp/agent-team-board.log 等变量，环境原文见当次运行记录）

'8888' !== '7777'
- 失败用例：SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/config/package.test.mjs
- 错误信息：预期 2：打包 skills 文档不应出现完整单号，命中 3 个文件（skills/atb-req/SKILL.md 三处、batch.md 一处、closeout.md 两处 REQ-20261215-003，行文原文见当次运行记录）
- 失败用例：SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs
- 错误信息：审核失败提示用例所在文件应整体通过（退出码 1、signal null）：Error: Cannot find module '/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs'
- 失败用例：SC-01 根目录文档与 SKILL 文档新增进产品文档变更
- 失败用例：SC-02 根目录文档修改与 SKILL 文档删除同进产品文档变更
- 失败用例：SC-03 分类边界：既有归属不变且子目录文档不进产品文档
- 失败用例：SC-04 无产品文档提交时摘要行显示无变更
- 所在测试文件（以上四条同）：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs
- 错误信息（四条同形）：locator.click: Timeout 30000ms exceeded. waiting for locator('#filterBar [data-filter="confirming"]')
- 结果摘要：npm test 失败（保留 14 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符）；分支覆盖率 45.39%（较基准 47.97% 下降 2.58%，告警）、行覆盖率 37.98%（暂无比较基准）；用例耗时告警 715 条超上限（清单见当次运行记录，与本单修复无直接关系）

引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。根因归因见 design.md——六组失败分别由不同历史单的改动引入或暴露，其中可归档的引入点：G1 由 BUG-20261216-004 新增 resume 示例行引入；G3 由 REQ-20261215-004 删除目标文件引入；G6 由 REQ-20261215-003 取消「待测试」档引入（该组已由 BUG-20261216-008 修复）。

## 复现步骤

环境与版本：agent-team-board 仓库 dev 分支。定时测试触发时（2026-12-16T07:30 UTC）的 dev 含 REQ-20261215-003 / REQ-20261215-004 / REQ-20261215-005 / BUG-20261216-004 等合入；首 refining 轮复核在领取工作区（基于 e12f60aa8）进行，2026-12-17 再分析复核在同一工作区（已并入当时 dev 快照 + 本单修订 + 冲突收敛）进行。本机 8888 端口有 beta 模式看板服务在跑时，由它派生的终端进程环境带 `ATB_PORT=8888`、`ATB_MODE=beta`、`ATB_SERVICE_LOG=/tmp/agent-team-board.log`（G2 组的触发条件；其余组的失败与环境无关）。

1. 准备：进入仓库根，确认 dev 分支（分析复核用领取工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-015`，先 `npm install` 准备依赖）。
2. 从真实入口执行操作（逐文件复跑，命令与 2026-12-17 再分析复核结果）：
   - G1 已修复（6 条）：`node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`（8/8 绿）与 `node --test scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs`（2/2 绿）——BUG-20261216-012 已在 dev 去掉两处示例行单号后缀并同步行数基准 111；在未含该修复的旧 dev 快照上仍可复现原文所记红灯。
   - G2 工作区已修订（1 条）：`ATB_PORT=8888 ATB_MODE=beta ATB_SERVICE_LOG=/tmp/agent-team-board.log node --test scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` 在本单工作区 4/4 绿（装配已剔除三个 ATB 变量），`env -u ATB_PORT -u ATB_MODE -u ATB_SERVICE_LOG` 干净环境对照同样 4/4 绿；当前 dev（未合入本单修订）在污染环境下仍可复现 SC-BUG-20261209-003-02 红（'8888' !== '7777'）。
   - G3 工作区已淘汰（1 条）：`node --test scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 在本单工作区 1/1 绿（失效 SC-1 已删除）；当前 dev（未合入本单修订）仍报 Cannot find module …/build-review-approve-busy-bug-20261207-008.test.mjs。
   - G4/G5/G6 已修复：`node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs`（7/7 绿）、`node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`（4/4 绿）；`node --test scripts/tests/config/package.test.mjs` 为 8/9——唯一红的 SC-PACK-01 预期 2 命中范围外新文件 stack-support.md（REQ-20261216-002 引入，另立单 BUG-20261217-003），本单范围（atb-req 三份文档）断言复核无单号。
3. 记录出现问题的位置及结果：失败断言与所在文件/方法见上表与 test-cases.md 用例清单。
4. 2026-12-17 开发轮（run-20261217-1152）后，G2/G3 修订已随本单合回 dev 落地：上两条所记「当前 dev 仍可复现」的红灯形态随之消除，落地后 dev 上复跑预期与再分析复核的工作区结果一致（本单关联用例全绿；package 8/9 的唯一红为范围外 stack-support.md，见 UC-01）。

## 预期行为

修复完成后按下列逐项验收（编号清单供流程核验与引用；各项的可执行用例与登记情况见 test-cases.md）：

- EXPECT-01 atb 用法与错误输出全文不出现条目编号
- EXPECT-02 用法行数基准随命令增删同步修订
- EXPECT-03 宿主插件技能壳与包内技能 description 一致
- EXPECT-04 serve 缺省档判定不受发起进程 ATB 环境污染
- EXPECT-05 耗时门禁随被测行为下线同步
- EXPECT-06 打包 skills 文档全文无单号
- EXPECT-07 检视报告产品文档用例使用现行筛选档

各项详细说明与验收判定：

### EXPECT-01 atb 用法与错误输出全文不出现条目编号

用户从任何 CLI 入口看到的用法与诊断文本都不携带看板条目编号。前置：仓库 dev 构建正常。判定：`atb --help`、`atb help`、`atb -h`、`atb loop --help|help|（无参）`、loop/run 参数错误输出、子命令迁移提示报错与初始化输出的标准输出与标准错误全文，均匹配不到 `REQ-/BUG-` 完整编号（`REQ|BUG` + 8 位日期 + 3 位序号）。修复口径：scripts/atb.mjs 主用法文本与 BATCH_USAGE 两处 `atb loop resume` 示例行的「（幂等；BUG-20261216-004）」后缀去除（单号出处留由提交说明与条目文档承载，不进用户可见文本）。落地情况：已由并行单 BUG-20261216-012 在 dev 合入（本单上一轮开发的同目标修复因合回冲突未落地，退回后按 dev 版本收敛，无需重复改动）。验收用例：help-no-item-ids 的 SC-01/SC-05/SC-07/SC-08 与 cli-copy-no-item-ids 的 SC-02 复核全部转绿。

### EXPECT-02 用法行数基准随命令增删同步修订

帮助文本的结构性断言跟住真实命令集合：命令合法增删后，对应行数基准同步更新，而不是削足适履地删行凑数。判定：`atb --help` 输出共 111 行（旧基准 107 行 + 合回/全量测试留痕/复跑三行 + BUG-20261216-004 新增的 `atb loop resume` 一行），第一行标题、第三行「用法：」、无连续空行、以最后一条命令行结尾。落地情况：基准 110 → 111 已由并行单 BUG-20261216-012 在 dev 合入；本单上一轮分析的同目的修订与其冲突（合回失败的直接原因），再分析取 dev 版本收敛，本单工作区该文件现与 dev 逐字一致。

### EXPECT-03 宿主插件技能壳与包内技能 description 一致

壳 plugin/skills/<name>/SKILL.md 的 frontmatter description 与包内 skills/<name>/SKILL.md 逐字一致（当前 atb-req / atb-refine / atb-dev 三个技能均一致，文案为「已合入」版本）。判定：skills-runtime-prompts SC-07 全绿。分析复核已绿，无需开发改动；本预期留作回归验收项。

### EXPECT-04 serve 缺省档判定不受发起进程 ATB 环境污染

测试进程的发起环境残留 `ATB_PORT` / `ATB_MODE` / `ATB_SERVICE_LOG` 时（本机在跑看板服务派生定时测试的真实形态），serve 命令模块用例对「缺省档 7777」的判定不受污染。判定：`ATB_PORT=8888 ATB_MODE=beta ATB_SERVICE_LOG=/tmp/agent-team-board.log node --test scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs` 全绿（干净环境对照同样全绿，生产语义不变）。此预期由分析阶段修订该文件的测试装配（世界环境显式剔除这三个 ATB 变量）落地，不需要开发改业务；被测生产逻辑（serve 端口解析优先级）不变。落地情况：修订已落在本单工作区，当前 dev 尚未合入（污染环境下 dev 仍红），随本单下一轮开发合回 dev 落地。

### EXPECT-05 耗时门禁随被测行为下线同步

门禁用例引用的目标必须真实存在；目标行为随模块下线取消时，门禁按规格淘汰而非报加载错误。判定：timer-real-wait-gate 文件中不再存在指向已删除文件的用例，文件内剩余门禁（SC-2 批量提交徽标）照常全绿，全量测试不再出现 Cannot find module 形态的失败。此预期由分析阶段淘汰 SC-1 落地（依据见 design.md「根因分析」），不需要开发改业务。落地情况：淘汰已落在本单工作区，当前 dev 尚未合入（dev 上该文件仍报 Cannot find module），随本单下一轮开发合回 dev 落地。

### EXPECT-06 打包 skills 文档全文无单号

npm 发布包内 skills/ 三份文档（atb-req 的 SKILL.md、batch.md、closeout.md）正文不出现完整条目编号，打包扫描用例（package SC-PACK-01）全绿。首 refining 轮复核已绿（文档已去单号），留作回归验收项。范围说明：2026-12-17 再分析复核时，同用例因 REQ-20261216-002 新增的 skills/references/stack-support.md（正文带单号）仍红——属范围外新违规，已另立单 BUG-20261217-003 承接，不在本单验收口径内（详见 test-cases.md 未覆盖范围 UC-01）。

### EXPECT-07 检视报告产品文档用例使用现行筛选档

「产品文档变更」检视用例在现行六档筛选（submitted/accepted/planned/developing/merged/done，无「待测试」档）下可运行并全绿，不再等待已删除的 confirming 档控件。分析复核已绿（由 BUG-20261216-008 修复），留作回归验收项。

### 界面设计（涉及界面时）

#### 界面展示

不涉及界面改动：六组失败里只有 G6 涉及界面元素（筛选档），但其修复（用例改点 developing 档）已由并行条目 BUG-20261216-008 完成，且界面本身在 REQ-20261215-003 已合入内容中改定；本单其余各组均为命令行文本、技能文档与测试装配，不改动任何界面。
