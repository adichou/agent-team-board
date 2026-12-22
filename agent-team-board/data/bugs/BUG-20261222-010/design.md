# 设计 — BUG-20261222-010 Xcode 工程仅在 project.pbxproj 声明 litenvi-swift 时可能被判为 v1

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261031-001（经 `atb list` 核验真实存在；证据见下方排查过程）。

排查过程：

1. 判定实现在 `scripts/lib/litenvi-policy.mjs` 的 `f_litenviEnabledFromManifest`，注释即写明「Swift 看 Package.swift」。
2. git 历史（`git log -S "Package.swift" -- scripts/lib/litenvi-policy.mjs`）：清单推导口径由 REQ-20261031-001 引入——提交 a0f2aa9ef 建立 litenvi 策略模块与按栈提示词，提交 5fa738873 落定 `f_litenviEnabledFromManifest`（注释「Swift 以 Package.swift 声明 litenvi-swift 为准」）。从引入起判定就只读 package.json 与 Package.swift，从未覆盖 project.pbxproj。
3. 后续条目沿用该口径未扩大：REQ-20261213-002（Package.swift 声明精确匹配、剥注释）、REQ-20261214-004（生效模式与人工指定值）、REQ-20261218-002/003（stack-support 迁移，Package.swift 读取收进 swift package-info 栈能力）。
4. 佐证：REQ-20261214-004 的 README 写「Swift 看 Package.swift（或 Xcode 工程）」，与实现不符——Xcode 工程只参与技术栈识别（lang-router `i_getLanguages` 的 .xcodeproj 标记），不参与 litenvi 依赖判定；REQ-20261031-001 时期的提示词文案也已写「SwiftPM（Package.swift 或 Xcode 的包依赖配置）引入 litenvi-swift」。即「Xcode 工程声明 litenvi-swift」自引入起就是文案承诺过的支持形态，判定实现一直缺这一路。

## 根因分析

- 判定链：`i_effectiveLitenviEnabled`（litenvi-policy.mjs）→ 未人工指定时 `f_litenviEnabledFromManifest` → js / swift 栈 package-info（经 lang-router 静态路由取栈对象）只读根 package.json 与根 Package.swift。project.pbxproj 不在任何读取路径上，「仅 pbxproj 声明」的 v2 信号全部丢失（真实案例 cam-media-man 实测判 v1）。
- 调用链上全部消费方共用 `i_effectiveLitenviEnabled` 单一入口，修复判定即全部一致：
  1. `i_litenviInstructions` / `i_applyLitenviPrompt`：分析领取提示（atb refine next）与开发调度提示词（atb loop prompt）的 v1/v2 装配；
  2. refine done 红灯核验门槛的 litenviEnabled 实参（scripts/lib/refine-store.mjs → i_verifyRefineTests）；
  3. 开发上报用例登记门槛的 litenviEnabled 实参（scripts/atb.mjs 的 report 入口、scripts/lib/batch.mjs）；
  4. `i_litenviPartitionView`：设置页「当前生效」模式与来源展示；
  5. `i_litenviRequirementResult`：V1/V2 切换的代办需求方向判定。
- 同类使用点排查（四道固定检查·步骤四）：refine-verification.mjs 在 litenviEnabled 传 null 时的兜底分支自行读 package.json 查 litenvi-node——现行 CLI 调用方均传布尔生效值，该兜底分支不生效，不属本单调用链上的缺陷点，不在本单改动；后续若启用该兜底需按本单口径对齐。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

本单不引入开源库：判定只需在 pbxproj 文本里剥注释后读两类声明块的路径字段（本地 relativePath、远程 repositoryURL），与现行 Package.swift 剥注释单趟扫描同量级；引入 plist / xcodeproj 解析库成本远高于自研，且判定须沿用策略层的宽松读口径（清单缺失或损坏按未引入，不抛错）。

实现（不新增公共接口，全部收在 `scripts/lib/litenvi-policy.mjs` 私有函数）：

1. 新增私有函数 `f_xcodeprojDeclaresLitenvi(projectRoot)`：
   - 枚举项目根目录下的 .xcodeproj 目录（readdirSync 失败按无工程处理，不抛错），各读其中 project.pbxproj（缺失或不可读按未声明处理，宽松读与清单口径一致）；
   - 剥注释（/* */ 支持嵌套、// 行注释），字符串字面量保留——relativePath / repositoryURL 的值就在引号里；
   - 扫 `isa = XCLocalSwiftPackageReference` 块读 relativePath、`isa = XCRemoteSwiftPackageReference` 块读 repositoryURL（值带引号与不带引号两种真实写法都识别，cam-media-man 两种并存）；
   - 末段名匹配：取路径末段（忽略结尾斜杠、去 .git 后缀）精确等于 litenvi-swift 才算声明——与 swift package-info 的 url / path 依赖名提取口径一致（../litenvi-swift-kit 等相近名称不算）；
   - 任一工程命中返回 true。
