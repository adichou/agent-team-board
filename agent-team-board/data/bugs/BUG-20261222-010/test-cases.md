# 测试用例 — BUG-20261222-010

## 用例统计

- 总数：3 项预期行为（EXPECT-01 ～ EXPECT-03），4 个新登记红灯用例（EXPECT-01 → SC-01、SC-02；EXPECT-02 → SC-03；EXPECT-03 → SC-04），全部为有效断言红灯——当前实现的判定不读 pbxproj，真实声明判不出 v2。
- 文件与方法：
  - `scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs`：`testXcodeOnlyPbxprojLocalLitenviReferenceEntersV2`（SC-01）、`testXcodeOnlyPbxprojRemoteLitenviReferenceEntersV2`（SC-02）、`testToolManifestWithXcodeprojLocalReferenceEntersV2`（SC-03）、`testCommentsUnrelatedNamesKeepOriginalVerdict`（SC-04）。
- 入口与分区：bin 分区（scripts/tests/bin/loop/），经 `i_createMockAgent` 宿主终端工具完整执行 atb.mjs（atb refine next 与 atb loop prompt）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git 内存实现）；独立观测为两条公开入口的命令输出原文（「litenvi 引入判定」行）。
- 夹具口径：pbxproj 夹具按真实样例 cam-media-man.xcodeproj/project.pbxproj 的结构仿造（XCLocalSwiftPackageReference / XCRemoteSwiftPackageReference / XCSwiftPackageProductDependency 节，quoted 与 unquoted relativePath 并存，真实声明混在无关引用中）；项目世界默认不带 package.json——litenvi 判定信号只来自夹具清单本身；SC-04 的三个世界在同一测试内顺序装配，真实临时目录与 node_modules 链接在内存卷卸载态经门面直通创建，卷随重装清空互不串场，lite-process 世界随装配切换 cwd。
- 用例影响：本单新增 1 个用例文件、4 例；无既有用例修订。受影响面核查：`stack-aware-prompts-req-20261216-008.test.mjs` 与 `lang-router-req-20261218-002.test.mjs` 等既有提示词 / 识别用例不读 pbxproj、不依赖「仅 pbxproj 声明」形态，判定扩展不改其输入与断言（不受影响；修复后随回归复跑核对）。
- 实现前红绿结果（2026-12-22，本单工作区）：4 例全部真实执行为有效断言红灯（node --test 退出码非 0、ERR_ASSERTION，红灯落点均为「应判 v2 模式」断言）——SC-01 红在仅 Xcode 工程 + 本地引用判 v1；SC-02 红在远程引用判 v1；SC-03 红在并存形态判 v1；SC-04 红在翻转对照世界（护栏断言「注释 / 无关名称沿用 v1」当前即绿，随本例一并锁定）。lint：`npx eslint scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs --max-warnings 0` 0 错误 0 警告。
- 实现后复跑（2026-12-22，开发收口前，本单工作区）：本单 4 例转绿（同命令 4 pass / 0 fail；单跑循环 3 遍全 4/4，与两个护栏文件同批并行跑 14/14）；护栏 `scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`（提示词装配）与 `scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs`（技术栈识别，含 SC-02-04 损坏清单短路锁定断言）合计 10 pass / 0 fail；lint 对改动文件 `scripts/lib/litenvi-policy.mjs` 与本单用例文件 `--max-warnings 0` 退出码 0。
- 执行命令（在本单工作区执行）：
  - 红灯用例：`node --test scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs`
  - lint：`npx eslint scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs --max-warnings 0`
- 未覆盖范围：
  - UC-01 登记校验门槛的翻转不设独立红灯：refine done 红灯核验（refine-store.mjs → i_verifyRefineTests）与开发上报用例登记门槛（atb.mjs / batch.mjs → i_checkCaseRegistration）的 litenviEnabled 实参都取自同一判定入口 `i_effectiveLitenviEnabled`，随判定修复自动一致；分析阶段构造「refine done 真实执行」的完整前置世界（可执行红灯样例 + 文档提交 + 命令边界核验）成本高，判定行为已由提示词观测面锁定，开发阶段按开发侧合同验证门槛放行。
  - UC-02 子目录 .xcodeproj 与 .xcworkspace 不在判定范围（design.md 边界）：真实案例为根级工程；该形态出现真实案例时另行扩展，本轮不造无归属的规格。

## 具体用例

### EXPECT-01 仅 Xcode 工程实际声明 litenvi-swift 包引用时判 v2 且分析开发提示一致

仅 Xcode 工程实际声明 litenvi-swift 包引用时判 v2 且分析开发提示一致：只有 Xcode 工程的项目（package.json 与 Package.swift 缺失或均未声明 litenvi 依赖）也按 Xcode 工程的实际声明判定：判定读取项目根目录下各 .xcodeproj 的 project.pbxproj，实际声明 litenvi-swift 包引用（本地 XCLocalSwiftPackageReference 的 relativePath 末段目录名为 litenvi-swift，或远程 XCRemoteSwiftPackageReference 的 repositoryURL 末段名去 .git 与结尾斜杠后为 litenvi-swift）即生效 v2，atb refine next 与 atb loop prompt 的「litenvi 引入判定」行均按 v2 装配并标注 Swift 技术栈。

