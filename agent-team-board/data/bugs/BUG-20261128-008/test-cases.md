# 测试用例 — BUG-20261128-008

## 用例统计

本单共 **4 个可执行黑盒行为用例**，都是本轮新登记的红灯用例，全部在同一份测试文件 `scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs` 里。它们经真实 `atb` 命令（创建、领取、终止、回执、人工移回已接受）驱动完整的领取与回执逻辑；文件、子进程、Git 只落在测试内存环境里。

| 预期行为 | 用例 | 数量 |
| --- | --- | --- |
| EXPECT-01 旧格式的未完成记录不作为续接基准 | SC-01、SC-02、SC-03 | 3 |
| EXPECT-02 真正的新登记仍要核验 | SC-03（与 EXPECT-01 共用，只在 EXPECT-01 计一次）、SC-04 | 1 |
| EXPECT-03 其余既有行为不变 | 无新增用例，由既有用例守护（见下方「既有用例核查」） | 0 |
| EXPECT-04 开发交回分析的条目能按常规回执 | SC-01（即自动化复现，只在 EXPECT-01 计一次） | 0 |

- 真实行为用例 4 个；没有占位用例。
- **未覆盖**：真实账本的只读排查（修复后对 BUG-20261124-002 实际领取一次）需要在真实看板上执行，留待开发或人工核对；运行账本不可读的分支没有新用例（行为不变）。

### 入口与装配

- 测试目录分区：`scripts/tests/bin/tasks/`（`bin/` 分区）。入口是 `package.json` 的 bin 声明 `scripts/atb.mjs`，经 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）以子进程方式执行真实 CLI；Git 经 `scripts/tests/lib/atb-git-proxy.mjs` 的 `i_gitFace` 建立样例项目的基线提交。没有调用其他 helper，没有页面跳转。
- 环境边界用 litenvi-node 门面控制：`lite-fs` 内存卷放样例项目；`lite-child_process` / `lite-cmd-mgr` 在命令边界回答外部 Node 测试运行器（按用例名给出红灯或绿灯输入）和 ESLint（用仓库真实配置 `createConfig()` 加官方 `Linter` 真实检查，不伪造 lint 结果）；`lite-cmd-git`、`lite-cmd-os`、`lite-process` 只做安装与清理。
- 每例结束在 `t.after` 里撤销门面，套件结束卸载内存卷。
- 不 Mock 任何自研业务函数；运行账本里的「旧格式记录」是环境输入（直接写 `runtime/refine/runs/<运行编号>/run.json`，不写 `existingCaseRefs` 字段），代表升级前留下的历史记录。
- **旧格式记录的时间不写死日期**（开发交回后修订）：系统按运行记录的「创建时间」挑出最近一次领取，所以补进去的旧格式记录必须晚于它前面那条真实运行、又早于之后真实发生的再次领取。夹具 `f_seedLegacyRun` 以该条目最近一条真实运行记录为底，把创建时间取为「底记录创建时间后一秒」，运行编号由这个时间推出、后缀固定为最小的 `000<序号>`（万一与下一次真实领取落在同一秒，按运行编号比较时新领取仍然靠后）。这样用例在任何日期、任何机器时钟下都成立，不需要固定系统时钟。

### 既有用例核查与影响

核查范围：`grep existingCaseRefs` 命中的三份测试文件，以及 REQ-20261125-004 用例文档里 SPEC-05 的全部用例。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261125-004 SC-07 / SC-08 / SC-17 / SC-18 / SC-19（再次分析的清单口径） | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · `testRerefineExemptsExistingRegistration`、`testRerefineWithoutNewRedCaseCompletes`、`testReleasedRefineStillVerifiesUnreviewedCases`、`testSkippedPriorRunKeepsExistingRegistration`、`testAbortedRunBeforeSkipStillVerifiesUnreviewedCases` | 本单 EXPECT-03：这些场景（上一轮是 done、带清单的未完成运行、出局记录）的行为都不变 | 输入和预期都不变；本单修复后它们应仍按原结果运行 | **保留，不修改**。修复只影响「上一轮是旧格式未完成记录」这一种输入，这五例都没有该输入 | `node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` |
| REQ-20261125-005 的工作区生命周期用例 | `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` | 无关：它只是断言运行记录带 `existingCaseRefs` 数组字段 | 不变 | 保留 | 未执行（与本单无关） |
| REQ-20261124-002 SC-10 / SC-15 / SC-18 等（回执核验规则） | `scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` | 无关：本单不改核验规则 | 不变 | 保留 | 未执行（与本单无关） |

