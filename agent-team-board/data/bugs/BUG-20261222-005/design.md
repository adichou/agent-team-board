# 设计 — BUG-20261222-005 收口零匹配确认不认 Swift Testing 显示名

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-002（该单引入收口零匹配输出确认：`i_swiftCaseExecuted` 只认 ✔/✘ 行里的登记方法名；当时未考虑 Swift Testing 用例用 `@Test("显示名")` 标注后输出行只有显示名的形态）。
- 关联上游修复：BUG-20261221-011（已合入）——该单把筛选实参修成「目标.类型链/方法」正确形态并解决零匹配误拒的「实参零匹配」成因，但把「真实 SwiftPM 命中复验」留为人工项（README 验收标准第 3 条）；本次 litenvi-swift BUG-20261221-001 真实复验暴露的正是该人工项缺口：实参对了、测试真跑了，输出确认仍认不出。

## 现象与证据（2026-12-22 真实复验）

- litenvi-swift 工作区 BUG-20261221-001 合回前验证：24 例 `swift test --filter 目标.类型链/方法` 全部退出码 0（真实选中执行通过），其中 21 例（@Test 带显示名）被合成零匹配条目误判，合回落账被拒。
- 账本：litenvi-swift `runtime/commits/verification/BUG-20261221-001/1797876973509-1dcd6158/`（45 条：24 实跑 + 21 零匹配合成）。
- 对照实测：`swift test --filter "LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion"` 输出 `✔ Test "无后台任务时可以省略任务断言" passed`——显示名出现、方法名不出现；退出码 0。
- 模式判定：litenvi-swift 自身 Package.swift 不依赖名为 litenvi-swift 的包、无 `.plugin` 声明，`i_swiftModeOf` 恒判 v1；v2 路径有「Test run with N tests passed」汇总口径不受影响。

## 修复方向（供开发参考，以分析阶段确认为准）

- 首选：确认口径在方法名之外，增加「从登记用例源码推导的 @Test 显示名」匹配（复用 i_maskStructure 掩码扫描与链推导同一套解析），✔/✘ 行含「方法名或显示名」任一即认已执行；显示名含引号等字符时按字面量包含判定。
- 备选：V1 也接受正数轮次汇总，但会削弱逐方法证据强度（一条筛选实参可能命中多例），需分析阶段权衡。

## 风险与边界

- 不放松零匹配拦截的防假阳性目的：仍未确认执行时照旧拒收口。
- 兼容无显示名（默认名=方法名）与 XCTest 形态，行为不变。
