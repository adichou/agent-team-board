# BUG-20261222-003 打包 skills 文档全文无单号校验失败：技能文档带入完整单号（SC-PACK-01）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T18:07:22.168Z

## 现象

dev@9075500d6 全量测试失败。SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单：打包 skills 文档命中 4 个文件含完整单号——skills/atb-refine/v2.md 第14行 BUG-20261221-009、skills/atb-req/SKILL.md 第82/84行 BUG-20261221-009、skills/atb-req/batch.md 第22行 BUG-20261221-008、skills/atb-req/closeout.md 第8行 BUG-20261221-008。疑因：BUG-20261221-008 / BUG-20261221-009 更新技能文档时把完整 Bug 单号写入正文，违反打包约束。日志：agent-team-board/runtime/dispatch/fulltest-2026-12-21T16-43-01-852Z.log

## 复现步骤

1.

## 期望行为
