# BUG-20261215-015 Swift 关联用例的 swift test --filter 在真实 SwiftPM 包上零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261215-002（引入了合回前后按 `swift test --filter` 运行登记 Swift 用例的装配，目标名与过滤表达式的推导口径有误）
- 创建：2026-12-15T08:17:58.008Z

## 问题现象

REQ-20261215-002（ATB 支持 Swift 技术栈优化）让合回前后按 swift test --filter 运行登记的 Swift 用例。用真实 SwiftPM 包 atb-swift-lint 核对：登记解析成功，但构造出的过滤表达式一个用例都匹配不上，输出 No matching test cases were run（退出码 0），被零匹配检测判为验证失败，合回仍被拒。

两个缺陷：

1. **测试目标名从文件路径推导**（scripts/lib/swift-cases.mjs `i_swiftTestTargetOf`：取 Tests/ 后第一段目录）。atb-swift-lint 的测试文件在 `Tests/Plugin/Rules/` 下，被推导为 `Plugin`；而该包 Package.swift 只声明一个测试 target `ATBSwiftLintTests` 且 `path` 为 `Tests`（文件按 `Tests/Config/`、`Tests/Plugin/`、`Tests/Support/` 及更深子目录分区存放，全部归属 `ATBSwiftLintTests`）。任务设置里已有的 `testing.swiftTargets` 字段和 Package.swift 都没有被读取。
2. **过滤表达式按正则构造，但真实工具链按字面量匹配**（`i_swiftFilterExpr` 生成 `^(?:目标/方法|…)$`）。真实测试 ID 形如 `ATBSwiftLintTests.tupleInjectionRequiresRevocation()`（见 swift test list）：目标与方法之间是点号，末尾带括号。在本机 Swift 6.4.2 实测，--filter 只按字面子串匹配：斜杠写法、`^…$` 锚点、`\(\)` 转义、`.*` 正则都不命中（见复现步骤第 5 步实测表）。两个缺陷叠加，任何一个登记的 Swift 用例都跑不起来，合回验证必然零匹配失败。

影响：无法从项目侧绕过（把 `testing.testDirs` 配成让目标为空，表达式退化为 `^(?:方法A|方法B)$`，仍带锚点照样不命中）；REQ-20261215-002 验收标准第 3 条（用真实 atb-swift-lint REQ-20261215-002 核对阻塞已消失）未达到。

## 复现步骤

前置：atb-swift-lint（`/Users/adichou/Documents/src/atb-swift-lint`）的 REQ-20261215-002，用例文档以 `code-ref-swift` 登记 `Tests/Plugin/Rules/ATBLintestNoLitenviCleanupInTestTests.swift` 的 `tupleInjectionRequiresRevocation` 等 3 个方法；该包 Package.swift 只声明测试 target `ATBSwiftLintTests`（path 为 `Tests`）；任务设置 `testing.testDirs` 与 `testing.swiftTargets` 均为空数组；本机 Swift 6.4.2。

1. 用 `i_closeoutCases` 解析该条目用例文档：解析成功，三个方法归为 1 组，`target` 为 `Plugin`。
2. 用 `i_swiftFilterExpr('Plugin', [...方法])` 得到 `^(?:Plugin/方法A|Plugin/方法B|Plugin/方法C)$`。
3. 在该包根目录执行 `swift test --filter '<上一步表达式>'`。实际：`warning: No matching test cases were run`，退出码 0。零匹配检测据此判验证失败，合回被拒。
4. `swift test list | grep tupleInjectionRequiresRevocation` 显示真实 ID 为 `ATBSwiftLintTests.tupleInjectionRequiresRevocation()`。
5. 逐个试过滤表达式（同一包、同一工具链）：

   | 过滤表达式 | 结果 |
   | --- | --- |
   | `tupleInjectionRequiresRevocation` | 命中 |
   | `ATBSwiftLintTests.tupleInjectionRequiresRevocation` | 命中 |
   | `ATBSwiftLintTests/tupleInjectionRequiresRevocation` | 不命中 |
   | `tupleInjectionRequiresRevocation\(\)$` | 不命中 |
   | `^ATBSwiftLintTests\.tupleInjectionRequiresRevocation\(\)$` | 不命中 |
   | `ATBSwiftLit.*tupleInjectionRequiresRevocation` | 不命中 |

## 期望行为

修复方向一句话：Swift 关联用例的运行装配改为按真实测试 ID 形态构造过滤——测试目标名取 Package.swift 声明的测试 target（Package.swift 推导不出时取任务设置 testing.swiftTargets 声明），过滤实参用「目标.方法」字面量、逐方法入参，不再按正则拼锚点表达式。完整规格清单（含前置环境、系统触发、预期结果与边界）见下节「规格」，每项带 EXPECT 编号，test-cases.md 按同一编号逐项映射用例。

护栏（不列入规格清单、不登记用例）：本单只改 Swift 用例的目标名推导与过滤表达式构造——Node 项目（package.json 清单）的合回验证行为不变；Swift 零匹配检测（退出码 0 但输出无登记方法执行记录判失败）与失败原因可定位口径不变；code-ref 引用解析、登记检查等其余装配不变。既有 JS 合回用例与 REQ-20261215-002 的 9 个关联用例在修复后必须保持全部通过，不放宽、不删除断言。

