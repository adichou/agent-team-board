# 测试报告 — BUG-20261204-001 全量用例报错修复

- 时间：2026-12-05（第三轮上报被用例保护检查拦下、人工批准放行后，同日第四轮复工复核并重新上报）
- 执行者：第三轮 zcode-dev-1205-11；第四轮复工复核 zcode-dev-1205-12
- 测试框架：node（npm test = 全仓 eslint + `node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"`；覆盖率只作报告参考，不设门槛）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-001（分支 atb/BUG-20261204-001）
- 实施轮次：第一轮（2026-12-04，blocked 交回，约 205 例转绿）→ 第二轮（2026-12-05 凌晨，21 个文件改写后运行被释放为残留预留，改动以未提交形态留在停放工作区）→ 第三轮（现场收编 + 合并最新 dev + 剩余失败逐例三分处置）→ 第四轮（复工复核并重新上报，见下节）。三轮明细见 design.md「修复进展补录」。

## 复工复核（第四轮，2026-12-05，run-20261205-775）

背景：第三轮上报被用例保护检查拦下（152 例标记），人工已批准本条按已确认规格改写/淘汰过时用例；现场收编为停放提交（8f49b22e）。本轮重新认领，合并最新 dev 成功（合并提交 a0423aa8，dev 5fe31b0b，增量仅两条新立 Bug 的登记文档），认领基线按认领时刻工作区状态留存，工作树干净。

按复工口径做代表性验证（不重跑约 10 分钟全量，统计对比沿用第三轮数字）：

- 抽查改写文件复跑（均在本工作区，`node --test` 退出码 0 为过）：
  - `node --test scripts/tests/ui/tasks/tasks.test.mjs` → 0（22/22 绿）
  - `node --test scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` → 0（31/31 绿）
  - `node --test scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs scripts/tests/ui/site/disabled-controls.test.mjs scripts/tests/config/package.test.mjs scripts/tests/ui/tasks/dispatch-timeout.test.mjs` → 0（合计 14/14 绿）
- `npm run lint` → 退出码 0（eslint . --max-warnings 0 无输出）。
- 归属复核：原写在 BUG-20261203-009 名下的 3 例在最新 dev 上仍红，且发现单号归属笔误，更正见下节。

### 归属更正：讨论菜单 3 例归属 BUG-20261204-009（第三轮误写为 BUG-20261203-009）

第三轮报告与用例文档把 SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48 的外部归属写成「BUG-20261203-009（submitted，未实施）」，本轮复核确认这是单号笔误（日期段写错），证据如下：

- BUG-20261203-009 实为「代码检视报告摘要『测试用例变更』行只显示文件数，容易被读成用例数」（atb show 核验：状态 done，2026-12-03 人工确认完成），与文档右键讨论菜单无关，其修复不涉及 docContextAvailable。
- 这 3 例的专属缺陷单是 **BUG-20261204-009**「文档右键的讨论菜单无法打开（右键报错，讨论引用复制不可用）」：其 README 逐字点名「worktree-drawer-req-20261125-005.test.mjs SC-48 与 requirements-detail.test.mjs SC-REQ-DETAIL-09、SC-REQ-DETAIL-15 三条已登记用例失败」，现象与根因（REQ-20261201-005 提交 3d417870 删除 actions/app.mjs 的 docContextAvailable 后 app.js 右键处理残留调用）与本条 design 补录的定位一致；atb show 核验状态 planned（待实施）。本条 design.md「修复进展补录」第 7 点 C05 对照表写的「BUG-20261204-009 3 例」即此单——第 5 点与 test-cases/test-report 沿用了笔误后的「20261203-009」。
- BUG-20261203-010「全量测试失败：发布、条目详情、设置和任务共 19 条用例」（in-progress，在修）只是包含这 3 例的登记汇总单；条目详情组的缺陷已拆出专属单（讨论菜单 → BUG-20261204-009、上架目标 → BUG-20261204-010、抽屉草稿/滚动 → BUG-20261205-002 / BUG-20261205-003），归属以专属单为准。
- 在含最新 dev 全部提交的工作区实测 3 例仍红：requirements-detail.test.mjs 18 例中 SC-REQ-DETAIL-09（右键菜单项点击 30s 超时）与 SC-REQ-DETAIL-15（讨论项 toHaveCount 期望 1 实际 0）失败、其余 16 例绿；worktree-drawer SC-48 同因超时失败。待 BUG-20261204-009 修复产品（恢复 docContextAvailable 判定）合入 dev 后自然转绿。

