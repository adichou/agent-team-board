# 测试用例 — BUG-20261227-005 serve 类测试夹具以仓库根常量拼接 node_modules 链接进假世界，条目工作区内运行时悬空致 serve 用例环境性失败

## 用例统计

- **总数：2 条本单红灯用例**（config 分区约定守护：读真实技能原文断言文字要求 + 真实盘临时目录模拟布局 + 测试源码树结构扫描，不驱动 atb 命令、不进内存假世界），文件为 `scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs`。
- **按预期行为分组**：
  - **EXPECT-01 工作区内运行 serve 测试依赖命中、环境性失败清零**：SC-02。
  - **EXPECT-02 主仓行为不变**：SC-02（预期 2 主仓布局基线承载，同一用例，统计只计一次）。
  - **EXPECT-03 夹具统一经 i_dependencyRoot()、扫描无残留**：SC-01（结构守护）。
- **用例影响**：新增 2 / 修订既有用例 0（5 个 serve 文件自身的既有用例断言全部不动，只改各文件一处夹具行的链接目标，修复后自然恢复绿；SC-02 修复后需把内联复刻的定位同步改为 `i_dependencyRoot()`——方法名与断言语义不变，见「既有用例影响与修订留档」）。
- **入口分区**（`atb/no-undeclared-entry-in-test`）：本单用例文件属 `config/` 分区——守护对象是交付给 Agent 的分析技能扩展（`skills/atb-refine-ext/SKILL.md`，eslint.config.mjs 登记的 skillsDir 技能文件），文件名按「技能目录名-后缀段」守护名族（BUG-20261224-002 SPEC-04）取 `atb-refine-ext-bug-20261227-005.test.mjs`，与同目录 atb-refine-ext-bug-20261227-004.test.mjs 同族；每例真实读取 SKILL.md 并对原文断言（入口路由到 test-writing.md）。lite 卷装配 `fs.t_mock({ exclude: [仓库根, 存放根依赖链接（i_dependencyExcludeRoots()，BUG-20261222-007 口径）, 模拟布局临时目录] })`；SC-02 的模拟布局在 t_mock 前经 lite-fs 原生透传建在真实盘（软链与存在性检查就是被测的真实 Node 解析行为）。
- **登记时实测（条目工作区，dev 现状即缺陷现状，2026-12-27 分析轮）**：
  - 本单用例：`node --test scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs` → `# tests 2 · # pass 0 · # fail 2`，退出码 1，两条均为 `ERR_ASSERTION` 红灯：SC-01 红在预期 2（「仍违规 5 个文件」清单非空，点名文件与 README 影响范围逐个一致）；SC-02 红在预期 3（工作区布局链出 `<临时布局>/atb-cmdstart/node_modules/agent-team-board/node_modules` 悬空链接；预期 2 主仓布局基线在其前已通过）。
  - 位置无关性：给工作区根临时补 node_modules 软链后重跑 → 同样 `# fail 2`；移除补链（干净工作区，缺陷原生形态）重跑 → 同样 `# fail 2`——红灯不依赖运行位置与绕过软链（补链仅作对照证据，已拆除）。
  - `npm run lint`（工作区全量）→ 0 错误 0 警告（退出码 0）。
  - 缺陷现场对照（承载 EXPECT-01 的现场形态）：干净条目工作区内 5 个 serve 文件 `node --test` 共 21 例、11 例环境性失败（`ERR_MODULE_NOT_FOUND: Cannot find package 'litenvi-node'`，逐文件数字见 README 问题现象表）；给工作区根临时补链后重跑 serve-project-scope-bug-20261212-004 从 0/3 转 3/3，证明失败原因是夹具链接悬空而非用例断言。
- **未覆盖范围（如实说明）**：
  - **端到端「工作区内跑 5 个 serve 文件环境性失败清零」（EXPECT-01 的现场形态）**：由 5 个文件自身的既有用例在修复后自然承载（开发验收时于干净工作区复跑，数字基线见 README/本文件登记时实测）；本单以 SC-02 的模拟布局等效验证链路解析行为，不在分析阶段再造完整的 serve 假世界端到端用例。
  - **`i_dependencyRoot()` 自身的解析健壮性**：既有护栏（BUG-20261227-004 的 SC-01 在同深度验证两种布局命中；BUG-20261222-007 / BUG-20261224-005 既有用例），本单不改 helper，不重复登记。

### 场景登记

