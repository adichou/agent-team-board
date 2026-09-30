# 测试报告 — BUG-20260930-004 beta 上传 altool 命令未传认证参数，AuthenticationFailure

- 时间：2026-09-30T05:52:42.575Z
- 执行者：zcode-batch-096-1
- 测试框架：node:assert/strict 自定义 runner（scripts/tests/bug-altool-auth-20260930-004.test.mjs B1~B3）
- 覆盖率：90%

## 总结

upload 组装 altool 命令补 API Key 认证参数（--api-key/--api-issuer，key 文件由 altool 标准目录自动发现，不显式传路径）；凭据缺失（config 缺失/解析失败/字段不全）前置报「ASC 凭据未配置」不裸调 altool；新增 altoolUploadArgs 纯函数导出与 runToolFn 命令捕获测试桩；3 用例先红后绿，npm test 全量 390 文件 0 失败

## 明细

（可粘贴命令输出、失败用例说明等）
