---
name: atb-req
description: Agent Team Board（atb）需求管理技能：用 /req 登记需求、/bug 提 bug、/dev 认领需求或 Bug 并开发上报、/board 打开 Status Board 看板时使用；提及 atb、agent-team-board、REQ-/BUG- 单号、「已计划」「已合入」，或让 AI 分析、AI 开发领取看板任务时也用它。
---

# Agent Team Board 需求管理（atb-req）

> **扩展指引**：动手前先检查看板运行时技能目录下是否存在同名扩展目录 `agent-team-board/runtime/skills/atb-req-ext/SKILL.md`——存在则读它，作为本技能在这个项目的补充；扩展内容与本技能冲突时以本技能（通用技能）为准，扩展不覆盖通用规则；不存在时流程不受影响，照常进行。

三栏协作体系：**Project Board**（ZCode 自带项目/会话列表，不改造）、**Discussion Board**（当前聊天窗口 + `/req` `/bug` `/dev` `/board` 命令）、**Status Board**（插件本地网页看板，端口 8888）。事实源是项目内 `agent-team-board/` 目录：`data/`（用户条目文档，随代码进 git）与 `runtime/`（运行应用数据，本地留存不进 git）物理分离。

工具入口：本 skill 所在插件根目录下的 `scripts/`（即本文件相对路径 `../../scripts/`）。下文用 `$ATB` 指代 `node <插件根>/scripts/atb.mjs`，用 `$SERVER` 指代 `node <插件根>/scripts/server.mjs`。

## 何时读什么（路由）

- 登记与上报、状态机、领取 / 上报 / 回执：本文件 + [收尾规则](./closeout.md)。
- 批量开发 / 批量完善（看板批量路线）：[批量执行规范](./batch.md)（系统快照为项目内 `agent-team-board/runtime/dispatch/worker-spec.md`），并按其指引读本文件与 atb-dev。
- **要分析读 [atb-refine](../atb-refine/SKILL.md)**（需求 / Bug 分析与用例）；**要开发读 [atb-dev](../atb-dev/SKILL.md)**（按已确认规格实现与修复）。分析方法、开发方法与「是否引入 litenvi」的做法（v1 / v2）和技术栈文件（tech/）都在那两个技能里；本技能不重复。
- 所有新建、修改和自动生成的文档都要通俗易懂，写作与检查遵循 [通俗文档指引](../references/plain-language.md)，无论是否开启 litenvi 都适用。

## 数据规范

```
<项目根>/
├── …                                  # 项目自身源码与文档：atb 不感知，按 git 默认提交
└── agent-team-board/
    ├── data/                          # 用户数据（整目录进 git）
    │   ├── requirements/REQ-YYYYMMDD-NNN/
    │   │   ├── README.md / design.md / test-cases.md / test-report.md
    │   │   ├── ui-demo.html / licenses.md / attachments/
    │   │   └── bugs/BUG-YYYYMMDD-NNN/ # 存量归属 Bug（结构同构；新建不再落入）
    │   └── bugs/BUG-YYYYMMDD-NNN/     # 独立 Bug
    └── runtime/                       # 应用数据（根 .gitignore 唯一忽略规则，不进 git）
        ├── status/<ID>.json           # 条目实时状态（atb 维护，禁止手改；Agent 直写被钩子拦截）
        ├── config.json                # 按日重置的全局计数器（需求、Bug 各一；Bug 全局唯一）
        ├── .locks/                    # 认领锁与实施互斥锁
        ├── dispatch/ refine/ commits/ confirms/ holds/   # 执行账本
        ├── workspaces/                   # 条目独立工作区登记（应用数据）
        └── tasks/ builds/ releases/ test-runs/ …         # 模块设置与运行记录
```

