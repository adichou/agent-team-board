# 设计 — REQ-20261212-001 AI 开发支持三个并发子代理并发开发。

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

AI 开发实时 loop 目前一次只有一个开发子代理在途：`loop next` 预留时就独占项目实施锁 `impl.lock`，前一个子代理交回执前，第二个领取一律被拒。认领即建独立工作区、收口有确定性测试核验之后，「都挤在 dev 上开发」这个并发障碍已经不在了。本单把实施互斥改成计数信号量（至多 N 个在途），并把「合回 dev」从各子代理的收尾里拿出来，改成等在途清零后由合回子代理串行做。

## 方案

**并发度设置（SPEC-01）**：派发设置 `codex.devConcurrency`，整数 1～3，缺省 3。走既有派发设置存储（`scripts/lib/dispatch-store.mjs` 的范围校验同款，非法值被拒）。读取入口是 `scripts/lib/core-base.mjs` 的 `i_devConcurrency`：没设置、超出范围或读取失败都按缺省 3。

**并发领取（SPEC-02）**：并发度 > 1 时不再用单一 `impl.lock`，改为「并发位」——每个在途开发运行在 `runtime/.locks/impl-slots/` 下各占一个文件，位数就是并发上限。容量判断与登记在一把短锁 `impl-sem.lock` 内完成，两个领取同时到达不会一起挤进最后一个名额。已满时 `loop next` 按退出码 0 的 `stop: busy` 返回，notice 写「并发已满（在途 N/并发度 N）」与持有者。认领（`atb claim`）认得并发位：预留到本条目名下的属主直接放行；其他人在此期间的认领照旧被实施互斥拒绝。同一会话同一时刻只认领一个条目：属主已有在途运行时再次 `loop next`，原样返回它已有的预留（中断后重试不会多占一条）。并发位的生命周期与运行一致：交回执、释放预留、任务面板强制收尾都会释放运行自己的那一位；失败待核对（无法确认工作区可继续）照旧把项目标成暂停（写在 `impl.lock` 的 attention 上），新的领取一律被拒。

**并发度 = 1（SPEC-03）**：所有新逻辑都挂在「并发度 > 1」这个条件下。= 1 仍走单一 `impl.lock`、上报即合回、提示词「同一时间只运行一个」与现行 check 口径。

**上报延迟合回（SPEC-04）**：并发度 > 1 时，`run receipt --result reported` 的核对一个不少（证据关联、已确认用例保护、用例登记、规格映射），但不再当场合回：运行账本记 `merge.state = pending`，回执的 `autoCommit.status` 为 `deferred`，工作区现场原样保留，dev 上没有新提交。

**串行合回（SPEC-05/06）**：`loop check` 在「在途为 0 + 无活跃分析 + 有待合回」时给出 `nextAction: mergeback` 与 `mergeQueue`；在途未清或分析活跃时保持 `continue` 并在 notice 写等待原因。合回子代理执行新命令 `atb loop mergeback`：开始前把 loop 置为合回相位（此期间实施信号量被合回占用，`loop next` 被拒），然后逐条调用现行收口合回路径（与 `atb run autocommit` 同一入口 `i_mergeBack`，前面再核对一遍回执口径）。一条失败不阻塞后续，失败原因写进运行账本 `run.merge.reason`，合回清单里可见。全部处理完进入待全量测试相位。

**全量测试（SPEC-07）**：合回完成后 `loop check` 给出 `nextAction: fulltest`。合回子代理在项目根跑一次 `npm test` 并处置红灯，再用 `atb loop fulltest --result pass|fail --summary "摘要"` 留痕；留痕后本轮合回清单归档（计数清零），loop 回 idle，可开新一轮。留痕前不能开新一轮（任务面板「开始新一轮」会被拒并说明原因）。

