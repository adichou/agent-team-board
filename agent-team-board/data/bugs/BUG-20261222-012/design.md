# 设计 — BUG-20261222-012 收口零匹配确认按目标首个文件查展示名：同目标其他文件里带 @Test 标题的用例被误判零匹配

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261222-005（收口零匹配确认不认 Swift Testing 显示名，已合入，提交 0697e64）。该修复在 `worktree-verification.mjs` 的零匹配判定里加了 `i_swiftDisplayNameOf(root, file, method)`，但传入的 `file` 取的是目标分组的 `group.file`——`i_closeoutCases` 按「测试目标」给登记用例分组，`file` 只记该目标下**第一条**登记的路径，后面其他文件的方法仍拿这条路径去查。单号经 `atb show` 核验真实存在。
- 关联前案：BUG-20261221-011（suite 内用例漏选）修的是过滤实参，本单的过滤实参是对的、用例确实执行了，只是执行确认环节认错文件，两单不重叠。
## 根因分析


`i_closeoutCases` 收集登记用例时按测试目标分组：`swift` 是 `Map<目标名, { file, target, chains }>`，`chains` 是「方法名 → 类型链」逐方法记录，而 `file` 只在首次建组时赋值一次（`if (!swift.has(key)) swift.set(key, { file: ref.path, … })）。类型链是逐方法算的所以是对的；展示名是在 `f_swiftZeroMatch` 里现查的，入参却用了这个整组共用的 `group.file`：

```js
const missing = methods.filter((method) => !i_swiftRangeExecuted(…, method, mode, i_swiftDisplayNameOf(root, file, method)));
// 调用处：f_swiftZeroMatch(logDir, step, root, revision, [method], filter, entry, args, swiftMode, group.file)
```

只要一个目标下登记了两个以上文件、且某方法所在文件不是第一条，展示名就查错文件。BUG-20261222-005 验证时用的包恰好是单文件登记，没有暴露。

## 方案方向（登记时初步判断，分析阶段定稿）

分组里把「方法 → 登记路径」逐方法记下来（与 `chains` 同形），零匹配判定按方法取自己的路径查展示名；同步、异步两体一起改。不新增依赖，只动 `worktree-verification.mjs` 与它的测试。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
