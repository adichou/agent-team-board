# BUG-20260930-001 ASC 凭据读取不兼容下划线字段名与 ~ 前缀私钥路径

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-09-30T01:48:39.482Z

## 现象

BLD-20260930-001（cam-media-man 项目）beta 流程报『ASC 凭据未配置：config.json 缺少 keyId / issuerId / 私钥』，但 ~/.appstoreconnect/config.json 实际已有完整凭据（key_id/issuer_id/key_path 下划线命名，key_path 为 ~ 前缀路径）。根因：scripts/lib/release-apple.mjs 的 readAscCredentials 只认驼峰 keyId/issuerId，key 路径不展开 ~ 也不按 config 目录解析相对路径。社区 ASC 工具普遍采用下划线命名，应兼容。临时绕过（已实施）：已在 config.json 补充驼峰别名字段并将 keyFile 规范化为绝对路径（原字段保留），checkCredentials 已通过。本单在插件源仓库看板登记（此前误登记在 cam-media-man 项目看板，已迁移）。

## 复现步骤

1.

## 期望行为
