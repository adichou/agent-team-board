# 设计 — BUG-20261128-006 条目上报后退回已计划，「待人工确认提交」挂起记录关不掉，卡住后续所有批次派发

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
- 引入来源：未定位（排查过程：…）
- （登记时暂空：尚未排查）

## 根因分析（分析轮对照代码核实，开发前再复核）

问题出在「退回已计划」的收尾没有处理该条目的提交挂起，分三处：

1. **挂起记录没作废**：`scripts/lib/core.mjs` 的 `i_setStatus` 在 in-progress → planned 时只清空认领者、删除认领锁、释放手工实施占用。确认账本（`runtime/confirms/confirms.json`）里该条目的记录仍是 waiting。而队列守卫（`batch.mjs` 的 `i_checkBatch` / `i_nextItem`、`core.mjs` 的 `i_claim`）只看「有没有 waiting 的提交挂起」，于是继续拦住整个项目。
2. **实施占用上的挂起标记没解除**：批次通道产生挂起时会在 `runtime/.locks/impl.lock` 上打 `attentionKind: 'confirm'` 标记（`batch.mjs` 的 `f_holdConfirmAttention`）。退回已计划只释放 `kind: 'manual'` 的占用，这个标记留着，认领会改报「项目已挂起」。
3. **没有「作废」这个动作**：`confirm-states.mjs` 的状态机早已定义 cancelled 终态和「已作废」文案，过期写回守卫也已把 cancelled 当终态处理，但全项目没有任何入口能把记录置为 cancelled。

引入来源：未定位（排查过程：按 `cancelled`、`i_declareCommitConfirm`、`in-progress → planned` 三个关键词检索 `scripts/lib` 与 `scripts/server.mjs`，未发现把记录置为 cancelled 的代码；提交挂起机制出自 REQ-20260914-001，退回已计划出自 REQ-20260927-003，两者从未在用例里组合过）。

开发轮核验（2026-11-29）：REQ-20260914-001、REQ-20260927-003 都真实存在（`atb list` 可查）。归因沿用分析轮结论——两处机制各自是对的，缺的是两者汇合处的处理，不单独归到某一个单。

## 方案（分析轮给出的方向，细节由开发补充）

目标是让「退回已计划」和「人工解除挂起」都能干净地作废一条提交挂起，并让队列恢复。

- **新增作废动作**（`confirm-store.mjs`）：把 waiting 的提交挂起记录置为 cancelled，追加一条 cancelled 事件（操作者 + 原因），原因、失败原文、历史事件原样保留；记录不归档、不删除。重复作废按幂等处理。只接受提交挂起（kind = develop）；分析挂起拒绝。
- **退回已计划时调用**（`core.mjs` 的 `i_setStatus`，in-progress → planned 分支）：条目名下有 waiting 的提交挂起就调用上面的作废动作；同时解除实施占用上属于该条目的「提交挂起」标记。作废失败时退回整体不生效。`core.mjs` 不能反向引用 confirm-store（现有分层约束），可把作废原语放进 `confirm-states.mjs`（core 已依赖它），或沿用 hold 的接线方式。
- **看板入口**：`server.mjs` 新增 `POST /api/confirms/<ID>/cancel`（核验 / 确认任务运行中返回 409）；前端在确认面板底部加「解除挂起」按钮（仅提交挂起、waiting、非忙态），点击弹确认对话框，成功后刷新清单与看板。文案登记 `i18n.js`，中英文同步。
- **队列恢复**：作废后若队列此前因该挂起被暂停，沿用「确认并继续」成功后的恢复通路（`i_resumeAfterConfirm` 的口径）。

风险与取舍：

- 作废只是「不再阻塞」，不代表提交已完整。条目重新排队后再上报，遗留改动会按既有的「撤单重排遗留基线」逻辑（BUG-20261101-002）归入新一轮的归属待确认，不会静默丢失。
- 退回已计划不可撤销，作废随之不可撤销；人工若想恢复挂起现场，只能重新上报。
- 解除挂起后条目仍停在开发中，由人工决定后续（退回已计划或确认完成）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 作废只表示「不再阻塞」，不代表提交已完整。条目重新排队后再上报，遗留改动按既有的「撤单重排遗留基线」逻辑（BUG-20261101-002）归入新一轮的归属待确认，不会静默丢失。
- 退回已计划不可撤销，作废随之不可撤销；人工若想恢复挂起现场，只能重新上报。
- 面板「解除挂起」后条目仍停在开发中，由人工决定后续（退回已计划或确认完成）。
- 只处理「开发中 → 已计划」这一条边（人工退回、待人工决策复工）。开发中直接交回分析（→ 已接受）不在本单范围。
- 没有用例覆盖、但实现按分析建议做了的分支：核验 / 确认任务运行中解除返回 409、已闭环记录拒绝解除、重复解除幂等、作废落账失败时退回整体不生效、队列此前因挂起被暂停时一并解除、作废后的新一轮声明不与旧记录混淆（EXPECT-04，依赖既有逻辑）。

