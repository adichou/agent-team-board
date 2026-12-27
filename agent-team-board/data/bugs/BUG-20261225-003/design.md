# 设计 — BUG-20261225-003 Swift 编译失败的合回拒绝原因不再包含编译错误输出，SC-06 断言 ATB-SAMPLE-COMPILE-ERROR 失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261224-007（Swift 合回摘要误报编译失败且未列出零匹配用例；状态 merged，经 `atb list` 核验存在）。

引入提交：`5e349a04c`（fix: Swift 合回摘要误报编译失败且未列出零匹配用例 BUG-20261224-007，2026-12-25 10:23 +0800）。该提交重构了 `scripts/lib/worktree-verification.mjs` 的 `i_closeoutFailure`：逐方法 swift 失败条目不再逐条走 `f_swiftFailureVerdict`（其结论末尾附带原始输出尾巴 `：${original}`），改为 `f_swiftCloseoutGroups` 聚合分类 + `f_renderSwiftCloseout` 渲染——「分类 N 条：\n标识清单」形态，且筛选零匹配分组刻意不带 detail、不带原始输出。

### 证据链

1. `git show 5e349a04c -- scripts/lib/worktree-verification.mjs`：`i_closeoutFailure` 的 swift 分支从 `f_swiftFailureVerdict(first)` 改为聚合分组渲染；新增 `f_swiftCloseoutLabel`（zero-match → 「筛选零匹配」）与 `f_renderSwiftCloseout`（`筛选零匹配 N 条：\n<ids>`，零匹配组 detail 为空串）。
2. 分类词形：`i_swiftRangeVerdict`（scripts/lib/stack-support/swift/lintest-info.mjs，REQ-20261222-003 引入）的编译失败判定要求输出含行首 `error:` / `fatal error:` / `warning:` 词形且伴 build/compil 等词；SC-06 的样例 stderr `ATB-SAMPLE-COMPILE-ERROR: cannot build DemoSwift` 不满足行首词形 → 落入 zero-match（「零匹配」）。该词形失配此前就存在，但旧结论格式附带原始输出尾巴，`/ATB-SAMPLE-COMPILE-ERROR/` 断言仍能命中——5e349a04c 把尾巴去掉后断言才真正变红。
3. 因果实证（git worktree 只读比对，未动主仓）：
   - `5e349a04c^`（= 6c27c75bc，BUG-20261224-007 的红灯用例提交）上单跑 `swift-stack-req-20261215-002.test.mjs`：9 例全部 ok；
   - dev 顶部（含 5e349a04c）单跑同文件：恰 SC-06 一例 not ok，失败原因即「筛选零匹配 1 条：AlphaTests.AlphaTests/testExample」。
4. 失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T03-09-38-348Z.log` 行 4614；重跑 2 轮与本轮单跑结论一致，失败稳定、非并发时序问题。
5. 排除项：REQ-20261224-005（f0cd13d36，批量筛选调用）只影响 v2 批量路径，SC-06 用无插件普通包（f_SWIFT_PLAIN，v1 逐方法路径），且其父提交 d0d7f6b51 之后（= 5e349a04c^）SC-06 仍通过，可排除；REQ-20261219-004 的 d4c23af2b / 74b998dc5 只动 scripts/web 与 UI 测试基建，与本用例无交集。

## 根因分析

两层叠加，引入提交为 5e349a04c（BUG-20261224-007）：

1. **渲染层（引入点）**：BUG-20261224-007 为修复「首条编译失败遮住后续零匹配」，把合回摘要改为按五类聚合分组；筛选零匹配分组只列标识清单、不带原始输出。逐方法 swift 失败的拒绝原因从此不再包含任何原始输出——「原因可定位」的能力（REQ-20261215-002 SPEC-02-3）在聚合形态下丢失，SC-06 的既有断言随之失败。BUG-20261224-007 自己的红灯用例是新建的 `swift-closeout-bug-20261224-007.test.mjs`，未同步修订旧用例 SC-06。
2. **分类层（既有缺口，被渲染层放大）**：SC-06 的样例编译错误词形（`ATB-SAMPLE-COMPILE-ERROR:` 前缀）不满足 `i_swiftRangeVerdict` 编译失败的行首 `error:` 词形，被归入零匹配；若分类正确，即使聚合渲染也会以「编译失败」组（带 detail「索引/构建阶段失败」）呈现，可定位性损失会小得多。

## 方案

两个方向需在开发时二选一或并用（以不破坏 BUG-20261224-007 用例为前提）：

- **方向 A（最小修复，改测试口径）**：修订 SC-06 的样例 stderr 为真实 swift 编译错误词形（如 `error: cannot build DemoSwift`），使其被正确归类「编译失败」；同时评估 SC-06 断言是否改为匹配分类标签 + 输出标记双要素。缺点：真实世界里不规范词形的编译错误仍会以零匹配形态丢失输出，可定位性缺口仍在。
- **方向 B（恢复可定位性，改实现）**：聚合渲染为 swift 失败组保留受限的原始输出尾巴（如筛选零匹配组也附首条原始输出尾部，或每组 detail 带原始输出摘录，长度沿 REASON_MAX_CHARS 剪裁），使「分类 N 条 + 标识清单 + 输出尾巴」并存；需同步核对 `swift-closeout-bug-20261224-007.test.mjs` 与确认详情（confirms.mjs）的既有断言。

**开源选型（REQ-20260909-015）**：本单为测试断言与既有聚合渲染修订，不引入任何依赖，不涉及开源库。

## 风险与边界

- 聚合摘要有 REASON_MAX_CHARS 限制，加输出尾巴会挤占标识清单空间，需保持「受限预览至少显示总数与查看入口」的既有口径（f_renderSwiftCloseout 注释）。
- 未验证项：真实 swift 编译失败的输出词形未实测（本单证据全部来自 mock 样例输出）；合回后复验、收口确认详情（待人工确认）两条路径是否同样受影响未逐一验证——它们与合回前验证共用 i_closeoutFailure，方向 B 一并覆盖。
- 修复后需全绿：swift-stack-req-20261215-002（SC-06）与 swift-closeout-bug-20261224-007、lintest-range-req-20261222-003 三文件。