- SCEN-01 扫描 scripts/tests/ 测试源码树查「仓库根常量拼接 node_modules 链进假世界」写法残留（对应：EXPECT-03 SC-01）
- SCEN-02 模拟条目工作区布局（存放根有依赖软链、工作区根没有、测试文件位于存放根下一级 scripts/tests/bin/tasks）下，serve 夹具依赖链接链进假世界安装产物后解析 litenvi-node（对应：EXPECT-01 SC-02）
- SCEN-03 模拟主仓布局（仓库根直接含 node_modules）下同一夹具机制的基线解析（对应：EXPECT-02 SC-02）

### 待人工确认

- 无。修法方向已按可核实证据定为「复用 BUG-20261222-007 的 i_dependencyRoot() 共享 helper」（004 同构先例 + helper 已在同深度验证两种布局命中，见 design.md「方案」）；不涉及 UI，界面展示节声明不涉及（见 README 相关节）。

## 既有用例影响与修订留档

本单改动点：5 个 serve 测试文件各自的「定位仓库 node_modules → 软链进假世界安装产物」夹具行（README「影响范围」有逐文件行号）。这些文件的**既有用例断言一字不动**——夹具链接目标换成 `i_dependencyRoot()` 后解析结果与原意图（仓库依赖实际所在那份）一致，用例行为不变；它们当前在干净工作区内的 `ERR_MODULE_NOT_FOUND` 环境性失败随本单自然消失。反查口径：受影响的就是这 5 个文件自身（全仓逐形态 grep 复核——path.join 拼接、模板串拼接、字符串拼接、new URL 变体逐个核对，命中恰为这 5 个；共享骨架 lib/、bin/agent 分区、004 已修的 34 文件均已走共享口径，不在本单范围）。

**修订动作清单（开发阶段执行，完成标准 = SC-01 扫描零命中 且 SC-02 转绿）**：

| 分组 | 文件 | 修订动作 |
| --- | --- | --- |
| serve 五文件（各 1 处） | scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002 / serve-beta-title-req-20261210-007 / serve-command-module-mode-bug-20261209-003 / serve-project-scope-bug-20261211-002 / serve-project-scope-bug-20261212-004（均 .test.mjs） | 夹具行链接目标改 `i_dependencyRoot()`，并在既有 `installed-atb.mjs` 导入行补 `i_dependencyRoot`（各文件共 2 行改动） |
| 本单守护文件 | scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs | SC-02 内联复刻的定位（`f_legacyServeFixtureLink`）同步改为调用 `i_dependencyRoot()`（方法名 `testServeFixtureDepLinkHitsRealDependencyInWorktreeLayout`、调用形态与断言语义不变，用例正文零改动；不改则该用例保持红灯） |

不受影响的核查：`req-detail-testcase.test.mjs` 的 `f_REPOSITORY_ROOT`（只作消息数据传给 coverage 夹具，不链依赖）；`serve-source-relay.mjs` 的仓库根（只定位源码入口 scripts/atb.mjs，工作区内真实存在）；dep-debug / deps-consistency / mergeback-depdebug 系列的 node_modules 命中（内存卷假项目布局与临时目录 demo 包，非仓库依赖定位）；cli-bin 系列的安装前缀 lib/node_modules（mock npm 前缀）。

## 具体用例

### EXPECT-01 条目工作区内运行 serve 类测试，夹具依赖链接命中、环境性失败清零

预期原文：修复后在条目工作区内（工作区根没有 node_modules、依赖软链在工作区存放根）直接运行 5 个 serve 测试文件，夹具链进假世界安装产物的 node_modules 命中依赖实际所在的那份（可解析到 litenvi-node），不再出现 `ERR_MODULE_NOT_FOUND` 类环境性失败，用例回到各自应有红绿；且不得以在工作区根新增 node_modules 链接的方式实现。验收：SC-02 在模拟工作区布局下断言夹具机制链进安装产物后可解析 litenvi-node（登记时红灯，红点即仓库根常量拼接链出悬空链接）；修复后在干净工作区复跑 5 个文件，11 例环境性失败清零。

#### 正常流程

##### SC-02 工作区布局下 serve 夹具依赖链接应命中真实依赖

