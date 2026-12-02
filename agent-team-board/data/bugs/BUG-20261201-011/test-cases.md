# 测试用例 — BUG-20261201-011 定时任务变异测试跑绿（误报核实与判定机制修订）

## 用例统计

- **总数**：本轮新增可执行用例 0 条。4 项预期行为（EXPECT-01～EXPECT-04，见 README「期望行为」）的验证方式在下方逐条给出，留待开发阶段按 design.md 方案落成可执行用例后执行。
- **本轮口径**：本单属于批量完善的分析环节，授权范围是补条目文档，不改源码与用例文件；因此未登记 code-ref-js 引用，回执按 `--no-red-tests` 提交，条目不自动转入计划，待人工核对。
- **未覆盖范围**：变异阶段用例沿用 REQ-20261127-001 现有装配口径（内存 Git + node --test 打桩 + lite 虚拟时钟），真实 cron 进程的端到端运行不在用例范围；判定分支的具体状态命名（如「无新验证」的账本展示名）由开发实现时定，用例按 README 的可观察结果（是否登记 Bug、运行是否失败）断言，不绑定内部命名。
- **既有用例影响**（修订依据：README EXPECT-01 改变了「稳定跑绿 → 提 Bug」的触发条件；修订动作留待开发阶段执行，本轮不改用例文件）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-MUT-03 稳定跑绿需要三次并复用 Bug | scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs · testStableGreen | EXPECT-01 / EXPECT-02：登记跑绿 Bug 前新增「窗口内是否有该单号实现提交」核查 | 现夹具窗口内只有一笔 `test: 排序行为 REQ-20261101-003` 提交，新口径下不满足登记条件，原预期「自动提 Bug」不再成立 | 修改：夹具在窗口内补一笔该单号的 feat:/fix: 实现提交（触及非测试源码），使登记路径成立；同时按 EXPECT-01 新增「窗口内只有测试变更时不登记」的用例（见 SC-FP-01） | `node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` |
| SC-MUT-01 / 02 / 04 / 05 / 06 | 同上文件 · testIntegrationWindow / testSkipMutation / testUnavailableBaseline / testMixedMutation / testLoadingFailure | EXPECT-04：基线选择、跳过、未核验、混合不稳定、加载失败的既有口径不变 | 无变化 | 保留 | `node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` |
| SC-01～SC-07（删除条目清理工作区） | scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs · testDeleteCleansCleanWorktree 等 | EXPECT-04：用例不改，继续验证实现 | 无（被误报的 SC-01 经核实能杀灭对应实现的变异，README「分析核实的事实」第 1 条） | 保留 | `node --test scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs` |

## 具体用例（按预期行为分组）

以下用例为黑盒验证方式（前置、操作、预期、独立观测点），开发阶段按此落成可执行用例；落点优先复用 scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs 的既有夹具（i_openBoard + 内存 Git + mgr.t_defineUserCommand / node.t_onRun 打桩 + liteTimer 虚拟时钟）。

### EXPECT-01 窗口变更无对应新实现时不误报

#### 正常流程

##### SC-FP-01 只有测试文件变更且该单号无窗口实现提交时不登记跑绿 Bug

- 对应预期行为：EXPECT-01。
- 前置数据：dev 上已有某单号的实现（早于昨日 0 点基线）与其专属测试文件 `-<单号小写>.test.mjs`；昨日窗口内仅合入一笔只改该测试文件的 test: 提交。
- 操作：触发含变异阶段的定时任务运行（定时到达或立即运行入口）。
- 预期：变异结果中该文件不产生稳定跑绿记录；不新增、不追加跑绿 Bug；整轮运行不因该文件判失败（终态成功）。
- 独立观测：runtime/cron/runs.json 该次运行的 mutation.results 无 stable-green 条目、无 bugId；agent-team-board/data/bugs/ 下带「- 来源：定时任务变异测试自动登记」标记的 Bug 数量不变。

#### 异常流程

##### SC-FP-02 同一文件反复被无关测试变更触碰不再重复误报

- 对应预期行为：EXPECT-01（复发路径不再触发）。
- 前置数据：同 SC-FP-01，另存在一条已登记的跑绿 Bug（如本条目）；随后两个窗口各合入一笔无关的测试文件变更。
- 操作：连续两天各触发一轮变异阶段。
- 预期：两轮均不登记、不追加；既有跑绿 Bug 文档的「追加跑绿记录」小节数量不增长。
- 独立观测：该 Bug README.md 中「## 追加跑绿记录」出现次数不变；runs.json 无 stable-green。

### EXPECT-02 窗口内有对应实现提交时维持现判定

#### 正常流程

##### SC-TP-01 窗口内含该单号实现提交且用例基线全绿时仍登记跑绿

- 对应预期行为：EXPECT-02。
- 前置数据：昨日窗口内合入该单号的 feat:/fix: 实现提交（触及 scripts/ 非测试源码）与其测试文件变更；基线不含该实现；node --test 打桩恒绿（三轮全绿）。
- 操作：触发变异阶段运行；再过一天触发第二轮。
- 预期：首轮判稳定跑绿并自动登记跑绿 Bug（登记信息含用例名、测试文件、基线提交），整轮运行判失败；第二轮按去重追加到同一 Bug，不新建。
- 独立观测：runs.json mutation.results 的 stable-green 与 bugId；data/bugs/ 新增（首轮）且只追加（第二轮）带变异标记的 Bug；运行账本终态为失败。

### EXPECT-03 文件名解析不出单号时维持现判定

#### 正常流程

##### SC-SH-01 共享测试文件（文件名无单号后缀）基线全绿仍登记跑绿

- 对应预期行为：EXPECT-03。
- 前置数据：昨日窗口内变更一个文件名不含 `-<单号>.test.mjs` 后缀的共享测试文件；基线上三轮全绿。
- 操作：触发变异阶段运行。
- 预期：维持现行为——判稳定跑绿、自动登记跑绿 Bug、整轮运行判失败。
- 独立观测：同 SC-TP-01 的 runs.json 与 data/bugs 观测。

### EXPECT-04 既有行为保持

#### 正常流程

##### SC-REG-01 被误报的删除清理用例不改且继续通过

- 对应预期行为：EXPECT-04。
- 操作：`node --test scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs`。
- 预期：SC-01～SC-07 与护栏用例全部通过；文件内容相对本轮分析不变（本单不修改它）。

##### SC-REG-02 变异阶段其余判定口径回归

- 对应预期行为：EXPECT-04。
- 操作：`node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`。
- 预期：SC-MUT-01（基线与候选选择）、SC-MUT-02（昨日无合入跳过）、SC-MUT-04（基线工作区失败记未核验）、SC-MUT-05（红绿混合不算稳定跑绿）、SC-MUT-06（加载失败记未核验）继续通过；SC-MUT-03 按 test-cases.md 统计表的修订口径执行。
