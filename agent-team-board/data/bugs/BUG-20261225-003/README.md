# BUG-20261225-003 Swift 编译失败的合回拒绝原因不再包含编译错误输出，SC-06 断言 ATB-SAMPLE-COMPILE-ERROR 失败

- 状态：submitted（待人工接受）
- 引入来源：BUG-20261224-007（修复提交 5e349a04c 把逐方法 swift 失败的合回原因改为聚合分类摘要，不再附带原始输出尾巴，编译错误标记从原因中消失）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T03:36:01.482Z

## 现象

dev 全量测试红灯之一（另 3 个见 BUG-20261225-002）：

- `scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs` — SC-06 Swift 用例编译与断言失败的原因可定位（REQ-20261215-002 SPEC-02-3 关联用例），断言失败：

  ```
  失败原因应包含编译错误输出：合回前验证失败：筛选零匹配 1 条：
  AlphaTests.AlphaTests/testExample
  ```

  用例把 mock swift 装配为退出码 1、stderr `ATB-SAMPLE-COMPILE-ERROR: cannot build DemoSwift`，期望合回拒绝原因包含该编译错误标记；实际原因只含聚合分类摘要「筛选零匹配 1 条 + 标识清单」，既没有「编译失败」分类，也没有原始输出尾巴。

## 复现步骤

1. 在 dev 分支（含 5e349a04c 及之后）执行：

   ```bash
   node --test scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs
   ```

2. 观察输出：恰 `not ok 6 - SC-06 …`，断言 `assert.match(compileReason, /ATB-SAMPLE-COMPILE-ERROR/)` 失败（ERR_ASSERTION，operator match）；同文件其余 8 例通过。

对照证据（引入提交前后）：在 `5e349a04c^`（即 6c27c75bc）上用 `git worktree` 临时检出后单跑同一文件，9 例全部通过（含 SC-06）。

## 期望行为

按 REQ-20261215-002 SPEC-02-3 与 SC-06 的用例契约：编译失败导致合回被拒时，拒绝原因必须包含编译错误输出（可定位），断言失败重试合回仍被拒且原因含失败用例名与断言错误详情（后者当前仍满足）。修复后 SC-06 应转绿，且不破坏 BUG-20261224-007 自己的用例（`swift-closeout-bug-20261224-007.test.mjs`：聚合摘要列出全部失败类别与标识、首条编译失败不遮住后续零匹配）。
