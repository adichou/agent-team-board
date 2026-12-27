# 设计 — REQ-20261222-003 ATB 通过 atb-lintest 统一执行和核验 Swift 范围测试

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 现有落点代码地图（2026-12-22 分析核实，dev 9f32a3f0a）

六类场景的 Swift 范围执行入口与判定都收口在 `scripts/lib/stack-support/swift/lintest-info.mjs`：

| 场景 | 入口 | Swift 命令构造 | 执行证据判定 |
| --- | --- | --- | --- |
| 分析红灯核验 | `scripts/lib/refine-verification.mjs`（`i_verifyRefineTests` / `f_checkSwiftRed`） | `i_swiftModeOf` + `i_swiftRangeArgsOf` | ✘ 行 + 退出码一致（`f_checkSwiftRed`） |
| 手动测试（单方法 / 整文件） | `scripts/lib/case-run.mjs`（`f_runSwiftCase` / `f_spawnSwiftFilter`） | 同上 | `i_swiftRangeExecuted` |
| 失败复跑 | `scripts/lib/batch.mjs`（`f_rerunSwiftMethods`） | 同上 | `i_swiftRangeExecuted`，注记只有退出码 / 零匹配 |
| 重新核验 | `scripts/lib/confirm-store.mjs`（`f_swiftRuns` → `f_spawnTestRun`） | 同上（按目标过滤） | **仅退出码**（无零匹配保护，SPEC-04 补齐） |
| 合回前验证 / 合回后复验 | `scripts/lib/worktree-verification.mjs`（`i_runCloseoutChecks` 两体 + `f_swiftZeroMatch`） | 同上 | `i_swiftRangeExecuted` + 零匹配合成结论条目 |
| 全量验证与模式判定 | `scripts/lib/batch.mjs`（`f_fulltestCommandOf`）、`scripts/lib/build-main-test.mjs` | `i_swiftFullCommandOf` | 按真实退出码 |

既有测试（护栏面）：`scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs`（SC-01～SC-04）、
`swift-suite-filter-bug-20261221-011.test.mjs`（SC-01～SC-05 + BUG-20261222-005 显示名两例）、
`swift-stack-req-20261215-002.test.mjs`、`swift-filter-bug-20261215-015.test.mjs`、`swift-manifest-bug-20261215-017.test.mjs`、
`scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs`（SC-01～SC-06）、
`scripts/tests/ui/tasks/swift-confirm-reverify-req-20261216-012.test.mjs`（SC-04 + 护栏）、
`scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs`、`scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs`。

## 契约依赖（上游状态与本单门禁）

- **已交付**：atb-swift-lint REQ-20261222-002（dev b9b4f08）——indexes → lints → tests 任务图、裸跑全量、
  `lint [任务名]` / `test [任务名] --only-testing <用例>` 范围入口、SwiftPM index 显式 destination、
  Xcode index build-for-testing + test 复用产物、旧命令兼容。配置样例见该仓条目附件
  （cam-media-man ios/tooling 双 index、litenvi-swift macos+ios 双 index 共用 lint）。
- **未交付（本单契约来源）**：atb-swift-lint REQ-20261222-001（提交中）——`atb-lintest --filter` 用例标识、
  范围匹配、平台路由与结构化结果契约（登记标识、实际执行结果、平台；中文显示名仍关联原用例；零匹配、
  配置冲突、缺少可用入口及构建失败可定位诊断；一个请求内部分用例未执行时整体不得报通过）。
  litenvi-swift REQ-20261222-001 实施记录已登记契约缺口：`-only-testing` 以「Target/Type/testMethod」
  「Target/显示名套件/testMethod」「Target/testMethod」三种形式传入均零匹配——xctestrun 路径 Swift
  Testing 用例的可命中标识形式归该上游对齐。
- **派发门禁**：本单开发阶段须等上游 REQ-20261222-001 合入并取得交付包后才派发；此前 ATB 侧先改会把
  V2 范围执行对齐到一个不存在的契约（已交付插件 b9b4f08 裸跑拒绝 `--filter`）。分析阶段登记的红灯用例
  在外部命令边界装配插件响应，不依赖上游交付即可跑红。

## 判定修订方案（SPEC-01）

两处判定落点（红灯核验 SC-01 实测确认：只改 `i_swiftModeOf` 不够，生效判定不同步修，refine done 的核验
合同对这类项目整体跳过、一条 Swift 用例都不会执行）：

