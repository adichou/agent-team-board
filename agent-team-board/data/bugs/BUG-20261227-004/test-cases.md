# 测试用例 — BUG-20261227-004 测试夹具按「相对测试文件向上数四级」定位仓库 node_modules，在条目独立工作区内运行时链到不存在的路径，致 ESLint 无法启动、用例批量误报失败

## 用例统计

- **总数：3 条本单红灯用例**（config 分区约定守护：读真实技能原文断言文字要求 + 真实盘临时目录模拟布局 + 测试源码树结构扫描，不驱动 atb 命令、不进内存假世界），文件为 `scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs`。
- **按预期行为分组**：
  - **EXPECT-01 工作区内运行依赖解析命中**：SC-01。
  - **EXPECT-02 主仓行为不变**：SC-01（预期 2 主仓布局基线承载，同一用例，统计只计一次）。
  - **EXPECT-03 不再依赖固定深度假设、约定成文**：SC-02（结构守护）、SC-03（约定文档守护）。
- **用例影响**：新增 3 / 修订既有用例 0（34 个受影响文件自身的既有用例断言全部不动，只改各文件夹具的链接目标，修复后自然恢复绿；SC-01 修复后需把内联复刻的四级定位同步改为 `i_dependencyRoot()`——方法名与断言语义不变，见文末「既有用例影响与修订留档」）。
- **入口分区**（`atb/no-undeclared-entry-in-test`）：本单用例文件属 `config/` 分区——守护对象是交付给 Agent 的分析技能扩展（`skills/atb-refine-ext/SKILL.md`，eslint.config.mjs 登记的 skillsDir 技能文件），文件名按「技能目录名-后缀段」守护名族（BUG-20261224-002 SPEC-04）取 `atb-refine-ext-bug-20261227-004.test.mjs`；每例真实读取 SKILL.md 并对原文断言（入口路由到 test-writing.md），与同目录 atb-dev.test.mjs 的既有守护形态一致。lite 卷装配 `fs.t_mock({ exclude: [仓库根, 存放根依赖链接（i_dependencyExcludeRoots()，BUG-20261222-007 口径）, 模拟布局临时目录] })`；SC-01 的模拟布局在 t_mock 前经 lite-fs 原生透传建在真实盘（软链与存在性检查就是被测的真实 Node 解析行为）。
- **登记时实测（条目工作区，dev 现状即缺陷现状，2026-12-27 分析轮）**：
  - 本单用例：`node --test scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs` → `# tests 3 · # pass 0 · # fail 3`，退出码 1，三条均为 `ERR_ASSERTION` 红灯：SC-01 红在预期 3（工作区布局解析出 `…/wt/node_modules` 悬空链接；预期 2 主仓布局基线在其前已通过）、SC-02 红在「仍违规 34 个文件」清单非空（与 README 影响范围清单一致）、SC-03 红在 test-writing.md 无 `i_dependencyRoot` 约定。
  - 位置无关性：移除工作区根补的 node_modules 软链（干净工作区，缺陷原生形态）后重跑 → 同样 `# fail 3`——红灯不依赖运行位置与绕过软链。
  - `npm run lint`（工作区全量）→ 0 错误 0 警告（退出码 0）。
- **未覆盖范围（如实说明）**：
  - **端到端「工作区内跑受影响文件不再报 ESLint 无法启动」（EXPECT-01 的现场形态）**：由 34 个受影响文件自身的既有用例在修复后自然承载——它们在干净工作区内从「环境性失败」转回各自应有红绿（BUG-20261227-003 的 test-cases.md 已留「工作区需先链 node_modules」的同类记录）；本单以 SC-01 的模拟布局等效验证解析行为，不在分析阶段再造一个完整的「分析回执世界」端到端用例。
  - **f_lint / refine-verification 自身的解析健壮性**：设计形态下 `createRequire` 沿父目录解析已能命中存放根链接（BUG-20261212-011 的设计即保证），本单不改 refine-verification.mjs，不为它新登记用例。

### 场景登记

- SCEN-01 模拟条目工作区布局（存放根有依赖软链、工作区根没有、测试文件位于存放根下一级 scripts/tests/bin/tasks）下夹具定位仓库依赖（对应：EXPECT-01 SC-01）
- SCEN-02 模拟主仓布局（仓库根直接含 node_modules）下同一夹具定位解析（对应：EXPECT-02 SC-01）
- SCEN-03 扫描 scripts/tests/ 测试源码树查「相对定位仓库 node_modules」写法残留（对应：EXPECT-03 SC-02）
- SCEN-04 测试约定文档 test-writing.md 写明夹具依赖定位约定（对应：EXPECT-03 SC-03）

### 待人工确认

- 无。修法方向已按可核实证据定为「复用 BUG-20261222-007 的 i_dependencyRoot() 共享 helper」（同构先例 + 主仓行为等价论证，见 design.md「方案」）；不涉及 UI，界面展示节声明不涉及（见 README 相关节）。

