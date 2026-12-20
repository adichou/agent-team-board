# BUG-20261218-018 BUG-20261218-013 合回后 worktree-cleanup 命令恒报成功且退出码为 0，主干全量测试新增 31 条失败

- 状态：accepted（当前与后续状态以看板为准）
- 归属：BUG-20261218-013 的收口疏漏（该单已合入，补修另立本单）
- 创建：2026-12-18T10:55:29.471Z
- 来源：BUG-20261218-017 开发轮在工作区跑全量测试时发现，经只读诊断定因后登记

## 现象

BUG-20261218-013 合回 fix-timer 后，主干全量测试新增 31 条稳定失败（08:35 的全量测试里这些套件还是绿的）。其中 24 条背后是一个真实的产品回归：

`atb worktree-cleanup` 命令（包括 `--json` 和 `--at-current`）不管实际结果如何，总是打印「✓ 工作区和临时分支已清理」或 `{}`，退出码总是 0。清理动作失败时它也报成功；条目没有清理记录时，命令不报错而是直接崩溃（未处理的 Promise 拒绝）。清理成功后本该触发的「合回后确认闭环」也不再触发。

其余 7 条是测试夹具没有随 013 的新校验适配，产品行为没问题。

## 复现步骤

**产品回归**
1. 在 fix-timer 主干（013 合回之后）执行 `atb worktree-cleanup <一个没有清理记录的条目>`。
2. 预期是报「无清理记录」并非 0 退出；实际是进程崩溃（先打印伪成功再以未处理 Promise 拒绝退出）。

**测试适配**
1. 执行 `npm test`，31 条失败，清单见下节与 test-cases.md。

## 根因（2026-12-18 分析轮逐项核实）

全部来自 BUG-20261218-013（提交 39ee05b7c）。BUG-20261218-011 与 005 经逐项核实与本批失败无关。31 条失败已在主干当前状态逐条复现，与登记清单完全一致：24（第一类，四个 bin/agent 文件 17+5+1+1）+ 6（第二类，四个 bin/tasks 文件 2+2+1+1）+ 1（第三类，SC-13）。

**第一类：产品回归，24 条**

013 把收口锁 `f_withCloseoutLock` 改成了异步（`Promise.resolve().then(action).finally(...)`，scripts/lib/worktree.mjs 约 1351 行），但它的同步包装 `i_retryWorktreeCleanup`（scripts/lib/worktree.mjs 1394 行，函数本身仍声明为同步、返回值变成了 Promise）的调用方 scripts/atb.mjs 579 行没有加 `await`。命令行拿到的是一个 Promise 就当成结果打印了（`JSON.stringify(Promise)` 恒为 `{}`，`result.reason` / `result.verifiedCloseout` 恒为 undefined），所以永远显示成功、退出码永远 0；action 抛错时没有人接，变成未处理的拒绝，进程崩溃；成功后的确认闭环（`i_resolveConfirmAfterMerge`）因 `result.verifiedCloseout` 取不到而不再触发。

清理动作本身仍会在 Promise 里执行，坏的是结果回报、退出码和确认闭环。

**漏 await 全量排查结论**：013 一共把六处生产入口改成了 async——`i_mergeBack`、`f_mergeBack`、`i_closeoutManualReport`、`i_retryAutoCommit`、`f_withCloseoutLock`（锁包装，另 `f_mergeBackAsync` 本就是 async）。逐一核对全部生产调用点：`i_mergeBack`（manual-closeout.mjs:75、batch.mjs:742、batch.mjs:915）、`i_mergeBackAsync`（manual-closeout.mjs:171、confirm-store.mjs:768）、`i_closeoutManualReport`（atb.mjs:662）、`i_retryDeferredMergeBack`（cron-tasks.mjs:787）、`i_retryAutoCommit`（atb.mjs:2224、batch.mjs:1574）、`i_retryWorktreeCleanupAsync`（server.mjs:2786）**全部已有 await**；`i_releaseWorktreeCleanup` 未被异步化（自管锁的同步函数，atb.mjs:567 与 server.mjs:4164 两个调用点无需 await）。**scripts/atb.mjs:579 是全仓唯一漏 await 的调用点**，24 条失败全部经它（CLI worktree-cleanup 路径）产生。修法就是在这一个调用处加 `await`，无其他实例需要一并处理。

