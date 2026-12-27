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

调用链核查（分析四道检查·步骤四）：`i_swiftRangeExecuted` 全仓共 3 个调用点——

1. `scripts/lib/worktree-verification.mjs` `f_swiftZeroMatch`（合回前验证与合回后复验共用）：**传入展示名**（`i_swiftDisplayNameOf` 按登记文件源码读取），是本单缺陷的唯一暴露路径，也是 BUG 现场路径——退出码 0 但确认不了已执行时补记零匹配失败结论、合回被拒。本单修这里认不出的输出形态。
2. `scripts/lib/case-run.mjs` `f_spawnSwiftFilter`（开发侧单跑 / loop 范围执行）：**不传展示名**，只按方法名确认。
3. `scripts/lib/batch.mjs` `f_rerunSwiftMethods`（全量失败显式重跑）：**不传展示名**，只按方法名确认。

另核查到两处自行按方法名匹配 Swift 输出的消费方：`scripts/lib/refine-verification.mjs` `f_checkSwiftRed`（分析红灯核验）与 `scripts/lib/cron-tasks.mjs` `f_rerunSwiftFailures`（定时测试重跑）。这些调用点本来就不经展示名分支——「纯展示名输出（不带方法名）认不出」在那里是 BUG-20261222-005 接线范围的另一处缺口（与展示名前缀形态无关，不修也影响不带参数的展示名用例），根因与本单不同。

处置：属「另一缺口」，不在本单扩改（本单只动展示名分支的形态识别）；是否给这些调用点接展示名建议人工单独登记条目处理。

## 实施记录（开发阶段补）

- **修复点**：`scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftRangeExecuted` 展示名分支按方案落地——展示名汇总行确认形态从两种扩到四种，实现为一个前缀正则：`✔/✘ Test "展示名" (?:with [1-9]\d* test cases )?passed|failed`（N 为正整数；可选段覆盖「无 with N test cases」既有两形态与「带 with N test cases」新增两形态）。展示名先经新增私有函数 `f_escapeRe` 转义正则元字符再参与字面比对（含括号、点等元字符的名字不误配），不做模糊匹配；`✘ Test case … recorded an issue` 单条行不满足任何前缀（`Test case` ≠ `Test "`），不会误当整例执行确认。判定顺序不变：方法名分支 → 展示名分支 → V2 轮次汇总。
- **既有护栏测试的环境装配适配**（不改任何断言、输入与预期）：`swift-suite-filter-bug-20261221-011.test.mjs` 与 `swift-stack-req-20261215-002.test.mjs` 两文件写于主仓布局时期，fs 模拟排除清单未透传工作区布局的依赖根（存放根共享 `node_modules`），在条目工作区跑会因依赖检查误报「npm 依赖未准备：cron-parser」整体失败（失败发生在环境装配阶段，非业务断言；主仓 dev 分支对照同文件全绿）。按 BUG-20261221-012 既有先例给两文件的 `fs.t_mock({ exclude })` 补 `...i_dependencyExcludeRoots()` 透传，使其可在条目工作区完成 EXPECT-04 护栏回归；用例口径零改动。
- **验证**（工作区根执行，v2 范围）：
  - 红灯确认（修复前）：`node --test scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs` → 2 例全红，失败原因即 BUG 现场「零匹配：登记方法 testClickDeliversMockSelection 未在输出中确认执行」。
  - 修复后同命令 → 2 例全绿；单跑循环 3 轮全绿（稳定性复核，非界面用例）。
  - 并行复核：与 swift-suite-filter、swift-stack 同跑 → 18 例全过（含显示名放行 / 拒绝护栏两例与零匹配拦截既有用例）。
  - lint：`npm run lint` → 退出码 0（0 错 0 警）。
  - 交叉核对：主仓 dev（不含本单改动）同族 6 文件并行 28 例全绿基线；工作区其余 3 个旧 swift 测试文件（swift-filter-015 / manifest-017 / mode-routing-012）因同样的既有 exclude 缺口在装配阶段失败，与本单修复无关（不在本单扩改）。
- 无开源库引入、无新增用例（分析阶段登记的 SC-01 / SC-02 即全部用例），test-cases.md 与 README 规格无改动。

## 方案

修复点收敛在 `i_swiftRangeExecuted` 的展示名分支，把可确认的汇总行形态从两种扩到四种（整行前缀精确比对，不做子串 / 模糊匹配，N 为正整数）：

- `✔ Test "展示名" passed`（既有）
- `✔ Test "展示名" with N test cases passed`（新增，EXPECT-01）
- `✘ Test "展示名" failed`（既有）
- `✘ Test "展示名" with N test cases failed`（新增，EXPECT-02 / EXPECT-03）

判定顺序与既有口径不变：先按方法名认 ✔/✘ 用例行（`i_swiftCaseExecuted`），再走展示名分支，最后 V2 模式认正数轮次汇总；展示名由 `i_swiftDisplayNameOf` 按登记方法源码的 `@Test("…")` 首个字符串字面量读取，不做模糊匹配。`✘ Test case … recorded an issue` 单条行不带 `with N test cases` 汇总形态，不满足任何前缀，不会误当整例执行确认（EXPECT-03 负面口径）。

不新增依赖，只动 `lintest-info.mjs` 与它的测试；无开源库引入，不建 licenses.md。

**测试**：`scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs`，2 例红灯（SC-1 / SC-2，登记在条目 test-cases.md），经 mock agent 走真实合回链路（loop next → claim → report → receipt → loop mergeback），swift 在外部命令边界承接真实形态的 Swift Testing 输出。SC-2 的退出码取 0 属构造形态：真实失败退出码非 0、由退出码判失败，不进入零匹配分支；退出码 0 是零匹配确认唯一可达的输入前提，用于在该入口隔离核验「已执行确认与通过与否解耦」的分支合同（EXPECT-02），输出行本身用真实形态（`Test case` 单条行 + `with N test cases` 汇总行）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

本单为对既有自研函数的输出形态识别修正（约 2 行判定条件），无可复用的开源库，不引入依赖、不建 licenses.md。

## 风险与边界

- 修复只放宽「展示名 + with N test cases」两种形态的已执行确认，不改判定顺序、不改零匹配拦截前提（退出码 0 才补记）、不改 V2 轮次汇总口径；`Test case` 单条行、其他用例的展示名、模糊形态都不放行。
- 既有护栏用例不受影响：`swift-suite-filter-bug-20261221-011.test.mjs` 的显示名放行 / 拒绝两例走原前缀形态；零匹配拦截（显示名查不到、方法名不在输出）行为不变。
- 不给 case-run / batch 重跑 / cron 重跑 / 分析红灯核验接展示名（见「调用链核查」的处置）；若人工认为需要，建议单独登记条目，避免本单范围扩大。
- V2 模式（atb-lintest 插件）下展示名分支同样生效（分支在 V2 轮次汇总判定之前）；本单不验证插件输出格式，与 BUG 现场一致的 V1 形态为准。
