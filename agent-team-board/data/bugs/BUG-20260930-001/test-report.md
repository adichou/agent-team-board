# 测试报告 — BUG-20260930-001 ASC 凭据读取不兼容下划线字段名与 ~ 前缀私钥路径

- 时间：2026-09-30T04:51:37.369Z
- 执行者：zcode-batch-095-1
- 测试框架：node:assert/strict
- 覆盖率：90%

## 总结

readAscCredentials 兼容下划线字段名（key_id/issuer_id 别名）并提取导出纯函数 resolveAscKeyPath：~ 前缀展开 homedir、相对路径锚定 config.json 所在目录、绝对路径原样、空值 null；keyFile/key_path/privateKeyPath 优先级与内联 key 兜底不变。release-apple.test.mjs 新增 A9/A10 先红后绿，npm test 387 文件全绿

## 明细

（可粘贴命令输出、失败用例说明等）
