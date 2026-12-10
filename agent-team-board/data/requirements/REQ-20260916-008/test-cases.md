# 测试用例 — REQ-20260916-008 规格映射检查增加「没有专用用例」判定：规格条目只有复用引用、没有用例说明块时拦下回执与上报，写明豁免理由才放行

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。开发阶段已把 17 条用例全部落地为可执行测试并登记 code-ref-js（用例 2.1 与 4.1 各覆盖两条上报路径，各有两个可执行回调，共 19 个）。第一次交回分析（2026-12-04）还修订了受本单新判定影响的既有回归用例，明细见用例统计里的「受影响既有用例修订」。

## 用例统计

本单一共 17 条黑盒用例，全部是新增行为，按 README 的四节规格分组，已全部登记为可执行测试（文件 `scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs`，共 19 个具名回调；其中用例 2.1 与 4.1 各对应「分析回执」「开发上报」两个回调）。黑盒入口是两条上报路径的 atb 命令行为：条目文档准备成什么样子 → 走哪条上报路径 → 被拦还是放行、反馈里写了什么。

| 规格组 | 用例编号 | 数量 | 可执行回调数 | 覆盖的行为 |
| ------ | -------- | ---- | ------------ | ---------- |
| 规格 1（新增判定「没有专用用例」） | 1.1～1.5 | 5 | 5 | 说明块判定、父/子共用不报、说明块在子小节、引用不可解析仍拦 |
| 规格 2（执行时机） | 2.1～2.5 | 5 | 6 | 分析回执、report、report --dry-run、批量/loop 回执、无编号规格不受影响 |
| 规格 3（显式豁免） | 3.1～3.3 | 3 | 3 | 有效豁免放行并报告编号、无豁免/形态不符拦下、部分豁免 |
| 规格 4（既有判定不变） | 4.1～4.4 | 4 | 5 | 同编号、文字一致、至少一个引用三项回归，组合通过 |

**用例影响**：本单自己的 17 条用例全部为新增（依据：README 规格 1～3 是新行为），预期一条不放宽。规格 4 是回归守护：既有的三项判定问题行文案与拦截行为必须原样保持。第一次交回分析（2026-12-04）修订了既有回归文件 `scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs` 里与本单新判定直接冲突的 4 条用例（REQ-20261201-003 的 SC-01～SC-04，只改样例文档装配、不改断言），明细见下方「受影响既有用例修订」；另一份既有回归文件 `refine-spec-baseline-req-20261201-001.test.mjs`（分析侧）的样例文档不受本单判定影响，不改。两份既有回归文件在 dev 基线上本就有与本单无关的失败——它们仍调用已被 REQ-20261201-012 移除的 `refine create` / `batch create`（基线实测分析侧 0 过 1 败、上报侧 7 过 2 败），这部分测试债归 BUG-20261204-001，不在本单范围，本单也不以「整份文件变绿」为验收口径。

### 受影响既有用例修订（第一次交回分析，2026-12-04）

**冲突是什么**：`dev-report-spec-mapping-req-20261201-003.test.mjs` 里 SC-01～SC-04 共用的样例用例文档装配 `f_casesDoc`，生成的规格条目恰好是「只有 code-ref-js 引用块、没有 `##### SC-xx` 说明块」的形态。按本单规格 1 的新判定，这些样例条目必须被拦下，与四条用例的旧预期（上报通过、或只报旧三类映射问题）不可两全。开发实测 4 例全部翻转；修订前在本工作区复跑同样 0 过 4 败，失败信息就是新判定的问题行。

