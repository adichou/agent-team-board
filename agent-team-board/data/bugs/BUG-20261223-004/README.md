# BUG-20261223-004 REQ-20261215-007 关联用例 SC-01/SC-02 在 dev 全量失败：夹具被 no-undeclared-entry-in-test 与 no-invalid-test-assertions 拦截，四要素诊断不可达

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T11:37:54.372Z

## 现象

现象：dev 全量测试 2 例失败（2537 例中 SC-01、SC-02，重跑 2 轮稳定失败），脚本 scripts/tests/config/eslint.config.test.mjs:1532/1560。复现：npm test。根因：REQ-20261215-007（已合入）的四要素用例内联夹具本身违反 atb/no-undeclared-entry-in-test（config 分区夹具文件名不符合约定守护名）与 atb/no-invalid-test-assertions（夹具断言为恒真形态），这两条规则先拦截夹具，四要素规则（用例注释方法级四要素）的诊断无法产生，用例断言「应报四要素错误」失败（期望 true 实际 false）。预期：修复夹具合规形态或补登记豁免后，两条用例恢复真实验证四要素规则行为，全量测试通过。证据：agent-team-board/runtime/dispatch/fulltest-2026-12-23T11-33-58-104Z.log。备注：REQ-20261215-007 已合入不可退回，修复需本 Bug 承载（引入来源即该单的夹具与新规则交互）。

## 复现步骤

1.

## 期望行为
