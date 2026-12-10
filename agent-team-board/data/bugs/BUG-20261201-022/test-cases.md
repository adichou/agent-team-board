# 用例 — BUG-20261201-022

## 用例统计

- 本单新增用例：0 条
- 修订既有用例：0 条
- 受影响既有用例：0 条（被点名用例 SC-LITENVI-SCOPE-01 保持原状，见下）
- 红灯声明：无（--no-red-tests，原因见 refine done 回执）

误报认定条目：被点名用例验证的实现早于变异基线，窗口内只有 test: 迁移提交，无新验证行为，无红灯可立；复发预防由 BUG-20261201-011 的「窗口实现核查」机制承担。

## 按预期行为分组

### EXPECT-01 被点名用例保持现状且继续有效

| 用例 | 文件 / 方法 | 对应预期 | 输入 | 预期 |
| ---- | ---- | ---- | ---- | ---- |
| SC-LITENVI-SCOPE-01（既有，未改动） | scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs | EXPECT-01 | litenvi 测试范围策略现行行为 | 6 pass / 0 fail（2026-12-03 实测） |

### EXPECT-02 / EXPECT-03

无新增用例：EXPECT-02 的机制由 BUG-20261201-011 的专属用例覆盖（该单已合入 dev）；EXPECT-03 为人工处置步骤，不属可执行用例。

## 实际运行记录

- `node --test scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs` → tests 6 / pass 6 / fail 0（2026-12-03，条目工作区）
