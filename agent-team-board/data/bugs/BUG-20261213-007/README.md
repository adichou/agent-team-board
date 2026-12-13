# BUG-20261213-007 全量测试回归：SC-REQ-TABSROW-05 任务批量抽屉头部断言失败（.drawer-head 已退场）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-13T13:06:15.623Z

## 现象

合回 REQ-20261212-002 后全量测试出现回归：scripts/tests/ui/requirements/drawer-tabs-row.test.mjs 的 SC-REQ-TABSROW-05（单号 REQ-20261107-002）稳定失败。复现：dev 提交 5f727854 上单独复跑该文件，7 例中 1 例失败；合回前提交 14bb8d2b 的全量日志中该用例通过。根因：REQ-20261212-002 实施将任务模块批量抽屉改为左缘 nav.batch-rail、原 .drawer-head 头部行退场（f_renderBatchDrawer 改造），而 TABSROW-05 断言 #batchDrawer .drawer-head 可见（toBeVisible）且 paddingTop 12px、无 .drawer-tabs 混入——已确认的新规格（SPEC-01 原头部行退场）与既有护栏用例冲突。需人工/分析裁决：修订 REQ-20261107-002 的 TABSROW-05 适配新结构，或调整实现保留等价头部结构。候选引入来源：REQ-20261212-002（任务模块布局按照需求、发布模块的布局优化）。日志：agent-team-board/runtime/dispatch/fulltest-2026-12-13T13-01-39-569Z.log

## 复现步骤

1.

## 期望行为
