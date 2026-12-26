# BUG-20261227-002 dev 全量测试稳定红灯：REQ-20260916-008 用例 1.5 断言的拦截文案与 BUG-20261226-004 新行为冲突（坏引用块现在被更早拦下并提示正确写法）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-26T16:20:45.013Z

## 现象

2026-12-26 全量测试（被测提交 25d00f8bf）2627 例中 1 例失败，复测 2 轮仍失败：scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs 的「1.5 引用块登记内容不可解析时仍拦下」（ERR_ASSERTION：应写明规格编号）。该用例期望 atb report --dry-run 对缺 method 字段的坏引用块输出「规格 SPEC-01 没有专用用例」「不可解析」「豁免专用用例：理由」；实际输出的是 BUG-20261226-004 合入后的新文案「用例文档里有 1 个写法不合规的 code-ref 引用块，已拦下…正确写法…」。拦截本身仍成立，变化的是原因与提示。日志：agent-team-board/runtime/dispatch/fulltest-2026-12-26T16-18-46-037Z.log

## 复现步骤

1.

## 期望行为