本节更正后的归属即为本报告最终口径；统计对比数字不变（11 例外部归属失败的总数不变，只是其中 3 例的单号更正）。

## 分析轮复核登记（第五轮，2026-12-05，run-20261205-034951-0e80，refine-5）

背景：第三轮上报被拦的机制根因已查明——hold 复工重认领走「非干净周期沿用旧基线」分支，停放改写永远会被用例保护检查拦下。人工已批准本条按已确认规格改写/淘汰过时用例，交回分析轮复核并正式登记这些改写。本节由分析轮（refine-5）在停放工作区（HEAD 38df7620，dev 已并入至 5fe31b0b）完成，只复核与登记，未改动任何改写用例的断言。

复核结论：改写与登记一致、断言全部针对当前已确认行为、无空洞断言；C03～C07 复核全部通过；验收口径成立——两次全量复跑中，11 例点名外部归属失败逐次复现且不多不少，其余用例除 1～2 例与本条无关的负载偶发（见下）外全部通过。

- **文档一致性抽查（6 个改写文件，覆盖三轮改写）**：
  - scripts/tests/lib/mock-agent.mjs：MODULE_COPIES 已补 task-settings.mjs、core-base.mjs，与「夹具修复」记录一致；
  - scripts/tests/config/package.test.mjs：正则允许 `node --test` 与带引号通配之间出现 Node 标志位（跟随 REQ-20261203-003），「通配必须带引号」守护意图保留，测试回调具名；
  - scripts/tests/ui/tasks/tasks.test.mjs：22 例全场景改写属实（22 个具名 test）；SC-TASK-04 断言 #devStart 文案「开始」（012 面板口径），剪贴板回读、运行面板不随搜索重建等独立事实断言均在；
  - scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs：领取改 `refine next` 直领，用例内嵌真实 ESLint（Linter + 项目 createConfig）校验，非桩判定；
  - scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs：f_prepareRound 去掉 `refine create`，注释注明 012「直接领取即开新一轮」；
  - scripts/tests/ui/site/disabled-controls.test.mjs：SC-SITE-08 改由 loop 运行记录推导「已结束一轮」（dev reported / 分析 done，均无 batchId），title 原因与禁用态视觉断言逐字保留。
- **C03 复核（含一处转绿归因更正）**：006 登记用例函数 testStopsMergeWithUncommittedBusinessFile 与 scripts/lib/worktree.mjs 相对 dev 零改动（git diff 0 行），本条未恢复 a611646b 撤回的代码。此前「006 未复工、触发条件随 BUG-20261203-004 修复消失」的归因不准：dev 实际已含 006 自己的修正版合回闸门提交 6cb80904（2026-12-04 20:44，006 仍 in-progress），转绿应归因于修正版闸门回到 dev；「非本条所为、用例未改」的结论不变。
- **C04 复核**：litenvi-node 平级仓无本条改动（守卫失败根因是本仓 mock 夹具 MODULE_COPIES 缺口，补齐后无需动依赖仓）。
- **C05 复核**：16 例未定位三分账实相符：5 转绿 + 2 另立（BUG-20261205-002/003）+ 9 归属（009×3、010×6）。
- **C07 复扫**：相对 dev 变更 55 个文件（54 改 + 1 新增本报告文件），新增行无 .skip/.todo/.only（grep 计数 0）；无用例文件删除；eslint 与 package.json 零改动；删除断言行净减与批次时代淘汰（012）对应，抽查改写处独立业务事实断言均在。
- **归属看板核验**：BUG-20261204-009（planned）README 逐字点名 SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48；BUG-20261204-010（planned）6 例；BUG-20261205-002、BUG-20261205-003（均 submitted）——与「最终剩余失败清单」逐条一致。
- **`npm run lint`**：退出码 0（eslint . --max-warnings 0 无输出）。
- **抽样复跑**（工作区，`node --test` 退出码 0）：tasks.test.mjs + refine-verification 53/53 绿；第三轮处置 6 文件（analysis-test-result、disabled-controls、package、dispatch-timeout、dev-changes-tips、wt-ui-demo-embed-routes）26/26 绿。
- **全量复跑两次实测**（工作区 HEAD 38df7620，`npm test`）：
  - 第一次：`# tests 1576 / # pass 1563 / # fail 13`，退出码 1——13 例中 11 例与「最终剩余失败清单」逐条一致（009×3、010×6、002/003 各 1）；另 2 例为与本条无关的负载偶发（见下）。
  - 第二次：`# tests 1576 / # pass 1564 / # fail 12`，退出码 1——11 例点名失败逐次复现，负载偶发只剩 1 例（SC-REQ-TABSROW-05；第一次的另一例 8.8 本次已过）。
