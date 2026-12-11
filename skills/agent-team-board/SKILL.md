---
name: agent-team-board
description: Agent Team Board 看板工具（atb）：用 /req /bug /dev /board 命令，或直接提及 atb、agent-team-board、Status Board、REQ-/BUG-YYYYMMDD-NNN 编号时使用。规定 agent-team-board（data 用户数据 / runtime 应用数据）数据规范、两阶段 TDD 流程与状态铁律。
---

# Agent Team Board（智能体团队看板）

三栏协作体系：**Project Board**（ZCode 自带项目/会话列表，不改造）、**Discussion Board**（当前聊天窗口 + `/req` `/bug` `/dev` `/board` 命令）、**Status Board**（插件本地网页看板，端口 8888）。事实源是项目内 `agent-team-board/` 目录：`data/`（用户条目文档，随代码进 git）与 `runtime/`（运行应用数据，本地留存不进 git）物理分离（REQ-20260916-007）。

工具入口：本 skill 所在插件根目录下的 `scripts/`（即本文件相对路径 `../../scripts/`）。下文用 `$ATB` 指代 `node <插件根>/scripts/atb.mjs`，用 `$SERVER` 指代 `node <插件根>/scripts/server.mjs`。

## 所有文档都要通俗易懂

所有新建、修改和自动生成的文档都要说人话，不限于需求、Bug、设计、用例、报告、计划、指南或发布文档，也包括协作规则和技能指引。按用途先说明读者关心的问题、结论、影响或操作，再提供必要的技术细节；术语和缩写要解释，编号、路径、命令、表格和日志不能代替正文。保留精确条件、固定格式与原始证据，不能为简化表达改变事实。写作及交付检查遵循 [通俗文档指引](../litenvi-refine/references/plain-language.md)，无论是否开启 litenvi 都适用。

## 分析与开发技能：通用要求与 litenvi 模式

[litenvi-refine](../litenvi-refine/SKILL.md) 与 [litenvi-dev](../litenvi-dev/SKILL.md) 的通用部分适用于未开启 litenvi 的项目，包括分析方法、UI 样式一致性和通俗文档表达。使用通用部分不要求安装 litenvi，也不改变当前任务授权、既有调度和验证要求。

执行 `/dev` 时，无论 litenvi 配置如何，都必须先读取 [litenvi-dev](../litenvi-dev/SKILL.md) 并遵守通用描述，再核对当前项目配置决定是否执行其 litenvi 专属部分。关闭或缺省时仍遵守项目原有依赖、测试范围和交付要求。

当前项目任务设置 `litenvi.enabled === true` 时，AI 分析读取 [litenvi-refine](../litenvi-refine/SKILL.md)，AI 开发读取 [litenvi-dev](../litenvi-dev/SKILL.md)。需求按背景、痛点、规格组织，Bug 按问题现象、复现步骤、预期行为组织；用户信息不足先引导补充，规格或预期行为先正常后异常并给出所需界面设计，再推导用例影响与修订。用例文档先统计，需求按规格维度分组，Bug 按预期行为分组。开发按确认的用例修改业务实现，只运行 lint 和本单关联用例，无需全量，不得通过删改用例或调整 lint 规则换取通过。该模式的阶段职责和验证范围替代下文通用流程中的「分析仅补文档」「开发补用例」及全量验证要求；领取、状态机、回执与收口铁律不变。

关闭或缺省时保持原依赖与验证流程；`/dev` 必须使用开发技能的通用描述，其他入口可使用阶段技能的通用描述。不要自行开启模式或应用其专属豁免。开启后先检查 litenvi 能力，确有缺口时引导用户在对应 litenvi 项目提需求，等待能力可用再重新分析本项目；未经明确授权不得在本项目自行补造。任务提示词给出的技能绝对路径可直接读取，宿主是否已索引技能不影响使用。

Node 项目启用测试入口检查时，分析与开发按 [测试入口与分区](../litenvi-refine/references/test-entry.md) 读取清单与 UI 配置、选择测试目录，并记录实际调用的 helper；本节仅路由到阶段指引，不改变领取、状态机和收口规则。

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
        ├── workspaces/                   # 条目独立工作区登记（REQ-20261125-005，应用数据）
        ├── tasks/ builds/ releases/ test-runs/ …         # 模块设置与运行记录
        └── README.md / test-runs/ / test-audits// …