1. `i_swiftModeOf` / `f_swiftMode`（lintest-info.mjs）现行口径：`.package` 参数体含 litenvi-swift 且 `.plugin`
参数体含 atb-lintest 才判 v2。修订为：`.package` 参数体含 atb-swift-lint（path / url 等价）**或** `.plugin`
参数体含 atb-lintest 即判已接入（v2）；litenvi-swift 要素移除；注释与字符串剥离、清单不可读/不可解析按 V1
回退并注明（既有口径不变）。
2. `f_litenviEnabledFromManifest`（litenvi-policy.mjs）现行口径：Swift 项目声明 litenvi-swift 依赖（或清单名
为 litenvi-swift）才判「litenvi 生效」；修订为：声明 atb-swift-lint 依赖或 `.plugin` 声明 atb-lintest 同样按
生效处理（`i_verifyRefineTests` 的 `litenviEnabled === false` 早退不再命中这类项目）。任务设置人工指定
（`i_effectiveLitenviEnabled` 的 manualEnabled 优先级）不变。

真实现场核对（2026-12-22 只读核实，开发落地时须复核）：

- litenvi-swift `Package.swift`：`.package(path: "../atb-swift-lint")` + `.testTarget`，无 `.plugin`、无
  litenvi-swift 自引用——现行误判 V1，修订后已接入。
- cam-media-man 根 `Package.swift`：`.package(path: "../atb-swift-lint")` + `ConfigTests`（litenvi-swift 经
  pbxproj 引入，归 BUG-20261222-010）——现行误判 V1，修订后已接入（其 ConfigTests / tooling 链路经插件路由）。
- atb-swift-lint 自身 `Package.swift`：`.plugin(name: "ATBLintest", … verb: "atb-lintest")` + 新版
  `.atb-lintest.yml`——现行误判 V1，修订后已接入（其自身条目测试经自身插件路由）。

与 BUG-20261222-010 的分工：该单管 Xcode 工程 project.pbxproj 声明来源（XCLocalSwiftPackageReference），
本单只改 Package.swift 声明来源；两单都落地后，判定按「任一来源命中即已接入」合并。

## 结构化结果消费方案（SPEC-07 / SPEC-08）

- 六个入口的执行证据判定统一经 `i_swiftRangeExecuted`（红光核验为 `f_checkSwiftRed`）：把「V2 正数轮次汇总
  放行」分支收口为「逐用例执行证据」——插件结果中该登记用例（方法名或显示名关联）有失败/通过记录才认
  已执行；无记录时零匹配 / 部分未执行判失败。汇总行只作辅助信息落痕。
- 五类结论（断言失败 / 编译失败 / 零匹配 / 部分未执行 / 插件能力缺失）在三类落点显式分类：
  ① 合回验证失败原因（`i_closeoutFailure`，现回显原始 stderr / 退出码）；② 复跑注记（`f_rerunSwiftMethods`
  的 notes，现只有「退出码 N」）；③ 红灯核验拒绝文案（`f_checkSwiftRed`，现「可能零匹配或编译失败」猜测式）。
  分类依据优先取插件结构化结果字段，缺失时按输出形态归类（✔/✘ 行 → 断言失败；构建/编译错误 → 编译失败；
  无记录 → 零匹配 / 部分未执行；插件拒绝参数或结果不可解析 → 插件能力缺失）。
- 重新核验入口（confirm-store `f_spawnTestRun`）补零匹配拦截：swift 组退出码 0 但输出无用例执行记录时
  该组判失败并注明零匹配与所用命令（与 `f_swiftZeroMatch` 同口径）。

## 既有用例影响反查（按被改动入口检索调用痕迹）

- **判定扩展**只放宽「已接入」命中面：现有测试夹具里 V1 形态清单（无 atb-swift-lint 依赖、无 `.plugin`
  声明）判定结果不变；V2 双要素形态（litenvi-swift + `.plugin`）继续命中（`.plugin` 要素保留）。
  `swift-mode-routing-req-20261216-012.test.mjs` SC-01 变体②「只有 atb-lintest 插件」夹具——修订后仍判
  已接入（`.plugin` 命中），其断言「不得判 V2」会失效，**开发阶段须按 SPEC-01 修订该夹具断言**（该夹具
  形态从「误判对照」变为「已接入」，对照形态改用「仅注释」与「仅 litenvi-swift」承担）——此为登记在案的
  用例影响，随本单开发收口修订，不属分析阶段红灯登记。
