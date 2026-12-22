# BUG-20261222-005 收口零匹配确认不认 Swift Testing 显示名：带 @Test 标题的用例合回前验证被误拒

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261215-002（收口按方法名确认运行）
- 创建：2026-12-21T18:20:47.045Z

## 现象

BUG-20261221-011 后续：i_swiftTypeChainOf 修复后筛选实参已是「目标.类型链/方法」正确形态，litenvi-swift 真实复验显示 swift test 全部退出码 0（24 例真实选中并执行通过），但 i_swiftCaseExecuted 只认 ✔/✘ 行里的方法名，而 Swift Testing 用 @Test("显示名") 标注时输出行只有显示名（如 ✔ Test "无后台任务时可以省略任务断言" passed），方法名永不出现在输出里。V1 模式（litenvi-swift 自身不依赖 litenvi-swift 包、无 .plugin 声明，i_swiftModeOf 恒判 v1）下 21/24 例被合成零匹配条目误判，合回落账被拒。V2 模式不受影响（i_swiftRangeExecuted 认 Test run with N tests passed 汇总）。修复方向：确认口径需同时认方法名与从登记源码推导的 @Test 显示名（与链推导同一掩码扫描），或在 V1 补充正数轮次汇总口径但需保持逐方法证据强度。现场账本：litenvi-swift runtime/commits/verification/BUG-20261221-001/1797876973509-1dcd6158/。

## 复现步骤

1.

## 期望行为
