# BUG-20260930-005 ascJwt 包装链字段名不匹配（pem vs privateKeyPem），ASC 轮询链路 No key provided to sign

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-09-30T06:50:33.730Z

## 现象

实测堆栈：queryProcessing → ascJwt（release-apple.mjs:826）→ makeAscJwt（:422）抛 ERR_CRYPTO_SIGN_KEY_REQUIRED。根因：readAscCredentials（:812-822）返回 { keyId, issuerId, pem }，而 makeAscJwt 参数解构 { keyId, issuerId, privateKeyPem }；ascJwt() 直接 makeAscJwt(cred) 透传对象，privateKeyPem 恒为 undefined。该包装链自 REQ-20260929-004 引入以来从未成功（此前 ascEntry 获取失败被 try/catch 吞掉、queryProcessing 未真实执行到），BUG-20260930-001/003 修复各自正确但未覆盖集成处。现场：cam-media-man BLD-20260930-001 beta 上传成功后 wait 轮询即挂此错。修复：ascJwt 显式映射（makeAscJwt({ keyId: cred.keyId, issuerId: cred.issuerId, privateKeyPem: cred.pem })）或统一 readAscCredentials 返回字段名为 privateKeyPem（需同步调用方与测试）。另注：beta-flow.mjs ascJwtOf 为独立重复实现（自读 config、只认驼峰 keyId/issuerId，未复用 readAscCredentials），当前可用但存在漂移隐患，建议一并收敛。

## 复现步骤

1.

## 期望行为
