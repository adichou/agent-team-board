# BUG-20261215-015 Swift 关联用例的 swift test --filter 在真实 SwiftPM 包上零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261215-002（引入了合回前后按 `swift test --filter` 运行登记 Swift 用例的装配，目标名与过滤表达式的推导口径有误）
- 创建：2026-12-15T08:17:58.008Z

## 现象

REQ-20261215-002（ATB 支持 Swift 技术栈优化）让合回前后按 swift test --filter 运行登记的 Swift 用例。用真实 SwiftPM 包 atb-swift-lint 核对：登记解析成功，但构造出的过滤表达式一个用例都匹配不上，输出 No matching test cases were run（退出码 0），被零匹配检测判为验证失败，合回仍被拒。

两个缺陷：
1. 测试目标名从文件路径推导（scripts/lib/swift-cases.mjs i_swiftTestTargetOf：取 Tests/ 后第一段目录）。atb-swift-lint 的文件在 Tests/Plugin/Rules/ 下，推导为 Plugin；而 Package.swift 只有一个测试 target ATBSwiftLintTests 且 path 为 Tests。任务设置已有的 swiftTargets 字段和 Package.swift 都没有被读取。
2. 过滤表达式是带 ^…$ 锚点的正则、目标与方法用斜杠连接（i_swiftFilterExpr）。真实测试 ID 形如 ATBSwiftLintTests.方法()（见 swift test list）。在本机 Swift 6.4.2 实测，--filter 只按字面子串匹配：纯方法名、ATBSwiftLintTests.方法 能命中；Plugin/方法、带 ^…$ 锚点、带 .* 的正则都不命中。

影响：无法从项目侧绕过（把 testing.testDirs 配成目标为空，表达式仍带锚点）；REQ-20261215-002 验收标准第 3 条（用真实 atb-swift-lint REQ-20261215-002 核对阻塞已消失）未达到。

期望：按真实测试 ID 形态构造过滤（字面量），目标名取自 Package.swift 的测试 target 或任务设置 swiftTargets；同名方法在不同 target 仍可区分；以上各种表达式在真实包上能命中并确认登记方法已执行。

## 复现步骤

前置：atb-swift-lint（`/Users/adichou/Documents/src/atb-swift-lint`）的 REQ-20261215-002，用例文档以 `code-ref-swift` 登记 `Tests/Plugin/Rules/ATBLintestNoLitenviCleanupInTestTests.swift` 的 `tupleInjectionRequiresRevocation` 等 3 个方法；本机 Swift 6.4.2。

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

- 合回前后验证执行登记的 Swift 用例时，命令确实运行这些用例，输出中能看到登记方法的执行记录。
- 测试目标名与 `Package.swift` 声明的测试 target 一致（上例应为 `ATBSwiftLintTests`），不因测试文件放在 `Tests/` 的子目录里就取子目录名。
- 过滤表达式在真实工具链上能匹配：按字面量匹配真实测试 ID，不依赖正则锚点。
- 不同测试 target 中的同名方法仍能分别定位、不混淆。
- Node 项目的合回验证行为不变。
