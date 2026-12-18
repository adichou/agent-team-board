# 测试用例 — BUG-20261218-018 worktree-cleanup 命令恒报成功且退出码为 0

本单是 BUG-20261218-013 合回后的补修：24 条失败背后是同一个产品回归（`atb worktree-cleanup` 的调用处漏 `await`，拿到 Promise 当结果），另有 7 条是测试夹具没跟着 013 的构建同源校验与收口锁修复适配。本文先给新登记的红灯用例（直接钉住命令行行为），再按「已确认用例修订登记」口径逐条登记开发轮要做的既有用例修订。

## 用例统计

**总数：4 例新登记的真实行为用例，当前均为红灯（缺陷在主干，尚未修复）；修复后在测试正文零改动的前提下全部转绿（已在 2026-12-18 分析轮用独立 /tmp 副本加 `await` 验证）。** 没有占位用例。

测试文件只有一个：`scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs`。用例都从 Agent 命令行入口（`i_createMockAgent` 经宿主终端工具）驱动真实 `atb worktree-cleanup`，Git 走内存 Git，项目数据只落 lite 内存卷；断言只看命令行出口（stdout / stderr / 退出码）与看板运行数据的独立事实（工作区记录文件、确认挂起账本），不 Mock 业务步骤。

| 期望行为编号 | 对应用例 | 数量 |
| --- | --- | --- |
| EXPECT-01 命令如实回报结果：失败非 0 退出，无清理记录给提示而非崩溃 | SC-01、SC-02、SC-03 | 3 |
| EXPECT-02 清理成功后的确认闭环照常触发 | SC-04 | 1 |

**实际运行命令**（在条目工作区根目录执行）：

```bash
node --test scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs
npx eslint scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs
```

**红绿证据（2026-12-18 分析轮实测）**：当前主干 4 例全红——SC-01/SC-02 以「进程以未处理 Promise 拒绝崩溃」判负（命令先打印伪成功再崩溃），SC-03 实际退出码 0（期望 1），SC-04 `--json` 输出 `{}`、确认挂起停留在 waiting；在 /tmp 独立副本仅给 scripts/atb.mjs:579 加 `await` 后 4 例全绿、lint 0 错误 0 警告，证明用例对修复敏感且不约束实现形态。验收基线：修复合回后本文件 4 例全绿，且下方登记的 31 条既有用例（24 条随本单修复、7 条随修订适配）全部通过。

## 已确认用例修订登记（2026-12-18 分析轮，修订由开发轮执行）

013 合回带来的 7 条测试适配属已确认用例修订。分析轮按本单范围约定不改这 31 条既有测试的任何代码，此处逐条登记修订方案与前后差异，作为开发轮执行的依据；同时已同步各所属条目的用例文档（同名「用例修订登记」节）。

前 6 条（序号 1～6）的共同背景：013 新增的构建同源校验（scripts/lib/build-consistency.mjs）把「清单名为 agent-team-board 且有 scripts/atb.mjs」的项目根判为 ATB 构建本体；测试夹具的 package.json 复制自仓库（name 恰为 agent-team-board），于是走了本体分支；「同一 git 仓库放行」宽限靠 `git rev-parse --git-common-dir`，litenvi git mock 不支持该参数、两侧均取 null，宽限失效 → 合回被拒、上报看似成功但收口挂起、报告没有落到看板目录。修法：夹具清单的 name 覆盖为非 agent-team-board 的名字，走普通项目分支（端口探测不到承载服务即放行，EXPECT-03 降级口径）。**改动只落在夹具装配 helper 里，用例体与断言零改动**——已确认用例保护按用例体逐字对照，这类修订不会命中用例级对照。已逐一实证：把 4 个文件各复制为临时副本、仅改清单 name 后单跑，全部用例通过（9/9、16/16、24/24、6/6），断言意图不受影响（它们测的是上报与报告落盘，不是构建校验）。真实项目不受此问题影响：名字不同的普通项目走端口探测分支；条目工作区向主仓收口时真实 git 下是同一仓库，宽限放行。