- **用户数据 / 应用数据分离**：条目文档整目录提交进 git；运行数据（状态、计数器、锁、账本、设置）只在本地、不跨设备同步。**单设备约束**：`runtime/` 不跨设备同步，条目状态与单号计数器以本地文件为准，多设备使用不在支持范围。旧布局（`docs/agent-team-board/`）项目用 `$ATB migrate` 或 Status Board 设置页「数据布局迁移」一键迁移。
- `runtime/status/<ID>.json` 字段：`id` `type`（requirement/bug）`title` `status` `parent` `owner` `createdAt/updatedAt` `agentCompletedAt` `lastReport` `history[]`。
- Bug 一律独立创建（`bugs/`；创建时不再提供归属需求选项）；源单（引入来源）写 design.md「引入来源（源单）」节详述、README 开头头部 `- 引入来源：` 行速览，不再用目录归属表达关联。`atb move <BUG-ID> --req <REQ-ID>|--standalone` 仅作存量归属 Bug 的整理。
- 人读 markdown：需求四件套 README（描述+验收标准；涉及 UI 需含「界面展示」——完善阶段须为条目目录内可交互 `ui-demo.html` 演示，创建阶段可先内嵌 ASCII 线框 / 结构示意）/ design（方案，开发阶段补）/ test-cases（用例，开发阶段补）/ test-report（报告）。Bug 生成 README 与 design（含「引入来源」节），至少再有 test-report。
- **Bug 修复阶段必须归因引入来源**（登记时可暂空或写「未定位」——登记时通常尚未定位）。来源写入 Bug design.md「引入来源（源单）」节详述，**并在 README 开头头部元信息区补一行 `- 引入来源：…`**：`REQ-…（引入了什么）` / `BUG-…` / `未定位（排查过程：…）` 三选一；来源 ID 需 `atb list/show` 核验真实存在；根因分析与 test-report 同样写明来源，已有来源直接引用，缺失则排查补充，**禁止编造**。

## 状态机与铁律

```
submitted ──人工──▶ accepted ──人工──▶ planned ──Agent claim──▶ in-progress ──合回落账（系统自动）──▶ merged ──发布成功（系统自动）──▶ done
   ▲                                    │                          │
   └──────────────── 不存在此路径 ───────┼──────────────────────────┘
                                        │            merged（已合入）：代码合回 dev 的那一刻由系统
                                        │            自动置入，历史留痕「代码合回 dev，自动置为已合入」；没有任何退回边，
                                        │            放弃合入用「取消合入」；done（已合入条目随版本发布成功，由系统
                                        │            自动置为已完成；已完成不可驳回，回退用「取消发布」）
                                        └──人工移出计划──▶ accepted（回退边）
```

**Agent 必须遵守（PreToolUse 钩子会确定性拦截，不要尝试绕过）：**

1. **绝不**用 Write/Edit 直接写任何 `agent-team-board/runtime/status/**.json`（条目实时状态）——会被拦截。状态只能通过 `$ATB` 子命令变更。
2. **绝不**把条目置为 `accepted`、`planned` 或 `done`（包括 `$ATB status <ID> …`、curl 调 Status Board 的 `/api/item/*/status`）。这三个状态**仅限人工**（planned = 已计划排期）；`merged`（已合入）更严——**系统专属**，人工与 Agent 都不能直接置：只有系统在合回落账成功或存量迁移时自动置入。仅有的系统出口：合回落账那一刻把开发中条目自动置为已合入，版本发布成功那一刻由发布流程自动把版本计划内已合入条目置为 done，它们不是 Agent 或人工可执行的操作。
3. 常规开发的状态操作为 claim/report/return-analysis；用户明确授权单项例外开发时，另见 [收尾规则](./closeout.md) 的状态收尾边界：
   - `$ATB return-analysis <ID> --reason "怀疑哪个用例、为什么"`——开发中怀疑已确认的用例本身写错时交回分析：原因必填 ≤200 字，条目由系统退回「已接受」重新排进分析队列，工作区停放保留现场；不得用 `atb status <ID> accepted` 等人工操作代替。
   - `$ATB claim <ID>`——认领（accepted/planned → in-progress，O_EXCL 原子锁防并行冲突），认领即实施；
   - `$ATB report <ID> --summary "…"`——写 test-report.md，上报后条目仍是开发中；代码合回 dev（上报收口成功）那一刻系统自动把它置为已合入（merged）。已合入条目不能退回已计划或已接受，要放弃本次合入用看板「取消合入」；未合入的开发中条目可退回重新分析和开发。
