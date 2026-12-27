# 测试报告 — BUG-20261221-011 修复 ATB 收口复验漏选 Swift Testing suite 内用例

- 时间：2026-12-21T15:43:06.828Z
- 执行者：dev-24
- 测试框架：Node.js（node --test 内置测试）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-011
- 上报时工作区 HEAD：c475d2261d7a4b566b36d78e38eb0c8f9aa11f4a

修复收口复验漏选 Swift Testing suite 内用例：i_swiftFilterArg 恒拼「目标.方法」，方法被 @Suite/XCTestCase 包裹时真实 ID 为「目标.类型链/方法」，实参零匹配致收口被拒。新增 i_swiftTypeChainOf 推导包裹类型链（注释与字符串感知掩码+花括号配对，extension 归属类型），i_swiftFilterArg 扩展带链形态（无链行为不变），case-run、worktree-verification 同步/异步两体、refine-verification、i_testOne 模板与 batch 显式重跑五个构造点统一收编，零匹配拦截与 V1/V2 路由不变。引入来源 REQ-20261215-002。验证：新增 6 例红灯用例转绿；关联用例 7 文件 29 例与核查不受影响 11 例复跑全过（含分析轮修订后的护栏 swift-manifest-bug-20261215-017 4 例）；SC-06 界面用例单跑 10 轮并并行复核通过；npm run lint 0 错误 0 警告。真实 SwiftPM 命中复验为人工项（README 验收标准第 3 条）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:27:54.983Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-011 · 034a6f713eff3e2515cfcd4fa23fad01a223570d · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:29:52.487Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-011 · 034a6f713eff3e2515cfcd4fa23fad01a223570d · `node --test --test-name-pattern ^(?:SC-01 分析核验对 suite 内用例生成带链过滤实参|SC-02 合回验证对 suite 内用例生成带链过滤实参|SC-03 嵌套 suite 用例实参带完整类型链|SC-04 XCTestCase 类方法实参同规则覆盖|SC-05 全量失败重跑实参带 suite 链)$ scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析核验对 suite 内用例生成带链过滤实参
ok 2 - SC-02 合回验证对 suite 内用例生成带链过滤实参
ok 3 - SC-03 嵌套 suite 用例实参带完整类型链
ok 4 - SC-04 XCTestCase 类方法实参同规则覆盖
ok 5 - SC-05 全量失败重跑实参带 suite 链
````

- 2026-12-21T16:29:53.235Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-011 · 034a6f713eff3e2515cfcd4fa23fad01a223570d · `node --test --test-name-pattern ^(?:SC-06 看板单跑 suite 用例按带链实参真实运行)$ scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 看板单跑 suite 用例按带链实参真实运行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:29:55.304Z · /Users/adichou/Documents/src/agent-team-board · 0c83999092da9025732566c9dede9e74b1365ab1 · `node --test --test-name-pattern ^(?:SC-01 分析核验对 suite 内用例生成带链过滤实参|SC-02 合回验证对 suite 内用例生成带链过滤实参|SC-03 嵌套 suite 用例实参带完整类型链|SC-04 XCTestCase 类方法实参同规则覆盖|SC-05 全量失败重跑实参带 suite 链)$ scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析核验对 suite 内用例生成带链过滤实参
ok 2 - SC-02 合回验证对 suite 内用例生成带链过滤实参
ok 3 - SC-03 嵌套 suite 用例实参带完整类型链
ok 4 - SC-04 XCTestCase 类方法实参同规则覆盖
ok 5 - SC-05 全量失败重跑实参带 suite 链
````

- 2026-12-21T16:29:57.028Z · /Users/adichou/Documents/src/agent-team-board · 0c83999092da9025732566c9dede9e74b1365ab1 · `node --test --test-name-pattern ^(?:SC-06 看板单跑 suite 用例按带链实参真实运行)$ scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 看板单跑 suite 用例按带链实参真实运行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-011/1797870474744-207ec56d`。