**修订决定**：这四条用例的本意是回归「既有三项判定」（缺映射、编号不在清单、重复编号、文字不一致、没有用例引用）和上报通过路径，不是为「只有引用块也放行」背书。因此一条断言都不改，只给装配 `f_casesDoc` 里每个有用例引用的规格条目补一个 `##### SC-xx` 用例说明块（写在 `#### 正常流程` 子小节下，与真实文档形态一致），让样例文档符合新规格后维持原预期；「没有用例引用」变体保持既无引用也无说明块——新判定以有用例引用为前提，该变体不受影响。「只有引用块被拦下」的新行为由本单自己的用例（1.4、2.2～2.5、3.1～3.3 等）经分析回执与开发上报两条路径覆盖，不在回归文件里重复造断言。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261201-003 SC-01（规格都有对应用例时上报通过） | 同文件 `testCompleteMappingPassesReport` | 本单规格 1 新判定生效 | 样例文档三条规格原只有引用块，按新判定会被拦下，与「上报成功」预期冲突 | 装配补齐 SC-01～SC-03 说明块后维持原预期（依据：本单 README 规格 1） | `node --test --test-name-pattern '^SC-0[1-4] ' scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs` |
| REQ-20261201-003 SC-02（只映射一项时上报被拦下） | 同文件 `testPartiallyMappedCasesDocBlocksReport` | 同上 | 留下的 SPEC-01 条目只有引用块，新问题行「规格 SPEC-01 …」与「不误报 SPEC-01」断言冲突 | SPEC-01 条目同样补说明块，缺映射的旧预期不变（同上依据） | 同上一条命令 |
| REQ-20261201-003 SC-03（四种映射问题各自被拦下） | 同文件 `testEachMappingProblemIsReported` | 同上 | 四个变体的样例文档都含只有引用块的条目，「不把其他规格列为问题」断言被新问题行打破 | 有引用的三个变体文档随装配补说明块；「没有用例引用」变体保持无引用也无说明块（同上依据） | 同上一条命令 |
| REQ-20261201-003 SC-04（补齐后重新上报通过） | 同文件 `testFixedMappingPassesFromNewCommit` | 同上 | 补齐后的文档仍是只有引用块形态，第二次上报按新判定被拦，与「重新上报成功」预期冲突 | 补齐后的三项规格各带说明块，维持原预期（同上依据） | 同上一条命令 |

**修订后实测**（在条目工作区根目录执行）：`node --test --test-name-pattern '^SC-0[1-4] ' scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs`——4 例全部通过，退出码 0（修订前同一命令 0 过 4 败）。整份文件 9 例 7 过 2 败：两个失败（SC-06、SC-09）是调用已移除 `batch create` 的既有测试债（归 BUG-20261204-001），过败集合与 dev 基线一致；`npx eslint` 对该文件 0 错 0 警。本单自己的 19 个回调修订后复跑仍全部通过。

## 具体用例

约定：各用例里的「样例条目」指一个带 `## 规格` 编号规格清单（如 SPEC-01、SPEC-02）的 README 和配套用例文档（`test-cases.md`，含同编号条目、完整规格文字、code-ref-js 引用块）的普通 Git 项目条目，先让它在现有检查下能通过，再按各用例改动其中一处。预期里的「问题信息含规格编号与被复用用例」指反馈文字能定位到 `SPEC-xx` 和引用块登记的测试文件与方法。

### 1. 对应规格 1：新增判定「没有专用用例」

QA 第二轮头脑风暴补充（2026-12-04，聚焦说明块识别与条目范围的两个口径边界，均走开发上报试运行路径）：

##### 1.6 四级标题的 SC 块不算用例说明块仍拦下