4. 开发过程中可以并且应该**直接编辑条目下的 markdown**（README/design/test-cases），这是人的阅读界面，不经过状态机。实施要点写入 design.md 作为实施记录。
5. **需求质量前置**：涉及 UI 的需求必须在 README 描述里讲清界面布局、交互行为与状态反馈，并提供「界面展示」。两阶段口径：**创建**阶段（/req）README 内嵌 ASCII 线框 / 结构示意即可，人工接受前直观看到界面形态；**完善**阶段（refine 批次）界面展示须升级为条目目录内可交互 `ui-demo.html` 演示（README 链接并保留文字说明，浏览器直接打开可交互）——接受即视为设计认可，Agent 直接按描述实施，不再有方案对齐环节。
6. **插件源码受认领锁保护**：无有效认领锁时 Write/Edit/Bash 改动本插件源码（scripts/commands/skills/hooks/manifest 等）会被钩子拦截——改码前必须先在看板登记并 claim；锁有效期内方可修改，看板用户数据目录（`agent-team-board/data/`）markdown 不受限。**特性分支例外**：写目标所属的插件工作区在 dev/main 以外的明确本地分支（如 codex/tdd-mock）时，无认领锁也可修改与新建插件源码（Write/Edit 与 Bash 同一口径，分支按写目标实际工作区实时判定，非 Git / detached HEAD / 判定失败不豁免）；该例外仅放宽源码写入的锁要求——runtime/status 直写、人工专属状态、git 提交门禁与收口规则不变。
7. **插件改动建议回流源仓库（建议性）**：ATB 以插件形式为其他项目服务时，对插件功能源码的任何修改，建议以 PR 形式提交回源仓库（地址以插件缓存克隆的 remote 为准）。动机：就地修改停留在缓存副本，不回流即无法进入上游，且可能随插件更新或重装丢失；源仓库保持单一事实源。本建议**不适用**于 agent-team-board 源仓库项目自身——在源仓库内开发本产品走根 AGENTS.md 看板流程（登记 → 人工接受 → 移入计划 → claim → report 自动收口提交到 dev），不经 PR。
8. **独立工作区**：git 项目认领后，本单的源码、测试与条目文档改动只写在该条目的工作区里（认领输出「工作区：<路径>」，`atb show <ID> --json` 的 `worktree.path`），看板目录保持干净；系统记录认领时的来源分支；上报（report / run receipt）时先保存现场并同步 dev，用同步后的代码复测本单关联用例，再把工作区改动整理成分组提交、只快进合回 dev，合回后复验并把结果写进条目详情的「自测报告」，最后删除工作区。受阻、失败或交回分析时自动停放，复工复用原工作区并同步原来源分支。会写测试代码的 Git 项目（已引入 litenvi）首次领取分析就创建条目工作区，后续开发复用。交回分析后，阅读代码、修订用例和验证都在原工作区进行，目录失效时先恢复。守卫对工作区里的源码写入按该条目的认领锁保护（分支豁免不适用，别的条目的锁不算）。
9. **git 提交通道**：看板项目内 Agent 经 Bash 的 `git commit` 默认拦截，仅以下形态放行（须同时满足）——提交范围**仅含条目目录用户数据**（`agent-team-board/data/{requirements,bugs}/<条目ID>/` 内路径，含嵌套归属 `bugs/` 子目录）、命令**带 pathspec**（目录整体或文件均可，通配符/排除形态除外）、提交**主题含条目编号**（`doc: … REQ-YYYYMMDD-NNN`，讨论轮可含讨论单号）。无 pathspec 裸提交、`-a`/`--amend`/`-F` 等不可静态核验形态、范围含源码或 `runtime/` 应用数据、主题无单号仍拦；`atb report` 后的系统自动收口提交不经 Agent Bash（开发收口仍**不要手工 commit**）。开发收口的提交由系统在 `run receipt` 核验通过后自动完成。

   业务项目另有两条文档与配置通道：**条目独立工作区内**持本单认领锁、主题合规、pathspec 全为工作区内按位置判定的文档与配置（任意位置 `.md` 与常见配置文件，排除 `agent-team-board/` 目录与疑似密钥文件——文件名命中 `.env*`、`*.pem`、`*.key` 或含 `credential`）；**业务项目主仓内**主题合规、pathspec 全为同范围文档与配置，不要求认领锁。ATB 本仓不受这两条通道影响：`skills/`、`scripts/` 仍按受保护源码处理；工作分支上已提交的文档与配置随收口 doc 组进 dev。

