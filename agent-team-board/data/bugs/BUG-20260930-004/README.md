# BUG-20260930-004 beta 上传 altool 命令未传认证参数，AuthenticationFailure

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-09-30T05:39:25.463Z

## 现象

使用方 cam-media-man BLD-20260930-001 现场实证：beta 推送走到 upload 阶段，altool 报 'Either JWT (--api-issuer and --api-key) or username and app password authentication is required'。根因：release-apple.mjs 的 upload 实现为 xcrun altool --upload-app -f <ipa> --type ios，未传任何认证参数；altool 的 private_keys 自动发现仅在显式指定 --api-key <KEYID>（不带路径）时生效，完全不传参数直接失败。修复：upload 从 readAscCredentials 已有凭据取 keyId/issuerId，追加 --api-key <keyId> --api-issuer <issuerId>（altool 将自动在 ~/.appstoreconnect/private_keys 等目录发现 AuthKey_<KEYID>.p8；该目录现状已存在）。凭据值不落盘、不进日志（同源单纪律）。与 BUG-20260930-003（makeAscJwt DER 401）同属 REQ-20260929-004 引入、此前仅经模拟适配器验证的真实链路缺陷。

## 复现步骤

1.

## 期望行为
