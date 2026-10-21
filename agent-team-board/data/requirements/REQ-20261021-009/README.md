# REQ-20261021-009 合并黑盒报告器与聚合入口

- 状态：submitted（待人工接受）
- 创建：2026-10-21T12:25:37.363Z

## 描述

将 reporter 的默认导出及摘要处理合并进 blackbox.test.mjs，删除独立 reporter.mjs；区分直接执行与作为 Node reporter 或工具导入，保留真实统计与失败退出语义。

## 验收标准

- [x] report 默认导出、readSummary 与 formatSummary 合并至 blackbox.test.mjs。
- [x] 独立 blackbox/reporter.mjs 已删除，当前调用方与合同测试不再依赖它。
- [x] 直接执行启动聚合；作为 Node 报告器或工具模块导入不启动聚合或注册统计输出。
- [x] 保留英文末行统计、递归发现、真实官方事件和失败退出语义。
- [x] 最终覆盖率和项目全量执行证据归档（全量仍有既有失败，见测试报告）。

无界面变更；执行命令仍为 `node scripts/tests/blackbox.test.mjs`。
