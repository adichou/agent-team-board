# 测试报告 — REQ-20260930-001 beta 推送 export 阶段缺省自动生成 ExportOptions（显式文件优先）

- 时间：2026-09-30T03:41:01.194Z
- 执行者：zcode-batch-094-1
- 测试框架：node:assert/strict（scripts/tests/req-20260930-001.test.mjs）
- 覆盖率：8%

## 总结

beta 推送 export 阶段缺省 ExportOptions 自动生成：parsePbxprojTargets 补解析 DEVELOPMENT_TEAM/CODE_SIGN_STYLE；deriveDefaultExportOptions 五键求值（method 按版本 app-store-connect/app-store；teamID 缺失如实报错）；build 写入构建临时目录（显式文件优先透传）；pushBetaBuild 接线 + 上传成功清理本次目录、失败目录保留最近一次（pruneBetaBuildDirs）；新增 8 用例全绿，全量 npm test 387 文件 0 失败

## 明细

（可粘贴命令输出、失败用例说明等）
