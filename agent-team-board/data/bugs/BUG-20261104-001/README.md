# BUG-20261104-001 checkRefineBatch 与 nextRefineItem 对「待人工确认分析」挂起的判定不一致

- 状态：以看板为准（本轮仅完善分析，不实施修复）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260914-001（分析确认挂起守卫；已核验条目与提交）
- 创建：2026-11-04T01:51:31.611Z

## 问题现象

完善（分析）队列里，子代理遇到必须人工确认的问题时会声明挂起（`atb refine hold`），队列随之停下等待人在看板任务页作答。但两个调度入口对「是否仍在挂起」的判断依据不一样：

- 领取入口 `atb refine next`（nextRefineItem）以确认账本里 kind=analyze、state=waiting 的记录为准——只要人工没有作答并确认继续，一律拒绝领取；
- 核对入口 `atb refine check`（checkRefineBatch）只看批次账本上的 pauseRequested 标志——这个标志可以被人工「暂停→恢复」单独清掉，而确认记录还在。

分叉的具体后果（2026-11-24 已由真实 CLI 驱动的隔离用例复现；没有据此声称真实用户现场已经发生空派发）：

1. 人工在确认未闭环时点了「恢复后续领取」：标志被清、waiting 记录仍在。此时 `check` 落到剩余盘点，只要还有可领取候选就返回 `nextAction=continue`（误报可以派发）；调度员据此再派子代理，子代理到 `next` 才被 stop=paused 拒绝——白跑一趟（空派发）。
2. 标志被清且候选已全部取空时：`check` 的「队列取空」分支会把挂起中的批次就地置为 finished，并提示「本轮完善队列已处理完毕（条目均保持已接受，后续流转由人工判断）」，进一步把调度员引向收工或开新轮；而 `next` 对任何批次都会被账本记录拦下，新轮同样领不动。
3. 标志还在（未做暂停→恢复）时两入口虽然都停止派发，但提示文案不一致：`check` 说「分析队列已暂停：… 待人工确认分析…」，`next` 说「分析队列挂起：… 待人工确认分析…」，调度员在不同入口看到两种说法。

本 Bug 与 BUG-20261025-001（batch 开发队列同款分叉，已修复）同构：那边是「待人工确认提交」挂起在 checkBatch 与 nextItem 之间的分叉，这边是「待人工确认分析」挂起在 checkRefineBatch 与 nextRefineItem 之间的分叉；引入来源同为 REQ-20260914-001（归因见 design.md）。BUG-20261025-001 修复时已在其 design.md「风险与边界」把本处分叉登记为范围外同构隐患并另行立单，即本条目。

## 复现步骤

1. 准备环境与数据：任意已初始化 agent-team-board 的项目（本仓库即可），Node CLI 可用；准备两个已接受且未完善的条目 A、B（A 将被领取并声明挂起，B 保持可领取，用于撑起「还有剩余」的盘点）。
2. 创建完善任务并领取：`atb refine create`，随后子代理执行 `atb refine next --by repro`，领取到 A（记下返回的 RUN-ID）。
3. 声明挂起：`atb refine hold <RUN-ID> --reason "需求歧义" --question "采用哪种方案"`。此后确认账本（agent-team-board/runtime/confirms/confirms.json）出现 kind=analyze、state=waiting 的记录，批次 pauseRequested=true、状态 paused。
4. 人工不作答，先解除暂停标志：`atb refine pause --off`（对应看板任务页的「恢复后续领取」操作）。此时 waiting 记录仍在（可用 `atb confirm list` 核对）。
5. 记录核对口径：`atb refine check --json`——当前实现返回 `nextAction:"continue"`，无任何挂起提示（这就是误报）。
6. 记录领取口径：`atb refine next --by repro2`——当前实现以非零退出并提示「分析队列挂起：A 待人工确认分析（需求歧义）；请到 Status Board 任务页『待人工确认』作答并确认后继续」。第 5、6 两步结论互相矛盾，即本 Bug 的核心现象。
7. 取空变体：对挂起中的运行改用 `atb refine fail <RUN-ID> --reason "信息不足放弃"` 登记放弃（done 在挂起中被拒，fail 是系统提示的合法路径；此时条目落终态、剩余归零，批次因标志仍在保持 paused），再执行步骤 4 的 `atb refine pause --off` 清标志（批次回 running），然后 `atb refine check --json`——当前实现返回「本轮完善队列已处理完毕…」并把批次 status 就地置为 finished；而 `atb refine next` 仍被挂起拦下。