**观测面（SPEC-08）**：`loop check` 新增 `currents`（在途列表，相位按条目归属呈现 running / reserved）、`counts.pendingMerge`、`counts.mergeFailed`、`mergeQueue`；`status` 增加 mergeback / fulltest，`nextAction` 增加 mergeback / fulltest；`current` 保留为 currents 首项。needs_attention 只保留两处：未认领的预留运行（提示原文与两条命令行收尾写法不变）、异常相位或项目暂停。分析活跃的判定面是 `runtime/refine/runs/` 下未到终态、且不是在等人工确认的分析运行。

**调度提示词**：并发度 > 1 时把「同一时间只运行一个」换成并发纪律，并补上 mergeback → fulltest 两步的动作说明；= 1 时提示词不变。

**开源选型（REQ-20260909-015）**：未引入第三方库。并发位与合回编排都是对本项目既有运行账本、锁文件的薄层扩展（文件读写与判定）；常见的并发控制库（进程内异步限流）解决不了「跨进程、按运行账本持久化」的并发度，无合适库，故自研。未使用开源库，不创建 licenses.md。

## 风险与边界

- **领取进程崩溃**：已登记运行编号的并发位按运行账本是否在途判定；未登记运行编号的并发位 60 秒后按失效清理，并在下一次占用时顺手删除，不会永久占位。
- **合回中途崩溃**：loop 可能停在合回相位，重新执行 `atb loop mergeback` 会接着处理仍为 pending 的条目；已进 dev 的提交不重复（现行合回路径幂等）。
- **任务面板**仍是单运行视图（`current` = 首项在途），多在途与合回相位的面板展示不在本单范围。
- **缺省并发度 3 的存量影响**：老项目升级后默认进入并发模式，「上报即合回」变成「上报待合回」，必须走合回子代理才会进 dev。这是本单规格的直接结果，也是下方交回分析的主要原因之一。

## 实施记录（2026-12-12，首轮开发后交回分析）

改动文件：`scripts/lib/core-base.mjs`（并发度读取、并发位、运行是否在途）、`scripts/lib/core.mjs`（认领放行并发位属主；并发位在途时拒绝其他认领）、`scripts/lib/dispatch-store.mjs`（`devConcurrency` 设置与范围校验）、`scripts/lib/batch.mjs`（信号量占用、延迟合回、loop check 重写、`loop mergeback` / `loop fulltest`、提示词）、`scripts/atb.mjs`（两个新子命令与 check 输出）。`npm run lint` 0 错 0 警。

实现已按规格落到代码里，但有两处必须先回到 AI 分析阶段修订，本轮不上报待测试：

1. **本单用例 SC-05、SC-06 的夹具与现行合回路径对不上**。用例的 `f_reportCycle` 把手写的 `test-report.md` 写进 `loop next` 返回的 `itemDir`——领取时工作区还没建，这个目录是看板目录里的条目目录；随后 `atb report` 又把生成的报告写进工作区里的条目目录。合回时现行路径先把看板目录里那份未提交的报告提交到 dev，再同步工作区，工作区里那份内容不同的 `test-report.md` 与它冲突，该条合回失败（「同步 dev 冲突：…/test-report.md」）。已核对这不是本单实现引入的：并发度设为 1、走现行「上报即合回」，同一夹具得到完全相同的冲突与失败回执。建议夹具把手写报告写到认领后的工作区条目目录，或不手写（`atb report` 本就会生成报告）。

2. **缺省并发度 3 会让一批既有用例失败，分析阶段的「用例影响」排查漏掉了**。既有用例在没有任何设置的样例项目里跑，缺省即并发模式，于是 `run receipt --result reported` 不再当场合回；凡是断言「上报即合回」（回执带提交、dev 已推进、合回失败挂起等）的用例都会红。这些是别的条目的已确认用例，开发阶段不能改。需要分析决定：既有用例如何固定在并发度 = 1 下验证现行流程，或调整缺省值。

