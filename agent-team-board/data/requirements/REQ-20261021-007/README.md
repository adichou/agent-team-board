# REQ-20261021-007 将浏览器测试目录重命名为 blackbox

- 状态：submitted（待人工接受）
- 创建：2026-10-21T09:51:39.091Z

## 描述

将 scripts/tests/subcutaneous 目录及对应聚合入口改名为 blackbox，更新导入路径、执行示例和英文统计名称，保留既有业务用例及配置字段。

## 验收标准

- [x] scripts/tests/blackbox 保留原目录的全部业务用例和公共模块。
- [x] 对应聚合入口改为 scripts/tests/blackbox.test.mjs，npm test 可自动发现。
- [x] 当前代码的导入路径、执行注释和报告器路径均更新。
- [x] 英文末尾摘要使用 Blackbox summary，原统计语义与退出码不变。
- [x] 验证结果与覆盖率归档（全量仍有失败，见测试报告）。

执行命令：`node scripts/tests/blackbox.test.mjs`。本需求不涉及界面变更。
