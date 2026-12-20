# 测试用例 — REQ-20261125-004 AI 开发阶段新增的用例要回写登记到 test-cases.md，运行按钮不漏用例

## 用例统计

本单共 **19 个可执行黑盒行为用例**，全部在同一份测试文件 `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` 里。其中 17 个是之前两轮分析登记的，2 个（SC-18、SC-19）是 2026-11-27 交回分析后再次分析时补充的。

2026-11-28 批次 RFB-20261128-110 重新核验：19 例中既有 17 例通过；本轮仅 SC-18、SC-19 为待实现红灯，均在完善回执把「已实现用例」误纳入核验时触发断言失败。仓库 lint 为 0 错误、0 警告。

| 规格 | 用例 | 数量 |
| --- | --- | --- |
| SPEC-01 开发阶段新增的用例必须登记 | SC-10、SC-11 | 2 |
| SPEC-02 登记后的页签呈现与运行 | 无新增红灯用例（由 REQ-20261107-001 的既有用例覆盖） | 0 |
| SPEC-03 上报时检查用例登记 | SC-01、SC-02、SC-03、SC-04、SC-06、SC-16 | 6 |
| SPEC-04 无法判断时不拦截 | SC-05 | 1 |
| SPEC-05 再次进入分析阶段时已有的登记不再要求红灯 | SC-07、SC-08、SC-09、SC-17、SC-18、SC-19 | 6 |
| SPEC-06 存量条目的只读排查 | SC-12、SC-13、SC-14、SC-15 | 4 |

**入口与装配**。测试文件在 bin 分区：每个用例都经模拟 Agent（`scripts/tests/lib/mock-agent.mjs` 的 `i_createMockAgent`）用虚拟子进程执行真实的 `scripts/atb.mjs`，也就是 `package.json` 的 `bin` 声明入口。内存 Git 的装配与观测用 `scripts/tests/lib/atb-git-proxy.mjs` 的 `i_gitFace`。没有页面用例，不涉及界面启动与首页导航。

环境边界这样控制：条目、账本、Git 都在内存卷里；认领、创建批次、领取、上报、回执、完善回执都是真实命令，开发开始基线由真实的认领命令留存。外部 Node 测试运行器的输出和 ESLint 命令在命令边界承接——运行器按用例名给出样本结果（期望退出码为 1 的用例报断言失败，其余通过），ESLint 用仓库的真实配置和官方 Linter 检查文件。项目清单与 lint 配置原样取自仓库，不另造规则。没有替换任何自研业务函数，也没有预置业务步骤的结果。

（2026-11-28 开发轮合并 dev 后补充：dev 上 REQ-20261127-002 引入的收口合回验证在合回前运行「npm run lint」并重跑条目已登记的用例。装配相应补了两处环境承接，不改变任何用例的输入与断言：npm 命令在命令边界承接——`npm run lint` 在样例项目照常通过，其余 npm 调用一律失败；运行器对两个消费方分别回答——完善回执的红灯核验（异步调用）沿用原红灯口径，收口合回验证（带超时的同步调用）重跑已登记用例时按开发完成阶段的口径回答绿灯。用例的业务断言与预期没有放宽。）

运行命令：`node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs scripts/tests/config/litenvi-dev.test.mjs`（SC-11 自 2026-12-01 起在后一个文件，属 config 分区）。静态检查：`node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`。复用项目已有的 litenvi-node 0.1.0，没有新增依赖。

