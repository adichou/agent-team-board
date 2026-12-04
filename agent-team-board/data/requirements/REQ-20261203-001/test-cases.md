# 测试用例 — REQ-20261203-001 测试复验按文件类型选择运行器：支持 Swift Testing / XCTest 与 Python，不再对非 JS 用例执行 node --test

> 本文记录本单的红灯用例、用例与规格的映射和当前红绿结果。本单是续跑：2026-12-03 人工作答两处（收口与复验都纳入 `scripts/tests` 之外的识别/声明测试文件；单用例入口一并改造，Python 脚本提示「此脚本不支持单用例运行」并提供显式「运行整个文件」），已回填 README 规格与下列用例。

## 用例统计

**总用例 5 例，全部是真实行为用例，全部是本单新行为的红灯用例。** 没有占位用例、没有护栏用例；生产实现尚未完成，红灯是预期交付物。所有用例都经看板服务公共入口黑盒驱动（确认页「重新核验」、设置 API、单用例运行 API），环境边界（python3 / node / npm 命令）用 litenvi-node 用户命令替身控制，不 Mock 业务逻辑。

| 规格维度 | 用例 | 数量 | 测试文件与方法 |
| --- | --- | --- | --- |
| SPEC-01 测试位置的声明入口与消费 | SC-TR-01、SC-TR-03 | 2 | `scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` / `test_SC_TR_01_声明目录下_Python_用例按_python3_复验并识别进度`、`test_SC_TR_03_项目声明的测试运行器设置保存后原样读回` |
| SPEC-02 按文件类型选择运行器并按组记录命令 | SC-TR-01 | 1 | 同上 / `test_SC_TR_01_…` |
| SPEC-03 分组表之外的文件按「跳过并说明」处理 | SC-TR-02 | 1 | 同上 / `test_SC_TR_02_未知类型文件跳过并说明且不判失败` |
| SPEC-04 单用例运行入口按文件类型选择运行器 | SC-TR-04、SC-TR-05 | 2 | 同上 / `test_SC_TR_04_Python_脚本点单用例明确提示不支持且不执行命令`、`test_SC_TR_05_显式运行整个文件按类型选择_python3` |
| SPEC-05 用例进度识别（Python unittest 输出） | SC-TR-01 | 1 | 同上 / `test_SC_TR_01_…`（SC-TR-01 主分组为 SPEC-01，同时关联 SPEC-02 与 SPEC-05，统计只计一次） |

**用例影响与既有用例核查**：本轮核查了确认闭环与单用例运行的既有用例——`scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs`（复验只跑本单涉及用例）、`scripts/tests/ui/tasks/verify-async.test.mjs`（异步复验）、`scripts/tests/ui/setting/settings.test.mjs`（批量任务设置保存），它们的输入全部是 `scripts/tests/` 下的 JS 测试文件，走 node 替身；本单规格明确「`scripts/tests/` 前缀与 Node 项目行为不变」，所以**不需要修改任何既有用例**，本单全部为新登记用例。