## 用例登记与上报核对（ATB 流程规则）

这些规则是 ATB 看板对分析与开发上报的机器核验合同，分析与开发执行者都要遵守；做法细节（怎么写用例、怎么分模式）在 atb-refine 与 atb-dev。

- **完善回执只登记红灯**：分析阶段只登记本单新行为的红灯用例，每例用 code-ref-js 引用块登记 path、method，测试回调必须具名；护栏用例不登记、不写进条目用例。`refine done` 在记完成前核验引用、真实 ESLint（0 错误 0 警告）和本轮新登记用例的真实断言红灯；确实没有红灯用例须 `--no-red-tests --reason` 写明原因交人工核对。skills、commands、hooks 属于可测行为，纯文档不能作为免测理由。被识别为 TypeScript 但实际测试是 .mjs 的项目（未声明 atb.language、清单声明 typescript、项目自身没有 .ts 测试文件）按常规登记 .mjs 红灯用例即可——技术栈门槛只拦项目自身实际存在 .ts 测试文件的项目（BUG-20261221-009）。
- **开发新增的用例必须登记**：开发阶段每新增一个用例，必须同步在该条目 test-cases.md 对应用例说明处补登记 code-ref-js 引用块并更新用例统计；上报（`atb report` 与批量 `run receipt`）会检查登记，发现未登记的开发新增用例会拦下并列出清单，补登记后重新上报即可。
- **规格与用例逐项对应**：README 规格清单按编号列出，用例文档按同一编号与完整规格文字逐项映射，每项规格至少一个用例引用和自己的「##### SC-数字」用例说明块；上报会核对规格映射，对不上会拦下并逐条列出原因，以 README 为准补齐后重新上报（`atb report --dry-run` 可先试运行）。分析阶段以无红灯声明收尾的条目（用例文档没有引用块），「每项规格至少一个用例引用」随声明豁免——其余要求（同编号条目、规格文字一致、专用用例块或豁免行）保持；开发上报按分析阶段落账的声明套用同一豁免，开发新增了已登记用例（引用块出现）时走常规核对（BUG-20261221-009）。
- **验证范围按是否引入 litenvi 分态**：项目清单声明了 litenvi-node / litenvi-swift（v2）时，分析产出红灯用例并登记、开发只跑 lint 与本单关联用例；未声明（v1）时分析只补条目文档、开发先补用例跑红、验证按项目原有要求（要求全量则全量）。分态判定与应读文件由看板提示词直接给出；自己发起时按 [atb-refine](../atb-refine/SKILL.md) 与 [atb-dev](../atb-dev/SKILL.md) 的路由。
- 引用块语法（code-ref）与用例文档结构见 [atb-refine/core.md](../atb-refine/core.md)；测试注释通用写法见 [测试用例注释通用规范](../references/test-comments.md)。

