# 批量执行规范（worker 单项流程 + 批量任务机制）

本文是批量路线的唯一真源，由两部分组成：worker 单项执行规范（前半）与批量任务机制详解（后半）。系统在领取时把本文快照到项目 `agent-team-board/runtime/dispatch/worker-spec.md`，主调度提示词只引用该快照路径；快照路径与刷新行为不变，内容一律以本文为准。

执行者须同时具备两份背景：需求管理的流程与铁律见主技能 [SKILL.md](./SKILL.md)，完成后的收尾一律按 [收尾规则](./closeout.md) 执行。每个子 Agent 读取本规范后**只实施一项**，完成后结束；不得再派发其他子 Agent。

`$ATB` 指代 `node <插件>/scripts/atb.mjs`（提示词中的「批次摘要入口」已带全量命令）。

## worker 单项流程

1. **领取**：`$ATB loop next --by <会话标识> --dir <项目根>`。
   - 返回单项规范（runId/itemId/itemDir/docs/workerSpec），没有队列。
   - `stop: aborted|busy|finished|confirm` 时按提示结束，不要重试。
   - 互斥占用说明已有其他执行在实施本项目：如实返回原因并结束。
2. **读文档**：条目 `README.md`、`design.md`、`test-cases.md`（Bug 只读 README）。信息不足先在条目内澄清或补文档。流程与铁律按主技能 [SKILL.md](./SKILL.md)；分析方法与开发方法分别读 [atb-refine](../atb-refine/SKILL.md) 与 [atb-dev](../atb-dev/SKILL.md)，并按领取指引给出的文件执行（未引入 litenvi 读该技能的 v1.md，已引入读 v2.md 与对应 tech/ 技术栈文件）。
3. **认领**：`$ATB claim <itemId> --by <与 next 相同的 --by>`。
   - 认领冲突（被他人抢先）：`$ATB run release <runId> --reason "认领冲突"` 后回到第 1 步换单。
   - 其他失败：不要 reset/clean/stash 用户工作区；如实按第 5 步收尾。
4. **实施（按 litenvi 分态）**：
   - 未引入 litenvi（v1）：开发阶段先补用例——在 test-cases.md 写可执行用例跑红 → 实现 → 跑绿 → 重构。
   - 已引入 litenvi（v2）：按 AI 分析确认的用例修改业务实现，验证只跑 lint 静态扫描与本单关联用例，无需全量；不得删改用例或调整 lint 规则换取通过。
   - **根目录文档改动默认随收口进 dev**（2026-12-21 的根目录文档收口默认值翻转起）：工作区里未提交的仓库根第一层文档（根目录 `.md` 与无扩展名的 `LICENSE`，如 README / GUIDE / CHANGELOG / FEATURES）默认随本单收口进 dev、不再带回主仓保持未提交——不需要为此手工提交，也不要改系统文件拦它。需要人工把关、暂不进 dev 的根文档，在条目 README 里写独占一行反向声明 `<!-- atb:root-docs-hold 路径… -->`（路径为相对仓库根的文件名、空格分隔），声明（如 `<!-- atb:root-docs-hold GUIDE.md -->`）的文档合回时带回主仓保持未提交。声明只对未提交形态生效：声明之后又把该文档提交进工作分支，声明即失效——已提交内容照旧随文档组进 dev、无法用声明撤回，确定要声明就别再提交它。
   - 上报后各根文档的去向见回执收口结果的 `rootDocs` 去向清单（`held` = 声明暂不进 dev、带回主仓；`dev-doc-group` = 随本单文档组进 dev，当场合回时附承载提交 hash 与主题），调度员可据此逐文件核对，不再只凭子代理一句「已提交」。
   - 新问题按 /bug 登记（不填引入来源）。修 Bug 必须归因引入来源（REQ-/BUG- 编号经 `atb list` 核验，或写「未定位（排查过程）」）。
