# BUG-20260930-005 ascJwt 包装链字段名不匹配（pem vs privateKeyPem），ASC 轮询链路 No key provided to sign

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260929-004（引入 ascJwt 包装链：readAscCredentials → makeAscJwt；此前 ascEntry 失败被吞、queryProcessing 未真实执行，集成处从未验证）
- 创建：2026-09-30T06:50:33.730Z

## 现象

beta 推送上传成功后 wait 轮询即失败：`No key provided to sign`（Node ERR_CRYPTO_SIGN_KEY_REQUIRED）。凭据文件、字段、makeAscJwt 本体（BUG-20260930-003 已修）、readAscCredentials（BUG-20260930-001 已修）各自均正确——坏在两者的对接处。

实测堆栈（node 复现，cam-media-man 现场）：

```
Error [ERR_CRYPTO_SIGN_KEY_REQUIRED]: No key provided to sign
    at Sign.sign (node:internal/crypto/sig)
    at makeAscJwt (release-apple.mjs:422)        ← .sign(privateKeyPem) 收到 undefined
    at ascJwt (release-apple.mjs:826)            ← makeAscJwt(cred) 整对象透传
    at queryProcessing (release-apple.mjs:987)
    at queryBetaProcessing (beta-flow.mjs:688)
```

## 复现步骤

1. 凭据完整的真实环境，`createRealAdapter().queryProcessing({...})`（或 beta 推送走到 wait 轮询）；
2. 即抛 `No key provided to sign`。

## 期望行为

ascJwt 包装链正确传递私钥，ASC API 轮询正常工作（queryProcessing 返回真实处理状态）。

## 验收标准

- `ascJwt()` 生成的 JWT 签名段为 64 字节 raw（base64url 86 字符）；
- 集成测试：真实形态 config（临时目录）经 createRealAdapter 的 ascJwt 生成合法 JWT（不依赖网络）；
- 单测覆盖包装链字段传递（防同类回归）；
- 既有 release-apple / beta-flow 用例不回归。
