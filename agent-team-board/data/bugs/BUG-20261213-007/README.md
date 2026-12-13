# BUG-20261213-007 全量测试回归：SC-REQ-TABSROW-05 任务批量抽屉头部断言失败（.drawer-head 已退场）

- 引入来源：REQ-20261212-002（任务模块布局按照需求、发布模块的布局优化——批量抽屉改左缘竖向导航 nav.batch-rail，原顶部头部行 .drawer-head 及其 12px 专属内边距规则随已确认规格 SPEC-01 一并退场；既有护栏用例 SC-REQ-TABSROW-05 仍在断言旧头部结构，合回后稳定失败）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-13T13:06:15.623Z

## 问题现象

**一句话结论**：看板功能没有坏。REQ-20261212-002 按已确认规格把任务模块批量抽屉的顶部头部行换成了左缘竖向导航，而 REQ-20261107-002 的一条既有护栏用例还在断言旧头部行「可见且内边距 12px」——旧结构已经不存在，断言等不到元素就失败，每轮全量测试稳定红一条。

事实链（均已核实）：

- 合回提交：dev 提交 5f727854（合回 REQ-20261212-002 与 REQ-20261212-003）之后，全量测试出现回归：`scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` 的 SC-REQ-TABSROW-05 稳定失败（7 例 1 败）。
- 合回前对照：提交 14bb8d2b 的全量日志中该用例通过（fulltest-2026-12-13T06-17-07-380Z.log ok 1250）。
- 失败点：SC-REQ-TABSROW-05 预期 2——`expect(#batchDrawer .drawer-head).toBeVisible()` 等不到元素（Error: element(s) not found）。旧断言共三点：头部行可见、paddingTop 12px、头部行内无 .drawer-tabs 混入；对应的实现与专属样式规则（`.batch-drawer .drawer-head { padding: 12px 18px 0 }`，BUG-20260909-014 引入）已随 REQ-20261212-002 一并退场（实施提交 253db69d）。
- 日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-13T13-01-39-569Z.log`（not ok 1266，TABSROW-05 段）；归属处置见 fulltest-2026-12-13T13-50-04-582Z-disposition.md 第 3 条。
- 影响面：全测试目录排查，断言 `#batchDrawer .drawer-head` 可见性的只有这一条用例；其余 .drawer-head 断言均属条目详情抽屉（#drawer，结构未变），不受影响。

## 复现步骤

1. 准备环境：dev 提交 5f727854 或其后任一提交的工作区（含本单工作区），`npm install` 准备依赖。
2. 从真实入口单独复跑该测试文件：

   ```
   node --test scripts/tests/ui/requirements/drawer-tabs-row.test.mjs
   ```

3. 记录结果：7 例 1 败，失败用例 SC-REQ-TABSROW-05 通用头部样式作用域隔离，报 `Error: element(s) not found`（`#batchDrawer .drawer-head` 不存在，toBeVisible 自动等待超时）；同文件其余 6 例通过——头部行退场只影响这一条断言。

## 预期行为

裁决方向先讲清（详细理由见 design.md）：REQ-20261212-002 的 SPEC-01（左缘竖向导航结构、原头部行退场）是已经人工接受、完善收口核验通过并按其实施合入 dev 的已确认规格；TABSROW-05 是 REQ-20261107-002 的既有护栏，断言的旧头部结构被新规格合法取消。正确出路是修订护栏，不是回退实现——按 v2 约定「规格影响先说明，再直接修订用例」，本单在分析阶段直接把 TABSROW-05 修订为对新结构的等价断言。

### EXPECT-01 SC-REQ-TABSROW-05 修订为等价断言后通过

修订后的 TABSROW-05 保留原用例编号、文件与方法名，断言迁移到新结构：

1. 预期 1（保留不变）：`#drawer` 单号行内页签行 padding 0、无自带底边线、flex-grow 1——REQ-20261107-002 的作用域新样式照常生效；
2. 预期 2（接替结构在位）：`#batchDrawer` 左缘竖向导航 nav.batch-rail 可见，五入口 data-bmode（refine / develop / summary / translate / cron）齐备；
3. 预期 3（退场断言）：`#batchDrawer` 内原头部行 .drawer-head 不再渲染（count 0，对应 SPEC-01）；
4. 预期 4（隔离护栏保留）：`#batchDrawer` 内无条目详情页签行 .drawer-tabs 混入（count 0）——原「头部行无页签混入」的隔离意图按新壳等价保留。

判定：单独运行该用例通过；`drawer-tabs-row.test.mjs` 整文件运行 7/7 通过（2026-12-13 本单工作区实测）。

### EXPECT-02 护栏意图不减弱，既有行为不回退

- 不删用例、不放宽断言：原用例的隔离意图（#drawer 专属页签行样式不外溢任务模块）以等价形式保留；退场断言同时防旧结构回潮。
- REQ-20261107-002 的其余 6 条用例（页签位置、集合顺序、切换交互、窄屏换行、可达性、渲染矩阵）不受本单影响，保持通过；REQ-20261212-002 自己的用例文件 `tasks-rail-layout-req-20261212-002.test.mjs` 保持通过。
- 判定：以上两文件整文件运行全部通过（2026-12-13 本单工作区实测）。

### EXPECT-03 修订后全量测试不再为该用例报失败

判定：本单合回后，定时全量测试不再出现 SC-REQ-TABSROW-05 失败，本轮回归就此收口（对照基线：合回前 14bb8d2b 全量该用例通过）。

### 界面设计（涉及界面时）

本单不改界面。修订后护栏针对的界面形态就是 REQ-20261212-002 已确认并合入的任务模块新结构：左缘竖向导航（五入口竖排直排、当前项高亮，宽约 64px）+ 右侧内容区（顶部右对齐「去新建 Zcode / Codex 会话」工具行 → 待人工确认区 / 定时任务横幅 → 子面板），旧顶部头部行不再存在。演示页提供「修订前 / 修订后」对照，并标注修订后四条等价断言各自的落点。

#### 界面展示

可交互演示见 [./ui-demo.html](./ui-demo.html)（单文件、无外网依赖、浏览器直接打开；顶部开关切换「修订前（旧头部行——触发本 Bug 的结构）」与「修订后（左缘导航新结构——护栏新断言对象）」，页面内标注各断言落点；可点左缘入口切换高亮观察竖排形态）。

## 验收说明

- SC-REQ-TABSROW-05 按上述等价断言修订，且只动该用例：用例编号、文件与方法名不变（保住 REQ-20261107-002 条目文档 code-ref 引用可解析）；不修改 REQ-20261107-002 的条目文档目录（已完成条目），修订说明由本单 README / design / test-cases 承载。
- 不修改任何业务源码（scripts/web/app.js、scripts/web/style.css 等不动）。
- 整文件与关联护栏文件实测通过；修订文件与全仓 lint 均 0 错误 0 警告。
- design.md 写明裁决方向与理由；引入来源归因 REQ-20261212-002（经 `atb list` 核验真实存在）。
