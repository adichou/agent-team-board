# 测试报告 — BUG-20260930-007 queryProcessing 判定已废弃的 processed 字段，VALID 构建永远判为处理中

- 时间：2026-09-30T08:17:19.127Z
- 执行者：zcode-batch-098-3
- 测试框架：node:assert/strict + ASC 响应桩
- 覆盖率：100%

## 总结

ASC builds 已废弃 processed 布尔（实测无该字段），queryProcessing 完成判定改按 processingState 枚举：VALID 单次查询即成功、INVALID 带 processingError、其余/非200/空列表维持等待；判定收敛为导出纯函数 ascBuildProcessingState，createRealAdapter 增 ascGetFn 桩注入点（同 runToolFn 模式）；新增 bug-20260930-007.test.mjs 6 用例先红后绿，npm test 394 文件全绿

## 明细

（可粘贴命令输出、失败用例说明等）
