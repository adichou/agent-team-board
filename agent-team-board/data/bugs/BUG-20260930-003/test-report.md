# 测试报告 — BUG-20260930-003 makeAscJwt ES256 签名为 DER 格式，ASC API 全链路 401

- 时间：2026-09-30T05:02:58.830Z
- 执行者：zcode-batch-095-2
- 测试框架：node:assert/strict + node:crypto P-256
- 覆盖率：95%

## 总结

makeAscJwt ES256 签名 DER→JWS raw 修复：新增导出纯函数 derToJwsRaw（SEQUENCE{r,s} 解析，短形式/0x81 长字节、去前导零、左填充 32 字节、畸形输入抛错），签名段改为 r‖s 共 64 字节（RFC 7518 §3.4）；bug-20260930-003.test.mjs 7 例先红后绿（含真实 P-256 密钥验签与篡改反证，无网络依赖），npm test 388 文件全绿；真实凭据 200 验证归人工验收

## 明细

（可粘贴命令输出、失败用例说明等）
