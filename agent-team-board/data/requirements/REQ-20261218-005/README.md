# REQ-20261218-005 技术栈单文件接入：lintest-info 统一 lint 与测试命令模板

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:27.075Z

> **REQ-20261218-011 修订注记（2026-12-18，人工决策「栈目录改为静态路由，取消动态加载」）**：三个 `lintest-info.mjs` 的模板导出统一加 i_ 前缀（`i_testOne` 等），调用方与用例经 REQ-20261218-011 静态路由返回的栈对象使用裸名方法（`testOne` 等），不直接导入契约文件；package.json exports 过渡声明移除，SPEC-10 的「加载即报错」改由启动门禁按静态路由表逐项核对。本单原 6 例模板行为断言已随断言入口取消转入 REQ-20261218-011 未覆盖范围 UC-01，待使用方接入（调用方迁移）后经使用方断言。

## 背景

ATB 在多个场景要真正执行测试：看板单条运行、红灯核验、合回前验证与合回后复验、待人工确认的重新核验、批次全量、定时测试、发布前 dev 和 main 全量。每个场景现在各自拼命令、各自按扩展名选运行器，全量命令更是“非 Swift 一律 `npm test`”。

本单在每个栈目录提供 `lintest-info.mjs`，把“lint 和测试怎么跑、输出怎么读”收成一处。

## 痛点

1. 运行器选择分散在 `case-run.mjs`、`confirm-store.mjs`、`worktree-verification.mjs`、`refine-verification.mjs`、`batch.mjs`、`build-main-test.mjs`、`cron-tasks.mjs`，同一件事多处实现。
2. 批次全量对非 Swift 项目一律 `npm test`，其他语言直接报错；定时测试缺 npm 脚本时每轮失败并自动提 Bug。
3. lint 是否执行、什么时候执行没有统一口径：有的场景单独跑，有的跳过。

## 规格

### 正常流程

- **SPEC-01 文件与方法**：`stack-support/<lang>/lintest-info.mjs` 导出 `version` 与下列命令模板（REQ-20261218-011 起模块导出统一加 i_ 前缀：`i_version`、`i_testOne` 等；下表模板名为静态路由返回的栈对象上的裸名方法，调用方经路由取栈对象使用，不直接导入契约文件）。模板入参统一为 `{ root, file, method, settings }`（`root` 项目根；`file` 项目根相对测试文件路径；`method` 用例方法名；`settings` 任务设置 `testing` 分区声明，可省略），每个模板返回 `{ command, args }`，复合命令返回步骤数组、按顺序执行；无法构成命令时返回 `{ unavailable: true, reason }`，`reason` 用中文点名原因与所需声明：
  | 模板 | 作用 | 必选 |
  | --- | --- | --- |
  | `lint` | 只跑静态检查 | 否 |
  | `testOne` | 跑单条用例（入参用 `file` + `method`） | 是 |
  | `testFile` | 跑整个测试文件（入参用 `file`） | 是 |
  | `testAll` | 全量测试 | 是 |
  | `lintestAll` | lint → 全量测试 | 是 |
  | `lintestAllWithCoverage` | lint → 带覆盖率的全量测试 | 是 |
- **SPEC-02 读输出的方法**：同文件提供 `parseResults(output)`，把输出解析为 `[{ name, file, line, passed }]`；输出带不出的位置字段（`file` / `line`）返回 null，不猜值。
- **SPEC-03 场景与模板的对应**：
  | 场景 | 模板 |
  | --- | --- |
  | 看板单条运行、红灯核验、合回验证与复验 | `testOne` |
  | 看板整文件运行 | `testFile` |
  | 待人工确认的重新核验 | 按涉及文件逐个 `testOne` |
  | 批次全量、定时测试、发布前 dev 与 main 全量 | `lintestAll` |
- **SPEC-04 零匹配保护**：`testOne` 执行后，退出码为 0 但输出里没有该用例的执行记录，判为失败，不算通过。
- **SPEC-05 lint 可选**：栈文件没有 `lint` 时，`lintestAll` 与 `lintestAllWithCoverage` 不含 lint 步骤，其余照跑。
- **SPEC-06 不替项目拼构建**：ATB 只看测试结果。构建是否执行由项目自己的测试脚本决定，栈文件不提供构建命令。
- **SPEC-07 三个内置栈的模板**（经人工作答确认：Vitest/Jest 不作为本单可验收的测试运行器，本单仅保留现有 Node 兼容的 `tsTestCommand` 任务设置声明作为项目自选运行器的覆盖口；覆盖率模板采用内置默认命令，不要求项目配置 npm 脚本）：
  - JS：`testOne` 为 `node --test --test-name-pattern ^{method}$ {file}`；`testFile` 为 `node --test {file}`；`testAll` 优先用清单的 `test` 脚本，清单没有 `test` 脚本时回退内置 `node --test`；`lint` 优先用清单的 `lint` 脚本，没有则本栈无 `lint` 模板；`lintestAllWithCoverage` 不要求清单有覆盖率脚本，直接以 `node --test --experimental-test-coverage` 执行（与现有 `case-coverage.mjs` 的 node 直调口径一致）；结果按 TAP 格式解析
  - TS：命令在 JS 基础上加 `--import tsx`（回退全量与覆盖率模板同理）；`testOne` 优先使用任务设置 `settings.tsTestCommand`，其次按清单是否声明 tsx 推断，都没有时返回“无法运行”并点名 tsx；`testAll`、`lintestAllWithCoverage` 同口径——清单有 `test` 脚本用脚本，没有回退内置命令，只有根本无法构成命令（如 TS 缺 tsx）时才报“无法运行”并点名原因
  - Swift：`testOne` 为 `swift test --filter <目标>.<方法>`（目标名沿用现有推导顺序：Package.swift 声明的测试 target → 任务设置 `settings.swiftTargets` → 既有缺省约定，推导不出时过滤实参退化为仅方法名）；`testAll` 为 `swift test`（清单声明 atb-lintest 插件时用 `swift package --disable-sandbox atb-lintest`）；覆盖率 V1 用 `swift test --enable-code-coverage`，声明 atb-lintest 插件时才走 V2 `swift package --disable-sandbox atb-lintest --enable-code-coverage`——V1 不需要 atb-lintest；不提供 `lint`；结果按 `✔` / `✘` 行解析
