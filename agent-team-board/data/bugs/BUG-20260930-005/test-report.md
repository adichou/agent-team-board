# 测试报告 — BUG-20260930-005 ascJwt 包装链字段名不匹配（pem vs privateKeyPem），ASC 轮询链路 No key provided to sign

- 时间：2026-09-30T07:10:08.616Z
- 执行者：atb-0930-b5d3
- 测试框架：node:assert/strict + node:crypto ES256
- 覆盖率：95%

## 总结

ascJwt 包装链字段脱钩修复：readAscCredentials 抽出统一导出并对齐 makeAscJwt 字段（pem→privateKeyPem），整对象透传即正确签名；beta-flow ascJwtOf 复用统一读取（路径可注入），下划线字段与 ~ / 相对路径规范化同步生效；适配器暴露 ascJwt 供对接测试。4 例先红后绿（真实 P-256 密钥出合法 JWT，签名 64 字节 raw），npm test 391 文件全绿

## 明细

（可粘贴命令输出、失败用例说明等）