- **负载偶发说明（非本条缺陷，未改动、未登记新用例）**：
  - SC-REQ-TABSROW-05「通用头部样式作用域隔离」（scripts/tests/ui/requirements/drawer-tabs-row.test.mjs）：两次全量复跑均红，失败形态是全量负载下的 computed style 读取竞态（期望 padding '12px'、实际读到空串）；该文件相对 dev 零改动，单独复跑两次均 7/7 全绿、退出码 0，开发轮交付全量（fail 11）中该例也是绿的。属全量并发负载下的间歇性用例敏感，不是本条引入的回归，是否另立条目由人工决定。
  - 「8.8 AI 测试分区文案中英文同步」（scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs）：仅第一次复跑红（时长轮询未及刷新、信息格显示「—」），该文件相对 dev 零改动，单独复跑随 SC-REQ-TABSROW-05 一起 15/15 全绿，第二次全量中已过。同为负载间歇。

## 修复前后统计对比（原始数字，不虚构）

| 时点 | 基线 | 用例数 | 通过 | 失败 | 退出码 |
| --- | --- | --- | --- | --- | --- |
| 修复前（2026-12-04，dev HEAD 5180a6e9，README「现象」实测） | 基线 | 1363 | 1094 | 269 | 1 |
| 本轮合并最新 dev 后首次全量（dev 新增 63 提交后再测） | 中间实测 | 1576 | 1554 | 22 | 1 |
| 本轮处置后最终全量（npm test，工作区最终改动态） | 交付实测 | 1576 | 1565 | 11 | 1 |

说明：最终 `# fail 11` 全部为已逐条点名的外部归属失败（见下文清单），本单范围内六类历史失败全部转绿；退出码 1 由这 11 例外部失败决定，符合 README 验收标准 1「fail 仅剩已逐条点名的外部归属失败，且每个都注明归属条目与依赖原因」的口径。

中间实测的 22 条失败与本轮处置（逐条可核）：

1. analysis-test-result SC-01～04（4 例）——去掉 `refine create` 装配（REQ-20261201-012：直接领取即开新一轮）→ 复跑 4/4 绿。
2. retire-dep-blocked SC-09——预期 3 改按 loop 最旧优先串行契约观察 → 复跑该文件 2/2 绿。
3. worker-spec-refresh SC-WS-01——存量历史记录补 batchId（批次时代真实形态）→ 复跑该文件 3/3 绿。
4. tasks SC-TASK-04——按钮文案断言「启动」→「开始」（012 面板口径）→ 复跑该例绿。
5. dev-changes-tips SC-BUG-005-06——预期 3 按 BUG-20261202-033 已确认规格修订（摘要区不再提供生成按钮，重新生成统一走基本信息按钮）→ 复跑该例绿。
6. wt-ui-demo-embed-routes SC-WTDEMO-05/06——夹具按 BUG-20261203-004 收紧契约补造主仓登记目录，业务断言逐字未动 → 复跑该文件 3/3 绿。
7. dispatch-timeout SC-DISPATCH-20——预期 3 按 REQ-20261124-004 已确认的「收尾即补派」契约修订 → 复跑该文件 1/1 绿。
8. SC-DISPATCH-17——定位为产品缺陷（f_refreshCronTasks 首轮观察必重建抽屉、清掉未保存草稿）→ 另立 **BUG-20261205-002**，用例保持红灯并点名归属。
9. SC-CASES-TAB-06——定位为产品缺陷（摘要区异步装载后滚动位置无二次回填，923 被钳到 253）→ 另立 **BUG-20261205-003**，用例保持红灯并点名归属。
10. 其余 9 例（SC-REQ-DETAIL-09/15、SC-48、SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02）——归属 BUG-20261204-009（3 例；第三轮此处误写为 20261203-009，更正见「复工复核」节）与 BUG-20261204-010（6 例），均为登记在案的产品缺陷（docContextAvailable 被删、release 域调用残留），本条不改产品代码、不改用例。

