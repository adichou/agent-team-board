# BUG-20261225-008 检视报告摘要新增 SKILLS 文件变更第六分类后 item-report 与 per-commit 存量用例仍断言五行

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T05:13:41.090Z

## 现象

REQ-20261221-004 SPEC-07（4a31c4a9b）给代码检视报告摘要新增「SKILLS 文件变更」行，逐笔摘要从五行变六行；存量用例 item-report SC-ITEM-REPORT-01 与 per-commit SC-PER-COMMIT-01 仍断言五个分类（6 !== 5 / toHaveCount 5 实得 6）稳定红灯；应按六分类新口径更新两用例断言

## 复现步骤

1.

## 期望行为
