# BUG-20260930-003 makeAscJwt ES256 签名为 DER 格式，ASC API 全链路 401

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260929-004（引入 makeAscJwt 及 ascGet/ascFindApp/queryProcessing 等 ASC API 调用链）
- 创建：2026-09-30T04:27:45.147Z

## 现象

`makeAscJwt` 生成的 JWT 调 ASC API 一律 401 NOT_AUTHORIZED（Authentication credentials are missing or invalid）。该函数此前从未在真实链路成功过——`pushBetaBuild` 里 `ascFindApp` 被 try/catch 吞掉（ascEntry 缺失不报错），`queryProcessing` / `compareBuild` / `updateBetaInfo` 尚未走到。使用方 cam-media-man 的 beta 推送一旦上传成功进入"等待 ASC 处理"，轮询将持续 401 → 每 2 秒判"尚不可见" → 10 分钟超时失败。

## 复现步骤

1. 用 `makeAscJwt({ keyId, issuerId, privateKeyPem })` 生成 JWT；
2. `GET https://api.appstoreconnect.apple.com/v1/bundleIds?filter[identifier]=...` 带该 Bearer；
3. 返回 401 NOT_AUTHORIZED（同一 keyId/issuerId/私钥，改为 raw 签名后 200）。

## 期望行为

`makeAscJwt` 产出 RFC 7518 合规的 ES256 签名（JWS raw 格式：r‖s 各 32 字节），ASC API 请求返回 200。

## 验收标准

- `makeAscJwt` 输出的 JWT 签名段 base64url 解码后固定 64 字节；
- 单元测试：对已知输入断言签名长度与 r/s 解析正确（不依赖网络）；
- 实测（人工）：真实凭据下 `/v1/bundleIds` 查询返回 200。
