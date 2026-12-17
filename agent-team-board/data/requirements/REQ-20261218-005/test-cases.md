# 测试用例 — REQ-20261218-005 技术栈单文件接入：lintest-info 统一 lint 与测试命令模板

> 分析阶段（litenvi v2）只登记本单新行为的红灯用例；护栏用例不登记。实现落地后同批用例转为行为断言跑绿。

## 用例统计

- 总用例数：6（第 1 轮分析登记的红灯用例；实现落地后同批用例转为行为断言）
- 测试文件与入口：`scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs`（bin 分区——每例先经模拟 Agent 宿主终端真实启动 `atb --help`，兼作 SPEC-10 的栈目录启动加载不报错核验），被测模块 `scripts/lib/stack-support/{js,ts,swift}/lintest-info.mjs`
- 分区与入口说明：bin 分区入口为 package.json bin 声明的 `atb`，经 `i_createMockAgent` 宿主终端工具逐例真实执行 `atb --help`；模板断言经动态导入栈文件驱动公开导出
- lint 命令：`npm run lint`（要求 0 错误 0 警告）
- 关联用例命令：`node --test scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs`（当前 6/6 通过；lint 0 错 0 警）

| 规格 | 用例 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| SPEC-01 | SC-01 | 1 | 同上文件 · `testJsTemplatesFollowSpecCommandShapes` |
| SPEC-02 / SPEC-04 | SC-02 | 1 | 同上文件 · `testJsParseResultsReadsRealShapedTap` |
| SPEC-07 / SPEC-11 | SC-03 | 1 | 同上文件 · `testTsRunnerPrefersDeclaredCommandAndNamesMissingTsx` |
| SPEC-07（覆盖率） | SC-04 | 1 | 同上文件 · `testCoverageTemplatesUseBuiltinDefaultsWithoutNpmScripts` |
| SPEC-05 / SPEC-07（Swift） | SC-05 | 1 | 同上文件 · `testSwiftTemplatesSwitchByPluginAndDeriveTarget` |
| SPEC-12 | SC-06 | 1 | 同上文件 · `testTemplatesRejectUnsafePathsAndEscapeMethodNames` |
| SPEC-03 / SPEC-06 / SPEC-08 / SPEC-09 / SPEC-10 | 无专用用例（各规格条目内写豁免行，复用上表用例作引用） | 0 | — |

### 用例影响与登记说明

- 本轮全部为新增红灯用例，无既有用例受影响。反查口径：本单改动的入口是新的 `stack-support/<lang>/lintest-info.mjs`，既有测试没有直接调用它，无受影响用例可列；`ts-cases.mjs` / `swift-cases.mjs` / `swift-mode.mjs` 及七个调用方的迁移（SPEC-08）在开发阶段完成，迁移后其既有用例按回归口径全部执行（验收标准「回归」项）。
- 人工作答回填（第 1 轮，已确认）：Vitest/Jest 不作为本单可验收的测试运行器，仅保留 `tsTestCommand` 覆盖口（SPEC-11）；覆盖率模板用内置默认命令、不要求项目 npm 脚本，Swift V1 `swift test --enable-code-coverage` 不需要 atb-lintest（SPEC-07）。SC-03 / SC-04 按作答设计。
- 第 2 轮（开发交回分析，run-20261218-1184）用例修订——缺陷在夹具与断言下标，实现语义不变：
  - SC-01 / SC-03 / SC-04 / SC-05 夹具横跨两个 fs 作用域：原夹具在 `fs.t_mock` 之前经直通把 `package.json` 写上真实盘、或在 mock 之后经 lite-fs 调 `mkdtempSync`（内存卷未实现，用例必崩）。修订为仿 swift-mode-routing 的 `f_prepareRoots` 口径——项目根在世界装配后于内存卷用 `fs.mkdirSync(recursive)` 创建，清单与 `Package.swift` 经 lite-fs 写入内存卷（修订记录见 run-20261218-1184 交回说明）。
  - SC-06 断言下标笔误：过滤实参应为 `args[2]`（与 SC-01 确认的 `args=['--test','--test-name-pattern','^方法$','文件']` 形态一致），原写 `args[3]` 恒取到文件路径。
  - SC-04 一处断言写法随实参断言形态对齐：`--import tsx` 从 `JSON.stringify` 全文改为按 `args.join(' ')` 断言（数组 JSON 序列化无空格，原写法恒假）。
  - 修订后关联用例 6/6 通过，`npm run lint` 0 错 0 警。

