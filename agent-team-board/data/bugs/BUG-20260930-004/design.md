# 设计 — BUG-20260930-004 beta 上传 altool 命令未传认证参数，AuthenticationFailure

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260929-004（`atb show` 核验存在，in-progress）——`scripts/lib/release-apple.mjs` 的 `upload`（约 570 行）由该需求引入：`xcrun altool --upload-app -f <artifact.path> --type ios` 未带任何认证参数。此前仅模拟适配器覆盖 upload 调用计数，真实链路 2026-09-30 首次走到即失败（cam-media-man 现场）。

## 根因分析

altool 的 API Key 认证要求显式 `--api-key <KEYID> --api-issuer <ISSUERID>`；仅当指定 `--api-key KEYID`（不带路径）时，altool 才会在 `./private_keys`、`~/private_keys`、`~/.private_keys`、`~/.appstoreconnect/private_keys` 自动查找 `AuthKey_<KEYID>.p8`。当前实现完全不传认证参数 → altool 直接报 AuthenticationFailure，与凭据文件是否齐备无关。

## 方案

`upload` 内部经 `readAscCredentials()`（已有）取凭据，组装命令追加认证参数：

```
xcrun altool --upload-app -f <artifact.path> --type ios \
  --api-key <keyId> --api-issuer <issuerId>
```

- 凭据缺失（readAscCredentials 返回 null）时前置失败："ASC 凭据未配置：无法上传"，不裸调 altool；
- key 文件沿用 altool 标准目录自动发现（使用方 `~/.appstoreconnect/private_keys/AuthKey_<KEYID>.p8` 已存在；无该文件时 altool 报错原样透传，错误信息经 scrubSecrets 脱敏）。

测试（TDD，先红后绿）：

1. 命令捕获桩断言 upload 组装含 `--api-key`/`--api-issuer` 与 ipa 路径（凭据值不进断言输出）；
2. 凭据缺失路径：前置报错、未调用 altool；
3. 既有用例不回归。

**开源选型（REQ-20260909-015）**：自研（理由：修复点为既有 xcrun 命令加两个参数，无引入库的必要，引入成本高于自研）。

## 风险与边界

- altool 处于 Apple 弃用周期（仍可用）；若未来移除，切换 `xcrun iTMSTransporter` / Transporter 方案另行评估，本单只做最小修复；
- 凭据纪律：keyId/issuerId 值不写入看板数据、日志与错误信息（scrubSecrets 兜底）。