涉及用例：
- scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs：17 条（SC-POST-REPORT-03～08 及「注销工作区后」系列 11 条）
- scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs：5 条（SC-01～05）
- scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs：1 条（SC-09）
- scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs：1 条（SC-1）

**第二类：测试适配，6 条**

013 的构建同源校验（scripts/lib/build-consistency.mjs `f_isAtbBuildRoot`）把测试夹具项目误判成了 ATB 构建本体：夹具的 package.json 从仓库复制，name 恰为 `agent-team-board`，且夹具有 scripts/atb.mjs 桩。013 的放行规则是「同一个 git 仓库的检出一律放行」，靠 `git rev-parse --git-common-dir` 判断，而测试环境里 git 是模拟的、不支持这个命令，两侧都拿到空值，「同仓放行」失效，于是合回被拒：上报看似成功但收口挂起、报告没有落到看板目录。真实项目不受影响：名字不同的普通项目走端口探测分支，没有承载服务就放行；条目工作区向主仓收口时，真实 git 下是同一个仓库，会放行。

修法已实证：分析轮把 4 个测试文件各复制为临时副本、仅把夹具清单 name 覆盖为非 agent-team-board 的名字后单跑，全部用例通过（9/9、16/16、24/24、6/6），用例断言意图不受影响——它们测的是上报与报告落盘，不是构建校验。夹具改动只落在装配 helper 里，用例体零改动。

涉及用例与修法（逐条前后差异见 test-cases.md「已确认用例修订登记」，开发轮执行）：
- scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs：2 条（SC-01、SC-04）——夹具清单加 name 覆盖
- scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs：2 条（SC-01、SC-04）——litenvi 变体分支加 name 覆盖（非 litenvi 变体本就是 `name: 'demo'`，不动）
- scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs：1 条（用例 12「3.1 有效豁免行放行并报告豁免编号」）——两个夹具根都加 name 覆盖
- scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs：1 条（SC-05）——夹具清单加 name 覆盖

**第三类：测试适配，1 条**

scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs 的 SC-13。013 顺带修掉了一个旧缺陷：异步收口锁过去在 Promise 一建立时就释放了，现在锁被正确持有。这条用例模拟服务重启，但没有真正结束第一个实例，它遗留的复验任务（停在 lint 闸门）合法地持有收口锁，第二个实例的新复验被「锁被占用」拒绝、任务落 failed（实测账本终态 `failed:<taskId>`）。真实重启场景下持有者进程已死，锁按 ESRCH 接管（core-base.mjs `f_lockHolderIsDead`），流程正常。产品行为反而更正确了。

修法（二选一已定）：**用例改成真正结束第一实例**。在旧任务标记 interrupted 之后、发起再次复验之前，从收口锁文件读持有者 pid，经 litenvi 公开门面 `liteProcess.kill` 真正结束第一实例并确认锁持有者已死——与真实重启一致，锁文件仍留盘、按持有者已死接管，断言意图不变。备选「夹具显式接管/改写残留锁文件」不采纳：它绕开或伪造接管机制，不如真杀实例忠实（理由与退路详见 test-cases.md 修订登记第 5 条）。

## 期望行为（规格）

### EXPECT-01 命令如实回报结果：失败非 0 退出，无清理记录给提示而非崩溃

`atb worktree-cleanup` 的人读与 `--json` 两种形态都如实回报：清理失败时退出码 1 并带出原因（如「清理待处理：工作区存在未交付的改动」），不出现成功提示；条目没有清理记录时退出码 1、stderr 说明「该条目没有待重试的合回清理」，不打印成功行、不以未处理 Promise 拒绝崩溃。修法：scripts/atb.mjs:579 调用处加 `await`（全仓唯一一处，见根因排查结论）。验收：test-cases.md SC-01、SC-02、SC-03，加上第一类 24 条既有用例全部转绿。

### EXPECT-02 清理成功后的确认闭环照常触发

清理成功（在当前 dev 上复验通过、工作区与临时分支清理）且存在等待人工确认提交的挂起时，`i_resolveConfirmAfterMerge` 照常触发：挂起置为 resolved、留痕确认文档。数据与行为不能改变的部分：清理动作本身照旧执行（工作区删除、记录删除、复验结论落盘），退出码与输出契约不变。验收：test-cases.md SC-04。

