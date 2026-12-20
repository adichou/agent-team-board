# 测试用例 — REQ-20261201-003 开发上报时也核对规格与用例的逐项对应，覆盖分析阶段没写用例的情况

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

**总数：9 例，全部是本单新登记的真实行为用例，当前均为红灯（功能未实现）。** 没有占位用例。

测试文件只有一个：`scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs`。用例都从 Agent 命令行入口驱动真实的 `atb claim`、`atb report`、`atb report --dry-run`、`atb batch create`、`atb batch next`、`atb run receipt`，不调用内部函数。

| 规格编号 | 对应用例 | 数量 |
| --- | --- | --- |
| SPEC-01 开发上报做同样的核对 | SC-01、SC-06 | 2 |
| SPEC-01-1 登记检查在前 | SC-01、SC-05 | 2 |
| SPEC-02 以提交版本为准 | SC-02 | 1 |
| SPEC-02-1 反馈注明所用提交 | SC-02 | 1 |
| SPEC-03 不通过时拦下上报 | SC-02 | 1 |
| SPEC-03-1 缺项 | SC-02 | 1 |
| SPEC-03-2 多项与重复 | SC-03 | 1 |
| SPEC-03-3 文字不一致与没有引用 | SC-03 | 1 |
| SPEC-03-4 拦下时没有副作用 | SC-02、SC-06 | 2 |
| SPEC-04 修正后重新上报 | SC-04 | 1 |
| SPEC-04-1 重报读取新提交 | SC-04 | 1 |
| SPEC-04-2 批量用原运行重试 | SC-06 | 1 |
| SPEC-05 没有编号规格的条目不强制 | SC-07 | 1 |
| SPEC-05-1 未核对不显示为通过 | SC-07 | 1 |
| SPEC-06 只读试运行同步 | SC-08 | 1 |
| SPEC-06-1 试运行只读 | SC-07、SC-08 | 2 |
| SPEC-07 指引同步 | SC-09 | 1 |
| SPEC-07-1 下发给开发执行者的三处文字一致 | SC-09 | 1 |

一个用例覆盖多项规格时，只在它的主分组写完整说明，其他分组写「见 SC-xx」并附同一个引用块；统计只计一次。各用例的主分组：SC-01 → SPEC-01，SC-02 → SPEC-02，SC-03 → SPEC-03-2，SC-04 → SPEC-04，SC-05 → SPEC-01-1，SC-06 → SPEC-04-2，SC-07 → SPEC-05，SC-08 → SPEC-06，SC-09 → SPEC-07。

**实际运行命令**（在条目工作区根目录执行）：

```bash
node --test scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs
npx eslint scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs
```

**当前红绿结果（第二轮分析，2026-12-01）**：9 例全部通过，lint 0 错误 0 警告。绿灯的原因是条目工作区里留着开发已写好的实现（停放工作区时连同实现一起保存在条目分支），不是用例被放宽。第一轮分析时 9 例全部是 `ERR_ASSERTION` 红灯（本单要求的新反馈或新拦截没有出现）。本轮没有新增用例、没有改动任何断言，引用块原文与领取时一致；只修了 SC-06 的装配（认领属主），见下方影响表第一行。

**测试入口与装配**（按项目 `atb/no-undeclared-entry-in-test` 规则）：

- 文件分区 `bin/`：经 `i_createMockAgent` 的命令行边界调用 `package.json` 里声明的 `atb` 命令入口，完整执行 `scripts/atb.mjs` 的真实逻辑。
- 调用的 helper 链：`scripts/tests/lib/mock-agent.mjs`（命令行边界）、`scripts/tests/lib/atb-git-proxy.mjs`（内存仓库的 Git 观测）。
- 环境边界：文件落 `lite-fs` 内存卷，Git 用 `lite-cmd-git` 的 `t_install`，子进程与 Node 测试运行器用 `lite-child_process` / `lite-cmd-mgr`，ESLint 用项目真实配置经官方 `Linter` 执行。每例在 `t.after` 里卸载全部门面。
- 样例世界：一个临时的 Git 项目，看板里有一条已计划的样例条目 `REQ-20261201-095`，README 有三项带编号的规格，用例文档逐项映射并登记了一个分析阶段的样本用例。样本用例经真实 CLI 帮助命令取得退出码后断言。