**顺带发现（与本单无关，如实记录，未处理）**：本轮实际运行 `node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`，19 例中 15 例通过，SC-07、SC-17、SC-18、SC-19 四例失败。失败原因不是本单的现象，而是该文件的样本测试用例注释没有写单号，被现行 lint 规则 `atb/no-missing-test-comment`（要求注释带 REQ-/BUG- 单号）拦下，回执报「测试文件 lint 未通过」。在主工作区当前提交（fc804cea）上单跑 SC-07 结果相同，属既有问题。本单不修改别的条目的样本装配，建议另行登记。

## 具体用例

测试文件：`scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs`。下文「已实现用例」指早先登记、现在运行通过的样本用例；「旧格式记录」指账本里没有 `existingCaseRefs` 字段的运行记录。

### EXPECT-01 旧格式的未完成记录不作为续接基准

#### 正常流程

##### SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯

- **对应预期**：EXPECT-01 规则 2（更早那条是 done）；EXPECT-04（自动化复现）。
- **前置数据**：已接受条目，用例文档登记着一个「已实现用例」。
- **操作**：真实走完一轮会成功完成的分析（登记第二个用例并回执成功）→ 用 `atb status <ID> accepted` 模拟人工退回 → 在账本补一条没有清单字段的失败记录（时间晚于那轮 done）→ 再次 `refine create`、`refine next`，在工作区追加第三个红灯用例并登记 → `refine done`。
- **预期**：
  1. 新运行记录的 `existingCaseRefs` 等于领取时文档里两个引用块的原文（JSON 文本 + 换行）。
  2. 回执退出码 0；测试运行器被以 `--test` 调用恰好 1 次，参数含本轮新增用例名，不含两个既有用例名。
  3. 新运行记录阶段为 `done`；条目状态为 `planned`（开启自动转计划）。
- **实际位置**：`testLegacyFailedRunFallsBackToDoneBaseline`。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs","method":"testLegacyFailedRunFallsBackToDoneBaseline"}
```

##### SC-02 从未记过清单时旧格式记录不作为续接基准

- **对应预期**：EXPECT-01 规则 2 最后一种情况（再往前没有记录）——**待人工确认的取舍**。
- **前置数据**：已接受条目，用例文档登记着一个「已实现用例」；账本里只有一条没有清单字段的中断记录，没有任何其他运行记录。
- **操作**：`refine create`、`refine next`，追加一个红灯用例并登记，`refine done`。
- **预期**：
  1. 新运行记录的 `existingCaseRefs` 等于领取时文档里那一个引用块的原文。
  2. 回执退出码 0；测试运行器被调用恰好 1 次，参数含本轮新增用例名。
  3. 新运行记录阶段为 `done`。
- **实际位置**：`testOnlyLegacyRunsReadsCurrentDocument`。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs","method":"testOnlyLegacyRunsReadsCurrentDocument"}
```

#### 异常流程

##### SC-03 旧格式记录盖不过更早那轮带清单的未完成运行