```

- **用户数据 / 应用数据分离（REQ-20260916-007）**：条目文档整目录提交进 git；运行数据（状态、计数器、锁、账本、设置）只在本地、不跨设备同步。**单设备约束**：`runtime/` 不跨设备同步，条目状态与单号计数器以本地文件为准，多设备使用不在支持范围。旧布局（`docs/agent-team-board/`）项目用 `$ATB migrate` 或 Status Board 设置页「数据布局迁移」一键迁移。
- `runtime/status/<ID>.json` 字段：`id` `type`（requirement/bug）`title` `status` `parent` `owner` `createdAt/updatedAt` `agentCompletedAt` `lastReport` `history[]`。
- Bug 一律独立创建（`bugs/`，REQ-20260908-009 去掉了创建时归属需求选项）；源单（引入来源）写 design.md「引入来源（源单）」节详述、README 开头头部 `- 引入来源：` 行速览（REQ-20260908-012），不再用目录归属表达关联。`atb move <BUG-ID> --req <REQ-ID>|--standalone` 仅作存量归属 Bug 的整理。
- 人读 markdown：需求四件套 README（描述+验收标准；涉及 UI 需含「界面展示」——完善阶段须为条目目录内可交互 `ui-demo.html` 演示：README 链接 `./ui-demo.html` 并保留布局/交互/状态反馈文字说明，单文件、内联 CSS/JS、无外网依赖、无构建步骤；创建阶段可先内嵌 ASCII 线框 / 结构示意，REQ-20260908-021）/ design（方案，开发阶段补）/ test-cases（用例，开发阶段补）/ test-report（报告）。Bug 生成 README 与 design（含「引入来源」节），至少再有 test-report。
- **Bug 修复阶段必须归因引入来源**（REQ-20260830-004 规范；登记时可暂空或写「未定位」——登记时通常尚未定位）。来源写入
  Bug design.md「引入来源（源单）」节详述，**并在 README 开头头部元信息区补一行 `- 引入来源：…`**（「创建」行之前、
  有「归属需求」行则其后，打开第一屏即见，样式见 BUG-20260907-017）：`REQ-…（引入了什么）` / `BUG-…` /
  `未定位（排查过程：…）` 三选一；来源 ID 需 `atb list/show` 核验真实存在；根因分析与 test-report
  同样写明来源，已有来源直接引用，缺失则排查补充，**禁止编造**。末尾「关联」节仅作补充关联（其他相关条目）的可选位置。

## 状态机与铁律

```
submitted ──人工──▶ accepted ──人工──▶ planned ──Agent claim──▶ in-progress ──人工──▶ done
   ▲                                    │                          │
   └──────────────── 不存在此路径 ───────┼──────────────────────────┘
                                        │            done（待测试条目随版本发布成功，由系统自动置为已完成；已完成不可驳回，回退用「取消发布」）
                                        └──人工移出计划──▶ accepted（回退边）
