# 设计 — REQ-20261216-009 支持在 ATB 中发现、登记和运行 TypeScript 测试

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

ATB 的测试能力（引用卡展示、单条运行、合回验证、确认复验、用例登记检查）此前只认 JavaScript（`.js/.mjs/.cjs`）、Python 脚本与 Swift 测试。TypeScript 测试项目（验收样例 idiom-defense，`tests/ui/*.test.ts` + 项目本地 tsx）在登记引用解析、单条运行、收口复验与登记检查四处全部缺位。本单按已确认的 SPEC-01～SPEC-08 补齐 TypeScript 执行链路。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：引入官方 `typescript@5.9.3`（npm 依赖、精确版本、Apache-2.0，见 licenses.md）作为 `.ts` 源码解析器——espree 不认识类型标注 / interface / import type，自研类型剥离再解析脆弱易错；typescript 的 `ts.createSourceFile` 解析 API 成熟且只做解析、不参与执行。测试运行器 tsx 本身由被管理项目自带（其清单声明），不属于本仓库依赖。

**核心装配：TS 运行器唯一事实源（`scripts/lib/ts-cases.mjs`，新文件，与 swift-cases.mjs 同构）**

- `i_tsTestRunnerOf(root, { tsTestCommand })`：推导「单条运行、合回验证、确认复验」共用的 TS 运行器。优先级：任务设置 `testing.tsTestCommand` 显式声明（按空白拆分为命令 + 实参，不经 shell）→ 项目清单（package.json dependencies / devDependencies）声明 tsx 时的默认形态 `node --import tsx --test` → 都不可用时 `available: false` + 点名 tsx 的原因（SPEC-06 不代装依赖）。
- `i_isTsTestFilePath(rel, testDirs)`：`.ts` 且位于 `scripts/tests/` 或 `testing.testDirs` 声明目录（发现范围；testDirs 仍只决定发现、不选运行器，SPEC-07）。

**源码解析（`scripts/lib/case-source.mjs`）**

- `LANG_EXTS.js` 扩列 `.ts`：code-ref-js 围栏（lang 'js'）的引用块按扩展名分派——`.ts` 走新增 `f_resolveTs`（typescript AST），其余走既有 espree。定位语义与 JS 完全一致：唯一命中、test()/it()（含 skip/todo 修饰）具名回调注册返回用例名并标记可运行、返回紧邻注释与源码切片；解析失败 / 未找到 / 不唯一的报错文案同口径。新增 `i_tsTestCases(source)` 供登记检查枚举具名用例（与 JS f_casesOf 同一口径）。

**单条运行（`scripts/lib/case-run.mjs`）**

- `.ts` 用例先经同一引用解析定位具名用例（失败不执行命令），再按 `i_tsTestRunnerOf` 推导运行器：命令形态 `<命令> <加载器实参> --test --test-name-pattern <精确匹配> <文件绝对路径>`，项目根执行，TAP 判定口径不变（SPEC-02）；缺加载器返回 `phase: 'loader'` 明确错误（点名 tsx 与受影响文件），不执行任何命令（SPEC-06）。「运行整个文件」同运行器、不带过滤参数。JS 与 TS 的执行与 TAP 判定收敛到共享的 `f_spawnNodeTest`（JS 命令形态逐字节不变）。

**关联复验与合回验证（`scripts/lib/worktree-verification.mjs` + `scripts/lib/worktree.mjs` + `scripts/lib/commit-store.mjs`）**

- `i_closeoutCases` 新增 `tsTestCommand` 入参与 `tsFiles` 分组：`.ts` 登记引用解析为「文件 + 用例名」，收集时推导运行器，推导不可用直接抛错（点名 tsx 与文件）→ 合回按既有口径失败（SPEC-03 / SPEC-06 不静默跳过）；返回值带 `tsRunner`，收集与执行用同一推导（一致运行器）。
- `i_runCloseoutChecks` / `i_runCloseoutChecksAsync`：`tsFiles` 每文件一条 `<命令> <加载器实参> --test --test-name-pattern <pattern> <文件>`；JS 组 `node --test` 形态不变（SPEC-08）。
- `commit-store.mjs` 新增 `i_declaredTsTestCommand(projectRoot)`（任务设置声明读取，与 testDirs / swiftTargets 同口径）；worktree.mjs 四处 `i_closeoutCases` 调用点透传。

**确认复验（`scripts/lib/confirm-store.mjs` + `scripts/server.mjs`）**

- `i_runProjectTestsAsync` 新增 `tsTestCommand` 入参：`.ts` 文件单列一组，整组一条 `<命令> <加载器实参> --test <文件…>`（与 JS 组多文件单命令同构），项目根执行，用例进度沿用既有 TAP 识别（SPEC-04）；缺加载器时组内文件逐个以「无法运行」原因记入 skippedFiles（点名 tsx 与文件）。server.mjs 的确认核验 testRunner 透传任务设置声明。