5. **上报**：
   - 成功：`$ATB report <itemId> --framework <框架> --summary "<要点>" --by <同上> --run <runId>`，
     然后 `$ATB run receipt <runId> --result reported --report-ref test-report.md`。
   - 阻塞（依赖/信息缺失，可继续其他项）：`$ATB run receipt <runId> --result blocked --reason "<短句>"`。
   - 交回分析（怀疑已确认的用例本身写错）：`$ATB run receipt <runId> --result returned --reason "<怀疑哪个用例、为什么，≤200 字>"`。
     条目会退回「已接受」重新走 AI 分析，工作区停放保留现场。重新分析按 refine next 返回的 worktree.path 阅读代码、修订用例和验证，文档使用 itemDir。工作区失效时先恢复；不要改用 blocked/failed 代替。
   - git 项目认领后，本单改动只写在认领输出给出的「工作区：<路径>」目录里（`atb show <ID> --json` 的 `worktree.path`）；
     看板目录保持干净。收口（reported 回执）由系统把工作区改动合回该条目认领时的来源分支；受阻/失败/交回分析时系统自动停放工作区。
   - **需人工决策的阻塞**（范围/口径确认、方案取舍、账号或真机操作、排除项批准等）：
     先 `$ATB hold declare <itemId> (--question "决策问题")… [--reason "短句"] [--run <runId>] --by <同上>`
     声明并附问题清单，再交 blocked 回执（`--reason "待人工决策（已声明）"`）。人工在 Status Board
     「待人工确认」区补决策并复工后，条目回已计划队列被重新取单；声明与作答全程留痕于 runtime/holds/decisions/<ID>.md（应用数据）。
   - 失败（环境错误/实施失败，不可继续）：`--result failed --reason "<短句>" --no-safe-to-continue`。
   - reason ≤200 字，完整错误与测试输出写入 `agent-team-board/runtime/dispatch/runs/<runId>/` 下文件后引用。
6. **回执**：把 receipt 命令输出的一行 JSON 原样返回给主会话（≤2 KiB），然后结束。
   不返回完整代码、测试日志或整份报告。收尾（提交、状态与提交核验）一律按 [收尾规则](./closeout.md)；上报成功后代码合回 dev 的条目自动置为已合入（发布候选，随版本发布成功自动完成），主会话即可继续派下一项。

## 约束

- 不代替人工接受条目；不直接写任何 `status.json`；不把条目置为人工专属状态（accepted / planned / done 仅限人工），也不置为系统专属的已合入（merged 随合回落账自动置入；已合入条目随版本发布自动完成，均无人工或 Agent 入口）。
- 不代替人工作出决策或复工：`hold answer / resume / cancel` 为人工专属（Agent 调用会被钩子拦截）。
- 不修改/删除用户未提交改动；不自动 commit/push（收口提交由系统完成）。
- 同一时间本项目只存在一个实施任务（impl 互斥锁保护），收尾命令会自动释放。

## 批量任务机制详解（批量开发 / 批量完善 / hold 与确认闭环）

> 本文后半是批量任务的机制详解（Zcode 与 Codex 双执行器通用）。执行账本位于项目
> `agent-team-board/runtime/dispatch/`（应用数据，本地留存不进 git）。

### 1. 两条执行路径

| 对比项 | Zcode 批量开发 | Codex 自动派发 |
| --- | --- | --- |
| 用户启动动作 | 需求页点「▶ AI 开发」复制主调度提示词（atb loop prompt），在 Zcode 新会话中发送 | 入口已隐藏：存量项目若仍开着自动派发，由服务按已计划队列继续取单；运行模型只取项目级设置 |
| 调度者 | Zcode 主会话（只派发与收短回执） | 看板后台服务（普通进程，无调度聊天上下文） |
| 执行单位 | 每项一个全新子 Agent（模型档位跟随主会话） | 每项一个新的 `codex exec --json` 会话 |
| 工作记录 | 条目文档 + 批次执行账本；子 Agent 返回短回执 | 条目文档 + 执行事件 + 日志 + 最终回复 |
| 接收后续新增 | 批次运行中新置计划的条目自动并入队列 | 自动派发开启期间继续接收新置计划条目 |
| 中断恢复 | 新调度会话用 atb loop check 核对当前项与计数后续接 | 服务重启先核对执行记录，再按会话 ID 恢复 |

### 2. 共同业务规则

1. 需求与 Bug 状态机：submitted → accepted → planned → in-progress → merged → done。只有人能接受与置计划；Agent 经 `atb claim` / `atb report` 认领与上报，不直接写条目状态文件（`runtime/status/<ID>.json`，直写被钩子拦截）。代码合回 dev 时系统自动把条目置为已合入（merged），已合入条目由版本发布流程在发布成功那一刻自动完成，没有人工确认完成的入口。
2. 只从 `planned` 队列取新工作，创建时间最旧优先（Bug 与需求同序）。accepted 不自动派发，需人工「移入计划」。父子归属不自动等同执行依赖。
3. 每个项目同一时间只允许一个实施任务：Zcode 批次、Codex 派发与手工 `atb claim` 共用实施互斥锁（`runtime/.locks/impl.lock`）。
4. `report` 后即释放实施占用可派下一项；条目合回 dev 后等待随版本发布（已合入状态），等待发布不占并发名额。
5. 测试报告必须区分已验证 / 未验证 / 阻塞项。进程退出、子 Agent 一句「完成」、一次 `turn.completed` 都不能单独证明需求完成。
6. 独立会话不等于独立代码副本：共享工作目录、串行执行，尊重现有改动，不自动清空工作区、切分支、丢弃改动或提交代码。失败遗留改动是否可继续必须明确判定；无法判断时挂起该项目。
7. 调度记录是执行账本，条目状态以看板为准。恢复时交叉核对，不依据一份旧回执自动重派、抢锁或伪造上报。