## 开发落地（2026-11-29，开发轮 zcode-batch-143-3 补充）

这一轮**没有走完收口**。实现已经写完并做了本地验证，但独立工作区里的 atb 加载不起来（环境故障），条目没有上报、没有合回；另外发现已确认用例 SC-02 修订后的步骤走不通，已交回分析。代码停在独立工作区里（已停放），下一轮接着验证即可，不用重写。

### 实际改动

| 位置 | 做了什么 |
| --- | --- |
| `scripts/lib/confirm-states.mjs` | 新增作废原语 `i_cancelCommitConfirm`：把等待中的「待人工确认提交」记录置为已作废，追加一条 cancelled 事件；原因、Git 失败原文、既有事件原样保留；重复作废幂等。它不抛业务错误，用返回值 `outcome` 说明结果（已作废 / 早已作废 / 没有记录 / 不是提交挂起 / 已闭环），由调用方决定怎么提示。 |
| `scripts/lib/confirm-store.mjs` | 新增人工入口的业务动作 `i_releaseCommitConfirm`：在原语之上做校验并给出可读的拒绝原因（没有记录、分析挂起、已闭环 → 400）。 |
| `scripts/lib/core.mjs` | 退回已计划（`i_setStatus` 的 开发中 → 已计划）和待人工决策复工（`i_resumeItemToPlanned`）在写状态之前先作废名下的提交挂起，再解除项目实施占用上属于它的「提交挂起」标记；作废落账失败就整体抛错，条目保持开发中。名下没有等待中的提交挂起时什么都不做。 |
| `scripts/lib/batch.mjs` | 新增 `i_resumeAfterConfirmCancel`：挂起来自某个批次、且项目里没有别的等待中的提交挂起时，解除该批次因挂起设下的暂停（沿用「确认并继续」的做法）。 |
| `scripts/server.mjs` | 新增 `POST /api/confirms/<ID>/cancel`：该条目的核验 / 确认任务运行中返回 409；成功后恢复队列；不启动任何任务。 |
| `scripts/state-guard.mjs` | 把 `cancel` 列入人工专属接口，Agent 不能代人工解除挂起。 |
| `scripts/web/actions/confirms.mjs`、`application.mjs`、`app.js`、`i18n.js` | 提交挂起面板底部「关闭」与「保持挂起」之间新增「解除挂起」（只在记录等待中出现）；点击弹确认对话框（危险操作样式）；在途态显示「正在解除…」；成功 / 失败反馈按 README「界面设计」；新增文案中英文同步。 |

没有新增用例，也没有改动任何已确认用例。终端命令 `atb confirm cancel` 与反馈里的「退回已计划」快捷入口属于「待人工确认的建议」，本轮未做。

### 本轮验证结果

全部验证都是在一个**临时本地补丁**下做的：独立工作区缺少 `scripts/lib/worktree.mjs` 的两个导出（见下一节「受阻」第 1 件），atb 根本加载不起来。为了让用例能跑，我把主工作区里那份未提交的 `worktree.mjs` 临时复制进独立工作区，验证完已经还原（该文件与 HEAD 一致，不会随本单入库）。所以下表证明的是「本单实现是否正确」，不代表正式的收口验证已经通过。

| 命令 | 范围 | 结果 |
| --- | --- | --- |
| `npx eslint . --max-warnings 0` | 全仓 | 退出码 0（还原补丁前后各跑一次，都是 0） |
| `node --test scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs` | 本单 7 例 | 6 通过、1 失败。失败的是 SC-02，原因见下一节；SC-01、SC-03、SC-04、SC-05、SC-06、SC-07 从红灯转绿 |
| `node --test scripts/tests/ui/tasks/*.test.mjs` | 任务页既有用例，31 个文件 | 206 例：200 通过、6 失败。这 6 例在还原本单改动的基线上同样失败，属既有失败，与本单无关 |
| `node --test` 加 8 个文件：`requirements-transitions`、`requirements-holds`、`hold-panel-isolation`、`confirm-multi-instance`、`hooks`、`i18n-wiring`、`i18n-toast`、`site-i18n` | 分析文档列出的受影响既有用例（状态流转、待人工决策、钩子、中英文） | 67 例：66 通过、1 失败。失败的是 `W1c app.js 不引用 i18n 机制`：dev 上 `app.js` 第 4447 行的注释含「i18n」字样（提交 6c37147a 引入），与本单无关 |

