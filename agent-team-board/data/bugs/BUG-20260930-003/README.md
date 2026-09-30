# BUG-20260930-003 makeAscJwt ES256 签名为 DER 格式，ASC API 全链路 401

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-09-30T04:27:45.147Z

## 现象

实测证据：用 makeAscJwt 同款实现（crypto.createSign().sign(pem,'base64url')，DER 输出）直接调 GET /v1/bundleIds 返回 401 NOT_AUTHORIZED；改为 JWS 要求的 raw r||s 各 32 字节格式后同请求 200。根因：Node crypto 的 ECDSA 签名默认 DER 编码，RFC 7518 ES256 要求 raw 格式，Apple 拒绝 DER 签名。影响范围（均未在真实流程暴露过）：beta 上传后的 queryProcessing（等待 ASC 处理轮询将一直 401→视为尚不可见→轮询超时）、pushBetaBuild 的 ascEntry/ascFindApp（被 catch 吞掉）、compareBuild、updateBetaInfo（写 whatsNew）。修复：签名后做 DER→raw 转换（解析 SEQUENCE 两个 INTEGER，各左填充至 32 字节拼接）。

## 复现步骤

1.

## 期望行为