- **SPEC-08 现有调用方改为调用模板**：`case-run.mjs`、`confirm-store.mjs`、`worktree-verification.mjs`、`refine-verification.mjs`、`batch.mjs`、`build-main-test.mjs`、`cron-tasks.mjs`、发布流程第⑤⑧步不再自己拼命令或按扩展名分流。`ts-cases.mjs`、`swift-cases.mjs`、`swift-mode.mjs` 的推导逻辑搬进栈目录后删除。

### 异常流程

- **SPEC-09 命令启动失败、超时、非零退出分开返回**，不得混为一种结果。
- **SPEC-10 不支持要明示**：栈文件缺少某必选模板时报错（REQ-20261218-011 起由启动门禁按静态路由表逐项核对承担，不再由动态加载校验）；可选的 `lint` 缺失时不执行 lint，不报错。
- **SPEC-11 项目覆盖**：任务设置 `testing` 分区里的命令类字段（本单验收范围为 `tsTestCommand`）优先于栈文件默认值；项目想用 Vitest、Jest 等其他 Node 兼容运行器时，经 `tsTestCommand` 声明即可覆盖，本单不为它们各写一套命令与结果解析（经人工作答确认，超出本单范围）。
- **SPEC-12 命令不经 shell**：命令一律拆为命令与实参数组；文件路径必须位于项目根内；用例名拼入实参前做转义。

### 界面设计

本单不新增控件，界面变化只有一处：条目测试卡「运行」结果区的失败提示。命令无法构成（TS 缺 tsx 等）时，结果区显示点名原因的「无法运行」失败态，不执行任何命令；`testOne` 零匹配（退出码 0 但输出里没有该用例的执行记录）时显示零匹配失败态，不按通过处理。两类失败提示中文与英文文案同步（文案集中在 `scripts/web/i18n.js`），失败态样式沿用现有失败结果展示，不新造样式。布局、控件交互与成功态均与现状一致。

#### 界面展示

可交互演示见 [./ui-demo.html](./ui-demo.html)（浏览器直接打开）：左右对照「无法运行（点名 tsx）」与「零匹配判失败」两个失败态在中英文下的展示，以及可正常构成命令时的现状结果区对照。

## 验收标准

- [ ] JS、TS、Swift 栈的六个模板生成的命令符合 SPEC-07
- [ ] JS / TS 的 `testAll` 在清单没有 `test` 脚本时回退内置 `node --test`（TS 加 `--import tsx`），定时测试不再因缺 npm 脚本每轮失败（SPEC-07，人工作答回填）
- [ ] JS / TS 的 `lintestAllWithCoverage` 不要求清单配置覆盖率脚本，直接以 `node --test --experimental-test-coverage`（TS 加 `--import tsx`）执行；Swift 覆盖率 V1 用 `swift test --enable-code-coverage`、声明插件才走 V2（SPEC-07，人工作答回填）
- [ ] `testOne` 零匹配（退出码 0、输出里没有该用例）被判为失败（SPEC-04）
- [ ] Swift 栈执行 `lintestAll` 时不包含 lint 步骤（SPEC-05）
- [ ] TS 项目未声明 tsx 且未配置命令时，单条运行、合回验证、确认复验都给出点名 tsx 的原因（SPEC-07）
- [ ] 命令启动失败、超时、非零退出三种结果可区分（SPEC-09）
- [ ] 任务设置声明 `tsTestCommand` 后优先使用它（SPEC-11）
- [ ] 批次全量、定时测试、发布前全量、确认复验、合回验证的现有用例全部通过（回归）
- [ ] `ts-cases.mjs`、`swift-cases.mjs`、`swift-mode.mjs` 删除后全量测试通过（SPEC-08）

## 边界与分工

- 依赖 [REQ-20261218-002](../REQ-20261218-002/README.md)（骨架）、[REQ-20261218-003](../REQ-20261218-003/README.md)（package-info，读取清单脚本）、[REQ-20261218-004](../REQ-20261218-004/README.md)（code-parser）。
- 覆盖率命令的输出处理与覆盖率表提取由 [REQ-20261218-006](../REQ-20261218-006/README.md) 承担；本单只保证 `lintestAllWithCoverage` 模板存在。
- 失败用例重跑沿用现有逻辑，本单不扩展到新的输出格式。