**用例影响与核查**：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 本单 SC-06（批量开发的上报与回执都核对规格映射） | `scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs` 的 `testBatchReportAndReceiptCheckMapping` 与装配 `f_claim` | 无规格变化 | 原装配在 `batch next --by dev-batch` 之后用另一个属主 `dev-test` 认领，被项目实施互斥（REQ-20260906-002，`scripts/lib/core.mjs` 认领前检查）拦下，用例在「认领应成功」这一步就红灯，和本单功能无关（开发交回说明也指出了这一点，已对照代码核实成立） | **修改装配**：`f_claim` 增加属主参数，SC-06 用 `batch next` 的同一属主 `dev-batch` 认领，并新增一条前置断言「批量领取拿到的就是样例条目」。规格断言、预期、引用块原文均未改；修改后 9 例全绿 | `node --test scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs` |
| REQ-20261125-004 的 SC-01～SC-19（用例登记检查） | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` | SPEC-01（映射核对排在登记检查之后）、SPEC-05（无编号规格不强制） | 这些用例的样例 README 规格节没有编号项，按 SPEC-05 不做映射核对，上报结果不变；它们只断言「用例登记检查…」等字样出现，不断言输出全文，新增的「未做规格映射核对」一行不改变它们的预期 | 保留，不改。已逐条读过断言，没有一条要求输出里不含其他文字 | `node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` |
| REQ-20261125-004 的 SC-10（开发指引要求登记新增用例） | 同上文件 | SPEC-07 | 开发指引在原「上报时会检查用例登记」一句之后追加「核对规格映射」的说明，原文保留 | 保留，不改；SC-10 断言的三种说法仍然成立 | 同上一条命令 |
| REQ-20261201-001 的 SC-01（分析上报退回与重报） | `scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs` | 无（本单不改分析上报） | 只走 `refine done`，不经过 `atb report` | 保留，不改 | `node --test scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs` |

**未覆盖范围**：

- SPEC-02 里「不带工作区的项目，在系统提交之后核对」：ATB 在 Git 项目认领时一定创建工作区，非 Git 项目没有提交版本可读，构造不出这种场景。见 README 的「待人工确认」说明。
- 「条目文档提交失败时不进入核对」：分析上报已有同类处理（REQ-20261201-001 SPEC-04），本单要求做法与分析上报一致，没有单独写用例。
- 提示词只断言关键说法存在，不断言整句原文，给开发留出措辞空间。
- 与 REQ-20261201-012（去掉批次机制）的关系：SC-06、SC-09 经 `batch create` / `batch next` 取运行号和提示词，012 合入后这两个命令只给迁移提示。后合入的一单要把 SC-06 的领取入口改成 `atb loop next`、SC-09 的提示词入口改成 `atb loop prompt --json`，断言不变。由哪一单负责待人工确认，详见 README「本轮修订说明与在途需求的关系」。

## 具体用例

### SPEC-01 开发上报做同样的核对。

开发上报做同样的核对。 `atb report` 和批量 `run receipt` 在现有「用例登记检查」之后，对 README 规格清单和用例文档做与 REQ-20261201-001 SPEC-03 相同的核对：每项规格（含子编号）的编号和完整规格文字与用例文档一致，并且至少有一个用例引用；缺项、多项、重复编号、文字不一致、没有引用都算不通过。核对规则复用 REQ-20261201-001 已有的判定，不另写一套。

对应用例：SC-01（主）；批量入口 `run receipt` 由 SC-06 覆盖，说明在 SPEC-04-2 分组。

#### 正常流程

##### SC-01 规格都有对应用例时上报通过并说明映射核对结果

- 对应规格：SPEC-01、SPEC-01-1。
- 前置数据：样例条目 README 有三项编号规格，用例文档三项都有同编号条目、同样文字和一个用例引用；已认领。
- 入口操作：`atb report <ID> --summary 开发完成`。
- 预期：退出码 0；输出先有「用例登记检查通过」，后有「规格映射核对通过：README 3 项规格均有对应用例」；测试报告写入、条目记录本次上报、认领锁释放、系统收口提交。
- 观测位置：命令输出、看板目录的 test-report.md、状态文件的 lastReport、认领锁文件、来源分支提交记录。
- 修订备注（REQ-20260916-008 第一次交回分析，2026-12-04）：样例用例文档装配 `f_casesDoc` 为每个有用例引用的规格条目补齐「`##### SC-xx` 用例说明块」——该单新增「没有专用用例」判定后，只有引用块的样例条目会被拦下，与「上报成功」预期冲突；本用例断言与预期未改。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testCompleteMappingPassesReport"}
```

### SPEC-01-1 登记检查在前。

登记检查在前。 前置：条目已认领、处于开发中。操作：执行 `atb report` 或交 `run receipt`。结果：现有用例登记检查的行为不变，两项检查先后执行，登记检查在前；登记检查先不通过时上报被它拦下，反馈只列未登记用例，不进入映射核对。登记检查通过或没有新增用例时才做映射核对，通过时反馈一行「规格映射核对通过：README N 项规格均有对应用例」，排在登记检查结果之后。

对应用例：SC-05（主）；两项检查输出先后顺序的核对见 SPEC-01 分组的 SC-01。

#### 异常流程

##### SC-05 用例登记检查先不通过时不进入映射核对

- 对应规格：SPEC-01-1。
- 前置数据：已认领；测试文件新增一个不登记的开发用例，同时用例文档只映射了 SPEC-01。
- 入口操作：先 `atb report <ID>`；再在用例文档补登记那个开发用例后第二次 `atb report <ID>`。
- 预期：第一次非零退出，反馈是「用例登记检查未通过」并列出未登记用例，输出里不出现「规格映射」；第二次才被映射核对拦下并点名「规格 SPEC-02 在用例文档没有对应条目」。第一次不写测试报告。
- 观测位置：命令输出、看板目录的 test-report.md 是否存在。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testRegistrationCheckRunsBeforeMappingCheck"}
```

