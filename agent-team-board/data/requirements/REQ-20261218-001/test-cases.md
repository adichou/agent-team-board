# 测试用例 — REQ-20261218-001 优化「测试运行器」设置：删除 Python 命令配置，只显示当前项目识别到的技术栈的配置项

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。项目已引入 litenvi（v2）：下表 code-ref-js 引用为本单新行为的红灯用例，`refine done` 会逐例核验引用可解析、lint 通过与有效断言红灯。

## 场景登记

- SCEN-01 旧配置迁移：项目曾保存过 `pythonCommand`（如 `py3custom`），重新保存其他测试运行器字段——读取不再返回该字段、保存后旧值清除、scheme/destination 值保留、保存不报错（对应：SPEC-01 SPEC-05 SC-01）。
- SCEN-02 复验遇 `.py`：声明测试目录下的 `.py` 文件随本单涉及文件进入复验——被跳过并写明文件与原因，不执行任何命令，核验不因此判失败（对应：SPEC-02 SC-02）。
- SCEN-03 看板运行 `.py`：对 `.py` 文件点单用例运行或「运行整个文件」——都返回明确的「没有对应运行器」类不支持提示，不执行命令（对应：SPEC-02 SC-03）。
- SCEN-04 设置页字段显隐：同一分区在 TypeScript / Swift / 无识别技术栈三种项目下显示不同字段组合，无栈时给出「不适用」提示（对应：SPEC-03 SPEC-04 SPEC-06 SC-04 ～ SC-08）。

以上场景之外未发现会改变业务结果的其他关键场景：技术栈识别结果现算不落盘，不产生持久化副作用；栈识别不改变测试目录、TS 命令、Swift target 已有语义与消费方（复验与用例运行照旧读取）。

## 用例统计

- 总数：9 条红灯用例（SC-01 ～ SC-09，全部为有效断言红灯，已实跑确认；SPEC-04 / SPEC-05 与 SPEC-01 / SPEC-03 共用用例，不重复计数）。
- 规格维度：SPEC-01 × 1（SC-01）；SPEC-02 × 2（SC-02、SC-03）；SPEC-03 × 3（SC-04、SC-05、SC-07）；SPEC-04 × 0（与 SPEC-03 同屏验证，主用例 SC-07）；SPEC-05 × 0（与 SPEC-01 同例验证，主用例 SC-01）；SPEC-06 × 2（SC-06、SC-08）；SPEC-07 × 1（SC-09）；SPEC-08 豁免专用用例（见对应条目）。
- 测试文件与方法：
  - `scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs`（本单新文件）：`test_SC_01_旧pythonCommand随保存清除且隐藏字段保留`、`test_SC_03_看板运行入口对py拒绝且不执行命令`、`test_SC_04_设置读取返回TypeScript项目技术栈`、`test_SC_05_设置读取返回Swift项目技术栈`、`test_SC_06_无清单项目技术栈识别为空`、`test_SC_07_TypeScript项目设置页只显示适用字段`、`test_SC_08_无技术栈项目显示不适用提示`、`test_SC_09_界面文案中英同步`。
  - `scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs`（既有文件、本单修订）：`test_SC_TR_02_无运行器文件跳过并说明且不判失败`（SPEC-02 复验半边的红灯引用）。
- 执行命令：`node --test scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs`；lint：`npm run lint`（0 错误 0 警告）。
- 当前结果：实现后全绿——SC-01 ～ SC-09 与修订后的 SC-TR-02 / SC-TR-03 / SC-TR-10、ts-cases SC-05 共 16/16 通过（`node --test` 三个关联文件，退出码 0）；lint 0 错误 0 警告。稳定性复核：本单新文件单跑循环 12 遍全部通过，与同族任务设置用例并行（--test-concurrency=4）通过。

### 用例影响与变更说明（按 v2 先列影响、再直接修订）

