# BUG-20261225-008 检视报告摘要新增 SKILLS 文件变更第六分类后 item-report 与 per-commit 存量用例仍断言五行

- 状态：submitted（待人工接受）
- 引入来源：REQ-20261221-004（功能提交 4a31c4a9b 按 SPEC-07 给代码检视报告摘要新增「SKILLS 文件变更」分类行，逐笔摘要五类变六类；同批测试提交未更新本两用例）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25（本轮全量诊断登记）

## 现象

dev 全量测试红灯之二（2026-12-25 13:06 轮，同一根因）：

1. `scripts/tests/ui/requirements/item-report.test.mjs` 的「SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息」：`6 !== 5`——断言「报告应摘要显示配置、测试、公开接口、需求说明与产品文档五类」，实际 `#reportSummary [data-summary-block="changes"] .report-row` 有 6 行。主仓单跑 2 遍稳定复现。
2. `scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` 的「SC-PER-COMMIT-01 保留临时测试及分析与混合提交」：Playwright `expect(locator('#reportSummary .report-row')).toHaveCount(5)` 失败——「检视应提供五个分类」，14 次轮询均 resolved to 6 elements。主仓单跑 2 遍稳定复现。

## 复现步骤

```bash
cd /Users/adichou/Documents/src/agent-team-board
node --test scripts/tests/ui/requirements/item-report.test.mjs
node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs
# 两文件各恰 1 例 not ok（6 行 vs 断言 5 行）
```

## 期望行为

REQ-20261221-004 SPEC-07 有意在代码检视报告摘要新增「SKILLS 文件变更」行（scripts/web/app.js 摘要 rows：skills 行 `...(!timeline ? [] : [{ ...f_cat('SKILLS 文件变更', …) }])`），逐笔/聚合摘要从五分类变六分类；两个存量用例的行数断言应随新口径更新为 6 并全绿。

## 根因与证据（详见 design.md）

4a31c4a9b 给 app.js 检视摘要 rows 数组插入第六分类「SKILLS 文件变更」（命中项目目录 SKILLS 文件条目的逐笔清单，空态显示「无变更」）；REQ-20261221-004 的测试提交 8b662d95e 未同步这两个存量 UI 用例的五行断言。属「功能改版未同步存量用例」，非产品缺陷。

## 建议修复方向

两个用例的摘要行数断言 5 → 6（item-report 第 167 行 `assert.equal(…count(), 5…)` 与 per-commit 第 76 行 `toHaveCount(5)`），并按新口径补对第六行（SKILLS 文件变更，夹具无 SKILLS 条目时显示「无变更」空态）的存在性断言；同时复核用例内紧随其后的行文案/统计口径断言是否仍按位置或按标签命中（行数变化可能影响按索引取行的后续断言）。

## 未验证项

- 两用例在行数断言之后的后续断言（统计口径、详情弹层等）是否受行序变化影响未逐条验证——单跑只红在行数断言，后续未执行到。