##### SC-01 仅 Xcode 工程声明本地 litenvi-swift 包引用进入 v2 且提示一致

- 对应预期行为：EXPECT-01。
- 前置数据：内存 Git 项目——根目录只有 cam-media-man.xcodeproj/project.pbxproj（XCLocalSwiftPackageReference "../litenvi-swift"，与无关本地包 ../CamMediaKit、无关远程包 SwiftLintPlugins 及产品依赖并存），无 package.json、无 Package.swift；看板一条 accepted 的 Bug 条目。
- 操作：模拟 Agent 执行 atb refine next，再执行 atb loop prompt。
- 预期：refine next 退出码 0，「litenvi 引入判定」行为 v2 模式且技术栈标注含 Swift；loop prompt 的判定行同样为 v2 模式。当前实现判 v1（判定不读 pbxproj），本例红灯。
- 独立观测：两条命令的退出码与输出原文。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs",
  "method": "testXcodeOnlyPbxprojLocalLitenviReferenceEntersV2"
}
```

##### SC-02 仅 Xcode 工程声明远程 litenvi-swift 包引用进入 v2

- 对应预期行为：EXPECT-01。
- 前置数据：同 SC-01 的世界形态，pbxproj 的包引用只有 XCRemoteSwiftPackageReference（repositoryURL = "https://github.com/adichou/litenvi-swift.git"，末段名去 .git 后为 litenvi-swift），无本地 litenvi-swift 引用。
- 操作：模拟 Agent 执行 atb refine next。
- 预期：退出码 0，「litenvi 引入判定」行为 v2 模式且技术栈含 Swift。当前实现判 v1，本例红灯。
- 独立观测：命令退出码与输出原文。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs",
  "method": "testXcodeOnlyPbxprojRemoteLitenviReferenceEntersV2"
}
```

### EXPECT-02 工具 Package.swift 与 Xcode 工程并存时 pbxproj 声明不被屏蔽

工具 Package.swift 与 Xcode 工程并存时 pbxproj 声明不被屏蔽：同时有工具 Package.swift 与 .xcodeproj 的项目，Package.swift 不声明 litenvi-swift（工具清单）而 project.pbxproj 实际声明 litenvi-swift 时同样生效 v2——package.json、Package.swift、project.pbxproj 任一处命中 litenvi 依赖即 v2，互不屏蔽；真实案例 cam-media-man 的 iOS 测试消费 litenvi-swift，按 v2 装配分析与开发。

##### SC-03 工具 Package.swift 与 Xcode 工程并存时判 v2

- 对应预期行为：EXPECT-02。
- 前置数据：cam-media-man 形态——根 Package.swift 为工具清单（CamMediaManTooling，仅依赖 ../atb-swift-lint）+ cam-media-man.xcodeproj/project.pbxproj 声明 "../litenvi-swift"；无 package.json。
- 操作：模拟 Agent 执行 atb refine next。
- 预期：退出码 0，「litenvi 引入判定」行为 v2 模式且技术栈含 Swift（Package.swift 的未声明不屏蔽 pbxproj 的实际声明）。当前实现只看 Package.swift，判 v1，本例红灯。
- 独立观测：命令退出码与输出原文。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs",
  "method": "testToolManifestWithXcodeprojLocalReferenceEntersV2"
}
```

### EXPECT-03 只有注释、无关名称或未声明依赖的工程沿用原判定

只有注释、无关名称或未声明依赖的工程沿用原判定：pbxproj 注释文本不参与判定；引用的末段名不是 litenvi-swift（如 ../CamMediaKit、名称相近的 ../litenvi-swift-kit）或工程未声明该依赖时，判定沿现行清单推导口径（默认 v1）不变；pbxproj 缺失或不可读按未声明处理，不在提示词装配层报错。

##### SC-04 注释、无关名称沿用 v1 且真实声明才翻转

- 对应预期行为：EXPECT-03。
- 前置数据：三个项目世界依次为——① pbxproj 的 litenvi-swift 字样（含 relativePath 原文）只在块注释里、实际只声明 ../CamMediaKit；② 只声明 ../CamMediaKit、名称相近的 ../litenvi-swift-kit 与无关远程包 SwiftLintPlugins；③（翻转对照）实际声明 "../litenvi-swift"。
- 操作：三个世界各自执行 atb refine next。
- 预期 1（护栏）：① 的判定行为「项目清单未声明 litenvi 依赖（v1 模式）」且判定行不出现 v2——注释字样不得翻转判定（当前即绿，随本例锁定，防修复按全文子串匹配误翻）。
- 预期 2（护栏）：② 的判定行为同 v1——末段名不是 litenvi-swift 的引用（含相近名）不算声明。
- 预期 3（红灯断言）：③ 同一识别规则下真实声明判 v2 模式（当前判 v1，红灯落点，证明护栏世界不是因判定失效而恒 v1）。
- 独立观测：三次领取的退出码与输出原文。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs",
  "method": "testCommentsUnrelatedNamesKeepOriginalVerdict"
}
```
