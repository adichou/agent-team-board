# BUG-20261222-010 Xcode 工程仅在 project.pbxproj 声明 litenvi-swift 时可能被判为 v1

- 状态：accepted（AI 分析完善中）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T04:50:12.914Z

## 问题现象

ATB 的 Swift v1/v2 判定只读 package.json 与根 Package.swift，不读 Xcode 工程：项目仅在 project.pbxproj 里实际声明 litenvi-swift 包引用（本地 XCLocalSwiftPackageReference 或远程 XCRemoteSwiftPackageReference）时，判定看不到这条声明，按「项目清单未声明 litenvi 依赖」落入 v1。真实案例 cam-media-man：根 Package.swift 是工具清单（CamMediaManTooling，仅依赖 ../atb-swift-lint），cam-media-man.xcodeproj/project.pbxproj 经 XCLocalSwiftPackageReference 声明 ../litenvi-swift，其 iOS 测试真实消费 litenvi-swift 的 LiteUITesting——按理应为 v2（litenvi 测试驱动），实际被判 v1，分析提示、开发提示与登记校验合同都按 v1 装配。

代码级定位（2026-12-22 分析复核）：

- 判定入口 `scripts/lib/litenvi-policy.mjs` 的 `f_litenviEnabledFromManifest`：Node 看 package.json 的包名与依赖声明，Swift 只看根 Package.swift 的包名与 .package 声明（经 lang-router 静态路由的 swift package-info 栈能力），没有任何 pbxproj 读取路径。
- 技术栈识别（lang-router 的 `i_getLanguages`）把根目录 .xcodeproj / .xcworkspace 算作 Swift 标记，但「识别为 Swift」与「读到 Swift 侧 litenvi 声明」是两条路——后者从不看 pbxproj。
- 生效判定 `i_effectiveLitenviEnabled` 的全部消费方共用这一入口：分析领取提示（atb refine next）与开发调度提示词（atb loop prompt）、refine done 红灯核验门槛（refine-store.mjs）、开发上报用例登记门槛（atb.mjs / batch.mjs）、设置页「当前生效」展示、模式切换代办方向判定（调用链见 design.md）。

## 本轮实测证据（2026-12-22）

- cam-media-man（只读取证）：判定 `effective=false`（mode v1、source manifest），领取提示行为「litenvi 引入判定：项目清单未声明 litenvi 依赖（v1 模式）。」；其 pbxproj 第 558 行 packageReferences、1377-1381 行 XCLocalSwiftPackageReference 节声明 ../litenvi-swift，1398 行起 XCSwiftPackageProductDependency 消费其产品（LiteTask、LiteFileManager、LiteStoreKit 等）。
- 夹具复现：红灯用例 `scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs` 造出「仅 Xcode 工程」与「工具 Package.swift + .xcodeproj」两类世界，领取提示均为 v1，与本 Bug 一致（登记见 test-cases.md）。

## 复现步骤

1. 准备项目：根目录没有 package.json，只有 `cam-media-man.xcodeproj/project.pbxproj`（可再配一份不声明 litenvi-swift 的工具 Package.swift）；pbxproj 里 XCLocalSwiftPackageReference 声明 `"../litenvi-swift"`。
2. 在项目根执行 `atb loop prompt`（或领取看板条目执行 `atb refine next`）。
3. 观察输出中的「litenvi 引入判定」行：实际为「项目清单未声明 litenvi 依赖（v1 模式）」，而项目实际声明了 litenvi-swift，应为 v2。
4. 真实案例 cam-media-man 实测 2026-12-22 判定 v1；其 iOS 测试真实消费 litenvi-swift 的 LiteUITesting，分析 / 开发按 v1 口径工作，登记合同错选。

## 预期行为

### EXPECT-01 仅 Xcode 工程实际声明 litenvi-swift 包引用时判 v2 且分析开发提示一致

只有 Xcode 工程的项目（package.json 与 Package.swift 缺失或均未声明 litenvi 依赖）也按 Xcode 工程的实际声明判定：判定读取项目根目录下各 .xcodeproj 的 project.pbxproj，实际声明 litenvi-swift 包引用（本地 XCLocalSwiftPackageReference 的 relativePath 末段目录名为 litenvi-swift，或远程 XCRemoteSwiftPackageReference 的 repositoryURL 末段名去 .git 与结尾斜杠后为 litenvi-swift）即生效 v2，atb refine next 与 atb loop prompt 的「litenvi 引入判定」行均按 v2 装配并标注 Swift 技术栈。