## 具体用例

### SPEC-01 文件与方法

规格原文：文件与方法：`stack-support/<lang>/lintest-info.mjs` 导出 `version` 与下列命令模板。模板入参统一为 `{ root, file, method, settings }`（`root` 项目根；`file` 项目根相对测试文件路径；`method` 用例方法名；`settings` 任务设置 `testing` 分区声明，可省略），每个模板返回 `{ command, args }`，复合命令返回步骤数组、按顺序执行；无法构成命令时返回 `{ unavailable: true, reason }`，`reason` 用中文点名原因与所需声明：

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testJsTemplatesFollowSpecCommandShapes"
}
```

##### SC-01 JS 模板生成单条、整文件与 lint→全量命令

- 对应规格：SPEC-01（文件与方法、入参与返回形态）、SPEC-07（JS 命令形态）
- 前置数据：内存卷 JS 项目根，`package.json` 含 `test` / `lint` 脚本
- 入口操作：真实 `atb --help`（bin 分区入口 + SPEC-10 启动加载核验）→ 动态导入 `stack-support/js/lintest-info.mjs` → 调用 `testOne` / `testFile` / `lintestAll`
- 预期：`version === 1`；六个模板可调用；`testOne` 返回 `{command:'node', args:['--test','--test-name-pattern','^demoCaseOne$','scripts/tests/demo.test.mjs']}`；`testFile` 返回 `node --test 文件`；`lintestAll` 为两步且分别用到清单的 lint / test 脚本
- 独立观测：模板返回值整体 deepEqual（不只断言非空）
- 当前状态：实现落地后转为行为断言，随第 2 轮夹具/下标修订通过（关联用例 6/6 绿）

### SPEC-02 读输出的方法

规格原文：读输出的方法：同文件提供 `parseResults(output)`，把输出解析为 `[{ name, file, line, passed }]`；输出带不出的位置字段（`file` / `line`）返回 null，不猜值。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testJsParseResultsReadsRealShapedTap"
}
```

##### SC-02 parseResults 从真实 TAP 解析执行记录且零匹配为空

- 对应规格：SPEC-02（输出解析）、SPEC-04（零匹配保护依赖「能识别该用例的执行记录」）
- 前置数据：真实形状 TAP 样例——版本行在前、诊断与转义名在中、汇总噪声在后
- 入口操作：动态导入 js 栈模块 → `parseResults(样例)`、`parseResults(零匹配输出)`
- 预期：样例解析出三条记录，`passed` 与 ok / not ok 一致，名称按 TAP 反转义；零匹配输出（只有文件级包装 ok 行）解析为 `[]`
- 独立观测：解析结果的名称与 passed 序列 deepEqual
- 当前状态：实现落地后转为行为断言，随第 2 轮夹具/下标修订通过（关联用例 6/6 绿）

### SPEC-03 场景与模板的对应

规格原文：场景与模板的对应：（README SPEC-03 表——看板单条运行 / 红灯核验 / 合回验证与复验用 `testOne`，整文件运行用 `testFile`，待人工确认的重新核验按涉及文件逐个 `testOne`，批次全量 / 定时测试 / 发布前 dev 与 main 全量用 `lintestAll`。）

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testJsTemplatesFollowSpecCommandShapes"
}
```

豁免专用用例：SPEC-03 是场景到模板的映射表，不是独立新行为——各消费场景（看板单条运行、合回验证、批次全量等）由其既有用例回归覆盖，模板行为的正确性由 SC-01 / SC-04 / SC-05 直接断言，本单不另设专用用例。

### SPEC-04 零匹配保护

规格原文：零匹配保护：`testOne` 执行后，退出码为 0 但输出里没有该用例的执行记录，判为失败，不算通过。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testJsParseResultsReadsRealShapedTap"
}
```

