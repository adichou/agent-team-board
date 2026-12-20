# BUG-20261216-004 AI 开发调度核对把已收尾的失败运行持续判为需人工处理，且没有出口

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T02:04:26.313Z
- 引入来源：REQ-20261212-001（经 `atb show` 核验真实存在；其 SPEC-08 的异常运行判定把「已收尾的 failed 回执且 safeToContinue=false」永久列为异常相位，提示的唯一出口 `atb run receipt` 对已有回执的运行必然被拒；项目暂停的解除出口又随 REQ-20261201-012 批次机制移除后未在 loop 世界重建。排查过程见 design.md）

## 问题现象

**先说结论**：只要有一条 AI 开发运行以「失败且无法确认工作区可继续」（`phase=failed`、`safeToContinue=false`）收尾，调度就再也无法正常继续，而提示里给出的处理出口都走不通，只能靠人工手改 runtime 账本解锁。并发模式（缺省并发度 3，事故项目的模式）下，`atb loop check` 把这条已关账的历史运行永远判为「收尾未完成的异常相位」，核对停在 `needs_attention`；串行模式（并发度 = 1）下，失败回执把项目实施占用标记为暂停、挡住全部领取入口，但核对谎报 `continue`、被拒提示指向已随批次机制移除的「暂停→恢复」入口。

现象（用户报告）：loop check 一直返回 needs_attention，指向运行 run-20261215-1045（REQ-20261209-002）。该运行账本已收尾：phase=failed、finishedAt 已写、receipt.json 已存在（result=failed，safeToContinue=false，原因「中断残留：昨日会话遗留，条目已被人工驳回为待接受，无存活执行者」），条目工作区已停放。按提示执行 `atb run receipt run-20261215-1045 --result failed --reason 手工中断` 被拒：「已有回执（failed），同一运行不得提交不同回执」。

排查补充（2026-12-16 分析轮已核实的事实）：

- **两条提示出口都是死路**。并发度 > 1 时 `atb loop check` 对这类运行只有一种提示：「运行 <RUN-ID>（…，failed）处于收尾未完成的异常相位……命令行收尾：atb run receipt <RUN-ID> --result failed」——但运行已是终态，`run receipt` 的幂等守卫必然拒绝；即便按原文重放同一回执，账本标记也不会解除，核对照样报异常。另一路提示「项目已暂停……通过 暂停→恢复 解除项目占用」——「暂停→恢复」入口已随 REQ-20261201-012 批次机制移除（`POST /api/batch/continue` 现直接报「批次机制已移除」），loop 运行留下的暂停占用在现行代码里没有任何解除通道。
- **项目暂停只在串行模式真实生效**。失败回执本应把实施占用标记为暂停、挡住全部实施入口（BUG-20260906-003 的设计），但并发模式下这一步从未生效：`f_holdImplAttention` 在运行相位已写成终态之后才按「在途」过滤并发位，查不到自己的并发位就静默返回（分析轮经 mock 世界实测证实）。所以并发模式（缺省 3，事故项目的模式）里失败收尾后项目并不真暂停，挡住调度的只剩上面那条异常核对；串行模式（并发度 = 1）暂停会真实落占用——但 `atb loop check` 的串行分支不检查暂停，核对照样报 continue，只有 `loop next` / `claim` 被拒时才看到「项目已暂停」和那条指向已移除入口的死路提示。
- **面板同样没有出口**：任务面板「强制收尾」按钮只对在途运行显示，接口对已收尾运行报「已收尾，无需重复收尾」。
- **账本留有手工解锁痕迹**：主仓 `runtime/dispatch/runs/run-20261215-1045/` 里 run.json 的 `safeToContinue` 现为 `true`，而同目录 receipt.json 仍是 `false`——两处由同一次收尾写入、本应一致；现状与「需人工处理账本才能恢复」的处置吻合（手改 run.json 标记后核对才放行）。缺陷本身并未消失：下一次任何以 failed 且无法确认可继续收尾的运行，调度会再次卡死。

## 复现步骤

按模式分两条线，都可从真实入口照做：

**线 A（并发模式，事故项目形态——核对死循环）**

1. 准备环境与数据：项目启用 AI 开发实时 loop，开发并发度大于 1（未配置时缺省 3，REQ-20261212-001）；队列中至少一条已计划条目。
2. 让一条运行以「失败且无法确认可继续」收尾（真实入口二选一）：
   - 子代理路径：`atb loop next` 预留 → `atb claim <条目>` 认领 → `atb run receipt <RUN-ID> --result failed --reason "环境级失败"`（不带 `--safe-to-continue` 时 `safeToContinue=false`）。
   - 人工路径：任务面板对已认领运行「强制收尾」——同样写 `failed`、`safeToContinue=false`（并发模式下两种路径的暂停标记都不会真正生效，见排查补充第二条）。
3. 执行 `atb loop check`：返回 `nextAction=needs_attention`，提示该运行「处于收尾未完成的异常相位」，唯一建议出口是 `atb run receipt <RUN-ID> --result failed`。
4. 按提示执行该命令：被拒「已有回执（failed），同一运行不得提交不同回执」；原样重放同一回执虽然幂等放行，但账本标记不解除，check 永远停在 needs_attention。面板「强制收尾」对已收尾运行也不可用（报「已收尾，无需重复收尾」）。
5. 调度被这条历史账本永久挡住（主调度按协议看到 needs_attention 即停派），只能手改 runtime 账本。