## 文档行文与用例注释（主干规则）

参考文档的要求在这里写明，不只留链接；完整说明与示例读 `agent-team-board/runtime/skills/references/` 下的对应文档（引用标记「文档名.md › 章节标题」指向该文档的稳定章节）。

- **所有文档说人话**：新建、修改和自动生成的文档先按用途讲清问题、结论、影响或操作，再给必要的技术细节；按读者的问题组织内容，不写没人说过的背景，不用术语堆砌代替说明（`plain-language.md › 按读者的问题来写`）。
- **技术信息保留但解释用途**：必须用术语或缩写时第一次用简短的话解释；路径、命令、版本、原始错误与统计可以保留作定位依据，但要用人话说明发生了什么、读者该关注什么；明确区分已确认 / 建议 / 待确认 / 已执行 / 未执行 / 失败，没有测量就写「未测量」，不为通俗删条件、改证据或破坏格式（`plain-language.md › 技术信息要保留，但要解释用途`）。
- **用例注释单号据实填**：用例归属看板条目时，注释「单号：」填该条目的实际编号（REQ-/BUG- 加日期序号），无归属条目的用例（第三方库行为验证、示例演示）可省单号，但「场景：」「输入：」「预期：」三要素仍须标注齐全（`test-comments.md › 单号怎么填`）。

## CLI 速查

```bash
$ATB init                                        # 初始化数据目录（每项目一次）
$ATB new req "标题" [--desc "描述"]              # 创建需求 → submitted
$ATB new bug "标题" [--desc "描述"]              # 创建 Bug（一律独立；引入来源写 design.md）
$ATB list [--type req|bug] [--status accepted]   # 总览（--json 供程序读）
$ATB show <ID>                                   # 详情 + 历史
$ATB claim <ID> [--by <会话标识>]                # 认领（accepted/planned → in-progress；批次开发中被拒）
$ATB report <ID> --framework "…" --summary "…" [--by 会话] [--run RUN-ID]
                                                 # 写测试报告并记录上报信息；不带 --run（手动 /dev）时
                                                 # report 成功后系统自动收口提交本单源码、测试与条目文档到 dev
                                                 # （持本条目认领锁可经 Bash 按合规主题与显式 pathspec 提交
                                                 # 根目录产品文档，提交即视同已登记；根第一层文档改动默认
                                                 # 随收口 doc 组进 dev，条目 README 用独占一行
                                                 # <!-- atb:root-docs-hold 路径… --> 反向声明「暂不进 dev」
                                                 # 的才不随收口提交、带回主仓走人工/发布文档流程，去向见
                                                 # 回执 rootDocs 清单；收尾细则见 closeout.md）
$ATB status <ID> <状态>                          # 仅人工终端用；Agent 会被拦
$ATB move <BUG-ID> --req <REQ-ID> | --standalone # 整理存量 Bug 归属（新建一律独立，不再归属）
$ATB loop prompt [--json]                        # 输出 AI 开发主调度提示词（复制到 Agent 会话开一轮；无需创建批次）
$ATB loop next [--by <会话>] --dir <项目根>      # worker 领取一项（原子预留+实施互斥；实时取已计划队列最旧优先）
$ATB loop check [--dir <项目根>]                 # 主调度最小核对（≤2KiB）
$ATB loop abort                                  # 终止本轮（停止派发后续项）
$ATB run receipt <RUN-ID> --result reported --report-ref test-report.md
                                                 # worker 交最终回执（reported 必带 --report-ref；
                                                 # blocked/failed 必带 --reason，详细错误落盘后引用；
                                                 # reported 核验通过后系统自动 commit 本单改动到 dev）
$ATB run release <RUN-ID> [--reason "…"]         # 释放未认领的预留（认领冲突换单）
$ATB run autocommit <RUN-ID>                     # 重试收口自动提交（幂等，仅 reported 运行）
$ATB commit log <ITEM-ID> | which <HASH>         # 条目↔提交双向索引（单→全部提交 / 提交→单号反查）
$ATB hold declare <ID> (--question "决策问题")… [--reason "…"] [--run RUN-ID] [--by 会话]
                                                 # worker 声明「待人工决策」并附问题清单（
                                                 # 随后仍交 blocked 回执；存量滞留单可由人工补登记）
$ATB hold list [--all] | show <ID>               # 待人工确认持久清单 / 单条详情（等待时长、未答计数、留痕）
$ATB hold answer <ID> --q q1 --text "答复" [--note "…"] [--by 人工]   # 人工补决策（仅人工，Agent 被拦；支持草稿）
$ATB hold resume <ID> | cancel <ID> [--note "…"] # 人工复工（决策齐备 → 回已计划重新取单）/ 作废（仅人工）
# 终端 atb 命令：在发布包目录执行 npm pack 打出安装包，
# 再 npm install -g <安装包路径>，经 package.json bin 声明获得 atb 命令
# （装好后终端直接敲 atb …，无需 node 全路径；卸载用 npm uninstall -g agent-team-board）
```