- 对应规格：规格 1（说明块必须是 `##### SC-数字` 五级标题的口径边界）。
- 前置：SPEC-01 条目只有引用块，把说明块写成 `#### SC-09 …` 四级标题。
- 操作：走任一上报路径核对规格映射。
- 预期：四级标题不构成五级说明块，仍判「没有专用用例」并拦下，问题信息提示豁免标准形态。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testFourLevelScHeadingNotCounted"}
```

##### 1.7 SC 前有前缀文字的标题不算用例说明块仍拦下

- 对应规格：规格 1（SC 后紧跟数字的口径边界）。
- 前置：SPEC-01 条目只有引用块，写了一个 `##### 说明块 SC-09 …` 五级标题（SC 前有前缀文字，不以 SC-数字开头）。
- 操作：走任一上报路径核对规格映射。
- 预期：标题不以 SC-数字开头不算说明块，仍判「没有专用用例」并拦下。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testNonNumericScHeadingNotCounted"}
```

##### 1.8 说明块写在下一个条目范围里不算前一条目专用

- 对应规格：规格 1（条目范围在下一个三级标题处切换的口径边界）。
- 前置：SPEC-01 条目只有引用块；给 SPEC-01 补的 `##### SC-01 …` 说明块误写在 `### SPEC-02` 标题之后（落在 SPEC-02 的条目范围内），SPEC-02 自己另有 SC-09 说明块与引用块。
- 操作：走任一上报路径核对规格映射。
- 预期：SPEC-01 仍判「没有专用用例」并拦下；说明块归属 SPEC-02 范围，SPEC-02 不受牵连、不列为问题。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testScBlockBeyondEntryRangeNotAttributed"}
```

#### 正常流程

##### 1.1 条目既有用例说明块又有引用块，不报新问题

- 对应规格：规格 1。
- 前置：样例条目的用例文档，SPEC-01 条目范围内既有 `##### SC-01 …` 说明块，又有 code-ref-js 引用块。
- 操作：走 AI 分析回执（refine done）核对规格映射。
- 预期：不出现「没有专用用例」问题，规格映射核对通过，反馈与现在一致。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testRefAndCaseBlockPassesRefineDone"}
```

##### 1.2 父项和子项共用同一条用例且两边都有说明块，不报

- 对应规格：规格 1。
- 前置：README 规格清单含父项 SPEC-01 与子项 SPEC-01-1；用例文档两个条目范围内各自写了 `##### SC-09 …` 说明块（SC 编号相同）和引用块。
- 操作：走任一上报路径核对规格映射。
- 预期：父、子两个条目都不报「没有专用用例」，检查通过；不因 SC 编号在文档里出现两次而报问题。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testParentChildSharedCaseNotFlagged"}
```

##### 1.3 说明块写在该条目的子小节里，算有专用用例

- 对应规格：规格 1。
- 前置：SPEC-01 条目内的 `#### 正常流程` 小节下写 `##### SC-01 …` 说明块，条目正文只有引用块。
- 操作：走任一上报路径核对规格映射。
- 预期：说明块按条目范围内识别（与引用块归属口径一致），不报「没有专用用例」。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testCaseBlockInSubsectionCounts"}
```

#### 异常流程

##### 1.4 条目只有引用块、没有用例说明块，判「没有专用用例」并拦下

- 对应规格：规格 1；同时验证规格 3 的问题信息要求。
- 前置：样例条目的用例文档，SPEC-01 条目范围内只有 code-ref-js 引用块，没有任何 `##### SC-xx` 标题；引用块登记了 `{"path":"scripts/tests/demo.test.mjs","method":"test_demo"}`。
- 操作：走 AI 分析回执核对规格映射。
- 预期：核对不通过、上报被拦；问题信息写明规格编号 SPEC-01 和被复用的用例（`scripts/tests/demo.test.mjs` 的 `test_demo`），能和「缺映射」「文字不一致」等其他问题行区分开。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testRefOnlyEntryBlockedWithReusedCase"}
```

##### 1.5 引用块登记内容不可解析时仍拦下

- 对应规格：规格 1。
- 前置：SPEC-01 条目范围内只有引用块、没有说明块，且围栏内容不是合法 JSON（或缺 method 字段）。
- 操作：走任一上报路径核对规格映射。
- 预期：仍判「没有专用用例」并拦下；问题信息退化为提示引用块内容不可解析，不因解析失败放行。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testUnparseableRefStillBlocked"}
```

### 2. 对应规格 2：执行时机（并入现有检查的两个入口）

#### 正常流程

##### 2.1 无带编号规格的条目不受影响

- 对应规格：规格 2。
- 前置：一个 Bug 条目（README 无带编号规格清单），用例文档无规格条目。
- 操作：分别走 refine done 与 `atb report`（含 --dry-run）。
- 预期：不做「没有专用用例」核对（注明未做规格映射核对或无编号规格），回执与上报照常通过，行为与现在一致。
- 可执行登记（分析回执侧）：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testUnnumberedBugReadmePassesRefineDone"}
```

- 可执行登记（开发上报侧）：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testUnnumberedReadmePassesReport"}
```

#### 异常流程（各上报路径拦下同一个样例条目）

##### 2.2 AI 分析回执被拦

- 对应规格：规格 2。
- 前置：样例条目按 1.4 准备（条目只有引用块）。
- 操作：AI 分析交 `refine done` 回执。
- 预期：回执被拦下、运行不记完成；修正用例文档后可用原 RUN-ID 重新回执——拦下与重报口径与现有规格映射问题一致。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testRefineDoneBlockedThenResubmitSameRun"}
```

##### 2.3 `atb report` 正式上报被拦

- 对应规格：规格 2。
- 前置：同 1.4 的条目，开发已认领并完成登记。
- 操作：执行 `atb report <ID>`。
- 预期：在写报告、改状态之前被拦下，输出逐条问题行（含规格编号与被复用用例），条目不进入待测试。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testReportBlockedBeforeWritingReport"}
```

##### 2.4 `atb report --dry-run` 只读列出同样问题

