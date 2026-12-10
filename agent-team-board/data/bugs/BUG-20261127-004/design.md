# 设计 — BUG-20261127-004 「确认并继续」授权补交已入库却报「补交失败：summaryNote is not defined」并拒绝确认

> 由 Agent 在 /dev 开发前补充，人可随时批注。本单为分析完善轮：缺陷已被其他单顺带修复，本单交付文档 + 回归用例，无业务改动。

## 引入来源（源单）

- 引入来源：REQ-20261125-005（经 `atb show REQ-20261125-005` 核验真实存在，状态 done）

排查过程：README「排查确认的事实」节定位报错行后，用 `git log -L<行号>:scripts/lib/git-flow.mjs` 追到该行最近的两次改动——

1. `882e8bd6`（2026-11-26 16:03，提交主题含 REQ-20261125-005）：把补交账本的固定附注 `summaryNote: '人工确认补交（…）'` 改为 `summaryNote: summaryNote || '人工确认补交（…）'`（意图：支持调用方自定义附注），但函数签名 `i_supplementCommitForRun({ dataDir, projectRoot, run, include = [] })` 没有声明 `summaryNote`——未定义变量引用就此进入 dev。改动本身的目的（worktree 合回等 REQ-20261125-005 主体能力）与本 Bug 无关，属于顺手改到这一行的伴生缺陷。
2. `089c56f7`（2026-11-27 15:02，提交主题含 BUG-20261013-001）：为「残留锁清理后重试补交」新路径（`confirm-store.mjs` 里 `i_supplementCommitForRun({ ...options, summaryNote: cleanup })`）需要在签名上声明该参数，改成 `include = [], summaryNote = null`——未定义变量错误随之消失。

即：引入与「顺带修复」相隔不到一天，修复方并不知晓自己修掉了本 Bug（其提交信息只写 BUG-20261013-001）。本 design 把这条因果链写清，供人工核对归属。

## 根因分析

**直接原因**：`i_supplementCommitForRun`（scripts/lib/git-flow.mjs）内部调用 `f_writeAutoCommitLedger` 时引用了未声明的标识符 `summaryNote`，每次「补交有提交」的路径都在提交完成之后、写账本之前抛 `ReferenceError: summaryNote is not defined`。

**为什么表现为「提交成功却报补交失败」**：该函数用 try/catch 包住全部逻辑，任何异常都转成 `{ status: 'failed', reason: 错误消息 }` 返回（设计意图是把 git 失败如实带给人工确认面板）。补交提交发生在 try 块内、账本写入之前，所以异常返回时提交已落库——外层 `i_confirmCommitContinue`（scripts/lib/confirm-store.mjs）据此把「补交失败：<错误消息>」写进核验原因并拒绝确认。程序内部异常与真实 git 失败共用同一条出口，没有区分，内部错误文字因此直达界面。

**连带后果**：账本写入被异常打断 → `auto-commit.json` 未落盘、确认记录无补交提交号；文件已入库 → 再次点确认时 `i_plan` 为空走幂等 skipped 分支 → 「0 组补交」闭环，真实补交提交永远挂不到这条记录上。

**为什么测试和 lint 都没拦住**：

- 既有用例在引入前全部通过；引入后 13 条用例立刻转红（2026-11-27 排查实测），说明用例覆盖本身是够的——它们当时确实红了，只是这条 dev 在引入（11-26 16:03）与排查（11-27 凌晨）之间已带着红用例运行了半天，且这 13 条红灯散落在 4 个文件里，与另外 5 条无关红灯混在一起，没有及时归因。
- ESLint 模板（atb-eslint-plugin 工厂）未启用 `no-undef`，静态扫描拦不住「引用了不存在的变量」。

## 现状与剩余工作

当前 dev（`4cb2322d`）上根因已不存在（`089c56f7` 补了参数声明），四项预期行为（README EXPECT-01～04）全部满足，本分析轮实测：

- 引入时失败的 13 条用例全部转绿（4 个测试文件逐一重跑）；
- 复现入口 SC-CF-02 由红转绿；
- 看板无被卡记录，无历史数据迁移需求。

**剩余工作 = 回归锁定，无业务开发**：新增一个黑盒回归用例文件（`scripts/tests/ui/tasks/confirm-supplement-ledger-bug-20261127-004.test.mjs`），断言三方记账一致（确认记录 ↔ auto-commit.json ↔ git 历史）、核验通过且无内部报错泄漏、一次点击闭环。这些断言在引入时点（`6c65f957` 口径）会红、在当前 HEAD 全绿——用例本身即「顺带修复」的验证凭证。因为行为已存在，本单无红灯用例，按分析流程以 `--no-red-tests` 声明回执，待人工核对（声明与实际结果见 test-cases.md）。

## 方案

**开源选型（REQ-20260909-015）**：本单不引入新库、不自研新能力，只补文档与用例。测试沿用项目既有依赖：`litenvi-node`（`file:../litenvi-node`，本地可解析，License 见根 licenses 登记）提供 lite 门面（内存文件系统 / git / 子进程命令替身），`@playwright/test` 1.64.1 的 `expect.poll` 做页面轮询等待，`node:test` + `node:assert/strict` 做断言。无合适现成库可替代「写这条回归用例」本身，故无引入动作，也不创建 licenses.md。

**用例装配要点**（详见 test-cases.md）：

- 沿用 `i_openConfirmation('develop', …)` 既有装配（与 REQ-20261110-002 的 SC-CF-02 同源）：种子 = 一条 waiting 确认记录 + 已入库涉及测试文件 + 一个未入库候选文件；npm/node 经 `mgr.t_defineUserCommand` 显式替身（涉及用例退出码 0），用例结束由 lite 卷复位承接清理；
- git 侧独立观测用 `env.git.i_log()`（基线后真实提交清单，含 hash / subject / paths）与 `i_isCommitted`，不读业务内部状态充当事实；
- 断言全部用 `node:assert`（不依赖 playwright `expect` 判定结果），等待用 `expect.poll` / locator 自动等待，不用裸睡眠。

## 风险与边界

- **同类错误仍可能再进 dev**：`no-undef` 未启用意味着「引用未声明变量」这类缺陷依旧拦不住（本次是第 2 次以「测试红 → 人工排查」方式发现类问题）。启用规则属于验证基建变更，需评估存量误报面后单独立项；本单不改任何 lint 规则或忽略项。
- **「顺带修复」缺少归属留痕**：`089c56f7` 的提交信息只提 BUG-20261013-001，未来回溯「summaryNote 参数是谁、为何加的」只能靠本单文档。本 design 与 README 已写明因果链；人工核对后可考虑在 BUG-20261013-001 或 REQ-20261125-005 的文档里补一句交叉引用（纯文档，不阻塞本单）。
- **用例证明力的边界**：内存世界里的 git、文件、命令都是替身，能证明「补交 → 三方记账一致 → 界面无内部报错」这条链在代码层面成立；真实 git 钩子、真实并发确认、真实 worktree 合回路径的环境差异证明不了（后者由 REQ-20261125-005 自己的用例承载）。无新增取消 / 超时 / 竞态产品约定，沿用既有确认任务行为（verify-async、confirm-multi-instance 承载），本单不重复造。
- **回退风险**：若未来有人改回 `i_supplementCommitForRun` 签名（例如认为 `summaryNote` 参数无用而清理），本单回归用例会立刻转红并明确指出记账断言失败——这正是登记它们的目的；届时按 `atb return-analysis` 退回分析，不在开发里删断言。