### SPEC-02 以提交版本为准。

以提交版本为准。 带独立工作区的条目，先把本轮条目文档提交到条目分支，再从这笔提交读取两份文档核对，做法与分析上报一致；来源分支哈希不变。不带工作区的项目，在系统提交之后核对。

对应用例：SC-02（主）。「不带工作区的项目」一句未覆盖，原因见用例统计。

#### 正常流程

##### SC-02 README 多项规格只映射一项时上报被拦下

- 对应规格：SPEC-02、SPEC-02-1、SPEC-03、SPEC-03-1、SPEC-03-4。
- 前置数据：已认领；把工作区里的用例文档改成只有 SPEC-01 一个条目。记下来源分支（dev）哈希、来源分支提交数、工作区当前提交和状态文件原文。
- 入口操作：`atb report <ID> --summary 开发完成`。
- 预期：非零退出；反馈含「规格映射核验未通过」，逐条点名 SPEC-02、SPEC-03「在用例文档没有对应条目」，不含 SPEC-01 的问题行，末尾提示「以 README 规格为准补齐用例文档后重新上报」。不写报告、状态文件原文不变、认领锁仍在、来源分支哈希与提交数不变。工作区所在分支新增一笔提交，包含用例文档；反馈注明「条目分支提交 <这笔提交的短哈希>」。
- 观测位置：命令输出、看板目录与工作区的 test-report.md、状态文件原文、认领锁、`git rev-parse dev`、来源分支提交列表、工作区的提交列表与 HEAD。
- 修订备注（REQ-20260916-008 第一次交回分析，2026-12-04）：留下的 SPEC-01 条目随装配 `f_casesDoc` 补「`##### SC-01` 用例说明块」——否则会被该单新增的「没有专用用例」判定拦下，与「不误报 SPEC-01」断言冲突；缺映射的断言与预期未改。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testPartiallyMappedCasesDocBlocksReport"}
```

### SPEC-02-1 反馈注明所用提交。

反馈注明所用提交。 前置：带工作区的条目，工作区里的用例文档有未提交改动。操作：执行 `atb report`。结果：条目分支上新增一笔只含条目目录的文档提交，核对读的是这笔提交里的 README 和用例文档；反馈里的核对位置写「条目分支提交 <短哈希>」，该哈希就是这笔提交。

对应用例：SC-02（见 SPEC-02 分组）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testPartiallyMappedCasesDocBlocksReport"}
```

### SPEC-03 不通过时拦下上报。

不通过时拦下上报。 上报不得进入「待测试」，也不触发收口提交。反馈里逐条列出不一致的规格编号和原因，写法与分析上报的退回信息一致，并提示「以 README 为准补齐用例文档后重新上报」。条目分支上已提交的文档保留。