- 对应规格：规格 2。
- 前置：同 2.3。
- 操作：执行 `atb report <ID> --dry-run`。
- 预期：列出与正式上报相同的问题行，退出码非 0；不提交、不写报告、不改状态、不动认领锁。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testDryRunListsSameProblemsReadOnly"}
```

##### 2.5 批量/loop 回执被拦

- 对应规格：规格 2。
- 前置：同 1.4 的条目在批量运行中，开发交 `reported` 回执。
- 操作：批量回执按现有顺序核对（用例登记检查之后核对规格映射）。
- 预期：回执被拦下，运行不记 reported、不自动提交；补齐后可用同一运行重新交回执。
- 可执行登记（实时 loop 口径：loop next 领取后 run receipt reported）：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testLoopReceiptBlockedUntilDocsFixed"}
```

### 3. 对应规格 3：显式豁免

QA 第二轮头脑风暴补充（2026-12-04，聚焦豁免行落点的两个口径边界：围栏内容不算正文、子小节算条目内）：

##### 3.4 豁免行写在代码围栏内不算有效豁免仍拦下

- 对应规格：规格 3（豁免行要写在条目正文里的口径边界）。
- 前置：SPEC-01 条目只有引用块，豁免行写在普通 ``` 围栏内部而非条目正文。
- 操作：走任一上报路径核对规格映射。
- 预期：围栏内容不算条目正文的豁免行，仍按未豁免拦下，问题信息提示标准形态。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testExemptLineInsideFenceNotCounted"}
```

##### 3.5 豁免行写在条目子小节内算条目内豁免放行

- 对应规格：规格 3（「在该规格条目内」口径的正向边界）。
- 前置：SPEC-01 条目只有引用块，有效豁免行（全角冒号、理由非空）写在 `#### 补充说明` 子小节内。
- 操作：走任一上报路径核对规格映射。
- 预期：子小节属于条目范围内，豁免有效、放行，并在结果里列出豁免的规格编号 SPEC-01。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testExemptInSubsectionPasses"}
```

#### 正常流程

##### 3.1 有效豁免行放行，并在结果里报告豁免编号

- 对应规格：规格 3。
- 前置：SPEC-01 条目只有引用块、没有说明块，条目内写了一行「豁免专用用例：本规格由 SC-09 的既有用例覆盖，已人工核对」。
- 操作：走任一上报路径核对规格映射。
- 预期：SPEC-01 不报问题、整体放行；结果里明确列出豁免的规格编号（如「SPEC-01 豁免专用用例」），让人看得出这条是豁免通过而不是有专用用例。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testValidExemptionPassesAndReportsId"}
```

##### 3.2 部分豁免：豁免项放行、其余仍拦

- 对应规格：规格 3。
- 前置：SPEC-01、SPEC-02 两个条目都只有引用块、没有说明块，只在 SPEC-01 条目内写有效豁免行。
- 操作：走任一上报路径核对规格映射。
- 预期：整体仍拦下；问题只列 SPEC-02（含规格编号与被复用用例），同时列出 SPEC-01 已豁免，两条信息不混淆。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testPartialExemptionListsExemptAndProblem"}
```

#### 异常流程

##### 3.3 无豁免行或形态不符时拦下

- 对应规格：规格 3。
- 前置：四个样例——①条目内没有任何豁免行；②写成「豁免专用用例:理由」（半角冒号）；③只写「豁免专用用例：」冒号后无理由；④把豁免行写在 README 规格里而非用例文档条目内。
- 操作：各自走任一上报路径核对规格映射。
- 预期：四种情况都按未豁免处理、拦下，问题信息提示标准形态「豁免专用用例：理由」（全角冒号、理由非空、写在用例文档该规格条目内）。
- 可执行登记（四个样例在同一回调内逐个构造并各自试运行）：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testExemptionFormMismatchStillBlocked"}
```

### 4. 对应规格 4：既有判定不变（回归）

#### 正常流程

##### 4.1 组合回归：四项核对全过时整体照常通过

- 对应规格：规格 4。
- 前置：样例条目全部规格条目都有同编号条目、文字一致、至少一个引用、各自有说明块（或按规格 3 有效豁免）。
- 操作：分别走 refine done 与 `atb report`。
- 预期：核对通过，反馈保持现有口径（如「README N 项规格均有对应用例」，有豁免时追加豁免编号说明）。既有回归文件里与本单新判定冲突的 4 条用例（REQ-20261201-003 的 SC-01～SC-04）已按「受影响既有用例修订」小节补齐样例文档说明块后维持原预期；两份既有回归文件里因调用已移除命令（`refine create` / `batch create`）产生的失败不在本单范围（归 BUG-20261204-001），不以「整份文件变绿」为口径。
- 可执行登记（开发上报侧）：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testAllSpecsWithBlocksPassReport"}
```

- 可执行登记（分析回执侧）：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testAllSpecsWithBlocksPassRefineDone"}
```

