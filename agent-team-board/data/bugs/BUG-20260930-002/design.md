# 设计 — BUG-20260930-002 beta locate/build 链路无法定位真实 Xcode 工程：pbxproj 发现与解析三重缺陷

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260929-004「针对 Apple 系应用，在发布模块中支持内测和上架流程」（`atb show` 核验存在，in-progress）——引入 `scripts/lib/beta-flow.mjs` beta 推送链路：`runBetaPush` 以 `config: {}` 调 `locateApp`（beta-flow.mjs:163），`pushBetaBuild` 向 `apple.build` 传 `projectPath: '.'`（beta-flow.mjs:409）；
- 关联：REQ-20260910-029（done）——`release-apple.mjs` 的 `locateApp`（472-487 行）与 `build`（561 行）由该需求引入，pbxproj「最小化解析」正则与真实 Xcode 工程格式不符。

## 根因分析

beta locate/build 链路对真实 Xcode 工程从未生效（此前仅模拟适配器验证），四层缺陷（在 cam-media-man 工程实测确认）：

1. **pbxproj 路径发现缺失**：`locateApp` 只在 `path.join(projDir, 'project.pbxproj')` 找文件（release-apple.mjs:476-477），`projDir = projectRoot + (config.projectPath || '.')`。beta 链路 `config` 为空 → 在仓库根找 `project.pbxproj`，而真实工程 pbxproj 位于 `*.xcodeproj/` 子目录 → `fs.existsSync` false → 直接返回空 targets；
2. **段落标记正则不符**：解析正则期望 `/* Begin PBXNativeTarget */`，真实 pbxproj 格式为 `/* Begin PBXNativeTarget section */`（project.pbxproj:245），正则 0 命中（实测命中 target 数 0）；
3. **Bundle ID 位置错误**：`PRODUCT_BUNDLE_IDENTIFIER` 位于 `XCBuildConfiguration` 段（project.pbxproj:703-822），不在 `PBXNativeTarget` 块内，块内正则提取必然为空；正确关联路径是 target 块的 `buildConfigurationList` GUID → `XCConfigurationList` 块的 `buildConfigurations` → `XCBuildConfiguration` 块；
4. **build 传参错误**：`pushBetaBuild` 写死 `projectPath: '.'` 传给 `xcodebuild -project .`（release-apple.mjs:561），xcodebuild 无法定位工程（应传 `.xcodeproj` 路径）。

用户现场：BLD-20260930-001（cam-media-man，标准 Xcode 工程）beta 推送在 locate 阶段即失败。

## 方案

`release-apple.mjs`：

- **pbxproj 发现**：新增 `findXcodeProject(projDir)`——`config.projectPath` 以 `.xcodeproj` 结尾或指向存在的 `project.pbxproj` 时直接用；否则在 projDir 一层目录内搜 `*.xcodeproj/project.pbxproj`（排除 build 目录），命中即用；找不到维持返回空 targets；
- **两遍解析替代块内单遍**：第一遍解析 `/* Begin PBXNativeTarget section */` 块取 `name` 与 `buildConfigurationList` GUID；第二遍解析 `XCBuildConfiguration` 段取 GUID → `PRODUCT_BUNDLE_IDENTIFIER` 映射；经 `XCConfigurationList` 段的 `buildConfigurations` 列表关联到 target（取 Release 配置优先，其次第一个）。提取为导出纯函数（如 `parsePbxprojTargets(text)`）便于测试；
- **build 传参**：`pushBetaBuild` 复用 locate 的 `.xcodeproj` 发现结果（或 beta-flow 侧 locate 后把工程路径带回），`xcodebuild -project` 传 `.xcodeproj` 路径。

测试（TDD，先红后绿）：测试新增真实格式 pbxproj 样本（含 `section` 标记、target → XCConfigurationList → XCBuildConfiguration 关联链、多 target），覆盖：

1. `parsePbxprojTargets` 解析出 target 名与 bundle id（app 与测试扩展区分）；
2. `findXcodeProject` 在含 `.xcodeproj` 子目录的临时目录命中、无工程目录返回 null；
3. `locateApp`（经 `createRealAdapter`）对临时工程返回非空 targets；
4. `pushBetaBuild` 组装的 `xcodebuild -project` 参数为 `.xcodeproj` 路径（可用命令捕获桩断言）。

**开源选型（REQ-20260909-015）**：评估过 npm 生态 pbxproj 解析库（如 pbxproj-dom、xcode npm 包），但本插件为零运行时依赖的脚本集，仅为读取 target 名与 bundle id 引入完整 pbxproj 写解析库不成比例；且本缺陷恰是"自造最小正则"未经真实格式验证所致，收敛为受真实样本测试覆盖的定点两遍解析，改动可控。自研理由：引入成本高于自研 / 无合适库（轻量只读场景）。

## 风险与边界

- pbxproj 无稳定官方文法，解析限定只读两个字段（target 名、PRODUCT_BUNDLE_IDENTIFIER），样本测试覆盖 Xcode 当前输出格式；格式变化时按样本回归；
- 多 target（app / watch / widget / 测试扩展）选取规则需明确：优先 `productType` 为 `com.apple.product-type.application` 的 target，同名冲突时取第一个；测试扩展与 watch 扩展不作为推送目标；
- `.xcworkspace`（Pods / 多包工程）本期不覆盖：发现不到 `.xcodeproj` 时如实报错提示，不静默降级；
- build 阶段真实执行 xcodebuild 归档耗时较长，测试仍以命令捕获桩验证参数组装，不做真实构建（遵循全局规则：不自动启动构建/模拟器，真实构建由人工在看板触发）。

