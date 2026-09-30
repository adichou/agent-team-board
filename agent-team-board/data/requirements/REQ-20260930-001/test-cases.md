# 测试用例 — REQ-20260930-001 beta 推送 export 阶段缺省自动生成 ExportOptions（显式文件优先）

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| C1 | parsePbxprojTargets 解析所选 target 的 DEVELOPMENT_TEAM / CODE_SIGN_STYLE（Release 配置优先；缺 style 回落 automatic） | 高 | 通过 |
| C2 | deriveDefaultExportOptions：缺省生成内容含 method / signingStyle / teamID / uploadSymbols=true / destination=export；method 按 xcodebuild 版本取 app-store-connect（Xcode ≥ 15.3）/ app-store（旧版） | 高 | 通过 |
| C3 | deriveDefaultExportOptions：DEVELOPMENT_TEAM 缺失 / 工程不可解析 → 明确报错（提示补显式 ExportOptions.plist 或工程签名配置），不静默生成 | 高 | 通过 |
| C4 | 真实适配器 build（exportOptions 注入）：缺省 ExportOptions 写入构建临时目录（与 xcarchive 同目录，beta 目录名 atb-release-xc-beta-*），export 命令实际引用该文件且内容含五键 | 高 | 通过 |
| C5 | 显式优先：项目根存在 ExportOptions.plist 时 pushBetaBuild 透传显式路径（不生成、不改写）；显式文件内容原样使用 | 高 | 通过 |
| C6 | pushBetaBuild 端到端（命令桩）：无显式文件 → 自动生成并走通 export（产出 ipa、上传成功）；上传成功后本次构建临时目录被清理，使用方项目根不新增任何文件 | 高 | 通过 |
| C7 | pruneBetaBuildDirs：失败遗留目录保留最近一次供排查，更早的清理（只动 atb-release-xc-beta-*，不动发布流水线产物目录 atb-release-xc-\<ts\>） | 中 | 通过 |
| C8 | 回归：既有 release-apple / beta-flow（req-20260929-004、bug-20260930-002 等）用例不回归 | 高 | 通过 |
