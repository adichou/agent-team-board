# 测试用例 — BUG-20261125-001

## 用例统计

本条目共 **12 个可执行 Blackbox 用例**，同属 1 个测试文件。其中 6 个是分析阶段登记的新行为红灯用例（SC-01 至 SC-06），6 个是开发阶段按分析交接补齐的验收用例（SC-07 至 SC-12）。入口分区 bin/tasks，经 i_createMockAgent.run → node scripts/atb.mjs refine create/next/done 驱动真实逻辑；Git 为 lite 内存仓库，lint 真实执行仓库规则。占位用例 0。

用例影响：已阅读 refine-verification-req-20261124-002.test.mjs 的 testValidRedExecutes、testDeclarationAccepted 与异常核验用例；它们验证回执核验和状态，未断言禁止系统提交，预期保持。report-closeout.test.mjs 的手动收口归因仍按认领快照，不改变其断言。本单新增文件 refine-autocommit-bug-20261125-001.test.mjs，不修订上述既有用例。使用原有 mock-agent 与 atb-git-proxy 装配，不新增环境模拟能力。

| 预期行为 | 用例 | 数量 | 来源 |
| --- | --- | --- | --- |
| EXPECT-01 系统提交分析产出 | SC-01、SC-02、SC-08 | 3 | 分析 2、开发 1 |
| EXPECT-02 归属冲突保护 | SC-03、SC-09 | 2 | 分析 1、开发 1 |
| EXPECT-03 失败、重试与取消 | SC-04、SC-05、SC-06、SC-07、SC-10 | 5 | 分析 3、开发 2 |
| 护栏（重建判定与开发收口不重复收纳） | SC-11、SC-12 | 2 | 开发 2 |

**开发阶段补充的 6 例（SC-07 至 SC-12）**：分析交接写明并行 Git 锁、共享装配、分组部分成功后重试、提交超时这几类场景要由开发阶段补可执行验收。这 6 例在核心实现之后编写，没有独立的红灯阶段；为确认它们不是「怎么写都通过」，做了反向验证：临时关掉系统提交这一步，SC-07 至 SC-10、SC-12 如期变红；临时去掉重建判定里对分析提交的排除，SC-11 如期变红（条目被误判成 done）。恢复实现后全部通过。

这 6 例现在都是绿灯，所以不用 code-ref-js 引用块登记（完善回执的核验要求被引用的用例必须是红灯），改用普通文字写明文件和方法。

SC-01 至 SC-06 的描述保留了分析阶段的原文，其中「当前红灯」「当前…错误地成功」说的是实现前的现象；实现后这 6 例已全部转绿。

全例文件为 scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs，SC-01 至 SC-06 的具名方法见下方引用，SC-07 至 SC-12 的具名方法见各自条目。复用 litenvi-node 0.1.0，未新增依赖。样本 runner 的失败 TAP 是外部命令输入；真实 CLI 的引用核验、ESLint、Git 归因和文件状态不被替换。

命令：`node --test scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs`；静态检查：`npm run lint`。实现后实测：12/12 通过，约 0.6 秒；`npm run lint` 退出码 0。

未覆盖：真实多进程或多台机器的并行提交；依赖清单与锁文件改动的归属（本单不自动收纳这类改动，见 design.md 的边界说明）；提交超时后 Git 仓库的半成品状态；项目根不是 Git 仓库根的情况。未执行的场景不计通过，不声称完整覆盖。EXPECT-04 为红灯交接约定，由文档说明，不登记护栏用例。

## 具体用例

### EXPECT-01 系统提交分析产出

#### 正常流程

##### SC-01 新增红灯用例与文档入库

准备 dev 基线与已接受条目；领取后新增 sample.test.mjs 和条目用例文档，保留 unrelated.txt。执行 refine done，预期 doc/test 提交主题含单号，测试和文档路径均可从 Git log/HEAD 独立读取，工作区不再有该测试，无关文件仍未提交，最后自动计划。当前红灯：未产生 test 组提交。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs","method":"testNewAnalysisArtifactsCommitted"}
```

##### SC-02 修订已跟踪用例入库

准备领取时已跟踪且干净的 sample.test.mjs，领取后追加分析内容；从完善 CLI 回执。预期测试修订进入本单 test 提交，工作区状态为空；现状仍为 M，产生有效断言失败。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs","method":"testExistingAnalysisTestCommitted"}
```