- 对应预期：EXPECT-01（预期 3）；同时承载 EXPECT-02（预期 2 主仓布局基线）。
- 前置：真实盘临时目录搭出的两种布局（软链目标取 `i_dependencyRoot()` 实际所在那份依赖），各复刻一份 serve 夹具的安装产物骨架并按夹具现行机制把仓库依赖软链进安装产物；读取 skills/atb-refine-ext/SKILL.md 与 test-writing.md 真实原文作守护证据。
- 真实入口操作：按 serve 夹具现行「仓库根常量拼接 node_modules」逻辑链进安装产物，检查安装产物内 litenvi-node 可解析（本单实测的失败依赖）。
- 明确预期：①技能入口路由到 test-writing.md 且测试约定写明禁止该写法；②主仓布局下安装产物内可解析 litenvi-node（基线，登记时通过）；③工作区布局下同一机制链出的链接同样可解析（登记时红灯——链出悬空链接，与生产缺陷同一机理：安装形态 atb serve 启动即 ERR_MODULE_NOT_FOUND）。
- 实际文件/方法：`scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs` 的 `testServeFixtureDepLinkHitsRealDependencyInWorktreeLayout`。

```code-ref-js
{"path": "scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs", "method": "testServeFixtureDepLinkHitsRealDependencyInWorktreeLayout"}
```

### EXPECT-02 主仓 dev 检出下 serve 类测试结果不变

预期原文：主仓布局下 5 个文件的夹具行为与修复前一致——依赖定位继续命中仓库根内那份 node_modules，既有用例红绿结果不变。验收：SC-02 预期 2 在模拟主仓布局（仓库根直接含 node_modules 软链）下断言现行机制链进安装产物后可解析 litenvi-node——该基线断言在修复前后都必须通过（修复后由 `i_dependencyRoot()` 承载同一断言）；开发验收时于主仓 dev 检出复跑 5 个文件，红绿与修复前一致。

#### 正常流程

##### SC-02 主仓布局基线（同上用例，预期 2）

- 对应预期：EXPECT-02。用例与引用同 EXPECT-01 的 SC-02（预期 2 主仓布局基线），统计只计一次。
- 明确预期：主仓布局下夹具现行机制链进安装产物后可解析 litenvi-node；修复后该断言经 `i_dependencyRoot()` 保持通过，主仓既有用例红绿不变。
- 实际文件/方法：`scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs` 的 `testServeFixtureDepLinkHitsRealDependencyInWorktreeLayout`。

```code-ref-js
{"path": "scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs", "method": "testServeFixtureDepLinkHitsRealDependencyInWorktreeLayout"}
```

### EXPECT-03 夹具定位依赖不再依赖「仓库根自己就有 node_modules」的假设

预期原文：5 个 serve 文件的夹具链接目标改经共享 helper `i_dependencyRoot()`，scripts/tests/ 测试源码树不再保留「仓库根常量拼接 node_modules 软链进假世界」的写法；既有约定文档 test-writing.md 已写明该禁止，本单不放宽。验收：SC-01 扫描零命中（登记时 5 个文件命中）。

#### 正常流程

##### SC-01 测试夹具不再以仓库根常量拼接 node_modules 链进假世界

- 对应预期：EXPECT-03。
- 前置：读取 skills/atb-refine-ext/SKILL.md 与 test-writing.md 真实原文作守护证据；扫描仓库 scripts/tests/ 测试源码树全文。
- 真实入口操作：按本单确认形态的扫描模式（软链源为「仓库根常量 + path.join 拼接 node_modules」的已确认变体；模板串拼接为同形态预防变体，登记时无现存实例）逐文件匹配——与 004 守护的「new URL 相对段 / 仓库根常量逐包镜像」清单不重叠。
- 明确预期：①技能入口路由到 test-writing.md、测试约定写明禁止该写法；②违规清单为空（登记时红灯——5 个 serve 文件命中，诊断消息逐文件点名）。
- 实际文件/方法：`scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs` 的 `testNoRepoRootJoinedNodeModulesFixture`。

```code-ref-js
{"path": "scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs", "method": "testNoRepoRootJoinedNodeModulesFixture"}
```

## 界面展示

不涉及界面改动：本单只改测试夹具的依赖定位方式与守护用例，Status Board 页面无任何变化。

## 未覆盖范围

- 端到端现场形态（工作区内跑 5 个 serve 文件的环境性失败清零）与 `i_dependencyRoot()` 自身健壮性：见「用例统计」的未覆盖范围说明（由受影响文件既有用例修复后自然承载 / 既有护栏，本单不新增登记）。
- 工作区存放根依赖链接自身的建链行为（何时建、指向哪）：BUG-20261212-011 既有用例（worktree-deps-link-bug-20261212-011.test.mjs）护栏，本单不改布局，不重复登记。
