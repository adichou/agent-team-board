# 设计 — BUG-20261215-018 在 swift 项目的测试用例中不支持运行指定用例，同时运行整个文件报错

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261203-001（单用例运行入口按文件类型选择运行器：`.py` 接入 python3 整文件运行；`.swift` 分支当时写成两段固定拒绝文案——单跑「此脚本不支持单用例运行：Swift 用例需通过 xcodebuild / swift test 运行」、整文件「Swift 用例运行需要 Xcode 工程 scheme / destination 或 SwiftPM 包，暂不支持从此入口执行」）。编号已经 `atb list` 核验真实存在。
- 当时「暂不支持」的前提是看板还没有 Swift 运行装配；REQ-20261215-002 之后合回验证与全量验证已经接入 `swift test --filter`（scripts/lib/swift-cases.mjs 的目标推导、字面量实参与执行记录核对），该前提已不成立，但用例运行入口没有同步接入，形成本 Bug。

## 根因分析

两处独立缺陷，叠加成「单跑没按钮、整文件报错」：

1. **前端不给 Swift 卡挂「运行」按钮**（scripts/web/case-ref.js）：`if (body.runnable === true && lang === 'js')` 才插入「运行」按钮；而服务端源码解析（scripts/lib/case-source.mjs 的 `f_resolveStructured`）对 Swift/Java 恒返回 `runnable: false`（它只负责展示切片，从不判定可运行）。于是 Swift 卡永远拿不到「运行」按钮。
2. **运行入口的 `.swift` 分支无条件拒绝**（scripts/lib/case-run.mjs `i_runCase`）：`ext === '.swift'` 时不管单跑还是 `wholeFile: true` 都直接返回 `ok: false`（两段「暂不支持」文案），路由层（scripts/lib/case-routes.mjs）转成 400，前端弹「当前用例运行错误」。既不检查方法是否存在，也不执行任何命令。

上下文调用链核对（四道检查之步骤四，已全仓检索）：`i_runCase` 的消费方只有 case-routes 的 `/api/testing/case-run` 一处；页面侧「运行全部」与单跑共用同一接口。同一能力在另两个入口已经可用——分析核验（refine-verification.mjs）与合回前/合回后验证（worktree-verification.mjs）都经 `i_swiftTestTargetOf` + `i_swiftFilterArg` 构造 `swift test --filter`，并有 `i_swiftCaseExecuted` 做零匹配核对；文件内测试方法枚举也有现成的 `i_swiftTestMethods`（登记检查在用）。本单不是缺能力，是入口没接线。

## 方案

按已确认规格（README EXPECT-01～06）把运行入口接上既有 Swift 装配，不新造第二套命令形态：

1. **运行入口支持 `.swift`**（case-run.mjs）：单跑先经 `i_resolveCaseRef(lang: 'swift')` 定位方法（定位失败按既有错误口径返回、不执行命令），再取任务设置 `testing` 分区（testDirs / swiftTargets，case-routes 已有读取点可扩展），按 `i_swiftTestTargetOf` 推导目标、`i_swiftFilterArg` 构造字面量实参，`spawn('swift', ['test', '--filter', 实参], { cwd: 项目根 })`；passed 判定 = 退出码 0 且 `i_swiftCaseExecuted` 确认方法在输出中有执行记录（零匹配判失败）。整文件跑先 `i_swiftTestMethods` 枚举文件内全部测试方法，逐方法一条 swift test 命令（与合回验证同形态），全部通过才判通过；枚举不到方法时返回明确提示不执行命令。
2. **前端给 Swift 卡挂「运行」按钮**（case-ref.js）：`code-ref-swift` 卡片在源码解析成功后同样插入「运行」按钮，运行中/通过/失败三态与结果展示复用 JS 卡既有逻辑，不改样式；「运行整个文件」按钮不变。
3. **「运行全部」范围不变**（case-ref.js）：构建工具栏时仍只收 JS 卡（现实现按「有运行按钮」过滤，接线后需显式限定 JS），Swift 卡不参与批量运行；既有护栏用例 SC-CASES-TAB-04 兜底。
4. **文案双语**：新增用户可见提示（如「文件中未发现测试方法」）同步 scripts/web/i18n.js 中英文（静态精确 EN），并跑 i18n 相关测试。

**开源选型（REQ-20260909-015）**：未引入新的开源库——所需能力（SwiftPM 目标推导、字面量过滤、执行记录核对、方法枚举）全部复用本仓库既有装配（scripts/lib/swift-cases.mjs、case-source.mjs），无自研新轮子，也无需 vendor。（选型理由：无合适库可替代既有装配；引入成本高于复用。）

## 风险与边界

- **swift 命令耗时**：swift test 可能触发整包编译，单跑与整文件运行沿用入口既有 120 秒缺省时限与超时判定；「运行全部」不含 Swift 卡，避免一次点按串行多条长命令（EXPECT-06）。
- **无 Swift 工具链的机器**：spawn 失败按入口既有形态如实返回不通过并带启动错误信息，不伪装通过。
- **JS / Python 行为不变**：`.js/.mjs/.cjs` 单跑与 `.py` 单跑/整文件的既有口径与用例不动；多语言混排文档的「运行全部」行为由 SC-CASES-TAB-04 回归兜底。
- **受影响既有用例**：req-detail-testcase.test.mjs 的 SC-CASES-TAB-01 断言「运行按钮仅出现在 JS 卡片」，随本单规格修订为「JS 与 Swift 卡有运行按钮、Java 卡没有」（影响说明见本单 test-cases.md 用例统计节）。
- **演示页**：README 界面展示链接条目目录内 ui-demo.html，纯静态演示，不参与测试登记。
