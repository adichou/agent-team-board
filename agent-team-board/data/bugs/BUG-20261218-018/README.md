# BUG-20261218-018 BUG-20261218-013 合回后 worktree-cleanup 命令恒报成功且退出码为 0，主干全量测试新增 31 条失败

- 状态：submitted（待人工接受）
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
2. 预期是报「无清理记录」并非 0 退出；实际是进程崩溃。

**测试适配**
1. 执行 `npm test`，31 条失败，清单见下。

## 根因

全部来自 BUG-20261218-013（提交 39ee05b7c）。BUG-20261218-011 与 005 经逐项核实与本批失败无关。

**第一类：产品回归，24 条**

013 把收口锁 `f_withCloseoutLock` 改成了异步（`Promise.resolve().then(action).finally(...)`），但它的同步包装 `i_retryWorktreeCleanup`（scripts/lib/worktree.mjs 约 1394 行）的调用方 scripts/atb.mjs 约 579 行没有加 `await`。命令行拿到的是一个 Promise 就当成结果打印了，所以永远显示成功、退出码永远 0；action 抛错时没有人接，变成未处理的拒绝，进程崩溃。

清理动作本身仍会在 Promise 里执行，坏的是结果回报、退出码和确认闭环。

涉及用例：
- scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs：17 条
- scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs：5 条（SC-01～05）
- scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs：1 条（SC-09）
- scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs：1 条（SC-1）

**第二类：测试适配，6 条**

013 的构建同源校验把测试夹具项目误判成了 ATB 构建本体。夹具的 package.json 是从仓库复制的，name 就是 `agent-team-board`，里面还有 scripts/atb.mjs 桩。013 的放行规则是「同一个 git 仓库的检出一律放行」，靠 `git rev-parse --git-common-dir` 判断，而测试环境里 git 是模拟的，不支持这个命令，两侧都拿到空值，于是合回被拒、上报看着成功但收口挂起、报告没有落到看板目录。

真实项目不受影响：名字不同的普通项目走端口探测分支，没有承载服务就放行；条目工作区向主仓收口时，真实 git 下是同一个仓库，会放行。

涉及用例：
- scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs：2 条（SC-01、SC-04）
- scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs：2 条（SC-01、SC-04）
- scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs：1 条（用例 12）
- scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs：1 条（SC-05）

**第三类：测试适配，1 条**

scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs 的 SC-13。013 顺带修掉了一个旧缺陷：异步收口锁过去在 Promise 一建立时就释放了，现在锁被正确持有。这条用例模拟服务重启，但没有真正结束第一个实例，它遗留的任务合法地持有锁，第二个实例的复验被「锁被占用」拒绝。真实重启场景下持有者进程已死，锁会被接管，流程正常。产品行为反而更正确了。

## 期望行为

- 第一类：`atb worktree-cleanup` 如实回报结果，失败时非 0 退出并给出原因，没有清理记录时给出提示而不是崩溃；清理成功后的确认闭环照常触发。修法是在调用处加 `await`。
- 第二类：4 个夹具文件把 package.json 的 name 改成不是 `agent-team-board` 的名字，让它们走普通项目的分支。
- 第三类：用例改成真正结束第一个实例，或在夹具里显式接管残留的收口锁。断言意图不变。
- 修完后主干全量测试只剩 litenvi 那一条已知失败（litenvi-node 1.2.0 缺 `liteTimer.t_pendingCount`），以及 BUG-20261218-017 范围内的用例。

## 诊断时发现的一个边界

013 的放行规则依赖 git 可用。生产环境里如果 git 不可用，同一个仓库的合法合回会被当成不同源而拒绝。这不造成本批失败，是否处理由分析轮评估后决定。