- **汇总放行收口**（SPEC-07）：反查全部使用汇总放行的测试——`swift-suite-filter-bug-20261221-011` 的
  响应均带方法级 ✔ 记录（不依赖汇总）；`swift-mode-routing` SC-02/03/04 的范围响应同样带方法级记录；
  BUG-20261222-005 显示名两例带显示名记录。均不受影响。
- **五类分类**：新增诊断措辞不改既有成功路径；`f_zeroMatchEntry` 的零匹配结论已有「零匹配」措辞（保留）。

## 风险与边界

- 上游未合入前本单不派发（见契约依赖门禁）；合入后若契约与「目标.类型链/方法」字面量形态不一致，按
  README「待确认」映射并同步修订用例断言。
- cam-media-man 的 ios Xcode 构建在 REQ-20261222-002 联调中因 SwiftLint 构建插件报错返回 65（归
  cam-media-man BUG-20261222-002）——Xcode 路径联调验收以该单修复后的构建为前提，联调记录须注明插件
  版本与构建身份。
- litenvi-swift BUG-20261221-001 的收口（iOS 专属用例合回）是本单能力的第一个真实消费现场：本单合回后
  该单恢复收口流程时，合回前验证应经插件 iOS 入口真实执行两用例（testLaunchFolderSelectionPathsRestoresOriginalPicker /
  testLaunchForwardsAppDelegateCallbacksOnlyWhileHosted），不再被 macOS 主机零匹配拦截。

## 分析预案（2026-12-22，跨仓联调轮预研，供人工接受时参考）

- 现状：case-coverage.mjs（REQ-20261216-012 已合入）经主机 `swift test` 执行 Swift 范围用例；BUG-20261222-005 已修复 Swift Testing 显示名的零匹配误判。iOS 专属用例在 macOS 主机执行必然零匹配——litenvi-swift BUG-20261221-001 的收口提交正因此被拦截等待人工确认。
- 本单增量：ATB 侧把 Swift 范围用例执行统一切到 `atb-lintest --filter`（上游 atb-swift-lint REQ-20261222-001 提供契约），消费其结构化结果，逐条区分断言失败、编译失败、零匹配、部分未执行与插件能力缺失；插件调用失败要显式诊断，禁止静默回退主机 swift test。
- 验证建议：用 litenvi-swift 的 iOS 专属两用例（testLaunchFolderSelectionPathsRestoresOriginalPicker / testLaunchForwardsAppDelegateCallbacksOnlyWhileHosted）作真实回归——它们能同时证明平台路由、中文显示名关联与零匹配保护。实施后重启源码看板服务进程（当前 PID 95500 加载自 commit 69f26d407 dirty）再从看板入口复验。

## 分析补记（2026-12-22，run-20261222-212338-b687）

- 上述预案已细化为 README SPEC-01～SPEC-09；判定来源修订（atb-swift-lint 依赖 / `.plugin` 声明即已接入）
  与 BUG-20261222-010 的边界分工补入 SPEC-01；重新核验入口缺零匹配保护经代码核实补入 SPEC-04；汇总放行
  收口（部分未执行假通过）补入 SPEC-07。红灯用例 SC-01～SC-10 已真实执行跑红（ERR_ASSERTION），登记于
  test-cases.md，执行命令与 lint 结论见该文件用例统计。

## 实施记录（2026-12-22，run-20261222-1345，owner dev-atb-1）

改动共 7 个文件（6 处实现 + 1 处登记在案的既有用例修订），全部落在本单工作区：

**SPEC-01 已接入判定与生效判定（`scripts/lib/stack-support/swift/lintest-info.mjs`、`scripts/lib/litenvi-policy.mjs`）**

- `i_swiftModeOf` / `f_swiftMode` 判定来源收口到新私有函数 `f_swiftModeFromBody`（口径只此一处）：
  `.package` 参数体含 atb-swift-lint（本地 path 与远端 url 形态等价）**或** `.plugin` 参数体含
  atb-lintest，任一命中即判 v2（已接入）；litenvi-swift 要素移除；注释与字符串剥离、清单不可读
  / 不可解析按 V1 回退并注明（既有口径不变）。六类场景与覆盖率、全量、lint 命令选择都以 mode
  为参，随判定自动切换。
