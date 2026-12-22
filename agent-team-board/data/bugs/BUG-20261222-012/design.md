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

## 方案

分组里把「方法 → 登记路径」逐方法记下来（与 `chains` 同形），零匹配判定按方法取自己的路径查展示名；同步、异步两体一起改。不新增依赖，只动 `worktree-verification.mjs` 与它的测试。

**定稿改动点**（`scripts/lib/worktree-verification.mjs`）：

1. `i_closeoutCases`：swift 分组对象在既有 `{ file, target, chains }` 之外增加 `paths: Map<方法名, 登记路径>`——每条 `code-ref-swift` 引用收集时 `group.paths.set(ref.method, ref.path)`，与 `chains` 逐方法记录同一位置；`file` 字段保留（首条路径仍是兜底取用口径，其他消费方不受影响）。
2. `i_runCloseoutChecks` 与 `i_runCloseoutChecksAsync` 的 swift 循环：`f_swiftZeroMatch(..., group.file)` 改为 `f_swiftZeroMatch(..., group.paths.get(method))`——每条命令只承载一个方法（BUG-20261215-015 起口径），按该方法自己的登记路径查展示名；`group.file` 不再进零匹配判定。
3. `f_swiftZeroMatch` 本体不动：入参语义从「分组首文件」改为「该方法自己的登记文件」，展示名查不到时回退按方法名确认、V2 轮次汇总等口径原样保留。

**公共接口影响**：无。`i_closeoutCases` / `i_runCloseoutChecks` / `i_runCloseoutChecksAsync` 的签名与返回结构不变，仅分组对象内部新增 `paths` 字段（返回值 `swift` Map 的值对象），现有消费方（worktree.mjs 两体、收口报告）不读取该字段以外的既有键，无 `arch/stack-public-api.json` 清单变更。

**测试**：新增红灯用例两例（见 test-cases.md）——SC-01 走 CLI 同步合回路径（report 收口合回前验证 + loop mergeback 合回后复验）、SC-02 走看板「确认并继续」异步合回路径（服务端 `i_mergeBackAsync` → `i_runCloseoutChecksAsync`），都以「同目标双文件登记、第二文件带 @Test 标题、输出只有展示名」复刻 litenvi-swift BUG-20261221-001 现场；swift 命令在命令边界承接，命令账本作实参观测面。

**开源选型（REQ-20260909-015）**：本单为既有内部逻辑的取值修正（分组记录补一个逐方法字段），无新能力引入，无合适开源库可复用——不引入依赖，不创建 licenses.md。

## 风险与边界

- `paths` 与 `chains` 同形逐方法记录，方法名重复登记（同文件同名方法）时 `i_resolveCaseRef` 已在收集期拒绝（「同名匹配多处」报错），不存在覆盖歧义。
- 展示名查找是只读文件读取，按方法取自己的路径不会引入额外 I/O 形态；路径越界（登记在项目外）由 `i_resolveCaseRef` 既有校验拦截。
- 单文件登记、无标题用例、查不到展示名的回退、零匹配拦截本身都不在本单改动面内，由既有护栏测试保障（EXPECT-03）。

## 实施记录（开发阶段补，2026-12-22）

按定稿改动点实施完成，全部落在 `scripts/lib/worktree-verification.mjs`（15 增 7 删），无其他源码改动：

1. `i_closeoutCases`：swift 分组对象建组时增加 `paths: new Map()`，每条 `code-ref-swift` 收集时 `group.paths.set(ref.method, ref.path)`，与 `chains` 同位置同形；`file` 字段保留。
2. `i_runCloseoutChecks` 与 `i_runCloseoutChecksAsync` 的 swift 循环：`f_swiftZeroMatch(..., group.file)` 两处均改为 `f_swiftZeroMatch(..., group.paths.get(method))`。
3. `f_swiftZeroMatch` 本体未动，仅同步注释里的入参语义（「分组首文件」→「该方法自己的登记文件」）与 `i_closeoutCases` 头注释的分组结构说明。

公共接口：无变更（`i_closeoutCases` / 两体签名与返回结构不变，仅分组值对象内部新增键），无 `arch/stack-public-api.json` 清单改动，未新增依赖。

验证记录（命令、范围与结果详见 test-report.md）：两条红灯用例修复前真实跑红（失败原因即 Bug 现场文本）、修复后转绿；受影响既有用例 27 例全部保持通过（含 EXPECT-03 两条显示名护栏）；`npm run lint` 0 错误 0 警告。

实施中遇到的环境事项（非本单代码缺陷，如实留痕）：工作区内跑 swift-suite-filter 等自建内存卷的既有用例时，首次失败于「lite-cmd-node：npm 依赖未准备：cron-parser」——工作区布局下依赖经存放根 `node_modules` 链接提供，这些用例自建 `fs.t_mock` 排除清单未附带该链接（BUG-20261221-012 修复未覆盖的残留面），失败发生在测试环境装配期、未触及本单改动代码，且同批用例在主仓 dev 布局全部通过。按守卫报错原文指引「请先在源码目录准备依赖」，在工作区根创建 `node_modules` 链接（gitignored，随存放根布局约定指向主仓依赖）后全部通过；该残留不影响本单结论，已登记后续修复（BUG-20261222-017）。