对应用例：SC-02（见 SPEC-02 分组）；批量回执被拦下见 SC-06（SPEC-04-2 分组）。

#### 异常流程

##### SC-02 拦下后的反馈写法

见 SPEC-02 分组的 SC-02：反馈头是「规格映射核验未通过」，原因逐条带编号，末尾是处理提示。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testPartiallyMappedCasesDocBlocksReport"}
```

### SPEC-03-1 缺项。

缺项。 前置：README 有多项编号规格，用例文档只列出其中一部分。操作：执行 `atb report`。结果：非零退出，反馈对每个缺失的编号各写一行「规格 <编号> 在用例文档没有对应条目（缺映射）」，已有对应条目的规格不出现在问题清单里。

对应用例：SC-02（见 SPEC-02 分组：缺 SPEC-02、SPEC-03，不误报 SPEC-01）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testPartiallyMappedCasesDocBlocksReport"}
```

### SPEC-03-2 多项与重复。

多项与重复。 前置：用例文档出现 README 清单里没有的编号，或同一编号出现两次。操作：执行 `atb report`。结果：非零退出，分别反馈「用例文档的规格编号 <编号> 不在 README 规格清单中」「用例文档规格编号重复：<编号>」。

对应用例：SC-03（主）。

#### 异常流程

##### SC-03 四种映射问题各自被拦下且原因准确

- 对应规格：SPEC-03-2、SPEC-03-3。
- 前置数据：已认领。依次把工作区里的用例文档改成四种形态：末尾多出 `SPEC-09` 条目；SPEC-02 条目出现两次；SPEC-03 的规格文字被改写；SPEC-03 条目下没有用例引用。
- 入口操作：每种形态各执行一次 `atb report <ID>`。
- 预期：四次都非零退出；反馈分别含「用例文档的规格编号 SPEC-09 不在 README 规格清单中」「用例文档规格编号重复：SPEC-02」「规格 SPEC-03 的完整规格文字与用例文档不一致」「规格 SPEC-03 没有用例引用」；每种形态都不把其他规格列为问题；都不写测试报告、不触发收口提交。
- 观测位置：命令输出、看板目录的 test-report.md、来源分支提交数。
- 修订备注（REQ-20260916-008 第一次交回分析，2026-12-04）：有引用的三个变体随装配 `f_casesDoc` 补「`##### SC-xx` 用例说明块」，否则会被该单新增的「没有专用用例」判定拦下、打破「不误报其他规格」断言；「没有用例引用」变体保持既无引用也无说明块（该判定以有用例引用为前提，不受影响）。断言与预期未改。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testEachMappingProblemIsReported"}
```

### SPEC-03-3 文字不一致与没有引用。

文字不一致与没有引用。 前置：用例文档某项规格的文字与 README 不同，或该条目下没有任何用例引用。操作：执行 `atb report`。结果：非零退出，分别反馈「规格 <编号> 的完整规格文字与用例文档不一致」「规格 <编号> 没有用例引用（code-ref-js）」；其他规格不被误报。

对应用例：SC-03（见 SPEC-03-2 分组）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testEachMappingProblemIsReported"}
```

### SPEC-03-4 拦下时没有副作用。

拦下时没有副作用。 前置：映射不一致。操作：执行 `atb report` 或交 `run receipt`。结果：不写测试报告、不改条目状态、不释放认领锁、来源分支不新增提交（不触发收口）；批量回执被拦下时运行不记 reported、不自动提交，已写入的测试报告原样保留。

对应用例：SC-02（见 SPEC-02 分组）、SC-06（见 SPEC-04-2 分组）。

#### 异常流程

##### SC-02、SC-06 拦下后的状态与文件

手动上报的副作用核对见 SPEC-02 分组的 SC-02；批量回执被拦下时运行不记 reported、不自动提交、原报告保留的核对见 SPEC-04-2 分组的 SC-06。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testPartiallyMappedCasesDocBlocksReport"}
```

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testBatchReportAndReceiptCheckMapping"}
```

### SPEC-04 修正后重新上报。

修正后重新上报。 Agent 补齐用例文档后重新 `atb report`，读取新提交复核；通过后照常进入「待测试」并自动收口。批量回执用原运行重试，同 REQ-20261125-004 的做法。

对应用例：SC-04（主）、SC-06（见 SPEC-04-2 分组）。

#### 正常流程

##### SC-04 补齐用例文档后重新上报读取新提交并通过