改动入口反查：本单删除 `pythonCommand` 与 `.py` 运行分支，被改入口为 `i_runCase`（case-run.mjs）、`f_projectPythonCommand`（case-routes.mjs）、`i_runProjectTestsAsync` / `f_declaredPythonCommand`（confirm-store.mjs）、`f_applyTestingPatch` / `f_normalizeTesting`（task-settings.mjs）与 `GET /api/tasks/settings`（server.mjs）。全库检索这些入口与 `pythonCommand` 的测试调用痕迹，只命中以下两个文件；无其他测试装配 `settings.testing.pythonCommand` 或运行 `.py`。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行结果 |
| --- | --- | --- | --- | --- | --- |
| SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度 | test-runner-selection-req-20261203-001.test.mjs（已删） | SPEC-02：Python 运行器下线 | 断言 python3 复验执行——行为整体作废 | 删除（作废）。替代验证：本单 SC-02（跳过口径），人工 2026-12-18 答复明确一并下线 | 已删，随文件实跑通过（无残留引用） |
| SC-TR-02 无运行器文件跳过并说明且不判失败 | 同文件 `test_SC_TR_02_无运行器文件跳过并说明且不判失败` | SPEC-02：.py 与 .sh 一样按无运行器跳过 | 原预期「python3 组真实执行」作废；改为 python3 零调用、两文件均进跳过清单、跳过不判失败 | 修改（REQ-20261218-001 SPEC-02 修订；保留 REQ-20261203-001 分组跳过回归口径） | 红灯（python3 仍被执行） |
| SC-TR-03 项目声明的测试运行器设置保存后原样读回 | 同文件 `test_SC_TR_03_项目声明的测试运行器设置保存后原样读回` | SPEC-01：分区不再含 pythonCommand | 保存载荷与期望读回形态移除 pythonCommand 字段 | 修改 | 红灯（现读回含 python3 缺省） |
| SC-TR-04 / SC-TR-05 / SC-TR-06 ～ SC-TR-09 / SC-TR-11（Python 执行类） | 同文件（已删） | SPEC-02：Python 运行器下线 | 全部断言 .py 被 python3（或声明命令）执行——行为作废 | 删除（作废）。替代验证：本单 SC-02（复验跳过）、SC-03（运行入口拒绝） | 已删，随文件实跑通过 |
| SC-TR-10 JS 与 Python 两组各用运行器并按序记录 | 同文件 `test_SC_TR_10_混合涉及文件只运行_JS_组且_py_进跳过清单` | SPEC-02：不再有 python3 组 | 期望两组依序执行 → 只运行 node 组；.py 进跳过清单、python3 零调用 | 修改 | 红灯（python3 组仍执行） |
| SC-05 TypeScript 测试命令声明保存后原样读回（REQ-20261216-009） | scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs `testTsTestCommandSettingRoundTrip` | SPEC-01：保存/读取不再含 pythonCommand | deepEqual 的载荷与期望对象移除 pythonCommand | 修改 | 红灯（现读回含 python3 缺省） |
| 其余测试文件 | 全库 grep `pythonCommand` / `trtPython` / `.py` 运行断言 | — | 无命中 | 不受影响。核查依据：仅上述两个文件调用被改入口；其余 `.py` 相关测试无 | — |

### 未覆盖范围

- Swift / xcodebuild 形态（scheme、destination 消费）本就无读取方，本单只验证「隐藏且值保留」，不验证未来功能。
- 仅 Xcode 工程（无 Package.swift）识别为 swift 的形态沿 dep-debug.mjs 既有识别实现（`*.xcodeproj` / `*.xcworkspace` 目录探测），用例以 Package.swift 形态登记；Xcode-only 形态由实现沿用同一识别函数保证，如实现另写识别逻辑需补用例。
- SC-08 未逐一点击「保存」按钮验证无栈项目保存（保存流程与字段显隐解耦，由 SC-01 的保存持久化断言与既有 SC-TR-03 覆盖）。

## 具体用例

### SPEC-01 删除「Python 命令」配置

删除「Python 命令」配置：设置界面不再显示「Python 命令」输入框；保存时不再提交该字段，设置读取与保存接口不再返回该字段。已经保存过的旧值在下一次保存时自然清除（归一读取不再收 `pythonCommand`），不需要迁移，也不报错。2026-12-18 人工确认：Python 运行器一并下线，不保留写死 `python3` 的执行分支——`pythonCommand` 的全部使用方（case-run.mjs 的 `.py` 运行分支、confirm-store.mjs 的 `i_runProjectTestsAsync` / `f_declaredPythonCommand`、case-routes.mjs 的 `f_projectPythonCommand`、server.mjs 的取值透传）随本单一并删除，不留无配置入口的死代码。