本单用例执行结果（`node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs`）：SC-01～SC-04 通过，SC-05、SC-06 因第 1 点失败。相关既有用例的对比日志见 `agent-team-board/runtime/dispatch/runs/run-20261212-973/`（`related-tests.log` 为本工作区，`related-tests-baseline-dev.log` 为未改动 dev）。

另：分析阶段留在条目工作区的调试文件 `scripts/tests/bin/tasks/zz-debug-sc03.test.mjs`（未登记、lint 不过）已移出工作区，保存在 `agent-team-board/runtime/dispatch/runs/run-20261212-973/analysis-leftover-zz-debug-sc03.test.mjs`。

## 第二轮分析记录（2026-12-12，交回分析后）

首轮开发交回的两个问题都在用例层面处理，业务源码本轮未改（分析不改实现）。

**1. 本单用例的夹具**：`f_reportCycle` 不再手写 `test-report.md`，改为认领后在工作区写一个实现文件（`src/feat-<会话>.js`，与 worktree-lifecycle 等既有收口用例同口径），报告由 `atb report` 在工作区条目目录生成；样例项目的 `package.json` 改为不含 litenvi-node 的最小清单。修订后本单 6 条用例全部通过（之前 SC-05、SC-06 因报告冲突失败）。

**2. 缺省并发度的存量影响**：结论是**缺省值维持 3，把验证现行流程的既有用例固定在并发度 = 1**。依据是用户原始描述——「本次需求先固定为三个并发子代理」决定了缺省，「如果并发度修改为 1，则保留当前的 AI 开发流程」说明并发度 = 1 就是现行流程的固定写法；这些既有用例断言的正是现行流程（上报即合回、在途互斥、在途未收尾时核对提示待关注），所以它们验证的行为在本单里对应「并发度 = 1 保持不变」。做法是在样例项目装配时写入派发设置 `codex.devConcurrency: 1`（命令行用例在各文件的 `f_world` / `f_mkProject`，页面用例在 AI 开发面板脚手架 `i_openDevelop`），**用例断言一字未改**。逐项清单见 test-cases.md「用例影响」。

这里要提醒人注意的产品影响：老项目升级后没有这个设置时缺省就是 3，自动进入并发模式，「上报即合回」变成「上报待合回」，要等合回子代理执行 `atb loop mergeback` 才会进 dev。想沿用原流程的项目把 `codex.devConcurrency` 设为 1。

**3. 规格的核实**：本轮用临时探针核对了几条没有专用用例的规格，均与规格一致（并发度 = 2 时第三个领取返回「并发已满（在途 2/并发度 2）」；同一会话重复领取原样返回已有预留并带 `resumed`；在途未清时 `atb loop mergeback` 按停止返回「等待在途子代理全部回执后再合回」；留痕前 `loop next` 被拒并提示先留痕；`atb loop fulltest` 的 `--result` 非 pass / fail、缺 `--summary`、不在待全量测试相位时都被拒并说明原因；并发度 = 1 时第二个领取返回「当前执行未收尾」）。探针文件只用于核对，跑完已从工作区删除，不在条目里留存。因为实现已经在工作区里，这些行为现在写用例就是绿灯，按登记口径不能作为红灯用例登记，记在 test-cases.md「未覆盖范围」，建议开发轮补成护栏用例。

**4. 既有用例的验证结果**：命令行分区相关的 8 个文件加本单用例文件共 193 条全部通过。页面分区里 `batch-autocommit`、`batch-commit-confirm-continue` 在脚手架固定后全部通过；另有 5 个页面文件（worktree-records-req、worktree-records-refresh、confirm-continue-async、confirm-runtime-traces、force-closeout）在本条目工作区里仍然失败，失败形态是面板轮询读不到运行、页签点不到，把源码与脚手架临时换回未改动的 dev 版本后同样失败——与 dev 上已修复的 BUG-20261212-006（分层加载合并后页面数据不刷新）一致，本工作区还没合入那次修复。开发轮同步 dev 后需要复跑确认。