##### SC-02 parseResults 从真实 TAP 解析执行记录且零匹配为空（兼 SPEC-04）

- 对应规格：SPEC-04——零匹配判定依赖「能识别该用例的执行记录」，SC-02 断言只有文件级包装 ok 行时解析为空数组，为判失败提供依据
- 预期：零匹配输出解析为 `[]`，调用方据此判失败不按通过处理
- 当前状态：实现落地后转为行为断言，随第 2 轮夹具/下标修订通过（关联用例 6/6 绿）

### SPEC-05 lint 可选

规格原文：lint 可选：栈文件没有 `lint` 时，`lintestAll` 与 `lintestAllWithCoverage` 不含 lint 步骤，其余照跑。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testSwiftTemplatesSwitchByPluginAndDeriveTarget"
}
```

##### SC-05 Swift 模板按插件声明切换且过滤实参为字面量（兼 SPEC-05）

- 对应规格：SPEC-05——Swift 栈无 lint 模板，SC-05 断言 `swift.lint` 缺失且全量命令为单步 swift test / V2 插件命令，不含 lint 步骤；SC-01 从 JS 侧断言 lint 来自清单脚本
- 当前状态：实现落地后转为行为断言，随第 2 轮夹具/下标修订通过（关联用例 6/6 绿）

### SPEC-06 不替项目拼构建

规格原文：不替项目拼构建：ATB 只看测试结果。构建是否执行由项目自己的测试脚本决定，栈文件不提供构建命令。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testJsTemplatesFollowSpecCommandShapes"
}
```

豁免专用用例：SPEC-06 是「栈文件不提供构建命令」的结构约束（护栏口径），SC-01 对模板返回值整体 deepEqual 已证明命令清单里不存在构建步骤，不单独登记用例。

### SPEC-07 三个内置栈的模板

规格原文：三个内置栈的模板（经人工作答确认：Vitest/Jest 不作为本单可验收的测试运行器，本单仅保留现有 Node 兼容的 `tsTestCommand` 任务设置声明作为项目自选运行器的覆盖口；覆盖率模板采用内置默认命令，不要求项目配置 npm 脚本）：JS `node --test --test-name-pattern ^{method}$ {file}` / `node --test {file}`、全量与 lint 优先清单脚本、缺脚本回退内置 `node --test`、覆盖率直接 `node --test --experimental-test-coverage`；TS 加 `--import tsx`、`tsTestCommand` 优先、缺 tsx 点名原因；Swift `swift test --filter <目标>.<方法>`、V1/V2 全量与覆盖率命令、无 lint、`✔` / `✘` 行解析。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testCoverageTemplatesUseBuiltinDefaultsWithoutNpmScripts"
}
```

##### SC-04 覆盖率模板用内置默认命令不依赖清单脚本

- 对应规格：SPEC-07（覆盖率段，人工作答回填）
- 前置数据：无 scripts 的 JS 清单；声明 tsx 与未声明 tsx 的 TS 清单；普通与声明 atb-lintest 插件的 `Package.swift`
- 预期：JS/TS 覆盖率模板含 `--experimental-test-coverage`（TS 加 `--import tsx`）且不引用清单覆盖率脚本；TS 缺 tsx 时 unavailable 并点名 tsx；Swift V1 `swift test --enable-code-coverage`，声明插件后命令含 atb-lintest
- 独立观测：命令步骤的 deepEqual / JSON 文本断言
- 当前状态：实现落地后转为行为断言，随第 2 轮夹具/下标修订通过（关联用例 6/6 绿）

SPEC-07 的其余命令形态由 SC-01（JS 单条 / 整文件 / 全量）、SC-03（TS 运行器推导）、SC-05（Swift V1/V2 与字面量过滤）覆盖，引用见各规格条目。

### SPEC-08 现有调用方改为调用模板

规格原文：现有调用方改为调用模板：`case-run.mjs`、`confirm-store.mjs`、`worktree-verification.mjs`、`refine-verification.mjs`、`batch.mjs`、`build-main-test.mjs`、`cron-tasks.mjs`、发布流程第⑤⑧步不再自己拼命令或按扩展名分流。`ts-cases.mjs`、`swift-cases.mjs`、`swift-mode.mjs` 的推导逻辑搬进栈目录后删除。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testJsTemplatesFollowSpecCommandShapes"
}
```

