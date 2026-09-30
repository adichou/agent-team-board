# 设计 — BUG-20260930-005 ascJwt 包装链字段名不匹配（pem vs privateKeyPem），ASC 轮询链路 No key provided to sign

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260929-004（`atb show` 核验存在，in-progress）——引入 ascJwt 包装链（release-apple.mjs:824-826）：`readAscCredentials()`（:812-822，返回 `{ keyId, issuerId, pem }`）→ `makeAscJwt(cred)`（:417，参数解构 `{ keyId, issuerId, privateKeyPem }`）整对象透传，字段名不匹配。此前 ascEntry 获取失败被 try/catch 吞掉、queryProcessing 从未真实执行，集成处从未验证；BUG-20260930-001（readAscCredentials）与 BUG-20260930-003（makeAscJwt）的修复各自带测试但未覆盖对接处，2026-09-30 cam-media-man 现场 beta 上传成功后 wait 轮询首次触达即暴露。

## 根因分析

`readAscCredentials` 返回字段名 `pem`，`makeAscJwt` 期望 `privateKeyPem`，中间 `ascJwt()` 直接 `makeAscJwt(cred)` 透传对象——`privateKeyPem` 恒为 `undefined`，`crypto` 的 `sign(undefined)` 抛 ERR_CRYPTO_SIGN_KEY_REQUIRED（"No key provided to sign"）。单件正确、集成断裂的典型形态，两头修复各自带测试掩盖了对接缺测。

## 方案

- 方案一（最小）：`ascJwt` 显式映射：`makeAscJwt({ keyId: cred.keyId, issuerId: cred.issuerId, privateKeyPem: cred.pem })`；
- 方案二（更收敛）：`readAscCredentials` 统一返回 `privateKeyPem` 字段名（同步 upload 等调用方与测试桩）；
- **顺带收敛重复实现**：beta-flow.mjs 的 `ascJwtOf`（:500-507）是凭据读取的独立重复实现（只认驼峰 `cfg.keyId`/`cfg.issuerId`，未复用 readAscCredentials）——改为复用统一的凭据读取函数，消除漂移隐患（当前 config 含双命名别名可用，恢复纯下划线格式即会挂）。

测试（TDD，先红后绿）：

1. 集成：真实形态 config（临时目录、含 key 文件）经 `createRealAdapter({...})` 的 ascJwt 生成 JWT，断言签名段 64 字节（不依赖网络）；
2. 包装链字段传递单测（防 `pem`/`privateKeyPem` 再次脱钩）；
3. 若采纳收敛方案：ascJwtOf 下划线字段兼容用例。

**开源选型（REQ-20260909-015）**：自研（理由：字段名映射/统一，一行级改动，无引入库必要，引入成本高于自研）。

## 风险与边界

- 方案二涉及 `readAscCredentials` 返回结构变更，需全量核对调用方（upload 用 keyId/issuerId、ascJwt 用整个对象）与既有测试桩，防二次脱钩；
- 凭据纪律不变：pem/keyId/issuerId 值不进看板数据与日志。