```

**Agent 必须遵守（PreToolUse 钩子会确定性拦截，不要尝试绕过）：**

1. **绝不**用 Write/Edit 直接写任何 `agent-team-board/runtime/status/**.json`（条目实时状态）——会被拦截。状态只能通过 `$ATB` 子命令变更。
2. **绝不**把条目置为 `accepted`、`planned` 或 `done`（包括 `$ATB status <ID> …`、curl 调 Status Board 的 `/api/item/*/status`）。这三个状态**仅限人工**（planned = 已计划排期，REQ-20260908-010）；唯一的系统例外是版本发布成功那一刻，由发布流程自动把版本计划内仍处待测试的条目置为 done（REQ-20261210-003），它不是 Agent 或人工可执行的操作。
3. 常规开发的状态操作为 claim/report/return-analysis；用户明确授权单项例外开发时，另见 [收尾规则](dev-closeout.md) 的状态收尾边界：
   - `$ATB return-analysis <ID> --reason "怀疑哪个用例、为什么"`（REQ-20261125-005）——开发中怀疑已确认的用例本身写错时交回分析：原因必填 ≤200 字，条目由系统退回「已接受」重新排进分析队列，工作区停放保留现场；不得用 `atb status <ID> accepted` 等人工操作代替。
   - `$ATB claim <ID>`——认领（accepted/planned → in-progress，O_EXCL 原子锁防并行冲突），认领即实施；
   - `$ATB report <ID> --summary "…"`——写 test-report.md，条目进入「待测试」。待测试条目按代码是否真的合回 dev 分「已合入 / 未合入」：已合入的不能退回已计划或已接受，要放弃本次合入用看板「取消合入」（新提一条回退需求、一条复制原条目的需求）；未合入的可退回重新分析和开发（REQ-20261210-002）。
4. 开发过程中可以并且应该**直接编辑条目下的 markdown**（README/design/test-cases），这是人的阅读界面，不经过状态机。实施要点写入 design.md 作为实施记录。
5. **需求质量前置（REQ-20260903-001、REQ-20260908-015、REQ-20260908-021）**：涉及 UI 的需求必须在 README 描述里讲清界面布局、交互行为与状态反馈，并提供「界面展示」。两阶段口径：**创建**阶段（/req）README 内嵌 ASCII 线框 / 结构示意即可，人工接受前直观看到界面形态；**完善**阶段（refine 批次）界面展示须升级为条目目录内可交互 `ui-demo.html` 演示（README 链接并保留文字说明，浏览器直接打开可交互）——接受即视为设计认可，Agent 直接按描述实施，不再有方案对齐环节。
6. **插件源码受认领锁保护（REQ-20260901-003）**：无有效认领锁时 Write/Edit/Bash 改动本插件源码（scripts/commands/skills/hooks/manifest 等）会被钩子拦截——改码前必须先在看板登记并 claim；锁有效期内方可修改，看板用户数据目录（`agent-team-board/data/`）markdown 不受限。**特性分支例外（REQ-20261008-001）**：写目标所属的插件工作区在 dev/main 以外的明确本地分支（如 codex/tdd-mock）时，无认领锁也可修改与新建插件源码（Write/Edit 与 Bash 同一口径，分支按写目标实际工作区实时判定，非 Git / detached HEAD / 判定失败不豁免）；该例外仅放宽源码写入的锁要求——runtime/status 直写、人工专属状态、git 提交门禁与收口规则不变。
7. **插件改动建议回流源仓库（REQ-20260919-001，建议性）**：ATB 以插件形式（插件缓存 git 克隆）为其他项目服务时，对插件功能源码（scripts/commands/skills/hooks/manifest 等）的任何修改，建议以 PR 形式提交回源仓库——fork 或特性分支 → 向源仓库 GitHub 发起 PR（地址以插件缓存克隆的 remote 为准，当前 `github.com/adichou/agent-team-board`；PR 目标分支 dev / main 待确认）。动机：就地修改停留在缓存副本，不回流即无法进入上游，且可能随插件更新或重装丢失（缓存更新机制待确认）；源仓库保持单一事实源。本建议**不适用**于 agent-team-board 源仓库项目自身——在源仓库内开发本产品走根 AGENTS.md 看板流程（登记 → 人工接受 → 移入计划 → claim → report 自动收口提交到 dev），不经 PR。
8. **独立工作区（REQ-20261125-005）**：git 项目认领后，本单的源码、测试与条目文档改动只写在该条目的工作区里（认领输出「工作区：<路径>」，`atb show <ID> --json` 的 `worktree.path`），看板目录保持干净；系统记录认领时的来源分支；上报（report / run receipt）时先保存现场并同步 dev，用同步后的代码复测本单关联用例，再把工作区改动整理成分组提交、只快进合回 dev，合回后复验并把结果写进条目详情的「自测报告」，最后删除工作区。受阻、失败或交回分析时自动停放，复工复用原工作区并同步原来源分支。会写测试代码的 Git 项目（已引入 litenvi）首次领取分析就创建条目工作区，后续开发复用。交回分析后，阅读代码、修订用例和验证都在原工作区进行，目录失效时先恢复。守卫对工作区里的源码写入按该条目的认领锁保护（分支豁免不适用，别的条目的锁不算）。
9. **git 提交通道（REQ-20260911-009 / REQ-20260917-002）**：看板项目内 Agent 经 Bash 的 `git commit` 默认拦截，仅以下形态放行（须同时满足）——提交范围**仅含条目目录用户数据**（`agent-team-board/data/{requirements,bugs}/<条目ID>/` 内路径，含嵌套归属 `bugs/` 子目录）、命令**带 pathspec**（目录整体或文件均可，通配符/排除形态除外）、提交**主题含条目编号**（`doc: … REQ-YYYYMMDD-NNN`，讨论轮可含讨论单号）。无 pathspec 裸提交、`-a`/`--amend`/`-F` 等不可静态核验形态、范围含源码或 `runtime/` 应用数据、主题无单号仍拦；`atb report` 后的系统自动收口提交不经 Agent Bash（开发收口仍**不要手工 commit**）。开发收口的提交由系统在 `run receipt` 核验通过后自动完成。

## CLI 速查

```bash
$ATB init                                        # 初始化数据目录（每项目一次）
$ATB new req "标题" [--desc "描述"]              # 创建需求 → submitted
$ATB new bug "标题" [--desc "描述"]              # 创建 Bug（一律独立；引入来源写 design.md）
$ATB list [--type req|bug] [--status accepted]   # 总览（--json 供程序读）
$ATB show <ID>                                   # 详情 + 历史
$ATB claim <ID> [--by <会话标识>]                # 认领（accepted/planned → in-progress；批次开发中被拒）
$ATB report <ID> --framework "…" --summary "…" [--by 会话] [--run RUN-ID]
                                                 # 写测试报告并标记待测试；不带 --run（手动 /dev）时
                                                 # report 成功后系统自动收口提交本单源码、测试与条目文档到 dev
                                                 # （BUG-20260915-007：认领时快照归因，与批量同口径；
                                                 # 根目录文档不随收口提交、不触发暂扣，REQ-20260923-002，
                                                 # 保留在工作区走人工/发布文档流程）
