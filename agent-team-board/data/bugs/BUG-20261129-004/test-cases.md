# 测试用例 — BUG-20261129-004

本单要修的问题：条目经「完善完成 → 自动转入计划」后，人工登记时写的条目文档（登记稿）没有像人工移入计划那样先提交入库；之后开发收口合回时，它与 AI 在工作区里改写的分析稿改到同一段，Git 报冲突、合回失败并挂起。预期行为与人工确认的取舍见 [README.md](./README.md) 的「预期行为」（EXPECT-01～06）。

## 用例统计

- **总用例数：6 条**，全部在同一个测试文件里：`scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs`。
- **真实行为用例：6 条**（其中 4 条是本单新行为的红灯用例、已登记；2 条是护栏用例、不登记）。没有占位用例。
- **在未修复代码上的实际结果**（命令见下）：2 条通过（都是护栏），4 条失败（都是预期的断言红灯）。lint：0 错误、0 警告。

| 对应预期行为 | 用例 | 是否登记 | 未修复代码上的结果 |
| --- | --- | --- | --- |
| EXPECT-01 领取分析先提交登记稿再创建工作区 | SC-01（红灯）、SC-02（护栏：已入库不重复提交） | SC-01 登记；SC-02 不登记 | SC-01 红灯：领取后 dev 上没有登记稿提交；SC-02 通过 |
| EXPECT-02 自动转入计划复用人工路径的提交检查 | SC-03（红灯） | 登记 | 红灯：自动转入计划后没有条目文档提交 |
| EXPECT-03 提交失败保持已接受并可用原 RUN-ID 重试 | SC-04（红灯） | 登记 | 红灯：提交被拒绝时回执仍报成功 |
| EXPECT-04 登记稿未提交时合回不再冲突（回归） | SC-05（红灯） | 登记 | 红灯：自动转入计划后主工作区条目文档仍未提交 |
| EXPECT-05 并行改同一段时挂起交人工核对 | SC-06（护栏：既有行为不变） | 不登记 | 通过（合回提示冲突，两边内容保留） |
| EXPECT-06 领取时登记稿提交失败的处理 | 无 | — | 待人工确认取舍后再补 |

### 怎么读这些用例

每条用例都从 Agent 终端入口驱动真实的 `atb` 命令（`refine create` / `refine next` / `refine done` / `claim` / `report`），项目数据只落在内存文件卷，Git 走内存 Git（支持 worktree）。断言读的是独立事实：dev 上的提交清单与文件内容（`git log`、`git show`）、主工作区 `git status`、条目状态文件、工作区里的文件内容、工作区目录是否还在——不只看命令回显。

「护栏用例」指验证既有行为不应被本次修复改坏的用例；它们在未修复代码上已经通过，所以不登记进回执核验，红灯核验只针对本单新行为。

### 用例影响（既有用例核查）

核查范围：所有涉及「完善完成后自动转入计划」「领取分析」「移入计划即落盘」「带工作区的完善与收口」的既有测试文件。逐个读了装配方式与断言，结论是**没有需要修改的既有用例**：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 |
| --- | --- | --- | --- | --- |
| BUG-20261125-001 SC-01～SC-12 | `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` | EXPECT-02 | 这些用例的项目清单不声明 litenvi-node，领取不创建工作区，分析直接在看板目录进行；回执时系统已把文档提交到 dev，自动转入计划时条目目录没有差异，不会多出提交 | 保留。行为与断言不变 |
| REQ-20261125-005 SC-21、SC-22、SC-47 | `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` | EXPECT-01、EXPECT-02 | 三条用例在领取分析时主工作区条目目录都没有未提交改动，按「已入库不重复提交」不会产生新提交；「分析不应在来源分支提交」「dev 没有新提交」的断言仍成立 | 保留。行为与断言不变 |
| REQ-20261125-004 全部用例 | `scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` | EXPECT-01 | 用例登记与核验口径不变；这些用例的登记稿都已随基线提交，领取不触发新提交 | 保留 |
| REQ-20261128-001 移入计划即落盘相关（`requirements-transitions`、`confirm-close-on-plan-bug-20261128-004`、`confirm-cancel-return-planned-bug-20261128-006` 等） | `scripts/tests/ui/…`、`scripts/tests/bin/tasks/…` | 不能改变的行为 | 人工移入计划的路径本次不改，仍先提交后流转 | 保留 |

