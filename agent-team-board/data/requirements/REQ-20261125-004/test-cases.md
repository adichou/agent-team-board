# 测试用例 — REQ-20261125-004 AI 开发阶段新增的用例要回写登记到 test-cases.md，运行按钮不漏用例

## 用例统计

本单共 **15 个可执行黑盒行为用例**，全部是本单新行为的红灯用例，占位用例 0。开发前实际运行：15 例全部因断言失败而红（`ERR_ASSERTION`），0 取消、0 跳过；静态检查 0 错误 0 警告。全部在同一份测试文件 `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` 里。

| 规格 | 用例 | 数量 |
| --- | --- | --- |
| SPEC-01 开发阶段新增的用例必须登记 | SC-10、SC-11 | 2 |
| SPEC-02 登记后的页签呈现与运行 | 无新增红灯用例（由 REQ-20261107-001 的既有用例覆盖） | 0 |
| SPEC-03 上报时检查用例登记 | SC-01、SC-02、SC-03、SC-04、SC-06 | 5 |
| SPEC-04 无法判断时不拦截 | SC-05 | 1 |
| SPEC-05 再次进入分析阶段时已有的登记不再要求红灯 | SC-07、SC-08、SC-09 | 3 |
| SPEC-06 存量条目的只读排查 | SC-12、SC-13、SC-14、SC-15 | 4 |

**入口与装配**。测试文件在 bin 分区：每个用例都经模拟 Agent（`scripts/tests/lib/mock-agent.mjs` 的 `i_createMockAgent`）用虚拟子进程执行真实的 `scripts/atb.mjs`，也就是 `package.json` 的 `bin` 声明入口。内存 Git 的装配与观测用 `scripts/tests/lib/atb-git-proxy.mjs` 的 `i_gitFace`。没有页面用例，不涉及界面启动与首页导航。

环境边界这样控制：条目、账本、Git 都在内存卷里；认领、创建批次、领取、上报、回执、完善回执都是真实命令，开发开始基线由真实的认领命令留存。外部 Node 测试运行器的输出和 ESLint 命令在命令边界承接——运行器按用例名给出样本结果（期望退出码为 1 的用例报断言失败，其余通过），ESLint 用仓库的真实配置和官方 Linter 检查文件。项目清单与 lint 配置原样取自仓库，不另造规则。没有替换任何自研业务函数，也没有预置业务步骤的结果。

运行命令：`node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`。静态检查：`node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`。复用项目已有的 litenvi-node 0.1.0，没有新增依赖。

**用例影响**。已阅读下面这些既有用例的输入与断言，逐一核对本单规格是否会改变它们的预期。结论是都不需要修订，本轮没有修改任何既有用例。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261124-002 SC-15 有效红灯实际执行后完成 | `scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` · `testValidRedExecutes` | SPEC-05 | 引用块是在领取之后才写进文档的，属于本轮新登记，仍要过红灯核验 | 保留，口径不变 | `node --test scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` |
| REQ-20261124-002 SC-10 绿灯用例拒绝并定位名称、SC-18 红绿混合必须拒绝 | 同上文件 · `testGreenRejected`、`testMixedRejected` | SPEC-05 | 同样是领取后写入的引用块，绿灯仍被拒 | 保留 | 同上 |
| REQ-20261124-002 SC-14 无红灯声明与引用冲突拒绝 | 同上文件 · `testDeclarationConflict` | SPEC-05 | 声明与引用块不能共存的行为不变 | 保留 | 同上 |
| REQ-20261124-002 SC-17 主调度提示词同步机器核验合同、SC-24 打包技能同步核验合同 | 同上文件 · `testPromptContract`、`testPackedSkillContract` | SPEC-05 指引同步 | 文字会调整，但断言的是 `code-ref-js`、`--no-red-tests`、「护栏……不登记」、`skills` `commands` `hooks` 这些关键词 | 保留；开发调整措辞时必须保住这些关键词 | 同上 |
| BUG-20261125-001 SC-12 分析产出入库后开发收口不重复提交 | `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` · `testDevCloseoutDoesNotRecommitAnalysis` | SPEC-03 | 认领后没有新增用例，上报照常成功；输出多一行检查结果，断言只看退出码与提交数 | 保留 | `node --test scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` |
| REQ-20261031-001「开发不得删改用例或修改lint规则换取通过」 | `scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs` · `testDevelopmentPreservesCasesAndLint` | SPEC-01 | 断言开发执行规范里不出现「test-cases.md 补用例跑红」「先补用例跑红」 | 保留；它约束的是新规则文字的措辞，不是本单要改的断言 | `node --test scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs` |
| BUG-20260915-007 手动收口用例 | `scripts/tests/bin/agent/report-closeout.test.mjs` · `test_SC_AGENT_05_手动收口_3_组归因提交与幂等补交` | SPEC-03 | 项目清单没有声明 litenvi-node，不做登记检查 | 保留 | `node --test scripts/tests/bin/agent/report-closeout.test.mjs` |
| BUG-20261124-001 的六例（其中「开发增删用例计入净变化且删除不计总数」在开发后新增了一个未登记用例并上报） | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · `testAddedRemovedCases` 等 | SPEC-03 | 项目清单没有声明 litenvi-node，上报不受影响 | 保留 | `node --test scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` |
| REQ-20261107-001 页签渲染、单用例运行、运行全部 | `scripts/tests/ui/requirements/req-detail-testcase.test.mjs` · `testCasesTabRendersMarkdownAndRefCards`、`testSingleCaseRunStateMachineAndResultOwnership`、`testRunAllStateMachineAndPerCardResults` | SPEC-02 | 页签行为不变；这三例正是 SPEC-02 沿用的现有能力 | 保留 | `node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs` |