$ATB status <ID> <状态>                          # 仅人工终端用；Agent 会被拦
$ATB move <BUG-ID> --req <REQ-ID> | --standalone # 整理存量 Bug 归属（新建一律独立，不再归属）
$ATB loop prompt [--json]                         # 输出 AI 开发主调度提示词（复制到 Agent 会话开一轮；无需创建批次）
$ATB loop next [--by <会话>] --dir <项目根>       # worker 领取一项（原子预留+实施互斥；实时取已计划队列最旧优先）
$ATB loop check [--dir <项目根>]                  # 主调度最小核对（≤2KiB）
$ATB loop abort                                   # 终止本轮（停止派发后续项）
$ATB run receipt <RUN-ID> --result reported --report-ref test-report.md
                                                 # worker 交最终回执（reported 必带 --report-ref；
                                                 # blocked/failed 必带 --reason，详细错误落盘后引用；
                                                 # reported 核验通过后系统自动 commit 本单改动到 dev）
$ATB run release <RUN-ID> [--reason "…"]         # 释放未认领的预留（认领冲突换单）
$ATB run autocommit <RUN-ID>                     # 重试到待测试自动提交（REQ-20260911-009；幂等，仅 reported 运行）
$ATB commit log <ITEM-ID> | which <HASH>         # 条目↔提交双向索引（单→全部提交 / 提交→单号反查）
$ATB hold declare <ID> (--question "决策问题")… [--reason "…"] [--run RUN-ID] [--by 会话]
                                                 # worker 声明「待人工决策」并附问题清单（REQ-20260911-007；
                                                 # 随后仍交 blocked 回执；存量滞留单可由人工补登记）
