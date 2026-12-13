# 设计 — BUG-20261213-007 全量测试回归：SC-REQ-TABSROW-05 任务批量抽屉头部断言失败（.drawer-head 已退场）

> 由 Agent 在分析阶段（refine）完成：本单是护栏用例修订单，业务实现不需改动。人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261212-002（任务模块布局按照需求、发布模块的布局优化）。
- 来源核验：`atb list` 确认 REQ-20261212-002 真实存在（req，2026-12-12 创建；2026-12-13 人工接受 → 完善收口核验通过自动转计划 → 实施上报，代码已合入 dev）。
- 引入机制：该单实施提交 253db69d（feat，`scripts/web/app.js` 的 f_renderBatchDrawer 改造 + `scripts/web/style.css`）把任务模块批量抽屉改为「左缘竖向导航 nav.batch-rail + 右侧内容」，按其已确认规格 SPEC-01「原面板顶部的头部行 .drawer-head（横排页签 + 会话链接）不再渲染」移除旧头部行，并连同其专属样式规则（`.batch-drawer .drawer-head { padding: 12px 18px 0 }`，BUG-20260909-014 引入）一并删除。REQ-20261107-002 的护栏用例 SC-REQ-TABSROW-05 断言的正是该头部行——结构被合法取消后断言等不到元素。合回提交 5f727854 之后全量测试暴露冲突（合回前 14bb8d2b 全量该用例通过，ok 1250）。

## 根因分析

- 失败链（上下文调用链，步骤四）：定时全量测试 → `scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` SC-REQ-TABSROW-05 预期 2 `expect('#batchDrawer .drawer-head').toBeVisible()` → 当前实现下该选择器永不出现（f_renderBatchDrawer 的模板已无 .drawer-head，左缘 nav.batch-rail 接替，同文件源码注释点名「原顶部头部行 .drawer-head ……退场」）→ Playwright 自动等待超时，`Error: element(s) not found`，用例红。
- 结构链：旧头部行 = `.drawer-head`（横排 `.batch-modes` 页签 + `.ws-entry` 会话链接）；新结构 = `nav.batch-rail`（沿用 `tabs batch-modes` 类名、入口 `.tab` 类名与 `data-bmode` 属性，保住既有契约选择器）+ 内容区顶部 `.batch-tools` 工具行（`.ws-entry` 随迁）。旧头部行专属样式（12px 内边距、flex 横排）随结构一并删除——旧断言的三个对象（可见 / 12px / 无 .drawer-tabs 混入）前两个已无对应物。
- 影响通道排查（步骤一 / 步骤四）：全测试目录检索 `drawer-head`——其余断言全部位于条目详情抽屉 `#drawer`（结构未变：detail-copy-icon-req-20261124-003、req-row-actions、clipboard-facade-req-20261208-005、req-selectors.drawerHeadTitle），或 REQ-20261212-002 自己的退场断言（count 0，与实现一致）。断言「`#batchDrawer .drawer-head` 可见」的只有 TABSROW-05 一条；受影响用例集合 = { SC-REQ-TABSROW-05 }。
- 业务源码侧遗留：style.css 约 L887-888 处 REQ-20261107-002 的作用域注释仍写「任务面板头部（.batch-drawer .drawer-head）不受影响」，该消费者已退场，注释陈旧（纯注释、无行为影响）。属业务源码，本单不改，见「风险与边界」。

## 裁决：修订 REQ-20261107-002 的 TABSROW-05（等价断言迁移到新结构），不调整 REQ-20261212-002 的实现

两个方向对照：

- **方向 A（采纳）——修订 TABSROW-05**。理由：
  1. **规格优先**：REQ-20261212-002 的 SPEC-01 是已确认规格——2026-12-13 11:30 人工接受，完善收口核验通过（run run-20261213-195604-cae6）自动转计划，实现按其合入 dev（253db69d）并已上报。方向 B 直接违反该规格明文（「原头部行不再渲染」），等于回退一次已接受、已实施的布局需求，还与需求模块（左缘档位栏）、发布模块（左缘导航）统一的形态方向相悖。
  2. **护栏意图可等价迁移**：TABSROW-05 的本意是「REQ-20261107-002 的 #drawer 作用域样式改动不外溢其他共用 .drawer-head 样式的模块」，任务面板头部只是当时的「金丝雀」消费者。该消费者退场后，护栏意图（样式隔离）仍成立且可迁移到新壳：接替结构 nav.batch-rail 在位（任务模块仍正常渲染，护栏不是空转）+ `#batchDrawer` 无 `.drawer-tabs` 混入 + 头部行退场断言（防旧结构回潮）。至于「12px 内边距不受影响」断言——它的对应物（`.batch-drawer .drawer-head` 专属规则）已随结构合法删除，无从保留，也不应保留。
  3. **修订成本低、无行为风险**：只动一条用例的断言与注释，不动任何业务源码；用例编号、文件与方法名保持不变。