## 规格

以下清单与 test-cases.md 逐项对应（分组标题逐字一致）；每项的详细边界见各清单项内【边界】说明。

- EXPECT-01 测试目标名取自 Package.swift 声明的测试 target：登记的 Swift 用例文件位于某个测试 target 的声明 path 目录（含其全部子目录）内时，测试目标名取该 target 在 Package.swift 里声明的名称，不取 Tests/ 下第一段子目录名。【前置环境】Package.swift 只声明一个测试 target ATBSwiftLintTests（path 为 Tests）、登记文件在 Tests/Plugin/Rules/ 子目录（atb-swift-lint 真实形态），任务设置 testing.testDirs 与 testing.swiftTargets 均为空。【系统触发】atb refine done 分析核验、atb report 合回前验证与 atb loop mergeback 合回后复验构造 swift test --filter 命令。【预期结果】推导出的测试目标名为 ATBSwiftLintTests（不再是 Plugin），过滤实参携带 ATBSwiftLintTests、不携带 Plugin，由红灯用例 SC-01、SC-04 守护。【边界】任务设置 testing.testDirs 的测试目录判定（i_isSwiftTestFilePath）不属目标名推导，行为不变。
- EXPECT-02 任务设置 testing.swiftTargets 声明作为目标名来源：Package.swift 推导不出登记文件所属测试 target 时，目标名取任务设置 testing.swiftTargets 的声明值（该字段此前完全未被读取），声明值是项目里真实存在的测试 target 名。【前置环境】Package.swift 保留 litenvi-swift 依赖但推导不出覆盖登记文件的测试 target，任务设置声明 testing.swiftTargets 为 ATBSwiftLintTests，登记文件在 Tests/Plugin/Rules/ 子目录。【系统触发】atb refine done 分析核验构造 swift test --filter 命令。【预期结果】推导出的测试目标名为 ATBSwiftLintTests，过滤实参携带 ATBSwiftLintTests、不携带从文件路径猜出的子目录名，由红灯用例 SC-02 守护。【边界】Package.swift 能推导出目标时按其声明推导；两个来源都推导不出时按 EXPECT-04 的退化口径处理。
- EXPECT-03 过滤表达式按字面量构造、能在真实工具链命中：swift test --filter 的过滤实参按真实测试 ID 形态构造——测试目标名与登记方法名用点号连接（如 ATBSwiftLintTests.tupleInjectionRequiresRevocation），不以 ^、$ 锚定，不转义正则元字符（不出现反斜杠转义），不用斜杠连接目标与方法，不使用 .* 等正则量词。【前置环境】任一登记了 code-ref-swift 引用的 SwiftPM 项目。【系统触发】分析核验与合回验证构造 swift test --filter 命令。【预期结果】每条过滤实参形如「目标.方法」（退化场景下为「方法」），是真实测试 ID（ATBSwiftLintTests.方法() 形态）的字面子串——对照复现步骤第 5 步实测表落在「命中」一侧，由红灯用例 SC-03、SC-04 守护。【边界】真实工具链的字面量命中以复现步骤第 5 步实测为事实依据；本仓库测试环境 swift 命令经边界承接，不真实执行 swift。
- EXPECT-04 登记方法全部真实执行、同名方法不混淆：每个登记的 Swift 方法都以过滤实参传给 swift test 并在输出中确认执行；同一测试目标的多个登记方法不因合并成一条表达式而丢失（字面量匹配下一条表达式承载不了多个方法，允许多条 --filter 实参或多条命令）；不同测试目标中的同名方法得到互不相同的过滤实参、不合并混淆。【前置环境】登记了目标 Alpha 的 testExample、testAnotherExample 与目标 Beta 的同名 testExample（SC-03 场景），以及同一目标 ATBSwiftLintTests 下两个登记文件各一个方法（SC-04 合回场景）。【系统触发】atb refine done 分析核验与 atb loop mergeback 合回验证。【预期结果】过滤实参中能分别找到携带 AlphaTests.testExample、AlphaTests.testAnotherExample、BetaTests.testExample 的条目且三者互不相同；同一目标的两个方法分别入参、没有一条实参同时携带两个方法；退化场景（Package.swift 与 swiftTargets 都推导不出目标）按文件分组、过滤实参退化为方法名字面量（无锚点、无转义、不带目标限定），零匹配检测口径不变，由红灯用例 SC-03、SC-04 守护。【边界】零匹配检测与失败原因可定位的口径不变（护栏）。

## 验收条件

- [ ] 新登记红灯用例 4 例由红转绿：`node --test scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs`（EXPECT-01～04）。
- [ ] 既有护栏不回退：REQ-20261215-002 的 9 例（`scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs`）与既有合回用例保持通过；`npm run lint` 0 错误 0 警告。
- [ ] 真实包复验（人工，合回前）：按复现步骤在 atb-swift-lint 上执行 `swift test --filter '<新表达式>'`，确认输出出现登记方法的执行记录，不再出现 No matching test cases were run。
