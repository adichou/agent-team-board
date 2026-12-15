# BUG-20261215-015 Swift 关联用例的 swift test --filter 在真实 SwiftPM 包上零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T08:17:58.008Z

## 现象

REQ-20261215-002（ATB 支持 Swift 技术栈优化）让合回前后按 swift test --filter 运行登记的 Swift 用例。用真实 SwiftPM 包 atb-swift-lint 核对：登记解析成功，但构造出的过滤表达式一个用例都匹配不上，输出 No matching test cases were run（退出码 0），被零匹配检测判为验证失败，合回仍被拒。

两个缺陷：
1. 测试目标名从文件路径推导（scripts/lib/swift-cases.mjs i_swiftTestTargetOf：取 Tests/ 后第一段目录）。atb-swift-lint 的文件在 Tests/Plugin/Rules/ 下，推导为 Plugin；而 Package.swift 只有一个测试 target ATBSwiftLintTests 且 path 为 Tests。任务设置已有的 swiftTargets 字段和 Package.swift 都没有被读取。
2. 过滤表达式是带 ^…$ 锚点的正则、目标与方法用斜杠连接（i_swiftFilterExpr）。真实测试 ID 形如 ATBSwiftLintTests.方法()（见 swift test list）。在本机 Swift 6.4.2 实测，--filter 只按字面子串匹配：纯方法名、ATBSwiftLintTests.方法 能命中；Plugin/方法、带 ^…$ 锚点、带 .* 的正则都不命中。

影响：无法从项目侧绕过（把 testing.testDirs 配成目标为空，表达式仍带锚点）；REQ-20261215-002 验收标准第 3 条（用真实 atb-swift-lint REQ-20261215-002 核对阻塞已消失）未达到。

期望：按真实测试 ID 形态构造过滤（字面量），目标名取自 Package.swift 的测试 target 或任务设置 swiftTargets；同名方法在不同 target 仍可区分；以上各种表达式在真实包上能命中并确认登记方法已执行。

## 复现步骤

1.

## 期望行为
