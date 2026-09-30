# 设计 — BUG-20260930-001 ASC 凭据读取不兼容下划线字段名与 ~ 前缀私钥路径

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260910-029「新增发布模块：Git 远端与 Apple App Store 发布流水线」（`atb show` 核验存在，状态 done）。排查过程：`scripts/lib/release-apple.mjs` 头部注释标注源单 REQ-20260910-029；该需求引入 `readAscCredentials`（scripts/lib/release-apple.mjs:452-458），凭据字段只实现驼峰 `keyId` / `issuerId` 读取，私钥路径只支持 `keyFile` / `key_path` / `privateKeyPath` 直接传给 `fs.existsSync`，未考虑 `~` 前缀展开与相对路径解析。

## 根因分析

`createRealAdapter` 内 `readAscCredentials`（scripts/lib/release-apple.mjs:452-458）三层不兼容：

1. **字段名**：只读 `cfg.keyId` / `cfg.issuerId`（驼峰）。社区 ASC 工具（App Store Connect API 生态、fastlane 等）的 config 普遍采用 `key_id` / `issuer_id` / `key_path` 下划线命名，读取时 `!cfg.keyId || !cfg.issuerId` 判定失败返回 `null`；
2. **`~` 前缀路径**：`key_path` 值 `~/.appstoreconnect/AuthKey_XXX.p8` 直接传 `fs.existsSync`，Node 不展开 `~`，永远判定文件不存在；
3. **相对路径**：相对路径按进程 cwd 解析而非 config.json 所在目录，行为不可预期。

用户环境 `~/.appstoreconnect/config.json` 恰好同时命中 1 + 2，导致使用方项目 cam-media-man 的 BLD-20260930-001 beta 流程 env-credentials 阶段失败。

## 方案

在 `readAscCredentials` 中：

- 字段别名：`keyId = cfg.keyId || cfg.key_id`，`issuerId = cfg.issuerId || cfg.issuer_id`；
- 提取路径解析为导出纯函数 `resolveAscKeyPath(ascConfigPath, keyPath)`：`~` / `~/` 前缀展开到 `os.homedir()`；相对路径按 `path.dirname(ascConfigPath)` 解析；绝对路径原样返回；空值返回 `null`；
- 既有 `keyFile` / `key_path` / `privateKeyPath` 字段优先级与内联 `key` / `privateKey` 兜底行为不变。

测试（TDD，先红后绿）：`scripts/tests/release-apple.test.mjs` 新增用例——

1. `resolveAscKeyPath` 三种路径形态 + 空值；
2. 临时目录构造下划线字段 + 相对 `key_path` 的 config.json，`createRealAdapter({ ascConfigPath }).checkCredentials()` 返回 `configured: true`；
3. 字段缺失时仍返回 `configured: false`。

**临时绕过（已在用户侧实施，不依赖本单）**：`~/.appstoreconnect/config.json` 已补充驼峰别名字段 `keyId` / `issuerId` 并将 `keyFile` 规范化为绝对路径（原下划线字段保留、凭据值未动，原文件备份为 `config.json.bak-20260930`）；`checkCredentials` 已验证 `configured: true`。本单修复落地后 config 可恢复纯下划线原格式。

**开源选型（REQ-20260909-015）**：自研（理由：对既有模块内 8 行读取逻辑的字段别名与路径规范化，改动点为纯 Node 内置 path/os 处理，无合适库引入的必要，引入成本高于自研）。

## 风险与边界

- `~` 展开仅处理前缀 `~/` 与裸 `~`，不做 shell 级 tilde-expansion（如 `~user/`），与主流工具行为一致；
- 相对路径解析锚定 config.json 所在目录，属行为变更：原先相对路径几乎必然解析失败（cwd 依赖），无兼容性负担；
- 凭据内容依旧只在内存中用于生成 JWT，不进入看板数据与日志（沿用源单语义边界）。

