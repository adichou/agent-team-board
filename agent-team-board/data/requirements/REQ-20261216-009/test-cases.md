# 测试用例 — REQ-20261216-009 支持在 ATB 中发现、登记和运行 TypeScript 测试

> 本项目已引入 litenvi-node（v2）：本单登记的红灯用例断言 ATB 的新行为，实现完成前按 node:assert 断言失败红灯，开发实现后跑绿并补登记开发新增用例；护栏（既有路径回归）用例不登记，见 SPEC-08 条目的豁免说明。

## 用例统计

- 总数：6 个红灯用例（SC-01～SC-06），全部为本轮（run-20261216-181938-5cf7）新登记；无既有登记沿用；护栏回归不登记（SPEC-08 豁免说明）。
- 规格维度分布：SPEC-01 → SC-01；SPEC-02 → SC-02；SPEC-03 → SC-03；SPEC-04 → SC-04；SPEC-05 → SC-05；SPEC-06 → SC-06；SPEC-07 / SPEC-08 为豁免条目（复用引用并附豁免理由，见对应条目）。
- 测试文件、分区与方法：
  - `scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs`（ui 分区：经 lite-board 夹具执行 `atb serve` 启动并浏览器导航到看板首页）——SC-01 `testTsCardResolvesAndRenders`、SC-02 `testTsSingleRunUsesInferredTsx`、SC-04 `testConfirmVerifyRunsTsFilesWithDeclaredCommand`、SC-05 `testTsTestCommandSettingRoundTrip`、SC-06 `testTsMissingLoaderReportsReason`。
  - `scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs`（bin 分区：模拟 Agent 经宿主终端工具真实执行 `scripts/atb.mjs`，走到 run receipt 收口的合回前验证）——SC-03 `testCloseoutRunsTsCaseWithConsistentRunner`。
- 本轮执行命令（run-20261216-181938-5cf7 登记轮以「预期红灯」口径核验；实现落地与交回复核修订后，同命令复跑全绿，均已在领取工作区真实执行）：
  - `node --test --test-name-pattern "^(?:SC-01 TS 引用卡定位并展示源码切片|SC-02 TS 单条运行按默认推断带 tsx 执行|SC-05 TypeScript 测试命令声明保存后原样读回|SC-04 确认复验对 TS 文件消费声明命令并识别进度|SC-06 缺 tsx 加载器时明确报错且不执行命令)$" scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs`（登记轮预期断言红灯、退出码 1；实现落地后复跑 5/5 全绿）
  - `node --test --test-name-pattern "^(?:SC-03 合回前验证对登记 TS 用例按一致运行器执行)$" scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs`（登记轮预期断言红灯、退出码 1；复核修订执行目录断言后复跑全绿，单跑循环 3 次通过）
  - `npx eslint --max-warnings 0 scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs`（预期：0 错误 0 警告；复核轮复跑通过）
- 用例影响（本轮新行为全部新增红灯；受影响既有用例已在分析阶段直接修订）：
  - 新增：上列 6 例（登记引用见各规格条目）。SC-03 直接驱动收口链路（并发模式 report → run receipt → loop mergeback 的合回前验证），该验证是合回前验证、合回后复验与失败重跑（确认并继续 / run autocommit / loop mergeback）共用的同一收集与运行器（`scripts/lib/worktree-verification.mjs` 的 `i_closeoutCases` / `i_runCloseoutChecks` / `i_runCloseoutChecksAsync`，消费点 `scripts/lib/worktree.mjs`），一处红灯覆盖三路一致运行器口径。
  - 修订既有：`scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` · SC-TR-03 `test_SC_TR_03_项目声明的测试运行器设置保存后原样读回`——testing 分区新增 tsTestCommand 字段后保存读回的归一形态扩列，期望对象补 `tsTestCommand: ''`（修订前该字段被静默丢弃、读不回；实现后跑绿）。对应被改入口：`/api/tasks/settings` 的保存与读取（`scripts/lib/task-settings.mjs`）。
  - 交回复核修订（run-20261216-195206-32fd，开发侧交回后）：SC-03 `testCloseoutRunsTsCaseWithConsistentRunner` 的执行目录断言由主项目根修订为条目工作区根，TS 与 JS 两形态同口径（断言对象改用领取返回的工作区路径）。原因：合回前验证按收口既有设计在条目工作区（`<仓库上级目录>/<仓库名>-worktrees/<条目编号>`）执行登记用例，实测 TS / JS 两条调用的 cwd 均为工作区根；原「项目根执行」断言若成立需同步改动 JS 既有合回前验证行为，与 SPEC-08「JS 形态不变」矛盾，属用例环境前提写错，实现不动。修订后验证：SC-03 单跑循环 3 次全绿；本单登记用例 6 例复跑全绿；两份用例文件 ESLint 0 错误 0 警告。本轮无新登记红灯用例（refine done 以 --no-red-tests 声明交人工核对）。
  - 反查核对（按被改入口逐文件核对，均不受影响，说明核查依据）：`scripts/tests/ui/requirements/req-detail-testcase.test.mjs`（JS 引用解析与卡片展示形态不变）；`scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` 其余 SC（.py / .swift / 未知类型分组与跳过口径不变，SC-TR-03 见上修订）；`scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs`、`swift-manifest-bug-20261215-017.test.mjs`（swift test 装配分支不变）；`scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`（JS 登记检查口径不变，.ts 纳入只增不删）。