**用例影响**。本轮在下列已有用例中补齐真实入口和输入条件，保留原有验收标准。其余条目的用例影响见下一张表。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格 | 修订动作及原因 |
| --- | --- | --- | --- |
| SC-01 开发新增用例未登记时上报被拦下，补登记后重新上报成功 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testUnregisteredCaseBlocksReportUntilRegistered` | SPEC-03 | 除看板目录外，在实际写报告的工作区也核对拦截之前和之后均无报告。 |
| SC-02 只登记一部分时仍被拦下且只列出未登记的用例 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testPartiallyRegisteredCasesStillBlock` | SPEC-03 | 给乙写一个指向不存在方法的引用，验证错误引用不能当作已登记。 |
| SC-03 开发期间新建的测试文件里有未登记用例也被拦下 | 同上 · `testNewTestFileCaseMustBeRegistered` | SPEC-03 | 同时增加其他条目的专属文件，验证未登记清单仍只包含本条目范围内的文件。 |
| SC-06 批量开发的上报与回执都检查用例登记 | 同上 · `testBatchReportAndReceiptCheckRegistration` | SPEC-03 | 保留串联流程，另加 SC-16 从已成功上报的状态直接验证回执拦截，使上报入口的红灯不会掩盖回执入口。 |
| SC-07 再次分析时领取前已登记的用例不再要求红灯 | 同上 · `testRerefineExemptsExistingRegistration` | SPEC-05 | 以实际领取结果的工作区路径和条目目录新增用例、补登记。先前写在看板根目录，回执只会报文档未修改。 |
| SC-08 再次分析只修订文档时没有新增用例也能完成 | 同上 · `testRerefineWithoutNewRedCaseCompletes` | SPEC-05 | 以实际领取返回的条目目录修改 README，使回执走到红灯核验。 |
| SC-12 试运行列出未登记用例且不产生上报副作用、SC-14 全部已登记时试运行通过且不上报、SC-15 未引入 litenvi-node 的项目试运行提示不检查 | 同上 · `testDryRunListsUnregisteredCasesWithoutReporting`、`testDryRunPassesWhenAllCasesRegistered`、`testDryRunSkipsProjectsWithoutLitenvi` | SPEC-06 | 保留看板目录检查，并到工作区核对没有写报告。 |

