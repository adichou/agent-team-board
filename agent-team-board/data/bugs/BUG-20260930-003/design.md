# 设计 — BUG-20260930-003 makeAscJwt ES256 签名为 DER 格式，ASC API 全链路 401

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260929-004（`atb show` 核验存在，in-progress）——引入 `makeAscJwt`（scripts/lib/release-apple.mjs:381-390）及 ascGet / ascFindApp / ascFindBuild / queryProcessing / compareBuild / updateBetaInfo 全部 ASC API 调用链。实测：同款 DER 签名调 `/v1/bundleIds` 401，raw 签名 200（2026-09-30，cam-media-man 现场排查）。

## 根因分析

`makeAscJwt` 用 `crypto.createSign('SHA256').update(...).sign(privateKeyPem, 'base64url')` 生成 ES256 签名。Node crypto 对 EC 密钥的签名输出是 **ASN.1 DER 编码**（SEQUENCE 包两个 INTEGER r/s），而 RFC 7518 §3.4 规定 JWS ES256 签名必须是 **raw 格式**（r‖s 各 32 字节大端拼接，共 64 字节）。Apple 服务端按规范校验，拒绝 DER 签名 → 全部 ASC API 请求 401 NOT_AUTHORIZED。

未暴露原因：`pushBetaBuild` 中 `ascFindApp`（ascEntry 链接获取）失败被 try/catch 吞掉；`queryProcessing` 等尚未在真实流程执行到（此前 beta 推送卡在更早的凭据 / locate / export 阶段）。

## 方案

`makeAscJwt` 签名后增加 DER→raw 转换（导出纯函数 `derToJwsRaw(der)` 便于测试）：

- 解析 DER：跳过 SEQUENCE 头（处理长字节数 0x80 掩码），依次读两个 INTEGER 的长度与值；
- 每个 INTEGER 去除前导零、左填充至 32 字节，拼接共 64 字节；
- base64url 编码作为签名段。

测试（TDD，先红后绿）：

1. `derToJwsRaw`：对固定 r/s 构造 DER 输入，断言输出 64 字节且 r/s 正确；前导零、长度 0x81 编码等边界；
2. `makeAscJwt` 输出签名段解码后长度 64；
3. 不做网络依赖测试（真实 200 验证归人工验收）。

**开源选型（REQ-20260909-015）**：自研（理由：jose / jsonwebtoken 等库可做，但插件为零依赖脚本集，修复点是 ~15 行确定性字节处理，引入依赖不成比例；引入成本高于自研）。

## 风险与边界

- DER 解析只处理 Node crypto ECDSA 签名的固定形态（两 INTEGER），不做完整 ASN.1 通用解析；
- 修复后 `queryProcessing` 轮询、`updateBetaInfo`（whatsNew 写入）、ascEntry 链接才真正可用，行为变化均为修复向；
- 凭据内容依旧不进入看板数据与日志（沿用源单语义边界）。