2. `f_litenviEnabledFromManifest` 在现有 package.json / Package.swift 判定之外并列调用 `f_xcodeprojDeclaresLitenvi`，任一命中即 v2（清单任一处命中即 v2，互不屏蔽）。
3. 判定只读 pbxproj，不写任何文件；不修改 stack-support 契约（arch/stack-public-api.json 无新增）、不改 lang-router 门面导出，开发阶段无公共接口变更。

## 风险与边界

- 兼容与迁移说明：判定翻转只影响「人工未指定模式（任务设置 litenvi.enabled 为 null）且 package.json / Package.swift 未声明而 pbxproj 声明」的项目——下一次创建的分析 / 开发任务起按 v2 装配：分析登记红灯用例（code-ref-js / code-ref-swift，JS 回调具名）、开发按 lint + 本单关联用例验证，不再按 v1 只补文档。已在 v1 口径下完成收口的条目不追溯重跑；人工指定（enabled=true / false）优先级不变，人工指定 V1 的项目行为不变。无需数据迁移：看板存储、条目与工作区机制、技能文件均不变。
- 判定范围边界：只扫项目根目录下的 .xcodeproj（多个工程并存时逐个扫描，任一命中即 v2），不扫子目录工程与 .xcworkspace（见 test-cases.md 未覆盖范围 UC-02；真实案例为根级工程，出现真实嵌套案例再扩展）；XCSwiftPackageProductDependency 的产品名（LiteUITesting 等）不参与匹配——产品经 `package = <uuid>` 指向包引用对象，声明以包引用本体（relativePath / repositoryURL）为准。
- 修复后相关项目的验证口径变化：v2 项目的分析登记红灯用例、开发以 lint + 关联用例为交付证据；用例登记与上报核对门槛由同一生效判定驱动，自动对齐，无需单独开关。
- 现有测试护栏：提示词装配（scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs）与技术栈识别（scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs）等既有用例应保持全绿——判定扩展不改既有识别口径与提示词结构。

## 实施记录（2026-12-22，开发阶段）

按「方案」节落地，全部收在 `scripts/lib/litenvi-policy.mjs` 私有函数，无公共接口变更（`arch/stack-public-api.json` 无新增、lang-router 门面导出未动）：

1. 新增私有函数 `f_xcodeprojDeclaresLitenvi(projectRoot)`：枚举项目根目录下 `.xcodeproj`（`readdirSync` 失败按无工程处理），逐个读 `project.pbxproj`（缺失或不可读按未声明处理）；剥注释（`/* */` 支持嵌套、`//` 行注释，先识别字符串再判注释——repositoryURL 的 `https://` 不会被行注释规则吃掉）后，扫 `isa = XCLocalSwiftPackageReference` 块的 `relativePath` 与 `isa = XCRemoteSwiftPackageReference` 块的 `repositoryURL`（带引号与不带引号两种真实写法都识别），末段名（忽略结尾斜杠、去 `.git` 后缀）精确等于 `litenvi-swift` 才算声明。辅助私有函数：`f_stripPbxprojComments`（单趟扫描，字符串字面量保留）、`f_swiftPackageRefBlocks`（按 isa 类型定位对象块，向回配对找块开口、向前配对取块终点）、`f_pbxprojValue`（读 `label = 值;`）、`f_referenceLastName`（末段名提取，口径同 swift 栈 f_nameFromUrl / f_nameFromPath）。
2. 原清单判定体原样搬移为私有函数 `f_declaredInPackageManifests`（含 REQ-20261218-002 SC-02-04 锁定的损坏 package.json 短路口径，行为不变）；`f_litenviEnabledFromManifest` 改为三路并列总入口：`f_declaredInPackageManifests(projectRoot) || f_xcodeprojDeclaresLitenvi(projectRoot)`，任一命中即 v2、互不屏蔽。文件头部注释同步更新。
3. 判定只读 pbxproj，不写任何文件；未引入开源库（与「方案」节选型结论一致）。

验证记录（v2 模式：lint + 本单关联用例，均在本单工作区真实执行）：

- 红灯复核（实现前）：`node --test scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs` 退出码非 0，4 例全红，红灯落点与分析记录一致（SC-01 ～ SC-03 与 SC-04 翻转对照均红在「应判 v2」断言）。
- 跑绿（实现后）：同一命令，4 pass / 0 fail；单跑循环 3 遍全部 4/4，与两个护栏文件同批并行跑 14/14——新增用例为 CLI 输出断言（非界面用例），稳定性复核按同口径加跑两种方式，均通过。
- lint：`npx eslint scripts/lib/litenvi-policy.mjs scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs --max-warnings 0` 退出码 0（0 错误 0 警告）；未改任何 lint 规则 / 配置 / 忽略项。
- 护栏复跑：`stack-aware-prompts-req-20261216-008.test.mjs`（提示词装配）与 `lang-router-req-20261218-002.test.mjs`（技术栈识别，含 SC-02-04 损坏清单短路锁定断言）合计 10 pass / 0 fail，既有识别口径与提示词结构未变。
