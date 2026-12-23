# BUG-20261224-002 清单登记键多写 node-diff3 一行使「清单登记与真实依赖字段保持一致」用例在 dev 上失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T16:41:07.510Z

## 现象

2026-12-24 在条目工作区 BUG-20261222-008（已合并 dev）与 dev 主仓实测：node --test scripts/tests/config/package-fields-test.mjs 的「清单登记与真实依赖字段保持一致」失败，期望登记表两行（dependencies.litenvi-node、devDependencies.atb-eslint-plugin），实得三行——多出 dependencies.node-diff3=4.0.0。该行由 dev 提交 02f713d55（BUG-20261222-014 合回）写入 package.json 顶层「//」键的「当前写法登记」段；登记键自述该段只收生态内依赖（atb-eslint-plugin、litenvi-node）且用例按恰好两行断言（REQ-20261106-003 契约）。改动晚于 2026-12-23 的 dev 全量测试，属新引入回归：此后 dev 全量测试该例必红，也会影响后续条目合回后复验。处置建议：把 node-diff3 行移出「当前写法登记」段（或经人工确认后修订用例口径），两处择一，不要只改测试迁就现状。

## 复现步骤

1.

## 期望行为