**设置（`scripts/lib/task-settings.mjs` + `scripts/web/app.js` + `scripts/web/i18n.js`）**

- testing 分区新增 `tsTestCommand` 字符串字段（上限 200 字，留空 = 清除声明、跟随推断），保存 / 读回 / 归一复用既有字段循环（SPEC-05）。
- 「测试运行器」分区在「Python 命令」后新增「TypeScript 测试命令（可选）」输入框（占位符 `node --import tsx --test`）+ 固定说明文字（留空推断与缺 tsx 提示排查）；复用既有保存按钮与流程；文案中英同步登记 i18n.js。

**登记检查（`scripts/lib/case-registration.mjs`）**

- 脏测试文件范围扩列 `.ts`（scripts/tests/ 或 testDirs 声明目录，`i_isTsTestFilePath`）；用例标题对比对 `.ts` 走 `i_tsTestCases`（与 JS 同为标题净增减口径）；无基线 dry-run 的条目专属文件清单同样纳入 `.ts`（SPEC-01）。

**文档（`scripts/lib/testing-policy.mjs`，SPEC-07）**

- 生成的 `docs/testing-policy.md` 新增「测试运行器：TypeScript 用例」节：发现范围、默认推断、显式配置、缺 tsx 排查步骤、全量 npm test 与按文件执行的区别、单条运行 / 关联复验 / 覆盖率的实际支持范围（覆盖率暂不支持 .ts，如实记录——UC-01），并注明与技术栈接入指南（REQ-20261216-002）的衔接。

**风险与边界**

- 覆盖率运行（case-coverage）不改：登记 `.ts` 引用时覆盖率运行按不支持处理并如实留痕（UC-01 明确本轮不做，指南按实际支持范围记录）。
- 显式声明命令按空白拆分、不经 shell、不支持引号包裹含空格路径——设置字段说明与生成文档已注明声明形态。
- `testing.tsTestCommand` 显式声明优先于清单推断且不校验项目是否声明 tsx（声明即视为项目自理工具链，SC-04 场景）。
- 既有 JS / Python / Swift 路径零改动（SPEC-08；JS 单跑与合回验证命令逐字节不变，Swift / Python 分支未触碰）。

## 实施记录（开发阶段补充）

- 实施轮（run-20261216-1129，owner dev-12）：上述方案全部落地。验证证据（真实执行，工作区内）：
  - `npm run lint`（eslint . --max-warnings 0）：0 错误 0 警告。
  - 本单登记用例：SC-01 / SC-02 / SC-04 / SC-05 / SC-06 五例全绿（单跑循环 3 次均 5/5；与同族界面用例 case-run-swift、req-detail-testcase 并行跑 21/21 全过——界面用例稳定性复核通过）。
  - SPEC-08 护栏回归：test-runner-selection-req-20261203-001（17 例，含分析修订的 SC-TR-03 tsTestCommand 读回）全绿；req-detail-testcase + case-registration-req-20261125-004（26 例）全绿；swift-filter / swift-manifest / site-i18n / i18n-dict-node / i18n-toast（17 例）全绿。
- **SC-03 疑义（交回分析）**：`ts-closeout-req-20261216-009.test.mjs` 实测 `mergeback.merged === 1`、`failed === 0`，TS / JS 命令形态断言（加载器实参、过滤参数）全部通过，但该用例断言 `tsCalls[0].cwd` / `jsCalls[0].cwd` 等于主项目根（f_ROOT）。合回前验证按系统既有设计在**条目工作区**（`<仓库上级目录>/<仓库名>-worktrees/<条目编号>`）执行登记用例——实测 cwd 为工作区根；同断言若成立必须同时改动 JS 既有合回前验证行为，与本单 SPEC-08「JS 形态不变」矛盾（JS 既有用例先例：合回后全量验证才在项目根执行，见 swift-stack-req-20261215-002 SC-08/09 对 fulltest 的 cwd 断言）。按「用例有误走交回分析」处理，不硬修用例。
- **SC-03 复核修订（run-20261216-195206-32fd，refine-24）**：采纳上述交回疑义，确认属用例环境前提写错——合回前验证在 `scripts/lib/worktree.mjs` 以 `rec.path`（条目工作区）为验证根，属收口既有设计，非本单引入的行为变化。SC-03 的执行目录断言修订为条目工作区根（TS 与 JS 两形态一致，断言对象改用领取返回的 `worktree.path`），TS / JS 实现不动。修订后验证：SC-03 单跑循环 3 次全绿；本单登记用例 6 例复跑全绿；两份用例文件 ESLint 0 错误 0 警告。