$ATB hold list [--all] | show <ID>               # 待人工确认持久清单 / 单条详情（等待时长、未答计数、留痕）
$ATB hold answer <ID> --q q1 --text "答复" [--note "…"] [--by 人工]   # 人工补决策（仅人工，Agent 被拦；支持草稿）
$ATB hold resume <ID> | cancel <ID> [--note "…"] # 人工复工（决策齐备 → 回已计划重新取单）/ 作废（仅人工）
# 终端 atb 命令（REQ-20261126-001）：在发布包目录执行 npm pack 打出安装包，
# 再 npm install -g <安装包路径>，经 package.json bin 声明获得 atb 命令
# （装好后终端直接敲 atb …，无需 node 全路径；卸载用 npm uninstall -g agent-team-board）
```

## 批量任务（REQ-20260908-020：任务模块「批量完善 / 批量开发」，仅子代理模式）

- **批量开发**：需求页点「▶ AI 开发」复制主调度提示词（`$ATB loop prompt` 生成，执行端无关），从**已计划（planned）**
  队列最旧优先实时取单，无需创建批次，领取即开一轮。在当前项目的 Agent 会话粘贴发送；主会话每轮派一个新子 Agent，
  子 Agent 按 `agent-team-board/runtime/dispatch/worker-spec.md`（系统快照）只实施一项（loop next → claim → TDD → report --run →
  run receipt）。运行中新移入计划的条目立即可领取；队列取空即本轮结束，可用 `$ATB loop abort` 终止。
- **批量完善**：面向**已接受（accepted）未完善**单，每轮领取时实时读取候选（新接受的单自动进入本轮范围）。
  子代理只补条目文档（需求补 README：描述 + 验收标准；涉及 UI 须产出条目目录内可交互 `ui-demo.html` 演示——单文件、
  内联 CSS/JS、无外网依赖、无构建步骤、浏览器直接打开可交互，README 界面展示节链接 `./ui-demo.html` 并保留布局/交互/
  状态反馈文字说明；Bug 补现象/复现/期望/验收，涉及 UI 的 Bug 同样须产出上述可交互 `ui-demo.html` 演示并链接
  `./ui-demo.html`，建议对照展示缺陷现象与期望修复后状态——BUG-20260908-017），条目全程
  保持 accepted，不进状态机、不占实施互斥。已接受单带三态徽标：未完善 / 完善中 / 已完善（`refine next` → 完善中，
  `refine done` 核验通过 → 已完善，`fail`/`release`/终止 → 未完善）；**完善中的单不可驳回回待接受**（CLI/UI 双侧拦截），
  再次接受一律重置未完善。CLI：`$ATB refine next|done|fail|hold|release|check|abort`（领取即开一轮，无需 create；`hold` 声明分析挂起待人工确认，只挂起当前条目、队列继续）。
- **待人工决策承接（REQ-20260911-007）**：worker 遇「需人工决策」的阻塞时 `hold declare` 声明（附问题清单）后交
  blocked 回执——条目保持 in-progress，进入 Status Board「⚠ 待人工确认」持久聚合区与 `atb hold list`（不随批次结束消失）；
  人工在聚合区补决策（草稿可存、缺项时复工禁用）并一次操作**复工**（`hold resume`，决策齐备后条目经专用通路回已计划队列，
  被批量开发重新取单），或 force 二次确认越过未答项直接确认完成。待决期间 claim 对该条目一律拒绝（防第二实施者）；
  `hold answer/resume/cancel` 为人工专属（Agent 调用被 state-guard 拦截）；决策与事件留痕写 `runtime/holds/decisions/<ID>.md`
  （BUG-20260918-003 起属应用数据，不进 git）。
- 回执与核对响应各 ≤2 KiB；批次/运行账本在 `runtime/dispatch/` 与 `runtime/refine/`（应用数据，不进版本控制）；完善三态索引在
  `runtime/refine/states.json`（执行账本，不写条目状态）；待人工决策账本在 `runtime/holds/`（同口径）。
  执行 Agent 展示与四路子代理模型/智能档位在设置「批量任务」
  分区配置（`runtime/tasks/settings.json`）。详约见本 skill 目录 [batch-execution.md](batch-execution.md)。

## TDD 开发流程（/dev 触发）

> 开发 ATB 本体且编写或修改测试时，先读同目录的 [ATB 测试用例编写规范](./atb-test-writing.md)（用例结构、litenvi 假世界装配、断言与 lint 边界）；使用 ATB 管理其他项目时不需要读。在其他仓库编写测试用例时，注释写法统一遵循 [测试用例注释通用规范](../litenvi-refine/references/test-comments.md)（场景/输入/预期/单号四要素，Node 与 Swift 双语言示例）。

1. 确定目标：`/dev <ID>` 用指定条目；`/dev next` 则 `$ATB list --json` 选第一条 planned（已计划；同类型取创建最早的）。没有 planned 的条目就告诉用户先在看板上接受并「移入计划」（调度/开发启动均从已计划队列取单，REQ-20260908-010）。
2. **读文档**：条目 `README.md`、`design.md`、`test-cases.md`（Bug 读 README 与 design 的引入来源节）。信息不足先澄清或补文档（直接编辑 markdown，允许）；实施要点写入 design.md 作为实施记录。
3. `$ATB claim <ID> --by <会话名>`（accepted/planned → in-progress）。失败说明被其他会话认领或状态不对，如实转告用户。
4. **TDD**：test-cases.md 补用例并**写测试跑红** → 实现代码**跑绿** → 重构。新问题按 `/bug` 登记（登记时不填引入来源）。**修复 Bug 必须归因**：根因分析与 test-report 写明引入来源（design.md「引入来源（源单）」节已有则引用，缺失则排查补充并写入，三选一 REQ-/BUG-（`atb list` 核验存在）/未定位（附排查过程），禁止编造），并在 Bug README 开头头部补写 `- 引入来源：…` 行（第一屏可见，样式见 BUG-20260907-017）。**开源选型（REQ-20260909-015）**：方案优先复用成熟开源库，以依赖方式引入（npm / SPM / CocoaPods），禁止复制开源库源码进项目仓库（仅 vendor 例外且须标注复制范围与原因）；仅用开源友好许可（MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense），GPL / LGPL / AGPL / SSPL 及 License 不明禁止引入；引入开源库须在条目目录维护 `licenses.md`（库名 / 版本 / 引入方式 / License / 仓库地址），未使用不创建；自研须写三选一理由（引用了哪些库 / 无合适库的原因 / 引入成本高于自研的原因）。**测试与静态检查分工**：测试只测**用户可见的业务规格**，不测实现细节、不做源码检查——断言对象是页面/CLI/API 等真实入口的可见行为（各自不同的报错文案、返回信息、控件状态与退出码）；同一业务能力经多个入口暴露时**按入口分别立用例**（入口规格不同，不算重复）；代码架构与写法约束的检测由 ESLint 等静态分析工具单独承载，不得写进测试用例。
5. **提交与待测试**：必须读取并执行 [dev 收尾规则](dev-closeout.md)：真实测试通过 → report（系统随后自动收口提交本单代码、测试与条目文档，BUG-20260915-007；根目录文档不随收口提交、不触发暂扣，REQ-20260923-002——保留在工作区由人工/发布文档流程处理；Agent 不再手工执行 git 提交）→ 核验提交 hash 和本轮待测试状态。用户明确授权例外开发也须按该规则收尾；收口/上报失败时明确报告未完成项，不宣称完整交付。不自动 push，不代替人工验收。
6. **实施中需人工决策**（范围/口径确认、方案取舍、账号或真机操作、排除项批准等，REQ-20260911-007）：
   `$ATB hold declare <ID> (--question "决策问题")… [--reason "…"] --by <会话名>` 声明后告知用户到
   Status Board「待人工确认」区作答并复工；不得代替人工作答或复工（`hold answer/resume` 为人工专属）。

## 会话调度规则

- **会话名约定（REQ-20260901-005）**：认领者显示会话名，格式 `<工具/语义名>` 全小写连字符（如 `zcode-login-view`、`codex-dev-loop`）。Agent 在 claim 时**应**主动起语义名：`$ATB claim <ID> --by zcode-<本次任务关键词>`，多会话并行便于看板区分；未传 --by 时工具生成可读缺省名（`前缀-MMDD-4位随机`，前缀可由环境变量 `ATB_AGENT_NAME` 注入，如 zcode/codex），不再出现裸 terminal。
- 一次会话同一时刻只认领一个条目；阶段一完成（停在待对齐）或实施完成（report 后）再取下一个。
- `/dev loop` 逐条处理：认领 → TDD 实施 → report → 本单 Git 提交与待测试核验 → 取下一个 planned（已计划），直到没有已计划条目。**失败处理**：认领冲突、开发错误等记录后跳过；提交/上报失败或归属不明改动遗留时按收尾规则停止取单；结束时输出完成/跳过清单与剩余状态分布。
- claim 冲突（已被他人认领）不是错误：`$ATB list` 换一个。
- 用户在聊天里描述的新需求/新缺陷：分别走 `/req`、`/bug` 创建，不要自行 accept。
- 看到条目是 submitted：提醒用户去 Status Board 接受；看到「待对齐」：提醒用户查阅 design.md 并对齐。

## Status Board（/board 触发）

单服务多项目：一个 server 实例可展示多个项目，`?project=<项目根绝对路径>` 决定看板数据源；顶栏有项目切换器兜底。页面视图有需求、发布、任务、命令、设置等模块（`view=status|build|runs|commands|settings`），没有文件浏览视图。

**目标项目两级优先级（REQ-20260910-004）**：提示词（命令参数或用户消息）中提及的项目**优先**——
即使当前会话位于另一项目；提示词里没有提及任何项目时，按当前会话所属项目（左侧项目栏）**兜底**，
流程与现状一致。

1. `curl -sf http://127.0.0.1:8888/api/health` 检查服务是否已在运行（响应含已知项目列表
   `projects` 与 `defaultProject`，留存供项目名解析）。
