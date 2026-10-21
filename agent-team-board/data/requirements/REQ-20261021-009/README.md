# REQ-20261021-009 合并黑盒报告器与聚合入口

- 状态：submitted（待人工接受）
- 创建：2026-10-21T12:25:37.363Z

## 描述

将 reporter 的默认导出及摘要处理合并进 blackbox.test.mjs，删除独立 reporter.mjs；区分直接执行与作为 Node reporter 或工具导入，保留真实统计与失败退出语义。

## 验收标准

- [ ] （待补充）