- **方向 B（否决）——调整 REQ-20261212-002 的实现保留等价头部结构**：违反已确认 SPEC-01，且会让任务模块成为三个高频模块中唯一保留顶排页签的异类；否决。

修订口径（跨条目改动的边界）：

- 只修订 `scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` 的 SC-REQ-TABSROW-05：断言迁移 + 场景注释更新；用例编号、文件、方法名（test_SC_REQ_TABSROW_05_通用头部样式作用域隔离）不变——保住 REQ-20261107-002 条目文档 code-ref 引用可解析。
- 不修改 REQ-20261107-002 的条目文档目录（已完成条目）——修订说明由本单 README / design / test-cases.md 承载。
- 不修改任何业务源码。

## 方案

修订前后断言对照（等价性说明）：

| # | 修订前（旧头部结构） | 修订后（新结构等价断言） | 等价性 |
| --- | --- | --- | --- |
| 预期 1 | #drawer .card-top .drawer-tabs padding 0、无底边线、flex-grow 1 | 不变 | 作用域正断言保留 |
| 预期 2 | #batchDrawer .drawer-head 可见 | nav.batch-rail 可见 + 五入口 data-bmode 齐备（refine/develop/summary/translate/cron） | 「另一消费者正常渲染」前提的等价物：接替结构在位，隔离检查不空转 |
| 预期 3 | .drawer-head paddingTop === 12px（专属规则未被作用域改动波及） | #batchDrawer .drawer-head count 0（SPEC-01 退场断言） | 专属规则已随结构删除，断言对象改为「旧结构不再出现」，防回潮 |
| 预期 4 | batchHead 内 .drawer-tabs count 0 | #batchDrawer 内 .drawer-tabs count 0（范围从旧头部行扩到整个任务面板） | 隔离意图等价保留且更严（页签行不外溢任务模块） |

执行证据（2026-12-13，本单工作区）：

- 修订前：整文件 7 例 1 败，失败点即预期 2（element(s) not found）——与定时全量日志 fulltest-2026-12-13T13-01-39-569Z.log（not ok 1266）一致。
- 修订后：整文件 7/7 通过；护栏文件 tasks-rail-layout-req-20261212-002.test.mjs 5/5 通过。
- lint：修订文件与全仓 `eslint --max-warnings 0` 均 0 错误 0 警告。

**开源选型（REQ-20260909-015）**：本单只修订测试断言，不引入任何新依赖，无开源选型（不涉及库引入，无需 licenses.md）。

## 实施记录（复工开发轮，2026-12-13）

- 复工核对：分析轮的 TABSROW-05 修订已在停放工作区（`scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` 唯一改动，未提交）；用例编号、文件与方法名不变，断言为「#drawer 作用域样式保留 + nav.batch-rail 五入口在位 + .drawer-head 退场 count 0 + #batchDrawer 无 .drawer-tabs 混入」四条，与上文修订对照表一致；无业务源码改动，工作区无其他改动。
- 验证（本单工作区实测，run-20261213-1015）：`npm run lint`（全仓 `eslint . --max-warnings 0`）0 错误 0 警告；`node --test scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` 整文件 7/7 通过；`node --test scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs` 5/5 通过。
- 无新增用例（仅修订既有 1 条，统计不变），test-cases.md 无需补登记；未触碰任何 lint 规则与配置。

## 风险与边界

- 退场断言（.drawer-head count 0）与 REQ-20261212-002 自己的 SC-TASK-RAIL-01 预期 3 同形：有意保留——两单护栏视角不同（TABSROW-05 在「#drawer 作用域样式」语境防旧头部结构回潮，RAIL-01 防新结构缺失），不构成冲突。
- style.css 约 L887-888 的陈旧注释（仍点名任务面板头部不受影响）：无行为影响；属业务源码，本单（分析阶段）不改，建议随下次触碰该段样式的条目顺带更新；是否另立单由人工决定（已登记 test-cases.md 未覆盖范围 UC-01）。
- REQ-20261107-002 条目文档未随本单更新，其 test-cases.md 中 TABSROW-05 的旧文字描述与本单修订后的实际断言存在历史差异——由本单 README / test-cases 承载修订说明（边界见上文「修订口径」）。
- 未覆盖范围：见 test-cases.md「未覆盖范围」。