## 既有用例影响与修订留档

本单改动点：34 个受影响测试文件各自的「定位仓库 node_modules → 软链进假世界」夹具行（README「影响范围」有性质归类）。这些文件的**既有用例断言一字不动**——夹具链接目标换成 `i_dependencyRoot()` 后解析结果与原意图（仓库依赖实际所在那份）一致，用例行为不变；它们当前在干净工作区内的「ESLint 无法启动」环境性失败随本单自然消失。反查口径：受影响的就是这 34 个文件自身（逐个 grep 复核，无第五种变体；共享骨架 lib/ 与 bin/agent 分区已在 BUG-20261221-012 / BUG-20261222-007 / BUG-20261222-008 轮改用共享口径，不在本单范围）。

**修订动作清单（开发阶段逐文件执行，完成标准 = SC-02 扫描零命中）**：

| 分组 | 文件 | 修订动作 |
| --- | --- | --- |
| bin/tasks（27 个，各 1 处，除注明外） | autoplan-doc-commit-bug-20261129-004 / case-registration-req-20261125-004 / dev-report-spec-mapping-req-20261201-003 / js-loader-closeout-bug-20261218-011 / lintest-range-req-20261222-003 / manifest-language-req-20261218-014 / refine-autocommit-bug-20261125-001 / refine-done-reject-no-item-ids-bug-20261212-009 / refine-existing-refs-bug-20261128-008 / refine-mjs-redlight-bug-20261221009 / refine-nored-mapping-bug-20261221009 / refine-pending-gate-req-20261211-006 / refine-scenario-gate-bug-20261215-002 / refine-scenario-gate-req-20261212-003 / refine-spec-baseline-req-20261201-001 / refine-stack-gate-bug-20261220001 / refine-stack-mismatch-bug-2026121717 / refine-verification-req-20261124-002 / report-mapping-feedback-no-item-ids-bug-20261212-009 / swift-filter-bug-20261215-015 / swift-manifest-bug-20261215-017 / swift-omit-target-degrade-bug-20261225-011 / swift-stack-req-20261215-002 / swift-suite-filter-bug-20261221-011 / ts-closeout-req-20261216-009（均 .test.mjs，前缀 scripts/tests/bin/tasks/） | 夹具行链接目标改 `i_dependencyRoot()` |
| bin/tasks（2 个，各 2 处——双假世界） | spec-mapping-no-dedicated-case-req-20260916-008 / spec-mapping-badref-message-bug-20261227-003 | 两处夹具行均改 `i_dependencyRoot()` |
| bin/loop（4 个） | lang-router-req-20261218-002 / lint-hint-stack-req-20261218-008 / stack-aware-prompts-req-20261216-008 / xcodeproj-litenvi-bug-20261222-010 | 同上 |
| bin/commands（1 个） | code-parser-req-20261218-004 | 同上 |
| ui/requirements（2 个变体） | analysis-test-result-req-20261124-007（`new URL('node_modules', f_REPO)`）/ req-detail-testcase（`f_REPOSITORY_ROOT` 逐包镜像） | 依赖定位改 `i_dependencyRoot()`；仍被仓库根文件读取使用的常量保留 |
| 本单守护文件 | scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs | SC-01 内联复刻的四级定位同步改为调用 `i_dependencyRoot()`（方法名 `testFixtureDepResolveHitsEslintInWorktreeLayout`、断言语义不变；不改则该用例保持红灯） |

不受影响的核查：scripts/tests/lib/ 骨架（已走共享口径）、bin/agent/ 全部（BUG-20261222-007 已改）、config/ 既有守护（不含仓库依赖定位）、export/ 分区（无夹具链接）、其余 ui/ 文件（grep 复核无该写法）。34 个文件内的既有用例红绿在主仓检出下不受本单影响（主仓解析结果等价）。

## 具体用例

### EXPECT-01 条目工作区内运行受影响测试，依赖解析命中、不再出现「ESLint 无法启动」

预期原文：修复后在条目工作区内（工作区根没有 node_modules、依赖软链在工作区存放根）直接运行受影响测试文件，夹具定位仓库依赖的结果命中依赖实际所在的那份 node_modules（可解析到 eslint），不出现「ESLint 无法启动」类环境性失败；且不得以在工作区根新增链接的方式实现。验收：SC-01 在模拟工作区布局下断言夹具定位命中含 eslint 的 node_modules（登记时红灯，红点即「向上数四级」解析出悬空链接）；修复后在新建工作区运行受影响文件无环境性失败。

#### 正常流程

##### SC-01 模拟工作区布局下夹具依赖定位应解析到 eslint