- 对应规格：SPEC-04、SPEC-04-1。
- 前置数据：已认领；用例文档只保留 SPEC-01，首次上报被拦下，来源分支哈希仍与认领后相同。
- 入口操作：把用例文档补齐为三项映射后，用同一认领再次 `atb report <ID> --summary 开发完成`。
- 预期：退出码 0，输出含「规格映射核对通过」；条目记录本次上报、认领锁释放；来源分支上的用例文档内容与补齐后的文件逐字相同；来源分支新增一笔 doc 组提交，包含用例文档。
- 观测位置：命令输出、状态文件的 lastReport、认领锁、`git show dev:<条目目录>/test-cases.md`、来源分支提交列表。
- 修订备注（REQ-20260916-008 第一次交回分析，2026-12-04）：补齐后的三项规格随装配 `f_casesDoc` 各带「`##### SC-xx` 用例说明块」——否则补齐后的文档仍会被该单新增的「没有专用用例」判定拦下，与「重新上报成功」预期冲突；断言与预期未改。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testFixedMappingPassesFromNewCommit"}
```

### SPEC-04-1 重报读取新提交。

重报读取新提交。 前置：上一次上报因映射不一致被拦下，条目分支留着那笔不一致的文档提交。操作：在工作区补齐用例文档后用同一认领重新 `atb report`。结果：条目分支再新增一笔文档提交，核对读的是这笔新提交并通过；条目进入「待测试」、认领锁释放、系统自动收口，收口后来源分支上的用例文档是补齐后的版本。

对应用例：SC-04（见 SPEC-04 分组）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testFixedMappingPassesFromNewCommit"}
```

### SPEC-04-2 批量用原运行重试。

批量用原运行重试。 前置：批量开发里 `report --run` 被拦下，或上报之后、交回执之前映射又被改坏导致 `run receipt` 被拦下。操作：补齐用例文档后用原运行重新上报或重新交回执。结果：`report --run` 通过；`run receipt` 接受，运行记为 reported 并照常收口。

对应用例：SC-06（主，同时覆盖 SPEC-01 的批量入口和 SPEC-03-4）。

#### 正常流程

##### SC-06 批量开发的上报与回执都核对规格映射

- 对应规格：SPEC-04-2、SPEC-01、SPEC-03-4。
- 前置数据：`batch create`、`batch next` 取得运行号后，以批次属主 `dev-batch`（与 `batch next` 同一属主）认领条目；用例文档只保留 SPEC-01。
- 入口操作：`atb report <ID> --summary 批量开发完成 --run <运行号>`；补齐三项后再次同样上报；再删掉 SPEC-03 映射后 `atb run receipt <运行号> --result reported --report-ref test-report.md`；补齐后用同一运行号再交一次回执。
- 预期：第一次上报非零退出并点名「规格 SPEC-02 在用例文档没有对应条目」，不写报告；补齐后上报成功并说明「规格映射核对通过」。回执被拦下时非零退出、点名 SPEC-03，运行阶段不是 reported、没有 autoCommit、原报告内容逐字不变、来源分支提交数不变；补齐后回执退出码 0，运行阶段为 reported。
- 观测位置：命令输出、工作区的 test-report.md 及其内容、`runtime/dispatch/runs/<运行号>/run.json` 的 phase 与 autoCommit、来源分支提交数。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testBatchReportAndReceiptCheckMapping"}
```

### SPEC-05 没有编号规格的条目不强制。

没有编号规格的条目不强制。 README 没有带编号的规格清单时，不做核对，反馈里注明「README 无编号规格，未做规格映射核对」。与分析上报的现有口径相同，避免存量条目全部被拦。

对应用例：SC-07（主）。

#### 正常流程

##### SC-07 README 没有编号规格的条目上报不受影响并注明未核对

- 对应规格：SPEC-05、SPEC-05-1、SPEC-06-1。
- 前置数据：存量条目，README 规格节只有一句话、没有编号项；已认领。
- 入口操作：先 `atb report <ID> --dry-run`，再 `atb report <ID> --summary 存量条目上报`。
- 预期：两次都退出码 0，输出含「README 无编号规格，未做规格映射核对」，不含「规格映射核对通过」；正式上报后条目记录本次上报。
- 观测位置：命令输出、状态文件的 lastReport。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testUnnumberedReadmeSkipsMappingWithNotice"}
```