##### SC-08 登记用例引用的夹具随测试组入库

领取后新增一个夹具文件，并让登记用例相对导入它；另保留未被引用的 unrelated.txt。执行 refine done。预期 test 组只有一份提交，同时包含登记用例和夹具，夹具不再滞留工作区；未被引用的文件不入库。

文件：`scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` · 方法：`testAnalysisFixtureCommitted`

### EXPECT-02 归属冲突保护

#### 异常流程

##### SC-03 领取前脏文件不能混交

用例文件先跟踪，再追加其他单内容，随后领取并追加本单内容。执行 done 应失败，反馈归属冲突，保留文件原内容、accepted 状态和未完成运行，不产生混合提交。当前 done 错误地成功，退出码断言红灯。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs","method":"testDirtyAnalysisTestBlocked"}
```

##### SC-09 并行完善回执各自入库且互不混入

两个已接受条目在同一批次并行领取，各自写入登记用例和文档。回执一的 Git 提交停在一个闸门上（此时它持有提交锁），回执二随后到达并走完核验。预期：闸门放行前，回执二不进入系统提交；放行后两个回执都成功，各自提交里只有自己条目的文档和用例，无关文件不被任何一方提交。

文件：`scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` · 方法：`testParallelRefineCommitsSerialized`

### EXPECT-03 失败、重试与取消

#### 正常流程

##### SC-05 故障解除后使用原 RUN-ID 重试

首次只在 Git commit 边界拒绝提交，随后撤销故障并用原 RUN-ID 再次 done。预期首次失败，重试成功，测试提交一次且最终 planned；当前首次错误返回成功，断言红灯。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs","method":"testAnalysisCommitRetry"}
```

##### SC-07 分组提交部分成功后原运行重试不重复入库

首次只拒绝 test 组提交，doc 组照常成功。预期：首次回执返回失败并指明是 test 组，doc 组的提交保留，运行不记完成，测试文件仍在工作区；故障解除后用原 RUN-ID 重试成功，doc 组和 test 组各恰好一份提交，条目转为 planned。

文件：`scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` · 方法：`testPartialGroupCommitRetry`

#### 异常流程

##### SC-04 Git 提交被拒绝

Git commit 环境返回 fixture commit denied，其余核验正常。预期 CLI 失败并显示提交问题，文档与测试保留，条目 accepted、运行非 done；当前依然成功，断言红灯。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs","method":"testAnalysisCommitFailureBlocked"}
```

##### SC-06 在途取消后迟到结果不能完成

Git commit 等待可控闸门。先观测真实进入提交且运行未 done，再执行 refine release，释放迟到失败回包。预期条目仍 accepted、运行非 done；当前压根未进入提交便结束，didStart 明确期望 true 的断言失败。无固定睡眠，不把挂起算作红灯。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs","method":"testCancelledAnalysisCommit"}
```

##### SC-10 系统提交超时不得记完成

Git commit 永不返回；git 子进程的超时回调由用例通过受控的子进程超时钟显式触发，不依赖真实等待。预期：系统提交的 git 子进程登记了超时保护；触发后回执返回失败并说明提交被终止，条目保持 accepted，运行不记 done。

文件：`scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` · 方法：`testAnalysisCommitTimeout`

### 护栏用例（开发阶段补充）

#### SC-11 仅有分析提交的条目重建后不得被判为已完成

条目经过一轮完善后，Git 历史里只有「doc: AI 分析文档」和「test: AI 分析用例」两种提交。清空 runtime 条目状态后执行 atb rebuild，模拟新机器重建看板。预期条目重建为 submitted，而不是 done：分析提交只证明分析产出已交接，不证明业务已实现。

文件：`scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` · 方法：`testRebuildIgnoresAnalysisCommits`

#### SC-12 分析产出入库后开发收口不重复提交

完善回执把分析用例提交入库后，认领该条目并直接上报（代表开发只改实现、不动验收用例）。预期包含该用例文件的提交仍然只有分析阶段那一份，开发收口不重复提交。

文件：`scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` · 方法：`testDevCloseoutDoesNotRecommitAnalysis`