#### 正常流程

##### SC-01 旧 pythonCommand 随保存清除，隐藏字段保留

- 对应规格：SPEC-01、SPEC-05（SCEN-01）。
- 前置：设置文件曾保存 `pythonCommand: 'py3custom'` 与 scheme / destination 旧值。
- 操作：`POST /api/tasks/settings` 只保存测试目录与 TS 命令字段，再 `GET` 重读并读设置文件原文。
- 预期：保存与读取的 testing 分区都不含 `pythonCommand`；scheme / destination 原样保留；保存不报错；设置文件原文不再含 `py3custom`（持久化事实，不只响应层删字段）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_01_旧pythonCommand随保存清除且隐藏字段保留"
}
```

### SPEC-02 Python 运行器一并下线

Python 运行器一并下线：复验、重新核验和看板的「运行整个文件」不再执行 `.py` 文件。本单涉及的文件里有 `.py` 时，按「没有对应运行器」跳过并写明是哪个文件，不执行任何命令、不判通过或失败；看板对 `.py` 的单用例运行与整文件运行入口都返回明确的不支持提示（提示口径同为「没有对应运行器」），不执行命令。REQ-20261203-001 中关于 Python 运行执行的用例（SC-TR-01、SC-TR-04 ～ SC-TR-09、SC-TR-11 整体，SC-TR-02、SC-TR-10 的 Python 组部分）随本单作废或修订，影响清单见 test-cases.md 用例统计。

#### 正常流程

##### SC-02 复验遇 .py 跳过并写明文件，无任何命令

- 对应规格：SPEC-02 复验半边（SCEN-02）。
- 前置：声明测试目录下的 regression_case.py 与范围外 tools/seed.sh 均为本单涉及文件。
- 操作：确认页点「重新核验」。
- 预期：python3 零调用、node 不收 `.py` / `.sh`；两文件均进跳过清单且原因写明「没有对应运行器」；跳过不判核验失败。
- 实际文件/方法（随本单修订的既有用例，同口径承担本规格复验半边）：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_02_无运行器文件跳过并说明且不判失败"
}
```

##### SC-03 看板运行入口对 .py 拒绝且不执行命令

- 对应规格：SPEC-02 运行入口半边（SCEN-03）。
- 前置：项目 tests/ 下有 regression_case.py。
- 操作：对 `.py` 分别点单用例运行与「运行整个文件」（`POST /api/testing/case-run`）。
- 预期：两个入口都拒绝（400）且错误写明「没有对应运行器」；python3 / node 零调用。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_03_看板运行入口对py拒绝且不执行命令"
}
```

### SPEC-03 按识别到的技术栈显示配置项

按识别到的技术栈显示配置项：「测试目录」对所有项目显示。识别到 Swift 时显示「Swift target」；识别到 TypeScript 时显示「TypeScript 测试命令」。技术栈识别沿用现有口径（有 `package.json` 认 Node 栈；其中 dependencies / devDependencies 声明 typescript 认 TypeScript；有 `Package.swift` 或 `*.xcodeproj` / `*.xcworkspace` 认 Swift），由设置读取接口 `GET /api/tasks/settings` 随设置一起返回识别结果——响应顶层新增 `stacks` 数组，取值 `'node'` / `'typescript'` / `'swift'`（识别结果现算不落盘），界面按结果决定显示哪些字段。

#### 正常流程

##### SC-04 设置读取返回 TypeScript 项目技术栈

- 对应规格：SPEC-03（SCEN-04）。
- 前置：项目根 package.json 声明 typescript 依赖。
- 操作：`GET /api/tasks/settings`。
- 预期：响应顶层 `stacks` 为 `['node', 'typescript']`（识别现算不落盘）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_04_设置读取返回TypeScript项目技术栈"
}
```

##### SC-05 设置读取返回 Swift 项目技术栈