**测试入口分区与 helper 链（项目启用 `atb/no-undeclared-entry-in-test`）**：测试文件放 `scripts/tests/ui/tasks/`（ui 分区）。实际调用的 helper 链：用例 → `i_openConfirmation` / `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）→ `i_seedDevelopConfirm`（`scripts/tests/lib/confirm-data.mjs`）与 `i_CONFIRM_ID` / `i_confirmRecord`（`scripts/tests/lib/confirms-util.mjs`）→ litenvi-node lite 四门面 + `mgr.t_defineUserCommand` 命令替身。UI 首跳页面：确认用例经任务页确认卡片（`data-confirm-card`）进入确认面板；API 用例同样先打开看板首页满足 ui 分区启动要求。litenvi-node 复用项目已有依赖（0.1.0），无新增依赖、无能力缺口。

**当前红绿结果**（2026-12-03 分析轮登记红灯；同日开发轮实现后全部跑绿，在条目工作区执行）：

```bash
node --test scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs
# 开发轮结果：tests 5 / pass 5 / fail 0
```

分析轮红灯记录（均为有效断言失败 `ERR_ASSERTION`，不是环境装配问题）：

- SC-TR-01 / SC-TR-02：`应实际运行测试复验：… test":{"skipped":true,"reason":"本单无涉及测试用例…`——声明目录 `Tests/AppTests` 不在复验范围，复验被整单跳过；
- SC-TR-03：`保存响应应回带 testing 分区`——`testing` 作为未知分区被保存忽略、读取不透出；
- SC-TR-04：`错误口径应指向不支持单用例：扩展名与语言不符：tests/regression_case.py（js）`——单用例入口按 JS 解析拒绝；
- SC-TR-05：`整文件运行应成功：{"error":"扩展名与语言不符…","phase":"resolve"}`——`wholeFile` 形态不存在。

开发轮定向 lint（本单全部改动文件）0 错误 0 警告：

```bash
node node_modules/eslint/bin/eslint.js scripts/lib/commit-store.mjs scripts/lib/task-settings.mjs scripts/lib/confirm-store.mjs scripts/lib/case-run.mjs scripts/lib/case-routes.mjs scripts/lib/git-flow.mjs scripts/lib/worktree.mjs scripts/server.mjs scripts/web/app.js scripts/web/case-ref.js scripts/web/i18n.js --max-warnings 0
# 退出码 0
```

**未覆盖范围**（均为本单范围、由开发阶段在真实工程或既有用例基础上补测，见 README「开发阶段补充验证与人工核对维度」）：测试位置自动推断（需真实 SwiftPM / Xcode 工程）；收口 test 提交半边的分组变化（需确认账本 + git 历史装配；复验范围半边已由 SC-TR-01 覆盖）；`atb report --scheme/--destination` 与模拟器自动启动；Swift 输出识别；运行器缺失 / scheme 无法确定 / 编译失败 / 超时文案；Node 项目现状回归（既有用例承载）。

## 具体用例

### SPEC-01 测试位置的声明入口与消费

完整规格文字（与 README 规格清单逐字一致）：前置为看板任务页已打开当前项目的设置分区（与「批量任务」分区并列的「测试运行器」分区）；操作为填写测试目录（每行一个仓库根相对路径）、可选的 Swift target / scheme / destination 与 Python 命令（默认 `python3`）并点「保存」；预期为设置保存成功并真实落盘，保存响应与重新读取均原样回显 testing 分区，既有分区字段不丢失；复验时自动推断不出测试位置即使用此处声明（消费见 SPEC-02 的复验用例）。

#### 正常流程

##### SC-TR-03 项目声明的测试运行器设置保存后原样读回

对应规格：SPEC-01。验证设置 API 接受并持久化新的 `testing` 分区，读回一致且不丢既有字段。

- 前置数据：lite 看板内存卷（空种子）。
- 入口操作：打开看板后 `POST /api/tasks/settings` 提交带 `testing` 分区（testDirs / swiftTargets / scheme / destination / pythonCommand），随后 `GET /api/tasks/settings` 重新读取。
- 预期：保存返回 200 且响应 `settings.testing` 与提交一致；重新读取 `settings.testing` 逐字段相等（证明真实落盘，非回显）；`settings.refine.autoPlanAfterDone` 仍为 `false`（既有字段不丢）。
- 观测位置：两次 HTTP 响应体。
- 不应发生的变化：既有分区字段不被保存丢弃。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_03_项目声明的测试运行器设置保存后原样读回"
}
```

##### SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度（SPEC-01 消费半边）

见 SPEC-02 组；SC-TR-01 主分组为 SPEC-01，同时是 SPEC-01「复验消费声明」半边的证据。

##### SC-TR-07 声明的 Python 命令被复验消费

对应规格：SPEC-01（声明消费）、SPEC-02（运行器选择）。QA 补充轮新增。验证项目声明的 `testing.pythonCommand` 被复验消费：声明 `py3custom` 时复验以该命令运行 `.py`，默认 `python3` 不再被调用。

