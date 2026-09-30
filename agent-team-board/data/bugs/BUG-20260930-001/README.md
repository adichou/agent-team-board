# BUG-20260930-001 ASC 凭据读取不兼容下划线字段名与 ~ 前缀私钥路径

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260910-029（「新增发布模块：Git 远端与 Apple App Store 发布流水线」，引入 ASC 凭据读取逻辑，仅支持驼峰 keyId/issuerId，未兼容下划线字段与 `~` 前缀路径）
- 创建：2026-09-30T01:48:39.482Z

## 现象

使用方项目 cam-media-man 的 BLD-20260930-001 beta 流程（env-credentials 阶段）报『ASC 凭据未配置：config.json 缺少 keyId / issuerId / 私钥』，但用户 `~/.appstoreconnect/config.json` 实际已有完整凭据（`key_id` / `issuer_id` / `key_path` 下划线命名，`key_path` 值为 `~/` 前缀路径）。凭据本身有效，纯属插件读取不兼容。

## 复现步骤

1. `~/.appstoreconnect/config.json` 采用社区常见的下划线命名（`key_id` / `issuer_id` / `key_path`），`key_path` 为 `~/.appstoreconnect/AuthKey_XXX.p8` 形式；
2. 在 Status Board 对任意版本执行 beta（Apple）发布；
3. env-credentials 阶段报『ASC 凭据未配置：config.json 缺少 keyId / issuerId / 私钥』。

## 期望行为

- `readAscCredentials` 同时识别驼峰（`keyId` / `issuerId` / `keyFile`）与下划线（`key_id` / `issuer_id` / `key_path`）字段名；
- 私钥路径支持 `~` 前缀展开与相对路径（相对 config.json 所在目录解析）；
- 使用标准下划线格式 config.json 时 `checkCredentials` 返回 `configured: true`。

## 验收标准

- 以纯下划线 + `~` 路径格式的 config.json 运行 beta 流程，凭据校验通过，不再报『ASC 凭据未配置』；
- 既有驼峰字段 + `keyFile` / 内联 `key` 的配置行为不回归；
- `scripts/tests/release-apple.test.mjs` 新增覆盖字段别名与三种路径形态的用例并通过。

## 关联

- 使用方现场与临时绕过记录：cam-media-man 项目看板原误登记条目 BUG-20260930-003（已删除并迁移至本单）；
- 临时绕过（不依赖本单）：config.json 已补驼峰别名字段并将 `keyFile` 规范化为绝对路径（原字段保留，备份 `config.json.bak-20260930`），`checkCredentials` 已通过，使用方 beta 流程可重试。
