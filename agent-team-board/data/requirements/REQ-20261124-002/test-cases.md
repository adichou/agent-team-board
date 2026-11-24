# 测试用例 — REQ-20261124-002

## 用例统计

本单共 31 个 CLI 黑盒行为用例，无占位断言；仅登记本单新行为。开发前实际运行 29 例全部为功能断言红灯；本轮新增 SC-30/31 补齐终端文本模式，31/31 通过，lint 退出 0；覆盖率范围说明见 design.md。详细交接见 design.md 的分析验证。

|规格|用例|数量|
|---|---|---|
|SPEC-01 引用与 lint|SC-01～09、11、15、19、26～28|15|
|SPEC-02 全红灯|SC-10、18|2|
|SPEC-03 声明|SC-13、14、16、21、30、31|6|
|SPEC-04 无效执行|SC-12、20、22、23、25、29|6|
|SPEC-05 指引|SC-17、24|2|

影响说明：已核查现有 refine-agent、refine-panel 与 refine-check-hold 用例，其夹具未在 package.json 声明 litenvi-node，仍保持旧回执行为，本轮无需修订。新增文件放 bin/tasks，真实入口为 package.json.bin 的 scripts/atb.mjs，经 mock-agent.run 调用完整 CLI；不涉及 UI 控件新增。

配置修订依据：按用户要求，模拟项目直接读取仓库的 eslint.config.mjs 与 package.json，不再手写简化配置。测试文件仍为 `scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs`。SC-08（testLintError）使用真实规则可检出的未使用变量；SC-09（testLintWarning）保留警告拒绝合同，但仓库没有 warning 级规则，改在 ESLint 命令边界输入警告结果，不宣称真实规则产生警告。SC-12（testLoadFailureRejected）与 SC-20（testCancelledRejected）改在 Node 命令边界输入模块加载失败、取消结果，以免非法测试源码先被 lint 拦截而测不到结果消费。SC-11（testSkippedRejected）与 SC-19（testTodoRejected）改为断言真实规则拒绝 skip/todo，并核对未启动 node --test。正常测试样本同步采用 bin 分区与真实 CLI 入口，避免简化配置曾掩盖的装配错误。

复工分析依据：人工确认“采用 onRun，无需上游扩展；先修正样本后开发”。本轮不改变任何验收断言。SC-15/23 的红灯样本改为真实 CLI --help 已成功但测试输入刻意断言退出码为 1，作为核验器的有效断言失败输入；SC-10/18 对照样本期望真实退出码 0。样本不再依赖本单将新增的帮助参数。CLI 命令的 ESLint 边界按真实配置工厂和 Linter 检查目标文本，异常场景覆盖此边界；无关 Node 调用照常回落。被 Node 原生 Worker 加载的测试源码使用独立真实临时源码目录（通过 lite-fs 创建），业务数据、配置清单与账本仍在内存卷；不扩展 litenvi 模块加载器。

本轮补测影响：保留 SC-16（testNoRedDeclaration）的 JSON 行为用例，新增 SC-30（testNoRedTextReceipt）与 SC-31（testNoRedTextCheck），文件仍为 scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs。两例均经真实 CLI 且不带 --json，验证 SPEC-03 的终端提示与独立持久化状态；check 连续读取两次须无副作用。既有断言和业务实现不变。

运行命令：`node --test scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs`；静态检查：`npm run lint`。无红灯声明参数、60 秒上限与记录字段见 README 和 design。新增 SC-18～25 覆盖混合红绿、取消、工具启动失败、重试、真实 pack 和超时迟到回包；未引入 litenvi 的旧行为由现有回归用例保护，不登记本单红灯。补充 SC-26～29 验证多错误汇总、lint 无法启动、语法错误与名称未执行。尚未覆盖：不同条目并发核验隔离；本单未新增队列并发或锁语义，沿用现有调度约束。

## 具体用例

### SPEC-01

#### SC-15 有效红灯实际执行后完成

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：按方法断言逐项核对命令执行账本、独立落盘状态、回执或实际提示词。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testValidRedExecutes"
}
```

#### SC-01 无引用块拒绝并给写法示例

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：未登记引用的条目不能自动完成，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testMissingReferences"
}
```

#### SC-02 引用 JSON 无效逐条报错

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：无效引用必须拒绝，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testInvalidJson"
}
```

#### SC-03 引用文件缺失拒绝

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：缺失文件必须报告文件名，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testMissingFile"
}
```

#### SC-04 引用方法不存在拒绝

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：缺失方法必须报告方法名，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testMissingMethod"
}
```

#### SC-05 引用越出项目拒绝

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：越界引用不得读取执行，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testOutsideRoot"
}
```

#### SC-06 普通函数不能冒充测试

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：普通函数不得当可执行测试，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testNotRunnable"
}
```

#### SC-07 歧义方法引用拒绝

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：同名方法不能任取其一，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testAmbiguousMethod"
}
```

#### SC-08 lint 错误拒绝并带诊断

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：lint 错误必须阻止完成，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testLintError"
}
```

#### SC-09 lint 警告同样拒绝

对应 SPEC-01。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：lint 警告不能当通过，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testLintWarning"
}
```

#### SC-26 引用错误逐条汇总

前置为独立项目及 accepted 条目，通过真实 refine done 触发；输入是方法内明确列出的引用/源码/命令错误，预期非零退出、指出错误与 accepted 不变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testMultipleReferenceErrors"
}
```

#### SC-27 lint 无法启动拒绝

前置为独立项目及 accepted 条目，通过真实 refine done 触发；输入是方法内明确列出的引用/源码/命令错误，预期非零退出、指出错误与 accepted 不变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testLintToolUnavailable"
}
```