- `f_litenviEnabledFromManifest`（litenvi 生效判定）在 litenvi-node / litenvi-swift 判定不命中后，
  追加按 Swift 清单来源的已接入判定：`i_swiftModeOf(projectRoot).mode === 'v2'` 即按「litenvi 生效」
  处理——`i_verifyRefineTests` 的 V1 早退不再命中这类项目，红灯核验合同照常执行（SC-01 的
  litenvi-swift / cam-media-man 现场形态从「核验整体跳过」转为真实执行）。`i_swiftModeOf` 经栈目录
  直接导入取用（与 refine-verification 等调用方同一形态）；任务设置人工指定优先级不变。

**SPEC-07 汇总放行收口（`lintest-info.mjs`）**

- `i_swiftRangeExecuted` 移除「V2 正数轮次汇总放行」过渡分支：插件结果中没有该登记用例的执行
  记录时不再认「Test run with N tests passed」，零匹配 / 部分未执行整体判失败；方法名行内匹配与
  中文显示名关联（BUG-20261222-005 口径）保留。`mode` 参数沿既有调用面保留、不再参与判定。

**SPEC-08 五类结论分类（`lintest-info.mjs` + 三处落点）**

- 新增 `i_swiftRangeVerdict(output, { methods, displayNameOf, commandText })`：按输出形态归类五类
  结论——✘ 记录（方法名或显示名关联）→ 断言失败并点名用例；无用例记录且输出点名拒绝范围契约
  （unknown option / unexpected argument / unsupported / 点名 --filter 且带错误语义）→ 插件能力
  缺失并注明所用命令；无用例记录且 `error:`/`fatal error:` 行含 build / compil / clang 等词形 →
  编译失败（注明「索引/构建阶段失败」）；请求方法部分有记录 → 部分未执行并点名缺失方法；其余 →
  零匹配。新增 `i_swiftHasCaseRecords`（✔/✘ 行级记录、轮次汇总不算）供重新核验零匹配拦截共用。
- 落点① 合回验证失败原因（`worktree-verification.mjs` 的 `i_closeoutFailure`）：swift 条目经
  `f_swiftFailureVerdict` 分类（从 `--filter` 实参取方法标识，结论文案「<分类>（<诊断>；命令 … 退出
  码 N）：原始输出尾部」），node 条目行为不变；零匹配补记条目（`f_zeroMatchEntry`）同口径归类。
- 落点② 复跑注记（`batch.mjs` 的 `f_rerunSwiftMethods`）：注记从「退出码 N（可选零匹配提示）」
  扩为「退出码 N（<分类>：<诊断>）」，「退出码 N」前缀保留。
- 落点③ 红灯核验拒绝文案（`refine-verification.mjs` 的 `f_checkSwiftRed`）：无执行记录时以
  `i_swiftRangeVerdict` 分类给出「（插件能力缺失：…）」「（编译失败：…）」「（零匹配：…）」可定位
  诊断并附所用命令，替换原「可能零匹配或编译失败」猜测式文案；绿灯分支与退出码一致性分支不变。

**SPEC-04 重新核验零匹配拦截（`confirm-store.mjs`）**

- `f_spawnTestRun` 对 swift 组补零匹配保护：退出码 0 但输出没有任何用例执行记录（`i_swiftHasCaseRecords`，
  轮次汇总不算）时该组判失败，`error` 注明「零匹配：本次执行结果中没有任何用例执行记录，不得按通过
  写回复核记录（所用命令：<命令>）」；`f_testFailReason` 把组级 `error` 并入失败文案——复核记录不再
  只看退出码。

**既有用例修订（登记在案，见 test-cases.md 用例影响表）**

- `swift-mode-routing-req-20261216-012` SC-01 变体②（`.plugin` 声明、无 litenvi-swift）：按 SPEC-01
  修订为已接入形态断言（V2 全量恰好一次插件入口），V1 对照由变体③④承担；用例回调名不变、登记
  引用不受影响。
- 同文件 `f_loopWorld` 默认 lintest 槽响应装配补登记方法的方法级 ✔ 记录——这是测试世界的响应数据
  修订（SPEC-07 收口后轮次汇总不再是执行证据，原默认响应只带汇总会被零匹配拦截），SC-01～SC-04
  的断言预期全部不变。

**「待确认」定案（README 两项，随本单收口）**

1. **用例标识与结构化结果的线上形态**：ATB 传登记用例标识按 SPEC-02 约定沿用「目标.类型链/方法」
   字面量形态（`--filter` 实参）；执行证据与分类按插件输出的可观测形态归类（✔/✘ 行、拒绝文案、
   构建错误词形、记录缺失），插件结构化结果字段在拿到真实插件交付包核对前不接入、不猜字段。
   上游 atb-swift-lint REQ-20261222-001 定案后若契约形态（标识形式或结构化字段）与本实现不一致，
   按实际契约映射并同步修订用例断言与本文档——该映射改造不改变本单已落地的判定与分类骨架。