2. 未运行则在项目根目录以**后台任务方式**拉起（Bash 后台运行模式执行
   `node <插件根>/scripts/server.mjs`，输出重定向 /tmp/agent-team-board.log），等 1 秒后再次 curl 验证
   （端口被占用时按日志提示处理，默认重开 http://127.0.0.1:8888 即可）。
3. **解析目标项目**：**绝对路径**（含 `~` 展开）目录存在即用，沿用服务端 `?project=` 校验与首次
   访问自动登记；**项目名**与已知项目列表各路径的**末段**（basename）做**忽略大小写**匹配，
   **唯一命中**才用；路径不存在 / 项目名无命中 / 多个同名项目 / 同时提及多个项目时**不打开猜测
   的项目**，向用户说明原因并列出已知项目（含完整路径）请澄清后再继续。提示词未提及项目时跳过
   解析，直接用当前会话项目根。
4. 加载 browser-use 的 control-browser skill，用浏览器打开
   `http://127.0.0.1:8888/?project=<encodeURIComponent(目标项目根绝对路径)>`
   （未提及项目时目标 = 会话所在项目根目录：git root 或含 `agent-team-board/` 的目录；拿不准就用 cwd 绝对路径，
   服务端向上探测）。桌面端展开内置浏览器面板；无法使用浏览器时把 URL 告诉用户手动打开。
   目标项目尚未初始化时打开不报错，显示既有「当前项目尚未初始化看板」空态与「初始化」按钮。