## 批量任务（任务模块「批量完善 / 批量开发」，仅子代理模式）

- **批量开发**：需求页点「▶ AI 开发」复制主调度提示词（`$ATB loop prompt` 生成，执行端无关），从**已计划（planned）**队列最旧优先实时取单，无需创建批次，领取即开一轮。在当前项目的 Agent 会话粘贴发送；主会话每轮派一个新子 Agent，子 Agent 按 `agent-team-board/runtime/dispatch/worker-spec.md`（系统快照，真源为本技能目录 [batch.md](./batch.md)）只实施一项（loop next → claim → 实施 → report --run → run receipt）。运行中新移入计划的条目立即可领取；队列取空即本轮结束，可用 `$ATB loop abort` 终止。
- **批量完善**：面向**已接受（accepted）未完善**单，每轮领取时实时读取候选（新接受的单自动进入本轮范围）。子代理按 [atb-refine](../atb-refine/SKILL.md) 只补条目文档（需求补 README 描述 + 验收标准；涉及 UI 须产出条目目录内可交互 `ui-demo.html` 演示并链接；Bug 补现象/复现/期望/验收，涉及 UI 的 Bug 同样），条目全程保持 accepted，不进状态机、不占实施互斥。已接受单带三态徽标：未完善 / 完善中 / 已完善（`refine next` → 完善中，`refine done` 核验通过 → 已完善，`fail`/`release`/终止 → 未完善）；**完善中的单不可驳回回待接受**（CLI/UI 双侧拦截），再次接受一律重置未完善。CLI：`$ATB refine next|done|fail|hold|release|check|abort`（领取即开一轮，无需 create；`hold` 声明分析挂起待人工确认，只挂起当前条目、队列继续）。
- **待人工决策承接**：worker 遇「需人工决策」的阻塞时 `hold declare` 声明（附问题清单）后交 blocked 回执——条目保持 in-progress，进入 Status Board「⚠ 待人工确认」持久聚合区与 `atb hold list`（不随批次结束消失）；人工在聚合区补决策（草稿可存、缺项时复工禁用）并一次操作**复工**（`hold resume`），或 force 二次确认越过未答项。待决期间 claim 对该条目一律拒绝（防第二实施者）；`hold answer/resume/cancel` 为人工专属（Agent 调用被 state-guard 拦截）；决策与事件留痕写 `runtime/holds/decisions/<ID>.md`（属应用数据，不进 git）。
- 回执与核对响应各 ≤2 KiB；批次/运行账本在 `runtime/dispatch/` 与 `runtime/refine/`（应用数据，不进版本控制）；完善三态索引在 `runtime/refine/states.json`；待人工决策账本在 `runtime/holds/`（同口径）。机制详解、两条执行路径与共用协议见 [batch.md](./batch.md)；收尾一律按 [收尾规则](./closeout.md)。