开发前为核对基线，实际运行了两份最相关的文件：REQ-20261124-002 的 31 例、BUG-20261125-001 的 12 例，全部通过。

**一处与本单无关的既有失败**：REQ-20261031-001 文件里的「三段式正文与界面演示检查兼容」（`testStructuredAnalysisDocumentCompatibility`）目前是红灯——它在引入了 litenvi 的项目里对没有登记任何用例的条目执行 `refine done` 并期望成功，而 REQ-20261124-002 之后这种回执会被拒绝。同文件其余 5 例通过。本单不改这条路径（一个引用块都没有时行为不变），没有修订它；开发时不要把它当成本单引入的回归。

**未覆盖与护栏**。下面这些行为在开发前就已经成立，或者属于规格的边界，按「只登记新行为红灯用例」的口径没有登记。第一项（续接规则）对 SPEC-05 是否完整很要紧，第二、三项是 SPEC-03 的边界，建议开发阶段为它们补上用例，并按本单的新规则登记。

- SPEC-05 的续接规则：挂起续跑、重新执行、释放或终止后再次领取，沿用上一轮领取时的情况，上一轮写的引用块仍要过红灯核验。现状是所有登记都要红灯，所以这种场景现在同样被拒，写不出红灯用例。实现 SPEC-05 时如果漏了续接规则，这一行为会被悄悄放过，没有用例会红。
- SPEC-03 里「文件名带别的条目编号的测试文件不计入」：现状上报本来就成功，属于护栏。
- SPEC-03 里「回调用例没有具名方法时提示先起名」「登记的引用块方法名写错时仍算未登记」：现状上报成功，属于护栏。
- SPEC-03 里批量回执在缺少基线时不拦截：与上报是同一个判定，没有单独立例。
- SPEC-05 中保持不变的行为（本轮新登记为绿灯仍拒、已有引用块解析失败仍拒、声明与引用块冲突仍拒）：由 REQ-20261124-002 的既有用例保护。
- SPEC-06 里条目不存在时的报错：现有的通用行为。
- SPEC-02 里 BUG-20261125-001 补登记后出现 12 张卡片、运行全部走到 12/12：需要人工在看板上核对。
- 规格边界之外、系统发现不了的情况：不在 `scripts/tests/` 下的测试、非 JavaScript 测试、标题由变量拼出的用例。

## 具体用例

### SPEC-01 开发阶段新增的用例必须登记（规则与指引）

#### SC-10 开发指引要求新增用例登记到用例文档

对应 SPEC-01。前置：一个已计划的条目，项目清单声明了 litenvi-node。操作：`atb batch create`、`atb batch next`，读取主调度提示词，以及领取结果指向的开发执行规范文件。预期：两处文字都要求开发新增用例登记到 `test-cases.md` 的 `code-ref-js` 引用块，并说明上报时会检查。独立观测：提示词取自真实的创建输出，执行规范取自领取返回的真实文件，不读实现源码。当前红灯：两处文字都没有登记要求。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testDevGuidanceRequiresRegisteringNewCases"}
```

#### SC-11 打包的开发技能要求新增用例登记

对应 SPEC-01。前置：真实插件树，空的输出目录。操作：`atb pack`，读取产物里的 litenvi-dev 技能说明。预期：分发技能要求开发新增用例登记到 `test-cases.md` 的 `code-ref-js` 引用块，并说明上报时会检查。当前红灯：分发技能里没有登记要求。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testPackedDevSkillRequiresRegistration"}
```