#### SC-28 语法错误不算红灯

前置为独立项目及 accepted 条目，通过真实 refine done 触发；输入是方法内明确列出的引用/源码/命令错误，预期非零退出、指出错误与 accepted 不变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testSyntaxErrorRejected"
}
```

#### SC-11 被跳过测试在 lint 阶段拒绝

对应 SPEC-01、SPEC-04。模拟项目读取仓库真实配置；引用用例含 test.skip。经 refine done 后应报告 atb/no-skip-test-exectution，非零退出、不启动 node --test，运行不完成、条目不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testSkippedRejected"
}
```

#### SC-19 待办测试在 lint 阶段拒绝

对应 SPEC-01、SPEC-04。模拟项目读取仓库真实配置；引用用例含 test.todo。经 refine done 后应报告 atb/no-skip-test-exectution，非零退出、不启动 node --test，运行不完成、条目不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testTodoRejected"
}
```

### SPEC-02

#### SC-10 绿灯用例拒绝并定位名称

对应 SPEC-02。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：登记绿灯必须拒绝并指出名称，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testGreenRejected"
}
```

#### SC-18 红绿混合必须拒绝

对应 SPEC-02；前置为独立项目与在途完善运行，输入、入口操作和可观察的拒绝/持久化/产物预期均由下列具名用例逐项声明。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testMixedRejected"
}
```

### SPEC-03

#### SC-16 无红灯声明保留人工计划决策

对应 SPEC-03。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：按方法断言逐项核对命令执行账本、独立落盘状态、回执或实际提示词。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testNoRedDeclaration"
}
```

#### SC-30 无红灯文本回执提示待人工核对

对应 SPEC-03。输入：accepted 条目、零引用、开启自动计划；从真实 CLI 执行 refine done，带 --no-red-tests 和非空原因，不带 --json。预期：退出码为 0；终端输出完整的“未自动转入计划，待人工核对（本单声明没有红灯用例）”；最后一行回执 JSON 保留条目编号、声明和原因；独立运行账本 phase=done、noRedTests=true、reason 与输入一致，autoPlan.transitioned=false；条目仍为 accepted。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testNoRedTextReceipt"
}
```

#### SC-31 无红灯文本核对显示原因且只读

对应 SPEC-03。输入：先经真实 CLI 完成无红灯声明回执，再连续两次执行 refine check，不带 --json。预期：退出码均为 0；终端显示“条目编号 无红灯声明：输入原因（待人工核对）”；两次文本一致，运行账本及状态文件与 check 前一致，不产生计划流转。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testNoRedTextCheck"
}
```

#### SC-13 无红灯声明缺原因拒绝

对应 SPEC-03。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：无原因声明必须拒绝，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testDeclarationNeedsReason"
}
```

#### SC-14 无红灯声明与引用冲突拒绝

对应 SPEC-03。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：声明不能绕过已登记用例，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testDeclarationConflict"
}
```

### SPEC-04

#### SC-12 模块加载失败不算红灯

对应 SPEC-04。合法引用样本保留真实配置，在 Node 测试命令边界输入 ERR_MODULE_NOT_FOUND 与文件级失败 TAP，验证 CLI 对运行时模块加载错误的处理；不伪称真实执行了缺失模块。预期：模块错误不能当功能红灯，非零退出且运行不完成、状态不自动计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testLoadFailureRejected"
}
```

#### SC-20 空悬异步被取消不算红灯

对应 SPEC-04；前置为独立项目与在途完善运行，输入、入口操作和可观察的拒绝/持久化/产物预期均由下列具名用例逐项声明。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testCancelledRejected"
}
```

#### SC-21 声明原因空白拒绝

对应 SPEC-04；前置为独立项目与在途完善运行，输入、入口操作和可观察的拒绝/持久化/产物预期均由下列具名用例逐项声明。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testBlankReason"
}
```

#### SC-22 工具启动失败不当通过

对应 SPEC-04；前置为独立项目与在途完善运行，输入、入口操作和可观察的拒绝/持久化/产物预期均由下列具名用例逐项声明。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testToolFailure"
}
```

#### SC-23 核验拒绝后原运行可重试

对应 SPEC-04；前置为独立项目与在途完善运行，输入、入口操作和可观察的拒绝/持久化/产物预期均由下列具名用例逐项声明。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testRetrySameRun"
}
```

#### SC-25 运行超时与迟到回包不会完成

对应 SPEC-04；前置为独立项目与在途完善运行，输入、入口操作和可观察的拒绝/持久化/产物预期均由下列具名用例逐项声明。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testTimeoutAndLateResult"
}
```

#### SC-29 目标名称未执行拒绝

前置为独立项目及 accepted 条目，通过真实 refine done 触发；输入是方法内明确列出的引用/源码/命令错误，预期非零退出、指出错误与 accepted 不变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testUnmatchedNameRejected"
}
```

### SPEC-05

#### SC-17 主调度提示词同步机器核验合同

对应 SPEC-05。前置：独立 mock 项目、accepted 条目与开启自动计划。输入及操作：本方法内明确的源码和引用，经 refine create → next → 修改文档 → done。预期：按方法断言逐项核对命令执行账本、独立落盘状态、回执或实际提示词。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testPromptContract"
}
```

#### SC-24 打包技能同步核验合同

对应 SPEC-05；前置为独立项目与在途完善运行，输入、入口操作和可观察的拒绝/持久化/产物预期均由下列具名用例逐项声明。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs",
  "method": "testPackedSkillContract"
}
```