豁免专用用例：调用方迁移是开发阶段的实现动作，本单验收为「迁移后批次全量、定时测试、发布前全量、确认复验、合回验证的现有用例全部通过」的回归口径；分析阶段无新行为可红灯，不预先改写既有用例。

### SPEC-09 命令启动失败、超时、非零退出分开返回

规格原文：命令启动失败、超时、非零退出分开返回，不得混为一种结果。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testJsParseResultsReadsRealShapedTap"
}
```

豁免专用用例：该契约由调用方执行装配（case-run 既有的 spawnError / timedOut / exitCode 分类结果）承载，现有单条运行用例已区分三类结果并随 SPEC-08 迁移回归；模板层是纯命令构造，不产生执行结果，无独立新行为可红灯。

### SPEC-10 不支持要明示

规格原文：不支持要明示：栈文件缺少某必选模板时加载即报错（由骨架校验）；可选的 `lint` 缺失时不执行 lint，不报错。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testJsTemplatesFollowSpecCommandShapes"
}
```

豁免专用用例：缺必选模板的加载报错由 REQ-20261218-002 的栈目录加载校验与契约测试承载；本单六个用例的 `atb --help` 启动断言（退出码 0）兼作栈文件加载不报错的正向核验，可选 `lint` 缺失不报错由 SC-05 断言。

### SPEC-11 项目覆盖

规格原文：项目覆盖：任务设置 `testing` 分区里的命令类字段（本单验收范围为 `tsTestCommand`）优先于栈文件默认值；项目想用 Vitest、Jest 等其他 Node 兼容运行器时，经 `tsTestCommand` 声明即可覆盖，本单不为它们各写一套命令与结果解析（经人工作答确认，超出本单范围）。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testTsRunnerPrefersDeclaredCommandAndNamesMissingTsx"
}
```

##### SC-03 TS 运行器按声明优先推导且缺 tsx 时点名原因

- 对应规格：SPEC-11（tsTestCommand 优先）、SPEC-07（TS 运行器推导与 tsx 点名）
- 前置数据：三个内存卷 TS 项目根（未声明 / 声明 tsTestCommand / 清单声明 tsx）
- 预期：未声明时 `{unavailable:true, reason 含 tsx}`；声明 `tsTestCommand:'node --import tsx --test'` 时按声明生成带 `--import tsx`、`--test-name-pattern ^demoCaseOne$` 与目标文件的命令；清单声明 tsx 时按默认形态 `node --import tsx --test`
- 独立观测：返回值字段与 args 文本断言
- 当前状态：实现落地后转为行为断言，随第 2 轮夹具/下标修订通过（关联用例 6/6 绿）

### SPEC-12 命令不经 shell

规格原文：命令不经 shell：命令一律拆为命令与实参数组；文件路径必须位于项目根内；用例名拼入实参前做转义。

```code-ref-js
{
  "path": "scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs",
  "method": "testTemplatesRejectUnsafePathsAndEscapeMethodNames"
}
```

##### SC-06 模板转义方法名并拒绝项目根外路径

- 对应规格：SPEC-12（命令不经 shell、路径限定项目根内、用例名转义）
- 前置数据：内存卷 JS 项目根
- 预期：过滤实参为 `^demoCase\(\?:\.\*\)\$$`（元字符转义、锚点保留）；根外路径返回 `{unavailable:true, reason 含 项目根}`
- 独立观测：实参精确相等与 unavailable / reason 断言
- 当前状态：实现落地后转为行为断言，随第 2 轮夹具/下标修订通过（关联用例 6/6 绿）