- **对应预期**：EXPECT-01 规则 2（更早那条未完成但带清单字段）；EXPECT-02 第二条。
- **前置数据**：已接受条目，用例文档登记着一个「已实现用例」。
- **操作**：首次领取后在工作区追加一个红灯用例并登记，不回执，直接 `refine abort`（运行记为中断、带清单）→ 在账本补一条没有清单字段的失败记录 → 再次 `refine create`、`refine next`，只补写说明 → `refine done`。
- **预期**：
  1. 回执退出码 0。
  2. 新运行记录的 `existingCaseRefs` 等于被中断那一轮领取时的清单（只有「已实现用例」的引用块原文）。
  3. 测试运行器被调用恰好 1 次，参数含中断那一轮写入的用例名，不含「已实现用例」名。
  4. 新运行记录阶段为 `done`；条目状态为 `planned`。
- **实际位置**：`testLegacyRunDoesNotOverrideRecordedBaseline`。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs","method":"testLegacyRunDoesNotOverrideRecordedBaseline"}
```

### EXPECT-02 真正的新登记仍要核验

#### 异常流程

##### SC-04 回退之后本轮新登记的绿用例仍被拒绝

- **对应预期**：EXPECT-02 第三条。
- **前置数据**：已接受条目，用例文档登记着一个「已实现用例」；账本里只有一条没有清单字段的失败记录；测试运行器对本案所有用例回答通过（绿用例输入）。
- **操作**：`refine create`、`refine next`，追加一个用例并登记，`refine done`。
- **预期**：
  1. 新运行记录的 `existingCaseRefs` 等于领取时文档里那一个引用块的原文。
  2. 回执退出码非 0，拒绝原因含「绿灯」并点出本轮新登记的用例名称（`「交回后补充用例」`）。
  3. 新运行记录阶段不是 `done`；条目状态仍是 `accepted`。
- **实际位置**：`testNewGreenRegistrationStillRejectedAfterFallback`。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs","method":"testNewGreenRegistrationStillRejectedAfterFallback"}
```

## 执行记录

- 命令：`node --test scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs`
- 预期红灯：4 例全部因 `ERR_ASSERTION` 失败（0 跳过、0 取消），退出码 1。实测（2026-11-28，当前代码）与预期一致：SC-01、SC-02、SC-04 在「新运行记录的清单」断言上失败（实际是 `[]`），SC-03 在回执被拒上失败（「早先登记的已实现用例」被要求红灯）。
- lint：`npx eslint scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs` 退出码 0（0 错误 0 警告）。
- **修订后重跑**（2026-11-29，开发交回分析后，停放工作区，业务代码未修复）：同一条命令，4 例全部失败（0 跳过、0 取消），退出码 1，失败点都是行为断言（`ERR_ASSERTION`）：SC-01、SC-02 在「新运行记录的清单」断言上失败（实际是 `[]`），SC-03 在回执被拒上失败（「早先登记的已实现用例」被要求红灯），SC-04 在回执未被拒上失败。lint 同上，退出码 0。四个引用块与领取时记录逐字一致，本轮未改动其正文。
- 修复方向验证：分析阶段临时按 EXPECT-01 改动 `f_existingCaseRefsForClaim` 试跑，4 例全部转绿，随后已还原源码（未提交任何业务改动）。这说明用例能区分「修好」与「没修好」。
- 关联用例：`node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` 实测 19 例中 15 通过，4 例因与本单无关的 lint 规则原因失败，见「用例统计」的顺带发现。

## 交接要点

- **需要实现的行为**：只改 `scripts/lib/refine-store.mjs` 的 `f_existingCaseRefsForClaim`——最近一次真正被领取过的运行是「未完成且没有清单字段」时，跳过它继续往前找，按 README 的 EXPECT-01 规则 2 判断。核验器 `scripts/lib/refine-verification.mjs` 不需要改。
- **不要改的东西**：回执核验规则；出局记录不算领取；运行账本不可读时按新的一轮处理；已有五例 SPEC-05 用例的输入与预期。
- **指引同步**：`f_existingCaseRefsForClaim` 上方注释写着「旧格式运行记录没有该清单时按空清单（全部引用块按本轮新登记核验）——从严不放宽」，实现时要同步改这段注释，避免下一位读代码的人按旧注释理解。
- **待人工确认**：EXPECT-01 规则 2 的最后一种情况（SC-02）。
