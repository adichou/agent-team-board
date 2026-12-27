# BUG-20261224-005 dev 全量测试红灯从 2 例涨到 75 例：守卫与钩子拦截类用例大面积失败

- 状态：accepted（分析中，run-20261224-142845-8cbd）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261221-012（A 族：守卫夹具依赖根推导对本地链接布局不健壮）与 REQ-20261215-005 / REQ-20261215-007（B 族：四要素规则升级后，refine 核验的内嵌样例夹具未同步整改），逐族归因见 design.md「根因分析」
- 创建：2026-12-24T05:08:27.482Z

## 问题现象

在 dev 检出上执行 `npm test`（pretest lint + `node --test scripts/tests/**/*.test.mjs`）出现大面积既有失败，全量基线常红，新引入的失败会淹没在既有失败里。登记时（12-24 05:05 全量）为 2545 例中 75 例失败；本单分析轮于 12-24 14:28 在当前 dev（bfb5055a4）重新实测：**2554 例中 74 例失败，退出码 1**（完整 TAP 日志 `agent-team-board/runtime/dispatch/fulltest-2026-12-24T06-28-24-3NZ.log`，逐例归因与证据见同目录 `fulltest-diagnosis-bug-20261224-005.md`）。对照最近一次干净全量（12-23 11:33：2537 例仅 2 例失败，且那 2 例已在当天 18:59 修复），回归发生在 12-23 11:33 之后。

74 例失败按根因分两族，另登记时列出的「清单登记与真实依赖字段保持一致」11 例已由 BUG-20261224-002（12-24 13:17 合回）修绿，不再是失败项：

**A 族（61 例）——守卫与钩子拦截类用例整体失真。** hooks.test.mjs 的 S1/S2/S3/S6/S7/S8/S10（Agent 直写状态文件、无锁改源码、流程外 git 提交、人工专属状态命令应被拦截而未拦截）、SPEC-17-01/02（把条目置为已合入应被守卫拦截）、guard-fixture-closure 两文件的夹具防线用例、worktree-guard / worktree-guard-cd-relative / worktree-main-guard / worktree-main-guard-readonly 的工作区与主仓源码拦截用例、root-doc-guard 与 board-cred-doc-guard 的根文档提交守卫用例、commit-guard-hint、merged-state-guard、mock-agent-init-adapter、lite-ai-agent 与 codex 宿主拦截用例。失败形态两类：应被拦截的操作拿到 `blocked=false`（真实执行了写入/提交），或工具层抛「File has not been read yet. Read it first before writing to it.」。真实会话里的守卫不受影响（登记本条时就被它拦过），失败的只是测试夹具里的守卫。

**B 族（13 例）——refine 回执核验场景被样例用例的 lint 报错拦下。** case-registration（SC-07、SC-17）、spec-mapping-no-dedicated-case（1.1、1.4、2.1a、2.2、4.1b）、refine-existing-refs（SC-01～SC-04 旧格式登记与回退）、refine-spec-baseline（SC-02）、refine-done-reject-no-item-ids（SC-01）里期望「回执照常通过 / 按预期退回」的用例失败；失败诊断显示样例用例被 `atb/no-missing-test-comment` 报「紧邻注释缺少：「输入：」、「预期：」」。

根因结论（详见 design.md）：登记时怀疑的 fd4989b88 与 REQ-20261215-007 提交内容都不是直接原因。两族的共同触发背景是 12-23 11:33 之后主仓按 package.json「//」登记的官方工作流做了依赖本地链接（`npm install --no-save ../litenvi-node ../atb-eslint-plugin`）；A 族在此布局下因夹具依赖根推导错误而守卫加载失败，B 族因本地链接（及后续发布版）的插件带四要素新规则而内嵌样例过期。登记时「在临时 worktree 里二分时失败会随目录布局变化」的现象与 A 族机理一致：条目工作区布局的依赖在存放根链接里，同样的推导错误在任何 worktree 检出上都会复现。

危害：v2 模式收口只跑本单关联用例，全量基线是共享夹具被改坏时的唯一兜底；基线常红会让真实回归（如 skills 打包门禁曾被悄悄打红隔天才发现）无人察觉。

## 复现步骤

