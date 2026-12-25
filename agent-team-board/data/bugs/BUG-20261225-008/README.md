# BUG-20261225-008 检视报告摘要新增 SKILLS 文件变更第六分类后 item-report 与 per-commit 存量用例仍断言五行

- 状态：submitted（待人工接受）
- 引入来源：REQ-20261221-004（功能提交 4a31c4a9b 按 SPEC-07 给代码检视报告摘要新增「SKILLS 文件变更」分类行，逐笔摘要五类变六类；同批测试提交 8b662d95e 未更新本两用例。两个单号均经 `atb list` 核验，REQ-20261221-004 状态 merged）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25（本轮全量诊断登记）

## 问题现象

dev 全量测试红灯之二（2026-12-25 13:06 轮，同一根因，均为存量用例断言未随新口径同步，不是产品缺陷）：

1. `scripts/tests/ui/requirements/item-report.test.mjs` 的「SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息」：`6 !== 5`——断言「报告应摘要显示配置、测试、公开接口、需求说明与产品文档五类」，实际 `#reportSummary [data-summary-block="changes"] .report-row` 有 6 行。
2. `scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` 的「SC-PER-COMMIT-01 保留临时测试及分析与混合提交」：Playwright `expect(locator('#reportSummary .report-row')).toHaveCount(5)` 失败——「检视应提供五个分类」，14 次轮询均 resolved to 6 elements。

**已核实事实**（本单分析轮对照真实代码逐条核实）：

1. 第六分类是 REQ-20261221-004 SPEC-07 的有意行为：`scripts/web/app.js` 检视摘要 rows 数组在「需求说明文档变更」与「产品文档变更」之间插入「SKILLS 文件变更」行（命中项目目录 SKILLS 文件条目的逐笔清单，空态计数段显示「无变更」），行序为 配置 → 测试用例 → 公开接口 → 需求说明 → SKILLS 文件 → 产品文档。同批新用例 `project-dirs-review-req-20261221-004.test.mjs` 已按新口径断言且通过。
2. 行序变化不影响这两个用例的其余断言：摘要行「详情」按钮的 `data-summary-tips` 索引按行位置生成（app.js 摘要渲染处 `${marks.tips}="${i}"`），两个用例只点索引 0（配置）/ 1（测试）/ 2（公开接口），都位于插入点（第 4 行）之前；其余取行断言全部按标签（`filter({ hasText })`）命中，不依赖行位置。
3. 全仓反查无漏网：检索全部引用 `.report-row` 的测试文件（23 个），按「行数」断言摘要分类的只有上述两处；其余使用点（含同文件 SC-PER-COMMIT-02 的需求说明行空态断言）均按标签命中，不受影响。本轮全量测试也恰只有这两例红，与此一致。
4. 稳定复现：主仓单跑各 2 遍均红；本单工作区（基线 809917502）复跑同样 4 例中恰这 2 例红，红点都在五行断言（actual 6）。属「功能改版未同步存量用例」，非产品回归。

## 复现步骤

1. 准备环境：含 4a31c4a9b（REQ-20261221-004 合回）及之后提交的仓库工作区，Node 依赖已安装（本单核验环境：Node v22.12.0）。
2. 从仓库根执行：

```bash
node --test scripts/tests/ui/requirements/item-report.test.mjs
node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs
```

3. 观察输出（修订前）：两文件各恰 1 例 not ok——SC-ITEM-REPORT-01 红在 `assert.equal(…count(), 5…)`（actual 6）；SC-PER-COMMIT-01 红在 `toHaveCount(5)`（14 次轮询均 6 elements）；同文件其余用例通过。全量失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 7939（not ok 1473）与行 8135（not ok 1509）。
4. 修订后同命令复跑：4 例全绿（红绿记录见 test-cases.md）。

## 预期行为

修复对象是测试断言，不是生产行为：摘要六分类渲染已由 REQ-20261221-004 实现且正确，本单把两个存量用例的行数断言同步到六分类口径，并补第六行空态断言。正常流程在前，不回退约束在后。

- **EXPECT-01 item-report 用例按六分类口径通过。** `scripts/tests/ui/requirements/item-report.test.mjs` 的 SC-ITEM-REPORT-01（testItemReportGeneration）对摘要「关键代码变更」块的断言更新为六分类：① `.report-row` 行数断言 5 → 6（配置变更、测试用例变更、公开接口变更、需求说明文档变更、SKILLS 文件变更、产品文档变更）；② 补第六行存在性断言——本夹具无项目目录 SKILLS 文件条目，「SKILLS 文件变更」行计数段显示空态「无变更」（文档类口径，与产品文档行同构）；③ 用例内其余断言逐条复核后保持不变且继续通过：按索引点弹层（`data-summary-tips` 0/1/2，位于插入点之前）、按标签取行、统计口径文案、详情弹层、复制与语言切换均不受行序影响。验收：`node --test scripts/tests/ui/requirements/item-report.test.mjs` 2 例全绿；修订文件 lint 0 错 0 警。
- **EXPECT-02 per-commit 用例按六分类口径通过。** `scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` 的 SC-PER-COMMIT-01（testPerCommitReview）行数断言 `toHaveCount(5)` 改为 `toHaveCount(6)`，方法注释与行注释同步六分类口径，并补「SKILLS 文件变更」行空态「无变更」断言（本夹具同样无 SKILLS 条目）；后续按标签（filter hasText「测试用例变更」）打开详情与提交顺序断言不变。同文件 SC-PER-COMMIT-02（testMissingCommitDoesNotHideNeighbors）按标签断言需求说明行空态，不受影响、保持通过。验收：`node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` 2 例全绿。
- **EXPECT-03 新旧行为都不回退。** ① 修订不得弱化两文件内任何其他既有断言（弹层结构、复制内容、统计口径、语言切换等）；② SKILLS 非空场景（命中项目目录 SKILLS 文件条目的逐笔清单、载荷 skills 数组、落盘「## SKILLS 文件变更」小节）由 REQ-20261221-004 同批用例 `project-dirs-review-req-20261221-004.test.mjs`（3 例）守护，本单不重复登记、修订后保持全绿（见用例文档未覆盖范围 UC-01）。

**验收说明**：本单没有待实现的新行为，分析阶段按 litenvi v2 合同直接修订两条受影响用例并实测转绿（红绿记录见 test-cases.md），回执走「无红灯声明」（理由随回执留存），条目不自动转入计划、待人工核对。人工验收按三件事核对：① 两用例修订后关联用例全绿、lint 0 错 0 警；② 修订只更新过时的行数断言并补第六行空态断言，不弱化两文件内任何其他既有断言；③ dev 全量测试不再出现这两例红灯。

### 界面展示

不涉及界面改动。本单只改测试断言；页面摘要区六行呈现、「SKILLS 文件变更 · 无变更」空态与各「详情」弹层均为 REQ-20261221-004 合入后的现状，结构、样式与交互本单零改动。