## 预期行为

修复后，`refine check` 与 `refine next` 对「待人工确认分析」挂起的判定使用同一事实源（确认账本 waiting 记录）。先列正常流程，再列异常与并存场景；每条均含可观察的验收条件。

### EXPECT-01 挂起未闭环时 check 与 next 同口径停止派发

存在 kind=analyze、state=waiting 的确认记录时（无论 pauseRequested 标志是否已被人工清掉），且该挂起实际阻塞领取：

- `refine check` 返回 `nextAction=stop`，notice 与 `refine next` 挂起分支逐字一致：「分析队列挂起：<条目> 待人工确认分析（<原因或默认『存在必答问题』>）；请到 Status Board 任务页『待人工确认』作答并确认后继续」——指明阻塞条目、原因与处理入口；
- `refine check` 不因此改写批次账本（不置 finished、不改 pauseRequested、不动计数）；
- `refine next` 维持现状：拒绝领取并给出同一提示（修复只收紧 check，不放宽 next）。

验收：构造「真实 hold 声明 → 人工 pause --off 清标志 → 仍有可领取候选」的场景，`check.nextAction` 为 `stop`，notice 与 next 的输出逐字一致；批次账本的 status / pauseRequested 在 check 前后不变。

### EXPECT-02 挂起判定先于「队列取空」

waiting 记录未闭环时，即使批次候选已全部取空、无在途运行：

- `refine check` 不返回「本轮完善队列已处理完毕」，不就地置 finished（挂起期间批次保持原状态）；
- 与 `next` 同报挂起 stop（文案同 EXPECT-01）；
- 确认闭环后（记录离开 waiting），check 按批次真实状态与剩余可领取条目重新计算动作，恢复正常提示，不遗留永久阻塞。

验收：取空 + waiting 场景下 `check.nextAction` 为 `stop`、notice 命中挂起文案、批次 status 保持 check 前原值；人工作答并确认继续后，同一批次的 check 恢复正常动作。

### EXPECT-03 确认闭环后恢复正常调度

人工在任务页作答并「确认并继续」后（记录 waiting → confirmed、声明运行落 interrupted 并重排队首续跑、批次解除暂停）：

- `refine check` 按真实状态恢复（有可领候选时 `continue`，满槽时如实返回等待），不再残留挂起提示；
- `refine next` 可正常领取队首续跑条目，且领取结果携带人工答案（continuation）。

验收：闭环后 `check.nextAction` 为 `continue` 且 notice 无「待人工确认分析」字样；`next` 领取到的条目即挂起条目本体，返回内容含 continuation（人工答案回传）。

### EXPECT-04 既有停止原因的优先级与文案保持

- 人工终止（abortRequested）优先于挂起：check 返回 stop 与终止文案，不落挂起提示——与 next 的判定顺序一致（终止 → 挂起 → 暂停 → 满槽 → 取空）。
- 纯人工暂停（pauseRequested=true 且无 waiting 记录）：check 返回 stop 与单一人工暂停文案（原 pauseRequested 分支内的挂起双文案随独立分支拆出而收敛），`refine pause --off` 恢复后 check 回 continue、next 可领取。
- 满槽等待（在途达到并行上限、无挂起）：check 维持 needs_attention「等待任一子代理回执后核对」、next 维持 busy——语义与文案不变。
- 挂起与满槽并存（标志已被人工清掉）：check 与 next 同报挂起 stop（next 的判定顺序即挂起先于满槽），不提示等待回执补派，避免调度员按补派指引空转。

验收：终止+挂起并存 → check stop 且 notice 为终止文案；纯暂停 → 单一暂停文案、恢复后 continue 且 next 领取成功；满槽无挂起 → check needs_attention、next busy；挂起+满槽（标志已清）→ 两入口同报挂起。

### 不可改变的行为

- 不修改 `nextRefineItem`、确认账本与状态机；check 仅从「误报 continue」收敛为「如实 stop」，不新放开任何派发路径。
- 看板任务页的挂起卡片与「已请求暂停」标识分别来自确认账本与 pauseRequested 标志，不消费 check 的 notice；本修复改动的是 CLI 与核对响应里的 notice 文案，不涉 web 前端文案改动。
- 核对响应体积上限（≤2 KiB）保持：挂起原因在声明时已按上限截断，常规路径不触顶，超限仍报错而非静默截断。