1. 准备环境：检出 agent-team-board 仓库 dev 分支，按 package.json「//」登记执行依赖本地链接：`npm install --no-save ../litenvi-node ../atb-eslint-plugin`（依赖包为同级目录的开发检出；当前主仓与存放根 `agent-team-board-worktrees/node_modules` 即此布局）。
2. 执行全量测试：`npm test`。
3. 观察结果：汇总行 `# tests 2554 / # pass 2480 / # fail 74`，退出码 1；74 例失败与 README「问题现象」的两族清单、`fulltest-diagnosis-bug-20261224-005.md` 的逐文件分布对照。
4. 单族复核：`node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs`（A 族单跑即红，断言诊断含「工具层异常（守卫副本未加载、拦截被短路时的典型形态）：File has not been read yet」）；`node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`（B 族单跑即红，诊断含四要素缺失报错）。
5. 对照布局因素（可选）：`npm install` 恢复 npm 版依赖后 A 族复绿（12-23 11:33 全量即此状态）；恢复链接后 A 族复红。B 族与依赖布局无关，链接与否都红。

## 预期行为

修复后 dev 在官方记载的两种依赖布局（npm 安装、本地链接）下全量 `npm test` 都恢复 0 失败，且每例失败都有明确归因与去向：夹具缺陷修夹具，过期样例补样例，不放宽任何守卫与核验断言。以下按族给出分项预期（EXPECT 编号供 test-cases.md 与场景登记引用）：

- **EXPECT-01 守卫夹具依赖根在任何官方布局下都指向含声明依赖的那份 node_modules**
  - `scripts/tests/lib/installed-atb.mjs` 的 `i_dependencyRoot()` 不得因 litenvi-node 经符号链接安装而把依赖根推导到仓外目录：主仓布局应落到仓库根内那份 node_modules，条目工作区布局应落到存放根链接那份（BUG-20261221-012 既有约定保持）；推导结果必须是「存在且装有本仓声明依赖（如 espree、litenvi-node）的 node_modules 目录」。fs mock 排除清单与各守卫夹具的依赖符号链同口径受益。
  - 验收：新登记用例「依赖根推导契约」复绿——`i_dependencyRoot()` 返回的目录以 node_modules 结尾、其下能解析到 espree 与 litenvi-node；npm 布局与本地链接布局下都成立。
- **EXPECT-02 守卫钩子拦截类用例全部复绿，拦截语义不放宽**
  - 夹具依赖根修复后，守卫模块副本在夹具世界里可完整加载（espree 等裸导入可解析），守卫恢复按原判定拦截：A 族 61 例全部复绿（hooks S1/S2/S3/S6/S7/S8/S10、SPEC-17-01/02、夹具闭包防线 7 例、worktree 四个文件 23 例、root-doc 与 board-cred 文档守卫 9 例、merged-state-guard 2 例、mock-agent-init-adapter 6 例、lite-ai-agent 3 例、commit-guard-hint 1 例、codex 1 例）。被拦截的调用拿到 `blocked=true` 与可读拦截原因，文件内容不变；放行的调用照旧真实落盘。不修改任何守卫判定逻辑，不放宽 hooks.json 形态断言。
  - 验收：新登记用例「本地链接布局下守卫夹具仍拦截状态直写」复绿；上述既有用例在 `npm install` 恢复 npm 依赖后与本地链接布局下均绿。
- **EXPECT-03 refine 回执核验的内嵌样例满足现行四要素注释规则**
  - 5 个 refine 核验测试文件内嵌的样例用例生成器把注释模板补全为四要素（场景/输入/预期，单号按既有样例口径保留），使样例在现行 `atb/no-missing-test-comment` 规则下 lint 通过：B 族 13 例全部复绿（case-registration SC-07/SC-17、spec-mapping 1.1/1.4/2.1a/2.2/4.1b、refine-existing-refs SC-01～SC-04、refine-spec-baseline SC-02、refine-done-reject-no-item-ids SC-01）。只补样例注释，不改回执核验逻辑、不放宽规则。
  - 验收：新登记用例「refine 样例夹具四要素齐备」复绿——5 个文件的样例注释模板都含「场景：」「输入：」「预期：」标注；既有 13 例在当前布局下复绿。
- **EXPECT-04 dev 全量恢复 0 失败并可作为常绿基线**
  - 上述两族修复合回后，dev 上全量 `npm test`（npm 布局与本地链接布局各跑一次）恢复约 2554 例 0 失败、退出码 0。登记时列出的「清单登记」11 例已由 BUG-20261224-002 修复，不列入本单验收范围；本单验收以当前 74 例全部归零为准。
  - 验收：两种依赖布局下各一次 `npm test` 全量 0 失败；本单登记的红灯用例（SC-01～SC-63）全部复绿。

### 界面展示

不涉及界面改动。缺陷与修复都发生在 Node.js 测试夹具装配与测试样例注释层（`scripts/tests/lib/installed-atb.mjs` 的依赖根推导、5 个 refine 核验文件的内嵌样例模板），看板网页与任何用户可见界面均不受影响。