| 序号 | 所属条目 | 用例编号与名称 | 实际文件与改动点 | 修订类型 | 原因 | 前后差异 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | REQ-20261201-003 | SC-01 规格都有对应用例时上报通过并说明映射核对结果；SC-04 补齐用例文档后重新上报读取新提交并通过 | scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs 夹具装配写 package.json 处（约 186 行） | 夹具适配，断言不变 | 夹具被判为 ATB 构建本体，合回被拒：SC-01 报告文件未落盘（ENOENT）、SC-04 收口挂起未提交 doc 组 | 前：`JSON.parse(仓库package.json)` 原样展开（name=agent-team-board）；后：同一展开加 `name: 'fixture-sample-project'` 覆盖 |
| 2 | REQ-20261125-004 | SC-01 开发新增用例未登记时上报被拦下，补登记后重新上报成功；SC-04 没有新增用例时上报照常成功并说明登记检查通过 | scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs 夹具装配的 litenvi 分支（约 160 行） | 夹具适配，断言不变 | 同上（仅 litenvi 变体中招；非 litenvi 变体本就是 `name: 'demo'`，不动） | 前：litenvi 分支复制仓库清单原样（name=agent-team-board）；后：同一展开加 `name: 'fixture-registration-project'` 覆盖，与非 litenvi 变体的既有写法对齐 |
| 3 | REQ-20260916-008 | 用例 12「3.1 有效豁免行放行并报告豁免编号」（testValidExemptionPassesAndReportsId） | scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs 两个夹具根的清单写入处（约 190、226 行） | 夹具适配，断言不变 | 同上 | 前：两处复制仓库清单原样；后：两处各加 `name: 'fixture-nodc-project'` 覆盖 |
| 4 | BUG-20261129-004 | SC-05 登记稿未提交时完善后开发收口合回不再冲突 | scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs 夹具装配写 package.json 处（约 132 行） | 夹具适配，断言不变 | 同上 | 前：复制仓库清单原样；后：同一展开加 `name: 'fixture-autoplan-project'` 覆盖 |
| 5 | BUG-20261202-007 | SC-13 中断后再次复验可完整走完（testReverifyAfterInterruptCompletes） | scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs SC-13 用例体 | 用例体修订（模拟补全），断言意图不变 | 013 顺带修复了异步收口锁「Promise 建立即释放」的旧缺陷，锁现在被正确持有；SC-13 模拟服务重启却没有真正结束第一实例，它遗留的复验任务（停在 lint 闸门）合法持有收口锁，第二实例的新复验被拒、任务落 failed | 前：仅用 ps 哨兵让第二实例把旧任务标为 interrupted，第一实例进程一直存活；后：在旧任务标记 interrupted 之后、发起再次复验之前，从收口锁文件（runtime/workspaces/<ID>.closeout.lock）读持有者 pid，经 litenvi 公开门面 liteProcess.kill 真正结束第一实例并确认锁持有者已死（ESRCH）——与真实重启一致，锁按持有者已死接管，新任务完整走完并清理。断言全部保留：新任务通过并清理记录、账本旧 interrupted / 新 done、产生新任务 |

第 5 条的两案取舍说明：备选「夹具显式接管残留收口锁」（改写或删除锁文件）不采纳——真实重启后锁文件仍留在盘上，接管靠「持有者已死」判定（core-base.mjs f_lockHolderIsDead，ESRCH 接管）；真杀实例让模拟与生产同路径，锁文件与接管机制都被真实覆盖，litenvi 提供公开的 liteProcess.kill（虚拟 kill 命令 → 进程表信号原语），且虚拟 node 执行里 `process.kill` 路由到同一进程表，接管判定与生产行为一致，无能力缺口。若开发轮实测发现锁内持有者 pid 与进程表登记不符等装配意外，退而改用「锁文件持有者改写为已不存在的 pid」的夹具接管口径，断言不变——此退路需在报告里说明实测证据。

第 5 条的用例保护对照提示：SC-13 修订落在用例体内，开发轮上报时「已确认用例保护」的用例级对照会把 SC-13 列为被修改用例（对照基准是开发认领时留存的前修订版本）。本节登记即该修订的授权依据；被拦时按既有机制人工核对放行或经 return-analysis 走一轮确认，不要为绕开检查改弱断言。

## 待人工确认

**git 不可用时同仓合回被误拒的边界（诊断时发现，不在本批 31 条内，本单不修）**：013 的「同一 git 仓库放行」宽限依赖 git 可用；生产环境 git 不可用时，`f_sameGitRepo` 两侧取 null、宽限失效，条目工作区构建向主仓的合法合回会被按「构建不一致」拒绝（fail-closed）。本单评估后不纳入，理由：合回流程本身就依赖 git（校验被拒与后续 git 命令失败殊途同归，都没有 dev 写入），实际损失是「拒绝原因文案失真」，不是功能性回归；而修法涉及取舍——区分「git 不可用」与「非仓库」后放宽（fail-open，异构构建误操作的风险面变大）还是维持拒绝、只把文案改为「git 不可用，无法核验同源」（fail-closed，保守），需要产品决策。请人工确认：另行登记 / 并入后续版本 / 维持现状只改文案。

## 具体用例

### EXPECT-01 命令如实回报结果：失败非 0 退出，无清理记录给提示而非崩溃

对应 README 期望行为（规格）EXPECT-01。三种命令行形态分开钉：人读输出的拒绝（SC-01）、`--json` 的拒绝（SC-02）、失败形态的如实回报（SC-03）。

#### 正常流程

（无——EXPECT-01 全部是异常反馈形态；成功形态归 EXPECT-02。）

#### 异常流程

##### SC-01 无清理记录时如实拒绝并提示，不伪报成功