### EXPECT-02 工具 Package.swift 与 Xcode 工程并存时 pbxproj 声明不被屏蔽

同时有工具 Package.swift 与 .xcodeproj 的项目，Package.swift 不声明 litenvi-swift（工具清单）而 project.pbxproj 实际声明 litenvi-swift 时同样生效 v2——package.json、Package.swift、project.pbxproj 任一处命中 litenvi 依赖即 v2，互不屏蔽；真实案例 cam-media-man 的 iOS 测试消费 litenvi-swift，按 v2 装配分析与开发。

### EXPECT-03 只有注释、无关名称或未声明依赖的工程沿用原判定

pbxproj 注释文本不参与判定；引用的末段名不是 litenvi-swift（如 ../CamMediaKit、名称相近的 ../litenvi-swift-kit）或工程未声明该依赖时，判定沿现行清单推导口径（默认 v1）不变；pbxproj 缺失或不可读按未声明处理，不在提示词装配层报错。

### 界面设计

不涉及界面改动：本单只改 v1/v2 判定的声明读取来源（新增 project.pbxproj 一路），不改看板页面布局与控件；设置页「当前生效」展示沿用 `i_litenviPartitionView` 现行为，仅随判定结果自然变化。

#### 界面展示

不涉及界面改动。

## 规格

- **EXPECT-01 仅 Xcode 工程实际声明 litenvi-swift 包引用时判 v2 且分析开发提示一致**：只有 Xcode 工程的项目（package.json 与 Package.swift 缺失或均未声明 litenvi 依赖）也按 Xcode 工程的实际声明判定：判定读取项目根目录下各 .xcodeproj 的 project.pbxproj，实际声明 litenvi-swift 包引用（本地 XCLocalSwiftPackageReference 的 relativePath 末段目录名为 litenvi-swift，或远程 XCRemoteSwiftPackageReference 的 repositoryURL 末段名去 .git 与结尾斜杠后为 litenvi-swift）即生效 v2，atb refine next 与 atb loop prompt 的「litenvi 引入判定」行均按 v2 装配并标注 Swift 技术栈。
- **EXPECT-02 工具 Package.swift 与 Xcode 工程并存时 pbxproj 声明不被屏蔽**：同时有工具 Package.swift 与 .xcodeproj 的项目，Package.swift 不声明 litenvi-swift（工具清单）而 project.pbxproj 实际声明 litenvi-swift 时同样生效 v2——package.json、Package.swift、project.pbxproj 任一处命中 litenvi 依赖即 v2，互不屏蔽；真实案例 cam-media-man 的 iOS 测试消费 litenvi-swift，按 v2 装配分析与开发。
- **EXPECT-03 只有注释、无关名称或未声明依赖的工程沿用原判定**：pbxproj 注释文本不参与判定；引用的末段名不是 litenvi-swift（如 ../CamMediaKit、名称相近的 ../litenvi-swift-kit）或工程未声明该依赖时，判定沿现行清单推导口径（默认 v1）不变；pbxproj 缺失或不可读按未声明处理，不在提示词装配层报错。

## 验收说明

1. 真实案例 cam-media-man 形态：修复后 atb refine next / atb loop prompt 的「litenvi 引入判定」行判 v2 且标注 Swift（EXPECT-01 / EXPECT-02，SC-01 ～ SC-03）。
2. 仅 Xcode 工程的本地引用与远程引用都翻转（EXPECT-01，SC-01 / SC-02）。
3. 注释、无关名称（含相近名 ../litenvi-swift-kit）、未声明依赖的工程判定行为不变（EXPECT-03，SC-04 护栏断言）；同一识别规则下真实声明仍翻转（SC-04 对照断言，防「恒 v1」退化）。
4. 一致性：refine done 红灯核验门槛、开发上报用例登记门槛、设置页「当前生效」展示与代办方向判定共用同一判定入口 `i_effectiveLitenviEnabled`，随判定修复自动一致（调用链见 design.md；登记校验侧不设独立红灯，理由见 test-cases.md 未覆盖范围 UC-01）。