#### 异常流程

##### 4.2 缺同编号条目仍按原样报

- 对应规格：规格 4。
- 前置：样例条目 README 有 SPEC-03，用例文档没有 SPEC-03 条目。
- 操作：走任一上报路径核对规格映射。
- 预期：仍报「规格 SPEC-03 在用例文档没有对应条目（缺映射）」，文案与拦截行为与现在一致；不额外报「没有专用用例」。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testMissingEntryStillReportedAsBefore"}
```

##### 4.3 规格文字不一致仍按原样报

- 对应规格：规格 4。
- 前置：SPEC-01 条目存在且有用例说明块，但条目正文里 README 的规格文字被改写。
- 操作：走任一上报路径核对规格映射。
- 预期：仍报「规格 SPEC-01 的完整规格文字与用例文档不一致」，与现在一致。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testTextMismatchStillReportedAsBefore"}
```

##### 4.4 没有用例引用仍按原样报，且不与新判定重复报

- 对应规格：规格 4。
- 前置：SPEC-01 条目存在、文字一致，但既没有引用块也没有说明块。
- 操作：走任一上报路径核对规格映射。
- 预期：仍报「规格 SPEC-01 没有用例引用（code-ref-js）」；「没有专用用例」判定以有引用为前提，此处不叠加报第二条。
- 可执行登记：

```code-ref-js
{"path":"scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs","method":"testNoRefStillReportedWithoutDoubleFlag"}
```

## 运行命令与当前结果

开发阶段已把 17 条用例落地为 19 个具名可执行回调（用例 2.1、4.1 各两个回调，分别覆盖分析回执与开发上报两条路径），命令：`node --test scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs`。

- 实现前（TDD 红灯）：19 个回调中 10 过 9 败——通过的是既有行为的回归守护（1.1、1.2、1.3、2.1a、2.1b、4.1a、4.1b、4.2、4.3、4.4），失败的是新行为（1.4、1.5、2.2、2.3、2.4、2.5、3.1、3.2、3.3），失败原因均为「只有引用块的条目仍被放行 / 没有豁免说明」，属业务红灯而非环境故障。
- 实现后（跑绿）：19 个回调全部通过；`npm run lint`（含 `npm test` 的 pretest）0 错 0 警。
- 全量对比（与主仓 dev 基线各跑一遍 `npm test`）：基线 1369 例 / 1098 过 271 败，本单改动后 1388 例（+19 为本单新用例）/ 1115 过 273 败。净增的 2 个失败来自 REQ-20261201-003 回归文件 `dev-report-spec-mapping-req-20261201-003.test.mjs` 里 4 条此前通过的用例（SC-01～SC-04）被翻转——它们的样例用例文档正是「只有引用块、没有 `##### SC-xx` 说明块」的形态，按本单已确认规格必须被拦下，与这 4 条用例的旧预期不可两全；且该文件与 `refine-spec-baseline-req-20261201-001.test.mjs` 在 dev 基线上本就有与本单无关的既有失败（两文件仍调用已被 REQ-20261201-012 移除的 `batch create` / `refine create`，基线实测分别为 7 过 2 败、0 过 1 败）。这部分既有命令债归 BUG-20261204-001；与本单新判定冲突的 4 条用例已在交回分析中修订（见「受影响既有用例修订」）。
- 交回分析修订（2026-12-04）：按「受影响既有用例修订」小节修订 `dev-report-spec-mapping-req-20261201-003.test.mjs`——只改装配 `f_casesDoc` 的样例文档形态（给有用例引用的规格条目补 `##### SC-xx` 说明块），断言与预期一条未改。修订后实测：受影响的 SC-01～SC-04 经 `node --test --test-name-pattern '^SC-0[1-4] ' scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs` 全部通过（4 过 0 败，退出码 0；修订前同一命令 0 过 4 败）；整份回归文件 9 过 2 败，两个失败仍是已移除命令的既有测试债（SC-06、SC-09，归 BUG-20261204-001），过败集合与 dev 基线一致；`npx eslint` 该文件 0 错 0 警；本单自己的 19 个回调复跑仍全部通过（19 过 0 败）。