如果开发实现后上述任一用例失败，说明实现改动了不该变的行为，应回到实现检查，而不是修改这些用例。

### 测试入口与装配（项目启用了测试入口检查）

- 文件分区：`scripts/tests/bin/tasks/`，属于 **bin/** 分区——每条用例都经 lite 虚拟 node 子进程执行样例项目清单声明的命令入口 `scripts/atb.mjs`（它只导入仓库真实的 `scripts/atb.mjs`）。
- 调用的 helper 链：`i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`，run / call / json 三种方式执行 atb）→ `i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`，观测 dev 提交与状态）。本文件内的 `f_` 函数只做装配、操作和读取，断言都在各条用例里。
- 环境边界：文件走 `lite-fs` 内存卷（只放开仓库源码与 litenvi 自身目录），子进程走 `lite-child_process` / `lite-process`，Git 走 `lite-cmd-git` 显式 `t_install()`。外部 Node 测试运行器（`node --test`）的输出与 ESLint 命令在命令边界承接：ESLint 用仓库真实配置和官方 Linter 检查目标文件，不是伪造的通过。收口合回验证用的 `npm run lint` 是样例世界的 npm 边界。
- 没有界面，不涉及 ui/ 分区与页面入口。

### 运行命令

```bash
# 本单关联用例（在仓库根目录执行）
node --test scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
# lint
npx eslint scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
# 规格相关的既有用例（开发完成后再跑，确认护栏没被改坏）
node --test scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
```

### 未覆盖范围

- **EXPECT-06**（领取分析时登记稿提交失败）：处理方式待人工确认，未写用例。
- **领取时提交的取消与超时**：`refine next` 是同步命令，提交挂起时命令不返回，目前没有可控时钟装配能验证「超时终止、条目保持已接受、登记稿原样」；系统提交超时的通用处理已有 BUG-20261125-001 SC-10 覆盖，本单未重复。开发实现时如果领取阶段另起超时逻辑，需补用例。
- **已有停放工作区的条目再次领取**（交回分析后重新分析、登记稿此时已在 dev 上）：只按读代码判断为不重复提交，没有单独写用例。
- **SC-04 重试后继续开发收口**：只验证到重试转入已计划、提交恰好一份、分析稿未被重写，没有接着跑 `claim` / `report`。
- **合回冲突在未修复代码上的自动复现**：SC-05 在未修复代码上先于合回就在「登记稿仍未提交」处红灯；冲突本身由护栏用例 SC-06 在内存 Git 上验证了提示与保留行为，未修复代码上「登记稿未提交 → 合回冲突」这条完整链路没有单独跑到合回那一步。

## 具体用例

### EXPECT-01 领取分析时先提交登记稿，再创建条目工作区

#### 正常流程

##### SC-01 领取分析先把登记稿提交到 dev 再创建工作区（红灯，已登记）

- 对应预期：EXPECT-01。
- 前置数据：dev 基线里是系统模板稿；人工在主工作区条目目录补写 README.md、design.md（登记稿）不提交；条目目录外另有一份无关的未提交文件。
- 入口操作：`atb refine create --ids <单号>`、`atb refine next --by r1`。
- 预期与观测：dev 上恰有一份以 `doc:` 开头、主题带单号的提交，路径只有条目目录的 README.md、design.md，`git show` 内容与登记稿逐字相同；主工作区 `git status --porcelain -- <条目目录>` 为空，无关文件仍未提交；工作区 HEAD 等于该提交，工作区里 README.md 等于登记稿；条目仍为已接受。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs", "method": "testClaimCommitsRegistrationDraftBeforeWorktree"}
```

##### SC-02 登记稿已入库时领取不重复提交（护栏，不登记）

- 对应预期：EXPECT-01「不重复提交」。
- 前置数据：登记稿已随基线提交，条目目录无差异。
- 入口操作：`atb refine create`、`atb refine next`。
- 预期与观测：dev 最新提交不变，领取照常创建工作区且起点是 dev 最新提交。
- 实际文件/方法：

`scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs` 的 `testClaimSkipsCommitWhenDraftAlreadyCommitted`（护栏用例，不登记引用块）

### EXPECT-02 自动转入计划复用人工路径的提交检查

#### 正常流程

##### SC-03 自动转入计划前先把条目目录的新改动提交入库（红灯，已登记）

- 对应预期：EXPECT-02。
- 前置数据：登记稿已入库；领取后在工作区完成分析（改写文档、登记红灯用例）；人工又在主工作区条目目录的 README.md 末尾补一段，不提交。
- 入口操作：`atb refine done <RUN-ID>`。
- 预期与观测：回执成功且含「已自动转入计划」；dev 上恰有一份带单号的 `doc:` 提交，路径只有条目目录的 README.md，内容等于人工补写后的原文；主工作区条目目录无未提交改动；条目为 planned。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs", "method": "testAutoPlanCommitsPendingItemDocs"}
```

### EXPECT-03 自动转入计划提交失败时保持已接受，并可用原 RUN-ID 重试

#### 异常流程

##### SC-04 自动转入计划提交失败保持已接受并可用原运行重试（红灯，已登记）

- 对应预期：EXPECT-03。
- 前置数据：同 SC-03；首次回执时在 Git 命令边界让主工作区的 `git commit` 返回错误「fixture commit denied」。
- 入口操作：首次 `atb refine done <RUN-ID>`；撤销故障后用原 RUN-ID 再次 `atb refine done`。
- 预期与观测：首次回执非零退出、文案含「自动转入计划失败」和 Git 错误原文；条目仍为 accepted；dev 上没有条目文档提交；主工作区待提交文档、工作区分析稿都原样保留。重试回执成功，条目文档提交恰好一份且内容正确，主工作区条目目录干净，条目为 planned，工作区分析稿未被重写。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs", "method": "testAutoPlanCommitFailureKeepsAcceptedAndRetries"}
```

### EXPECT-04 登记稿未提交时走完「完善 → 自动转入计划 → 开发收口」，合回不再因文档冲突挂起

#### 正常流程

##### SC-05 登记稿未提交时完善后开发收口合回不再冲突（红灯，已登记；原复现步骤的回归）

- 对应预期：EXPECT-04。
- 前置数据：dev 基线里是模板稿；人工登记稿未提交；开启自动转入计划。
- 入口操作：`atb refine next`；在工作区把登记稿改过的同一段改写成分析稿、登记红灯用例；`atb refine done` → `atb claim` → `atb report`。
- 预期与观测：完善后条目为 planned、主工作区条目目录无未提交文档；上报退出码 0，回执不含「合回失败」「冲突」；合回后 dev 上的 README.md、design.md 等于分析稿原文；主工作区条目目录干净；没有待人工确认的提交挂起；工作区已删除。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs", "method": "testDevCloseoutMergesCleanlyAfterUncommittedDraft"}
```

### EXPECT-05 领取后人工在 dev 上改了与分析稿相同的段落且无法自动合并时，挂起交人工核对

#### 异常流程

##### SC-06 领取后人工在 dev 上改了与分析稿相同的段落时合回挂起交人工核对（护栏，不登记）

- 对应预期：EXPECT-05（人工 q2 答复：并行冲突挂起交人工）。
- 前置数据：登记稿已入库；领取后人工在主工作区把「预期行为」段改成另一种写法并自行提交到 dev；分析在工作区改写同一段。
- 入口操作：`atb refine done` → `atb claim` → `atb report`。
- 预期与观测：完善与自动转入计划照常完成，不产生新的条目文档提交，dev 最新提交不变；上报非零退出并提示「冲突」；dev 上仍是人工的版本，工作区保留且分析稿未被覆盖。
- 实际文件/方法：

`scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs` 的 `testParallelSameParagraphEditIsHeldForHuman`（护栏用例，不登记引用块）