- 对应预期：EXPECT-01（预期 3）；同时承载 EXPECT-02（预期 2 主仓布局基线）。
- 前置：真实盘临时目录搭出的两种布局（软链目标取 `i_dependencyRoot()` 实际所在那份依赖）；读取 skills/atb-refine-ext/SKILL.md 真实原文作守护证据。
- 真实入口操作：按现行夹具同款「向上数四级」逻辑从模拟测试文件位置（scripts/tests/bin/tasks）解析 node_modules，检查 eslint 可解析。
- 明确预期：①技能入口路由到 test-writing.md；②主仓布局下解析命中含 eslint 的 node_modules（基线，登记时通过）；③工作区布局下同一解析同样命中（登记时红灯——解析出 `<模拟工作区根>/node_modules` 悬空链接，与生产缺陷同一机理）。
- 实际文件/方法：`scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs` 的 `testFixtureDepResolveHitsEslintInWorktreeLayout`。

```code-ref-js
{"path": "scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs", "method": "testFixtureDepResolveHitsEslintInWorktreeLayout"}
```

### EXPECT-02 主仓 dev 检出下受影响测试结果不变

预期原文：主仓布局下夹具依赖定位继续命中仓库根内那份 node_modules，既有用例红绿不变。验收：SC-01 预期 2 在模拟主仓布局（仓库根直接含 node_modules 软链）下断言现行解析命中——该基线断言在修复前后都必须通过（修复后由 `i_dependencyRoot()` 承载同一断言）。

#### 正常流程

##### SC-01 主仓布局基线（同上用例，预期 2）

- 对应预期：EXPECT-02。用例与引用同 EXPECT-01 的 SC-01（预期 2 主仓布局基线），统计只计一次。
- 明确预期：主仓布局下「向上数四级」解析命中含 eslint 的 node_modules；修复后该断言经 `i_dependencyRoot()` 保持通过，主仓既有用例红绿不变。
- 实际文件/方法：`scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs` 的 `testFixtureDepResolveHitsEslintInWorktreeLayout`。

```code-ref-js
{"path": "scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs", "method": "testFixtureDepResolveHitsEslintInWorktreeLayout"}
```

### EXPECT-03 夹具定位依赖不再依赖「测试文件位于仓库根下固定深度」的假设，约定成文

预期原文：夹具定位仓库依赖的方式与运行布局无关，34 个受影响文件不再保留相对向上数级数的写法，约定写进 skills/atb-refine-ext/test-writing.md。验收：SC-02 扫描零命中（登记时 34 个文件命中）；SC-03 断言 test-writing.md 写明统一做法、禁止事项与原因（登记时文档无这些内容）。

#### 正常流程

##### SC-02 测试夹具不再相对定位仓库 node_modules

- 对应预期：EXPECT-03。
- 前置：读取 skills/atb-refine-ext/SKILL.md 真实原文作守护证据；扫描仓库 scripts/tests/ 测试源码树全文。
- 真实入口操作：按三条已确认变体模式（new URL 相对段 / new URL 以仓库根常量再取 / 仓库根常量拼接逐包镜像）逐文件匹配。
- 明确预期：①技能入口路由到 test-writing.md；②违规清单为空（登记时红灯——34 个文件命中，诊断消息逐文件点名）。
- 实际文件/方法：`scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs` 的 `testNoRelativeRepoNodeModulesFixture`。

```code-ref-js
{"path": "scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs", "method": "testNoRelativeRepoNodeModulesFixture"}
```

#### 异常流程

##### SC-03 测试约定写明夹具依赖定位须经 i_dependencyRoot

- 对应预期：EXPECT-03。
- 前置：读取 skills/atb-refine-ext/SKILL.md 与 skills/atb-refine-ext/test-writing.md 真实原文。
- 真实入口操作：对约定文档原文做内容断言。
- 明确预期：①技能入口路由到 test-writing.md；②写明夹具定位仓库依赖须经 `i_dependencyRoot()`；③写明不得从测试文件位置相对向上数级数；④写明原因（条目工作区布局的依赖链接在工作区存放根）。登记时红灯——文档三条约定均未成文（红点在预期 2）。
- 实际文件/方法：`scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs` 的 `testWritingDocRequiresDependencyRootFixture`。

```code-ref-js
{"path": "scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs", "method": "testWritingDocRequiresDependencyRootFixture"}
```

## 界面展示

不涉及界面改动：本单只改测试夹具的依赖定位方式与技能文档约定，Status Board 页面无任何变化。

## 未覆盖范围

- 端到端现场形态与 refine-verification 自身健壮性：见「用例统计」的未覆盖范围说明（由受影响文件既有用例修复后自然承载 / 既有设计口径，本单不新增登记）。
- 工作区存放根依赖链接自身的建链行为（何时建、指向哪）：BUG-20261212-011 既有用例（worktree-deps-link-bug-20261212-011.test.mjs）护栏，本单不改布局，不重复登记。