5. 看板上的人工操作：接受（submitted→accepted）、**置计划（accepted→planned）/移出计划（planned→accepted）**、取消合入（已合入 dev 的待测试条目放弃本次合入）、取消发布（已完成条目回退，新建回退需求与复制需求，原条目保持已完成）、
   （已上报的待测试条目不再人工确认完成，随版本发布成功自动完成）、新建需求/Bug 表单、项目切换。服务 2 秒轮询自动刷新。

## 常见错误

| 报错 | 原因与处理 |
| ---- | ---------- |
| `未找到 agent-team-board` | 项目还没初始化：`$ATB init`；旧布局（docs/agent-team-board）先 `$ATB migrate` |
| `尚未被人工接受，不能认领` | 条目还是 submitted，请用户先接受 |
| `已被 <owner> 认领` | 并行冲突，`$ATB list --status accepted` 换任务 |
| `待人工决策（N 项未答）` | 条目正等人工作答（REQ-20260911-007）：请人工在 Status Board「待人工确认」补决策并复工后再实施 |
| `非法流转：…` | 状态机单向；检查当前状态（`$ATB show <ID>`） |
| 钩子拦截提示 | 你触碰了铁律 1/2，改用 `$ATB` 子命令或请用户人工操作 |
| `流程外 git commit 已拦截` | 看板项目内 Agent 提交仅放行条目目录用户数据（`agent-team-board/data/{requirements,bugs}/<条目ID>/` 内）：命令带 pathspec + 提交主题含条目编号；无 pathspec、含源码/runtime 路径或主题无单号会被拦（REQ-20260917-002）。开发收口由 `run receipt` 后系统自动提交（提交源码、测试与条目文档；根目录文档按 REQ-20260923-002 保留在工作区、不触发暂扣，经发布文档提交通道提交），不要手工 commit |
| 终端嫌 `node <插件>/scripts/atb.mjs` 太长 | 提示用户在发布包目录执行 `npm pack`，再 `npm install -g <安装包路径>`，之后终端直接敲 `atb …`（REQ-20261126-001；`atb cli install` 等旧安装方式已下线） |
