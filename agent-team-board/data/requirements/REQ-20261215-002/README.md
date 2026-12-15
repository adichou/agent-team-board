# REQ-20261215-002 ATB 支持 Swift 技术栈优化

- 状态：submitted（待人工接受）
- 创建：2026-12-15T00:13:04.736Z

## 描述

## 背景

atb-swift-lint 的 REQ-20261215-002 已通过完整 atb-lintest（56 项 Swift 用例），但看板未能合回。规格映射只识别 code-ref-js，合回验证又按 JavaScript 解析引用里的 .swift 文件，导致「扩展名与语言不符」。另见 atb-swift-lint 的 BUG-20261214-001，Swift 包的合回后全量验证曾错误执行 npm test。

## 规格

1. SPEC-01 支持 Swift 用例引用。分析、开发上报和规格映射识别 code-ref-swift，保留测试文件与方法的对应关系。支持同一条目中的合法多语言引用，按各自语言校验。
2. SPEC-02 支持合回前与合回后的 Swift 关联用例。SwiftPM 项目根据登记的 Swift 测试方法运行 swift test --filter，支持同名方法的可定位区分。验证真实发现并执行了目标用例，空匹配、编译失败或断言失败应有可定位诊断。
3. SPEC-03 按项目技术栈执行全量验证。优先使用项目明确配置的验证命令。具备 atb-lintest 的 Swift 包可用 swift package --disable-sandbox atb-lintest，普通 Swift 包使用 swift test。将真实退出码与输出记录到看板，保留 Node 项目的现有行为。

## 验收标准

- 用带 SPEC 编号和 code-ref-swift 的 SwiftPM 夹具走通规格映射、开发上报、合回前验证及合回后复验，记录显示所登记的 Swift 用例实际执行。
- 覆盖 Swift 合法引用、错误扩展名、未知方法、零测试匹配、构建失败、测试失败及通过的对照。Swift 项目不会再走 npm test，Node 项目继续正常验证。
- 用真实的 atb-swift-lint REQ-20261215-002 核对上报和挂起重试入口，确认原有语言不匹配阻塞已消失。

## 验收标准

- [ ] （待补充）