（第二、三类无新行为预期：7 条既有用例按上方登记的修订适配后恢复通过，断言意图不变；不属于本单新登记用例的验收面。）

## 界面展示

不涉及界面改动：本单修复的是 `atb worktree-cleanup` 命令行的结果回报（stdout / stderr / 退出码）与确认闭环触发，看板页面无任何布局、控件或文案变化。

## 验收说明

1. **新红灯用例转绿**：`node --test scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs` 4 例全过（当前全红），且测试正文零改动——用例已用 /tmp 独立副本加 `await` 预验证对修复敏感、不约束实现形态。
2. **31 条既有用例恢复通过**：第一类 24 条随 `await` 修复转绿；第二类 6 条与第三类 1 条按 test-cases.md「已确认用例修订登记」执行夹具/用例适配后转绿，断言意图与强度不变（夹具改名已经临时副本实证）；若某条必须改断言才能过，单独列出并说明，不得擅自改。
3. **修法范围**：产品代码只改 scripts/atb.mjs:579 一处（加 `await`）；不加 lint 规则、不动构建校验模块、不动 litenvi 依赖。
4. **主干全量基线**：修复合回后 `npm test` 只剩已知失败——litenvi-node 1.2.0 缺 `liteTimer.t_pendingCount` 那一条，以及 BUG-20261218-017 范围内的用例。

## 复工要点（2026-12-18 交回分析轮补记）

开发轮上报曾被「已确认用例保护」拦下，点名 SC-13 被修改：SC-13 的修订登记在本轮分析文档里早已写明，但测试正文的改动发生在开发认领之后，认领时留的对照基线仍是旧版，用例级对照因此对不上。已经 `atb return-analysis` 交回分析并完成本轮收口，处理方式如下。

**代码无需再改**：停放现场（书签 `atb/parked/BUG-20261218-018`，提交 a54736cd4）里的修复与适配已全部就位并验证通过——atb.mjs 的 `await`、4 个测试文件的夹具 name 覆盖、SC-13 真杀第一实例、4 条新红灯用例。复工时不要再动这些已修订用例的正文（尤其 SC-13 与 4 个夹具文件），也不必重跑全量。

复工步骤只有四步：

1. **重新认领**（`atb dev` 领取本单）：认领会把 SC-13 等修订版测试重留为对照基线，之后上报的用例级对照即可通过——这正是本轮交回分析的目的。
2. **同步主干**：把 fix-timer 合入条目工作区分支（停放前已合并过一次，重新认领后再确认一次即可）。
3. **lint 与关联用例**：`npm run lint` 加本单关联用例（4 条新用例文件 + 5 个被修订的既有测试文件），应全绿、0 错 0 警。
4. **上报**（`atb report`）：上报说明里引用本单 test-cases.md「已确认用例修订登记」作为 SC-13 等改动的授权依据；若保护再次拦下，按登记走人工核对放行。

本轮只读复核证据（2026-12-18）：4 条新用例 4/4 绿、SC-13 所在文件 8/8 绿、本单涉及 7 个代码文件 eslint 0 错 0 警，工作树 clean 停在书签提交上。

## 待人工确认

**git 不可用时同仓合回被误拒的边界（诊断时发现，不在本批 31 条内，本单不修）**：013 的「同一 git 仓库放行」宽限依赖 git 可用；生产环境 git 不可用时 `f_sameGitRepo` 两侧取 null、宽限失效，条目工作区构建向主仓的合法合回会被按「构建不一致」拒绝（fail-closed）。评估结论：不纳入本单。合回流程本身依赖 git（误拒与后续 git 命令失败殊途同归，都不会产生 dev 写入），实际损失是拒绝原因文案失真而非功能回归；修法涉及 fail-open（区分「git 不可用」后放宽，异构构建误操作风险变大）与 fail-closed（维持拒绝、只把文案改准确）的取舍，需要产品决策。请人工确认：另行登记 / 并入后续版本 / 维持现状只改文案。

**人工决定（2026-12-18，用户）：不处理。** 不另行登记、不改文案，维持现状。理由：合回本身依赖 git，git 不可用时合回在更早的步骤就会失败，这条放行规则在现实中几乎触发不到；即使触发，结果也只是报错原因不够准确，不影响功能，也不会产生主干写入。此项就此关闭，后续不必再提。
