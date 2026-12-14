# BUG-20261214-007 全量测试回归：REQ-20261214-006 合回后 SC-PACK-01 失败（三份打包 skills 文档新增行写了完整单号）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T06:03:17.734Z

## 现象

合回 REQ-20261214-006（提交 882673af）后的全量测试真实失败：scripts/tests/config/package.test.mjs 的 SC-PACK-01「打包 skills 文档全文无单号且扫描覆盖发布清单」断言命中 3 处。skills/atb-dev/v2.md 第 11 行写了 REQ-20261214-002，skills/atb-refine/v2.md 第 17 行与 skills/references/test-writing.md 第 27 行写了 BUG-20261214-003。这三行是该单开发时新增的规范说明，违反 BUG-20261212-009 确立的「打包 skills 文档不出现单号」规则。期望：去掉这三行里的单号，改用不带编号的说法，SC-PACK-01 恢复通过。引入来源：REQ-20261214-006。全量测试日志：agent-team-board/runtime/dispatch/fulltest-2026-12-14T06-02-29-981Z.log

## 复现步骤

1.

## 期望行为