### SPEC-02 登记后的页签呈现与运行（沿用现有能力）

本规格没有新增红灯用例：页签的渲染、单用例运行和「运行全部」是 REQ-20261107-001 的现有能力，开发前就已经通过。既有覆盖见统计部分的「REQ-20261107-001 页签渲染、单用例运行、运行全部」一行。

### SPEC-03 上报时检查用例登记

#### 正常流程

##### SC-04 没有新增用例时上报照常成功并说明登记检查通过

对应 SPEC-03 的通过路径。前置：已分析入库的条目（测试文件已入库、用例文档已有登记）被认领，开发开始基线已留存。操作：只新增一个实现文件，不动测试，`atb report`。预期：退出码 0；输出含「用例登记检查通过」；测试报告写入，条目记录本次上报。当前红灯：上报成功，但输出里没有检查结果这一行。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testReportWithoutNewCasesPassesWithNotice"}
```

#### 异常流程

##### SC-01 开发新增用例未登记时上报被拦下，补登记后重新上报成功

对应 SPEC-03 的拦截与重试。前置：同 SC-04，另先确认基线记录已留存、条目没有测试报告、认领锁在。操作：在已登记的测试文件里追加一个用例但不登记，`atb report`；然后在 `test-cases.md` 补登记，用同一认领再次 `atb report`。

预期（首次）：非零退出；反馈列出用例名「开发新增用例」、文件 `sample.test.mjs`、回调方法名 `testDevAddedCase`，并说明登记到 `test-cases.md`、用 `code-ref-js`；不写测试报告；条目状态文件与上报前逐字相同；认领锁仍在；内存 Git 没有新提交。

预期（补登记后）：退出码 0；输出含「用例登记检查通过」；测试报告与上报记录写入；认领锁按原规则释放；测试文件进入本单的 test 组提交。

当前红灯：首次上报没有被拦下。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testUnregisteredCaseBlocksReportUntilRegistered"}
```

##### SC-02 只登记一部分时仍被拦下且只列出未登记的用例

对应 SPEC-03 的异常（部分登记）。前置同 SC-04。操作：新增两个用例，只在用例文档登记甲，`atb report`。预期：非零退出；反馈含「开发新增用例乙」，不含「开发新增用例甲」；没有写测试报告。当前红灯：上报没有被拦下。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testPartiallyRegisteredCasesStillBlock"}
```

##### SC-03 开发期间新建的测试文件里有未登记用例也被拦下

对应 SPEC-03 的异常（新建文件）。前置同 SC-04。操作：新建一个没有被引用、文件名不带条目编号的测试文件 `extra.test.mjs`，写入一个用例，不登记，`atb report`。预期：非零退出；反馈列出文件和用例名「新文件用例」，并带有「不属于本单」的提醒；条目没有被标记为已上报。当前红灯：上报没有被拦下。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testNewTestFileCaseMustBeRegistered"}
```

##### SC-06 批量开发的上报与回执都检查用例登记

对应 SPEC-03 的批量入口。前置：一个已计划的条目。操作：`atb batch create`、`atb batch next`、`atb claim`（确认基线已留存）；新增一个未登记用例后 `atb report --run`；补登记后重新 `atb report --run`；再新增一个未登记用例后 `atb run receipt --result reported`；补登记后再交回执。

预期：批量上报在未登记时非零退出、不写报告；补登记后上报成功；回执在未登记时非零退出，运行账本的 `phase` 不是 `reported`，也没有 `autoCommit`；补登记后回执成功，`phase` 为 `reported`。当前红灯：批量上报没有被拦下。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testBatchReportAndReceiptCheckRegistration"}
```

### SPEC-04 无法判断时不拦截，注明未校验

#### SC-05 缺少开发开始基线时不拦截并注明未校验

对应 SPEC-04。前置：一个历史条目，直接处于开发中，没有开发开始基线记录；测试文件里有一个没有登记的用例。操作：`atb report`。预期：退出码 0；输出含「未校验」和「基线」；不含「用例登记检查通过」；条目记录本次上报。当前红灯：输出里没有未校验的说明。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testMissingBaselineSkipsCheckWithNotice"}
```

### SPEC-05 条目再次进入分析阶段时，领取前已有的登记不再要求红灯

#### 正常流程