### 3. Zcode 批量开发流程

1. 看板接受本批条目并补清前置依赖（人工置计划）。
2. 需求页点「▶ AI 开发」复制主调度提示词（`atb loop prompt` 生成）：无需创建批次，领取即开一轮实时 loop，每项领取时按已计划队列最旧优先实时取单；提示词只含项目、规范路径与短指令。
3. 在 Zcode 新建项目会话粘贴提示词。子 Agent 领取（`atb loop next`）并登记运行后任务页才显示执行中；复制成功不算启动成功。
4. 主会话每轮只启动一个子 Agent：子 Agent 读 worker 规范后自行 `loop next` 领取一项，认领、实施、测试并上报，然后结束（不再派发子 Agent）。
5. 主会话收短回执（≤2 KiB），调用 `atb loop check` 最小核对，按 `continue / stop / needs_attention` 决定下一步；不读完整队列、源码、测试日志或整份报告。
6. 队列取空或全部受阻即结束本轮，不空轮询。需要停止时用 `atb loop abort`（只阻止领取下一项，已在运行的子 Agent 在 Zcode 原生界面停止）。

主会话上下文约束：选单交给子 Agent；详细规范走 worker-spec 路径引用；每项只回最终回执，长错误与测试输出落盘 `runtime/dispatch/runs/<runId>/`；调度摘要只含当前项、计数、下一步与报告引用。

### 4. Codex 自动派发流程

> 入口已隐藏：任务模块现有 AI 分析 / AI 开发 / AI 测试 / AI 总结 / AI 翻译 / 定时任务页签，不能再从「开发启动」选择 codex 开启自动派发。下面说明的是机制本身，供存量项目里仍开着的自动派发核对行为；运行模型只取项目级设置（「沿用本机配置 / 指定模型」），条目级的本项模型与依赖设置已下线。

1. 「批量开发 → Codex 自动派发」先完成运行环境检查（CLI、模型配置、登录、项目读写与所需工具）。默认关闭，不因置计划擅自启动。
2. 用户「开发启动」（codex）后，服务串行从已计划队列取单（最旧优先），用 CLI 路径 + 参数数组 + 明确工作目录启动 `codex exec --json`；不经 `open` / Terminal / AppleScript / `.command`。
3. 不同条目各自新会话；同一条目多轮或故障恢复只用已记录的会话 ID，不用 `resume --last`，不 fork 继承上一项历史。
4. 服务持续保存事件与错误日志；看板展示当前条目、阶段、报告、最终回复与失败原因。没有日志不能推断进程已死或任务已完成。
5. 满足完成证据、`report` 关联与进程收尾条件后才释放占用并派下一项。
6. 关闭「自动派发」只停止领取新任务；「停止当前执行」显式取消当前项（先显示停止中，确认后已中断）。

收尾纪律：正常结束、取消、超时、启动失败与服务关闭都有明确收尾分支；只终止本调度器确认归其所有的进程，不按程序名误杀用户会话；先请求中断再强制回收（校验 PID 归属防复用）；收尾未确认时保留项目占用提示人工。执行结果一律在 Status Board 查看（事件、最终回复、报告、错误原因）。

### 5. 共用执行协议

#### 存储与标识

执行账本在 `agent-team-board/runtime/dispatch/`：`settings.json`、`batches/<batchId>/`、`runs/<runId>/`（应用数据，不进版本控制）。条目依赖与本项模型已下线：旧的 `policies.json` 在派发目录初始化时删除，不再读写。批次、执行尝试、条目分别使用 `batchId`、`runId`、REQ/BUG 编号，三者不混用。

执行占用使用原子获取的项目锁与条目认领锁（`runtime/.locks/`）。执行记录至少含：项目真实路径、执行器、条目编号、owner、尝试次数、批次、时间、会话 ID、运行阶段、取消请求、报告引用与恢复原因；Codex 另存进程归属信息。条目文档（`data/` 下 README/design/test-cases/test-report）继续作为可审阅用户数据随 git 提交。