- 对应规格：SPEC-03。
- 前置：项目根有 Package.swift、无 package.json。
- 操作：`GET /api/tasks/settings`。
- 预期：`stacks` 为 `['swift']`。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_05_设置读取返回Swift项目技术栈"
}
```

##### SC-07 TypeScript 项目设置页只显示适用字段

- 对应规格：SPEC-03、SPEC-04（SCEN-04；本块同时登记在 SPEC-04 条目下）。
- 前置：TypeScript 项目；打开设置「任务流程」面板。
- 操作：查看「测试运行器」分区渲染结果。
- 预期：测试目录与 TypeScript 测试命令可见；出现「已识别技术栈」提示行（点名 TypeScript）；Swift target / scheme / destination / Python 命令一律不渲染。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_07_TypeScript项目设置页只显示适用字段"
}
```

### SPEC-04 没有读取方的字段不再显示

没有读取方的字段不再显示：scheme、destination 两项目前没有任何代码使用，2026-12-18 人工确认在所有技术栈下都隐藏（没有栈差异），不再显示。已经保存的值保留在设置里，不清除，将来实现对应功能时可以继续用。

#### 正常流程

##### SC-07 TypeScript 项目设置页只显示适用字段（隐藏字段半边）

- 对应规格：SPEC-04（与 SPEC-03 共用 SC-07 用例：同一设置页渲染同时验证 scheme / destination / Python 命令不渲染）；scheme / destination 的「值保留」半边由 SC-01 断言承担。
- 预期：设置页任何技术栈下都不渲染 scheme / destination 输入框（`#trtScheme` / `#trtDestination` 不存在）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_07_TypeScript项目设置页只显示适用字段"
}
```

### SPEC-05 保存不丢隐藏字段的值

保存不丢隐藏字段的值：保存只提交当前显示的字段。隐藏字段（包括 scheme、destination）已保存的值在保存后原样保留。

#### 正常流程

##### SC-01 旧 pythonCommand 随保存清除，隐藏字段保留（SPEC-05 半边）

- 对应规格：SPEC-05（与 SPEC-01 共用 SC-01 用例：同一保存动作同时验证旧 pythonCommand 清除与 scheme / destination 原样保留）。
- 预期：保存后重读，scheme / destination 值与保存前一致。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_01_旧pythonCommand随保存清除且隐藏字段保留"
}
```

### SPEC-06 一个技术栈都没识别到时

一个技术栈都没识别到时：只显示「测试目录」，并在分区里说明「未识别到技术栈，其他配置项不适用」。不报错，不影响保存测试目录。

#### 正常流程

##### SC-06 无清单项目技术栈识别为空

- 对应规格：SPEC-06（接口半边）。
- 前置：项目根无 package.json / Package.swift / Xcode 工程。
- 操作：`GET /api/tasks/settings`。
- 预期：`stacks` 为 `[]`，读取不报错。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_06_无清单项目技术栈识别为空"
}
```

##### SC-08 无技术栈项目显示不适用提示

- 对应规格：SPEC-06（SCEN-04 界面半边）。
- 前置：无识别技术栈项目，打开设置「任务流程」面板。
- 操作：查看「测试运行器」分区。
- 预期：只显示测试目录；显示「未识别到技术栈，其他配置项不适用」；Swift target / TS 命令不渲染。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_08_无技术栈项目显示不适用提示"
}
```

### SPEC-07 中英文案同步

中英文案同步：新增和删除的界面文案在界面文案表里中英两种语言同步。

#### 正常流程

##### SC-09 界面文案中英同步

- 对应规格：SPEC-07。
- 操作：读取页面实际发布的 i18n.js 翻译表。
- 预期：不再含「Python 命令」键；新增键「未识别到技术栈，其他配置项不适用」带非空英文翻译。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_09_界面文案中英同步"
}
```

### SPEC-08 文档同步

文档同步：技术栈接入指南中提到 Python 命令和 Python 运行器的地方，改为与本单一致的说法。

豁免专用用例：SPEC-08 是技术栈接入指南（skills/references/stack-support.md）的措辞同步，属纯文档更新，无独立运行时可观测行为；指南措辞本身随实现更新并由发布文档人工审查把关。关联观测引用 SC-09（同属「Python 命令相关文案/描述清理」的可执行核验）：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs",
  "method": "test_SC_09_界面文案中英同步"
}
```