**交回分析后的再次分析（2026-11-27）改动了下表四个用例**。SC-08 是开发交回的那一例；SC-07 只增加断言，没有放宽任何预期；SC-18 和 SC-19 是新增的红灯用例。四例的结论和依据见后文「再次分析结论」。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-08 再次分析只修订文档时没有新增用例也能完成 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testRerefineWithoutNewRedCaseCompletes` | SPEC-05，规格不变 | 输入和预期都不变；「不跑 lint」的观测口径收窄为只数「用 node 启动 ESLint 命令行入口」的调用 | 修改一条断言。原口径是「任一参数包含 eslint」，把世界装配建立基线提交的 `git add … eslint.config.mjs` 误计为 1 次 lint，正确的实现也无法通过 | `node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` |
| SC-07 再次分析时领取前已登记的用例不再要求红灯 | 同上 · `testRerefineExemptsExistingRegistration` | SPEC-05，规格不变 | 新增一组预期：本轮新登记所在的测试文件恰好被 lint 1 次 | 只增加断言，作为 SC-08 新口径的对照——证明这个口径能认出真实的 lint 调用，SC-08 数出的 0 不是空数 | 同上 |
| SC-18 批次终止时尚未被领取的条目再次领取以领取时的文档为准 | 同上 · `testSkippedPriorRunKeepsExistingRegistration` | SPEC-05 续接规则，补充「出局记录不算一次领取」 | 新增场景：条目作为剩余项出局后再次领取，领取前已登记的用例不计为本轮新增 | 新增红灯用例。实测当前实现把出局记录当成未完成的一轮，回执被拒 | 同上 |
| SC-19 在途运行被终止后条目又出局时再次领取仍核验上一轮未核验的登记 | 同上 · `testAbortedRunBeforeSkipStillVerifiesUnreviewedCases` | SPEC-05 续接规则已有文字「那一轮没完成，就沿用那一轮领取时的情况」，规格不变 | 新增场景：条目先有一轮被人工终止的在途运行（执行者已登记新红灯、还没核验），之后又作为剩余项出局；再次领取后上一轮登记的红灯仍要真实执行 | 新增红灯用例。design.md 第 2 节提醒的改法（最新一条是出局记录就读当前文档）会让这批未核验的登记被放过，之前没有用例守住；实测当前实现回执同样被拒 | 同上 |

上面两张表里的用例统一按表中列出的 Node 命令执行，范围包含新旧用例的同一测试文件。下表所列外部条目用例的预期和入口均沿用原规格。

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

**第二轮分析的执行记录（2026-11-26）**：执行上述单条目命令，17 例均因预期的业务断言失败（`ERR_ASSERTION`），0 跳过、0 取消，退出码 1。`npm run lint` 退出码 0。SC-07、SC-08、SC-17 已进入红灯核验，具体差异是领取前登记的「已实现用例」仍被当作本轮红灯要求。

另运行表中的六份关联用例文件，64 例通过、1 例失败。手动收口 SC-AGENT-05 单独复跑也仍失败，提示「条目已合回，请使用重试清理入口」。该用例夹具未声明 litenvi-node，按 SPEC-03 属于原有上报路径。其余关联用例包括三段式文档兼容、真实引用卡片、单例运行和运行全部，均通过。

**本单开发轮的实际运行记录（2026-11-27，开发执行者记录）**：本单 17 例中 16 例通过；SC-08 见下文「再次分析结论」，属用例断言口径问题，交回分析修订。关联用例在本工作区实测：REQ-20261124-002 的 31 例、BUG-20261125-001 的 12 例全部通过（SPEC-05 红灯口径与收口行为无回归）；改动文件的 ESLint 静态检查 0 错误 0 警告。四份经 lite 看板装配的用例文件（test-changes-bug-20261124-001、req-detail-testcase、report-closeout、litenvi-test-scope-req-20261031-001）在本环境全部因「看板 CLI 装配失败（atb serve 退出码 1）」无法启动，未执行到用例断言；把同一批文件放到本单改动前的基线提交上运行，失败形态完全相同（逐文件例数一致），确认是本机环境装配问题，与本单改动无关。

**再次分析结论（2026-11-27，开发交回分析后）**。开发交回的原因是：功能实现后 SC-08 仍失败，报「没有本轮新增登记时不得对已登记文件跑 lint 1 !== 0」。这次分析核实下来的结论是**用例的断言口径写错，实现没有错**，另外发现一处续接规则的实现缺陷，补了一个红灯用例。

- **SC-08 是怎么核实的**：把这个场景里经过子进程的全部调用逐条打印出来看。一共 21 条，其中参数含「eslint」的只有 1 条，是世界装配自己建立基线提交时的 `git add -- … eslint.config.mjs …`，不是 lint。`refine done` 执行期间没有以 node 启动 ESLint 的调用，也没有执行测试。原断言用「任一参数包含 eslint」来找 lint 调用，把这条 git 命令误算成 1 次 lint，所以不管实现对不对都会失败。
- **SC-08 怎么改的**：断言改为只统计「用 node 启动 ESLint 命令行入口（`eslint/bin/eslint.js`）」的调用。为了证明这个口径不是数什么都是 0，SC-07 补了一组对照：有本轮新登记时，账本里应恰好有 1 次 lint 调用，且范围包含新登记所在的测试文件。修订后 SC-08 转为绿灯，SC-07 仍是绿灯。
- **新发现，SC-18（红灯）**：续接规则要把「上一轮没完成」的领取时情况沿用过来，现在的实现是看运行账本里该条目最新的一条运行，只要没完成就沿用，没有记录就按「领取时没有任何登记」处理。问题在于，条目在批次终止时还没被任何执行者领取就出局，也会留下一条「没完成」的记录。这种出局记录不是一次领取，期间没人改过用例文档，却被当成了上一轮，结果领取前已经登记的用例（开发过的条目里它们是绿灯）全被算成本轮新增，回执又被卡住——正是 SPEC-05 要解决的问题。本单在看板里就带着四条这样的出局记录。SC-18 固定了正确行为：出局后再领取，以这次领取时的文档为准。修订方向写在 design.md 第 2 节。
- **再次领取后补充，SC-19（红灯）**：续接规则还有一处没有用例守住。SC-17 验证「上一轮被释放后直接重领」，SC-18 验证「从未被领取、只有出局记录」。两者之间还有一种情况：条目先有一轮在途运行被人工终止——执行者已经登记了新的红灯用例，还没核验——之后又作为剩余项出局过一次。按规则应当沿用被终止那一轮领取时的登记，上一轮写的红灯仍要核验。现在的实现同样把出局记录当成上一轮，回执被拒（提示「已实现用例」为绿灯）。这一例还守着 design.md 第 2 节的一个提醒：不要改成「最新一条是出局记录就读当前文档」。那样改能让 SC-18 转绿，却会让这一例里上一轮登记的红灯永远不被核验——按代码推演，回执会直接通过、一次测试都不执行，本例「红灯用例应真实执行一次」的断言会失败。这条推演没有实际改代码验证（分析不改业务源码）。

**本次再次分析的运行记录（2026-11-27，分析执行者记录）**：补 SC-18 之后是 18 例、17 例通过、SC-18 失败。再次领取补 SC-19 之后重跑 `node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`：共 19 例，17 例通过，SC-18、SC-19 因预期行为未实现而失败（两例的 `refine done` 都被拒，提示「用例「已实现用例」为绿灯」），0 跳过、0 取消，退出码 1。SC-19 单独连续运行 6 次，结果相同，前置断言都通过（在途运行确实被标为人工终止、出局记录确实晚于它）。测试文件的 ESLint 静态检查 0 错误 0 警告。

**回执核验的待决事项（已人工裁定）**：本单是实现做完之后交回分析的，工作区里已经有实现，17 个原有登记用例都是绿灯。看板当前运行的代码（dev 分支）还没有本单的 SPEC-05，它的 `refine done` 核验仍要求每个登记用例红灯。2026-11-27 实测两次都被拒，运行与条目状态没有变化：

- 常规回执：「用例「SC-10 开发指引要求新增用例登记到用例文档」为绿灯；分析只登记新行为红灯，护栏用例不登记」。核验是在工作区里做的，工作区里有实现，所以是绿灯。
- 带「没有红灯用例」声明：「--no-red-tests 声明与已有 code-ref-js 引用冲突：请去掉声明按常规核验」。

也就是说，让这种场景能通过核验的正是本单的 SPEC-05，而它还停放在工作区里没合回 dev，本单的回执因此走不通，怎样让本单回到已计划要由人决定。

**人工裁定（2026-11-27，看板「待人工确认」第 1 轮）**：

- 问题 1「本单怎样回到已计划」：选 **A**——人工在看板上把本单移入计划，并结束这次分析运行；修订留在工作区，开发在同一工作区续做时一起收口。
- 问题 2「续接规则补充出局记录不算一次领取，是否符合预期」：答复**符合预期**。批次终止时，尚未被领取的条目即使有出局记录，也不计为一次领取；下次实际领取时，以当时的条目文档为准。

裁定之后，上一轮执行者已按 A 结束运行。但条目当时仍是已接受状态，后来新建的一批完善任务（RFB-20261127-107）又把它派了出来，于是有了「再次领取」这一轮。这一轮没有重复提问，做了两件事：补上 SC-19；把裁定结果记在这份文档里——看板的确认记录只留在本机、不随仓库走，开发读不到。本轮再次实测 `refine done`，仍被拒，提示相同（「SC-10 …」为绿灯），运行与条目状态没有变化，所以按裁定 A 结束分析运行。

**还要人工做的一件事**：在看板上把本单移入计划。移入之前本单会被反复派出，原因有两个：新建一批完善任务时，它因为「已接受且未完善」会再进队列（这一种已经实际发生）；`fail` 回执还会把带工作区的条目标成「可重新领取」，同一批任务里它排到队尾，轮到时又会被派一次（这一种是按看板当前代码核对的结果，还没有实际轮到过）。工作区里的修订（SC-07、SC-08、SC-18、SC-19 与文档）按规则不做分析提交，开发在同一工作区续做时随收口一起合回。

**覆盖范围说明**。续接规则里，SC-17 验证释放后直接重领，SC-18 验证只有出局记录时以领取时的文档为准，SC-19 验证在途运行被终止后又出局时仍沿用被终止那一轮的领取时登记。「挂起后人工确认并继续」和看板上的「重新执行」这两种续接还没有单独覆盖：它们需要看板页面的人工操作，没有命令行入口，本轮也没有验证它们当前的结果。这两种情况在运行账本里的形态（被中断的运行带着领取时记下的登记清单）和 SC-19 里被终止的那一轮相同，但这只是按代码做的判断，没有实测。下面的场景当前没有新增登记。

- SPEC-03 中匿名回调的错误提示尚未覆盖。错误引用和其他条目专属文件分别在 SC-02、SC-03 核对。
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
{"path":"scripts/tests/config/litenvi-dev.test.mjs","method":"testPackedDevSkillRequiresRegistration"}
```

