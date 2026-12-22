# 设计 — BUG-20261222-013 收口零匹配确认不认参数化用例输出：带 with N test cases passed 的用例被误判零匹配

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261222-005（收口零匹配确认不认 Swift Testing 显示名，已合入，提交 0697e64）。该修复在 `lintest-info.mjs` 的 `i_swiftRangeExecuted` 里按展示名确认执行，判定条件是行首为 `✔ Test "展示名" passed` 或 `✘ Test "展示名" failed`。参数化用例通过时的输出在展示名之后多了 `with N test cases`，前缀对不上。单号经 `atb show` 核验真实存在。
- 关联：BUG-20261222-012 是同一次修复的另一处缺口（查展示名用错文件），两单根因不同、可独立修复。

## 根因分析


`i_swiftRangeExecuted`（`scripts/lib/stack-support/swift/lintest-info.mjs`）的展示名分支：

```js
return record.startsWith(`✔ Test "${displayName}" passed`)
  || record.startsWith(`✘ Test "${displayName}" failed`);
```

Swift Testing 对参数化用例的汇总行格式是 `✔ Test "展示名" with N test cases passed` / `✘ Test "展示名" with N test cases failed`，`passed` / `failed` 前面多了 `with N test cases`，`startsWith` 不成立。BUG-20261222-005 验证时只覆盖了不带参数的用例。

## 方案方向（登记时初步判断，分析阶段定稿）

展示名分支兼容两种形态：`✔/✘ Test "展示名" passed|failed` 与 `✔/✘ Test "展示名" with N test cases passed|failed`，N 为正整数；仍按整行精确比对，不做子串匹配。不新增依赖，只动 `lintest-info.mjs` 与它的测试。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