所有执行账本由受控 CLI / 服务函数维护，Agent 不手写 JSON；保存采用原子替换或追加日志，恢复后按序核对。

#### 依赖与互斥

条目之间不再有可配置的执行依赖：领取顺序只看已计划队列的创建时间，前置条目没验收不会挡住后面的条目；需要先后顺序时，人工按顺序「移入计划」。人工文档里写了未结构化的前置关系时 worker 上报阻塞，不自行忽略。

一个项目只运行一个调度模式（Zcode 实时 loop 或 Codex 派发），冲突显示持有者与当前项，不静默抢占。手工实施同样过 `atb claim` 互斥检查；已有 `in-progress` 且无有效上报的未知执行先核对再放行。

#### 状态与回执

运行阶段：`reserved`、`starting`、`running`、`reported`、`blocked`、`failed`、`interrupted`、`cleanup_pending` —— 属执行账本，不写入条目 status。空队列是调度结果，不创建虚假条目或成功执行。

回执（`atb run receipt`）与主会话核对响应各限 UTF-8 ≤2 KiB；错误正文落盘后引用，不截断出畸形 JSON。核对响应只含当前执行、计数、异常引用与 `nextAction: continue|stop|needs_attention`。每项只产生一份最终回执与一次最小核对。

`reported` 必须关联本次 `runId`、owner、条目、报告文件与上报时间，排除旧报告重放；核对摘要不能替代真实测试或人工验收。

#### 失败与重试

未认领前的冲突可换单（`atb run release`）；环境级错误暂停项目或执行器，不整批领取后逐一标失败。可恢复故障默认自动重试 2 次（退避并记录尝试），重试前核对原进程、条目 owner 与工作区改动。实施失败或信息不足不无条件重跑；转人工后可继续其他不受影响条目。不能仅凭锁超时自动切换 owner 或把另一会话的工作当成本次成功。

#### 待人工决策承接（hold）

blocked 回执适用于「依赖 / 信息缺失，可继续其他项」；「必须人工决策才能继续」走 **声明 → 持久呈现 → 人工决策 → 复工** 闭环：

- **声明**：worker `atb hold declare <ID> (--question 决策问题)… [--reason 短句] [--run RUN-ID]` 附问题清单，随后仍交 blocked 回执。声明落 `runtime/holds/`（执行账本），条目保持 in-progress。
- **呈现**：Status Board「⚠ 待人工确认（N）」持久聚合区（不随批次结束消失）；CLI `atb hold list` / `atb hold show`。
- **决策**：人工在聚合区补决策或终端 `atb hold answer`；作答留痕写 `runtime/holds/decisions/<ID>.md`（属应用数据，不进 git）。作答为人工专属，Agent 调用被守卫拦截。
- **复工**：决策齐备后人工 `atb hold resume <ID>` —— 条目经专用通路 in-progress → planned（清 owner、释放锁、history 留痕），回到已计划队列重新取单。
- **防呆**：待决期间 `atb claim` 一律拒绝（含原 owner）；确认完成遇未答项默认拦截，人工显式越过（`--force` / 网页二次确认）留痕闭环。
- **作废与多轮**：`atb hold cancel` 作废当前声明（条目状态不变）；复工 / 作废后再声明开新一轮，旧轮归档于 runtime 决策留痕。

#### 挂起确认承接（confirm）

自动提交不完整（分组失败 / 待人工路径）时项目级挂起：账本 `runtime/confirms/`，确认留痕 `runtime/confirms/confirmations/<ID>.md`（属应用数据，不进 git）；Status Board 任务页「待人工确认」核对差异后「确认并继续」（核验 + 补交 + 测试通过后自动恢复队列）。核验 / 作答 / 确认并继续为人工专属；`atb confirm list|show` 只读呈现。

### 6. Zcode 调度提示词模板

由 `atb loop prompt` 输出（无需创建批次），要点：

```text
你是当前项目的 AI 开发调度员，只负责派发与接收短回执。
每轮新启动一个子 Agent（模型与推理档位跟随主会话），按执行规范
领取当前队列中最早的一个可实施条目，认领、实施、测试并上报；每个子代理
只做一项，不再派发子代理。主会话只接收短回执并调用最小核对入口，
nextAction=continue 启动下一个，stop 结束，needs_attention 等待人工。
不重复读取全队列与完整报告，收尾只给批次计数与异常入口；
不得代替人工接受需求。
```
