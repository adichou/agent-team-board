# REQ-20261218-005 技术栈单文件接入：lintest-info 统一 lint 与测试命令模板

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:27.075Z

## 背景

ATB 在多个场景要真正执行测试：看板单条运行、红灯核验、合回前验证与合回后复验、待人工确认的重新核验、批次全量、定时测试、发布前 dev 和 main 全量。每个场景现在各自拼命令、各自按扩展名选运行器，全量命令更是“非 Swift 一律 `npm test`”。

本单在每个栈目录提供 `lintest-info.mjs`，把“lint 和测试怎么跑、输出怎么读”收成一处。

## 痛点

1. 运行器选择分散在 `case-run.mjs`、`confirm-store.mjs`、`worktree-verification.mjs`、`refine-verification.mjs`、`batch.mjs`、`build-main-test.mjs`、`cron-tasks.mjs`，同一件事多处实现。
2. 批次全量对非 Swift 项目一律 `npm test`，其他语言直接报错；定时测试缺 npm 脚本时每轮失败并自动提 Bug。
3. lint 是否执行、什么时候执行没有统一口径：有的场景单独跑，有的跳过。

## 规格

### 正常流程

- **SPEC-01 文件与方法**：`stack-support/<lang>/lintest-info.mjs` 导出 `version` 与下列命令模板，每个模板返回 `{ command, args }`，复合命令返回数组、按顺序执行：
  | 模板 | 作用 | 必选 |
  | --- | --- | --- |
  | `lint` | 只跑静态检查 | 否 |
  | `testOne({ file, method })` | 跑单条用例 | 是 |
  | `testFile({ file })` | 跑整个测试文件 | 是 |
  | `testAll` | 全量测试 | 是 |
  | `lintestAll` | lint → 全量测试 | 是 |
  | `lintestAllWithCoverage` | lint → 带覆盖率的全量测试 | 是 |
- **SPEC-02 读输出的方法**：同文件提供 `parseResults(output)`，把输出解析为 `[{ name, file, line, passed }]`。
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
- **SPEC-07 三个内置栈的模板**：
  - JS：`testOne` 为 `node --test --test-name-pattern ^{method}$ {file}`；`testFile` 为 `node --test {file}`；全量用清单的 `test` 脚本；`lint` 用清单的 `lint` 脚本；结果按 TAP 格式解析
  - TS：命令在 JS 基础上加 `--import tsx`；优先使用任务设置里的 `tsTestCommand`，其次按清单是否声明 tsx 推断，都没有时返回“无法运行”并点名 tsx
  - Swift：`testOne` 为 `swift test --filter <目标>.<方法>`；全量为 `swift test`（清单声明 atb-lintest 插件时用 `swift package --disable-sandbox atb-lintest`）；不提供 `lint`；结果按 `✔` / `✘` 行解析
- **SPEC-08 现有调用方改为调用模板**：`case-run.mjs`、`confirm-store.mjs`、`worktree-verification.mjs`、`refine-verification.mjs`、`batch.mjs`、`build-main-test.mjs`、`cron-tasks.mjs`、发布流程第⑤⑧步不再自己拼命令或按扩展名分流。`ts-cases.mjs`、`swift-cases.mjs`、`swift-mode.mjs` 的推导逻辑搬进栈目录后删除。

### 异常流程

- **SPEC-09 命令启动失败、超时、非零退出分开返回**，不得混为一种结果。
- **SPEC-10 不支持要明示**：栈文件缺少某必选模板时加载即报错（由骨架校验）；可选的 `lint` 缺失时不执行 lint，不报错。
- **SPEC-11 项目覆盖**：任务设置 `testing` 分区里的命令类字段优先于栈文件默认值，项目用 vitest、jest 等运行器时不必新写栈文件。
- **SPEC-12 命令不经 shell**：命令一律拆为命令与实参数组；文件路径必须位于项目根内；用例名拼入实参前做转义。

### 界面设计

#### 界面展示

本单不新增控件。看板单条运行、确认复验的结果展示与现状一致；命令无法运行时的错误提示文案中英文同步。不提供 ui-demo.html。

## 验收标准

- [ ] JS、TS、Swift 栈的六个模板生成的命令符合 SPEC-07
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