##### SC-07 再次分析时领取前已登记的用例不再要求红灯

对应 SPEC-05。前置：条目处于已接受状态（开发完成后回到分析阶段）；用例文档里已经有「已实现用例」的引用块，测试文件已入库；开启了完善后自动转入计划。操作：`atb refine create`、`atb refine next`；在测试文件里追加一个红灯用例并登记；`atb refine done`。

预期：退出码 0。Node 测试运行器只被调用一次，执行范围包含本轮新增的「再次分析新增用例」，不包含领取前已登记的「已实现用例」。运行账本记为 done；条目转为 planned。当前红灯：回执被拒，原因是「已实现用例」为绿灯。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testRerefineExemptsExistingRegistration"}
```

##### SC-08 再次分析只修订文档时没有新增用例也能完成

对应 SPEC-05。前置同 SC-07。操作：领取后只给 README 追加一段说明，`atb refine done`，不带「没有红灯用例」的声明。预期：退出码 0；没有任何 Node 测试运行器调用，也没有 ESLint 调用；运行账本记为 done；条目转为 planned。当前红灯：回执被拒，原因是「已实现用例」为绿灯。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testRerefineWithoutNewRedCaseCompletes"}
```

##### SC-09 完善指引说明领取前已有登记不再要求红灯

对应 SPEC-05 的指引同步。前置：一个已接受的条目。操作：`atb refine create`、`atb refine next`，读取主调度提示词和领取指令；`atb pack` 后读取打包产物里的 litenvi-refine 技能说明。预期：三处文字都说明「领取时已有的引用块不再要求红灯」，并保留「护栏用例不登记」和 `code-ref-js`。当前红灯：主调度提示词里没有新口径。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testRefineGuidanceDescribesExistingRegistrationRule"}
```

#### 异常流程

本规格中保持不变的行为（本轮新登记为绿灯仍拒、已有引用块解析失败仍拒、声明与引用块冲突仍拒）由 REQ-20261124-002 的既有用例保护；续接规则属于护栏，见统计部分。

### SPEC-06 存量条目的只读排查（`atb report <ID> --dry-run`）

#### 正常流程

##### SC-14 全部已登记时试运行通过且不上报

对应 SPEC-06 的通过路径。前置：条目已认领，开发开始基线已留存。操作：新增一个用例并登记，`atb report <ID> --dry-run`。预期：退出码 0；输出说明均已登记；不写测试报告；状态文件逐字不变；认领锁仍在。当前红灯：`--dry-run` 被忽略，命令实际执行了上报，输出没有试运行的说明。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testDryRunPassesWhenAllCasesRegistered"}
```

##### SC-15 未引入 litenvi-node 的项目试运行提示不检查

对应 SPEC-06 的适用范围。前置：项目清单没有声明 litenvi-node；条目已认领。操作：新增一个未登记用例，`atb report <ID> --dry-run`。预期：退出码 0；输出提到 litenvi-node；不写测试报告；状态文件逐字不变。当前红灯：`--dry-run` 被忽略，输出里没有提示。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testDryRunSkipsProjectsWithoutLitenvi"}
```

#### 异常流程

##### SC-12 试运行列出未登记用例且不产生上报副作用

对应 SPEC-06 在有未登记用例时的表现。前置：条目已认领，开发开始基线已留存。操作：新增一个未登记用例，`atb report <ID> --dry-run`。预期：非零退出；输出列出用例名、文件 `sample.test.mjs`、回调方法名 `testDevAddedCase`；不写测试报告；状态文件与试运行前逐字相同；认领锁仍在；内存 Git 没有新提交。当前红灯：`--dry-run` 被忽略，实际上报成功并产生了副作用。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testDryRunListsUnregisteredCasesWithoutReporting"}
```

##### SC-13 没有基线的存量条目试运行列出专属测试文件里的未登记用例

对应 SPEC-06 在没有基线时的表现。前置：一个已完成的历史条目，没有开发开始基线。文件名带条目编号的测试文件里有两个用例：「文字登记用例」有引用块，「存量未登记用例」只在文档里用文字写了文件和方法。操作：`atb report <ID> --dry-run`。

预期：非零退出；输出列出「存量未登记用例」和它的回调方法名 `testLegacyUnregisteredCase`，不把「文字登记用例」列为未登记；输出说明缺少基线、无法判断来源；状态文件逐字不变。当前红灯：条目已完成，命令只报「只有开发中的条目才能上报」，没有清单。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testDryRunWithoutBaselineListsItemTestCases"}
```