- 未覆盖范围：见文末「未覆盖范围」（UC-01 TS 覆盖率运行、UC-02 缺 tsx 自动安装）。

## 具体用例

### SPEC-01 发现、登记、定位与展示

发现、登记、定位与展示：项目约定测试目录（`scripts/tests/`）与任务设置「测试运行器」声明目录（testing.testDirs）下的 TypeScript 测试文件（`.ts`），其具名 test()/it() 用例可按文件与用例标题登记（code-ref-js 引用块的 path 指向 `.ts` 文件）、定位（解析到唯一具名用例）并在看板「测试用例」页签以引用卡展示源码、出现「运行」按钮；开发上报的用例登记检查同样把改动的 `.ts` 测试文件纳入本单范围（开发新增 `.ts` 用例未登记时拦下上报）；JavaScript 与 TypeScript 测试混用的项目同样适用。

#### 正常流程

##### SC-01 TS 引用卡定位并展示源码切片

- 对应规格：SPEC-01（登记、定位、展示半边；登记检查纳入 `.ts` 与本条同一解析装配，未单独红灯，修订依据见统计「反查核对」）。
- 输入：项目 `tests/ui/home.test.ts`（真实 TS 语法夹具：extensionless 导入、interface、类型标注）与声明 tsx 的 package.json；条目用例文档登记 code-ref-js 引用卡。
- 操作：打开条目「测试用例」页签等引用解析落定。
- 预期：卡片渲染源码切片、无引用错误、出现「运行」按钮。
- 独立观测：页面卡片的 `.cr-code` / `.cr-error` / `.cr-run` 元素计数。
- 实际文件/方法：`scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs` · `testTsCardResolvesAndRenders`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs",
  "method": "testTsCardResolvesAndRenders"
}
```

### SPEC-02 单条运行使用 TypeScript 运行器（默认推断）

单条运行使用 TypeScript 运行器（默认推断）：项目清单（package.json 的 dependencies 或 devDependencies）声明 tsx 时，看板用例卡「运行」与单用例运行接口对 `.ts` 用例执行 `node --import tsx --test --test-name-pattern <精确匹配表达式> <文件绝对路径>`，执行目录为项目根，保留既有文件路径与测试名过滤参数；通过判定沿用既有口径（退出码 0 且 TAP 顶层 ok 行精确匹配用例名、无 SKIP/TODO 指令）。

#### 正常流程

##### SC-02 TS 单条运行按默认推断带 tsx 执行

- 对应规格：SPEC-02（命令形态、过滤参数、执行目录、TAP 判定逐项断言）。
- 输入：POST /api/testing/case-run 单跑 `tests/ui/home.test.ts` 具名用例；项目清单声明 tsx；node 命令替身回 TAP ok 行 + 退出码 0。
- 预期：运行完成并通过；node 账本恰一次调用且 argv 为 `['--import','tsx','--test','--test-name-pattern','^首页展示首关和开始守关按钮$','<绝对路径>']`、cwd 为项目根；退出码如实回传。
- 独立观测：接口回包（passed / exitCode）+ node 命令账本（argv、cwd）。
- 实际文件/方法：`scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs` · `testTsSingleRunUsesInferredTsx`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs",
  "method": "testTsSingleRunUsesInferredTsx"
}
```

### SPEC-03 关联复验与合回验证一致运行器

