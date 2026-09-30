# BUG-20260930-004 beta 上传 altool 命令未传认证参数，AuthenticationFailure

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260929-004（引入 upload 的 altool 调用，未带认证参数；此前仅模拟适配器验证）
- 创建：2026-09-30T05:39:25.463Z

## 现象

使用方 cam-media-man 的 BLD-20260930-001 beta 推送走到 upload 阶段失败：

```
ERROR: [altool] Either JWT (--api-issuer and --api-key) or username and app
password (--username, --app-password and --provider-public-id) authentication
is required.
```

而 `~/.appstoreconnect/` 下凭据完整（config.json 含 keyId/issuerId，`private_keys/AuthKey_L7L3Y45XHR.p8` 存在）。

## 复现步骤

1. 凭据就绪的项目跑 beta 推送（构建、导出已成功）；
2. upload 阶段 `xcrun altool --upload-app -f <ipa> --type ios`（无认证参数）；
3. altool 报 AuthenticationFailure。

## 期望行为

upload 使用 ASC API Key 认证（`--api-key <keyId> --api-issuer <issuerId>`，key 文件由 altool 从 `~/.appstoreconnect/private_keys/` 等标准目录自动发现），上传成功。

## 验收标准

- 真实凭据下 beta 推送 upload 阶段通过认证并完成上传（人工验收）；
- 凭据缺失时 upload 前置校验明确报"ASC 凭据未配置"，不裸调 altool；
- keyId/issuerId 值不出现在看板数据、日志与错误信息中（凭据纪律）；
- 单元测试：命令组装断言（含 --api-key/--api-issuer 与 ipa 路径），凭据缺失路径报错；既有用例不回归。