## TDD 开发流程（/dev 触发）

1. 确定目标：`/dev <ID>` 用指定条目；`/dev next` 则 `$ATB list --json` 选第一条 planned（已计划；同类型取创建最早的）。没有 planned 的条目就告诉用户先在看板上接受并「移入计划」（调度/开发启动均从已计划队列取单）。
2. **读文档**：条目 `README.md`、`design.md`、`test-cases.md`（Bug 读 README 与 design 的引入来源节）。信息不足先澄清或补文档（直接编辑 markdown，允许）；实施要点写入 design.md 作为实施记录。
3. `$ATB claim <ID> --by <会话名>`（accepted/planned → in-progress）。失败说明被其他会话认领或状态不对，如实转告用户。
4. **按 atb-dev 实施**：先读 [atb-dev](../atb-dev/SKILL.md)——未引入 litenvi 按 v1.md 先补用例跑红再实现；已引入按 v2.md 按已确认用例实现、跑 lint 与本单关联用例；方法与约束在 atb-dev/core.md，技术栈装配在 tech/。新问题按 `/bug` 登记（登记时不填引入来源）；修复 Bug 必须归因引入来源（见上文数据规范）。开源选型：优先复用成熟开源库并以依赖方式引入，禁止复制库源码进仓库，License 白名单与 licenses.md 要求见 atb-dev/core.md。
5. **提交与已合入核验**：必须读取并执行 [收尾规则](./closeout.md)：真实测试通过 → report（系统随后自动收口提交本单代码、测试与条目文档；根目录文档改动默认随收口进 dev，条目 README 用 `atb:root-docs-hold` 反向声明「暂不进 dev」的才带回主仓）→ 核验提交 hash 和本轮已合入状态（合回落账成功即自动置为已合入）。用户明确授权例外开发也须按该规则收尾；收口/上报失败时明确报告未完成项，不宣称完整交付。不自动 push，不代替人工验收。
6. **实施中需人工决策**（范围/口径确认、方案取舍、账号或真机操作等）：`$ATB hold declare <ID> (--question "决策问题")… [--reason "…"] --by <会话名>` 声明后告知用户到 Status Board「待人工确认」区作答并复工；不得代替人工作答或复工（`hold answer/resume` 为人工专属）。

## 会话调度规则

- **会话名约定**：认领者显示会话名，格式 `<工具/语义名>` 全小写连字符（如 `zcode-login-view`、`codex-dev-loop`）。Agent 在 claim 时**应**主动起语义名：`$ATB claim <ID> --by zcode-<本次任务关键词>`，多会话并行便于看板区分；未传 --by 时工具生成可读缺省名（`前缀-MMDD-4位随机`，前缀可由环境变量 `ATB_AGENT_NAME` 注入，如 zcode/codex），不再出现裸 terminal。
- 一次会话同一时刻只认领一个条目；阶段一完成（停在待对齐）或实施完成（report 后）再取下一个。
- `/dev loop` 逐条处理：认领 → 按 atb-dev 实施 → report → 系统收口提交与已合入核验 → 取下一个 planned（已计划），直到没有已计划条目。**失败处理**：认领冲突、开发错误等记录后跳过；提交/上报失败或归属不明改动遗留时按收尾规则停止取单；结束时输出完成/跳过清单与剩余状态分布。
- claim 冲突（已被他人认领）不是错误：`$ATB list` 换一个。
- 用户在聊天里描述的新需求/新缺陷：分别走 `/req`、`/bug` 创建，不要自行 accept。
- 看到条目是 submitted：提醒用户去 Status Board 接受；看到「待对齐」：提醒用户查阅 design.md 并对齐。

## Status Board（/board 触发）