关联复验与合回验证一致运行器：开发收口的关联复验（合回前验证、合回后复验、失败后的重跑与确认并继续共用同一套用例收集与运行器）对登记的 `.ts` 用例按 SPEC-02 同一命令形态执行；同一项目 JS 与 TS 用例混用时各按各自运行器执行（JS 维持 `node --test` 不带加载器参数）；任一登记用例无法运行或执行失败时，合回按既有口径失败并写明原因，不静默跳过、不伪装通过。

#### 正常流程

##### SC-03 合回前验证对登记 TS 用例按一致运行器执行

- 对应规格：SPEC-03（混用一致运行器、收口完成；JS 形态不变半边同例断言）。
- 输入：模拟 Agent 经宿主终端工具 loop next → claim → 写登记文档 → report → run receipt（并发模式登记待合回）→ loop mergeback 串行合回，合回前验证在合回时真实发起（按收口既有设计在条目工作区执行登记用例）；项目清单声明 tsx；JS 与 TS 各登记一条引用；node 替身回 TAP ok + 退出码 0，npm 替身即时成功（合回后全量测试不拉真实进程）。
- 预期：串行合回完成（merged 1、failed 0）；TS 用例按 `node --import tsx --test` 形态执行（保留过滤参数、条目工作区根执行）；JS 用例维持 `node --test` 形态（同样在条目工作区根执行）。
- 独立观测：回执 JSON 的 autoCommit 状态 + node 命令账本（argv、cwd）。
- 实际文件/方法：`scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs` · `testCloseoutRunsTsCaseWithConsistentRunner`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs",
  "method": "testCloseoutRunsTsCaseWithConsistentRunner"
}
```

### SPEC-04 确认复验一致运行器

确认复验一致运行器：开发收口确认页「重新核验」对本单涉及的 `.ts` 测试文件按与单条运行一致的 TypeScript 运行器分组执行并识别用例进度（TAP ok 行计入通过数），不再记为「跳过：没有对应运行器」；显式声明（testing.tsTestCommand）优先于清单推断。

#### 正常流程

##### SC-04 确认复验对 TS 文件消费声明命令并识别进度

- 对应规格：SPEC-04（显式声明优先半边；推断半边由 SC-02 同一装配承载）。
- 输入：项目清单不声明 tsx、任务设置 testDirs 声明 tests/ui 且 tsTestCommand 声明 `node --import tsx --test`；TS 用例以含单号消息提交；确认页点「重新核验」；node 替身回 TAP ok + 退出码 0。
- 预期：核验实际运行而非整体跳过；node 组命令带声明加载器并在项目根执行该文件；用例进度识别 1 条全过；`.ts` 不进跳过清单。
- 独立观测：确认记录 verify（test.skipped / groups / cases / skippedFiles）+ node 命令账本。
- 实际文件/方法：`scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs` · `testConfirmVerifyRunsTsFilesWithDeclaredCommand`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs",
  "method": "testConfirmVerifyRunsTsFilesWithDeclaredCommand"
}
```

### SPEC-05 显式声明字段保存与读回

显式声明字段保存与读回：任务设置「测试运行器」分区新增「TypeScript 测试命令」字段（testing.tsTestCommand，字符串，如 `node --import tsx --test`），经设置接口保存后原样读回，既有分区字段不受影响；留空保存表示清除声明、跟随推断。

#### 正常流程

##### SC-05 TypeScript 测试命令声明保存后原样读回

- 对应规格：SPEC-05（保存读回、既有字段不受影响）。
- 输入：POST /api/tasks/settings 保存带 tsTestCommand 的 testing 分区，随后 GET 读回。
- 预期：保存响应与读回的 testing 分区都含 `tsTestCommand: 'node --import tsx --test'`；refine.autoPlanAfterDone 等既有字段不丢。
- 独立观测：两次接口回包的 settings.testing 深比较。
- 实际文件/方法：`scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs` · `testTsTestCommandSettingRoundTrip`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs",
  "method": "testTsTestCommandSettingRoundTrip"
}
```

### SPEC-06 缺少加载器时明确报错

缺少加载器时明确报错：显式声明与清单推断都不可用（项目未声明 tsx）时，`.ts` 用例按「无法运行」处理：单条运行返回明确错误，错误信息点名缺少 tsx 加载器与受影响文件路径，不执行任何命令、不判通过或失败；关联复验与确认复验同样据实记录无法运行及原因（失败原因点名 tsx 与文件），不静默跳过、不伪装通过；不代项目自动安装依赖。

#### 异常流程

##### SC-06 缺 tsx 加载器时明确报错且不执行命令

- 对应规格：SPEC-06（单条运行半边逐项断言；收口侧同一检测装配按同口径记录无法运行，未单独红灯）。
- 输入：POST /api/testing/case-run 单跑 `.ts` 用例；项目清单不声明 tsx、任务设置不声明 TS 命令。
- 预期：400 拒绝且错误同时点名 tsx 与受影响文件；node 账本为零条调用；不出现通过判定。
- 独立观测：接口回包 error 文案 + node 命令账本。
- 实际文件/方法：`scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs` · `testTsMissingLoaderReportsReason`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs",
  "method": "testTsMissingLoaderReportsReason"
}
```

