# 测试用例

## 用例统计

受影响用例 1 条，本轮新增 0 条。SC-01「插件清单改动经手动补充列入配置变更」位于 `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`，回调 `testReleaseDiffListsCodexPluginConfig`。输入为两份发生修改的插件 JSON 清单，之前预期手动补充前不归类，当前工作区已修订为自动归入配置，同时继续验证手动补充后的归类结果。修订遵循 BUG-20261217-024 的扩展名规则。

## 插件清单按扩展名归入配置

SC-01 从生产 HTTP 接口查询两份 JSON 清单的归类，检查手动补充前后均进入配置且每份只出现一次。沿用项目已有的 litenvi-node 装配。该用例在当前工作区已包含校准后的断言，故本轮无新增红灯用例。

执行 `node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 与 `npm run lint`。

本轮复验：SC-01 至 SC-03 全部通过。
