# REQ-20261021-008 按设置与需求归类黑盒测试目录

- 状态：submitted（待人工接受）
- 创建：2026-10-21T10:21:14.092Z

## 描述

官网仓库设置用例移动到 blackbox/setting，需求页面用例移动到 blackbox/requirements；修正相对导入，聚合入口递归发现并继续输出英文统计。

## 验收标准

- [x] 官网仓库设置用例放在 blackbox/setting 下。
- [x] 需求页面 11 个用例文件放在 blackbox/requirements 下。
- [x] utils、baord-data 与 reporter 保留在 blackbox 根目录，业务用例正确引用公共模块。
- [x] 聚合入口递归发现用例，保留排序、英文统计与失败退出码。
- [x] 最终验证与覆盖率结果归档（全量仍有既有失败，见测试报告）。

无界面变更；运行入口仍为 `node scripts/tests/blackbox.test.mjs`。