### SPEC-05-1 未核对不显示为通过。

未核对不显示为通过。 前置：README 规格节没有编号项（存量条目）。操作：执行 `atb report`。结果：上报照常成功并写报告；反馈带「README 无编号规格，未做规格映射核对。」，不出现「规格映射核对通过」。

对应用例：SC-07（见 SPEC-05 分组）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testUnnumberedReadmeSkipsMappingWithNotice"}
```

### SPEC-06 只读试运行同步。

只读试运行同步。 `atb report` 的只读试运行（`--dry-run`）同样列出映射问题，不产生任何副作用。

对应用例：SC-08（主）；无编号规格时的试运行见 SC-07（SPEC-05 分组）。

#### 正常流程

##### SC-08 试运行列出映射问题且不产生任何副作用

- 对应规格：SPEC-06、SPEC-06-1。
- 前置数据：已认领；用例文档只保留 SPEC-01。记下状态文件原文、来源分支哈希与提交数、工作区当前提交。
- 入口操作：先 `atb report <ID> --dry-run`，再 `atb report <ID> --summary 开发完成`。
- 预期：试运行非零退出并点名「规格 SPEC-02 在用例文档没有对应条目」；试运行后没有测试报告、状态文件原文不变、认领锁仍在、来源分支哈希与提交数不变、工作区当前提交不变。正式上报被拦下，两次输出里以「规格」「用例文档」「README」开头的问题行逐行相同。
- 观测位置：命令输出、test-report.md、状态文件原文、认领锁、`git rev-parse dev`、来源分支提交列表、工作区 HEAD。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testDryRunListsMappingProblemsWithoutSideEffects"}
```

### SPEC-06-1 试运行只读。

试运行只读。 前置：带工作区的条目，工作区里的用例文档有未提交改动。操作：执行 `atb report --dry-run`。结果：按工作区当前的两份文档核对（试运行不提交，所以没有提交版本可读），问题行与随后正式上报被拦下时列出的完全相同；有映射问题时非零退出；不写报告、不改状态、不动认领锁，来源分支与条目分支都不新增提交。README 无编号规格时试运行退出码为 0，同样注明未做规格映射核对。

对应用例：SC-08（见 SPEC-06 分组）、SC-07（见 SPEC-05 分组）。

#### 异常流程

##### SC-07、SC-08 试运行的只读核对

映射有问题时的试运行见 SPEC-06 分组的 SC-08；README 无编号规格时试运行退出码 0 并注明未核对，见 SPEC-05 分组的 SC-07。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testDryRunListsMappingProblemsWithoutSideEffects"}
```

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testUnnumberedReadmeSkipsMappingWithNotice"}
```

### SPEC-07 指引同步。

指引同步。 AI 开发指引（`litenvi-dev` 技能）和 `lite-ai-agent` 的上报说明里写明：开发上报会核对规格映射，不通过会列出编号，补齐后重新上报；开发阶段新增或修改了 README 规格的，同样要有用例对应。

对应用例：SC-09（主）。

#### 正常流程

##### SC-09 开发指引说明上报会核对规格映射

- 对应规格：SPEC-07、SPEC-07-1。
- 前置数据：已计划条目，项目已引入 litenvi-node。
- 入口操作：`atb batch create --json` 读主调度提示词；`atb batch next --by dev-guidance --json` 读返回的 workerSpec 文件；读取 `skills/litenvi-dev/SKILL.md`。
- 预期：三处文字都含「上报…规格映射」「补齐…重新上报」，以及「新增或修改 README 规格」要有用例对应的说法。
- 观测位置：命令 JSON 输出里的 prompt、workerSpec 指向的文件内容、技能文件内容。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testDevGuidanceDescribesReportMappingCheck"}
```

### SPEC-07-1 下发给开发执行者的三处文字一致。

下发给开发执行者的三处文字一致。 前置：项目已引入 litenvi-node。操作：执行 `atb batch create --json`、`atb batch next --json`，并读取 `skills/litenvi-dev/SKILL.md`。结果：主调度提示词、`batch next` 返回的开发执行规范、`litenvi-dev` 技能三处文字都写明上报核对规格映射、不通过列出编号、补齐后重新上报，以及开发阶段新增或修改 README 规格同样要有用例对应。

对应用例：SC-09（见 SPEC-07 分组）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs","method":"testDevGuidanceDescribesReportMappingCheck"}
```