（2026-12-01 调整，经 REQ-20261130-004 实施：这条用例只是读取 `skills/litenvi-dev/SKILL.md` 的原文并断言文字要求，不执行任何 atb 命令，却一直放在要求调用命令入口的 bin 分区，被 lint 规则 `atb/no-undeclared-entry-in-test` 报「没有调用命令入口」。技能文件是交付给 Agent 阅读的配置，所以把用例整条搬到 config 分区的约定守护文件 `scripts/tests/config/litenvi-dev.test.mjs`。用例名、三条断言、单号都没变；上面的「操作」一句是分析时写的 `atb pack`，实际用例一直是直接读仓库里的技能文件。）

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

对应 SPEC-03 的异常（部分登记）。前置同 SC-04。操作：新增两个用例，给甲写正确引用，给乙写一个找不到方法的引用，再执行 `atb report`。预期：非零退出；反馈含「开发新增用例乙」，不含「开发新增用例甲」；没有写测试报告。当前红灯：上报没有被拦下。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testPartiallyRegisteredCasesStillBlock"}
```

##### SC-03 开发期间新建的测试文件里有未登记用例也被拦下

对应 SPEC-03 的异常（新建文件）。前置同 SC-04。操作：新建一个没有被引用、文件名不带条目编号的测试文件 `extra.test.mjs`，写入一个用例，不登记，同时写入带另一条目编号的专属测试文件，再执行 `atb report`。预期：非零退出；反馈列出文件和用例名「新文件用例」，专属测试文件不出现在清单中，并带有「不属于本单」的提醒；条目没有被标记为已上报。当前红灯：上报没有被拦下。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testNewTestFileCaseMustBeRegistered"}
```

