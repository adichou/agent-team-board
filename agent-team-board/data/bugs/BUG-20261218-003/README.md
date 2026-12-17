# BUG-20261218-003 打包 skills 文档再次出现完整单号：SC-PACK-01 扫描命中 4 文件（BUG-20261217-023 与 REQ-20261218-001 文字） zcode-dev-d4

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T23:02:15.320Z

## 现象

## 问题现象

scripts/tests/config/package.test.mjs 的 SC-PACK-01（打包 skills 文档全文无单号且扫描覆盖发布清单）红：打包 skills 文档命中 4 个文件含完整单号——skills/atb-dev/core.md（BUG-20261217-023）、skills/atb-req/SKILL.md（BUG-20261217-023）、skills/atb-req/closeout.md（BUG-20261217-023）、skills/references/stack-support.md（REQ-20261218-001）。

## 复现步骤

node --test scripts/tests/config/package.test.mjs → 8 过 1 挂。基线提交 d4921f65c（REQ-20261218-002 开工前）同样挂——与本单改动无关，系 REQ-20261218-002 开发阶段复核时发现。此前 BUG-20261214-007 修过同类问题（SC-PACK-01 全量回归红灯），本轮为后续条目的 skills 文档改动再次把完整单号带进随包分发的文档。

## 预期行为

随包分发的 skills 文档不含完整单号（把提及单号的文字改为不带单号的表述，或按守护规格的口径处理），SC-PACK-01 恢复通过、打包文档全文无完整单号。

## 复现步骤

1.

## 期望行为
