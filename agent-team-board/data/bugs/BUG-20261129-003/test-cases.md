# 测试用例 — BUG-20261129-003 别的条目在 dev 上删除了本单登记过的用例文件后，收口合回被笼统挂起

## 用例统计

本单要验证的行为（预期行为编号见 [README](./README.md)）共 **2 条红灯用例**，另有 **3 条护栏用例**（现有行为不变，只为防止修复时误放宽，按规则不登记进条目用例）。所有用例都在同一个测试文件里：

- 测试文件：`scripts/tests/bin/agent/deleted-case-file-bug-20261129-003.test.mjs`
- 入口分区：`bin/`（每条用例都经 atb 真实命令入口执行，命令文件是 package.json 的 bin 声明 `scripts/atb.mjs`）
- 调用的 helper 链：`i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`，内存 Git 操作面）、`i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`，在假世界里执行真实 atb 命令）。不涉及页面，没有 UI 启动命令和首页。

| 预期行为 | 用例编号 | 数量 | 当前结果 |
| --- | --- | --- | --- |
| EXPECT-01 登记文件被 dev 删除时，合回前拦下并给出可照做的指引 | SC-01、SC-02 | 2 | 红灯（当前原因仍是「合回失败：无法运行关联用例 …：未找到文件」） |
| EXPECT-02 合回后复验采用相同判定和指引，并说明代码已合回 | 无 | 0 | 未覆盖（原因见下方「未覆盖范围」） |
| EXPECT-03 其他缺失照旧报错 | 护栏 3 条（不登记） | — | 绿灯（现有行为） |

**用例影响**：按关键字核查了 `scripts/tests` 下与合回验证、`i_closeoutCases`、「无法运行关联用例」「未找到文件」「merge-failed」有关的既有用例。没有任何既有用例断言「登记文件缺失」时的合回原因（`未找到文件` 只出现在本单新文件里）；`worktree-lifecycle-req-20261125-005`、`parked-flag-layout-bug-20261126-008` 只断言工作区会进入合回失败状态，`closeout-failure-reason-bug-20261128-005` 断言的是用例运行红灯时的原因——这些行为本单都不改。因此**没有需要修订的既有用例**，本轮没有修改任何既有测试。

**运行命令**（在项目根执行）：

```bash
# 本单用例
node --test scripts/tests/bin/agent/deleted-case-file-bug-20261129-003.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/bin/agent/deleted-case-file-bug-20261129-003.test.mjs --max-warnings 0
```

**当前红绿结果**（分析阶段，工作区提交 81bc03ab）：5 条里 SC-01、SC-02 红灯（都是原因文字的断言失败，不是装配失败），3 条护栏绿灯；lint 0 错误 0 警告。

**环境装配说明**：atb 经 lite 虚拟 node 子进程执行真实入口；Git 走内存 Git（`t_install` 自 `lite-cmd-git`）；「别的条目在 dev 上删除文件」用真实 `git rm` + `git commit` 在内存仓库的 dev 上完成，所以删除提交号是真实可查的。唯一的替身是关联用例子进程（`node --test`）——它一律返回通过的 TAP，因为本单验证的是「登记的文件还在不在」这一步，与用例本身跑不跑得过无关。

**未覆盖范围**：

- EXPECT-02（合回后复验）：复验开始前会先核对主工作区是否仍停在本次合回的提交上，dev 一被推进就先被拦成「复验待处理」，走不到登记解析。分析阶段找不到能稳定构造的黑盒路径，所以没有用例，也没有登记引用块。开发实现时请让复验与合回前共用同一段判定与文案，并在测试报告写明未经自动化验证。
- 批量回执路径、人工确认后的合回重试：都经过同一个合回函数（`i_mergeBack`），SC-01 验证的就是这个入口，但没有单独端到端驱动。
- 取消、超时、竞态：本单的判定是一次同步的 Git 查询，不引入等待或后台任务，没有适用的分支。

## 具体用例

### EXPECT-01 登记文件被 dev 删除时，合回前拦下并给出可照做的指引

#### 正常流程（对用户而言的日常路径）

##### SC-01 登记文件被 dev 删除时拦下合回并给出交回分析的指引

- 对应预期：EXPECT-01 的主场景，与 README 的复现步骤一致。
- 前置数据：dev 基线提交里有三个测试文件 A、B、C 和登记了三条用例（testKept / testRemoved / testRemovedToo）的用例文档；一条已计划条目。
- 真实入口操作：`atb claim` → `atb status planned`（退回已计划）→ 在 dev 上 `git rm B` 并提交 → 重新 `atb claim` → `atb report --summary …`。
- 预期与观测位置：
  - 合回前后的 dev 最新提交号相同（Git 直接读）；工作区记录 `state` 为 `merge-failed`，工作区目录仍在。
  - 记录的短原因包含 B 的相对路径、`testRemoved`、删除提交号前 7 位、`atb return-analysis <单号>`；不含「无法运行关联用例」；不超过 200 字。
  - 记录的完整原因（errorFull）同样包含这四项。
  - report 退出码 0；条目状态文件里 `agentCompletedAt` 已写入（上报完成、进入待测试）；命令输出含 `atb return-analysis <单号>`。
- 实际文件/方法：

```code-ref-js
{ "path": "scripts/tests/bin/agent/deleted-case-file-bug-20261129-003.test.mjs", "method": "testDeletedOnDevBlocksMergeWithGuidance" }
```

##### SC-02 多个登记文件被 dev 删除时短原因列得下的逐条列出、完整原因列全

- 对应预期：EXPECT-01「多个文件被删时按登记顺序列出；短原因放不下写明另 N 条；完整原因列全」。
- 前置数据：同 SC-01。
- 真实入口操作：退回已计划后，别的条目在 dev 上先后删除 B、C 并各提交一笔；重新认领后 `atb report`。
- 预期与观测位置：dev 不前进、记录为 `merge-failed`；短原因不超过 200 字，先列出 B（路径、方法、删除提交），C 列得下就列出，列不下要写明「另 1 条」，并保留 `atb return-analysis <单号>`；完整原因列出 B、C 两个文件和各自的删除提交、两个方法名，且不含仍在 dev 上的 `testKept`。
- 实际文件/方法：

```code-ref-js
{ "path": "scripts/tests/bin/agent/deleted-case-file-bug-20261129-003.test.mjs", "method": "testMultipleDeletedFilesListedInFullReason" }
```

#### 异常流程

EXPECT-01 的异常分支就是 EXPECT-03 列出的「不属于被 dev 删除」几种缺失，它们属于现有行为，用护栏用例守住，不登记。

### EXPECT-02 合回后复验采用相同判定和指引，并说明代码已合回

本组没有可执行用例，原因见统计部分的「未覆盖范围」。

### EXPECT-03 其他缺失照旧报错，不被误判为「被 dev 删除」

本组三条都是现有行为，只作护栏、不登记。文件里对应的方法名：`testGuardSelfDeletedFileKeepsPlainError`（本单自己删了登记文件：上报被用例保护检查拦下，不给本单的交回分析指引）、`testGuardNeverExistedPathKeepsPlainError`（路径从未存在：「未找到文件」）、`testGuardRenamedMethodKeepsPlainError`（方法被改名：「未找到方法」）。