- 前置数据：同 SC-TR-01，任务设置改为 `testing: { testDirs: ['Tests/AppTests'], pythonCommand: 'py3custom' }`；`py3custom` / node / python3 用户命令替身（py3custom 记录 argv 后成功）。
- 入口操作：确认面板点「重新核验」，轮询任务 done。
- 预期：核验通过；`verify.test.cmd` 含 `py3custom`；py3custom 替身恰一次调用且参数含 `regression_case.py`；默认 python3 替身零调用。
- 观测位置：确认账本 `verify` 节、命令替身调用账本。
- 不应发生的变化：声明命令不由 node 承担；未声明时不受影响（SC-TR-01 覆盖默认 python3）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_07_声明的_Python_命令被复验消费"
}
```

### SPEC-02 按文件类型选择运行器并按组记录命令

完整规格文字（与 README 规格清单逐字一致）：复验执行前把本单涉及文件按类型分组，各组用各自的运行器：`.mjs`/`.js`/`.cjs` 用 `node --test <文件…>`（不变）；`.py` 用 `python3 <文件>`；Swift Testing / XCTest 按 Xcode 工程或 SwiftPM 分别用 `xcodebuild test -only-testing:<Target>/<套件>/<用例>` 与 `swift test --filter <表达式>`（Swift 侧执行见「开发阶段补充验证维度」）。预期为：声明目录下的 `.py` 涉及用例复验时真实以 python3 运行并通过，`node --test` 不再运行 `.py`；每组记录实际执行的命令（结果对象的 `cmd`），核验账本 `verify.test.cmd` 能看出实际命令；退出码为 0 才算通过，非 0 时失败文案写明是哪一组、哪条命令；现有结果对象结构（`cmd` / `exitCode` / `ok` / `tail` / `skipped`）对调用方保持兼容，看板展示与 i18n 文案同步中英文。

#### 正常流程

##### SC-TR-06 Python 组失败时核验失败并写明组与命令

对应规格：SPEC-02（失败分支）。QA 补充轮新增。验证 Python 组退出码非 0 时核验失败，失败结果写明是哪一组、哪条命令，tail 保留输出尾部，失败行计入用例失败数。

- 前置数据：同 SC-TR-01；python3 替身退出码 1，stdout 吐 `test_alpha ... ok` + `test_beta ... FAILED`。
- 入口操作：确认面板点「重新核验」，轮询任务 done。
- 预期：核验失败（`result.ok=false`）；`verify.test.ok=false`、`exitCode=1`；`verify.test.cmd` 含 `python3` 与用例文件；`groups` 有 python3 组级明细（`ok=false`、`cmd` 含用例文件）；`tail` 含 `FAILED`；`cases.fail=1`。
- 观测位置：确认账本 `verify` 节、python3 替身调用账本。
- 不应发生的变化：退出码非 0 不判通过；输出尾部不被丢弃。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_06_Python_组失败时核验失败并写明组与命令"
}
```

##### SC-TR-10 JS 与 Python 两组各用运行器并按序记录

对应规格：SPEC-02（分组运行器）。QA 补充轮新增。验证同单涉及 `scripts/tests` 下 `.mjs` 与声明目录 `.py` 时各用各组运行器依序执行（node 组在前），两组命令都记录进汇总 `cmd`（`&&` 连接）与 `groups`，Node 现状行为不变。