**线 B（串行模式，并发度 = 1——暂停无出口且核对漏报）**

1. 准备：派发设置 `codex.devConcurrency = 1`；队列中至少一条已计划条目。
2. 子代理 `loop next` → `claim` 认领后执行 `atb run receipt <RUN-ID> --result failed --reason "环境级失败"`：实施占用被标记为项目暂停（`runtime/.locks/impl.lock` 出现 `attention: true`）。
3. 执行 `atb loop check`：返回 `continue`——核对完全不呈现暂停，与实施入口的真实被拒状态矛盾。
4. 执行 `atb loop next`（或任何 `claim`）：被拒「项目已暂停：批次 未知 的 <条目> 实施失败……请先到 Status Board「AI 开发」核对遗留改动，再通过 暂停→恢复 解除项目占用」——「暂停→恢复」入口已随批次机制移除，提示里的出口不存在，「批次 未知」也无法定位问题来源。
5. 项目对领取永久暂停，只能手改 runtime 账本。

## 预期行为

修复口径：**已收尾的失败运行是「账本已关闭的历史记录」，不是「收尾未完成的异常相位」**；它遗留的项目暂停必须给出真实可执行的解除入口。编号清单见下，验收条件写在各项内，先正常流程后异常流程。

### EXPECT-01 已收尾的失败运行不再判为「收尾未完成的异常相位」

【前置环境】并发度大于 1 的项目存在一条已收尾的失败运行（`phase=failed`、`safeToContinue=false`、有回执与 finishedAt、工作区已停放），无在途运行、无真未收尾异常相位、实施占用无暂停标记。【操作或触发】执行 `atb loop check`，随后 `atb loop next`。【预期结果】该运行不再被列为异常相位：check 不再因此返回 needs_attention（本场景为 continue、status=idle），提示中不再出现「收尾未完成的异常相位」表述，也不再建议对它执行 `atb run receipt`；loop next 能正常领取队列条目——调度不再被历史账本挡住。已收尾运行自身的账本（phase、safeToContinue 留痕）原样保留，不被复活或改写。

### EXPECT-02 项目暂停如实呈现，且提示指向真实可执行的解除入口

【前置环境】串行项目（开发并发度 = 1），子代理以 failed（`safeToContinue=false`）回执收尾，实施占用带暂停标记（`impl.lock` 的 `attention: true`）。【操作或触发】执行 `atb loop check`；此时 `atb loop next` / `claim` 被拒。【预期结果】暂停未解除期间，check 如实返回 needs_attention（不再谎报 continue），提示说明项目暂停（定位到来源运行编号与条目、带原因），并给出真实存在的解除入口 `atb loop resume`（附需先人工核对遗留改动的说明）；领取被拒的错误说明给出同一出口；两条提示都不再引用已随批次机制移除的「暂停→恢复」路径，不出现「批次 未知」这类无效定位，也不把 `atb run receipt` 当已收尾运行的出口。

### EXPECT-03 解除入口真实可执行并恢复调度

【前置环境】同 EXPECT-02（串行项目、项目暂停中）。【操作或触发】人工核对遗留改动后执行 `atb loop resume --reason "<核对结论>"`；随后 `loop check`、重复执行一次 loop resume、`loop next`。【预期结果】resume 退出码 0，实施占用的暂停标记解除；loop check 不再因暂停返回 needs_attention（无其他异常时恢复 continue）；loop next 能正常领取队列条目；已收尾失败运行的账本原样保留（phase、safeToContinue 不被复活或改写，历史可查）；重复执行 loop resume 幂等（退出码 0、无副作用，不再出现暂停提示、不改变调度状态）。

### 边界与不变式

- 只有 failed 且 `safeToContinue=false` 的回执涉及本单：`--result failed --safe-to-continue`（能确认可继续）与 blocked（缺省安全）路径的现行行为不变——不暂停项目、不列异常、队列照常领取。
- 真未收尾的异常相位（`cleanup_pending`、`needs_attention`，来自受管进程恢复等路径）仍被列为异常并提示收尾——这类运行没有回执，`atb run receipt` 对它们是真实出口，本单不改变这层核对。
- loop resume 只解除 loop 运行留下的项目暂停占用（带 attention 且非 confirm 类标记），不动「待人工确认提交」（attentionKind=confirm）等其他占用形态，也不碰批次时代的遗留暂停占用（带 batchId，属升级前存量，不在本单范围）。
- 已收尾回执的幂等守卫（「同一运行不得提交不同回执」）保持不变；本单不改回执协议。
- **相邻缺陷不在本单修**：并发模式下失败回执的项目暂停标记实际从未生效（`f_holdImplAttention` 在运行相位写为终态之后才按在途过滤并发位，必然落空——排查见 design.md）。这属于暂停机制的独立缺陷，本单不改它的行为（不把「让并发模式暂停生效」混进本单，避免扩大改动面），建议单独登记；本单交付的 `atb loop resume` 与文案修正为其提供解除出口。

### 界面展示

不涉及界面改动：本单是调度核对判定与解除出口的行为修正。暂停状态与解除方式经现行通道呈现——`atb loop check` 的 notice 文本（任务面板按现行方式显示）与实施入口（loop next / claim）被拒时的错误说明；不新增页面控件、不做布局调整，故不提供 ui-demo.html 可交互演示。