### SPEC-07 测试目录设置边界与文档

测试目录设置边界与文档：testing.testDirs 继续只决定发现范围（不改变运行器选择）；docs/testing-policy.md 与技术栈接入指南（衔接 REQ-20261216-002 的「如何接入一门新语言」）说明运行器默认推断、显式配置（testing.tsTestCommand）、tsx 缺失的排查步骤，说明全量 `npm test` 与按文件执行的区别，并如实记录单条运行、关联复验、覆盖率的实际支持范围。

引用行为半边的既有登记用例（与本条同一事实来源）：设置读回见 SC-05、缺加载器报错文案见 SC-06。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs",
  "method": "testTsTestCommandSettingRoundTrip"
}
```

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs",
  "method": "testTsMissingLoaderReportsReason"
}
```

豁免专用用例：本规格是设置边界与文档口径，指南文本随实现实际支持范围填写，无可执行断言；行为半边由 SC-05 / SC-06 的登记用例承载，指南内容（默认推断、显式配置、排查步骤、npm test 区别、三项能力实际支持范围）由人工评审对照本条文字核对。

### SPEC-08 既有路径回归

既有路径回归：JavaScript、Swift、Python 现有运行路径行为不变（JS 单跑与复验命令形态不变、Python 按声明命令整文件运行、Swift 按既有 swift test --filter 装配），随本单补齐回归验证。

引用行为半边的既有登记用例：JS 形态不变半边已在 SC-03 内断言；Python / Swift 护栏沿用既有登记用例 `scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs`（SC-TR-01～SC-TR-11）与 `scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs`（SC-01～SC-06），开发阶段随本单全量复跑。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs",
  "method": "testCloseoutRunsTsCaseWithConsistentRunner"
}
```

豁免专用用例：护栏回归沿用其他条目已登记的既有用例（上列文件），本单不重复登记、也不把既有绿灯用例登记为红灯；开发阶段以「本单关联用例 + 护栏文件全跑」的方式补齐回归验证，结果记录进条目测试报告。

## 场景登记

- SCEN-01 登记 TS 用例并在页签定位展示、单条运行通过（对应：SPEC-01 SC-01、SPEC-02 SC-02）
- SCEN-02 混用项目收口复验各按运行器执行且合回完成（对应：SPEC-03 SC-03）
- SCEN-03 确认复验消费显式声明命令运行 TS 文件（对应：SPEC-04 SC-04）
- SCEN-04 显式声明保存读回（对应：SPEC-05 SC-05）
- SCEN-05 缺 tsx 时按无法运行报错且不执行（对应：SPEC-06 SC-06）
- SCEN-06 设置边界与指南按实际支持范围记录（对应：SPEC-07）
- SCEN-07 既有路径回归护栏沿用（对应：SPEC-08）
- SCEN-08 TS 覆盖率运行本轮不实现（处置：UC-01）
- SCEN-09 缺 tsx 不自动安装依赖（处置：UC-02）

## 未覆盖范围

- UC-01 TS 覆盖率运行支持：本轮不实现覆盖率对 `.ts` 登记引用的运行，指南按实际支持范围如实记录（SPEC-07 承载）。（结论：不做——人工验收标准 5 只要求在指南记录单条运行、关联复验和覆盖率的实际支持范围，未要求实现 TS 覆盖率运行；如需支持另立单。）
- UC-02 缺 tsx 时自动安装依赖：保持只报错并给出排查路径，不代项目安装依赖。（结论：不做——依赖安装属项目自身依赖管理；验收标准 3 要求文档说明排查方法，由 SPEC-07 承载。）