##### SC-06 批量开发的上报与回执都检查用例登记

对应 SPEC-03 的批量入口。前置：一个已计划的条目。操作：`atb batch create`、`atb batch next`、`atb claim`（确认基线已留存）；新增一个未登记用例后 `atb report --run`；补登记后重新 `atb report --run`；再新增一个未登记用例后 `atb run receipt --result reported`；补登记后再交回执。

预期：批量上报在未登记时非零退出、不写报告；补登记后上报成功；回执在未登记时非零退出，运行账本的 `phase` 不是 `reported`，也没有 `autoCommit`；补登记后回执成功，`phase` 为 `reported`。当前红灯：批量上报没有被拦下。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testBatchReportAndReceiptCheckRegistration"}
```

##### SC-16 上报之后新增未登记用例时回执被拦下

对应 SPEC-03 的自动提交前检查。先在无新增用例的工作区成功完成批量上报，记录已经保存的报告、运行阶段和 Git 提交数。随后新增「开发新增用例乙」，暂不登记，交原运行的回执。预期回执指出该用例并拒绝，报告、运行阶段和 Git 提交数与提交回执前相同。补登记后再用同一运行交回执，运行记为 reported。开发前预期红灯为首次回执未拦截。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testReceiptBlocksCasesAddedAfterReport"}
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

预期：退出码 0。Node 测试运行器只被调用一次，执行范围包含本轮新增的「再次分析新增用例」，不包含领取前已登记的「已实现用例」。本轮新登记所在的测试文件恰好被 lint 1 次。运行账本记为 done；条目转为 planned。第二轮分析时的红灯：回执被拒，原因是「已实现用例」为绿灯。

（2026-11-27 再次分析：补充了「恰好被 lint 1 次」这组断言，作为 SC-08 新口径的对照。）

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testRerefineExemptsExistingRegistration"}
```

##### SC-08 再次分析只修订文档时没有新增用例也能完成

对应 SPEC-05。前置同 SC-07。操作：领取后只给 README 追加一段说明，`atb refine done`，不带「没有红灯用例」的声明。预期：退出码 0；没有任何 Node 测试运行器调用，也没有「用 node 启动 ESLint 命令行入口（`eslint/bin/eslint.js`）」的调用——世界装配自己建立基线提交时的 `git add … eslint.config.mjs` 不算 lint；运行账本记为 done；条目转为 planned。首轮分析时的红灯：回执被拒，原因是「已实现用例」为绿灯。