- 前置数据：同 SC-TR-01，另提交 `scripts/tests/ui/sample_case.test.mjs`；node / python3 替身记录 argv 后成功。
- 入口操作：确认面板点「重新核验」，轮询任务 done。
- 预期：核验通过；`groups` 恰 2 组且 `groups[0].runner='node'`、`groups[1].runner='python3'`；`verify.test.cmd` 含 `&&`；node 替身恰一次收到 `.mjs`，python3 替身恰一次收到 `.py`。
- 观测位置：确认账本 `verify` 节、node / python3 替身调用账本。
- 不应发生的变化：node 不运行 `.py`；python3 不运行 `.mjs`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_10_JS_与_Python_两组各自运行器并按序记录"
}
```

##### SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度

对应规格：SPEC-01（声明消费）、SPEC-02（运行器选择）、SPEC-05（进度识别）。验证收口提交在 `Tests/AppTests`（`scripts/tests/` 之外）的 Python 用例，在项目声明该目录后复验真实以 python3 执行并通过。

- 前置数据：开发确认种子 + `Tests/AppTests/regression_case.py`（unittest 夹具，2 条必过用例）以含单号消息真实提交入库；任务设置预置 `testing.testDirs: ['Tests/AppTests']`；python3 / node / npm 用户命令替身（node、python3 记录 argv，python3 吐 `... ok` 进度行后成功）。
- 入口操作：确认面板点「重新核验」（`#confirmVerifyBtn`），轮询任务 done。
- 预期：核验通过；`verify.test` 非 skipped 且 `verify.test.cmd` 含 `python3` 与用例文件；python3 替身恰被调用一次且参数含 `regression_case.py`；`node --test` 不再收到 `.py`；进度 `cases.total=2`、`cases.pass=2`、`cases.fail=0`。
- 观测位置：确认账本 `runtime/confirms/confirms.json` 的 `verify` 节、python3 / node 替身调用账本。
- 不应发生的变化：node 替身不运行 `.py`；触发前无任何命令调用。
- 当前红灯：复验整单跳过（`skipped: true`），声明目录不进范围。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_01_声明目录下_Python_用例按_python3_复验并识别进度"
}
```

### SPEC-03 分组表之外的文件按「跳过并说明」处理

完整规格文字（与 README 规格清单逐字一致）：前置为本单涉及文件中含有分组表之外类型（如 `.sh` 脚本）；操作为触发复验；预期为复验不执行该文件（无对应运行器调用），结果里列出被跳过的文件与原因，整体不因此判失败，也不判通过后隐瞒。

#### 正常流程

##### SC-TR-02 未知类型文件跳过并说明且不判失败

对应规格：SPEC-03（异常分支的可执行半边）。验证同单还提交了 `tools/seed.sh` 时，复验只跑 python3 组、`.sh` 不被执行且在结果中带原因列出，核验整体通过。

- 前置数据：同 SC-TR-01，另提交 `tools/seed.sh`（含单号消息）；声明与命令替身同上。
- 入口操作：确认面板点「重新核验」。
- 预期：核验通过；python3 恰一次调用；无命令收到 `seed.sh`；`verify` 序列化文本含 `seed.sh` 与「跳过」。
- 观测位置：确认账本 `verify` 节、命令替身调用账本。
- 不应发生的变化：`.sh` 不被执行；跳过不把整体判失败，也不无声隐瞒。
- 当前红灯：复验整单跳过，账本无跳过说明。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_02_未知类型文件跳过并说明且不判失败"
}
```

### SPEC-04 单用例运行入口按文件类型选择运行器

完整规格文字（与 README 规格清单逐字一致）：前置为看板单用例运行入口（任务页用例操作与 `POST /api/testing/case-run`）；操作分两种：对普通 Python 脚本点击单用例时，预期返回明确失败提示「此脚本不支持单用例运行」，不执行任何命令、不自动运行整文件；对显式「运行整个文件」操作（请求带 `wholeFile: true`），预期按文件类型选择运行器整文件运行——`.py` 以 `python3 <文件>` 执行并据实判定通过，命令不带 JS 的 `--test-name-pattern` 过滤参数。

#### 异常流程

##### SC-TR-11 整文件运行失败据实判不通过

对应规格：SPEC-04（整文件分支的据实判定半边）。QA 补充轮新增。验证显式「运行整个文件」时 Python 脚本失败（退出码 1）判不通过并回传退出码，不假通过。

- 前置数据：同 SC-TR-04；python3 替身退出码 1、stdout 吐 `FAILED (failures=1)`。
- 入口操作：`POST /api/testing/case-run`，body 带 `wholeFile: true`。
- 预期：HTTP 200（运行完成）；`passed=false`、`exitCode=1`；`command` 以 `python3` 开头且不含 `--test-name-pattern`；python3 替身恰一次调用。
- 观测位置：HTTP 响应体、python3 替身调用账本。
- 不应发生的变化：失败不被伪装成通过；过滤参数不混入整文件运行。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_11_整文件运行失败据实判不通过"
}
```

##### SC-TR-04 Python 脚本点单用例明确提示不支持且不执行命令

对应规格：SPEC-04（不支持分支）。验证普通 Python 脚本无法精确选中用例时的拒绝口径与零副作用。

- 前置数据：lite 项目卷内 `tests/regression_case.py`（unittest 夹具）；python3 替身记录调用。
- 入口操作：`POST /api/testing/case-run`，body `{ path: 'tests/regression_case.py', method: 'RegressionCase::test_alpha' }`。
- 预期：HTTP 400，`error` 匹配「此脚本不支持单用例运行」；python3 替身零调用（不自动跑整文件）。
- 观测位置：HTTP 响应体、python3 替身调用账本。
- 当前红灯：现报「扩展名与语言不符：…（js）」。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_04_Python_脚本点单用例明确提示不支持且不执行命令"
}
```