定点复验命令与退出码（全部在工作区执行，node --test 退出码 0 为过）：

- `node --test scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs` → 0（4 例绿）
- `node --test scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs` → 0（2 例绿）
- `node --test scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs` → 0（3 例绿）
- `node --test --test-name-pattern=SC-BUG-005-06 scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs` → 0
- `node --test scripts/tests/ui/requirements/wt-ui-demo-embed-routes-bug-20261126-007.test.mjs` → 0（3 例绿）
- `node --test scripts/tests/ui/tasks/dispatch-timeout.test.mjs` → 0
- `node --test scripts/tests/ui/site/disabled-controls.test.mjs`（SC-SITE-08 随第二轮后改写，第三轮全量中转绿）

## 最终剩余失败清单（11 例，全部已点名归属）

| 用例 | 归属条目 | 依赖原因 |
| --- | --- | --- |
| SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48 | BUG-20261204-009（planned，待实施；第三轮误写为 BUG-20261203-009，更正见「复工复核」节） | 产品缺陷：docContextAvailable 被删（REQ-20261201-005 引入），文档右键讨论菜单不可用；第四轮复工在含最新 dev 的工作区复测仍红，用例断言正确，待 009 修复产品合入 dev 后转绿 |
| SC-SETTING-04、SC-SETTING-05、SC-SETTING-17、SC-SETTING-18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02 | BUG-20261204-010（planned，本轮在修） | 产品缺陷：release 域 action 被删后 settings 残留调用（REQ-20261201-005 引入），上架目标读取与保存不可用；待 010 修复产品后转绿 |
| SC-DISPATCH-17 | BUG-20261205-002（本条开发轮另立，submitted 待人工接受） | 产品缺陷：派发面板打开后首轮轮询整抽屉重建，未保存草稿被清空 |
| SC-CASES-TAB-06 | BUG-20261205-003（本条开发轮另立，submitted 待人工接受） | 产品缺陷：条目详情抽屉重建后滚动位置未恢复到原位 |

原归属 BUG-20261203-006 的 1 例（worktree-lifecycle「整理后仍有未提交业务文件时停止合回」）在合并最新 dev 后已转绿（中间实测 ok 178），不再列为外部失败；本条未改该用例、未恢复 a611646b 撤回的闸门代码（C03 对照通过）。

## 过程合规自检（对应 C06 / C07）

- 六类历史失败处置记录齐全：批次命令残留、旧建轮界面、litenvi-node 接口（实为夹具 MODULE_COPIES 缺口）、守护正则、批次种子/装配类——改写与淘汰登记见 test-cases.md「用例影响」回填区，每处注明文件与规格依据（REQ-20261201-012 为主源单）。
- 最终 diff（相对 dev，58 个文件）扫描：无 `.skip` / `.todo` / `only` 标记（新增行 grep 计数 0）；无用例整文件删除（删除面仅两条新立 Bug 的登记文档目录，属 report 时 dev 同步差，report 合并即带回）；无断言弱化（改写处均为「跟随已确认规格修订观测点」，独立业务事实断言逐条保留）；无 lint 规则、配置、忽略项与扫描范围改动（package.json、eslint 配置文件零改动）。
- 产品代码改动仅 3 处，均为 REQ-20261201-012 迁移回归修复：refine-store.mjs 3 个函数（第一轮）+ batch.mjs i_resumeAfterConfirm（第二轮），不涉及其它生产文件。
- 未改依赖仓：/Users/adichou/Documents/src/litenvi-node 无本条产生的改动（C04）。

## 未覆盖范围

- 归属 BUG-20261204-009（3 例，planned 待实施）/ BUG-20261204-010（6 例，planned 在修）/ BUG-20261205-002（1 例，submitted）/ BUG-20261205-003（1 例，submitted）的产品缺陷修复与转绿验证，分别待各条目实施；第四轮复工复核确认这 11 例在最新 dev 上维持红灯、归属与依赖原因如上表。
- 覆盖率数字未在本报告自报；以 `npm run test:coverage` 内置报告与「代码检视」页实测为准（仅作报告，不设门槛）。