2. **插件原文到五类结论的映射**：以本单 `i_swiftRangeVerdict` 的形态规则为准（见上），SC-08（构建
   错误 → 编译失败）、SC-09（✘ 记录 → 断言失败）、SC-10（范围参数拒绝 → 插件能力缺失）已在用例中
   锁定；真实插件诊断文案（中英文、措辞差异）的映射随 SPEC-09 两路径联调以真实输出核对，如有出入
   以真实输出修订词形集合，分类骨架不变。

**本仓库可验证范围与遗留（如实）**

- 本仓库无 Swift 工具链与 atb-swift-lint 交付包：SPEC-09 的两路径真实联调（litenvi-swift macos/ios
  双 index、cam-media-man ios 测试任务）须在真实项目现场以真实插件版本执行，属合回后的联调验收
  动作（README 验收条件末条口径），本单以 SC-10 锁定已交付插件契约形态的可定位失败，联调结论留待
  现场复核落 test-report；不伪造联调结论。
- dev 基线上 `scripts/tests/config/eslint.config.test.mjs` 有 2 个预先存在的失败（SC-4.1 与
  REQ-20261210-001 SC-05：REQ-20261221-005 给 eslint.config.mjs 追加 `stack-api-manifest-consistency`
  接线块后 `f_ownAdditionsRemoved` 过滤清单未同步——主仓 dev 检出复测同为 34 pass / 2 fail），与本单
  改动无关（本单未改 eslint 配置与该测试），不在本单范围代修，如实记录供该单 / 后续收口处理。

**收尾状态：用例保护拦下，交回分析修订（2026-12-22，run-20261222-1345）**

- 实现与本单 10 个登记用例全部完成并跑绿（lint 0 错 0 警），上报时被**用例保护检查**拦下：本单按
  SPEC-01 修订了既有用例 `swift-mode-routing-req-20261216-012` SC-01 变体②（断言从「只有 atb-lintest
  插件不得判 V2」改为已接入形态）与 `f_loopWorld` 夹具响应装配。保护机制以认领时留存的用例版本为准，
  正文变动须交回 AI 分析修订（报错明示的两条路径之一；恢复原文则该夹具断言与 SPEC-01 修订后的真实
  行为矛盾、必红，不采用）。
- 本单实现改动全部保留在工作区 `atb/REQ-20261222-003`（停放保留现场）；交回分析后由分析轮修订该
  夹具断言（test-cases.md 用例影响表已登记修订动作），随后重新开发领取即可直接跑绿上报，无需重做
  实现。test-report.md 同步登记了本次上报被拦的经过。

## 分析轮定稿：夹具用例修订与基线重落（2026-12-22，run-20261222-225116-938d，owner refine-24）

- 修订范围（均在登记在案的用例影响表内，不重做实现）：
  - `swift-mode-routing-req-20261216-012` SC-01 变体②：断言保持开发轮修订后的已接入形态
    （`.plugin` 声明 atb-lintest 即判已接入、按 V2 全量恰好一次插件入口，V1 对照由变体③④承担），
    回调名与登记引用不变；本轮补齐文件头「覆盖面」与 `f_SWIFT_BOTH` / `f_SWIFT_LITENVI_ONLY`
    变体注释的旧口径（「两要素齐备」「只具备其一」）同步改按 SPEC-01 新判定来源表述。
  - 同文件 `f_loopWorld` 默认 lintest 槽响应：保持开发轮修订后的装配（带 `--filter` 的插件范围
    调用补登记方法的方法级 ✔ 记录，全量槽形态不变），SC-01 ～ SC-04 断言预期不变。
- 基线重落：夹具文件 4/4 通过、本单登记用例 10/10 通过（三份文件分别实跑）、`npm run lint`
  0 错误 0 警告。下一轮开发认领时按「分析完成（refined 且 runId 变化）→ 按当前工作区重新留存」
  的基线口径以修订后版本留存，上报的用例保护检查不再拦截本修订。
- 归属条目文档口径：REQ-20261216-012 自己的 test-cases.md 保持历史登记原文不改（先例：同文件
  此前修订 BUG-20261215-019 SC-01 时同样只在修订方条目登记影响表），本单影响表为修订事实源。