单服务多项目：一个 server 实例可展示多个项目，`?project=<项目根绝对路径>` 决定看板数据源；顶栏有项目切换器兜底。

**目标项目两级优先级**：提示词（命令参数或用户消息）中提及的项目**优先**——即使当前会话位于另一项目；提示词里没有提及任何项目时，按当前会话所属项目（左侧项目栏）**兜底**。

1. `curl -sf http://127.0.0.1:8888/api/health` 检查服务是否已在运行（响应含已知项目列表 `projects` 与 `defaultProject`，留存供项目名解析）。
2. 未运行则在项目根目录以**后台任务方式**拉起（Bash 后台运行模式执行 `node <插件根>/scripts/server.mjs`，输出重定向 /tmp/agent-team-board.log），等 1 秒后再次 curl 验证（端口被占用时按日志提示处理，默认重开 http://127.0.0.1:8888 即可）。
3. **解析目标项目**：**绝对路径**（含 `~` 展开）目录存在即用，沿用服务端 `?project=` 校验与首次访问自动登记；**项目名**与已知项目列表各路径的**末段**（basename）做**忽略大小写**匹配，**唯一命中**才用；路径不存在 / 项目名无命中 / 多个同名项目 / 同时提及多个项目时**不打开猜测的项目**，向用户说明原因并列出已知项目（含完整路径）请澄清后再继续。提示词未提及项目时跳过解析，直接用当前会话项目根。
4. 加载 browser-use 的 control-browser skill，用浏览器打开 `http://127.0.0.1:8888/?project=<encodeURIComponent(目标项目根绝对路径)>`（未提及项目时目标 = 会话所在项目根目录：git root 或含 `agent-team-board/` 的目录；拿不准就用 cwd 绝对路径，服务端向上探测）。桌面端展开内置浏览器面板；无法使用浏览器时把 URL 告诉用户手动打开。目标项目尚未初始化时打开不报错，显示既有「当前项目尚未初始化看板」空态与「初始化」按钮。
5. 看板上的人工操作：接受（submitted→accepted）、**置计划（accepted→planned）/移出计划（planned→accepted）**、取消合入（已合入条目放弃本次合入）、取消发布（已完成条目回退，新建回退需求与复制需求，原条目保持已完成）、新建需求/Bug 表单、项目切换。已合入条目没有人工确认完成的入口：随版本发布成功自动完成。服务 2 秒轮询自动刷新。

## 常见错误

| 报错 | 原因与处理 |
| ---- | ---------- |
| `未找到 agent-team-board` | 项目还没初始化：`$ATB init`；旧布局（docs/agent-team-board）先 `$ATB migrate` |
| `尚未被人工接受，不能认领` | 条目还是 submitted，请用户先接受 |
| `已被 <owner> 认领` | 并行冲突，`$ATB list --status accepted` 换任务 |
| `待人工决策（N 项未答）` | 条目正等人工作答：请人工在 Status Board「待人工确认」补决策并复工后再实施 |
| `非法流转：…` | 状态机单向；检查当前状态（`$ATB show <ID>`） |
| 钩子拦截提示 | 你触碰了铁律 1/2，改用 `$ATB` 子命令或请用户人工操作 |
| `流程外 git commit 已拦截` | 看板项目内 Agent 提交仅放行条目目录用户数据（`agent-team-board/data/{requirements,bugs}/<条目ID>/` 内）：命令带 pathspec + 提交主题含条目编号；无 pathspec、含源码/runtime 路径或主题无单号会被拦。开发收口由 report 后系统自动提交（收尾细则见 [closeout.md](./closeout.md)），不要手工 commit |
| 终端嫌 `node <插件>/scripts/atb.mjs` 太长 | 提示用户在发布包目录执行 `npm pack`，再 `npm install -g <安装包路径>`，之后终端直接敲 `atb …`（`atb cli install` 等旧安装方式已下线） |