#### 正常流程

##### SC-TR-05 显式运行整个文件按类型选择 python3

对应规格：SPEC-04（整文件分支）。验证显式「运行整个文件」操作按类型选运行器并据实判定。

- 前置数据：同 SC-TR-04；python3 替身成功返回。
- 入口操作：`POST /api/testing/case-run`，body 额外带 `wholeFile: true`。
- 预期：HTTP 200，`passed` 为 `true`；`command` 以 `python3` 开头且不含 `--test-name-pattern`；python3 替身恰一次调用。
- 观测位置：HTTP 响应体、python3 替身调用账本。
- 当前红灯：入口不认 `wholeFile`，仍按 JS 解析返回 400。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_05_显式运行整个文件按类型选择_python3"
}
```

### SPEC-05 用例进度识别（Python unittest 输出）

完整规格文字（与 README 规格清单逐字一致）：复验运行 Python unittest 时，看板确认过程的用例进度（`onTestCase` 旁路与结果 `cases` 汇总）按 `... ok` / `FAILED` 行识别用例：夹具 2 条用例全过时 `cases.total` 为 2、`cases.pass` 为 2、`cases.fail` 为 0；识别不了的格式不伪造用例条数，只给出整体结论。

#### 正常流程

##### SC-TR-08 Python FAILED 行计为失败用例

对应规格：SPEC-05（失败行识别）、SPEC-02（据实判定）。QA 补充轮新增。验证 unittest 输出 `test_beta ... FAIL` 计为失败用例：`cases.total=2`、`cases.pass=1`、`cases.fail=1`，整体核验据实判失败。

- 前置数据：同 SC-TR-01；python3 替身退出码 1，stdout 吐 `test_alpha ... ok` + `test_beta ... FAIL`。
- 入口操作：确认面板点「重新核验」，轮询任务 done。
- 预期：`verify.test.cases` 为 total=2 / pass=1 / fail=1；核验失败（`result.ok=false`）。
- 观测位置：确认账本 `verify` 节。
- 不应发生的变化：FAIL 行不计入通过；整体结论与用例汇总一致。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_08_Python_FAILED_行计为失败用例"
}
```

##### SC-TR-09 识别不了的输出不伪造用例条数

对应规格：SPEC-05（不伪造口径）。QA 补充轮新增。验证 Python 输出为识别不了的格式（`ran 2 tests / OK` 摘要式）时不伪造用例条数：`cases.total=0`、`cases.fail=0`，只按退出码给整体结论。

- 前置数据：同 SC-TR-01；python3 替身退出码 0，stdout 吐 `ran 2 tests` / 空行 / `OK`。
- 入口操作：确认面板点「重新核验」，轮询任务 done。
- 预期：核验通过（退出码 0）；`verify.test` 非 skipped；`cases.total=0`、`cases.fail=0`（不伪造）。
- 观测位置：确认账本 `verify` 节。
- 不应发生的变化：识别不了的格式不产生任何用例条数。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs",
  "method": "test_SC_TR_09_识别不了的输出不伪造用例条数"
}
```

##### SC-TR-01（同上，主分组 SPEC-01）

对应规格：SPEC-05。python3 替身吐 `test_alpha ... ok` / `test_beta ... ok` 两行进度，断言 `verify.test.cases` 为 2 条全过；进度识别与运行器选择在同一复验场景中一并验证，统计只计一次。引用见 SPEC-02 组的 code-ref-js 块。