6 例既有失败分别是：`确认超时：page.clock 触发、释放忙态与重试落盘`、`SC-CONFIRM-11 六十秒超时释放忙态`、`SC-DISPATCH-17 轮询签名保留草稿与惰性加载`、`SC-TASK-15 执行次数与取消记录重试资格`、`SC-40 运行记录显示工作区路径与状态`、`SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回`。完整输出保存在主工作区 `docs/agent-team-board/dispatch/runs/run-20261129-571/`（本地文件，不进 Git）。

### 本轮受阻（两件事，都需要先处理）

**1. 环境故障：独立工作区里 atb 加载不起来（影响所有条目，需要人工处理）**

- 现象：在独立工作区执行任何 atb 命令（包括本单用例里的 `atb init`、`atb serve`）都报 `SyntaxError: The requested module './worktree.mjs' does not provide an export named 'i_checkWorktreeForDelete'`。
- 原因：dev 最新提交里 `scripts/lib/core.mjs`（第 29 行）引用了 `i_checkWorktreeForDelete`。这个引用随 BUG-20261124-002 的改动进入 dev（提交 680145ec 只提交了 `core.mjs` 等文件），而 `scripts/lib/worktree.mjs` 里与之配套的改动至今只在主工作区里、**没有提交**。主工作区因为有这份未提交改动所以 atb 能跑；独立工作区只拿得到已提交内容，认领时同步 dev 之后就处于「core.mjs 引用了 worktree.mjs 没有的导出」的状态。
- 影响：任何条目的独立工作区都一样。凡是要加载 atb 的用例（命令行黑盒、页面黑盒）都跑不了；合回前的收口验证也在独立工作区里跑，同样会失败并进入「待人工确认提交」。所以本单不能 `atb report`。
- 需要人工做的事：把主工作区里 `scripts/lib/worktree.mjs` 的那份改动按仓库规则提交到 dev（归到它所属的条目），之后重新派发即可。

**2. 已确认用例 SC-02 修订后的步骤走不通（已交回分析）**

- 现象：按 2026-11-29 修订后的 SC-02，在「`batch next --by worker-b` 领出 B → `claim B`」之后紧接着「`batch next --by worker-c` 领出 A」，第二条命令被拒：`当前执行未收尾：run-…（B，owner worker-b，reserved）。先核对旧子 Agent 是否结束，不得创建第二个实施任务`。
- 原因：批次一直遵守「同一时间只有一个执行」——上一条运行没收尾（交回执）之前不会再派下一条。这正是 README EXPECT-02「异常流程」里写明要保留的护栏（「当前有未收尾的执行……不会被『恢复派发』越过」）。修订新增的两步没有先把 B 的运行收尾，与这条既有规则冲突。分析轮的记录里也写明新增断言当时「尚未执行到」，所以没有被发现。
- 实测过的可行修法（只做了一次性实验，没有改已确认用例）：在 `claim B` 之后加一步 `atb run receipt <B 的 runId> --result blocked --reason "…"` 把 B 的运行收尾，再发第二次 `batch next`，后面「领出 A → `claim A` 成功 → 再次核对不回到队列挂起」全部通过。
- 处理：已按规则交回分析修订用例；本单实现不需要为此改动。
## 第三轮开发落地（2026-11-29，开发轮 zcode-batch-144-2）

这一轮把上两轮停放的实现正式验证并收口。没有再改业务代码，没有新增用例，没有改动已确认用例。

- **环境故障已消除**：上一轮卡住所有条目的原因（独立工作区缺少 `scripts/lib/worktree.mjs` 的 `i_checkWorktreeForDelete` 导出，atb 加载不起来）在 dev 补上后已不存在。本轮认领后独立工作区同步了 dev，atb 可正常加载，用例在正式环境里跑通。
- **SC-02 修订后的步骤走得通**：分析轮第二次修订在「领出并认领 B」之后加了一步给 B 的执行交回执，第二次 `batch next` 不再被「同一时间只有一个执行」的护栏误拦。本轮 7 例全部在正式环境通过。

上一节「本轮受阻」的两件事到此都已关闭；「实际改动」表里的 7 处改动就是本单最终交付内容。