- 对应预期：EXPECT-01（无清理记录分支，人读输出）。
- 前置数据：内存卷项目里一条从未认领的已计划条目（无工作区记录、无清理记录）。
- 入口操作：模拟 Agent 执行 `atb worktree-cleanup REQ-20261008-001`。
- 预期：退出码 1；stderr 说明「该条目没有待重试的合回清理」；stdout 不出现「工作区和临时分支已清理」成功提示（缺陷现场：命令先打印成功行再以未处理 Promise 拒绝崩溃）。
- 独立观测：agent 终端结果的 code / out / err 三面；不依赖任何回显之外的状态。
- 实际文件/方法：`scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs` → `testNoCleanupRecordRefusesWithoutSuccessLie`。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs",
  "method": "testNoCleanupRecordRefusesWithoutSuccessLie"
}
```

##### SC-02 无清理记录时 --json 不输出空成功对象

- 对应预期：EXPECT-01（无清理记录分支，`--json` 输出）。
- 前置数据：同 SC-01。
- 入口操作：模拟 Agent 执行 `atb worktree-cleanup REQ-20261008-001 --json`。
- 预期：退出码 1；stdout 不输出任何伪成功结果（缺陷现场输出 `{}`）；stderr 说明「该条目没有待重试的合回清理」。
- 独立观测：同 SC-01。
- 实际文件/方法：同文件 → `testNoCleanupRecordJsonRefusesCleanly`。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs",
  "method": "testNoCleanupRecordJsonRefusesCleanly"
}
```

##### SC-03 清理失败时如实回报原因并非 0 退出

- 对应预期：EXPECT-01（清理失败分支）。
- 前置数据：走到「已合回、复验失败待处理」（认领 → 登记用例 → 上报，主工作区首次复验失败）；dev 上提交修复使重新复验具备通过条件；再往条目工作区写一笔不在清理清单里的未交付文件（src/extra.js），让清理在「工作区存在未交付的改动」核对处失败。
- 入口操作：模拟 Agent 执行 `atb worktree-cleanup REQ-20261008-001 --at-current`（人读输出）。
- 预期：退出码 1；stdout 带出「清理待处理」与「未交付的改动」原因、不出现成功提示；工作区记录保留 cleanup-pending 待重试（缺陷现场：退出码 0、打印复验通过的成功行）。
- 独立观测：命令出口 + 工作区记录文件（runtime/workspaces/<ID>.json 的 state 字段）。
- 实际文件/方法：同文件 → `testFailedCleanupReportsReasonAndExitsNonZero`。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs",
  "method": "testFailedCleanupReportsReasonAndExitsNonZero"
}
```

### EXPECT-02 清理成功后的确认闭环照常触发

对应 README 期望行为（规格）EXPECT-02。清理成功（在当前 dev 上复验通过、工作区与临时分支清理）时，等待人工确认提交的挂起应被关闭——这是命令行调用处补上 `await` 之后才能恢复的下游闭环（`result.verifiedCloseout && !result.reason` 才会触发 i_resolveConfirmAfterMerge）。

#### 正常流程

##### SC-04 清理成功后关闭待人工确认提交的挂起

- 对应预期：EXPECT-02。
- 前置数据：同 SC-03 的「已合回、复验失败待处理」现场 + dev 修复提交；确认挂起账本播种一条 develop 类 waiting 记录（runtime/confirms/confirms.json，按 i_declareCommitConfirm 的记录形态构造最小现场，代表此前上报挂起待人工确认提交）。
- 入口操作：模拟 Agent 执行 `atb worktree-cleanup REQ-20261008-001 --at-current --json`。
- 预期：`--json` 输出真实结果对象（status=committed、无 reason）；确认挂起账本该条目置为 resolved 并留痕确认文档（runtime/confirms/confirmations/<ID>.md）；工作区记录随清理删除（缺陷现场：`--json` 输出 `{}`、挂起停留在 waiting、尽管清理动作本身已执行）。
- 独立观测：命令出口 + 确认账本 + 确认文档 + 工作区记录文件四面互证。
- 实际文件/方法：同文件 → `testSuccessfulCleanupResolvesPendingConfirm`。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs",
  "method": "testSuccessfulCleanupResolvesPendingConfirm"
}
```

#### 异常流程

豁免专用用例：EXPECT-02 的异常分支（确认账本没有挂起记录时的幂等、清理失败时挂起保持 waiting）已由 EXPECT-01 的 SC-03 与既有用例覆盖——SC-03 断言失败现场保留 cleanup-pending；既有 closeout 确认闭环用例（worktree-lifecycle 的 SC-POST-REPORT 系列）覆盖挂起的其余生命周期，本单不重复登记。

## 未覆盖范围

- 第一类修复对「清理动作本身仍会执行」的既有覆盖（worktree-lifecycle、worktree-reverify、worktree-cleanup-release、closeout-lock-dead-holder 四个文件的 24 条既有用例）不在本文件重复登记：它们是已确认用例，随本单修复转绿即可，修法（调用处加 await）不改变它们的输入与预期。
- 第二类、第三类的 7 条既有用例修订的逐条说明见上方「已确认用例修订登记」，不在本文件展开用例正文。
- 「git 不可用时同仓合回被误拒」边界本单不登记用例（见「待人工确认」）。