**开发阶段发现与再次分析的处理（2026-11-27）**：实现后本例在「不跑 lint」这条断言上失败（数出 1 次）。再次分析确认是用例断言口径写错，不是实现问题，已按上文「再次分析结论」修订断言；输入和预期没有放宽。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testRerefineWithoutNewRedCaseCompletes"}
```

##### SC-09 完善指引说明领取前已有登记不再要求红灯

对应 SPEC-05 的指引同步。前置：一个已接受的条目。操作：`atb refine create`、`atb refine next`，读取主调度提示词和领取指令；`atb pack` 后读取打包产物里的 litenvi-refine 技能说明。预期：三处文字都说明「领取时已有的引用块不再要求红灯」，并保留「护栏用例不登记」和 `code-ref-js`。当前红灯：主调度提示词里没有新口径。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testRefineGuidanceDescribesExistingRegistrationRule"}
```

#### 异常流程

本规格中保持不变的行为（本轮新登记为绿灯仍拒、已有引用块解析失败仍拒、声明与引用块冲突仍拒）由 REQ-20261124-002 的既有用例保护。

##### SC-17 释放后重领仍执行上一轮尚未核验的登记

对应 SPEC-05 的续接规则。条目在首次领取前已有一个绿灯引用。首次领取后登记一个新红灯，然后释放运行。再次领取同一条目后补写说明并交回执。预期复用原工作区，既有绿灯不阻止回执，上一轮写入的新红灯在回执中实际执行，执行范围排除既有绿灯。首轮分析时的预期红灯是回执仍错误地把既有绿灯纳入核验。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testReleasedRefineStillVerifiesUnreviewedCases"}
```

##### SC-18 批次终止时尚未被领取的条目再次领取以领取时的文档为准

对应 SPEC-05 的续接规则（2026-11-27 再次分析补充：出局记录不算一次领取）。前置：条目处于已接受状态，用例文档里已经有「已实现用例」的引用块，测试文件已入库；开启了完善后自动转入计划。操作：`atb refine create` 后不领取，直接 `atb refine abort`（条目作为剩余项出局，没有任何执行者领取过）；再 `atb refine create`、`atb refine next`；在测试文件里追加一个红灯用例并登记；`atb refine done`。

预期：退出码 0。Node 测试运行器只被调用一次，执行范围包含本轮新增的「再次分析新增用例」，不包含领取前已登记的「已实现用例」。运行账本记为 done；条目转为 planned。当前红灯：回执被拒，原因是「已实现用例」为绿灯——出局记录被当成了没完成的一轮，领取时的登记情况被当成空。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testSkippedPriorRunKeepsExistingRegistration"}
```

##### SC-19 在途运行被终止后条目又出局时再次领取仍核验上一轮未核验的登记

对应 SPEC-05 的续接规则（2026-11-27 再次领取时补充，规则文字人工已确认符合预期）。前置：条目处于已接受状态，用例文档里已经有「已实现用例」的引用块，测试文件已入库；开启了完善后自动转入计划。

操作分三段。第一段：`refine create`、`refine next` 领取后，在测试文件里追加红灯用例「再次分析新增用例」并登记，但不交回执，直接 `refine abort` 终止这一批——在途运行被人工终止。第二段：再 `refine create`，不领取，直接 `refine abort`——条目作为剩余项出局，留下一条出局记录。第三段：第三次 `refine create`、`refine next`，只给 README 补一段说明，`refine done`。

预期：退出码 0。Node 测试运行器只被调用一次，执行范围包含上一轮登记的「再次分析新增用例」，不包含首次领取前就有的「已实现用例」。运行账本记为 done；条目转为 planned。当前红灯：回执被拒，原因是「已实现用例」为绿灯——出局记录盖过了真正被领取过的那一轮。

和 SC-18 的分工：SC-18 守的是「从未被领取过，不把旧登记错算成本轮新增」；SC-19 守的是「被领取过且没完成，上一轮写的登记仍要核验」。两例一起，才能既放开前者、又不放过后者。

```code-ref-js
{"path":"scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs","method":"testAbortedRunBeforeSkipStillVerifiesUnreviewedCases"}
```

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
